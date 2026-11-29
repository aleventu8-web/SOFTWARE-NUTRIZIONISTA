// Allenamento (versione autonoma): pagina di scelta come la dieta, scheda Professionista con valori «per tutte le settimane», Settimane, vista Paziente, PDF, modifica dei protocolli.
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
if (b.status !== 0) { console.log('FAIL compilazione: ' + (b.stderr || b.stdout)); process.exit(1); }
const dist = path.join(appDir, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 1000 }, acceptDownloads: true, locale: 'it-IT' });
await ctx.addInitScript(() => { try { for (const k of ['home', 'editor', 'exercises', 'client', 'homeE', 'libE', 'weeks']) localStorage.setItem('schede.v1.tour.' + k, 'true'); } catch (e) { /* ignora */ } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FAIL ') + msg); if (!c) fails++; };
const ls = (k) => page.evaluate((x) => localStorage.getItem(x), k);
const plans = async () => JSON.parse((await ls('schede.v1.plans')) || '[]');
const prots = async () => JSON.parse((await ls('schede.v1.protocols')) || 'null');
const T = (ms) => page.waitForTimeout(ms);

await page.goto(url);
await page.waitForSelector('.home');

// ---------- 1. pagina di scelta
ok(/Schede di allenamento|Nuova scheda/.test(await page.locator('.home-h h1').innerText()), 'A. titolo della pagina di scelta');
ok((await page.locator('ul.pgrid > li.pcard[data-proto]').count()) >= 5, 'B. i protocolli sono carte compatte');
const c0 = page.locator('ul.pgrid > li.pcard[data-proto]').first();
ok((await c0.locator('button:has-text("Usa questo protocollo")').count()) === 1 && (await c0.locator('[data-edit-proto]').count()) === 1, 'C. ogni carta ha «Usa questo protocollo» e «Modifica»');
ok((await page.locator('li.padd [data-add-select]').count()) === 1 && (await page.locator('li.padd [data-add-go]').count()) === 1, 'D. c’è «Aggiungi protocollo» con «Copia e modifica»');
ok((await page.locator('[data-proto-export]').count()) === 1 && (await page.locator('[data-io=proto]').count()) === 1, 'E. esporta e importa i protocolli');
await page.fill('input[placeholder="es. Rossi"]', 'Verdi');
await page.fill('input[placeholder="es. Mario"]', 'Anna');
await page.fill('.home-search input', 'vuota');
ok((await page.locator('ul.pgrid > li.pcard[data-proto]').count()) === 1, 'F. la ricerca filtra i protocolli');
await page.fill('.home-search input', '');

// ---------- 2. nuova scheda
await page.locator('ul.pgrid > li.pcard[data-proto]').nth(2).locator('button:has-text("Usa questo protocollo")').click();
await page.waitForSelector('[data-view=pro]');
const top = await page.locator('.topbar').innerText();
ok(['Professionista', 'Paziente', 'Settimane', 'PDF paziente'].every((w) => top.includes(w)), 'G. barra in alto: tre viste e PDF paziente');
ok((await page.locator('.doc-title').innerText()).includes('Scheda di allenamento') && (await page.locator('.pat').count()) === 1, 'H. documento con titolo, paziente e data');
ok((await page.locator('.gp').count()) === 1 && (await page.locator('.gp-b').count()) === 0, 'I. «Parte generale» chiusa di default');
await page.locator('.gp-h').click();
ok((await page.locator('.gb .gb-in').first().inputValue()).includes('Principi'), 'L. «Parte generale» si apre con i testi');
const nH2 = await page.locator('.gb[data-kind=h2]').count();
ok((await page.locator('.gp-b .tcard').count()) === 0 && nH2 >= 4 && (await page.locator('.gb[data-kind=h3]').count()) >= 3 && (await page.locator('.gb[data-kind=p]').count()) >= 3, 'L2. «Parte generale» scritta come la dieta: titoli, sottotitoli e paragrafi, senza riquadri (' + nH2 + ' titoli)');
await page.click('[data-gen-foldall]'); await T(200);
ok((await page.locator('.gb').count()) === nH2 && (await page.locator('.gb-more').count()) === nH2, 'L3. «Comprimi tutto»: restano solo i titoli, con quanti testi nascondono');
await page.locator('.gb[data-kind=h2] .gb-fold').first().click(); await T(200);
ok((await page.locator('.gb').count()) > nH2 && (await page.locator('.gb[data-kind=h2] .gb-more').count()) === nH2 - 1, 'L4. un clic sul titolo lo riapre');
await page.click('[data-gen-openall]'); await T(200);
const nGb = await page.locator('.gb').count();
await page.click('[data-gen-add=note]'); await T(200);
await page.keyboard.type('Porta sempre una borraccia'); await page.locator('.gp-b h5').first().click(); await T(200);
await page.click('[data-gen-add=p]'); await T(200);
await page.keyboard.type('Riservato di prova'); await page.locator('.gp-b h5').first().click(); await T(200);
await page.locator('.gb').last().hover(); await page.locator('.gb').last().locator('[data-gb-hide]').click(); await T(200);
ok((await page.locator('.gb').count()) === nGb + 2 && (await page.locator('.gb.is-hidden').count()) === 1 && (await page.locator('.gb-priv').innerText()).includes('solo professionista'), 'L5. si aggiungono una nota e un paragrafo «solo professionista»');
await page.locator('.gb[data-kind=note]').hover(); await page.locator('.gb[data-kind=note] [aria-label="Sposta su"]').click(); await T(200);
ok((await page.locator('.gb').nth(nGb - 1).getAttribute('data-kind')) === 'note', 'L6. i blocchi si spostano su e giù');
await page.locator('.gb[data-kind=note] .gb-kind').selectOption('p'); await T(200);
await page.locator('.gb').nth(nGb - 1).locator('.gb-kind').selectOption('note'); await T(200);
ok((await page.locator('.gb[data-kind=note]').count()) === 1, 'L7. il tipo di testo si cambia dal menu del blocco');
await page.locator('.gp-h').click();
ok((await page.locator('.side .tabs').count()) === 0 && (await page.locator('.side-sec[data-sec=volume]').count()) === 1 && (await page.locator('.side-sec[data-sec=prog]').count()) === 1 && (await page.locator('.side-sec[data-sec=adv]').count()) === 1, 'M. colonna laterale senza schede: Volume, Progressione, Avanzate');
ok((await page.locator('.adv-b').count()) === 0, 'N. «Avanzate» è chiuso');
await T(900);
let pl = await plans();
ok(pl.length === 1 && pl[0].client.surname === 'Verdi', 'O. la scheda si salva da sola');

// ---------- 3. valori scritti per tutte le settimane
const row0 = () => page.locator('[data-view=pro] .row').first();
let reps = row0().locator('.c-reps input');
await reps.click(); await reps.fill('12-15'); await reps.press('Enter'); await T(500);
ok((await row0().locator('.c-reps .cell.fx').count()) === 1, 'P. puntino verde sulle ripetizioni scritte');
await T(700);
const b0 = (await plans())[0].sessions[0].blocks[0];
ok(JSON.stringify((b0.fixed || {}).reps) === '[12,15]' && !((b0.over || {})['1'] || {}).reps, 'Q. salvate come valore per tutte le settimane (non come eccezione)');
// cardio: tapis roulant con tipo Cardio, durata in minuti, niente recupero né RIR, intensità per il paziente
await page.locator('[data-tour="e-add"]').first().click();
await page.locator('.mi:has-text("Esercizio")').first().click();
await page.getByLabel('Cerca esercizio').fill('camminata su tapis roulant inclinato');
await page.keyboard.press('Enter'); await T(400);
const rowC = page.locator('[data-view=pro] .sess').first().locator('.row').last();
ok((await rowC.locator('.rolesel').inputValue()) === 'cardio' && (await rowC.locator('.c-reps input').inputValue()) === '20 min' && (await rowC.locator('.c-rest .dash').count()) === 1 && (await rowC.locator('.c-rir .dash').count()) === 1, 'AC1. cardio: tipo Cardio, durata «20 min», niente recupero né RIR');
const dur = rowC.locator('.c-reps input');
await dur.click(); await dur.fill('30'); await dur.press('Enter');
await rowC.locator('[data-intensity]').fill('pendenza 10%, 5,5 km/h'); await rowC.locator('[data-intensity]').press('Enter'); await T(900);
const bc = (await plans())[0].sessions[0].blocks.at(-1);
ok(bc.role === 'cardio' && bc.sets === 1 && JSON.stringify(bc.fixed.reps) === '[30,30]' && bc.intensity === 'pendenza 10%, 5,5 km/h', 'AC2. salvati 30 minuti per tutte le settimane e l’intensità');
await page.locator('.seg button:has-text("Paziente")').click(); await T(500);
const cv = await page.locator('.cs-t').first().innerText();
ok(cv.includes('30 min') && cv.includes('pendenza 10%, 5,5 km/h'), 'AC3. vista Paziente: «30 min» e l’intensità sotto il nome');
await page.locator('.seg button:has-text("Professionista")').click(); await T(400);
const sets = row0().locator('.c-sets input');
const s0 = Number(await sets.inputValue());
await sets.click(); await sets.fill(String(s0 + 1)); await sets.press('Enter'); await T(500);
ok(Number(await row0().locator('.c-sets input').inputValue()) === s0 + 1, 'R. serie di partenza cambiate');

// ---------- 4. Settimane
await page.locator('.seg button:has-text("Settimane")').click(); await T(600);
ok((await page.locator('.matrix').count()) === 1 && (await page.locator('.weekbar .wk').count()) === 8, 'S. panoramica con 6 settimane e deload');
ok(((await page.locator('.mx').first().locator('tbody tr').first().innerText()).match(/12–15/g) || []).length >= 7, 'T. le ripetizioni scritte valgono in tutte le settimane');
await page.locator('.weekbar .wk:has-text("Sett. 3")').click(); await T(500);
ok(/solo sett\. 3/i.test(await page.locator('.wkhint').innerText()), 'U. la settimana aperta spiega che si cambia solo quella');
ok((await page.locator('[data-view=weeks] .grip').count()) === 0, 'V. in settimana niente maniglie né aggiunta di esercizi');
const r3 = page.locator('[data-view=weeks] .row').first().locator('.c-reps input');
await r3.click(); await r3.fill('6-8'); await r3.press('Enter'); await T(400);
ok((await page.locator('[data-view=weeks] .row').first().locator('.c-reps .cell.ov').count()) === 1, 'Z. una modifica di settimana ha il puntino arancione');
await page.locator('.weekbar .wk:has-text("Sett. 4")').click(); await T(400);
ok(['12–15', '12-15'].includes(await page.locator('[data-view=weeks] .row').first().locator('.c-reps input').inputValue()), 'AA. le altre settimane non cambiano');
await page.locator('.seg button:has-text("Professionista")').click(); await T(400);
ok(['12–15', '12-15'].includes(await row0().locator('.c-reps input').inputValue()) && (await row0().innerText()).includes('modificato in S3'), 'AB. Professionista mostra la scheda come progettata e segnala la settimana modificata');
await row0().locator('.c-reps .fxdot').click(); await T(400);
ok((await row0().locator('.c-reps .cell.fx').count()) === 0, 'AC. un clic sul puntino verde torna al valore del tipo di esercizio');

// ---------- 5. Paziente e PDF
await page.locator('.seg button:has-text("Paziente")').click(); await T(600);
ok((await page.locator('.client-opts').innerText()).includes('Vista paziente') && (await page.locator('.cs').count()) === 1, 'AD. vista paziente');
await page.locator('.seg button:has-text("Professionista")').click(); await T(300);
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-topbar-pdf]')]);
ok(/^SCHEDA - VERDI ANNA/.test(dl.suggestedFilename()) && /\.pdf$/.test(dl.suggestedFilename()), 'AE. PDF dalla barra in alto: ' + dl.suggestedFilename());
const pdfAll = path.join(out, 'train-parte-generale.pdf');
await dl.saveAs(pdfAll);
const txtAll = execFileSync('pdftotext', ['-layout', pdfAll, '-'], { encoding: 'utf8' });
ok(/PRINCIPI DELL'ALLENAMENTO/.test(txtAll) && /borraccia/.test(txtAll) && !/Riservato di prova/.test(txtAll) && /Settimana 1/.test(txtAll) && /Settimana 2/.test(txtAll), 'AE2. PDF: parte generale a blocchi, senza il testo «solo professionista», con tutte le settimane');
await page.click('[data-pdf-weeks]'); await T(200);
const [dlW] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.locator('.menu .mi:has-text("Solo settimana 2")').click()]);
ok(/^SCHEDA - VERDI ANNA - \d{4} \d{2} - SETTIMANA 2\.pdf$/.test(dlW.suggestedFilename()), 'AE3. PDF di una settimana sola, col numero nel nome: ' + dlW.suggestedFilename());
const pdfW = path.join(out, 'train-settimana-2.pdf');
await dlW.saveAs(pdfW);
const txtW = execFileSync('pdftotext', ['-layout', pdfW, '-'], { encoding: 'utf8' });
ok(/Settimana 2/.test(txtW) && !/Settimana 1\b/.test(txtW) && !/Settimana 3/.test(txtW) && /borraccia/.test(txtW), 'AE4. dentro c\'è solo la settimana 2 (con la parte generale)');
ok(JSON.parse(JSON.stringify((await plans())[0].clientView)).weeks === 'all', 'AE5. la scelta resta quella della scheda: il PDF normale è ancora di tutte le settimane');

