// Importazione da Word/Excel/testo (senza browser): lettura dei file (src/officefile.js), quantità e alimenti di una dieta
// (src/importdiet.js), serie, ripetizioni e recuperi di una scheda (schede-allenamento/src/importfile.js), abbinamenti (src/fuzzy.js).
import fs from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';
import { FOODS } from '../data/load.mjs';
import { readOffice, textSheets } from '../src/officefile.js';
import { parseAmount, readDiet, dietDoc, resolveItem } from '../src/importdiet.js';
import { makeDB, calcDoc } from '../src/engine.js';
import { readTraining, parseExLine, restSec, trainingPlan } from '../schede-allenamento/src/importfile.js';
import { libMap } from '../schede-allenamento/src/engine.js';

let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const FX = (f) => path.join(root, 'test', 'fixtures', f);
const read = async (f) => readOffice(f, fs.readFileSync(FX(f)));
const LIB = JSON.parse(fs.readFileSync(path.join(root, 'schede-allenamento/data/library.json'), 'utf8'));
const foodName = (id) => (FOODS.find((f) => f.id === id) || {}).name;
const allItems = (p) => p.meals.flatMap((m) => m.options.flatMap((o) => o.parts.flatMap((x) => x.items || [])));

// quantità
const A = (s) => {
  const a = parseAmount(s);
  return [a.g, a.count, a.word, a.free, a.rest].map((x) => (x == null ? '' : x)).join('|');
};
ok(A('Pasta integrale 80 g') === '80|||||Pasta integrale'.replace('|||||', '||||'), 'quantità: «Pasta integrale 80 g»');
ok(A('gr. 20 di mandorle') === '20||||mandorle', 'quantità: «gr. 20 di mandorle»');
ok(A('Pane 70-80 g') === '75||||Pane', 'quantità: un intervallo vale la media');
ok(A('Latte 1,5 dl') === '150||||Latte', 'quantità: decilitri');
ok(A('2 cucchiai di olio EVO') === '|2|cucchiai||olio EVO', 'quantità: «2 cucchiai di olio»');
ok(A('Fette biscottate n. 4') === '|4|||Fette biscottate', 'quantità: «n. 4»');
ok(A('Uova 2') === '|2|||Uova', 'quantità: numero piccolo = pezzi');
ok(A('mezza banana') === '|0,5|banana||banana'.replace('0,5', '0.5'), 'quantità: «mezza banana»');
ok(A('Verdure a piacere') === '|||a piacere|Verdure', 'quantità: «a piacere»');
ok(A('1 frutto medio (150 g)') === '150|1|frutto||frutto', 'quantità: misura e grammi insieme');

// dieta in Word a righe
const P1 = readDiet((await read('dieta-righe.docx')).sheets[0], FOODS, { patientName: 'Rossi Mario' });
ok(
  P1.meals.map((m) => m.title).join('|') === 'Colazione|Spuntino di metà mattina|Pranzo|Merenda|Cena',
  'Word: i 5 pasti',
);
ok(P1.meals[0].options.length === 2, 'Word: «oppure» divide la colazione in 2 opzioni');
ok(
  P1.counts.items === 17 && P1.counts.ok === 17,
  `Word: 17 alimenti tutti riconosciuti (${JSON.stringify(P1.counts)})`,
);
ok(!JSON.stringify(P1).includes('Rossi Mario'), 'Word: la riga con il nome del paziente non entra nel piano');
const pr = P1.meals[2].options[0].parts[0];
ok(pr.t === 'choice' && pr.items.length === 2, 'Word: «Pasta 80 g oppure riso 70 g» è una scelta');
ok(
  P1.general.some((x) => x.kind === 'li') && P1.notes.some((x) => /salmone/.test(x.text)),
  'Word: indicazioni generali (elenco) e note finali',
);
const olio = allItems(P1).find((x) => /extravergine/.test(x.raw));
ok(olio && foodName(olio.foodId) === 'Olio EVO', '«Olio extravergine d’oliva» → Olio EVO');
const r = resolveItem(olio, FOODS);
ok(r.unit === 'cucchiaio' && r.qty === 1, '«1 cucchiaio» resta 1 cucchiaio (unità dell’alimento)');
const marm = allItems(P1).find((x) => /Marmellata/.test(x.raw));
const rm = resolveItem(marm, FOODS);
ok(
  rm.unit === 'g' && rm.qty > 10 && rm.qty < 25,
  `«2 cucchiaini» di marmellata → grammi dalle misure a occhio (${rm.qty} g)`,
);

