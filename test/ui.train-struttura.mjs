// Allenamento (versione autonoma): pagina di scelta come la dieta, i quattro passi (Programma, Sedute con valori «per tutte le schede», Progressione, Consegna), PDF, modifica dei protocolli.
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, out } from './paths.mjs';

// compila l'app di allenamento (con pdfmake in locale) e la serve da una porta libera
const appDir = path.join(root, 'schede-allenamento');
const b = spawnSync('node', ['build.mjs'], { cwd: appDir, encoding: 'utf8' });
if (b.status !== 0) {
  console.log('FAIL compilazione: ' + (b.stderr || b.stdout));
  process.exit(1);
}
const dist = path.join(appDir, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p)) {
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
  viewport: { width: 1360, height: 1000 },
  acceptDownloads: true,
  locale: 'it-IT',
});
await ctx.addInitScript(() => {
  try {
    for (const k of ['home', 'editor', 'exercises', 'client', 'homeE', 'libE', 'weeks'])
      localStorage.setItem('schede.v1.tour.' + k, 'true');
  } catch (e) {
    /* ignora */
  }
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const ls = (k) => page.evaluate((x) => localStorage.getItem(x), k);
const plans = async () => JSON.parse((await ls('schede.v1.plans')) || '[]');
const prots = async () => JSON.parse((await ls('schede.v1.protocols')) || 'null');
const T = (ms) => page.waitForTimeout(ms);

await page.goto(url);
await page.waitForSelector('.home');

// ---------- 1. pagina di scelta
ok(
  /Programmi di allenamento|Nuovo programma/.test(await page.locator('.home-h h1').innerText()),
  'A. titolo della pagina di scelta',
);
ok(
  (await page.locator('ul.pgrid > li.pcard[data-proto]').first().locator('[data-pc-phases]').innerText()).startsWith(
    '6 schede + scarico · 25 settimane',
  ),
  'A2. ogni protocollo dice quante schede ha e quanto dura',
);
ok((await page.locator('ul.pgrid > li.pcard[data-proto]').count()) >= 5, 'B. i protocolli sono carte compatte');
const c0 = page.locator('ul.pgrid > li.pcard[data-proto]').first();
ok(
  (await c0.locator('button:has-text("Usa questo protocollo")').count()) === 1 &&
    (await c0.locator('[data-edit-proto]').count()) === 1,
  'C. ogni carta ha «Usa questo protocollo» e «Modifica»',
);
ok(
  (await page.locator('li.padd [data-add-select]').count()) === 1 &&
    (await page.locator('li.padd [data-add-go]').count()) === 1,
  'D. c’è «Aggiungi protocollo» con «Copia e modifica»',
);
ok(
  (await page.locator('[data-proto-export]').count()) === 1 && (await page.locator('[data-io=proto]').count()) === 1,
  'E. esporta e importa i protocolli',
);
await page.fill('input[placeholder="es. Rossi"]', 'Verdi');
await page.fill('input[placeholder="es. Mario"]', 'Anna');
await page.fill('.home-search input', 'vuota');
ok((await page.locator('ul.pgrid > li.pcard[data-proto]').count()) === 1, 'F. la ricerca filtra i protocolli');
await page.fill('.home-search input', '');

// ---------- 2. nuovo programma
await page
  .locator('ul.pgrid > li.pcard[data-proto]')
  .nth(2)
  .locator('button:has-text("Usa questo protocollo")')
  .click();
await page.waitForSelector('[data-view=program]');
const top = await page.locator('.topbar').innerText();
const steps = await page.locator('[data-step]').allInnerTexts();
ok(
  ['PDF paziente', 'Salva programma'].every((w) => top.includes(w)) &&
    steps.length === 4 &&
    ['Programma', 'Sedute', 'Progressione', 'Consegna'].every((w, i) => steps[i].includes(w)),
  'G. barra in alto con «Salva programma» e PDF paziente; sotto i quattro passi',
);
ok(
  (await page.locator('[data-step-head=program]').innerText()).includes('Programma') &&
    (await page.locator('.pat').count()) === 1 &&
    (await page.locator('[data-settings]').count()) === 1,
  'H. un programma nuovo si apre dal passo 1: paziente e data, schede e durata, impostazioni',
);
ok(
  (await page.locator('.gp').count()) === 2 &&
    (await page.locator('[data-gp] .gp-b').count()) === 0 &&
    (await page.locator('[data-prog] .prog-r').count()) === 7,
  'I. «Schede e durata» aperta, «Parte generale» chiusa',
);
await page.locator('[data-gp] .gp-h').click();
ok(
  (await page.locator('.gb .gb-in').first().inputValue()).includes('Principi'),
  'L. «Parte generale» si apre con i testi',
);
const nH2 = await page.locator('.gb[data-kind=h2]').count();
ok(
  (await page.locator('.gp-b .tcard').count()) === 0 &&
    nH2 >= 4 &&
    (await page.locator('.gb[data-kind=h3]').count()) >= 3 &&
    (await page.locator('.gb[data-kind=p]').count()) >= 3,
  'L2. «Parte generale» scritta come la dieta: titoli, sottotitoli e paragrafi, senza riquadri (' + nH2 + ' titoli)',
);
await page.click('[data-gen-foldall]');
await T(200);
ok(
  (await page.locator('.gb').count()) === nH2 && (await page.locator('.gb-more').count()) === nH2,
  'L3. «Comprimi tutto»: restano solo i titoli, con quanti testi nascondono',
);
await page.locator('.gb[data-kind=h2] .gb-fold').first().click();
await T(200);
ok(
  (await page.locator('.gb').count()) > nH2 && (await page.locator('.gb[data-kind=h2] .gb-more').count()) === nH2 - 1,
  'L4. un clic sul titolo lo riapre',
);
await page.click('[data-gen-openall]');
await T(200);
const nGb = await page.locator('.gb').count();
await page.click('[data-gen-add=note]');
await T(200);
await page.keyboard.type('Porta sempre una borraccia');
await page.locator('.gp-b h5').first().click();
await T(200);
await page.click('[data-gen-add=p]');
await T(200);
await page.keyboard.type('Riservato di prova');
await page.locator('.gp-b h5').first().click();
await T(200);
await page.locator('.gb').last().hover();
await page.locator('.gb').last().locator('[data-gb-hide]').click();
await T(200);
ok(
  (await page.locator('.gb').count()) === nGb + 2 &&
    (await page.locator('.gb.is-hidden').count()) === 1 &&
    (await page.locator('.gb-priv').innerText()).includes('solo professionista'),
  'L5. si aggiungono una nota e un paragrafo «solo professionista»',
);
await page.locator('.gb[data-kind=note]').hover();
await page.locator('.gb[data-kind=note] [aria-label="Sposta su"]').click();
await T(200);
ok(
  (await page
    .locator('.gb')
    .nth(nGb - 1)
    .getAttribute('data-kind')) === 'note',
  'L6. i blocchi si spostano su e giù',
);
await page.locator('.gb[data-kind=note] .gb-kind').selectOption('p');
await T(200);
await page
  .locator('.gb')
  .nth(nGb - 1)
  .locator('.gb-kind')
  .selectOption('note');
await T(200);
ok((await page.locator('.gb[data-kind=note]').count()) === 1, 'L7. il tipo di testo si cambia dal menu del blocco');
await page.click('[data-gen-add=pb]');
await T(200);
for (let k = 0; k < 3; k++) {
  await page.locator('.gb[data-kind=pb]').hover();
  await page.locator('.gb[data-kind=pb] [aria-label="Sposta su"]').click();
  await T(150);
}
ok(
  (await page
    .locator('.gb')
    .nth(nGb - 1)
    .getAttribute('data-kind')) === 'pb' && (await page.locator('.gb[data-kind=pb] .gb-pb').count()) === 1,
  'L8. «Nuova pagina» si aggiunge e si sposta su, subito prima della nota',
);
await page.locator('[data-gp] .gp-h').click();
ok(
  (await page.locator('.side-sec[data-sec=important]').count()) === 1 &&
    (await page.locator('.side-sec[data-sec=volume]').count()) === 1 &&
    (await page.locator('.side-sec[data-sec=adv]').count()) === 0,
  'M. colonna laterale: note importanti e volume (le impostazioni sono nel passo 1)',
);
ok((await page.locator('[data-settings] .set-grid.adv').count()) === 0, 'N. impostazioni avanzate chiuse');
await page.click('[data-adv]');
await T(200);
ok(
  (await page.locator('[data-settings] .set-grid.adv .tlist li').count()) >= 10,
  'N2. si aprono: conteggio del volume, fasce per muscolo, stima della durata',
);
await page.click('[data-adv]');
await T(200);
await T(900);
let pl = await plans();
ok(pl.length === 1 && pl[0].client.surname === 'Verdi', 'O. la scheda si salva da sola');

// ---------- 3. passo 2 · Sedute: valori scritti per tutte le settimane
await page.click('[data-step-next]'); // «Avanti: 2 · Sedute»
await page.waitForSelector('[data-view=pro]');
const row0 = () => page.locator('[data-view=pro] .row').first();
let reps = row0().locator('.c-reps input');
await reps.click();
await reps.fill('12-15');
await reps.press('Enter');
await T(500);
ok((await row0().locator('.c-reps .cell.fx').count()) === 1, 'P. puntino verde sulle ripetizioni scritte');
await T(700);
const b0 = (await plans())[0].sessions[0].blocks[0];
ok(
  JSON.stringify((b0.fixed || {}).reps) === '[12,15]' && !((b0.over || {})['1'] || {}).reps,
  'Q. salvate come valore per tutte le settimane (non come eccezione)',
);
// cardio: tapis roulant con tipo Cardio, durata in minuti, niente recupero né RIR, intensità per il paziente
await page.locator('[data-tour="e-add"]').first().click();
await page.locator('.mi:has-text("Esercizio")').first().click();
await page.getByLabel('Cerca esercizio').fill('camminata su tapis roulant inclinato');
await page.keyboard.press('Enter');
await T(400);
const rowC = page.locator('[data-view=pro] .sess').first().locator('.row').last();
await rowC.locator('[data-ex-more]').click();
await T(200);
ok(
  (await rowC.locator('.exd-type').inputValue()) === 'cardio' &&
    (await rowC.locator('.c-reps input').inputValue()) === '20 min' &&
    (await rowC.locator('.c-rest .dash').count()) === 1 &&
    (await rowC.locator('.c-rir .dash').count()) === 1,
  'AC1. cardio: tipo Cardio (nei dettagli), durata «20 min», niente recupero né RIR',
);
const dur = rowC.locator('.c-reps input');
await dur.click();
await dur.fill('30');
await dur.press('Enter');
const altre = rowC.locator('[aria-label="Altre indicazioni del cardio"]');
await altre.fill('pendenza 10%, 5,5 km/h');
await altre.press('Enter');
await T(900);
const bc = (await plans())[0].sessions[0].blocks.at(-1);
ok(
  bc.role === 'cardio' &&
    bc.sets === 1 &&
    JSON.stringify(bc.fixed.reps) === '[30,30]' &&
    bc.intensity === 'pendenza 10%, 5,5 km/h',
  'AC2. salvati 30 minuti per tutte le settimane e l’intensità',
);
await page.click('[data-step="patient"]');
await T(500);
const cv = await page.locator('.pd-t').first().innerText();
ok(
  cv.includes('30 min') && cv.includes('pendenza 10%, 5,5 km/h'),
  'AC3. Consegna: «30 min» e l’intensità sotto il nome',
);
await page.click('[data-step="pro"]');
await T(400);
const sets = row0().locator('.c-sets input');
const s0 = Number(await sets.inputValue());
await sets.click();
await sets.fill(String(s0 + 1));
await sets.press('Enter');
await T(500);
ok(Number(await row0().locator('.c-sets input').inputValue()) === s0 + 1, 'R. serie di partenza cambiate');

// ---------- 4. passo 3 · Progressione
await page.click('[data-step="weeks"]');
await T(600);
ok(
  (await page.locator('[data-ptable]').count()) === 1 &&
    (await page.locator('.weekbar .wk[data-wk]').count()) === 7 &&
    (await page.locator('[data-wk-add]').count()) === 1 &&
    (await page.locator('.side').count()) === 0,
  'S. tabella di tutte le schede (a tutta larghezza), 6 schede, scarico e «+ Scheda»',
);
const tds = await page.locator('.pt').first().locator('tbody tr').first().locator('td').allInnerTexts();
ok(
  tds.length === 7 && tds.every((x) => /12–15/.test(x)),
  'T. le ripetizioni scritte valgono in tutte le schede (' + tds.map((x) => x.split('\n')[0]).join(' | ') + ')',
);
ok(
  (await page.locator('[data-wk="1"]').innerText()).includes('4 sett.'),
  'T2. ogni scheda mostra la durata (di partenza 4 settimane)',
);
await page.locator('[data-wk="3"]').click();
await T(500);
ok(
  /solo scheda 3/i.test(await page.locator('.wkhint').innerText()) &&
    (await page.locator('[data-phase-head="3"]').count()) === 1,
  'U. la scheda aperta ha nome e durata in alto e spiega che si cambia solo quella',
);
ok(
  (await page.locator('[data-view=weeks] .grip').count()) === 0,
  'V. in una scheda niente maniglie né aggiunta di esercizi',
);
const r3 = page.locator('[data-view=weeks] .row').first().locator('.c-reps input');
await r3.click();
await r3.fill('6-8');
await r3.press('Enter');
await T(400);
ok(
  (await page.locator('[data-view=weeks] .row').first().locator('.c-reps .cell.ov').count()) === 1,
  'Z. una modifica di una sola scheda ha il puntino arancione',
);
await page.locator('[data-wk="4"]').click();
await T(400);
ok(
  ['12–15', '12-15'].includes(
    await page.locator('[data-view=weeks] .row').first().locator('.c-reps input').inputValue(),
  ),
  'AA. le altre schede non cambiano',
);
await page.click('[data-step="pro"]');
await T(400);
const manoT = (await row0().locator('.chip.ovc').count())
  ? await row0().locator('.chip.ovc').first().getAttribute('title')
  : '';
ok(
  ['12–15', '12-15'].includes(await row0().locator('.c-reps input').inputValue()) &&
    /a mano in/.test(await row0().innerText()) &&
    /S3/.test(manoT),
  'AB. Sedute mostra il programma come progettato e segnala le schede modificate a mano (' + manoT + ')',
);
await row0().locator('.c-reps .fxdot').click();
await T(400);
ok(
  (await row0().locator('.c-reps .cell.fx').count()) === 0,
  'AC. un clic sul puntino verde torna al valore del tipo di esercizio',
);

// ---------- 4b. schede e durata (passo 1)
await page.click('[data-step="program"]');
await T(300);
ok(
  (await page.locator('[data-prog] .prog-r').count()) === 7 &&
    /6 schede \+ scarico/.test(await page.locator('[data-prog-sum]').innerText()),
  'PR1. «Schede e durata»: 6 schede + scarico, anche nel riassunto',
);
await page.locator('[data-phase="1"] .dur-n').fill('2');
await page.locator('[data-phase="1"] .dur-n').press('Enter');
await page.locator('[data-phase="1"] .dur-u').selectOption('m');
await T(300);
await page.locator('[data-phase="2"] .prog-name').fill('Fase di forza');
await page.locator('[data-phase="2"] .prog-name').press('Enter');
await T(300);
await page.locator('[data-prog-start]').fill('2027-01-04');
await T(1000);
let pv = (await plans()).find((x) => x.client.surname === 'Verdi');
ok(
  JSON.stringify(pv.phases['1'].dur) === '{"n":2,"u":"m"}' &&
    pv.phases['2'].name === 'Fase di forza' &&
    pv.start === '2027-01-04',
  'PR2. durata in mesi, nome della scheda e inizio si salvano nel programma',
);
ok(
  (await page.locator('[data-phase="2"] .prog-d').innerText()).startsWith('4 mar – 31 mar 2027'),
  'PR3. le date si calcolano dalla durata: ' + (await page.locator('[data-phase="2"] .prog-d').innerText()),
);
await page.click('[data-phase-add]');
await T(300);
ok(
  (await page.locator('[data-prog] .prog-r').count()) === 8 && (await page.locator('[data-phase="7"]').count()) === 1,
  'PR4. «Aggiungi scheda» mette la Scheda 7 prima dello scarico',
);
await page.click('[data-phase-del="7"]');
await T(300);
ok(
  (await page.locator('[data-prog] .prog-r').count()) === 7,
  "PR5. si toglie l'ultima scheda (senza modifiche: niente domande)",
);
await page.click('[data-phase-del="6"]');
await T(300);
ok(
  (await page.locator('.modal:has-text("Togliere")').count()) === 1,
  'PR6. se la scheda ha modifiche o note si chiede conferma',
);
await page.locator('.modal .btn:has-text("Annulla")').first().click();
await T(300);
ok((await page.locator('[data-prog] .prog-r').count()) === 7, 'PR7. annullando resta');
await page.locator('[data-prog] .seg button:has-text("Settimana per settimana")').click();
await T(300);
ok(
  (await page.locator('[data-phase="3"] .prog-name').getAttribute('placeholder')) === 'Settimana 3' &&
    (await page.locator('[data-prog] .dur').count()) === 0 &&
    /settimana per settimana/.test(await page.locator('[data-step="weeks"]').innerText()),
  'PR8. «Settimana per settimana»: Settimana 1, 2… di una settimana, progressione «settimana per settimana»',
);
await page.locator('[data-prog] .seg button:has-text("In schede")').click();
await T(300);
ok(
  (await page.locator('[data-phase="1"] .dur-u').inputValue()) === 'm',
  'PR9. tornando alle schede le durate scritte ricompaiono',
);
await page.click('[data-prog-pdf]');
await T(300);
await page.click('[data-step="weeks"]');
await T(400);
await page.locator('[data-wk="1"]').click();
await T(300);
ok(
  (await page.locator('[data-log-week] option').count()) === 9,
  'PR10. in una scheda di 2 mesi i carichi si scrivono settimana per settimana (9 settimane)',
);
await page.click('[data-step="pro"]');
await T(300);

// ---------- 5. Consegna e PDF
await page.click('[data-step="patient"]');
await T(600);
ok(
  /cosa consegni/i.test(await page.locator('.client-opts').innerText()) && (await page.locator('.cs').count()) === 1,
  'AD. passo 4 · Consegna',
);
await page.click('[data-step="pro"]');
await T(300);
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-topbar-pdf]')]);
ok(
  /^ALLENAMENTO - VERDI ANNA - \d{4} \d{2}\.pdf$/.test(dl.suggestedFilename()) && /\.pdf$/.test(dl.suggestedFilename()),
  'AE. PDF dalla barra in alto: ' + dl.suggestedFilename(),
);
const pdfAll = path.join(out, 'train-parte-generale.pdf');
await dl.saveAs(pdfAll);
const txtAll = execFileSync('pdftotext', ['-layout', pdfAll, '-'], { encoding: 'utf8' });
ok(
  /PRINCIPI DELL'ALLENAMENTO/.test(txtAll) &&
    /borraccia/.test(txtAll) &&
    !/Riservato di prova/.test(txtAll) &&
    /Scheda 1/.test(txtAll) &&
    /Fase di forza/.test(txtAll) &&
    /Scarico/.test(txtAll) &&
    /PROGRAMMA DI ALLENAMENTO/.test(txtAll),
  'AE2. PDF: parte generale a blocchi, senza il testo «solo professionista», con tutte le schede',
);
const pagesAll = txtAll.split('\f');
const pgNote = pagesAll.find((x) => /borraccia/.test(x)) || '';
ok(
  /borraccia/.test(pgNote.split('\n').find((l) => l.trim()) || ''),
  'AE2c. «Nuova pagina»: la nota comincia su una pagina nuova',
);
const pgPr = pagesAll.find((x) => /PRINCIPI DELL'ALLENAMENTO/.test(x)) || '';
ok(/Progressione/.test(pgPr), 'AE2d. un titolo resta sulla stessa pagina del suo primo testo');
ok(
  /2 mesi · dal 4 gen 2027 al 3 mar 2027/.test(txtAll) && /4 settimane · dal 4 mar 2027 al 31 mar 2027/.test(txtAll),
  'AE2b. con «Mostra durata e date» il PDF le scrive sotto ogni scheda',
);
// Consegna a pagine A4: stesse pagine del PDF, ogni scheda sulla stessa pagina
await page.click('[data-step="patient"]');
await page.waitForSelector('.pg-sheet');
await page.evaluate(() => document.fonts.ready);
await T(400);
const vp = await page.evaluate(() => {
  const sheets = [...document.querySelectorAll('.pg-sheet')].map((s) => s.getBoundingClientRect());
  const at = (el) =>
    sheets.findIndex((r) => el.getBoundingClientRect().top >= r.top - 1 && el.getBoundingClientRect().top < r.bottom);
  return {
    n: +document.querySelector('.pg-outer').dataset.pages,
    wk: [...document.querySelectorAll('.pdfish .pd-wk')].map((e) => [e.textContent.trim(), at(e)]),
    h2: [...document.querySelectorAll('.pdfish .pd-h2')].map((e) => [e.textContent.trim().toUpperCase(), at(e)]),
  };
});
ok(
  vp.n === pagesAll.filter((x) => x.trim()).length,
  `AE7. vista Paziente a pagine: ${vp.n} pagine come il PDF (${pagesAll.filter((x) => x.trim()).length})`,
);
const badPg = [...vp.wk, ...vp.h2].filter(([t, i]) => !(pagesAll[i] || '').includes(t));
ok(
  badPg.length === 0,
  'AE8. ogni scheda e ogni titolo sono sulla stessa pagina della vista e del PDF' +
    (badPg.length ? ': ' + badPg.map((x) => x.join('@')).join(', ') : ''),
);
ok(
  (await page.locator('.pg-foot').first().innerText()).includes('VERDI') ||
    (await page.locator('.pg-foot').first().innerText()).includes('Verdi'),
  'AE9. piè di pagina con il nome, come nel PDF',
);
await page.click('[data-step="pro"]');
await T(300);
await page.click('[data-pdf-weeks]');
await T(200);
const [dlW] = await Promise.all([
  page.waitForEvent('download', { timeout: 20000 }),
  page.locator('.menu .mi:has-text("Solo scheda 3")').click(),
]);
ok(
  /^ALLENAMENTO - VERDI ANNA - \d{4} \d{2} - SCHEDA 3\.pdf$/.test(dlW.suggestedFilename()),
  'AE3. PDF di una scheda sola, col numero nel nome: ' + dlW.suggestedFilename(),
);
const pdfW = path.join(out, 'train-scheda-3.pdf');
await dlW.saveAs(pdfW);
const txtW = execFileSync('pdftotext', ['-layout', pdfW, '-'], { encoding: 'utf8' });
ok(
  /Scheda 3/.test(txtW) &&
    !/Scheda 1\b/.test(txtW) &&
    !/Fase di forza/.test(txtW) &&
    /borraccia/.test(txtW) &&
    /SCHEDA DI ALLENAMENTO/.test(txtW),
  "AE4. dentro c'è solo la scheda 3 (con la parte generale)",
);
ok(
  JSON.parse(JSON.stringify((await plans())[0].clientView)).weeks === 'all',
  'AE5. la scelta resta quella del programma: il PDF normale è ancora di tutte le schede',
);
await page.click('[data-pdf-weeks]');
await T(200);
const [dlN] = await Promise.all([
  page.waitForEvent('download', { timeout: 20000 }),
  page.locator('.menu .mi:has-text("Fase di forza")').click(),
]);
ok(
  / - FASE DI FORZA\.pdf$/.test(dlN.suggestedFilename()),
  'AE6. una scheda con un nome: il file lo usa (' + dlN.suggestedFilename() + ')',
);

// ---------- 6. modifica di un protocollo (salvataggio esplicito)
await page.click('[data-home]');
await page.waitForSelector('.home');
const first = page.locator('ul.pgrid > li.pcard[data-proto]').first();
const pid = await first.getAttribute('data-proto');
await first.locator('[data-edit-proto]').click();
await page.waitForSelector('.proto-banner');
ok(
  (await page.locator('[data-save-proto]').isDisabled()) &&
    (await page.locator('[data-topbar-pdf]').count()) === 0 &&
    (await page.locator('[data-step]').count()) === 3 &&
    (await page.locator('[data-step="patient"]').count()) === 0,
  'AF. in modifica protocollo: «Salva» spento, niente PDF, tre passi (niente Consegna)',
);
ok(
  (await page.locator('[data-important]').count()) === 0,
  "AF2. in modifica protocollo non c'è la cella «Note importanti» (è della scheda di un paziente)",
);
const nPlans = (await plans()).length;
let r = row0().locator('.c-reps input');
await r.click();
await r.fill('15-20');
await r.press('Enter');
await T(500);
await page.click('[data-save-proto]');
await T(600);
const saved = (await prots()).find((x) => x.id === pid).variants[0].sessions[0].blocks[0];
ok(
  JSON.stringify((saved.fixed || {}).reps) === '[15,20]',
  'AG. il protocollo salvato contiene il valore per tutte le settimane',
);
const others = (await prots()).filter((x) => x.id !== pid);
ok(
  others.length >= 4 &&
    others.every((x) => x.variants.every((v) => v.sessions.every((se) => se.blocks.every((bl) => !bl.fixed)))),
  'AH. gli altri protocolli non cambiano',
);
ok((await plans()).length === nPlans, 'AI. mentre si modifica un protocollo non nasce nessuna scheda');
r = row0().locator('.c-reps input');
await r.click();
await r.fill('6-8');
await r.press('Enter');
await T(400);
await page.click('[data-close-proto]');
await T(400);
ok(
  (await page.locator('.modal:has-text("Chiudere senza salvare")').count()) === 1,
  'AL. chiudendo con modifiche non salvate chiede conferma',
);
await page.locator('.modal .btn:has-text("Chiudi senza salvare")').click();
await T(700);
ok(
  (await page.locator('.home').count()) === 1 &&
    JSON.stringify(((await prots()).find((x) => x.id === pid).variants[0].sessions[0].blocks[0].fixed || {}).reps) ===
      '[15,20]',
  'AM. si torna alla scelta e il valore non salvato non finisce nel protocollo',
);

// ---------- 7. dal protocollo modificato e «Nuovo programma da questo»
await page.fill('input[placeholder="es. Rossi"]', 'Bianchi');
await page.fill('input[placeholder="es. Mario"]', 'Luca');
await page.locator(`li.pcard[data-proto="${pid}"] button:has-text("Usa questo protocollo")`).click();
await page.waitForSelector('[data-view=program]');
await T(900);
pl = await plans();
ok(
  pl.length === 2 &&
    JSON.stringify(
      (
        (pl.find((p) => p.client.surname === 'Bianchi') || { sessions: [{ blocks: [{}] }] }).sessions[0].blocks[0]
          .fixed || {}
      ).reps,
    ) === '[15,20]',
  'AN. il nuovo programma parte dal protocollo modificato',
);
await page.click('[data-home]');
await page.waitForSelector('.home');
ok((await page.locator('[data-tour="h-recenti"] .folder').count()) === 2, 'AO. due cartelle di pazienti');
const verdiF = page.locator('[data-tour="h-recenti"] .folder').filter({ hasText: /Verdi/i }).first();
ok(
  (await verdiF.locator('[data-pass-next]').count()) === 1,
  'AO2. il programma ha ancora schede da consegnare: «Passa alla prossima scheda»',
);
await verdiF.locator('[data-pass-next]').click();
await page.waitForSelector('[data-view=weeks]');
await T(900);
let vv = (await plans()).find((x) => x.client.surname === 'Verdi');
ok(
  (await plans()).length === 2 && (await page.locator('[data-phase-head="4"]').count()) === 1,
  "AP. «Passa alla prossima scheda» riapre lo stesso programma sulla scheda 4 (dopo la 3, l'ultima esportata)",
);
ok(
  vv.sent &&
    vv.sent['3'] &&
    vv.sent['2'] &&
    !vv.sent['1'] &&
    vv.clientView.weeks === '4' &&
    /PDF paziente · Scheda 4/.test(await page.locator('[data-topbar-pdf]').innerText()),
  'AP1. le schede esportate sono segnate «inviata»; il PDF paziente ora è della scheda 4',
);
await page.click('[data-to-program]');
await T(500);
ok(
  (await page.locator('[data-view=program]').count()) === 1 &&
    /Scheda 3 inviata il .* · prossima: scheda 4/.test(await page.locator('[data-prog-progress]').innerText()),
  'AP2. «‹ Programma» torna a «Schede e durata» (passo 1), che dice a che punto si è: ' +
    (await page.locator('[data-prog-progress]').innerText()),
);
ok(
  (await page.locator('[data-sent="3"].on').count()) === 1 && (await page.locator('[data-sent="1"].on').count()) === 0,
  'AP3. ogni scheda dice se è stata inviata',
);
await page.click('[data-nav-back]');
await T(400);
ok((await page.locator('[data-phase-head="4"]').count()) === 1, 'AP4. «Indietro» riporta alla scheda di prima');
await page.click('[data-nav-back]');
await T(400);
ok(
  (await page.locator('[data-view=pro]').count()) === 1 && (await page.locator('[data-nav-back]').isDisabled()),
  'AP5. e ancora indietro fino alle sedute',
);
await page.click('[data-step="program"]');
await T(300);
await page.click('[data-phase-open="5"]');
await T(400);
ok(
  (await page.locator('[data-phase-head="5"]').count()) === 1,
  'AP6. da «Schede e durata» si apre una scheda con «Apri»',
);
// programma nuovo copiato da questo (con il rosso): dal menu della cartella
await page.click('[data-home]');
await page.waitForSelector('.home');
await verdiF
  .locator('li')
  .filter({ has: page.locator('[data-pass-next]') })
  .locator('[aria-label="Azioni programma"]')
  .click();
await page.locator('.menu .mi:has-text("Nuovo programma da questo")').click();
await page.waitForSelector('[data-view=pro]');
await T(900);
ok(
  (await plans()).length === 3 &&
    (await page.locator('[data-draft]').innerText()).includes("nuovo programma dall'ultimo"),
  'AP7. «Nuovo programma da questo» (menu della cartella) crea un programma nuovo in sospeso',
);
const cp = (await plans()).find((x) => x.copyOfLast && x.draft);
ok(cp && !cp.sent && cp.clientView.weeks === 'all', 'AP8. il programma nuovo riparte da zero: niente schede inviate');
await page.click('[data-home]');
await page.waitForSelector('.home');
await verdiF
  .locator('li')
  .filter({ has: page.locator('[data-pass-next]') })
  .locator('[aria-label="Azioni programma"]')
  .click();
await page.locator('.menu .mi:has-text("Nuovo programma da questo")').click();
await page.waitForSelector('[data-view=pro]');
await T(900);
ok(
  (await plans()).length === 3 && (await plans()).filter((x) => x.copyOfLast && x.draft).length === 1,
  "AP9. una seconda volta non crea un'altra copia (3 programmi, uno solo in sospeso)",
);

// ---------- 7b. «Note importanti»: cella in alto a destra, solo per il professionista
const NOTE = 'Ernia L5-S1: niente stacchi pesanti, rivedere dopo 4 settimane';
const sideSecs = await page
  .locator('.side > .side-sec')
  .evaluateAll((els) => els.map((e) => e.getAttribute('data-sec')));
ok(
  sideSecs[0] === 'important' && sideSecs.includes('volume'),
  'AU. «Note importanti» è la prima cella della colonna a destra, sopra al volume (' + sideSecs.join(', ') + ')',
);
ok((await page.locator('[data-important-text]').inputValue()) === '', "AV. all'inizio è vuota");
await page.locator('[data-important-text]').click();
await page.locator('[data-important-text]').fill(NOTE);
await page.locator('[data-step-head] h1').click(); // si esce dal campo: la nota si salva
await T(900);
const bianchi = (await plans()).find((x) => x.copyOfLast && x.draft); // il programma aperto
ok(bianchi && bianchi.important === NOTE, 'AW. la nota si salva nel programma del paziente');
ok((await page.locator('[data-important].filled').count()) === 1, 'AX. la cella cambia aspetto quando è compilata');
// resta anche cambiando passo
await page.click('[data-step="weeks"]');
await T(500);
if ((await page.locator('[data-ptable]').count()) === 0) {
  await page.click('[data-wk-map]');
  await T(300);
}
ok(
  (await page.locator('[data-important-banner]').innerText()).includes('Ernia L5-S1'),
  'AY. nella tabella della progressione (senza colonna a destra) la nota resta in vista',
);
await page.locator('[data-wk="2"]').click();
await T(400);
ok((await page.locator('[data-important-text]').inputValue()) === NOTE, 'AY2. e nella colonna a destra di una scheda');
await page.click('[data-step="patient"]');
await T(600);
ok(!(await page.locator('body').innerText()).includes('Ernia L5-S1'), 'AZ. nella Consegna la nota non compare');
await page.click('[data-step="pro"]');
await T(400);
const [dlI] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-topbar-pdf]')]);
const pdfI = path.join(out, 'train-note-importanti.pdf');
await dlI.saveAs(pdfI);
const txtI = execFileSync('pdftotext', ['-layout', pdfI, '-'], { encoding: 'utf8' });
ok(
  txtI.length > 200 && !/Ernia|L5-S1|stacchi pesanti/.test(txtI),
  'BA. il PDF per il paziente non contiene la nota importante (' + txtI.length + ' caratteri di testo)',
);
ok(!JSON.stringify(await prots()).includes('Ernia'), 'BB. la nota non finisce nei protocolli');

// ---------- 8. telefono: nessuno sbordamento laterale
await page.setViewportSize({ width: 390, height: 844 });
await T(400);
const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
ok((await over()) <= 0, 'AQ. Sedute su telefono senza sbordamenti');
await page.click('[data-step="weeks"]');
await T(400);
await page.locator('[data-wk="2"]').click();
await T(400);
ok((await over()) <= 0, 'AR. una scheda su telefono senza sbordamenti');
await page.click('[data-wk-map]');
await T(400);
ok((await over()) <= 0, 'AR1. la tabella della progressione su telefono scorre dentro il suo riquadro');
await page.click('[data-step="program"]');
await T(300);
ok((await over()) <= 0, 'AR2. «Schede e durata» su telefono senza sbordamenti');
await page.click('[data-step="patient"]');
await T(500);
ok((await over()) <= 0, 'AS. Consegna su telefono senza sbordamenti');

ok(errors.length === 0, 'AT. nessun errore in console');
errors.length && console.log(errors);
console.log('ui.train-struttura: ' + (fails ? 'FAIL' : 'tutto ok'));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
