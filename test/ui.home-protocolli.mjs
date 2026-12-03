// Home «Nuova visita»: protocolli di serie e propri (duplica, modifica, rinomina, elimina, ripristina, importa/esporta, riordina).
import { launch, out } from './harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const total = async () => num(await page.locator('.summary .sum-kcal b').first().innerText());
const firstQty = () => page.locator('.b-meal [data-cell$=":q"], .row input[data-cell$=":q"]').first();
// già dentro il piano (la harness ha scelto Mediterranea 1300): torno alla home
await page.click('[data-home]');
ok(
  await page
    .locator('.home h1')
    .innerText()
    .then((t) => /visita/i.test(t)),
  'AJ. la pagina iniziale è "Nuova visita"',
);
ok(
  (await page.locator('.pcard:not(.mine):not(.padd)').count()) === 10,
  'AK. 10 protocolli di serie (i 9 di Alessio + l’esempio)',
);
ok((await page.locator('.pc-kcal').count()) === 0, 'AL. le calorie non compaiono più nelle schede');
ok((await page.locator('[data-resume]').count()) === 1, 'AM. c\'è "Riprendi il piano" per il piano in corso');
// duplico Mediterranea 1300 -> "Reflusso"
await page.selectOption('[data-add-select]', 'med-1300');
await page.click('[data-add-go]');
ok(
  (await page.locator('button:has-text("Duplica")').count()) === 0 &&
    (await page.locator('h2:has-text("I miei protocolli")').count()) === 0,
  'AL2. niente tasto Duplica né zona "I miei protocolli"',
);
await page.fill('.modal input', 'Reflusso');
await page.click('.modal button:has-text("Crea e modifica")');
await page.waitForSelector('.proto-banner');
ok(true, 'AN. duplicato: si apre in modalità modifica protocollo');
const t0 = await total();
// modifico il primo alimento con quantità
const q = page.locator('input[data-cell$=":q"]').first();
const old = await q.inputValue();
await q.click();
await q.fill('200');
await q.press('Enter');
const t1 = await total();
ok(t1 !== t0, `AO. la modifica ricalcola il totale (${t0} → ${t1})`);
await page.click('[data-save-proto]');
await page.waitForTimeout(300);
await page.click('.proto-banner button:has-text("Chiudi")');
ok(
  (await page.locator('.pcard.mine').count()) === 1 &&
    /Reflusso/.test(await page.locator('.pcard.mine .pc-name').innerText()),
  'AP. "Reflusso" è in "I miei protocolli"',
);
ok((await page.locator('.pc-kcal').count()) === 0, 'AL. le calorie non compaiono più nelle schede');
// ricarico la pagina: i protocolli propri restano
await page.reload();
await page.waitForSelector('.pcard');
ok(
  await page
    .locator('.pcard.mine .pc-name')
    .innerText()
    .then((t) => /Reflusso/.test(t)),
  "AS. dopo il ricaricamento il protocollo proprio c'è ancora",
);
// uso il protocollo: piano con la modifica e senza dati paziente
await page.fill('[data-visit-name]', 'Bianchi Luca');
await page.locator('.pcard.mine button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
ok(
  Math.round(await total()) === Math.round(t1) &&
    (await page.locator('.pat input').first().inputValue()) === 'Bianchi Luca',
  'AT. nuovo piano dal protocollo proprio: stesso totale, nome dalla home',
);
// salva come protocollo dal piano
await page.fill('.pat input[placeholder="Cognome Nome"]', 'Prova Paziente');
await page.waitForTimeout(900);
await page.click('button[title="File"], .topbar button[aria-label="File"]').catch(async () => {
  await page.locator('.topbar .menu-btn, .topbar button:has(svg)').last().click();
});
await page.click('text=Salva come protocollo…');
await page.fill('.modal input', 'Gastrite');
await page.click('.modal button:has-text("Salva protocollo")');
await page.click('[data-home]');
ok((await page.locator('.pcard.mine').count()) === 2, 'AU. "Salva come protocollo" crea un secondo protocollo proprio');
// rinomina + elimina (conferma in due passaggi)
await page.locator('.pcard.mine:has-text("Gastrite") .pc-name').click();
await page.fill('.pcard .pc-ren', 'Gastrite acuta');
await page.press('.pcard .pc-ren', 'Enter');
ok((await page.locator('.pcard.mine:has-text("Gastrite acuta")').count()) === 1, 'AV. rinomina');
// il protocollo creato dal piano non deve contenere il nome del paziente
const stored = await page.evaluate(() => localStorage.getItem('sd.prot.v1'));
ok(
  !/Prova Paziente/.test(stored) && !/Bianchi/.test(stored),
  'AW. il protocollo salvato non contiene i dati del paziente',
);
await page.locator('.pcard.mine:has-text("Gastrite acuta") button[title="Elimina questo protocollo"]').click();
await page.locator('.pcard.mine:has-text("Gastrite acuta") button:has-text("Sì, elimina")').click();
ok((await page.locator('.pcard.mine').count()) === 1, 'AX. eliminazione con conferma');
// esporta / importa
ok(
  (await page.locator('[data-proto-dirty], button:has-text("Piano vuoto")').count()) === 0 &&
    (await page.locator('[data-add-proto] .pc-meta').count()) === 0,
  'AY. niente avviso, niente "Piano vuoto", niente frase nello slot',
);
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-proto-export]')]);
const f = path.join(out, 'protocolli.json');
await dl.saveAs(f);
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
ok(
  /^protocolli_\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()) &&
    j.protocols.length === 11 &&
    j.protocols.some((x) => x.name === 'Reflusso') &&
    j.order.length === 11,
  'AZ. file protocolli esportato',
);
ok(
  (await page.locator('button:has-text("Esporta tutti i protocolli")').count()) === 1,
  'BA. tasto "Esporta tutti i protocolli"',
);
await page.locator('.pcard.mine:has-text("Reflusso") button[title="Elimina questo protocollo"]').click();
await page.locator('.pcard.mine button:has-text("Sì, elimina")').click();
ok((await page.locator('.pcard.mine').count()) === 0, 'BB. nessun protocollo proprio');
await page.setInputFiles('input[data-io="proto"]', f);
await page.waitForSelector('.pcard.mine');
ok(
  (await page.locator('.pcard:has-text("Reflusso"):not(.padd)').count()) === 1,
  'BC. importazione ripristina il protocollo',
);
// elenco unico, "Aggiungi protocollo" per ultimo, eliminazione anche dei protocolli di serie
ok(
  (await page.locator('.home h2:has-text("Mediterranea")').count()) === 0 &&
    (await page.locator('.pc-meta:has-text("Protocollo mio")').count()) === 0,
  'BU. niente gruppi né etichetta "Protocollo mio"',
);
ok(
  await page.evaluate(() => {
    const l = [...document.querySelectorAll('.pgrid > li')];
    return l[l.length - 1].hasAttribute('data-add-proto');
  }),
  'BV. "Aggiungi protocollo" è l\'ultimo slot',
);
await page.locator('[data-proto="endurance"] button[title="Elimina questo protocollo"]').click();
await page.locator('[data-proto="endurance"] button:has-text("Sì, elimina")').click();
ok((await page.locator('[data-proto="endurance"]').count()) === 0, 'BW. protocollo di serie eliminato');
await page.reload();
await page.waitForSelector('.pcard');
ok((await page.locator('[data-proto="endurance"]').count()) === 0, 'BX. resta eliminato dopo il ricaricamento');
await page.click('[data-restore]');
ok((await page.locator('[data-proto="endurance"]').count()) === 1, 'BY. ripristino dei protocolli eliminati');
// spostamento, modifica e rinomina anche dei protocolli di serie
const ids = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.pgrid > li[data-proto]')].map((l) => l.getAttribute('data-proto')),
  );
