// PDF protetti da password (src/pdfcrypt.js, AES-256 R6): senza password non si aprono, con la password il testo e la prima pagina
// sono identici all'originale; password troppo corta e PDF già protetto rifiutati; password generate leggibili. Servono qpdf e poppler.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './paths.mjs';
import { protectPdf, newDocPassword } from '../src/pdfcrypt.js';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const run = (cmd, args) => {
  try {
    return { out: execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString(), code: 0 };
  } catch (e) {
    return { out: String(e.stdout || '') + String(e.stderr || ''), code: e.status || 1 };
  }
};
const out = path.join(root, 'test/out');
fs.mkdirSync(out, { recursive: true });
// PDF di partenza: lo crea pdfmake come nel programma (testo con accenti, tabella, metadati)
let src;
{
  const pm = (await import('pdfmake/build/pdfmake.js')).default;
  const vfs = (await import('pdfmake/build/vfs_fonts.js')).default;
  pm.vfs = (vfs.pdfMake || vfs).vfs || vfs.vfs || vfs;
  const def = {
    info: { title: 'Piano alimentare', author: 'Dott. Prova' },
    content: [
      { text: 'Piano alimentare · Rossi Mario', fontSize: 16 },
      'Colazione: yogurt greco (170 g) e frutta — perché sì: «àèéìòù»',
      {
        table: {
          body: [
            ['Pasto', 'Grammi'],
            ['Pranzo (riso)', '80 g'],
          ],
        },
      },
      { text: 'Pagina 2', pageBreak: 'before' },
    ],
  };
  src = await new Promise((res, rej) => {
    try {
      pm.createPdf(def).getBuffer((b) => res(new Uint8Array(b)));
    } catch (e) {
      rej(e);
    }
  });
}
fs.writeFileSync(path.join(out, 'cripta-chiaro.pdf'), src);
const enc = await protectPdf(src, 'Prova-1234');
const f = path.join(out, 'cripta-protetto.pdf');
fs.writeFileSync(f, enc);
const s = Buffer.from(enc).toString('latin1');
ok(
  /\/Encrypt \d+ 0 R/.test(s) && /\/V 5/.test(s) && /\/R 6/.test(s) && /\/AESV3/.test(s),
  'cifratura standard AES-256 (V5 R6)',
);
ok(
  !/Rossi|Colazione|Piano alimentare|Prova/.test(s),
  'nel file cifrato non si legge nessun testo (nemmeno titolo e autore)',
);
const chk = run('qpdf', ['--password=Prova-1234', '--check', f]);
ok(chk.code === 0 && /No syntax or stream encoding errors/.test(chk.out), 'qpdf: file corretto con la password');
const noPw = run('pdftotext', [f, '-']);
ok(noPw.code !== 0, 'senza password non si apre');
const wrong = run('pdftotext', ['-upw', 'prova-1234', f, '-']);
ok(wrong.code !== 0, 'con la password sbagliata non si apre');
const t1 = run('pdftotext', ['-upw', 'Prova-1234', f, '-']).out;
const t0 = run('pdftotext', [path.join(out, 'cripta-chiaro.pdf'), '-']).out;
ok(t1 === t0 && /àèéìòù/.test(t1) && /Pagina 2/.test(t1), 'con la password il testo è identico (accenti e 2 pagine)');
const info = run('pdfinfo', ['-upw', 'Prova-1234', f]).out;
ok(/Title:\s+Piano alimentare/.test(info) && /Pages:\s+2/.test(info), 'metadati e numero di pagine conservati');
const img = (args) => run('bash', ['-c', `pdftoppm -r 30 -f 1 -l 1 -png ${args} | md5sum`]).out;
ok(img(`-upw Prova-1234 ${f}`) === img(path.join(out, 'cripta-chiaro.pdf')), 'la prima pagina si vede identica');
// gli altri PDF del programma prodotti dai test (se ci sono)
const others = fs
  .readdirSync(out)
  .filter((n) => n.endsWith('.pdf') && !/^(cripta|email)-/.test(n))
  .slice(0, 12);
let good = 0;
for (const n of others) {
  const p = path.join(out, n);
  try {
    const e2 = await protectPdf(fs.readFileSync(p), 'Altra-pass9');
    const q = path.join(out, 'cripta-tmp.pdf');
    fs.writeFileSync(q, e2);
    if (run('pdftotext', ['-upw', 'Altra-pass9', q, '-']).out === run('pdftotext', [p, '-']).out) good++;
  } catch (e) {
    console.log('     ' + n + ': ' + e.message);
  }
}
ok(good === others.length, `anche gli altri PDF del programma (${good}/${others.length})`);
fs.rmSync(path.join(out, 'cripta-tmp.pdf'), { force: true });
let e1 = null;
try {
  await protectPdf(src, '12345');
} catch (e) {
  e1 = e;
}
ok(e1 && /almeno 6/.test(e1.message), 'password troppo corta rifiutata');
let e2 = null;
try {
  await protectPdf(enc, 'Prova-1234');
} catch (e) {
  e2 = e;
}
ok(e2 && /già protetto/.test(e2.message), 'un PDF già protetto non si cifra due volte');
let e3 = null;
try {
  await protectPdf(new TextEncoder().encode('ciao'), 'Prova-1234');
} catch (e) {
  e3 = e;
}
ok(e3 && /non è un PDF/.test(e3.message), 'un file che non è un PDF viene rifiutato');
const pws = Array.from({ length: 50 }, newDocPassword);
ok(
  pws.every((p) => /^[a-km-zA-HJ-NP-Z2-9]{5}-[a-km-zA-HJ-NP-Z2-9]{5}$/.test(p)) && new Set(pws).size === 50,
  'password nuove: 10 caratteri senza 0/O/1/l/I, tutte diverse',
);
if (fails) {
  console.log(fails + ' controlli falliti');
  process.exit(1);
}
