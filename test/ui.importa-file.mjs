// Importa da Word o Excel: una dieta (.docx) diventa un piano con pasti, opzioni, scelta «oppure» e testi; righe non riconosciute
// da collegare; una scheda (.xlsx a due fogli) diventa una scheda con sedute, serie×ripetizioni, recuperi e note, e gli esercizi
// che mancano entrano nella libreria. File di prova in test/fixtures/ (persone inventate).
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './harness.mjs';
import { root } from './paths.mjs';

const FX = (f) => path.join(root, 'test', 'fixtures', f);

// ---------- dieta (app dieta compilata, come negli altri test ui.*)
const h = await launch({ width: 1440, height: 1000 });
const { page, ok } = h;
await page.click('[data-home]');
ok(await page.locator('[data-import-diet]').isDisabled(), 'A. «Importa da Word o Excel» chiede prima il paziente');
await page.fill('[data-visit-name]', 'Verdi Anna');
await page.click('[data-import-diet]');
await page.setInputFiles('[data-import-file]', FX('dieta-righe.pdf'));
await page.waitForSelector('[data-import-review]');
const counts = await page.locator('[data-import-counts]').innerText();
ok(
  /5 pasti · 17 alimenti: 17 riconosciuti/.test(counts),
  `B. dal PDF: 5 pasti e 17 alimenti riconosciuti («${counts}»)`,
);
ok(
  (await page.locator('.imp-opt h4').allInnerTexts()).join('|').includes('Opzione B'),
  'B2. «oppure» separa due opzioni della colazione',
);
ok((await page.locator('.imp-items.choice').count()) === 1, 'B3. «Pasta 80 g oppure riso 70 g» è una scelta');
await page.click('[data-import-create]');
await page.waitForSelector('.row');
const toast = await page
  .locator('.toast')
  .first()
  .innerText()
  .catch(() => '');
await page.waitForFunction(() => {
  const d = JSON.parse(localStorage.getItem('sd.doc.v1') || 'null');
  return d && d.patient && d.patient.name === 'Verdi Anna';
});
const st = await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('sd.doc.v1'));
  const meals = d.plan.map((b) => `${b.type}:${b.title}`);
  const rows = [];
  const walk = (b) => {
    (b.rows || []).forEach((r) => rows.push(r));
    (b.children || []).forEach(walk);
    (b.options || []).forEach((o) => o.children.forEach(walk));
  };
  d.plan.forEach(walk);
  return {
    meals,
    rows,
    gen: d.general.length,
    notes: d.notes.blocks.length,
    patient: d.patient.name,
    exch: d.plan.some((b) => (b.children || []).some((c) => c.type === 'exchange' && c.rule === 'free')),
  };
});
ok(st.patient === 'Verdi Anna', 'C. il piano è di «Verdi Anna»');
ok(
  st.meals[0] === 'alts:Colazione' && st.meals.includes('meal:Pranzo') && st.meals.length === 5,
  `C2. pasti: ${st.meals.join(', ')}`,
);
ok(st.rows.length === 17 && st.rows.every((r) => r.foodId), 'C3. 17 righe tutte collegate a un alimento');
ok(st.exch, 'C4. la scelta del pranzo è un gruppo di scambio «Libero»');
ok(st.gen >= 2 && st.notes >= 1, 'C5. indicazioni generali e note finali nelle parti di testo');
ok(
  st.rows.some((r) => r.unit === 'fetta' && r.qty === 4),
  'C6. «Fette biscottate n. 4» → 4 fette',
);
ok(
  st.rows.some((r) => r.note === 'A piacere'),
  'C7. «Verdure a piacere» → nota «A piacere»',
);
const tot = await page.locator('.summary .sum-kcal b').first().innerText();
ok(parseInt(tot.replace(/\./g, ''), 10) > 1000, `C8. totale del giorno calcolato (${tot} kcal)`);
ok(/importato da «dieta-righe\.pdf»/.test(toast), 'C9. avviso «importato da …»');

// testo incollato con una riga sconosciuta: resta come testo da collegare
await page.click('[data-home]');
await page.fill('[data-visit-name]', 'Bianchi Luca');
await page.click('[data-import-diet]');
await page.click('.imp-paste summary');
await page.fill(
  '[data-import-text]',
  'COLAZIONE\nLatte scremato 200 ml\nPappa di zorbix 30 g\nCENA\nMerluzzo 200 g\nVerdure 200 g',
);
await page.click('[data-import-read]');
await page.waitForSelector('[data-import-review]');
ok(
  /1 da collegare/.test(await page.locator('[data-import-counts]').innerText()),
  'D. una riga non riconosciuta è «da collegare»',
);
await page.click('[data-import-create]');
await page.waitForSelector('.row');
ok(
  (await page.locator('.food-in.unlinked').count()) === 1,
  'D2. nel piano resta come riga da collegare (con il testo del file)',
);
ok(h.errors.length === 0, 'D3. nessun errore in console (dieta)');
h.errors.length && console.log(h.errors);
const dietFails = h.fails();
await h.close();

// ---------- allenamento (app da sola)
const appDir = path.join(root, 'schede-allenamento');
const b = spawnSync('node', ['build.mjs'], { cwd: appDir, encoding: 'utf8' });
if (b.status !== 0) {
  console.log('FAIL compilazione: ' + (b.stderr || b.stdout));
  process.exit(1);
}
const dist = path.join(appDir, 'dist');
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p)) {
    res.writeHead(404);
    res.end('nf');
    return;
  }
  res.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({ viewport: { width: 1360, height: 1000 }, locale: 'it-IT' });
