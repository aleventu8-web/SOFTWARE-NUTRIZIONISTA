// Motore di calcolo: totali e macro di ogni protocollo contro i valori dell'Excel (test/xl.json) e lettura delle quantità.
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { makeDB, calcDoc, parseQty, nutrientsOf, fmtNum } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import fs from 'node:fs';
const XL = JSON.parse(fs.readFileSync(new URL('./xl.json', import.meta.url)));
const db = makeDB(FOODS);
let bad = 0,
  checked = 0,
  maxd = 0;
const lab = ['kcal', 'pro', 'fat', 'cho'];
// Sette colazioni in cui il risultato dell'app differisce DI PROPOSITO dal totale dell'Excel: o il totale Excel è sbagliato
// (manca una riga, vedi «diagnosi» in fondo), oppure i valori degli alimenti sono stati corretti nella revisione del
// 21/11/2026, oppure nel foglio c'è una riga ripetuta per errore (med-1300:o16, vedi sotto).
// Qualsiasi altro scostamento è un errore; se uno di questi torna a coincidere, va tolto da qui.
const KNOWN_DIFF = new Set([
  // «Colazione con latte»: nel foglio Excel la riga «Fiocchi d'avena 20 g» compare due volte (e il totale la conta due volte,
  // 274 kcal); nell'app è stata tolta la ripetizione (203 kcal). Se invece il paziente deve avere 40 g, basta impostare 40 g.
  'med-1300:o16',
  'med-1300:o22',
  'med-1300:o34',
  'med-1300:o40',
  'med-1500:o17',
  'med-1500:o46',
  'med-1500:o53',
]);
const seenDiff = new Set();
function find(blocks, id) {
  for (const b of blocks) {
    if (b.id === id) return b;
    for (const k of ['children'])
      if (b[k]) {
        const r = find(b[k], id);
        if (r) return r;
      }
    if (b.options)
      for (const o of b.options) {
        if (o.id === id) return o;
        const r = find(o.children, id);
        if (r) return r;
      }
  }
  return null;
}
// Dal 27/11/2026 nel totale del giorno conta sempre la MEDIA delle opzioni; l'Excel invece contava la prima opzione dove
// il protocollo diceva così (`count: 'first'`). Per confrontare il giorno con l'Excel si calcola una copia del piano in cui
// quei blocchi hanno solo la prima opzione (media di una sola opzione = la prima); la media vera si controlla qui sotto.
function excelRuleDoc(doc) {
  const d = structuredClone(doc);
  (function walk(list) {
    for (const b of list || []) {
      if (b.type === 'alts' && (b.count || 'first') === 'first' && b.options && b.options.length > 1)
        b.options = [b.options[0]];
      walk(b.children);
      (b.options || []).forEach((o) => walk(o.children));
    }
  })(d.plan);
  return d;
}
let avgBad = 0;
for (const p of PROTOCOLS) {
  const doc = docFromProtocol(p);
  const c = calcDoc(db, doc, { mode: 'excel' }); // confronto con l'Excel: grammi esatti
  const cXl = calcDoc(db, excelRuleDoc(doc), { mode: 'excel' });
  // le alternative contano nel totale come media delle opzioni
  (function walk(list) {
    for (const b of list || []) {
      if (b.type === 'alts' && (b.options || []).length > 1) {
        const ts = b.options.map((o) => c.byOption[o.id].tot);
        const m = ts.reduce((s, t) => s + t.kcal, 0) / ts.length;
        if (Math.abs(c.byBlock[b.id].tot.kcal - m) > 1e-6) {
          avgBad++;
          console.log(
            `  ✗ ${p.id} ${b.id}: il blocco alternative non conta la media (${c.byBlock[b.id].tot.kcal} invece di ${m})`,
          );
        }
      }
      walk(b.children);
      (b.options || []).forEach((o) => walk(o.children));
    }
  })(doc.plan);
  const xl = XL[p.id] || {};
  let n = 0,
    nb = 0,
    worst = 0;
  for (const [id, v] of Object.entries(xl)) {
    if (!v || v.every((x) => x == null)) continue;
    let got;
    if (id === '_day') got = cXl.day;
    else if (c.byOption[id]) got = c.byOption[id].tot;
    else if (c.byBlock[id]) {
      const b = c.byBlock[id];
      const blk = find(doc.plan, id);
      got = blk && blk.type === 'exchange' ? b.avg : b.tot;
    } else continue;
    n++;
    lab.forEach((k, i) => {
      if (v[i] == null) return;
      const d = Math.abs(got[k] - v[i]);
      if (KNOWN_DIFF.has(`${p.id}:${id}`)) {
        if (d > 0.6) seenDiff.add(`${p.id}:${id}`);
        return;
      }
      worst = Math.max(worst, d);
      const tol = Number.isInteger(v[i]) && v[0] > 300 && Number.isInteger(v[0]) ? 0.6 : 0.08;
      if (d > tol) {
        nb++;
        if (nb <= 6)
          console.log(`  ✗ ${p.id} ${id} ${k}: excel ${v[i]} vs app ${got[k].toFixed(2)} (Δ ${d.toFixed(2)})`);
      }
    });
  }
  checked += n;
  bad += nb;
  maxd = Math.max(maxd, worst);
  console.log(
    `${p.id.padEnd(10)} confrontati ${String(n).padStart(3)} valori-Excel · differenze fuori tolleranza: ${nb} · Δ max ${worst.toFixed(2)} · giorno app: ${fmtNum(c.day.kcal, 1)} kcal P${fmtNum(c.day.pro, 1)} G${fmtNum(c.day.fat, 1)} C${fmtNum(c.day.cho, 1)} · avvisi ${c.warnings.length}`,
  );
}
const stale = [...KNOWN_DIFF].filter((k) => !seenDiff.has(k));
if (stale.length) {
  bad += stale.length;
  console.log(`  ✗ scostamenti noti che non ci sono più (toglierli da KNOWN_DIFF): ${stale.join(', ')}`);
}
console.log(
  checked,
  'blocchi confrontati;',
  bad ? `${bad} FUORI TOLLERANZA` : 'tutti entro tolleranza',
  `(${seenDiff.size} scostamenti noti dall'Excel esclusi)`,
  '· Δ max',
  maxd.toFixed(3),
);
// parser quantità
const olio = FOODS.find((f) => f.id === 'f-olio-evo'),
  latte = FOODS.find((f) => f.id === 'f-latte-scremato');
