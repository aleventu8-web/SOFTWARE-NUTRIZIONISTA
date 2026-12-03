// Punto d'ingresso della dieta: prima si caricano in memoria i dati salvati nel browser (src/kv.js), poi parte l'app (app.jsx).
import { kvReady } from './kv.js';

kvReady.then(() => import('./app.jsx'));