// ---------- 6. modifica di un protocollo (salvataggio esplicito)
await page.click('[data-home]'); await page.waitForSelector('.home');
const first = page.locator('ul.pgrid > li.pcard[data-proto]').first();
const pid = await first.getAttribute('data-proto');
await first.locator('[data-edit-proto]').click();
await page.waitForSelector('.proto-banner');
ok((await page.locator('[data-save-proto]').isDisabled()) && (await page.locator('[data-topbar-pdf]').count()) === 0 && (await page.locator('.seg button:has-text("Paziente")').count()) === 0, 'AF. in modifica protocollo: «Salva» spento, niente PDF, niente vista Paziente');
ok((await page.locator('[data-important]').count()) === 0, 'AF2. in modifica protocollo non c\'è la cella «Note importanti» (è della scheda di un paziente)');
const nPlans = (await plans()).length;
let r = row0().locator('.c-reps input');
await r.click(); await r.fill('15-20'); await r.press('Enter'); await T(500);
await page.click('[data-save-proto]'); await T(600);
const saved = (await prots()).find((x) => x.id === pid).variants[0].sessions[0].blocks[0];
ok(JSON.stringify((saved.fixed || {}).reps) === '[15,20]', 'AG. il protocollo salvato contiene il valore per tutte le settimane');
const others = (await prots()).filter((x) => x.id !== pid);
ok(others.length >= 4 && others.every((x) => x.variants.every((v) => v.sessions.every((se) => se.blocks.every((bl) => !bl.fixed)))), 'AH. gli altri protocolli non cambiano');
ok((await plans()).length === nPlans, 'AI. mentre si modifica un protocollo non nasce nessuna scheda');
r = row0().locator('.c-reps input');
await r.click(); await r.fill('6-8'); await r.press('Enter'); await T(400);
await page.click('[data-close-proto]'); await T(400);
ok((await page.locator('.modal:has-text("Chiudere senza salvare")').count()) === 1, 'AL. chiudendo con modifiche non salvate chiede conferma');
await page.locator('.modal .btn:has-text("Chiudi senza salvare")').click(); await T(700);
ok((await page.locator('.home').count()) === 1 && JSON.stringify(((await prots()).find((x) => x.id === pid).variants[0].sessions[0].blocks[0].fixed || {}).reps) === '[15,20]', 'AM. si torna alla scelta e il valore non salvato non finisce nel protocollo');

