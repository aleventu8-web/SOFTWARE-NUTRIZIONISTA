// PDF settimanale: una sola pagina orizzontale per ogni protocollo, senza note, con tutti i pasti e i giorni
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, out } from './paths.mjs';
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { generateWeek, DAYS, lineLabel } from '../src/week/index.js';
import { fitWeekPdf, WEEK_LEGEND } from '../src/week/pdf.js';
import { PDF_FONT } from '../src/pdf.js';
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
PDF_FONT.name = 'Poppins';
const db = makeDB(FOODS);
let bad = 0;
const norm = (s) => s.replace(/\s+/g, ' ').toLowerCase();
for (const p of PROTOCOLS) {
  if (!p.plan.length) continue;
  const doc = docFromProtocol(p);
  doc.patient = { name: 'Rossi Mario', date: '21/11/2026' };
  doc.notes.show = true;
  doc.notes.blocks = [{ id: 'n1', type: 'text', kind: 'p', text: 'NOTA-FINALE-DA-NON-STAMPARE' }];
  const calc = calcDoc(db, doc);
  const week = generateWeek(doc, db, calc, { seed: 5 });
  week.legend = p.id === 'med-1500';
  const t0 = Date.now();
  const r = await fitWeekPdf(pdfMake, {
    doc,
    week,
    prac: { name: 'Dott. Alessio Venturelli', title: 'Biologo Nutrizionista' },
  });
  const ms = Date.now() - t0;
  const file = path.join(out, `week-${p.id}.pdf`);
  fs.writeFileSync(file, r.buf);
  const txt = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' });
  const pages = txt.split('\f').filter((x, i, a) => i < a.length - 1 || x.trim()).length;
  const info = execFileSync('pdfinfo', [file], { encoding: 'utf8' });
  const size = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info);
  const T = norm(txt);
  const problems = [];
  const raw = execFileSync('pdftotext', ['-raw', file, '-'], { encoding: 'utf8' })
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^a-zà-ù0-9]/g, '');
  if (pages !== 1) problems.push(`${pages} pagine`);
  if (r.pages !== 1) problems.push(`pdfmake dice ${r.pages} pagine`);
  if (!size || +size[1] < +size[2]) problems.push('non è orizzontale (' + (size && size[0]) + ')');
  if (T.includes('nota-finale')) problems.push('contiene le note finali');
  if (/kcal|calori/.test(T)) problems.push('contiene calorie');
  for (const d of DAYS) if (!T.includes(d.toLowerCase())) problems.push('manca ' + d);
  for (const m of week.meals.filter((x) => x.on))
    if (!T.includes(norm(m.title).slice(0, 8))) problems.push('manca il pasto ' + m.title);
  // ogni alimento di ogni cella compare nel testo
  let miss = 0;
  for (const m of week.meals.filter((x) => x.on))
    for (let d = 0; d < 7; d++)
      for (const l of week.cells[m.id][d].lines) {
        const w = l.n
          .toLowerCase()
          .normalize('NFC')
          .replace(/[^a-zà-ù0-9]/g, '');
        if (w && !raw.includes(w)) {
          miss++;
          if (miss < 4) console.log('   non trovato:', l.n);
        }
      }
  if (miss) problems.push(miss + ' alimenti non trovati nel testo');
  if (week.legend && !T.includes(norm(WEEK_LEGEND).slice(0, 30))) problems.push('manca la legenda');
  if (!week.legend && T.includes('pesi a crudo')) problems.push('legenda presente ma disattivata');
  if (!T.includes('rossi mario')) problems.push('manca il paziente');
  if (problems.length) bad++;
  console.log(
    (problems.length ? 'FAIL ' : 'OK   ') +
      p.id.padEnd(10) +
      ` corpo ${r.fs} pt · ${pages} pagina · ${ms} ms` +
      (problems.length ? ' · ' + problems.join(' | ') : ''),
  );
}
console.log('week.pdf: ' + (bad ? bad + ' FAIL' : 'tutto ok'));
process.exit(bad ? 1 : 0);
