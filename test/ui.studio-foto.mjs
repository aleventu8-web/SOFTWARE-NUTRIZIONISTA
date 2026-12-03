// Foto dei pazienti e PDF della cartella nello Studio (dist-studio/). Andamento: si caricano foto con data e posa, si rimpiccioliscono,
// si vedono in righe per data, si confrontano due date, si modificano e si eliminano. Scheda «PDF»: un PDF salvato dalle parti
// (window.__studioHost.saveFile) resta nella cartella del paziente e si può salvare di nuovo. Persona inventata: «Rossi Mario».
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
  {
    id: 'a',
    surname: 'Rossi',
    first: 'Mario',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    meas: {
      v: 1,
      rows: [
        { id: 'a1', d: '2026-06-01', v: { peso: 80 } },
        { id: 'a2', d: '2026-11-20', v: { peso: 77 } },
      ],
    },
  },
];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  locale: 'it-IT',
  timezoneId: 'Europe/Rome',
  acceptDownloads: true,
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
const T = (ms) => page.waitForTimeout(ms);

await page.goto(url);
await page.setViewportSize({ width: 2400, height: 1600 });
const big = await page.screenshot(); // un'immagine grande vera, da caricare come foto
await page.setViewportSize({ width: 1280, height: 1000 });
await page.click('[data-pid="a"]');
await page.click('[data-tab="track"]');
await page.waitForSelector('[data-photos]');
ok(await page.locator('[data-ph-empty]').isVisible(), 'A. senza foto: la spiegazione');
await page.setInputFiles('[data-ph-file]', [
  { name: 'fronte.png', mimeType: 'image/png', buffer: big },
  { name: 'lato.png', mimeType: 'image/png', buffer: big },
]);
await page.waitForSelector('[data-ph-date]');
await page.fill('[data-ph-date]', '2026-06-01');
ok((await page.locator('[data-ph-pose="1"]').inputValue()) === 'lato', 'A2. la seconda foto è proposta come «Lato»');
await page.click('[data-ph-save]');
await page.waitForSelector('[data-ph-row="2026-06-01"] [data-ph-thumb]');
await page.setInputFiles('[data-ph-file]', [{ name: 'dopo.png', mimeType: 'image/png', buffer: big }]);
await page.fill('[data-ph-date]', '2026-11-20');
await page.click('[data-ph-save]');
await page.waitForSelector('[data-ph-row="2026-11-20"] [data-ph-thumb]');
ok(
  (await page.locator('[data-ph-row]').count()) === 2 && (await page.locator('[data-ph-thumb]').count()) === 3,
  'B. tre foto in due righe, una per data',
);
const rows = await page.locator('[data-ph-row]').evaluateAll((els) => els.map((e) => e.dataset.phRow));
ok(rows[0] === '2026-11-20', 'B2. la data più recente è in alto');
const h = await page
  .locator('[data-ph-thumb]')
  .first()
  .evaluate((e) => e.getBoundingClientRect().height);
ok(h <= 100, `B3. miniature piccole (${Math.round(h)} px)`);
const st = await page.evaluate(
  () =>
    new Promise((res) => {
      const r = indexedDB.open('studio-media');
      r.onsuccess = () => {
        const t = r.result.transaction('photos').objectStore('photos').getAll();
        t.onsuccess = () => res(t.result.map((x) => ({ w: x.w, h: x.h, size: x.size, t: x.thumb.size, pid: x.pid })));
      };
    }),
);
ok(
  st.length === 3 &&
    st.every((x) => Math.max(x.w, x.h) <= 1280 && x.size < big.length && x.t < x.size && x.pid === 'a'),
  `B4. foto rimpicciolite (${st.map((x) => x.w + '×' + x.h + ' ' + Math.round(x.size / 1024) + 'KB').join(', ')} da ${Math.round(big.length / 1024)} KB)`,
);
ok(
  !(await page.evaluate(() =>
    Object.keys(localStorage).some((k) => /foto|photo|media/i.test(k) || /data:image/.test(localStorage.getItem(k))),
  )),
  'B5. le foto non finiscono in localStorage (né nelle copie)',
);

// confronto
await page.click('[data-ph-cmp-toggle]');
await page.waitForSelector('[data-ph-compare] img');
ok((await page.locator('[data-ph-compare] img').count()) === 2, 'C. confronto: prima e dopo affiancate (fronte)');
await page.screenshot({ path: path.join(out, 'studio-foto.png') });
await page.click('[data-ph-cmp-pose="lato"]');
await page.waitForSelector('[data-ph-compare] img');
ok(
  (await page.locator('[data-ph-compare] img').count()) === 1 &&
    /Nessuna foto/.test(await page.locator('[data-ph-compare]').innerText()),
  'C2. «Lato» c’è solo nella prima data: lo dice',
);

// modifica e eliminazione
await page.locator('[data-ph-row="2026-11-20"] [data-ph-thumb]').click();
await page.waitForSelector('[data-ph-big]');
await page.selectOption('.ph-view select', 'retro');
await page.click('[data-ph-update]');
await page.waitForSelector('[data-ph-row="2026-11-20"] [data-ph-thumb="retro"]');
ok(true, 'D. la posa si cambia');
await page.locator('[data-ph-row="2026-11-20"] [data-ph-thumb]').click();
await page.click('[data-ph-delete]');
await page.locator('.modal').getByRole('button', { name: 'Elimina', exact: true }).last().click();
await page.waitForFunction(() => document.querySelectorAll('[data-ph-thumb]').length === 2);
ok((await page.locator('[data-ph-row]').count()) === 1, 'D2. la foto eliminata sparisce');

// PDF della cartella: un PDF salvato da una parte resta nella cartella
await page.evaluate(() =>
  window.__studioHost.saveFile(
    'DIETA - ROSSI MARIO - 2026 12.pdf',
    new Blob(['%PDF-1.4 prova'], { type: 'application/pdf' }),
  ),
);
await page.evaluate(() => window.__studioHost.saveFile('elenco.csv', 'a;b'));
await page.click('[data-tab="docs"]');
await page.waitForSelector('[data-doc]');
ok(
  (await page.locator('[data-doc]').count()) === 1 &&
    /DIETA - ROSSI MARIO - 2026 12\.pdf/.test(await page.locator('[data-docs]').innerText()),
  'E. il PDF salvato è nella scheda «PDF» della cartella (gli altri file no)',
);
ok(/PDF\s*1/.test(await page.locator('[data-tab="docs"]').innerText()), 'E2. la scheda dice quanti PDF ci sono');
await page.click('[data-doc]');
const dl = page.waitForEvent('download');
await page.click('[data-doc-save]');
ok(
  (await dl).suggestedFilename() === 'DIETA - ROSSI MARIO - 2026 12.pdf',
  'E3. «Salva sul computer» lo salva di nuovo',
);
await page.click('.modal [aria-label="Chiudi"]');
ok(errors.length === 0, 'F. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
