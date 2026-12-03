// Quantità e porzioni (g ↔ porzioni), aggiunta di righe con la ricerca alimenti, totale giornaliero, annulla/ripeti con Ctrl+Z.
import { launch, out } from './harness.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const h = await launch();
const { page, ok } = h;
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const total = async () => num(await page.locator('.summary .sum-kcal b').first().innerText());
const rowId = (name, nth = 0) =>
  page.evaluate(
    ([n, k]) => {
      const rows = [...document.querySelectorAll('.row')].filter((r) => {
        const i = r.querySelector('[data-cell$=":f"]');
        return i && i.value === n;
      });
      return rows[k] ? rows[k].getAttribute('data-row-id') : null;
    },
    [name, nth],
  );
const rowLoc = async (name, nth = 0) => {
  const id = await rowId(name, nth);
  if (!id) throw new Error('riga non trovata: ' + name);
  return page.locator(`[data-row-id="${id}"]`);
};
const qtyIn = async (name, nth = 0) => (await rowLoc(name, nth)).locator('input[data-cell$=":q"]');
const setQty = async (name, text, nth = 0) => {
  const q = await qtyIn(name, nth);
  await q.click();
  await q.fill(text);
  await q.press('Enter');
};

// A. grammi: 150 -> 200 g di yogurt
const t0 = await total();
await setQty('Yogurt greco 0%', '200');
await page.waitForTimeout(100);
const t1 = await total();
// lo yogurt è nell'opzione A della colazione: nel totale del giorno conta la media delle opzioni, quindi +26 kcal diviso il numero di opzioni
const nOpt = await page.locator('.block.b-alts').first().locator('[data-option]').count();
ok(
  Math.abs(t1 - t0 - 26 / nOpt) < 1,
  `A. 200 g di yogurt: totale giornaliero ${t0} -> ${t1} (atteso +26/${nOpt} opzioni)`,
);
const optA = num(await page.locator('[data-option] .option-head .chips b').first().innerText());
ok(Math.abs(optA - 230) < 1, `A. totale dell'alternativa A = ${optA} (atteso ≈ 230)`);

// B. unità pratiche: "2 porzioni" di frutta = 300 g
const fr = await rowLoc('Frutta', 0);
await setQty('Frutta', '2 porzioni');
await page.waitForTimeout(100);
const gTxt = await fr.locator('.c-g').innerText();
ok(/300/.test(gTxt), `B. 2 porzioni di frutta -> "≈ G" = "${gTxt}"`);
// cambio unità: porzioni -> g conserva i grammi
await fr.locator('select.unit').selectOption('g');
await page.waitForTimeout(100);
const qv = await fr.locator('input[data-cell$=":q"]').inputValue();
ok(num(qv) === 300, `B. passando da porzioni a g la quantità resta equivalente: ${qv} g`);
await fr
  .locator('select.unit')
  .selectOption({ label: 'porzione' })
  .catch(async () => {
    await fr.locator('select.unit').selectOption('porzione');
  });
const qv2 = await fr.locator('input[data-cell$=":q"]').inputValue();
ok(num(qv2) === 2, `B. tornando a porzioni: ${qv2} (atteso 2)`);

// B2. unità sconosciuta -> definizione inline
await setQty('Yogurt greco 0%', '1 tazza');
await page.waitForTimeout(100);
const err = await page.locator('.qty-err').count();
console.log(
  '   unità non definita => messaggio:',
  err ? await page.locator('.qty-err').first().innerText() : '(nessuno: la tazza esiste)',
);
await page.keyboard.press('Escape');

// C. aggiunta di un alimento con autocompletamento
const nRows0 = await page.locator('.row').count();
const addBtn = page.locator('#sec-plan .add-row').first();
await addBtn.click();
await page.waitForTimeout(100);
const focused = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-cell'));
ok(!!focused && /:f$/.test(focused), `C. dopo "Aggiungi alimento" il cursore è nella cella alimento (${focused})`);
await page.keyboard.type('riso integ');
await page.waitForSelector('.ac li');
console.log('   suggerimenti:', (await page.locator('.ac li .ac-n').allInnerTexts()).join(' | '));
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
const focused2 = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-cell'));
ok(!!focused2 && /:q$/.test(focused2), `C. dopo la scelta il cursore passa alla quantità (${focused2})`);
await page.keyboard.type('80');
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
ok(
  (await page.locator('.row').count()) >= nRows0 + 1,
  `C. riga aggiunta (${nRows0} -> ${await page.locator('.row').count()})`,
);
const t2 = await total();
ok(t2 > t1 + 100 / nOpt, `C. totale aggiornato con il riso (anche lui nell'opzione A, conta la media): ${t1} -> ${t2}`);

// D. undo / redo
await page.keyboard.press('Control+z');
await page.keyboard.press('Control+z');
await page.waitForTimeout(150);
const t3 = await total();
console.log('   dopo 2 undo:', t3);
ok(t3 < t2, 'D. Ctrl+Z riporta indietro il totale');
await page.keyboard.press('Control+Shift+z');
await page.keyboard.press('Control+Shift+z');
await page.waitForTimeout(150);
ok(Math.abs((await total()) - t2) < 0.01, 'D. Ctrl+Shift+Z ripristina');

await h.shot('10-after-edits.png');
console.log('errori console:', h.errors);
await h.close();
process.exit(h.fails() ? 1 : 0);
