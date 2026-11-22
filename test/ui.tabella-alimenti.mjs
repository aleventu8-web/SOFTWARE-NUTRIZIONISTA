// Tabella alimenti: modifica, avviso «non ancora esportate», esportazione e importazione (anche di un file non valido).
import { launch, out } from './harness.mjs';
import { FOODS } from '../data/load.mjs';
import fs from 'node:fs';
import path from 'node:path';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
await page.click('button:has-text("Alimenti")');
ok((await page.locator('.fm-ok').count()) === 1, "V. all'inizio nessuna modifica da esportare");
await page.fill('.fm-search input', 'Yogurt greco');
await page.locator('.fm-list button').first().click();
const nm = page.locator('.fm-ed input').first();
const orig = await nm.inputValue();
await nm.fill(orig + ' TEST');
ok((await page.locator('.fm-dirty').count()) === 1, 'W. dopo la modifica compare l\'avviso "non ancora esportate"');
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 20000 }),
  page.click('button:has-text("Esporta alimenti")'),
]);
const f = path.join(out, 'alimenti.json');
await dl.saveAs(f);
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
ok(
  /^alimenti_\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()) &&
    j.foods.length === FOODS.length &&
    j.foods.some((x) => x.name.endsWith('TEST')),
  'X. file esportato con data, tutti gli alimenti e la modifica',
);
ok((await page.locator('.fm-dirty').count()) === 0, "Y. dopo l'esportazione l'avviso sparisce");
// ripristino: carico la tabella originale e poi reimporto quella modificata
const restored = JSON.parse(JSON.stringify(j));
restored.foods.forEach((x) => {
  x.name = x.name.replace(' TEST', '');
});
const f2 = path.join(out, 'alimenti_orig.json');
fs.writeFileSync(f2, JSON.stringify(restored));
await page.setInputFiles('.fm-io input[type=file]', f2);
await page.waitForSelector('.fm-msg');
ok(
  new RegExp('Importati ' + FOODS.length).test(await page.locator('.fm-msg').innerText()) &&
    (await page
      .locator('.fm-list')
      .innerText()
      .then((t) => !/TEST/.test(t))),
  'Z. importazione sostituisce la tabella',
);
fs.writeFileSync(path.join(out, 'bad.json'), '{"x":1}');
await page.setInputFiles('.fm-io input[type=file]', path.join(out, 'bad.json'));
await page.waitForFunction(() => /non valido/.test(document.querySelector('.fm-msg')?.textContent || ''));
ok(true, 'AA. file non valido rifiutato con messaggio');
ok(h.errors.length === 0, 'AB. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.tabella-alimenti: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
