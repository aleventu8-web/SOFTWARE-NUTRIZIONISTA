// Prova rapida: da un protocollo si crea il programma di un cliente (si apre al passo 1), si passa al passo 2 · Sedute
// e si guardano sedute, righe e la tabella della progressione (passo 3), senza errori in console.
// Uso: node build.mjs && node tools/prova-editor.mjs
import { chromium } from 'playwright-core';
import { APP_URL, shot } from './_percorsi.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page = await ctx.newPage();
await page.addInitScript(() => {
  try {
    localStorage.setItem('schede.v1.tour.home', 'true');
    localStorage.setItem('schede.v1.tour.editor', 'true');
    localStorage.setItem('schede.v1.tour.weeks', 'true');
  } catch (e) {}
});
const errors = [];
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type()) && !/ERR_FAILED/.test(m.text())) errors.push(m.type() + ': ' + m.text());
});
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.home');
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
const card = page.locator('.pcard', { hasText: 'Upper/Lower 4 sett' });
await card.getByRole('button', { name: /Usa questo/ }).click();
await page.waitForSelector('[data-view=program]');
await page.screenshot({ path: shot('01-programma.png'), fullPage: false });
await page.click('[data-step="pro"]');
await page.waitForSelector('[data-view=pro]');
console.log('sessions:', await page.locator('.sess-name').evaluateAll((els) => els.map((e) => e.value)));
console.log('rows in session 1:', await page.locator('.sess').first().locator('.row').count());
console.log('first row name:', await page.locator('.sess').first().locator('.nm').first().innerText());
await page.screenshot({ path: shot('02-sedute.png'), fullPage: false });
await page.click('[data-step="weeks"]');
await page.waitForSelector('[data-ptable]');
console.log('progression rows:', await page.locator('[data-pt-row]').count());
await page.screenshot({ path: shot('03-progressione.png'), fullPage: false });
console.log('errors:', errors);
await browser.close();
