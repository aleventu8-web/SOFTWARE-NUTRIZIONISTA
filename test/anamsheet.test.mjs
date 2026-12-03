// Foglio Excel dell'anamnesi: si apre, contiene i dati, le formule ricalcolate da LibreOffice coincidono con i valori scritti, i grafici ci sono.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { out } from './paths.mjs';
import { buildAnamSheet, sheetFileName, snapshot } from '../src/anamSheet.js';
import { emptyAnam } from '../src/constraints.js';
import { emptyMeas, upsertRow } from '../src/track.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};

ok(
  sheetFileName('Rossi Mario', '2026-11-24') === 'Anamnesi_Rossi_Mario_2026-11-24.xlsx' &&
    sheetFileName('', '2026-01-02') === 'Anamnesi_paziente_2026-01-02.xlsx',
  'nome del file',
);

const anam = {
  ...emptyAnam(),
  sex: 'M',
  born: '1988-05-10',
  height: '180',
  weight: '80',
  goals: ['Dimagrire'],
  diets: ['lattosio'],
  allergies: ['uova'],
  conds: ['ipertensione'],
  meds: 'nessuno',
  limits: { spalla: 1, ginocchio: 2 },
  stress: '6',
  motiv: '8',
  sleep: 'ok',
  sleepH: '7',
  day: { b: 'caffè e biscotti', s1: '', l: 'pasta', s2: '', d: 'carne', s3: '' },
  en: {
    loss: '2',
    gain: '',
    prot: '1,8',
    fat: '',
    steps: '8000',
    km: '',
    walk: '',
    sport: { corsa: { h: '1', f: '2' } },
    extra: [],
  },
};
let meas = emptyMeas();
const circ = {
  peso: 82,
  vita: 92,
  fianchi: 100,
  addome: 95,
  coscia: 58,
  torace: 104,
  braccio: 33,
  bflesso: 36,
  spalle: 115,
  polpaccio: 38,
  avambraccio: 29,
  grasso: 21,
  pl_pet: 10,
  pl_add: 18,
  pl_cos: 14,
  pl_tri: 12,
  pl_sop: 15,
  pl_sub: 16,
  pl_asc: 9,
  glicemia: 108,
  ldl: 130,
};
meas = upsertRow(meas, { d: '2026-09-01', v: circ, q: { b1: '6', b3: '5', m1: '7', g1: 'Bene' } }, 1);
meas = upsertRow(
  meas,
  {
    d: '2026-10-15',
    v: { ...circ, peso: 80.5, vita: 90, grasso: 20, glicemia: 95 },
    q: { b1: '7', b3: '6', m1: '8', g2: 'si' },
  },
  2,
);
meas = upsertRow(
  meas,
  { d: '2026-11-20', v: { ...circ, peso: 79, vita: 88, grasso: 19 }, q: { b1: '8', b3: '7', m1: '8' } },
  3,
);

const bytes = buildAnamSheet({ name: 'Rossi Mario', anam, meas, on: '2026-11-24' });
const file = path.join(out, 'anamnesi.xlsx');
fs.writeFileSync(file, bytes);
ok(bytes.length > 10000, `file generato (${bytes.length} byte)`);
const empty = buildAnamSheet({ name: '', anam: null, meas: null });
fs.writeFileSync(path.join(out, 'anamnesi-vuota.xlsx'), empty);
ok(empty.length > 5000, 'si genera anche con anamnesi e controlli vuoti');

