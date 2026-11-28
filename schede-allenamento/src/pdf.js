// PDF della scheda per il cliente (pdfmake). Stessa logica della vista Cliente: niente appunti privati, contenuti scelti dal coach.
import { proOf } from './embed.js';
import { weekList, fmtRange, fmtRest, fmtRir, rowCells, planFileName } from './engine.js';
import { legendFor, whoOf, fmtDate, imagesWanted, exIdsOf, chosenWeeks } from './Client.jsx';
import { images, jpegOf } from './eximg.js';

export const INK = '#18222d';
export const MUTED = '#5b6a79';
export const ACC = '#0f766e';
export const TINT = '#e3f4f2';
const LINE = '#dbe2e9';
const AMBER = '#fff7e8';

const EMOJI = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}]/gu;
export const clean = (s) =>
  String(s == null ? '' : s)
    .replace(EMOJI, '')
    .replace(/[‑−]/g, '-')
    .replace(/→/g, '->')
    .replace(/×/g, 'x')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

export const PDF_FONT = { name: 'Roboto' };

// ---------- costruzione del documento ----------
const box = (nodes, fill, bar) => ({
  table: { widths: ['*'], body: [[{ stack: nodes }]] },
  layout: {
    fillColor: () => fill,
    hLineWidth: () => 0,
    vLineWidth: (k) => (k === 0 ? 3 : 0),
    vLineColor: () => bar,
    paddingLeft: () => 10,
    paddingRight: () => 8,
    paddingTop: () => 6,
    paddingBottom: () => 6,
  },
  margin: [0, 0, 0, 10],
});

const PIC = 34; // lato dell'immagine di un esercizio nel PDF (punti)
// cella del nome: se la scheda ha le immagini, miniatura a sinistra (o uno spazio vuoto, per tenere allineati i nomi)
const nameCell = (imgs, exId, nodes, extra) => {
  if (!imgs) return { stack: nodes, ...(extra || {}) };
  const key = exId ? imgs.map.get(exId) : null;
  const pic = key ? { width: PIC, stack: [{ image: key, fit: [PIC, PIC] }] } : { width: PIC, text: '' };
  return { columns: [pic, { width: '*', stack: nodes }], columnGap: 8, ...(extra || {}) };
};

function sessionNode(plan, rs, cv, scale, imgs) {
  const showRest = cv.showRest, showRir = cv.showRir;
  const widths = [20, '*', 34, 52];
  if (showRest) widths.push(48);
  if (showRir) widths.push(44);
  const N = widths.length;
  const th = (t, al) => ({ text: t, style: 'th', alignment: al || 'center' });
  const head = [th('#'), th('Esercizio', 'left'), th('Serie'), th('Reps')];
  if (showRest) head.push(th('Rec.'));
  if (showRir) head.push(th(scale));
  const body = [head];
  const note = (n) => (cv.showNotes && n ? [{ text: clean(n), style: 'exNote' }] : []);
  const cell = (t, extra) => ({ text: clean(t), style: 'td', alignment: 'center', ...(extra || {}) });
  let nRows = 0;
  for (const r of rs.rows) {
    const start = body.length; // righe in rosso: modifiche rispetto alla scheda precedente
    if (r.kind === 'text') {
      if (r.vis !== 'client' || (!r.title && !r.body)) continue;
      const parts = [];
      if (r.title) parts.push({ text: clean(r.title), bold: true, fontSize: 9.5 });
      if (r.body) parts.push({ text: clean(r.body), fontSize: 9, color: MUTED });
      body.push([{ stack: parts, colSpan: N, fillColor: AMBER }, ...Array(N - 1).fill({})]);
      nRows++;
    } else if (r.kind === 'ex') {
      const row = [
        cell(r.label, { color: MUTED, bold: true }),
        nameCell(imgs, r.exId, [{ text: clean(r.name || '-'), style: 'exName' }, ...(r.intensity ? [{ text: clean(r.intensity), style: 'exNote', color: ACC }] : []), ...note(r.noteClient)]),
        cell(String(r.sets)),
        cell(rowCells(r, scale).reps),
      ];
      if (showRest) row.push(cell(rowCells(r, scale).rest));
      if (showRir) row.push(cell(rowCells(r, scale).rir));
      body.push(row);
      nRows++;
    } else {
      const grp = [
        cell(r.letter, { color: ACC, bold: true, fillColor: TINT }),
        {
          stack: [
            { text: clean(`${r.kindLabel} ${r.letter}`), style: 'exName' },
            { text: 'Esercizi uno di seguito all\'altro, recupero solo a fine giro.', style: 'exNote' },
            ...note(r.noteClient),
          ],
          fillColor: TINT,
        },
        cell(String(r.sets), { fillColor: TINT }),
        cell('', { fillColor: TINT }),
      ];
      if (showRest) grp.push(cell(fmtRest(r.rest), { fillColor: TINT }));
      if (showRir) grp.push(cell('', { fillColor: TINT }));
      body.push(grp);
      for (const it of r.items) {
        const row = [
          cell(it.label, { color: MUTED, bold: true }),
          nameCell(imgs, it.exId, [{ text: clean(it.name || '-'), style: 'exName' }, ...note(it.noteClient)], { margin: [10, 0, 0, 0] }),
          cell(''),
          cell(fmtRange(it.reps)),
        ];
        if (showRest) row.push(cell(''));
        if (showRir) row.push(cell(fmtRir(it.rir, scale)));
        body.push(row);
      }
      nRows += 1 + r.items.length;
    }
    if (r.chg) for (const row of body.slice(start)) row.forEach(redden);
  }
  const dur = cv.showDuration ? `  ·  circa ${Math.round(rs.minutes + plan.params.warmupMin)} min` : '';
  const title = {
    text: [{ text: clean(rs.name), style: 'sess' }, { text: dur, style: 'sessDur' }],
    margin: [0, 10, 0, 3],
  };
  const parts = [title];
  if (rs.note) parts.push({ text: clean(rs.note), style: 'note' });
  const tb = {
    table: { headerRows: 1, widths, body },
    layout: {
      fillColor: (i) => (i === 0 ? ACC : null),
      hLineWidth: (i, n) => (i === 0 || i === n.table.body.length ? 0 : 0.4),
      vLineWidth: () => 0,
      hLineColor: () => LINE,
      paddingTop: () => 4.5,
      paddingBottom: () => 4.5,
      paddingLeft: () => 5,
      paddingRight: () => 5,
    },
    margin: [0, 0, 0, 6],
  };
  parts.push(tb);
  // una seduta di dimensioni normali non si spezza fra due pagine
  return nRows <= (imgs ? 9 : 16) ? [{ stack: parts, unbreakable: true }] : [{ stack: [title, ...(rs.note ? [parts[1]] : [])], unbreakable: true }, tb];
}

