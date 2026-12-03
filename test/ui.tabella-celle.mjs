// Tabelle dei piani a celle selezionabili: trascinamento e Maiusc, copia, taglia, incolla (anche da Excel), Canc, intestazioni A/B/1/2, righe e colonne.
import { launch } from './harness.mjs';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
// una tabella nuova (2×2, prima riga intestazione) nella parte generale
await page.locator('#sec-general .gp-h').click(); // la parte generale è chiusa di default (come nelle schede di allenamento)
await page.locator('#sec-general [data-gen-add=table]').click();
// la tabella nuova va in fondo alla parte generale: la porto in cima con «Sposta su», così è la prima del piano
const gen = () => page.evaluate(() => JSON.parse(localStorage.getItem('sd.doc.v1')).general);
await page.waitForTimeout(700);
const tid = (await gen()).filter((b) => b.type === 'table').at(-1).id;
for (let k = 0; k < 40 && (await page.locator('#sec-general .gb').first().getAttribute('data-gb')) !== tid; k++)
  await page.locator(`[data-gb="${tid}"] [aria-label="Sposta su"]`).click();
const T = page.locator('[data-grid-table]').first();
await T.waitFor();
const cell = (r, c) => T.locator(`[data-tc="${r}:${c}"]`);
const val = async (r, c) => cell(r, c).inputValue();
const rowsOf = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem('sd.doc.v1')).general.find((b) => b.type === 'table').rows);
const settle = () => page.waitForTimeout(700); // il piano si salva dopo mezzo secondo
// ricarico la tabella con dei valori scritti a mano
await cell(0, 0).fill('Pasto');
await cell(0, 1).fill('Quantità');
await cell(1, 0).fill('Pane');
await cell(1, 1).fill('50 g');
ok((await val(1, 1)) === '50 g' && (await T.locator('[data-tc]').count()) === 4, 'A. si scrive nelle celle');

// selezione trascinando dalla prima all'ultima cella
const b00 = await cell(0, 0).boundingBox();
const b11 = await cell(1, 1).boundingBox();
await page.mouse.move(b00.x + 10, b00.y + 10);
await page.mouse.down();
await page.mouse.move(b11.x + 10, b11.y + 10, { steps: 6 });
await page.mouse.up();
ok((await T.locator('input.sel').count()) === 4, 'B. trascinando si scelgono 4 celle');
ok(
  /4 celle scelte/.test((await T.locator('[data-gt-hint]').textContent()) || ''),
  'B2. il suggerimento dice quante celle sono scelte',
);
await page.screenshot({ path: 'test/out/tabella-celle-1.png', clip: await T.boundingBox() });

// copia: il testo negli appunti è quello della zona scelta, come in Excel
const copied = await page.evaluate(
  () =>
    new Promise((res) => {
      const w = document.querySelector('[data-grid-table]');
      w.addEventListener(
        'copy',
        (e) => setTimeout(() => res(e.clipboardData && e.clipboardData.getData('text/plain')), 0),
        { once: true, capture: false },
      );
      const ev = new ClipboardEvent('copy', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
      w.dispatchEvent(ev);
      res(ev.clipboardData.getData('text/plain'));
    }),
);
ok(
  copied === 'Pasto\tQuantità\nPane\t50 g',
  'C. Ctrl+C copia le 4 celle come testo con tabulazioni: ' + JSON.stringify(copied),
);

// incolla da Excel: 3 righe × 3 colonne a partire dalla cella scelta, la tabella cresce
await cell(0, 0).click();
await page.evaluate(() => {
  const w = document.querySelector('[data-grid-table]');
  const dt = new DataTransfer();
  dt.setData('text/plain', 'Giorno\tPasto\tNote\nLun\tColazione\tdolce\nMar\tPranzo\t"con\nverdure"\n');
  w.querySelector('[data-tc="0:0"]').dispatchEvent(
    new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }),
  );
});
await settle();
let rows = await rowsOf();
ok(
  rows.length === 3 && rows[0].length === 3 && rows[0][0] === 'Giorno' && rows[2][2] === 'con\nverdure',
  'D. incollando da Excel la tabella passa a 3×3 con le celle giuste: ' + JSON.stringify(rows),
);
ok((await T.locator('input.sel').count()) === 9, 'D2. dopo l’incolla restano scelte le 9 celle incollate');