// dieta in Word a tabella, Excel a elenco, Excel settimanale
const P2 = readDiet((await read('dieta-tabella.docx')).sheets[0], FOODS);
ok(
  P2.meals.length === 3 && P2.counts.items === 9 && !P2.general.length,
  'Word a tabella: intestazione riconosciuta, 3 pasti, 9 alimenti',
);
const P3 = readDiet((await read('dieta-elenco.xlsx')).sheets[0], FOODS);
ok(
  P3.meals.length === 4 && P3.counts.items === 9 && allItems(P3).every((x) => x.amount.g > 0),
  'Excel a elenco: 4 pasti, 9 alimenti con i grammi (le kcal non si leggono)',
);
const P4 = readDiet((await read('dieta-settimana.xlsx')).sheets[0], FOODS);
ok(
  P4.meals.length === 3 &&
    P4.meals.every((m) => m.options.map((o) => o.title).join(',') === 'Lunedì,Martedì,Mercoledì'),
  'Excel settimanale: ogni pasto ha un’opzione per giorno',
);

const P6 = readDiet((await read('dieta-fogli.xlsx')).sheets[0], FOODS);
ok(
  P6.meals.length === 2 &&
    P6.meals[0].options.map((o) => o.title).join('|') === 'Yogurt con frutta|Colazione con latte' &&
    P6.counts.items === 9,
  'Excel come i fogli-protocollo: titoli delle opzioni, «Colazione con latte» è un’opzione, kcal e macro ignorate',
);
ok(
  allItems(P6).find((x) => /Frutta secca/.test(x.raw)).amount.g === 10,
  'un numero senza unità in tabella («Frutta secca | 10») sono grammi',
);

// testo incollato e documento
const P5 = readDiet(
  textSheets('PRANZO: riso 80 g, pollo 120 g, olio 10 g\nCENA\nZorbix 30 g\nmerluzzo 200 g')[0],
  FOODS,
);
ok(
  P5.meals[0].title === 'Pranzo' && P5.meals[0].options[0].parts[0].items.length === 3,
  '«Pranzo: riso 80 g, pollo 120 g, olio 10 g» su una riga',
);
const d = dietDoc(P5, FOODS);
const rows = d.plan.flatMap((b) => b.children.flatMap((c) => c.rows || []));
ok(
  rows.some((x) => !x.foodId && /Zorbix/.test(x.label)),
  'un alimento sconosciuto resta come riga da collegare, con il testo del file',
);
const c = calcDoc(makeDB(FOODS), dietDoc(P1, FOODS));
ok(c.day && c.day.kcal > 1000, `il piano importato si calcola (${Math.round(c.day.kcal)} kcal)`);
try {
  await readOffice('vecchia.doc', new Uint8Array(4));
  ok(false, '.doc rifiutato');
} catch (e) {
  ok(/salvalo come \.docx/.test(e.message), 'un .doc vecchio formato: messaggio chiaro');
}

// PDF (salvati da Word/Excel con LibreOffice, compresso come fa Word, fatto dal programma)
for (const f of ['dieta-righe.pdf', 'dieta-righe-compresso.pdf']) {
  const P = readDiet((await read(f)).sheets[0], FOODS, { patientName: 'Rossi Mario' });
  ok(
    P.meals.length === 5 && P.counts.items === 17 && P.counts.ok === 17 && P.meals[0].options.length === 2,
    `PDF ${f}: 5 pasti, 17 alimenti, «oppure»`,
  );
}
const PT = readDiet((await read('dieta-tabella.pdf')).sheets[0], FOODS);
ok(
  PT.meals.length === 3 && PT.counts.items === 9 && PT.counts.ok === 9,
  'PDF con tabella: le celle vuote non spostano le colonne',
);
const PF = readDiet((await read('dieta-fogli.pdf')).sheets[0], FOODS);
ok(
  PF.meals.length === 2 && PF.counts.items === 9 && PF.meals[0].options.length === 2,
  'PDF da Excel: opzioni e grammi',
);
const PP = readDiet((await read('dieta-programma.pdf')).sheets[0], FOODS);
const choices = PP.meals.flatMap((m) => m.options.flatMap((o) => o.parts.filter((x) => x.t === 'choice')));
ok(
  PP.meals.length === 5 && PP.meals[0].options.length === 6 && choices.length >= 4 && PP.counts.none === 0,
  `PDF fatto dal programma: 6 opzioni a colazione, gruppi «scegli una delle seguenti» (${choices.length})`,
);
ok(
  choices.some((c) => /^Carboidrati/.test(c.title)),
  'il titolo del gruppo resta («Carboidrati (scegli…)»)',
);
for (const [bad, re] of [
  ['%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R /Encrypt 2 0 R >>', /protetto/],
  [
    '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj 2 0 obj << /Type /Pages /Kids [3 0 R] >> endobj 3 0 obj << /Type /Page >> endobj',
    /scansione/,
  ],
]) {
  try {
    await readOffice('x.pdf', new TextEncoder().encode(bad));
    ok(false, 'PDF senza testo / protetto');
  } catch (e) {
    ok(
      re.test(e.message),
      `PDF ${re.source === 'protetto' ? 'protetto' : 'senza testo (scansione)'}: messaggio chiaro`,
    );
  }
}

