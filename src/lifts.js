// Registro carichi e ripetizioni: cosa è stato fatto davvero, seduta per seduta, e come cambia nel tempo.
// Funzioni pure (nessuna dipendenza dal browser): le usa la parte allenamento e le prova test/lifts.test.mjs.
// I dati stanno DENTRO il piano di allenamento del paziente (plan.log): quindi solo sul dispositivo e nei file di copia, mai nella libreria.
//
// plan.log = { v: 1, s: { [settimana]: { [idSeduta]: { d: 'AAAA-MM-GG', ex: { [chiave]: { id, nm, sets: [[kg, reps], …], n } } } } } }
//   chiave = id del blocco, oppure «idBlocco:idEsercizio» per gli esercizi dentro una superserie/circuito
//   id/nm = esercizio svolto davvero (id e nome in quel momento): lo storico per esercizio resta valido anche se poi la scheda cambia
//   kg o ripetizioni possono mancare (esercizi a corpo libero: solo ripetizioni)

export const LOG_VERSION = 1;
export const MAX_SETS = 30;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (d) => typeof d === 'string' && ISO.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00'));

// ============================================================== numeri
const num = (s) => {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  if (s == null) return null;
  const t = String(s).trim().replace(/\s+/g, '').replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : null;
};
// carico in kg: fino a due decimali (2,5 · 62,5 · 1,25), da 0 a 1000
export const parseKg = (s) => {
  const n = num(s);
  return n != null && n >= 0 && n <= 1000 ? Math.round(n * 100) / 100 : null;
};
// ripetizioni: numero intero da 0 a 100
export const parseReps = (s) => {
  const n = num(s);
  return n != null && n >= 0 && n <= 100 ? Math.round(n) : null;
};
export const fmtKg = (n) => (n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));

// 1RM stimato con la formula di Epley: kg × (1 + ripetizioni/30). Affidabile con poche ripetizioni (fino a circa 10–12): oltre non si calcola.
// Con una sola ripetizione il carico stesso è già il massimale.
export const e1rm = (kg, reps) =>
  kg > 0 && reps >= 1 && reps <= 12 ? Math.round((reps === 1 ? kg : kg * (1 + reps / 30)) * 10) / 10 : null;

// ============================================================== serie
const cleanSet = (x) => {
  const a = Array.isArray(x) ? x : [];
  const kg = parseKg(a[0]);
  const reps = parseReps(a[1]);
  return [kg, reps];
};
const filled = (s) => s[0] != null || s[1] != null;
// elenco di serie pulito: coppie [kg, ripetizioni], senza righe vuote in fondo
export function normSets(sets) {
  const out = (Array.isArray(sets) ? sets : []).slice(0, MAX_SETS).map(cleanSet);
  while (out.length && !filled(out[out.length - 1])) out.pop();
  return out;
}

// riepilogo di una seduta per un esercizio
export function statsOf(sets) {
  const ss = normSets(sets);
  const done = ss.filter(filled);
  const withLoad = ss.filter((s) => s[0] > 0);
  let top = null; // la serie «migliore»: la più alta per 1RM stimato (o, senza carico, per ripetizioni)
  let best = -1;
  for (const [kg, reps] of ss) {
    const v = kg > 0 ? (e1rm(kg, reps) != null ? e1rm(kg, reps) : kg / 1000) : (reps || 0) / 1e6;
    if (v > best && (kg != null || reps != null)) {
      best = v;
      top = { kg, reps };
    }
  }
  const e = withLoad.reduce((m, [kg, reps]) => Math.max(m, e1rm(kg, reps) || 0), 0);
  return {
    n: done.length,
    top,
    e1rm: e > 0 ? e : null,
    kgMax: withLoad.length ? Math.max(...withLoad.map((s) => s[0])) : null,
    repsMax: done.length ? Math.max(...done.map((s) => s[1] || 0)) : null,
    volume: Math.round(ss.reduce((v, [kg, reps]) => v + (kg > 0 && reps > 0 ? kg * reps : 0), 0)),
    bodyweight: withLoad.length === 0,
  };
}

// ============================================================== struttura del registro
export const emptyLog = () => ({ v: LOG_VERSION, s: {} });

