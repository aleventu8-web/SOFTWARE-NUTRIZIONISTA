// Uso senza connessione e dati al sicuro: registra il service worker (app installabile) e chiede al browser di non cancellare i dati salvati.
export function startOffline() {
  try {
    // nel programma unico la parte gira in un riquadro: il service worker serve solo alla pagina intera, e solo nella versione
    // installabile (dist/, che ha il manifesto e sw.js); la versione per il web (dist-cdn/, dist-studio/diet/) non ha sw.js
    if (
      'serviceWorker' in navigator &&
      /^https?:$/.test(location.protocol) &&
      window.parent === window &&
      document.querySelector('link[rel="manifest"]')
    )
      navigator.serviceWorker.register('sw.js').catch(() => {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    /* ambiente senza service worker (per esempio dentro un'anteprima): l'app funziona lo stesso */
  }
}
