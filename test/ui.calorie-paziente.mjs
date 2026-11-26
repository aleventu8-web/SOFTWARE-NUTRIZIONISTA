// Calorie facoltative: assenti di default nella vista paziente e nel PDF, attivabili con l'interruttore.
import { launch, out } from './harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
await page.fill('input[aria-label="Titolo del piano"]', 'Piano alimentare');
await page.fill('.pat input[placeholder="Cognome Nome"]', 'Balbo Andrea');
await page.fill('.pat input[type=date]', '2026-11-20');
await page.click('button:has-text("Paziente")');
// predefinito: nessun valore nutrizionale
let t = await page.locator('.paper').innerText();
ok(!/kcal|Totale giornaliero|Proteine \d/.test(t), 'AC. di default nessuna caloria nella vista paziente');
// attivo i valori
await page.locator('label.switch:has-text("accanto ai pasti") input').evaluate((e) => {
  if (!e.checked) e.click();
});
await page.locator('label.switch:has-text("totale giornaliero") input').evaluate((e) => {
  if (!e.checked) e.click();
});
t = await page.locator('.paper').innerText();
const meals = await page.locator('.p-mt .p-nut').count();
ok(
  meals >= 5 && /Totale giornaliero/.test(t) && /kcal\s+\d+\s+P\s+\d+\s+G\s+\d+\s+C\s+\d+/.test(t) && /proteine · G grassi · C carboidrati/.test(t),
  `AD. valori accanto ai pasti (${meals}), abbreviati kcal · P · G · C, con la legenda e il totale giornaliero`,
);
const day = await page.locator('.p-total .p-nut .pn').first().innerText();
console.log('   totale:', day.replace(/\n/g, ' '));
ok(/1325$/.test(day.trim()), 'AE. totale giornaliero = 1325 kcal (come il riepilogo professionista)');
const cols = await page.locator('.p-total .p-nut .pn').allInnerTexts();
ok(cols.length === 4 && /^kcal/.test(cols[0]) && /^P/.test(cols[1]) && /^G/.test(cols[2]) && /^C/.test(cols[3]), 'AE2. le colonne sono nell’ordine kcal, P, G, C');
// PDF + nome file
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
ok(dl.suggestedFilename() === 'DIETA - BALBO ANDREA - 2026 11.pdf', `AF. nome PDF: ${dl.suggestedFilename()}`);
const f = path.join(out, 'n.pdf');
await dl.saveAs(f);
const txt = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
ok(
  /Totale giornaliero/.test(txt) && /kcal/.test(txt) && /1325/.test(txt) && (txt.match(/kcal/g) || []).length >= 6 && /\bP\b/.test(txt) && !/Proteine \d/.test(txt),
  'AG. PDF con kcal · P · G · C ai pasti e totale (abbreviati, a destra)',
);
// disattivo: PDF di nuovo pulito
await page.locator('label.switch:has-text("accanto ai pasti") input').evaluate((e) => {
  if (e.checked) e.click();
});
await page.locator('label.switch:has-text("totale giornaliero") input').evaluate((e) => {
  if (e.checked) e.click();
});
const [d2] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
await d2.saveAs(f);
const t2 = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
ok(!/kcal|Totale giornaliero/.test(t2), 'AH. disattivando, il PDF torna senza calorie');
// nome file JSON
await page.click('button:has-text("Professionista")').catch(() => {});
ok(h.errors.length === 0, 'AI. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.calorie-paziente: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
