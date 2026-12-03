// Cestino dello Studio (dist-studio/): eliminare una dieta o un programma li sposta nel cestino (non li cancella), la cartella lo dice,
// dal menu «Cestino» si ripristinano nella cartella o si cancellano; le voci più vecchie di 15 giorni spariscono da sole.
// Serve dist-studio/ (lo crea «npm run build:studio»).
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

const now = Date.now();
const PAZ = [{ id: 'a', surname: 'Rossi', first: 'Mario', createdAt: 1700000000000, updatedAt: 1700000000000 }];
const DIET = [
  {
    id: 'pz1',
    name: 'Rossi Mario',
    plans: [
      {
        id: 'd1',
        savedAt: now - 86400000,
        date: '2026-11-20',
        kcal: 1800,
        doc: { id: 'd1', patient: { name: 'Rossi Mario' }, date: '2026-11-20', general: [], plan: [], notes: [] },
      },
    ],
  },
];
const TRAIN = [
  {
    id: 't1',
    date: '2026-11-01',
    protocolName: 'Upper/Lower prova',
    sessions: [],
    client: { surname: 'Rossi', name: 'Mario' },
  },
];
const OLD = [
  {
    id: 'old',
    app: 'diet',
    deletedAt: now - 20 * 86400000,
    who: 'Bianchi Prova',
    label: 'Piano alimentare',
    item: { id: 'zz' },
  },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: 'it-IT',
  timezoneId: 'Europe/Rome',
});
await ctx.addInitScript(
  ([paz, diet, train, old]) => {
    if (localStorage.getItem('test.seeded')) return;
    localStorage.setItem('test.seeded', '1');
    localStorage.setItem('studio.setup.v1', '1');
    localStorage.setItem('studio.prac.v1', JSON.stringify({ name: 'Dott. Prova', studio: 'Studio Test' }));
    for (const k of ['home', 'folder', 'lib']) localStorage.setItem('studio.tour.' + k, '1');
    localStorage.setItem('studio.patients.v1', JSON.stringify(paz));
    localStorage.setItem('sd.pat.v1', JSON.stringify(diet));
    localStorage.setItem('schede.v1.plans', JSON.stringify(train));
    localStorage.setItem('studio.trash.v1', JSON.stringify(old));
  },
  [PAZ, DIET, TRAIN, OLD],
);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const trash = () => page.evaluate(() => JSON.parse(localStorage.getItem('studio.trash.v1') || '[]'));
const yes = (t) => page.locator('.modal').getByRole('button', { name: t, exact: true }).click();

await page.goto(url);
await page.click('[data-pid="a"]');
await page.click('[data-tab="diet"]');
await page.waitForSelector('[data-plans="diet"] .pl-list li');
await page.locator('[data-plans="diet"] .pl-list li .iconbtn').first().click();
await page.getByRole('menuitem', { name: 'Elimina' }).click();
ok(/cestino/.test(await page.locator('.modal').innerText()), 'A. la conferma dice che il piano va nel cestino');
await yes('Elimina');
await page.waitForSelector('[data-folder-trash]');
ok((await page.locator('[data-plans="diet"] .pl-list li').count()) === 0, 'A2. la dieta sparisce dalla cartella');
const t1 = await trash();
ok(
  t1.length === 1 && t1[0].item.id === 'd1' && t1[0].who === 'Rossi Mario',
  'A3. la dieta è nel cestino; la voce scaduta da 20 giorni è stata tolta',
);
ok(
  /1 piano eliminato/.test(await page.locator('[data-folder-trash]').innerText()),
  'A4. la cartella dice che c’è un piano nel cestino',
);

// programma di allenamento
await page.click('[data-tab="train"]');
await page.locator('[data-plans="train"] .pl-list li .iconbtn').first().click();
await page.getByRole('menuitem', { name: 'Elimina' }).click();
await yes('Elimina');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('studio.trash.v1') || '[]').length === 2);
ok(
  (await page.evaluate(() => JSON.parse(localStorage.getItem('schede.v1.plans')).length)) === 0,
  'B. anche il programma va nel cestino',
);

// pagina Cestino dal menu
await page.click('[data-nav-menu]');
await page.click('[data-go="trash"]');
await page.waitForSelector('[data-trash-list]');
const items = await page.locator('[data-trash-list] li').allInnerTexts();
ok(
  items.length === 2 && items.every((x) => /Rossi Mario/.test(x) && /si cancella tra 15 giorni/.test(x)),
  'C. nel cestino i due piani, con i giorni che restano',
);
await page.locator('[data-trash-item="diet"] [data-trash-restore]').click();
await page.waitForFunction(() => JSON.parse(localStorage.getItem('studio.trash.v1')).length === 1);
const dietNow = await page.evaluate(() => JSON.parse(localStorage.getItem('sd.pat.v1')));
ok(
  dietNow[0].plans.some((p) => p.id === 'd1'),
  'C2. «Ripristina» rimette la dieta nella cartella',
);
await page.locator('[data-trash-item="train"] [data-trash-del]').click();
await yes('Elimina per sempre');
await page.waitForSelector('[data-trash-none]');
ok((await trash()).length === 0, 'C3. «Elimina definitivamente» la toglie anche dal cestino');
await page.screenshot({ path: path.join(out, 'studio-cestino.png') });
ok(errors.length === 0, 'D. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
