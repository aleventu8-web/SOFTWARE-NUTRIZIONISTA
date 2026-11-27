// PDF del piano settimanale: UNA pagina A4 orizzontale, 7 giorni × pasti, senza note e senza calorie.
// Il corpo del testo si adatta (da 9,5 a 5,5 pt) finché tutto sta in una pagina.
import { clean, PDF_FONT, ensurePdfMake } from '../pdf.js';
import { DAYS, lineParts } from './lines.js';
import { lineEye, EYE_NOTE } from '../occhio.js';
import { INK, MUTED, ACC, TINT } from '../pdftheme.js';

// griglia: linee e fondo un po' diversi da quelli del PDF paziente
const LINE = '#dfe6e2',
  TINT2 = '#f5f9f7';
export const WEEK_LEGEND = 'Pesi a crudo e al netto degli scarti, salvo dove indicato (es. legumi cotti).';
const NB = '\u00A0';
const PAGE = { w: 841.89, h: 595.28 },
  M = { l: 26, t: 24, r: 26, b: 34 };
const FS_MIN = 5.5,
  FS_MAX = 10.5;

function buildWeekPdfDef({ doc, week, prac, db, fs = 8, onPages }) {
  const pr = prac || {};
  const eye = lineEye(doc, db); // porzioni a occhio, se attive nel piano
  const used = new Map();
  const W = PAGE.w - M.l - M.r;
  const meals = (week.meals || []).filter((m) => m.on && week.cells && week.cells[m.id]);
  const first = Math.round(Math.min(78, Math.max(56, W * 0.085)));
  const day = { alignment: 'center', bold: true, color: ACC, fontSize: fs + 1.2, fillColor: TINT };
  const head = [{ text: '', fillColor: TINT }, ...DAYS.map((d) => ({ text: d, ...day }))];
  const body = [head];
  for (const m of meals) {
    const row = [{ text: clean(m.title), bold: true, color: ACC, fontSize: fs + 0.6, fillColor: TINT2 }];
    for (let d = 0; d < 7; d++) {
      const c = week.cells[m.id][d];
      const lines = (c && c.lines) || [];
      const stack = lines
        .map((l) => {
          const p = lineParts(l, eye);
          if (eye && l.q != null) {
            const e = eye.of(l);
            if (e && e.legend) used.set(e.name, e.legend);
          }
          const nm = clean(p.name);
          // la quantità non va a capo fra numero e unità; una porzione a occhio lunga può andare a capo dopo «≈»
          const q = clean(p.qty)
            .replace(/(\d) /g, '$1' + NB)
            .replace(/ (g|ml)\b/g, NB + '$1');
          if (!nm && !q) return null;
          return {
            text: [{ text: nm }, q ? { text: (nm ? ' ' : '') + q, bold: true, color: ACC } : ''],
            margin: [0, 0, 0, fs * 0.28],
          };
        })
        .filter(Boolean); // la quantità non va mai a capo tra numero e unità
      row.push(stack.length ? { stack } : { text: '' });
    }
    body.push(row);
  }
  const meta = [
    doc.patient && doc.patient.name && `Paziente: ${clean(doc.patient.name)}`,
    doc.patient && doc.patient.date && `Data: ${clean(doc.patient.date)}`,
  ]
    .filter(Boolean)
    .join('      ');
  const sub = clean([pr.title, pr.contact].filter(Boolean).join('  ·  '));
  const docTitle = clean(doc.title || '');
  const extra = docTitle && !/^piano alimentare$/i.test(docTitle) ? docTitle : '';
  const content = [
    {
      columns: [
        {
          width: '*',
          stack: [
            pr.name
              ? { text: clean(pr.name).toUpperCase(), fontSize: 8.5, bold: true, color: ACC, characterSpacing: 1.3 }
              : { text: '' },
            sub ? { text: sub, fontSize: 7.5, color: MUTED, margin: [0, 2, 0, 0] } : { text: '' },
          ],
        },
        {
          width: 'auto',
          stack: [
            { text: 'Piano settimanale', fontSize: 19, bold: true, alignment: 'right', lineHeight: 1.1 },
            extra ? { text: extra, fontSize: 8, color: MUTED, alignment: 'right' } : { text: '' },
            meta ? { text: meta, fontSize: 8.5, color: MUTED, alignment: 'right', margin: [0, 1, 0, 0] } : { text: '' },
          ],
        },
      ],
    },
    {
      canvas: [
        { type: 'rect', x: 0, y: 0, w: 56, h: 3, color: ACC },
        { type: 'line', x1: 56, y1: 1.5, x2: W, y2: 1.5, lineWidth: 0.6, lineColor: LINE },
      ],
      margin: [0, 6, 0, 7],
    },
    {
      table: { headerRows: 1, dontBreakRows: true, widths: [first, ...Array(7).fill('*')], body },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => LINE,
        vLineColor: () => LINE,
        paddingLeft: () => 3.5,
        paddingRight: () => 3.5,
        paddingTop: () => 3,
        paddingBottom: () => 2.5,
      },
    },
  ];
  if (used.size)
    content.push({
      text: [
        { text: 'A occhio: ', bold: true, color: ACC },
        [...used.entries()].map(([n, t]) => `${n}: ${clean(t)}`).join(' · ') + '. ' + EYE_NOTE,
      ],
      fontSize: Math.max(5.5, fs - 0.8),
      color: MUTED,
      margin: [0, 5, 0, 0],
    });
  if (week.legend)
    content.push({
      text: WEEK_LEGEND,
      fontSize: Math.max(5.5, fs - 0.8),
      italics: true,
      color: MUTED,
      margin: [0, 5, 0, 0],
    });
  return {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [M.l, M.t, M.r, M.b],
    info: { title: 'Piano settimanale', author: clean(pr.name || '') },
    content,
    footer: (cur, total) => {
      if (onPages) onPages(total);
      return {
        columns: [
          { text: clean([pr.name, pr.title].filter(Boolean).join(' · ')), fontSize: 7, color: MUTED, width: '*' },
          {
            text: clean((doc.patient && doc.patient.name) || ''),
            fontSize: 7,
            color: MUTED,
            alignment: 'center',
            width: 'auto',
          },
          {
            text: total > 1 ? `Pagina ${cur} di ${total}` : 'Piano settimanale',
            alignment: 'right',
            fontSize: 7,
            color: MUTED,
            width: '*',
          },
        ],
        margin: [M.l, 12, M.r, 0],
      };
    },
    defaultStyle: { font: PDF_FONT.name, fontSize: fs, color: INK, lineHeight: 1.12 },
  };
}

const gen = (pm, def) =>
  new Promise((resolve, reject) => {
    try {
      pm.createPdf(def).getBuffer((b) => resolve(b));
    } catch (e) {
      reject(e);
    }
  });
// cerca il corpo del testo più grande per cui il piano sta in una pagina (ricerca a passi di 0,25 pt)
export async function fitWeekPdf(pm, args, { min = FS_MIN, max = FS_MAX } = {}) {
  const attempt = async (fs) => {
    let pages = 1;
    const def = buildWeekPdfDef({
      ...args,
      fs,
      onPages: (n) => {
        pages = n;
      },
    });
    const buf = await gen(pm, def);
    return { def, buf, pages, fs };
  };
  let lo = Math.round(min * 4),
    hi = Math.round(max * 4),
    best = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = await attempt(mid / 4);
    if (r.pages <= 1) {
      best = r;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return best || attempt(min); // se nemmeno al minimo ci sta, si restituisce comunque (pages > 1) e l'app avvisa
}

export async function makeWeekPdf(args) {
  const pm = await ensurePdfMake();
  const r = await fitWeekPdf(pm, args);
  return { blob: new Blob([r.buf], { type: 'application/pdf' }), pages: r.pages, fs: r.fs };
}
