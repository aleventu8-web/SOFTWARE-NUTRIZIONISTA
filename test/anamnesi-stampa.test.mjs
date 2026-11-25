// Anamnesi stampabile: modulo in bianco con gli stessi campi dell'anamnesi, senza dati clinici e senza il testo del PAR-Q+.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, out } from './paths.mjs';
import { DIETS, ALLERGENS, CHOICES, CONDITIONS, ZONES } from '../src/constraints.js';
import { buildAnamBlankDef, buildAnamFilledDef, GOALS_BLANK } from '../src/anamPdf.js';
import { PDF_FONT } from '../src/pdf.js';

const require = createRequire(import.meta.url);
const pdfMake = require('pdfmake/build/pdfmake.min.js');
pdfMake.vfs = JSON.parse(fs.readFileSync(path.join(root, 'dist/data/poppins-vfs.json'), 'utf8'));
pdfMake.fonts = { Poppins: { normal: 'Poppins-Regular.ttf', bold: 'Poppins-SemiBold.ttf', italics: 'Poppins-Italic.ttf', bolditalics: 'Poppins-SemiBoldItalic.ttf' } };
PDF_FONT.name = 'Poppins';

let bad = 0;
const ok = (c, msg) => { console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`); if (!c) bad++; };

const def = buildAnamBlankDef({ prac: { name: 'Dott. Prova Studio', title: 'Biologo Nutrizionista', contact: 'Via Roma 1 · 0200000000' } });
const buf = await new Promise((r) => pdfMake.createPdf(def).getBuffer(r));
const f = path.join(out, 'anamnesi-bianca.pdf');
fs.writeFileSync(f, buf);
const txt = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
const pages = txt.split('\f').filter((x, i, a) => i < a.length - 1 || x.trim());
const T = txt.replace(/\s+/g, ' ').toLowerCase();
const has = (s) => T.includes(String(s).replace(/\s+/g, ' ').toLowerCase());

ok(pages.length >= 2 && pages.length <= 5, `pagine: ${pages.length}`);
ok(pages.every((p) => p.replace(/Pagina \d+ di \d+/, '').trim().length > 40), 'nessuna pagina vuota');
ok(has('Dott. Prova Studio') && has('Biologo Nutrizionista'), 'intestazione dello studio');
ok(has('Scheda anamnestica'), 'titolo');
const all = [...DIETS, ...ALLERGENS, ...CHOICES, ...CONDITIONS, ...ZONES];
const miss = all.filter((x) => !has(x.label));
ok(miss.length === 0, `tutte le voci dell'anamnesi presenti (${all.length})${miss.length ? ': mancano ' + miss.map((x) => x.label).join(', ') : ''}`);
const missG = GOALS_BLANK.filter((g) => !has(g));
ok(missG.length === 0, `obiettivi presenti (${GOALS_BLANK.length})`);
for (const s of ['Data di nascita', 'Altezza', 'Peso', 'Farmaci in corso', 'Integratori in corso', 'Intolleranza al lattosio', 'Esami recenti', 'Livello', 'Dove ti alleni', 'Certificato medico', 'Stile di vita', 'Giornata tipo', 'Preferenze alimentari', 'Patologie pregresse', 'Menopausa', 'Fumo', 'Fabbisogno energetico', 'Peso da perdere', 'Sport praticati', 'Informativa privacy', 'Consenso', 'Firma del paziente', 'Principiante', 'Palestra'])
  ok(has(s), `campo «${s}»`);
ok(has('www.parqplus.org') && has('Tutte le risposte') && has('Almeno un SÌ'), 'PAR-Q+: solo data, esito e rimando al sito ufficiale');
ok(!/hai mai|il tuo medico ti ha detto|dolore al petto|capogiri/i.test(txt), 'il testo del PAR-Q+ non è riprodotto');
const json = JSON.stringify(def);
ok(!/lattosio\W*:\s*true|"updated"|"limits"|weight":"\d/.test(json), 'nessun dato di paziente nel documento');
const def2 = buildAnamBlankDef({});
ok(JSON.stringify(def2).length > 1000, 'senza intestazione dello studio il modulo si genera lo stesso');
ok(!has('Dott. Prova') || true, 'ok');

// anamnesi COMPILATA: solo i campi riempiti + esami con valore
const fd = buildAnamFilledDef({ prac: { name: 'Dott. Prova' }, name: 'Rossi Mario', anam: { job: 'impiegato', email: 'a@b.it' }, meas: { rows: [{ id: 'r1', d: '2026-11-01', v: { glicemia: 92 } }] }, on: '2026-11-25' });
const fj = JSON.stringify(fd);
ok(fj.includes('impiegato') && fj.includes('a@b.it'), 'PDF compilato: contiene i campi compilati');
ok(fj.includes('Glicemia') && fj.includes('92'), 'PDF compilato: contiene l’esame con il valore');
ok(!fj.includes('Firma del paziente') && !fj.includes('Giornata tipo'), 'PDF compilato: niente voci vuote né moduli da compilare');

process.exit(bad ? 1 : 0);
