// Grafici delle misurazioni come immagini SVG autonome (nessuna libreria, nessun CSS esterno): si vedono nella pagina,
// si scaricano come PNG e si inseriscono nel PDF per il paziente. Modulo puro: restituisce solo testo SVG.
// Pensati per chi li riceve: titolo chiaro, numeri leggibili sul telefono, nessun giudizio clinico.
// I testi stanno in spazi larghi: se il font di Poppins manca (immagine aperta altrove) il carattere di riserva è un po' più largo e non si sovrappone nulla.
import { fmt, fmtSigned, itShort, itLong, itDate, dayNum, spanText, daysBetween } from './misure.js';

export const FONT = "'Poppins','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
export const C = { ink: '#18222d', mut: '#5b6a79', acc: '#0f766e', accL: '#e3f4f2', amber: '#d97706', amberD: '#b45309', grid: '#e3e8e5', bg: '#ffffff', blue: '#2563eb', violet: '#6d28d9' };
export const SIZE = { w: 1000, h: 620 };

const esc = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (t, n) => (String(t).length > n ? String(t).slice(0, n - 1).trimEnd() + '…' : String(t));
const f1 = (n) => (Math.round(n * 10) / 10).toString();

function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}
function ticksOf(lo, hi, want = 5) {
  const step = niceStep((hi - lo) / want);
  const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v / step) * step);
  const dec = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  return { list: out, step, dec };
}
const T = (x, y, text, o = {}) =>
  `<text x="${f1(x)}" y="${f1(y)}" font-size="${o.size || 18}" fill="${o.fill || C.ink}"${o.bold ? ' font-weight="700"' : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''}>${esc(text)}</text>`;

// cornice comune: titolo, sottotitolo e piè di pagina
function frame({ w, h, title, sub, studio, foot, body, desc }) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="${FONT.replace(/"/g, '&quot;')}" role="img" aria-label="${esc(desc || title)}">` +
    `<title>${esc(desc || title)}</title>` +
    `<rect width="${w}" height="${h}" fill="${C.bg}"/><rect width="${w}" height="10" fill="${C.acc}"/>` +
    T(48, 70, clip(title, 44), { size: 34, bold: true }) +
    (sub ? T(48, 106, clip(sub, 78), { size: 20, fill: C.mut }) : '') +
    body +
    `<line x1="48" x2="${w - 48}" y1="${h - 56}" y2="${h - 56}" stroke="${C.grid}" stroke-width="2"/>` +
    (studio ? T(48, h - 24, clip(studio, 48), { size: 17, fill: C.mut }) : '') +
    (foot ? T(w - 48, h - 24, clip(foot, 60), { size: 17, fill: C.mut, anchor: 'end' }) : '') +
    '</svg>'
  );
}
const years = (pts) => new Set(pts.map((p) => p.d.slice(0, 4))).size > 1;

