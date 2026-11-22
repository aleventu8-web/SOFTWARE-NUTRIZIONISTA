// Uso senza connessione e dati al sicuro: registra il service worker (app installabile) e chiede al browser di non cancellare i dati salvati.
export function startOffline() {
  try {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol))
      navigator.serviceWorker.register('sw.js').catch(() => {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    /* ambiente senza service worker (per esempio dentro un'anteprima): l'app funziona lo stesso */
  }
}
