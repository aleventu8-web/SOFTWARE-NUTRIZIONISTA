// engine.js — motore dei piani di allenamento (puro: nessuna dipendenza dal DOM)
// Modello: Piano > Sedute > Blocchi (esercizio | gruppo superserie/triserie/circuito | testo libero)
// Le settimane NON sono memorizzate: si generano da "profili di progressione" (onde di reps/recupero/RIR)
// + regole (specializzazioni, deload, varianti di blocco) + eccezioni manuali per cella (block.over).
// Le variabili in più dell'esercizio (carico, tempo, tecnica, riscaldamento, dettagli del cardio) sono in vars.js.

import { setEntry, setDate } from '../../src/lifts.js';
import { STRENGTH_KEYS, CARDIO_KEYS, ITEM_KEYS, VAR_KEYS, loadAt, varSig, tempoSec, techSec } from './vars.js';
import { normText, fitScale } from './general.js';
import {
  phaseKeys,
  phaseList,
  phaseFileSuffix,
  setPhase,
  addPhase,
  removeLastPhase,
  setSent,
} from '../../src/phases.js';

export const NDASH = '–';

export const MUSCLES = [
  { id: 'petto', label: 'Petto' },
  { id: 'dorso', label: 'Dorso' },
  { id: 'spalle', label: 'Spalle' },
  { id: 'trapezi', label: 'Trapezi' },
  { id: 'bicipiti', label: 'Bicipiti' },
  { id: 'tricipiti', label: 'Tricipiti' },
  { id: 'avambracci', label: 'Avambracci' },
  { id: 'quadricipiti', label: 'Quadricipiti' },
  { id: 'ischiocrurali', label: 'Ischiocrurali' },
  { id: 'glutei', label: 'Glutei' },
  { id: 'adduttori', label: 'Adduttori' },
  { id: 'polpacci', label: 'Polpacci' },
  { id: 'addome', label: 'Addome' },
];
export const MUSCLE_LABEL = Object.fromEntries(MUSCLES.map((m) => [m.id, m.label]));
// gruppi usati dall'autore per le "specializzazioni" (taxonomia dei suoi fogli)
export const SPEC_GROUPS = ['petto', 'dorso', 'spalle', 'braccia', 'glutei', 'ischiocrurali', 'polpacci'];
export const SPEC_LABEL = {
  petto: 'Petto',
  dorso: 'Dorso',
  spalle: 'Spalle',
  braccia: 'Braccia',
  glutei: 'Glutei',
  ischiocrurali: 'Ischiocrurali',
  polpacci: 'Polpacci',
};

// punti di partenza indicativi (serie dirette/settimana per muscolo), sempre modificabili
export const LEVELS = {
  base: { label: 'Base / salute', range: [4, 10] },
  principiante: { label: 'Principiante', range: [6, 12] },
  intermedio: { label: 'Intermedio', range: [10, 20] },
  avanzato: { label: 'Avanzato', range: [12, 25] },
};
const UNMONITORED = ['trapezi', 'avambracci', 'adduttori', 'addome'];
export function targetsForLevel(level) {
  const r = (LEVELS[level] || LEVELS.intermedio).range;
  const t = {};
  for (const m of MUSCLES) t[m.id] = UNMONITORED.includes(m.id) ? null : [r[0], r[1]];
  return t;
}

export const DEFAULT_PARAMS = {
  weeks: 6,
  deload: true,
  deloadFactor: 0.5,
  blockLen: 3,
  scale: 'RIR',
  level: 'intermedio',
  targets: targetsForLevel('intermedio'),
  countMode: 'frazionato',
  secW: 0.5,
  secPerRep: 4,
  setupSec: 45,
  warmupMin: 13,
  spec: [],
};
// cosa si vede nella scheda del paziente di una scheda nuova (poi lo cambia il professionista)
export const DEFAULT_CLIENT_VIEW = {
  general: true,
  showRest: true,
  showRir: true,
  showNotes: true,
  weeks: 'all',
  showDuration: false,
  showImages: true,
};

let _n = 0;
export const uid = (p = 'x') => p + Math.random().toString(36).slice(2, 7) + (++_n).toString(36);
export const clone = (o) =>
  typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o));

