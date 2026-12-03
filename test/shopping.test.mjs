// Lista della spesa: somme per alimento, giorni scelti, pasti esclusi, pezzi (uova), reparti e testo da copiare.
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { generateWeek, lineGrams } from '../src/week/index.js';
import {
  shoppingList,
  shoppingText,
  sectionOf,
  fmtGrams,
  fmtMl,
  qtyText,
  SECTIONS,
  daysLabel,
  isPackaged,
} from '../src/week/shopping.js';
import { norm } from '../src/text.js';

const db = makeDB(FOODS);
function byNameEarly(n) {
  return FOODS.find((f) => f.name === n);
}
let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const eq = (a, b, msg) =>
  ok(
    JSON.stringify(a) === JSON.stringify(b),
    `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` — ottenuto ${JSON.stringify(a)}, atteso ${JSON.stringify(b)}`}`,
  );
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// ---------- formati
eq(
  [fmtGrams(350), fmtGrams(999.6), fmtGrams(1230), fmtGrams(2800.4), fmtMl(1500), fmtMl(250)],
  ['350 g', '1 kg', '1,23 kg', '2,8 kg', '1,5 l', '250 ml'],
  'pesi e volumi: grammi sotto il chilo, poi chili e litri con la virgola',
);
eq(daysLabel([0, 1, 2, 3, 4, 5, 6]), 'tutta la settimana', 'etichetta dei giorni: tutta la settimana');
eq(daysLabel([0, 2, 4]), 'Lun, Mer, Ven', 'etichetta dei giorni: elenco abbreviato');

// ---------- una settimana su misura: pezzi, grammi, millilitri e righe senza quantità
const L = (o) => ({ id: 'x' + Math.random(), q: null, u: 'g', pu: 1, ...o });
const mkWeek = (cells, meals = [{ id: 'm1', title: 'Pranzo', on: true }]) => ({
  meals,
  cells: Object.fromEntries(meals.map((m) => [m.id, cells[m.id] || Array.from({ length: 7 }, () => ({ lines: [] }))])),
});
const days7 = (f) => Array.from({ length: 7 }, (_, d) => ({ lines: f(d) }));
const w1 = mkWeek({
  m1: days7((d) =>
    [
      L({ n: 'Uova', f: 'f-uova', q: d % 2 ? 1 : 2, u: d % 2 ? 'uovo' : 'uova', pu: 60 }),
      L({ n: 'Pasta', q: 80, u: 'g' }),
      L({ n: 'Latte', q: 200, u: 'ml' }),
      L({ n: 'Verdure', t: 'a piacere', gx: 200 }),
      L({ n: 'Tè o infuso', t: '' }),
      L({ n: 'Pane', q: 2, u: 'fette', pu: 30 }),
      d === 0 ? L({ n: 'Pane', q: 40, u: 'g' }) : null,
    ].filter(Boolean),
  ),
});
const s1 = shoppingList(w1, db);
const find = (list, name) => list.sections.flatMap((s) => s.items).find((i) => i.name === name);
eq(
  find(s1, 'Uova').qty,
  '11 uova (≈ 660 g)',
  'uova: «uovo» e «uova» si sommano come pezzi (con il peso fra parentesi)',
);
eq(find(s1, 'Pasta').qty, '560 g', 'grammi sommati sui sette giorni');
eq(find(s1, 'Latte').qty, '1,4 l', 'solo millilitri: si scrive in litri');
eq(
  find(s1, 'Verdure').qty,
  'a piacere · ≈ 1,4 kg',
  'righe «a piacere»: la nota e un ordine di grandezza dai grammi del piano',
);
eq(find(s1, 'Tè o infuso').qty, '', 'senza nessuna quantità: solo il nome');
eq(find(s1, 'Pane').qty, '460 g', 'pezzi e grammi insieme: vale il peso totale (7×60 + 40)');
ok(s1.count === 6, 'sei voci distinte');

// prodotti in confezione: solo il nome (frutta secca e creme, semi, olio, burro, miele, cacao, proteine in polvere)
const pk = (n) => {
  const f = byNameEarly(n);
  return L({ n, f: f && f.id, q: 20, u: 'g' });
};
const wp = mkWeek({
  m1: days7(() =>
    [
      'Burro di arachidi',
      'Mandorle',
      'Semi di chia',
      'Olio EVO',
      'Burro',
      'Miele',
      'Cacao amaro',
      'Proteine in polvere isolate',
      'Avocado',
      'Parmigiano Reggiano',
    ].map(pk),
  ),
});
const sp = shoppingList(wp, db);
eq(
  [
    'Burro di arachidi',
    'Mandorle',
    'Semi di chia',
    'Olio EVO',
    'Burro',
    'Miele',
    'Cacao amaro',
    'Proteine in polvere isolate',
  ].map((n) => find(sp, n).qty),
  ['', '', '', '', '', '', '', ''],
  'in confezione: niente «140 g di burro di arachidi», solo il nome',
);
ok(find(sp, 'Avocado').qty === '140 g', `l'avocado (fra i grassi) si compra a peso: ${find(sp, 'Avocado').qty}`);
ok(!find(sp, 'Parmigiano Reggiano') || find(sp, 'Parmigiano Reggiano').qty === '140 g', 'i formaggi restano a peso');
ok(!shoppingText(sp).includes('Burro di arachidi:'), 'testo da copiare: la voce in confezione senza quantità');
eq(
  [
    isPackaged(null, 'Crema di pistacchio'),
    isPackaged(null, 'Noci'),
    isPackaged(null, 'Nocciolata'),
    isPackaged(null, 'Pollo'),
  ],
  [true, true, true, false],
  'alimenti scritti a mano: riconosciuti dal nome',
);

