// Cartelle dei pazienti: salvataggio dei piani, riapertura, nuovo controllo, esportazione e importazione.
import { launch, out } from './harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const total = async () => num(await page.locator('.summary .sum-kcal b').first().innerText());
// la harness ha già avviato "Rossi Mario" con Mediterranea 1300 -> modifico e attendo l'autosalvataggio
const q = page.locator('input[data-cell$=":q"]').first();
await q.click();
await q.fill('250');
await q.press('Enter');
const t1 = await total();
// un piano nuovo resta «in sospeso» finché non lo si salva
await page.waitForSelector('[data-draft]');
await page.waitForTimeout(1000);
ok((await page.locator('[data-saved]').count()) === 0, 'BE0. piano nuovo: «In sospeso», non ancora «Salvato»');
await page.click('[data-settle]');
await page.waitForSelector('[data-saved]');
ok((await page.locator('[data-draft]').count()) === 0, 'BE1. dopo «Salva piano» non è più in sospeso');
ok(
  /Rossi Mario/.test(await page.locator('[data-saved]').getAttribute('title')) &&
    /Salvato/.test(await page.locator('[data-saved]').innerText()),
  'BE. indicatore "Salvato nella cartella di Rossi Mario"',
);
await page.click('[data-home]');
ok(
  (await page.locator('.zcard[data-patient="Rossi Mario"]').count()) === 1,
  'BF. la cartella "Rossi Mario" esiste in home',
);
await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
ok(/1 piano/.test(await page.locator('.zcard .z-meta').innerText()), 'BG. 1 piano nella cartella');
// controllo: riparto dall'ultimo salvato con nuova data
await page.click('[data-continue]');
await page.waitForSelector('.row');
ok(Math.round(await total()) === Math.round(t1), `BH. il controllo parte dall'ultimo piano modificato (${t1} kcal)`);
ok((await page.locator('.pat input').first().inputValue()) === 'Rossi Mario', 'BI. paziente già compilato');
const q2 = page.locator('input[data-cell$=":q"]').first();
await q2.click();
await q2.fill('100');
await q2.press('Enter');
const t2 = await total();
await page.waitForTimeout(1200);
await page.click('[data-home]');
await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
ok(
  /2 piani/.test(await page.locator('.zcard .z-meta').innerText()),
  'BJ. dopo il controllo la cartella ha 2 piani (nessun doppione di cartella)',
);
ok((await page.locator('.zcard').count()) === 1, 'BK. una sola cartella per lo stesso paziente');
// il primo piano non è stato alterato dalle modifiche del controllo
const plans = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('sd.pat.v1'))[0]
    .plans.map((p) => p.kcal)
    .sort(),
);
ok(
  plans.length === 2 && plans.includes(Math.round(t1)) && plans.includes(Math.round(t2)),
  `BL. i due piani conservano i propri totali (${plans.join(', ')})`,
);
// scrivere il nome di un paziente esistente propone di ripartire
await page.fill('[data-visit-name]', 'rossi mario');
ok(
  (await page.locator('[data-found]').count()) === 1,
  'BM. nome già in archivio: proposta "Riparti dall\'ultimo piano"',
);
// persistenza
await page.reload();
await page.waitForSelector('.pcard');
ok(
  (await page.locator('.zcard[data-patient="Rossi Mario"]').count()) === 1,
  'BN. le cartelle restano dopo il ricaricamento',
);
// apertura di un piano specifico
await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
await page.locator('.z-plan button:has-text("Apri")').last().click();
await page.waitForSelector('.row');
ok(true, 'BO. apertura di un piano salvato');
// nuovo paziente con protocollo diverso
await page.click('[data-home]');
await page.fill('[data-visit-name]', 'Verdi Anna');
await page.locator('[data-proto="bb-1"] button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
await page.waitForTimeout(1200);
await page.click('[data-home]');
ok((await page.locator('.zcard').count()) === 2, 'BP. seconda cartella (Verdi Anna)');
// esporta / elimina / importa
await page.waitForSelector('[data-pat-export]');
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-pat-export]')]);
const f = path.join(out, 'pazienti.json');
await dl.saveAs(f);
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
ok(
  /^pazienti_\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()) && j.patients.length === 2,
  'BQ. esportazione cartelle',
);
await page.click('.zcard[data-patient="Verdi Anna"] .z-head');
await page.click('.zcard.open button:has-text("Elimina cartella paziente")');
await page.click('.zcard.open button:has-text("Sì, elimina")');
ok((await page.locator('.zcard').count()) === 1, 'BR. elimina cartella (con conferma)');
await page.setInputFiles('input[data-io="pat"]', f);
await page.waitForTimeout(400);
ok((await page.locator('.zcard').count()) === 2, 'BS. importazione ripristina la cartella, senza duplicare le altre');
ok(h.errors.length === 0, 'BT. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.cartelle-pazienti: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
