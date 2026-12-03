// Libreria note: note precompilate e del protocollo, modifica, presenza nel PDF, ripristino, note proprie.
import { launch, out } from './harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
await page.click('[data-notes-lib]');
ok(
  (await page.locator('.np-row').count()) === 7 && (await page.locator('[data-note="proto-notes"]').count()) === 1,
  'CF. 6 note precompilate + note del protocollo',
);
for (const id of ['np-passi', 'np-idrata', 'np-gramm', 'np-varieta', 'np-reflusso', 'np-fuori'])
  await page.locator(`[data-note="${id}"] [data-note-add]`).click();
// altro: nota nuova salvata in elenco
await page.fill('[data-note-other] input', 'Alcol');
await page.fill('[data-note-other] textarea', 'Limita gli alcolici a occasioni sporadiche.');
await page.click('[data-note-new]');
ok((await page.locator('.np-row').count()) === 8, 'CG. "Altro" aggiunge la nota anche all\'elenco');
await page.click('.modal button:has-text("Fatto")');
const sec = page.locator('#sec-notes');
ok((await sec.locator('input[type=checkbox]').count()) === 0, 'CH. niente interruttore "incluse nel PDF"');
const txt = await sec.evaluate((e) => [...e.querySelectorAll('textarea')].map((t) => t.value).join('\n'));
ok(
  /10\.000 al giorno/.test(txt) &&
    /Evita di indossare|Evitare di indossare/.test(txt) &&
    /sacietà|sazietà/.test(txt) &&
    /salse pesanti/.test(txt) &&
    /alcolici a occasioni/.test(txt),
  'CI. i testi sono nelle note, modificabili',
);
// modifica libera di una nota
const ta = sec.locator('textarea', { hasText: 'Obiettivo passi' }).first();
await ta.fill('Obiettivo passi: 8.000 al giorno');
await ta.blur();
ok(
  /8\.000/.test(await sec.evaluate((e) => [...e.querySelectorAll('textarea')].map((t) => t.value).join('\n'))),
  'CJ. la nota si modifica',
);
// PDF
await page.click('.view-sw [role=tab]:has-text("Paziente")');
await page.waitForSelector('.p-side');
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.locator('.p-side button:has-text("Scarica il PDF")').click(),
]);
const f = path.join(out, 'note.pdf');
await dl.saveAs(f);
const t = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
ok(
  /Obiettivo passi: 8\.000/.test(t) &&
    /reflusso gastroesofageo/i.test(t) &&
    /Quando esci a mangiare/.test(t) &&
    /Limita gli alcolici/.test(t),
  'CK. le note compaiono nel PDF',
);
// persistenza della nota creata
await page.reload();
await page.waitForSelector('.pcard');
await page.fill('[data-visit-name]', 'Neri Gino');
await page.locator('.pcard:not(.padd)').first().locator('button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
await page.click('[data-notes-lib]');
ok(
  (await page.locator('.np-row:has-text("Alcol")').count()) === 1,
  'CL. la nota creata resta in elenco dopo il ricaricamento',
);
await page.locator('.np-row:has-text("Alcol") button[title="Elimina dall\'elenco"]').click();
ok(
  (await page.locator('.np-row').count()) === 6 + (await page.locator('[data-note="proto-notes"]').count()),
  "CM. si può eliminare dall'elenco",
);
// notte di default vuote, modifica di una nota dell'elenco, nota sotto "Verdure"
await page.waitForTimeout(800);
ok(
  (await page.evaluate(() => JSON.parse(window.__kv.getItem('sd.doc.v1')).notes.blocks.length)) === 0,
  'CO. un nuovo piano parte senza note',
);
await page.locator('[data-note="np-passi"] [data-note-edit]').click();
await page.fill('[data-note-text]', 'Obiettivo passi: 12.000 al giorno');
await page.click('[data-note-save]');
ok(
  await page
    .locator('[data-note="np-passi"]')
    .innerText()
    .then((t) => /modificata/.test(t) && /12\.000/.test(t)),
  "CP. la nota dell'elenco si modifica",
);
await page.locator('[data-note="np-passi"] [data-note-add]').click();
await page.click('.modal button:has-text("Fatto")');
ok(
  /12\.000/.test(
    await page
      .locator('#sec-notes')
      .evaluate((e) => [...e.querySelectorAll('textarea')].map((x) => x.value).join('\n')),
  ),
  'CQ. inserita la versione modificata',
);
await page.reload();
await page.waitForSelector('.pcard');
await page.fill('[data-visit-name]', 'Neri Gino');
await page.locator('.pcard:not(.padd)').first().locator('button:has-text("Usa per questo paziente")').click();
await page.waitForSelector('.row');
await page.click('[data-notes-lib]');
ok(
  await page
    .locator('[data-note="np-passi"]')
    .innerText()
    .then((t) => /modificata/.test(t)),
  'CR. la modifica resta dopo il ricaricamento',
);
await page.locator('[data-note="np-passi"] [data-note-edit]').click();
await page.click('.np-edit button:has-text("Ripristina originale")');
ok(
  await page
    .locator('[data-note="np-passi"]')
    .innerText()
    .then((t) => !/modificata/.test(t) && /10\.000/.test(t)),
  "CS. ripristino dell'originale",
);
await page.click('.modal button:has-text("Fatto")');
ok(
  (await page
    .locator('.b-foods .note-in textarea')
    .evaluateAll((a) => a.some((x) => /^Quantità libera, indicativamente 200 g \(NON sono verdure/.test(x.value)))) &&
    (await page.locator('.b-foods input[value="Verdure"]').count()) > 0,
  'CT. titolo "Verdure" + nota in corsivo sotto',
);
// CZ. le note finali si scrivono come la parte generale: riquadro che si chiude, titoli, testi, nuova pagina
{
  const N = page.locator('#sec-notes');
  if ((await N.locator('.gp-b').count()) === 0) await N.locator('.gp-h').click();
  for (const k of ['h2', 'h3', 'p', 'ul', 'note', 'table', 'pagebreak'])
    ok(
      (await N.locator(`[data-gen-add=${k}]`).count()) === 1,
      `CZ. note: si aggiunge «${k}» come nella parte generale`,
    );
  ok((await N.locator('[data-gen-lib]').count()) === 0, 'CZ. note: niente «Da un altro protocollo»');
  await N.locator('.gp-h').click();
  ok(
    (await N.locator('.gp-b').count()) === 0 && (await N.locator('[data-notes-lib]').count()) === 1,
    'CZ. note: il riquadro si chiude e «Note precompilate» resta visibile',
  );
}
ok(h.errors.length === 0, 'CN. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.note: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
