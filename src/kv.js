// Archivio dei dati nel browser, comune alle tre parti del programma (programma unico, dieta, schede).
//
// I dati stanno in IndexedDB, che ha molto più spazio di localStorage (circa 5 MB per sito). Restano sul dispositivo
// come prima: niente viene inviato fuori dal browser.
// All'avvio si legge tutto in memoria una volta sola (kvReady). Da lì letture e scritture sono immediate, come con localStorage.
// Ogni scrittura va subito anche in IndexedDB e viene avvisata alle altre pagine dello stesso browser
// (le due parti aperte nei riquadri e le altre schede), che si aggiornano.
//
// Passaggio dei dati: al primo avvio con questa versione le chiavi del programma (vedi PREFIXES) vengono copiate da
// localStorage in IndexedDB e poi tolte da localStorage, così liberano spazio. I nomi delle chiavi non cambiano.
// Se IndexedDB non funziona (alcune finestre anonime, browser molto vecchi) si continua a usare localStorage come prima.
//
// Nessuna modifica persa se si chiude la pagina subito: IndexedDB salva con un attimo di ritardo, quindi ogni valore scritto
// va prima anche in localStorage con il prefisso «kvj:» (registro temporaneo) e ne viene tolto appena IndexedDB conferma.
// Se la pagina si chiude prima, al prossimo avvio il registro viene ripreso e salvato.

const DB_NAME = 'software-coach';
const STORE = 'kv';
const CHANNEL = 'software-coach-kv';
// chiavi che appartengono al programma: solo queste vengono spostate in IndexedDB
export const PREFIXES = ['sd.', 'schede.', 'studio.', 'anam.'];
const JOURNAL = 'kvj:';
const ours = (k) => typeof k === 'string' && PREFIXES.some((p) => k.indexOf(p) === 0);
// valori «vuoti» scritti all'avvio: non devono mai ricoprire dati veri già presenti
const isEmptyRaw = (v) => v == null || v === '' || v === 'null' || v === '[]' || v === '{}';

let mode = 'ls'; // 'idb' quando IndexedDB è pronto, 'ls' se si usa localStorage
let db = null;
let chan = null;
const cache = new Map();
const changeFns = new Set();
const errorFns = new Set();
let quota = 0; // byte disponibili per il sito, secondo il browser (0 = sconosciuto)

const ls = () => {
  try {
    return globalThis.localStorage || null;
  } catch (e) {
    return null;
  }
};

const emit = (key, newValue) => {
  for (const f of changeFns) {
    try {
      f({ key, newValue });
    } catch (e) {
      /* un ascoltatore guasto non ferma gli altri */
    }
  }
};
const fail = (err) => {
  for (const f of errorFns) {
    try {
      f(err);
    } catch (e) {
      /* ignora */
    }
  }
};

// registro temporaneo: il valore resta in localStorage finché IndexedDB non conferma (null = chiave cancellata)
const jot = (key, value) => {
  const s = ls();
  if (!s) return;
  try {
    s.setItem(JOURNAL + key, JSON.stringify(value));
  } catch (e) {
    // localStorage pieno: il valore va comunque in IndexedDB; si toglie un eventuale valore più vecchio dal registro,
    // che altrimenti al prossimo avvio prenderebbe il posto di questo
    try {
      s.removeItem(JOURNAL + key);
    } catch (err) {
      /* ignora */
    }
  }
};
const unjot = (key, value) => {
  const s = ls();
  if (!s) return;
  try {
    if (s.getItem(JOURNAL + key) === JSON.stringify(value)) s.removeItem(JOURNAL + key); // solo se non è arrivato un valore più nuovo
  } catch (e) {
    /* ignora */
  }
};

// scrittura in IndexedDB: la transazione parte subito, prima dell'avviso alle altre pagine (vedi hydrate)
const persist = (key, value) => {
  jot(key, value);
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    if (value === null) st.delete(key);
    else st.put(value, key);
    tx.oncomplete = () => unjot(key, value);
    tx.onerror = () => fail(tx.error);
    tx.onabort = () => fail(tx.error);
  } catch (e) {
    fail(e);
  }
};

export const kv = {
  get mode() {
    return mode;
  },
  getItem(key) {
    key = String(key);
    if (mode === 'idb' && ours(key)) return cache.has(key) ? cache.get(key) : null;
    const s = ls();
    return s ? s.getItem(key) : null;
  },
  // come localStorage.setItem; con localStorage può lanciare un errore se lo spazio è finito
  setItem(key, value) {
    key = String(key);
    value = String(value);
    if (mode === 'idb' && ours(key)) {
      if (cache.get(key) === value) return;
      cache.set(key, value);
      persist(key, value);
      if (chan) chan.postMessage({ key, value });
      return;
    }
    const s = ls();
    if (!s) throw new Error('storage non disponibile');
    s.setItem(key, value);
  },
  removeItem(key) {
    key = String(key);
    if (mode === 'idb' && ours(key)) {
      if (!cache.has(key)) return;
      cache.delete(key);
      persist(key, null);
      if (chan) chan.postMessage({ key, value: null });
      return;
    }
    const s = ls();
    if (s) s.removeItem(key);
  },
  // tutte le chiavi salvate (del programma e non)
  keys() {
    const out = new Set(mode === 'idb' ? cache.keys() : []);
    const s = ls();
    if (s) for (let i = 0; i < s.length; i++) out.add(s.key(i));
    return [...out];
  },
  // fn({key, newValue}) quando un valore cambia da un'altra pagina dello stesso browser; key null = tutto può essere cambiato
  onChange(fn) {
    changeFns.add(fn);
    return () => changeFns.delete(fn);
  },
  // fn(errore) quando il browser non riesce a salvare
  onError(fn) {
    errorFns.add(fn);
    return () => errorFns.delete(fn);
  },
  // spazio occupato dai dati del programma rispetto a quello concesso dal browser
  usage() {
    let chars = 0;
    for (const k of kv.keys()) chars += k.length + (kv.getItem(k) || '').length;
    const bytes = chars * 2; // i testi occupano circa 2 byte per carattere
    const max = mode === 'idb' && quota > 0 ? quota : 10000000; // localStorage: circa 5 milioni di caratteri
    return { bytes, max, mode, pct: Math.min(100, Math.round((bytes / max) * 100)) };
  },
};

