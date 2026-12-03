// vars.js — le variabili dell'esercizio oltre a serie, ripetizioni, recupero e RIR/RPE:
// carico (kg o % di 1RM), tempo esecutivo, tecnica di intensità, serie di riscaldamento e, per il cardio,
// zona, frequenza cardiaca, velocità, pendenza e intervalli (HIIT).
//
// Dove stanno: per tutte le schede come proprietà del blocco (b.load, b.tempo, b.tech…, negli esercizi dei gruppi it.load e it.tempo);
// per una scheda sola in b.over[w] con lo stesso nome (come serie, ripetizioni, recupero e RIR). Le schede fatte prima non le hanno:
// tutto resta com'era finché non le scrivi (stessi PDF, stessa durata stimata, stesso rosso delle modifiche).
// Modulo puro: niente React né DOM.

const ND = '–';
const round2 = (x) => Math.round(x * 100) / 100;
// numero all'italiana: 22,5
export const nf = (x) => String(round2(x)).replace('.', ',');
const rng = (r) => (r[0] === r[1] ? nf(r[0]) : `${nf(r[0])}${ND}${nf(r[1])}`);
const nums = (s) =>
  (
    String(s)
      .replace(/[−—–]/g, '-')
      .match(/\d+(?:[.,]\d+)?/g) || []
  ).map((x) => parseFloat(x.replace(',', '.')));
// intervallo «a–b» (o un numero solo) entro [min, max]; null se non va
function rangeIn(s, min, max) {
  const m = nums(s);
  if (!m.length) return null;
  const a = m[0];
  const b = m.length > 1 ? m[1] : a;
  const r = a <= b ? [a, b] : [b, a];
  return r[0] >= min && r[1] <= max ? r.map(round2) : null;
}

// Quello che si scrive in una casella: '' = togli il valore, null = non valido (la casella si colora e torna com'era).
export const CLEAR = '';
export const isClear = (v) => v === CLEAR || v === undefined || v === null;

// variabili che si possono cambiare in una scheda sola (oltre a sets, reps, rest, rir ed exId)
export const VAR_KEYS = ['load', 'tempo', 'tech', 'warm', 'zone', 'hr', 'speed', 'incline', 'hiit', 'intensity'];
export const STRENGTH_KEYS = ['load', 'tempo', 'tech', 'warm'];
export const CARDIO_KEYS = ['zone', 'hr', 'speed', 'incline', 'hiit', 'intensity'];
export const ITEM_KEYS = ['load', 'tempo']; // negli esercizi di superserie, triserie e circuiti

