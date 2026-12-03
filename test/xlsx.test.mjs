// Scrittore di file Excel: il file si apre (zip e XML validi), le formule danno gli stessi numeri nel ricalcolo di LibreOffice, i grafici ci sono.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { out } from './paths.mjs';
import { Workbook, colName, addr, serialOf, esc, chartXml } from '../src/xlsx.js';
import { zip, crc32 } from '../src/zip.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};

// ---- piccoli pezzi
ok(
  colName(0) === 'A' && colName(25) === 'Z' && colName(26) === 'AA' && colName(701) === 'ZZ' && colName(702) === 'AAA',
  'nomi delle colonne (A, Z, AA, ZZ, AAA)',
);
ok(addr(0, 0) === 'A1' && addr(9, 27) === 'AB10', 'indirizzi di cella');
ok(
  serialOf('1899-12-30') === 0 &&
    serialOf('2000-01-01') === 36526 &&
    serialOf('2026-11-24') === 46350 &&
    serialOf('boh') === null,
  'date → numeri di serie di Excel',
);
ok(esc('a<b>&"c"\u0001') === 'a&lt;b&gt;&amp;&quot;c&quot;', 'testi con simboli speciali e caratteri di controllo');
ok(crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, 'CRC-32 di controllo');
const z = zip([
  { name: 'a.txt', data: 'ciao' },
  { name: 'b/c.txt', data: new Uint8Array([1, 2, 3]) },
]);
fs.writeFileSync(path.join(out, 'prova.zip'), z);
ok(
  execFileSync(
    'python3',
    [
      '-c',
      'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip() is None and z.read("a.txt")==b"ciao" and z.read("b/c.txt")==bytes([1,2,3]))',
      path.join(out, 'prova.zip'),
    ],
    { encoding: 'utf8' },
  ).trim() === 'True',
  'archivio ZIP letto da Python',
);

