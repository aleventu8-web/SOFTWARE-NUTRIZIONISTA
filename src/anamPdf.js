// Anamnesi stampabile: modulo IN BIANCO da far compilare al paziente a mano (carta). Stessi campi dell'anamnesi del programma.
// Nessun dato clinico: né del paziente né di altri. Contiene solo l'intestazione dello studio (nome, qualifica, contatti).
// Il questionario PAR-Q+ non è riprodotto: il modulo riporta solo data ed esito e rimanda al sito ufficiale.
import { DIETS, ALLERGENS, CHOICES, CONDITIONS, ZONES } from './constraints.js';
import { clean, PDF_FONT, ensurePdfMake } from './pdf.js';
import { INK, MUTED, ACC, TINT } from './pdftheme.js';
import { anamSections, snapshot } from './anamSheet.js';
import { metricsOfGroup, fmtVal } from './track.js';

export const GOALS_BLANK = ['Dimagrimento', 'Aumento di massa muscolare', 'Ricomposizione corporea', 'Salute e benessere', 'Performance sportiva', 'Post-infortunio / riabilitazione', 'Gestione di una patologia', 'Gravidanza / post-partum', 'Altro'];
const LEVELS = ['Principiante', 'Intermedio', 'Avanzato'];
const PLACES = ['Palestra', 'Casa', 'All’aperto', 'Misto'];
const W = 507; // larghezza utile A4 con margini 44

const box = () => ({ canvas: [{ type: 'rect', x: 0, y: 1.5, w: 9, h: 9, lineWidth: 0.8, lineColor: INK }], width: 14 });
const check = (label, hint) => ({
  columns: [box(), { text: hint ? [{ text: clean(label) }, { text: '  ' + clean(hint), color: MUTED, fontSize: 8 }] : clean(label), style: 'p0' }],
  columnGap: 3, margin: [0, 0, 0, 3],
});
// elenco di caselle su due colonne
const checks2 = (items) => {
  const rows = [];
  for (let i = 0; i < items.length; i += 2) rows.push([check(...items[i]), items[i + 1] ? check(...items[i + 1]) : '']);
  return { table: { widths: ['*', '*'], body: rows }, layout: 'noBorders', margin: [0, 0, 0, 4] };
};
// campo da scrivere a mano: etichetta + riga che occupa lo spazio rimasto (width: larghezza fissa in punti, altrimenti '*')
const line = (label, width) => ({
  table: { widths: ['auto', '*'], body: [[{ text: clean(label), style: 'lbl', border: [false, false, false, false] }, { text: ' ', border: [false, false, false, true] }]] },
  layout: { hLineWidth: (i) => (i === 1 ? 0.5 : 0), hLineColor: () => MUTED, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: (i) => (i === 0 ? 6 : 0), paddingTop: () => 3, paddingBottom: () => 1 },
  width: width || '*', margin: [0, 0, 0, 6],
});
const lines = (n, label) => ({
  stack: [
    ...(label ? [{ text: clean(label), style: 'lbl', margin: [0, 0, 0, 2] }] : []),
    ...Array.from({ length: n }, () => ({ canvas: [{ type: 'line', x1: 0, y1: 14, x2: W, y2: 12, lineWidth: 0.5, lineColor: MUTED }], height: 16 })),
  ],
  margin: [0, 0, 0, 6],
});
const h2 = (t) => ({ text: clean(t), style: 'h2' });
const sub = (t) => ({ text: clean(t), style: 'lbl', margin: [0, 4, 0, 3] });

