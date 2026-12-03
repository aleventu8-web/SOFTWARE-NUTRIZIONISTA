// Prova rapida: il programma compilato (dist/index.html) si apre, mostra l'elenco dei protocolli e non scrive errori in console.
// Uso: node build.mjs && node tools/prova-apertura.mjs
import { chromium } from 'playwright-core';
import { APP_URL, shot } from './_percorsi.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text());
});
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.home');
console.log('cards:', await page.locator('.pcard').count());
console.log('h1:', await page.locator('.home h1').innerText());
await page.screenshot({ path: shot('01-home.png'), fullPage: true });
console.log('errors:', errors);
await browser.close();
