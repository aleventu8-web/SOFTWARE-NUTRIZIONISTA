// Registro carichi e ripetizioni: numeri, 1RM stimato, serie, scrittura del registro, storico per esercizio e suggerimento di progressione.
import {
  parseKg,
  parseReps,
  fmtKg,
  e1rm,
  normSets,
  statsOf,
  emptyLog,
  normLog,
  hasLog,
  getSession,
  getEntry,
  setEntry,
  setDate,
  collect,
  historyOf,
  lastBefore,
  seriesOf,
  changeOf,
  defaultMetric,
  progressHint,
  clientKey,
  MAX_SETS,
} from '../src/lifts.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const eq = (a, b, msg) =>
  ok(
    JSON.stringify(a) === JSON.stringify(b),
    `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` — ottenuto ${JSON.stringify(a)}, atteso ${JSON.stringify(b)}`}`,
  );

// ---------- numeri
eq(
  [parseKg('62,5'), parseKg('62.5'), parseKg(' 20 '), parseKg(1.25), parseKg('0')],
  [62.5, 62.5, 20, 1.25, 0],
  'carichi: virgola o punto, spazi, due decimali',
);
eq(
  [parseKg(''), parseKg('abc'), parseKg('-5'), parseKg('1001'), parseKg(null), parseKg('1,2,3'), parseKg(1.006)],
  [null, null, null, null, null, null, 1.01],
  'carichi non validi → niente (e arrotondati a due decimali)',
);
eq(
  [parseReps('8'), parseReps('8,6'), parseReps('0'), parseReps('101'), parseReps('x'), parseReps(-1)],
  [8, 9, 0, null, null, null],
  'ripetizioni: intere da 0 a 100',
);
eq([fmtKg(62.5), fmtKg(60), fmtKg(null), fmtKg(1.25)], ['62,5', '60', '', '1,25'], 'carico scritto all’italiana');

// ---------- 1RM stimato
eq(
  [e1rm(100, 5), e1rm(60, 1), e1rm(60, 12), e1rm(60, 13), e1rm(0, 5), e1rm(60, null), e1rm(60, 0), e1rm(80, 10)],
  [116.7, 60, 84, null, null, null, null, 106.7],
  '1RM stimato (Epley): 1 ripetizione = il carico, oltre 12 ripetizioni non si stima',
);

// ---------- serie
eq(
  normSets([
    [60, 10],
    ['60', '9'],
    [null, null],
    [null, null],
  ]),
  [
    [60, 10],
    [60, 9],
  ],
  'le righe vuote in fondo spariscono, i testi diventano numeri',
);
eq(
  normSets([
    [null, 12],
    [null, ''],
    [20, null],
  ]),
  [
    [null, 12],
    [null, null],
    [20, null],
  ],
  'una riga vuota in mezzo resta (serie saltata)',
);
eq(normSets('rotto'), [], 'un dato rovinato non fa errori');
eq(normSets(Array.from({ length: 50 }, () => [10, 10])).length, MAX_SETS, `al massimo ${MAX_SETS} serie`);
eq(
  normSets([
    [1e9, 5],
    ['abc', 'x'],
  ]),
  [[null, 5]],
  'valori impossibili scartati',
);

const s1 = statsOf([
  [60, 10],
  [60, 9],
  [57.5, 8],
]);
eq(
  [s1.n, s1.top, s1.e1rm, s1.kgMax, s1.repsMax, s1.volume, s1.bodyweight],
  [3, { kg: 60, reps: 10 }, 80, 60, 10, 1600, false],
  'riepilogo: serie migliore, 1RM, carico massimo, volume',
);
const s2 = statsOf([
  [null, 12],
  [null, 10],
]);
eq(
  [s2.n, s2.e1rm, s2.kgMax, s2.repsMax, s2.volume, s2.bodyweight, s2.top],
  [2, null, null, 12, 0, true, { kg: null, reps: 12 }],
  'corpo libero: solo ripetizioni',
);
eq([statsOf([]).n, statsOf([]).top, statsOf(null).e1rm], [0, null, null], 'nessuna serie: riepilogo vuoto');
eq(statsOf([[40, 20]]).e1rm, null, 'oltre 12 ripetizioni: nessun 1RM, ma il carico c’è');
eq(statsOf([[40, 20]]).kgMax, 40, '…il carico massimo resta');

