// Salvataggio della libreria nel programma: nello spazio privato dell'utente (capability «db», percorso data/users/<id>).
// Solo libreria e profilo professionale; i pazienti e i loro dati non passano mai da qui.
// La libreria è un testo unico diviso in blocchi (un documento non supera 256 KiB) più un documento «meta» con la firma.
import { SYNC_KEYS, K, collect, readSettings } from './data.js';
import { sigStr, withTimeout, readJSON, writeJSON, lsRawSet, lsDel } from './util.js';

const CH = 80000; // caratteri per blocco: anche tutti da 3 byte restano sotto il limite
const EMPTY_SIG = sigStr('[]');
let conn = null; // {db, uid}
let synced = false; // lo stato iniziale è stato confrontato con il programma: da qui in poi si può salvare
let running = false;
let again = false;
const state = { status: 'idle', at: 0, message: '', conflict: null }; // idle | connecting | ok | saving | unavailable | error | off | conflict
const subs = new Set();
const set = (patch) => {
  Object.assign(state, patch);
  subs.forEach((f) => f({ ...state }));
};
export const getCloud = () => ({ ...state });
export const onCloud = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};

const base = () => (readJSON(K.cloud, {}) || {}).base || null;
const setBase = (sig, at) => writeJSON(K.cloud, { base: sig, at: at || Date.now() });

// libreria locale come testo stabile: coppie [chiave, valore] in ordine, senza i valori vuoti
export function localSnapshot() {
  const data = collect(SYNC_KEYS);
  const text = JSON.stringify(Object.keys(data).sort().map((k) => [k, data[k]]));
  return { text, sig: sigStr(text) };
}
function applySnapshot(text) {
  const m = new Map(JSON.parse(text));
  SYNC_KEYS.forEach((k) => (m.has(k) ? lsRawSet(k, m.get(k)) : lsDel(k)));
}

async function connect() {
  if (conn) return conn;
  const c = typeof window !== 'undefined' ? window.claude : null;
  if (!c || typeof c.use !== 'function') return null;
  const [db, user] = await Promise.all([withTimeout(c.use('db'), 9000, 'db'), withTimeout(c.use('user'), 9000, 'user')]);
  if (!db || !user || typeof user.id !== 'function') return null;
  const id = await withTimeout(user.id(), 8000, 'id');
  if (!id) return null;
  conn = { db, uid: String(id) };
  return conn;
}
const col = () => conn.db.collection('data/users/' + conn.uid);
const readMeta = async () => {
  const s = await withTimeout(col().doc('lib~meta').get(), 10000, 'meta');
  return s.exists ? s.data() : null;
};
async function readText(meta) {
  const parts = await Promise.all(Array.from({ length: meta.n }, (_, i) => withTimeout(col().doc('lib~' + i).get(), 12000, 'blocco')));
  if (parts.some((p) => !p.exists)) throw Object.assign(new Error('incompleto'), { code: 'incomplete' });
  const text = parts.map((p) => p.data().s).join('');
  if (sigStr(text) !== meta.sig) throw Object.assign(new Error('non corrisponde'), { code: 'corrupt' });
  return text;
}
async function writeText(snap, prev) {
  const chunks = [];
  for (let i = 0; i < snap.text.length; i += CH) chunks.push(snap.text.slice(i, i + CH));
  if (!chunks.length) chunks.push('[]');
  for (let i = 0; i < chunks.length; i++) await withTimeout(col().doc('lib~' + i).set({ s: chunks[i] }), 15000, 'scrittura');
  const meta = { v: 1, n: chunks.length, sig: snap.sig, bytes: snap.text.length, at: Date.now() };
  await withTimeout(col().doc('lib~meta').set(meta), 15000, 'scrittura');
  if (prev && prev.n > chunks.length) for (let i = chunks.length; i < prev.n; i++) await col().doc('lib~' + i).delete();
  return meta;
}
const why = (e) => {
  const c = e && e.code;
  if (c === 'quota_exceeded') return 'Lo spazio del programma è pieno.';
  if (c === 'invalid_argument') return 'Questo accesso non può salvare nel programma (sola lettura).';
  if (c === 'timeout' || c === 'unavailable') return 'Il programma non risponde in questo momento.';
  if (c === 'incomplete' || c === 'corrupt') return 'I dati salvati nel programma non sono completi.';
  return 'Salvataggio nel programma non riuscito.';
};