// latte in grammi (come nel piano) → litri
const milk = byNameEarly('Latte intero');
const wm = mkWeek({ m1: days7(() => [L({ n: 'Latte intero', f: milk.id, q: 114.3, u: 'g' })]) });
eq(
  find(shoppingList(wm, db), 'Latte intero').qty,
  '800 ml',
  'latte contato in grammi: si compra a volume (1 g ≈ 1 ml)',
);

const wm2 = mkWeek({ m1: days7(() => [L({ n: 'Latte intero', f: milk.id, q: 250, u: 'g' })]) });
eq(find(shoppingList(wm2, db), 'Latte intero').qty, '1,75 l', 'più di un litro: litri con la virgola');

// giorni scelti
const mon = shoppingList(w1, db, { days: [0] });
eq(find(mon, 'Uova').qty, '2 uova (≈ 120 g)', 'un solo giorno: solo le sue quantità');
eq(find(mon, 'Pane').qty, '100 g', 'un solo giorno: pezzi e grammi dello stesso giorno');
eq(shoppingList(w1, db, { days: [] }).days, [0, 1, 2, 3, 4, 5, 6], 'nessun giorno indicato: tutta la settimana');
eq(shoppingList(w1, db, { days: [9, -1, 2, 2] }).days, [2], 'giorni non validi ignorati, doppioni tolti');
eq(shoppingList(w1, db, { days: [5, 1] }).days, [1, 5], 'giorni in ordine');

// pasto escluso
const w2 = mkWeek(
  {
    m1: days7(() => [L({ n: 'Pasta', q: 80, u: 'g' })]),
    m2: days7(() => [L({ n: 'Riso', q: 70, u: 'g' })]),
  },
  [
    { id: 'm1', title: 'Pranzo', on: true },
    { id: 'm2', title: 'Cena', on: false },
  ],
);
const s2 = shoppingList(w2, db);
ok(find(s2, 'Pasta') && !find(s2, 'Riso'), 'un pasto tolto dal piano settimanale non finisce nella spesa');

// unità di misura diverse per lo stesso nome → grammi
const w3 = mkWeek({
  m1: days7((d) => [
    d < 3 ? L({ n: 'Yogurt', q: 1, u: 'vasetto', pu: 125 }) : L({ n: 'Yogurt', q: 1, u: 'confezione', pu: 150 }),
  ]),
});
eq(
  find(shoppingList(w3, db), 'Yogurt').qty,
  '0,975 kg'.replace('0,975 kg', '975 g'),
  'pezzi di tipo diverso: peso totale, non una somma di mele e pere',
);

// righe senza nome o con spazi
const w4 = mkWeek({
  m1: days7(() => [L({ n: '   ', q: 10 }), L({ n: ' Mela  verde ', q: 100 }), L({ n: 'mela verde', q: 50 })]),
});
const s4 = shoppingList(w4, db);
ok(
  s4.count === 1 && find(s4, 'Mela verde').qty === '1,05 kg',
  'nomi uguali a meno di maiuscole e spazi si sommano; righe senza nome ignorate',
);

// ---------- reparti
const sec = (id) => sectionOf(db.byId.get(id), db.byId.get(id) && db.byId.get(id).name);
const byName = (n) => FOODS.find((f) => f.name === n);
const cases = [
  ['Olio EVO', 'fats'],
  ['Avocado', 'veg'],
  ['Burro', 'dairy'],
  ['Burro di arachidi', 'fats'],
  ['Tonno al naturale', 'fish'],
  ['Grana Padano o Parmigiano', 'dairy'],
  ['Uova', 'dairy'],
  ["Fiocchi d'avena", 'bread'],
  ['Tofu naturale', 'pulses'],
  ['Cacao amaro', 'pantry'],
  ['Maltodestrine', 'supp'],
  ['Banana', 'veg'],
  ['Yogurt greco 0%', 'dairy'],
  ['Latte intero', 'dairy'],
  ['Carote crude', 'veg'],
];
for (const [n, want] of cases) {
  const f = byName(n);
  ok(
    !!f && sectionOf(f, f.name) === want,
    `reparto di «${n}»: ${want}${f ? ` (ottenuto ${sectionOf(f, f.name)})` : ' (alimento non trovato)'}`,
  );
}
const ids = new Set(SECTIONS.map((s) => s.id));
ok(
  FOODS.every((f) => ids.has(sectionOf(f, f.name))),
  'ogni alimento del database ha un reparto valido',
);
const other = FOODS.filter((f) => sectionOf(f, f.name) === 'other').map((f) => f.name);
ok(other.length <= 12, `pochi alimenti finiscono in «Altro» (${other.length}): ${other.join('; ')}`);
ok(
  sectionOf(null, 'Cavolo nero') === 'veg' &&
    sectionOf(null, 'Branzino') === 'fish' &&
    sectionOf(null, 'Prosciutto crudo') === 'meat' &&
    sectionOf(null, 'Roba mai vista') === 'other',
  'alimenti scritti a mano: il reparto si riconosce dal nome, altrimenti «Altro»',
);