// ---------- 7. dal protocollo modificato e «Nuova scheda da questa»
await page.fill('input[placeholder="es. Rossi"]', 'Bianchi');
await page.fill('input[placeholder="es. Mario"]', 'Luca');
await page.locator(`li.pcard[data-proto="${pid}"] button:has-text("Usa questo protocollo")`).click();
await page.waitForSelector('[data-view=pro]'); await T(900);
pl = await plans();
ok(pl.length === 2 && JSON.stringify(((pl.find((p) => p.client.surname === 'Bianchi') || { sessions: [{ blocks: [{}] }] }).sessions[0].blocks[0].fixed || {}).reps) === '[15,20]', 'AN. la nuova scheda parte dal protocollo modificato');
await page.click('[data-home]'); await page.waitForSelector('.home');
ok((await page.locator('[data-tour="h-recenti"] .folder').count()) === 2, 'AO. due cartelle di pazienti');
await page.locator('[data-tour="h-recenti"] .folder').first().locator('button:has-text("Nuova scheda da questa")').click();
await page.waitForSelector('[data-view=pro]'); await T(900);
ok((await plans()).length === 3, 'AP. «Nuova scheda da questa» crea una nuova scheda');
ok((await page.locator('[data-draft]').innerText()).includes("nuova scheda dall'ultima"), 'AP2. la copia è «In sospeso · nuova scheda dall\'ultima»');
ok((await plans()).filter((x) => x.copyOfLast && x.draft).length === 1, 'AP3. una sola copia in sospeso');
// premendo di nuovo sulla stessa scheda di partenza non nasce una seconda copia: si riapre quella in sospeso
await page.click('[data-home]'); await page.waitForSelector('.home');
const srcFolder = page.locator('[data-tour="h-recenti"] .folder').filter({ has: page.locator('button:has-text("Nuova scheda da questa")') }).first();
await srcFolder.locator('button:has-text("Nuova scheda da questa")').click();
await page.waitForSelector('[data-view=pro]'); await T(900);
ok((await plans()).length === 3 && (await plans()).filter((x) => x.copyOfLast && x.draft).length === 1, 'AP4. una seconda pressione non crea un\'altra copia (3 schede, una sola in sospeso)');

