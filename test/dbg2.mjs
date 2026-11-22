import { FOODS, PROTOCOLS } from '../src/data.js';
import { makeDB, calcDoc, equalizeAlts } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
const db = makeDB(FOODS);
const p = PROTOCOLS.find((x) => x.id === 'med-1300');
const doc = docFromProtocol(p);
const b = doc.plan.flatMap((x) => [x, ...(x.children || [])]).find((x) => x.type === 'alts');
const show = (c) =>
  b.options.forEach((o) => {
    console.log(o.title, Math.round(c.byOption[o.id].tot.kcal));
    const w = (l) =>
      l.forEach((k) => {
        (k.rows || []).forEach((r) => {
          const rc = c.byRow[r.id];
          console.log(
            '    ',
            k.type,
            r.foodId,
            r.qty,
            r.unit,
            r.auto ? 'AUTO' : '',
            rc && rc.food ? rc.food.name.slice(0, 30) : r.label,
            rc && rc.nutr ? Math.round(rc.nutr.kcal) : '',
          );
        });
        if (k.children) w(k.children);
      });
    w(o.children);
  });
const c0 = calcDoc(db, doc);
show(c0);
equalizeAlts(db, doc);
console.log('-----');
show(calcDoc(db, doc));
