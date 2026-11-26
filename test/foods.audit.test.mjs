// Tabella alimenti di serie (data/foods.json) e protocolli: coerenza dei valori, etichette delle varianti («senza lattosio», «senza glutine»…),
// errori già corretti che non devono tornare, alimenti aggiunti, e aggiornamento di una tabella già salvata nel browser (src/foodsync.js).
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { foodConflicts } from '../src/constraints.js';
import { displayName } from '../src/engine.js';
import { foodsRev, syncFoods, syncNote } from '../src/foodsync.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` — ottenuto ${JSON.stringify(a)}, atteso ${JSON.stringify(b)}`}`);
const food = (id) => FOODS.find((f) => f.id === id);
const sl = (id) => displayName(food(id), 'sl');
const sg = (id) => displayName(food(id), 'sg');
const none = { tags: [], choices: [], words: [] };
const KEYS = ['sl', 'sg', 'rf', 'fm', 'ck'];

// ---------------------------------------------------------------- integrità
ok(new Set(FOODS.map((f) => f.id)).size === FOODS.length, 'id degli alimenti tutti diversi');
ok(new Set(FOODS.map((f) => f.name.toLowerCase())).size === FOODS.length, 'nomi degli alimenti tutti diversi (senza distinguere maiuscole)');
const badEnergy = FOODS.filter((f) => Math.abs(f.per100.kcal - (4 * f.per100.pro + 9 * f.per100.fat + 4 * f.per100.cho)) > 1.5);
eq(badEnergy.map((f) => f.name), [], 'kcal = 4·proteine + 9·grassi + 4·carboidrati per ogni alimento');
const badLab = FOODS.filter((f) => Object.entries(f.labels || {}).some(([k, v]) => !KEYS.includes(k) || !(v === null || typeof v === 'string')));
eq(badLab.map((f) => f.name), [], 'le etichette sono solo sl/sg/rf/fm/ck, testo o «non previsto»');
const rev = foodsRev(FOODS);
ok(rev >= 2 && FOODS.every((f) => (!f.since || f.since <= rev) && (!f.rev || f.rev <= rev)), `revisione della tabella: ${rev}`);
ok(FOODS.filter((f) => f.was).every((f) => f.rev && Object.keys(f.was).every((k) => KEYS.includes(k))), 'ogni alimento con «was» ha la revisione e solo varianti valide');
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
eq(dups, [], 'nessuna riga ripetuta identica nello stesso elenco (era doppia «Fiocchi d\'avena 20 g» in med-1300)');
const med = PROTOCOLS.find((p) => p.id === 'med-1300');
let colLatte = null;
(function find(x) {
  if (Array.isArray(x)) return x.forEach(find);
  if (x && typeof x === 'object') {
    if (x.title === 'Colazione con latte' && Array.isArray(x.children)) colLatte = x;
    Object.values(x).forEach(find);
  }
})(med);
eq(colLatte && colLatte.children[0].rows.map((r) => [r.foodId, r.qty]), [['f-latte-scremato', 200], ['f-fiocchi-d-avena', 20], ['f-frutta-secca-o-crema-di-frutta-secca-100-e', 10]], 'med-1300 · Colazione con latte: latte, 20 g di fiocchi d\'avena (una volta sola), frutta secca');

