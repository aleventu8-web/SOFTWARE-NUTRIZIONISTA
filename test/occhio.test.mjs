// Porzioni a occhio (src/occhio.js): grammi → misure casalinghe e della mano, misura scelta a mano o nessuna, testo per il paziente
// nelle tre modalità del piano, legenda e PDF (piano e settimanale) con «Solo a occhio».
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { root, out } from './paths.mjs';
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { eyePortion, eyeMeasures, eyeSummary, portionMode, lineEye, guessPlural } from '../src/occhio.js';
import { makeDB, calcDoc, qtyText } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { lineParts } from '../src/week/lines.js';

let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const food = (name) => FOODS.find((f) => f.name === name);
const eye = (name, g) => {
  const e = eyePortion(food(name), g);
  return e ? e.text : null;
};
const is = (name, g, want) => {
  const got = eye(name, g);
  ok(got === want, `${name} ${g} g → «${want}»` + (got === want ? '' : ` (esce «${got}»)`));
};

// misure tipiche (LARN / IEO SmartFood e metodo della mano)
is('Pasta di semola (peso a crudo)', 80, '1 pugno');
is('Pasta di semola (peso a crudo)', 70, '1 pugno scarso');
is('Pasta di semola (peso a crudo)', 100, '1 pugno e ½');
is('Riso', 80, '4 cucchiai');
is('Olio EVO', 10, '1 cucchiaio');
is('Olio EVO', 5, '1 cucchiaino');
is('Olio EVO', 20, '2 cucchiai');
is('Uova', 100, '2 uova');
is('Fette biscottate', 30, '3 fette');
is('Frutta', 150, '1 frutto medio');
is('Frutta', 200, '1 frutto grande');
is('Petto di pollo (crudo)', 150, '1 palmo e ½');
is('Petto di pollo (crudo)', 120, '1 palmo abbondante');
is('Yogurt bianco magro', 125, '1 vasetto');
is('Mandorle', 30, '24 mandorle');
is('Ricotta', 100, '4 cucchiai');
is('Grana Padano o Parmigiano', 10, '1 cucchiaio');
is('Verdure', 200, '½ piatto');
is('Legumi cotti (ceci, fagioli, lenticchie, piselli)', 150, '½ piatto');
is('Mozzarella', 100, '1 mozzarella scarsa');
is('Burro di arachidi', 30, '2 cucchiai');
is('Proteine in polvere isolate', 30, '1 misurino');
ok(eye('Gnocchi', 150) === null, 'senza una misura sensata (gnocchi) resta in grammi');
ok(eye('Albume + 2 uova', 100) === null, 'gli alimenti composti non si traducono');
ok(
  eyeMeasures(food('Frutta')).every((m) => m.name !== 'porzione'),
  '«porzione» non è una misura a occhio',
);

// misura scelta dal professionista, oppure nessuna
const pasta = food('Pasta di semola (peso a crudo)');
const mine = { ...pasta, eye: { name: 'tazzina', plural: 'tazzine', grams: 40 } };
ok(eyePortion(mine, 80).text === '2 tazzine', 'la misura scelta a mano sostituisce quella automatica');
ok(eyePortion({ ...pasta, eye: false }, 80) === null, '«Nessuna misura»: resta in grammi');
ok(
  eyePortion({ ...pasta, eye: { name: 'mestolo', grams: 40 } }, 80).text === '2 mestoli',
  'senza plurale scritto, «mestolo» → «2 mestoli»',
);
ok(
  ['tappo', 'tazza', 'bicchiere', 'cucchiaio', 'fetta sottile', 'pacco', 'confezione'].map(guessPlural).join(',') ===
    'tappi,tazze,bicchieri,cucchiai,fette sottili,pacchi,confezioni',
  'plurali delle misure scritte a mano',
);
const fr = food('Frutta');
ok(
  qtyText(fr, { qty: 1, unit: 'porzione', grams: 150 }, true, 'eye') === '1 frutto medio',
  '«1 porzione» di frutta → «1 frutto medio»',
);

