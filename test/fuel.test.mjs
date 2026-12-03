import {
  FUEL_LEVELS,
  normFuel,
  hasFuel,
  proposeFuel,
  fuelPlan,
  bandOf,
  fuelNotes,
  emptyFuel,
  KCAL_PER_G_CARB,
} from '../src/fuel.js';
import { normMeas, mergeMeas, setFuel } from '../src/track.js';
let bad = 0;
const ok = (c, m) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${m}`);
  if (!c) bad++;
};
const eq = (a, b, m) =>
  ok(
    JSON.stringify(a) === JSON.stringify(b),
    `${m}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` — ottenuto ${JSON.stringify(a)}, atteso ${JSON.stringify(b)}`}`,
  );

eq(
  FUEL_LEVELS.map((l) => [l.id, l.lo, l.hi]),
  [
    ['light', 3, 5],
    ['moderate', 5, 7],
    ['high', 6, 10],
    ['very', 8, 12],
  ],
  'fasce di riferimento Academy/DC/ACSM 2016',
);
eq(
  proposeFuel('moderate'),
  { rest: 4, train: 6 },
  'proposta: riposo al centro di «leggero», allenamento al centro di «moderato»',
);
eq(proposeFuel('high'), { rest: 4, train: 8 }, 'proposta per livello alto');
eq(proposeFuel('boh'), null, 'livello sconosciuto: nessuna proposta');

eq(normFuel(null), emptyFuel(), 'niente → vuoto');
eq(
  normFuel({ lvl: 'x', rest: '4,5', train: 99, days: 12, u: 5 }),
  { lvl: '', rest: 4.5, train: null, days: 0, u: 5 },
  'dati non validi scartati, virgola accettata',
);
eq(normFuel({ lvl: 'high', rest: 4, train: 8, days: 3.4 }).days, 3, 'giorni arrotondati');
ok(!hasFuel(emptyFuel()) && hasFuel({ lvl: 'light' }) && hasFuel({ rest: 4 }), 'hasFuel');

const p = fuelPlan('70', { rest: 4, train: 6, days: 3 });
eq(
  [p.rest, p.train, p.diffG, p.diffKcal],
  [280, 420, 140, 140 * KCAL_PER_G_CARB],
  'grammi nei due tipi di giorno e differenza (70 kg)',
);
eq(
  [p.weekG, p.avgG, p.avgGkg],
  [420 * 3 + 280 * 4, Math.round((420 * 3 + 280 * 4) / 7), 4.9],
  'totale settimanale e media',
);
eq(fuelPlan('abc', { rest: 4, train: 6, days: 3 }), null, 'senza peso valido: niente calcolo');
eq(fuelPlan(70, { rest: null, train: 6, days: 3 }), null, 'senza valori: niente calcolo');
eq(fuelPlan(70, { rest: 4, train: 6, days: 9 }).days, 7, 'giorni limitati a 7');
eq(bandOf(5), ['light', 'moderate'], 'il valore 5 g/kg sta in due fasce');
eq(bandOf(2), [], 'sotto le fasce: nessuna');
ok(
  fuelNotes({ rest: 6, train: 4 }, 'moderate').some((s) => /meno carboidrati/.test(s)),
  'avviso se allenamento < riposo',
);
ok(
  fuelNotes({ rest: 4, train: 9 }, 'moderate').some((s) => /fuori dalla fascia/.test(s)),
  'avviso fuori fascia',
);
eq(fuelNotes({ rest: 4, train: 6 }, 'moderate'), [], 'nessun avviso se tutto in fascia');

// persistenza insieme ai controlli
const m = normMeas({ u: 5, rows: [], fuel: { lvl: 'moderate', rest: 4, train: 6, days: 3, u: 5 } });
eq(m.fuel, { lvl: 'moderate', rest: 4, train: 6, days: 3, u: 5 }, 'la scelta vive nei controlli del paziente');
eq(normMeas({ rows: [] }).fuel, emptyFuel(), 'controlli senza scelta: vuota');
const mm = mergeMeas(
  { u: 1, rows: [], fuel: { lvl: 'light', rest: 3, train: 4, days: 1, u: 1 } },
  { u: 9, rows: [], fuel: { lvl: 'high', rest: 4, train: 8, days: 4, u: 9 } },
);
eq(mm.fuel.lvl, 'high', 'unendo due copie vince la scelta più recente');
const sf = setFuel(null, { lvl: 'moderate', rest: 4, train: 6, days: 3 }, 100);
eq([sf.fuel.lvl, sf.fuel.u, sf.u], ['moderate', 100, 100], 'setFuel salva e aggiorna la data');
eq(
  setFuel(sf, { train: 7 }, 200).fuel,
  { lvl: 'moderate', rest: 4, train: 7, days: 3, u: 200 },
  'setFuel cambia solo ciò che si passa',
);
process.exit(bad ? 1 : 0);
