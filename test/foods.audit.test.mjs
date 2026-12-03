// Tabella alimenti di serie (data/foods.json) e protocolli: coerenza dei valori, etichette delle varianti («senza lattosio», «senza glutine»…),
// errori già corretti che non devono tornare, alimenti aggiunti, e aggiornamento di una tabella già salvata nel browser (src/foodsync.js).
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { foodConflicts, foodTags } from '../src/constraints.js';
import { displayName } from '../src/engine.js';
import { foodsRev, syncFoods, syncNote } from '../src/foodsync.js';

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
const food = (id) => FOODS.find((f) => f.id === id);
const sl = (id) => displayName(food(id), 'sl');
const sg = (id) => displayName(food(id), 'sg');
const none = { tags: [], choices: [], words: [] };
const KEYS = ['sl', 'sg', 'rf', 'fm', 'ck'];

// ---------------------------------------------------------------- integrità
ok(new Set(FOODS.map((f) => f.id)).size === FOODS.length, 'id degli alimenti tutti diversi');
ok(
  new Set(FOODS.map((f) => f.name.toLowerCase())).size === FOODS.length,
  'nomi degli alimenti tutti diversi (senza distinguere maiuscole)',
);
const badEnergy = FOODS.filter(
  (f) => Math.abs(f.per100.kcal - (4 * f.per100.pro + 9 * f.per100.fat + 4 * f.per100.cho)) > 1.5,
);
eq(
  badEnergy.map((f) => f.name),
  [],
  'kcal = 4·proteine + 9·grassi + 4·carboidrati per ogni alimento',
);
const badLab = FOODS.filter((f) =>
  Object.entries(f.labels || {}).some(([k, v]) => !KEYS.includes(k) || !(v === null || typeof v === 'string')),
);
eq(
  badLab.map((f) => f.name),
  [],
  'le etichette sono solo sl/sg/rf/fm/ck, testo o «non previsto»',
);
const rev = foodsRev(FOODS);
ok(
  rev >= 3 && FOODS.every((f) => (!f.since || f.since <= rev) && (!f.rev || f.rev <= rev)),
  `revisione della tabella: ${rev}`,
);
ok(
  FOODS.filter((f) => f.was).every((f) => f.rev && Object.keys(f.was).every((k) => KEYS.includes(k))),
  'ogni alimento con «was» ha la revisione e solo varianti valide',
);
const P100 = ['pro', 'fat', 'cho', 'fib', 'chol', 'kcal'];
ok(
  FOODS.filter((f) => f.was100).every((f) => f.rev && P100.every((k) => k in f.was100)),
  'ogni alimento con «was100» ha la revisione e tutti i valori di prima',
);
// carboidrati disponibili (senza la fibra): la somma non supera 100 g (fino a 103 per i valori CREA, che contano l'amido come glucosio)
const over = FOODS.filter((f) => f.per100.pro + f.per100.fat + f.per100.cho + f.per100.fib > 103);
eq(
  over.map((f) => f.name),
  [],
  'proteine + grassi + carboidrati + fibra ≤ 100 g (carboidrati senza la fibra)',
);
ok(
  FOODS.every((f) =>
    ['pro', 'fat', 'cho', 'fib', 'kcal'].every((k) => typeof f.per100[k] === 'number' && f.per100[k] >= 0),
  ),
  'valori per 100 g tutti numerici e non negativi',
);
// i protocolli usano solo alimenti che esistono
const ids = new Set(FOODS.map((f) => f.id));
const dangling = [];
const dups = [];
const walk = (x, pid, path) => {
  if (Array.isArray(x)) return x.forEach((v) => walk(v, pid, path));
  if (!x || typeof x !== 'object') return;
  if (x.type === 'foods' && Array.isArray(x.rows)) {
    const seen = new Set();
    for (const r of x.rows) {
      if (r.foodId && !ids.has(r.foodId)) dangling.push(`${pid}: ${r.foodId}`);
      const k = JSON.stringify([r.foodId, r.qty, r.unit, r.label]);
      if (r.foodId && seen.has(k)) dups.push(`${pid} › ${path.join(' › ')} › ${r.foodId} ${r.qty}`);
      seen.add(k);
    }
  }
  for (const v of Object.values(x)) walk(v, pid, x.title ? [...path, x.title] : path);
};
PROTOCOLS.forEach((p) => walk(p, p.id, []));
eq(dangling, [], 'ogni riga dei protocolli rimanda a un alimento esistente');
eq(dups, [], "nessuna riga ripetuta identica nello stesso elenco (era doppia «Fiocchi d'avena 20 g» in med-1300)");
const med = PROTOCOLS.find((p) => p.id === 'med-1300');
let colLatte = null;
(function find(x) {
  if (Array.isArray(x)) return x.forEach(find);
  if (x && typeof x === 'object') {
    if (x.title === 'Colazione con latte' && Array.isArray(x.children)) colLatte = x;
    Object.values(x).forEach(find);
  }
})(med);
eq(
  colLatte && colLatte.children[0].rows.map((r) => [r.foodId, r.qty]),
  [
    ['f-latte-scremato', 200],
    ['f-fiocchi-d-avena', 20],
    ['f-frutta-secca-o-crema-di-frutta-secca-100-e', 10],
  ],
  "med-1300 · Colazione con latte: latte, 20 g di fiocchi d'avena (una volta sola), frutta secca",
);

