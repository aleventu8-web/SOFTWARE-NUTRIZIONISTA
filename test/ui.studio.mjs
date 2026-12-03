// Programma unico «Software Coach» (dist-studio/): l'anamnesi si compila e si salva da sola (anche dopo aver ricaricato la pagina), il PDF e il foglio Excel
// dell'anamnesi si scaricano davvero (PDF senza note riservate né importanti, Excel completo), la copia della libreria non contiene dati dei pazienti
// e l'allenamento si apre dentro lo Studio per il paziente scelto. Serve dist-studio/ (lo crea «npm run build:studio»).
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, out } from './paths.mjs';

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
// pdfmake nel pacchetto da pubblicare viene da cdnjs: qui si serve la stessa versione dai file di dist/vendor
await ctx.route('https://cdnjs.cloudflare.com/**', (route) => {
  const f = path.join(root, 'dist/vendor', path.basename(new URL(route.request().url()).pathname));
  if (fs.existsSync(f)) route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) });
  else route.abort();
});
// Dati di partenza (solo alla prima apertura: dopo la ricarica restano quelli salvati dal programma). Le «sentinelle» servono a riconoscere i testi
// riservati dentro i file scaricati.
const SENTINELLA_RISERVATA = 'RISERVATA-ZZ';
const SENTINELLA_IMPORTANTE = 'IMPORTANTE-ZZ';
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
  for (const k of ['home', 'folder', 'lib']) localStorage.setItem('studio.tour.' + k, '1'); // la guida a finestrelle è già «vista»
  for (const k of ['home', 'homeE', 'libE', 'editor', 'client', 'weeks', 'exercises'])
    localStorage.setItem('schede.v1.tour.' + k, 'true');
  for (const k of ['home', 'work', 'patient', 'week', 'foods']) localStorage.setItem('sd.tour.' + k, '1');
  L('studio.patients.v1', [
    {
      id: 'pz1',
      surname: 'Rossi',
      first: 'Mario',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      meas: { v: 1, rows: [{ id: 'm1', d: '2026-10-01', v: { peso: 82.4, glicemia: 98 } }] },
    },
  ]);
  L('sd.prot.hidden.v1', ['med-1300']); // un elemento della libreria (protocollo di serie nascosto), per provare la copia della libreria
});