export function normLog(x) {
  const out = emptyLog();
  const s = x && typeof x === 'object' && x.s && typeof x.s === 'object' ? x.s : {};
  for (const [w, sess] of Object.entries(s)) {
    if (!sess || typeof sess !== 'object') continue;
    for (const [sid, v] of Object.entries(sess)) {
      if (!v || typeof v !== 'object') continue;
      const ex = {};
      for (const [k, e] of Object.entries(v.ex && typeof v.ex === 'object' ? v.ex : {})) {
        if (!e || typeof e !== 'object') continue;
        const sets = normSets(e.sets);
        const n = typeof e.n === 'string' ? e.n.slice(0, 500) : '';
        if (!sets.length && !n.trim()) continue;
        ex[k] = {
          id: typeof e.id === 'string' ? e.id : '',
          nm: typeof e.nm === 'string' ? e.nm.slice(0, 120) : '',
          sets,
          n,
        };
      }
      const d = isDate(v.d) ? v.d : '';
      if (!Object.keys(ex).length && !d) continue;
      (out.s[w] = out.s[w] || {})[sid] = { d, ex };
    }
  }
  return out;
}

export const hasLog = (log) =>
  !!log &&
  Object.values(log.s || {}).some((sess) =>
    Object.values(sess || {}).some((v) => v && v.ex && Object.keys(v.ex).length),
  );
export const getSession = (log, w, sid) => (log && log.s && log.s[w] && log.s[w][sid]) || null;
export const getEntry = (log, w, sid, key) => {
  const s = getSession(log, w, sid);
  return (s && s.ex && s.ex[key]) || null;
};

const copyLog = (log) => normLog(log);
const prune = (m, w, sid) => {
  const s = m.s[w] && m.s[w][sid];
  if (s && !s.d && !Object.keys(s.ex).length) delete m.s[w][sid];
  if (m.s[w] && !Object.keys(m.s[w]).length) delete m.s[w];
};

// scrive (o cancella, se vuoto) ciò che è stato fatto in un esercizio. Se la seduta non ha ancora una data si mette quella di oggi.
export function setEntry(log, { w, sid, key, id = '', nm = '', sets, n = '', today }) {
  const m = copyLog(log);
  const ss = normSets(sets);
  const note = String(n || '').slice(0, 500);
  const sess = (m.s[w] = m.s[w] || {});
  const cur = (sess[sid] = sess[sid] || { d: '', ex: {} });
  if (!ss.length && !note.trim()) delete cur.ex[key];
  else {
    cur.ex[key] = { id, nm, sets: ss, n: note };
    if (!cur.d && isDate(today)) cur.d = today;
  }
  prune(m, w, sid);
  return m;
}
export function setDate(log, w, sid, d) {
  const m = copyLog(log);
  const sess = (m.s[w] = m.s[w] || {});
  const cur = (sess[sid] = sess[sid] || { d: '', ex: {} });
  cur.d = isDate(d) ? d : '';
  prune(m, w, sid);
  return m;
}

