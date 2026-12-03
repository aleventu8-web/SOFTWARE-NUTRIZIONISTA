// Lettura a blocchi di una dieta in PDF (src/pdftext.js + src/importpdf.js) sul PDF di prova test/fixtures/dieta-blocchi.pdf (persona inventata):
// solo i pasti (niente parte generale né note), opzioni della colazione, pasti con gruppi di scambio e condimento, nomi andati a capo,
// conteggi («1 Porzione di frutta», «2 Uova intere»), alimenti non trovati, ASCII85 nel PDF.
import fs from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';
import { pdfRows } from '../src/pdftext.js';
import { readDietPdf, draftStats, cleanDraft, readRow, foodMatcher, sentence } from '../src/importpdf.js';

let bad = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) bad++;
};
const foods = JSON.parse(fs.readFileSync(path.join(root, 'data/foods.json'), 'utf8'));
const name = (id) => (foods.find((f) => f.id === id) || {}).name;
const r = readDietPdf(pdfRows(fs.readFileSync(path.join(root, 'test/fixtures/dieta-blocchi.pdf'))), foods);
const P = r.plan;
const all = JSON.stringify(P);

ok(r.who === 'Rossi Mario', 'nome in testa al PDF');
ok(!/Linee guida|LEGENDA|Bevi almeno/.test(all), 'parte generale e note finali saltate');
const col = P[0];
ok(
  col.type === 'alts' && col.title === 'Colazione' && /Scegli tra/.test(col.intro),
  'la colazione è un gruppo di opzioni con l’introduzione',
);
ok(
  col.options.map((o) => o.title).join('|') === 'Colazione dolce|Uova e pane|Yogurt',
  'opzioni della colazione nell’ordine del PDF',
);
const r0 = col.options[0].children[0].rows;
ok(
  r0[0].foodId === 'f-frutta' && r0[0].unit === 'porzione' && r0[0].qty === 1,
  '«1 Porzione di frutta» → 1 porzione di Frutta',
);
ok(r0[1].qty === 200 && name(r0[1].foodId) === 'Latte proteico', '«200 g Latte proteico»');
ok(
  /pistacchio, crema di nocciola\)$/.test(r0[3].src) && r0[3].qty === 15 && r0[3].match === 'ok',
  'nome andato a capo riunito e riconosciuto',
);
const uova = col.options[1].children[0].rows[0];
ok(uova.foodId === 'f-uova' && uova.unit === 'uovo' && uova.qty === 2, '«2 Uova intere» → 2 uova');
const tea = col.options[1].children[0].rows[2];
ok(tea.qty == null && name(tea.foodId) === 'Bevanda: tè o infuso', 'alimento senza quantità');
ok(
  col.options[2].children.some((b) => b.type === 'text' && b.kind === 'note' && /^oppure/.test(b.text)),
  '«oppure …» resta come nota',
);
ok(
  P[1].type === 'text' && P[1].kind === 'h2' && P[1].text === 'Spuntini (mattina & pomeriggio)',
  'titolo di sezione in minuscolo',
);
ok(P[2].type === 'text' && /viceversa\.$/.test(P[2].text), 'paragrafo su due righe riunito');
const sm = P.find((b) => b.title === 'Spuntino mattina');
ok(sm && sm.type === 'meal' && sm.children[0].rows.length === 3, 'spuntino senza opzioni → pasto con i suoi alimenti');
const kom = sm.children[0].rows[2];
ok(
  !kom.foodId && kom.label === 'Kombucha allo zenzero' && kom.match === 'none',
  'alimento non trovato: resta come testo, segnato',
);
const sp = P.find((b) => b.title === 'Spuntino pomeriggio');
ok(sp && sp.type === 'alts' && sp.options.length === 2, 'spuntino con «scegli tra» → opzioni');
const pr = P.find((b) => b.title === 'Pranzo');
const kinds = pr.children.map((b) => b.type + ':' + (b.title || b.kind)).join(' | ');
ok(
  kinds ===
    'text:p | exchange:Carboidrati (scegli una delle seguenti opzioni) | foods:Condimento | exchange:Proteine (scegli una delle seguenti opzioni)',
  'pranzo: testo, carboidrati, condimento, proteine (' + kinds + ')',
);
const carbo = pr.children[1];
ok(
  carbo.rows.map((x) => x.qty).join(',') === '80,110,300' &&
    carbo.rows.every((x) => x.auto === false) &&
    carbo.refId === carbo.rows[0].id,
  'gruppo di scambio con i grammi del PDF',
);
ok(/^Se prepari i legumi.*40g di pasta\.$/.test(carbo.note), 'nota del gruppo di scambio su due righe');
const prot = pr.children[3];
ok(
  /vaccina light\)$/.test(prot.rows[2].src) && prot.rows[2].match === 'ok',
  'nome lungo nel gruppo delle proteine riunito',
);
const cena = P.find((b) => b.title === 'Cena');
ok(
  cena.children.length === 2 && cena.children[1].type === 'foods' && cena.children[1].rows[0].foodId === 'f-frutta',
  'dopo uno spazio la frutta della cena è un elenco a parte',
);
const peri = P.find((b) => b.title === 'Peri-allenamento');
ok(
  peri &&
    peri.children[0].type === 'text' &&
    peri.children[1].type === 'exchange' &&
    peri.children[1].rows.length === 2,
  'peri-allenamento: frase «una delle seguenti» + gruppo di scambio',
);
const st = draftStats(P);
ok(st.rows === 29 && st.none === 1, `conteggio della bozza (${JSON.stringify(st)})`);
const cl = JSON.stringify(cleanDraft(P));
ok(
  !/"src"|"match"|"cands"|"why"/.test(cl) && /"free":true,"label":"Kombucha allo zenzero"/.test(cl),
  'pulizia della bozza: restano solo i campi del piano',
);

// righe isolate
const m = foodMatcher(foods);
const x = readRow('1 kg Patate', foods, m);
ok(x.qty === 1000 && x.unit === 'g', 'kg → grammi');
const y = readRow('2 Olio EVO', foods, m);
ok(
  y.foodId === 'f-olio-evo' && y.unit === 'cucchiaio' && y.qty === 2,
  'conteggio con la misura dell’alimento (cucchiaio)',
);
const z = readRow('3 Gnocchi', foods, m);
ok(z.foodId && z.qty == null && z.match === 'check', 'conteggio senza misura nota: grammi da scrivere, da controllare');
ok(
  sentence('PASTI PRINCIPALI (PRANZO E CENA)') === 'Pasti principali (pranzo e cena)' &&
    sentence('Pranzo:') === 'Pranzo',
  'titoli maiuscoli in minuscolo',
);

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto ok');
process.exit(bad ? 1 : 0);
