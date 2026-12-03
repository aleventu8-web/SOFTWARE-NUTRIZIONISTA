// Allenamento: «Impostazioni iniziali» con tutti i parametri, «Crea la scheda» (una sola bozza anche se la crei di nuovo), «Salva come protocollo».
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, out } from './paths.mjs';

// compila l'app di allenamento (con pdfmake in locale) e la serve da una porta libera
const appDir = path.join(root, 'schede-allenamento');
const b = spawnSync('node', ['build.mjs'], { cwd: appDir, encoding: 'utf8' });
if (b.status !== 0) {
  console.log('FAIL compilazione: ' + (b.stderr || b.stdout));
  process.exit(1);
}
const dist = path.join(appDir, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' };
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
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 1360, height: 1000 },
  acceptDownloads: true,
  locale: 'it-IT',
});
await ctx.addInitScript(() => {
  try {
    for (const k of ['home', 'editor', 'exercises', 'client', 'homeE', 'libE', 'weeks'])
      localStorage.setItem('schede.v1.tour.' + k, 'true');
  } catch (e) {
    /* ignora */
  }
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const ls = (k) => page.evaluate((x) => localStorage.getItem(x), k);
const plans = async () => JSON.parse((await ls('schede.v1.plans')) || '[]');
const prots = async () => JSON.parse((await ls('schede.v1.protocols')) || 'null');
const T = (ms) => page.waitForTimeout(ms);

await page.goto(url);
await page.waitForSelector('.home');
ok(
  !(await page.locator('[data-setup]').evaluate((d) => d.open)) &&
    /×\/sett\./.test(await page.locator('[data-setup-line]').innerText()),
  'A0. «Impostazioni iniziali» chiusa di partenza, con il riassunto dei parametri',
);
await page.click('[data-setup] summary .sd-t');
ok(
  (await page.locator('[data-setup] [data-auto-f="goal"]').count()) === 1 &&
    (await page.locator('[data-setup] [data-auto-eq]').count()) >= 6,
  'A. «Impostazioni iniziali» ha tutti i parametri (obiettivo, attrezzatura…)',
);
ok(
  (await page.locator('[data-auto-open]').count()) === 0 &&
    (await page.locator('[data-auto-proto]').count()) === 0 &&
    !(await page.locator('.home').innerText()).includes('Scheda automatica') &&
    !(await page.locator('.home').innerText()).includes('Protocollo da parametri'),
  'B. niente più «Scheda automatica» né «Protocollo da parametri»',
);
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
await page.selectOption('[data-setup] [data-auto-f="goal"]', 'forza');
await page.locator('[data-setup] .seg button:text-is("4")').first().click();
await page.click('[data-auto-create]');
await page.waitForSelector('[data-view=program]');
await T(900); // un programma nuovo si apre dal passo 1 · Programma
ok(
  (await page.locator('[data-step].on').getAttribute('data-step')) === 'program' &&
    (await page.locator('[data-settings] [data-level]').count()) === 1,
  'C0. il programma nuovo si apre dal passo 1, con le impostazioni (livello, scala, scarico)',
);
let P = await plans();
ok(
  P.length === 1 && P[0].draft && P[0].protocolId === 'auto' && P[0].auto.goal === 'forza' && P[0].auto.days === 4,
  `C. «Crea la scheda»: una scheda in sospeso con i parametri scelti (${P.length}, ${P[0] && P[0].auto && P[0].auto.goal}, ${P[0] && P[0].auto && P[0].auto.days} giorni)`,
);
// ricreandola dalle impostazioni non nasce un'altra bozza
await page.click('[data-home]');
await page.waitForSelector('.home');
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
await page.click('[data-auto-create]'); // anche a riquadro chiuso
await page.waitForSelector('[data-view=program]');
await T(900);
P = await plans();
ok(P.length === 1, `D. creata di nuovo per lo stesso paziente: sempre una sola bozza (${P.length})`);
// «Salva come protocollo» è un pulsante visibile
await page.click('[data-save-as-proto]');
await page.locator('.modal input.inp').fill('Forza 4 giorni (prova)');
await page.locator('.modal button.primary').click();
await T(700);
const PR = (await prots()) || [];
ok(
  PR.filter((x) => x.name === 'Forza 4 giorni (prova)').length === 1 &&
    PR.some((x) => x.name === 'Forza 4 giorni (prova)') &&
    !JSON.stringify(PR).includes('Rossi'),
  'E. «Salva come protocollo»: nuovo protocollo nella libreria, senza il nome del paziente',
);
ok(errors.length === 0, 'Z. nessun errore in console' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
server.close();
console.log(fails ? `ui.train-impostazioni: ${fails} controlli falliti` : 'ui.train-impostazioni: tutto ok');
process.exit(fails ? 1 : 0);
