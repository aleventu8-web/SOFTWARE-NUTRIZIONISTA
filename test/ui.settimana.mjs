// Piano settimanale nell'app: creazione, modifica delle celle, rigenerazione, annulla/ripeti, frequenze, PDF a una pagina, salvataggi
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
  await page.waitForTimeout(120);
};
const gridText = () => page.locator('[data-week-grid]').innerText();
const cells = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-cell]')].map((e) => [
        e.dataset.cell,
        e.innerText.replace(/\s+/g, ' ').trim(),
      ]),
    ),
  );
const cellText = async (k) => (await cells())[k];
const rowId = async (re) =>
  page.evaluate((src) => {
    const r = new RegExp(src, 'i');
    const tr = [...document.querySelectorAll('[data-week-grid] tbody tr')].find((x) =>
      r.test(x.querySelector('th').innerText),
    );
    return tr ? tr.querySelector('[data-regen-slot]').dataset.regenSlot : null;
  }, re.source);
const tab = (n) => page.getByRole('tab', { name: n });
const diff = (a, b) => Object.keys(b).filter((k) => a[k] !== b[k]);

// --- 1. creazione dal tasto nel Piano alimentare
await page.fill('.pat input[type=date]', '2026-11-21');
ok(await page.locator('[data-week-open]').isVisible(), "AX. nel Piano alimentare c'è il tasto del piano settimanale");
ok(
  /Crea piano settimanale/.test(await page.locator('[data-week-open]').innerText()),
  'AY. il tasto dice "Crea piano settimanale"',
);
await page.click('[data-week-open]');
await page.waitForSelector('[data-week-grid]', { timeout: 20000 });
ok(
  (await page.locator('[data-tab-week]').getAttribute('aria-selected')) === 'true',
  'AZ. si passa alla vista "Settimana"',
);
const heads = (await page.locator('[data-week-grid] thead th').allInnerTexts()).slice(1).map((x) => x.trim());
ok(
  heads.join(',') === 'Lunedì,Martedì,Mercoledì,Giovedì,Venerdì,Sabato,Domenica',
  'BA. 7 giorni in colonna: ' + heads.join(','),
);
const rowTitles = await page.$$eval('[data-week-grid] tbody th', (e) => e.map((x) => x.innerText.trim()));
console.log('   pasti:', rowTitles.join(' | '));
ok(
  rowTitles.length >= 4 &&
    rowTitles.some((t) => /Colazione/i.test(t)) &&
    rowTitles.some((t) => /Pranzo/i.test(t)) &&
    rowTitles.some((t) => /Cena/i.test(t)),
  `BB. pasti del protocollo in riga (${rowTitles.length})`,
);
let C = await cells();
const ids = Object.keys(C);
ok(
  ids.length === rowTitles.length * 7 && ids.every((k) => C[k].length > 3 && C[k] !== 'vuoto'),
  `BC. tutte le ${ids.length} celle hanno contenuto`,
);
const all = await gridText();
ok(!/vedi tabella|qualsiasi|Riso, pasta|scegli/i.test(all), 'BD. niente gruppi generici: solo alimenti specifici');
ok(/Verdure/.test(all) && /Olio EVO 10 g/.test(all), 'BE. verdure e olio come da protocollo');
ok(!/kcal/i.test(all), 'BF. la griglia non mostra calorie');
ok(/(Farro|Quinoa|Cous cous|Orzo|Riso|Pasta)[^\n]* 60 g/.test(all), 'BG. cereali a 60 g come nel protocollo');
ok(
  (await page.locator('[data-week-legend]').isChecked()) === false,
  'BG2. la riga sui pesi a crudo parte spenta (niente note)',
);

// --- 2. verifica frequenze (solo per il professionista)
const st = await page.$$eval('[data-rule]', (els) => els.map((e) => e.dataset.rule + ':' + e.dataset.status));
console.log('   regole:', st.join(' '));
ok(st.length >= 4, `BH. pannello frequenze con ${st.length} regole`);
ok(st.filter((x) => /:high$/.test(x)).length === 0, 'BI. nessuna frequenza oltre il massimo');
ok(
  (await page.locator('[data-week-kcal] .wk-bar').count()) === 7,
  'BJ. calorie per giorno (7 barre) + linea del protocollo: ' +
    (await page.locator('[data-week-kcal] .wk-ref').count()),
);

