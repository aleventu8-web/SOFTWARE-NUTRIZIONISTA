// Fatturato del professionista: incassi di ogni mese per anno, guadagni extra non tassati, spese extra, tasse e contributi
// stimati (regime forfettario e cassa di previdenza, di serie quella dei biologi: ENPAB). Funzioni pure, senza DOM: si provano in Node.
// DATI PERSONALI: chiave studio.fatt.v1, solo sul dispositivo e nelle copie protette da password; mai nello spazio del programma (db).
// È una stima per orientarsi: i versamenti veri li calcola il commercialista.

export const FATT_KEY = 'studio.fatt.v1';
export const MONTHS = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];
export const MONTHS3 = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

// soglie di legge (valori 2026): forfettario fino a 85.000 € di incassi; compensi sportivi dilettantistici esenti da IRPEF
// fino a 15.000 € l'anno, con contributi INPS dovuti sopra i 5.000 €
export const SOGLIA_FORF = 85000;
export const SOGLIA_SPORT = 15000;
export const SOGLIA_SPORT_INPS = 5000;

// impostazioni fiscali di partenza (si cambiano nella pagina): forfettario 78% (attività dei biologi), imposta sostitutiva 5% nei
// primi cinque anni, poi 15%; ENPAB 2026: soggettivo 15% del reddito (minimo 1.309 €), integrativo 4% (minimo 106 €), maternità 103,29 €
export const DEFAULT_TAX = {
  coeff: 78, // coefficiente di redditività (%)
  rate: 5, // imposta sostitutiva (%): 5 per le nuove attività nei primi 5 anni, poi 15
  start: '', // anno di apertura della partita IVA: con l'aliquota al 5%, dal sesto anno si passa da solo al 15%
  cassa: 'ENPAB', // nome della cassa (solo per le etichette)
  sogg: 15, // contributo soggettivo (% del reddito)
  soggMin: 1309, // contributo soggettivo minimo (€; 654,50 in misura ridotta; 0 = non applicare)
  integr: 4, // contributo integrativo (% addebitato in fattura)
  integrMin: 106, // contributo integrativo minimo (€; 0 = non applicare)
  incl4: true, // gli incassi scritti comprendono già il 4% integrativo
  mat: 103.29, // contributo di maternità (€ l'anno)
  deduct: true, // i contributi (soggettivo e maternità) si sottraggono dal reddito su cui si paga l'imposta
};

export const EXTRA_KINDS = [
  ['sport', 'Compenso sportivo'],
  ['altro', 'Altro'],
];
export const SPESA_KINDS = [
  ['affitto', 'Affitto o quota dello studio'],
  ['attrezzi', 'Attrezzatura e strumenti'],
  ['formazione', 'Formazione e corsi'],
  ['mkt', 'Pubblicità e marketing'],
  ['software', 'Software e abbonamenti'],
  ['commercialista', 'Commercialista'],
  ['viaggi', 'Viaggi e trasferte'],
  ['altro', 'Altro'],
];
const EXTRA_BY = Object.fromEntries(EXTRA_KINDS);
const SPESA_BY = Object.fromEntries(SPESA_KINDS);
export const kindLabel = (list, k) => (list.find(([id]) => id === k) || [0, ''])[1];

const r2 = (n) => Math.round(n * 100) / 100;
const fin = (n) => typeof n === 'number' && Number.isFinite(n);
const numIn = (x, lo, hi, fb) => {
  const n = typeof x === 'number' ? x : parseFloat(String(x == null ? '' : x).replace(',', '.'));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : fb;
};
const str = (x, n = 120) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const isYear = (y) => /^\d{4}$/.test(String(y)) && +y >= 1990 && +y <= 2100;
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

