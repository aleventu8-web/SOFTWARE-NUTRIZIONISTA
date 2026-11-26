// Esegue tutti i test in sequenza e stampa un riepilogo. Esce con codice 1 se qualcosa fallisce o va in timeout.
// Uso: npm test                       (compila e poi esegue tutto)
//      npm test -- week ui.note       (solo i test il cui nome contiene una di queste parole)
// Per provare il pacchetto pubblicato: DIST=dist-cdn npm test
// Ogni file di test è autonomo (node test/<nome>.mjs) e inizia con un commento che dice cosa verifica.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';

const SKIP = new Set(['harness.mjs', 'paths.mjs', 'run_all.mjs']);
const TIMEOUT_MS = 5 * 60 * 1000;
const filters = process.argv.slice(2);

// prima i test senza browser (veloci), poi quelli dell'interfaccia
const files = fs
  .readdirSync(new URL('.', import.meta.url))
  .filter((f) => f.endsWith('.mjs') && !SKIP.has(f))
  .filter((f) => !filters.length || filters.some((w) => f.includes(w)))
  .sort((a, b) => Number(a.startsWith('ui.')) - Number(b.startsWith('ui.')) || a.localeCompare(b));

if (!files.length) {
  console.log('Nessun test corrisponde a: ' + filters.join(', '));
  process.exit(1);
}

// i test (tranne quello del motore) leggono dist/: se manca, si dice cosa fare invece di fallire con un errore oscuro
if (files.some((f) => f !== 'engine.test.mjs')) {
  const BUILD = { dist: 'build', 'dist-cdn': 'build:cdn', 'dist-studio': 'build:studio' };
  const need = [
    'dist',
    ...(process.env.DIST && process.env.DIST !== 'dist' ? [process.env.DIST] : []),
    ...(files.some((f) => f.startsWith('ui.studio')) ? ['dist-studio'] : []),
  ];
  for (const d of need)
    if (!fs.existsSync(path.join(root, d, 'index.html'))) {
      console.log(
        `Manca ${d}/: compila prima con «npm run ${BUILD[d] || 'build'}», oppure lancia «npm test», che compila da solo.`,
      );
      process.exit(1);
    }
}

const title = (f) =>
  (fs
    .readFileSync(new URL(f, import.meta.url), 'utf8')
    .split('\n')[0]
    .match(/^\/\/\s*(.*)/) || [, ''])[1];
const failed = [];
const t0 = Date.now();
for (const f of files) {
  const t = Date.now();
  const r = spawnSync('node', [`test/${f}`], {
    cwd: root,
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    maxBuffer: 256 * 1024 * 1024,
  });
  if (f.startsWith('ui.')) spawnSync('pkill', ['-f', 'playwright_chromiumdev_profile']); // se un test si è interrotto a metà, chiude i browser lanciati dai test (solo quelli)
  const secs = ((Date.now() - t) / 1000).toFixed(0).padStart(3);
  const log = (r.stdout || '') + (r.stderr || '');
  const nOk = (log.match(/^OK /gm) || []).length;
  const nFail = (log.match(/^FAIL/gm) || []).length;
  const pass = r.status === 0 && !nFail;
  console.log(
    `${pass ? '✓' : '✗'} ${f.replace(/\.mjs$/, '').padEnd(30)} ${secs} s  ${nOk ? nOk + ' controlli  ' : ''}${title(f).slice(0, 90)}`,
  );
  if (!pass) {
    failed.push(f);
    const why =
      r.error && r.error.code === 'ETIMEDOUT'
        ? 'TIMEOUT dopo ' + TIMEOUT_MS / 1000 + ' s'
        : 'uscita con codice ' + r.status;
    console.log('    → ' + why);
    const lines = log.split('\n');
    const bad = lines.filter((l) => /^(FAIL|\s*✗)/.test(l));
    for (const l of (bad.length ? bad : lines.slice(-12)).slice(0, 15)) console.log('      ' + l.slice(0, 200));
  }
}
const mins = ((Date.now() - t0) / 60000).toFixed(1);
console.log(
  `\n${files.length - failed.length}/${files.length} test superati in ${mins} min` +
    (failed.length ? ` — da controllare: ${failed.join(', ')}` : ''),
);
process.exit(failed.length ? 1 : 0);