// ---------------------------------------------------------------- andamento di una grandezza (peso, vita, % di grasso…)
// pts [{d, v}] · trend: risultato di trendOf (linea tratteggiata) · goal: valore · unit: «kg»
export function lineChart({ title, sub, unit = '', dec = 1, pts, trend = null, goal = null, color = C.acc, studio = '', foot = '', trendLabel = '', w = SIZE.w, h = SIZE.h }) {
  const L = 100;
  const R = 56;
  const Tp = 150;
  const B = h - 150;
  const xs = pts.map((p) => dayNum(p.d));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const own = pts.map((p) => p.v);
  const vals = [...own];
  if (trend) vals.push(trend.at(pts[0].d), trend.at(pts[pts.length - 1].d));
  if (goal != null) vals.push(goal);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.16;
  lo -= pad;
  hi += pad;
  const X = (iso) => (x1 === x0 ? (L + w - R) / 2 : L + ((dayNum(iso) - x0) / (x1 - x0)) * (w - L - R));
  const Y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (B - Tp);
  const tk = ticksOf(lo, hi, 5);
  let g = '';
  for (const v of tk.list) g += `<line x1="${L}" x2="${w - R}" y1="${f1(Y(v))}" y2="${f1(Y(v))}" stroke="${C.grid}" stroke-width="1.5"/>` + T(L - 12, Y(v) + 6, fmt(v, tk.dec), { size: 16, fill: C.mut, anchor: 'end' });
  if (goal != null) g += `<line x1="${L}" x2="${w - R}" y1="${f1(Y(goal))}" y2="${f1(Y(goal))}" stroke="${C.amber}" stroke-width="2.5" stroke-dasharray="10 8"/>` + T(w - R, Y(goal) - 8, `Obiettivo ${fmt(goal, dec)}${unit ? ' ' + unit : ''}`, { size: 16, fill: C.amberD, anchor: 'end', bold: true });
  if (trend && pts.length > 2) g += `<line x1="${f1(X(pts[0].d))}" y1="${f1(Y(trend.at(pts[0].d)))}" x2="${f1(X(pts[pts.length - 1].d))}" y2="${f1(Y(trend.at(pts[pts.length - 1].d)))}" stroke="${C.ink}" stroke-opacity="0.55" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/>`;
  if (pts.length > 1) g += `<polyline points="${pts.map((p) => `${f1(X(p.d))},${f1(Y(p.v))}`).join(' ')}" fill="none" stroke="${color}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`;
  // quali valori scrivere: tutti se sono pochi, altrimenti primo, ultimo, minimo e massimo
  const label = new Set(pts.length <= 10 ? pts.map((_, i) => i) : [0, pts.length - 1, own.indexOf(Math.min(...own)), own.indexOf(Math.max(...own))]);
  pts.forEach((p, i) => {
    const last = i === pts.length - 1;
    g += `<circle cx="${f1(X(p.d))}" cy="${f1(Y(p.v))}" r="${last ? 9 : 6.5}" fill="${i === 0 && pts.length > 1 ? C.bg : color}" stroke="${last ? C.bg : color}" stroke-width="${last ? 3 : 3.5}"/>`;
    if (label.has(i)) {
      const anchor = i === 0 && pts.length > 1 ? 'start' : last && pts.length > 1 ? 'end' : 'middle';
      g += T(X(p.d) + (anchor === 'start' ? -4 : anchor === 'end' ? 4 : 0), Y(p.v) - 18, fmt(p.v, dec), { size: last ? 22 : 18, bold: last || i === 0, anchor });
    }
  });
  // date sull'asse: al massimo 6, distanziate
  const yr = years(pts);
  const want = Math.min(6, pts.length);
  const idx = new Set();
  for (let k = 0; k < want; k++) idx.add(want === 1 ? 0 : Math.round((k * (pts.length - 1)) / (want - 1)));
  [...idx].forEach((i, k, arr) => {
    const anchor = arr.length > 1 && k === 0 ? 'start' : arr.length > 1 && k === arr.length - 1 ? 'end' : 'middle';
    g += T(X(pts[i].d), B + 34, itShort(pts[i].d, yr), { size: 17, fill: C.mut, anchor });
  });
  if (trend && pts.length > 2 && trendLabel) g += T(L, B + 78, '··· ' + trendLabel, { size: 17, fill: C.mut });
  return frame({ w, h, title, sub, studio, foot, body: g, desc: `${title}. ${sub || ''}` });
}

