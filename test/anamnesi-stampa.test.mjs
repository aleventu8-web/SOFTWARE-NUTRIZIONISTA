// Anamnesi in PDF per il paziente: solo i campi compilati, intestazione dello studio, esami del sangue; mai le note riservate o importanti.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, out } from './paths.mjs';
import { buildAnamPdfDef } from '../src/anamPdf.js';
import { PDF_FONT } from '../src/pdf.js';

const require = createRequire(import.meta.url);
const pdfMake = require('pdfmake/build/pdfmake.min.js');
pdfMake.vfs = JSON.parse(fs.readFileSync(path.join(root, 'dist/data/poppins-vfs.json'), 'utf8'));
pdfMake.fonts = {
  Poppins: {
    normal: 'Poppins-Regular.ttf',
    bold: 'Poppins-SemiBold.ttf',
    italics: 'Poppins-Italic.ttf',
    bolditalics: 'Poppins-SemiBoldItalic.ttf',
  },
};
PDF_FONT.name = 'Poppins';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};

// il PDF si costruisce, si disegna davvero (pdfmake) e se ne legge il testo
const pdfText = async (def, nome) => {
  const buf = await new Promise((r) => pdfMake.createPdf(def).getBuffer(r));
  const f = path.join(out, nome);
  fs.writeFileSync(f, buf);
  return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
};

const prac = { name: 'Dott. Prova Studio', title: 'Biologo Nutrizionista', contact: 'Via Roma 1 · 0200000000' };
const anam = {
  job: 'impiegato',
  email: 'a@b.it',
  diets: ['lattosio'],
  note: 'RISERVATA-ZZ',
  important: 'IMPORTANTE-ZZ',
};
const meas = { rows: [{ id: 'r1', d: '2026-11-01', v: { glicemia: 92 } }] };
const def = buildAnamPdfDef({ prac, name: 'Rossi Mario', anam, meas, on: '2026-11-25' });
const txt = await pdfText(def, 'anamnesi-compilata.pdf');
const T = txt.replace(/\s+/g, ' ').toLowerCase();
const has = (s) => T.includes(String(s).replace(/\s+/g, ' ').toLowerCase());
const json = JSON.stringify(def);

ok(has('Dott. Prova Studio') && has('Biologo Nutrizionista') && has('Via Roma 1'), 'intestazione dello studio');
ok(
  has('Scheda anamnestica') && has('Rossi Mario') && has('compilata il 25/11/2026'),
  'titolo, nome del paziente e data',
);
ok(json.includes('impiegato') && json.includes('a@b.it'), 'contiene i campi compilati');
ok(has('impiegato') && has('a@b.it'), 'i campi compilati sono nel PDF disegnato');
ok(has('Esami del sangue') && has('Glicemia') && has('92') && has('01/11/2026'), 'esami del sangue con data e valore');
ok(has('Pagina 1 di 1'), 'piè di pagina con il numero di pagina');
ok(!has('Firma del paziente') && !has('Giornata tipo'), 'niente voci vuote né moduli da compilare');
ok(
  !/RISERVATA-ZZ|IMPORTANTE-ZZ/.test(json) && !/RISERVATA-ZZ|IMPORTANTE-ZZ/.test(txt),
  'PRIVACY: note riservate e note importanti non entrano nel PDF',
);

// senza intestazione dello studio e senza dati il PDF si genera lo stesso
const vuoto = buildAnamPdfDef({});
const txtVuoto = await pdfText(vuoto, 'anamnesi-vuota.pdf');
ok(
  /Nessun dato compilato/.test(txtVuoto) && /Scheda anamnestica/.test(txtVuoto),
  'senza dati: «Nessun dato compilato»',
);

// molti dati: il PDF si impagina su più pagine senza pagine vuote
const lungo = buildAnamPdfDef({
  prac,
  name: 'Bianchi Anna',
  on: '2026-11-25',
  anam: { ...anam, habits: 'x '.repeat(900), health: 'y '.repeat(900), life: 'z '.repeat(900), meds: 'm '.repeat(500) },
  meas: {
    rows: [
      { id: 'a', d: '2026-09-01', v: { glicemia: 90, colTot: 200 } },
      { id: 'b', d: '2026-10-01', v: { glicemia: 95, colTot: 210 } },
      { id: 'c', d: '2026-11-01', v: { glicemia: 99, colTot: 220 } },
    ],
  },
});
const txtLungo = await pdfText(lungo, 'anamnesi-lunga.pdf');
const pagine = txtLungo.split('\f').filter((x, i, a) => i < a.length - 1 || x.trim());
ok(
  pagine.length >= 2 && pagine.every((p) => p.replace(/Pagina \d+ di \d+/, '').trim().length > 40),
  `testi lunghi: ${pagine.length} pagine, nessuna vuota`,
);

process.exit(bad ? 1 : 0);
