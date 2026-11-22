// Controllo del codice: nomi inutilizzati (import, variabili, funzioni) e nomi mancanti o importati male.
// Uso: npm run check   (esce con codice 1 se trova qualcosa)
// Usa il compilatore TypeScript solo come analizzatore: gli altri avvisi di tipo (che in un progetto JavaScript sono rumore) sono ignorati.
import ts from 'typescript';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UNUSED = new Set([6133, 6192, 6196, 6198, 6199]); // dichiarato ma mai usato
const MISSING = new Set([2304, 2305, 2307, 2552, 2614]); // nome non trovato, esportazione o modulo inesistente
const cfg = ts.getParsedCommandLineOfConfigFile(
  path.join(root, 'tsconfig.json'),
  {},
  {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    },
  },
);
const program = ts.createProgram(cfg.fileNames, cfg.options);
const found = ts.getPreEmitDiagnostics(program).filter((d) => d.file && (UNUSED.has(d.code) || MISSING.has(d.code)));
for (const d of found) {
  const { line } = d.file.getLineAndCharacterOfPosition(d.start);
  const kind = UNUSED.has(d.code) ? 'inutilizzato' : 'mancante';
  console.log(
    `${path.relative(root, d.file.fileName)}:${line + 1}  ${kind}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`,
  );
}
console.log(
  found.length ? `\n${found.length} problemi` : `Nessun nome inutilizzato o mancante in ${cfg.fileNames.length} file.`,
);
process.exit(found.length ? 1 : 0);
