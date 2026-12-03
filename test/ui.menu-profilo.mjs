// Programma unico: menu dal nome «Software Coach» (Profilo, Pazienti, Agenda, Libreria, Marketing, Fatturato), Profilo con albo e studi
// (rinominare uno studio aggiorna le anamnesi; gli studi si scelgono nell'anamnesi), Marketing (numeri, tabella per classificare che
// non segna l'anamnesi come compilata, consenso alle promozioni), Fatturato (mesi, Invio al mese dopo, extra, spese, tasse, impostazioni).
// PRIVACY: fatturato mai nella copia della libreria; «Consigliato da» nell'Excel ma non nel PDF dell'anamnesi. Serve dist-studio/.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, out } from './paths.mjs';
import { calcYear, normFatt, yearOf } from '../studio/src/fatturato.js';

const dist = path.join(root, 'dist-studio');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
};
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404);
    res.end('nf');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
  locale: 'it-IT',
  timezoneId: 'Europe/Rome',
});
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url });
await ctx.route('https://cdnjs.cloudflare.com/**', (route) => {
  const f = path.join(root, 'dist/vendor', path.basename(new URL(route.request().url()).pathname));
  if (fs.existsSync(f)) route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) });
  else route.abort();
});
const RIF = 'Medico-ZZ'; // «Consigliato da»: deve finire nell'Excel, mai nel PDF
await ctx.addInitScript(() => {
  if (localStorage.getItem('test.seeded')) return;
  localStorage.setItem('test.seeded', '1');
  const L = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  localStorage.setItem('studio.setup.v1', '1');
  L('studio.prac.v1', {
    name: 'Dott. Prova',
    title: 'Biologo Nutrizionista',
    studio: 'Studio Test',
    contact: '020000000',
  });
  for (const k of ['home', 'folder', 'lib', 'profile', 'mkt', 'fatt']) localStorage.setItem('studio.tour.' + k, '1');
  for (const k of ['home', 'work', 'patient', 'week', 'foods']) localStorage.setItem('sd.tour.' + k, '1');
  const P = (id, s, f, anam, days, created) => ({
    id,
    surname: s,
    first: f,
    createdAt: Date.parse(created + 'T10:00:00'),
    updatedAt: 1,
    anam,
    meas: { v: 1, rows: days.map((d, i) => ({ id: id + i, d, v: { peso: 70 } })) },
  });
  L('studio.patients.v1', [
    P(
      'pz1',
      'Rossi',
      'Mario',
      { studio: 'Vecchio Studio', source: ['google'], phone: '333 0001', updated: 1700000000000 },
      ['2026-03-01', '2026-05-10'],
      '2026-03-01',
    ),
    P('pz2', 'Verdi', 'Anna', { studio: 'Vecchio Studio', source: ['passaparola'] }, ['2026-04-05'], '2026-04-05'),
    P('pz3', 'Bianchi', 'Luca', {}, ['2026-06-11'], '2026-06-11'),
  ]);
});
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !/favicon|404/.test(m.text()))
    errors.push(m.type() + ': ' + m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const readLS = (k) => page.evaluate((key) => JSON.parse(window.__kv.getItem(key) || 'null'), k);
const pz = async (id) => ((await readLS('studio.patients.v1')) || []).find((p) => p.id === id) || {};
const T = (ms) => page.waitForTimeout(ms);
const menu = async (id) => {
  await page.click('[data-nav-menu]');
  await page.click(`[data-go="${id}"]`);
};
const scarica = async (clic) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), clic()]);
  const file = path.join(out, 'menu-' + dl.suggestedFilename());
  await dl.saveAs(file);
  return file;
};

await page.goto(url);
await page.waitForSelector('[data-page="home"]');

