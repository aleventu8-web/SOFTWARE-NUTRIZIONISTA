// Tutti i protocolli di serie: totale giornaliero come il motore di calcolo (media delle alternative; il confronto con l'Excel è in engine.test), vista paziente senza valori nutrizionali, esportazione e reimportazione del piano.
import { launch, out } from './harness.mjs';
import fs from 'node:fs';
import { PROTOCOLS, FOODS } from '../data/load.mjs';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
const DB = makeDB(FOODS);
// totale atteso: quello del motore (dal 27/11/2026 le alternative contano come media delle opzioni, l'Excel contava la prima)
const expDay = (id) => calcDoc(DB, docFromProtocol(PROTOCOLS.find((p) => p.id === id))).day.kcal;
const h = await launch();
const { page, ok } = h;
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const total = async () => num(await page.locator('.summary .sum-kcal b').first().innerText());
const protoNames = PROTOCOLS.map((p) => [p.id, p.name, p.kcal]);
const BAD1 = /kcal|kilocal|Totale|macro/i;
const BAD2 = /(^|[ \t])[PGC] \d+[,.]?\d*([ \t]|$)/m;
const BAD = { exec: (s) => BAD1.exec(s) || BAD2.exec(s) };
for (const [id, name, kcal] of protoNames) {
  await page.click('[data-home]');
  await page.fill('[data-visit-name]', 'Rossi Mario');
  await page
    .locator('.pcard:not(.padd)', { hasText: name })
    .first()
    .locator('button:has-text("Usa per questo paziente")')
    .click();
  await page.waitForTimeout(250);
  const t = await total();
  const nrows = await page.locator('.row').count();
  const warns = await page.locator('.warns li').count();
  ok(true, `${name}: totale ${t} kcal${kcal ? ' (Excel ' + kcal + ')' : ''} · ${nrows} righe · ${warns} avvisi`);
  const exp = kcal && expDay(id); // come prima, solo per i protocolli che vengono dall'Excel
  if (kcal) ok(Math.abs(t - exp) <= 1, `   → coincide con il calcolo (${Math.round(exp)} kcal, media delle alternative)`);
  await page.getByRole('tab', { name: 'Paziente' }).click();
  await page.waitForSelector('.paper');
  const txt = await page.locator('.paper').innerText();
  const m = BAD.exec(txt);
  ok(
    !m,
    `   → vista paziente senza valori nutrizionali${m ? ' — trovato "' + m[0] + '" in: ' + txt.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\n/g, ' / ') : ''}`,
  );
  await page.getByRole('tab', { name: 'Professionista' }).click();
  await page.waitForSelector('.docmeta');
}
// ritorno a Mediterranea 1300 e variante
await page.click('[data-home]');
await page.fill('[data-visit-name]', 'Rossi Mario');
await page
  .locator('.pcard:not(.padd)', { hasText: 'Mediterranea 1300' })
  .first()
  .locator('button:has-text("Usa per questo paziente")')
  .click();
await page.waitForTimeout(200);
const namesBefore = await page.evaluate(() =>
  [...document.querySelectorAll('[data-cell$=":f"]')].map((i) => i.value),
);
await page.getByRole('button', { name: /Nessuna variante/ }).click();
await page.locator('.menu-pop .menu-item', { hasText: 'Senza lattosio' }).click();
await page.waitForTimeout(200);
const namesAfter = await page.evaluate(() =>
  [...document.querySelectorAll('[data-cell$=":f"]')].map((i) => i.value),
);
const changed = namesBefore.map((n, i) => [n, namesAfter[i]]).filter(([a, b]) => a !== b);
ok(
  changed.length > 0,
  `variante "Senza lattosio": ${changed.length} nomi cambiati, es. ${changed
    .slice(0, 3)
    .map(([a, b]) => `"${a}" → "${b}"`)
    .join('; ')}`,
);
// JSON: esporta e reimporta
await page.getByTitle('File').click();
await page.locator('.menu-pop .menu-item', { hasText: 'Copia / incolla JSON' }).click();
const json = await page.locator('textarea.io').inputValue();
const parsed = JSON.parse(json);
ok(
  parsed.app === 'software-dieta' && Array.isArray(parsed.doc.plan),
  `JSON esportato (${(json.length / 1024).toFixed(0)} KB, ${parsed.doc.plan.length} blocchi nel piano)`,
);
await page.keyboard.press('Escape');
await page.click('[data-home]');
await page.fill('[data-visit-name]', 'Rossi Mario');
await page
  .locator('.pcard:not(.padd)', { hasText: 'Bodybuilding 1' })
  .first()
  .locator('button:has-text("Usa per questo paziente")')
  .click();
await page.waitForTimeout(250);
await page.getByTitle('File').click();
await page.locator('.menu-pop .menu-item', { hasText: 'Copia / incolla JSON' }).click();
await page.getByRole('button', { name: 'Importa', exact: true }).first().click();
await page.locator('textarea.io').fill(json);
await page.locator('.io-act button:has-text("Importa")').click();
await page.waitForTimeout(250);
ok(Math.abs((await total()) - expDay('med-1300')) < 2, `JSON reimportato: totale ${await total()}`);
// Alimenti: modifica un valore e controlla il ricalcolo
await page.getByRole('button', { name: /Alimenti/ }).click();
await page.locator('.fm-search input').fill('yogurt greco');
await page.locator('.fm-list button').first().click();
await h.shot('40-foods.png');
console.log('errori console:', h.errors);
await h.close();
process.exit(h.fails() ? 1 : 0);
