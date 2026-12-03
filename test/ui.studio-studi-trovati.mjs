// Profilo › «I tuoi studi» (dist-studio/): fra gli studi trovati nelle anamnesi, una voce sbagliata (un testo finito per errore nel
// campo «Studio», es. «Cobalamina») si toglie con la ×: la conferma dice in quali anamnesi compare, il campo resta vuoto solo lì,
// le voci giuste restano. Persone inventate: «Rossi Mario», «Bianchi Luca».
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';

const dist = path.join(root, 'dist-studio');
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404);
    res.end('nf');
    return;
  }
  res.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const PAZ = [
  { id: 'a', surname: 'Rossi', first: 'Mario', createdAt: 1, updatedAt: 1, anam: { studio: 'Cobalamina' } },
  { id: 'b', surname: 'Bianchi', first: 'Luca', createdAt: 1, updatedAt: 1, anam: { studio: 'Studio Centro' } },
];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'it-IT' });
await ctx.addInitScript((paz) => {
  if (localStorage.getItem('test.seeded')) return;
  localStorage.setItem('test.seeded', '1');
  localStorage.setItem('studio.setup.v1', '1');
  localStorage.setItem(
    'studio.prac.v1',
    JSON.stringify({ name: 'Dott. Prova', studios: [{ id: 's1', name: 'Studio Nord' }] }),
  );
  for (const k of ['home', 'folder', 'lib', 'profile']) localStorage.setItem('studio.tour.' + k, '1');
  localStorage.setItem('studio.patients.v1', JSON.stringify(paz));
  localStorage.setItem('anam.custom.v1', JSON.stringify({ studios: ['Cobalamina'], sources: [] }));
}, PAZ);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
await page.goto(url);
await page.click('[data-nav-menu]');
await page.click('[data-go="profile"]');
await page.waitForSelector('[data-found-studios]');
ok(
  (await page.locator('[data-add-found]').count()) === 2,
  'A. nelle anamnesi ci sono anche «Cobalamina» e «Studio Centro»',
);
await page.click('[data-drop-found="Cobalamina"]');
ok(
  /Rossi Mario/.test(await page.locator('.modal').innerText()) &&
    !/Bianchi/.test(await page.locator('.modal').innerText()),
  'B. la conferma dice in quale anamnesi compare',
);
await page.locator('.modal').getByRole('button', { name: 'Togli', exact: true }).click();
await page.waitForFunction(() => !document.querySelector('[data-add-found="Cobalamina"]'));
const st = await page.evaluate(() => ({
  p: JSON.parse(localStorage.getItem('studio.patients.v1')),
  c: JSON.parse(localStorage.getItem('anam.custom.v1')),
}));
ok(
  st.p.find((x) => x.id === 'a').anam.studio === '' && st.p.find((x) => x.id === 'b').anam.studio === 'Studio Centro',
  'C. tolto solo dall’anamnesi di Rossi Mario; Studio Centro resta',
);
ok(
  !st.c.studios.includes('Cobalamina') && (await page.locator('[data-add-found="Studio Centro"]').count()) === 1,
  'C2. tolto anche dalle voci scritte a mano; l’altra voce si può ancora aggiungere',
);
ok(errors.length === 0, 'D. nessun errore' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