// ---------------------------------------------------------------- massa magra e massa grassa (kg) nel tempo
export function compositionChart({ title, sub, comp, studio = '', foot = '', w = SIZE.w, h = SIZE.h }) {
  let data = comp;
  if (data.length > 8) data = [data[0], ...data.slice(-7)];
  const L = 100;
  const R = 56;
  const Tp = 170;
  const B = h - 120;
  const maxT = Math.max(...data.map((d) => d.fat + d.lean));
  const hi = maxT * 1.12;
  const Y = (v) => B - (v / hi) * (B - Tp);
  const tk = ticksOf(0, hi, 5);
  let g = '';
  for (const v of tk.list) g += `<line x1="${L}" x2="${w - R}" y1="${f1(Y(v))}" y2="${f1(Y(v))}" stroke="${C.grid}" stroke-width="1.5"/>` + T(L - 12, Y(v) + 6, fmt(v, tk.dec), { size: 16, fill: C.mut, anchor: 'end' });
  const slot = (w - L - R) / data.length;
  const bw = Math.min(96, slot * 0.58);
  const yr = years(data);
  data.forEach((d, i) => {
    const cx = L + slot * (i + 0.5);
    const yLean = Y(d.lean);
    const yTop = Y(d.lean + d.fat);
    g += `<rect x="${f1(cx - bw / 2)}" y="${f1(yLean)}" width="${f1(bw)}" height="${f1(B - yLean)}" rx="6" fill="${C.acc}"/>`;
    g += `<rect x="${f1(cx - bw / 2)}" y="${f1(yTop)}" width="${f1(bw)}" height="${f1(yLean - yTop)}" rx="6" fill="${C.amber}"/>`;
    if (B - yLean > 34) g += T(cx, yLean + (B - yLean) / 2 + 7, fmt(d.lean, 1), { size: 19, fill: '#fff', bold: true, anchor: 'middle' });
    if (yLean - yTop > 30) g += T(cx, yTop + (yLean - yTop) / 2 + 7, fmt(d.fat, 1), { size: 19, fill: '#fff', bold: true, anchor: 'middle' });
    g += T(cx, yTop - 12, `${fmt(d.pct, 1)} %`, { size: 18, bold: true, anchor: 'middle' });
    g += T(cx, B + 34, itShort(d.d, yr), { size: 17, fill: C.mut, anchor: 'middle' });
  });
  g += `<rect x="${L}" y="126" width="18" height="18" rx="4" fill="${C.acc}"/>` + T(L + 26, 141, 'Massa magra (kg)', { size: 17, fill: C.mut });
  g += `<rect x="${L + 230}" y="126" width="18" height="18" rx="4" fill="${C.amber}"/>` + T(L + 256, 141, 'Massa grassa (kg)', { size: 17, fill: C.mut });
  g += T(w - R, 141, '% sopra le barre = grasso sul peso', { size: 16, fill: C.mut, anchor: 'end' });
  return frame({ w, h, title, sub, studio, foot, body: g, desc: `${title}. ${sub || ''}` });
}

