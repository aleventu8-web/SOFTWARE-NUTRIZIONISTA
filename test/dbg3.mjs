import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('pdfmake/src/printer');
const d = JSON.parse(fs.readFileSync('test/out/def.json', 'utf8'));
const TT = 'node_modules/@expo-google-fonts/poppins/';
const fonts = {
  Poppins: {
    normal: TT + '400Regular/Poppins_400Regular.ttf',
    bold: TT + '600SemiBold/Poppins_600SemiBold.ttf',
    italics: TT + '400Regular_Italic/Poppins_400Regular_Italic.ttf',
    bolditalics: TT + '600SemiBold_Italic/Poppins_600SemiBold_Italic.ttf',
  },
};
const pr = new P(fonts);
const mode = process.argv[2];
const walk = (n, f) => {
  if (Array.isArray(n)) n.forEach((x) => walk(x, f));
  else if (n && typeof n === 'object') {
    f(n);
    Object.values(n).forEach((v) => walk(v, f));
  }
};
if (mode === 'nounbreak')
  walk(d.content, (n) => {
    delete n.unbreakable;
  });
if (process.argv[3] === 'pb')
  d.content.splice(+process.argv[4] || 6, 0, {
    text: '',
    pageBreak: 'before',
    fontSize: 1,
    margin: [0, 0, 0, 0],
    _pb: true,
  });
d.footer = (c, t) => ({
  stack: [
    {
      canvas: [{ type: 'line', x1: 0, y1: 0, x2: 507, y2: 0, lineWidth: 0.5, lineColor: '#e3e8e5' }],
      margin: [0, 0, 0, 5],
    },
    {
      columns: [
        { text: 'Dott. A', width: '*' },
        { text: '', width: 'auto' },
        { text: `Pagina ${c} di ${t}`, alignment: 'right', width: '*' },
      ],
    },
  ],
  margin: [44, 14, 44, 0],
});
const doc = pr.createPdfKitDocument(d);
const out = fs.createWriteStream('test/out/node.pdf');
doc.pipe(out);
doc.end();
out.on('finish', () => console.log('ok', mode));
