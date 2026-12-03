// Alternative pronte: salvi una colazione/spuntino dal piano, poi la inserisci in qualsiasi blocco di alternative con un clic.
// La libreria resta dopo il ricaricamento, non contiene dati del paziente e si gestisce da una finestra (rinomina, pasto, elimina).
import { launch } from './harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
const lib = () => page.evaluate(() => JSON.parse(localStorage.getItem('sd.alts.v1') || '[]'));
const nOpt = (i) => page.locator('.block').nth(i).locator('.option').count();
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}

// il primo blocco di alternative del piano (Colazione)
const alts0 = page.locator('.block:has(.options)').first();
const altsId = await alts0.getAttribute('id');
const alts = page.locator('[id="' + altsId + '"]'); // resta il blocco di partenza anche quando se ne aggiungono altri sopra
ok((await alts.locator('.option').count()) >= 2, 'A. il piano ha un blocco di alternative con almeno due opzioni');
ok((await lib()).length === 0, 'B. la libreria parte vuota');
const before = await alts.locator('.option').count();
const firstTitle = await alts.locator('.option').first().locator('input[aria-label="Nome opzione"]').inputValue();

// --- salva la prima opzione
await alts.locator('.option').first().locator('[title="Opzioni alternativa"]').click();
await page.locator('button:has-text("Salva tra le alternative pronte")').click();
await page.waitForSelector('[data-ra-name]');
ok(
  (await page.locator('[data-ra-name]').inputValue()) === firstTitle,
  'C. il nome è già quello dell’opzione (' + firstTitle + ')',
);
ok(
  (await page.locator('[data-ra-cat]').inputValue()) === 'colazione',
  'D. il pasto proposto è «Colazione» perché il blocco si chiama così',
);
await page.fill('[data-ra-name]', 'Yogurt greco con frutta e frutta secca');
await page.selectOption('[data-ra-cat]', 'colazione');
await page.click('[data-ra-save]');
await page.waitForTimeout(300);
let L = await lib();
ok(
  L.length === 1 && L[0].name === 'Yogurt greco con frutta e frutta secca' && L[0].cat === 'colazione',
  'E. salvata nella libreria con nome e pasto',
);
ok(
  L[0].children.length >= 1 && /Yogurt/i.test(L[0].desc),
  'F. conserva gli alimenti e un riassunto leggibile (' + L[0].desc.slice(0, 60) + '…)',
);
ok(L[0].nut && L[0].nut.kcal > 50, 'G. conserva i valori nutrizionali (' + Math.round(L[0].nut.kcal) + ' kcal)');
const raw = JSON.stringify(L);
ok(!/Rossi/.test(raw) && !/"base"|"patient"/.test(raw), 'H. nella libreria non c’è nulla del paziente');
ok(
  (
    await page
      .locator('.toast')
      .innerText()
      .catch(() => '')
  ).includes('salvata'),
  'I. il messaggio conferma il salvataggio',
);

// --- inserisci con un clic nello stesso blocco
await alts.locator('[data-ready-menu]').click();
const item = page.locator('.menu-pop button:has-text("Yogurt greco con frutta e frutta secca")');
ok((await item.count()) === 1, 'J. la voce compare nel menu «Alternative pronte» (sotto l’intestazione Colazione)');
await item.click();
await page.waitForTimeout(300);
ok((await alts.locator('.option').count()) === before + 1, 'K. un clic aggiunge una nuova opzione al blocco');
const added = alts.locator('.option').last();
ok(
  (await added.locator('input[aria-label="Nome opzione"]').inputValue()) === 'Yogurt greco con frutta e frutta secca',
  'L. la nuova opzione ha il nome della libreria',
);
ok(
  (await added.locator('.row').count()) >= 1 &&
    /yogurt/i.test(await added.locator('.row textarea').first().inputValue()),
  'M. con gli alimenti già dentro',
);
const ids = await page.evaluate(() =>
  [...document.querySelectorAll('[data-option]')].map((e) => e.getAttribute('data-option')),
);
ok(new Set(ids).size === ids.length, 'N. gli identificativi sono nuovi (nessun doppione con le altre opzioni)');
ok(
  (await added.locator('.chip, .chips').first().innerText()).includes('kcal'),
  'O. le calorie della nuova opzione sono calcolate',
);

// una modifica sulla copia non tocca la libreria
await added.locator('.row [data-cell$=":q"]').first().fill('999');
await page.waitForTimeout(300);
L = await lib();
ok(
  JSON.stringify(L[0].children).indexOf('999') < 0,
  'P. cambiare le quantità nel piano non altera la voce della libreria',
);

// si può inserire più volte
await alts.locator('[data-ready-menu]').click();
await page.locator('.menu-pop button:has-text("Yogurt greco con frutta e frutta secca")').click();
await page.waitForTimeout(250);
ok((await alts.locator('.option').count()) === before + 2, 'Q. si può inserire più volte');
// annulla
await page.click('button[title^="Annulla"]');
await page.waitForTimeout(250);
ok((await alts.locator('.option').count()) === before + 1, 'R. Ctrl+Z toglie l’ultima inserita');

