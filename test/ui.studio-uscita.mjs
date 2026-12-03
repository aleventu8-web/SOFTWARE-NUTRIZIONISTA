// Uscita da un piano «in sospeso» nello Studio (studio/src/Uscita.jsx, dist-studio/): la freccia col nome del paziente torna alla
// scheda Dieta o Allenamento della cartella; uscendo da un piano non salvato si sceglie Salva, Lascia in lavorazione o Esci senza
// salvare (piano nuovo: si toglie; piano salvato e cambiato: torna com'era); «Resta nel piano» annulla l'uscita; nell'elenco dei
// pazienti si vede chi ha piani in lavorazione (etichetta, filtro, in cima all'elenco). Persona inventata: «Rossi Mario».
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

const PAZ = [
  { id: 'a', surname: 'Rossi', first: 'Mario', createdAt: 1700000000000, updatedAt: 1700000000000 },
  { id: 'b', surname: 'Bianchi', first: 'Luca', createdAt: 1700000000000, updatedAt: 1700000000000 },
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
  localStorage.setItem('schede.v1.tour.home', '1');
  localStorage.setItem('schede.v1.tour.editor', '1');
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
const plans = () => page.evaluate(() => JSON.parse(localStorage.getItem('schede.v1.plans') || '[]'));
const fh = page.frameLocator('iframe[data-app="train"]');
const pageName = () => page.locator('.shell').getAttribute('data-page-name');
const newTrain = async (pid) => {
  await page
    .locator(`[data-pid="${pid}"]`)
    .getByRole('button', { name: /Allenamento/ })
    .click();
  await fh.locator('.pcard').first().waitFor({ timeout: 30000 });
  await fh
    .locator('.pcard')
    .first()
    .getByRole('button', { name: /Usa questo/ })
    .click();
  await fh.locator('.topbar').waitFor({ timeout: 15000 });
};

await page.goto(url);
// A. programma nuovo: uscendo si chiede cosa fare
await newTrain('a');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('schede.v1.plans') || '[]').length === 1);
ok((await plans())[0].draft === true, 'A. il programma nuovo nasce in sospeso');
await page.click('[data-crumb-folder]');
await page.waitForSelector('[data-leave="train"]');
ok(
  /non è salvato/.test(await page.locator('[data-leave]').innerText()) &&
    /piano nuovo: si cancella/.test(await page.locator('[data-leave-do="discard"]').innerText()),
  'A2. uscendo dal programma nuovo: Salva, Lascia in lavorazione, Esci senza salvare (si cancella)',
);
await page.screenshot({ path: path.join(out, 'studio-uscita.png') });
await page.click('[data-leave-do="stay"]');
ok(
  (await pageName()) === 'app' && !(await page.locator('[data-leave]').count()),
  'A3. «Resta nel piano»: si resta nell’allenamento',
);
// B. lascia in lavorazione → cartella sulla scheda Allenamento
await page.click('[data-crumb-folder]');
await page.click('[data-leave-do="keep"]');
await page.waitForSelector('[data-page="folder"]');
ok(
  (await page.locator('[data-tab="train"]').getAttribute('aria-selected')) === 'true',
  'B. la freccia col nome del paziente torna alla scheda Allenamento della cartella',
);
ok(
  (await plans())[0].draft === true && (await page.locator('[data-plans="train"] [data-draft]').count()) === 1,
  'B2. «Lascia in lavorazione»: resta in sospeso nella cartella',
);
await page.click('.back');
await page.waitForSelector('[data-pid="a"]');
ok(
  /In lavorazione: allenamento/.test(await page.locator('[data-pid="a"] [data-wip-badge]').innerText()) &&
    !(await page.locator('[data-pid="b"] [data-wip-badge]').count()),
  'B3. nell’elenco dei pazienti si vede che Rossi Mario ha un allenamento in lavorazione',
);
ok(
  (await page.locator('[data-pid]').first().getAttribute('data-pid')) === 'a',
  'B3b. chi ha piani in lavorazione resta in cima all’elenco (Rossi prima di Bianchi)',
);
await page.click('[data-filter-wip]');
ok(
  (await page.locator('[data-pid]').count()) === 1 &&
    /In lavorazione\s*1/.test(await page.locator('[data-filter-wip]').innerText()),
  'B4. filtro «In lavorazione»: solo chi ha piani non salvati',
);
await page.screenshot({ path: path.join(out, 'studio-in-lavorazione.png') });
await page.click('[data-filter-wip]');
// C. riaperto e salvato all'uscita
await page.click('[data-pid="a"]');
await page.click('[data-tab="train"]');
await page.locator('[data-plans="train"] .pl-open').first().click();
await fh.locator('.topbar').waitFor({ timeout: 15000 });
await page.click('[data-jump="anam"]');
await page.waitForSelector('[data-leave="train"]');
ok(
  /resta in lavorazione com’era prima/.test(await page.locator('[data-leave-do="discard"]').innerText()),
  'C. piano già in sospeso: «Esci senza salvare» toglie solo le modifiche di adesso',
);
await page.click('[data-leave-do="save"]');
await page.waitForSelector('[data-page="folder"]');
ok(
  (await plans())[0].draft === undefined &&
    (await page.locator('[data-tab="anam"]').getAttribute('aria-selected')) === 'true',
  'C2. «Salva»: il programma è salvato e si va all’anamnesi come chiesto',
);
await page.click('[data-tab="train"]');
await page.locator('[data-plans="train"] .pl-open').first().click();
await fh.locator('.topbar').waitFor({ timeout: 15000 });
await page.click('[data-crumb-folder]');
await page.waitForSelector('[data-page="folder"]');
ok(!(await page.locator('[data-leave]').count()), 'C3. piano salvato e non cambiato: si esce senza domande');
// D. programma nuovo e «Esci senza salvare» → sparisce
await page.click('.back');
await newTrain('a');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('schede.v1.plans') || '[]').length === 2);
await page.click('[data-crumb-folder]');
await page.click('[data-leave-do="discard"]');
await page.waitForSelector('[data-page="folder"]');
await page.waitForTimeout(600);
const p4 = await plans();
ok(
  p4.length === 1 && !p4[0].draft,
  'D. «Esci senza salvare» su un programma nuovo: si cancella, resta solo quello salvato',
);
await page.waitForTimeout(800);
ok((await plans()).length === 1, 'D2. e la parte allenamento non lo riscrive dopo');
// E. programma salvato, cambiato e «Esci senza salvare» → torna com'era
await page.locator('[data-plans="train"] .pl-open').first().click();
await fh.locator('.topbar').waitFor({ timeout: 15000 });
const before = JSON.stringify((await plans())[0]);
await fh.locator('[data-step="program"]').click(); // la data del programma è nel passo 1
await fh.locator('input[aria-label="Data del programma"]').fill('2025-01-15');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('schede.v1.plans') || '[]').some((x) => x.draft));
ok(true, 'E. modificando il programma salvato torna in sospeso');
await page.click('[data-crumb-folder]');
await page.waitForSelector('[data-leave="train"]');
ok(
  /ultima versione salvata/.test(await page.locator('[data-leave-do="discard"]').innerText()),
  'E2. «Esci senza salvare» dice che torna all’ultima versione salvata',
);
await page.click('[data-leave-do="discard"]');
await page.waitForSelector('[data-page="folder"]');
await page.waitForTimeout(800);
ok(
  JSON.stringify((await plans())[0]) === before && !JSON.stringify(await plans()).includes('2025-01-15'),
  'E3. il programma è tornato identico a prima',
);
// G. dieta: stessa domanda, la freccia torna alla scheda Dieta, «Esci senza salvare» toglie il piano nuovo (e la cartella dieta vuota)
await page.click('.back');
await page.locator('[data-pid="b"]').getByRole('button', { name: /Dieta/ }).click();
const dh = page.frameLocator('iframe[data-app="diet"]');
await dh.locator('[data-proto="med-1300"]').waitFor({ timeout: 30000 });
await dh.locator('[data-proto="med-1300"] button:has-text("Usa questo protocollo")').click();
await dh.locator('.row').first().waitFor({ timeout: 15000 });
await page.waitForFunction(() =>
  JSON.parse(localStorage.getItem('sd.pat.v1') || '[]').some((pz) => pz.plans.some((y) => y.draft)),
);
await page.click('[data-crumb-folder]');
await page.waitForSelector('[data-leave="diet"]');
ok(
  /Il piano alimentare/.test(await page.locator('[data-leave]').innerText()) &&
    /Bianchi Luca/.test(await page.locator('[data-leave]').innerText()),
  'G. dieta nuova: stessa domanda, con il nome del paziente',
);
await page.click('[data-leave-do="discard"]');
await page.waitForSelector('[data-page="folder"]');
await page.waitForTimeout(800);
ok(
  (await page.locator('[data-tab="diet"]').getAttribute('aria-selected')) === 'true',
  'G2. la freccia torna alla scheda Dieta della cartella',
);
ok(
  !(await page.evaluate(() => JSON.parse(localStorage.getItem('sd.pat.v1') || '[]').some((pz) => pz.plans.length))),
  'G3. «Esci senza salvare»: la dieta nuova non c’è più',
);
ok(errors.length === 0, 'F. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
