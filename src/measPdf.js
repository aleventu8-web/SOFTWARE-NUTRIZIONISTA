// Relazione sull'andamento per il paziente (PDF): riepilogo, grafici scelti e peso visita per visita.
// Contiene solo misure e peso (niente anamnesi, patologie o altri dati clinici) e l'intestazione dello studio.
// Le stime di composizione corporea sono dichiarate come tali, con una nota su come leggerle.
import { clean, PDF_FONT, ensurePdfMake } from './pdf.js';
import { INK, MUTED, ACC, TINT } from './pdftheme.js';
import { fmt, fmtSigned, itDate, spanText } from './misure.js';

const W = 507; // larghezza utile A4 con margini 44
const IMG_W = 468; // un po' più stretti: il primo grafico entra nella prima pagina, sotto la tabella riassuntiva
const MESI = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];
const dayFull = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${+m[3]} ${MESI[+m[2] - 1]} ${m[1]}` : '';
};
const h2 = (t) => ({ text: clean(t), style: 'h2' });
const para = (t, extra = {}) => ({ text: clean(t), style: 'p0', ...extra });

export function buildMeasReportDef({ prac, name = '', fullName = '', model, charts = [], note = '' } = {}) {
  const p = prac || {};
  const m = model || { tiles: [], steps: [], visits: 0 };
  const content = [];
  if (p.name) content.push({ text: clean(p.name).toUpperCase(), style: 'prac' });
  const sb = clean([p.title, p.contact].filter(Boolean).join('  ·  '));
  if (sb) content.push({ text: sb, style: 'pracSub' });
  content.push({ text: name ? `Il percorso di ${name}` : 'Il tuo percorso', style: 'title' });
  const period =
    m.visits > 1
      ? `Dal ${dayFull(m.from)} al ${dayFull(m.to)} · ${spanText(m.days)} · ${m.visits} controlli`
      : `Controllo del ${dayFull(m.to)}`;
  content.push({ text: clean([fullName, period].filter(Boolean).join('  ·  ')), style: 'intro' });

  if (note && note.trim()) {
    content.push({
      table: {
        widths: ['*'],
        body: [
          [
            {
              stack: [
                { text: 'Un commento per te', style: 'lbl', margin: [0, 0, 0, 3] },
                { text: clean(note.trim()), style: 'p0' },
              ],
              fillColor: TINT,
              margin: [8, 6, 8, 6],
            },
          ],
        ],
      },
      layout: 'noBorders',
      margin: [0, 6, 0, 4],
    });
  }

  // in sintesi
  if (m.tiles && m.tiles.length) {
    content.push(h2('In sintesi'));
    const multi = m.visits > 1;
    const head = [
      { text: 'Misura', style: 'th' },
      ...(multi ? [{ text: 'All’inizio', style: 'th', alignment: 'right' }] : []),
      { text: multi ? 'Ora' : 'Valore', style: 'th', alignment: 'right' },
      ...(multi ? [{ text: 'Variazione', style: 'th', alignment: 'right' }] : []),
    ];
    const body = [head];
    for (const t of m.tiles) {
      const unit = t.unit ? ` ${t.unit}` : '';
      body.push([
        { text: clean(t.label), style: 'td' },
        ...(multi ? [{ text: clean(`${fmt(t.from, t.dec)}${unit}`), style: 'td', alignment: 'right' }] : []),
        { text: clean(`${fmt(t.to, t.dec)}${unit}`), style: 'td', alignment: 'right', bold: true },
        ...(multi
          ? [
              {
                text:
                  t.delta != null
                    ? clean(
                        `${fmtSigned(t.delta, t.dec)}${unit}${t.pct != null && t.unit !== '%' ? `  (${fmtSigned(t.pct, 1)} %)` : ''}`,
                      )
                    : '',
                style: 'td',
                alignment: 'right',
                color: ACC,
                bold: true,
              },
            ]
          : []),
      ]);
    }
    content.push({
      table: { headerRows: 1, widths: multi ? ['*', 70, 70, 130] : ['*', 90], body },
      layout: {
        hLineWidth: (i) => (i === 1 ? 0.8 : 0.4),
        hLineColor: () => '#dbe2e9',
        vLineWidth: () => 0,
        paddingTop: () => 4,
        paddingBottom: () => 4,
      },
      margin: [0, 0, 0, 6],
    });
    const w = m.tiles.find((t) => t.id === 'peso');
    if (w && w.delta != null) {
      const perWeek = m.trend ? m.trend.perWeek : m.days > 0 ? (w.delta / m.days) * 7 : null;
      let s = `Il peso è cambiato di ${fmtSigned(w.delta, 1)} kg${w.pct != null ? ` (${fmtSigned(w.pct, 1)} %)` : ''} in ${spanText(m.days)}`;
      if (perWeek != null && Number.isFinite(perWeek))
        s += `, in media ${fmtSigned(perWeek, 2)} kg a settimana (${fmtSigned(perWeek * (30 / 7), 1)} kg al mese)`;
      content.push(para(s + '.'));
    }
  }

  // grafici scelti
  for (const c of charts)
    if (c && c.png) content.push({ image: c.png, width: IMG_W, alignment: 'center', margin: [0, 6, 0, 2] });

  // peso visita per visita
  const steps = (m.steps || []).filter((s) => s && s.v != null);
  if (steps.length > 1) {
    content.push({
      stack: [
        h2('Il peso visita per visita'),
        {
          table: {
            headerRows: 1,
            widths: ['*', 60, 90, 90],
            body: [
              [
                { text: 'Data', style: 'th' },
                { text: 'Peso (kg)', style: 'th', alignment: 'right' },
                { text: 'Variazione (kg)', style: 'th', alignment: 'right' },
                { text: 'Giorni dalla visita prima', style: 'th', alignment: 'right' },
              ],
              ...steps.map((s) => [
                { text: itDate(s.d), style: 'td' },
                { text: fmt(s.v, 1), style: 'td', alignment: 'right', bold: true },
                { text: s.delta != null ? clean(fmtSigned(s.delta, 1)) : '', style: 'td', alignment: 'right' },
                { text: s.days != null ? String(s.days) : '', style: 'td', alignment: 'right' },
              ]),
            ],
          },
          layout: {
            hLineWidth: (i) => (i === 1 ? 0.8 : 0.4),
            hLineColor: () => '#dbe2e9',
            vLineWidth: () => 0,
            paddingTop: () => 3,
            paddingBottom: () => 3,
          },
        },
      ],
      margin: [0, 6, 0, 0],
      unbreakable: true, // la tabella del peso non si spezza fra due pagine
    });
  }

  // come leggere i dati
  const notes = [
    'Il peso cambia da un giorno all’altro (liquidi, sale, ciclo, sonno, orario della pesata): conta la tendenza nel tempo, non il singolo valore.',
    m.usesSkin
      ? 'Le percentuali di grasso, la massa grassa e la massa magra sono stime. Le pliche misurano il grasso sotto la pelle; le formule lo trasformano in densità del corpo e poi in percentuale di grasso totale, con un margine d’errore di alcuni punti percentuali. Per questo si confrontano sempre misure fatte con lo stesso metodo e dalla stessa persona.'
      : 'Le percentuali di grasso, la massa grassa e la massa magra sono stime: si confrontano sempre misure fatte con lo stesso metodo.',
    'Le circonferenze (vita, fianchi…) si misurano sempre negli stessi punti: una differenza di qualche millimetro può dipendere dalla misurazione.',
  ];
  content.push({
    stack: [
      h2('Come leggere questi dati'),
      ...notes.map((t) => ({ text: clean(t), style: 'note', margin: [0, 0, 0, 4] })),
    ],
    margin: [0, 6, 0, 0],
    unbreakable: true,
  });

  return {
    pageSize: 'A4',
    pageMargins: [44, 50, 44, 60],
    info: { title: clean(name ? `Percorso di ${name}` : 'Il tuo percorso'), author: clean(p.name || '') },
    content,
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
      intro: { color: MUTED, fontSize: 9.5, margin: [0, 0, 0, 6] },
      h2: { fontSize: 14, bold: true, color: ACC, margin: [0, 12, 0, 6] },
      lbl: { fontSize: 9, bold: true, color: INK },
      p0: { fontSize: 9.5 },
      note: { color: MUTED, fontSize: 9 },
      th: { bold: true, fontSize: 9, color: ACC },
      td: { fontSize: 9.5 },
      foot: { fontSize: 7.5, color: MUTED },
    },
  };
}

export async function makeMeasReportBlob(args) {
  const pm = await ensurePdfMake();
  const def = buildMeasReportDef(args);
  return new Promise((resolve, reject) => {
    try {
      pm.createPdf(def).getBlob(resolve);
    } catch (e) {
      reject(e);
    }
  });
}
