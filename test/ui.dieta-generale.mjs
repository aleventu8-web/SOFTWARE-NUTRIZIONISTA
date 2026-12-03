// Dieta: «Parte generale» scritta come un documento, con lo stesso sistema della scheda di allenamento
// (titoli comprimibili, Comprimi/Espandi tutto, strumenti al passaggio del mouse, «solo professionista»), e PDF che la rispetta.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, out } from './harness.mjs';
const h = await launch({ width: 1440, height: 1200 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
const gen = () => page.evaluate(() => JSON.parse(localStorage.getItem('sd.doc.v1')).general);
const settle = () => page.waitForTimeout(700);
const G = page.locator('#sec-general');

await G.locator('.gp-h').click();
const n0 = (await gen()).length;
const nHead = (await gen()).filter((b) => b.type === 'text' && (b.kind === 'h2' || b.kind === 'h3')).length;
ok(
  (await G.locator('.gb').count()) === n0 && (await G.locator('.block').count()) === 0,
  'A. ogni blocco è una riga del documento, senza riquadri (' + n0 + ' blocchi)',
);
ok(
  (await G.locator('.gb[data-kind=table] [data-grid-table]').count()) >= 1,
  'A2. le tabelle restano a celle, dentro il documento',
);

await G.locator('[data-gen-foldall]').click();
ok(
  (await G.locator('.gb').count()) === nHead && (await G.locator('.gb-more').count()) === nHead,
  'B. «Comprimi tutto»: restano i titoli, con quanti blocchi nascondono',
);
await G.locator('.gb .gb-fold').first().click();
ok((await G.locator('.gb').count()) > nHead, 'B2. un clic sul titolo lo riapre');
await G.locator('[data-gen-openall]').click();
ok((await G.locator('.gb').count()) === n0, 'B3. «Espandi tutto» mostra di nuovo tutto');

// nuovi blocchi: titolo, nota, paragrafo «solo professionista»
await G.locator('[data-gen-add=h2]').click();
await page.keyboard.type('Consigli pratici');
await G.locator('[data-gen-add=note]').click();
await page.keyboard.type('Bevi almeno 2 litri di acqua');
await G.locator('[data-gen-add=p]').click();
await page.keyboard.type('Appunto riservato di prova');
await G.locator('.gen-top h5').click();
await settle();
let g = await gen();
const last3 = g
  .slice(-3)
  .map((b) => b.kind + ':' + b.text)
  .join(' | ');
ok(
  g.length === n0 + 3 &&
    last3 === 'h2:Consigli pratici | note:Bevi almeno 2 litri di acqua | p:Appunto riservato di prova',
  'C. si aggiungono titolo, nota e paragrafo: ' + last3,
);
const pid = g.at(-1).id;
await G.locator(`[data-gb="${pid}"]`).hover();
await G.locator(`[data-gb="${pid}"] [data-gb-hide]`).click();
await settle();
ok(
  (await gen()).at(-1).hidden === true && (await G.locator(`[data-gb="${pid}"] .gb-priv`).count()) === 1,
  'D. un blocco diventa «solo professionista»',
);

// sposta, cambia tipo, comprimi il titolo nuovo
await G.locator(`[data-gb="${pid}"] [aria-label="Sposta su"]`).click();
await settle();
g = await gen();
ok(g.at(-2).id === pid && g.at(-1).kind === 'note', 'E. i blocchi si spostano su e giù');
const nid = g.at(-1).id;
await G.locator(`[data-gb="${nid}"] .gb-kind`).selectOption('ul');
await settle();
g = await gen();
ok(
  g.at(-1).kind === 'ul' && g.at(-1).items[0] === 'Bevi almeno 2 litri di acqua',
  'F. cambiando il tipo in Elenco il testo diventa una voce',
);
await G.locator(`[data-gb="${nid}"] .gb-kind`).selectOption('note');
await settle();
const hid = (await gen()).at(-3).id;
await G.locator(`[data-gb="${hid}"] .gb-fold`).click();
ok(
  (await G.locator(`[data-gb="${pid}"]`).count()) === 0 &&
    /2 blocchi nascosti/.test(await G.locator(`[data-gb="${hid}"]`).innerText()),
  'G. il titolo nuovo si comprime con i suoi due blocchi',
);
await G.locator(`[data-gb="${hid}"] .gb-fold`).click();

// Ctrl+Z annulla l'ultima modifica
await G.locator(`[data-gb="${nid}"] [aria-label="Elimina"]`).click();
await settle();
ok((await gen()).length === n0 + 2, 'H. un blocco si elimina');
await page.keyboard.press('Control+z');
await settle();
ok((await gen()).length === n0 + 3, 'H2. Ctrl+Z lo rimette');

// PDF: la nota c'è, il blocco «solo professionista» no
await page.click('.view-sw [role=tab]:has-text("Paziente")');
await page.waitForSelector('.p-side');
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
const f = path.join(out, 'dieta-parte-generale.pdf');
await dl.saveAs(f);
const t = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
ok(
  /Consigli pratici/.test(t) && /Bevi almeno 2 litri di acqua/.test(t) && !/Appunto riservato di prova/.test(t),
  'I. PDF: titolo e nota sì, il testo «solo professionista» no',
);
ok(
  !(await page.locator('.p-doc, .patient-doc, body').first().innerText()).includes('Appunto riservato di prova'),
  'I2. nemmeno nella vista Paziente',
);

// telefono: nessuno sbordamento
await page.click('.view-sw [role=tab]:has-text("Professionista")');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
const over = await page.evaluate(() => {
  const s = document.querySelector('#sec-general').getBoundingClientRect().right;
  return [...document.querySelectorAll('#sec-general .gb, #sec-general .gt-wrap, #sec-general .gen-add')].filter(
    (e) => e.getBoundingClientRect().right > s + 1,
  ).length;
});
ok(over === 0, 'L. su telefono la parte generale resta dentro il suo riquadro (tabelle scorrevoli)');
ok(h.errors.length === 0, 'M. nessun errore in console' + (h.errors.length ? ': ' + h.errors.join(' | ') : ''));
await h.close();
process.exit(h.fails() ? 1 : 0);
