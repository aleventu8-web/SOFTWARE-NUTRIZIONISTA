// App installabile e senza connessione: manifesto, service worker, riapertura offline con i dati; salvataggio immediato alla chiusura della scheda.
import { launch } from './harness.mjs';
if (process.env.DIST === 'dist-cdn') {
  console.log('ui.offline: saltato (la versione per la pubblicazione non è installabile)');
  process.exit(0);
}
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
const TITLE = 'input[aria-label="Titolo del piano"]';
const href = await page.evaluate(() => document.querySelector('link[rel=manifest]')?.href);
const m = await (await page.request.get(href)).json();
ok(
  m.display === 'standalone' && m.icons.length >= 3 && m.start_url === './',
  'A. manifesto presente (standalone, icone)',
);
for (const i of m.icons)
  ok((await page.request.get(new URL(i.src, href).href)).ok(), `B. icona ${i.src} raggiungibile`);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith('sd-')));
const cached = await page.evaluate(async () =>
  (await (await caches.open((await caches.keys())[0])).keys()).map((r) => new URL(r.url).pathname),
);
ok(
  ['/index.html', '/data/foods.json', '/data/protocols.json', '/vendor/pdfmake.min.js', '/manifest.webmanifest'].every(
    (f) => cached.includes(f),
  ),
  `C. in cache ${cached.length} file, compresi dati e libreria PDF`,
);
// il service worker deve controllare la pagina prima di andare offline
await page.reload();
await page.waitForFunction(() => navigator.serviceWorker.controller);
await page.context().setOffline(true);
await page.reload();
await page.waitForSelector('.pcard', { timeout: 15000 });
ok((await page.locator('.pcard').count()) > 5, 'D. senza connessione l’app si riapre e mostra i protocolli');
await page.click('[data-resume]');
await page.waitForSelector('.row');
// salvataggio immediato: niente attesa del ritardo di mezzo secondo
await page.fill(TITLE, 'Titolo salvato subito');
await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('sd.doc.v1')).title);
ok(saved === 'Titolo salvato subito', 'E. alla chiusura della scheda il piano è già salvato');
await page.reload();
await page.waitForSelector('[data-resume]');
await page.click('[data-resume]');
await page.waitForSelector(TITLE);
ok((await page.inputValue(TITLE)) === 'Titolo salvato subito', 'F. riaprendo offline il lavoro c’è ancora');
await page.context().setOffline(false);
ok(h.errors.length === 0, 'G. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.offline: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
