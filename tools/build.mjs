// Compila l'app in dist/: index.html (CSS+JS inline), data/*.json (database e protocolli), vendor/ (pdfmake, caricato solo all'esportazione).
import { build, transformSync } from 'esbuild';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faviconLink } from '../src/brand.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CDN = process.argv.includes('--cdn'); // versione da pubblicare: pdfmake da cdnjs, niente cartella vendor/
// --vendita: versione per gli altri professionisti, con il solo protocollo di esempio (i protocolli di Alessio restano solo nella sua)
const VENDITA = process.argv.includes('--vendita');
const dist = path.join(root, (CDN ? 'dist-cdn' : 'dist') + (VENDITA ? '-vendita' : ''));
fs.rmSync(dist, { recursive: true, force: true });
for (const d of CDN ? ['data'] : ['data', 'vendor']) fs.mkdirSync(path.join(dist, d), { recursive: true });

const out = await build({
  entryPoints: [path.join(root, 'src/app.jsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  define: {
    'process.env.NODE_ENV': '"production"',
    __PDFMAKE_BASE__: JSON.stringify(CDN ? 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.7/' : 'vendor/'),
  },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const w2 = (f) => fs.readFileSync(path.join(root, 'node_modules/@fontsource/poppins/files', f)).toString('base64');
const face = (wt, st, f) =>
  `@font-face{font-family:"Poppins";font-style:${st};font-weight:${wt};font-display:swap;src:url(data:font/woff2;base64,${w2(f)}) format("woff2")}`;
const fontCss = [
  face(400, 'normal', 'poppins-latin-400-normal.woff2'),
  face(500, 'normal', 'poppins-latin-500-normal.woff2'),
  face(600, 'normal', 'poppins-latin-600-normal.woff2'),
  face(400, 'italic', 'poppins-latin-400-italic.woff2'),
].join('\n');
const css =
  fontCss +
  '\n' +
  transformSync(fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8'), { loader: 'css', minify: true }).code;

const html = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Software Dieta · prototipo</title>
${CDN ? faviconLink() + '\n' : '<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#1f6f5c">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">\n'}<style>${css}</style>
</head>
<body>
<div id="root"><p style="font:14px system-ui;padding:24px;color:#647174">Caricamento…</p></div>
<script>${js}</script>
</body>
</html>
`;
fs.writeFileSync(path.join(dist, 'index.html'), html);

// Alimenti e protocolli: la fonte è data/*.json (leggibile, modificabile); nel pacchetto vanno in forma compatta
// Protocolli: data/protocols.json sono quelli di Alessio (solo nella sua versione), data/protocols-esempio.json l'esempio per tutti
{
  const rd = (f) => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8'));
  fs.writeFileSync(path.join(dist, 'data/foods.json'), JSON.stringify(rd('foods.json')));
  fs.writeFileSync(
    path.join(dist, 'data/protocols.json'),
    JSON.stringify([...(VENDITA ? [] : rd('protocols.json')), ...rd('protocols-esempio.json')]),
  );
}
if (!CDN)
  for (const f of ['pdfmake.min.js', 'vfs_fonts.js'])
    fs.copyFileSync(path.join(root, 'node_modules/pdfmake/build', f), path.join(dist, 'vendor', f));

// Poppins per il PDF (TTF in base64, caricato solo all'esportazione)
const tt = (d, f) =>
  fs.readFileSync(path.join(root, 'node_modules/@expo-google-fonts/poppins', d, f)).toString('base64');
fs.writeFileSync(
  path.join(dist, 'data/poppins-vfs.json'),
  JSON.stringify({
    'Poppins-Regular.ttf': tt('400Regular', 'Poppins_400Regular.ttf'),
    'Poppins-SemiBold.ttf': tt('600SemiBold', 'Poppins_600SemiBold.ttf'),
    'Poppins-Italic.ttf': tt('400Regular_Italic', 'Poppins_400Regular_Italic.ttf'),
    'Poppins-SemiBoldItalic.ttf': tt('600SemiBold_Italic', 'Poppins_600SemiBold_Italic.ttf'),
  }),
);
// App installabile e utilizzabile offline (solo nella versione completa: serve avere in locale anche pdfmake)
if (!CDN) {
  for (const f of fs.readdirSync(path.join(root, 'src/pwa')))
    if (f !== 'sw.js') fs.copyFileSync(path.join(root, 'src/pwa', f), path.join(dist, f));
  const files = fs
    .readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dist, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .sort();
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(f).update(fs.readFileSync(path.join(dist, f)));
  fs.writeFileSync(
    path.join(dist, 'sw.js'),
    fs
      .readFileSync(path.join(root, 'src/pwa/sw.js'), 'utf8')
      .replace('__VERSION__', h.digest('hex').slice(0, 12))
      .replace('__FILES__', JSON.stringify(['./', ...files])),
  );
}
const kb = (p) => (fs.statSync(path.join(dist, p)).size / 1024).toFixed(0) + ' KB';
console.log(
  CDN ? 'dist-cdn:' : 'dist:',
  'index.html',
  kb('index.html'),
  '| foods.json',
  kb('data/foods.json'),
  '| protocols.json',
  kb('data/protocols.json'),
  CDN ? '| pdfmake da cdnjs 0.2.7' : '| vendor ' + kb('vendor/pdfmake.min.js') + ' + ' + kb('vendor/vfs_fonts.js'),
);
