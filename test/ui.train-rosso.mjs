// Allenamento: rosso delle modifiche. «Nuovo programma da questo» confronta con la scheda di partenza; «Togli il rosso» / «Segna in rosso»; legenda e righe rosse nella vista Paziente; il rosso vecchio non passa alla scheda successiva.
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, out } from './paths.mjs';

// compila l'app di allenamento (con pdfmake in locale) e la serve da una porta libera
const appDir = path.join(root, 'schede-allenamento');
const b = spawnSync('node', ['build.mjs'], { cwd: appDir, encoding: 'utf8' });
if (b.status !== 0) {
  console.log('FAIL compilazione: ' + (b.stderr || b.stdout));
  process.exit(1);
}
const dist = path.join(appDir, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p)) {
    res.writeHead(404);
    res.end('nf');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 1360, height: 1000 },
  acceptDownloads: true,
  locale: 'it-IT',
});
await ctx.addInitScript(() => {
  try {
    for (const k of ['home', 'editor', 'exercises', 'client', 'homeE', 'libE', 'weeks'])
      localStorage.setItem('schede.v1.tour.' + k, 'true');
  } catch (e) {
    /* ignora */
  }
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const ls = (k) => page.evaluate((x) => localStorage.getItem(x), k);
const plans = async () => JSON.parse((await ls('schede.v1.plans')) || '[]');
const prots = async () => JSON.parse((await ls('schede.v1.protocols')) || 'null');
const T = (ms) => page.waitForTimeout(ms);

await page.goto(url);
await page.waitForSelector('.home');
await page.fill('input[placeholder="es. Rossi"]', 'Bianchi');
await page.fill('input[placeholder="es. Mario"]', 'Luca');
await page
  .locator('ul.pgrid > li.pcard[data-proto]')
  .nth(2)
  .locator('button:has-text("Usa questo protocollo")')
  .click();
await page.waitForSelector('[data-view=program]'); // un programma nuovo si apre dal passo 1
await page.click('[data-step="pro"]');
await page.waitForSelector('[data-view=pro]');
await T(900);
ok(
  (await page.locator('[data-changes-card]').count()) === 0 && (await page.locator('.chgw.chg').count()) === 0,
  'A. scheda nuova da protocollo: niente rosso',
);
await page.click('[data-settle]');
await T(600);
// «Nuovo programma da questo»
await page.click('[data-home]');
await page.waitForSelector('.home');
await page.locator('[data-tour="h-recenti"] [aria-label="Azioni programma"]').first().click();
await page.locator('.menu .mi:has-text("Nuovo programma da questo")').click();
await page.waitForSelector('[data-view=pro]');
await T(900);
ok(
  (await page.locator('.chgw.chg').count()) === 0 &&
    (await page.locator('[data-changes-card]').innerText()).includes('0 righe in rosso'),
  "B. nuova scheda dall'ultima: all'inizio niente in rosso",
);
const row0 = () => page.locator('[data-view=pro] .chgw').first();
const reps = row0().locator('.c-reps input');
await reps.click();
await reps.fill('4-6');
await reps.press('Enter');
await T(600);
ok(
  (await row0().getAttribute('data-chg')) === 'changed' && (await page.locator('.chgw.chg').count()) === 1,
  'C. cambio le ripetizioni: quella riga diventa rossa (solo quella)',
);
// togli / segna a mano
await row0().locator('.c-act button[aria-label="Altre azioni"]').first().click();
await page
  .locator('.menu button:has-text("Togli il rosso"), [role=menu] button:has-text("Togli il rosso")')
  .first()
  .click();
await T(400);
ok((await page.locator('.chgw.chg').count()) === 0, 'D. «Togli il rosso» la toglie');
const row2 = page.locator('[data-view=pro] .chgw').nth(2);
await row2
  .locator('button[aria-label="Altre azioni"], button[aria-label="Azioni gruppo"], button[aria-label="Azioni"]')
  .first()
  .click();
await page
  .locator('.menu button:has-text("Segna in rosso"), [role=menu] button:has-text("Segna in rosso")')
  .first()
  .click();
await T(400);
ok((await row2.getAttribute('data-chg')) === 'manual', 'E. «Segna in rosso» su una riga non cambiata');
// passo 4 · Consegna
await page.click('[data-step="patient"]');
await T(800);
const html = await page.evaluate(() => {
  const f = document.querySelector('.cs') || document.querySelector('iframe');
  return f ? (f.tagName === 'IFRAME' ? f.contentDocument.body.innerHTML : f.innerHTML) : '';
});
ok(html.includes('pd-legend') && /class="[^"]*chg/.test(html), 'F. Consegna: legenda e righe in rosso');
await page.click('[data-step="pro"]');
await T(300);
// nascondi il rosso
await page.click('[data-changes-toggle]');
await T(400);
ok(
  (await page.locator('.chgw.chg').count()) === 0 &&
    (await page.locator('[data-changes-card]').innerText()).includes('nascosto'),
  'G. «Nascondi il rosso» lo toglie dappertutto',
);
await page.click('[data-changes-toggle]');
await T(400);
ok((await page.locator('.chgw.chg').count()) === 1, 'H. «Mostra il rosso» lo rimette');
// salvo e riparto: il rosso vecchio non passa
await page.click('[data-settle]');
await T(600);
await page.click('[data-home]');
await page.waitForSelector('.home');
await page.locator('[data-tour="h-recenti"] [aria-label="Azioni programma"]').first().click();
await page.locator('.menu .mi:has-text("Nuovo programma da questo")').click();
await page.waitForSelector('[data-view=pro]');
await T(900);
const P = await plans();
ok(
  P.length === 3 &&
    (await page.locator('.chgw.chg').count()) === 0 &&
    (await page.locator('[data-view=pro] .chgw').first().locator('.c-reps input').inputValue()).includes('4'),
  "I. scheda successiva: parte dall'ultima salvata (4-6) senza il rosso vecchio",
);
ok(errors.length === 0, 'Z. nessun errore in console' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
server.close();
console.log(fails ? `ui.train-rosso: ${fails} controlli falliti` : 'ui.train-rosso: tutto ok');
process.exit(fails ? 1 : 0);
