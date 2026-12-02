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
sh('node tools/build.mjs --cdn');
sh('node build.mjs --cdn', path.join(root, 'schede-allenamento'));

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
  define: { 'process.env.NODE_ENV': '"production"' },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const w2 = (f) => readFileSync(path.join(root, 'node_modules/@fontsource/poppins/files', f)).toString('base64');
const face = (wt, st) =>
  `@font-face{font-family:"Poppins";font-style:${st};font-weight:${wt};font-display:swap;src:url(data:font/woff2;base64,${w2(`poppins-latin-${wt}-${st}.woff2`)}) format("woff2")}`;
const fontCss = [face(400, 'normal'), face(500, 'normal'), face(600, 'normal'), face(700, 'normal')].join('\n');
const css = fontCss + '\n' + transformSync(readFileSync(path.join(root, 'studio/src/style.css'), 'utf8'), { loader: 'css', minify: true }).code;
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
rmSync(path.join(root, 'dist-studio'), { recursive: true, force: true });
mkdirSync(path.join(root, 'dist-studio'));
writeFileSync(path.join(root, 'dist-studio/index.html'), html);
cpSync(path.join(root, 'dist-cdn'), path.join(root, 'dist-studio/diet'), { recursive: true });
cpSync(path.join(root, 'schede-allenamento/dist'), path.join(root, 'dist-studio/train'), { recursive: true, filter: (s) => !s.includes('/vendor') });
console.log('dist-studio pronto: index.html', Math.round(html.length / 1024) + ' KB');
