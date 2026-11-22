import { launch } from './harness.mjs';
const h = await launch();
const { page } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 2000 });
} catch {}
await page.getByRole('tab', { name: 'Paziente' }).click();
await page.waitForTimeout(400);
const html = await page.evaluate(() => {
  const el = document.querySelector('.patient-doc, .paper, .pdoc') || document.querySelector('main');
  return { sel: el ? el.className : null, text: el ? el.innerText : '' };
});
const t = html.text;
console.log('contenitore:', html.sel, '· caratteri:', t.length);
const hits = [];
for (const re of [
  /kcal/gi,
  /\bkj\b/gi,
  /\b[PGC]\s?\d+[.,]?\d*\b/g,
  /\d+\s?kcal/gi,
  /calori/gi,
  /macro/gi,
  /grassi|lipidi/gi,
]) {
  const m = t.match(re);
  hits.push(re + ' -> ' + (m ? m.length + ' (' + [...new Set(m)].slice(0, 5).join(', ') + ')' : '0'));
}
console.log(hits.join('\n'));
const idx = [...t.matchAll(/proteine|carboidrati/gi)]
  .slice(0, 4)
  .map((m) => t.slice(Math.max(0, m.index - 30), m.index + 60).replace(/\s+/g, ' '));
console.log('contesto "proteine/carboidrati":', idx.join(' // '));
// anche tutto il documento in vista paziente (topbar esclusa non necessario): cerca kcal in tutta la pagina
const full = await page.evaluate(() => document.body.innerText);
console.log(
  'kcal in tutta la pagina (topbar inclusa):',
  (full.match(/kcal/gi) || []).length,
  '| nel .summary visibile:',
  await page.locator('.summary').count(),
);
await h.close();
