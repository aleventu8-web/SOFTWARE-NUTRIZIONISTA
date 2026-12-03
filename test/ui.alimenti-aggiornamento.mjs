// Tabella alimenti già salvata nel browser (o dentro un piano .json): riceve gli alimenti nuovi e i valori e le etichette corretti della
// revisione di serie, avvisa una volta sola, non tocca ciò che l'utente ha scritto e non ripete l'operazione.
import { launch, out } from './harness.mjs';
import { FOODS } from '../data/load.mjs';
import { foodsRev } from '../src/foodsync.js';
import fs from 'node:fs';
import path from 'node:path';

const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
const rev = foodsRev(FOODS);
const NEW = FOODS.filter((f) => f.since).map((f) => f.name);
const FIXED = FOODS.filter((f) => f.rev).length;

// la tabella «di prima»: quella di serie senza gli alimenti nuovi e con le etichette e i valori com'erano
const before = (f) => {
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
const oldDb = FOODS.filter((f) => !f.since).map(before);
// ...più due cose fatte dall'utente: un alimento suo e un'etichetta già scritta a mano
oldDb.find((f) => f.id === 'f-mozzarella').labels.sl = 'Mozzarella senza lattosio (Granarolo)';
oldDb.push({
  id: 'mio-1',
  name: 'Barretta di Ale',
  cat: 'Aggiunte personali',
  per100: { pro: 20, fat: 10, cho: 40, fib: 5, chol: 0, kcal: 330 },
  labels: {},
  units: [],
});
ok(NEW.length >= 150 && FIXED >= 50, `A. la revisione di serie ha ${NEW.length} alimenti nuovi e ${FIXED} correzioni`);

await page.waitForTimeout(900);
const doc0 = await page.evaluate(() => JSON.parse(localStorage.getItem('sd.doc.v1') || 'null'));
ok(doc0 && Array.isArray(doc0.plan), 'A2. il piano aperto è salvato nel browser (si userà come file da aprire)');

const stored = () =>
  page.evaluate(() => ({
    foods: JSON.parse(localStorage.getItem('sd.foods.v1') || 'null'),
    seen: JSON.parse(localStorage.getItem('sd.foods.seen.v1') || 'null'),
  }));
const toastText = () => page.locator('.toast').innerText();

// B. apro l'app con la tabella vecchia nel browser e senza «revisione già applicata»
await page.evaluate((db) => {
  localStorage.setItem('sd.foods.v1', JSON.stringify(db));
  localStorage.removeItem('sd.foods.seen.v1');
}, oldDb);
await page.reload();
await page.waitForSelector('.topbar');
await page.waitForFunction(() =>
  /Tabella alimenti aggiornata/.test(document.querySelector('.toast')?.textContent || ''),
);
ok(
  new RegExp(
    `Tabella alimenti aggiornata: ${NEW.length} alimenti nuovi, ${FIXED} alimenti corretti \\(valori o etichette\\)`,
  ).test(await toastText()),
  `B. all'apertura un avviso dice cosa è stato aggiornato («${(await toastText()).slice(0, 90)}»)`,
);
let s = await stored();
ok(s.seen === rev, `C. segnata la revisione applicata (${s.seen})`);
ok(
  s.foods.length === FOODS.length + 1,
  `D. tabella salvata: ${FOODS.length} di serie + 1 dell'utente = ${s.foods.length}`,
);
ok(
  NEW.every((n) => s.foods.some((f) => f.name === n)),
  `E. i ${NEW.length} alimenti nuovi (muesli, marmellata senza zuccheri, frutta, verdura, pesce…) ci sono`,
);
ok(
  s.foods.find((f) => f.id === 'f-semi-di-chia').per100.cho === 7.7,
  'E2. i valori corretti arrivano (chia: 7,7 g di carboidrati senza la fibra, prima 42,1)',
);
ok(
  s.foods.some((f) => f.id === 'mio-1'),
  "F. l'alimento dell'utente è ancora lì",
);
const moz = s.foods.find((f) => f.id === 'f-mozzarella');
ok(
  moz.labels.sl === 'Mozzarella senza lattosio (Granarolo)',
  "G. l'etichetta scritta a mano dall'utente non viene sovrascritta",
);
ok(
  moz.labels.sg === 'Mozzarella' && moz.labels.rf === 'Mozzarella light (porzione moderata)',
  'H. le altre etichette della mozzarella sono corrette',
);
ok(
  s.foods.every((f) => !('since' in f) && !('rev' in f) && !('was' in f) && !('was100' in f)),
  'I. nella tabella salvata non restano i campi di servizio',
);

// J. nella schermata «Alimenti» i nuovi alimenti si trovano e le proteine concentrate hanno la versione senza lattosio
await page.click('button:has-text("Alimenti")');
await page.fill('.fm-search input', 'Muesli');
const list = await page.locator('.fm-list').innerText();
ok(
  /Muesli classico/.test(list) && /Muesli con frutta secca/.test(list) && /Muesli con frutta essiccata/.test(list),
  'J. cercando «Muesli» compaiono i tre muesli nuovi',
);
await page.fill('.fm-search input', 'Sgombro');
await page.locator('.fm-list button').first().click();
ok(
  /Fonte dei valori: USDA FoodData Central/.test(await page.locator('[data-food-src]').innerText()),
  'J2. un alimento nuovo mostra la fonte dei valori',
);
await page.fill('.fm-search input', 'Proteine in polvere concentrate');
await page.locator('.fm-list button').first().click();
const vals = await page.locator('.fm-ed input').evaluateAll((els) => els.map((e) => e.value));
ok(
  vals.includes('Proteine in polvere concentrate senza lattosio (verificare etichetta)'),
  'K. «Proteine in polvere concentrate» ha la versione «senza lattosio (verificare etichetta)»',
);
await h.shot('60-alimenti-aggiornati.png', { fullPage: false });

// L. riaprendo l'app non succede più nulla: nessun avviso, tabella identica
const snap = JSON.stringify(s.foods);
await page.reload();
await page.waitForSelector('.topbar');
await page.waitForTimeout(1200);
ok((await page.locator('.toast').count()) === 0, "L. riaprendo non compare più l'avviso");
s = await stored();
ok(JSON.stringify(s.foods) === snap && s.seen === rev, 'M. la tabella salvata è identica a prima');

// N. un'etichetta modificata dall'utente DOPO l'aggiornamento resta (non si riapplica nessuna correzione)
await page.click('button:has-text("Alimenti")');
await page.fill('.fm-search input', 'Ricotta proteica');
await page.locator('.fm-list button').first().click();
const labVals = await page.locator('.fm-ed input').evaluateAll((els) => els.map((e) => e.value));
const iLab = labVals.indexOf('Ricotta proteica senza lattosio');
ok(iLab >= 0, 'N0. «Ricotta proteica» ha la versione senza lattosio, modificabile');
await page.locator('.fm-ed input').nth(iLab).fill('Ricotta proteica (mia versione)');
await page.waitForTimeout(900);
await page.reload();
await page.waitForSelector('.topbar');
await page.waitForTimeout(900);
s = await stored();
ok(
  s.foods.find((f) => f.id === 'f-ricotta-proteica').labels.sl === 'Ricotta proteica (mia versione)',
  'N. una modifica fatta dopo si conserva',
);
ok((await page.locator('.toast').count()) === 0, 'N2. e non compare nessun avviso di aggiornamento');

// O. un piano salvato (.json) con la tabella vecchia dentro: aprendolo si aggiornano anche le novità, senza perdere gli alimenti suoi
const planFile = path.join(out, 'piano-tabella-vecchia.json');
const planFoods = JSON.parse(JSON.stringify(oldDb));
planFoods.push({
  id: 'mio-2',
  name: 'Barretta del piano',
  cat: 'Aggiunte personali',
  per100: { pro: 10, fat: 10, cho: 50, fib: 2, chol: 0, kcal: 330 },
  labels: {},
  units: [],
});
fs.writeFileSync(planFile, JSON.stringify({ app: 'software-dieta', v: 1, doc: doc0, foods: planFoods }));
// dalla home si riparte da un nuovo piano (come all'inizio del test), poi si apre il file dalla barra «File»
await page.reload();
await page.waitForSelector('.pcard');
await page.fill('[data-visit-name]', 'Rossi Mario');
await page.locator('[data-proto="med-1300"] button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
await page.setInputFiles('input[type=file][accept*="json"]', planFile);
await page.waitForFunction(() => /Piano caricato/.test(document.querySelector('.toast')?.textContent || ''));
await page.waitForTimeout(900); // il salvataggio nel browser parte dopo mezzo secondo
s = await stored();
ok(
  s.foods &&
    s.foods.length === FOODS.length + 2 &&
    NEW.every((n) => s.foods.some((f) => f.name === n)) &&
    s.foods.some((f) => f.id === 'mio-2'),
  `O. aprendo un piano con la tabella vecchia: alimenti nuovi aggiunti, quelli del piano conservati (${s.foods && s.foods.length})`,
);
ok(s.seen === rev, `P. e la revisione risulta applicata (${s.seen})`);
ok(
  s.foods.find((f) => f.id === 'f-mozzarella').labels.sl === 'Mozzarella senza lattosio (Granarolo)',
  "Q. anche qui l'etichetta scritta a mano resta",
);
ok(
  s.foods.find((f) => f.id === 'f-ricotta-proteica').labels.sl === 'Ricotta proteica senza lattosio',
  'Q2. la tabella del piano sostituisce quella di prima (e riceve le correzioni di serie)',
);

// R. la tabella esportata dalla schermata «Alimenti» porta la revisione, e importando una copia senza revisione si aggiorna
await page.click('button:has-text("Alimenti")');
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 20000 }),
  page.click('button:has-text("Esporta alimenti")'),
]);
const fexp = path.join(out, 'alimenti_rev.json');
await dl.saveAs(fexp);
const jx = JSON.parse(fs.readFileSync(fexp, 'utf8'));
ok(jx.rev === rev, `R. il file esportato porta la revisione della tabella (${jx.rev})`);
const fold = path.join(out, 'alimenti_vecchia.json');
fs.writeFileSync(fold, JSON.stringify({ app: 'software-dieta', kind: 'foods', v: 1, foods: oldDb }));
await page.setInputFiles('.fm-io input[type=file]', fold);
await page.waitForSelector('.fm-msg');
const msg = await page.locator('.fm-msg').innerText();
ok(
  new RegExp(`Importati ${oldDb.length} alimenti`).test(msg) && new RegExp(`${NEW.length} alimenti nuovi`).test(msg),
  `S. importando un file senza revisione la tabella si aggiorna e il messaggio lo dice («${msg}»)`,
);
await page.fill('.fm-search input', 'Marmellata senza zuccheri');
ok(
  /Marmellata senza zuccheri aggiunti/.test(await page.locator('.fm-list').innerText()),
  "T. dopo l'importazione c'è «Marmellata senza zuccheri aggiunti»",
);

ok(h.errors.length === 0, 'U. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.alimenti-aggiornamento: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