// schede
const E = (s) => {
  const x = parseExLine(s);
  return [
    x.label,
    x.name,
    x.sets,
    x.reps && x.reps.join('-'),
    x.rest && x.rest.join('-'),
    x.rir && x.rir.join('-'),
    x.timed ? 't' : '',
  ].join('|');
};
ok(E("Panca piana 4x8 rec 2'") === '|Panca piana|4|8-8|120-120||', "scheda: «Panca piana 4x8 rec 2'»");
ok(
  E('Rematore 3 serie da 10 ripetizioni, recupero 90 secondi') === '|Rematore|3|10-10|90-90||',
  'scheda: «3 serie da 10 ripetizioni, recupero 90 secondi»',
);
ok(
  E("A2) French press 3x12 rec 90''") === 'A2|French press|3|12-12|90-90||',
  'scheda: superserie «A2)» con recupero in secondi',
);
ok(E("Squat 4 x 6-8 rec. 3' RIR 2") === '|Squat|4|6-8|180-180|2-2|', 'scheda: intervallo di ripetizioni e RIR');
ok(E("Plank 3x30'' rec 60''") === '|Plank|3|30-30|60-60||t', 'scheda: tempo al posto delle ripetizioni');
ok(E('Leg press 4x12 RPE 8') === '|Leg press|4|12-12||2-2|', 'scheda: RPE 8 = RIR 2');
ok(
  restSec("1'30''").join() === '90,90' && restSec('2-3 min').join() === '120,180' && restSec('90').join() === '90,90',
  'recuperi: 1′30″, 2–3 min, 90',
);
const T0 = readTraining(
  textSheets(
    'SCHEDA A\n1. Lento avanti manubri 3x10 rec 90"\nSCHEDA B\nSquat: 4 serie x 8 rip - recupero 2\'\nAddominali: crunch 3x20',
  )[0],
  LIB,
);
ok(T0.sessions.length === 2 && T0.counts.ok === 3, 'testo: «Scheda A/B», «lento avanti manubri», «Addominali: crunch»');
const T1 = readTraining((await read('scheda-righe.docx')).sheets[0], LIB);
ok(
  T1.sessions.map((s) => s.title).join('|') === 'Giorno 1 - Upper|Giorno 2 - Lower' && T1.counts.exercises === 8,
  'Word: 2 sedute, 8 esercizi',
);
ok(
  T1.general.length === 1 && /cyclette/.test(T1.general[0]),
  'Word: la riga sul riscaldamento resta un testo generale',
);
ok(T1.counts.none === 1, 'Word: un esercizio non è in libreria');
const TP = readTraining((await read('scheda-righe.pdf')).sheets[0], LIB);
ok(TP.counts.exercises === 8 && TP.sessions.length === 2, 'PDF della scheda in Word: 2 sedute, 8 esercizi');
const TF = readTraining((await read('scheda-fogli.pdf')).sheets[0], LIB);
const sq = TF.sessions[0].rows.find((r) => /Squat/.test(r.name || ''));
ok(
  TF.counts.ok === 9 && sq && sq.sets === 4 && sq.reps.join('-') === '6-8' && sq.load === '60 kg',
  'PDF della scheda in Excel: colonne vicine non si fondono (Squat 4 × 6–8, 60 kg)',
);
const wb = await read('scheda-fogli.xlsx');
ok(wb.sheets.length === 2, 'Excel: due fogli');
const T2 = readTraining(wb.sheets[0], LIB, { patientName: 'Rossi Mario' });
ok(
  T2.counts.exercises === 8 && T2.counts.ok === 8 && T2.sessions.length === 2,
  'Excel: colonne Esercizio/Serie/Ripetizioni/Peso/Pausa/Appunto',
);
const { plan, added } = trainingPlan(T1, {
  base: {
    id: 'blank',
    name: 'Scheda vuota',
    params: { weeks: 4, deload: true },
    profiles: [],
    variants: [{ id: 'base', label: 'Base', sessions: [], weekNotes: {} }],
  },
  who: { surname: 'Rossi', name: 'Mario', date: '2026-12-01' },
  text: {},
  lib: libMap(LIB),
});
ok(
  added.length === 1 && added[0].name === 'Esercizio inventato della palestra' && added[0].p.length === 0,
  'esercizio sconosciuto → esercizio nuovo (muscoli da completare)',
);
ok(
  plan.sessions[0].blocks.some((b) => b.type === 'group' && b.kind === 'superset'),
  'A1/A2 → superserie',
);
ok(plan.planNote.includes('cyclette'), 'il testo generale va nelle note della scheda');
ok(
  !JSON.stringify(plan).includes('scheda-righe') && !JSON.stringify(dietDoc(P1, FOODS)).includes('Rossi'),
  'privacy: né il nome del file né quello del paziente finiscono nella scheda o nel piano',
);

console.log(fails ? `importa: ${fails} controlli falliti` : 'importa: tutto ok');
process.exit(fails ? 1 : 0);