// ---------- 7b. «Note importanti»: cella in alto a destra, solo per il professionista
const NOTE = 'Ernia L5-S1: niente stacchi pesanti, rivedere dopo 4 settimane';
const sideSecs = await page.locator('.side > .side-sec').evaluateAll((els) => els.map((e) => e.getAttribute('data-sec')));
ok(sideSecs[0] === 'important' && sideSecs.includes('volume'), 'AU. «Note importanti» è la prima cella della colonna a destra, sopra al volume (' + sideSecs.join(', ') + ')');
ok((await page.locator('[data-important-text]').inputValue()) === '', 'AV. all\'inizio è vuota');
await page.locator('[data-important-text]').click();
await page.locator('[data-important-text]').fill(NOTE);
await page.locator('.doc-title').click(); // si esce dal campo: la nota si salva
await T(900);
const bianchi = (await plans()).find((x) => x.client.surname === 'Bianchi');
ok(bianchi && bianchi.important === NOTE, 'AW. la nota si salva nella scheda del paziente');
ok((await page.locator('[data-important].filled').count()) === 1, 'AX. la cella cambia aspetto quando è compilata');
// resta anche dopo aver cambiato vista e riaperto la scheda
await page.locator('.seg button:has-text("Settimane")').click(); await T(500);
ok((await page.locator('[data-important-text]').inputValue()) === NOTE, 'AY. la nota si vede anche nella vista Settimane');
await page.locator('.seg button:has-text("Paziente")').click(); await T(600);
ok(!(await page.locator('body').innerText()).includes('Ernia L5-S1'), 'AZ. nella vista Paziente la nota non compare');
await page.locator('.seg button:has-text("Professionista")').click(); await T(400);
const [dlI] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-topbar-pdf]')]);
const pdfI = path.join(out, 'train-note-importanti.pdf');
await dlI.saveAs(pdfI);
const txtI = execFileSync('pdftotext', ['-layout', pdfI, '-'], { encoding: 'utf8' });
ok(txtI.length > 200 && !/Ernia|L5-S1|stacchi pesanti/.test(txtI), 'BA. il PDF per il paziente non contiene la nota importante (' + txtI.length + ' caratteri di testo)');
ok(!JSON.stringify(await prots()).includes('Ernia'), 'BB. la nota non finisce nei protocolli');

// ---------- 8. telefono: nessuno sbordamento laterale
await page.setViewportSize({ width: 390, height: 844 }); await T(400);
const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
ok((await over()) <= 0, 'AQ. Professionista su telefono senza sbordamenti');
await page.locator('.seg button:has-text("Settimane")').click(); await T(400);
await page.locator('.weekbar .wk:has-text("Sett. 2")').click(); await T(400);
ok((await over()) <= 0, 'AR. Settimane su telefono senza sbordamenti');
await page.locator('.seg button:has-text("Paziente")').click(); await T(500);
ok((await over()) <= 0, 'AS. vista Paziente su telefono senza sbordamenti');

ok(errors.length === 0, 'AT. nessun errore in console');
errors.length && console.log(errors);
console.log('ui.train-struttura: ' + (fails ? 'FAIL' : 'tutto ok'));
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