// --- il menu di un altro pasto mostra comunque la voce, sotto «Alternative pronte»
const other = page.locator('.block:has(.options)').nth(1);
if (await other.count()) {
  await other.locator('[data-ready-menu]').click();
  ok(
    (await page.locator('.menu-pop button:has-text("Yogurt greco con frutta e frutta secca")').count()) === 1,
    'S. disponibile anche negli altri pasti',
  );
  await page.keyboard.press('Escape');
}

// --- dal «+» del piano: una alternativa pronta diventa un nuovo blocco «Alternative» (con una finestra di scelta)
const planBlocks = () =>
  page.locator('.blist[data-container="plan"] > .block-wrap, .blist[data-container="plan"] > * > .block').count();
const nAlts = () => page.locator('.blist[data-container="plan"] .options').count();
const nAlts0 = await nAlts();
await page.locator('.blist[data-container="plan"] > .slot').first().locator('.slot-add button').click({ force: true });
await page.locator('.menu-pop button:has-text("Alternativa pronta (colazione, spuntino")').click();
await page.waitForSelector('[data-ra-pick]');
ok((await page.locator('[data-ra-pick]').count()) === 1, 'AA. la finestra elenca le alternative pronte');
await page.fill('[data-ra-search]', 'zzzz');
ok((await page.locator('[data-ra-pick]').count()) === 0, 'AB. la ricerca filtra l’elenco');
await page.fill('[data-ra-search]', 'yogurt');
ok((await page.locator('[data-ra-pick]').count()) === 1, 'AC. … e ritrova «yogurt»');
await page.click('[data-ra-cat-filter="spuntino"]');
ok((await page.locator('[data-ra-pick]').count()) === 0, 'AD. il filtro «Spuntino» nasconde le colazioni');
await page.click('[data-ra-cat-filter="tutte"]');
await page.locator('[data-ra-pick] [data-ra-insert]').click();
await page.waitForTimeout(300);
ok((await nAlts()) === nAlts0 + 1, 'AE. un clic su «Inserisci» crea un nuovo blocco di alternative nel piano');
const first = page.locator('.blist[data-container="plan"] .block').first();
ok(
  /Colazione/.test(await first.locator('input[placeholder="Nome (es. Colazione)"]').first().inputValue()),
  'AF. il blocco si chiama «Colazione»',
);
ok((await first.locator('.option').count()) === 1, 'AG. e contiene l’alternativa scelta');

// il blocco di alternative nuovo (A e B vuote): le alternative pronte prendono il posto delle opzioni vuote
await page.locator('.blist[data-container="plan"] > .slot').first().locator('.slot-add button').click({ force: true });
await page.locator('.menu-pop button:has-text("Alternative (Colazione A / B / C")').click();
await page.waitForTimeout(250);
const blank = page.locator('.blist[data-container="plan"] .block').first();
ok((await blank.locator('.option').count()) === 2, 'AH. un blocco «Alternative» nuovo ha due opzioni vuote');
await blank.locator('[data-ready-menu]').click();
await page.locator('.menu-pop button:has-text("Yogurt greco con frutta e frutta secca")').click();
await page.waitForTimeout(250);
ok(
  (await blank.locator('.option').count()) === 2,
  'AI. la prima alternativa pronta prende il posto di A (non ne aggiunge una terza)',
);
await blank.locator('[data-ready-menu]').click();
await page.locator('.menu-pop button:has-text("Yogurt greco con frutta e frutta secca")').click();
await page.waitForTimeout(250);
ok((await blank.locator('.option').count()) === 2, 'AJ. la seconda prende il posto di B');
await blank.locator('[data-ready-menu]').click();
await page.locator('.menu-pop button:has-text("Yogurt greco con frutta e frutta secca")').click();
await page.waitForTimeout(250);
ok((await blank.locator('.option').count()) === 3, 'AK. dalla terza in poi si aggiungono in fondo');
const titles = await blank.locator('input[aria-label="Nome opzione"]').evaluateAll((els) => els.map((e) => e.value));
ok(
  titles.every((t) => t === 'Yogurt greco con frutta e frutta secca'),
  'AL. le opzioni hanno il nome della libreria (' + titles.join(' | ') + ')',
);

