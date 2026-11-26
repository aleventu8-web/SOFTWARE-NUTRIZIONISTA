// «In sospeso»: un piano nuovo dello stesso protocollo non si duplica (si riapre); «Riparti dall'ultimo» crea una copia etichettata.
import { launch } from './harness.mjs';
const h = await launch();
const { page, ok } = h;
const pats = () => page.evaluate(() => JSON.parse(localStorage.getItem('sd.pat.v1') || '[]'));
await page.waitForTimeout(900);
let p = await pats();
ok(p.length === 1 && p[0].plans.length === 1 && p[0].plans[0].draft, 'A. un piano nuovo parte «in sospeso» (uno solo)');
const id0 = p[0].plans[0].id;
// torno alla home e riparto dallo stesso protocollo per lo stesso paziente
await page.locator('button:has-text("Home")').first().click();
await page.waitForSelector('.pcard');
await page.fill('[data-visit-name]', 'Rossi Mario');
await page.locator('[data-proto="med-1300"] button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
await page.waitForTimeout(900);
p = await pats();
ok(p[0].plans.length === 1 && p[0].plans[0].id === id0, 'B. stesso protocollo, stesso paziente: nessuna copia, si riapre quello in sospeso');
ok((await page.locator('[data-draft]').first().innerText()).trim() === 'In sospeso', 'C. resta «In sospeso» senza la dicitura di copia');
// salvo: l'etichetta sparisce
await page.locator('[data-settle]').click();
await page.waitForTimeout(700);
ok((await page.locator('[data-draft]').count()) === 0, 'D. «Salva piano» toglie «In sospeso»');
p = await pats();
ok(p[0].plans.length === 1 && !p[0].plans[0].draft, 'E. dopo il salvataggio c\'è ancora un solo piano');
// riparti dall'ultimo: nuova copia
await page.locator('button:has-text("Home")').first().click();
await page.waitForSelector('.pcard');
await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
await page.locator('[data-continue]').first().click();
await page.waitForSelector('.row');
await page.waitForTimeout(900);
p = await pats();
ok(p[0].plans.length === 2, 'F. «Riparti dall\'ultimo» crea una nuova copia (2 piani)');
ok(/nuova copia dall'ultimo/.test(await page.locator('[data-draft]').first().innerText()), 'G. la copia è «In sospeso · nuova copia dall\'ultimo»');
ok(h.errors.length === 0, 'H. nessun errore in console');
await h.close();
process.exit(h.fails() ? 1 : 0);