// ---- cartella di lavoro con tutti i tipi di cella e di grafico
const wb = new Workbook({ title: 'Prova', creator: 'Test' });
const H = wb.style({ b: true, color: 'FFFFFF', bg: '0F766E', h: 'center', bd: 'tblr' });
const N1 = wb.style({ fmt: '0.0' });
const PC = wb.style({ fmt: '0.0%', b: true });
const DT = wb.style({ fmt: 'dd/mm/yyyy' });
const ws = wb.sheet('Dati', { widths: [18, 12, 12, 12], tab: '0F766E', grid: false });
ws.row(0, 0, ['Voce', 'Sotto', 'Normale', 'Sopra'], H);
ws.row(1, 0, ['Intervallo', 59.9, 21.1, 48.6], N1);
ws.row(2, 0, ['Attuale', 80, 0, 0], N1);
ws.set(4, 0, 'Somma');
ws.set(4, 1, { f: 'SUM(B2:B3)', v: 139.9 }, N1);
ws.set(5, 0, 'Percentuale');
ws.set(5, 1, { f: 'B3/B5', v: 80 / 139.9 }, PC);
ws.set(6, 0, 'Testo da formula');
ws.set(6, 1, { f: 'IF(B6>0.5,"alto","basso")', v: 'alto' });
ws.set(7, 0, 'Data');
ws.set(7, 1, { date: '2026-11-24' }, DT);
ws.set(8, 0, 'Vero/falso');
ws.set(8, 1, true);
ws.set(9, 0, 'Testo <con> & "simboli" è àèìòù');
ws.merge(10, 0, 10, 3);
ws.set(10, 0, 'Cella unita');
ws.freeze(1, 1);
// serie temporale
ws.row(12, 0, ['Data', 'Peso', 'Grasso %'], H);
[
  ['1 gen', 82, 20],
  ['1 feb', 81.2, 19.5],
  ['1 mar', 80.5, 19],
  ['1 apr', 79.9, 18.2],
].forEach((r, i) => ws.row(13 + i, 0, r));
// torta
ws.row(19, 0, ['Macro', 'kcal'], H);
[
  ['Proteine', 576],
  ['Carboidrati', 1060],
  ['Grassi', 701],
].forEach((r, i) => ws.row(20 + i, 0, r));
ws.chart({
  type: 'bar',
  grouping: 'stacked',
  title: 'Peso rispetto all’intervallo',
  cats: ws.rng(1, 0, 2, 0),
  series: [
    { name: 'Sotto', vals: ws.rng(1, 1, 2, 1), color: 'F59E0B', labels: true },
    { name: 'Normale', vals: ws.rng(1, 2, 2, 2), color: '15803D', labels: true },
    { name: 'Sopra', vals: ws.rng(1, 3, 2, 3), color: 'B91C1C', labels: true },
  ],
  anchor: { r: 0, c: 5, rr: 12, cc: 13 },
  axis: { min: 0, max: 150 },
});
ws.chart({
  type: 'line',
  title: 'Andamento',
  cats: ws.rng(13, 0, 16, 0),
  series: [
    { name: 'Peso', vals: ws.rng(13, 1, 16, 1), color: '0F766E', labels: true, fmt: '0.0' },
    { nameRef: ws.rng(12, 2), vals: ws.rng(13, 2, 16, 2), color: 'B45309' },
  ],
  anchor: { r: 13, c: 5, rr: 27, cc: 13 },
});
ws.chart({
  type: 'doughnut',
  title: 'Macro',
  cats: ws.rng(20, 0, 22, 0),
  series: [{ name: 'kcal', vals: ws.rng(20, 1, 22, 1), colors: ['0F766E', 'B45309', '6D28D9'], labels: true }],
  anchor: { r: 28, c: 0, rr: 42, cc: 5 },
});
ws.chart({
  type: 'col',
  title: 'Colonne',
  cats: ws.rng(20, 0, 22, 0),
  series: [{ name: 'kcal', vals: ws.rng(20, 1, 22, 1), color: '0F766E', labels: true }],
  legend: '',
  anchor: { r: 28, c: 5, rr: 42, cc: 13 },
});
const ws2 = wb.sheet('Foglio con spazi', { landscape: false });
ws2.set(0, 0, { f: "'Dati'!B5*2", v: 279.8 });
const bytes = wb.build();
const file = path.join(out, 'prova.xlsx');
fs.writeFileSync(file, bytes);
ok(bytes.length > 2000, `file generato (${bytes.length} byte)`);

// ---- lettura con Python: struttura, XML ben formato, openpyxl
const py = `
import sys, zipfile, json
from xml.dom import minidom
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
names = z.namelist()
for n in names:
    if n.endswith('.xml') or n.endswith('.rels'):
        minidom.parseString(z.read(n))
import openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
ws = wb['Dati']
wv = openpyxl.load_workbook(sys.argv[1], data_only=True)['Dati']
print(json.dumps({
  'names': names,
  'sheets': wb.sheetnames,
  'b5': ws['B5'].value, 'b5v': wv['B5'].value,
  'b7': ws['B7'].value, 'b7v': wv['B7'].value,
  'b8': str(wv['B8'].value), 'b9': wv['B9'].value, 'a10': wv['A10'].value,
  'merged': [str(m) for m in ws.merged_cells.ranges],
  'freeze': ws.freeze_panes,
  'charts': len(ws._charts),
  'h1fill': ws['A1'].fill.fgColor.rgb, 'b2fmt': ws['B2'].number_format,
  'f2': wb['Foglio con spazi']['A1'].value,
}))
`;
const r = JSON.parse(execFileSync('python3', ['-I', '-c', py, file], { encoding: 'utf8' }));
ok(
  [
    '[Content_Types].xml',
    'xl/workbook.xml',
    'xl/styles.xml',
    'xl/sharedStrings.xml',
    'xl/charts/chart1.xml',
    'xl/charts/chart4.xml',
    'xl/drawings/drawing1.xml',
  ].every((n) => r.names.includes(n)),
  'tutte le parti del pacchetto ci sono (4 grafici)',
);
ok(r.sheets.join('|') === 'Dati|Foglio con spazi', 'nomi dei fogli');
ok(r.b5 === '=SUM(B2:B3)' && Math.abs(r.b5v - 139.9) < 1e-9, 'formula e valore in cache');
ok(r.b7 === '=IF(B6>0.5,"alto","basso")' && r.b7v === 'alto', 'formula con testo');
ok(
  r.b8.startsWith('2026-11-24') && r.b9 === true && r.a10 === 'Testo <con> & "simboli" è àèìòù',
  'data, vero/falso, testo con simboli e accenti',
);
ok(r.merged.includes('A11:D11') && r.freeze === 'B2', 'celle unite e riquadri bloccati');
ok(r.charts === 4, `grafici letti da openpyxl: ${r.charts}`);
ok(r.h1fill === 'FF0F766E' && r.b2fmt === '0.0', 'colore di riempimento e formato numerico');
ok(r.f2 === "='Dati'!B5*2", 'formula tra fogli');