// ============================================================== storico
// ordine delle schede ('1', '2'… 'D'); dentro una scheda le settimane successive hanno chiave '3.2', '3.3'…
const WEEK_ORDER = (w) => {
  const [a, b] = String(w).split('.');
  return (a === 'D' ? 99 : parseInt(a, 10) || 0) * 1000 + (Number(b) || 1);
};
const keyOf = (c) =>
  `${(c && c.surname) || ''} ${(c && c.name) || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
export const clientKey = keyOf;

// tutte le voci registrate nei piani di un paziente (o di tutti, se manca il nome), in ordine di data: [{ d, planId, w, sid, key, ex, nm, sets, n }]
export function collect(plans, who) {
  const want = who == null ? null : typeof who === 'string' ? keyOf({ surname: who }) : keyOf(who);
  const out = [];
  for (const p of plans || []) {
    if (!p || !p.log) continue;
    if (want !== null && keyOf(p.client) !== want) continue;
    const log = normLog(p.log);
    for (const [w, sess] of Object.entries(log.s))
      for (const [sid, v] of Object.entries(sess))
        for (const [key, e] of Object.entries(v.ex))
          out.push({
            d: v.d,
            planId: p.id,
            planDate: p.date || '',
            w,
            sid,
            key,
            ex: e.id,
            nm: e.nm,
            sets: e.sets,
            n: e.n,
          });
  }
  return out.sort(
    (a, b) =>
      (a.d || '9999').localeCompare(b.d || '9999') ||
      a.planDate.localeCompare(b.planDate) ||
      WEEK_ORDER(a.w) - WEEK_ORDER(b.w),
  );
}

// le sedute di un esercizio con data, dalla più vecchia alla più recente, ciascuna con il suo riepilogo
export function historyOf(entries, exId) {
  return entries
    .filter((e) => e.ex === exId && e.d && normSets(e.sets).length)
    .map((e) => ({ ...e, stats: statsOf(e.sets) }));
}

// l'ultima volta che l'esercizio è stato fatto prima di una data (e non nella stessa cella)
export function lastBefore(entries, exId, d, self) {
  const h = historyOf(entries, exId).filter(
    (e) => e.d < d && !(self && e.planId === self.planId && e.w === self.w && e.sid === self.sid && e.key === self.key),
  );
  return h.length ? h[h.length - 1] : null;
}

export const METRICS = {
  e1rm: {
    id: 'e1rm',
    label: '1RM stimato',
    unit: 'kg',
    dec: 1,
    hint: 'Formula di Epley sulla serie migliore: affidabile fino a circa 10–12 ripetizioni.',
  },
  kg: { id: 'kg', label: 'Carico più alto', unit: 'kg', dec: 1, hint: 'Il carico maggiore usato in una serie.' },
  vol: { id: 'vol', label: 'Volume', unit: 'kg', dec: 0, hint: 'Somma di carico × ripetizioni di tutte le serie.' },
  reps: {
    id: 'reps',
    label: 'Ripetizioni (serie migliore)',
    unit: 'rip',
    dec: 0,
    hint: 'Per i movimenti a corpo libero: le ripetizioni della serie migliore.',
  },
};
const valueOf = (h, metric) =>
  metric === 'e1rm'
    ? h.stats.e1rm
    : metric === 'kg'
      ? h.stats.kgMax
      : metric === 'vol'
        ? h.stats.volume > 0
          ? h.stats.volume
          : null
        : h.stats.repsMax;
// metrica di partenza: 1RM stimato se c'è almeno un carico con poche ripetizioni, altrimenti il carico più alto, altrimenti le ripetizioni
export function defaultMetric(history) {
  if (history.some((h) => h.stats.e1rm != null)) return 'e1rm';
  if (history.some((h) => h.stats.kgMax != null)) return 'kg';
  return 'reps';
}
// punti del grafico: una sola voce per giorno (se nello stesso giorno ci sono due sedute vale la migliore)
export function seriesOf(history, metric) {
  const by = new Map();
  for (const h of history) {
    const v = valueOf(h, metric);
    if (v == null) continue;
    const cur = by.get(h.d);
    if (!cur || v > cur.v) by.set(h.d, { id: `${h.planId}:${h.w}:${h.sid}:${h.key}`, d: h.d, v });
  }
  return [...by.values()].sort((a, b) => a.d.localeCompare(b.d));
}
export const changeOf = (series) => {
  if (!series.length) return null;
  const first = series[0];
  const last = series[series.length - 1];
  return {
    n: series.length,
    first,
    last,
    d: series.length > 1 ? last.v - first.v : null,
    pct: series.length > 1 && first.v ? ((last.v - first.v) / first.v) * 100 : null,
  };
};

// Suggerimento di progressione («doppia progressione»): se l'ultima volta tutte le serie hanno raggiunto o superato il massimo delle ripetizioni previste
// con lo stesso carico, si può valutare un piccolo aumento (le linee guida ACSM indicano il 2–10%). Decide sempre il professionista.
export function progressHint(prev, reps) {
  if (!prev || !reps || !(reps[1] > 0)) return null;
  const ss = normSets(prev.sets).filter((s) => s[0] > 0 && s[1] != null);
  if (ss.length < 2) return null;
  const kg = ss[0][0];
  if (!ss.every((s) => s[0] === kg && s[1] >= reps[1])) return null;
  return {
    kg,
    reps: reps[1],
    text: `L’ultima volta tutte le serie sono arrivate a ${reps[1]} ripetizioni o più con ${fmtKg(kg)} kg: se la tecnica è buona puoi valutare un piccolo aumento di carico (circa 2–10%).`,
  };
}
