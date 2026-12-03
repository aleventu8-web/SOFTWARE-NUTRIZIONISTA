// «In sospeso» e «Nuovo piano dall'ultimo»: un piano resta in sospeso finché non lo salvi, anche dopo averlo salvato e poi cambiato, e resta
// sempre lo stesso file; «Nuovo piano dall'ultimo» crea un file nuovo dall'ultimo piano salvato, con in rosso solo ciò che cambia rispetto a quello.
import { launch } from './harness.mjs';
const h = await launch();
const { page, ok } = h;
const pats = () => page.evaluate(() => JSON.parse(localStorage.getItem('sd.pat.v1') || '[]'));
const T = (ms) => page.waitForTimeout(ms);
const setQty = async (n, v) => {
  const q = page.locator('input[data-cell$=":q"]').nth(n);
  await q.click();
  await q.fill(v);
  await q.press('Enter');
  await T(900);
};
const toFolder = async () => {
  await page.locator('button:has-text("Home")').first().click();
  await page.waitForSelector('.pcard');
  await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
};
await T(900);
let p = await pats();
ok(p.length === 1 && p[0].plans.length === 1 && p[0].plans[0].draft, 'A. un piano nuovo parte «in sospeso» (uno solo)');
const id0 = p[0].plans[0].id;
// torno alla home e riparto dallo stesso protocollo per lo stesso paziente
await page.locator('button:has-text("Home")').first().click();
await page.waitForSelector('.pcard');
await page.fill('[data-visit-name]', 'Rossi Mario');
await page.locator('[data-proto="med-1300"] button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
await T(900);
p = await pats();
ok(
  p[0].plans.length === 1 && p[0].plans[0].id === id0,
  'B. stesso protocollo, stesso paziente: nessuna copia, si riapre quello in sospeso',
);
ok(
  (await page.locator('[data-draft]').first().innerText()).trim() === 'In sospeso',
  'C. resta «In sospeso» senza la dicitura di copia',
);
await setQty(0, '70');
await page.locator('[data-settle]').click();
await T(700);
ok((await page.locator('[data-draft]').count()) === 0, 'D. «Salva piano» toglie «In sospeso»');
p = await pats();
ok(p[0].plans.length === 1 && !p[0].plans[0].draft, "E. dopo il salvataggio c'è ancora un solo piano");
// lo modifico ancora: torna in sospeso, sullo stesso file
await setQty(0, '75');
p = await pats();
ok(
  (await page.locator('[data-draft]').count()) === 1 &&
    p[0].plans.length === 1 &&
    p[0].plans[0].draft &&
    p[0].plans[0].id === id0,
  'E2. un piano salvato che cambia torna «In sospeso» (stesso file, uno solo)',
);
await page.locator('[data-settle]').click();
await T(700);
p = await pats();
ok(p[0].plans.length === 1 && !p[0].plans[0].draft, 'E3. salvato di nuovo: sempre un solo file');
// riaprirlo senza cambiare niente non lo rimette in sospeso
await toFolder();
await page.locator('.z-plan button:has-text("Apri")').first().click();
await page.waitForSelector('.row');
await T(1000);
ok(
  (await page.locator('[data-draft]').count()) === 0 && !(await pats())[0].plans[0].draft,
  'E4. aprire e richiudere un piano salvato non lo rimette in sospeso',
);
// segno a mano in rosso una riga: non deve passare al piano nuovo
await page.locator('.row').nth(1).locator('[title="Opzioni riga"]').first().click();
await page.locator('button:has-text("Segna in rosso")').first().click();
await T(900);
await page.locator('[data-settle]').click();
await T(700);

// «Nuovo piano dall'ultimo»: file nuovo
await toFolder();
ok(
  (await page.locator('[data-continue]').first().innerText()).includes("Nuovo piano dall'ultimo"),
  "F0. il pulsante si chiama «Nuovo piano dall'ultimo»",
);
await page.locator('[data-continue]').first().click();
await page.waitForSelector('.row');
await T(900);
p = await pats();
ok(p[0].plans.length === 2, "F. «Nuovo piano dall'ultimo» crea un file nuovo (2 piani)");
ok(
  /nuovo piano dall'ultimo/.test(await page.locator('[data-draft]').first().innerText()),
  "G. il nuovo è «In sospeso · nuovo piano dall'ultimo»",
);
ok(
  (await page.locator('.row.chg').count()) === 0,
  "G1. all'inizio niente rosso (nemmeno quello messo a mano nel piano di partenza)",
);
ok(
  (await page.locator('input[data-cell$=":q"]').first().inputValue()).startsWith('75'),
  "G2. parte dall'ultimo salvato (75 g)",
);
await setQty(0, '90');
ok((await page.locator('.row.chg').count()) === 1, 'G3. ciò che cambio rispetto al piano di partenza è in rosso');
// una seconda pressione non crea un altro file: riapre quello in sospeso
await toFolder();
await page.locator('[data-continue]').first().click();
await page.waitForSelector('.row');
await T(900);
p = await pats();
ok(
  p[0].plans.length === 2 && (await page.locator('.row.chg').count()) === 1,
  'G4. premendo di nuovo si riapre il nuovo piano in sospeso (sempre 2 file, il rosso resta)',
);
await page.locator('[data-settle]').click();
await T(700);
p = await pats();
ok(
  p[0].plans.length === 2 && p[0].plans.every((x) => !x.draft),
  'H. salvato: compare tra i piani della cartella (2, nessuno in sospeso)',
);
// di nuovo «Nuovo piano dall'ultimo»: parte da quello appena salvato, senza il rosso vecchio
await toFolder();
await page.locator('[data-continue]').first().click();
await page.waitForSelector('.row');
await T(900);
p = await pats();
ok(p[0].plans.length === 3, 'I. un terzo file');
ok(
  (await page.locator('input[data-cell$=":q"]').first().inputValue()).startsWith('90') &&
    (await page.locator('.row.chg').count()) === 0,
  "I2. parte dall'ultimo salvato (90 g) senza le modifiche vecchie in rosso",
);
await setQty(1, '33');
ok((await page.locator('.row.chg').count()) === 1, 'I3. in rosso solo la modifica nuova');
ok(h.errors.length === 0, 'Z. nessun errore in console' + (h.errors.length ? ': ' + h.errors.join(' | ') : ''));
await h.close();
process.exit(h.fails() ? 1 : 0);