// ---------------------------------------------------------------- senza lattosio
// Con la variante «senza lattosio» nessun alimento che contiene latte resta senza una versione dedicata (o «non previsto»)
const slWarn = FOODS.map((f) => [f.name, foodConflicts(f, none, 'sl').filter((c) => c.tag === 'sl')]).filter(([, c]) => c.length);
eq(slWarn.map(([n]) => n), [], 'senza lattosio: ogni alimento con lattosio ha una versione senza lattosio o è «non previsto»');
for (const id of ['f-mozzarella', 'f-mozzarella-light', 'f-mozzarella-proteica', 'f-mozzarella-di-bufala', 'f-burrata', 'f-crescenza-stracchino', 'f-caciotta-fresca', 'f-ricotta-proteica', 'f-stracchino-proteico', 'f-kefir', 'f-philadelphia-proteica', 'f-yogurt-proteico-milbona-200g', 'f-quark-proteico-alla-frutta-lidl']) {
  const d = sl(id);
  ok(!d.unavailable && /senza lattosio/i.test(d.name), `senza lattosio: «${food(id).name}» → «${d.name}»`);
}
eq(sl('f-mozzarella-proteica').name, 'Mozzarella proteica senza lattosio', 'mozzarella proteica senza lattosio');
eq(sl('f-ricotta-proteica').name, 'Ricotta proteica senza lattosio', 'ricotta proteica senza lattosio');
for (const id of ['f-proteine-in-polvere-concentrate', 'f-proteine-in-polvere-isolate', 'f-proteine-in-polvere-idrolizzate']) {
  const d = sl(id);
  ok(!d.unavailable && /senza lattosio/i.test(d.name), `proteine in polvere: «${food(id).name}» è segnalata senza lattosio → «${d.name}»`);
}
ok(/verificare etichetta/.test(sl('f-proteine-in-polvere-concentrate').name), 'la concentrata chiede di verificare l\'etichetta (contiene più lattosio)');
// restano «non previsti» perché non esiste (o non è comune) una versione senza lattosio
for (const id of ['f-pecorino-fresco', 'f-feta', 'f-skyr', 'f-danacol-alla-frutta']) ok(sl(id).unavailable, `senza lattosio: «${food(id).name}» non previsto`);
// i formaggi stagionati restano com'erano (sono senza lattosio da soli)
eq(foodConflicts(food('f-grana-padano-o-parmigiano'), none, 'sl'), [], 'il grana non ha avvisi con la dieta senza lattosio');

// ---------------------------------------------------------------- senza glutine
const sgHard = FOODS.map((f) => [f.name, foodConflicts(f, none, 'sg').filter((c) => c.level === 'hard')]).filter(([, c]) => c.length);
eq(sgHard.map(([n]) => n), [], 'senza glutine: ogni alimento con glutine ha una versione senza glutine o è «non previsto»');
for (const id of ['f-biscotti', 'f-tortillas', 'f-wasa', 'f-friselle', 'f-brioches-da-250kcal', 'f-panko', 'f-crostini-di-pane-stefy', 'f-muesli', 'f-fiocchi-d-avena', 'f-muesli-classico', 'f-muesli-con-frutta-secca', 'f-muesli-con-frutta-essiccata'])
  ok(/senza glutine/i.test(sg(id).name), `senza glutine: «${food(id).name}» → «${sg(id).name}»`);
ok(sg('f-weetabix').unavailable, 'Weetabix (frumento integrale): senza glutine non previsto');
// etichette nella variante giusta
const crossed = FOODS.flatMap((f) => [
  ...(typeof (f.labels || {}).sg === 'string' && /senza lattosio/i.test(f.labels.sg) ? [`${f.name}: sg dice «senza lattosio»`] : []),
  ...(typeof (f.labels || {}).sl === 'string' && /senza glutine/i.test(f.labels.sl) ? [`${f.name}: sl dice «senza glutine»`] : []),
]);
eq(crossed, [], 'nessuna etichetta «senza glutine» nella variante senza lattosio, né il contrario');

