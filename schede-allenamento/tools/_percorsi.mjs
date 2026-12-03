// Percorsi comuni agli script di prova (smoke*.mjs): il programma compilato e la cartella dove finiscono schermate e file generati.
// Prima di lanciarli: `node build.mjs` (crea dist/index.html). Schermate e file in $SHOTS, altrimenti nella cartella temporanea del sistema.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const APP_URL = new URL('../dist/index.html', import.meta.url).href;
export const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'schede-shots');
fs.mkdirSync(SHOTS, { recursive: true });
export const shot = (name) => path.join(SHOTS, name);
