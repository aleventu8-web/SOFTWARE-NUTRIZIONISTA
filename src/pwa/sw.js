// Service worker: tiene in cache tutti i file dell'app, così si apre e funziona anche senza connessione.
// Durante la compilazione tools/build.mjs sostituisce VERSION e FILES; a ogni nuova compilazione la cache cambia nome e quella vecchia si elimina.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'sd-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('sd-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
// prima la cache (veloce e offline); se un file non c'è si prova la rete
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    caches
      .match(r, { ignoreSearch: true })
      .then((hit) => hit || fetch(r))
      .catch(() => caches.match('./index.html')),
  );
});