// ---- ricalcolo con LibreOffice: le formule danno gli stessi numeri scritti nella cache
const work = path.join(out, 'lo');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
try {
  execFileSync(
    'soffice',
    [
      '--headless',
      '--norestore',
      '-env:UserInstallation=file:///tmp/lo-profile-xlsx',
      '--convert-to',
      'xlsx',
      '--outdir',
      work,
      file,
    ],
    { stdio: 'pipe', timeout: 120000 },
  );
  const back = JSON.parse(
    execFileSync(
      'python3',
      [
        '-I',
        '-c',
        `
import sys, json, openpyxl
w = openpyxl.load_workbook(sys.argv[1], data_only=True)
d = w['Dati']
print(json.dumps({'b5': d['B5'].value, 'b6': d['B6'].value, 'b7': d['B7'].value, 'f': w['Foglio con spazi']['A1'].value, 'charts': len(openpyxl.load_workbook(sys.argv[1])['Dati']._charts)}))
`,
        path.join(work, 'prova.xlsx'),
      ],
      { encoding: 'utf8' },
    ),
  );
  ok(
    Math.abs(back.b5 - 139.9) < 1e-6 &&
      Math.abs(back.b6 - 80 / 139.9) < 1e-9 &&
      back.b7 === 'alto' &&
      Math.abs(back.f - 279.8) < 1e-6,
    'LibreOffice ricalcola le stesse cifre (somma, percentuale, testo, formula tra fogli)',
  );
  ok(back.charts === 4, `LibreOffice riconosce i 4 grafici (${back.charts})`);
  execFileSync(
    'soffice',
    [
      '--headless',
      '--norestore',
      '-env:UserInstallation=file:///tmp/lo-profile-xlsx',
      '--convert-to',
      'pdf',
      '--outdir',
      work,
      file,
    ],
    { stdio: 'pipe', timeout: 120000 },
  );
  ok(fs.statSync(path.join(work, 'prova.pdf')).size > 5000, 'LibreOffice stampa il foglio in PDF (grafici compresi)');
} catch (e) {
  ok(false, 'LibreOffice: ' + String(e.message).slice(0, 200));
}
const cx = chartXml({
  type: 'pie',
  title: 'x',
  cats: ws.rng(20, 0, 22, 0),
  series: [{ name: 'a', vals: ws.rng(20, 1, 22, 1), colors: ['111111', '222222', '333333'], labels: true }],
  anchor: { r: 0, c: 0, rr: 1, cc: 1 },
});
ok(
  cx.includes('<c:pieChart>') &&
    cx.includes('c:dPt') &&
    cx.includes('<c:v>Proteine</c:v>') &&
    cx.includes('<c:v>576</c:v>'),
  'grafico a torta: colori delle fette e valori in cache',
);

process.exit(bad ? 1 : 0);
