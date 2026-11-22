// Barra superiore e menu «File»: salva/apri piano (.json), intestazione del documento, annulla le modifiche locali, annulla/ripeti, Home e ripresa.
import { launch, out } from './harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { docFromProtocol } from '../src/doc.js';
import { PROTOCOLS } from '../data/load.mjs';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
const TITLE = 'input[aria-label="Titolo del piano"]';
const title = () => page.inputValue(TITLE);
const menu = async (label) => {
  await page.getByTitle('File').click();
  await page.locator('.menu-pop .menu-item', { hasText: label }).click();
};
const toastText = () => page.locator('.toast').innerText();
const lsGet = (k) => page.evaluate((key) => localStorage.getItem(key), k);
const t0 = await title();

// 1. Salva piano (.json): nome file e contenuto
const d = new Date();
const ym = `${d.getFullYear()} ${String(d.getMonth() + 1).padStart(2, '0')}`;
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), menu('Salva piano (.json)')]);
ok(
  dl.suggestedFilename() === `DIETA - ROSSI MARIO - ${ym}.json`,
  `A. nome del file salvato: ${dl.suggestedFilename()}`,
);
const f1 = path.join(out, 'piano.json');
await dl.saveAs(f1);
const saved = JSON.parse(fs.readFileSync(f1, 'utf8'));
ok(
  saved.app === 'software-dieta' &&
    saved.v === 1 &&
    saved.doc.patient.name === 'Rossi Mario' &&
    saved.doc.title === t0 &&
    Array.isArray(saved.doc.plan) &&
    !('foods' in saved) &&
    !('wdb' in saved),
  'B. il file contiene il piano (senza database alimenti né alimenti del piano settimanale, perché non modificati)',
);
await page.waitForFunction(() => /Piano salvato/.test(document.querySelector('.toast')?.textContent || ''));

// 2. Apri piano (.json): carica un file modificato, poi annulla con Ctrl+Z
saved.doc.title = 'Titolo da file';
const f2 = path.join(out, 'piano-modificato.json');
fs.writeFileSync(f2, JSON.stringify(saved));
await page.setInputFiles('input[type=file][accept*="json"]', f2);
await page.waitForFunction((s) => document.querySelector(s).value === 'Titolo da file', TITLE);
ok(/Piano caricato/.test(await toastText()), `C. «Apri piano» sostituisce il piano aperto: «${await title()}»`);
await page.keyboard.press('Control+z');
await page.waitForFunction((s) => document.querySelector(s).value !== 'Titolo da file', TITLE);
ok((await title()) === t0, 'D. Ctrl+Z riporta il piano di prima');
ok(await page.getByTitle('Ripeti (Ctrl+Shift+Z)').isEnabled(), 'E. dopo l’annullamento il pulsante «Ripeti» è attivo');
await page.getByTitle('Ripeti (Ctrl+Shift+Z)').click();
await page.waitForFunction((s) => document.querySelector(s).value === 'Titolo da file', TITLE);
await page.getByTitle('Annulla (Ctrl+Z)').click();
await page.waitForFunction((s) => document.querySelector(s).value !== 'Titolo da file', TITLE);
ok((await title()) === t0, 'F. i pulsanti «Ripeti» e «Annulla» della barra funzionano');

// 3. Intestazione del documento: si salva nel browser e compare nel PDF per il paziente
await menu('Intestazione del documento');
const dlg = page.locator('.modal[aria-label="Intestazione del documento"]');
await dlg.getByLabel('Cognome e nome').fill('Dott. Test Prova');
await dlg.getByLabel('Qualifica').fill('Nutrizionista di prova');
await dlg.getByLabel('Contatti').fill('prova@example.org');
await dlg.getByRole('button', { name: 'Salva', exact: true }).click();
await page.waitForSelector('.modal', { state: 'detached' });
const prac = JSON.parse(await lsGet('sd.prac.v1'));
ok(
  prac.name === 'Dott. Test Prova' && prac.title === 'Nutrizionista di prova' && prac.contact === 'prova@example.org',
  'G. intestazione salvata nel browser',
);
await page.click('button:has-text("Paziente")');
const [pdf] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
const f3 = path.join(out, 'intestazione.pdf');
await pdf.saveAs(f3);
const txt = execFileSync('pdftotext', ['-layout', f3, '-'], { encoding: 'utf8' });
ok(
  /Dott\. Test Prova/.test(txt) && /Nutrizionista di prova/.test(txt) && /prova@example\.org/.test(txt),
  'H. nome, qualifica e contatti compaiono nel PDF',
);
await page.click('button:has-text("Professionista")');

// 4. Annulla tutte le modifiche locali: torna al primo protocollo, senza paziente e senza alimenti personalizzati
await page.fill(TITLE, 'Modificato a mano');
await page.evaluate(() => localStorage.setItem('sd.foods.v1', '[]'));
await menu('Annulla tutte le modifiche locali');
await page.waitForFunction((s) => document.querySelector(s).value !== 'Modificato a mano', TITLE);
ok(/Ripristinato lo stato iniziale/.test(await toastText()), 'I. avviso di ripristino');
ok((await page.inputValue('.pat input[placeholder="Cognome Nome"]')) === '', 'J. il paziente è vuoto');
ok((await lsGet('sd.foods.v1')) === null, 'K. alimenti personalizzati rimossi dal browser');
ok(
  (await title()) === docFromProtocol(PROTOCOLS[0]).title,
  `L. il piano è quello del primo protocollo: «${await title()}»`,
);

// 5. Home e ripresa del piano
await page.click('[data-home]');
await page.waitForSelector('.pcard');
ok(await page.locator('[data-resume]').isVisible(), 'M. dalla home si può riprendere il piano aperto');
await page.locator('[data-resume]').click();
await page.waitForSelector('.row');
ok(
  (await page.locator('.topbar [data-saved]').count()) === 0,
  'N. senza paziente non compare «Salvato nella cartella»',
);

ok(h.errors.length === 0, 'O. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.menu-file: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
