import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => {
  window.__saved = [];
  window.claude = { use: async (n) => (n === 'downloads' ? { save: async (req) => { window.__saved.push({ filename: req.filename, len: String(req.data).length, head: String(req.data).slice(0, 40) }); return { status: 'saved' }; } } : null) };
});
const page = await ctx.newPage();
await page.addInitScript(() => { try { localStorage.setItem('schede.v1.tour.home','true'); localStorage.setItem('schede.v1.tour.editor','true'); } catch (e) {} });
const errors = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ERR_FAILED/.test(m.text())) errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await page.goto(pathToFileURL('/home/claude/proto/dist/index.html').href, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.home');
await page.fill('input[placeholder="es. Rossi"]', 'Rossi');
await page.fill('input[placeholder="es. Mario"]', 'Mario');
await page.locator('.pcard', { hasText: 'Upper/Lower 4 sett' }).getByRole('button', { name: /Usa questo/ }).click();
await page.waitForSelector('.topbar');
const ok = (c, m) => console.log((c ? 'OK   ' : 'FAIL ') + m);

// 1) modifica cella serie -> override
const s1 = page.locator('.sess').first();
const row1 = s1.locator('.row').first();
const setsInput = row1.locator('.c-sets input');
ok((await setsInput.inputValue()) === '4', 'sets row1 = 4 (value ' + (await setsInput.inputValue()) + ')');
await setsInput.fill('5'); await setsInput.press('Enter');
ok(await row1.locator('.c-sets .cell.ov').count() === 1, 'override marker after edit');
const tot1 = await page.locator('.wk').first().innerText();
console.log('   week1 tot after:', tot1.replace(/\n/g, ' '));
// reset by clicking dot
await row1.locator('.c-sets .ovdot').click();
ok((await setsInput.inputValue()) === '4' && await row1.locator('.c-sets .cell.ov').count() === 0, 'reset to profile value');
// undo/redo: edit again then undo
await setsInput.fill('6'); await setsInput.press('Enter');
ok((await setsInput.inputValue()) === '6', 'edit to 6');
await page.getByRole('button', { name: 'Annulla' }).click();
ok((await setsInput.inputValue()) === '4', 'undo -> 4');
await page.getByRole('button', { name: 'Ripeti' }).click();
ok((await setsInput.inputValue()) === '6', 'redo -> 6');
await page.getByRole('button', { name: 'Annulla' }).click();

// 2) invalid input rejected
const repsInput = row1.locator('.c-reps input');
const before = await repsInput.inputValue();
await repsInput.fill('abc'); await repsInput.press('Enter');
ok((await repsInput.inputValue()) === before, 'invalid reps rejected (stays ' + before + ')');
// reps parse: "8-10"
await repsInput.fill('8-10'); await repsInput.press('Enter');
ok((await repsInput.inputValue()) === '8–10', 'reps parsed as 8–10 (' + (await repsInput.inputValue()) + ')');
ok(await row1.locator('.c-reps .cell.ov').count() === 1, 'reps override flagged');
await row1.locator('.c-reps .ovdot').click();

// 3) settimana 3: note specializzazione
await page.locator('.wk', { hasText: 'Sett. 3' }).click();
ok(await page.locator('.chip.spec').count() > 0, 'specializzazione chips in week 3 (' + await page.locator('.chip.spec').count() + ')');
await page.screenshot({ path: '/home/claude/proto/shots/03-week3.png' });
await page.locator('.wk', { hasText: 'Deload' }).click();
console.log('   deload row1 sets:', await page.locator('.sess').first().locator('.row').first().locator('.c-sets input').inputValue());
await page.locator('.wk', { hasText: 'Sett. 1' }).click();

// 4) mappa
await page.locator('.wk.map').click();
ok(await page.locator('table.mx').count() === 4, 'matrix tables = 4');
await page.screenshot({ path: '/home/claude/proto/shots/04-matrix.png' });
await page.locator('.wk', { hasText: 'Sett. 1' }).click();

// 5) superserie
await s1.getByRole('button', { name: /Aggiungi/ }).click();
await page.getByRole('menuitem', { name: 'Superserie', exact: true }).click();
ok(await s1.locator('.group').count() === 1, 'superset added');
// scegli esercizio nel gruppo
await s1.locator('.group .nm').first().click();
await page.waitForSelector('.modal');
await page.fill('.psearch input', 'curl');
await page.screenshot({ path: '/home/claude/proto/shots/05-picker.png' });
await page.locator('.plist .pitem').first().click();
ok(await page.locator('.modal').count() === 0, 'picker closed');
console.log('   group item 1:', await s1.locator('.group .nm').first().innerText());
// secondo esercizio nel gruppo
await s1.locator('.group .nm').nth(1).click();
await page.fill('.psearch input', 'pushdown');
await page.keyboard.press('Enter');
console.log('   group item 2:', await s1.locator('.group .nm').nth(1).innerText());

// 6) aggiungi esercizio + crea nuovo
await s1.getByRole('button', { name: /Aggiungi/ }).click();
await page.getByRole('menuitem', { name: /Esercizio…/ }).click();
await page.fill('.psearch input', 'zzzz-inesistente');
await page.getByRole('button', { name: /Crea nuovo esercizio/ }).click();
await page.fill('.exform input.inp >> nth=0', 'Panca declinata ai cavi');
await page.locator('.exform .chips >> nth=0').getByRole('button', { name: 'Petto' }).click();
await page.getByRole('button', { name: 'Salva in libreria' }).click();
const lastRowName = await s1.locator('.nm').last().innerText();
ok(/Panca declinata ai cavi/.test(lastRowName), 'new exercise added to session: ' + lastRowName);

// 7) drag & drop riordino
const namesBefore = await s1.locator('.row:not(.in-group) .nm').allInnerTexts();
const g2 = s1.locator('.row').nth(1).locator('.grip');
const g1 = s1.locator('.row').nth(0);
await g2.dragTo(g1, { targetPosition: { x: 30, y: 4 } }).catch((e) => console.log('   dragTo err', e.message.slice(0, 80)));
const namesAfter = await s1.locator('.row:not(.in-group) .nm').allInnerTexts();
console.log('   dnd before:', namesBefore.slice(0, 3), 'after:', namesAfter.slice(0, 3));

// 8) note
await row1.locator('button[aria-label="Note"]').click();
await row1.locator('.notes textarea').first().fill('Scapole addotte e depresse.');
await row1.locator('.notes .coach textarea').fill('PRIVATO: spalla dx fastidio.');
await page.locator('.sess-name').first().click(); // blur
ok(await row1.locator('.dot').count() >= 1, 'note dot visible');

// 9) vista cliente
await page.getByRole('button', { name: 'Cliente' }).click();
await page.waitForSelector('.cs');
const csText = await page.locator('.cs').innerText();
ok(/ROSSI MARIO/.test(csText), 'client name in sheet');
ok(/Scapole addotte/.test(csText), 'client note visible');
ok(!/PRIVATO/.test(csText) && !/fastidio/.test(csText), 'coach note hidden');
ok(await page.locator('.cs-week').count() === 7, 'weeks in sheet = ' + await page.locator('.cs-week').count());
console.log('   hidden callout:', (await page.locator('.client-opts .callout').innerText()).replace(/\n/g, ' '));
await page.screenshot({ path: '/home/claude/proto/shots/06-client.png' });
await page.selectOption('select[aria-label="Settimane incluse"]', '1');
ok(await page.locator('.cs-week').count() === 1, 'single week');
await page.getByRole('button', { name: /Scarica scheda/ }).click();
await page.waitForTimeout(200);
const saved = await page.evaluate(() => window.__saved);
console.log('   saved:', JSON.stringify(saved));
ok(saved.length === 1 && /\.html$/.test(saved[0].filename) && /^<!DOCTYPE html>/.test(saved[0].head), 'html download captured: ' + (saved[0] && saved[0].filename));
await page.getByRole('button', { name: /Copia testo/ }).click();
await page.waitForTimeout(200);
const clip = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => 'ERR ' + e.message);
console.log('   clipboard head:', String(clip).split('\n').slice(0, 8));
ok(!/PRIVATO/.test(clip), 'no coach note in text');
// 10) back to coach, save as protocol
await page.getByRole('button', { name: 'Coach' }).click();
await page.getByRole('button', { name: /Altro/ }).click();
await page.getByRole('menuitem', { name: /Salva come protocollo/ }).click();
await page.getByRole('button', { name: 'Salva', exact: true }).click();
await page.getByRole('button', { name: /Home/ }).click();
await page.waitForSelector('.home');
ok(await page.locator('.pcard:not(.add)').count() === 7, 'protocol list now 7: ' + await page.locator('.pcard:not(.add)').count());
ok(await page.locator('.folder').count() === 1, 'client folder visible');
await page.screenshot({ path: '/home/claude/proto/shots/07-home2.png', fullPage: true });
// 11) ciclo successivo
await page.getByRole('button', { name: /Ciclo successivo/ }).click();
await page.waitForSelector('.topbar');
console.log('   next cycle surname:', await page.locator('.tb-in').first().inputValue());
// reload persistence
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.home');
console.log('   after reload folders:', await page.locator('.folder').count(), 'protocols:', await page.locator('.pcard:not(.add)').count());
console.log('errors:', errors);
await browser.close();