// ---------------------------------------------------------------- grasso e massa magra nel tempo (due grafici a linee, uno sopra l'altro)
// Per chi si allena: in alto la % di grasso, in basso la massa magra (kg). comp: [{ d, pct, fat, lean }] con almeno due controlli.
export function athleteChart({ title, sub, comp, studio = '', foot = '', w = SIZE.w, h = SIZE.h }) {
  const L = 100;
  const R = 56;
  const xs = comp.map((p) => dayNum(p.d));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const X = (iso) => (x1 === x0 ? (L + w - R) / 2 : L + ((dayNum(iso) - x0) / (x1 - x0)) * (w - L - R));
  const yr = years(comp);
  const panel = ({ label, unit, dec, color, pts, top, bot, dates }) => {
    const own = pts.map((p) => p.v);
    let lo = Math.min(...own);
    let hi = Math.max(...own);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.28;
    lo -= pad;
    hi += pad;
    const Y = (v) => top + (1 - (v - lo) / (hi - lo)) * (bot - top);
    const tk = ticksOf(lo, hi, 3);
    let g = T(L, top - 14, label, { size: 19, bold: true, fill: color });
    const d = own[own.length - 1] - own[0];
    g += T(w - R, top - 14, `${fmtSigned(d, dec)} ${unit}`, { size: 19, bold: true, fill: color, anchor: 'end' });
    for (const v of tk.list) g += `<line x1="${L}" x2="${w - R}" y1="${f1(Y(v))}" y2="${f1(Y(v))}" stroke="${C.grid}" stroke-width="1.5"/>` + T(L - 12, Y(v) + 6, fmt(v, tk.dec), { size: 16, fill: C.mut, anchor: 'end' });
    g += `<polyline points="${pts.map((p) => `${f1(X(p.d))},${f1(Y(p.v))}`).join(' ')}" fill="none" stroke="${color}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`;
    const label8 = new Set(pts.length <= 8 ? pts.map((_, i) => i) : [0, pts.length - 1, own.indexOf(Math.min(...own)), own.indexOf(Math.max(...own))]);
    pts.forEach((p, i) => {
      const last = i === pts.length - 1;
      g += `<circle cx="${f1(X(p.d))}" cy="${f1(Y(p.v))}" r="${last ? 9 : 6.5}" fill="${i === 0 ? C.bg : color}" stroke="${last ? C.bg : color}" stroke-width="${last ? 3 : 3.5}"/>`;
      if (label8.has(i)) {
        const anchor = i === 0 ? 'start' : last ? 'end' : 'middle';
        g += T(X(p.d) + (anchor === 'start' ? -4 : anchor === 'end' ? 4 : 0), Y(p.v) - 16, fmt(p.v, dec), { size: last ? 21 : 17, bold: last || i === 0, anchor });
      }
    });
    if (dates) {
      const want = Math.min(6, pts.length);
      const idx = new Set();
      for (let k = 0; k < want; k++) idx.add(want === 1 ? 0 : Math.round((k * (pts.length - 1)) / (want - 1)));
      [...idx].forEach((i, k, arr) => {
        const anchor = arr.length > 1 && k === 0 ? 'start' : arr.length > 1 && k === arr.length - 1 ? 'end' : 'middle';
        g += T(X(pts[i].d), bot + 32, itShort(pts[i].d, yr), { size: 17, fill: C.mut, anchor });
      });
    }
    return g;
  };
  const body =
    panel({ label: 'Grasso corporeo (%)', unit: 'punti', dec: 1, color: C.amberD, pts: comp.map((p) => ({ d: p.d, v: p.pct })), top: 160, bot: 318, dates: false }) +
    panel({ label: 'Massa magra (kg)', unit: 'kg', dec: 1, color: C.acc, pts: comp.map((p) => ({ d: p.d, v: p.lean })), top: 380, bot: 508, dates: true });
  return frame({ w, h, title, sub, studio, foot, body, desc: `${title}. ${sub || ''}` });
}

// ---------------------------------------------------------------- variazioni delle misure (barre divergenti)
// items [{label, delta, unit, dec}] · nomi a sinistra, barre al centro, valori in una colonna a destra: nulla si sovrappone
export function deltaChart({ title, sub, items, studio = '', foot = '', w = SIZE.w, h = SIZE.h }) {
  const list = items.slice(0, 10);
  const L = 300;
  const R = 270;
  const Tp = 150;
  const B = h - 90;
  const lo = Math.min(0, ...list.map((i) => i.delta));
  const hi = Math.max(0, ...list.map((i) => i.delta));
  const span = hi - lo || 1;
  const X = (v) => L + ((v - lo) / span) * (w - L - R);
  const rowH = Math.min(54, (B - Tp) / Math.max(1, list.length));
  let g = `<line x1="${f1(X(0))}" x2="${f1(X(0))}" y1="${Tp - 10}" y2="${f1(Tp + rowH * list.length)}" stroke="${C.mut}" stroke-width="2"/>`;
  list.forEach((it, i) => {
    const cy = Tp + rowH * i + rowH / 2;
    const x = X(it.delta);
    const bh = Math.min(30, rowH * 0.6);
    g += T(48, cy + 7, clip(it.label, 20), { size: 20 });
    if (Math.abs(it.delta) < 1e-9) g += `<circle cx="${f1(X(0))}" cy="${f1(cy)}" r="5" fill="${C.mut}"/>`;
    else g += `<rect x="${f1(Math.min(x, X(0)))}" y="${f1(cy - bh / 2)}" width="${f1(Math.abs(x - X(0)))}" height="${f1(bh)}" rx="5" fill="${it.delta < 0 ? C.acc : C.blue}"/>`;
    g += T(w - 48, cy + 7, `${fmtSigned(it.delta, it.dec == null ? 1 : it.dec)} ${it.unit || ''}`.trim(), { size: 21, bold: true, anchor: 'end' });
  });
  return frame({ w, h, title, sub, studio, foot, body: g, desc: `${title}. ${sub || ''}` });
}