// dentro un pasto: «+» → alternativa pronta inserisce i suoi alimenti
await page.locator('.blist[data-container="plan"] > .slot').first().locator('.slot-add button').click({ force: true });
await page.locator('.menu-pop button:has-text("Pasto (colazione, pranzo")').click();
await page.waitForTimeout(250);
const meal = page.locator('.blist[data-container="plan"] .block').first();
const mealRows0 = await meal.locator('.row').count();
await meal.locator('.blist .slot').last().locator('.slot-add button').click({ force: true });
await page.locator('.menu-pop button:has-text("Alternativa pronta…")').click();
await page.waitForSelector('[data-ra-pick]');
await page.locator('[data-ra-pick] [data-ra-insert]').click();
await page.waitForTimeout(300);
const mealRows1 = await meal.locator('.row').count();
ok(
  mealRows1 >= 1 && (await meal.locator('.row textarea').first().inputValue()).length > 0,
  'AM. dentro un pasto vuoto gli alimenti prendono il posto dell’elenco vuoto (' +
    mealRows0 +
    ' → ' +
    mealRows1 +
    ' righe)',
);
ok((await meal.locator('.blist .block').count()) === 1, 'AN. senza lasciare un elenco vuoto in più');

// --- gestione: rinomina, cambia pasto, elimina
await alts.locator('[data-ready-menu]').click();
await page.locator('.menu-pop button:has-text("Gestisci le alternative pronte")').click();
await page.waitForSelector('.ra-list .ra-row');
ok((await page.locator('.ra-row').count()) === 1, 'T. la finestra elenca le alternative salvate');
await page.locator('.ra-row .title-in').fill('Yogurt e muesli');
await page.locator('.ra-row select').selectOption('spuntino');
await page.waitForTimeout(250);
L = await lib();
ok(L[0].name === 'Yogurt e muesli' && L[0].cat === 'spuntino', 'U. nome e pasto si cambiano');
// modifica di alimenti e quantità con lo stesso editor del piano, senza toccare il piano aperto
const planBefore = await page.evaluate(() => localStorage.getItem('sd.doc.v1'));
const kcal0 = L[0].nut && L[0].nut.kcal;
await page.click('[data-ra-edit]');
await page.waitForSelector('[data-ra-editor] .row');
const raQ = page.locator('[data-ra-editor] input[data-cell$=":q"]').first();
const q0 = await raQ.inputValue();
await raQ.click();
await raQ.fill(String((parseFloat(q0) || 50) * 2));
await raQ.press('Enter');
await page.waitForTimeout(250);
const nutTxt = await page.locator('[data-ra-edit-nut]').innerText();
await page.click('[data-ra-edit-save]');
await page.waitForSelector('.ra-list .ra-row');
await page.waitForTimeout(300);
L = await lib();
ok(
  L[0].nut && L[0].nut.kcal > kcal0 && L[0].name === 'Yogurt e muesli',
  `U2. «Modifica»: quantità cambiata e valori ricalcolati (${Math.round(kcal0)} → ${Math.round(L[0].nut.kcal)} kcal; ${nutTxt})`,
);
ok(
  JSON.stringify(L[0].children).includes(String((parseFloat(q0) || 50) * 2)),
  'U3. la nuova quantità è salvata nella libreria',
);
ok((await page.evaluate(() => localStorage.getItem('sd.doc.v1'))) === planBefore, 'U4. il piano aperto non cambia');
await page.click('[data-ra-del]');
await page.waitForTimeout(250);
ok((await lib()).length === 0 && (await page.locator('[data-ra-empty]').count()) === 1, 'V. si elimina dalla libreria');
await page.click('.modal-foot .btn.primary, .modal button:has-text("Fatto")');
// le opzioni già inserite nel piano restano
ok((await alts.locator('.option').count()) === before + 1, 'W. le opzioni già nel piano restano');

// --- resta dopo il ricaricamento
await alts.locator('.option').first().locator('[title="Opzioni alternativa"]').click();
await page.locator('button:has-text("Salva tra le alternative pronte")').click();
await page.fill('[data-ra-name]', 'Pane e marmellata');
await page.selectOption('[data-ra-cat]', 'spuntino');
await page.click('[data-ra-save]');
await page.waitForTimeout(300);
await page.reload();
await page.waitForSelector('.topbar');
ok(
  (await lib()).length === 1 && (await lib())[0].name === 'Pane e marmellata',
  'X. dopo il ricaricamento la libreria c’è ancora',
);

// --- la libreria viaggia con le altre (copia di sicurezza / sincronizzazione), non con i dati dei pazienti
const dataJs = fs.readFileSync(path.join(root, 'studio/src/data.js'), 'utf8');
const libBlock = /export const LIB_KEYS = \[([\s\S]*?)\];/.exec(dataJs)[1];
const dataBlock = /export const DATA_KEYS = \[([\s\S]*?)\];/.exec(dataJs)[1];
ok(
  dataBlock.includes('sd.alts.v1') &&
    !libBlock.includes('sd.alts.v1') &&
    dataBlock.includes('sd.notes.v1') &&
    !libBlock.includes('sd.notes.v1'),
  'Y. sd.alts.v1 e sd.notes.v1 sono dati personali (copia dei dati, non nel programma)',
);
ok(h.errors.length === 0, 'Z. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.alternative-pronte: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