export function buildAnamBlankDef({ prac } = {}) {
  const p = prac || {};
  const content = [];
  if (p.name) content.push({ text: clean(p.name).toUpperCase(), style: 'prac' });
  const sb = clean([p.title, p.contact].filter(Boolean).join('  ·  '));
  if (sb) content.push({ text: sb, style: 'pracSub' });
  content.push({ text: 'Scheda anamnestica', style: 'title' });
  content.push({ text: 'Da compilare a mano, in stampatello. Le informazioni servono a rendere sicuri e adatti a te il piano alimentare e l’allenamento.', style: 'intro' });
  content.push({ columns: [line('Cognome e nome'), line('Data di compilazione')], columnGap: 14, margin: [0, 8, 0, 0] });

  content.push(h2('Dati e obiettivi'));
  content.push({ columns: [line('Codice fiscale'), line('Telefono'), line('Email')], columnGap: 14 });
  content.push({ columns: [line('Residenza (via, CAP, città, prov.)')], columnGap: 14 });
  content.push({ columns: [line('Studio'), line('Come ci ha trovato')], columnGap: 14 });
  content.push({ columns: [line('Data di nascita'), { columns: [{ text: 'Sesso', style: 'lbl', width: 'auto' }, check('Donna'), check('Uomo')], columnGap: 8 }], columnGap: 14 });
  content.push({ columns: [line('Altezza (cm)'), line('Peso (kg)'), line('Lavoro / attività quotidiana')], columnGap: 14 });
  content.push(sub('Obiettivi'));
  content.push(checks2(GOALS_BLANK.map((g) => [g])));
  content.push(lines(2, 'Il tuo obiettivo con parole tue'));

  content.push(h2('Alimentazione'));
  content.push(sub('Diete speciali'));
  content.push(checks2(DIETS.map((d) => [d.label, d.hint])));
  content.push(sub('Allergie (i 14 allergeni del Regolamento UE 1169/2011)'));
  content.push(checks2(ALLERGENS.map((d) => [d.label, d.hint])));
  content.push(sub('Scelte alimentari'));
  content.push(checks2(CHOICES.map((d) => [d.label, d.hint])));
  content.push(lines(2, 'Alimenti che eviti o non ti piacciono'));
  content.push(lines(2, 'Abitudini alimentari (orari dei pasti, dove mangi, spuntini, bevande)'));
  content.push({ columns: [line('Preferenze alimentari'), line('Diete fatte in passato')], columnGap: 14 });
  content.push(line('Rapporto con il cibo'));
  content.push({ columns: [line('Pasti fuori casa a settimana'), line('Chi cucina in casa'), line('Acqua (litri al giorno)')], columnGap: 14 });
  content.push(line('Alcol'));
  content.push(sub('Giornata tipo'));
  for (const [a, b] of [['Colazione', 'Spuntino mattina'], ['Pranzo', 'Spuntino pomeridiano'], ['Cena', 'Snack serale']]) content.push({ columns: [line(a), line(b)], columnGap: 14 });

  content.push(h2('Salute'));
  content.push(sub('Condizioni'));
  content.push(checks2(CONDITIONS.map((d) => [d.label])));
  content.push(lines(2, 'Farmaci in corso'));
  content.push(lines(2, 'Integratori in corso'));
  content.push(lines(2, 'Esami recenti (data e valori utili: glicemia, colesterolo, trigliceridi, ferritina, vitamina D, TSH…)'));
  content.push({ columns: [line('Patologie pregresse'), line('Disturbi intestinali')], columnGap: 14 });
  content.push({ columns: [line('Sovrappeso o obesità in famiglia'), line('Complicanze in famiglia (diabete, cuore…)')], columnGap: 14 });
  content.push({ columns: [line('Gravidanze'), { columns: [{ text: 'Menopausa', style: 'lbl', width: 'auto' }, check('No'), check('In corso'), check('Sì')], columnGap: 8 }], columnGap: 14 });
  content.push(lines(3, 'Altre note sanitarie (interventi, familiarità, apparato digerente, ciclo…)'));

  const alleHead = [h2('Allenamento'), { text: 'Indica dove hai dolore o limitazioni.', style: 'note' }];
  const cell = () => ({ columns: [{ width: '*', text: '' }, { canvas: [{ type: 'rect', x: 0, y: 1, w: 9, h: 9, lineWidth: 0.8, lineColor: INK }], width: 10 }, { width: '*', text: '' }] });
  const zoneTable = [[{ text: 'Zona', style: 'th' }, { text: 'Nessuno', style: 'th', alignment: 'center' }, { text: 'Attuale', style: 'th', alignment: 'center' }, { text: 'Pregresso (recuperato)', style: 'th', alignment: 'center' }]];
  for (const z of ZONES) zoneTable.push([{ text: clean(z.label), style: 'td' }, cell(), cell(), cell()]);
  content.push({
    stack: [...alleHead, {
      table: { headerRows: 1, widths: ['*', 70, 70, 120], body: zoneTable },
      layout: { hLineWidth: () => 0.4, vLineWidth: () => 0, hLineColor: () => '#c9d3cf', fillColor: (i) => (i === 0 ? TINT : null), paddingTop: () => 2, paddingBottom: () => 2 },
    }],
    margin: [0, 0, 0, 6], unbreakable: true,
  });
  content.push(lines(2, 'Dettagli (diagnosi, cosa scatena il dolore, indicazioni del fisioterapista)'));
  content.push({ columns: [{ text: 'Livello', style: 'lbl', width: 70 }, ...LEVELS.map((l) => check(l))], columnGap: 6, margin: [0, 4, 0, 4] });
  content.push({ columns: [{ text: 'Dove ti alleni', style: 'lbl', width: 70 }, ...PLACES.map((l) => check(l))], columnGap: 6, margin: [0, 0, 0, 6] });
  content.push(line('Giorni a settimana in cui puoi allenarti'));
  content.push({
    stack: [
      { text: [{ text: 'PAR-Q+', bold: true }, { text: '  questionario di idoneità all’attività fisica', color: MUTED, fontSize: 8.5 }] },
      { text: 'Si compila dal sito ufficiale gratuito www.parqplus.org. Qui si riportano solo data ed esito.', style: 'note', margin: [0, 2, 0, 4] },
      { columns: [line('Data'), { columns: [{ text: 'Esito', style: 'lbl', width: 'auto' }, check('Tutte le risposte NO'), check('Almeno un SÌ')], columnGap: 8 }], columnGap: 14 },
    ],
    margin: [0, 2, 0, 4], unbreakable: true,
  });
  content.push(line('Certificato medico (tipo e scadenza)'));

  content.push(h2('Stile di vita'));
  content.push({ columns: [{ text: 'Fumo', style: 'lbl', width: 'auto' }, check('No'), check('Ex fumatore'), check('Sì'), line('Quante / da quanto')], columnGap: 8, margin: [0, 2, 0, 2] });
  content.push({ columns: [{ text: 'Sonno', style: 'lbl', width: 'auto' }, check('Dormo bene'), check('Disturbi del sonno'), line('Ore a notte')], columnGap: 8, margin: [0, 0, 0, 2] });
  content.push({ columns: [line('Stress (da 1 a 10)'), line('Motivazione (da 1 a 10)')], columnGap: 14 });
  content.push({ columns: [line('Attività fisica e movimento'), line('Passi o km al giorno')], columnGap: 14 });
  content.push(lines(2, 'Altro (lavoro sedentario, con chi vivi…)'));

  content.push(h2('Fabbisogno energetico'));
  content.push({ columns: [line('Peso da perdere (kg al mese)'), line('Peso da prendere (kg al mese)')], columnGap: 14 });
  content.push(lines(2, 'Sport praticati (quale, ore a seduta, sedute a settimana)'));

  content.push({
    stack: [
      h2('Consensi'),
      line('Informativa privacy consegnata il'),
      line('Consenso al trattamento dei dati sulla salute firmato il'),
      { columns: [line('Firma del paziente'), line('Firma del professionista')], columnGap: 14, margin: [0, 10, 0, 0] },
    ],
    unbreakable: true,
  });

  return {
    pageSize: 'A4',
    pageMargins: [44, 50, 44, 60],
    info: { title: 'Scheda anamnestica (modulo in bianco)', author: clean(p.name || '') },
    content,
    footer: (cur, total) => ({
      stack: [
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: W, y2: 0, lineWidth: 0.5, lineColor: '#e3e8e5' }], margin: [0, 0, 0, 5] },
        { columns: [{ text: clean([p.name, p.title].filter(Boolean).join(' · ')), style: 'foot', width: '*' }, { text: `Pagina ${cur} di ${total}`, alignment: 'right', style: 'foot', width: '*' }] },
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
      p0: { fontSize: 9.5 },
      note: { italics: true, color: MUTED, fontSize: 9, margin: [0, 1, 0, 6] },
      th: { bold: true, fontSize: 9, color: ACC },
      td: { fontSize: 9.5 },
      foot: { fontSize: 7.5, color: MUTED },
    },
  };
}