// ---------------------------------------------------------------- peso da una visita all'altra (barre verticali)
// steps: risultato di weightSteps (la prima voce non ha variazione e non si disegna)
export function stepsChart({ title, sub, steps, studio = '', foot = '', w = SIZE.w, h = SIZE.h }) {
  let data = steps.filter((s) => s.delta != null);
  if (data.length > 8) data = data.slice(-8);
  const L = 60;
  const R = 56;
  const Tp = 170;
  const B = h - 130;
  const dl = data.map((s) => s.delta);
  let lo = Math.min(0, ...dl);
  let hi = Math.max(0, ...dl);
  if (hi - lo < 1e-9) { lo = -1; hi = 1; }
  const pad = (hi - lo) * 0.2;
  lo = lo < 0 ? lo - pad : 0;
  hi = hi > 0 ? hi + pad : 0;
  const Y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (B - Tp);
  const slot = (w - L - R) / data.length;
  const bw = Math.min(90, slot * 0.56);
  const yr = new Set(data.map((s) => s.d.slice(0, 4))).size > 1;
  let g = `<line x1="${L}" x2="${w - R}" y1="${f1(Y(0))}" y2="${f1(Y(0))}" stroke="${C.mut}" stroke-width="2"/>`;
  data.forEach((s, i) => {
    const cx = L + slot * (i + 0.5);
    const y = Y(s.delta);
    const top = Math.min(y, Y(0));
    const bh = Math.max(3, Math.abs(y - Y(0)));
    g += `<rect x="${f1(cx - bw / 2)}" y="${f1(top)}" width="${f1(bw)}" height="${f1(bh)}" rx="6" fill="${s.delta < 0 ? C.acc : s.delta > 0 ? C.blue : C.mut}"/>`;
    g += T(cx, s.delta > 0 ? top - 12 : top + bh + 26, fmtSigned(s.delta, 1), { size: 21, bold: true, anchor: 'middle' });
    g += T(cx, B + 40, itShort(s.d, yr), { size: 17, fill: C.mut, anchor: 'middle' });
    if (s.days != null) g += T(cx, B + 64, s.days === 1 ? '1 giorno' : `${s.days} giorni`, { size: 15, fill: C.mut, anchor: 'middle' });
  });
  g += T(L, 141, 'kg di differenza dalla visita precedente · sotto: giorni trascorsi', { size: 17, fill: C.mut });
  return frame({ w, h, title, sub, studio, foot, body: g, desc: `${title}. ${sub || ''}` });
}

