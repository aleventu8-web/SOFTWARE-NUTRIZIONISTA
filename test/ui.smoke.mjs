// Prova rapida dell'interfaccia in Chrome headless: caricamento, errori in console, calcolo, patient view.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
};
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
const out = path.join(root, 'test/out');
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};

await page.goto(url);
await page.waitForSelector('.topbar', { timeout: 8000 });
await page.waitForSelector('.row');
await page.screenshot({ path: path.join(out, '01-pro.png') });
const kcalText = async () => (await page.locator('.sum-kcal b').first().innerText()).replace(/\./g, '');
console.log('kcal iniziali', await kcalText());
ok(Math.abs(parseFloat(await kcalText()) - 1325) < 3, 'Mediterranea 1300: totale ≈ Excel (1325)');
ok((await page.locator('.row').count()) > 20, 'righe alimento presenti: ' + (await page.locator('.row').count()));
console.log('errori dopo caricamento:', errors);
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
