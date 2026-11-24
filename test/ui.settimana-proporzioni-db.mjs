// Piano settimanale: inserimento in proporzione, rigenerazione delle sole grammature, database degli alimenti del piano settimanale
import { launch, out } from './harness.mjs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
const settle = async () => {
  await page.waitForFunction(
    () => !document.querySelector('.wk-wrap.busy') && !document.querySelector('[data-week-create][disabled]'),
  );
  await page.waitForTimeout(150);
};
const nameLists = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-cell]')].map((e) => [
        e.dataset.cell,
        [...e.querySelectorAll('.wk-n')].map((x) => x.innerText.trim()).join('|'),
      ]),
    ),
  );
const cellTexts = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-cell]')].map((e) => [
        e.dataset.cell,
        e.innerText.replace(/\s+/g, ' ').trim(),
      ]),
    ),
  );
const rowId = async (re) =>
  page.evaluate((src) => {
    const r = new RegExp(src, 'i');
    const tr = [...document.querySelectorAll('[data-week-grid] tbody tr')].find((x) =>
      r.test(x.querySelector('th').innerText),
    );
    return tr ? tr.querySelector('[data-regen-slot]').dataset.regenSlot : null;
  }, re.source);
const diff = (a, b) => Object.keys(b).filter((k) => a[k] !== b[k]);
const num = (s) => parseFloat(String(s).replace(',', '.'));
const qtys = () => page.$$eval('.wk-ln [data-line-qty]', (e) => e.map((x) => x.value));
const lnames = () => page.$$eval('.wk-ln [data-line-name]', (e) => e.map((x) => x.value));
const CARB = /^(Pasta|Riso|Pane|Patate|Gnocchi|Farro|Orzo|Quinoa|Cous)/;
const nameOf = (x) => x.replace(/\s+[\d.,]+\s*\S*$/, ''); // «Pasta integrale 60 g» → «Pasta integrale»

await page.fill('.pat input[type=date]', '2026-11-21');
await page.click('[data-week-open]');
await page.waitForSelector('[data-week-grid]', { timeout: 20000 });
const lunchId = await rowId(/Pranzo/);
const dinnerId = await rowId(/Cena/);

