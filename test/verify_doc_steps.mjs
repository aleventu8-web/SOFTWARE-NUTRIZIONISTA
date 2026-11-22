import { launch } from './harness.mjs';
const h = await launch();
const { page } = h;
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const total = async () => num(await page.locator('.summary .sum-kcal b').first().innerText());
const rowId = (name, nth = 0) =>
  page.evaluate(
    ([n, k]) => {
      const rows = [...document.querySelectorAll('.row')].filter((r) => {
        const i = r.querySelector('input[data-cell$=":f"]');
        return i && i.value === n;
      });
      return rows[k] ? rows[k].getAttribute('data-row-id') : null;
    },
    [name, nth],
  );
const rowLoc = async (name, nth = 0) => page.locator(`[data-row-id="${await rowId(name, nth)}"]`);
const setQty = async (name, text, nth = 0) => {
  const q = (await rowLoc(name, nth)).locator('input[data-cell$=":q"]');
  await q.click();
  await q.fill(text);
  await q.press('Enter');
};
try {
  await page.click('button:has-text("Ho capito")', { timeout: 2000 });
} catch {}
console.log(
  'protocollo iniziale:',
  await page
    .locator('.docmeta')
    .first()
    .innerText()
    .catch(() => '?'),
);
console.log('totale iniziale:', await total());
// passo 2
await setQty('Yogurt greco 0%', '200');
await page.waitForTimeout(150);
console.log('passo2 totale dopo yogurt 200 g:', await total());
console.log(
  'passo2 etichette alternative:',
  (await page.locator('[data-option] .option-head').allInnerTexts())
    .slice(0, 3)
    .map((s) => s.replace(/\s+/g, ' '))
    .join(' || '),
);
// passo 3
const fr = await rowLoc('Frutta', 0);
await setQty('Frutta', '2 porzioni');
await page.waitForTimeout(150);
console.log('passo3 colonna ≈ g:', await fr.locator('.c-g').innerText());
console.log('passo3 totale:', await total());
// passo 4
const lunch = await page.evaluate(() => {
  const i = [...document.querySelectorAll('.blist[data-container="plan"] > .block > .block-head input.title-in')].find(
    (x) => x.value === 'Pranzo',
  );
  return i.closest('.block').getAttribute('data-block');
});
const grp = page.locator(`[data-block="${lunch}"]`).locator('.b-exchange').first();
const rowsOf = async () =>
  grp
    .locator('.row')
    .evaluateAll((rs) =>
      rs.map(
        (r) =>
          `${r.querySelector('input[data-cell$=":f"]').value.slice(0, 22)}=${r.querySelector('input[data-cell$=":q"]').value}${r.querySelector('.qty-in').classList.contains('is-auto') ? '*' : ''}`,
      ),
    );
console.log('passo4 prima:', (await rowsOf()).join(' | '));
const tBefore = await total();
const q0 = grp.locator('input[data-cell$=":q"]').first();
await q0.click();
await q0.fill('80');
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
console.log('passo4 dopo :', (await rowsOf()).join(' | '));
console.log('passo4 totale', tBefore, '->', await total());
// passo 5
await page.getByRole('tab', { name: 'Paziente' }).click();
await page.waitForTimeout(300);
const txt = await page.locator('.paper, .patient, main').first().innerText();
console.log('passo5 vista paziente contiene kcal/proteine?', /kcal|proteine|carboidrati|lipidi|\bP\s*\d/i.test(txt));
console.log(
  'passo5 bottoni:',
  (await page.locator('button').allInnerTexts()).filter((t) => /PDF/i.test(t)).join(' | '),
);
console.log('errori console:', h.errors);
await h.close();