// «2.857», «2857,50», «€ 1.200», «1200.5» → numero (≥ 0) con due decimali; vuoto o non valido → null
export function parseEuro(s) {
  if (fin(s)) return s >= 0 ? r2(s) : null;
  let t = String(s == null ? '' : s).replace(/[€\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = parseFloat(t);
  return Number.isFinite(n) ? r2(n) : null;
}
// 2857 → «2.857 €»; con dec = 2 → «2.857,00 €»
export const fmtEur = (n, dec = 0) =>
  fin(n)
    ? `${n.toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: true })} €`
    : '—';
// numero per i campi da modificare: 2857.5 → «2.857,5»
export const fmtIn = (n) => (fin(n) ? n.toLocaleString('it-IT', { maximumFractionDigits: 2, useGrouping: true }) : '');
export const fmtPct = (p) => `${(Math.round(p * 1000) / 10).toLocaleString('it-IT')}%`;

let seq = 0;
export const newId = (p = 'f') =>
  `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const normItem = (x, kinds, pfx) => {
  if (!x || typeof x !== 'object') return null;
  const v = parseEuro(x.v);
  if (v == null) return null;
  return {
    id: typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : newId(pfx),
    d: isDay(x.d) ? x.d : '',
    t: str(x.t),
    v,
    k: kinds[x.k] ? x.k : 'altro',
  };
};
export const emptyYear = () => ({ m: Array(12).fill(null), extra: [], spese: [] });
export function normYear(y) {
  const o = emptyYear();
  if (!y || typeof y !== 'object') return o;
  if (Array.isArray(y.m))
    for (let i = 0; i < 12; i++) o.m[i] = y.m[i] == null || y.m[i] === '' ? null : parseEuro(y.m[i]);
  o.extra = (Array.isArray(y.extra) ? y.extra : [])
    .map((x) => normItem(x, EXTRA_BY, 'e'))
    .filter(Boolean)
    .slice(0, 500);
  o.spese = (Array.isArray(y.spese) ? y.spese : [])
    .map((x) => normItem(x, SPESA_BY, 's'))
    .filter(Boolean)
    .slice(0, 1000);
  return o;
}
export function normTax(t) {
  const d = DEFAULT_TAX;
  const x = t && typeof t === 'object' ? t : {};
  const start = isYear(x.start) ? String(x.start) : '';
  return {
    coeff: numIn(x.coeff, 1, 100, d.coeff),
    rate: numIn(x.rate, 0, 50, d.rate),
    start,
    cassa: str(x.cassa, 30) || d.cassa,
    sogg: numIn(x.sogg, 0, 50, d.sogg),
    soggMin: numIn(x.soggMin, 0, 20000, d.soggMin),
    integr: numIn(x.integr, 0, 20, d.integr),
    integrMin: numIn(x.integrMin, 0, 20000, d.integrMin),
    incl4: x.incl4 !== false,
    mat: numIn(x.mat, 0, 5000, d.mat),
    deduct: x.deduct !== false,
  };
}
// accetta qualunque cosa (file vecchi, incompleti) e restituisce un fatturato valido
export function normFatt(f) {
  const out = { v: 1, years: {}, tax: normTax(f && f.tax) };
  const ys = f && typeof f === 'object' && f.years && typeof f.years === 'object' ? f.years : {};
  for (const y of Object.keys(ys)) if (isYear(y)) out.years[y] = normYear(ys[y]);
  return out;
}
export const yearsOf = (f, extra = []) =>
  [...new Set([...Object.keys(f.years), ...extra.map(String)])].filter(isYear).sort();
export const yearOf = (f, y) => f.years[String(y)] || emptyYear();

const sum = (a) => a.reduce((s, x) => s + (fin(x) ? x : 0), 0);
// aliquota dell'imposta sostitutiva per quell'anno: al 5% solo nei primi cinque anni dall'apertura (se l'anno di apertura è scritto)
export function rateFor(year, tax) {
  if (tax.start && tax.rate < 15 && +year >= +tax.start + 5) return 15;
  return tax.rate;
}

// Conto dell'anno: incassi (senza extra) → reddito forfettario → contributi alla cassa → imposta sostitutiva → netto.
// Gli importi minimi della cassa valgono solo per gli anni con incassi.
export function calcYear(yr, tax0, year) {
  const tax = normTax(tax0);
  const y = yr && Array.isArray(yr.m) ? yr : emptyYear();
  const F = r2(sum(y.m));
  const E = r2(sum((y.extra || []).map((x) => x.v)));
  const S = r2(sum((y.spese || []).map((x) => x.v)));
  const sport = r2(sum((y.extra || []).filter((x) => x.k === 'sport').map((x) => x.v)));
  const months = y.m.filter((v) => fin(v)).length;
  const has = F > 0;
  const r4 = tax.integr / 100;
  const i0 = tax.incl4 ? (F * r4) / (1 + r4) : F * r4; // integrativo sugli incassi
  const I = has ? Math.max(i0, tax.integrMin) : 0;
  const C = tax.incl4 ? F - i0 : F; // compensi senza il 4%
  const RL = (C * tax.coeff) / 100; // reddito forfettario
  const SO = has ? Math.max((RL * tax.sogg) / 100, tax.soggMin) : 0; // soggettivo
  const MAT = has ? tax.mat : 0;
  const DED = tax.deduct ? SO + MAT : 0; // contributi che si sottraggono dal reddito
  const IMP = Math.max(0, RL - DED); // reddito su cui si paga l'imposta
  const rate = rateFor(year || new Date().getFullYear(), tax);
  const IS = (IMP * rate) / 100;
  const T = IS + SO + I + MAT; // tasse e contributi
  const N = F - T + E - S; // netto dell'anno
  return {
    F,
    E,
    S,
    sport,
    months,
    I: r2(I),
    C: r2(C),
    RL: r2(RL),
    SO: r2(SO),
    MAT: r2(MAT),
    DED: r2(DED),
    IMP: r2(IMP),
    rate,
    IS: r2(IS),
    T: r2(T),
    N: r2(N),
    perMonth: r2(N / 12),
    setAside: has ? T / F : 0, // quota di ogni incasso da mettere da parte per tasse e contributi
    soggAtMin: has && tax.soggMin > 0 && (RL * tax.sogg) / 100 < tax.soggMin,
    integrAtMin: has && tax.integrMin > 0 && i0 < tax.integrMin,
    total: r2(F + E), // incassi più guadagni extra (la riga «Totale» del confronto)
  };
}

// Proiezione dell'anno in corso: media dei mesi già scritti (fino al mese attuale) per dodici mesi.
// Servono almeno due mesi scritti, altrimenti null.
export function projectYear(yr, monthIdx) {
  const y = yr && Array.isArray(yr.m) ? yr : emptyYear();
  const upto = y.m.slice(0, Math.max(0, Math.min(11, monthIdx)) + 1).filter((v) => fin(v));
  if (upto.length < 2) return null;
  return r2((sum(upto) / upto.length) * 12);
}

// spese per categoria, dalla più alta
export function speseByKind(yr) {
  const by = {};
  for (const x of (yr && yr.spese) || []) by[x.k] = (by[x.k] || 0) + x.v;
  return SPESA_KINDS.filter(([k]) => by[k] > 0)
    .map(([k, l]) => ({ k, label: l, v: r2(by[k]) }))
    .sort((a, b) => b.v - a.v);
}

// ---- modifiche (restituiscono un fatturato nuovo; chi chiama lo salva) ----
const withYear = (f, y, fn) => ({ ...f, years: { ...f.years, [String(y)]: fn(normYear(f.years[String(y)])) } });
export const setMonth = (f, y, i, v) =>
  withYear(f, y, (o) => {
    const m = [...o.m];
    m[i] = v == null || v === '' ? null : parseEuro(v);
    return { ...o, m };
  });
export const addItem = (f, y, list, item) =>
  withYear(f, y, (o) => ({
    ...o,
    [list]: [
      ...o[list],
      { id: newId(list === 'extra' ? 'e' : 's'), d: '', t: '', v: 0, k: list === 'extra' ? 'altro' : 'altro', ...item },
    ],
  }));
export const setItem = (f, y, list, id, patch) =>
  withYear(f, y, (o) => ({ ...o, [list]: o[list].map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
export const dropItem = (f, y, list, id) =>
  withYear(f, y, (o) => ({ ...o, [list]: o[list].filter((x) => x.id !== id) }));
export const addYear = (f, y) =>
  isYear(y) && !f.years[String(y)] ? { ...f, years: { ...f.years, [String(y)]: emptyYear() } } : f;
export const dropYear = (f, y) => {
  const years = { ...f.years };
  delete years[String(y)];
  return { ...f, years };
};
export const setTax = (f, patch) => ({ ...f, tax: normTax({ ...f.tax, ...patch }) });