// ---------------------------------------------------------------- riepilogo del percorso: da quanto a quanto, di quanto è cambiato
// tiles: [{label, unit, dec, from, to, delta, days, n}] (fino a 6)
export function summaryCard({ title, sub, tiles, studio = '', foot = '', w = SIZE.w, h = SIZE.h }) {
  const list = tiles.slice(0, 6);
  const cols = 2;
  const gap = 24;
  const tw = (w - 96 - gap) / cols;
  const rows = Math.ceil(list.length / cols) || 1;
  const th = Math.min(124, (h - 150 - 90 - gap * (rows - 1)) / rows);
  let g = '';
  list.forEach((t, i) => {
    const x = 48 + (i % cols) * (tw + gap);
    const y = 140 + Math.floor(i / cols) * (th + gap);
    const now = `${fmt(t.to, t.dec)}`;
    g += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(tw)}" height="${f1(th)}" rx="16" fill="${C.accL}"/>`;
    g += T(x + 22, y + 34, clip(t.label, 26), { size: 17, fill: C.mut, bold: true });
    g += T(x + 22, y + th - 26, now, { size: 40, bold: true }) + T(x + 22 + 25 * now.length + 8, y + th - 28, t.unit || '', { size: 20, fill: C.mut });
    if (t.delta != null) {
      g += T(x + tw - 22, y + 48, `${fmtSigned(t.delta, t.dec)} ${t.unit || ''}`.trim(), { size: 28, bold: true, fill: C.acc, anchor: 'end' });
      g += T(x + tw - 22, y + th - 26, `prima ${fmt(t.from, t.dec)}`, { size: 16, fill: C.mut, anchor: 'end' });
    } else {
      g += T(x + tw - 22, y + th - 26, 'primo controllo', { size: 16, fill: C.mut, anchor: 'end' });
    }
  });
  return frame({ w, h, title, sub, studio, foot, body: g, desc: `${title}. ${sub || ''}` });
}

// ---------------------------------------------------------------- insieme dei grafici per il paziente
// Nomi per chi legge (non quelli tecnici della tabella)
const PLABEL = { peso: 'Peso', vita: 'Vita', addome: 'Addome', fianchi: 'Fianchi', coscia: 'Coscia', torace: 'Torace', braccio: 'Braccio', bflesso: 'Braccio contratto', spalle: 'Spalle', polpaccio: 'Polpaccio', avambraccio: 'Avambraccio', fatBest: 'Grasso corporeo', fatKg: 'Massa grassa', leanKg: 'Massa magra' };
export const plabel = (t) => PLABEL[t.id] || t.label; // nome della misura come lo leggerà il paziente
// con il nome («Il peso di Mario») o, senza, in seconda persona («Il tuo peso»)
const TITLES = {
  percorso: (n) => (n ? `Il percorso di ${n}` : 'Il tuo percorso'),
  peso: (n) => (n ? `Il peso di ${n}` : 'Il tuo peso'),
  corpo: (n) => (n ? `Come cambia il corpo di ${n}` : 'Come cambia il tuo corpo'),
  misure: (n) => (n ? `Le misure di ${n}` : 'Le tue misure'),
  vita: (n) => (n ? `La vita di ${n}` : 'La tua vita'),
  visite: (n) => (n ? `Il peso di ${n}, visita per visita` : 'Il tuo peso, visita per visita'),
  sport: (n) => (n ? `Grasso e massa magra di ${n}` : 'Il tuo grasso e la tua massa magra'),
};

