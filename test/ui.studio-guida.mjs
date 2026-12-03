// Guida iniziale dello Studio: si apre da sola la prima volta sull'elenco pazienti e nella cartella, ogni passo legato a una parte della pagina
// la evidenzia davvero (nessun passo «perso» al centro), i testi parlano delle cose che ci sono (profilo, agenda, filtri, schede della cartella),
// la guida si rivede dal menu e un passo legato a una parte che non c'è (elenco vuoto) viene saltato.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
  locale: 'it-IT',
  timezoneId: 'Europe/Rome',
});
// pdfmake nel pacchetto da pubblicare viene da cdnjs: qui si serve la stessa versione dai file di dist/vendor
await ctx.route('https://cdnjs.cloudflare.com/**', (route) => {
  const f = path.join(root, 'dist/vendor', path.basename(new URL(route.request().url()).pathname));
  if (fs.existsSync(f)) route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) });
  else route.abort();
});
// Dati di partenza (solo alla prima apertura: dopo la ricarica restano quelli salvati dal programma). Le «sentinelle» servono a riconoscere i testi
// riservati dentro i file scaricati.
const SENTINELLA_RISERVATA = 'RISERVATA-ZZ';
const SENTINELLA_IMPORTANTE = 'IMPORTANTE-ZZ';
await ctx.addInitScript(() => {
  if (localStorage.getItem('test.seeded')) return;
  localStorage.setItem('test.seeded', '1');
  const L = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  localStorage.setItem('studio.setup.v1', '1');
  L('studio.prac.v1', {
    name: 'Dott. Prova',
    title: 'Biologo Nutrizionista',
    studio: 'Studio Test',
    contact: '020000000',
  });

  for (const k of ['home', 'homeE', 'libE', 'editor', 'client', 'weeks', 'exercises'])
    localStorage.setItem('schede.v1.tour.' + k, 'true');
  for (const k of ['home', 'work', 'patient', 'week', 'foods']) localStorage.setItem('sd.tour.' + k, '1');
  L('studio.patients.v1', [
    {
      id: 'pz1',
      surname: 'Rossi',
      first: 'Mario',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      meas: { v: 1, rows: [{ id: 'm1', d: '2026-10-01', v: { peso: 82.4, glicemia: 98 } }] },
    },
  ]);
  L('sd.prot.hidden.v1', ['med-1300']); // un elemento della libreria (protocollo di serie nascosto), per provare la copia della libreria
});

const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text());
});
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
// percorre la guida aperta: per ogni passo titolo, «Passo i di n» e se c'è l'evidenziazione
const walk = async () => {
  const seen = [];
  for (let k = 0; k < 30; k++) {
    await page.waitForSelector('.tour-pop');
    const step = await page.locator('.tour-step').innerText();
    const title = await page.locator('.tour-pop h3').innerText();
    const hole = (await page.locator('.tour-hole').count()) > 0;
    const body = await page.locator('.tour-pop p').innerText();
    seen.push({ step, title, hole, body });
    if (process.env.DBG) console.log(step, title, hole);
    const m = step.match(/Passo (\d+) di (\d+)/i);
    const btn = page.locator('.tour-foot .btn.primary');
    await btn.click();
    await page.waitForTimeout(150);
    if (m && m[1] === m[2]) break;
  }
  return seen;
};

await page.goto(url);
await page.waitForSelector('.tour-pop', { timeout: 15000 });
await page.screenshot({ path: path.join(out, 'guida-home.png') });
const home = await walk();
ok(home.length === 10, `A. guida iniziale: ${home.length} passi`);
ok(home[0].title === 'Benvenuto in Software Coach' && !home[0].hole, 'B. si apre con il benvenuto');
ok(
  home.slice(1, 9).every((s) => s.hole),
  'C. ogni passo legato a una parte della pagina la evidenzia: ' +
    home
      .filter((s) => !s.hole)
      .map((s) => s.title)
      .join(', '),
);
const allHome = home.map((s) => s.title + ' ' + s.body).join(' ');
for (const w of [
  'profilo',
  'Agenda',
  'Ctrl+K',
  'Apri un file',
  'Da ricontrollare',
  'In lavorazione',
  'Libreria',
  'Cestino',
  'password',
  'anamnesi',
])
  ok(allHome.toLowerCase().includes(w.toLowerCase()), `D. la guida parla di «${w}»`);
ok(home[home.length - 1].title === 'Come si lavora con un paziente', 'E. chiude con il percorso di lavoro');
ok((await page.locator('.tour-pop').count()) === 0, 'F. finita la guida, si chiude');
ok(
  (await page.evaluate(() => window.__kv.getItem('studio.tour.home') || localStorage.getItem('studio.tour.home'))) ===
    '1',
  'G. la guida è segnata come vista',
);

// cartella: guida delle schede
await page.click('[data-pid="pz1"]');
await page.waitForSelector('.tour-pop', { timeout: 15000 });
const folder = await walk();
ok(folder.length === 11, `H. guida della cartella: ${folder.length} passi`);
ok(
  folder.slice(1).every((s) => s.hole),
  'I. ogni scheda della cartella è evidenziata: ' +
    folder
      .filter((s, i) => i && !s.hole)
      .map((s) => s.title)
      .join(', '),
);
const titles = folder.map((s) => s.title);
for (const t of ['Anamnesi', 'Controllo', 'Misurazioni', 'Dieta', 'Allenamento', 'Andamento', 'PDF'])
  ok(titles.includes(t), `J. la guida della cartella spiega «${t}»`);

// la guida si rivede dal menu; con l'elenco vuoto il passo dell'elenco viene saltato
await page.click('.back');
await page.waitForSelector('[data-tour="search"]');
await page.evaluate(() => {
  window.__kv.setItem('studio.patients.v1', '[]');
});
await page.reload();
await page.waitForSelector('[data-tour="search"]');
await page.click('[data-tour="nav-me"]');
await page.getByText('Rivedi la guida iniziale').click();
await page.waitForSelector('.tour-pop');
const empty = await walk();
ok(
  empty.length >= 7 && empty.length < 10 && empty.every((s, i) => i === 0 || i === empty.length - 1 || s.hole),
  `K. elenco vuoto: ${empty.length} passi, tutti evidenziati (saltati quelli senza la loro parte)`,
);

ok(errors.length === 0, 'L. nessun errore' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
console.log(fails ? `\n${fails} controlli falliti` : '\nTutto OK');
process.exit(fails ? 1 : 0);
