// Marketing: da dove arrivano i pazienti e in quali studi li segui. Funzioni pure (niente DOM): si provano in Node.
// I dati sono quelli dell'anamnesi (studio, «come ci ha trovato», chi l'ha consigliato, consenso alle comunicazioni promozionali)
// e le date di misurazioni, controlli, piani e schede (le «visite»). DATI PERSONALI: restano sul dispositivo come il resto dei pazienti.
import { SOURCES, ONLINE, normAnam } from '../../src/constraints.js';
import { normMeas } from '../../src/track.js';

export const ACTIVE_DAYS = 90; // «attivo»: visto negli ultimi tre mesi
export const NONE = ''; // non indicato

const nrm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const pad = (n) => String(n).padStart(2, '0');
// giorno (AAAA-MM-GG) di una data scritta o di un istante, nell'ora locale
export function dayOf(x) {
  if (!x) return '';
  if (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x)) return x.slice(0, 10);
  const t = typeof x === 'number' ? x : Date.parse(x);
  if (!Number.isFinite(t) || t <= 0) return '';
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const dayTs = (d) => (d ? Date.parse(d + 'T12:00:00') : 0);

// canali: quelli di serie più quelli scritti a mano (nell'anamnesi o trovati nei pazienti); gli scritti a mano hanno id «x:testo»
export function channelsOf(customSources = [], rows = []) {
  const out = SOURCES.map(([id, label]) => ({ id, label }));
  const seen = new Set(out.map((c) => nrm(c.label)));
  const add = (t) => {
    const label = String(t || '').trim();
    if (!label || seen.has(nrm(label))) return;
    seen.add(nrm(label));
    out.push({ id: 'x:' + label, label });
  };
  customSources.forEach(add);
  rows.forEach((r) => r.src.filter((s) => s.startsWith('x:')).forEach((s) => add(s.slice(2))));
  return out;
}
// studi: quelli del Profilo (in quell'ordine), «Online» se lo usi, poi quelli trovati nelle anamnesi e scritti a mano prima del Profilo
export function studiosOf(prac, rows = [], customStudios = []) {
  const list = [];
  const seen = new Set();
  const add = (name, fromProfile) => {
    const t = String(name || '').trim();
    if (!t || seen.has(nrm(t))) return;
    seen.add(nrm(t));
    list.push({ name: t, profile: !!fromProfile });
  };
  ((prac && prac.studios) || []).forEach((s) => add(s.name, true));
  if (!prac || prac.online !== false) add(ONLINE, true);
  rows.forEach((r) => add(r.studio, false));
  customStudios.forEach((s) => add(s, false));
  return list;
}

// una riga per paziente, con quello che serve al marketing
export function mktRow(p) {
  const a = normAnam(p.anam);
  const days = new Set();
  for (const r of normMeas(p.meas).rows) days.add(r.d);
  for (const pl of p.dPlans || []) {
    const d = dayOf(pl.date) || dayOf(pl.savedAt);
    if (d) days.add(d);
  }
  for (const pl of p.tPlans || []) {
    const d = dayOf(pl.date);
    if (d) days.add(d);
  }
  const sorted = [...days].filter(Boolean).sort();
  const created = dayOf(p.createdAt);
  const first = [sorted[0], created].filter(Boolean).sort()[0] || '';
  const last = sorted[sorted.length - 1] || created || '';
  return {
    id: p.id,
    full: p.full || [p.surname, p.first].filter(Boolean).join(' '),
    studio: a.studio,
    src: [...a.source, ...a.sourceX.map((x) => 'x:' + x)],
    ref: a.ref,
    promo: a.promo,
    phone: a.phone || p.contact || '',
    first,
    last,
    visits: sorted.length,
  };
}

// filtro del periodo sulla data della prima visita: 'all', 'AAAA' oppure '12m' (ultimi 12 mesi da oggi)
export function inPeriod(day, period, today = dayOf(Date.now())) {
  if (!period || period === 'all') return true;
  if (!day) return false;
  if (period === '12m') {
    const t = dayTs(today);
    const d = dayTs(day);
    return d <= t && t - d <= 365 * 86400000;
  }
  return day.slice(0, 4) === String(period);
}
// anni in cui hai visto pazienti per la prima volta (per il filtro del periodo), dal più recente
export const periodYears = (rows) =>
  [...new Set(rows.map((r) => r.first.slice(0, 4)).filter(Boolean))].sort().reverse();