// --- 3. modifica di una cella: il pranzo di mercoledì
const lunchId = await rowId(/Pranzo/);
const target = `${lunchId}:2`;
const before = C[target];
const others = { ...C };
delete others[target];
await page.click(`[data-cell="${target}"]`);
await page.waitForSelector('.modal');
ok(
  /Mercoledì · /.test(await page.locator('.modal h2').innerText()),
  'BK. clic su una cella: si apre la finestra di modifica "Mercoledì · …"',
);
const nLines = await page.locator('.wk-ln').count();
ok(nLines >= 3, `BL. la cella mostra le sue righe (${nLines})`);
const gIdx = await page.$$eval('.wk-ln [data-line-qty]', (els) => els.findIndex((e) => /^\d+ g$/.test(e.value)));
const qtyIn = page.locator('.wk-ln [data-line-qty]').nth(gIdx);
const q0 = await qtyIn.inputValue();
// la settimana si genera a caso: se la riga è già a 85 g si usa 95 g, altrimenti la cella non cambierebbe
const qNew = q0 === '85 g' ? '95' : '85';
await qtyIn.fill(qNew);
await qtyIn.press('Enter');
await page.waitForTimeout(150);
ok(
  (await page.locator('.wk-ln [data-line-qty]').nth(gIdx).inputValue()) === `${qNew} g`,
  `BM. quantità modificata: ${q0} → ${qNew} g`,
);
// sul runner di GitHub (più lento) la griglia dietro può aggiornarsi dopo qualche centinaio di ms
await page
  .waitForFunction(
    ([k, q]) => new RegExp(`\\b${q} g`).test(document.querySelector(`[data-cell="${k}"]`)?.innerText || ''),
    [target, qNew],
    { timeout: 3000 },
  )
  .catch(() => {});
const afterQ = await cellText(target);
ok(new RegExp(`\\b${qNew} g`).test(afterQ) && afterQ !== before, 'BN. la griglia dietro si aggiorna subito');
ok(
  (await page.locator(`[data-cell="${target}"] .wk-dot`).count()) === 1,
  'BO. la cella è segnata come modificata a mano',
);
// scambio con un'alternativa del protocollo
const namesOf = () => page.$$eval('.wk-ln [data-line-name]', (e) => e.map((x) => x.value));
const namesBefore = await namesOf();
await page.locator('.wk-ln [data-line-swap]').first().click();
await page.waitForSelector('.pk-pop');
const alts = (await page.locator('.pk-pop .pk-item').allInnerTexts()).map((x) => x.trim());
ok(
  alts.length >= 2,
  `BP. alternative del protocollo per la riga: ${alts.length} (es. ${alts.slice(0, 3).join(' | ')})`,
);
const nItems = await page.locator('.pk-pop .pk-item').count();
let pick = -1;
for (let i = 0; i < nItems && pick < 0; i++)
  if (!(await page.locator('.pk-pop .pk-item').nth(i).locator('.pk-ck svg').count())) pick = i;
ok((await page.locator('.pk-pop .pk-item .pk-ck svg').count()) === 1, "BP2. l'alternativa in uso ha la spunta");
await page.locator('.pk-pop .pk-item').nth(pick).click();
await page.waitForTimeout(200);
const namesAfter = await namesOf();
ok(
  JSON.stringify(namesAfter) !== JSON.stringify(namesBefore),
  `BQ. alimento scambiato: ${namesBefore.join(' + ')} → ${namesAfter.join(' + ')}`,
);
// aggiungere un alimento qualsiasi dal database
await page.click('[data-line-add]');
await page.waitForTimeout(100);
const lastName = page.locator('.wk-ln [data-line-name]').last();
await lastName.fill('banan');
await page.waitForSelector('.ac li');
await page.locator('.ac li').first().click();
await page.waitForTimeout(150);
ok(
  /Banana/i.test(await lastName.inputValue()),
  'BR. aggiunto un alimento cercandolo nel database: ' + (await lastName.inputValue()),
);
const lastQty = page.locator('.wk-ln [data-line-qty]').last();
ok(/ g$/.test(await lastQty.inputValue()), `BS. quantità predefinita presente: ${await lastQty.inputValue()}`);
await lastQty.fill('1 banana');
await lastQty.press('Enter');
await page.waitForTimeout(100);
ok(
  /^1 banana$/.test(await page.locator('.wk-ln [data-line-qty]').last().inputValue()),
  `BT. quantità in unità di misura: ${await page.locator('.wk-ln [data-line-qty]').last().inputValue()}`,
);
ok(
  /(^| )1 banana$/.test(await cellText(target)),
  'BT2. nella griglia compare «1 banana» (nome e unità uguali: una volta sola): ' + (await cellText(target)).slice(-30),
);
const nBefDel = await page.locator('.wk-ln').count();
await page.locator('.wk-ln [data-line-del]').last().click();
await page.waitForTimeout(100);
ok((await page.locator('.wk-ln').count()) === nBefDel - 1, 'BU. riga eliminata');
// quantità non valida
const q1 = page.locator('.wk-ln [data-line-qty]').nth(gIdx);
await q1.fill('5 zzz');
await q1.press('Enter');
await page.waitForTimeout(100);
ok(
  (await page.locator('.wk-qty.bad').count()) === 1 && /non definita/.test(await page.locator('.qty-err').innerText()),
  'BV. quantità con unità sconosciuta: errore, non si salva',
);
await page.locator('.wk-ln [data-line-qty]').nth(gIdx).press('Escape');
await page.waitForTimeout(100);
ok(
  (await page.locator('.wk-qty.bad').count()) === 0 && (await page.locator('.modal').count()) === 1,
  'BW. Esc annulla la quantità senza chiudere la finestra',
);
// testo libero
const q2 = page.locator('.wk-ln [data-line-qty]').nth(gIdx);
await q2.fill('a piacere');
await q2.press('Enter');
await page.waitForTimeout(100);
ok(/a piacere/.test(await cellText(target)), 'BW2. "a piacere" come quantità libera');
await q2.fill(qNew);
await q2.press('Enter');
await page.waitForTimeout(100);
await page.click('[data-cell-done]');
await page.waitForTimeout(150);
ok((await page.locator('.modal').count()) === 0, 'BX0. "Fine" chiude la finestra');
C = await cells();
ok(diff(others, C).filter((k) => k !== target).length === 0, 'BX. le altre celle non sono cambiate');
ok(C[target] !== before, 'BY. la cella modificata è cambiata');

