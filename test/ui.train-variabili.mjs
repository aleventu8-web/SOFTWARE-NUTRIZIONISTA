// Allenamento a passi e variabili dell'esercizio: carico (kg o % di 1RM con aumento a scheda), tempo esecutivo, tecnica di intensità,
// serie di riscaldamento e dettagli del cardio si scrivono nei dettagli della riga (passo 2), si vedono e si cambiano scheda per scheda
// nella tabella della progressione (passo 3) e arrivano al paziente nella Consegna, nel PDF e nel testo per WhatsApp (passo 4).
import { chromium } from 'playwright-core';
import { spawnSync, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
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
  viewport: { width: 1440, height: 1000 },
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
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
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
const T = (ms) => page.waitForTimeout(ms);
const plan = async () => JSON.parse((await page.evaluate(() => localStorage.getItem('schede.v1.plans'))) || '[]')[0];
const type = async (loc, v) => {
  await loc.click();
  await loc.fill(v);
  await loc.press('Enter');
  await T(150);
};

await page.goto(url);
await page.waitForSelector('.home');
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
await page
  .locator('.pcard', { hasText: 'Upper/Lower 4 sett' })
  .getByRole('button', { name: /Usa questo/ })
  .click();

// ---------- passi
await page.waitForSelector('[data-view=program]');
ok(
  (await page.locator('[data-step].on').getAttribute('data-step')) === 'program' &&
    (await page.locator('[data-step-next]').innerText()).includes('2 · Sedute'),
  'A. un programma nuovo si apre dal passo 1, con «Avanti: 2 · Sedute»',
);
// prima delle variabili nuove la scheda del paziente è quella di sempre: niente colonna «Carico»
await page.click('[data-step="patient"]');
await page.waitForSelector('.client-prev table');
ok(
  !(await page.locator('.client-prev table').first().locator('tr').first().innerText()).includes('Carico'),
  'A2. senza carichi scritti la scheda del paziente non ha la colonna «Carico»',
);
await page.click('[data-step="pro"]');
await page.waitForSelector('[data-view=pro]');

// ---------- passo 2: carico nella riga, dettagli sotto la riga
const row = (i) => page.locator('[data-view=pro] [data-ex-row]').nth(i);
ok(
  /serie reps carico recupero rir/i.test(
    (await page.locator('[data-view=pro] .thead').first().innerText()).replace(/\s+/g, ' '),
  ),
  'B. colonne come nelle schede in Excel: Serie, Reps, Carico, Recupero, RIR',
);
await type(row(0).locator('.c-load input'), '70%');
await type(row(1).locator('.c-load input'), '45');
ok(
  (await row(0).locator('.c-load input').inputValue()) === '70% 1RM' &&
    (await row(1).locator('.c-load input').inputValue()) === '45 kg',
  'B2. il carico si scrive in kg o in % di 1RM («70%» → «70% 1RM», «45» → «45 kg»)',
);
await type(row(0).locator('.c-load input'), '72,5');
ok(
  (await row(0).locator('.c-load input').inputValue()) === '72,5% 1RM',
  'B3. scrivendo un numero su una percentuale resta una percentuale',
);
await type(row(0).locator('.c-load input'), '70%');
await row(0).locator('[data-ex-more]').click();
const det = page.locator('[data-ex-details]').first();
ok(
  (await det.locator('.exd-type').count()) === 1 && /→/.test(await det.locator('.exd-trend').innerText()),
  'C. dettagli: tipo di esercizio con il riassunto della sua progressione',
);
await type(det.locator('[data-load-step] input'), '2,5');
await type(det.locator('[aria-label="Tempo esecutivo"]'), '3110');
await det.locator('[aria-label="Tecnica di intensità"]').selectOption('drop');
await type(det.locator('[aria-label="Serie di riscaldamento"]'), '2');
await T(700);
let P = await plan();
const b0 = P.sessions[0].blocks[0];
ok(
  JSON.stringify(b0.load) === '{"u":"%","v":[70,70],"step":2.5}' &&
    b0.tempo === '3-1-1-0' &&
    b0.tech.k === 'drop' &&
    b0.tech.n === 2 &&
    b0.warm === 2,
  "C2. carico con aumento a scheda, tempo, tecnica e riscaldamento salvati nell'esercizio (" +
    JSON.stringify({ load: b0.load, tempo: b0.tempo, tech: b0.tech, warm: b0.warm }) +
    ')',
);
ok(
  /Tempo 3-1-1-0/.test(await row(0).locator('[data-ex-sum]').innerText()) &&
    /Drop set ×2/.test(await row(0).locator('[data-ex-sum]').innerText()),
  'C3. il riepilogo della riga dice tempo e tecnica',
);
await type(det.locator('[aria-label="Tempo esecutivo"]'), '31');
ok(
  (await det.locator('[aria-label="Tempo esecutivo"]').inputValue()) === '3-1-1-0',
  'C4. un tempo non valido («31») non viene accettato',
);

// ---------- passo 3: tabella della progressione
await page.click('[data-step="weeks"]');
await page.waitForSelector('[data-ptable]');
const cellOf = (bid, w) => page.locator(`[data-pt-cell="${bid}:${w}"]`);
const c3 = await cellOf(b0.id, '3').innerText();
ok(
  /75% 1RM/.test(c3) && /Drop ×2/.test(c3) && /3-1-1-0/.test(c3),
  'D. nella tabella la scheda 3 ha il carico aumentato (70% + 2 × 2,5% = 75%), tempo e tecnica: ' +
    c3.replace(/\n/g, ' | '),
);
await cellOf(b0.id, '2').click();
const pop = page.locator('[data-pt-pop]');
await pop.waitFor();
await type(pop.getByLabel('Ripetizioni', { exact: true }), '5-7');
await pop.locator('[aria-label="Tecnica di intensità in questa scheda"]').selectOption('none');
await T(500);
P = await plan();
const o2 = P.sessions[0].blocks[0].over['2'] || {};
ok(
  JSON.stringify(o2.reps) === '[5,7]' && o2.tech === '',
  'D2. dalla finestrella: ripetizioni e «nessuna tecnica» solo nella scheda 2 (' + JSON.stringify(o2) + ')',
);
ok(
  (await page.locator(`td:has([data-pt-cell="${b0.id}:2"])`).getAttribute('class')).includes('ov') &&
    !/Drop/.test(await cellOf(b0.id, '2').innerText()),
  'D3. la cella diventa arancione e la tecnica sparisce solo lì',
);
await pop.locator('[data-pt-clear]').click();
await T(500);
P = await plan();
ok(
  !(P.sessions[0].blocks[0].over || {})['2'] ||
    !Object.keys(P.sessions[0].blocks[0].over['2']).some((k) => ['reps', 'tech'].includes(k)),
  'D4. «Come la progressione» toglie i valori scritti solo in quella scheda',
);
await page.keyboard.press('Escape');
await page.locator('[data-step-head] h1').click();
await T(200);
ok((await pop.count()) === 0, 'D5. la finestrella si chiude con un clic fuori');
// tipo di esercizio dalla prima colonna
const roleSel = page.locator(`[data-pt-row="${b0.id}"] .rolesel`);
const role0 = await roleSel.inputValue();
await roleSel.selectOption('sec812');
await T(400);
ok(
  (await cellOf(b0.id, '1').innerText()).includes('8–12'),
  'D6. cambiando il tipo nella prima colonna cambiano tutte le schede',
);
await roleSel.selectOption(role0);
await T(300);

// una scheda: il carico si cambia solo lì
await page.locator('[data-wk="3"]').click();
await T(400);
const w3 = page.locator('[data-view=weeks] [data-ex-row]').first();
ok(
  (await w3.locator('.c-load input').inputValue()) === '75% 1RM',
  'E. nella scheda 3 la riga ha il carico della progressione (75% 1RM)',
);
await type(w3.locator('.c-load input'), '80 kg');
ok((await w3.locator('.c-load .cell.ov').count()) === 1, 'E2. carico scritto solo nella scheda 3: puntino arancione');
await w3.locator('.c-load .ovdot').click();
await T(300);
ok(
  (await w3.locator('.c-load input').inputValue()) === '75% 1RM',
  'E3. il puntino riporta al carico della progressione',
);

// ---------- cardio con zona, velocità, pendenza e intervalli
await page.click('[data-step="pro"]');
await page.waitForSelector('[data-view=pro]');
await page.locator('[data-tour="e-add"]').first().click();
await page.locator('.mi:has-text("Esercizio")').first().click();
await page.getByLabel('Cerca esercizio').fill('camminata su tapis roulant inclinato');
await page.keyboard.press('Enter');
await T(400);
const rc = page.locator('[data-view=pro] .sess').first().locator('[data-ex-row]').last();
await rc.locator('[data-ex-more]').click();
await rc.locator('[aria-label="Zona di intensità"]').selectOption('2');
await type(rc.locator('[aria-label="Velocità"]'), '5,5');
await type(rc.locator('[aria-label="Pendenza"]'), '8');
await type(rc.locator('[aria-label="Intervalli"]'), '6 x 30/60');
await T(600);
P = await plan();
const bc = P.sessions[0].blocks.at(-1);
ok(
  bc.zone === 2 &&
    JSON.stringify(bc.speed) === '[5.5,5.5]' &&
    JSON.stringify(bc.incline) === '[8,8]' &&
    JSON.stringify(bc.hiit) === '{"n":6,"on":30,"off":60}',
  'F. cardio: zona, velocità, pendenza e intervalli salvati (' +
    JSON.stringify({ z: bc.zone, s: bc.speed, i: bc.incline, h: bc.hiit }) +
    ')',
);

// ---------- passo 4: consegna, PDF e testo
await page.click('[data-step="patient"]');
await page.waitForSelector('.client-prev table');
await page.selectOption('[data-cv-weeks]', '1');
await T(600);
const t0 = page.locator('.client-prev table').first();
const head = (await t0.locator('tr').first().innerText()).replace(/\s+/g, ' ');
const r1 = (await t0.locator('tr').nth(1).innerText()).replace(/\s+/g, ' ');
ok(
  /Reps Carico Rec\./.test(head) && /70% 1RM/.test(r1),
  'G. scheda del paziente: colonna «Carico» dopo le ripetizioni (' + head + ')',
);
ok(
  /Tempo 3-1-1-0/.test(r1) &&
    /Drop set nell’ultima serie: .*20–30%/.test(r1) &&
    /Prima 2 serie di riscaldamento/.test(r1),
  'G2. sotto il nome: tempo, tecnica e riscaldamento spiegati a parole',
);
const prevText = await page.locator('.client-prev').innerText();
ok(
  /Zona 2 \(facile, riesci a parlare tranquillamente\) · 5,5 km\/h · pendenza 8% · 6 × 30″ intenso \+ 1′ recupero/.test(
    prevText,
  ),
  'G3. cardio spiegato al paziente: zona, velocità, pendenza, intervalli',
);
ok(
  /1RM: il carico massimo/.test(prevText) && /Tempo esecutivo: secondi di discesa/.test(prevText),
  'G4. in fondo le spiegazioni di 1RM e tempo esecutivo',
);
// PDF della scheda 1
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 30000 }),
  page.locator('[data-tour="c-pdf"]').click(),
]);
const pdf = path.join(out, 'train-variabili.pdf');
await dl.saveAs(pdf);
const txt = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
ok(
  /Carico/.test(txt) &&
    /70% 1RM/.test(txt) &&
    /45 kg/.test(txt) &&
    /Tempo 3-1-1-0/.test(txt) &&
    /1RM: il carico massimo/.test(txt),
  'H. PDF: colonna Carico, tempo e spiegazione di 1RM',
);
// testo per WhatsApp della scheda 1
await page.selectOption('[aria-label="Scheda da copiare"]', '1');
await page.locator('button', { hasText: 'Copia testo' }).click();
await T(300);
const wa = await page.evaluate(() => navigator.clipboard.readText());
ok(
  /Panca piana con bilanciere — 4 × 6–10 · 70% 1RM · rec\./.test(wa) && /\n {3}Tempo 3-1-1-0\n/.test(wa),
  'I. testo per WhatsApp: carico nella riga, tempo sotto',
);
// scelte della consegna
await page.selectOption('[data-cv-load]', 'never');
await T(400);
ok(
  !(await page.locator('.client-prev table').first().locator('tr').first().innerText()).includes('Carico'),
  'L. «Colonna Carico: mai» la toglie',
);
await page.selectOption('[data-cv-load]', 'always');
await T(400);
ok(
  (await page.locator('.client-prev table').nth(1).locator('tr').first().innerText()).includes('Carico'),
  'L2. «sempre» la mette anche nelle sedute senza carichi (vuota, per scriverci)',
);
await page.locator('[data-cv-vars]').uncheck();
await T(400);
ok(
  !/Tempo 3-1-1-0|Drop set|1RM: il carico massimo/.test(await page.locator('.client-prev').innerText()),
  'L3. senza «Tempo, tecnica e dettagli del cardio» le righe e le spiegazioni spariscono',
);
await page.locator('[data-cv-vars]').check();
await page.selectOption('[data-cv-load]', 'auto');
await T(300);

ok(errors.length === 0, 'Z. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await page.screenshot({ path: path.join(out, 'train-variabili.png') });
await browser.close();
server.close();
console.log('ui.train-variabili: ' + (fails ? `${fails} controlli falliti` : 'tutto ok'));
process.exit(fails ? 1 : 0);