// ---------------------------------------------------------------- senza lattosio
// Con la variante «senza lattosio» nessun alimento che contiene latte resta senza una versione dedicata (o «non previsto»)
const slWarn = FOODS.map((f) => [f.name, foodConflicts(f, none, 'sl').filter((c) => c.tag === 'sl')]).filter(
  ([, c]) => c.length,
);
eq(
  slWarn.map(([n]) => n),
  [],
  'senza lattosio: ogni alimento con lattosio ha una versione senza lattosio o è «non previsto»',
);
for (const id of [
  'f-mozzarella',
  'f-mozzarella-light',
  'f-mozzarella-proteica',
  'f-mozzarella-di-bufala',
  'f-burrata',
  'f-crescenza-stracchino',
  'f-caciotta-fresca',
  'f-ricotta-proteica',
  'f-stracchino-proteico',
  'f-kefir',
  'f-philadelphia-proteica',
  'f-yogurt-proteico-milbona-200g',
  'f-quark-proteico-alla-frutta-lidl',
]) {
  const d = sl(id);
  ok(!d.unavailable && /senza lattosio/i.test(d.name), `senza lattosio: «${food(id).name}» → «${d.name}»`);
}
eq(sl('f-mozzarella-proteica').name, 'Mozzarella proteica senza lattosio', 'mozzarella proteica senza lattosio');
eq(sl('f-ricotta-proteica').name, 'Ricotta proteica senza lattosio', 'ricotta proteica senza lattosio');
for (const id of [
  'f-proteine-in-polvere-concentrate',
  'f-proteine-in-polvere-isolate',
  'f-proteine-in-polvere-idrolizzate',
]) {
  const d = sl(id);
  ok(
    !d.unavailable && /senza lattosio/i.test(d.name),
    `proteine in polvere: «${food(id).name}» è segnalata senza lattosio → «${d.name}»`,
  );
}
ok(
  /verificare etichetta/.test(sl('f-proteine-in-polvere-concentrate').name),
  "la concentrata chiede di verificare l'etichetta (contiene più lattosio)",
);
// restano «non previsti» perché non esiste (o non è comune) una versione senza lattosio
for (const id of ['f-pecorino-fresco', 'f-feta', 'f-skyr', 'f-danacol-alla-frutta'])
  ok(sl(id).unavailable, `senza lattosio: «${food(id).name}» non previsto`);
// i formaggi stagionati restano com'erano (sono senza lattosio da soli)
eq(
  foodConflicts(food('f-grana-padano-o-parmigiano'), none, 'sl'),
  [],
  'il grana non ha avvisi con la dieta senza lattosio',
);