const T = (s, f, u) => JSON.stringify(parseQty(s, f, u));
console.log(
  T('150', olio, 'g'),
  T('2 cucchiai', olio),
  T('1/2 tazza', latte),
  T('un cucchiaio', olio),
  T('1,5 cucchiai', olio),
  T('3', olio, 'cucchiaio'),
  T('200ml', latte),
  T('2 tazze', olio),
);
// diagnosi: quale riga manca nei totali Excel che non tornano?
function* opts(list) {
  for (const b of list) {
    if (b.type === 'alts') for (const o of b.options) yield o;
    if (b.children) yield* opts(b.children);
  }
}
for (const p of PROTOCOLS) {
  const doc = docFromProtocol(p);
  const c = calcDoc(db, doc, { mode: 'excel' }); // confronto con l'Excel: grammi esatti
  const xl = XL[p.id] || {};
  for (const o of opts(doc.plan)) {
    const v = xl[o.id];
    if (!v || v[0] == null) continue;
    const got = c.byOption[o.id].tot;
    if (Math.abs(got.kcal - v[0]) <= 0.6) continue;
    const d = got.kcal - v[0];
    for (const b of o.children)
      for (const r of b.rows || []) {
        const rr = c.byRow[r.id];
        if (rr && Math.abs(rr.nutr.kcal - d) < 0.7)
          console.log(
            `  → ${p.id} "${o.title}": il totale Excel (${v[0]}) esclude la riga "${rr.food.name}" (${fmtNum(rr.grams, 0)} g, ${fmtNum(rr.nutr.kcal, 1)} kcal)`,
          );
      }
  }
}
if (avgBad) console.log(`${avgBad} blocchi alternative non contano la media`);
else console.log('Alternative: nel totale conta la media delle opzioni (tutti i blocchi)');
// «Quali pesci scegliere? quali tagli di carne preparare?» è un sottotitolo in tutti i protocolli (commento del 2/12/2026)
const fishBad = PROTOCOLS.flatMap((p) =>
  (p.general || []).filter((b) => /^Quali pesci scegliere/.test(b.text || '') && b.kind !== 'h3').map(() => p.id),
);
if (fishBad.length) console.log('FAIL «Quali pesci scegliere?» non è un sottotitolo in: ' + fishBad.join(', '));
else
  console.log('OK   «Quali pesci scegliere? quali tagli di carne preparare?» è un sottotitolo in tutti i protocolli');
process.exit(bad || avgBad || fishBad.length ? 1 : 0);
