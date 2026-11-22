// Post-elaborazione: nell'Excel la media ("MED") di alcuni gruppi di scambio non include tutte le righe
// (es. i legumi aggiunti dopo). Per riprodurre l'Excel segno quelle righe come "fuori media" (noAvg).
import { FOODS, PROTOCOLS, VARIANTS } from '../src/data.js';
import { makeDB, calcDoc, add, scale, zero } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import fs from 'node:fs';
const XL = JSON.parse(fs.readFileSync(new URL('../test/xl.json', import.meta.url)));
const db = makeDB(FOODS);
const L = ['kcal', 'pro', 'fat', 'cho'];
const report = [];
function* exchanges(list) {
  for (const b of list) {
    if (b.type === 'exchange') yield b;
    if (b.children) yield* exchanges(b.children);
    if (b.options) for (const o of b.options) yield* exchanges(o.children);
  }
}
for (const p of PROTOCOLS) {
  const c = calcDoc(db, docFromProtocol(p));
  const xl = XL[p.id] || {};
  for (const b of exchanges(p.plan)) {
    const v = xl[b.id];
    if (!v || v[0] == null) continue;
    const cur = c.byBlock[b.id].avg;
    const ok = (a) => L.every((k, i) => v[i] == null || Math.abs(a[k] - v[i]) <= 0.08);
    if (ok(cur)) continue;
    for (let k = 1; k < b.rows.length; k++) {
      const rest = b.rows
        .filter((_, i) => i !== k)
        .map((r) => c.byRow[r.id])
        .filter((r) => r && r.food && r.grams != null);
      let a = zero();
      rest.forEach((r) => {
        a = add(a, r.nutr);
      });
      a = scale(a, 1 / rest.length);
      if (ok(a)) {
        b.rows[k].noAvg = true;
        report.push(
          `${p.id}: "${b.title}" — la media Excel esclude la riga ${b.rows[k].label || db.byId.get(b.rows[k].foodId).name}`,
        );
        break;
      }
    }
  }
}
const js =
  'export const FOODS = ' +
  JSON.stringify(FOODS) +
  ';\nexport const PROTOCOLS = ' +
  JSON.stringify(PROTOCOLS) +
  ';\nexport const VARIANTS = ' +
  JSON.stringify(VARIANTS) +
  ';\n';
fs.writeFileSync(new URL('../src/data.js', import.meta.url), js);
console.log(report.join('\n') || 'nessuna riga esclusa');