// ---------------------------------------------------------------- senza glutine
const sgHard = FOODS.map((f) => [f.name, foodConflicts(f, none, 'sg').filter((c) => c.level === 'hard')]).filter(
  ([, c]) => c.length,
);
eq(
  sgHard.map(([n]) => n),
  [],
  'senza glutine: ogni alimento con glutine ha una versione senza glutine o è «non previsto»',
);
for (const id of [
  'f-biscotti',
  'f-tortillas',
  'f-wasa',
  'f-friselle',
  'f-brioches-da-250kcal',
  'f-panko',
  'f-crostini-di-pane-stefy',
  'f-muesli',
  'f-fiocchi-d-avena',
  'f-muesli-classico',
  'f-muesli-con-frutta-secca',
  'f-muesli-con-frutta-essiccata',
])
  ok(/senza glutine/i.test(sg(id).name), `senza glutine: «${food(id).name}» → «${sg(id).name}»`);
ok(sg('f-weetabix').unavailable, 'Weetabix (frumento integrale): senza glutine non previsto');
// etichette nella variante giusta
const crossed = FOODS.flatMap((f) => [
  ...(typeof (f.labels || {}).sg === 'string' && /senza lattosio/i.test(f.labels.sg)
    ? [`${f.name}: sg dice «senza lattosio»`]
    : []),
  ...(typeof (f.labels || {}).sl === 'string' && /senza glutine/i.test(f.labels.sl)
    ? [`${f.name}: sl dice «senza glutine»`]
    : []),
]);
eq(crossed, [], 'nessuna etichetta «senza glutine» nella variante senza lattosio, né il contrario');

// ---------------------------------------------------------------- errori corretti
eq(
  ['sl', 'sg', 'fm', 'ck'].map((k) => displayName(food('f-albume-1-uovo'), k).name),
  Array(4).fill('Albume + 1 uovo'),
  '«Albume + 1 uovo» non si trasforma più in «Albume + 2 uova»',
);
eq(
  displayName(food('f-albume-1-uovo'), 'rf').name,
  'Albume + 1 uovo (non fritto)',
  '«Albume + 1 uovo» con il reflusso: non fritto',
);
eq(displayName(food('f-albume-2-uova'), 'sl').name, 'Albume + 2 uova', "«Albume + 2 uova» resta com'era");
eq(
  [sg('f-mozzarella').name, displayName(food('f-mozzarella'), 'ck').name],
  ['Mozzarella', 'Mozzarella'],
  'la mozzarella con glutine/chetogenica non diventa «light»',
);
for (const id of ['f-pasta-fresca', 'f-pasta-all-uovo-secca', 'f-pasta-all-uovo-fresca'])
  eq(sl(id).name, food(id).name, `«${food(id).name}» senza lattosio resta pasta (non un elenco di cereali)`);

// ---------------------------------------------------------------- alimenti nuovi
const NEW = {
  'f-muesli-classico': 'Muesli classico',
  'f-muesli-con-frutta-secca': 'Muesli con frutta secca',
  'f-muesli-con-frutta-essiccata': 'Muesli con frutta essiccata',
  'f-marmellata-senza-zuccheri-aggiunti': 'Marmellata senza zuccheri aggiunti',
};
for (const [id, name] of Object.entries(NEW))
  ok(food(id) && food(id).name === name && food(id).since === 2, `nuovo alimento (revisione 2): ${name}`);
eq(
  food('f-marmellata-senza-zuccheri-aggiunti').units.map((u) => [u.name, u.grams]),
  [['cucchiaio', 10]],
  'marmellata senza zuccheri aggiunti: 1 cucchiaio = 10 g (come la legenda)',
);
ok(
  food('f-marmellata-senza-zuccheri-aggiunti').per100.kcal < food('f-marmellata').per100.kcal / 3,
  'marmellata senza zuccheri aggiunti: molte meno kcal di quella normale',
);
ok(
  ['f-muesli-classico', 'f-muesli-con-frutta-secca', 'f-muesli-con-frutta-essiccata'].every(
    (id) =>
      food(id).cat === 'Cereali da colazione e sostituti del pane' &&
      food(id).labels.fm === null &&
      food(id).labels.ck === null,
  ),
  'muesli: non previsti con FODMAP e chetogenica',
);
// con un'allergia alla frutta a guscio il muesli con frutta secca è segnalato, e con la celiachia tutti i muesli
ok(
  foodConflicts(food('f-muesli-con-frutta-secca'), { ...none, tags: ['guscio'] }, '').some((c) => c.level === 'hard'),
  'muesli con frutta secca: segnalato con allergia alla frutta a guscio',
);
ok(
  foodConflicts(food('f-muesli-con-frutta-essiccata'), { ...none, tags: ['solfiti'] }, '').length > 0,
  'muesli con frutta essiccata: segnalato con allergia ai solfiti',
);

