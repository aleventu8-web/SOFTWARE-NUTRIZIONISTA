// build.mjs — compila tutto in un unico file HTML autosufficiente (dist/index.html)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { APP_CSS, CS_CSS, PG_CSS } from './src/style.js';
import { faviconLink } from '../src/brand.js';

const CDN = process.argv.includes('--cdn');
// --vendita: versione per gli altri professionisti, senza i protocolli di Alessio (restano profili di progressione ed esempio)
const VENDITA = process.argv.includes('--vendita');
const OUT = VENDITA ? 'dist-vendita' : 'dist';
const senzaProtocolliPersonali = {
  name: 'senza-protocolli-personali',
  setup(b) {
    b.onLoad({ filter: /data[\\/]protocols\.json$/ }, (a) => {
      const d = JSON.parse(readFileSync(a.path, 'utf8'));
      return { contents: JSON.stringify({ profiles: d.profiles, protocols: [], report: null }), loader: 'json' };
    });
  },
};
const ROOT = new URL('../', import.meta.url).pathname; // il progetto dieta (contiene pdfmake e i font Poppins)
mkdirSync(`${OUT}/data`, { recursive: true });
const res = await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['chrome100', 'safari15', 'firefox100'],
  jsx: 'transform',
  loader: { '.json': 'json' },
  define: {
    'process.env.NODE_ENV': '"production"',
    // pdfmake si carica solo all'esportazione del PDF: da cdnjs nella versione pubblicata (--cdn), dalla cartella vendor/ in locale
    __PDFMAKE_BASE__: JSON.stringify(CDN ? 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.7/' : 'vendor/'),
  },
  legalComments: 'none',
  plugins: VENDITA ? [senzaProtocolliPersonali] : [],
  write: false,
  logLevel: 'info',
});
// Poppins incorporato nel file (nessun collegamento esterno: si vede uguale anche senza rete e dentro l'artefatto)
const w2 = (f) => readFileSync(`${ROOT}node_modules/@fontsource/poppins/files/${f}`).toString('base64');
const face = (wt, st) =>
  `@font-face{font-family:"Poppins";font-style:${st};font-weight:${wt};font-display:swap;src:url(data:font/woff2;base64,${w2(`poppins-latin-${wt}-${st}.woff2`)}) format("woff2")}`;
const FONT_CSS = [
  face(400, 'normal'),
  face(500, 'normal'),
  face(600, 'normal'),
  face(700, 'normal'),
  face(400, 'italic'),
].join('\n');
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Programmi di allenamento</title>
${faviconLink()}
<style>${FONT_CSS}${APP_CSS}${CS_CSS}${PG_CSS}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;
writeFileSync(`${OUT}/index.html`, html);
console.log(`${OUT}/index.html`, Math.round(html.length / 1024) + ' KB');

// Poppins per il PDF (TTF in base64, caricato solo all'esportazione) e, in locale, pdfmake
const tt = (d, f) => readFileSync(`${ROOT}node_modules/@expo-google-fonts/poppins/${d}/${f}`).toString('base64');
writeFileSync(
  `${OUT}/data/poppins-vfs.json`,
  JSON.stringify({
    'Poppins-Regular.ttf': tt('400Regular', 'Poppins_400Regular.ttf'),
    'Poppins-SemiBold.ttf': tt('600SemiBold', 'Poppins_600SemiBold.ttf'),
    'Poppins-Italic.ttf': tt('400Regular_Italic', 'Poppins_400Regular_Italic.ttf'),
    'Poppins-SemiBoldItalic.ttf': tt('600SemiBold_Italic', 'Poppins_600SemiBold_Italic.ttf'),
  }),
);
// immagini di serie degli esercizi (CC BY-SA 4.0): file a parte, scaricato solo quando servono le immagini
copyFileSync('data/eximg-lib.json', `${OUT}/data/eximg-lib.json`);
if (!CDN) {
  mkdirSync(`${OUT}/vendor`, { recursive: true });
  for (const f of ['pdfmake.min.js', 'vfs_fonts.js'])
    copyFileSync(`${ROOT}node_modules/pdfmake/build/${f}`, `${OUT}/vendor/${f}`);
}
