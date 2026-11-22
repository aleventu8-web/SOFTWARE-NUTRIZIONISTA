// Per tutti i protocolli: il PDF non deve perdere nessun contenuto (titoli e alimenti visibili) e nessuna pagina deve essere vuota.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, out } from './paths.mjs';
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { makeDB, calcDoc, displayName } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { buildPdfDef, clean } from '../src/pdf.js';
const require = createRequire(import.meta.url);
const pdfMake = require('pdfmake/build/pdfmake.min.js');
pdfMake.vfs = JSON.parse(fs.readFileSync(path.join(root, 'dist/data/poppins-vfs.json'), 'utf8'));
pdfMake.fonts = {
  Poppins: {
    normal: 'Poppins-Regular.ttf',
    bold: 'Poppins-SemiBold.ttf',
    italics: 'Poppins-Italic.ttf',
    bolditalics: 'Poppins-SemiBoldItalic.ttf',
  },
};
const { PDF_FONT } = await import('../src/pdf.js');
PDF_FONT.name = 'Poppins';
const db = makeDB(FOODS);
let bad = 0;
const norm = (s) => s.replace(/\s+/g, ' ').toLowerCase();
for (const p of PROTOCOLS) {
  const doc = docFromProtocol(p);
  if (process.env.NUTRI) {
    doc.nutriMeals = true;
    doc.nutriTotal = true;
  }
  const calc = calcDoc(db, doc);
  const def = buildPdfDef({ doc, calc, withGrams: true, prac: { name: 'Dott. Test', title: 'Biologo' } });
  def.footer = (c, t) => ({ text: `Pagina ${c} di ${t}`, margin: [44, 14, 44, 0] });
  const buf = await new Promise((r) => pdfMake.createPdf(def).getBuffer(r));
  fs.writeFileSync(path.join(out, 'all.pdf'), buf);
  if (p === PROTOCOLS[0]) fs.writeFileSync(path.join(out, 'nutri1.pdf'), buf);
  const txt = execFileSync('pdftotext', ['-layout', path.join(out, 'all.pdf'), '-'], { encoding: 'utf8' });
  const pages = txt.split('\f').filter((x, i, a) => i < a.length - 1 || x.trim());
  const T = norm(txt);
  const missing = [];
  const want = [];
  const walk = (b) => {
    if (b.hidden) return;
    if (b.type === 'meal' || b.type === 'alts') want.push(b.title);
    (b.rows || []).forEach((r) => {
      if (r.hidden || Array.isArray(r)) return;
      const f = calc.byRow[r.id] && calc.byRow[r.id].food;
      if (f) want.push(displayName(f, doc.variant).name);
    });
    (b.children || []).forEach(walk);
    (b.options || []).forEach((o) => {
      want.push(o.title);
      (o.children || []).forEach(walk);
    });
  };
  doc.plan.forEach(walk);
  for (const w of want) {
    const c = norm(clean(w)).slice(0, 14);
    if (c && !T.includes(c)) missing.push(w);
  }
  const empty = pages.filter((x) => x.replace(/Pagina \d+ di \d+/, '').trim().length < 5).length;
  const ok = !missing.length && !empty;
  if (!ok) bad++;
  console.log(
    (ok ? 'OK   ' : 'FAIL ') +
      p.name.padEnd(34) +
      pages.length +
      ' pagine' +
      (missing.length ? ' · mancano: ' + missing.slice(0, 4).join(' | ') : '') +
      (empty ? ' · pagine vuote: ' + empty : ''),
  );
}
console.log('pdf.all: ' + (bad ? bad + ' FAIL' : 'tutto ok'));
process.exit(bad ? 1 : 0);