// ---------------------------------------------------------------- aggiornamento di una tabella salvata
// tabella «vecchia»: quella di serie senza gli alimenti nuovi e con le etichette e i valori di prima
const asBefore = (f) => {
  const g = JSON.parse(JSON.stringify(f));
  for (const [k, v] of Object.entries(g.was || {})) {
    if (v === false) delete g.labels[k];
    else g.labels[k] = v;
  }
  if (g.was100) g.per100 = g.was100;
  delete g.was;
  delete g.was100;
  delete g.rev;
  return g;
};
const NSINCE = FOODS.filter((f) => f.since).length;
const NREV = FOODS.filter((f) => f.rev).length;
const oldDb = FOODS.filter((f) => !f.since).map(asBefore);
ok(oldDb.length === FOODS.length - NSINCE, 'tabella vecchia: senza gli alimenti nuovi');
const mine = JSON.parse(JSON.stringify(oldDb));
const r1 = syncFoods(mine, FOODS, undefined);
ok(r1.foods !== mine && r1.rev === rev, 'una tabella senza revisione si aggiorna');
eq([r1.added, r1.fixed], [NSINCE, NREV], `aggiunti ${NSINCE} alimenti e corretti ${NREV}`);
eq(r1.foods.length, FOODS.length, "alimenti dopo l'aggiornamento = tabella di serie");
const noExtra = (f) => {
  const { since, rev: r, was, was100, ...rest } = f;
  return rest;
};
const byId = (list) => Object.fromEntries(list.map((f) => [f.id, JSON.stringify(noExtra(f))]));
const got = byId(r1.foods);
const want = byId(FOODS);
eq(
  Object.keys(want).filter((id) => got[id] !== want[id]),
  [],
  "ogni alimento dopo l'aggiornamento è identico a quello di serie (nuovi compresi)",
);
ok(
  r1.foods.every((f) => !('since' in f) && !('rev' in f) && !('was' in f) && !('was100' in f)),
  'la tabella salvata non porta i campi di servizio',
);
ok(
  mine.every((f, i) => f === oldDb[i] || JSON.stringify(f) === JSON.stringify(oldDb[i])),
  'la tabella di partenza non viene modificata',
);
ok(
  JSON.stringify(r1.foods.map((f) => f.id).slice(0, 5)) === JSON.stringify(FOODS.map((f) => f.id).slice(0, 5)),
  "l'ordine di partenza resta",
);
const iMuesli = r1.foods.findIndex((f) => f.id === 'f-muesli-classico');
eq(r1.foods[iMuesli - 1].id, 'f-riso-soffiato', 'i muesli nuovi stanno dopo «Riso soffiato»');
eq(
  syncNote(r1),
  `Tabella alimenti aggiornata: ${NSINCE} alimenti nuovi, ${NREV} alimenti corretti (valori o etichette)`,
  "avviso all'utente",
);
// seconda volta: niente da fare
const r2 = syncFoods(r1.foods, FOODS, r1.rev);
ok(
  r2.foods === r1.foods && r2.added === 0 && r2.fixed === 0 && syncNote(r2) === '',
  'già aggiornata: nessuna modifica',
);
// ciò che l'utente ha fatto non si tocca
const custom = JSON.parse(JSON.stringify(oldDb)).filter((f) => f.id !== 'f-burrata' && f.id !== 'f-skyr'); // ha cancellato due alimenti
custom.find((f) => f.id === 'f-mozzarella').labels.sl = 'Mozzarella senza lattosio (Granarolo)'; // etichetta già scritta a mano
custom.find((f) => f.id === 'f-ricotta-proteica').labels.sl = null; // «non previsto» scelto da lui
custom.push({
  id: 'mio-muesli',
  name: 'muesli classico',
  cat: 'Aggiunte personali',
  per100: { pro: 9, fat: 5, cho: 60, fib: 7, chol: 0, kcal: 301 },
  labels: {},
  units: [],
}); // ha già un alimento con lo stesso nome
const r3 = syncFoods(custom, FOODS, 1);
eq(
  r3.foods.find((f) => f.id === 'f-mozzarella').labels.sl,
  'Mozzarella senza lattosio (Granarolo)',
  "un'etichetta già modificata a mano resta com'è",
);
eq(
  r3.foods.find((f) => f.id === 'f-ricotta-proteica').labels.sl,
  null,
  "la scelta «non previsto» dell'utente non viene sovrascritta",
);
ok(!r3.foods.some((f) => f.id === 'f-burrata' || f.id === 'f-skyr'), "gli alimenti cancellati dall'utente non tornano");
eq(
  r3.foods.filter((f) => f.name.toLowerCase() === 'muesli classico').length,
  1,
  'un alimento con lo stesso nome già presente non si duplica',
);
eq(
  r3.foods.find((f) => f.id === 'f-mozzarella').labels.sg,
  'Mozzarella',
  'le altre etichette della mozzarella sono state corrette',
);
// revisione non valida = tabella molto vecchia
for (const seen of [null, 0, 'x', -3])
  ok(
    syncFoods(JSON.parse(JSON.stringify(oldDb)), FOODS, seen).added === NSINCE,
    `revisione «${seen}» trattata come la prima`,
  );
