import { FOODS, PROTOCOLS } from '../src/data.js';
import { makeDB, calcDoc, equalizeAlts } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
const db = makeDB(FOODS);
for (const p of PROTOCOLS) {
  const doc = docFromProtocol(p);
  const c0 = calcDoc(db, doc);
  const alts = [];
  const w = (l) => {
    for (const b of l || []) {
      if (b.type === 'alts') alts.push(b);
      if (b.children) w(b.children);
    }
  };
  w(doc.plan);
  const fmt = (c, b) =>
    b.options
      .map((o) => {
        const t = c.byOption[o.id].tot;
        return `${Math.round(t.kcal)}/${t.pro.toFixed(0)}/${t.cho.toFixed(0)}/${t.fat.toFixed(0)}`;
      })
      .join(' ');
  const before = alts.map((b) => fmt(c0, b));
  const r = equalizeAlts(db, doc);
  const c1 = calcDoc(db, doc);
  console.log(p.id, 'cambiati', r.changed, 'day', Math.round(c0.day.kcal), '→', Math.round(c1.day.kcal));
  alts.forEach((b, i) => console.log('   ', b.title, b.count, '|', before[i], ' => ', fmt(c1, b)));
}