// ---------- carico ----------
// { u: 'kg' | '%', v: [da, a], step?: quanto aumenta a ogni scheda (stessa unità) }
// Senza «%» né «kg» vale l'unità di prima (`prev`): scrivendo 72,5 su un 70% 1RM resta una percentuale.
export function parseLoad(s, prev) {
  const t = String(s == null ? '' : s).trim();
  if (!t) return CLEAR;
  if (/['"’”″′]|min|sec/i.test(t)) return null; // è un recupero (es. 90", 2'), non un carico
  const pct = /%|1\s*rm|\brm\b|massimal/i.test(t) || (prev === '%' && !/kg|chil/i.test(t));
  const v = rangeIn(t.replace(/\b1\s*rm\b/gi, ' '), 0, pct ? 150 : 1000);
  if (!v || v[1] <= 0) return null;
  return { u: pct ? '%' : 'kg', v };
}
export const fmtLoad = (l) => (!l || !l.v ? '' : l.u === '%' ? `${rng(l.v)}% 1RM` : `${rng(l.v)} kg`);
// come si scrive nella casella (più corto): «60», «70%»
export const loadInput = (l) => (!l || !l.v ? '' : l.u === '%' ? `${rng(l.v)}%` : rng(l.v));
export const fmtStep = (l) =>
  l && l.step ? `${l.step > 0 ? '+' : '−'}${nf(Math.abs(l.step))}${l.u === '%' ? '%' : ' kg'} a scheda` : '';
// carico di una scheda: con l'aumento a scheda, la scheda n vale da + aumento × (n − 1); lo scarico tiene il carico dell'ultima scheda
export function loadAt(l, n) {
  if (!l || !l.v) return null;
  const k = l.step ? Math.max(0, (n || 1) - 1) : 0;
  return { u: l.u, v: l.v.map((x) => Math.max(0, round2(x + (l.step || 0) * k))) };
}
// carico in kg da una percentuale e dal 1RM stimato (arrotondato a 0,5 kg)
export const kgFromPct = (pct, oneRm) => (oneRm > 0 ? Math.round((pct / 100) * oneRm * 2) / 2 : null);

// ---------- tempo esecutivo ----------
// «3-1-1-0»: secondi di discesa (eccentrica), pausa in basso, salita (concentrica), pausa in alto; X = più veloce possibile
export function parseTempo(s) {
  const t = String(s == null ? '' : s)
    .trim()
    .toUpperCase();
  if (!t) return CLEAR;
  const parts = /[-/\s.,:]/.test(t) ? t.split(/[-/\s.,:]+/).filter(Boolean) : t.split('');
  if (parts.length < 3 || parts.length > 4 || !parts.every((p) => /^(\d{1,2}|X)$/.test(p))) return null;
  return (parts.length === 3 ? [...parts, '0'] : parts).map((p) => (p === 'X' ? 'X' : String(Number(p)))).join('-');
}
export const fmtTempo = (t) => (t ? `Tempo ${t}` : '');
// secondi di una ripetizione con quel tempo (X conta 1 secondo)
export const tempoSec = (t) =>
  String(t)
    .split('-')
    .reduce((a, p) => a + (p === 'X' ? 1 : Number(p) || 0), 0);
export const TEMPO_HELP =
  'Tempo esecutivo: secondi di discesa – pausa in basso – salita – pausa in alto (X = più veloce che puoi).';

// ---------- tecniche di intensità ----------
// { k, n?: quante volte (o ripetizioni per blocco nel cluster), all?: true = in ogni serie (altrimenti solo nell'ultima) }
export const TECHS = [
  {
    k: 'drop',
    label: 'Drop set',
    short: 'Drop set',
    n: { label: 'Riduzioni del carico', min: 1, max: 3, def: 2 },
    where: true,
  },
  {
    k: 'rp',
    label: 'Rest-pause',
    short: 'Rest-pause',
    n: { label: 'Mini-serie dopo la serie', min: 1, max: 3, def: 2 },
    where: true,
  },
  { k: 'pyr', label: 'Piramidale crescente', short: 'Piramidale ↑' },
  { k: 'pyrd', label: 'Piramidale decrescente', short: 'Piramidale ↓' },
  { k: 'cluster', label: 'Cluster', short: 'Cluster', n: { label: 'Ripetizioni per blocco', min: 1, max: 6, def: 3 } },
  {
    k: 'myo',
    label: 'Myo-reps',
    short: 'Myo-reps',
    n: { label: 'Mini-serie dopo la serie', min: 1, max: 5, def: 3 },
    where: true,
  },
  {
    k: 'iso',
    label: 'Tenuta isometrica a fine serie',
    short: 'Tenuta isometrica',
    n: { label: 'Secondi di tenuta', min: 5, max: 60, def: 15 },
    where: true,
  },
  {
    k: 'part',
    label: 'Ripetizioni parziali',
    short: 'Parziali',
    n: { label: 'Ripetizioni parziali dopo la serie', min: 2, max: 15, def: 5 },
    where: true,
  },
];
export const techDef = (k) => TECHS.find((t) => t.k === k) || null;
export function normTech(t) {
  const d = t && techDef(t.k);
  if (!d) return null;
  const out = { k: d.k };
  if (d.n) out.n = Math.max(d.n.min, Math.min(d.n.max, Math.round(Number(t.n) || d.n.def)));
  if (d.where && t.all) out.all = true;
  return out;
}
const times = (n) => (n === 1 ? 'una volta' : n === 2 ? 'due volte' : `${n} volte`);
// riga corta per il professionista: «Drop set ×2 · ultima serie»
export function techShort(t) {
  const d = t && techDef(t.k);
  if (!d) return '';
  if (d.k === 'cluster') return `Cluster da ${t.n || d.n.def}`;
  if (d.k === 'iso') return `Tenuta isometrica ${t.n || d.n.def}" · ${t.all ? 'ogni serie' : 'ultima serie'}`;
  if (d.where) return `${d.short} ×${t.n || d.n.def} · ${t.all ? 'ogni serie' : 'ultima serie'}`;
  return d.short;
}
// ancora più corta, per le celle della tabella della progressione: «Drop ×2», «Pir. ↑»
export function techTiny(t) {
  const d = t && techDef(t.k);
  if (!d) return '';
  const n = t.n || (d.n ? d.n.def : 1);
  return {
    drop: `Drop ×${n}${t.all ? ' (tutte)' : ''}`,
    rp: `Rest-pause ×${n}${t.all ? ' (tutte)' : ''}`,
    pyr: 'Piramidale ↑',
    pyrd: 'Piramidale ↓',
    cluster: `Cluster da ${n}`,
    myo: `Myo-reps ×${n}${t.all ? ' (tutte)' : ''}`,
    iso: `Isometria ${n}"${t.all ? ' (tutte)' : ''}`,
    part: `Parziali ×${n}${t.all ? ' (tutte)' : ''}`,
  }[d.k];
}
// spiegazione per il paziente
export function techText(t) {
  const d = t && techDef(t.k);
  if (!d) return '';
  const n = t.n || (d.n ? d.n.def : 1);
  const where = t.all ? 'in ogni serie' : 'nell’ultima serie';
  switch (d.k) {
    case 'drop':
      return `Drop set ${where}: finite le ripetizioni togli il 20–30% del carico e continua senza pausa${n > 1 ? ` (${times(n)})` : ''}.`;
    case 'rp':
      return `Rest-pause ${where}: finite le ripetizioni riposa 15 secondi e fai altre ripetizioni con lo stesso carico${n > 1 ? ` (${times(n)})` : ''}.`;
    case 'pyr':
      return 'Piramidale: parti con più ripetizioni e un carico leggero, poi a ogni serie aumenta il carico e fai meno ripetizioni.';
    case 'pyrd':
      return 'Piramidale decrescente: la prima serie è la più pesante, poi a ogni serie riduci il carico e fai più ripetizioni.';
    case 'cluster':
      return `Cluster: dividi ogni serie in blocchi da ${n} ripetizioni con 15–20 secondi di pausa tra un blocco e l’altro.`;
    case 'myo':
      return `Myo-reps ${where}: finite le ripetizioni fai 3–5 respiri profondi (10–15 secondi), poi una mini-serie di 3–5 ripetizioni con lo stesso carico; ripeti ${times(n)}.`;
    case 'iso':
      return `Tenuta isometrica ${where}: dopo l’ultima ripetizione resta fermo nel punto più difficile del movimento per ${n} secondi.`;
    case 'part':
      return `Ripetizioni parziali ${where}: finite le ripetizioni complete, fai subito altre ${n} ripetizioni a metà movimento, senza pausa.`;
    default:
      return '';
  }
}
// secondi in più che la tecnica aggiunge a una serie (per la durata stimata)
export function techSec(t, sets) {
  const d = t && techDef(t.k);
  if (!d) return 0;
  const n = t.n || (d.n ? d.n.def : 1);
  if (d.k === 'drop') return (t.all ? sets : 1) * n * 20;
  if (d.k === 'rp') return (t.all ? sets : 1) * n * 25;
  if (d.k === 'cluster') return sets * 30;
  if (d.k === 'myo') return (t.all ? sets : 1) * n * 20;
  if (d.k === 'iso') return (t.all ? sets : 1) * n;
  if (d.k === 'part') return (t.all ? sets : 1) * n * 2;
  return 0;
}

// ---------- serie di riscaldamento ----------
export function parseWarm(s) {
  const t = String(s == null ? '' : s).trim();
  if (!t || t === '0') return CLEAR;
  const n = parseInt(t, 10);
  return n >= 1 && n <= 5 ? n : null;
}
export const warmShort = (n) => (n ? `${n} di riscaldamento` : '');
export const warmText = (n) =>
  n
    ? `Prima ${n === 1 ? 'una serie' : `${n} serie`} di riscaldamento con un carico leggero (non contano nelle serie).`
    : '';

// ---------- cardio ----------
export const ZONES = [
  null,
  { short: 'Zona 1', text: 'molto facile, respiri senza fatica' },
  { short: 'Zona 2', text: 'facile, riesci a parlare tranquillamente' },
  { short: 'Zona 3', text: 'moderata, riesci a dire frasi brevi' },
  { short: 'Zona 4', text: 'impegnativa, riesci a dire solo poche parole' },
  { short: 'Zona 5', text: 'massimale, non riesci a parlare' },
];
export const parseZone = (s) => {
  const t = String(s == null ? '' : s).trim();
  if (!t) return CLEAR;
  const n = parseInt(t.replace(/^z(ona)?\s*/i, ''), 10);
  return n >= 1 && n <= 5 ? n : null;
};
export const parseHr = (s) => (String(s == null ? '' : s).trim() ? rangeIn(s, 40, 220) : CLEAR);
export const parseSpeed = (s) => (String(s == null ? '' : s).trim() ? rangeIn(s, 0.5, 40) : CLEAR);
export const parseIncline = (s) => (String(s == null ? '' : s).trim() ? rangeIn(s, 0, 40) : CLEAR);
export const fmtHr = (r) => (r ? `FC ${rng(r)} bpm` : '');
export const fmtSpeed = (r) => (r ? `${rng(r)} km/h` : '');
export const fmtIncline = (r) => (r ? `pendenza ${rng(r)}%` : '');
export const rangeInput = (r) => (r ? rng(r) : '');
// secondi come li legge una persona: 30″, 1′, 1′30″
export const fmtSec = (s) => (s < 60 ? `${s}″` : s % 60 ? `${Math.floor(s / 60)}′${s % 60}″` : `${s / 60}′`);
// intervalli: { n: ripetute, on: secondi intensi, off: secondi di recupero }
export function normHiit(h) {
  if (!h) return null;
  const n = Math.round(Number(h.n));
  const on = Math.round(Number(h.on));
  const off = Math.round(Number(h.off) || 0);
  if (!(n >= 1 && n <= 40 && on >= 5 && on <= 900 && off >= 0 && off <= 900)) return null;
  return { n, on, off };
}
// scritto in una casella: «8 × 30/90» = 8 ripetute da 30 secondi intensi e 90 di recupero
export function parseHiit(s) {
  const t = String(s == null ? '' : s).trim();
  if (!t) return CLEAR;
  const m = nums(t);
  return m.length >= 2 ? normHiit({ n: m[0], on: m[1], off: m[2] || 0 }) : null;
}
export const hiitInput = (h) => (h ? `${h.n} × ${h.on}/${h.off}` : '');
export const fmtHiit = (h) =>
  h ? `${h.n} × ${fmtSec(h.on)} intenso${h.off ? ` + ${fmtSec(h.off)} recupero` : ''}` : '';
export const hiitMin = (h) => (h ? (h.n * (h.on + h.off)) / 60 : 0);

// ---------- righe di testo ----------
// cosa si legge sotto il nome dell'esercizio. `patient` = parole per il paziente (zona spiegata, tecnica per esteso)
export function cardioLine(r, patient) {
  const z = r.zone ? ZONES[r.zone] : null;
  return [
    z ? (patient ? `${z.short} (${z.text})` : z.short) : '',
    fmtHr(r.hr),
    fmtSpeed(r.speed),
    fmtIncline(r.incline),
    fmtHiit(r.hiit),
    r.intensity || '',
  ]
    .filter(Boolean)
    .join(' · ');
}
export function strengthLine(r, patient) {
  return [fmtTempo(r.tempo), patient ? '' : techShort(r.tech), patient ? '' : r.warm ? `+${warmShort(r.warm)}` : '']
    .filter(Boolean)
    .join(' · ');
}
// righe per il paziente sotto il nome: dettagli (tempo, cardio) e indicazioni (tecnica, riscaldamento)
export function patientLines(r) {
  if (r.cardio) {
    const c = cardioLine(r, true);
    return c ? [c] : [];
  }
  return [fmtTempo(r.tempo), techText(r.tech), warmText(r.warm)].filter(Boolean);
}
// firma delle variabili per il rosso delle modifiche: vuota se non ce n'è nessuna (così le schede fatte prima non cambiano)
export function varSig(r) {
  const parts = r.cardio
    ? [cardioLine({ ...r, intensity: '' }, false)]
    : [fmtLoad(r.load), r.tempo || '', techShort(r.tech), r.warm ? String(r.warm) : ''];
  return parts.some(Boolean) ? parts.join('|') : '';
}
// c'è almeno un carico (decide se nel PDF c'è la colonna «Carico»)
export const rowHasLoad = (r) =>
  r.kind === 'ex' ? !!r.load : r.kind === 'group' ? r.items.some((it) => !!it.load) : false;
// spiegazioni in fondo alla scheda del paziente, solo per quello che compare
export function legendFor(rows) {
  let pct = false;
  let tempo = false;
  for (const r of rows) {
    const list = r.kind === 'group' ? r.items : r.kind === 'ex' ? [r] : [];
    for (const x of list) {
      if (x.load && x.load.u === '%') pct = true;
      if (x.tempo) tempo = true;
    }
  }
  return [
    pct ? '1RM: il carico massimo con cui riesci a fare una sola ripetizione con buona tecnica.' : '',
    tempo ? TEMPO_HELP : '',
  ].filter(Boolean);
}

// ---------- scheda del paziente (vista Consegna, pagine A4, PDF, pagina stampabile, testo per WhatsApp) ----------
// righe sotto il nome dell'esercizio; con «Tempo, tecnica e cardio» spento resta solo il testo libero del cardio (come prima)
export const detailLines = (r, cv) =>
  cv && cv.showVars === false ? (r.intensity ? [r.intensity] : []) : patientLines(r);
// colonna «Carico»: quando almeno un esercizio ha un carico (o sempre, vuota, per scriverci a mano; o mai)
export const wantLoadCol = (cv, weeks) =>
  (cv && cv.loadCol === 'always') ||
  (!(cv && cv.loadCol === 'never') && weeks.some((w) => w.sessions.some((s) => s.rows.some(rowHasLoad))));
// spiegazioni in fondo alla scheda (1RM, tempo esecutivo) per le schede scelte
export const docLegend = (cv, weeks) =>
  cv && cv.showVars === false ? [] : legendFor(weeks.flatMap((w) => w.sessions.flatMap((s) => s.rows)));