// casi limite
ok(
  syncFoods([], FOODS, 1).foods.length === 0 && syncFoods(null, FOODS, 1).foods === null,
  'tabella vuota o assente: nulla da fare',
);
eq(syncFoods(oldDb, [], 1).added, 0, 'senza tabella di serie: nulla da fare');
ok(
  syncFoods(oldDb, FOODS, rev + 5).foods === oldDb,
  'una revisione più alta di quella di serie (copia di una versione futura) non si tocca',
);

// ---------------------------------------------------------------- revisione 3
// carboidrati scritti come «totali» (fibra compresa): ora sono quelli disponibili
eq(
  ['f-semi-di-chia', 'f-semi-di-lino-tritati', 'f-tahina', 'f-semi-di-girasole', 'f-edamame-peso-a-cotto'].map(
    (id) => food(id).per100.cho,
  ),
  [7.7, 1.6, 11.9, 11.4, 3.7],
  'chia, lino, tahina, girasole, edamame: carboidrati senza la fibra',
);
eq(
  [food('f-semi-di-chia').per100.kcal, food('f-semi-di-chia').was100.cho],
  [373.1, 42.1],
  'chia: kcal ricalcolate (prima 42,1 g di carboidrati, fibra compresa)',
);
ok(
  food('f-semi-di-zucca').per100.pro > 30,
  'semi di zucca: proteine come nelle banche dati di riferimento (oltre 30 g)',
);
// tabella alla revisione 2: riceve solo le novità della 3
const db2 = FOODS.filter((f) => !f.since || f.since <= 2).map((f) => (f.rev === 3 ? asBefore(f) : noExtra(f)));
const r4 = syncFoods(JSON.parse(JSON.stringify(db2)), FOODS, 2);
eq(
  [r4.added, r4.fixed],
  [FOODS.filter((f) => f.since === 3).length, FOODS.filter((f) => f.rev === 3).length],
  'tabella alla revisione 2: arrivano solo gli alimenti nuovi e le correzioni della 3',
);
eq(
  r4.foods.find((f) => f.id === 'f-semi-di-chia').per100,
  food('f-semi-di-chia').per100,
  'i valori corretti arrivano nella tabella salvata',
);
// valori cambiati a mano dall'utente: restano i suoi
const db3 = JSON.parse(JSON.stringify(db2));
db3.find((f) => f.id === 'f-semi-di-chia').per100.pro = 18; // ha messo i valori della sua confezione
db3.find((f) => f.id === 'f-tahina').per100.cho = '21'; // lo stesso valore di prima, scritto come testo: conta come non toccato
const r5 = syncFoods(db3, FOODS, 2);
eq(
  r5.foods.find((f) => f.id === 'f-semi-di-chia').per100.cho,
  42.1,
  'valori della chia modificati a mano: non si toccano',
);
eq(r5.foods.find((f) => f.id === 'f-tahina').per100.cho, 11.9, 'tahina con i valori di prima: corretta');
eq(
  syncNote({ added: 0, fixed: 1 }),
  'Tabella alimenti aggiornata: 1 alimento corretto (valori o etichette)',
  'avviso al singolare',
);
// alimenti nuovi della revisione 3: fonte, categoria nota, nessun doppione
const N3 = FOODS.filter((f) => f.since === 3);
ok(N3.length >= 150, `alimenti nuovi della revisione 3: ${N3.length}`);
ok(
  N3.every((f) => typeof f.src === 'string' && /Banca dati svizzera|USDA/.test(f.src)),
  'ogni alimento nuovo indica la fonte dei valori',
);
const CATS = new Set(
  FOODS.filter((f) => !f.since)
    .map((f) => f.cat)
    .concat(['Salse e condimenti', 'Dolci e snack']),
);
ok(
  N3.every((f) => CATS.has(f.cat)),
  'gli alimenti nuovi stanno nelle categorie della tabella (più «Salse e condimenti» e «Dolci e snack»)',
);
ok(
  N3.every((f) => (f.units || []).every((u) => u.name && u.plural && u.grams > 0)),
  'misure casalinghe complete',
);
// etichette: chetogenica, FODMAP, reflusso
for (const id of [
  'f-banana',
  'f-castagne',
  'f-wasa',
  'f-friselle',
  'f-tortillas',
  'f-weetabix',
  'f-muesli',
  'f-mela',
  'f-pasta-integrale-peso-a-crudo',
  'f-ceci-secchi-peso-a-crudo',
  'f-panettone',
])
  ok(displayName(food(id), 'ck').unavailable, `chetogenica: «${food(id).name}» non previsto`);