// mesi da mostrare nel grafico dei nuovi pazienti: un anno intero, oppure gli ultimi 12 mesi
export function monthsFor(period, today = dayOf(Date.now())) {
  const out = [];
  if (/^\d{4}$/.test(String(period))) {
    for (let m = 1; m <= 12; m++) out.push(`${period}-${pad(m)}`);
    return out;
  }
  let y = +today.slice(0, 4);
  let m = +today.slice(5, 7);
  for (let i = 0; i < 12; i++) {
    out.unshift(`${y}-${pad(m)}`);
    m--;
    if (m === 0) {
      m = 12;
      y--;
    }
  }
  return out;
}

// numeri della pagina; f = { period, studio } (studio '' = tutti, '-' = senza studio)
export function mktStats(rows, f = {}, channels = channelsOf([], rows), today = dayOf(Date.now())) {
  const period = f.period || 'all';
  const st = f.studio || '';
  const byStudio = (r) => (st === '' ? true : st === '-' ? !r.studio : nrm(r.studio) === nrm(st));
  const inStudio = rows.filter(byStudio);
  const sel = inStudio.filter((r) => inPeriod(r.first, period, today));
  const t = dayTs(today);
  const active = inStudio.filter(
    (r) => r.last && t - dayTs(r.last) <= ACTIVE_DAYS * 86400000 && dayTs(r.last) <= t + 86400000,
  ).length;
  const returning = sel.filter((r) => r.visits >= 2).length;
  const promo = sel.filter((r) => r.promo).length;
  const todo = rows.filter((r) => !r.studio || !r.src.length).length; // da classificare: su tutti, non solo sul periodo
  // canali: un paziente con più canali conta in ciascuno (le percentuali sono sui pazienti, possono superare il 100% in somma)
  const cnt = new Map();
  let noSrc = 0;
  for (const r of sel) {
    if (!r.src.length) noSrc++;
    for (const s of new Set(r.src)) cnt.set(s, (cnt.get(s) || 0) + 1);
  }
  const bySource = channels
    .map((c) => ({ id: c.id, label: c.label, n: cnt.get(c.id) || 0 }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'it'));
  if (noSrc) bySource.push({ id: NONE, label: 'Non indicato', n: noSrc, none: true });
  // studi (solo se non è già filtrato su uno studio)
  const sc = new Map();
  for (const r of rows.filter((x) => inPeriod(x.first, period, today))) {
    const k = r.studio ? r.studio : NONE;
    const key = k ? nrm(k) : NONE;
    const cur = sc.get(key) || { name: k || 'Non indicato', n: 0, none: !k };
    cur.n++;
    sc.set(key, cur);
  }
  const studioRows = [...sc.values()].sort((a, b) =>
    a.none ? 1 : b.none ? -1 : b.n - a.n || a.name.localeCompare(b.name, 'it'),
  );
  // incrocio studio × canale (pazienti del periodo)
  const cross = {};
  for (const r of rows.filter((x) => inPeriod(x.first, period, today))) {
    const s = r.studio || 'Non indicato';
    cross[s] = cross[s] || {};
    const list = r.src.length ? [...new Set(r.src)] : [NONE];
    for (const c of list) cross[s][c] = (cross[s][c] || 0) + 1;
  }
  // nuovi pazienti per mese
  const months = monthsFor(period === '12m' || period === 'all' ? '12m' : period, today);
  const perMonth = months.map((ym) => ({ ym, n: inStudio.filter((r) => r.first.slice(0, 7) === ym).length }));
  // chi ti manda pazienti (passaparola e medici)
  const rc = new Map();
  for (const r of sel) {
    const k = nrm(r.ref);
    if (!k) continue;
    const cur = rc.get(k) || { name: r.ref.trim(), n: 0 };
    cur.n++;
    rc.set(k, cur);
  }
  const referrers = [...rc.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'it')).slice(0, 10);
  return {
    total: sel.length,
    all: inStudio.length,
    active,
    returning,
    promo,
    todo,
    bySource,
    studioRows,
    cross,
    perMonth,
    referrers,
  };
}

// numeri di telefono di chi ha dato il consenso alle comunicazioni promozionali (uno per riga, «Cognome Nome: numero»)
export function promoContacts(rows, studio = '') {
  return rows
    .filter((r) => r.promo && r.phone && (studio === '' || nrm(r.studio) === nrm(studio)))
    .map((r) => `${r.full}: ${r.phone}`);
}

// il paziente non ha ancora studio o canale
export const needsMkt = (r) => !r.studio || !r.src.length;