// colora di rosso il testo di una cella (anche dentro le pile di testo)
export const RED = '#c62828';
function redden(c) {
  if (!c || typeof c !== 'object') return;
  if (c.text !== undefined) c.color = RED;
  if (Array.isArray(c.stack)) c.stack.forEach(redden);
  if (Array.isArray(c.columns)) c.columns.forEach(redden);
}

export function buildPlanPdfDef({ plan, allWeeks, prac, imgs }) {
  const cv = plan.clientView;
  const t = plan.text;
  const scale = plan.params.scale;
  const weeks = weekList(plan.params);
  const only = allWeeks.filter((_, i) => cv.weeks === 'all' || weeks[i] === cv.weeks);
  const chosen = only.length ? only : allWeeks;
  const who = whoOf(plan);
  const pro = prac || proOf(plan);
  const content = [];

  const meta = [plan.date && clean(fmtDate(plan.date)), `${clean(plan.protocolName)}${plan.variant && plan.variant !== 'Base' ? ' · ' + clean(plan.variant) : ''}`].filter(Boolean).join('  ·  ');
  content.push({
    table: {
      widths: ['*'],
      body: [[{
        stack: [
          { text: 'SCHEDA DI ALLENAMENTO', fontSize: 8, color: '#d7efec', characterSpacing: 1.8, bold: true },
          { text: clean(who ? who.toUpperCase() : 'NOME COGNOME'), fontSize: 24, bold: true, color: '#ffffff', margin: [0, 5, 0, 3], lineHeight: 1.15 },
          { text: meta, fontSize: 9.5, color: '#e8f6f4' },
        ],
      }]],
    },
    layout: { fillColor: () => ACC, hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 20, paddingRight: () => 20, paddingTop: () => 18, paddingBottom: () => 16 },
    margin: [0, 0, 0, 14],
  });
  if (chosen.some((w) => w.sessions.some((s) => s.rows.some((r) => r.chg)))) content.push({ text: 'In rosso le modifiche rispetto alla scheda precedente.', fontSize: 9, color: RED, margin: [0, 0, 0, 8] });
  if (plan.planNote) content.push(box([{ text: clean(plan.planNote), fontSize: 9.5 }], '#f1f7f6', ACC));

  if (cv.principi && t.principi.length) {
    content.push({ text: 'PRINCIPI DELL\'ALLENAMENTO', style: 'h2' });
    content.push({
      columns: t.principi.map((x) => ({
        width: '*',
        table: { widths: ['*'], body: [[{ stack: [
          { text: clean(x.title), bold: true, fontSize: 10.5, color: INK, margin: [0, 0, 0, 3] },
          { text: clean(x.body), fontSize: 9, color: MUTED },
        ] }]] },
        layout: { hLineWidth: () => 0.7, vLineWidth: () => 0.7, hLineColor: () => '#e3e9ee', vLineColor: () => '#e3e9ee', paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 9, paddingBottom: () => 9 },
      })),
      columnGap: 10,
      margin: [0, 0, 0, 8],
    });
  }
  if (cv.riscaldamento && t.riscaldamento.length) {
    content.push({ text: 'RISCALDAMENTO', style: 'h2' });
    content.push({
      table: {
        widths: [46, '*'],
        body: t.riscaldamento.map((x) => [
          { text: clean(x.time), style: 'pill' },
          { stack: [{ text: clean(x.title), bold: true, fontSize: 10 }, { text: clean(x.body), fontSize: 9, color: MUTED }] },
        ]),
      },
      layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 3, paddingBottom: () => 3, paddingLeft: () => 0, paddingRight: () => 6 },
      margin: [0, 0, 0, 6],
    });
  }
  if (cv.progressione && t.progressione) {
    content.push({ text: 'COME PROGREDIRE', style: 'h2' });
    content.push({ text: clean(t.progressione), style: 'p' });
  }
  const leg = legendFor(plan);
  if (cv.legenda && leg.length) {
    content.push({ text: 'LEGENDA', style: 'h2' });
    content.push({
      table: { widths: [44, '*'], body: leg.map((x) => [{ text: clean(x.k), bold: true, color: ACC, fontSize: 9.5 }, { text: clean(x.v), fontSize: 9, color: MUTED }]) },
      layout: { hLineWidth: (i, n) => (i === 0 || i === n.table.body.length ? 0 : 0.4), vLineWidth: () => 0, hLineColor: () => LINE, paddingTop: () => 3.5, paddingBottom: () => 3.5, paddingLeft: () => 0, paddingRight: () => 4 },
      margin: [0, 0, 0, 6],
    });
  }

  chosen.forEach((w, i) => {
    const title = w.deload ? 'Settimana di scarico (deload)' : `Settimana ${w.n}`;
    content.push({ text: title, style: 'wk', pageBreak: 'before', margin: [0, 0, 0, 4] });
    content.push({ canvas: [{ type: 'line', x1: 0, y1: 1, x2: 507, y2: 1, lineWidth: 1.6, lineColor: ACC }], margin: [0, 0, 0, 8] });
    if (w.note) content.push(box([{ text: clean(w.note), fontSize: 9.5 }], AMBER, '#e8a317'));
    w.sessions.forEach((rs) => sessionNode(plan, rs, cv, scale, imgs).forEach((n) => content.push(n)));
  });

  if (t.footerTip || t.footerRef || pro.name) {
    const parts = [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 507, y2: 0, lineWidth: 0.6, lineColor: LINE }], margin: [0, 0, 0, 8] }];
    if (t.footerTip) parts.push({ text: clean(t.footerTip), fontSize: 9.5, color: INK, margin: [0, 0, 0, 3] });
    if (t.footerRef) parts.push({ text: clean(t.footerRef), fontSize: 8, color: MUTED });
    if (pro.name) parts.push({ text: clean(pro.name), bold: true, fontSize: 10, margin: [0, 8, 0, 0] });
    if (pro.role) parts.push({ text: clean(pro.role), fontSize: 8.5, color: MUTED });
    if (pro.web) parts.push({ text: clean(pro.web), fontSize: 8.5, color: MUTED });
    content.push({ stack: parts, margin: [0, 16, 0, 0], unbreakable: true });
  }

  return {
    pageSize: 'A4',
    pageMargins: [44, 50, 44, 60],
    info: { title: clean(planFileName(plan)), author: clean(pro.name || '') },
    ...(imgs ? { images: imgs.dict } : {}),
    content,
    footer: (cur, total) => ({
      stack: [
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 507, y2: 0, lineWidth: 0.5, lineColor: LINE }], margin: [0, 0, 0, 5] },
        {
          columns: [
            { text: clean([pro.name, pro.web].filter(Boolean).join('  ·  ')), style: 'foot', width: '*' },
            { text: clean(who), style: 'foot', alignment: 'center', width: 'auto', noWrap: true },
            { text: `Pagina ${cur} di ${total}`, alignment: 'right', style: 'foot', width: '*' },
          ],
        },
      ],
      margin: [44, 14, 44, 0],
    }),
    defaultStyle: { font: PDF_FONT.name, fontSize: 10, color: INK, lineHeight: 1.22 },
    styles: {
      prac: { fontSize: 9, bold: true, color: ACC, characterSpacing: 1.4 },
      pracSub: { fontSize: 8.5, color: MUTED, margin: [0, 2, 0, 14] },
      title: { fontSize: 26, bold: true, margin: [0, 0, 0, 4], lineHeight: 1.15 },
      meta: { fontSize: 10, color: MUTED },
      h2: { fontSize: 9.5, bold: true, color: ACC, characterSpacing: 1.1, margin: [0, 14, 0, 7] },
      wk: { fontSize: 18, bold: true, color: INK },
      sess: { fontSize: 12.5, bold: true },
      sessDur: { fontSize: 9, color: MUTED },
      p: { margin: [0, 0, 0, 6], lineHeight: 1.3, fontSize: 9.5, color: '#33414e' },
      note: { italics: true, color: MUTED, fontSize: 9.5, margin: [0, 0, 0, 5] },
      th: { bold: true, fontSize: 8.5, color: '#ffffff' },
      td: { fontSize: 9.5 },
      exName: { bold: true, fontSize: 10 },
      exNote: { fontSize: 8.5, color: MUTED, margin: [0, 1, 0, 0] },
      pill: { fontSize: 8.5, bold: true, color: ACC, background: TINT, alignment: 'center' },
      foot: { fontSize: 7.5, color: MUTED },
    },
  };
}

