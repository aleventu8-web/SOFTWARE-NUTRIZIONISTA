// Percorsi del progetto, validi qualunque sia la cartella da cui si lancia un test.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const out = path.join(root, 'test/out'); // file di prova (screenshot, PDF, esportazioni): non va nello storico
fs.mkdirSync(out, { recursive: true });
