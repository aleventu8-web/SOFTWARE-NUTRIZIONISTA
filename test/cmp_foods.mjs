import * as A from '../src/data.before.js';
import * as B from '../src/data.js';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
const f = (x) => Math.round(x);
for (let i = 0; i < A.PROTOCOLS.length; i++) {
  const a = calcDoc(makeDB(A.FOODS), docFromProtocol(A.PROTOCOLS[i])),
    b = calcDoc(makeDB(B.FOODS), docFromProtocol(B.PROTOCOLS[i]));
  console.log(A.PROTOCOLS[i].id, Object.keys(a).join(','));
  const ta = a.tot || a.total || a.totals || a.day,
    tb = b.tot || b.total || b.totals || b.day;
  if (ta) console.log('  ', f(ta.kcal), 'kcal', f(ta.pro), 'P ->', f(tb.kcal), 'kcal', f(tb.pro), 'P');
}
