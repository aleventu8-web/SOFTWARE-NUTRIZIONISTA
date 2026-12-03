// Allenamento: sedute compatte come una tabella. Una riga per esercizio; si selezionano più celle trascinando o con Maiusc+clic,
// Ctrl+C le copia come Excel, Ctrl+V incolla un blocco da Excel (o un valore solo su tutte le celle scelte) in un passo solo da annullare,
// incollando un nome si sceglie l'esercizio dalla libreria, le frecce passano alla cella sotto.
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
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
await page
  .locator('.pcard', { hasText: 'Upper/Lower 4 sett' })
  .getByRole('button', { name: /Usa questo/ })
  .click();
await page.waitForSelector('[data-view=program]'); // un programma nuovo si apre dal passo 1
await page.click('[data-step="pro"]');
await page.waitForSelector('[data-grid-sess]');
const sid = await page.locator('[data-grid-sess]').first().getAttribute('data-grid-sess');
const cell = (r, c) => page.locator(`[data-gs="${sid}"][data-gr="${r}"][data-gc="${c}"]`);
const val = (r, c) => cell(r, c).locator('input').inputValue();
const nm = (r) => cell(r, 0).locator('.nm').innerText();

// A. compatta: una riga per esercizio
const h = await page
  .locator('[data-grid-sess] .row')
  .first()
  .evaluate((e) => e.getBoundingClientRect().height);
ok(h <= 40, `A. riga di un esercizio alta al massimo 40 px (${Math.round(h)})`);

// B. selezione di più celle trascinando e copia in formato Excel
const b1 = await cell(0, 1).boundingBox();
const b2 = await cell(1, 2).boundingBox();
await page.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2);
await page.mouse.down();
await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps: 4 });
await page.mouse.up();
ok((await page.locator('.cell.gsel').count()) === 4, 'B. trascinando si selezionano 4 celle (2 righe × serie e reps)');
const tsv = await page.evaluate(() => {
  const dt = new DataTransfer();
  const e = new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true });
  document.dispatchEvent(e);
  return dt.getData('text/plain');
});
ok(
  tsv === `${await val(0, 1)}\t${await val(0, 2)}\n${await val(1, 1)}\t${await val(1, 2)}`,
  'B2. Ctrl+C copia le celle con tabulazioni, come Excel (' + JSON.stringify(tsv) + ')',
);

// C. incolla un blocco da Excel: serie, reps, peso, pausa, RIR di due righe (lo stesso ordine delle schede in Excel)
const paste = (text) =>
  page.evaluate((t) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
await cell(2, 1).locator('input').click();
await paste('5\t6-8\t60\t3\'\t2\r\n2\t10-12\t22,5\t90"\t1\r\n');
await T(300);
ok(
  (await val(2, 1)) === '5' &&
    (await val(2, 2)) === '6–8' &&
    (await val(2, 3)) === '60 kg' &&
    (await val(2, 4)) === "3'" &&
    (await val(2, 5)) === '2',
  'C. incolla da Excel: la prima riga va da Serie in poi, il peso nel Carico (' +
    [await val(2, 1), await val(2, 2), await val(2, 3), await val(2, 4), await val(2, 5)].join(' | ') +
    ')',
);
ok(
  (await val(3, 1)) === '2' && (await val(3, 2)) === '10–12' && (await val(3, 3)) === '22,5 kg',
  'C2. anche la seconda riga',
);
// annulla in un passo solo
await page.keyboard.press('Escape');
await page.locator('body').click({ position: { x: 5, y: 5 } });
await page.keyboard.press('Control+z');
await T(300);
ok(
  (await val(2, 1)) !== '5' && (await val(3, 2)) !== '10–12' && (await val(2, 3)) === '',
  'C3. Ctrl+Z annulla tutto l’incolla in un passo',
);

// D. un valore solo su più celle le riempie tutte
const c1 = await cell(4, 4).boundingBox();
await page.mouse.click(c1.x + c1.width / 2, c1.y + c1.height / 2);
await page.keyboard.press('Escape');
const c6 = await cell(6, 4).boundingBox();
await page.keyboard.down('Shift');
await page.mouse.click(c6.x + c6.width / 2, c6.y + c6.height / 2);
await page.keyboard.up('Shift');
ok((await page.locator('.cell.gsel').count()) === 3, 'D. Maiusc+clic seleziona 3 celle di Recupero');
await paste('90"');
await T(300);
ok(
  [await val(4, 4), await val(5, 4), await val(6, 4)].every((x) => x === "1,5'"),
  'D2. un valore incollato riempie tutte le celle selezionate (' +
    [await val(4, 4), await val(5, 4), await val(6, 4)].join(' | ') +
    ')',
);
// D3. un recupero incollato nella colonna Carico non diventa un peso
await cell(4, 3).locator('input').click();
await paste('90"');
await T(200);
ok((await val(4, 3)) === '', 'D3. «90"» nel Carico è scartato (è un recupero, non un peso)');

// E. incollare nomi di esercizi: si cercano in libreria
const before = await nm(7);
await cell(7, 0).click({ position: { x: 3, y: 3 } });
await page.keyboard.press('Escape');
await paste('Panca piana con manubri');
await T(300);
ok(
  /Panca piana con manubri/i.test(await nm(7)) && before !== (await nm(7)),
  'E. incollando un nome l’esercizio viene sostituito con quello della libreria (' + (await nm(7)) + ')',
);

// F. frecce: giù passa alla cella sotto
await cell(0, 2).locator('input').click();
await page.keyboard.press('ArrowDown');
ok(
  (await page.evaluate(() => document.activeElement.closest('[data-gr]').dataset.gr)) === '1',
  'F. freccia giù passa alla cella sotto',
);
await page.screenshot({ path: path.join(out, 'train-griglia.png') });
ok(errors.length === 0, 'G. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
