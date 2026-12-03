// Allenamento: immagini di serie degli esercizi (data/eximg-lib.json, CC BY-SA 4.0). Compaiono da sole nelle sedute, nel database esercizi,
// nella Consegna e nel PDF (con la riga dei crediti); in grande si vedono le fasi del movimento; si possono togliere per un esercizio e rimettere.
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
const ls = (k) => page.evaluate((x) => window.__kv.getItem(x), k);
const plans = async () => JSON.parse((await ls('schede.v1.plans')) || '[]');
const prots = async () => JSON.parse((await ls('schede.v1.protocols')) || 'null');
const T = (ms) => page.waitForTimeout(ms);

// ---------- 1. il file delle immagini di serie è valido
const lib = JSON.parse(fs.readFileSync(path.join(dist, 'data/eximg-lib.json'), 'utf8'));
const libIds = Object.keys(lib.ex);
const exLib = JSON.parse(fs.readFileSync(path.join(appDir, 'data/library.json'), 'utf8'));
const known = new Set(exLib.map((e) => e.id));
ok(
  libIds.length >= 290 && libIds.every((id) => known.has(id)),
  `A. ${libIds.length} esercizi della libreria con immagine di serie`,
);
ok(
  libIds.every((id) => {
    const im = lib.img[lib.ex[id][0]];
    return im && im.f.length >= 1 && (lib.ex[id][1] || 0) < im.f.length && /^-?\d+ -?\d+ \d+ \d+$/.test(im.vb);
  }),
  'B. ogni esercizio punta a un disegno con fotogrammi e riquadro validi',
);
ok(lib.license === 'CC BY-SA 4.0' && lib.sources.wg && lib.sources.ek, 'C. licenza e fonti nel file');

// ---------- 2. sedute: miniature accanto ai nomi
await page.goto(url);
await page.waitForSelector('.home');
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
await page
  .locator('.pcard', { hasText: 'Upper/Lower 4 sett' })
  .getByRole('button', { name: /Usa questo/ })
  .click();
await page.waitForSelector('[data-view=program]');
await page.click('[data-step="pro"]');
await page.waitForSelector('[data-view=pro] .row');
await page.waitForFunction(() => document.querySelectorAll('[data-view=pro] img.xthumb').length > 0, null, {
  timeout: 15000,
});
const nThumb = await page.locator('[data-view=pro] img.xthumb').count();
const nRows = await page.locator('[data-view=pro] .row').count();
await page.screenshot({ path: path.join(out, 'train-immagini-sedute.png') });
ok(nThumb >= Math.min(4, nRows), `D. sedute: ${nThumb} miniature su ${nRows} righe`);
const src0 = await page.locator('[data-view=pro] img.xthumb').first().getAttribute('src');
ok(/^blob:|^data:image\/svg/.test(src0 || ''), 'E. la miniatura è un disegno vettoriale');

// in grande: fasi del movimento
await page.locator('[data-view=pro] .xthumb-btn').first().click();
await page.waitForSelector('.xbig');
await T(300);
await page.screenshot({ path: path.join(out, 'train-immagini-grande.png') });
const nFig = await page.locator('.xbig-seq figure').count();
ok(
  nFig >= 2 && /Partenza/.test(await page.locator('.xbig').innerText()),
  `F. in grande si vedono ${nFig} fasi (partenza → arrivo)`,
);
ok(/CC BY-SA 4\.0/.test(await page.locator('.xbig').innerText()), "G. in grande c'è la licenza");
await page.keyboard.press('Escape');
await T(300);
if (await page.locator('.xbig').count()) {
  await page
    .locator('.modal [aria-label="Chiudi"], .modal .x, .modal-close')
    .first()
    .click()
    .catch(() => {});
  await T(300);
}

// ---------- 3. Consegna e PDF
await page.click('[data-step="patient"]');
await T(800);
await page.screenshot({ path: path.join(out, 'train-immagini-consegna.png') });
ok(
  await page
    .locator('.client-opts label.chk', { hasText: 'Ogni seduta su una pagina nuova' })
    .locator('input')
    .isChecked(),
  'H0. Consegna: «Ogni seduta su una pagina nuova» acceso di serie',
);
const nPd = await page.locator('img.pd-xi').count();
ok(nPd > 0, `H. Consegna (vista a pagine): ${nPd} immagini`);
ok(
  /Illustrazioni degli esercizi: Workout Guide \(Bryl Lim\)/.test(await page.locator('body').innerText()),
  'I. Consegna: riga dei crediti',
);
await page.click('[data-step="pro"]');
await T(300);
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-topbar-pdf]')]);
const pdf = path.join(out, 'train-immagini.pdf');
await dl.saveAs(pdf);
const txt = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
ok(/Illustrazioni degli esercizi: Workout Guide \(Bryl Lim\).*CC BY-SA 4\.0/.test(txt), 'J. PDF: riga dei crediti');
const pages = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' }).split('\f');
const sessNames = ['UPPER A', 'LOWER A', 'UPPER B', 'LOWER B'];
ok(
  pages.every((pg) => sessNames.filter((n) => pg.includes(n)).length <= 1) &&
    sessNames.every((n) => pages.some((pg) => pg.includes(n))),
  'J2. PDF: ogni seduta su una pagina sua',
);
let nImg = 0;
try {
  nImg = execFileSync('pdfimages', ['-list', pdf], { encoding: 'utf8' }).trim().split('\n').length - 2;
} catch (e) {
  nImg = fs.readFileSync(pdf, 'latin1').split('/Subtype /Image').length - 1;
}
ok(nImg > 0, `K. PDF: ${nImg} immagini incorporate`);

// ---------- 4. database esercizi: togliere e rimettere l'immagine di serie
const exId = 'squat-con-bilanciere';
await page.goto(url);
await page.waitForSelector('.home');
await page.locator('.home-actions button', { hasText: 'Esercizi' }).click();
await page.waitForSelector('.fm-list');
ok(
  /esercizi hanno già un'immagine di serie/.test(await page.locator('.fm-img').innerText()),
  'L. barra Immagini: spiega le immagini di serie e la licenza',
);
await page.fill('input[placeholder="Cerca esercizio o muscolo…"]', 'Squat con bilanciere');
await T(300);
await page
  .locator('.fm-list button', { hasText: /^Squat con bilanciere/ })
  .first()
  .click();
await page.waitForSelector('.xi-ed');
await page.screenshot({ path: path.join(out, 'train-immagini-database.png') });
ok(/Di serie/.test(await page.locator('.xi-ed').innerText()), "M. scheda dell'esercizio: immagine di serie");
await page.locator('.xi-ed button', { hasText: 'Togli' }).click();
await T(300);
ok(/Rimetti quella di serie/.test(await page.locator('.xi-ed').innerText()), 'N. tolta: si può rimettere');
const hid = JSON.parse((await ls('schede.v1.imgs.hidden')) || '[]');
ok(hid.includes(exId), "O. l'esercizio tolto è ricordato");
await page.locator('.xi-ed button', { hasText: 'Rimetti quella di serie' }).click();
await T(300);
ok(/Di serie/.test(await page.locator('.xi-ed').innerText()), 'P. rimessa');

ok(
  errors.length === 0,
  'Q. nessun errore nella console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''),
);
await browser.close();
server.close();
console.log(fails ? `\n${fails} controlli falliti` : '\nTutto OK');
process.exit(fails ? 1 : 0);
