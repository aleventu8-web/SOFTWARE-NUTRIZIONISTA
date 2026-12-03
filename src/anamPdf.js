// Anamnesi in PDF per il paziente: stessi dati del foglio Excel, solo i campi compilati, con l'intestazione dello studio.
// DATI SANITARI: il PDF si consegna solo al paziente. NON contiene «Note riservate» né «Note importanti» (restano nella cartella).
// (Il vecchio modulo IN BIANCO da compilare a mano è stato tolto: nessuna schermata lo usava più.)
import { clean, PDF_FONT, ensurePdfMake } from './pdf.js';
import { INK, MUTED, ACC } from './pdftheme.js';
import { anamSections, snapshot } from './anamSheet.js';
import { metricsOfGroup, fmtVal } from './track.js';

const W = 507; // larghezza utile A4 con margini 44
const h2 = (t) => ({ text: clean(t), style: 'h2' });

// pagina, piè di pagina e stili del documento (l'intestazione dello studio la scrive chi costruisce il contenuto)
function pdfBase(p) {
  return {
    pageSize: 'A4',
    pageMargins: [44, 50, 44, 60],
    footer: (cur, total) => ({
      stack: [
        {
          canvas: [{ type: 'line', x1: 0, y1: 0, x2: W, y2: 0, lineWidth: 0.5, lineColor: '#e3e8e5' }],
          margin: [0, 0, 0, 5],
        },
        {
          columns: [
            { text: clean([p.name, p.title].filter(Boolean).join(' · ')), style: 'foot', width: '*' },
            { text: `Pagina ${cur} di ${total}`, alignment: 'right', style: 'foot', width: '*' },
          ],
        },
      ],
      margin: [44, 14, 44, 0],
    }),
    defaultStyle: { font: PDF_FONT.name, fontSize: 10, color: INK, lineHeight: 1.2 },
    styles: {
      prac: { fontSize: 9, bold: true, color: ACC, characterSpacing: 1.4 },
      pracSub: { fontSize: 8.5, color: MUTED, margin: [0, 2, 0, 14] },
      title: { fontSize: 24, bold: true, margin: [0, 0, 0, 4], lineHeight: 1.15 },
      intro: { color: MUTED, italics: true, fontSize: 9.5, margin: [0, 0, 0, 4] },
      h2: { fontSize: 14, bold: true, color: ACC, margin: [0, 14, 0, 6] },
      lbl: { fontSize: 9, bold: true, color: INK },
      note: { italics: true, color: MUTED, fontSize: 9, margin: [0, 1, 0, 6] },
      td: { fontSize: 9.5 },
      foot: { fontSize: 7.5, color: MUTED },
    },
  };
}

const dmy = (iso) =>
  /^(\d{4})-(\d{2})-(\d{2})/.test(iso || '') ? iso.replace(/^(\d{4})-(\d{2})-(\d{2}).*/, '$3/$2/$1') : '';
export function buildAnamPdfDef({ prac, name, anam, meas, on } = {}) {
  const p = prac || {};
  const sn = snapshot({ anam, meas, on });
  const secs = anamSections({ a: sn.a, sex: sn.sex, age: sn.age, height: sn.height, kg: sn.kg });
  // esami del sangue: tabella con una colonna per data (al massimo le ultime 6), come nell'anamnesi
  const labMetrics = metricsOfGroup(sn.m, 'lab');
  const labDates = [...new Set(sn.rows.filter((r) => labMetrics.some((m) => r.v[m.id] != null)).map((r) => r.d))]
    .sort()
    .slice(-6);
  const labRows = labMetrics.filter((m) => sn.rows.some((r) => labDates.includes(r.d) && r.v[m.id] != null));
  const content = [];
  if (p.name) content.push({ text: clean(p.name).toUpperCase(), style: 'prac' });
  const sb = clean([p.title, p.contact].filter(Boolean).join('  ·  '));
  if (sb) content.push({ text: sb, style: 'pracSub' });
  content.push({ text: 'Scheda anamnestica', style: 'title' });
  content.push({ text: clean([name, 'compilata il ' + dmy(sn.today)].filter(Boolean).join('  ·  ')), style: 'intro' });
  for (const sc of secs) {
    content.push(h2(sc.t));
    content.push({
      table: {
        widths: [150, '*'],
        body: sc.rows.map(([k, v]) => [
          { text: clean(k), style: 'lbl' },
          { text: clean(v), style: 'td' },
        ]),
      },
      layout: {
        hLineWidth: () => 0.4,
        hLineColor: () => '#e3e8e5',
        vLineWidth: () => 0,
        paddingLeft: () => 0,
        paddingRight: () => 6,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
    });
  }
  if (labRows.length) {
    content.push(h2('Esami del sangue'));
    const cw = labDates.length > 3 ? 46 : 62;
    content.push({
      table: {
        headerRows: 1,
        widths: ['*', ...labDates.map(() => cw)],
        body: [
          [
            { text: 'Esame', style: 'lbl' },
            ...labDates.map((d) => ({ text: dmy(d), style: 'lbl', alignment: 'right' })),
          ],
          ...labRows.map((m) => [
            { text: clean(m.label) + (m.unit ? '  (' + clean(m.unit) + ')' : ''), style: 'td' },
            ...labDates.map((d) => {
              const r = sn.rows.find((x) => x.d === d);
              return { text: r && r.v[m.id] != null ? fmtVal(r.v[m.id], m.dec) : '', style: 'td', alignment: 'right' };
            }),
          ]),
        ],
      },
      layout: {
        hLineWidth: () => 0.4,
        hLineColor: () => '#e3e8e5',
        vLineWidth: () => 0,
        paddingLeft: () => 0,
        paddingRight: () => 6,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
    });
  }
  if (!secs.length && !labRows.length) content.push({ text: 'Nessun dato compilato.', style: 'note' });
  return { ...pdfBase(p), info: { title: 'Scheda anamnestica', author: clean(p.name || '') }, content };
}

export async function makeAnamPdfBlob(args) {
  const pm = await ensurePdfMake();
  const def = buildAnamPdfDef(args);
  return new Promise((resolve, reject) => {
    try {
      pm.createPdf(def).getBlob(resolve);
    } catch (e) {
      reject(e);
    }
  });
}
