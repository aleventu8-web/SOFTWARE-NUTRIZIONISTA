// Archivio dei dati nel browser (src/kv.js, dist-studio/): i dati salvati in localStorage passano in IndexedDB al primo avvio e
// localStorage si libera; nomi delle chiavi invariati; un valore vuoto scritto da una versione vecchia non cancella i dati veri;
// le modifiche arrivano alle altre pagine aperte; ci stanno dati più grandi dei 5 MB di localStorage; se IndexedDB non funziona
// si resta su localStorage. Persona inventata: «Rossi Mario».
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

const PAZ = [{ id: 'a', surname: 'Rossi', first: 'Mario', createdAt: 1700000000000, updatedAt: 1700000000000 }];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const seed = (paz) => {
  if (localStorage.getItem('test.seeded')) return;
  localStorage.setItem('test.seeded', '1');
  localStorage.setItem('studio.setup.v1', '1');
  localStorage.setItem('studio.prac.v1', JSON.stringify({ name: 'Dott. Prova', studio: 'Studio Test' }));
  for (const k of ['home', 'folder', 'lib']) localStorage.setItem('studio.tour.' + k, '1');
  localStorage.setItem('studio.patients.v1', JSON.stringify(paz));
};
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
};
const ready = (p) => p.waitForSelector('[data-pid="a"]', { timeout: 30000 });
const idbGet = (p, k) =>
  p.evaluate(
    (key) =>
      new Promise((res) => {
        const r = indexedDB.open('software-coach');
        r.onsuccess = () => {
          const g = r.result.transaction('kv').objectStore('kv').get(key);
          g.onsuccess = () => {
            res(g.result === undefined ? null : g.result);
            r.result.close();
          };
        };
      }),
    k,
  );

// A. passaggio da localStorage a IndexedDB
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'it-IT' });
await ctx.addInitScript(seed, PAZ);
const page = await ctx.newPage();
watch(page);
await page.goto(url);
await ready(page);
ok((await page.evaluate(() => window.__kv.mode)) === 'idb', 'A. i dati stanno in IndexedDB');
ok(
  (await page.evaluate(() => localStorage.getItem('studio.patients.v1'))) === null &&
    (await page.evaluate(() => localStorage.getItem('test.seeded'))) === '1',
  'A2. localStorage si libera delle chiavi del programma (le altre restano)',
);
ok(
  JSON.parse(await idbGet(page, 'studio.patients.v1'))[0].surname === 'Rossi',
  'A3. stessa chiave in IndexedDB, con i pazienti',
);

// B. i dati restano dopo aver ricaricato; una scrittura arriva in IndexedDB
await page.evaluate(() =>
  window.__kv.setItem('studio.prac.v1', JSON.stringify({ name: 'Dott. Prova', studio: 'Studio Nuovo' })),
);
await page.reload();
await ready(page);
ok(
  JSON.parse(await page.evaluate(() => window.__kv.getItem('studio.prac.v1'))).studio === 'Studio Nuovo',
  'B. le modifiche restano dopo aver ricaricato la pagina',
);

// C. un valore vuoto lasciato in localStorage (versione vecchia) non cancella i pazienti
await page.evaluate(() => localStorage.setItem('studio.patients.v1', '[]'));
await page.reload();
await ready(page);
ok(
  JSON.parse(await page.evaluate(() => window.__kv.getItem('studio.patients.v1'))).length === 1,
  'C. «[]» rimasto in localStorage non ricopre i pazienti',
);

// D. le altre pagine aperte (anche i riquadri) ricevono le modifiche
const page2 = await ctx.newPage();
watch(page2);
await page2.goto(url);
await ready(page2);
await page2.evaluate(() =>
  window.__kv.setItem(
    'studio.patients.v1',
    JSON.stringify([
      ...JSON.parse(window.__kv.getItem('studio.patients.v1')),
      { id: 'b', surname: 'Verdi', first: 'Anna' },
    ]),
  ),
);
await page.waitForSelector('[data-pid="b"]', { timeout: 10000 }).catch(() => {});
ok((await page.locator('[data-pid="b"]').count()) === 1, 'D. un paziente aggiunto in un’altra scheda compare subito');
await page2.close();

// E. più spazio di localStorage: 8 milioni di caratteri si salvano e restano
await page.evaluate(() => window.__kv.setItem('sd.notes.v1', JSON.stringify(['x'.repeat(8000000)])));
await page.reload();
await ready(page);
ok(
  (await page.evaluate(() => (window.__kv.getItem('sd.notes.v1') || '').length)) > 8000000,
  'E. 8 milioni di caratteri (oltre il limite di localStorage) si salvano',
);
const u = await page.evaluate(() => window.__kv.usage());
ok(
  u.mode === 'idb' && u.bytes > 15000000 && u.pct < 70,
  'E2. lo spazio usato si misura sullo spazio concesso dal browser',
);
await page.evaluate(() => window.__kv.removeItem('sd.notes.v1'));
await ctx.close();

// G. modifica e pagina chiusa subito: non si perde (registro temporaneo in localStorage, poi ripreso)
const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'it-IT' });
await ctx3.addInitScript(seed, PAZ);
const p4 = await ctx3.newPage();
watch(p4);
await p4.goto(url);
await ready(p4);
await p4.evaluate(() => {
  window.__kv.setItem('studio.prac.v1', JSON.stringify({ name: 'Dott. Prova', studio: 'Subito' }));
  location.reload();
});
await p4.waitForLoadState();
await ready(p4);
ok(
  JSON.parse(await p4.evaluate(() => window.__kv.getItem('studio.prac.v1'))).studio === 'Subito',
  'G. una modifica seguita subito dal ricaricamento non si perde',
);
// scrittura interrotta prima della conferma di IndexedDB: al riavvio si riprende dal registro, che poi si svuota
await p4.evaluate(() =>
  localStorage.setItem(
    'kvj:studio.prac.v1',
    JSON.stringify(JSON.stringify({ name: 'Dott. Prova', studio: 'Ripreso' })),
  ),
);
await p4.reload();
await ready(p4);
ok(
  JSON.parse(await p4.evaluate(() => window.__kv.getItem('studio.prac.v1'))).studio === 'Ripreso' &&
    (await p4.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('kvj:') === 0).length)) === 0,
  'G2. una scrittura interrotta si riprende al riavvio e il registro temporaneo si svuota',
);
await ctx3.close();

// F. IndexedDB non disponibile: si usa localStorage come prima
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'it-IT' });
await ctx2.addInitScript(() => {
  Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
});
await ctx2.addInitScript(seed, PAZ);
const p3 = await ctx2.newPage();
watch(p3);
await p3.goto(url);
await ready(p3);
ok((await p3.evaluate(() => window.__kv.mode)) === 'ls', 'F. senza IndexedDB si resta su localStorage');
ok(
  (await p3.evaluate(() => localStorage.getItem('studio.patients.v1'))) !== null,
  'F2. e i dati restano dove erano, senza perdite',
);
await p3.screenshot({ path: path.join(out, 'archivio-ls.png') });
await ctx2.close();

ok(errors.length === 0, 'nessun errore nella pagina' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
