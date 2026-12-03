// Versione da vendere (dist-studio-vendita/, `npm run build:vendita`): nessun protocollo di Alessio nei file (dieta e allenamento),
// solo i protocolli di esempio, che si usano davvero (dieta con pasti e scambi, programma con due sedute). Nella sua versione
// (dist-studio/) ci sono i suoi protocolli e in più gli esempi. Persona inventata: «Rossi Mario».
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';

let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const MINE = [
  'Mediterranea 1300 kcal',
  'Bodybuilding 1',
  'Chetogenica · fase 1',
  'FODMAP · fase 1',
  'Endurance"',
  'PPL 6 sett',
  'UL + Full Body 3 sett',
  'PPL + UL 5 sett',
  'Upper/Lower 4 sett',
  'Full Body 1/2 sett',
  'in cut i carbo',
];
const files = (d) =>
  fs
    .readdirSync(d, { recursive: true })
    .map((f) => path.join(d, f))
    .filter((f) => fs.statSync(f).isFile() && /\.(html|json)$/.test(f));
const has = (d, s) => files(d).some((f) => fs.readFileSync(f, 'utf8').includes(s));
const V = path.join(root, 'dist-studio-vendita');
const S = path.join(root, 'dist-studio');
ok(fs.existsSync(path.join(V, 'index.html')), 'A. la versione da vendere è compilata');
const leak = MINE.filter((s) => has(V, s));
ok(
  !leak.length,
  'A2. nessun protocollo di Alessio nei file della versione da vendere' + (leak.length ? ': ' + leak.join(', ') : ''),
);
ok(
  has(V, 'Esempio · Mediterranea') && has(V, 'Full Body 2 volte a settimana'),
  'A3. ci sono i due protocolli di esempio',
);
ok(
  MINE.slice(0, 4).every((s) => has(S, s)) && has(S, 'Esempio · Mediterranea'),
  'A4. nella versione di Alessio restano i suoi protocolli (più gli esempi)',
);
const diet = JSON.parse(fs.readFileSync(path.join(V, 'diet/data/protocols.json'), 'utf8'));
ok(diet.length === 1 && diet[0].id === 'esempio-mediterranea', 'A5. dieta: un solo protocollo, l’esempio');

const serve = (dist) =>
  http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    const p = path.join(dist, u === '/' ? 'index.html' : u);
    if (!p.startsWith(dist) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
      res.writeHead(404);
      res.end('nf');
      return;
    }
    res.writeHead(200, {
      'content-type': p.endsWith('.html')
        ? 'text/html; charset=utf-8'
        : p.endsWith('.json')
          ? 'application/json'
          : 'application/octet-stream',
    });
    fs.createReadStream(p).pipe(res);
  });
const server = serve(V);
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'it-IT' });
await ctx.addInitScript(() => {
  if (localStorage.getItem('test.seeded')) return;
  localStorage.setItem('test.seeded', '1');
  localStorage.setItem('studio.setup.v1', '1');
  localStorage.setItem('studio.prac.v1', JSON.stringify({ name: 'Dott. Prova' }));
  for (const k of ['home', 'folder', 'lib']) localStorage.setItem('studio.tour.' + k, '1');
  localStorage.setItem('schede.v1.tour.home', '1');
  localStorage.setItem('schede.v1.tour.editor', '1');
  localStorage.setItem(
    'studio.patients.v1',
    JSON.stringify([{ id: 'a', surname: 'Rossi', first: 'Mario', createdAt: 1, updatedAt: 1 }]),
  );
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.locator('[data-pid="a"]').getByRole('button', { name: /Dieta/ }).click();
const dh = page.frameLocator('iframe[data-app="diet"]');
await dh.locator('[data-proto="esempio-mediterranea"]').waitFor({ timeout: 30000 });
ok((await dh.locator('[data-proto]').count()) === 1, 'B. dieta: nella scelta del protocollo c’è solo l’esempio');
await dh.locator('[data-proto="esempio-mediterranea"] button:has-text("Usa questo protocollo")').click();
await dh.locator('.row').first().waitFor({ timeout: 15000 });
const txt = await dh.locator('body').innerText();
ok(
  /Colazione/.test(txt) && /Pranzo/.test(txt) && /Cena/.test(txt) && /Carboidrati/.test(txt),
  'B2. il piano di esempio si apre con colazione, pranzo, cena e scambi',
);
await page.click('[data-crumb-folder]');
await page.click('[data-leave-do="discard"]').catch(() => {});
await page.click('.back');
await page
  .locator('[data-pid="a"]')
  .getByRole('button', { name: /Allenamento/ })
  .click();
const fh = page.frameLocator('iframe[data-app="train"]');
await fh.locator('.pcard').first().waitFor({ timeout: 30000 });
const cards = await fh.locator('.pcard[data-proto]').allInnerTexts();
ok(
  cards.length === 2 && /Esempio · Full Body/.test(cards.join(' ')) && /Scheda vuota/.test(cards.join(' ')),
  'C. allenamento: solo l’esempio e la scheda vuota (' + cards.length + ')',
);
await fh
  .locator('.pcard', { hasText: 'Esempio' })
  .getByRole('button', { name: /Usa questo/ })
  .click();
await fh.locator('.topbar').waitFor({ timeout: 15000 });
await fh.locator('[data-step="pro"]').click(); // un programma nuovo si apre dal passo 1: le sedute sono al passo 2
await fh.locator('[data-view=pro]').waitFor({ timeout: 15000 });
const t2 = await fh.locator('body').innerText();
ok(/FULL BODY A/i.test(t2) && /Squat/i.test(t2), 'C2. il programma di esempio si apre con le sue sedute');
ok(errors.length === 0, 'D. nessun errore' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
