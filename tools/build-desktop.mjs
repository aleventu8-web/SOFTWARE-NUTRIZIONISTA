// Prepara il programma per Windows: cartella «Software Dieta» con Software Dieta.exe (Electron + app compilata).
// Uso: npm run build && npm i --no-save --platform=win32 --arch=x64 electron@33 && node tools/build-desktop.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electron = path.join(root, 'node_modules/electron/dist');
const out = path.join(root, 'dist-desktop/Software Dieta');
if (!fs.existsSync(path.join(electron, 'electron.exe')))
  throw new Error("Manca Electron per Windows: vedi l'uso in testa al file");
fs.rmSync(path.join(root, 'dist-desktop'), { recursive: true, force: true });
fs.cpSync(electron, out, { recursive: true });
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'Software Dieta.exe'));
const app = path.join(out, 'resources/app');
fs.rmSync(path.join(out, 'resources/default_app.asar'), { force: true });
fs.cpSync(path.join(root, 'tools/desktop'), app, { recursive: true });
fs.cpSync(path.join(root, 'dist'), path.join(app, 'www'), { recursive: true });
fs.rmSync(path.join(app, 'www/sw.js'), { force: true }); // nel programma non serve
console.log('Creato', out);