const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !/favicon|404/.test(m.text()))
    errors.push(m.type() + ': ' + m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('response', (r) => {
  if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`);
});
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const readLS = (k) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || 'null'), k);
const anamSalvata = async () => ((await readLS('studio.patients.v1')) || [])[0]?.anam || {};
const apriAnamnesi = async () => {
  await page.waitForSelector('[data-pid="pz1"]');
  await page.click('[data-pid="pz1"]');
  await page.waitForSelector('[data-anam]'); // aprendo il paziente la prima scheda è l'anamnesi
};
const scarica = async (clic) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), clic()]);
  const file = path.join(out, 'studio-' + dl.suggestedFilename());
  await dl.saveAs(file);
  return file;
};

await page.goto(url);
await apriAnamnesi();

// ---------------- A. si compila l'anamnesi e si salva da sola ----------------
// l'anamnesi: ogni sezione è una scheda sempre aperta
ok(
  (await page.locator('.an-main .an-sec.card[data-an]').count()) >= 7,
  'A0. anamnesi: tutte le sezioni visibili come schede, senza aprirle',
);
await page.click('[data-pk="sex:F"]');
await page.fill('[data-f="born"]', '1985-04-12');
await page.fill('[data-f="job"]', 'impiegata');
await page.fill('[data-f="email"]', 'prova@email.it');
await page.fill('[data-f="avoid"]', 'funghi, cipolla, CONTROLLO-ZZ'); // testo che nel PDF deve comparire: prova che la ricerca delle sentinelle funziona
await page.click('[data-ms-open="diet"]');
await page.click('[data-pk="diet:lattosio"]');
await page.keyboard.press('Escape');
await page.fill('[data-f="note"]', SENTINELLA_RISERVATA); // «Note riservate» (sezione Consensi)
await page.fill('[data-f="important"]', SENTINELLA_IMPORTANTE); // «Note importanti» (colonna a destra)
await page.waitForFunction(() => {
  const a = (JSON.parse(localStorage.getItem('studio.patients.v1') || '[]')[0] || {}).anam || {};
  return a.job === 'impiegata' && a.important && a.note;
});
// sport nel «Dispendio energetico»: kcal a seduta, della settimana e al giorno su una riga
await page.click('[data-ms-open="sport"]');
await page.click('[data-pk="sport:palestra"]');
await page.keyboard.press('Escape');
await page.fill('[data-f="sp-h-palestra"]', '1');
await page.fill('[data-f="sp-f-palestra"]', '3');
await page.waitForSelector('[data-sport-kcal="palestra"]');
const kk = await page.evaluate(() => {
  const r = document.querySelector('[data-sport-kcal="palestra"]');
  const n = (sel) => parseFloat(r.querySelector(sel).textContent.replace(/\./g, ''));
  const tops = [...r.children].map((c) => Math.round(c.getBoundingClientRect().top));
  return {
    s: n('[data-sport-session]'),
    w: n('[data-sport-week]'),
    d: n('[data-sport-day]'),
    oneLine: new Set(tops).size === 1,
  };
});
ok(
  kk.s > 0 && Math.abs(kk.w - kk.s * 3) <= 2 && Math.abs(kk.d - kk.w / 7) <= 1 && kk.oneLine,
  `A4. palestra: ${kk.s} kcal/seduta, ${kk.w} kcal/settimana, ${kk.d} kcal/giorno, su una riga`,
);
// cammino e obiettivo di peso compatti: le kcal stanno sulla riga del titolo e le due caselle (unità e valore) sono larghe uguali
await page.fill('[data-f="en-steps"]', '8000');
await page.fill('[data-f="en-loss"]', '2');
await page.waitForSelector('[data-en-walk-kcal]');
await page.waitForSelector('[data-en-goal-kcal]');
const lay = await page.evaluate(() =>
  ['walk', 'goal'].map((k) => {
    const r = document.querySelector(`[data-en-${k}]`);
    const lab = r.querySelector('.en-l').getBoundingClientRect();
    const kc = r.querySelector(`[data-en-${k}-kcal]`).getBoundingClientRect();
    const seg = r.querySelector('.seg').getBoundingClientRect();
    const inp = r.querySelector('input').getBoundingClientRect();
    return {
      k,
      side: kc.left > lab.right && Math.abs(kc.top + kc.height / 2 - (lab.top + lab.height / 2)) < 8,
      eq: Math.abs(seg.width - inp.width) <= 2,
      h: Math.abs(seg.height - inp.height) <= 2,
    };
  }),
);
await page.locator('[data-anam-energy]').screenshot({ path: path.join(out, 'studio-dispendio.png') });
ok(
  lay.every((x) => x.side && x.eq && x.h),
  `A5. cammino e obiettivo: kcal accanto al titolo, unità e valore della stessa misura (${JSON.stringify(lay)})`,
);
const a1 = await anamSalvata();
ok(
  a1.sex === 'F' && a1.born === '1985-04-12' && a1.job === 'impiegata' && a1.email === 'prova@email.it',
  'A1. i campi compilati si salvano da soli nella cartella del paziente',
);
ok(
  Array.isArray(a1.diets) && a1.diets.includes('lattosio') && a1.avoid === 'funghi, cipolla, CONTROLLO-ZZ',
  'A2. scelte multiple e testo libero salvati',
);
ok(
  a1.note === SENTINELLA_RISERVATA && a1.important === SENTINELLA_IMPORTANTE,
  'A3. «Note riservate» e «Note importanti» salvate nel record del paziente',
);

// ---------------- B. dopo la ricarica i dati tornano uguali ----------------
await page.reload();
await apriAnamnesi();
ok(
  (await page.inputValue('[data-f="job"]')) === 'impiegata' &&
    (await page.inputValue('[data-f="email"]')) === 'prova@email.it',
  'B1. dopo la ricarica i campi sono ancora lì',
);
ok(
  (await page.inputValue('[data-f="important"]')) === SENTINELLA_IMPORTANTE,
  'B2. dopo la ricarica anche le note importanti',
);

// ---------------- C. PDF dell'anamnesi ----------------
const pdf = await scarica(() => page.click('[data-anam-pdf-btn]'));
const testo = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
ok(
  /^Anamnesi_Rossi_Mario_.*\.pdf$/.test(path.basename(pdf).replace('studio-', '')) && fs.statSync(pdf).size > 3000,
  'C1. PDF scaricato col nome «Anamnesi_Cognome_Nome_data.pdf»',
);
ok(
  /Rossi/.test(testo) &&
    /impiegata/.test(testo) &&
    /prova@email\.it/.test(testo) &&
    /funghi/.test(testo) &&
    testo.includes('CONTROLLO-ZZ'),
  'C2. PDF: nome del paziente e campi compilati (anche il testo di controllo)',
);
ok(/Dott\. Prova/.test(testo) && /Studio Test/.test(testo), 'C3. PDF: intestazione dello studio');
ok(/Glicemia/i.test(testo) && /2026|01\/10|1 ott/i.test(testo), 'C4. PDF: esami del sangue con la data');
ok(
  !testo.includes(SENTINELLA_RISERVATA) && !testo.includes(SENTINELLA_IMPORTANTE),
  'C5. PRIVACY: il PDF non contiene «Note riservate» né «Note importanti»',
);
ok(!(await page.locator('[data-anam-pdf-btn]').isDisabled()), 'C6. il pulsante torna disponibile dopo il download');

// ---------------- D. Excel dell'anamnesi (file completo per il professionista) ----------------
const xlsx = await scarica(() => page.click('[data-anam-xlsx]'));
const stringhe = execFileSync('unzip', ['-p', xlsx, 'xl/sharedStrings.xml'], { encoding: 'utf8', maxBuffer: 1 << 26 });
ok(/\.xlsx$/.test(xlsx) && fs.statSync(xlsx).size > 3000, 'D1. Excel scaricato');
ok(
  stringhe.includes('impiegata') && stringhe.includes(SENTINELLA_RISERVATA) && stringhe.includes(SENTINELLA_IMPORTANTE),
  "D2. l'Excel contiene i dati e le note (è il file completo)",
);

// ---------------- E. copie di sicurezza: la libreria non porta dati dei pazienti ----------------
await page.click('[data-nav="dati"]');
const copiaLib = JSON.parse(fs.readFileSync(await scarica(() => page.click('[data-save="library"]')), 'utf8'));
const testoLib = JSON.stringify(copiaLib);
ok(
  copiaLib.kind === 'library' && JSON.stringify(copiaLib.data['sd.prot.hidden.v1']).includes('med-1300'),
  'E1. copia della libreria: contiene gli elementi della libreria',
);
ok(
  ![
    'studio.patients.v1',
    'sd.pat.v1',
    'schede.v1.plans',
    'sd.notes.v1',
    'sd.alts.v1',
    'studio.prac.v1',
    'studio.fatt.v1',
    'studio.trash.v1',
  ].some((k) => k in copiaLib.data) && !/Rossi|impiegata|prova@email|RISERVATA-ZZ|IMPORTANTE-ZZ/.test(testoLib),
  'E2. PRIVACY: la copia della libreria non contiene pazienti, anamnesi, piani né note personali',
);
// copia dei pazienti: chiede una password e il file è cifrato (nessun dato leggibile)
await page.click('[data-save="data"]');
await page.waitForSelector('[data-pw1]');
ok(
  await page.locator('[data-pw-save]').isDisabled(),
  'E3a. copia dei pazienti: chiede una password (e non accetta quella vuota)',
);
await page.fill('[data-pw1]', 'Prova-1234');
await page.fill('[data-pw2]', 'Prova-1234');
const fileDati = await scarica(() => page.click('[data-pw-save]'));
const testoDati = fs.readFileSync(fileDati, 'utf8');
const copiaDati = JSON.parse(testoDati);
ok(
  /protetta\.json$/.test(fileDati) &&
    copiaDati.protected === 1 &&
    !/Rossi|impiegata|prova@email|RISERVATA-ZZ|IMPORTANTE-ZZ|studio\.patients/.test(testoDati),
  'E3. PRIVACY: la copia dei pazienti è cifrata con la password (nessun dato leggibile nel file)',
);
// una seconda copia nella stessa sessione non richiede di nuovo la password ed è sempre cifrata
await page.click('[data-nav="dati"]');
const testo2 = fs.readFileSync(await scarica(() => page.click('[data-save="data"]')), 'utf8');
ok(
  JSON.parse(testo2).protected === 1 && JSON.parse(testo2).data !== copiaDati.data,
  'E3b. seconda copia: stessa password della sessione, sempre cifrata (sale e IV nuovi)',
);
// riapertura: password sbagliata rifiutata, giusta accettata, il contenuto è quello dei pazienti
await page.locator('input[type=file]').first().setInputFiles(fileDati);
await page.waitForSelector('[data-pw-in]');
await page.fill('[data-pw-in]', 'sbagliata');
await page.click('[data-pw-open]');
await page.waitForSelector('[data-pw-err]');
ok(true, 'E4. password sbagliata: il file non si apre');
await page.fill('[data-pw-in]', 'Prova-1234');
await page.click('[data-pw-open]');
await page.waitForSelector('[data-apply]');
ok(
  /1 paziente|pazienti/.test(await page.locator('.modal').innerText()),
  'E5. password giusta: il file si apre e mostra i pazienti da ripristinare',
);
await page.keyboard.press('Escape');

// ---------------- F. allenamento dentro lo Studio ----------------
await page.waitForSelector('[data-anam-new-train]');
await page.click('[data-anam-new-train]');
const fh = page.frameLocator('iframe[data-app="train"]');
await fh.locator('.pcard').first().waitFor({ timeout: 30000 });
ok((await fh.locator('.pcard:not(.add)').count()) >= 5, 'F1. allenamento nello Studio: elenco dei protocolli');
await fh
  .locator('.pcard')
  .first()
  .getByRole('button', { name: /Usa questo/ })
  .click();
await fh.locator('.topbar').waitFor({ timeout: 15000 });
await page.waitForFunction(() => JSON.parse(localStorage.getItem('schede.v1.plans') || '[]').length === 1);
const schede = await readLS('schede.v1.plans');
ok(
  schede[0].client.surname === 'Rossi' && schede[0].client.name === 'Mario',
  'F2. la scheda nasce già intestata al paziente scelto (cognome e nome)',
);
const frame = page.frames().find((f) => /train\/index/.test(f.url()));
const dove = await frame.evaluate(() => window.__studioApp.call('where'));
ok(
  dove && dove.plan === schede[0].id && dove.view === 'program' && dove.exercises === false,
  'F3. comando «where» dello Studio: programma nuovo aperto al passo 1 (Programma)',
);
await frame.evaluate(() => window.__studioApp.call('exercises'));
ok(
  (await frame.evaluate(() => window.__studioApp.call('where'))).exercises === true,
  'F4. comando «exercises»: si apre il database esercizi',
);
await frame.evaluate(() => window.__studioApp.call('flush'));

ok(
  errors.length === 0,
  'G. nessun errore in console né risposte di rete fallite' +
    (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''),
);
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
