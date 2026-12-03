// Prova della guida alla prima apertura: parte da sola, si segue fino a «Inizia», non ricompare, si riapre con «Guida», il riquadro resta nello schermo (anche su telefono).
// Uso: node build.mjs && node tools/prova-guida.mjs   (le schermate vanno in $SHOTS o nella cartella temporanea)
import { chromium } from 'playwright-core';
import { APP_URL, shot } from './_percorsi.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const url = APP_URL;
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.tour-pop', { timeout: 4000 });
console.log('home tour auto:', await page.locator('.tour-step').innerText());
await page.screenshot({ path: shot('tour-1.png') });
while ((await page.locator('.tour-foot .primary').innerText()) !== 'Inizia')
  await page.getByRole('button', { name: 'Avanti' }).click();
console.log(
  'ultimo passo:',
  await page.locator('.tour-step').innerText(),
  '|',
  await page.locator('.tour-pop h3').innerText(),
);
await page.screenshot({ path: shot('tour-ultimo.png') });
await page.getByRole('button', { name: 'Inizia' }).click();
console.log('closed:', (await page.locator('.tour').count()) === 0);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.home');
await page.waitForTimeout(900);
console.log('not shown again:', (await page.locator('.tour').count()) === 0);
await page.getByRole('button', { name: 'Guida' }).click();
console.log('manual guide:', (await page.locator('.tour').count()) === 1);
await page.keyboard.press('Escape');
// crea scheda -> tour editor
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
await page
  .locator('.pcard')
  .first()
  .getByRole('button', { name: /Usa questo/ })
  .click();
await page.waitForSelector('.weekbar', { timeout: 5000 }).catch(async () => {
  console.log('no editor yet; buttons:', await page.locator('.pcard button').allInnerTexts());
});
await page.waitForSelector('.tour-pop', { timeout: 4000 });
const seen = [];
for (let i = 0; i < 8; i++) {
  seen.push(await page.locator('.tour-pop h3').innerText());
  const r = await page.locator('.tour-pop').boundingBox();
  if (r.x < 0 || r.y < 0 || r.x + r.width > 1440 || r.y + r.height > 900) console.log('POP OUT OF VIEW', i, r);
  if (i === 3) await page.screenshot({ path: shot('tour-e4.png') });
  const btn = page.locator('.tour-foot .primary');
  const t = await btn.innerText();
  await btn.click();
  if (t === 'Inizia') break;
}
console.log('editor steps:', seen);
// mobile
const m = await browser.newContext({ viewport: { width: 390, height: 780 } });
const mp = await m.newPage();
await mp.route(/fonts\./, (r) => r.abort());
await mp.goto(url, { waitUntil: 'domcontentloaded' });
await mp.waitForSelector('.tour-pop');
await mp.getByRole('button', { name: 'Avanti' }).click();
await mp.waitForTimeout(200);
const b = await mp.locator('.tour-pop').boundingBox();
console.log('mobile pop in view:', b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 780);
await mp.screenshot({ path: shot('tour-m.png') });
console.log('errors:', errors);
await browser.close();