// ---------- scrittura del registro
const L0 = emptyLog();
const L1 = setEntry(L0, {
  w: '1',
  sid: 's1',
  key: 'b1',
  id: 'e-panca',
  nm: 'Panca piana',
  sets: [
    [60, 10],
    [60, 9],
  ],
  today: '2026-02-10',
});
eq(L0, emptyLog(), 'scrivere non modifica il registro di partenza');
eq(getSession(L1, '1', 's1').d, '2026-02-10', 'la prima voce di una seduta mette la data di oggi');
eq(
  getEntry(L1, '1', 's1', 'b1').sets,
  [
    [60, 10],
    [60, 9],
  ],
  'serie salvate',
);
ok(hasLog(L1) && !hasLog(L0) && !hasLog(null), 'hasLog');
const L2 = setEntry(L1, {
  w: '1',
  sid: 's1',
  key: 'b2',
  id: 'e-rematore',
  nm: 'Rematore',
  sets: [[50, 12]],
  today: '2026-02-11',
});
eq(getSession(L2, '1', 's1').d, '2026-02-10', 'la data già presente non cambia');
eq(Object.keys(getSession(L2, '1', 's1').ex), ['b1', 'b2'], 'più esercizi nella stessa seduta');
const L3 = setDate(L2, '1', 's1', '2026-02-09');
eq(getSession(L3, '1', 's1').d, '2026-02-09', 'la data della seduta si cambia');
eq(getSession(setDate(L3, '1', 's1', '31/02/2026'), '1', 's1').d, '', 'una data non valida si toglie');
const L4 = setEntry(L3, { w: '1', sid: 's1', key: 'b1', sets: [[null, null]], n: '', today: '2026-02-10' });
eq(Object.keys(getSession(L4, '1', 's1').ex), ['b2'], 'una voce svuotata si cancella');
const L5 = setEntry(setEntry(L4, { w: '1', sid: 's1', key: 'b2', sets: [], today: '2026-02-10' }), {
  w: '1',
  sid: 's1',
  key: 'zz',
  sets: [],
  today: '2026-02-10',
});
eq(
  getSession(setDate(L5, '1', 's1', ''), '1', 's1'),
  null,
  'una seduta senza voci né data sparisce (niente righe fantasma)',
);
eq(
  Object.keys(
    setDate(
      setEntry(L0, { w: 'D', sid: 's9', key: 'k', sets: [[10, 10]], n: 'ok', today: '2026-03-01' }),
      'D',
      's9',
      '',
    ).s,
  ),
  ['D'],
  'la settimana di deload ha la sua voce',
);
const noteOnly = setEntry(L0, { w: '2', sid: 's1', key: 'b1', sets: [], n: 'dolore alla spalla', today: '2026-02-12' });
eq(getEntry(noteOnly, '2', 's1', 'b1').n, 'dolore alla spalla', 'anche una sola nota si conserva');

// ---------- dati rovinati
const junk = normLog({
  v: 9,
  s: {
    1: {
      a: { d: 'ieri', ex: { k: { id: 5, sets: 'x', n: 7 }, ok: { id: 'e1', nm: 'Squat', sets: [['100', '5']] } } },
      b: 'x',
    },
    2: 'x',
    3: null,
  },
});
eq(Object.keys(junk.s), ['1'], 'registro rovinato: restano solo le settimane valide');
eq(Object.keys(junk.s['1']), ['a'], '…e le sedute valide');
eq(
  [junk.s['1'].a.d, Object.keys(junk.s['1'].a.ex), junk.s['1'].a.ex.ok.sets],
  ['', ['ok'], [[100, 5]]],
  '…con le sole voci valide e le date non valide tolte',
);
eq(normLog(null), emptyLog(), 'senza registro: registro vuoto');

