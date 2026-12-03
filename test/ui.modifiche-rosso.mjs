// Nota sotto l'alimento e modifiche in rosso: ciò che cambia rispetto al piano ripreso si vede in rosso nell'editor, nell'anteprima e nel PDF,
// la nota compare sotto l'alimento, e le note importanti restano private salvo che si spunti «Mostra nel PDF».
import { launch, out } from './harness.mjs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
const pdfText = async (name) => {
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.locator('.p-side button:has-text("Scarica")').first().click(),
  ]);
  const f = path.join(out, name);
  await dl.saveAs(f);
  return { f, txt: execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }) };
};
// pixel rossi (R alto, G e B bassi) in una pagina del PDF
const redPixels = (f, pg) => {
  execFileSync('pdftoppm', ['-r', '100', '-f', String(pg), '-l', String(pg), '-png', f, f.replace(/\.pdf$/, '_r')]);
  const png = f.replace(/\.pdf$/, '_r') + '-' + pg + '.png';
  const alt = f.replace(/\.pdf$/, '_r') + '-0' + pg + '.png';
  return Number(
    execFileSync(
      'python3',
      [
        '-c',
        `
import sys,os
from PIL import Image
p=[x for x in (sys.argv[1],sys.argv[2]) if os.path.exists(x)][0]
im=Image.open(p).convert('RGB'); n=0
for r,g,b in im.get_flattened_data() if hasattr(im,'get_flattened_data') else im.getdata():
    if r>140 and r-max(g,b)>50: n+=1
print(n)`,
        png,
        alt,
      ],
      { encoding: 'utf8' },
    ).trim(),
  );
};
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
// --- nota sotto l'alimento: dal menu della riga
const row0 = page.locator('.row').first();
ok((await page.locator('.row .row-note').count()) === 0, 'A. di default nessuna nota sotto gli alimenti');
await row0.locator('button[aria-label="Opzioni riga"], [title="Opzioni riga"]').first().click();
await page
  .locator(
    '.menu-pop button:has-text("Aggiungi una nota sotto l’alimento"), [role=menu] button:has-text("Aggiungi una nota sotto l’alimento"), button:has-text("Aggiungi una nota sotto l’alimento")',
  )
  .first()
  .click();
await page.waitForSelector('.row .row-note');
await page.keyboard.type('pesato a crudo');
await page.keyboard.press('Enter');
ok(
  (await page.locator('.row .row-note').first().inputValue()) === 'pesato a crudo',
  'B. la nota si scrive sotto l’alimento',
);
// una nota lasciata vuota sparisce
await page.locator('.row').nth(1).locator('[title="Opzioni riga"]').first().click();
await page.locator('button:has-text("Aggiungi una nota sotto l’alimento")').first().click();
await page.waitForSelector('.row:nth-of-type(2) .row-note, .row .row-note >> nth=1');
await page.keyboard.press('Enter');
await page.waitForTimeout(200);
ok((await page.locator('.row .row-note').count()) === 1, 'C. una nota lasciata vuota sparisce da sola');