for (const id of [
  'f-mela',
  'f-pera',
  'f-cavolfiore',
  'f-cipolla',
  'f-aglio',
  'f-asparagi',
  'f-funghi-champignon',
  'f-tofu-silken-morbido',
  'f-weetabix',
  'f-anacardi',
  'f-latte-di-capra',
  'f-sciroppo-d-agave',
])
  ok(displayName(food(id), 'fm').unavailable, `FODMAP: «${food(id).name}» non previsto`);
eq(
  ['f-burrata', 'f-ricotta-proteica', 'f-panna-da-cucina', 'f-mascarpone'].map(
    (id) => displayName(food(id), 'fm').name,
  ),
  [
    'Burrata senza lattosio',
    'Ricotta proteica senza lattosio',
    'Panna da cucina senza lattosio',
    'Mascarpone senza lattosio',
  ],
  'FODMAP: i latticini freschi nella versione senza lattosio',
);
for (const id of [
  'f-prosciutto-crudo',
  'f-salmone-fresco',
  'f-pomodori-da-insalata',
  'f-arancia',
  'f-cipolla',
  'f-salame',
  'f-cioccolato-al-latte',
])
  ok(displayName(food(id), 'rf').unavailable, `reflusso: «${food(id).name}» non previsto`);
eq(
  displayName(food('f-pane-integrale'), 'rf').name,
  'Pane bianco (ben cotto)',
  'reflusso: pane integrale → pane bianco ben cotto',
);
eq(
  displayName(food('f-salsa-di-soia'), 'sg').name,
  'Salsa di soia senza glutine (tamari)',
  'senza glutine: salsa di soia → tamari',
);
// allergie e scelte riconosciute dal nome degli alimenti nuovi
const tags = (id) => foodTags(food(id));
const has = (id, level, t) => tags(id)[level].has(t);
ok(
  has('f-salsa-di-soia', 'hard', 'glutine') && has('f-salsa-di-soia', 'hard', 'soia'),
  'salsa di soia: glutine e soia',
);
ok(
  has('f-bastoncini-di-pesce', 'hard', 'glutine') && has('f-bastoncini-di-pesce', 'hard', 'pesce'),
  'bastoncini di pesce: glutine e pesce',
);
ok(
  ['f-gelato-alla-crema', 'f-mascarpone', 'f-budino-al-cioccolato', 'f-emmental', 'f-latte-di-capra'].every((id) =>
    has(id, 'hard', 'latte'),
  ),
  'gelato, mascarpone, budino, emmental, latte di capra: latte',
);
ok(
  [
    'f-wurstel',
    'f-salsiccia-di-maiale-cruda',
    'f-coppa-capocollo',
    'f-ragu-alla-bolognese',
    'f-cosciotto-d-agnello-crudo',
    'f-coniglio-crudo',
  ].every((id) => has(id, 'hard', 'carne')),
  'würstel, salsiccia, coppa, ragù, agnello, coniglio: carne',
);
ok(
  has('f-wurstel', 'hard', 'maiale') && has('f-salsiccia-di-maiale-cruda', 'hard', 'maiale'),
  'würstel e salsiccia: maiale',
);
ok(
  ['f-sogliola', 'f-platessa', 'f-pesce-persico', 'f-lavarello-coregone', 'f-surimi'].every((id) =>
    has(id, 'hard', 'pesce'),
  ),
  'sogliola, platessa, persico, lavarello, surimi: pesce',
);
ok(
  ['f-polpo', 'f-seppie', 'f-vongole-sgusciate', 'f-cozze-sgusciate', 'f-calamari'].every((id) =>
    has(id, 'hard', 'molluschi'),
  ),
  'polpo, seppie, vongole, cozze, calamari: molluschi',
);
ok(
  [
    'f-anacardi',
    'f-noci-pecan',
    'f-noci-macadamia',
    'f-noci-del-brasile',
    'f-crema-spalmabile-alle-nocciole-e-cacao',
  ].every((id) => has(id, 'hard', 'guscio')),
  'frutta a guscio riconosciuta',
);
ok(
  ['f-albicocche-secche', 'f-prugne-secche', 'f-uvetta', 'f-aceto-balsamico'].every((id) => has(id, 'soft', 'solfiti')),
  'frutta secca essiccata e aceto: possibili solfiti',
);
ok(
  has('f-semi-di-sesamo', 'hard', 'sesamo') &&
    has('f-senape', 'hard', 'senape') &&
    has('f-lupini-in-salamoia-sgocciolati', 'hard', 'lupini') &&
    has('f-sedano-rapa', 'hard', 'sedano'),
  'sesamo, senape, lupini, sedano rapa',
);
ok(
  !has('f-farina-di-mais-per-polenta-peso-a-crudo', 'hard', 'glutine') &&
    !has('f-gallette-di-riso', 'hard', 'glutine') &&
    !has('f-riso-integrale-peso-a-crudo', 'hard', 'glutine'),
  'farina di mais, gallette e riso integrale: senza glutine',
);
eq(foodConflicts(food('f-emmental'), none, 'sl'), [], 'emmental (stagionato) senza avvisi nella dieta senza lattosio');

