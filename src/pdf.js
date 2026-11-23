// Esportazione PDF per il paziente (pdfmake). Calorie e macronutrienti NON compaiono, salvo che il professionista li attivi (doc.nutriMeals, doc.nutriTotal).
import { host } from './embed.js';
import { displayName, qtyText, nutriLine, ALT_COUNT_NOTE } from './engine.js';
import { INK, MUTED, ACC, TINT } from './pdftheme.js';

const EMOJI = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}]/gu;
export const clean = (s) =>
  String(s == null ? '' : s)
    .replace(EMOJI, '')
    .replace(/[‑−]/g, '-')
    .replace(/→/g, '->')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

export const PDF_FONT = { name: 'Roboto' };
const LINE = '#e3e8e5';

function rowsFor(doc, calc, rows, withGrams) {
  const out = [];
  for (const row of rows) {
    if (row.hidden) continue;
    const r = calc.byRow[row.id];
    const food = r && r.food;
    const name = clean(food ? displayName(food, doc.variant).name : row.label);
    if (!name) continue;
    out.push([
      { text: name, style: 'rowName' },
      {
        text: r && food ? clean(qtyText(food, r, withGrams)) : '',
        style: 'rowQty',
        alignment: 'right',
        noWrap: true,
        color: ACC,
      },
    ]);
  }
  return out;
}
const rowsTable = (body) => ({
  table: { widths: ['*', 'auto'], body },
  layout: {
    hLineWidth: (i, n) => (i === 0 || i === n.table.body.length ? 0 : 0.4),
    vLineWidth: () => 0,
    hLineColor: () => LINE,
    paddingTop: () => 4.5,
    paddingBottom: () => 4.5,
    paddingLeft: () => 0,
    paddingRight: () => 0,
  },
  margin: [0, 0, 0, 4],
});

// titolo di pasto: fascia chiara con barra laterale
function bandTitle(t, nut) {
  const cells = nut
    ? [
        { text: t, style: 'meal', width: 'auto' },
        { text: nut, style: 'nutri', alignment: 'right' },
      ]
    : [{ text: t, style: 'meal' }];
  return {
    table: { widths: nut ? ['auto', '*'] : ['*'], body: [cells] },
    layout: {
      fillColor: () => TINT,
      hLineWidth: () => 0,
      vLineWidth: (k) => (k === 0 ? 3 : 0),
      vLineColor: () => ACC,
      paddingLeft: () => 10,
      paddingRight: () => 8,
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
    margin: [0, 12, 0, 5],
  };
}
function countRows(b) {
  let n = 0;
  const w = (x) => {
    if (x.hidden) return;
    if (x.rows) n += x.rows.filter((r) => !r.hidden).length + 1;
    (x.children || []).forEach(w);
    (x.options || []).forEach((o) => (o.children || []).forEach(w));
  };
  w(b);
  return n;
}
// titoli e sottotitoli restano sempre attaccati al contenuto che segue
const flat = (x) => (x && x.stack && x.unbreakable ? x.stack : [x]); // niente blocchi 'unbreakable' annidati: pdfmake li perde
function keepHeads(nodes) {
  const out = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i],
      nx = nodes[i + 1];
    const n2 = nodes[i + 2];
    if (n.style === 'h2' && nx && (nx.style === 'p' || nx.style === 'note') && n2 && n2.unbreakable && !n2.pageBreak) {
      out.push({ stack: [n, nx, ...flat(n2)], unbreakable: true });
      i += 2;
    } // titolo + introduzione + primo pasto
    else if ((n.style === 'h2' || n.style === 'h3') && nx && !nx._pb && !nx.table && !nx.pageBreak) {
      out.push({ stack: [n, ...flat(nx)], unbreakable: true });
      i++;
    } else out.push(n);
  }
  return out;
}

// pdfmake 0.2.7 perde i blocchi 'unbreakable' annidati dentro altri 'unbreakable': si tiene solo quello più esterno
function flattenNested(n, inside) {
  if (!n || !n.stack) return [n];
  const un = !!n.unbreakable;
  const kids = n.stack.flatMap((k) => flattenNested(k, inside || un));
  if (inside) return kids;
  return [{ ...n, stack: kids }];
}