// --- 4. annulla / ripeti
let guard = 0;
while ((await cellText(target)) !== before && guard++ < 25) {
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(80);
}
ok((await cellText(target)) === before, `CA. con Ctrl+Z la cella torna com'era (${guard} passi)`);
ok(
  (await page.locator('[data-week-grid]').count()) === 1,
  'CA2. il piano settimanale non è stato annullato per intero',
);
await page.keyboard.press('Control+Shift+z');
await page.waitForTimeout(150);
ok((await cellText(target)) !== before, 'CB. Ctrl+Maiusc+Z rifà la modifica');
while (guard-- > 0) {
  await page.keyboard.press('Control+Shift+z');
  await page.waitForTimeout(40);
}
C = await cells();

// --- 5. rigenerazione: solo giorno / solo pasto / tutto / solo non modificate
let base = await cells();
await page.click('[data-regen-day="4"]');
await settle();
let reg = await cells();
let dd = [...new Set(diff(base, reg).map((k) => k.split(':')[1]))];
ok(dd.length >= 1 && dd.every((d) => d === '4'), `CC. rigenerato solo Venerdì (giorni cambiati: ${dd.join(',')})`);
base = await cells();
await page.click(`[data-regen-slot="${lunchId}"]`);
await settle();
reg = await cells();
const ds = [...new Set(diff(base, reg).map((k) => k.split(':')[0]))];
ok(ds.length === 1 && ds[0] === lunchId, `CD. rigenerato solo il pranzo (righe cambiate: ${ds.length})`);
base = await cells();
await page.click('.wk-actions .menu button');
await page.locator('.menu-pop .menu-item:has-text("Tutta la settimana")').click();
await settle();
reg = await cells();
ok(diff(base, reg).length > 10, `CE. "Tutta la settimana" cambia le celle (${diff(base, reg).length})`);
ok(
  /Settimana rigenerata/.test(
    await page
      .locator('.toast')
      .innerText()
      .catch(() => ''),
  ),
  'CF. messaggio di conferma',
);
await page.click(`[data-cell="${target}"]`);
await page.waitForSelector('.modal');
const qq = page.locator('.wk-ln [data-line-qty]').nth(
  await page.$$eval('.wk-ln [data-line-qty]', (els) =>
    Math.max(
      0,
      els.findIndex((e) => /^\d+ g$/.test(e.value)),
    ),
  ),
);
await qq.fill('90');
await qq.press('Enter');
await page.waitForTimeout(100);
await page.click('[data-cell-done]');
await page.waitForTimeout(150);
const mine = await cellText(target);
const others2 = await cells();
await page.click('.wk-actions .menu button');
await page.locator('.menu-pop .menu-item:has-text("non modificate")').click();
await settle();
ok(
  (await cellText(target)) === mine && /90 g/.test(mine),
  'CG. "Solo le celle non modificate" lascia intatta la cella scritta a mano',
);
ok(diff(others2, await cells()).length > 10, 'CG2. …e rigenera le altre');

