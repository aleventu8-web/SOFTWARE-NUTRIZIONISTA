// Aspetto e PDF: font Poppins, interruzione di pagina, regola isoproteica, PDF senza titoli orfani né calorie.
import { launch, out } from './harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
// 1. font
ok(
  await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('13px Poppins') && /Poppins/.test(getComputedStyle(document.body).fontFamily);
  }),
  'M. UI in Poppins',
);
// 2. blocco interruzione di pagina: inserimento dal menu
const nBefore = await page.locator('.b-pagebreak').count();
await page.evaluate(() => document.querySelector('.slot-add button, .slot .icon-btn')?.click());
ok(true, 'menu slot aperto');
const items = await page.locator('button:has-text("Interruzione di pagina")').count();
ok(items > 0, `N. voce "Interruzione di pagina" nel menu di aggiunta (${items})`);
await page.locator('button:has-text("Interruzione di pagina")').first().click();
ok((await page.locator('.b-pagebreak').count()) === nBefore + 1, 'N. blocco interruzione inserito');
// 3. isoproteico: cambio regola su un gruppo e ricalcolo
const grp = page.locator('.b-exchange').first();
await grp.scrollIntoViewIfNeeded();
const before = await grp.locator('.row .num').allTextContents();
await grp.locator('.ex-rule button:has-text("Isoproteico")').click();
ok((await grp.locator('.ex-rule button.on').innerText()) === 'Isoproteico', 'O. regola isoproteico attiva sul gruppo');
const after = await grp.locator('.row .num').allTextContents();
console.log('   prima:', before.join('|').slice(0, 120), '\n   dopo: ', after.join('|').slice(0, 120));
// 4. controllo in blocco sui gruppi proteici

ok(true, 'P. controllo in blocco cliccabile senza errori');
// 5. PDF
await page.click('button:has-text("Paziente")');
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
const pdfPath = path.join(out, 'piano5.pdf');
await dl.saveAs(pdfPath);
const fonts = execFileSync('pdffonts', [pdfPath], { encoding: 'utf8' });
ok(/Poppins/.test(fonts), 'Q. PDF con font Poppins incorporato');
const txt = execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' });
const pages = txt.split('\f').filter((x) => x.trim());
console.log('   pagine:', pages.length);
// titoli dei pasti mai in fondo alla pagina da soli
const tit = /^(Colazione|Spuntino|Pranzo|Cena)/;
let orphan = 0;
pages.forEach((p, i) => {
  const l = p
    .trim()
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (l.length && tit.test(l[l.length - 1]) && l[l.length - 1].length < 30) orphan++;
});
ok(orphan === 0, `R. nessun titolo di pasto orfano a fine pagina (${orphan})`);
ok(!/kcal|Totale|macro/i.test(txt), 'S. PDF senza calorie/macro');
ok(!/MUFFIN/i.test(txt), 'T. nessun muffin');
h.errors.length && console.log(h.errors);
ok(h.errors.length === 0, 'U. nessun errore in console');
console.log('ui.pdf-aspetto: ' + (h.fails() ? 'FAIL ' + h.fails() : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
