// Elenco pazienti dello Studio (dist-studio/): il pulsante «Senza visita da 2 mesi» trova chi ha l'ultima misurazione di più di due mesi fa,
// in ordine da chi manca da più tempo; chi non ha misurazioni o le ha recenti non compare. Serve dist-studio/ (lo crea «npm run build:studio»).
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

// date rispetto a oggi, così la prova vale in qualunque giorno
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fa = (giorni) => iso(new Date(Date.now() - giorni * 86400000));
const futuro = iso(new Date(Date.now() + 10 * 86400000));
const pz = (id, surname, first, rows) => ({
  id,
  surname,
  first,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  meas: { v: 1, rows },
});
const PAZ = [
  pz('a', 'Rossi', 'Mario', [
    { id: 'a1', d: fa(200), v: { peso: 80 } },
    { id: 'a2', d: fa(75), v: { peso: 79 } },
  ]), // ultima 75 giorni fa: sì
  pz('b', 'Bianchi', 'Prova', [{ id: 'b1', d: fa(300), v: { peso: 70 } }]), // 300 giorni fa: sì, per primo
  pz('c', 'Verdi', 'Prova', [
    { id: 'c1', d: fa(100), v: { peso: 60 } },
    { id: 'c2', d: fa(20), n: 'controllo' },
  ]), // visita recente (solo note): no
  pz('d', 'Neri', 'Prova', []), // nessuna misurazione: no
  pz('e', 'Gialli', 'Prova', [
    { id: 'e1', d: fa(90), v: { peso: 65 } },
    { id: 'e2', d: fa(5), k: 1 },
    { id: 'e3', d: futuro, v: { peso: 64 } },
  ]), // controllo vuoto e data futura non contano: sì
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

await page.goto(url);
await page.waitForSelector('[data-pid="a"]');
const btn = page.locator('[data-filter-late]');
ok(
  /Senza visita da 2 mesi\s*3/.test(await btn.innerText()),
  'V1. accanto a «Da ricontrollare» c’è «Senza visita da 2 mesi» con il numero dei pazienti (3)',
);
await btn.click();
const ids = await page.$$eval('.plist [data-pid]', (els) => els.map((e) => e.dataset.pid));
ok(
  JSON.stringify(ids) === JSON.stringify(['b', 'e', 'a']),
  `V2. compaiono solo i pazienti senza visita, prima chi manca da più tempo (${ids.join(', ')})`,
);
ok((await page.locator('[data-late-badge]').count()) === 3, 'V3. ogni paziente mostra la data dell’ultima visita');
await page.screenshot({ path: path.join(out, 'studio-senza-visita.png') });
await btn.click();
ok(
  (await page.locator('.plist [data-pid]').count()) === 5 && !(await page.locator('[data-late-badge]').count()),
  'V4. ricliccando il pulsante si torna all’elenco completo',
);
ok(errors.length === 0, 'V5. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
