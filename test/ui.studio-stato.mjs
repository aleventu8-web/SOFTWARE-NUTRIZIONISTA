// Stato delle cartelle nello Studio (dist-studio/): nella cartella si sceglie «Stand by», «Da ricontattare» o «Percorso finito»
// con una nota a fianco; nell'elenco pazienti compaiono stato e nota, ci sono i filtri per stato, e chi è in stand by o ha finito
// non compare più fra quelli senza visita da 2 mesi. Serve dist-studio/ (lo crea «npm run build:studio»).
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

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fa = (g) => iso(new Date(Date.now() - g * 86400000));
const pz = (id, surname, first) => ({
  id,
  surname,
  first,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  meas: { v: 1, rows: [{ id: id + '1', d: fa(120), v: { peso: 70 } }] },
});
const PAZ = [pz('a', 'Rossi', 'Mario'), pz('b', 'Bianchi', 'Prova'), pz('c', 'Verdi', 'Prova')];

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
const reg = () => page.evaluate(() => JSON.parse(localStorage.getItem('studio.patients.v1')));
const setStatus = async (pid, label, note) => {
  await page.click(`[data-pid="${pid}"]`);
  await page.waitForSelector('[data-status-pick]');
  await page.click('[data-status-pick]');
  await page.getByRole('menuitem', { name: label }).click();
  await page.fill('[data-status-in]', note);
  await page.waitForTimeout(700);
  await page.click('.back');
  await page.waitForSelector('[data-pid="a"]');
};

await page.goto(url);
await page.waitForSelector('[data-pid="a"]');
ok(
  /Senza visita da 2 mesi\s*3/.test(await page.locator('[data-filter-late]').innerText()) &&
    !(await page.locator('[data-filter-status]').count()),
  'A. all’inizio tutti in corso: nessun filtro per stato',
);
await setStatus('a', 'Stand by', 'fino a gennaio');
await setStatus('b', 'Percorso finito', 'obiettivo raggiunto');
ok(
  /Senza visita da 2 mesi\s*1/.test(await page.locator('[data-filter-late]').innerText()),
  'B0. stand by e percorso finito esclusi dai «senza visita»',
);
await setStatus('c', 'Da ricontattare', 'chiamare a gennaio');
const r = await reg();
const ra = r.find((p) => p.id === 'a');
ok(
  ra.status === 'standby' && ra.statusNote === 'fino a gennaio' && /^\d{4}-\d\d-\d\d$/.test(ra.statusAt),
  'B. stato, nota e data salvati nel paziente',
);
ok(r.find((p) => p.id === 'b').status === 'done', 'B2. percorso finito salvato');
const rowA = await page.locator('[data-pid="a"]').innerText();
ok(/Stand by/.test(rowA) && /fino a gennaio/.test(rowA), 'C. nell’elenco la riga mostra stato e nota a fianco');
ok(
  !(await page.locator('[data-filter-late]').isEnabled()) &&
    /Senza visita da 2 mesi\s*0/.test(await page.locator('[data-filter-late]').innerText()),
  'C2. anche «da ricontattare» è escluso dai «senza visita»',
);
await page.screenshot({ path: path.join(out, 'studio-stato-tutti.png') });
await page.click('[data-filter-status="done"]');
const ids = await page.$$eval('.plist [data-pid]', (els) => els.map((e) => e.dataset.pid));
ok(ids.join() === 'b', 'D. filtro «Percorso finito»: solo quella cartella');
await page.click('[data-filter-status="recall"]');
const ids2 = await page.$$eval('.plist [data-pid]', (els) => els.map((e) => e.dataset.pid));
ok(ids2.join() === 'c', 'D2. filtro «Da ricontattare»');
await page.screenshot({ path: path.join(out, 'studio-stato.png') });
// si torna «In corso»: la nota resta salvata ma non si vede
await page.click('[data-filter-status="recall"]');
await page.click('[data-pid="a"]');
await page.click('[data-status-pick]');
await page.screenshot({ path: path.join(out, 'studio-stato-cartella.png') });
await page.getByRole('menuitem', { name: 'In corso' }).click();
ok(!(await page.locator('[data-status-in]').count()), 'E. «In corso»: la nota non si mostra più');
await page.reload();
await page.waitForSelector('[data-pid="a"]');
ok(
  (await reg()).find((p) => p.id === 'a').status === '' &&
    !(await page.locator('[data-pid="a"] [data-status-badge]').count()),
  'E2. dopo ricarica la cartella è di nuovo in corso',
);
ok(errors.length === 0, 'F. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