await ctx.addInitScript(() => {
  for (const k of ['home', 'editor', 'exercises', 'client', 'homeE', 'libE', 'weeks'])
    localStorage.setItem('schede.v1.tour.' + k, 'true');
});
const tp = await ctx.newPage();
const errors = [];
tp.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
tp.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
let fails = 0;
const ok2 = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
await tp.goto(`http://localhost:${server.address().port}/`);
await tp.waitForSelector('.home');
await tp.fill('input[placeholder="es. Rossi"]', 'Rossi');
await tp.fill('input[placeholder="es. Mario"]', 'Mario');
await tp.click('[data-import-office]');
await tp.setInputFiles('[data-import-file]', FX('scheda-fogli.xlsx'));
await tp.waitForSelector('[data-import-review]');
ok2(
  /2 sedute · 8 esercizi: 8 riconosciuti/.test(await tp.locator('[data-import-counts]').innerText()),
  'E. dall’Excel: il foglio «Parte 1» con 2 sedute e 8 esercizi riconosciuti',
);
await tp.selectOption('[data-import-sheet]', '1');
ok2(
  /1 sedute · 1 esercizi/.test(await tp.locator('[data-import-counts]').innerText()),
  'E2. si può scegliere l’altro foglio («Parte 2»)',
);
await tp.selectOption('[data-import-sheet]', '0');
await tp.click('[data-import-create]');
await tp.waitForSelector('[data-view=pro]');
await tp.waitForTimeout(800);
const P = JSON.parse(await tp.evaluate(() => localStorage.getItem('schede.v1.plans')));
const pl = P[0];
const ex = pl.sessions.flatMap((s) => s.blocks.filter((x) => x.type === 'ex'));
ok2(P.length === 1 && pl.draft && pl.client.surname === 'Rossi', 'F. una scheda in sospeso di Rossi Mario');
ok2(
  pl.sessions.map((s) => s.name).join('|') === 'Giorno A|Giorno B',
  `F2. sedute «Giorno A» e «Giorno B» (${pl.sessions.map((s) => s.name).join(', ')})`,
);
const squat = ex.find((x) => x.exId === 'squat-con-bilanciere');
ok2(
  squat && squat.sets === 4 && squat.fixed.reps.join('-') === '6-8' && squat.fixed.rest.join('-') === '120-120',
  'F3. Squat 4 × 6–8, recupero 2′, per tutte le settimane',
);
ok2(
  squat && /Scendi sotto il parallelo/.test(squat.noteClient) && /60 kg/.test(squat.noteCoach),
  'F4. appunto per il paziente e carico per il professionista',
);
ok2(pl.clientView.showRir === false, 'F5. il file non ha RIR: la scheda del paziente non li mostra');
const txt = await tp.locator('.app').innerText();
ok2(/Panca piana con bilanciere/.test(txt) && /Kickback/.test(txt), 'F6. gli esercizi sono nella scheda');

// testo incollato: superserie A1/A2 ed esercizio nuovo in libreria
await tp.click('[data-home]');
await tp.waitForSelector('.home');
await tp.fill('input[placeholder="es. Rossi"]', 'Neri');
await tp.fill('input[placeholder="es. Mario"]', 'Sara');
await tp.click('[data-import-office]');
await tp.setInputFiles('[data-import-file]', FX('scheda-righe.pdf'));
await tp.waitForSelector('[data-import-review]');
ok2(
  /2 sedute · 8 esercizi/.test(await tp.locator('[data-import-counts]').innerText()),
  'F7. anche dal PDF: 2 sedute e 8 esercizi',
);
await tp.click('.modal button:has-text("Scegli un altro file")');
await tp.click('.imp-paste summary');
await tp.fill(
  '[data-import-text]',
  "GIORNO 1\nPanca piana 4x8 rec 2'\nA1) Curl con bilanciere 3x12\nA2) French press 3x12 rec 90''\nZorbix rotante 3x10",
);
await tp.locator('.imp-paste button').click();
await tp.waitForSelector('[data-import-review]');
ok2(/1 nuovi/.test(await tp.locator('[data-import-counts]').innerText()), 'G. l’esercizio sconosciuto sarà nuovo');
await tp.click('[data-import-create]');
await tp.waitForSelector('[data-view=pro]');
await tp.waitForTimeout(800);
const P2 = JSON.parse(await tp.evaluate(() => localStorage.getItem('schede.v1.plans')));
const s2 = P2.find((x) => x.client.surname === 'Neri').sessions[0];
ok2(
  s2.blocks.some((x) => x.type === 'group' && x.kind === 'superset' && x.items.length === 2),
  'G2. A1/A2 diventano una superserie',
);
const exl = JSON.parse(await tp.evaluate(() => localStorage.getItem('schede.v1.exercises')));
ok2(exl && exl.added.some((e) => e.name === 'Zorbix rotante'), 'G3. «Zorbix rotante» aggiunto alla libreria personale');
ok2(errors.length === 0, 'Z. nessun errore in console (allenamento)');
errors.length && console.log(errors);
await browser.close();
server.close();
console.log('ui.importa-file: ' + (dietFails + fails ? 'FAIL' : 'tutto ok'));
process.exit(dietFails + fails ? 1 : 0);
