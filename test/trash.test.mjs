// Cestino dei piani eliminati (src/trash.js): voce con paziente e scadenza a 15 giorni, giorni rimasti, ripristino della dieta
// nella sua cartella (per id, per nome, o ricreandola) e del programma di allenamento.
import { trashEntry, daysLeft, expired, restoreDiet, restoreTrain, TRASH_DAYS } from '../src/trash.js';
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) bad++;
};
const DAY = 86400000;
const t0 = Date.UTC(2026, 11, 1, 10);
const pl = { id: 'p1', savedAt: t0, kcal: 1800, doc: { date: '2026-11-20', patient: { name: 'Rossi Mario' } } };
const e = trashEntry('diet', pl, { id: 'pz1', name: 'Rossi Mario' }, t0);
ok(
  e.app === 'diet' &&
    e.who === 'Rossi Mario' &&
    e.label === 'Piano alimentare' &&
    e.date === '2026-11-20' &&
    e.pz.id === 'pz1',
  'voce della dieta: paziente, nome e data',
);
ok(
  TRASH_DAYS === 15 && daysLeft(e, t0) === 15 && daysLeft(e, t0 + 14.5 * DAY) === 1 && daysLeft(e, t0 + 20 * DAY) === 0,
  'giorni rimasti',
);
ok(!expired(e, t0 + 14 * DAY) && expired(e, t0 + 15 * DAY), 'scade dopo 15 giorni');
const pats = [
  { id: 'pz1', name: 'Rossi Mario', plans: [{ id: 'p2' }] },
  { id: 'pz2', name: 'Bianchi Luca', plans: [] },
];
const r1 = restoreDiet(pats, e);
ok(
  r1[0].plans.map((x) => x.id).join() === 'p1,p2' && r1[1].plans.length === 0,
  'ripristino nella cartella giusta (per id)',
);
const r2 = restoreDiet([{ id: 'altro', name: 'rossi  mario', plans: [] }], e);
ok(r2[0].plans[0].id === 'p1', 'ripristino per nome se la cartella ha un altro id');
const r3 = restoreDiet([], e);
ok(r3.length === 1 && r3[0].name === 'Rossi Mario' && r3[0].plans[0].id === 'p1', 'cartella ricreata se non c’è più');
const tp = { id: 't1', date: '2026-11-01', protocolName: 'Upper/Lower', client: { surname: 'Rossi', name: 'Mario' } };
const et = trashEntry('train', tp, null, t0);
ok(et.who === 'Rossi Mario' && et.label === 'Upper/Lower' && !et.pz, 'voce del programma di allenamento');
ok(
  restoreTrain([{ id: 't2' }], et)
    .map((x) => x.id)
    .join() === 't1,t2' && restoreTrain([{ id: 't1' }], et).length === 1,
  'ripristino del programma senza doppioni',
);
console.log(bad ? `\n${bad} controlli falliti` : '\nTutto ok');
process.exit(bad ? 1 : 0);
