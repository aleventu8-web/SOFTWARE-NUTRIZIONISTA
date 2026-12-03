import React from 'react';
import { createRoot } from 'react-dom/client';
import { kvReady } from '../../src/kv.js';

// chiede al browser di non cancellare i dati salvati (pazienti): vale per tutto il sito, quindi anche per le due parti
try {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
} catch (e) {
  /* non disponibile: nessun problema */
}

// prima si caricano in memoria i dati salvati nel browser (src/kv.js), poi parte il programma
kvReady
  .then(() => import('./App.jsx'))
  .then(({ default: App }) => createRoot(document.getElementById('root')).render(<App />));