// ---------------- A. menu ----------------
ok(
  (await page.locator('.snav').count()) === 0 &&
    (await page.locator('[data-nav-menu]').innerText()).includes('Pazienti'),
  'A1. il nome del programma mostra la sezione in cui sei (niente più pulsanti Pazienti/Libreria)',
);
await page.click('[data-nav-menu]');
const voci = await page.locator('.appmenu [data-go]').evaluateAll((els) => els.map((e) => e.getAttribute('data-go')));
ok(
  JSON.stringify(voci) ===
    JSON.stringify(['profile', 'home', 'agenda', 'lib', 'mkt', 'fatt', 'trash', 'dati', 'guida']),
  `A2. menu: Profilo, Pazienti, Agenda, Libreria, Marketing, Fatturato, Cestino, Dati, Guida (${voci.join(', ')})`,
);
ok(
  (await page.locator('.appmenu [aria-current="page"]').getAttribute('data-go')) === 'home',
  'A3. la sezione in cui sei è segnata',
);
await page.keyboard.press('ArrowDown');
ok(
  (await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-go'))) === 'agenda',
  'A4. frecce per muoversi nel menu',
);
await page.keyboard.press('Escape');
ok((await page.locator('.appmenu').count()) === 0, 'A5. Esc chiude il menu');
await menu('lib');
await page.waitForSelector('[data-page="lib"]');
ok((await page.locator('[data-nav-menu] small').innerText()) === 'Libreria', 'A6. dal menu alla Libreria');

// A7. partendo da zero non c'è nessuno studio: nell'anamnesi solo «Online» (gli studi scritti nelle anamnesi di altri pazienti non compaiono)
await menu('home');
await page.click('[data-pid="pz3"]');
await page.waitForSelector('[data-anam]');
await page.click('[data-ms-open="studio"]');
const zero = await page
  .locator('[data-ms="studio"] .ms-row:not([hidden]) [data-pk]')
  .evaluateAll((els) => els.map((e) => e.getAttribute('data-pk')));
ok(
  JSON.stringify(zero) === JSON.stringify(['studio:Online']),
  `A7. senza studi nel Profilo l’anamnesi propone solo «Online» (${zero.join(', ')})`,
);
await page.keyboard.press('Escape');

// ---------------- B. profilo ----------------
await menu('profile');
await page.waitForSelector('[data-page="profile"]');
await page.fill('[data-f="albo"]', 'Albo Prova n. ZZ_123');
await page.fill('[data-f="piva"]', '01234567890');
ok(
  (await page.locator('[data-pp-albo]').innerText()).includes('ZZ_123'),
  'B1. l’anteprima del PDF mostra l’iscrizione all’albo',
);
ok(
  (await page.locator('[data-found-studios]').innerText()).includes('Vecchio Studio'),
  'B2. propone gli studi già scritti nelle anamnesi',
);
await page.click('[data-add-found="Vecchio Studio"]');
await page.click('[data-add-studio]');
const nuovo = page.locator('[data-studio]').last();
await nuovo.locator('[data-f="st-name"]').fill('Studio Sud');
await nuovo.locator('[data-f="st-addr"]').fill('Via Prova 1');
await T(700);
let prac = await readLS('studio.prac.v1');
ok(
  prac.albo === 'Albo Prova n. ZZ_123' &&
    prac.piva === '01234567890' &&
    prac.studios.map((s) => s.name).join('|') === 'Vecchio Studio|Studio Sud' &&
    prac.studios[1].addr === 'Via Prova 1',
  'B3. profilo salvato da solo: albo, partita IVA, due studi con indirizzo',
);
// rinomina: le anamnesi che lo usavano si aggiornano, senza segnarle come compilate
const primo = page.locator('[data-studio]').first().locator('[data-f="st-name"]');
await primo.fill('Studio Nord');
await primo.press('Tab');
await T(700);
const p1 = await pz('pz1');
const p2 = await pz('pz2');
ok(
  p1.anam.studio === 'Studio Nord' && p2.anam.studio === 'Studio Nord',
  'B4. studio rinominato: aggiornato nelle cartelle che lo usavano',
);
ok(
  p1.anam.updated === 1700000000000 && !p2.anam.updated && p2.anam.mktAt > 0,
  'B5. la rinomina non cambia la data dell’anamnesi (né la segna compilata)',
);

// ---------------- C. anamnesi: studi del profilo, «Consigliato da», consenso alle promozioni, PDF ed Excel ----------------
await menu('home');
await page.click('[data-pid="pz3"]');
await page.waitForSelector('[data-anam]');
await page.click('[data-ms-open="studio"]');
const opz = await page
  .locator('[data-ms="studio"] .ms-row:not([hidden]) [data-pk]')
  .evaluateAll((els) => els.map((e) => e.getAttribute('data-pk')));
ok(
  JSON.stringify(opz) === JSON.stringify(['studio:Studio Nord', 'studio:Studio Sud', 'studio:Online']),
  `C1. anamnesi: si scelgono gli studi del Profilo e «Online» (${opz.join(', ')})`,
);
await page.click('[data-pk="studio:Studio Sud"]');
await page.keyboard.press('Escape');
await page.fill('[data-f="ref"]', RIF);
await page.fill('[data-f="promo"]', '2026-06-11');
await page.waitForFunction(() => {
  const p = JSON.parse(window.__kv.getItem('studio.patients.v1')).find((x) => x.id === 'pz3');
  return p.anam && p.anam.studio === 'Studio Sud' && p.anam.ref && p.anam.promo;
});
ok(true, 'C2. studio, «Consigliato da» e consenso alle promozioni salvati nell’anamnesi');
// un nuovo studio scritto nell'anamnesi entra nel Profilo
await page.click('[data-ms-open="studio"]');
await page.fill('[data-ms-open="studio"]', 'Studio Est');
await page.click('[data-ms-addrow="studio"]');
await page.keyboard.press('Escape');
await T(400);
prac = await readLS('studio.prac.v1');
ok(
  prac.studios.some((s) => s.name === 'Studio Est') && (await pz('pz3')).anam.studio === 'Studio Est',
  'C3. un nuovo studio scritto nell’anamnesi entra anche nel Profilo',
);
// C3b. «come ci ha trovato»: le voci mai scelte in nessuna cartella si cancellano dall'elenco, quelle usate no
await page.click('[data-ms-open="source"]');
ok(
  (await page.locator('[data-ms-del="source:doctolib"]').count()) === 1 &&
    (await page.locator('[data-ms-del="source:google"]').count()) === 0 &&
    (await page.locator('[data-ms-del="source:passaparola"]').count()) === 0,
  'C3b. cestino solo accanto alle voci non usate (Doctolib sì, Google e Passaparola no)',
);
await page.click('[data-ms-del="source:doctolib"]');
await T(200);
ok(
  (await page.locator('[data-ms="source"] [data-pk="source:doctolib"]').count()) === 0 &&
    JSON.parse(await page.evaluate(() => window.__kv.getItem('anam.custom.v1'))).hiddenSources.includes('doctolib'),
  'C3c. la voce cancellata sparisce dall’elenco e resta cancellata',
);
await page.fill('[data-ms-open="source"]', 'Volantino');
await page.click('[data-ms-addrow="source"]');
await T(300);
ok(
  (await page.locator('[data-ms-del="source:x:Volantino"]').count()) === 0,
  'C3d. una voce nuova scelta in questa cartella non si può cancellare',
);
await page.click('[data-ms="source"] .ms-c.other .ms-x, [data-ms="source"] .ms-c .ms-x >> nth=-1');
await T(700);
await page.click('[data-ms-open="source"]');
await page.click('[data-ms-del="source:x:Volantino"]');
await T(200);
ok(
  !JSON.parse(await page.evaluate(() => window.__kv.getItem('anam.custom.v1'))).sources.includes('Volantino'),
  'C3e. tolta dalla cartella, anche la voce aggiunta da te si cancella',
);
await page.keyboard.press('Escape');
await page.click('[data-ms-open="studio"]');
await page.click('[data-pk="studio:Studio Sud"]');
await page.keyboard.press('Escape');
await T(300);
const pdf = await scarica(() => page.click('[data-anam-pdf-btn]'));
const testo = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
ok(
  testo.includes('ZZ_123') && /Studio Sud/.test(testo),
  'C4. PDF dell’anamnesi: iscrizione all’albo nell’intestazione e studio del paziente',
);
ok(!testo.includes(RIF), 'C5. PRIVACY: «Consigliato da» non va nel PDF del paziente');
const xlsx = await scarica(() => page.click('[data-anam-xlsx]'));
const stringhe = execFileSync('unzip', ['-p', xlsx, 'xl/sharedStrings.xml'], { encoding: 'utf8', maxBuffer: 1 << 26 });
ok(
  stringhe.includes(RIF) && stringhe.includes('Consenso comunicazioni promozionali'),
  'C6. l’Excel (file del professionista) ha «Consigliato da» e il consenso alle promozioni',
);

// ---------------- D. marketing ----------------
await menu('mkt');
await page.waitForSelector('[data-page="mkt"]');
const num = async (k) => (await page.locator(`[data-stat="${k}"] .ms-v`).innerText()).trim();
ok(
  (await num('total')) === '3' && (await num('todo')) === '1',
  `D1. 3 pazienti, 1 da classificare: Bianchi non ha il canale (${await num('total')}, ${await num('todo')})`,
);
const sorgenti = await page.locator('[data-mk="sources"] .mb-l').allInnerTexts();
ok(
  sorgenti.includes('Google') && sorgenti.includes('Passaparola') && sorgenti.includes('Non indicato'),
  'D2. «Come ti hanno trovato»: Google, Passaparola, Non indicato',
);
const studi = await page.locator('[data-mk="studios"] .mb-l').allInnerTexts();
ok(studi[0] === 'Studio Nord' && studi.includes('Studio Sud'), 'D3. «Per studio»: Studio Nord (2) in cima, Studio Sud');
// classifica dalla tabella: canale di Bianchi
const riga = page.locator('[data-mk-row="pz3"]');
await riga.locator('[data-mk-set-src]').selectOption('instagram');
await T(300);
let b3 = await pz('pz3');
ok(
  b3.anam.source.join() === 'instagram' && b3.anam.mktAt > 0 && (await num('todo')) === '0',
  'D4. canale scelto dalla tabella: salvato nell’anamnesi, nessuno più da classificare',
);
// Verdi non ha mai compilato l'anamnesi: classificarla non la segna come compilata
await page.locator('[data-mk-row="pz2"] [data-mk-promo]').check();
await page.locator('[data-mk-row="pz2"] [data-mk-ref]').fill('Rossi Mario');
await page.locator('[data-mk-row="pz2"] [data-mk-ref]').press('Enter');
await T(400);
const v2 = await pz('pz2');
ok(
  /^\d{4}-\d{2}-\d{2}$/.test(v2.anam.promo) && v2.anam.ref === 'Rossi Mario' && !v2.anam.updated,
  'D5. consenso (data di oggi) e «Consigliato da» dalla tabella; l’anamnesi resta «da compilare»',
);
ok(
  (await page.locator('[data-mk="refs"] .mb-l').allInnerTexts()).includes('Rossi Mario'),
  'D6. «Chi ti manda pazienti»',
);
await page.locator('[data-mk-row="pz1"] [data-mk-promo]').check();
await T(300);
await page.click('[data-copy-promo]');
await T(200);
const appunti = await page.evaluate(() => navigator.clipboard.readText());
ok(
  appunti === 'Rossi Mario: 333 0001',
  `D7. contatti copiati: solo chi ha consenso e telefono (${JSON.stringify(appunti)})`,
);
await page.selectOption('[data-mk-studio]', 'Studio Sud');
ok((await num('total')) === '1', 'D8. filtro per studio');
await page.selectOption('[data-mk-studio]', '');
// il paziente senza studio torna «da classificare»
await page.locator('[data-mk-row="pz2"] [data-mk-set-studio]').selectOption('');
await T(300);
ok((await num('todo')) === '1', 'D9. senza studio: «Da classificare» 1');
await page.click('[data-stat="todo"]');
await T(300);
ok((await page.locator('[data-mk-row]').count()) === 1, 'D10. il riquadro «Da classificare» mostra solo chi manca');

// ---------------- E. fatturato ----------------
await menu('fatt');
await page.waitForSelector('[data-page="fatt"]');
const anno = String(new Date().getFullYear());
const cella = (y, m) => page.locator(`[data-cell="${y}:${m}"] input`);
await cella(anno, 0).click();
await page.keyboard.type('2.857');
await page.keyboard.press('Enter');
ok(await cella(anno, 1).evaluate((el) => el === document.activeElement), 'E1. Invio passa al mese dopo');
await page.keyboard.type('719,50');
await page.keyboard.press('Enter');
await page.keyboard.type('abc');
await page.keyboard.press('Enter');
await T(300);
let f = normFatt(await readLS('studio.fatt.v1'));
ok(
  yearOf(f, anno).m[0] === 2857 && yearOf(f, anno).m[1] === 719.5 && yearOf(f, anno).m[2] === null,
  'E2. «2.857» e «719,50» salvati; un testo che non è un importo non si salva',
);
await page.click('[data-fatt="extra"] [data-add-item="extra"]');
await page.locator('[data-fatt="extra"] [data-eur="extra-v"]').last().fill('300');
await page.locator('[data-fatt="extra"] [data-eur="extra-v"]').last().press('Enter');
await page.click('[data-fatt="spese"] [data-add-item="spese"]');
await page.locator('[data-fatt="spese"] select').last().selectOption('mkt');
await page.locator('[data-fatt="spese"] [data-eur="spese-v"]').last().fill('100');
await page.locator('[data-fatt="spese"] [data-eur="spese-v"]').last().press('Enter');
await T(300);
f = normFatt(await readLS('studio.fatt.v1'));
const r = calcYear(yearOf(f, anno), f.tax, +anno);
const eur = (n) =>
  `${n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true })} €`;
ok(r.F === 3576.5 && r.E === 300 && r.S === 100, 'E3. un guadagno extra e una spesa (pubblicità) salvati');
ok(
  (await page.locator(`[data-tax-total="${anno}"]`).innerText()) === eur(r.T) &&
    (await page.locator(`[data-net="${anno}"]`).innerText()) === eur(r.N),
  `E4. la tabella delle tasse mostra il conto giusto (${eur(r.T)}, netto ${eur(r.N)})`,
);
ok(
  (await page.locator(`[data-total="${anno}"]`).innerText()).replace(/\s/g, ' ') === '3.876,5 €' ||
    (await page.locator(`[data-total="${anno}"]`).innerText()).includes('3.877'),
  'E5. totale con gli extra',
);
await page.click('[data-tax-toggle]');
await page.selectOption('[data-tax="rate"]', '15');
await T(300);
f = normFatt(await readLS('studio.fatt.v1'));
ok(
  f.tax.rate === 15 &&
    (await page.locator(`[data-tax-total="${anno}"]`).innerText()) === eur(calcYear(yearOf(f, anno), f.tax, +anno).T),
  'E6. imposta al 15%: il conto si aggiorna',
);
// marketing: costo per nuovo paziente con la spesa in pubblicità dell'anno
await menu('mkt');
await page.selectOption('[data-mk-period]', anno);
ok(
  (await page.locator('[data-stat="adv"]').innerText()).includes('100'),
  'E7. Marketing: spesa in pubblicità dal Fatturato',
);
await page.reload();
await page.waitForSelector('[data-nav-menu]');
await menu('fatt');
ok((await cella(anno, 0).inputValue()) === '2.857', 'E8. dopo la ricarica gli incassi sono ancora lì');

// ---------------- F. privacy: il fatturato non va nella copia della libreria ----------------
await page.click('[data-nav-menu]');
await page.click('[data-go="dati"]');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-save="library"]')]);
const fileLib = path.join(out, 'menu-libreria.json');
await dl.saveAs(fileLib);
const lib = JSON.parse(fs.readFileSync(fileLib, 'utf8'));
ok(
  !('studio.fatt.v1' in lib.data) &&
    !('studio.patients.v1' in lib.data) &&
    !/2857|ZZ_123|01234567890/.test(JSON.stringify(lib)),
  'F1. PRIVACY: la copia della libreria non contiene fatturato, pazienti né profilo',
);

ok(errors.length === 0, 'G. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
console.log(fails ? `ui.menu-profilo: ${fails} controlli falliti` : 'ui.menu-profilo: tutto ok');
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
