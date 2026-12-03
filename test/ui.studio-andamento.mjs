// Andamento nello Studio (dist-studio/): il primo grafico mostra nel tempo (asse X) i kg (asse Y) di massa grassa (rossa) e massa
// muscolare (blu). La massa grassa è peso × % di grasso; la muscolare è quella misurata e, se non c'è, la massa magra (detto nella pagina).
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { root, out } from './paths.mjs';

const dist = path.join(root, 'dist-studio');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
};
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404);
    res.end('nf');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;

const pz = (id, surname, first, rows) => ({
  id,
  surname,
  first,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  anam: { sex: 'M' },
  meas: { v: 1, rows },
});
const PAZ = [
  pz('a', 'Rossi', 'Mario', [
    { id: 'a1', d: '2026-05-20', v: { peso: 99, grasso: 25 } },
    { id: 'a2', d: '2026-07-01', v: { peso: 97, grasso: 23 } },
    { id: 'a3', d: '2026-09-10', v: { peso: 96, grasso: 21 } },
  ]),
  pz('b', 'Bianchi', 'Prova', [
    { id: 'b1', d: '2026-05-20', v: { peso: 70, grasso: 20, muscolo: 31 } },
    { id: 'b2', d: '2026-08-01', v: { peso: 71, grasso: 18, muscolo: 32.5 } },
  ]),
  pz('c', 'Verdi', 'Prova', [
    { id: 'c1', d: '2026-05-20', v: { peso: 60 } },
    { id: 'c2', d: '2026-08-01', v: { peso: 59 } },
  ]),
];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  locale: 'it-IT',
  timezoneId: 'Europe/Rome',
});
await ctx.addInitScript((paz) => {
  if (localStorage.getItem('test.seeded')) return;
  localStorage.setItem('test.seeded', '1');
  localStorage.setItem('studio.setup.v1', '1');
  localStorage.setItem('studio.prac.v1', JSON.stringify({ name: 'Dott. Prova', studio: 'Studio Test' }));
  for (const k of ['home', 'folder', 'lib']) localStorage.setItem('studio.tour.' + k, '1');
  localStorage.setItem('studio.patients.v1', JSON.stringify(paz));
}, PAZ);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const open = async (pid) => {
  await page.goto(url);
  await page.click(`[data-pid="${pid}"]`);
  await page.click('[data-tab="track"]');
  await page.waitForSelector('[data-bigchart]');
};
const series = () =>
  page.$$eval('[data-bigchart] [data-bc-series]', (gs) =>
    gs.map((g) => [
      g.dataset.bcSeries,
      (g.querySelector('path') || g.querySelector('circle')).getAttribute('stroke'),
      g.querySelectorAll('[data-pt]').length,
    ]),
  );

await open('a');
const s1 = await series();
ok(
  JSON.stringify(s1.map((x) => x[0])) === '["fatKg","muscKg"]',
  'A. il primo grafico mostra massa grassa e massa muscolare (' + JSON.stringify(s1) + ')',
);
ok(
  s1[0][1] === '#dc2626' && s1[1][1] === '#2563eb' && s1.every((x) => x[2] === 3),
  'A2. grassa in rosso, muscolare in blu, un punto per controllo',
);
const unit = await page
  .locator('[data-bigchart] .bc-unit')
  .first()
  .evaluate((e) => e.textContent);
const ticks = await page.locator('[data-bigchart] .bc-tick').evaluateAll((els) => els.map((e) => e.textContent));
ok(
  unit === 'kg' && ticks.some((t) => /mag/.test(t)) && ticks.some((t) => /set/.test(t)),
  'A3. asse Y in kg, asse X con le date (' + ticks.join(' ') + ')',
);
ok(
  (await page.locator('[data-comp-lean]').isVisible()) &&
    /Massa magra \(kg\)/.test(await page.locator('[data-tile="muscKg"]').innerText()),
  'A4. senza massa muscolare misurata si usa la massa magra, scritto chiaramente',
);
// valori: 99×25% = 24,75 kg di grasso
await page.locator('[data-bigchart] svg').hover({ position: { x: 70, y: 200 } });
const tip = await page.locator('[data-bc-tip]').innerText();
ok(/24,8 kg/.test(tip) && /74,3 kg/.test(tip), 'A5. nel riquadro i kg veri (' + tip.replace(/\n/g, ' ') + ')');
await page.screenshot({ path: path.join(out, 'studio-andamento-comp.png') });
await page.click('[data-tile="peso"]');
ok((await series()).map((x) => x[0]).join() === 'fatKg,muscKg,peso', 'A6. si possono aggiungere altre voci al grafico');

await open('b');
ok(
  /Massa muscolare \(kg\)/.test(await page.locator('[data-tile="muscKg"]').innerText()) &&
    !(await page.locator('[data-comp-lean]').count()),
  'B. con la massa muscolare misurata il grafico usa quella',
);
const tipB = await (async () => {
  await page.locator('[data-bigchart] svg').hover({ position: { x: 70, y: 200 } });
  return page.locator('[data-bc-tip]').innerText();
})();
ok(
  /31 kg|31,0 kg/.test(tipB) && /14 kg|14,0 kg/.test(tipB),
  'B2. muscolare 31 kg e grassa 14 kg al primo controllo (' + tipB.replace(/\n/g, ' ') + ')',
);

await open('c');
ok((await series()).map((x) => x[0]).join() === 'peso', 'C. senza la % di grasso il primo grafico resta il peso');
ok(errors.length === 0, 'D. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
