// Esportazione PDF per il paziente (pdfmake). Calorie e macronutrienti NON compaiono, salvo che il professionista li attivi (doc.nutriMeals, doc.nutriTotal).
import { host } from './embed.js';
import { displayName, qtyText, nutriCols, NUTRI_HEAD, ALT_COUNT_NOTE } from './engine.js';
import { changesOf, RED } from './changes.js';
import { portionMode, eyeSummary, EYE_NOTE } from './occhio.js';
import { fmtDate } from './dates.js';
import { INK, MUTED, ACC } from './pdftheme.js';

const EMOJI = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}]/gu;
export const clean = (s) =>
  String(s == null ? '' : s)
    .replace(EMOJI, '')
    .replace(/[‑−]/g, '-')
    .replace(/→/g, '->')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

export const PDF_FONT = { name: 'Roboto' };
const LINE = '#edf1ef';
const ZEBRA = '#f5faf9'; // righe alterne degli alimenti e delle tabelle
const ON_ACC = '#d7efec'; // testi secondari sulle fasce colorate

function rowsFor(doc, calc, rows, withGrams, chg) {
  const out = [];
  for (const row of rows) {
    if (row.hidden) continue;
    const r = calc.byRow[row.id];
    const food = r && r.food;
    const name = clean(food ? displayName(food, doc.variant).name : row.label);
    if (!name) continue;
    const red = !!(chg && chg.rows.has(row.id)); // nuovo o cambiato rispetto al piano ripreso
    const note = clean(row.note);
    out.push([
      note
        ? {
            stack: [
              { text: name, style: 'rowName', color: red ? RED : undefined },
              { text: note, style: 'rowNote' },
            ],
          }
        : { text: name, style: 'rowName', color: red ? RED : undefined },
      {
        text: r && food ? clean(qtyText(food, r, withGrams, portionMode(doc))) : '',
        style: 'rowQty',
        alignment: 'right',
        noWrap: true,
        color: red ? RED : ACC,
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
    fillColor: (i) => (i % 2 === 1 ? ZEBRA : null),
    paddingTop: () => 4.5,
    paddingBottom: () => 4.5,
    paddingLeft: (i) => (i === 0 ? 6 : 0),
    paddingRight: (i) => (i === 1 ? 6 : 0),
  },
  margin: [0, 0, 0, 4],
});

// valori nutrizionali: kcal, P (proteine), G (grassi), C (carboidrati) in colonne fisse sulla destra, uguali nelle fasce dei pasti,
// nelle alternative e nel totale giornaliero, così i numeri stanno incolonnati
const NUT_W = [40, 28, 28, 28];
const nutLayout = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingLeft: () => 0,
  paddingRight: (i, node) => (i === node.table.widths.length - 1 ? 8 : 2),
  paddingTop: () => 0,
  paddingBottom: () => 0,
};
// titolo di pasto: fascia chiara con barra laterale (e, se richiesto, i valori nutrizionali a destra con la loro intestazione)
function bandTitle(t, nut, sub, size) {
  const head = { text: t, style: 'meal', ...(size ? { fontSize: size } : {}) };
  const left = sub ? { stack: [head, { text: sub, style: 'mealSub' }] } : head;
  const cells = nut
    ? [
        { ...left, margin: [0, 3, 0, 0] },
        ...nut.map((v, i) => ({
          stack: [
            { text: NUTRI_HEAD[i], style: 'nutH', color: ON_ACC, alignment: 'right' },
            { text: v, style: i === 0 ? 'nutK' : 'nutV', color: '#ffffff', alignment: 'right' },
          ],
        })),
      ]
    : [left];
  return {
    table: { widths: nut ? ['*', ...NUT_W] : ['*'], body: [cells] },
    layout: {
      fillColor: () => ACC,
      hLineWidth: () => 0,
      vLineWidth: (k) => (k === 0 ? 3 : 0),
      vLineColor: () => ACC,
      paddingLeft: (i) => (i === 0 ? 10 : 2),
      paddingRight: (i, node) => (i === node.table.widths.length - 1 ? 8 : 2),
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
    margin: [0, 12, 0, 5],
  };
}
// riga del titolo di un'alternativa (A, B, C…) con, a destra, i suoi valori sotto le stesse colonne della fascia
function optHead(letter, title, nut) {
  const left = {
    text: [
      { text: ' ' + letter + ' ', style: 'optL', background: ACC, color: '#ffffff' },
      { text: title ? '   ' + title : '', style: 'optT' },
    ],
  };
  if (!nut) return { ...left, margin: [0, 8, 0, 3] };
  return {
    table: {
      widths: ['*', ...NUT_W],
      body: [
        [
          left,
          ...nut.map((v, i) => ({
            text: v,
            style: i === 0 ? 'optK' : 'optV',
            alignment: 'right',
            margin: [0, 2, 0, 0],
          })),
        ],
      ],
    },
    layout: { ...nutLayout, paddingLeft: () => 0 },
    margin: [0, 8, 0, 3],
  };
}
export function countRows(b) {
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
  const chg = changesOf(doc, calc); // nuovo o cambiato rispetto al piano ripreso: in rosso
  const nutOf = (t) => (t ? nutriCols(t) : null);
  function blockNodes(b) {
    if (b.hidden) return [];
    switch (b.type) {
      case 'text': {
        const red = chg && chg.texts.has(b.id) ? { color: RED } : {};
        if (b.kind === 'ul') {
          const it = (b.items || []).map(clean).filter(Boolean);
          return it.length ? [{ ul: it, style: 'p', margin: [8, 0, 0, 8], markerColor: ACC, ...red }] : [];
        }
        const t = clean(b.text);
        if (!t) return [];
        if (b.kind === 'h2') return [{ text: t, style: 'h2', _h2: true, margin: [0, 18, 0, 6], ...red }];
        if (b.kind === 'h3') return [{ text: t, style: 'h3', ...red }];
        if (b.kind === 'note') return [{ text: t, style: 'note', ...red }];
        return [{ text: t, style: 'p', ...red }];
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
            fillColor: b.header && i === 0 ? ACC : (b.header ? i % 2 === 0 : i % 2 === 1) ? ZEBRA : null,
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
        const body = rowsFor(doc, calc, b.rows, withGrams, chg);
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
        const body = rowsFor(doc, calc, b.rows, withGrams, chg);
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
          doc.nutriMeals && calc.byBlock[b.id] ? nutOf(calc.byBlock[b.id].tot) : null,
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
        // le alternative hanno i valori di ciascuna opzione; sulla fascia, quelli che contano per il totale giornaliero
        const showNut = doc.nutriMeals && calc.byBlock[b.id];
        const noteAlt = showNut ? 'valori: ' + ALT_COUNT_NOTE.avg : '';
        const head = bandTitle(clean(b.title), showNut ? nutOf(calc.byBlock[b.id].tot) : null, noteAlt);
        first.push(head);
        if (introT) first.push({ text: introT, style: 'intro' });
        const optNodes = [];
        b.options.forEach((o, i) => {
          const kids = o.children.flatMap(blockNodes);
          if (!kids.length) return;
          const title = optHead(
            String.fromCharCode(65 + i),
            clean(o.title),
            doc.nutriMeals && calc.byOption[o.id] ? nutOf(calc.byOption[o.id].tot) : null,
          );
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
  // intestazione: riquadro colorato con professionista, titolo, paziente e data (come nelle schede di allenamento)
  const sub = clean([prac.title, prac.contact].filter(Boolean).join('  ·  '));
  const meta = [
    doc.patient.name && `Paziente: ${clean(doc.patient.name)}`,
    doc.patient.date && `Data: ${clean(doc.patient.date)}`,
  ]
    .filter(Boolean)
    .join('      ');
  content.push({
    table: {
      widths: ['*'],
      body: [
        [
          {
            stack: J([
              prac.name ? { text: clean(prac.name).toUpperCase(), style: 'prac' } : null,
              sub ? { text: sub, style: 'pracSub' } : null,
              { text: clean(doc.title || 'Piano alimentare'), style: 'title' },
              meta ? { text: meta, style: 'meta' } : null,
            ]),
          },
        ],
      ],
    },
    layout: {
      fillColor: () => ACC,
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      paddingLeft: () => 20,
      paddingRight: () => 20,
      paddingTop: () => 18,
      paddingBottom: () => 16,
    },
    margin: [0, 0, 0, 12],
  });
  if (chg && (chg.rows.size || chg.texts.size))
    content.push({
      text: chg.at
        ? `In rosso le modifiche rispetto al piano del ${clean(fmtDate(chg.at))}`
        : 'In rosso le modifiche rispetto al piano precedente',
      style: 'legendRed',
    });
  if (doc.nutriMeals || doc.nutriTotal)
    content.push({ text: 'kcal · P proteine · G grassi · C carboidrati (in grammi)', style: 'legend' });
  const imp = doc.showImportant ? clean(doc.important) : '';
  if (imp)
    content.push({
      table: {
        widths: ['*'],
        body: [
          [
            {
              stack: [
                { text: 'Note importanti', style: 'impT' },
                { text: imp, style: 'impP' },
              ],
            },
          ],
        ],
      },
      layout: {
        fillColor: () => '#fdf3dc',
        hLineWidth: () => 0,
        vLineWidth: (k) => (k === 0 ? 3 : 0),
        vLineColor: () => '#c9892b',
        paddingLeft: () => 10,
        paddingRight: () => 8,
        paddingTop: () => 6,
        paddingBottom: () => 6,
      },
      margin: [0, 0, 0, 10],
      unbreakable: true,
    });
  keepHeads(doc.general.flatMap(blockNodes)).forEach((n) => content.push(n));
  keepHeads(doc.plan.flatMap(blockNodes)).forEach((n) => content.push(n));
  if (doc.nutriTotal && calc.day) {
    const tot = bandTitle('Totale giornaliero', nutOf(calc.day), '', 11.5);
    tot.margin = [0, 14, 0, 4];
    tot.unbreakable = true;
    content.push(tot);
  }
  {
    // come leggere le porzioni a occhio: solo le misure usate nel piano
    const eye = eyeSummary(doc, calc);
    if (eye.legend.length) {
      content.push({
        stack: [
          { text: 'Come misurare le porzioni a occhio', style: 'eyeT' },
          ...eye.legend.map((x) => ({ text: [{ text: x.name + ': ', bold: true }, clean(x.text)], style: 'eyeP' })),
          { text: EYE_NOTE, style: 'eyeN' },
        ],
        margin: [0, 14, 0, 4],
        unbreakable: true,
      });
    }
  }
  {
    const nn = keepHeads(doc.notes.blocks.flatMap(blockNodes));
    if (nn.length) {
      content.push({ text: 'Note', style: 'h2' });
      nn.forEach((n) => content.push(n));
    }
  }
  while (content.length && content[content.length - 1]._pb) content.pop(); // un'interruzione in fondo non crea una pagina vuota
  for (let i = 0; i < content.length; i++) {
    const r = flattenNested(content[i], false);
    content.splice(i, 1, ...r);
    i += r.length - 1;
  }
  return {
    pageSize: 'A4',
    pageMargins: [44, 50, 44, 60],
    // sottile fascia colorata in cima a ogni pagina (non sposta il testo)
    background: () => ({ canvas: [{ type: 'rect', x: 0, y: 0, w: 595.28, h: 5, color: ACC }] }),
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
      prac: { fontSize: 8.5, bold: true, color: ON_ACC, characterSpacing: 1.6 },
      pracSub: { fontSize: 8, color: ON_ACC, margin: [0, 1, 0, 0] },
      title: { fontSize: 24, bold: true, color: '#ffffff', margin: [0, 6, 0, 3], lineHeight: 1.15 },
      meta: { fontSize: 9.5, color: '#e8f6f4' },
      h2: { fontSize: 15, bold: true, color: ACC, margin: [0, 18, 0, 6] },
      h3: { fontSize: 12.5, bold: true, margin: [0, 10, 0, 3] },
      p: { margin: [0, 0, 0, 6], lineHeight: 1.3 },
      note: { italics: true, color: MUTED, fontSize: 9.5, margin: [0, 1, 0, 6] },
      intro: { color: MUTED, italics: true, margin: [0, 0, 0, 4] },
      meal: { fontSize: 15, bold: true, color: '#ffffff' },
      gt: { fontSize: 11, bold: true, color: ACC, margin: [0, 10, 0, 2] },
      mealSub: { fontSize: 7.5, color: ON_ACC, italics: true, margin: [0, 1, 0, 0] },
      nutH: { fontSize: 6.5, color: MUTED, characterSpacing: 0.3 },
      nutK: { fontSize: 11, bold: true, color: ACC },
      nutV: { fontSize: 9.5, bold: true, color: INK },
      optK: { fontSize: 9.5, bold: true, color: ACC },
      optV: { fontSize: 9, color: INK },
      legend: { fontSize: 7.5, color: MUTED, margin: [0, 0, 0, 8] },
      legendRed: { fontSize: 8.5, color: RED, bold: true, margin: [0, 0, 0, 8] },
      rowNote: { fontSize: 8.5, italics: true, color: MUTED, margin: [0, 1, 0, 0] },
      impT: { fontSize: 9, bold: true, color: '#8a5a12', margin: [0, 0, 0, 2] },
      impP: { fontSize: 9.5, color: INK, lineHeight: 1.25 },
      optL: { bold: true, fontSize: 10.5 },
      optT: { bold: true, fontSize: 11.5 },
      rowName: { fontSize: 10.5 },
      rowQty: { fontSize: 10.5, bold: true },
      th: { bold: true, fontSize: 9, color: '#ffffff' },
      td: { fontSize: 9.5 },
      foot: { fontSize: 7.5, color: MUTED },
      eyeT: { fontSize: 11, bold: true, color: ACC, margin: [0, 0, 0, 3] },
      eyeP: { fontSize: 9.5, margin: [0, 0, 0, 1.5] },
      eyeN: { fontSize: 8.5, italics: true, color: MUTED, margin: [0, 3, 0, 0] },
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
