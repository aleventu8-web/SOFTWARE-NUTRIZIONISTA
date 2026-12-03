// Porzioni a occhio nell'app: scelta nel riepilogo, colonna «a occhio» nell'editor, vista Paziente e PDF con legenda,
// misura scelta a mano in «Alimenti», piano settimanale a occhio in una pagina.
import { launch, out } from './harness.mjs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}

// A. di default solo grammi: nessuna colonna «a occhio»
ok((await page.locator('.rows.eye-on').count()) === 0, 'A. di default il piano è in grammi');
ok(await page.locator('[data-portions]').isVisible(), 'A2. nel riepilogo c’è «Porzioni per il paziente»');

// B. «Solo a occhio» dal riepilogo: nell'editor compare la porzione accanto alla quantità
await page.click('[data-portions-mode="eye"]');
await page.waitForSelector('.rows.eye-on');
const hints = await page.locator('[data-eye-hint]').allInnerTexts();
console.log('   esempi:', hints.slice(0, 6).join(' | '));
ok(
  hints.length > 5 && hints.some((x) => /cucchia|pugno|palm|fett|frutt/.test(x)),
  'B. nell’editor si vede la porzione a occhio delle righe in grammi',
);
ok(/a occhio/i.test(await page.locator('.rows-head .c-g').first().innerText()), 'B2. la colonna si chiama «a occhio»');

// C. vista Paziente: porzioni al posto dei grammi e legenda in fondo
await page.click('button:has-text("Paziente")');
await page.waitForSelector('.paper');
const paper = await page.locator('.paper').innerText();
ok(
  /Come misurare le porzioni a occhio/.test(paper) && /Cucchiaio: da tavola, raso/.test(paper),
  'C. la vista Paziente spiega le misure usate',
);
ok(/1 frutto medio|cucchiai|palm/.test(paper), 'C2. le quantità sono a occhio');
ok(
  (await page.locator('.p-side [data-portions-mode="eye"][aria-checked="true"]').count()) === 1,
  'C3. la stessa scelta è nel pannello di esportazione',
);
ok(
  (await page.locator('.p-side label.switch:has-text("grammi accanto")').count()) === 0,
  'C4. con «Solo a occhio» niente grammi accanto alle misure',
);

// D. PDF
const pdf = async (name) => {
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.locator('.p-side button:has-text("Scarica")').first().click(),
  ]);
  const f = path.join(out, name);
  await dl.saveAs(f);
  return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
};
let txt = await pdf('porzioni-occhio.pdf');
ok(
  /Come misurare le porzioni a occhio/.test(txt) && /Pugno|Palmo|Cucchiaio/.test(txt),
  'D. il PDF ha porzioni a occhio e legenda',
);

// E. «Grammi e a occhio»
await page.click('.p-side [data-portions-mode="both"]');
ok(/\d+ g ≈ \S/.test(await page.locator('.paper').innerText()), 'E. con «Grammi e a occhio»: «80 g ≈ 1 pugno»');
txt = await pdf('porzioni-entrambi.pdf');
ok(/\d+ g ≈ \S/.test(txt), 'E2. anche nel PDF');

// F. torno a «Grammi»: niente legenda
await page.click('.p-side [data-portions-mode="g"]');
ok(!/Come misurare/.test(await page.locator('.paper').innerText()), 'F. con «Grammi» niente porzioni a occhio');

// G. misura scelta a mano in «Alimenti»
await page.click('.p-side [data-portions-mode="eye"]');
await page.click('button:has-text("Professionista")');
await page.click('button:has-text("Alimenti")');
await page.fill('.fm-search input', 'Olio EVO');
await page.locator('.fm-list button').first().click();
ok(
  /Automatica: cucchiaio 10 g/.test(await page.locator('[data-fm-eye]').innerText()),
  'G. l’olio ha la misura automatica (cucchiaio da 10 g)',
);
await page.click('[data-fm-eye-custom]');
await page.fill('[data-fm-eye-name]', 'tappo');
await page.fill('[data-fm-eye-grams]', '5');
await page.locator('[data-fm-eye-name]').press('Tab');
await page.keyboard.press('Escape');
await page.waitForSelector('.fm-search', { state: 'detached' });
await page.click('button:has-text("Paziente")');
const p2 = await page.locator('.paper').innerText();
ok(
  /\btappi\b/.test(p2) && !/Olio EVO\s+\d+ cucchiai/.test(p2),
  'G2. la misura scelta a mano compare per il paziente («2 tappi» di olio)',
);

// H. piano settimanale a occhio, in una pagina
await page.click('button:has-text("Professionista")');
await page.click('[data-week-open]');
await page.waitForSelector('[data-week-grid]', { timeout: 20000 });
await page.waitForFunction(() => !document.querySelector('.wk-wrap.busy'));
const grid = await page.locator('[data-week-grid]').innerText();
ok(/cucchiai|pugno|palm|frutto/.test(grid), 'H. la griglia settimanale mostra le porzioni a occhio');
const [dw] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-week-pdf]')]);
const fw = path.join(out, 'settimana-occhio.pdf');
await dw.saveAs(fw);
ok(
  /Pages:\s+1\b/.test(execFileSync('pdfinfo', [fw], { encoding: 'utf8' })),
  'H2. il PDF settimanale resta di una pagina',
);
ok(/A occhio:/.test(execFileSync('pdftotext', [fw, '-'], { encoding: 'utf8' })), 'H3. con la spiegazione delle misure');

ok(h.errors.length === 0, 'Z. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.porzioni-occhio: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
