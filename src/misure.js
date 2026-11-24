// Misurazioni del paziente: righe della tabella, variazioni fra visite, tendenza del peso, incolla e copia da Excel.
// Modulo puro (nessun DOM): lo usa la pagina «Misurazioni». DATI SANITARI: i valori stanno nel record del paziente (solo sul dispositivo).
// Le stime di composizione corporea sono di supporto: la valutazione resta del professionista.
import { METRICS, DERIVED, valueOf, parseNum, numText } from './track.js';
import { SKIN } from './body.js';

const BY = Object.fromEntries(METRICS.map((m) => [m.id, m]));
const DBY = Object.fromEntries(DERIVED.map((m) => [m.id, m]));
const fin = (x) => typeof x === 'number' && Number.isFinite(x);

// ============================================================== date (giorni interi, senza ora legale)
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
export const dayNum = (iso) => {
  const m = ISO.exec(String(iso || ''));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : NaN;
};
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);
export const addDays = (iso, n) => {
  const t = new Date((dayNum(iso) + n) * 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};
export const itDate = (iso) => {
  const m = ISO.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
export const itShort = (iso, withYear) => {
  const m = ISO.exec(String(iso || ''));
  return m ? `${+m[3]} ${MESI[+m[2] - 1]}${withYear ? ' ' + m[1].slice(2) : ''}` : '';
};
export const itLong = (iso) => {
  const m = ISO.exec(String(iso || ''));
  return m ? `${+m[3]} ${MESI[+m[2] - 1]} ${m[1]}` : '';
};
// «3 giorni», «6 settimane», «4 mesi e mezzo», «1 anno e 2 mesi»
export function spanText(days) {
  if (!fin(days) || days < 0) return '';
  const d = Math.round(days);
  if (d === 0) return 'stesso giorno';
  if (d === 1) return '1 giorno';
  if (d < 14) return `${d} giorni`;
  if (d < 84) return `${Math.round(d / 7)} settimane`;
  const months = d / 30.4375;
  if (months < 12) {
    const r = Math.round(months * 2) / 2;
    return Number.isInteger(r) ? `${r} mesi` : `${Math.floor(r)} mesi e mezzo`;
  }
  const y = Math.floor(months / 12);
  const mo = Math.round(months - y * 12);
  return `${y} ${y === 1 ? 'anno' : 'anni'}${mo ? ` e ${mo} ${mo === 1 ? 'mese' : 'mesi'}` : ''}`;
}
export const fmt = (v, dec = 1) => {
  if (!fin(v)) return '';
  const f = 10 ** dec;
  const x = Number((Math.abs(v) * f).toPrecision(12));
  const r = (Math.round(x) / f) * (v < 0 ? -1 : 1);
  return (Object.is(r, -0) ? 0 : r).toFixed(dec).replace('.', ',');
};
export const fmtSigned = (v, dec = 1) => {
  if (!fin(v)) return '';
  const t = fmt(Math.abs(v), dec);
  if (Number(t.replace(',', '.')) === 0) return t;
  return `${v < 0 ? '−' : '+'}${t}`;
};

// ============================================================== righe della tabella
export const JP3_SITES = { M: ['pl_pet', 'pl_add', 'pl_cos'], F: ['pl_cos', 'pl_tri', 'pl_sop'] };
// Righe da compilare. La circonferenza del torace non si misura nelle donne.
export function layoutOf(sex) {
  return [
    { id: 'body', title: 'Misure', ids: ['peso', 'vita', 'addome', 'fianchi', 'coscia', ...(sex === 'F' ? [] : ['torace']), 'braccio', 'bflesso', 'spalle', 'polpaccio', 'avambraccio'] },
    { id: 'other', title: 'Dinamometro e altro', ids: ['grip', 'grasso', 'pas', 'pad', 'fc'] },
    { id: 'skin', title: 'Pliche', ids: [...SKIN.map(([id]) => id), 'pl_bic'] },
  ];
}
export const editIds = (sex) => layoutOf(sex).flatMap((g) => g.ids);
const LABELS = {
  torace: 'Torace (petto)',
  grip: 'Dinamometro (forza di presa)',
  grasso: 'Massa grassa misurata',
  pl_bic: 'Bicipite (solo Durnin-Womersley)',
};
// valori calcolati mostrati sotto la tabella
export const CALC_LAYOUT = [
  { id: 'comp', title: 'Composizione corporea (stime)', ids: ['bmi', 'whr', 'whtr', 'fatBest', 'fatKg', 'leanKg'] },
  { id: 'skinc', title: 'Dalle pliche: densità corporea e % di grasso corporeo totale', ids: ['sum7', 'dens7', 'jp7', 'jp7b', 'dens3', 'jp3', 'jp3b', 'dw4'] },
];
const EXTRA = {
  fatBest: { label: '% di grasso usata nei calcoli', unit: '%', dec: 1, needs: 'massa grassa misurata, oppure pliche o vita con sesso e altezza' },
  fatKg: { label: 'Massa grassa', unit: 'kg', dec: 1, needs: 'peso e % di grasso' },
  leanKg: { label: 'Massa magra', unit: 'kg', dec: 1, needs: 'peso e % di grasso' },
};
const CALC_LABELS = {
  bmi: 'BMI',
  jp7: '% grasso, 7 pliche (JP · Siri)',
  jp7b: '% grasso, 7 pliche (JP · Brozek)',
  jp3: '% grasso, 3 pliche (JP · Siri)',
  jp3b: '% grasso, 3 pliche (JP · Brozek)',
  dw4: '% grasso, 4 pliche (Durnin-Womersley · Siri)',
  dens7: 'Densità corporea, 7 pliche',
  dens3: 'Densità corporea, 3 pliche',
  sum7: 'Somma delle 7 pliche',
};
export function metaOf(id) {
  const m = EXTRA[id] || BY[id] || DBY[id];
  if (!m) return { id, label: id, unit: '', dec: 1 };
  return { ...m, id, label: LABELS[id] || CALC_LABELS[id] || m.label, needs: m.needs || '' };
}
export const rowLabel = (id) => metaOf(id).label;

// % di grasso da usare: quella misurata (bioimpedenza, adipometro…) se c'è, altrimenti la media delle stime
export function fatOf(row, ctx) {
  const meas = row && row.v ? row.v.grasso : null;
  if (fin(meas) && meas > 0 && meas < 100) return { pct: meas, source: 'misurata' };
  const est = row ? valueOf(row, 'bfEst', ctx) : null;
  return fin(est) ? { pct: est, source: 'stimata' } : null;
}
export function valueAt(row, id, ctx = {}) {
  if (!row) return null;
  if (id === 'fatBest') {
    const f = fatOf(row, ctx);
    return f ? f.pct : null;
  }
  if (id === 'fatKg' || id === 'leanKg') {
    const f = fatOf(row, ctx);
    const kg = row.v.peso;
    if (!f || !fin(kg) || kg <= 0) return null;
    const fat = (kg * f.pct) / 100;
    return id === 'fatKg' ? fat : kg - fat;
  }
  const v = valueOf(row, id, ctx);
  return fin(v) ? v : null;
}

// ============================================================== serie, variazioni, tendenza
export function seriesAt(meas, id, ctx = {}, from = '') {
  const out = [];
  for (const r of meas.rows) {
    if (from && r.d < from) continue;
    const v = valueAt(r, id, ctx);
    if (v != null) out.push({ d: r.d, v });
  }
  return out;
}
// ritmo di variazione: la settimana è di 7 giorni, il mese di 30 (come nell'obiettivo «kg al mese» dell'anamnesi)
export function rateOf(delta, days, base) {
  if (!fin(delta) || !fin(days) || days <= 0) return null;
  const perDay = delta / days;
  return { perWeek: perDay * 7, perMonth: perDay * 30, pctWeek: fin(base) && base ? ((perDay * 7) / Math.abs(base)) * 100 : null };
}
export const COMPARE_IDS = ['peso', 'bmi', 'fatBest', 'fatKg', 'leanKg', 'vita', 'addome', 'fianchi', 'coscia', 'torace', 'braccio', 'bflesso', 'spalle', 'polpaccio', 'avambraccio', 'whr', 'whtr', 'sum7', 'grip'];
// Confronto fra due controlli (righe). delta = valore del secondo − valore del primo.
export function compareRows(a, b, ctx = {}, ids = COMPARE_IDS) {
  const days = daysBetween(a.d, b.d);
  const items = [];
  for (const id of ids) {
    if (id === 'torace' && ctx.sex === 'F') continue;
    const va = valueAt(a, id, ctx);
    const vb = valueAt(b, id, ctx);
    if (va == null || vb == null) continue;
    const m = metaOf(id);
    items.push({ id, label: m.label, unit: m.unit, dec: m.dec, a: va, b: vb, delta: vb - va, pct: va ? ((vb - va) / Math.abs(va)) * 100 : null });
  }
  const w = items.find((i) => i.id === 'peso');
  return { a: a.d, b: b.d, days, weeks: days / 7, items, rate: w ? rateOf(w.delta, days, w.a) : null };
}
// peso visita per visita: variazione dalla pesata precedente e dalla prima
export function weightSteps(meas) {
  const rows = meas.rows.filter((r) => fin(r.v.peso));
  return rows.map((r, i) => {
    const prev = rows[i - 1];
    const first = rows[0];
    const days = prev ? daysBetween(prev.d, r.d) : null;
    const delta = prev ? r.v.peso - prev.v.peso : null;
    const daysFirst = i ? daysBetween(first.d, r.d) : null;
    return {
      d: r.d, v: r.v.peso, days, delta,
      pct: prev && prev.v.peso ? (delta / prev.v.peso) * 100 : null,
      perWeek: days > 0 ? (delta / days) * 7 : null,
      fromFirst: i ? r.v.peso - first.v.peso : null,
      pctFirst: i && first.v.peso ? ((r.v.peso - first.v.peso) / first.v.peso) * 100 : null,
      daysFirst,
    };
  });
}
// Tendenza lineare (minimi quadrati sui giorni): richiede almeno 3 pesate distribuite su 7 giorni o più.
export function trendOf(pts) {
  const p = (pts || []).filter((x) => x && fin(x.v) && fin(dayNum(x.d)));
  if (p.length < 3) return null;
  const xs = p.map((x) => dayNum(x.d));
  if (Math.max(...xs) - Math.min(...xs) < 7) return null;
  const n = p.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = p.reduce((s, x) => s + x.v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (p[i].v - my);
    syy += (p[i].v - my) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const at = (iso) => my + slope * (dayNum(iso) - mx);
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { n, slopeDay: slope, perWeek: slope * 7, perMonth: slope * 30, at, r2, from: p[0].d, to: p[n - 1].d };
}
// quando si arriva all'obiettivo se il ritmo resta questo (solo indicativo): { days, date } oppure null
export function etaToGoal(trend, goal, lastDate) {
  if (!trend || !fin(goal) || !lastDate || !trend.slopeDay) return null;
  const days = (goal - trend.at(lastDate)) / trend.slopeDay;
  if (!fin(days) || days <= 0 || days > 730) return null;
  return { days: Math.round(days), date: addDays(lastDate, Math.round(days)) };
}
// ritmo desiderato (kg al mese, positivo = aumento) dall'anamnesi: «peso da perdere» e «peso da prendere»
export function goalRateMonth(en) {
  if (!en) return null;
  const r = (parseNum(en.gain) || 0) - (parseNum(en.loss) || 0);
  return r || null;
}

// ============================================================== riepilogo per il professionista e per il paziente
export const SUMMARY_IDS = ['peso', 'vita', 'fatBest', 'fatKg', 'leanKg', 'fianchi', 'addome'];
export const CIRC_IDS = ['vita', 'addome', 'fianchi', 'coscia', 'torace', 'braccio', 'bflesso', 'spalle', 'polpaccio', 'avambraccio'];
// from: data (AAAA-MM-GG) da cui partire, vuota = dall'inizio
export function reportModel(meas, ctx = {}, { from = '' } = {}) {
  const rows = meas.rows.filter((r) => !from || r.d >= from);
  if (!rows.length) return null;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const tile = (id) => {
    const s = seriesAt(meas, id, ctx, from);
    if (!s.length) return null;
    const m = metaOf(id);
    const a = s[0];
    const b = s[s.length - 1];
    const multi = s.length > 1;
    return {
      id, label: m.label, unit: m.unit, dec: m.dec, n: s.length, firstDate: a.d, lastDate: b.d, from: a.v, to: b.v,
      delta: multi ? b.v - a.v : null,
      pct: multi && a.v ? ((b.v - a.v) / Math.abs(a.v)) * 100 : null,
      days: multi ? daysBetween(a.d, b.d) : null,
    };
  };
  const tiles = SUMMARY_IDS.filter((id) => !(id === 'torace' && ctx.sex === 'F')).map(tile).filter(Boolean);
  const weight = seriesAt(meas, 'peso', ctx, from);
  const trend = trendOf(weight);
  const circ = CIRC_IDS.filter((id) => !(id === 'torace' && ctx.sex === 'F')).map(tile).filter((t) => t && t.n > 1);
  const comp = rows
    .map((r) => {
      const f = fatOf(r, ctx);
      const kg = r.v.peso;
      if (!f || !fin(kg)) return null;
      const fat = (kg * f.pct) / 100;
      return { d: r.d, pct: f.pct, fat, lean: kg - fat, source: f.source };
    })
    .filter(Boolean);
  return {
    from: first.d, to: last.d, days: daysBetween(first.d, last.d), visits: rows.length,
    tiles, weight, trend, circ, comp,
    steps: weightSteps({ rows }),
    goalWeight: meas.goals && fin(meas.goals.peso) ? meas.goals.peso : null,
    waist: seriesAt(meas, 'vita', ctx, from),
    sum7: seriesAt(meas, 'sum7', ctx, from),
    fatPct: seriesAt(meas, 'fatBest', ctx, from),
    usesSkin: rows.some((r) => ['jp7', 'jp3', 'dw4'].some((k) => valueAt(r, k, ctx) != null)),
  };
}

// ============================================================== incolla e copia da Excel
const strip = (s) => String(s == null ? '' : s).replace(/^﻿/, '').trim();
const unquote = (c) => {
  const t = strip(c);
  return t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"' ? t.slice(1, -1).replace(/""/g, '"') : t;
};
// testo degli appunti (Excel: celle separate da tabulazioni, righe da a capo) → matrice di testi
export function parseClipboard(text) {
  const lines = String(text == null ? '' : text).replace(/^﻿/, '').split(/\r\n|\n|\r/);
  while (lines.length && !lines[lines.length - 1].replace(/\t/g, '').trim()) lines.pop();
  return lines.map((l) => l.split('\t').map(unquote));
}
const mkDate = (y, mo, d) => {
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
// «24/11/2026», «24-11-26», «24.11.2026», «2026-11-24» → AAAA-MM-GG
export function parseDateCell(t) {
  const s = strip(t);
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(s);
  if (m) return mkDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(s);
  return m ? mkDate(+m[1], +m[2], +m[3]) : null;
}
// numero da una cella di Excel: virgola o punto, unità in coda («89,5 kg»), migliaia («1.234,5»); #NUM!, testo e vuoti non sono numeri
export function parseNumCell(t) {
  let s = strip(t).replace(/−/g, '-');
  if (!s) return { empty: true };
  s = s.replace(/\s*(kg|cm|mm|mmhg|bpm|%)$/i, '');
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseNum(s);
  return n == null ? { bad: true } : { n };
}
export const normLabel = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9% ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const ALIASES = {
  peso: ['peso', 'peso corporeo'],
  vita: ['vita', 'girovita', 'cintura', 'circonferenza vita'],
  addome: ['addome', 'ombelico', 'circonferenza addome'],
  fianchi: ['fianchi', 'fianco', 'circonferenza fianchi'],
  coscia: ['circonferenza coscia', 'coscia circonferenza'],
  torace: ['torace', 'petto', 'circonferenza torace', 'torace petto'],
  braccio: ['braccio', 'braccio rilassato', 'circonferenza braccio'],
  bflesso: ['b flesso', 'bflesso', 'braccio flesso', 'braccio contratto', 'bicipite flesso'],
  spalle: ['spalle', 'spalla', 'circonferenza spalle'],
  polpaccio: ['polpaccio', 'circonferenza polpaccio'],
  avambraccio: ['avambraccio', 'circonferenza avambraccio'],
  grip: ['dinamometro', 'dinamometria', 'forza di presa', 'grip', 'handgrip'],
  grasso: ['massa grassa misurata', 'grasso misurato', 'grasso corporeo', 'massa grassa %', '% massa grassa', 'bf', 'body fat'], // «% grasso» e «massa grassa» da soli no: sono risultati calcolati (dalle pliche, in kg)
  pas: ['pressione massima', 'pas', 'sistolica', 'pressione sistolica'],
  pad: ['pressione minima', 'pad', 'diastolica', 'pressione diastolica'],
  fc: ['fc', 'frequenza a riposo', 'frequenza cardiaca', 'battiti'],
  pl_pet: ['pettorale', 'plica pettorale'],
  pl_add: ['addominale', 'plica addominale'],
  pl_cos: ['plica coscia', 'coscia plica', 'plica della coscia'],
  pl_tri: ['tricipite', 'tricipitale', 'plica tricipite', 'plica tricipitale'],
  pl_sop: ['soprailiaca', 'sovrailiaca', 'sopra iliaca', 'sovra iliaca', 'iliaca', 'plica soprailiaca', 'plica sovrailiaca'],
  pl_sub: ['sottoscapolare', 'subscapolare', 'sub scapolare', 'sotto scapolare', 'scapolare', 'plica sottoscapolare', 'plica subscapolare'],
  pl_asc: ['ascellare', 'medio ascellare', 'ascellare media', 'plica ascellare'],
  pl_bic: ['bicipite', 'plica bicipite', 'bicipitale', 'plica bicipitale'],
};
const ALIAS_MAP = new Map();
for (const [id, list] of Object.entries(ALIASES)) for (const a of list) ALIAS_MAP.set(a, id);
// righe del foglio che non sono misure da incollare (dati anagrafici e risultati calcolati)
const SILENT = new Set(['data', 'eta', 'altezza', 'misura', 'misure', 'misurazioni', 'misurazione', 'pliche', 'plica', 'risultati', 'm', 'dc', 's', 'd', '% grasso', 'grasso', 'densita', 'densita corporea', 'bmi', 'somma pliche', '3 punti', '7 punti', 'unita', 'misurazioni antropometriche', 'antropometria', 'circonferenze', 'pliche cutanee', 'plicometria', 'obiettivo', 'dati', 'movimento', 'metabolismo basale', 'composizione corporea']);
// righe di RISULTATO: si calcolano da sole, quindi se si incollano non vengono scritte (e lo si dice)
const RESULT_ROWS = new Set([
  ...CALC_LAYOUT.flatMap((g) => g.ids).map((id) => normLabel(rowLabel(id))),
  '% grasso', 'grasso', 'massa grassa', 'massa magra', 'densita', 'densita corporea', 'bmi', 'somma pliche', 'rapporto vita fianchi', 'rapporto vita altezza',
]);
const PLICA_ONLY = new Set(['pettorale', 'addominale', 'tricipite', 'tricipitale', 'soprailiaca', 'sovrailiaca', 'sopra iliaca', 'sovra iliaca', 'iliaca', 'sottoscapolare', 'subscapolare', 'sub scapolare', 'sotto scapolare', 'scapolare', 'ascellare', 'medio ascellare', 'bicipite', 'bicipitale']);
const CIRC_ONLY = new Set(['vita', 'girovita', 'cintura', 'addome', 'fianchi', 'fianco', 'torace', 'petto', 'braccio', 'braccio rilassato', 'spalle', 'spalla', 'polpaccio', 'avambraccio', 'b flesso', 'braccio flesso']);
// «Coscia» è sia una circonferenza sia una plica: lo decidono le altre etichette incollate o, in mancanza, il punto in cui si incolla
export function resolveLabel(label, { plica = false } = {}) {
  const n = normLabel(label);
  if (!n) return null;
  if (n === 'coscia') return plica ? 'pl_cos' : 'coscia';
  return ALIAS_MAP.get(n) || null;
}
const groupHint = (labels, anchorGroup) => {
  const set = labels.map(normLabel);
  const pl = set.some((l) => PLICA_ONLY.has(l));
  const ci = set.some((l) => CIRC_ONLY.has(l));
  if (pl && !ci) return true;
  if (ci && !pl) return false;
  return anchorGroup === 'skin' && !ci;
};
// «Coscia» è sia una circonferenza sia una plica: si decide guardando le righe vicine (prima quelle sopra, poi quelle sotto).
// Dopo una plica (tricipite, soprailiaca…) o un titolo «Pliche» è una plica; dopo una circonferenza (vita, fianchi…) è una circonferenza;
// senza indizi vale la sezione in cui si incolla.
const SECTION_SKIN = new Set(['pliche', 'plica', 'pliche cutanee', 'plicometria']);
const SECTION_BODY = new Set(['misure', 'misurazioni', 'misurazioni antropometriche', 'circonferenze', 'antropometria']);
const kindOf = (n) => (PLICA_ONLY.has(n) || SECTION_SKIN.has(n) ? 'skin' : CIRC_ONLY.has(n) || SECTION_BODY.has(n) ? 'body' : null);
export function resolveSeq(labels, anchorGroup = '') {
  const norm = labels.map(normLabel);
  const kinds = norm.map((n) => (n === 'coscia' ? null : kindOf(n)));
  const fallback = groupHint(labels, anchorGroup) ? 'skin' : 'body';
  return labels.map((l, i) => {
    if (!norm[i]) return null;
    if (norm[i] !== 'coscia') return resolveLabel(l);
    let k = null;
    for (let j = i - 1; j >= 0 && !k; j--) k = kinds[j];
    for (let j = i + 1; j < kinds.length && !k; j++) k = kinds[j];
    return resolveLabel(l, { plica: (k || fallback) === 'skin' });
  });
}
const inScale = (id, n) => {
  const m = BY[id];
  return !m || (n >= m.min && n <= m.max);
};
// controllo di un valore scritto a mano: { n } se va bene, altrimenti { bad: 'numero' | 'scala', min, max, unit }
export function checkCell(id, text) {
  const c = parseNumCell(text);
  if (c.empty) return { empty: true };
  if (c.bad) return { bad: 'numero' };
  const m = BY[id];
  if (m && !inScale(id, c.n)) return { bad: 'scala', min: m.min, max: m.max, unit: m.unit };
  return { n: c.n };
}

// Piano di incolla. Riconosce da solo il formato:
//  · con una riga di date (e di solito i nomi delle righe nella prima colonna) → le date diventano colonne, anche nuove;
//  · con i nomi delle righe ma senza date → si parte dalla colonna in cui si incolla;
//  · con le date nella prima colonna e i nomi delle misure in alto (registro «una riga per visita») → una visita per riga;
//  · solo numeri → si parte dalla cella in cui si incolla e si va verso il basso e verso destra.
// rows: id delle righe visibili (nell'ordine), cols: date delle colonne visibili. Le celle vuote non cancellano nulla.
export function planPaste({ text, anchor = { row: 0, col: 0 }, rows = [], cols = [], sex = '', anchorGroup = '' } = {}) {
  const grid = parseClipboard(text);
  if (!grid.length || grid.every((r) => r.every((c) => !c))) return null;
  const ignored = { rows: [], calc: 0, nonNumeric: 0, outOfScale: 0, overflowRows: 0, overflowCols: 0, hidden: 0 };
  const note = (label) => {
    const l = strip(label);
    if (!l) return;
    const n = normLabel(l);
    if (RESULT_ROWS.has(n)) ignored.calc++;
    else if (!SILENT.has(n)) ignored.rows.push(l);
  };
  const writes = [];
  const rowSet = new Set(rows);
  const nonEmptyIdx = grid.map((r, i) => (r.some((c) => c) ? i : -1)).filter((i) => i >= 0);
  let mode = 'positional';

  const put = (d, id, cell) => {
    const c = parseNumCell(cell);
    if (c.empty) return;
    if (c.bad) { ignored.nonNumeric++; return; }
    if (!inScale(id, c.n)) { ignored.outOfScale++; return; }
    writes.push({ d, id, text: numText(c.n) });
  };
  // la riga esiste fra quelle visibili? (il torace non c'è per le donne)
  const allowed = (id, label) => {
    if (rowSet.has(id)) return true;
    if (id === 'torace' && sex === 'F') ignored.hidden++;
    else note(label);
    return false;
  };

  // 1) registro «una riga per visita»: intestazione con i nomi delle misure, date nella prima colonna
  for (const hi of nonEmptyIdx.slice(0, 4)) {
    const head = grid[hi];
    if (head.length < 3) continue;
    const labels = head.slice(1);
    const ids = resolveSeq(labels, anchorGroup);
    const body = grid.slice(hi + 1).filter((r) => r.some((c) => c));
    if (ids.filter(Boolean).length >= 2 && body.length && body.some((r) => parseDateCell(r[0]))) {
      mode = 'visits';
      for (const r of body) {
        const d = parseDateCell(r[0]);
        if (!d) continue;
        ids.forEach((id, j) => {
          if (!id || !allowed(id, labels[j])) return;
          put(d, id, r[j + 1] == null ? '' : r[j + 1]);
        });
      }
      labels.forEach((l, j) => { if (!ids[j]) note(l); });
      return finish();
    }
  }

  // 2) riga di date in alto (le date diventano colonne)
  let hdr = -1;
  let L = 0;
  let hdrDates = [];
  for (const i of nonEmptyIdx.slice(0, 4)) {
    const row = grid[i];
    const parsed = row.map((c) => parseDateCell(c));
    const f = parsed.findIndex(Boolean);
    if (f < 0) continue;
    const rest = row.slice(f);
    if (rest.every((c, k) => !strip(c) || parsed[f + k])) {
      hdr = i;
      L = f;
      hdrDates = parsed.slice(f);
      break;
    }
  }
  let body = hdr >= 0 ? grid.slice(hdr + 1) : grid;
  // 3) colonna dei nomi (anche senza date)
  let labelled = L > 0;
  if (hdr < 0) {
    const firsts = body.filter((r) => r.some((c) => c)).map((r) => r[0]);
    const textual = firsts.filter((c) => strip(c) && parseNumCell(c).bad && !parseDateCell(c)).length;
    const numeric = firsts.filter((c) => parseNumCell(c).n != null).length;
    if (textual >= 1 && textual >= numeric) {
      labelled = true;
      L = 1;
    }
  }
  if (labelled) {
    // seconda colonna di sole unità («kg», «cm»)? si salta
    const sec = body.filter((r) => r.some((c) => c) && strip(r[1]));
    if (hdr < 0 && sec.length && sec.every((r) => parseNumCell(r[1]).bad && !parseDateCell(r[1]))) L = 2;
  }
  const seq = labelled ? resolveSeq(body.map((r) => r[0]), anchorGroup) : [];
  mode = hdr >= 0 ? 'dated' : labelled ? 'labelled' : 'positional';

  let k = 0;
  for (let bi = 0; bi < body.length; bi++) {
    const r = body[bi];
    const empty = !r.some((c) => c);
    let id = null;
    if (labelled) {
      if (empty) continue;
      id = seq[bi];
      if (!id) {
        if (r.slice(1).some((c) => parseNumCell(c).n != null)) note(r[0]); // un titolo di sezione senza numeri non è una riga persa
        continue;
      }
      if (!allowed(id, r[0])) continue;
    } else {
      id = rows[anchor.row + k] || null;
      k++;
      if (empty) continue;
      if (!id) {
        ignored.overflowRows += r.filter((c) => parseNumCell(c).n != null).length;
        continue;
      }
    }
    const start = hdr >= 0 ? L : labelled ? L : 0;
    for (let j = 0; start + j < r.length; j++) {
      const cell = r[start + j];
      const d = hdr >= 0 ? hdrDates[j] || null : cols[anchor.col + j] || null;
      if (!strip(cell)) continue;
      if (!d) {
        if (parseNumCell(cell).n != null) ignored.overflowCols++;
        continue;
      }
      put(d, id, cell);
    }
  }
  return finish();

  function finish() {
    const dates = [...new Set(writes.map((w) => w.d))].sort();
    const idsUsed = [...new Set(writes.map((w) => w.id))];
    return {
      mode, writes, count: writes.length, dates, ids: idsUsed,
      newDates: dates.filter((d) => !cols.includes(d)),
      ignored,
    };
  }
}
// testo da mettere negli appunti: tabella (Excel capisce tabulazioni e a capo) con o senza intestazione di date e nomi delle righe
// nel testo copiato non ci sono i titoli «Misure» e «Pliche»: la coscia ha quindi due nomi diversi
export const copyLabel = (id) => (id === 'coscia' ? 'Circonferenza coscia' : id === 'pl_cos' ? 'Plica coscia' : rowLabel(id));
export function tableTSV({ dates, ids, cellText, labelOf = copyLabel, withHeader = true }) {
  const out = [];
  if (withHeader) out.push(['', ...dates.map(itDate)].join('\t'));
  for (const id of ids) out.push([...(withHeader ? [labelOf(id)] : []), ...dates.map((d) => cellText(d, id))].join('\t'));
  return out.join('\n');
}
// frase che riassume l'esito di un incolla
export function pasteSummary(plan) {
  if (!plan) return 'Gli appunti sono vuoti';
  const bits = [];
  if (plan.count) bits.push(`Incollati ${plan.count} ${plan.count === 1 ? 'valore' : 'valori'} in ${plan.dates.length} ${plan.dates.length === 1 ? 'data' : 'date'}`);
  else bits.push('Nessun valore incollato');
  const ig = plan.ignored;
  if (ig.rows.length) bits.push(`righe non riconosciute: ${[...new Set(ig.rows)].slice(0, 4).join(', ')}${new Set(ig.rows).size > 4 ? '…' : ''}`);
  if (ig.calc) bits.push(`${ig.calc} ${ig.calc === 1 ? 'riga di risultati ignorata' : 'righe di risultati ignorate'} (si calcolano da sole)`);
  if (ig.nonNumeric) bits.push(`${ig.nonNumeric} celle non numeriche`);
  if (ig.outOfScale) bits.push(`${ig.outOfScale} fuori scala`);
  if (ig.overflowRows) bits.push(`${ig.overflowRows} oltre l’ultima riga`);
  if (ig.overflowCols) bits.push(`${ig.overflowCols} oltre l’ultima data (aggiungi le colonne prima)`);
  if (ig.hidden) bits.push('torace non previsto per le donne');
  return bits.join(' · ');
}