// Canc svuota tutte le celle scelte
await T.focus();
await page.keyboard.press('Delete');
await settle();
rows = await rowsOf();
ok(rows.flat().every((x) => x === '') && rows.length === 3, 'E. Canc svuota le celle scelte (la tabella resta 3×3)');

// un solo valore incollato con più celle scelte: le riempie tutte
await page.evaluate(() => {
  const w = document.querySelector('[data-grid-table]');
  const dt = new DataTransfer();
  dt.setData('text/plain', 'q.b.');
  w.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
await settle();
rows = await rowsOf();
ok(
  rows.flat().every((x) => x === 'q.b.'),
  'F. un solo valore con tutta la tabella scelta riempie ogni cella',
);

// intestazione di colonna: sceglie la colonna; Taglia la svuota e la copia
await T.locator('[data-gt-col="1"]').click();
ok((await T.locator('input.sel').count()) === 3, 'G. la lettera della colonna sceglie le 3 celle della colonna');
await page.evaluate(() => {
  const w = document.querySelector('[data-grid-table]');
  const ev = new ClipboardEvent('cut', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
  w.dispatchEvent(ev);
  window.__cut = ev.clipboardData.getData('text/plain');
});
await settle();
rows = await rowsOf();
ok(
  (await page.evaluate(() => window.__cut)) === 'q.b.\nq.b.\nq.b.' &&
    rows.every((r) => r[1] === '' && r[0] === 'q.b.' && r[2] === 'q.b.'),
  'H. Ctrl+X copia la colonna e la svuota',
);

// Maiusc+clic estende la selezione dalla cella cliccata
await cell(0, 0).click();
await cell(1, 1).click({ modifiers: ['Shift'] });
ok((await T.locator('input.sel').count()) === 4, 'I. Maiusc+clic sceglie il blocco 2×2');
// Maiusc+frecce estendono
await cell(2, 0).click();
await page.keyboard.press('Shift+ArrowUp');
await page.keyboard.press('Shift+ArrowUp');
ok((await T.locator('input.sel').count()) === 3, 'J. Maiusc+↑ ×2 sceglie 3 celle in colonna');
// eliminare righe: con la selezione toglie quelle scelte
await T.locator('[data-gt-row="1"]').click();
await T.locator('[data-gt-delrow]').click();
await settle();
rows = await rowsOf();
ok(rows.length === 2, 'K. «− riga» con una riga scelta toglie proprio quella: ' + rows.length + ' righe');
// aggiunge righe e colonne
await T.locator('[data-gt-addrow]').click();
await T.locator('[data-gt-addcol]').click();
await settle();
rows = await rowsOf();
ok(rows.length === 3 && rows.every((r) => r.length === 4), 'L. + riga e + colonna ampliano la tabella (3×4)');
// Invio e frecce nella cella singola
await cell(0, 0).click();
await page.keyboard.press('Enter');
ok(await cell(1, 0).evaluate((e) => e === document.activeElement), 'M. Invio va alla cella sotto');
await page.keyboard.press('ArrowDown');
ok(await cell(2, 0).evaluate((e) => e === document.activeElement), 'N. freccia giù va alla cella sotto');
// scrivere con più celle scelte scrive nella cella di partenza
await cell(0, 0).click();
await cell(1, 1).click({ modifiers: ['Shift'] });
await page.keyboard.type('Z');
await settle();
rows = await rowsOf();
ok(
  rows[0][0] === 'Z' && (await T.locator('input.sel').count()) === 0,
  'O. con più celle scelte, scrivere scrive nella cella di partenza: ' + JSON.stringify(rows[0]),
);
// annulla (Ctrl+Z) dopo un'operazione su più celle
await T.locator('[data-gt-all]').click();
await page.keyboard.press('Delete');
await settle();
await page.keyboard.press('Control+z');
await settle();
rows = await rowsOf();
ok(rows[0][0] === 'Z', 'P. Ctrl+Z annulla lo svuotamento di tutte le celle');
ok(h.errors.length === 0, 'Q. nessun errore in console' + (h.errors.length ? ': ' + h.errors.join(' | ') : ''));
await h.close();
process.exit(h.fails() ? 1 : 0);