// cambiamenti a localStorage fatti da altre pagine: valgono sempre per le chiavi rimaste lì
const onStorage = (e) => {
  try {
    if (e.storageArea !== window.localStorage) return;
  } catch (err) {
    return;
  }
  if (mode === 'idb' && ours(e.key)) return; // in IndexedDB queste chiavi non vivono più in localStorage
  emit(e.key, e.newValue);
};

const openDb = () =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('IndexedDB non risponde')), 5000);
    let req;
    try {
      req = indexedDB.open(DB_NAME, 1);
    } catch (e) {
      clearTimeout(t);
      rej(e);
      return;
    }
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => {
      clearTimeout(t);
      res(req.result);
    };
    req.onerror = () => {
      clearTimeout(t);
      rej(req.error);
    };
    req.onblocked = () => {
      clearTimeout(t);
      rej(new Error('IndexedDB bloccato'));
    };
  });

const readAll = (d) =>
  new Promise((res, rej) => {
    const out = new Map();
    const tx = d.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) {
        out.set(String(c.key), String(c.value));
        c.continue();
      }
    };
    tx.oncomplete = () => res(out);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });

const writeMany = (d, entries) =>
  new Promise((res, rej) => {
    const tx = d.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    for (const [k, v] of entries) {
      if (v === null) st.delete(k);
      else st.put(v, k);
    }
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });

async function hydrate() {
  try {
    window.addEventListener('storage', onStorage);
  } catch (e) {
    /* nessun aggiornamento fra pagine */
  }
  if (typeof indexedDB === 'undefined' || !indexedDB) return;
  // il canale si apre prima di leggere: un cambiamento fatto altrove mentre si legge non va perso
  const early = [];
  let live = false;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      chan = new BroadcastChannel(CHANNEL);
      chan.onmessage = (ev) => {
        const m = ev.data || {};
        if (!ours(m.key)) return;
        if (!live) {
          early.push(m);
          return;
        }
        if (m.value === null) cache.delete(m.key);
        else cache.set(m.key, m.value);
        emit(m.key, m.value);
      };
    }
  } catch (e) {
    chan = null;
  }
  let all;
  try {
    db = await openDb();
    all = await readAll(db);
    // dati ancora in localStorage (prima volta con questa versione, oppure scritti da una versione vecchia aperta in un'altra scheda)
    const s = ls();
    const moved = [];
    const toPut = [];
    const journal = [];
    if (s) {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k && k.indexOf(JOURNAL) === 0 && ours(k.slice(JOURNAL.length))) {
          journal.push([k.slice(JOURNAL.length), s.getItem(k)]);
          continue;
        }
        if (!ours(k)) continue;
        const v = s.getItem(k);
        moved.push(k);
        if (v == null) continue;
        if (!all.has(k) || (!isEmptyRaw(v) && all.get(k) !== v)) {
          all.set(k, v);
          toPut.push([k, v]);
        }
      }
    }
    // modifiche rimaste nel registro (pagina chiusa prima della conferma): sono le più recenti
    for (const [k, raw] of journal) {
      let v;
      try {
        v = JSON.parse(raw);
      } catch (e) {
        continue;
      }
      if (v !== null && typeof v !== 'string') continue;
      if (v === null) all.delete(k);
      else all.set(k, v);
      toPut.push([k, v]);
    }
    if (toPut.length) await writeMany(db, toPut);
    // solo dopo che IndexedDB ha confermato il salvataggio si libera localStorage
    if (s) {
      for (const k of moved) s.removeItem(k);
      for (const [k, raw] of journal) if (s.getItem(JOURNAL + k) === raw) s.removeItem(JOURNAL + k);
    }
  } catch (e) {
    // IndexedDB non usabile: si resta su localStorage, i dati lì non sono stati toccati
    try {
      if (db) db.close();
    } catch (err) {
      /* ignora */
    }
    db = null;
    if (chan) chan.close();
    chan = null;
    return;
  }
  for (const [k, v] of all) cache.set(k, v);
  for (const m of early) {
    if (m.value === null) cache.delete(m.key);
    else cache.set(m.key, m.value);
  }
  mode = 'idb';
  live = true;
  try {
    db.onversionchange = () => db.close();
  } catch (e) {
    /* ignora */
  }
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      quota = (est && est.quota) || 0;
    }
  } catch (e) {
    /* spazio disponibile sconosciuto */
  }
}

// pronto quando i dati sono in memoria (o quando si è deciso di restare su localStorage): le app partono dopo
export const kvReady = typeof window === 'undefined' ? Promise.resolve() : hydrate().catch(() => {});

if (typeof window !== 'undefined') {
  try {
    window.__kv = kv; // per i controlli automatici (test) e per l'assistenza
  } catch (e) {
    /* ignora */
  }
}