export async function makeAnamBlankBlob(args) {
  const pm = await ensurePdfMake();
  const def = buildAnamBlankDef(args);
  return new Promise((resolve, reject) => {
    try { pm.createPdf(def).getBlob(resolve); } catch (e) { reject(e); }
  });
}

// Anamnesi COMPILATA (PDF per il paziente): stessi dati del foglio Excel, solo i campi riempiti. DATI SANITARI: si consegna solo al paziente.
const dmy = (iso) => (/^(\d{4})-(\d{2})-(\d{2})/.test(iso || '') ? iso.replace(/^(\d{4})-(\d{2})-(\d{2}).*/, '$3/$2/$1') : '');
export function buildAnamFilledDef({ prac, name, anam, meas, on } = {}) {
  const p = prac || {};
  const sn = snapshot({ anam, meas, on });
  const secs = anamSections({ a: sn.a, sex: sn.sex, age: sn.age, height: sn.height, kg: sn.kg });
  // esami del sangue: tabella con una colonna per data (al massimo le ultime 6), come nell'anamnesi
  const labMetrics = metricsOfGroup(sn.m, 'lab');
  const labDates = [...new Set(sn.rows.filter((r) => labMetrics.some((m) => r.v[m.id] != null)).map((r) => r.d))].sort().slice(-6);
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
      table: { widths: [150, '*'], body: sc.rows.map(([k, v]) => [{ text: clean(k), style: 'lbl' }, { text: clean(v), style: 'td' }]) },
      layout: { hLineWidth: () => 0.4, hLineColor: () => '#e3e8e5', vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 6, paddingTop: () => 3, paddingBottom: () => 3 },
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
          [{ text: 'Esame', style: 'lbl' }, ...labDates.map((d) => ({ text: dmy(d), style: 'lbl', alignment: 'right' }))],
          ...labRows.map((m) => [
            { text: clean(m.label) + (m.unit ? '  (' + clean(m.unit) + ')' : ''), style: 'td' },
            ...labDates.map((d) => {
              const r = sn.rows.find((x) => x.d === d);
              return { text: r && r.v[m.id] != null ? fmtVal(r.v[m.id], m.dec) : '', style: 'td', alignment: 'right' };
            }),
          ]),
        ],
      },
      layout: { hLineWidth: () => 0.4, hLineColor: () => '#e3e8e5', vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 6, paddingTop: () => 3, paddingBottom: () => 3 },
    });
  }
  if (!secs.length && !labRows.length) content.push({ text: 'Nessun dato compilato.', style: 'note' });
  const base = buildAnamBlankDef({ prac });
  return { ...base, info: { title: 'Scheda anamnestica', author: clean(p.name || '') }, content };
}

export async function makeAnamFilledBlob(args) {
  const pm = await ensurePdfMake();
  const def = buildAnamFilledDef(args);
  return new Promise((resolve, reject) => {
    try { pm.createPdf(def).getBlob(resolve); } catch (e) { reject(e); }
  });
}