// ---------- storico per esercizio, su più piani
const plan = (id, client, date, log) => ({ id, client, date, log });
const rossi = { surname: 'Rossi', name: 'Mario' };
let A = setEntry(emptyLog(), {
  w: '1',
  sid: 's1',
  key: 'b1',
  id: 'e-panca',
  nm: 'Panca piana',
  sets: [
    [60, 10],
    [60, 9],
    [60, 8],
  ],
  today: '2026-01-10',
});
A = setEntry(A, {
  w: '2',
  sid: 's1',
  key: 'b1',
  id: 'e-panca',
  nm: 'Panca piana',
  sets: [
    [62.5, 8],
    [62.5, 8],
    [62.5, 7],
  ],
  today: '2026-01-17',
});
A = setEntry(A, { w: '2', sid: 's1', key: 'b2', id: 'e-squat', nm: 'Squat', sets: [[80, 8]], today: '2026-01-17' });
let B = setEntry(emptyLog(), {
  w: '1',
  sid: 's7',
  key: 'b1',
  id: 'e-panca',
  nm: 'Panca piana',
  sets: [
    [65, 8],
    [65, 8],
  ],
  today: '2026-03-02',
});
const other = setEntry(emptyLog(), {
  w: '1',
  sid: 's1',
  key: 'b1',
  id: 'e-panca',
  nm: 'Panca piana',
  sets: [[100, 5]],
  today: '2026-01-20',
});
const plans = [
  plan('p2', rossi, '2026-03-01', B),
  plan('p1', rossi, '2026-01-05', A),
  plan('p3', { surname: 'Bianchi', name: 'Luca' }, '2026-01-01', other),
  plan('p4', rossi, '2026-01-01', null),
];
const all = collect(plans, rossi);
eq(
  all.map((e) => `${e.d} ${e.ex} ${e.planId}`),
  ['2026-01-10 e-panca p1', '2026-01-17 e-panca p1', '2026-01-17 e-squat p1', '2026-03-02 e-panca p2'],
  'storico del paziente: tutti i suoi piani, in ordine di data, senza i dati di altri',
);
eq(
  collect(plans, 'ROSSI  mario').length,
  4,
  'il paziente si trova anche dal nome scritto («Cognome Nome», maiuscole e spazi ignorati)',
);
eq(collect(plans, { surname: 'Bianchi', name: 'Luca' }).length, 1, 'un altro paziente ha il suo storico');
eq(collect(plans, null).length, 5, 'senza nome: tutti');
eq(clientKey({ surname: ' Rossi', name: 'MARIO ' }), 'rossi mario', 'chiave del paziente');
const hp = historyOf(all, 'e-panca');
eq(
  hp.map((h) => [h.d, h.stats.e1rm, h.stats.volume]),
  [
    ['2026-01-10', 80, 1620],
    ['2026-01-17', 79.2, 1438],
    ['2026-03-02', 82.3, 1040],
  ],
  'storico dell’esercizio: 1RM e volume di ogni seduta (600+540+480, 500+500+437,5, 520+520)',
);
const sb = seriesOf(hp, 'e1rm');
eq(
  sb.map((p) => p.v),
  [80, 79.2, 82.3],
  'serie per il grafico: 1RM stimato',
);
eq(
  seriesOf(hp, 'kg').map((p) => p.v),
  [60, 62.5, 65],
  'serie per il grafico: carico più alto',
);
eq(
  seriesOf(hp, 'vol').map((p) => p.v),
  [1620, 1438, 1040],
  'serie per il grafico: volume',
);
eq(defaultMetric(hp), 'e1rm', 'metrica di partenza: 1RM stimato');
eq(
  defaultMetric(
    historyOf(
      collect(
        [
          plan(
            'x',
            rossi,
            '2026-01-01',
            setEntry(emptyLog(), {
              w: '1',
              sid: 's',
              key: 'k',
              id: 'e-flessioni',
              sets: [
                [null, 15],
                [null, 12],
              ],
              today: '2026-01-01',
            }),
          ),
        ],
        rossi,
      ),
      'e-flessioni',
    ),
  ),
  'reps',
  'a corpo libero: ripetizioni',
);
eq(
  defaultMetric(historyOf([{ d: '2026-01-01', ex: 'e', sets: [[40, 20]] }], 'e')),
  'kg',
  'solo serie lunghe: carico più alto',
);
const ch = changeOf(sb);
eq(
  [ch.n, ch.first.v, ch.last.v, Math.round(ch.d * 10) / 10, Math.round(ch.pct * 10) / 10],
  [3, 80, 82.3, 2.3, 2.9],
  'variazione dal primo valore',
);
eq(changeOf([]), null, 'senza punti: nessuna variazione');
eq(changeOf([{ d: '2026-01-01', v: 50 }]).d, null, 'con un solo punto non c’è variazione');
// due sedute nello stesso giorno: nel grafico vale la migliore
const dup = historyOf(
  [
    { d: '2026-01-01', planId: 'a', w: '1', sid: 's', key: 'k', ex: 'e', sets: [[50, 5]] },
    { d: '2026-01-01', planId: 'a', w: '1', sid: 's2', key: 'k', ex: 'e', sets: [[60, 5]] },
  ],
  'e',
);
eq(
  seriesOf(dup, 'kg').map((p) => p.v),
  [60],
  'nello stesso giorno vale la seduta migliore',
);
// voci senza data non entrano nello storico
eq(historyOf([{ d: '', ex: 'e', sets: [[50, 5]] }], 'e').length, 0, 'senza data non c’è storico');