const i0 = await ids();
ok((await page.locator('[data-move]').count()) === 0, 'BZ. niente frecce');
await page.locator(`[data-proto="${i0[0]}"]`).dragTo(page.locator(`[data-proto="${i0[4]}"]`));
const i2 = await ids();
ok(
  i2.indexOf(i0[0]) === i2.indexOf(i0[4]) - 1 || i2.indexOf(i0[0]) === i2.indexOf(i0[4]) + 1,
  'CA. trascinamento sposta il protocollo',
);
await page.reload();
await page.waitForSelector('.pcard');
const i3 = await ids();
ok(JSON.stringify(i3) === JSON.stringify(i2), "CB. l'ordine resta dopo il ricaricamento");
ok((await page.locator('button:has-text("Rinomina")').count()) === 0, 'CC0. niente tasto Rinomina');
await page.locator('[data-proto="bb-1"] .pc-name').click();
await page.fill('[data-proto="bb-1"] .pc-ren', 'Massa');
await page.press('[data-proto="bb-1"] .pc-ren', 'Enter');
ok(
  (await page.locator('[data-proto="bb-1"] .pc-name').innerText()) === 'Massa' &&
    JSON.stringify(await ids()) === JSON.stringify(i3),
  'CC. rinomina di un protocollo di serie, nella stessa posizione',
);
await page.locator('[data-proto="bb-2"] button:has-text("Modifica")').click();
await page.waitForSelector('.proto-banner');
const qq = page.locator('input[data-cell$=":q"]').first();
await qq.click();
await qq.fill('333');
await qq.press('Enter');
await page.click('[data-save-proto]');
await page.click('.proto-banner button:has-text("Chiudi")');
ok(
  JSON.stringify(await ids()) === JSON.stringify(i3),
  'CD. modifica salvata di un protocollo di serie: stessa posizione',
);
await page.fill('[data-visit-name]', 'Neri Gino');
await page.locator('[data-proto="bb-2"] button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
ok(
  (await page.locator('input[data-cell$=":q"]').first().inputValue()) === '333',
  'CE. il protocollo di serie modificato si usa con le modifiche',
);
await page.click('[data-home]');
ok(h.errors.length === 0, 'BD. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.home-protocolli: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