export function buildPdfDef({ doc, calc, withGrams, prac }) {
  const J = (list) => list.filter(Boolean);
  function blockNodes(b) {
    if (b.hidden) return [];
    switch (b.type) {
      case 'text': {
        if (b.kind === 'ul') {
          const it = (b.items || []).map(clean).filter(Boolean);
          return it.length ? [{ ul: it, style: 'p', margin: [8, 0, 0, 8], markerColor: ACC }] : [];
        }
        const t = clean(b.text);
        if (!t) return [];
        if (b.kind === 'h2') return [{ text: t, style: 'h2', _h2: true, margin: [0, 18, 0, 6] }];
        if (b.kind === 'h3') return [{ text: t, style: 'h3' }];
        if (b.kind === 'note') return [{ text: t, style: 'note' }];
        return [{ text: t, style: 'p' }];
      }
      case 'pagebreak':
        return [{ text: '', pageBreak: 'before', fontSize: 1, margin: [0, 0, 0, 0], _pb: true }];
      case 'table': {
        const rows = b.rows.filter((r) => r.some((c) => clean(c)));
        if (!rows.length) return [];
        const cols = Math.max(...rows.map((r) => r.length));
        const body = rows.map((r, i) =>
          Array.from({ length: cols }).map((_, j) => ({
            text: clean(r[j]),
            style: b.header && i === 0 ? 'th' : 'td',
            fillColor: b.header && i === 0 ? TINT : null,
          })),
        );
        const tb = {
          table: { headerRows: b.header ? 1 : 0, widths: Array(cols).fill('*'), body },
          layout: {
            hLineWidth: (k, n) => (k === 0 || k === n.table.body.length ? 0.8 : 0.4),
            vLineWidth: () => 0,
            hLineColor: (k, n) => (k === 0 || k === n.table.body.length ? ACC : LINE),
            paddingTop: () => 4.5,
            paddingBottom: () => 4.5,
            paddingLeft: () => 6,
            paddingRight: () => 6,
          },
          margin: [0, 2, 0, 10],
        };
        if (rows.length <= 12) tb.unbreakable = true; // le tabelle piccole non si spezzano fra due pagine
        return [tb];
      }
      case 'foods': {
        const body = rowsFor(doc, calc, b.rows, withGrams);
        const t = clean(b.title);
        const nt = clean(b.note);
        if (!body.length && !t) return [];
        return [
          {
            stack: J([
              t ? { text: t, style: 'gt' } : null,
              nt ? { text: nt, style: 'note' } : null,
              body.length ? rowsTable(body) : null,
            ]),
            unbreakable: true,
          },
        ];
      }
      case 'exchange': {
        const body = rowsFor(doc, calc, b.rows, withGrams);
        if (!body.length) return [];
        const t = clean(b.title);
        return [
          {
            stack: J([
              t ? { text: t, style: 'gt' } : null,
              rowsTable(body),
              b.note ? { text: clean(b.note), style: 'note' } : null,
            ]),
            unbreakable: true,
          },
        ];
      }
      case 'meal': {
        const kids = b.children.flatMap(blockNodes);
        const head = bandTitle(
          clean(b.title),
          doc.nutriMeals && calc.byBlock[b.id] ? nutriLine(calc.byBlock[b.id].tot) : '',
        );
        const nRows = countRows(b);
        if (nRows <= 18 && !kids.some((k) => k._pb))
          return [{ stack: [head, ...kids], unbreakable: true, margin: [0, 0, 0, 6] }]; // un pasto non si spezza fra due pagine
        const lead = kids[0] && (kids[0].style === 'p' || kids[0].style === 'note') ? 2 : 1; // il titolo non resta mai solo in fondo alla pagina
        return [
          { stack: [head, ...kids.slice(0, lead)], unbreakable: true },
          ...kids.slice(lead),
          { text: '', margin: [0, 0, 0, 6] },
        ];
      }
      case 'alts': {
        const nodes = [];
        const introT = clean(b.intro);
        const first = [];
        const nutAlt =
          doc.nutriMeals && b.count !== 'none' && calc.byBlock[b.id]
            ? nutriLine(calc.byBlock[b.id].tot) +
              (ALT_COUNT_NOTE[b.count || 'first'] ? ` (${ALT_COUNT_NOTE[b.count || 'first']})` : '')
            : '';
        const head = bandTitle(clean(b.title), nutAlt);
        first.push(head);
        if (introT) first.push({ text: introT, style: 'intro' });
        const optNodes = [];
        b.options.forEach((o, i) => {
          const kids = o.children.flatMap(blockNodes);
          if (!kids.length) return;
          const ot = clean(o.title);
          const title = {
            text: [
              { text: ' ' + String.fromCharCode(65 + i) + ' ', style: 'optL', background: ACC, color: '#ffffff' },
              { text: ot ? '   ' + ot : '', style: 'optT' },
              ...(doc.nutriMeals && calc.byOption[o.id]
                ? [{ text: '    ' + nutriLine(calc.byOption[o.id].tot), style: 'nutri' }]
                : []),
            ],
            margin: [0, 8, 0, 3],
          };
          if (countRows({ children: o.children }) <= 14 && !kids.some((k) => k._pb))
            optNodes.push({ stack: [title, ...kids], unbreakable: true });
          else {
            optNodes.push({ stack: [title, kids[0]], unbreakable: true });
            kids.slice(1).forEach((k) => optNodes.push(k));
          }
        });
        // il titolo dell'alternativa non resta mai solo in fondo alla pagina: si unisce alla prima opzione
        if (optNodes[0] && optNodes[0].stack && !optNodes[0].stack.some((k) => k._pb)) {
          first.push(...optNodes[0].stack);
          nodes.push({ stack: first, unbreakable: true });
          optNodes.slice(1).forEach((k) => nodes.push(k));
        } else {
          nodes.push({ stack: first, unbreakable: true });
          optNodes.forEach((k) => nodes.push(k));
        }
        nodes.push({ text: '', margin: [0, 0, 0, 6] });
        return nodes;
      }
      default:
        return [];
    }
  }
  const content = [];
  if (prac.name) content.push({ text: clean(prac.name).toUpperCase(), style: 'prac' });
  const sub = clean([prac.title, prac.contact].filter(Boolean).join('  ·  '));
  if (sub) content.push({ text: sub, style: 'pracSub' });
  content.push({ text: clean(doc.title || 'Piano alimentare'), style: 'title' });
  const meta = [
    doc.patient.name && `Paziente: ${clean(doc.patient.name)}`,
    doc.patient.date && `Data: ${clean(doc.patient.date)}`,
  ]
    .filter(Boolean)
    .join('      ');
  if (meta) content.push({ text: meta, style: 'meta' });
  content.push({
    canvas: [
      { type: 'rect', x: 0, y: 0, w: 56, h: 3, color: ACC },
      { type: 'line', x1: 56, y1: 1.5, x2: 507, y2: 1.5, lineWidth: 0.6, lineColor: LINE },
    ],
    margin: [0, 8, 0, 12],
  });
  keepHeads(doc.general.flatMap(blockNodes)).forEach((n) => content.push(n));
  keepHeads(doc.plan.flatMap(blockNodes)).forEach((n) => content.push(n));
  if (doc.nutriTotal && calc.day)
    content.push({
      table: {
        widths: ['auto', '*'],
        body: [
          [
            { text: 'Totale giornaliero', style: 'meal', fontSize: 11.5 },
            { text: nutriLine(calc.day), style: 'nutri', alignment: 'right' },
          ],
        ],
      },
      layout: {
        fillColor: () => TINT,
        hLineWidth: () => 0,
        vLineWidth: (k) => (k === 0 ? 3 : 0),
        vLineColor: () => ACC,
        paddingLeft: () => 10,
        paddingRight: () => 8,
        paddingTop: () => 6,
        paddingBottom: () => 6,
      },
      margin: [0, 14, 0, 4],
      unbreakable: true,
    });
  {
    const nn = keepHeads(doc.notes.blocks.flatMap(blockNodes));
    if (nn.length) {
      content.push({ text: 'Note', style: 'h2' });
      nn.forEach((n) => content.push(n));
    }
  }
  for (let i = 0; i < content.length; i++) {
    const r = flattenNested(content[i], false);
    content.splice(i, 1, ...r);
    i += r.length - 1;
  }
  return {
    pageSize: 'A4',
    pageMargins: [44, 50, 44, 60],
    info: { title: clean(doc.title || 'Piano alimentare'), author: clean(prac.name || '') },
    content,
    footer: (cur, total) => ({
      stack: [
        {
          canvas: [{ type: 'line', x1: 0, y1: 0, x2: 507, y2: 0, lineWidth: 0.5, lineColor: LINE }],
          margin: [0, 0, 0, 5],
        },
        {
          columns: [
            { text: clean([prac.name, prac.title].filter(Boolean).join(' · ')), style: 'foot', width: '*' },
            { text: clean(doc.patient.name || ''), style: 'foot', alignment: 'center', width: 'auto' },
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
      h2: { fontSize: 15, bold: true, color: ACC, margin: [0, 18, 0, 6] },
      h3: { fontSize: 12.5, bold: true, margin: [0, 10, 0, 3] },
      p: { margin: [0, 0, 0, 6], lineHeight: 1.3 },
      note: { italics: true, color: MUTED, fontSize: 9.5, margin: [0, 1, 0, 6] },
      intro: { color: MUTED, italics: true, margin: [0, 0, 0, 4] },
      meal: { fontSize: 15, bold: true, color: INK },
      gt: { fontSize: 11, bold: true, color: ACC, margin: [0, 10, 0, 2] },
      nutri: { fontSize: 8, color: ACC, bold: true },
      optL: { bold: true, fontSize: 10.5 },
      optT: { bold: true, fontSize: 11.5 },
      rowName: { fontSize: 10.5 },
      rowQty: { fontSize: 10.5, bold: true },
      th: { bold: true, fontSize: 9, color: ACC },
      td: { fontSize: 9.5 },
      foot: { fontSize: 7.5, color: MUTED },
    },
  };
}

// pdfmake si carica solo quando serve (alla prima esportazione). Nella versione pubblicata viene da cdnjs (versione fissata, la stessa provata nei test);
// nella versione locale di prova dalla cartella vendor/. La base è scelta in fase di compilazione.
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
      s.onerror = () =>
        rej(new Error('Impossibile caricare ' + src.split('/').pop() + ': controlla la connessione e riprova'));
      document.head.appendChild(s);
    });
  if (!window.pdfMake) await load(PDFMAKE_BASE + 'pdfmake.min.js');
  if (!window.pdfMake.vfs || !Object.keys(window.pdfMake.vfs).length) await load(PDFMAKE_BASE + 'vfs_fonts.js');
  await ensurePoppins(window.pdfMake);
  return window.pdfMake;
}
async function ensurePoppins(pm) {
  if (pm.fonts && pm.fonts.Poppins) {
    PDF_FONT.name = 'Poppins';
    return;
  }
  try {
    const r = await fetch('data/poppins-vfs.json');
    if (!r.ok) throw new Error('font');
    const j = await r.json();
    Object.assign(pm.vfs, j);
    pm.fonts = {
      ...(pm.fonts || {}),
      Poppins: {
        normal: 'Poppins-Regular.ttf',
        bold: 'Poppins-SemiBold.ttf',
        italics: 'Poppins-Italic.ttf',
        bolditalics: 'Poppins-SemiBoldItalic.ttf',
      },
    };
    PDF_FONT.name = 'Poppins';
  } catch (e) {
    PDF_FONT.name = 'Roboto';
  } // se il font non si carica si usa quello di riserva
}

export async function makePdfBlob(args) {
  const pm = await ensurePdfMake();
  const def = buildPdfDef(args);
  return new Promise((resolve, reject) => {
    try {
      pm.createPdf(def).getBlob(resolve);
    } catch (e) {
      reject(e);
    }
  });
}

// salvataggio tramite la capability "downloads" (nell'anteprima di Claude l'iframe non permette download diretti)
export async function saveFile(filename, data) {
  // dentro il programma unico il salvataggio passa da lì (è la pagina principale a ricevere il permesso di Claude)
  const h = host();
  if (h && typeof h.saveFile === 'function') {
    await h.saveFile(filename, data);
    return 'saved';
  }
  const inClaude = typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function';
  if (inClaude) {
    let dl = null;
    try {
      dl = await window.claude.use('downloads');
    } catch (e) {
      dl = null;
    }
    if (!dl) {
      const err = new Error('Il salvataggio di file non è disponibile in questa vista');
      err.code = 'unavailable';
      throw err;
    }
    await dl.save({ filename, data }); // rifiuta con {code, message} se l'utente annulla
    return 'saved';
  }
  // fuori da Claude (pagina aperta direttamente in un browser) si usa il download classico
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
