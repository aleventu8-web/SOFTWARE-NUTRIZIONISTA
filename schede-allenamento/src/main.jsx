// Punto d'ingresso: carica in memoria i dati salvati nel browser (src/kv.js), poi disegna l'app nella pagina.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { kvReady } from '../../src/kv.js';

kvReady
  .then(() => import('./App.jsx'))
  .then(({ default: App }) => createRoot(document.getElementById('root')).render(<App />));