// ---------------------------------------------------------------- errori corretti
eq(['sl', 'sg', 'fm', 'ck'].map((k) => displayName(food('f-albume-1-uovo'), k).name), Array(4).fill('Albume + 1 uovo'), '«Albume + 1 uovo» non si trasforma più in «Albume + 2 uova»');
eq(displayName(food('f-albume-1-uovo'), 'rf').name, 'Albume + 1 uovo (non fritto)', '«Albume + 1 uovo» con il reflusso: non fritto');
eq(displayName(food('f-albume-2-uova'), 'sl').name, 'Albume + 2 uova', '«Albume + 2 uova» resta com\'era');
eq([sg('f-mozzarella').name, displayName(food('f-mozzarella'), 'ck').name], ['Mozzarella', 'Mozzarella'], 'la mozzarella con glutine/chetogenica non diventa «light»');
for (const id of ['f-pasta-fresca', 'f-pasta-all-uovo-secca', 'f-pasta-all-uovo-fresca'])
  eq(sl(id).name, food(id).name, `«${food(id).name}» senza lattosio resta pasta (non un elenco di cereali)`);

// ---------------------------------------------------------------- alimenti nuovi
const NEW = {
  'f-muesli-classico': 'Muesli classico',
  'f-muesli-con-frutta-secca': 'Muesli con frutta secca',
  'f-muesli-con-frutta-essiccata': 'Muesli con frutta essiccata',
  'f-marmellata-senza-zuccheri-aggiunti': 'Marmellata senza zuccheri aggiunti',
};
for (const [id, name] of Object.entries(NEW)) ok(food(id) && food(id).name === name && food(id).since === rev, `nuovo alimento: ${name}`);
eq(food('f-marmellata-senza-zuccheri-aggiunti').units.map((u) => [u.name, u.grams]), [['cucchiaio', 10]], 'marmellata senza zuccheri aggiunti: 1 cucchiaio = 10 g (come la legenda)');
ok(food('f-marmellata-senza-zuccheri-aggiunti').per100.kcal < food('f-marmellata').per100.kcal / 3, 'marmellata senza zuccheri aggiunti: molte meno kcal di quella normale');
ok(['f-muesli-classico', 'f-muesli-con-frutta-secca', 'f-muesli-con-frutta-essiccata'].every((id) => food(id).cat === 'Cereali da colazione e sostituti del pane' && food(id).labels.fm === null && food(id).labels.ck === null), 'muesli: non previsti con FODMAP e chetogenica');
// con un'allergia alla frutta a guscio il muesli con frutta secca è segnalato, e con la celiachia tutti i muesli
ok(foodConflicts(food('f-muesli-con-frutta-secca'), { ...none, tags: ['guscio'] }, '').some((c) => c.level === 'hard'), 'muesli con frutta secca: segnalato con allergia alla frutta a guscio');
ok(foodConflicts(food('f-muesli-con-frutta-essiccata'), { ...none, tags: ['solfiti'] }, '').length > 0, 'muesli con frutta essiccata: segnalato con allergia ai solfiti');

