// Logo del programma (src/brand.js): SVG valido con freccia e ombra, icona (favicon) nelle tre pagine compilate di dist-studio/, nessun vecchio riquadro.
import fs from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';
import { logoSvg, faviconSvg, faviconLink, LOGO_PATH, LOGO_GREEN, LOGO_SHADOW_DARK } from '../src/brand.js';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const svg = logoSvg();
ok(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*>.*<\/svg>$/.test(svg), 'logoSvg è un SVG completo');
ok((svg.match(/<path /g) || []).length === 2 && svg.includes(LOGO_GREEN), 'due tracciati: ombra e freccia verde');
ok(
  logoSvg(true).includes(LOGO_SHADOW_DARK) && faviconSvg().includes('prefers-color-scheme:dark'),
  'versione per fondo scuro e favicon che segue il tema',
);
ok(/^M[\d.]+ [\d.]+[LCZ\d. ]+Z$/.test(LOGO_PATH), 'tracciato della freccia leggibile');
for (const f of ['index.html', 'diet/index.html', 'train/index.html']) {
  const p = path.join(root, 'dist-studio', f);
  if (!fs.existsSync(p)) {
    ok(false, `manca dist-studio/${f}: compila con «npm run build:studio»`);
    continue;
  }
  ok(fs.readFileSync(p, 'utf8').includes(faviconLink()), `icona del logo in dist-studio/${f}`);
}
const docs = path.join(root, 'docs/logo/logo.svg');
ok(fs.existsSync(docs) && fs.readFileSync(docs, 'utf8').trim() === svg, 'docs/logo/logo.svg uguale al logo del codice');
if (fails) {
  console.log(fails + ' controlli falliti');
  process.exit(1);
}
