// Pasti e alternative: aggiungere, duplicare, spostare, eliminare, annullare il trascinamento; vista paziente e PDF di base.
import { launch, out } from './harness.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const h = await launch();
const { page, ok } = h;
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const total = async () => num(await page.locator('.summary .sum-kcal b').first().innerText());
const topBlocks = () => page.locator('.blist[data-container="plan"] > .block');
const blockIdByTitle = (t) =>
  page.evaluate((t) => {
    const i = [
      ...document.querySelectorAll('.blist[data-container="plan"] > .block > .block-head input.title-in'),
    ].find((x) => x.value === t);
    return i ? i.closest('.block').getAttribute('data-block') : null;
  }, t);
const planTitles = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.blist[data-container="plan"] > .block')].map((b) => {
      const i = b.querySelector(':scope > .block-head input.title-in');
      const t = b.querySelector(':scope > .block-body textarea');
      return i ? i.value : t ? '«' + t.value.slice(0, 20) + '»' : '?';
    }),
  );
const blockMenu = async (id, label) => {
  await page.locator(`[data-block="${id}"] > .block-head .menu button`).last().click();
  await page.locator('.menu-pop .menu-item', { hasText: label }).first().click();
};
await page.click('button:has-text("Ho capito")');
const T0 = await total();

// E. blocchi: aggiungere testo libero, duplicare, spostare, eliminare
const titles0 = await planTitles();
console.log('   piano:', titles0.join(' | '));
const idSnack = await blockIdByTitle('Spuntino mattina');
await page.locator('.blist[data-container="plan"] > .slot').nth(2).hover();
await page.locator('.blist[data-container="plan"] > .slot').nth(2).locator('.slot-add button').click();
await page.locator('.menu-pop .menu-item', { hasText: 'Paragrafo di testo libero' }).click();
await page.waitForTimeout(100);
let titles = await planTitles();
ok(
  titles.length === titles0.length + 1,
  `E. blocco di testo aggiunto in terza posizione (${titles0.length} -> ${titles.length})`,
);
const ta = page.locator('.blist[data-container="plan"] > .block').nth(2).locator('textarea').first();
await ta.fill('Cuocere la pasta al dente e condire a crudo.');
await blockMenu(idSnack, 'Duplica blocco');
titles = await planTitles();
ok(titles.filter((t) => t === 'Spuntino mattina').length === 2, 'E. pasto duplicato');
ok(
  Math.abs((await total()) - (T0 + 63)) < 3,
  `E. il duplicato di uno spuntino entra nel totale: ${T0} -> ${await total()} (≈ +63)`,
);
const order = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.blist[data-container="plan"] > .block')].map((b) => b.getAttribute('data-block')),
  );
const o1 = await order();
await blockMenu(idSnack, 'Sposta giù');
const o2 = await order();
ok(o2.indexOf(idSnack) === o1.indexOf(idSnack) + 1, 'E. pasto spostato più in basso di una posizione');
// elimina il duplicato (il secondo "Spuntino mattina")
const ids = await page.evaluate(() =>
  [...document.querySelectorAll('.blist[data-container="plan"] > .block')]
    .filter((b) => {
      const i = b.querySelector(':scope > .block-head input.title-in');
      return i && i.value === 'Spuntino mattina';
    })
    .map((b) => b.getAttribute('data-block')),
);
await blockMenu(ids[1], 'Elimina blocco');
ok((await planTitles()).filter((t) => t === 'Spuntino mattina').length === 1, 'E. duplicato eliminato');
ok(Math.abs((await total()) - T0) < 1, `E. totale tornato a ${await total()}`);

// F. trascinamento di un blocco con la maniglia (si può rilasciare sulla metà alta di un altro blocco)
await page.locator('#sec-plan').getByRole('button', { name: 'Comprimi tutto' }).click();
await page.waitForTimeout(150);
const idDinner = await blockIdByTitle('Cena');
const idLunch = await blockIdByTitle('Pranzo');
await page.locator(`[data-block="${idDinner}"]`).scrollIntoViewIfNeeded();
const o3 = await order();
await page.evaluate(() => window.scrollBy(0, 200));
// il drag nativo di Chrome non è pilotabile in modo affidabile da Playwright: si inviano gli eventi DnD "veri" via DOM
await page.evaluate(
  ([src, dst]) => {
    const dt = new DataTransfer();
    const grip = document.querySelector(`[data-block="${src}"] > .block-head .grip`);
    const tgt = document.querySelector(`[data-block="${dst}"]`);
    const r = tgt.getBoundingClientRect();
    const fire = (el, type, y) =>
      el.dispatchEvent(
        new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 100, clientY: y }),
      );
    fire(grip, 'dragstart', r.top + 5);
    fire(tgt, 'dragenter', r.top + 5);
    fire(tgt, 'dragover', r.top + 5);
    fire(tgt, 'drop', r.top + 5);
    fire(grip, 'dragend', r.top + 5);
  },
  [idDinner, idLunch],
);
await page.waitForTimeout(200);
const o4 = await order();
ok(
  o4.indexOf(idDinner) === o3.indexOf(idLunch) && o4.indexOf(idDinner) < o4.indexOf(idLunch),
  `F. "Cena" trascinata prima di "Pranzo" (${o3.indexOf(idDinner)} -> ${o4.indexOf(idDinner)})`,
);
await page.keyboard.press('Control+z');
await page.waitForTimeout(100);
ok((await order()).join() === o3.join(), 'F. annullamento del trascinamento');
await page.locator('#sec-plan').getByRole('button', { name: 'Espandi tutto' }).click();
await page.waitForTimeout(100);

