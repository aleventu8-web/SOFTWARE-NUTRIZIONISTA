// «Rendi simili»: avvicina le calorie delle altre opzioni a quelle della prima (anche su un singolo pasto); la prima opzione non cambia; annulla.
import { launch } from './harness.mjs';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
// per ogni blocco di alternative: calorie e proteine minime e massime tra le opzioni (lette dai valori di ogni opzione)
const spreads = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.block.b-alts')]
      .map((b) => {
        const v = [...b.querySelectorAll('[data-option] .option-head .chips')]
          .map((c) => {
            const k = parseFloat((c.querySelector('b') || {}).textContent || 'NaN');
            const m = /P\s*([\d,]+)/.exec(c.textContent);
            return { k, p: m ? parseFloat(m[1].replace(',', '.')) : NaN };
          })
          .filter((x) => x.k >= 0 && x.p >= 0);
        if (v.length < 2) return null;
        const ks = v.map((x) => x.k),
          ps = v.map((x) => x.p);
        return { k0: Math.min(...ks), k1: Math.max(...ks), p0: Math.min(...ps), p1: Math.max(...ps) };
      })
      .filter(Boolean),
  );
const rel = (x) => ({
  k: (x.k1 - x.k0) / Math.max(1, (x.k0 + x.k1) / 2),
  p: (x.p1 - x.p0) / Math.max(1, (x.p0 + x.p1) / 2),
});
// calorie della prima opzione di ogni blocco di alternative (il riferimento di «Rendi simili»)
const firstOpts = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.block.b-alts')].map((b) => {
      const e = b.querySelector('[data-option] .option-head .chips b');
      return e ? e.textContent : null;
    }),
  );
const sum = (a, f) => a.reduce((s, x) => s + f(rel(x)), 0);
const total = async () =>
  parseFloat((await page.locator('.summary .sum-kcal b').first().innerText()).replace(/\./g, '').replace(',', '.'));
const before = await spreads();
const f0 = await firstOpts();
ok(
  before.length >= 1 && before.some((x) => rel(x).k > 0.1),
  `CU. ci sono alternative con valori diversi (${JSON.stringify(before.map((x) => `${x.k0}-${x.k1}`))})`,
);
await page.click('[data-similar]');
await page.waitForTimeout(400);
ok(
  /più simili in 1 pasto/.test(
    await page
      .locator('.toast')
      .innerText()
      .catch(() => ''),
  ),
  'CU2. il messaggio dice che ha cambiato 1 pasto',
);
const after = await spreads();
const f1 = await firstOpts();
const t1 = await total();
console.log(
  '   prima',
  JSON.stringify(before),
  '\n   dopo ',
  JSON.stringify(after),
  '\n   prima opzione',
  JSON.stringify(f0),
  '→',
  JSON.stringify(f1),
  '· totale',
  t1,
);
ok(sum(after, (r) => r.k) < sum(before, (r) => r.k) * 0.8, 'CV. le calorie tra le alternative sono più vicine');
ok(
  after.every((x) => rel(x).k < 0.08),
  "CW. scarto calorico tra le opzioni sotto l'8%",
);
ok(
  f0.length > 0 && JSON.stringify(f1) === JSON.stringify(f0),
  'CX. la prima opzione di ogni pasto non cambia (è il riferimento)',
);
await page.click('button[title^="Annulla"]');
await page.waitForTimeout(300);
ok(JSON.stringify(await spreads()) === JSON.stringify(before), 'CY. Ctrl+Z annulla');
await page.locator('[data-similar-block]').first().click();
await page.waitForTimeout(300);
const one = await spreads();
ok(rel(one[0]).k < rel(before[0]).k, 'CZ. "Rendi simili" sul singolo pasto');
ok(h.errors.length === 0, 'DA. nessun errore in console');
h.errors.length && console.log(h.errors);
console.log('ui.alternative-simili: ' + (h.fails() ? 'FAIL' : 'tutto ok'));
await h.close();
process.exit(h.fails() ? 1 : 0);