const py = `
import sys, json, zipfile, openpyxl
from xml.dom import minidom
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
for n in z.namelist():
    if n.endswith('.xml') or n.endswith('.rels'): minidom.parseString(z.read(n))
wb = openpyxl.load_workbook(sys.argv[1])
d = {'sheets': wb.sheetnames, 'charts': {s: len(wb[s]._charts) for s in wb.sheetnames}}
txt = []
for s in wb.sheetnames:
    for row in wb[s].iter_rows(values_only=True):
        for v in row:
            if isinstance(v, str): txt.append(v)
d['txt'] = txt
print(json.dumps(d))
`;
const j = JSON.parse(execFileSync('python3', ['-I', '-c', py, file], { encoding: 'utf8' }));
ok(
  j.sheets.join('|') === 'Riepilogo|Anamnesi|Fabbisogno|Misure|Esami|Controlli|Riferimenti',
  'fogli: ' + j.sheets.join(', '),
);
ok(
  j.charts.Riepilogo >= 7 && j.charts.Fabbisogno === 1 && j.charts.Controlli === 1,
  `grafici: ${JSON.stringify(j.charts)}`,
);
const has = (t) => j.txt.some((x) => x.includes(t));
ok(
  has('Senza lattosio') &&
    has('Uova') &&
    has('Ipertensione') &&
    has('Spalla (attuale)') &&
    has('Ginocchio (pregresso)') &&
    has('caffè e biscotti'),
  'anamnesi: diete, allergie, condizioni, zone, giornata tipo',
);
ok(has('Dimagrire') && has('Dorme bene') && has('7 ore a notte'), 'anamnesi: obiettivi, sonno');

// ricalcolo con LibreOffice: le formule danno le stesse cifre scritte nella cache
const work = path.join(out, 'lo2');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
const cmp = `
import sys, json, openpyxl
a = openpyxl.load_workbook(sys.argv[1], data_only=True)
b = openpyxl.load_workbook(sys.argv[2], data_only=True)
f = openpyxl.load_workbook(sys.argv[1])
n = 0; diff = []
for s in f.sheetnames:
    for row in f[s].iter_rows():
        for c in row:
            if isinstance(c.value, str) and c.value.startswith('='):
                n += 1
                x = a[s][c.coordinate].value; y = b[s][c.coordinate].value
                if isinstance(x, (int, float)) and isinstance(y, (int, float)):
                    if abs(x - y) > 1e-6 * max(1, abs(x)): diff.append([s, c.coordinate, x, y, c.value])
                elif x != y and not (x in (None, '') and y in (None, '')): diff.append([s, c.coordinate, x, y, c.value])
print(json.dumps({'n': n, 'diff': diff[:12]}))
`;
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
    { stdio: 'pipe', timeout: 180000 },
  );
  const c = JSON.parse(
    execFileSync('python3', ['-I', '-c', cmp, file, path.join(work, 'anamnesi.xlsx')], { encoding: 'utf8' }),
  );
  ok(c.n > 25, `formule nel foglio: ${c.n}`);
  ok(
    c.diff.length === 0,
    'LibreOffice ricalcola le stesse cifre di quelle scritte' + (c.diff.length ? ' — ' + JSON.stringify(c.diff) : ''),
  );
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
    { stdio: 'pipe', timeout: 180000 },
  );
  ok(fs.statSync(path.join(work, 'anamnesi.pdf')).size > 20000, 'stampa in PDF');
} catch (e) {
  ok(false, 'LibreOffice: ' + String(e.message).slice(0, 300));
}

// il peso è quello dell'ultimo controllo che lo contiene, anche se l'ultima riga è solo di esami
{
  let m = upsertRow(emptyMeas(), { d: '2026-09-01', v: { peso: 90, altezza: 180 } });
  m = upsertRow(m, { d: '2026-11-25', v: { glicemia: 90 } });
  const sn = snapshot({ anam: emptyAnam(), meas: m, on: '2026-11-25' });
  ok(
    sn.kg === 90 && sn.pRow && sn.pRow.d === '2026-09-01',
    'peso dall’ultimo controllo che ha il peso, non dall’ultima riga',
  );
  ok(snapshot({ anam: emptyAnam(), meas: emptyMeas() }).kg == null, 'senza misure e senza campo vecchio: nessun peso');
}
process.exit(bad ? 1 : 0);
