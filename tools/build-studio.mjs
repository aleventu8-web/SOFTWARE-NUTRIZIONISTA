// Pacchetto unico «Software Coach»: programma principale (pazienti, cartelle, libreria, copie) + dieta + schede di allenamento.
// Uso: node tools/build-studio.mjs  ->  dist-studio/   (index.html = programma principale, diet/ e train/ = le due parti, aperte in riquadri)
import { build, transformSync } from 'esbuild';
import { execSync } from 'node:child_process';
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faviconLink } from '../src/brand.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sh = (c, cwd) => execSync(c, { cwd: cwd || root, stdio: 'inherit' });
// --vendita: versione per gli altri professionisti in dist-studio-vendita/, con i soli protocolli di esempio
const VENDITA = process.argv.includes('--vendita');
const V = VENDITA ? ' --vendita' : '';
const OUT = VENDITA ? 'dist-studio-vendita' : 'dist-studio';
sh('node tools/build.mjs --cdn' + V);
sh('node build.mjs --cdn' + V, path.join(root, 'schede-allenamento'));

// programma principale
const out = await build({
  entryPoints: [path.join(root, 'studio/src/main.jsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
  jsx: 'transform',
  define: {
    'process.env.NODE_ENV': '"production"',
    // agenda fuori da Claude: ID client di Google preimpostato per tutti (facoltativo, vedi docs/GUIDA-AGENDA.md)
    __GCAL_CLIENT_ID__: JSON.stringify(
      /^[\w.-]+\.apps\.googleusercontent\.com$/.test(process.env.GCAL_CLIENT_ID || '')
        ? process.env.GCAL_CLIENT_ID
        : '',
    ),
  },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const w2 = (f) => readFileSync(path.join(root, 'node_modules/@fontsource/poppins/files', f)).toString('base64');
const face = (wt, st) =>
  `@font-face{font-family:"Poppins";font-style:${st};font-weight:${wt};font-display:swap;src:url(data:font/woff2;base64,${w2(`poppins-latin-${wt}-${st}.woff2`)}) format("woff2")}`;
const fontCss = [face(400, 'normal'), face(500, 'normal'), face(600, 'normal'), face(700, 'normal')].join('\n');
const css =
  fontCss +
  '\n' +
  transformSync(readFileSync(path.join(root, 'studio/src/style.css'), 'utf8'), { loader: 'css', minify: true }).code;
const html = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Software Coach</title>
${faviconLink()}
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;
rmSync(path.join(root, OUT), { recursive: true, force: true });
mkdirSync(path.join(root, OUT));
writeFileSync(path.join(root, OUT, 'index.html'), html);
cpSync(path.join(root, VENDITA ? 'dist-cdn-vendita' : 'dist-cdn'), path.join(root, OUT, 'diet'), { recursive: true });
cpSync(
  path.join(root, VENDITA ? 'schede-allenamento/dist-vendita' : 'schede-allenamento/dist'),
  path.join(root, OUT, 'train'),
  { recursive: true, filter: (s) => !s.includes('/vendor') },
);
console.log(OUT + ' pronto: index.html', Math.round(html.length / 1024) + ' KB');
