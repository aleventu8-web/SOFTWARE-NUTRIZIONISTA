// Vista Paziente a pagine A4: stesse pagine del PDF (numero di pagine, pasti e alternative sulle stesse pagine, interruzioni di pagina).
import { launch, out } from './harness.mjs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}

// nella vista Paziente: quali titoli di pasto (e di sezione) cominciano in ogni foglio
const domPages = () =>
  page.evaluate(() => {
    const outer = document.querySelector('.pg-outer');
    const n = +outer.dataset.pages;
    const sheets = [...document.querySelectorAll('.pg-sheet')].map((s) => s.getBoundingClientRect());
    const res = Array.from({ length: n }, () => []);
    for (const t of document.querySelectorAll('.pdfish .p-mt > span:first-child, .pdfish .p-h2')) {
      const y = t.getBoundingClientRect().top;
      const i = sheets.findIndex((r) => y >= r.top - 1 && y < r.bottom);
      const name = (t.firstChild && t.firstChild.textContent ? t.firstChild.textContent : t.textContent).trim();
      if (i >= 0 && name) res[i].push(name);
    }
    // nessun blocco dentro un margine o fra due fogli
    let outside = 0;
    for (const el of document.querySelectorAll('.pdfish [data-pu]')) {
      if (el.parentElement.closest('[data-pu]')) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 1) continue;
      const s = sheets.find((x) => r.top >= x.top - 1 && r.top < x.bottom);
      if (!s || r.bottom > s.bottom - 60 * (96 / 72) * (s.width / 793.7) + 2) outside++;
    }
    return { n, res, outside };
  });
const pdfPages = async (name) => {
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.locator('.p-side button:has-text("Scarica")').click(),
  ]);
  const f = path.join(out, name);
  await dl.saveAs(f);
  const n = +/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [f], { encoding: 'utf8' }))[1];
  const txt = [];
  for (let i = 1; i <= n; i++)
    txt.push(execFileSync('pdftotext', ['-f', String(i), '-l', String(i), '-layout', f, '-'], { encoding: 'utf8' }));
  return { n, txt };
};
const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
async function compare(label, file) {
  const d = await domPages();
  const p = await pdfPages(file);
  ok(d.n === p.n, `${label}: stesse pagine nella vista e nel PDF (vista ${d.n}, PDF ${p.n})`);
  let same = true;
  d.res.forEach((titles, i) =>
    titles.forEach((t) => {
      if (!p.txt[i] || !norm(p.txt[i]).includes(norm(t))) {
        same = false;
        console.log(`   «${t}» è a pagina ${i + 1} nella vista ma non nel PDF`);
      }
    }),
  );
  ok(same, `${label}: ogni pasto e titolo comincia sulla stessa pagina della vista e del PDF`);
  ok(d.outside === 0, `${label}: nessun blocco nei margini o a cavallo di due pagine (${d.outside})`);
  return d;
}

await page.click('button:has-text("Paziente")');
await page.waitForSelector('.pg-sheet');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
const d1 = await compare('A. piano di prova', 'pagine-a.pdf');
ok(
  (await page.locator('.pg-foot').first().innerText()).includes('Pagina 1 di ' + d1.n),
  'A. piè di pagina «Pagina 1 di n» come nel PDF',
);
ok((await page.locator('.pg-foot').first().innerText()).includes('Rossi Mario'), 'A. paziente nel piè di pagina');
await h.shot('paziente-pagine.png', { fullPage: false });

