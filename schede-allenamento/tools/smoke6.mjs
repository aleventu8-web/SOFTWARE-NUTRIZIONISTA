import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => {
  window.__saved = [];
  window.claude = { use: async (n) => (n === 'downloads' ? { save: async (req) => { window.__saved.push({ filename: req.filename, data: String(req.data) }); return { status: 'saved' }; } } : null) };
});
const page = await ctx.newPage();
await page.addInitScript(() => { try { localStorage.setItem('schede.v1.tour.home','true'); localStorage.setItem('schede.v1.tour.editor','true'); } catch (e) {} });
const errors = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ERR_FAILED/.test(m.text())) errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await page.goto(pathToFileURL('/home/claude/proto/dist/index.html').href, { waitUntil: 'domcontentloaded' });
const ok = (c, m) => console.log((c ? 'OK   ' : 'FAIL ') + m);
await page.fill('input[placeholder="es. Rossi"]', 'Verdi');
await page.fill('input[placeholder="es. Mario"]', 'Anna');
await page.selectOption('.card >> nth=1 >> select >> nth=0', 'principiante');
await page.selectOption('.card >> nth=1 >> select >> nth=3', 'RPE');
await page.locator('.pcard', { hasText: 'Full Body 1/2 sett' }).getByRole('button', { name: 'Donna' }).click();
await page.locator('.pcard', { hasText: 'Full Body 1/2 sett' }).getByRole('button', { name: /Usa questo/ }).click();
await page.waitForSelector('.topbar');
const s1 = page.locator('.sess').first();
// setup iniziale applicato: RPE e livello
ok((await page.locator('.thead').first().innerText()).includes('RPE'), 'setup iniziale: scala RPE applicata');
console.log('   rir cell (RPE):', await s1.locator('.row').first().locator('.c-rir input').inputValue(), ' (atteso 7–9 per RIR 1–3)');
// parametri
await page.getByRole('tab', { name: /Parametri/ }).click();
await page.locator('.seg[aria-label="Settimane"] button', { hasText: '4' }).click();
ok(await page.locator('.wk:not(.map)').count() === 5, 'settimane = 4 + deload: ' + await page.locator('.wk:not(.map)').count());
await page.locator('.seg[aria-label="Scala"] button', { hasText: 'RIR' }).click();
console.log('   rir cell (RIR):', await s1.locator('.row').first().locator('.c-rir input').inputValue());
// specializzazione sett 2
await page.locator('.specrow', { hasText: 'S2' }).getByRole('button', { name: 'Glutei' }).click();
await page.locator('.wk', { hasText: 'Sett. 2' }).click();
ok(await page.locator('.chip.spec').count() > 0, 'specializzazione glutei in sett.2: ' + await page.locator('.chip.spec').count());
await page.locator('.wk', { hasText: 'Sett. 1' }).click();
// profili
await page.getByRole('tab', { name: /Parametri/ }).click();
await page.getByRole('button', { name: /Modifica i profili/ }).click();
await page.waitForSelector('.modal');
const profSel = page.locator('.modal select').first();
await profSel.selectOption('pri610');
const cell = page.locator('.modal table.prof tbody tr').first().locator('input').first();
await cell.fill('5-7'); await cell.press('Enter');
await page.keyboard.press('Escape');
const r1reps = await s1.locator('.row').first().locator('.c-reps input').inputValue();
console.log('   reps row1 after profile edit:', r1reps);
// evidenziazione muscolo
await page.getByRole('tab', { name: 'Volume' }).click();
await page.locator('.vrow', { hasText: 'Petto' }).click();
ok(await page.locator('.row.hl').count() > 0 && await page.locator('.row.dim').count() > 0, 'highlight: ' + await page.locator('.row.hl').count() + ' hl / ' + await page.locator('.row.dim').count() + ' dim');
await page.locator('.hibar .link').click();
// azioni riga
const n0 = await s1.locator('.row:not(.in-group)').count();
await s1.locator('.row').first().getByRole('button', { name: 'Altre azioni' }).click();
await page.getByRole('menuitem', { name: 'Duplica' }).click();
ok(await s1.locator('.row:not(.in-group)').count() === n0 + 1, 'duplica esercizio');
await s1.locator('.row').first().getByRole('button', { name: 'Altre azioni' }).click();
await page.getByRole('menuitem', { name: /Superserie con l'esercizio successivo/ }).click();
ok(await s1.locator('.group').count() === 1 && await s1.locator('.group .row').count() === 2, 'superserie dal menu riga');
// ungroup
await s1.locator('.group-h').getByRole('button', { name: 'Azioni gruppo' }).click();
await page.getByRole('menuitem', { name: /Separa in esercizi singoli/ }).click();
ok(await s1.locator('.group').count() === 0, 'gruppo separato');
// elimina riga
await s1.locator('.row').first().getByRole('button', { name: 'Altre azioni' }).click();
await page.getByRole('menuitem', { name: 'Elimina' }).click();
ok(await s1.locator('.row:not(.in-group)').count() === n0, 'elimina riga');
// sedute: aggiungi, duplica, sposta, elimina
await page.locator('.sessnav .pill.add').click();
ok(await page.locator('.sess').count() === 2, 'seduta aggiunta');
await page.locator('.sess').nth(1).getByRole('button', { name: 'Azioni seduta' }).click();
await page.getByRole('menuitem', { name: 'Duplica seduta' }).click();
ok(await page.locator('.sess').count() === 3, 'seduta duplicata');
await page.locator('.sess').nth(2).getByRole('button', { name: 'Azioni seduta' }).click();
await page.getByRole('menuitem', { name: 'Elimina seduta' }).click();
await page.getByRole('button', { name: 'Elimina', exact: true }).click();
ok(await page.locator('.sess').count() === 2, 'seduta eliminata (con conferma)');
// sposta blocco in altra seduta
await s1.locator('.row').first().getByRole('button', { name: 'Altre azioni' }).click();
await page.locator('.menu [role=menuitem]', { hasText: /^Sposta in/ }).first().click();
ok(await page.locator('.sess').nth(1).locator('.row').count() === 1, 'blocco spostato nella seduta 2');
// testi: modifica principio e verifica in client
await page.getByRole('tab', { name: 'Testi' }).click();
await page.locator('.tcard').first().locator('input').nth(1).fill('Costanza');
await page.locator('.tcard').first().locator('textarea').click();
await page.getByRole('button', { name: 'Cliente', exact: true }).click();
ok((await page.locator('.cs').innerText()).includes('Costanza'), 'testo personalizzato in scheda cliente');
ok(/RIR|RPE/.test(await page.locator('.cs-t').first().innerText()), 'intestazione colonna scala');
await page.getByRole('button', { name: 'Coach', exact: true }).click();
// export JSON e reimport
await page.getByRole('button', { name: /Altro/ }).click();
await page.getByRole('menuitem', { name: /Esporta scheda/ }).click();
await page.waitForTimeout(200);
const saved = await page.evaluate(() => window.__saved);
ok(saved.length === 1 && /\.json$/.test(saved[0].filename), 'esporta json: ' + saved[0].filename + ' ' + saved[0].data.length + ' B');
writeFileSync('/home/claude/proto/shots/export.json', saved[0].data);
await page.getByRole('button', { name: /Home/ }).click();
await page.setInputFiles('input[type=file]', '/home/claude/proto/shots/export.json');
await page.waitForSelector('.topbar');
ok((await page.locator('.tb-in').first().inputValue()) === 'Verdi', 'reimport json apre la scheda');
// file non valido
await page.getByRole('button', { name: /Home/ }).click();
writeFileSync('/home/claude/proto/shots/bad.json', '{"foo":1}');
await page.setInputFiles('input[type=file]', '/home/claude/proto/shots/bad.json');
await page.waitForSelector('.toast');
ok(/non valido/.test(await page.locator('.toast').innerText()), 'import non valido segnalato');
// protocolli: rinomina, duplica, sposta, elimina, ripristina
const pc = page.locator('.pcard', { hasText: 'PPL 6 sett' }).first();
await pc.getByRole('button', { name: /Azioni per PPL 6 sett/ }).click();
await page.getByRole('menuitem', { name: 'Rinomina' }).click();
await page.fill('.modal input', 'PPL 6 giorni (mio)');
await page.getByRole('button', { name: 'Salva', exact: true }).click();
ok(await page.locator('.pcard', { hasText: 'PPL 6 giorni (mio)' }).count() === 1, 'protocollo rinominato');
await page.locator('.pcard', { hasText: 'PPL 6 giorni (mio)' }).getByRole('button', { name: /Azioni per/ }).click();
await page.getByRole('menuitem', { name: 'Elimina' }).click();
await page.getByRole('button', { name: 'Elimina', exact: true }).click();
ok(await page.locator('.pcard:not(.add)').count() === 5, 'protocollo eliminato');
await page.locator('.restore .link').click();
ok(await page.locator('.pcard:not(.add)').count() === 6, 'protocolli di base ripristinati');
await page.locator('.pcard.add').click();
await page.fill('.modal input', 'Il mio Upper/Lower');
await page.selectOption('.modal select', { label: 'Upper/Lower 4 sett' });
await page.getByRole('button', { name: 'Crea', exact: true }).click();
ok(await page.locator('.pcard', { hasText: 'Il mio Upper/Lower' }).count() === 1, 'nuovo protocollo da copia');
console.log('errors:', errors);
await browser.close();