// model: risultato di reportModel · opts: { studio, name, goalWeight } (goalWeight: false = senza la linea dell'obiettivo; assente = quello salvato nel controllo)
export function patientCharts(model, opts = {}) {
  if (!model) return [];
  const { studio = '', name = '', goalWeight = null } = opts;
  const out = [];
  const period = model.visits > 1 ? `dal ${itLong(model.from)} al ${itLong(model.to)} · ${spanText(model.days)}` : `controllo del ${itLong(model.to)}`;
  const baseFoot = `Aggiornato al ${itDate(model.to)}`;
  const estFoot = model.usesSkin || model.comp.some((c) => c.source === 'stimata') ? `Stime da pliche e misure · ${baseFoot}` : baseFoot;
  const hasComp = model.tiles.some((t) => ['fatBest', 'fatKg', 'leanKg'].includes(t.id));
  const tiles = model.tiles.map((t) => ({ ...t, label: plabel(t) }));
  if (tiles.length) out.push({ id: 'riepilogo', title: 'Riepilogo', desc: 'Da dove sei partito e dove sei ora', svg: summaryCard({ title: TITLES.percorso(name), sub: period, tiles, studio, foot: hasComp ? estFoot : baseFoot }) });
  const w = model.weight;
  if (w.length) {
    const a = w[0];
    const b = w[w.length - 1];
    const d = b.v - a.v;
    const pct = a.v ? (d / a.v) * 100 : null;
    const sub = w.length > 1 ? `${fmtSigned(d, 1)} kg${pct != null ? ` (${fmtSigned(pct, 1)} %)` : ''} in ${spanText(daysBetween(a.d, b.d))}` : `Peso del ${itLong(b.d)}`;
    const tl = model.trend ? `tendenza: ${fmtSigned(model.trend.perWeek, 2)} kg a settimana` : '';
    out.push({ id: 'peso', title: 'Andamento del peso', desc: 'Il peso nel tempo, con la tendenza se ci sono abbastanza pesate', svg: lineChart({ title: TITLES.peso(name), sub, unit: 'kg', dec: 1, pts: w, trend: model.trend, goal: goalWeight === false ? null : goalWeight == null ? model.goalWeight : goalWeight, trendLabel: tl, studio, foot: baseFoot }) });
  }
  const stepN = (model.steps || []).filter((s) => s.delta != null).length;
  if (stepN >= 2) out.push({ id: 'visite', title: 'Peso da una visita all’altra', desc: 'Quanto cambia il peso fra un controllo e il successivo', svg: stepsChart({ title: TITLES.visite(name), sub: `${stepN} intervalli fra i controlli`, steps: model.steps, studio, foot: baseFoot }) });
  if (model.comp.length > 1) {
    const c = model.comp;
    const sub = `Grasso ${fmtSigned(c[c.length - 1].pct - c[0].pct, 1)} punti · massa magra ${fmtSigned(c[c.length - 1].lean - c[0].lean, 1)} kg in ${spanText(daysBetween(c[0].d, c[c.length - 1].d))}`;
    out.push({ id: 'sport', title: 'Grasso e massa magra (linee)', desc: 'Come cambiano nel tempo la percentuale di grasso e la massa magra (stime)', svg: athleteChart({ title: TITLES.sport(name), sub, comp: c, studio, foot: estFoot }) });
  }
  if (model.comp.length) {
    const c = model.comp;
    const sub = c.length > 1 ? `Massa grassa ${fmtSigned(c[c.length - 1].fat - c[0].fat, 1)} kg · massa magra ${fmtSigned(c[c.length - 1].lean - c[0].lean, 1)} kg` : 'Stima di massa magra e massa grassa';
    out.push({ id: 'composizione', title: 'Composizione corporea', desc: 'Massa magra e massa grassa (stime)', svg: compositionChart({ title: TITLES.corpo(name), sub, comp: c, studio, foot: estFoot }) });
  }
  if (model.circ.length) out.push({ id: 'misure', title: 'Variazione delle misure', desc: 'Circonferenze: differenza fra primo e ultimo controllo', svg: deltaChart({ title: TITLES.misure(name), sub: `Variazione ${period}`, items: model.circ.map((t) => ({ label: plabel(t), delta: t.delta, unit: 'cm', dec: 1 })), studio, foot: baseFoot }) });
  if (model.waist.length > 1) {
    const a = model.waist[0];
    const b = model.waist[model.waist.length - 1];
    out.push({ id: 'vita', title: 'Andamento della vita', desc: 'Circonferenza vita nel tempo', svg: lineChart({ title: TITLES.vita(name), sub: `${fmtSigned(b.v - a.v, 1)} cm in ${spanText(daysBetween(a.d, b.d))}`, unit: 'cm', pts: model.waist, color: C.violet, studio, foot: baseFoot }) });
  }
  return out;
}