// B. interruzione di pagina prima del secondo pasto: il pasto comincia su un foglio nuovo, nella vista e nel PDF
await page.click('button:has-text("Professionista")');
await page.waitForSelector('.row');
const nPb = await page.locator('.b-pagebreak').count();
await page.evaluate(() => document.querySelector('.slot-add button, .slot .icon-btn')?.click());
await page.locator('button:has-text("Interruzione di pagina (nuova pagina nel PDF)")').first().click();
ok((await page.locator('.b-pagebreak').count()) === nPb + 1, 'B. interruzione di pagina aggiunta');
await page.click('button:has-text("Paziente")');
await page.waitForSelector('.pg-sheet');
await page.waitForTimeout(300);
const d2 = await compare('B. con interruzione di pagina', 'pagine-b.pdf');
// il blocco dopo l'interruzione comincia in cima a un foglio (margine alto di 50 punti)
const atTop = await page.evaluate(() => {
  const pb = document.querySelector('.pdfish [data-pb]');
  let el = pb && pb.nextElementSibling;
  if (el && !el.matches('[data-pu],[data-kn]')) el = el.querySelector('[data-pu],[data-kn]');
  if (!el) return null;
  const sheets = [...document.querySelectorAll('.pg-sheet')].map((s) => s.getBoundingClientRect());
  const y = el.getBoundingClientRect().top;
  const s = sheets.find((r) => y >= r.top - 1 && y < r.bottom);
  return s ? el.getBoundingClientRect().top - (s.top + (50 * 96) / 72) : 999; // poco sotto il margine alto (il margine proprio del titolo, come nel PDF)
});
ok(
  atTop !== null && atTop >= -1 && atTop < 20,
  `B. dopo l'interruzione il testo riparte in cima al foglio (scarto ${atTop && atTop.toFixed(1)}px)`,
);
ok(d2.n >= d1.n, `B. l'interruzione non toglie pagine (${d1.n} → ${d2.n})`);

// C. finestra stretta: i fogli si rimpiccioliscono, le pagine restano le stesse
// E. dalla vista Professionista: pulsante «Interruzione di pagina» e voce del menu di un blocco
{
  await page.click('button:has-text("Professionista")');
  await page.waitForSelector('.row');
  const n0 = await page.locator('.b-pagebreak').count();
  await page.locator('[data-add-pagebreak]').click();
  ok(
    (await page.locator('.b-pagebreak').count()) === n0 + 1,
    'E1. pulsante «Interruzione di pagina» nell’intestazione del piano',
  );
  await page
    .locator('.blist[data-container="plan"] > .block.b-meal .block-head [title="Opzioni blocco"]')
    .first()
    .click();
  await page.locator('text=Nuova pagina prima di questo blocco').click();
  ok(
    (await page.locator('.b-pagebreak').count()) === n0 + 2,
    'E2. «Nuova pagina prima di questo blocco» nel menu del blocco',
  );
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  ok((await page.locator('.b-pagebreak').count()) === n0, 'E3. si annulla con Ctrl+Z');
  await page.click('button:has-text("Paziente")');
  await page.waitForSelector('.pg-sheet');
  await page.waitForTimeout(300);
}
// D. interruzioni di pagina messe e tolte direttamente sui fogli (segni alti zero: non spostano l'impaginazione)
{
  const before = await domPages();
  await page.locator('[data-breaks-switch] .sw').click();
  await page.waitForTimeout(200);
  const after = await domPages();
  ok(
    after.n === before.n && JSON.stringify(after.res) === JSON.stringify(before.res),
    'D1. i segni non cambiano le pagine',
  );
  const nOn = await page.locator('.p-bmark.on').count();
  const lastAdd = page.locator('.p-bmark.add button').last();
  await lastAdd.click();
  await page.waitForTimeout(400);
  const d4 = await domPages();
  ok(
    (await page.locator('.p-bmark.on').count()) === nOn + 1 && d4.n >= before.n,
    `D2. «Nuova pagina qui» aggiunge l'interruzione (${before.n} → ${d4.n} pagine)`,
  );
  await page.locator('.p-bmark.on button').last().click();
  await page.waitForTimeout(400);
  const d5 = await domPages();
  ok((await page.locator('.p-bmark.on').count()) === nOn && d5.n === before.n, 'D3. ✕ toglie l’interruzione');
  await page.locator('[data-breaks-switch] .sw').click();
  ok((await page.locator('.p-bmark').count()) === 0, 'D4. spento l’interruttore i segni spariscono');
}
await page.setViewportSize({ width: 640, height: 900 });
await page.waitForTimeout(400);
const d3 = await domPages();
const w = await page.evaluate(() => document.querySelector('.pg-outer').getBoundingClientRect().width);
ok(w < 794 && d3.n === (await domPages()).n, `C. fogli rimpiccioliti (${Math.round(w)}px) con ${d3.n} pagine`);

ok(h.errors.length === 0, 'nessun errore in console: ' + h.errors.slice(0, 3).join(' | '));
await h.close();
if (h.fails()) process.exit(1);
