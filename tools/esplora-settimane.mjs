// esplorazione: genera una settimana per ogni protocollo e la stampa (uso manuale)
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { generateWeek, weekStats, lineText, DAYS_S, buildModel } from '../src/week/index.js';
const db = makeDB(FOODS);
const only = process.argv[2];
const variant = process.argv[3];
for (const p of PROTOCOLS) {
  if (only && p.id !== only) continue;
  const doc = docFromProtocol(p);
  if (variant) doc.variant = variant;
  const calc = calcDoc(db, doc);
  const t0 = Date.now();
  const w = generateWeek(doc, db, calc, { seed: 7 });
  const ms = Date.now() - t0;
  const st = weekStats(doc, db, calc, w);
  console.log(
    '\n=== ' +
      p.id +
      ' ' +
      p.name +
      ' (variante ' +
      (doc.variant || '-') +
      ') ' +
      ms +
      ' ms · schema ' +
      st.source +
      ' · kcal rif ' +
      Math.round(st.kcalRef),
  );
  for (const m of w.meals) {
    console.log(' [' + (m.on ? 'x' : ' ') + '] ' + m.title);
    if (!m.on) continue;
    for (let d = 0; d < 7; d++) {
      const c = w.cells[m.id][d];
      console.log(
        '     ' + DAYS_S[d] + ' ' + c.lines.map((l) => l.n + (lineText(l) ? ' ' + lineText(l) : '')).join(' + '),
      );
    }
  }
  console.log(' kcal/giorno: ' + st.kcal.map((k) => Math.round(k)).join(' ') + ' · media ' + Math.round(st.kcalAvg));
  console.log(
    ' frequenze: ' +
      st.rules
        .map(
          (r) =>
            r.label +
            ' ' +
            (r.count != null ? r.count : '(' + (r.bad.length ? 'KO ' + r.bad.join(',') : 'ok') + ')') +
            '/' +
            r.min +
            '-' +
            r.max +
            (r.status === 'ok' ? '' : ' !' + r.status),
        )
        .join(' | '),
  );
}