// ---------- formattazione / parsing ----------
export function fmtRange(r) {
  return r[0] === r[1] ? String(r[0]) : `${r[0]}${NDASH}${r[1]}`;
}
const m2s = (sec) => {
  const m = sec / 60;
  return Number.isInteger(m) ? String(m) : String(Math.round(m * 100) / 100).replace('.', ',');
};
export function fmtRest(r) {
  if (r[0] < 60 || r[1] < 60) return r[0] === r[1] ? `${r[0]}"` : `${r[0]}${NDASH}${r[1]}"`;
  return r[0] === r[1] ? `${m2s(r[0])}'` : `${m2s(r[0])}${NDASH}${m2s(r[1])}'`;
}
export function fmtRir(r, scale = 'RIR') {
  if (scale === 'RPE') {
    const a = 10 - r[1],
      b = 10 - r[0];
    return a === b ? String(a) : `${a}${NDASH}${b}`;
  }
  return r[0] === r[1] ? String(r[0]) : `${r[0]}${NDASH}${r[1]}`;
}
const num = (s) => parseFloat(String(s).replace(',', '.'));
export function parseRange(str) {
  const m = String(str)
    .replace(/[−—–]/g, '-')
    .match(/\d+(?:[.,]\d+)?/g);
  if (!m) return null;
  const a = num(m[0]);
  const b = m.length > 1 ? num(m[1]) : a;
  return a <= b ? [a, b] : [b, a];
}
export function parseRest(str) {
  const s = String(str);
  const n = parseRange(s);
  if (!n) return null;
  const secs = /["”″]|sec|\bs\b/i.test(s) || n[1] > 12;
  return secs ? n.map(Math.round) : n.map((x) => Math.round(x * 60));
}
export function parseRir(str, scale = 'RIR') {
  const n = parseRange(str);
  if (!n) return null;
  if (scale === 'RPE') return [Math.max(0, 10 - n[1]), Math.max(0, 10 - n[0])].map(Math.round);
  return n.map(Math.round);
}
export const sameRange = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

// ---------- settimane ----------
// le schede del programma (nei dati si chiamano ancora «settimane»: '1'…'N' e 'D' per lo scarico; vedi phases.js)
export function weekList(params) {
  return phaseKeys(params);
}
export function weekInfo(params, w) {
  const bl = params.blockLen || 3;
  // nei tuoi fogli il deload torna agli esercizi della 1ª serie di settimane (variante 0)
  if (w === 'D') return { deload: true, idx: 6, variant: 0, label: 'Scarico', short: 'Scarico', n: null };
  const n = Number(w);
  return {
    deload: false,
    idx: (n - 1) % 6,
    variant: Math.floor((n - 1) / bl) % 2,
    label: `Scheda ${n}`,
    short: `S${n}`,
    n,
  };
}

// ---------- libreria ----------
export function libMap(exercises) {
  const m = new Map();
  for (const e of exercises) m.set(e.id, e);
  return m;
}
export const exIdAt = (b, info) => (info.variant === 1 && b.exId2 ? b.exId2 : b.exId);
// Cardio (camminata, tapis roulant, bike, ellittica…): le «ripetizioni» del tipo sono i MINUTI; niente recupero né RIR.
// Le schede e i protocolli fatti prima non hanno questo tipo: c'è comunque (profilesOf) e si salva nella scheda solo quando lo modifichi.
const cw = (m) => ({ reps: [m, m], rest: [0, 0], rir: [0, 0], sets: 0 });
export const CARDIO = {
  id: 'cardio',
  tier: 'Cardio',
  name: 'Cardio (minuti)',
  waves: [cw(20), cw(25), cw(30), cw(20), cw(25), cw(30), cw(15)],
};
export const profilesOf = (plan) =>
  plan.profiles.some((p) => p.id === 'cardio') ? plan.profiles : [...plan.profiles, CARDIO];
export function getProfile(plan, id) {
  return profilesOf(plan).find((p) => p.id === id) || plan.profiles[0];
}
export const isCardioRole = (plan, role) => getProfile(plan, role).tier === 'Cardio';
// durata del cardio: «30 min», «20–30 min»
export const fmtDur = (r) => `${fmtRange(r)} min`;
// cosa si legge nelle colonne Ripetizioni, Recupero e RIR di una riga (per il cardio: durata, e trattini)
export function rowCells(r, scale = 'RIR') {
  if (r.cardio) return { reps: fmtDur(r.reps), rest: '—', rir: '—' };
  return { reps: fmtRange(r.reps), rest: fmtRest(r.rest), rir: fmtRir(r.rir, scale) };
}
const waveOf = (plan, role, info) => {
  const p = getProfile(plan, role);
  return p.waves[info.deload ? 6 : info.idx] || p.waves[0];
};

// specializzazioni: nel/i gruppo/i scelto/i, il PRIMO esercizio del gruppo in ogni seduta riceve +extra serie
// e tutti gli esercizi del gruppo ricevono la nota "Specializzazione X."
function specFor(plan, session, info, lib) {
  const res = { extra: new Map(), note: new Map() };
  if (info.deload) return res;
  for (const r of plan.params.spec || []) {
    if (r.week !== info.n) continue;
    for (const g of r.groups) {
      let first = true;
      for (const b of session.blocks) {
        if (b.type !== 'ex') continue;
        const o = b.over && b.over[String(info.n)] && b.over[String(info.n)].exId;
        const ex = lib.get(o || exIdAt(b, info));
        if (ex && ex.spec === g) {
          if (first) {
            res.extra.set(b.id, (res.extra.get(b.id) || 0) + (r.extra || 1));
            first = false;
          }
          res.note.set(b.id, g);
        }
      }
    }
  }
  return res;
}

function autoNotes(ex, specGroup) {
  const out = [];
  if (specGroup) out.push({ k: 'spec', text: `Specializzazione ${SPEC_LABEL[specGroup].toLowerCase()}.` });
  if (ex && ex.uni)
    out.push({ k: 'uni', text: `Le ripetizioni sono per ogni ${ex.uni === 'braccio' ? 'braccio' : 'gamba'}.` });
  return out;
}

const fixedKeys = (f) => Object.fromEntries(Object.keys(f || {}).map((k) => [k, true]));
const VAR_NONE = Object.fromEntries(VAR_KEYS.map((k) => [k, null]));
// variabili di vars.js di un esercizio in una scheda: quella scritta solo per la scheda (over) o quella di tutte le schede (proprietà del blocco).
// Il carico con l'aumento a scheda cresce scheda dopo scheda; lo scarico tiene quello dell'ultima scheda.
function resolveVars(t, o, info, params, keys) {
  const val = { ...VAR_NONE };
  const gen = {};
  const ov = {};
  for (const k of keys) {
    const g = k === 'load' ? loadAt(t.load, info.deload ? Number(params.weeks) || 1 : info.n) : t[k];
    gen[k] = g === undefined || g === '' ? null : g;
    // '' scritto in una scheda = «nessuna in questa scheda» (es. niente tecnica nello scarico)
    if (o[k] !== undefined && o[k] !== null) {
      ov[k] = true;
      val[k] = o[k] === '' ? null : o[k];
    } else val[k] = gen[k];
  }
  return { val, gen, ov };
}

export function resolveEx(plan, b, w, info, lib, spec, label) {
  const o = (b.over && b.over[w]) || {};
  const exId = o.exId || exIdAt(b, info);
  const ex = lib.get(exId);
  const wave = waveOf(plan, b.role, info);
  const extra = spec ? spec.extra.get(b.id) || 0 : 0;
  const genSets = info.deload
    ? Math.max(1, Math.ceil(b.sets * plan.params.deloadFactor))
    : b.sets + (wave.sets || 0) + extra;
  // «fixed»: valori scritti dal professionista per TUTTE le settimane (al posto di quelli del tipo di esercizio)
  const fx = b.fixed || {};
  const gen = { sets: genSets, reps: fx.reps || wave.reps, rest: fx.rest || wave.rest, rir: fx.rir || wave.rir };
  const ov = {};
  const pick = (k) => {
    if (o[k] !== undefined && o[k] !== null) {
      ov[k] = true;
      return o[k];
    }
    return gen[k];
  };
  const cardio = isCardioRole(plan, b.role);
  const vv = resolveVars(b, o, info, plan.params, cardio ? CARDIO_KEYS : STRENGTH_KEYS);
  const parts = [];
  if (b.noteClient) parts.push({ k: 'static', text: b.noteClient });
  if (b.weekNote && b.weekNote[w]) parts.push({ k: 'week', text: b.weekNote[w] });
  if (!o.autoOff) parts.push(...autoNotes(ex, spec ? spec.note.get(b.id) : null));
  return {
    kind: 'ex',
    blockId: b.id,
    label,
    exId,
    name: ex ? ex.name : exId ? '(non in libreria)' : '',
    role: b.role,
    uni: ex ? ex.uni : false,
    sets: pick('sets'),
    reps: pick('reps'),
    rest: pick('rest'),
    rir: pick('rir'),
    cardio,
    ...vv.val,
    intensity: (cardio && vv.val.intensity) || '',
    ov: { ...ov, ...vv.ov },
    gen: { ...gen, ...vv.gen },
    genName: ex ? ex.name : '',
    exOv: !!o.exId,
    variant: info.variant,
    fx: fixedKeys(b.fixed),
    noteParts: parts,
    noteClient: parts.map((p) => p.text).join(' '),
    noteCoach: b.noteCoach || '',
    spec: ex ? ex.spec : null,
    p: ex ? ex.p : [],
    s: ex ? ex.s : [],
    autoOff: !!o.autoOff,
  };
}

export function resolveGroup(plan, g, w, info, lib, letter) {
  const o = (g.over && g.over[w]) || {};
  const wave = waveOf(plan, g.role, info);
  const genSets = info.deload ? Math.max(1, Math.ceil(g.sets * plan.params.deloadFactor)) : g.sets + (wave.sets || 0);
  const gen = { sets: genSets, rest: (g.fixed && g.fixed.rest) || wave.rest };
  const ov = {};
  const pick = (k) => {
    if (o[k] !== undefined && o[k] !== null) {
      ov[k] = true;
      return o[k];
    }
    return gen[k];
  };
  const items = g.items.map((it, i) => {
    const io = (it.over && it.over[w]) || {};
    const exId = io.exId || exIdAt(it, info);
    const ex = lib.get(exId);
    const iw0 = waveOf(plan, it.role, info);
    const ifx = it.fixed || {};
    const iw = { ...iw0, reps: ifx.reps || iw0.reps, rir: ifx.rir || iw0.rir };
    const iov = {};
    const ipick = (k, v) => {
      if (io[k] !== undefined && io[k] !== null) {
        iov[k] = true;
        return io[k];
      }
      return v;
    };
    const vv = resolveVars(it, io, info, plan.params, ITEM_KEYS);
    const parts = [];
    if (it.noteClient) parts.push({ k: 'static', text: it.noteClient });
    parts.push(...autoNotes(ex, null));
    return {
      id: it.id,
      label: `${letter}.${i + 1}`,
      exId,
      name: ex ? ex.name : exId ? '(non in libreria)' : '',
      role: it.role,
      reps: ipick('reps', iw.reps),
      rir: ipick('rir', iw.rir),
      ...vv.val,
      intensity: '',
      ov: { ...iov, ...vv.ov },
      gen: { reps: iw.reps, rir: iw.rir, ...vv.gen },
      fx: fixedKeys(it.fixed),
      noteParts: parts,
      noteClient: parts.map((p) => p.text).join(' '),
      noteCoach: it.noteCoach || '',
      exOv: !!io.exId,
      p: ex ? ex.p : [],
      s: ex ? ex.s : [],
      spec: ex ? ex.spec : null,
      uni: ex ? ex.uni : false,
    };
  });
  const kindLabel = { superset: 'Superserie', triset: 'Triserie', circuit: 'Circuito' }[g.kind] || 'Gruppo';
  return {
    kind: 'group',
    blockId: g.id,
    gkind: g.kind,
    kindLabel,
    letter,
    sets: pick('sets'),
    rest: pick('rest'),
    ov,
    gen,
    role: g.role,
    fx: fixedKeys(g.fixed),
    items,
    noteClient: g.noteClient || '',
    noteCoach: g.noteCoach || '',
  };
}

export function resolveSession(plan, s, w, lib) {
  const info = weekInfo(plan.params, w);
  const spec = specFor(plan, s, info, lib);
  let n = 0; // numerazione unica: esercizi e gruppi 1, 2, 3…; gli esercizi di un gruppo 3.1, 3.2 (niente lettere)
  // rosso delle modifiche: confronto con la scheda da cui è partita («Nuova scheda dall'ultima»), settimana per settimana;
  // `b.red` true/false lo mette o lo toglie a mano. Le Sedute (passo 2, scheda «come progettata») usano la chiave 'P'.
  const bw =
    plan.showChanges === false || !plan.base || !plan.base.w ? null : plan.base.w[plan._asDesigned ? 'P' : w] || null;
  const rows = s.blocks.map((b) => {
    let r;
    if (b.type === 'ex') r = resolveEx(plan, b, w, info, lib, spec, String(++n));
    else if (b.type === 'group') r = resolveGroup(plan, b, w, info, lib, String(++n));
    else r = { kind: 'text', blockId: b.id, title: b.title, body: b.body, vis: b.vis };
    if (plan.showChanges !== false) {
      const auto = bw ? (!(b.id in bw) ? 'new' : bw[b.id] !== rowSig(r) ? 'changed' : null) : null;
      r.chg = b.red === false ? null : b.red === true && !auto ? 'manual' : auto;
    }
    return r;
  });
  const out = { id: s.id, name: s.name, note: s.note || '', noteCoach: s.noteCoach || '', rows };
  out.sets = rows.reduce(
    (a, r) => a + (r.kind === 'ex' ? (r.cardio ? 0 : r.sets) : r.kind === 'group' ? r.sets * r.items.length : 0),
    0,
  );
  out.minutes = sessionMinutes(rows, plan.params);
  return out;
}

// ciò che il paziente legge di una riga: se cambia, la riga è «cambiata».
// Le variabili di vars.js entrano solo se ci sono: le firme delle schede fatte prima restano le stesse.
const withVars = (r, arr) => {
  const v = varSig(r);
  return v ? [...arr, v] : arr;
};
function rowSig(r) {
  if (r.kind === 'ex')
    return JSON.stringify(
      withVars(r, [r.name, r.sets, r.reps, r.rest, r.rir, r.noteClient, ...(r.intensity ? [r.intensity] : [])]),
    );
  if (r.kind === 'group')
    return JSON.stringify([
      r.sets,
      r.rest,
      r.noteClient,
      r.items.map((it) => withVars(it, [it.name, it.reps, it.rir, it.noteClient])),
    ]);
  return JSON.stringify([r.title, r.body, r.vis]);
}
// fotografia di una scheda per il rosso della scheda che parte da lei: per ogni settimana (e 'P' = come progettata) blocco → firma
export function changeBase(plan, lib) {
  const snap = (pl, w) => {
    const o = {};
    for (const sess of pl.sessions)
      for (const r of resolveSession({ ...pl, base: null }, sess, w, lib).rows) o[r.blockId] = rowSig(r);
    return o;
  };
  const w = {};
  for (const k of weekList(plan.params)) w[k] = snap(plan, k);
  w.P = snap(withoutOverrides(plan), '1');
  return { at: plan.date || '', w };
}
// quante righe sono in rosso in tutta la scheda (righe della pagina Professionista)
export function changesCount(plan, lib) {
  if (plan.showChanges === false) return 0;
  const d = withoutOverrides(plan);
  return d.sessions.reduce((a, sess) => a + resolveSession(d, sess, '1', lib).rows.filter((r) => r.chg).length, 0);
}

export function resolveWeek(plan, w, lib) {
  const info = weekInfo(plan.params, w);
  // nome, durata e date della scheda (phases.js)
  const ph = phaseList(plan).find((x) => x.w === w) || {};
  return {
    w,
    ...info,
    label: ph.label || info.label,
    name: ph.name || '',
    dur: ph.dur,
    start: ph.start || '',
    end: ph.end || '',
    note: (plan.weekNotes && plan.weekNotes[w]) || '',
    sessions: plan.sessions.map((s) => resolveSession(plan, s, w, lib)),
  };
}

// ---------- volume ----------
export function weekVolume(week, lib, params) {
  const vol = {};
  for (const m of MUSCLES) vol[m.id] = { direct: 0, frac: 0, freq: 0 };
  const secW = params.secW === undefined ? 0.5 : params.secW;
  const bySession = [];
  for (const s of week.sessions) {
    const sv = {};
    const add = (e, n) => {
      if (!e) return;
      for (const p of e.p) {
        vol[p].direct += n;
        vol[p].frac += n;
        sv[p] = (sv[p] || 0) + n;
      }
      for (const q of e.s) if (!e.p.includes(q)) vol[q].frac += n * secW;
    };
    for (const r of s.rows) {
      if (r.kind === 'ex' && !r.cardio) add(r, r.sets);
      else if (r.kind === 'group') for (const it of r.items) add(it, r.sets);
    }
    for (const k of Object.keys(sv)) vol[k].freq++;
    bySession.push(sv);
  }
  return { vol, bySession };
}
export function volumeStatus(value, target) {
  if (!target) return 'none';
  if (value < target[0]) return value === 0 ? 'zero' : 'low';
  if (value > target[1]) return 'high';
  return 'ok';
}
export const volOf = (v, params) => (params.countMode === 'diretto' ? v.direct : v.frac);

// ---------- durata stimata ----------
const avg = (r) => (r[0] + r[1]) / 2;
// con il tempo esecutivo una ripetizione dura quanto dice il tempo; serie di riscaldamento e tecniche aggiungono qualche minuto
const secPerRep = (r, params) => (r.tempo ? tempoSec(r.tempo) : params.secPerRep);
export function sessionMinutes(rows, params) {
  let sec = 0;
  for (const r of rows) {
    if (r.kind === 'ex' && r.cardio) sec += r.sets * avg(r.reps) * 60 + params.setupSec;
    else if (r.kind === 'ex')
      sec +=
        r.sets * (avg(r.reps) * secPerRep(r, params) + avg(r.rest)) +
        params.setupSec +
        (r.warm ? r.warm * 60 : 0) +
        techSec(r.tech, r.sets);
    else if (r.kind === 'group') {
      const per = r.items.reduce((a, it) => a + avg(it.reps) * secPerRep(it, params) + 10, 0);
      sec += r.sets * (per + avg(r.rest)) + params.setupSec * r.items.length;
    }
  }
  return sec / 60;
}

// ---------- creazione piano da protocollo ----------
function reId(blocks) {
  return blocks.map((b) => {
    const nb = { ...clone(b), id: uid('b') };
    delete nb.red; // il rosso messo a mano resta nella scheda, non passa a protocolli e copie
    if (nb.items) nb.items = nb.items.map((it) => ({ ...it, id: uid('i') }));
    return nb;
  });
}
// parte generale di una scheda nuova: i testi del protocollo se li ha, altrimenti quelli di partenza (in blocchi, vedi general.js)
function startText(own, def, scale) {
  const base = normText(clone(def || {}), null, scale);
  base.blocks = fitScale(base.blocks, scale);
  if (!own) return base;
  return {
    ...base,
    ...normText(clone(own), null, scale),
    pro: clone((def && def.pro) || base.pro || { name: '', role: '', web: '' }),
  };
}
export function newPlanFromProtocol(protocol, variantId, who, defaultText) {
  const v = protocol.variants.find((x) => x.id === variantId) || protocol.variants[0];
  const params = { ...clone(DEFAULT_PARAMS), ...clone(protocol.params || {}) };
  if (v.spec) params.spec = clone(v.spec);
  return {
    id: uid('plan'),
    v: 1,
    client: { surname: who.surname || '', name: who.name || '' },
    date: who.date,
    protocolId: protocol.id,
    protocolName: protocol.name,
    variant: v.label,
    params,
    profiles: clone(protocol.profiles),
    sessions: v.sessions.map((s) => ({ ...clone(s), id: uid('s'), blocks: reId(s.blocks) })),
    weekNotes: clone(v.weekNotes || protocol.weekNotes || {}),
    // testi generali: quelli del protocollo, se li ha (modificati con «Modifica»); il professionista è sempre quello attuale
    text: startText(protocol.text, defaultText, params.scale),
    ...(protocol.phases && Object.keys(protocol.phases).length ? { phases: clone(protocol.phases) } : {}),
    planNote: '',
    planNoteCoach: '',
    important: '',
    clientView: { ...DEFAULT_CLIENT_VIEW },
  };
}
// Descrizione dei protocolli nati da una scheda: mai il nome del cliente (la libreria viaggia nello spazio del programma, i pazienti no)
export const SAVED_DESC = 'Creato da una scheda personalizzata';
export function scrubProtocols(list) {
  if (!Array.isArray(list)) return list;
  let changed = false;
  const out = list.map((p) => {
    if (p && typeof p.desc === 'string' && /^Creato dal piano\b/i.test(p.desc)) {
      changed = true;
      return { ...p, desc: SAVED_DESC };
    }
    return p;
  });
  return changed ? out : list;
}
// testi generali da tenere in un protocollo: mai l'intestazione del professionista (arriva dallo studio)
// nomi e durate delle schede passano ai protocolli (le date e le schede inviate no: sono del paziente)
const phasesOf = (plan) => (plan.phases && Object.keys(plan.phases).length ? { phases: clone(plan.phases) } : {});
const textOf = (plan) => {
  const t = normText(clone(plan.text || {}), plan.clientView, plan.params && plan.params.scale);
  delete t.pro;
  return t;
};
export function planToProtocol(plan, name) {
  const sessions = plan.sessions.map((s) => ({ ...clone(s), id: uid('s'), blocks: reId(s.blocks) }));
  const params = clone(plan.params);
  params.spec = [];
  return {
    id: uid('prot'),
    name,
    desc: SAVED_DESC,
    params,
    profiles: clone(plan.profiles),
    weekNotes: clone(plan.weekNotes || {}),
    text: textOf(plan),
    ...phasesOf(plan),
    variants: [
      {
        id: 'base',
        label: 'Base',
        spec: clone(plan.params.spec || []),
        sessions,
        weekNotes: clone(plan.weekNotes || {}),
      },
    ],
  };
}
// «Modifica» un protocollo: la scheda aperta senza paziente rimette le sue modifiche nella variante scelta
// (parametri, tipi di progressione e testi sono del protocollo: valgono per tutte le sue varianti)
export function applyPlanToProtocol(protocol, variantId, plan) {
  const v = protocol.variants.find((x) => x.id === variantId) || protocol.variants[0];
  const params = clone(plan.params);
  params.spec = [];
  return {
    ...protocol,
    params,
    profiles: clone(plan.profiles),
    text: textOf(plan),
    phases: undefined,
    ...phasesOf(plan),
    variants: protocol.variants.map((x) =>
      x.id === v.id
        ? {
            ...x,
            spec: clone(plan.params.spec || []),
            weekNotes: clone(plan.weekNotes || {}),
            sessions: clone(plan.sessions),
          }
        : x,
    ),
  };
}

// ---------- operazioni sul piano (immutabili, ritornano un nuovo piano) ----------
export function findBlock(plan, blockId) {
  for (let si = 0; si < plan.sessions.length; si++) {
    const bl = plan.sessions[si].blocks;
    for (let bi = 0; bi < bl.length; bi++)
      if (bl[bi].id === blockId) return { si, bi, block: bl[bi], session: plan.sessions[si] };
  }
  return null;
}
export function findItem(block, itemId) {
  return block.items ? block.items.find((i) => i.id === itemId) : null;
}

export function newExBlock(exId, lib, role, sets = 3) {
  const e = lib.get(exId);
  const r = role || (e && e.role) || (e && e.cat === 'cardio' ? 'cardio' : 'sec812');
  return {
    id: uid('b'),
    type: 'ex',
    exId,
    role: r,
    sets: r === 'cardio' ? 1 : sets,
    noteClient: '',
    noteCoach: '',
    over: {},
    weekNote: {},
  };
}
export function newGroup(kind, lib, exIds) {
  const n = kind === 'superset' ? 2 : kind === 'triset' ? 3 : 4;
  const items = [];
  for (let i = 0; i < n; i++) {
    const id = exIds && exIds[i];
    const e = id ? lib.get(id) : null;
    items.push({
      id: uid('i'),
      exId: id || '',
      role: (e && e.role) || 'iso1015',
      noteClient: '',
      noteCoach: '',
      over: {},
    });
  }
  return {
    id: uid('b'),
    type: 'group',
    kind,
    sets: 3,
    role: 'iso1015',
    noteClient: '',
    noteCoach: '',
    items,
    over: {},
  };
}
export function newTextBlock(title = 'Note', body = '') {
  return { id: uid('b'), type: 'text', title, body, vis: 'client' };
}

export function reduce(plan, a) {
  const p = clone(plan);
  const sess = (id) => p.sessions.find((s) => s.id === id);
  switch (a.type) {
    case 'plan':
      Object.assign(p, a.patch);
      return p;
    case 'batch':
      return (a.actions || []).reduce((acc, x) => reduce(acc, x), plan); // più modifiche in un passo solo (incolla nella griglia)
    case 'client':
      p.client = { ...p.client, ...a.patch };
      return p;
    case 'param': {
      p.params[a.key] = a.value;
      return p;
    }
    case 'target': {
      p.params.targets[a.muscle] = a.value;
      return p;
    }
    case 'level': {
      p.params.level = a.level;
      p.params.targets = targetsForLevel(a.level);
      return p;
    }
    case 'spec': {
      p.params.spec = a.spec;
      return p;
    }
    case 'phase.set':
      return setPhase(p, a.w, a.patch);
    case 'phase.add':
      return addPhase(p);
    case 'phase.delLast':
      return removeLastPhase(p);
    case 'phase.sent':
      return setSent(p, a.w, a.date);
    case 'weekNote': {
      p.weekNotes = p.weekNotes || {};
      if (a.text) p.weekNotes[a.w] = a.text;
      else delete p.weekNotes[a.w];
      return p;
    }
    case 'text': {
      p.text = { ...normText(p.text, p.clientView, p.params.scale), ...a.patch };
      return p;
    }
    case 'cv': {
      p.clientView = { ...p.clientView, ...a.patch };
      return p;
    }
    case 'session.add': {
      const s = {
        id: uid('s'),
        name: a.name || `SEDUTA ${p.sessions.length + 1}`,
        blocks: [],
        note: '',
        noteCoach: '',
      };
      p.sessions.splice(a.index === undefined ? p.sessions.length : a.index, 0, s);
      return p;
    }
    case 'session.addFull': {
      p.sessions.push(a.session);
      return p;
    }
    case 'session.dup': {
      const i = p.sessions.findIndex((s) => s.id === a.id);
      if (i < 0) return p;
      const s = p.sessions[i];
      p.sessions.splice(i + 1, 0, { ...clone(s), id: uid('s'), name: s.name + ' (copia)', blocks: reId(s.blocks) });
      return p;
    }
    case 'session.del': {
      p.sessions = p.sessions.filter((s) => s.id !== a.id);
      return p;
    }
    case 'session.move': {
      const i = p.sessions.findIndex((s) => s.id === a.id);
      const j = i + a.dir;
      if (i < 0 || j < 0 || j >= p.sessions.length) return p;
      const [s] = p.sessions.splice(i, 1);
      p.sessions.splice(j, 0, s);
      return p;
    }
    case 'session.set': {
      const s = sess(a.id);
      if (s) Object.assign(s, a.patch);
      return p;
    }
    case 'block.add': {
      const s = sess(a.sessionId);
      if (!s) return p;
      const idx = a.afterId ? s.blocks.findIndex((b) => b.id === a.afterId) + 1 : s.blocks.length;
      s.blocks.splice(idx, 0, a.block);
      return p;
    }
    case 'block.dup': {
      const f = findBlock(p, a.id);
      if (!f) return p;
      const nb = reId([f.block])[0];
      f.session.blocks.splice(f.bi + 1, 0, nb);
      return p;
    }
    case 'block.del': {
      const f = findBlock(p, a.id);
      if (f) f.session.blocks.splice(f.bi, 1);
      return p;
    }
    case 'block.move': {
      // sposta dentro/tra sedute: a.toSession, a.toIndex
      const f = findBlock(p, a.id);
      const to = sess(a.toSession);
      if (!f || !to) return p;
      const [b] = f.session.blocks.splice(f.bi, 1);
      let idx = a.toIndex;
      if (f.session === to && f.bi < idx) idx -= 1;
      to.blocks.splice(Math.max(0, Math.min(idx, to.blocks.length)), 0, b);
      return p;
    }
    case 'block.step': {
      const f = findBlock(p, a.id);
      if (!f) return p;
      const j = f.bi + a.dir;
      if (j < 0 || j >= f.session.blocks.length) return p;
      const [b] = f.session.blocks.splice(f.bi, 1);
      f.session.blocks.splice(j, 0, b);
      return p;
    }
    case 'block.set': {
      const f = findBlock(p, a.id);
      if (!f) return p;
      const t = a.itemId ? findItem(f.block, a.itemId) : f.block;
      if (t) Object.assign(t, a.patch);
      return p;
    }
    case 'block.over': {
      // eccezione di cella: a.field, a.value (null = ripristina)
      const f = findBlock(p, a.id);
      if (!f) return p;
      const t = a.itemId ? findItem(f.block, a.itemId) : f.block;
      if (!t) return p;
      t.over = t.over || {};
      t.over[a.w] = t.over[a.w] || {};
      if (a.value === null || a.value === undefined) delete t.over[a.w][a.field];
      else t.over[a.w][a.field] = a.value;
      if (!Object.keys(t.over[a.w]).length) delete t.over[a.w];
      return p;
    }
    case 'block.sets': {
      // serie (o giri) di base: valgono per tutte le settimane; il valore scritto in a.w sostituisce un'eventuale eccezione
      const f = findBlock(p, a.id);
      if (!f) return p;
      f.block.sets = Math.max(1, Math.min(30, Math.round(a.sets)));
      if (a.w && f.block.over && f.block.over[a.w]) {
        delete f.block.over[a.w].sets;
        if (!Object.keys(f.block.over[a.w]).length) delete f.block.over[a.w];
      }
      return p;
    }
    case 'block.fixed': {
      // reps / recupero / RIR scritti a mano per TUTTE le settimane (null = torna al tipo di esercizio)
      const f = findBlock(p, a.id);
      if (!f) return p;
      const t = a.itemId ? findItem(f.block, a.itemId) : f.block;
      if (!t) return p;
      t.fixed = t.fixed || {};
      if (a.value === null || a.value === undefined) delete t.fixed[a.field];
      else t.fixed[a.field] = a.value;
      if (!Object.keys(t.fixed).length) delete t.fixed;
      if (a.w && a.value !== null && a.value !== undefined && t.over && t.over[a.w]) {
        delete t.over[a.w][a.field];
        if (!Object.keys(t.over[a.w]).length) delete t.over[a.w];
      }
      return p;
    }
    case 'block.variant': {
      // esercizio del 2° blocco di settimane (a.exId vuoto = stesso esercizio per tutte le settimane)
      const f = findBlock(p, a.id);
      if (!f) return p;
      const t = a.itemId ? findItem(f.block, a.itemId) : f.block;
      if (!t) return p;
      if (a.exId) t.exId2 = a.exId;
      else delete t.exId2;
      return p;
    }
    case 'block.weekNote': {
      const f = findBlock(p, a.id);
      if (!f) return p;
      f.block.weekNote = f.block.weekNote || {};
      if (a.text) f.block.weekNote[a.w] = a.text;
      else delete f.block.weekNote[a.w];
      return p;
    }
    case 'block.exchange': {
      // sostituisce l'esercizio: nel blocco di settimane corrente (exId / exId2)
      const f = findBlock(p, a.id);
      if (!f) return p;
      const t = a.itemId ? findItem(f.block, a.itemId) : f.block;
      if (!t) return p;
      const info = weekInfo(p.params, a.w);
      if (a.scope === 'week') {
        t.over = t.over || {};
        t.over[a.w] = { ...(t.over[a.w] || {}), exId: a.exId };
      } else if (info.variant === 1) t.exId2 = a.exId;
      else {
        t.exId = a.exId;
      }
      return p;
    }
    case 'group.item.add': {
      const f = findBlock(p, a.id);
      if (!f || !f.block.items) return p;
      f.block.items.push({
        id: uid('i'),
        exId: a.exId || '',
        role: a.role || 'iso1015',
        noteClient: '',
        noteCoach: '',
        over: {},
      });
      return p;
    }
    case 'group.item.del': {
      const f = findBlock(p, a.id);
      if (!f || !f.block.items || f.block.items.length <= 2) return p;
      f.block.items = f.block.items.filter((i) => i.id !== a.itemId);
      return p;
    }
    case 'group.make': {
      // raggruppa il blocco con il successivo in una superserie
      const f = findBlock(p, a.id);
      if (!f || f.block.type !== 'ex') return p;
      const next = f.session.blocks[f.bi + 1];
      if (!next || next.type !== 'ex') return p;
      const mk = (b) => ({
        id: uid('i'),
        exId: b.exId,
        exId2: b.exId2,
        role: b.role,
        load: b.load,
        tempo: b.tempo,
        noteClient: b.noteClient || '',
        noteCoach: b.noteCoach || '',
        over: {},
      });
      const g = {
        id: uid('b'),
        type: 'group',
        kind: 'superset',
        sets: f.block.sets,
        role: f.block.role,
        noteClient: '',
        noteCoach: '',
        items: [mk(f.block), mk(next)],
        over: {},
      };
      f.session.blocks.splice(f.bi, 2, g);
      return p;
    }
    case 'group.ungroup': {
      const f = findBlock(p, a.id);
      if (!f || f.block.type !== 'group') return p;
      const exs = f.block.items.map((it) => ({
        id: uid('b'),
        type: 'ex',
        exId: it.exId,
        exId2: it.exId2,
        role: it.role,
        sets: f.block.sets,
        load: it.load,
        tempo: it.tempo,
        noteClient: it.noteClient || '',
        noteCoach: it.noteCoach || '',
        over: {},
        weekNote: {},
      }));
      f.session.blocks.splice(f.bi, 1, ...exs);
      return p;
    }
    case 'profile.wave': {
      if (a.id === 'cardio' && !p.profiles.some((x) => x.id === 'cardio')) p.profiles.push(clone(CARDIO));
      const pr = p.profiles.find((x) => x.id === a.id);
      if (pr) pr.waves[a.week][a.field] = a.value;
      return p;
    }
    case 'profile.add': {
      const src = profilesOf(p).find((x) => x.id === a.from) || p.profiles[0];
      const np = { ...clone(src), id: uid('prof'), name: a.name || `${src.name} (copia)` };
      p.profiles.push(np);
      return p;
    }
    case 'profile.rename': {
      if (a.id === 'cardio' && !p.profiles.some((x) => x.id === 'cardio')) p.profiles.push(clone(CARDIO));
      const pr = p.profiles.find((x) => x.id === a.id);
      if (pr) pr.name = a.name;
      return p;
    }
    case 'profile.del': {
      const used = JSON.stringify(p.sessions).includes(`"role":"${a.id}"`);
      if (used || p.profiles.length <= 1) return p;
      p.profiles = p.profiles.filter((x) => x.id !== a.id);
      return p;
    }
    case 'regen': {
      // ripristina tutti i valori scritti in una scheda sola (torna ai valori del motore); a.fixed = toglie anche reps, recupero e RIR «per tutte le schede»
      const clean = (o) => {
        if (!o) return;
        if (o.over) {
          for (const w of Object.keys(o.over)) {
            for (const k of OVER_VALUES) delete o.over[w][k];
            if (!Object.keys(o.over[w]).length) delete o.over[w];
          }
        }
        if (a.fixed) delete o.fixed;
      };
      for (const s of p.sessions)
        for (const b of s.blocks) {
          clean(b);
          if (b.items) b.items.forEach(clean);
        }
      return p;
    }
    case 'log.set': {
      p.log = setEntry(p.log, {
        w: a.w,
        sid: a.sid,
        key: a.key,
        id: a.id,
        nm: a.nm,
        sets: a.sets,
        n: a.n,
        today: a.today,
      });
      return p;
    }
    case 'log.date': {
      p.log = setDate(p.log, a.w, a.sid, a.d);
      return p;
    }
    default:
      return p;
  }
}

// valori che si possono scrivere in una scheda sola (oltre all'esercizio diverso e alle note automatiche nascoste)
const OVER_VALUES = ['sets', 'reps', 'rest', 'rir', ...VAR_KEYS];
export function countOverrides(plan) {
  let n = 0;
  for (const s of plan.sessions)
    for (const b of s.blocks) {
      const scan = (o) => {
        if (!o || !o.over) return;
        for (const w of Object.keys(o.over)) for (const k of OVER_VALUES) if (o.over[w][k] !== undefined) n++;
      };
      scan(b);
      if (b.items) b.items.forEach(scan);
    }
  return n;
}

// la scheda «come l'hai progettata»: senza le modifiche di una sola settimana e senza specializzazioni
// (è quello che si vede nella pagina Professionista; le settimane vere stanno in «Settimane»)
export function withoutOverrides(plan) {
  const strip = (o) => {
    const { over, ...rest } = o;
    return rest;
  };
  return {
    ...plan,
    _asDesigned: true, // per il rosso: si confronta con la scheda di partenza «come progettata»
    params: { ...plan.params, spec: [] },
    sessions: plan.sessions.map((s) => ({
      ...s,
      blocks: s.blocks.map((b) => {
        const nb = strip(b);
        if (nb.items) nb.items = nb.items.map(strip);
        return nb;
      }),
    })),
  };
}

// quante settimane hanno modifiche a mano su un blocco (o su un suo esercizio): [{w, fields}]
export function overrideWeeks(b) {
  const out = {};
  const scan = (o) => {
    if (o && o.over)
      for (const w of Object.keys(o.over)) {
        const ks = Object.keys(o.over[w]);
        if (ks.length) out[w] = [...new Set([...(out[w] || []), ...ks])];
      }
  };
  scan(b);
  if (b.items) b.items.forEach(scan);
  return Object.entries(out)
    .map(([w, fields]) => ({ w, fields }))
    .sort((a, b2) => (a.w === 'D' ? 99 : Number(a.w)) - (b2.w === 'D' ? 99 : Number(b2.w)));
}

// quanti valori (reps, recupero, RIR) sono stati scritti a mano «per tutte le settimane»
export function countFixed(plan) {
  let n = 0;
  for (const s of plan.sessions)
    for (const b of s.blocks) {
      const scan = (o) => {
        if (o && o.fixed) n += Object.keys(o.fixed).length;
      };
      scan(b);
      if (b.items) b.items.forEach(scan);
    }
  return n;
}

// nome file coerente col software dieta: "ALLENAMENTO - COGNOME NOME - AAAA MM";
// con una scheda sola (`week` = '1', '2'… o 'D') si aggiunge " - SCHEDA 1", " - SCARICO" o il nome dato alla scheda
export function planFileName(plan, week) {
  const who = `${plan.client.surname || ''} ${plan.client.name || ''}`.trim().toUpperCase() || 'COGNOME NOME';
  const d = (plan.date || '').slice(0, 7).replace('-', ' ');
  return `ALLENAMENTO - ${who} - ${d}${phaseFileSuffix(plan, week)}`;
}
