// PDF della lista della spesa: A4 verticale, reparti su due colonne, un quadratino da spuntare accanto a ogni voce.
// Come gli altri PDF porta l'intestazione dello studio; non contiene nulla dell'anamnesi né note cliniche.
import { clean, PDF_FONT, ensurePdfMake } from '../pdf.js';
import { INK, MUTED, ACC } from '../pdftheme.js';
import { daysLong } from './shopping.js';

const LINE = '#dfe6e2';
const PAGE = { w: 595.28, h: 841.89 };
const M = { l: 36, t: 34, r: 36, b: 40 };
export const SHOP_NOTE =
  'Quantità per tutti i giorni indicati, a crudo e al netto degli scarti come nel piano alimentare: per frutta con buccia, pesce o carne con l’osso conviene prenderne un po’ di più. Le voci «a piacere» non hanno una quantità fissa.';

// il carattere «≈» non c'è in tutti i font: sul PDF si scrive «circa»
const pdfText = (s) => clean(s).replace(/≈\s?/g, 'circa ');

// un oggetto nuovo per ogni riga: pdfmake modifica i nodi mentre impagina, quindi non vanno condivisi fra celle
const checkbox = () => ({ canvas: [{ type: 'rect', x: 0, y: 1.6, w: 8, h: 8, lineWidth: 0.8, lineColor: '#8a9a97' }] });
const NB = '\u00A0';

function sectionBlock(s, fs) {
  const body = s.items.map((i) => [
    checkbox(),
    { text: pdfText(i.name), fontSize: fs },
    i.qty
      ? { text: pdfText(i.qty).replace(/ /g, NB), bold: true, color: ACC, alignment: 'right', fontSize: fs }
      : { text: '' },
  ]);
  return [
    {
      text: pdfText(s.label).toUpperCase(),
      bold: true,
      color: ACC,
      fontSize: fs - 1.2,
      characterSpacing: 0.9,
      margin: [0, 9, 0, 3],
    },
    {
      table: { widths: [14, '*', 'auto'], body, dontBreakRows: true },
      layout: {
        hLineWidth: (i, node) => (i === 0 || i === node.table.body.length ? 0 : 0.4),
        vLineWidth: () => 0,
        hLineColor: () => LINE,
        paddingLeft: () => 0,
        paddingRight: () => 0,
        paddingTop: () => 2.6,
        paddingBottom: () => 2.2,
      },
    },
  ];
}

// divide i reparti in due colonne di altezza simile, senza spezzare un reparto
export function splitColumns(sections) {
  const w = sections.map((s) => s.items.length + 2.2);
  const tot = w.reduce((a, b) => a + b, 0);
  let acc = 0;
  let cut = sections.length;
  for (let i = 0; i < sections.length; i++) {
    if (acc + w[i] / 2 >= tot / 2) {
      cut = i;
      break;
    }
    acc += w[i];
  }
  if (cut === 0 && sections.length > 1) cut = 1;
  return [sections.slice(0, cut), sections.slice(cut)];
}

export function buildShoppingPdfDef({ list, doc, prac, fs = 10 }) {
  const pr = prac || {};
  const W = PAGE.w - M.l - M.r;
  const [a, b] = splitColumns(list.sections);
  const stack = (secs) => ({ stack: secs.flatMap((s) => sectionBlock(s, fs)) });
  const sub = clean([pr.title, pr.contact].filter(Boolean).join('  ·  '));
  const meta = [
    doc.patient && doc.patient.name && `Paziente: ${clean(doc.patient.name)}`,
    doc.patient && doc.patient.date && `Data: ${clean(doc.patient.date)}`,
  ]
    .filter(Boolean)
    .join('      ');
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
            { text: 'Lista della spesa', fontSize: 19, bold: true, alignment: 'right', lineHeight: 1.1 },
            { text: `Giorni: ${daysLong(list.days)}`, fontSize: 8.5, color: MUTED, alignment: 'right' },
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
      margin: [0, 6, 0, 2],
    },
    { columns: [{ ...stack(a), width: '*' }, ...(b.length ? [{ ...stack(b), width: '*' }] : [])], columnGap: 26 },
    { text: SHOP_NOTE, fontSize: 7.5, italics: true, color: MUTED, margin: [0, 14, 0, 0] },
  ];
  return {
    pageSize: 'A4',
    pageMargins: [M.l, M.t, M.r, M.b],
    info: { title: 'Lista della spesa', author: clean(pr.name || '') },
    content,
    footer: (cur, total) => ({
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
          text: total > 1 ? `Pagina ${cur} di ${total}` : 'Lista della spesa',
          alignment: 'right',
          fontSize: 7,
          color: MUTED,
          width: '*',
        },
      ],
      margin: [M.l, 12, M.r, 0],
    }),
    defaultStyle: { font: PDF_FONT.name, fontSize: fs, color: INK, lineHeight: 1.1 },
  };
}

export async function makeShoppingPdf(args) {
  const pm = await ensurePdfMake();
  let pages = 1;
  const def = buildShoppingPdfDef(args);
  const orig = def.footer;
  def.footer = (cur, total) => {
    pages = total;
    return orig(cur, total);
  };
  const buf = await new Promise((resolve, reject) => {
    try {
      pm.createPdf(def).getBuffer((b) => resolve(b));
    } catch (e) {
      reject(e);
    }
  });
  return { blob: new Blob([buf], { type: 'application/pdf' }), pages };
}