// --- 6. opzioni del protocollo (colazione)
const bfId = await rowId(/Colazione/);
await page.click(`[data-cell="${bfId}:3"]`);
await page.waitForSelector('.modal');
const opts = await page.locator('[data-cell-opt]').count();
ok(opts >= 2, `CH. la colazione offre ${opts} opzioni del protocollo`);
const cur = await cellText(`${bfId}:3`);
let changedOpt = false;
for (let i = 0; i < opts && !changedOpt; i++) {
  const b = page.locator('[data-cell-opt]').nth(i);
  if ((await b.getAttribute('class')).split(' ').includes('on')) continue;
  await b.click();
  await settle();
  changedOpt = (await cellText(`${bfId}:3`)) !== cur;
}
ok(changedOpt, "CI. scegliere un'altra opzione cambia la colazione di quel giorno");
ok((await page.locator('.modal').count()) === 1, 'CI2. la finestra resta aperta dopo il cambio');
const b2 = await cellText(`${bfId}:3`);
await page.click('[data-cell-regen]');
await settle();
await page.click('[data-cell-done]');
await page.waitForTimeout(150);
C = await cells();

// --- 7. pasti inclusi
const nMeals = await page.locator('[data-week-meal]').count();
const nOn = await page.locator('[data-week-meal]:checked').count();
ok(
  nOn === (await page.locator('[data-week-grid] tbody tr').count()),
  `CJ. interruttori dei pasti (${nOn}/${nMeals} accesi = righe della griglia)`,
);
const sw = page.locator('[data-week-meal]:checked').nth(1);
const swId = await sw.getAttribute('data-week-meal');
const keep = { ...C };
await sw.evaluate((e) => e.click());
await settle();
ok(
  (await page.locator('[data-week-grid] tbody tr').count()) === nOn - 1,
  'CK. togliendo un pasto la griglia ha una riga in meno',
);
ok(diff(keep, await cells()).length === 0, 'CK2. le altre celle non cambiano (nemmeno quelle modificate a mano)');
await page.locator(`[data-week-meal="${swId}"]`).evaluate((e) => e.click());
await settle();
ok((await page.locator('[data-week-grid] tbody tr').count()) === nOn, 'CL. rimesso: torna lo stesso numero di righe');
C = await cells();
ok(
  Object.values(C).every((v) => v.length > 3 && v !== 'vuoto'),
  'CM. nessuna cella vuota dopo la riaccensione',
);
ok(
  diff(keep, C).every((k) => k.startsWith(swId + ':')),
  'CM2. al più cambia quella riga',
);

