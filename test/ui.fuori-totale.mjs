// Dieta: un pasto o uno spuntino si tiene fuori dal totale giornaliero con la spunta nel riquadro «Per pasto» o dal menu ⋯ del blocco
// (pasti, spuntini con alternative, gruppi di scambio): il totale scende esattamente dei suoi valori, si vede cosa è fuori e si rimette.
import { launch } from './harness.mjs';

const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
await page.waitForSelector('.summary [data-in-total]');
const num = (s) => Number(String(s).replace(/\./g, '').replace(',', '.'));
const day = async () => num(await page.locator('.sum-kcal b').innerText());
const before = await day();
const rows = page.locator('.summary .meals li');
const n = await rows.count();
ok(n >= 4, `A. «Per pasto» con le spunte: ${n} righe`);
// lo spuntino (o, se non c'è, il secondo blocco) esce dal totale
let idx = 1;
for (let i = 0; i < n; i++) if (/spuntino|merenda/i.test(await rows.nth(i).locator('.ml-t').innerText())) idx = i;
const row = rows.nth(idx);
const name = await row.locator('.ml-t').innerText();
const kcal = num(await row.locator('.ml-k').innerText());
const id = await row.locator('[data-in-total]').getAttribute('data-in-total');
await row.locator('[data-in-total]').click();
await page.waitForTimeout(300);
const after = await day();
ok(Math.abs(before - kcal - after) <= 1, `B. «${name}» fuori dal totale: ${before} → ${after} kcal (−${kcal})`);
ok(
  /Fuori dal totale:/.test(await page.locator('[data-sum-out]').innerText()),
  'C. sotto il totale si legge cosa è fuori',
);
ok(
  (await page.locator(`#blk-${id}.excluded [data-excluded-hint]`).count()) === 1,
  'D. il blocco nel piano dice che è fuori dal totale',
);
// si rimette dal blocco
await page.locator(`#blk-${id} [data-excluded-hint] button`).click();
await page.waitForTimeout(300);
ok(
  (await day()) === before && (await page.locator('[data-sum-out]').count()) === 0,
  'E. «Rimetti nel totale» riporta il totale di prima',
);
// dal menu ⋯ di un altro tipo di blocco (alternative o gruppo di scambio)
const other = page.locator('.block.b-alts, .block.b-exchange').first();
if ((await other.count()) > 0) {
  const oid = (await other.getAttribute('data-block')) || '';
  await other
    .locator(':scope > .block-head [title="Opzioni blocco"], :scope > .block-head [aria-label="Opzioni blocco"]')
    .first()
    .click();
  await page
    .getByText(/Conta nel totale (giornaliero|del pasto)/)
    .first()
    .click();
  await page.waitForTimeout(300);
  ok(
    (await page.locator(`#blk-${oid}.excluded`).count()) === 1 && (await day()) < before,
    'F. anche spuntini con alternative e gruppi di scambio si escludono dal menu ⋯',
  );
} else ok(true, 'F. (nel protocollo di prova non ci sono blocchi con alternative)');
await h.close();
console.log('ui.fuori-totale: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
process.exit(h.fails() ? 1 : 0);