// ---------------------------------------------------------------- aggiornamento di una tabella salvata
// tabella «vecchia»: quella di serie senza gli alimenti nuovi e con le etichette di prima
const oldDb = FOODS.filter((f) => !f.since).map((f) => {
  const g = JSON.parse(JSON.stringify(f));
  for (const [k, v] of Object.entries(g.was || {})) {
    if (v === false) delete g.labels[k];
    else g.labels[k] = v;
  }
  delete g.was;
  delete g.rev;
  return g;
});
ok(oldDb.length === FOODS.length - Object.keys(NEW).length, 'tabella vecchia: senza gli alimenti nuovi');
const mine = JSON.parse(JSON.stringify(oldDb));
const r1 = syncFoods(mine, FOODS, undefined);
ok(r1.foods !== mine && r1.rev === rev, 'una tabella senza revisione si aggiorna');
eq([r1.added, r1.fixed], [Object.keys(NEW).length, FOODS.filter((f) => f.rev).length], 'aggiunti 4 alimenti e corrette le etichette di 35');
eq(r1.foods.length, FOODS.length, 'alimenti dopo l\'aggiornamento = tabella di serie');
const noExtra = (f) => {
  const { since, rev: r, was, ...rest } = f;
  return rest;
};
const byId = (list) => Object.fromEntries(list.map((f) => [f.id, JSON.stringify(noExtra(f))]));
const got = byId(r1.foods);
const want = byId(FOODS);
eq(Object.keys(want).filter((id) => got[id] !== want[id]), [], 'ogni alimento dopo l\'aggiornamento è identico a quello di serie (nuovi compresi)');
ok(r1.foods.every((f) => !('since' in f) && !('rev' in f) && !('was' in f)), 'la tabella salvata non porta i campi di servizio');
ok(mine.every((f, i) => f === oldDb[i] || JSON.stringify(f) === JSON.stringify(oldDb[i])), 'la tabella di partenza non viene modificata');
ok(JSON.stringify(r1.foods.map((f) => f.id).slice(0, 5)) === JSON.stringify(FOODS.map((f) => f.id).slice(0, 5)), 'l\'ordine di partenza resta');
const iMuesli = r1.foods.findIndex((f) => f.id === 'f-muesli-classico');
eq(r1.foods[iMuesli - 1].id, 'f-riso-soffiato', 'i muesli nuovi stanno dopo «Riso soffiato»');
eq(syncNote(r1), 'Tabella alimenti aggiornata: 4 alimenti nuovi, 35 alimenti con etichette corrette', 'avviso all\'utente');
// seconda volta: niente da fare
const r2 = syncFoods(r1.foods, FOODS, r1.rev);
ok(r2.foods === r1.foods && r2.added === 0 && r2.fixed === 0 && syncNote(r2) === '', 'già aggiornata: nessuna modifica');
// ciò che l'utente ha fatto non si tocca
const custom = JSON.parse(JSON.stringify(oldDb)).filter((f) => f.id !== 'f-burrata' && f.id !== 'f-skyr'); // ha cancellato due alimenti
custom.find((f) => f.id === 'f-mozzarella').labels.sl = 'Mozzarella senza lattosio (Granarolo)'; // etichetta già scritta a mano
custom.find((f) => f.id === 'f-ricotta-proteica').labels.sl = null; // «non previsto» scelto da lui
custom.push({ id: 'mio-muesli', name: 'muesli classico', cat: 'Aggiunte personali', per100: { pro: 9, fat: 5, cho: 60, fib: 7, chol: 0, kcal: 301 }, labels: {}, units: [] }); // ha già un alimento con lo stesso nome
const r3 = syncFoods(custom, FOODS, 1);
eq(r3.foods.find((f) => f.id === 'f-mozzarella').labels.sl, 'Mozzarella senza lattosio (Granarolo)', 'un\'etichetta già modificata a mano resta com\'è');
eq(r3.foods.find((f) => f.id === 'f-ricotta-proteica').labels, { sl: null }, 'la scelta «non previsto» dell\'utente non viene sovrascritta');
ok(!r3.foods.some((f) => f.id === 'f-burrata' || f.id === 'f-skyr'), 'gli alimenti cancellati dall\'utente non tornano');
eq(r3.foods.filter((f) => f.name.toLowerCase() === 'muesli classico').length, 1, 'un alimento con lo stesso nome già presente non si duplica');
eq(r3.foods.find((f) => f.id === 'f-mozzarella').labels.sg, 'Mozzarella', 'le altre etichette della mozzarella sono state corrette');
// revisione non valida = tabella molto vecchia
for (const seen of [null, 0, 'x', -3]) ok(syncFoods(JSON.parse(JSON.stringify(oldDb)), FOODS, seen).added === 4, `revisione «${seen}» trattata come la prima`);
// casi limite
ok(syncFoods([], FOODS, 1).foods.length === 0 && syncFoods(null, FOODS, 1).foods === null, 'tabella vuota o assente: nulla da fare');
eq(syncFoods(oldDb, [], 1).added, 0, 'senza tabella di serie: nulla da fare');
ok(syncFoods(oldDb, FOODS, rev + 5).foods === oldDb, 'una revisione più alta di quella di serie (copia di una versione futura) non si tocca');

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto a posto');
process.exit(bad ? 1 : 0);
