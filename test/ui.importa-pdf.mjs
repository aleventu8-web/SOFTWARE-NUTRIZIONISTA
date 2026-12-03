// «Importa da PDF» nella dieta: dal PDF di prova (test/fixtures/dieta-blocchi.pdf, persona inventata) legge solo i pasti a blocchi,
// mostra la bozza modificabile (titoli, alimenti, grammi, blocchi da togliere), e crea il piano in sospeso con la parte generale
// del protocollo scelto. Serve dist/ (npm run build).
import { launch, root } from './harness.mjs';
import path from 'node:path';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
const pdf = path.join(root, 'test/fixtures/dieta-blocchi.pdf');

await page.click('[data-home]');
await page.waitForSelector('[data-import-pdf]');
await page.fill('[data-visit-name]', 'Rossi Mario');
ok(await page.locator('[data-import-pdf]').isEnabled(), 'A. in Home c’è «Importa da PDF» per il paziente scritto');
await page.click('[data-import-pdf]');
await page.waitForSelector('[data-ip-pick]');
await page.setInputFiles('[data-ip-file]', pdf);
await page.waitForSelector('[data-ip-draft]');

// B. la bozza: blocchi giusti, parte generale e note saltate
const sum = await page.locator('[data-ip-sum]').innerText();
ok(/29\s*alimenti letti/.test(sum), 'B. riepilogo: alimenti letti (' + sum.split('\n').join(' ') + ')');
ok(
  (await page.locator('[data-ip-block="alts"]').count()) === 2,
  'B2. due gruppi di opzioni (colazione, spuntino del pomeriggio)',
);
ok((await page.locator('[data-ip-opt]').count()) === 5, 'B3. cinque opzioni in tutto');
const titles = await page.locator('[data-ip-title]').evaluateAll((els) => els.map((e) => e.value));
ok(
  titles.includes('Colazione') &&
    titles.includes('Pranzo') &&
    titles.includes('Cena') &&
    titles.includes('Condimento') &&
    titles.includes('Carboidrati (scegli una delle seguenti opzioni)'),
  'B4. titoli dei pasti e dei gruppi letti',
);
const txt = await page.locator('[data-ip-draft]').innerText();
const vals = await page
  .locator('[data-ip-draft] textarea, [data-ip-draft] input')
  .evaluateAll((els) => els.map((e) => e.value).join(' | '));
ok(
  !/Linee guida|LEGENDA|Bevi almeno 2 litri/.test(txt + vals),
  'B5. parte generale e note finali non entrano nella bozza',
);
ok(
  (await page.locator('[data-ip-block="exchange"]').count()) >= 3,
  'B6. i «scegli una delle seguenti» diventano gruppi di scambio',
);
ok(
  (await page.locator('[data-ip-row="none"]').count()) === 1,
  'B7. l’alimento che non c’è nella tabella è segnato in rosso',
);

// C. modifiche alla bozza
const qty = page.locator('[data-ip-qty]').first();
await qty.fill('2');
const firstOpt = page.locator('[data-ip-opt-title]').first();
await firstOpt.fill('Colazione con latte');
const nBlocks = await page.locator('[data-ip-block]').count();
await page.locator('[data-ip-block="text"] [data-ip-del]').first().click();
ok((await page.locator('[data-ip-block]').count()) === nBlocks - 1, 'C. un blocco si toglie dalla bozza');
// l'alimento non trovato si collega cercandolo
const bad = page.locator('[data-ip-row="none"] [data-ip-food]').first();
await bad.click();
await bad.fill('acqua');
await page.waitForSelector('.ac-list li, .ac li', { timeout: 5000 }).catch(() => {});
await page.keyboard.press('Enter');
await page.waitForTimeout(200);
ok(
  (await page.locator('[data-ip-row="none"]').count()) === 0,
  'C2. l’alimento non trovato si collega a uno della tabella',
);
await h.shot('importa-pdf-bozza.png', { fullPage: false });

// D. si crea il piano: in sospeso, con le modifiche e la parte generale del protocollo
await page.selectOption('[data-ip-proto]', 'med-1300');
await page.click('[data-ip-create]');
await page.waitForSelector('.row');
await page.waitForFunction(() => /dieta-blocchi/.test(localStorage.getItem('sd.doc.v1') || ''));
const d = await page.evaluate(() => JSON.parse(localStorage.getItem('sd.doc.v1')));
const doc = d.doc || d;
ok(doc.patient && doc.patient.name === 'Rossi Mario', 'D. il piano è di Rossi Mario');
ok(doc.general.length > 0 && doc.protocolId === 'med-1300', 'D2. la parte generale viene dal protocollo scelto');
const alts = doc.plan.find((b) => b.type === 'alts');
ok(
  alts && alts.options[0].title === 'Colazione con latte' && alts.options[0].children[0].rows[0].qty === 2,
  'D3. le modifiche della bozza sono nel piano (nome dell’opzione, quantità)',
);
const all = JSON.stringify(doc.plan);
ok(!/"src"|"match"|"cands"/.test(all), 'D4. nel piano non restano i dati della lettura');
const pr = doc.plan.find((b) => b.type === 'meal' && b.title === 'Pranzo');
const ex = pr && pr.children.find((b) => b.type === 'exchange');
ok(
  ex && ex.rows.every((r) => r.auto === false) && ex.rows[0].qty === 80 && ex.refId === ex.rows[0].id,
  'D5. gruppo di scambio con i grammi del PDF (80 g di pasta)',
);
const pats = await page.evaluate(() => JSON.parse(localStorage.getItem('sd.pat.v1') || '[]'));
const pz = pats.find((p) => p.name === 'Rossi Mario');
ok(
  pz && pz.plans.some((p) => p.draft && p.doc.importedFrom === 'dieta-blocchi.pdf'),
  'D6. il piano è nella cartella, in sospeso finché non si salva',
);
await h.shot('importa-pdf-piano.png');

ok(
  h.errors.length === 0,
  'E. nessun errore in console' + (h.errors.length ? ': ' + h.errors.slice(0, 3).join(' | ') : ''),
);
await h.close();
process.exit(h.fails() ? 1 : 0);