// --- piano nuovo: nessuna base, quindi niente rosso
await page.fill('.pat input[placeholder="Cognome Nome"]', 'Rossi Mario');
await page.waitForTimeout(900);
ok(
  (await page.locator('[data-changes-card]').count()) === 0 && (await page.locator('.row.chg').count()) === 0,
  'D. un piano nuovo non ha modifiche da evidenziare',
);
await page.click('[data-settle]').catch(() => {});
await page.waitForSelector('[data-saved]');
// --- controllo: si riparte dal piano salvato, base = piano precedente
await page.click('[data-home]');
await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
await page.click('[data-continue]');
await page.waitForSelector('.row');
await page.waitForSelector('[data-changes-card]');
ok(
  /Nessuna modifica finora/.test(await page.locator('[data-changes-card]').innerText()),
  'E. il nuovo controllo parte senza modifiche: il piano precedente è la base',
);
ok((await page.locator('.row.chg').count()) === 0, 'E2. nessuna riga in rosso all’inizio');
// cambio una quantità: la riga diventa rossa
const q = page.locator('input[data-cell$=":q"]').first();
await q.click();
await q.fill('77');
await q.press('Enter');
await page.waitForSelector('.row.chg');
ok(
  (await page.locator('.row.chg').count()) === 1 &&
    (await page.locator('.row.chg').first().getAttribute('data-chg')) === 'changed',
  'F. la riga cambiata diventa rossa',
);
ok(
  /Prima:/.test((await page.locator('.row.chg').first().getAttribute('title')) || ''),
  'F2. al passaggio del mouse si legge com’era prima',
);
// rosso a mano dal menu ⋯ della riga: si toglie da una riga cambiata e si mette su una non cambiata
const chgRow = page.locator('.row.chg').first();
const chgId = await chgRow.getAttribute('data-row-id');
await chgRow.locator('[title="Opzioni riga"]').first().click();
await page.locator('button:has-text("Togli il rosso")').first().click();
await page.waitForTimeout(300);
ok(
  (await page.locator(`.row[data-row-id="${chgId}"].chg`).count()) === 0,
  'F3. «Togli il rosso» toglie il rosso da una riga cambiata',
);
await page.locator(`.row[data-row-id="${chgId}"]`).locator('[title="Opzioni riga"]').first().click();
await page.locator('button:has-text("Segna in rosso")').first().click();
await page.waitForTimeout(300);
ok((await page.locator(`.row[data-row-id="${chgId}"].chg`).count()) === 1, 'F4. «Segna in rosso» lo rimette');
const plainRow = page.locator('.row:not(.chg)').nth(2);
const plainId = await plainRow.getAttribute('data-row-id');
await plainRow.locator('[title="Opzioni riga"]').first().click();
await page.locator('button:has-text("Segna in rosso")').first().click();
await page.waitForTimeout(300);
ok(
  (await page.locator(`.row[data-row-id="${plainId}"]`).getAttribute('data-chg')) === 'manual',
  'F5. «Segna in rosso» su una riga non cambiata: diventa rossa (segnata a mano)',
);
// una riga nuova
await page.locator('.add-row').first().click();
const nf = page.locator('[data-cell$=":f"]').nth(0);
await page.waitForTimeout(150);
const lastF = page.locator('.rows').first().locator('[data-cell$=":f"]').last();
await lastF.click();
await lastF.fill('Mela');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, 'rosso-editor.png'), clip: { x: 0, y: 60, width: 1440, height: 640 } });
ok(
  /cambiat/.test(await page.locator('[data-changes-card]').innerText()),
  'G. il riquadro delle modifiche le riassume: ' +
    (await page
      .locator('[data-changes-card] .chg-n')
      .innerText()
      .catch(() => '')),
);
// --- note importanti: private di default
await page.locator('[data-important] textarea').fill('Allergia grave: da richiamare dopo gli esami');
await page.waitForTimeout(300);
// --- vista paziente
await page.click('button:has-text("Paziente")');
await page.waitForSelector('.paper');
ok(
  (await page.locator('.paper .p-chg').count()) >= 1 && (await page.locator('[data-p-legend-red]').count()) === 1,
  'H. l’anteprima del paziente mostra in rosso le modifiche, con la legenda',
);
ok(
  /pesato a crudo|Allergia/.test(await page.locator('.paper').innerText()) === false ||
    /pesato a crudo/.test(await page.locator('.paper').innerText()),
  'I0. controllo anteprima',
);
ok(
  !/Allergia grave/.test(await page.locator('.paper').innerText()),
  'I. le note importanti non compaiono nell’anteprima del paziente',
);
await page.screenshot({ path: path.join(out, 'rosso-paziente.png'), clip: { x: 0, y: 60, width: 1000, height: 900 } });
let { f, txt } = await pdfText('rosso.pdf');
ok(
  /In rosso le modifiche rispetto al piano del/.test(txt),
  'J. il PDF dice «In rosso le modifiche rispetto al piano del…»',
);
ok(!/Allergia grave/.test(txt), 'K. le note importanti non sono nel PDF');
let pgWithRed = 0;
for (let pg = 2; pg <= 8 && !pgWithRed; pg++) {
  try {
    if (redPixels(f, pg) > 30) pgWithRed = pg;
  } catch {}
}
ok(pgWithRed > 0, 'L. nel PDF le righe cambiate sono davvero in rosso (pagina ' + pgWithRed + ')');
// la nota sotto l'alimento nel PDF
ok(/pesato a crudo/.test(txt), 'M. la nota compare sotto l’alimento nel PDF');
// --- le note importanti nel PDF solo se si spunta
await page.click('button:has-text("Professionista")');
await page.locator('[data-important-pdf]').check();
await page.click('button:has-text("Paziente")');
ok(
  /Allergia grave/.test(await page.locator('.paper').innerText()),
  'N. con «Mostra nel PDF» la nota compare nell’anteprima',
);
({ f, txt } = await pdfText('rosso2.pdf'));
ok(/Note importanti/.test(txt) && /Allergia grave/.test(txt), 'O. … e nel PDF');
// --- spegnendo l'evidenziazione il PDF non ha il rosso
await page.locator('[data-changes-switch] input').evaluate((e) => e.click());
await page.waitForTimeout(200);
ok(
  (await page.locator('.paper .p-chg').count()) === 0 && (await page.locator('[data-p-legend-red]').count()) === 0,
  'P. spegnendo l’interruttore sparisce il rosso dall’anteprima',
);
({ f, txt } = await pdfText('rosso3.pdf'));
ok(!/In rosso le modifiche/.test(txt), 'Q. … e dal PDF');
// --- riaprendo il piano il rosso resta: la base è il piano da cui è partito (si rifà solo con «Nuovo piano dall'ultimo»)
await page.locator('[data-changes-switch] input').evaluate((e) => e.click()); // riaccendo
await page.waitForTimeout(800);
await page.click('[data-home]');
await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
ok((await page.locator('.z-plan').count()) === 2, 'R. la cartella ha 2 piani');
await page.locator('.z-plan button:has-text("Apri")').first().click();
await page.waitForSelector('.row');
await page.waitForSelector('[data-changes-card]');
const txtCard = await page.locator('[data-changes-card]').innerText();
ok(
  /cambiat/.test(txtCard) &&
    (await page.locator('.row.chg').count()) >= 2 &&
    (await page.locator(`.row[data-row-id="${plainId}"][data-chg="manual"]`).count()) === 1,
  'S. riaprendo il piano il rosso resta, anche quello messo a mano: ' + txtCard.replace(/\n/g, ' / '),
);
ok(h.errors.length === 0, 'T. nessun errore in console' + (h.errors.length ? ': ' + h.errors.join(' | ') : ''));
await h.close();
process.exit(h.fails() ? 1 : 0);
