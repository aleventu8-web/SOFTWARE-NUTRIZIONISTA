import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

// chiede al browser di non cancellare i dati salvati (pazienti): vale per tutto il sito, quindi anche per le due parti
try {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
} catch (e) {
  /* non disponibile: nessun problema */
}

createRoot(document.getElementById('root')).render(<App />);
