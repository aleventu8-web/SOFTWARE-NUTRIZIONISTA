import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pdfMake = require('pdfmake/build/pdfmake.min.js');
const d = JSON.parse(fs.readFileSync('test/out/def.json', 'utf8'));
pdfMake.vfs = JSON.parse(fs.readFileSync('dist/data/poppins-vfs.json', 'utf8'));
pdfMake.fonts = {
  Poppins: {
    normal: 'Poppins-Regular.ttf',
    bold: 'Poppins-SemiBold.ttf',
    italics: 'Poppins-Italic.ttf',
    bolditalics: 'Poppins-SemiBoldItalic.ttf',
  },
};
d.footer = (c, t) => ({ text: `Pagina ${c} di ${t}`, margin: [44, 14, 44, 0] });
pdfMake.createPdf(d).getBuffer((b) => {
  fs.writeFileSync('test/out/node2.pdf', b);
  console.log('ok');
});