// ---------- su settimane vere, protocolli e varianti
let nWeeks = 0;
let allOk = true;
const fail = (m) => {
  allOk = false;
  ok(false, m);
};
for (const p of PROTOCOLS) {
  if (!p.plan.length) continue;
  for (const v of [null, 'sl', 'sg', 'rf', 'fm', 'ck']) {
    if (p.variant && v !== null) continue;
    const doc = docFromProtocol(p);
    if (v !== null) doc.variant = v;
    else if (p.variant) doc.variant = p.variant;
    const calc = calcDoc(db, doc);
    const w = generateWeek(doc, db, calc, { seed: 11 });
    const tag = `${p.id}/${doc.variant || '-'}`;
    nWeeks++;
    const list = shoppingList(w, db);
    const meals = w.meals.filter((m) => m.on && w.cells[m.id]);
    let tot = 0;
    const names = new Set();
    for (const m of meals)
      for (let d = 0; d < 7; d++)
        for (const l of w.cells[m.id][d].lines) {
          if (l.q != null) tot += lineGrams(l);
          if (String(l.n || '').trim()) names.add(norm(String(l.n).replace(/\s+/g, ' ').trim()));
        }
    const items = list.sections.flatMap((s) => s.items);
    if (
      !near(
        tot,
        items.reduce((s, i) => s + i.grams, 0),
        1e-6,
      )
    )
      fail(
        `${tag}: i grammi della spesa non coincidono con quelli del piano (${tot} contro ${items.reduce((s, i) => s + i.grams, 0)})`,
      );
    if (names.size !== items.length || ![...names].every((n) => items.some((i) => i.key === n)))
      fail(`${tag}: la lista non ha le stesse voci del piano`);
    if (items.some((i) => /undefined|NaN|null/.test(i.qty + i.name))) fail(`${tag}: testo con valori non validi`);
    const order = list.sections.map((s) => SECTIONS.findIndex((x) => x.id === s.id));
    if (order.some((x, i) => i && x <= order[i - 1])) fail(`${tag}: reparti fuori ordine`);
    // somma dei sette giorni presi uno a uno = tutta la settimana
    let sum7 = 0;
    let times7 = 0;
    for (let d = 0; d < 7; d++) {
      const dl = shoppingList(w, db, { days: [d] });
      sum7 += dl.totalGrams;
      times7 += dl.sections.flatMap((s) => s.items).reduce((s, i) => s + i.times, 0);
    }
    if (!near(sum7, list.totalGrams, 1e-6) || times7 !== items.reduce((s, i) => s + i.times, 0))
      fail(`${tag}: i sette giorni, presi uno a uno, non sommano alla settimana`);
    // un alimento che il piano usa in gruppo di scambio generico non deve comparire (le «righe generiche» sono sostituite da alimenti specifici)
    const txt = shoppingText(list, { patient: 'Rossi Mario' });
    if (!/^LISTA DELLA SPESA — Rossi Mario\nGiorni: tutta la settimana\n\n/.test(txt) || /undefined|NaN/.test(txt))
      fail(`${tag}: testo da copiare non valido`);
  }
}
ok(
  allOk && nWeeks > 15,
  `${nWeeks} settimane vere (tutti i protocolli e le varianti): grammi, voci, giorni e reparti coerenti`,
);

// testo
const t = shoppingText(s1, { patient: 'Rossi Mario' });
ok(
  t.split('\n')[0] === 'LISTA DELLA SPESA — Rossi Mario' &&
    t.includes('\n- Uova: 11 uova (≈ 660 g)') &&
    t.includes('\n- Tè o infuso') &&
    !t.includes('Tè o infuso:'),
  'testo da copiare: titolo, voci con quantità e voci senza',
);
ok(shoppingText(mon, {}).split('\n')[1] === 'Giorni: Lun', 'il testo dice per quali giorni vale');

if (bad) {
  console.log(`\n${bad} controlli falliti`);
  process.exit(1);
}
console.log('\nTutto ok');