async function doPush(local, prev) {
  set({ status: 'saving', message: '' });
  const meta = await writeText(local, prev === undefined ? await readMeta() : prev);
  setBase(local.sig, meta.at);
  set({ status: 'ok', at: meta.at, message: '', conflict: null });
  return meta;
}

// All'avvio, PRIMA di mostrare i due programmi: confronta la libreria di questo dispositivo con quella nel programma.
// Restituisce l'esito: 'off' | 'unavailable' | 'error' | 'none' | 'pulled' | 'pushed' | 'conflict'
export async function startCloud() {
  synced = false;
  if (!readSettings().cloud) {
    set({ status: 'off' });
    return 'off';
  }
  set({ status: 'connecting', message: '' });
  let c = null;
  try {
    c = await connect();
  } catch (e) {
    c = null;
  }
  if (!c) {
    set({ status: 'unavailable', message: 'Il salvataggio nel programma non è disponibile in questa vista.' });
    return 'unavailable';
  }
  let meta;
  try {
    meta = await readMeta();
  } catch (e) {
    set({ status: 'unavailable', message: why(e) });
    return 'unavailable';
  }
  const local = localSnapshot();
  const b = base();
  try {
    if (!meta) {
      if (local.sig !== EMPTY_SIG) await doPush(local, null);
      else set({ status: 'ok', at: 0 });
      setBase(local.sig);
      synced = true;
      return local.sig !== EMPTY_SIG ? 'pushed' : 'none';
    }
    if (meta.sig === local.sig) {
      setBase(meta.sig, meta.at);
      set({ status: 'ok', at: meta.at });
      synced = true;
      return 'none';
    }
    if (local.sig === b || (!b && local.sig === EMPTY_SIG)) {
      applySnapshot(await readText(meta));
      setBase(meta.sig, meta.at);
      set({ status: 'ok', at: meta.at });
      synced = true;
      return 'pulled';
    }
    if (meta.sig === b) {
      await doPush(local, meta);
      synced = true;
      return 'pushed';
    }
    set({ status: 'conflict', conflict: { cloudAt: meta.at, meta } });
    return 'conflict';
  } catch (e) {
    set({ status: 'error', message: why(e) });
    return 'error';
  }
}

// scelta dell'utente quando la libreria di questo dispositivo e quella nel programma sono diverse
export async function resolveConflict(choice) {
  const meta = state.conflict && state.conflict.meta;
  try {
    if (choice === 'cloud' && meta) {
      applySnapshot(await readText(meta));
      setBase(meta.sig, meta.at);
      set({ status: 'ok', at: meta.at, conflict: null, message: '' });
    } else {
      await doPush(localSnapshot(), meta || null);
    }
    synced = true;
    return true;
  } catch (e) {
    set({ status: 'error', message: why(e), conflict: null });
    return false;
  }
}

// Dopo una modifica della libreria (o del profilo): salva nel programma se serve. Si può chiamare spesso: lavora una volta alla volta.
export async function syncNow() {
  if (!conn || !synced || !readSettings().cloud) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      const local = localSnapshot();
      if (local.sig === base()) break;
      const meta = await readMeta();
      if (meta && meta.sig !== base() && meta.sig !== local.sig) {
        set({ status: 'conflict', conflict: { cloudAt: meta.at, meta } });
        break;
      }
      await doPush(local, meta);
    } while (again);
  } catch (e) {
    set({ status: 'error', message: why(e) });
  }
  running = false;
}

// dopo aver acceso o spento l'interruttore nelle impostazioni
export async function reconnect() {
  return startCloud();
}
export const isConnected = () => !!conn;
export const needsRetry = () => state.status === 'error' || state.status === 'unavailable';