// decisioni di Alessio del 3/12
ok(
  [
    'f-fiocchi-d-avena-o-altri-cereali-con-10-di-',
    'f-fiocchi-d-avena',
    'f-fette-biscottate',
    'f-gallette-crackers-grissini-fette-biscottat',
    'f-gallette-o-fette-biscottate',
  ].every((id) => food(id).labels.ck === null && food(id).rev === 4 && 'ck' in food(id).was),
  'chetogenica: avena, fette biscottate e gallette non previste (arriva anche nelle tabelle salvate)',
);
ok(
  food('f-farina-di-mandorle').per100.cho === 10 && food('f-farina-di-mandorle').per100.kcal === 574,
  'farina di mandorle: 10 g di carboidrati netti',
);
ok(
  food('f-avocado').per100.fat === 14.2 &&
    /svizzera/.test(food('f-avocado').src) &&
    food('f-avocado').was100.fat === 23,
  'avocado dalla banca dati svizzera',
);
{
  const old = FOODS.map((f) => (f.id === 'f-avocado' ? { ...f, per100: { ...f.was100 } } : f));
  const r = syncFoods(old, FOODS, 3);
  ok(
    r.foods.find((f) => f.id === 'f-avocado').per100.fat === 14.2,
    'la correzione dell’avocado arriva nelle tabelle salvate',
  );
}

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto a posto');
process.exit(bad ? 1 : 0);