// testo per il paziente nelle tre modalità
const r = { qty: 80, unit: 'g', grams: 80, shownGrams: 80 };
ok(qtyText(pasta, r, true) === '80 g', 'Grammi: «80 g»');
ok(qtyText(pasta, r, true, 'both') === '80 g ≈ 1 pugno', 'Grammi e a occhio: «80 g ≈ 1 pugno»');
ok(qtyText(pasta, r, true, 'eye') === '1 pugno', 'Solo a occhio: «1 pugno»');
const u = food('Uova');
const r2 = { qty: 2, unit: 'uovo', grams: 100, shownGrams: 100 };
ok(
  qtyText(u, r2, true, 'both') === '2 uova (100 g)',
  'le righe già in unità restano «2 uova» (con i grammi se richiesti)',
);
ok(qtyText(u, r2, true, 'eye') === '2 uova', 'Solo a occhio: «2 uova», senza grammi');
ok(portionMode({}) === 'g' && portionMode({ portions: 'eye' }) === 'eye', 'modalità del piano: grammi se non scelta');

// piano settimanale
const db = makeDB(FOODS);
const line = { n: 'Pasta', f: 'f-pasta-di-semola-peso-a-crudo', q: 80, u: 'g', pu: 1 };
ok(lineParts(line).qty === '80 g', 'settimana, grammi: «80 g»');
ok(lineParts(line, lineEye({ portions: 'eye' }, db)).qty === '1 pugno', 'settimana, solo a occhio: «1 pugno»');
ok(lineParts(line, lineEye({ portions: 'both' }, db)).qty === '80 g ≈ 1 pugno', 'settimana, grammi e a occhio');

// legenda: solo le misure usate, e gli alimenti rimasti in grammi
const doc = docFromProtocol(PROTOCOLS[0]);
doc.portions = 'eye';
const calc = calcDoc(db, doc);
const sum = eyeSummary(doc, calc);
ok(sum.legend.length > 0 && sum.legend.every((x) => x.name && x.text), 'la legenda spiega le misure usate nel piano');
ok(eyeSummary({ ...doc, portions: undefined }, calc).legend.length === 0, 'con «Grammi» nessuna legenda');

// PDF del piano con «Solo a occhio»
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
const P = await import('../src/pdf.js');
P.PDF_FONT.name = 'Poppins';
const txtOf = async (def, name) => {
  const buf = await new Promise((res) => pdfMake.createPdf(def).getBuffer(res));
  const f = path.join(out, name);
  fs.writeFileSync(f, buf);
  return execFileSync('pdftotext', [f, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
};
const prac = { name: 'Dott. Prova', title: 'Biologo nutrizionista' };
const txt = await txtOf(P.buildPdfDef({ doc, calc, withGrams: true, prac }), 'occhio-piano.pdf');
ok(/Come misurare le porzioni a occhio/.test(txt), 'il PDF ha la legenda delle porzioni a occhio');
let shown = 0,
  grams = 0;
const visit = (blocks) =>
  (blocks || []).forEach((b) => {
    if (b.hidden) return;
    (b.rows || []).forEach((row) => {
      const rr = calc.byRow[row.id];
      if (row.hidden || !rr || !rr.food || rr.qty == null || (rr.unit !== 'g' && rr.unit !== 'ml')) return;
      const e = eyePortion(rr.food, rr.shownGrams != null ? rr.shownGrams : rr.grams);
      if (e) {
        shown++;
        if (txt.includes(e.text)) grams++;
      }
    });
    visit(b.children);
    (b.options || []).forEach((o) => visit(o.children));
  });
visit(doc.plan);
ok(shown > 0 && grams === shown, `nel PDF ci sono tutte le porzioni a occhio (${grams}/${shown})`);
const docB = { ...doc, portions: 'both' };
const txtB = await txtOf(
  P.buildPdfDef({ doc: docB, calc: calcDoc(db, docB), withGrams: true, prac }),
  'occhio-piano-both.pdf',
);
ok(/\d+ g ≈ /.test(txtB), 'con «Grammi e a occhio» il PDF mostra «… g ≈ …»');

console.log(fails ? `occhio: ${fails} controlli falliti` : 'occhio: tutto ok');
process.exit(fails ? 1 : 0);
