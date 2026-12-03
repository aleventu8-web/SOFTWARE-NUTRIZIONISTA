// Gruppi di scambio: riga di riferimento, quantità automatiche e valori manuali, cambio del riferimento.
import { launch, out } from './harness.mjs';
const h = await launch();
const { page, ok } = h;
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const total = async () => num(await page.locator('.summary .sum-kcal b').first().innerText());
const lunch = await page.evaluate(() => {
  const i = [...document.querySelectorAll('.blist[data-container="plan"] > .block > .block-head input.title-in')].find(
    (x) => x.value === 'Pranzo',
  );
  return i.closest('.block').getAttribute('data-block');
});
const L = page.locator(`[data-block="${lunch}"]`);
const grp = L.locator('.b-exchange').first();
const rowsOf = async (g) =>
  g.locator('.row').evaluateAll((rs) =>
    rs.map((r) => ({
      name: r.querySelector('[data-cell$=":f"]').value,
      qty: r.querySelector('input[data-cell$=":q"]').value,
      auto: r.querySelector('.qty-in').classList.contains('is-auto'),
      ref: r.classList.contains('is-ref'),
    })),
  );
const before = await rowsOf(grp);
console.log(
  'prima:',
  before.map((r) => `${r.name.slice(0, 18)}=${r.qty}${r.auto ? '*' : ''}${r.ref ? '(rif)' : ''}`).join(' | '),
);
const t0 = await total();
await grp.locator('input[data-cell$=":q"]').first().click();
await grp.locator('input[data-cell$=":q"]').first().fill('80');
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
const after = await rowsOf(grp);
console.log('dopo :', after.map((r) => `${r.name.slice(0, 18)}=${r.qty}${r.auto ? '*' : ''}`).join(' | '));
const pane0 = parseFloat(before[1].qty),
  pane1 = parseFloat(after[1].qty);
ok(
  pane1 > pane0 && Math.abs(pane1 - (pane0 * 80) / 60) <= 3,
  `scambio isocalorico: pane ${pane0} g -> ${pane1} g (atteso ≈ ${((pane0 * 80) / 60).toFixed(0)})`,
);
const t1 = await total();
ok(t1 > t0 + 40, `il totale giornaliero si aggiorna: ${t0} -> ${t1}`);
// fissa manualmente un valore sulla riga "Pane": smette di essere automatico
const paneRow = grp.locator('.row').nth(1).locator('input[data-cell$=":q"]');
await paneRow.click();
await paneRow.fill('100');
await page.keyboard.press('Enter');
await page.waitForTimeout(100);
const a2 = await rowsOf(grp);
ok(a2[1].qty === '100' && !a2[1].auto, `valore manuale fissato sul pane: ${a2[1].qty} (auto=${a2[1].auto})`);
// riga di riferimento: menu riga -> "Imposta come riferimento"
await grp.locator('.row').nth(2).hover();
await grp.locator('.row').nth(2).locator('.c-act .menu button').last().click();
console.log('menu riga:', (await page.locator('.menu-pop .menu-item').allInnerTexts()).join(' | '));
await page.locator('.menu-pop .menu-item', { hasText: 'riferimento' }).first().click();
await page.waitForTimeout(100);
const a3 = await rowsOf(grp);
console.log('nuovo rif:', a3.map((r) => `${r.name.slice(0, 14)}=${r.qty}${r.ref ? '(rif)' : ''}`).join(' | '));
ok(a3[2].ref, 'la riga 3 è la nuova riga di riferimento');
await L.scrollIntoViewIfNeeded();
await page.evaluate((id) => document.querySelector(`[data-block="${id}"]`).scrollIntoView(), lunch);
await h.shot('50-lunch.png');
// dal 27/11/2026 i nutrienti usano sempre i grammi prescritti: niente più tasto per scegliere
ok(
  (await page.getByRole('button', { name: 'Grammi prescritti' }).count()) === 0 &&
    (await page.getByRole('button', { name: 'Grammi esatti' }).count()) === 0,
  'niente tasto «Grammi esatti / prescritti»',
);
// passo di arrotondamento di tutto il gruppo in un clic (1/12/2026)
{
  const g = L.locator('.b-exchange').first();
  const stepBar = g.locator('[data-ex-step]');
  ok(await stepBar.isVisible(), 'passo di arrotondamento nell’intestazione del gruppo');
  await stepBar.locator('[data-step="25"]').click();
  await page.waitForTimeout(150);
  const q = await rowsOf(g);
  const autos = q.filter((r) => r.auto && /^\d+$/.test(r.qty));
  ok(
    autos.length > 0 && autos.every((r) => +r.qty % 25 === 0),
    'con «25» le quantità automatiche del gruppo sono multipli di 25 (' + q.map((r) => r.qty).join(', ') + ')',
  );
  ok(
    await stepBar.locator('[data-step="25"]').evaluate((b) => b.classList.contains('on')),
    'il passo scelto resta evidenziato',
  );
  await g.screenshot({ path: out + '/scambio-arrotonda.png' });
  await stepBar.locator('[data-step="1"]').click();
  await page.waitForTimeout(150);
  const q1 = await rowsOf(g);
  ok(
    q1.some((r) => r.auto && +r.qty % 5 !== 0) || q1.every((r) => +r.qty % 5 === 0),
    'con «1» il gruppo torna al grammo',
  );
}
console.log('errori console:', h.errors);
await h.close();
process.exit(h.fails() ? 1 : 0);
