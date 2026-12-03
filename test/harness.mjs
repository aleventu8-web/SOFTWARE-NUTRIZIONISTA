// Avvio comune dei test dell'interfaccia: serve dist/ in locale, apre Chrome (Playwright) e parte da un piano «Rossi Mario» sul protocollo med-1300.
// Restituisce { page, ok, errors, close, fails, shot }. DIST=dist-cdn prova il pacchetto con pdfmake da CDN; CHROME_PATH sceglie il browser.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { root, out } from './paths.mjs';
export { root, out };
const dist = path.join(root, process.env.DIST || 'dist'); // DIST=dist-cdn prova il pacchetto pubblicato (pdfmake dal CDN simulato in locale)
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
};
export async function launch({ width = 1440, height = 900 } = {}) {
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
  const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true, locale: 'it-IT' });
  if (process.env.DIST === 'dist-cdn')
    await ctx.route('https://cdnjs.cloudflare.com/**', (route) => {
      const f = path.join(root, 'dist/vendor', path.basename(new URL(route.request().url()).pathname));
      if (fs.existsSync(f)) route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) });
      else route.abort();
    });
  // la guida a finestrelle parte da sola alla prima apertura: nei test è già «vista»
  await ctx.addInitScript(() => {
    for (const k of ['home', 'work', 'patient', 'week', 'foods']) localStorage.setItem('sd.tour.' + k, '1');
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') {
      const t = m.text();
      if (!/favicon|404/.test(t)) errors.push(m.type() + ': ' + t);
    }
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  await page.goto(url);
  await page.waitForSelector('.topbar');
  await page.waitForSelector('.pcard');
  await page.fill('[data-visit-name]', 'Rossi Mario');
  await page.locator('[data-proto="med-1300"] button:has-text("Usa per questo paziente")').click();
  await page.waitForSelector('.row');
  const close = async () => {
    await browser.close();
    server.close();
  };
  let fails = 0;
  const ok = (c, msg) => {
    console.log((c ? 'OK   ' : 'FAIL ') + msg);
    if (!c) fails++;
  };
  return {
    page,
    errors,
    close,
    ok,
    url,
    fails: () => fails,
    shot: (n, o = {}) => page.screenshot({ path: path.join(out, n), ...o }),
  };
}