// --- 1. porzione in proporzione: pasta/riso/… + un altro carboidrato
await page.click(`[data-cell="${lunchId}:1"]`);
await page.waitForSelector('.modal');
const n0 = await lnames();
const q0 = await qtys();
ok(CARB.test(n0[0]), `A1. il pranzo di martedì inizia con un carboidrato: ${n0[0]} ${q0[0]}`);
ok(
  (await page.locator('.wk-ln').first().locator('[data-line-mix]').count()) === 1,
  'A2. la riga del carboidrato ha il pulsante «aggiungi in proporzione»',
);
const base0 = num(q0[0]);
const baseName = n0[0];
await page.locator('.wk-ln').first().locator('[data-line-mix]').click();
await page.waitForSelector('.pk-pop');
const offered = (await page.locator('.pk-pop .pk-item').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
ok(
  offered.length >= 3 && !offered.some((x) => nameOf(x) === baseName),
  `A3. il selettore propone gli altri carboidrati del protocollo (${offered.length}), non quello già presente`,
);
ok(
  offered.some((x) => /grissin|cracker|gallett|fette/i.test(x)) && (await page.locator('.pk-pop .pk-tag').count()) >= 1,
  'A4. grissini/crackers/gallette ci sono ma segnati «a mano»',
);
await page.fill('[data-pk-search]', 'xyz-nessuno');
ok((await page.locator('.pk-pop .pk-none').count()) === 1, 'A5. la ricerca senza risultati lo dice');
await page.fill('[data-pk-search]', '');
// scelgo un alimento che non sia la base: il primo dell'elenco (con frecce + Invio per provare anche la tastiera)
const firstLabel = offered[0];
await page.press('[data-pk-search]', 'Enter');
await page.waitForTimeout(200);
const n1 = await lnames();
const q1 = await qtys();
ok(
  n1.length === n0.length + 1 && n1[0] === baseName,
  `A6. aggiunto «${n1[1]}» subito dopo ${baseName} (${n0.length} → ${n1.length} righe)`,
);
ok(
  (await page.locator('[data-line-pct]').count()) === 2 && (await page.locator('[data-mixnote]').count()) === 1,
  'A7. le due righe mostrano la percentuale e compare la nota della proporzione',
);
const pcts = await page.$$eval('[data-line-pct]', (e) => e.map((x) => parseInt(x.innerText)));
ok(
  Math.abs(pcts[0] + pcts[1] - 100) <= 10 && pcts.every((p) => p >= 35 && p <= 65),
  `A8. quote circa 50% + 50%: ${pcts.join('% + ')}%`,
);
ok(
  num(q1[0]) <= base0 / 2 + 5 && num(q1[0]) >= base0 / 2 - 5,
  `A9. ${baseName}: ${base0} g → ${q1[0]} (circa la metà)`,
);
const full2 = num(q1[1]) / (pcts[1] / 100); // porzione intera dell'alimento aggiunto
// modifico il secondo alimento: gli altri si ricalcolano
const newQ2 = Math.max(5, Math.round((full2 * 0.2) / 5) * 5);
const qIn = page.locator('.wk-ln [data-line-qty]').nth(1);
await qIn.fill(String(newQ2));
await qIn.press('Enter');
await page.waitForTimeout(200);
const q2 = await qtys();
const pcts2 = await page.$$eval('[data-line-pct]', (e) => e.map((x) => parseInt(x.innerText)));
ok(
  num(q2[1]) === newQ2 && num(q2[0]) > num(q1[0]),
  `A10. ${n1[1]} a ${newQ2} g → ${baseName} sale da ${q1[0]} a ${q2[0]} (quote ${pcts2.join('% + ')}%)`,
);
ok(Math.abs(pcts2[0] + pcts2[1] - 100) <= 10, 'A11. la somma delle quote resta una porzione intera');
ok(/g$/.test(q2[0]) && num(q2[0]) % 5 === 0, 'A12. le quantità ricalcolate sono arrotondate a 5 g');
const gridTxt = (await cellTexts())[`${lunchId}:1`];
ok(gridTxt.includes(n1[1]) && gridTxt.includes(baseName), 'A13. la griglia dietro mostra entrambi gli alimenti');
// scollega
await page.click('[data-mix-unlink]');
await page.waitForTimeout(150);
ok(
  (await page.locator('[data-line-pct]').count()) === 0 &&
    (await page.locator('[data-mixnote]').count()) === 0 &&
    JSON.stringify(await qtys()) === JSON.stringify(q2),
  'A14. «Scollega»: spariscono le percentuali, le quantità restano',
);
const qA = page.locator('.wk-ln [data-line-qty]').nth(0);
await qA.fill('70');
await qA.press('Enter');
await page.waitForTimeout(150);
ok((await qtys())[1] === q2[1], "A15. da scollegate le righe sono indipendenti: cambiare una non tocca l'altra");
// elimino la seconda riga e rifaccio la proporzione per provare la rimozione
await page.locator('.wk-ln [data-line-del]').nth(1).click();
await page.waitForTimeout(100);
await page.locator('.wk-ln').first().locator('[data-line-mix]').click();
await page.waitForSelector('.pk-pop');
await page.press('[data-pk-search]', 'Enter');
await page.waitForTimeout(200);
ok((await page.locator('[data-line-pct]').count()) === 2, 'A16. nuova proporzione creata');
await page.locator('.wk-ln [data-line-del]').nth(1).click();
await page.waitForTimeout(150);
ok(
  (await page.locator('[data-line-pct]').count()) === 0 && (await page.locator('.wk-ln').count()) === n0.length,
  "A17. tolta una riga della proporzione, l'altra torna a porzione intera (nessuna % residua)",
);
ok(num((await qtys())[0]) === num(q0[0]), `A18. ${baseName} di nuovo a ${(await qtys())[0]} (porzione del protocollo)`);
// terzo alimento
await page.locator('.wk-ln').first().locator('[data-line-mix]').click();
await page.waitForSelector('.pk-pop');
await page.press('[data-pk-search]', 'Enter');
await page.waitForTimeout(150);
await page.locator('.wk-ln').first().locator('[data-line-mix]').click();
await page.waitForSelector('.pk-pop');
await page.press('[data-pk-search]', 'Enter');
await page.waitForTimeout(200);
const p3 = await page.$$eval('[data-line-pct]', (e) => e.map((x) => parseInt(x.innerText)));
ok(
  p3.length === 3 && Math.abs(p3.reduce((a, b) => a + b, 0) - 100) <= 12,
  `A19. tre alimenti in proporzione: ${p3.join('% + ')}%`,
);
ok((await page.locator('[data-mixnote]').count()) === 1, 'A20. una sola nota per la porzione');
// sostituire una riga della proporzione mantiene la quota
const shareBefore = p3[1];
await page.locator('.wk-ln').nth(1).locator('[data-line-swap]').click();
await page.waitForSelector('.pk-pop');
const swapOpts = (await page.locator('.pk-pop .pk-item').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
const nowNames = await lnames();
ok(
  swapOpts.length >= 1 &&
    !swapOpts.some((x) =>
      nowNames
        .slice(0, 3)
        .filter((n, i) => i !== 1)
        .includes(nameOf(x)),
    ),
  `A21. cambiando una riga della proporzione non si propongono gli alimenti già presenti (${swapOpts.length} alternative)`,
);
const swapPick = swapOpts.findIndex((x) => !x.startsWith(nowNames[1] + ' '));
await page.locator('.pk-pop .pk-item').nth(Math.max(0, swapPick)).click();
await page.waitForTimeout(200);
const p3b = await page.$$eval('[data-line-pct]', (e) => e.map((x) => parseInt(x.innerText)));
ok(
  p3b.length === 3 && Math.abs(p3b[1] - shareBefore) <= 12,
  `A22. la riga sostituita mantiene la quota (${shareBefore}% → ${p3b[1]}%)`,
);
// annulla (Ctrl+Z) torna indietro di un passo
await page.keyboard.press('Control+z');
await page.waitForTimeout(200);
ok((await lnames()).join('|') === nowNames.join('|'), 'A23. Ctrl+Z annulla la sostituzione');
// svuoto: tolgo le righe in più (togliendole una a una dalla proporzione, la riga di partenza torna intera)
while ((await page.locator('.wk-ln').count()) > n0.length) {
  await page.locator('.wk-ln [data-line-del]').nth(1).click();
  await page.waitForTimeout(80);
}
ok(
  num((await qtys())[0]) === num(q0[0]) && (await page.locator('[data-line-pct]').count()) === 0,
  `A24. tolte le righe in più la riga di partenza è di nuovo ${q0[0]}`,
);
// un carboidrato scritto a mano nel campo del nome (fuori dal database del piano settimanale) si può mettere in proporzione lo stesso
{
  const first = page.locator('.wk-ln').first();
  await first.locator('[data-line-name]').click();
  await first.locator('[data-line-name]').fill('Polenta');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  const pn = (await lnames())[0];
  const pq = num((await qtys())[0]);
  ok(/Polenta/i.test(pn) && pq === num(q0[0]), `A25a. scelta a mano «${pn}» con la stessa quantità (${pq})`);
  ok(
    (await page.locator('.wk-ln').first().locator('[data-line-mix]').count()) === 1,
    'A25b. la riga scelta a mano ha il pulsante «aggiungi in proporzione»',
  );
  await page.locator('.wk-ln').first().locator('[data-line-mix]').click();
  await page.waitForSelector('.pk-pop');
  await page.press('[data-pk-search]', 'Enter');
  await page.waitForTimeout(200);
  const pcs = await page.$$eval('[data-line-pct]', (e) => e.map((x) => parseInt(x.innerText)));
  const sm = pcs.reduce((a, b) => a + b, 0);
  ok(
    pcs.length === 2 && sm >= 95 && sm <= 106,
    `A25c. la porzione si divide tra i due alimenti (${pcs.join('% + ')}%)`,
  );
  while ((await page.locator('.wk-ln').count()) > n0.length) {
    await page.locator('.wk-ln [data-line-del]').nth(1).click();
    await page.waitForTimeout(80);
  }
}
await page.click('[data-cell-done]');
await page.waitForTimeout(150);

// --- 2. rigenera solo le grammature (stessi alimenti e giorni)
const lunch0 = `${lunchId}:3`;
const dinner0 = `${dinnerId}:3`;
await page.click(`[data-cell="${lunch0}"]`);
await page.waitForSelector('.modal');
const origQ = await qtys();
const origN = await lnames();
const gi = origQ.findIndex((x) => /^\d+ g$/.test(x));
const qg = page.locator('.wk-ln [data-line-qty]').nth(gi);
await qg.fill('95');
await qg.press('Enter');
await page.waitForTimeout(150);
ok((await qtys())[gi] === '95 g', `B1. quantità cambiata a mano: ${origQ[gi]} → 95 g`);
await page.click('[data-cell-regram]');
await page.waitForTimeout(250);
ok(
  (await qtys())[gi] === origQ[gi] && (await lnames()).join('|') === origN.join('|'),
  `B2. «Ricalcola grammature» nella cella: torna a ${origQ[gi]} e gli alimenti sono gli stessi`,
);
await qg.fill('95');
await qg.press('Enter');
await page.waitForTimeout(100);
// una porzione in proporzione in un'altra cella: deve restare in proporzione dopo la rigenerazione
await page.click('[data-cell-done]');
await page.waitForTimeout(100);
await page.click(`[data-cell="${dinner0}"]`);
await page.waitForSelector('.modal');
const dn0 = await lnames();
const dq0 = await qtys();
await page.locator('.wk-ln').first().locator('[data-line-mix]').click();
await page.waitForSelector('.pk-pop');
await page.press('[data-pk-search]', 'Enter');
await page.waitForTimeout(200);
const mixQ = await qtys();
const mixN = await lnames();
await page.click('[data-cell-done]');
await page.waitForTimeout(150);
const namesBefore = await nameLists();
const textsBefore = await cellTexts();
await page.click('.wk-actions .menu button');
await page.waitForSelector('.menu-pop');
ok(
  (await page.locator('.menu-pop .menu-item:has-text("Solo le grammature")').count()) === 1,
  'B3. il menu «Rigenera» ha «Solo le grammature»',
);
await page.locator('.menu-pop .menu-item:has-text("Solo le grammature")').click();
await page.waitForTimeout(300);
const namesAfter = await nameLists();
const textsAfter = await cellTexts();
ok(
  diff(namesBefore, namesAfter).length === 0,
  'B4. «Solo le grammature»: alimenti e giorni identici in tutte le celle',
);
ok(
  diff(textsBefore, textsAfter).join() === lunch0,
  `B5. cambia solo la cella con la quantità sporcata a mano (${diff(textsBefore, textsAfter).join(', ') || 'nessuna'})`,
);
ok(
  /Grammature ricalcolate/.test(
    await page
      .locator('.toast')
      .innerText()
      .catch(() => ''),
  ),
  'B6. messaggio di conferma',
);
await page.click(`[data-cell="${dinner0}"]`);
await page.waitForSelector('.modal');
ok(
  JSON.stringify(await qtys()) === JSON.stringify(mixQ) && (await page.locator('[data-line-pct]').count()) === 2,
  `B7. la porzione in proporzione resta com'era dopo la rigenerazione (${mixQ.slice(0, 2).join(' + ')})`,
);
await page.click('[data-cell-done]');
await page.waitForTimeout(100);
await page.keyboard.press('Control+z');
await page.waitForTimeout(200);
ok(diff(textsAfter, await cellTexts()).includes(lunch0), 'B8. Ctrl+Z annulla la rigenerazione delle grammature');
await page.keyboard.press('Control+Shift+z');
await page.waitForTimeout(200);
// «Tutta la settimana» invece cambia gli alimenti
const keepN = await nameLists();
await page.click('.wk-actions .menu button');
await page.locator('.menu-pop .menu-item:has-text("Tutta la settimana")').click();
await settle();
ok(
  diff(keepN, await nameLists()).length > 10,
  `B9. «Tutta la settimana» rigenera anche gli alimenti (${diff(keepN, await nameLists()).length} celle cambiate)`,
);

// --- 3. avviso «il piano è cambiato»: aggiorna solo le grammature
await page.getByRole('tab', { name: 'Professionista' }).click();
await page.waitForSelector('.row');
await page.getByRole('button', { name: /Nessuna variante/ }).click();
await page.locator('.menu-pop .menu-item', { hasText: 'Senza lattosio' }).click();
await page.waitForTimeout(250);
await page.getByRole('tab', { name: 'Settimana' }).click();
await page.waitForSelector('[data-week-grid]');
ok(
  (await page.locator('[data-week-stale]').count()) === 1 &&
    (await page.locator('[data-stale-regram]').count()) === 1 &&
    (await page.locator('[data-stale-recreate]').count()) === 1,
  'C1. avviso con due scelte: «Aggiorna le grammature» e «Ricrea dal piano attuale»',
);
const nStale = await nameLists();
await page.click('[data-stale-regram]');
await page.waitForTimeout(300);
ok(
  (await page.locator('[data-week-stale]').count()) === 0 && diff(nStale, await nameLists()).length === 0,
  "C2. «Aggiorna le grammature» toglie l'avviso senza cambiare alimenti",
);
await page.getByRole('tab', { name: 'Professionista' }).click();
await page.waitForSelector('.row');
await page.getByRole('button', { name: /Senza lattosio/ }).click();
await page.locator('.menu-pop .menu-item', { hasText: 'Nessuna variante' }).click();
await page.waitForTimeout(250);
await page.getByRole('tab', { name: 'Settimana' }).click();
await page.waitForSelector('[data-week-grid]');
await page.click('[data-stale-recreate]');
await settle();

// --- 4. database degli alimenti del piano settimanale
await page.click('[data-wdb-open]');
await page.waitForSelector('[data-wdb-group]');
ok(
  /Alimenti del piano settimanale/.test(await page.locator('.modal h2').innerText()),
  "D1. si apre l'editor «Alimenti del piano settimanale»",
);
const groups = await page.$$eval('[data-wdb-group]', (e) => e.map((x) => x.dataset.wdbGroup));
ok(
  groups.length >= 20 &&
    ['cereali', 'pane', 'patate', 'gnocchi', 'pesce-g', 'carne-m', 'legumi'].every((g) => groups.includes(g)),
  `D2. gruppi: ${groups.length} (carboidrati, pesce, carne, latticini, legumi…)`,
);
await page.click('[data-wdb-group="cereali"]');
const rowNames = await page.$$eval('[data-wdb-group="cereali"] ~ x, [data-wdb-item] [data-wdb-name]', (e) =>
  e.map((x) => x.value),
);
ok(
  ['Pasta', 'Pasta integrale', 'Riso', 'Farro', 'Quinoa'].every((n) => rowNames.includes(n)),
  `D3. «Pasta, riso e cereali» contiene ${rowNames.length} alimenti singoli`,
);
const fqOf = async (id) => page.locator(`[data-wdb-item="${id}"] [data-wdb-fq]`).inputValue();
ok(
  (await fqOf('w-cereali-pasta')) === '3' &&
    (await fqOf('w-cereali-farro')) === '1' &&
    (await fqOf('w-cereali-riso')) === '3',
  'D4. pasta e riso «Spesso», farro «Raro» di partenza',
);
const sn = await page.$$eval('[data-wdb-group="snack"], [data-wdb-group]', () => 0);
await page.click('[data-wdb-group="snack"]');
const snackFq = await page.$$eval('[data-wdb-item] [data-wdb-fq]', (e) => e.map((x) => x.value));
ok(
  snackFq.length >= 4 && snackFq.every((v) => v === '0'),
  'D5. gallette, fette biscottate, crackers e grissini sono «Mai in automatico»',
);
// aggiungo un alimento
await page.click('[data-wdb-group="pane"]');
const paneRows0 = await page.locator('[data-wdb-item]').count();
await page.fill('[data-wdb-new]', 'Pane di segale');
await page.press('[data-wdb-new]', 'Enter');
await page.waitForTimeout(100);
ok(
  (await page.locator('[data-wdb-item]').count()) === paneRows0 + 1 &&
    /Pane di segale/.test((await page.$$eval('[data-wdb-name]', (e) => e.map((x) => x.value))).join('|')),
  'D6. aggiunto «Pane di segale» al gruppo Pane',
);
const newId = await page.locator('[data-wdb-item]').last().getAttribute('data-wdb-item');
await page.locator(`[data-wdb-item="${newId}"] [data-wdb-fq]`).selectOption('3');
await page.waitForTimeout(100);
// collego le calorie a un alimento del database
const lk = page.locator(`[data-wdb-item="${newId}"] .wk-name textarea, [data-wdb-item="${newId}"] .wk-name input`);
await lk.fill('pane int');
await page.waitForSelector('.ac li');
await page.locator('.ac li').first().click();
await page.waitForTimeout(150);
ok(
  (await page.locator(`[data-wdb-item="${newId}"] [data-wdb-unlink]`).count()) === 1,
  'D7. calorie collegate a un alimento del database («x» per tornare a quelle del gruppo)',
);
// persistenza
await page.waitForTimeout(300);
const st = await page.evaluate(() => JSON.parse(localStorage.getItem('sd.wdb.v1') || 'null'));
ok(
  st && st.items.some((x) => x.n === 'Pane di segale' && x.fq === 3 && x.f),
  'D8. il database è salvato nel browser (nome, frequenza, calorie)',
);
// cerca in tutto
await page.fill('[data-wdb-search]', 'salmone');
ok(
  (await page.locator('[data-wdb-item]').count()) >= 1 &&
    /Salmone/.test((await page.$$eval('[data-wdb-name]', (e) => e.map((x) => x.value))).join('|')),
  'D9. la ricerca trova «Salmone» in tutto il database',
);
await page.fill('[data-wdb-search]', '');
// imposto Pasta, Pasta integrale e Riso su «Mai in automatico»
await page.click('[data-wdb-group="cereali"]');
for (const id of ['w-cereali-pasta', 'w-cereali-pasta-integrale', 'w-cereali-riso'])
  await page.locator(`[data-wdb-item="${id}"] [data-wdb-fq]`).selectOption('0');
await page.click('[data-wdb-group="gnocchi"]');
await page.locator('[data-wdb-item="w-gnocchi-gnocchi"] [data-wdb-fq]').selectOption('3');
await page.click('[data-wdb-done]');
await page.waitForTimeout(150);
ok((await page.locator('.modal').count()) === 0, "D10. «Fine» chiude l'editor");
let seenPasta = 0,
  seenRice = 0,
  seenGnocchi = 0;
for (let i = 0; i < 8; i++) {
  await page.click('.wk-actions .menu button');
  await page.locator('.menu-pop .menu-item:has-text("Tutta la settimana")').click();
  await settle();
  const all = await nameLists();
  for (const [k, v] of Object.entries(all))
    if (k.startsWith(lunchId + ':')) {
      const ns = v.split('|');
      if (ns.includes('Pasta') || ns.includes('Pasta integrale')) seenPasta++;
      if (ns.includes('Riso')) seenRice++;
      if (ns.includes('Gnocchi')) seenGnocchi++;
    }
}
ok(
  seenPasta === 0 && seenRice === 0,
  `D11. con pasta, pasta integrale e riso su «Mai in automatico» non escono più a pranzo in 8 settimane (pasta ${seenPasta}, riso ${seenRice})`,
);
ok(seenGnocchi >= 3, `D12. gnocchi su «Spesso»: ${seenGnocchi} pranzi in 8 settimane`);
// …ma si possono scegliere a mano
await page.click(`[data-cell="${lunchId}:0"]`);
await page.waitForSelector('.modal');
const sw = page.locator('.wk-ln [data-line-swap]').first();
if (await sw.count()) {
  await sw.click();
  await page.waitForSelector('.pk-pop');
  const items = (await page.locator('.pk-pop .pk-item').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  ok(
    items.some((x) => /^Pasta \d+/.test(x)) && items.some((x) => /^Riso \d+/.test(x)),
    'D13. Pasta e Riso restano scegliibili a mano dal selettore',
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
}
await page.click('[data-cell-done]');
await page.waitForTimeout(100);
// ripristino
await page.click('[data-wdb-open]');
await page.waitForSelector('[data-wdb-group]');
await page.click('[data-wdb-group="cereali"]');
await page.click('[data-wdb-reset-group]');
await page.waitForTimeout(100);
ok(
  (await fqOf('w-cereali-pasta')) === '3' && (await page.locator('[data-wdb-reset-group]').count()) === 0,
  'D14. «Ripristina il gruppo» riporta le frequenze predefinite',
);
await page.click('[data-wdb-reset]');
ok(
  /Conferma/.test(await page.locator('[data-wdb-reset]').innerText()),
  'D15. «Ripristina i valori predefiniti» chiede conferma',
);
await page.click('[data-wdb-reset]');
await page.waitForTimeout(150);
await page.click('[data-wdb-group="pane"]');
ok(
  (await page.locator('[data-wdb-item]').count()) === paneRows0,
  "D16. dopo il ripristino completo «Pane di segale» non c'è più",
);
await page.click('[data-wdb-done]');

// --- 5. PDF con una porzione in proporzione: una pagina, entrambi gli alimenti
await page.click(`[data-cell="${lunchId}:5"]`);
await page.waitForSelector('.modal');
const pn = (await lnames())[0];
await page.locator('.wk-ln').first().locator('[data-line-mix]').click();
await page.waitForSelector('.pk-pop');
await page.press('[data-pk-search]', 'Enter');
await page.waitForTimeout(200);
const mixNames = (await lnames()).slice(0, 2);
const mixQty = (await qtys()).slice(0, 2);
await page.click('[data-cell-done]');
await page.waitForTimeout(150);
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-week-pdf]')]);
const f = path.join(out, 'settimana-mix.pdf');
await dl.saveAs(f);
const info = execFileSync('pdfinfo', [f], { encoding: 'utf8' });
const raw = execFileSync('pdftotext', ['-raw', f, '-'], { encoding: 'utf8' }).replace(/\s+/g, '').toLowerCase();
ok(/Pages:\s+1\b/.test(info), 'E1. il PDF con la porzione in proporzione è di una pagina');
ok(
  mixNames.every((n, i) => raw.includes((n + mixQty[i]).replace(/\s+/g, '').toLowerCase())),
  `E2. nel PDF compaiono entrambi gli alimenti con le quantità: ${mixNames[0]} ${mixQty[0]} + ${mixNames[1]} ${mixQty[1]}`,
);
// --- 6. il database fa parte del salvataggio: esportazione con il database modificato
await page.click('[data-wdb-open]');
await page.waitForSelector('[data-wdb-group]');
await page.click('[data-wdb-group="pane"]');
await page.fill('[data-wdb-new]', 'Pane ai cereali');
await page.click('[data-wdb-add]');
await page.click('[data-wdb-done]');
await page.waitForTimeout(150);
await page.evaluate(() => {
  const b = [...document.querySelectorAll('.menu button, button')].find(
    (x) => /File|Salva|Altro/.test(x.title || '') && false,
  );
});
await page.click('.wk-actions .menu button');
await page.locator('.menu-pop .menu-item:has-text("Elimina")').click();
await page.waitForTimeout(250);
ok(
  (await page.locator('[data-week-create]').count()) === 1 && (await page.locator('[data-wdb-open]').count()) === 1,
  'F0. senza piano settimanale il database degli alimenti è raggiungibile dalla schermata iniziale',
);
await page.click('[data-wdb-open]');
await page.waitForSelector('[data-wdb-group]');
ok(
  /Pane ai cereali/.test(
    await (async () => {
      await page.click('[data-wdb-group="pane"]');
      return (await page.$$eval('[data-wdb-name]', (e) => e.map((x) => x.value))).join('|');
    })(),
  ),
  'F0b. le modifiche al database restano (Pane ai cereali)',
);
await page.click('[data-wdb-done]');
await page.keyboard.press('Control+z');
await page.waitForTimeout(200);
ok(h.errors.length === 0, 'F1. nessun errore in console');
h.errors.length && console.log(h.errors);
await page.screenshot({ path: path.join(out, 'week-flow13.png') });
console.log('ui.settimana-proporzioni-db: ' + (h.fails() ? h.fails() + ' FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