// ---------- «ultima volta»
const self = { planId: 'p2', w: '1', sid: 's7', key: 'b1' };
eq(lastBefore(all, 'e-panca', '2026-03-02', self).d, '2026-01-17', '«ultima volta»: la più recente prima di oggi');
eq(lastBefore(all, 'e-panca', '2026-01-10', null), null, 'la prima volta non ha un «ultima volta»');
eq(lastBefore(all, 'e-panca', '2026-01-17', null).d, '2026-01-10', 'stesso giorno: non conta come «ultima volta»');
eq(lastBefore(all, 'e-squat', '2026-03-02', self).nm, 'Squat', 'per esercizio, non per posizione nella scheda');
eq(lastBefore(all, 'e-niente', '2026-03-02', self), null, 'esercizio mai registrato');

// ---------- suggerimento di progressione
const prev = (sets) => ({ sets });
ok(
  !!progressHint(
    prev([
      [60, 10],
      [60, 10],
      [60, 11],
    ]),
    [8, 10],
  ),
  'tutte le serie al massimo delle ripetizioni con lo stesso carico: si può valutare di salire',
);
ok(
  progressHint(
    prev([
      [60, 10],
      [60, 10],
      [60, 11],
    ]),
    [8, 10],
  ).text.includes('2–10%'),
  'il suggerimento indica un aumento piccolo (2–10%)',
);
eq(
  progressHint(
    prev([
      [60, 10],
      [60, 9],
      [60, 8],
    ]),
    [8, 10],
  ),
  null,
  'una serie sotto il massimo: nessun suggerimento',
);
eq(
  progressHint(
    prev([
      [60, 10],
      [62.5, 10],
    ]),
    [8, 10],
  ),
  null,
  'carichi diversi fra le serie: nessun suggerimento',
);
eq(progressHint(prev([[60, 12]]), [8, 10]), null, 'una sola serie: troppo poco per dirlo');
eq(
  progressHint(
    prev([
      [null, 15],
      [null, 15],
    ]),
    [8, 10],
  ),
  null,
  'a corpo libero: nessun suggerimento sul carico',
);
eq(progressHint(null, [8, 10]), null, 'senza storico: nessun suggerimento');

if (bad) {
  console.log(`\n${bad} controlli falliti`);
  process.exit(1);
}
console.log('\nTutto ok');