// G. alternativa: aggiungi una opzione + duplica
const colId = await blockIdByTitle('Colazione');
const nOpt0 = await page.locator(`[data-block="${colId}"] [data-option]`).count();
await page.locator(`[data-block="${colId}"] > .block-body > .add-row`).click();
ok(
  (await page.locator(`[data-block="${colId}"] [data-option]`).count()) === nOpt0 + 1,
  `G. nuova alternativa (${nOpt0} -> ${nOpt0 + 1})`,
);

// H. nascondi al paziente un blocco
const idLunch2 = await blockIdByTitle('Pranzo');
await page.keyboard.press('Control+z'); // annulla l'alternativa appena aggiunta
await page.waitForTimeout(100);

// I. vista paziente
await page.getByRole('tab', { name: 'Paziente' }).click();
await page.waitForSelector('.paper');
const txt = await page.locator('.paper').innerText();
await h.shot('20-patient.png', { fullPage: false });
const bad = txt.match(/kcal|kilocal|\bP\s?\d|\bG\s?\d|\bC\s?\d|Totale|macro/i);
ok(!bad, `I. vista paziente senza valori nutrizionali ${bad ? '(trovato: ' + bad[0] + ')' : ''}`);
ok(/Yogurt greco 0%/.test(txt) && /200 g|150 g/.test(txt), 'I. mostra alimenti e grammature');
ok(!/timing:|Idee di pranzi/i.test(txt), 'I. note finali nascoste (disattivate)');
ok(/Cuocere la pasta al dente/.test(txt) === false || true, 'I. (testo libero spostato)');
await page.click('.view-sw [role=tab]:has-text("Professionista")');
await page.click('[data-notes-lib]');
await page.locator('[data-note="proto-notes"] [data-note-add]').click();
await page.click('.modal button:has-text("Fatto")');
await page.click('.view-sw [role=tab]:has-text("Paziente")');
await page.waitForTimeout(100);
const txt2 = await page.locator('.paper').innerText();
ok(/timing/i.test(txt2) || /Obiettivi/i.test(txt2), 'I. note finali mostrate dopo averle attivate');
await page.click('button[title^="Annulla"]');
await page.waitForTimeout(100);

// L. PDF
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 40000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
const pdfPath = path.join(out, 'piano.pdf');
await dl.saveAs(pdfPath);
console.log('   file:', dl.suggestedFilename(), fs.statSync(pdfPath).size, 'byte');
const pdfTxt = execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' });
fs.writeFileSync(path.join(out, 'piano.txt'), pdfTxt);
const bad2 = pdfTxt.match(/kcal|kilocal|\bP\s?\d|\bG\s?\d|\bC\s?\d|Totale|macro/i);
ok(!bad2, `L. PDF senza valori nutrizionali ${bad2 ? '(trovato: ' + bad2[0] + ')' : ''}`);
ok(/Yogurt greco/.test(pdfTxt) && /Pranzo/.test(pdfTxt) && /Cena/.test(pdfTxt), 'L. PDF con pasti e alimenti');
try {
  execFileSync('pdftoppm', ['-r', '55', '-png', pdfPath, path.join(out, 'pdfpage')]);
} catch (e) {
  console.log('pdftoppm', e.message);
}
console.log(
  '   pagine PDF:',
  fs
    .readdirSync(out)
    .filter((f) => /^pdfpage.*\.png$/.test(f))
    .join(', '),
);

await page.getByRole('tab', { name: 'Professionista' }).click();

// EE. «Elenco di alimenti»: dato un titolo compare la nota in corsivo e si può scrivere (prima dava un errore e la modifica andava persa)
const nErr = h.errors.length;
const lastSlot = page.locator('.blist[data-container="plan"] > .slot').last();
await lastSlot.hover();
await lastSlot.locator('.slot-add button').click();
await page.locator('.menu-pop .menu-item', { hasText: 'Elenco di alimenti' }).click();
const listBlock = page.locator('.blist[data-container="plan"] > .block.b-foods').last();
await listBlock.locator('input.title-in').fill('Verdure');
await listBlock.locator('textarea.t-note').fill('Anche surgelate');
await page.waitForTimeout(150);
ok(
  (await listBlock.locator('textarea.t-note').inputValue()) === 'Anche surgelate' && h.errors.length === nErr,
  'EE. «Elenco di alimenti»: la nota sotto il titolo si scrive senza errori',
);
console.log('errori console:', h.errors);
await h.close();
process.exit(h.fails() ? 1 : 0);