// --- 8. persistenza: cambio vista, cartella del paziente, ricaricamento
await tab('Professionista').click();
await page.waitForSelector('.row');
await tab('Settimana').click();
await page.waitForSelector('[data-week-grid]');
ok(JSON.stringify(await cells()) === JSON.stringify(C), "CN. cambiando vista la settimana resta com'è");
await page.waitForTimeout(1200);
const stored = await page.evaluate(() => localStorage.getItem('sd.pat.v1') || '');
ok(/"week":\{"v":1/.test(stored), 'CO. il piano settimanale è salvato nella cartella del paziente');
await page.reload();
await page.waitForSelector('.pcard');
await page.click('[data-home]').catch(() => {});
await page.click('.zcard[data-patient="Rossi Mario"] .z-head');
await page.locator('.z-plan button:has-text("Apri")').last().click();
await page.waitForSelector('.row');
await tab('Settimana').click();
await page.waitForSelector('[data-week-grid]', { timeout: 5000 });
ok(
  JSON.stringify(await cells()) === JSON.stringify(C),
  "CP. dopo il ricaricamento riaprendo il piano dalla cartella la settimana c'è ancora",
);

// --- 9. piano cambiato dopo la creazione: avviso e "Ricrea"
ok((await page.locator('[data-week-stale]').count()) === 0, 'CQ. nessun avviso se il piano non è cambiato');
await tab('Professionista').click();
await page.waitForSelector('.row');
await page.getByRole('button', { name: /Nessuna variante/ }).click();
await page.locator('.menu-pop .menu-item', { hasText: 'Senza lattosio' }).click();
await page.waitForTimeout(250);
await tab('Settimana').click();
await page.waitForSelector('[data-week-grid]');
ok((await page.locator('[data-week-stale]').count()) === 1, 'CR. cambiata la variante: avviso "il piano è cambiato"');
await page.click('[data-stale-recreate]');
await settle();
ok((await page.locator('[data-week-stale]').count()) === 0, 'CS. "Ricrea dal piano attuale" toglie l\'avviso');
ok(/senza lattosio/i.test(await gridText()), 'CT. i nomi seguono la variante (senza lattosio)');

// --- 10. PDF: una pagina, orizzontale, senza note, nome file
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-week-pdf]')]);
ok(
  dl.suggestedFilename() === 'DIETA SETTIMANALE - ROSSI MARIO - 2026 11.pdf',
  `CU. nome file: ${dl.suggestedFilename()}`,
);
const f = path.join(out, 'settimana.pdf');
await dl.saveAs(f);
const info = execFileSync('pdfinfo', [f], { encoding: 'utf8' });
const sz = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info);
ok(/Pages:\s+1\b/.test(info), 'CV. il PDF è di una sola pagina');
ok(sz && +sz[1] > +sz[2], `CW. pagina orizzontale (${sz && sz[1]} × ${sz && sz[2]})`);
const txt = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
ok(
  /Piano settimanale/.test(txt) && /Rossi Mario/.test(txt) && /Lunedì/.test(txt) && /Domenica/.test(txt),
  'CX. intestazione, paziente e giorni nel PDF',
);
ok(
  !/kcal|calori/i.test(txt) && !/Pesi a crudo/.test(txt) && !/\bNote\b/.test(txt),
  'CY. nessuna caloria, nota o riga sui pesi (spenta)',
);
const wk = await gridText();
const sample = wk
  .split('\n')
  .map((x) => x.trim())
  .filter((x) => /^[A-Z][a-zà-ù' ]+ \d+ g$/.test(x))
  .slice(0, 12);
const raw = execFileSync('pdftotext', ['-raw', f, '-'], { encoding: 'utf8' }).replace(/\s+/g, '').toLowerCase();
ok(
  sample.length >= 6 && sample.every((s) => raw.includes(s.replace(/\s+/g, '').toLowerCase())),
  `CZ. gli alimenti della griglia sono nel PDF (${sample.length} controllati)`,
);
await page.locator('[data-week-legend]').evaluate((e) => e.click());
const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-topbar-pdf]')]);
await d2.saveAs(path.join(out, 'settimana2.pdf'));
const t2 = execFileSync('pdftotext', ['-layout', path.join(out, 'settimana2.pdf'), '-'], { encoding: 'utf8' });
ok(
  /Pesi a crudo/.test(t2) &&
    /Pages:\s+1\b/.test(execFileSync('pdfinfo', [path.join(out, 'settimana2.pdf')], { encoding: 'utf8' })),
  "DA. con l'interruttore acceso compare la riga sui pesi a crudo (sempre 1 pagina)",
);
await page.screenshot({ path: path.join(out, 'week-view.png') });

// --- 11. il PDF del piano giornaliero non cambia
await tab('Paziente').click();
const [d3] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
await d3.saveAs(path.join(out, 'giorno.pdf'));
const gt = execFileSync('pdftotext', ['-layout', path.join(out, 'giorno.pdf'), '-'], { encoding: 'utf8' });
ok(!/Lunedì/.test(gt) && /Colazione/.test(gt), 'DB. il PDF del piano giornaliero resta quello di prima');

// --- 12. elimina il piano settimanale (annullabile)
await tab('Settimana').click();
await page.click('.wk-actions .menu button');
await page.locator('.menu-pop .menu-item:has-text("Elimina")').click();
await page.waitForTimeout(250);
ok(
  (await page.locator('[data-week-create]').count()) === 1 && (await page.locator('[data-week-grid]').count()) === 0,
  'DC. eliminato: torna il pulsante "Crea piano settimanale"',
);
await page.keyboard.press('Control+z');
await page.waitForTimeout(250);
ok((await page.locator('[data-week-grid]').count()) === 1, 'DC2. Ctrl+Z ripristina il piano settimanale');
// --- 13. protocollo senza pasti (FODMAP 2): nessuna generazione, solo la spiegazione
await page.click('[data-home]');
await page.fill('[data-visit-name]', 'Verdi Anna');
await page.locator('[data-proto="fodmap-2"] button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.docmeta');
await page.click('[data-week-open]');
await page.waitForTimeout(500);
ok(
  (await page.locator('.wk-empty-warn').count()) === 1 &&
    (await page.locator('[data-week-create]').count()) === 0 &&
    (await page.locator('[data-week-grid]').count()) === 0,
  'DE. FODMAP 2 non ha pasti: la vista lo spiega e non offre la creazione',
);
ok(
  await page.locator('[data-topbar-pdf]').isDisabled(),
  "DF. il PDF settimanale è disattivato finché non c'è un piano settimanale",
);
ok(h.errors.length === 0, 'DD. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.settimana: ' + (h.fails() ? h.fails() + ' FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
