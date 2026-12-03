// Schermo del telefono e piccoli difetti trovati nel controllo del 3/12/2026 (dist-studio/): la cartella del paziente resta
// nello schermo (schede che scorrono di lato, anamnesi e misurazioni senza colonne più larghe del telefono); nel Fatturato la
// soglia non ha le iniziali maiuscole e il riassunto delle impostazioni vuote non mostra trattini; la dieta aperta da sola nella
// versione per il web non cerca il service worker che non c'è. Persona inventata: «Rossi Mario».
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { root, out } from './paths.mjs';

const dist = path.join(root, 'dist-studio');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' };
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

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  locale: 'it-IT',
  timezoneId: 'Europe/Rome',
});
await ctx.addInitScript(() => {
  if (localStorage.getItem('test.seeded')) return;
  localStorage.setItem('test.seeded', '1');
  localStorage.setItem('studio.setup.v1', '1');
  localStorage.setItem('studio.prac.v1', JSON.stringify({ name: 'Dott. Prova', studio: 'Studio Test' }));
  for (const k of ['home', 'folder', 'lib', 'profile', 'agenda', 'mkt', 'fatt'])
    localStorage.setItem('studio.tour.' + k, '1');
  localStorage.setItem(
    'studio.patients.v1',
    JSON.stringify([
      { id: 'pz1', surname: 'Rossi', first: 'Mario', createdAt: 1700000000000, updatedAt: 1700000000000 },
    ]),
  );
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errors.push(m.text()));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
// elementi visibili che escono a destra dello schermo, senza contare quelli dentro un contenitore che scorre di lato
const outside = () =>
  page.evaluate(() => {
    const W = window.innerWidth;
    const scrolls = (el) => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a).overflowX;
        if (o === 'auto' || o === 'scroll') return true;
      }
      return false;
    };
    return [...document.querySelectorAll('.page *')]
      .filter((el) => !(el instanceof SVGElement))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > W + 2 && !scrolls(el);
      })
      .map((el) => String(el.className || el.tagName).slice(0, 30));
  });

await page.goto(url);
await page.waitForSelector('[data-pid="pz1"]');
await page.click('[data-pid="pz1"]');
await page.waitForSelector('[data-tab="anam"]');
await page.waitForTimeout(500);
let o = await outside();
ok(o.length === 0, `A. anamnesi sul telefono: niente esce dallo schermo (${o.slice(0, 3).join(', ')})`);
ok(
  await page.evaluate(() => getComputedStyle(document.querySelector('.ftabs')).overflowX === 'auto'),
  'A2. le schede della cartella scorrono di lato',
);
await page.screenshot({ path: path.join(out, 'telefono-cartella.png') });
await page.click('[data-tab="meas"]');
await page.waitForTimeout(500);
o = await outside();
ok(o.length === 0, `A3. misurazioni sul telefono: niente esce dallo schermo (${o.slice(0, 3).join(', ')})`);

// Fatturato: impostazioni vuote di serie
await page.setViewportSize({ width: 1280, height: 900 });
await page.click('[data-nav-menu]');
await page.click('[data-go="fatt"]');
await page.waitForSelector('[data-fatt="settings"]');
ok(
  (await page
    .locator('.mc-meter .mm-h span')
    .first()
    .evaluate((e) => getComputedStyle(e).textTransform)) === 'none',
  'B. «Soglia del regime forfettario» senza iniziali maiuscole (lo stile del calendario dell’agenda non la tocca)',
);
const sum = await page.locator('[data-tax-toggle] .muted').innerText();
ok(sum === 'Forfettario · da completare', `B2. riassunto delle impostazioni vuote senza trattini («${sum}»)`);
await page.click('[data-tax-toggle]');
await page.selectOption('[data-tax="regime"]', 'ord');
ok(
  /anche dal reddito/.test(
    await page
      .locator('[data-fatt="spese"] .hint, [data-fatt] .hint')
      .allInnerTexts()
      .then((a) => a.join(' ')),
  ),
  'B3. nell’ordinario le spese riducono anche il reddito (testo d’aiuto giusto)',
);

// dieta aperta da sola nella versione per il web: nessun service worker cercato (e quindi nessun errore 404)
errors.length = 0;
await page.goto(url + 'diet/index.html');
await page.waitForSelector('[data-proto]');
await page.waitForTimeout(800);
ok(
  !errors.some((e) => /ServiceWorker|fetching the script/i.test(e)) &&
    (await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)) === 0,
  'C. dieta da sola nella versione per il web: nessun service worker cercato',
);

ok(errors.length === 0, 'nessun errore nella pagina' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