// ---------- pdfmake: si carica solo alla prima esportazione ----------
const PDFMAKE_BASE = typeof __PDFMAKE_BASE__ !== 'undefined' ? __PDFMAKE_BASE__ : 'vendor/';
export async function ensurePdfMake() {
  if (window.pdfMake && window.pdfMake.vfs && Object.keys(window.pdfMake.vfs).length) {
    await ensurePoppins(window.pdfMake);
    return window.pdfMake;
  }
  const load = (src) =>
    new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error('Impossibile caricare ' + src.split('/').pop() + ': controlla la connessione e riprova'));
      document.head.appendChild(s);
    });
  if (!window.pdfMake) await load(PDFMAKE_BASE + 'pdfmake.min.js');
  if (!window.pdfMake.vfs || !Object.keys(window.pdfMake.vfs).length) await load(PDFMAKE_BASE + 'vfs_fonts.js');
  await ensurePoppins(window.pdfMake);
  return window.pdfMake;
}
async function ensurePoppins(pm) {
  if (pm.fonts && pm.fonts.Poppins) { PDF_FONT.name = 'Poppins'; return; }
  try {
    const r = await fetch('data/poppins-vfs.json');
    if (!r.ok) throw new Error('font');
    Object.assign(pm.vfs, await r.json());
    pm.fonts = { ...(pm.fonts || {}), Poppins: { normal: 'Poppins-Regular.ttf', bold: 'Poppins-SemiBold.ttf', italics: 'Poppins-Italic.ttf', bolditalics: 'Poppins-SemiBoldItalic.ttf' } };
    PDF_FONT.name = 'Poppins';
  } catch (e) { PDF_FONT.name = 'Roboto'; } // se il font non si carica si usa quello di riserva
}

// immagini degli esercizi usate nella scheda, in JPEG piccolo; ogni immagine entra nel PDF una volta sola anche se l'esercizio compare più volte
export async function preparePdfImages(plan, allWeeks) {
  if (!imagesWanted(plan.clientView)) return null;
  const ids = [...exIdsOf(chosenWeeks(plan, allWeeks))].filter((id) => images.has(id));
  if (!ids.length) return null;
  const dict = {}; const map = new Map(); let n = 0;
  for (const id of ids) {
    try {
      const j = await jpegOf(id);
      if (j) { n += 1; dict['ex' + n] = j.src; map.set(id, 'ex' + n); }
    } catch (e) { /* quell'esercizio resta senza immagine */ }
  }
  return map.size ? { dict, map } : null;
}

export async function makePlanPdfBlob(args) {
  const pm = await ensurePdfMake();
  const imgs = args.imgs === undefined ? await preparePdfImages(args.plan, args.allWeeks) : args.imgs;
  const def = buildPlanPdfDef({ ...args, imgs });
  return new Promise((resolve, reject) => {
    try { pm.createPdf(def).getBlob(resolve); } catch (e) { reject(e); }
  });
}
