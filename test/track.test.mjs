// Andamento del paziente: misure, esami e test fisici nel tempo (numeri all'italiana, righe dello stesso giorno, valori calcolati, variazioni, unione dei file).
import {
  METRICS,
  DERIVED,
  parseNum,
  numText,
  fmtVal,
  fmtDelta,
  emptyMeas,
  normMeas,
  hasMeas,
  metricOf,
  metricsOfGroup,
  valueOf,
  seriesOf,
  keysWithData,
  changeOf,
  toneOf,
  outOfRef,
  upsertRow,
  removeRow,
  lastVisitOf,
  setGoal,
  setRef,
  addCustom,
  mergeMeas,
  measOfName,
  latestOf,
  LAB_REFS,
  LAB_REFS_SEX,
  labRef,
  labRefText,
  labAlerts,
  labAlertsOfName,
} from '../src/track.js';
import { REG_KEY } from '../src/constraints.js';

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

// ---------- catalogo
ok(new Set(METRICS.map((m) => m.id)).size === METRICS.length, 'le voci del catalogo hanno identificatori diversi');
ok(
  METRICS.every((m) => m.label && m.g && m.unit != null && m.min < m.max),
  'ogni voce ha nome, gruppo, unità e limiti di validità coerenti',
);
ok(
  METRICS.filter((m) => m.g === 'test').every((m) => m.better && m.hint),
  'ogni test dice se è meglio un valore alto o basso e come si esegue',
);
ok(
  !METRICS.some((m) => m.g !== 'test' && m.better),
  'misure ed esami non hanno giudizi preconfezionati (dipendono dall’obiettivo e dall’intervallo del laboratorio)',
);
ok(
  DERIVED.every((d) => !METRICS.some((m) => m.id === d.id)),
  'i valori calcolati non si confondono con quelli digitati',
);

// ---------- numeri all'italiana
eq(
  [parseNum('82,4'), parseNum('82.4'), parseNum(' 82 '), parseNum(82.4), parseNum('-3,5')],
  [82.4, 82.4, 82, 82.4, -3.5],
  'virgola o punto decimale, spazi, numeri già pronti, negativi',
);
eq(
  [parseNum(''), parseNum('abc'), parseNum('1,2,3'), parseNum(null), parseNum(NaN), parseNum('8 2')],
  [null, null, null, null, null, 82],
  'vuoto, lettere, due separatori e NaN non sono numeri (gli spazi interni si ignorano)',
);
eq(
  [fmtVal(70.5 * 0.7, 1), fmtVal(1.005, 2), fmtVal(-70.5 * 0.7, 1), fmtVal(1234.565, 2), fmtVal(0.1 + 0.2, 1)],
  ['49,4', '1,01', '-49,4', '1234,57', '0,3'],
  'arrotondamento a metà in su anche sopra 1 (49,35 → 49,4, non 49,3) e senza errori dei decimali binari',
);
eq(
  [
    numText(68.9),
    numText(100),
    numText(0.1 + 0.2),
    numText(70),
    numText(null),
    numText(NaN),
    numText(-3.5),
    numText(1234.5),
  ],
  ['68,9', '100', '0,3', '70', '', '', '-3,5', '1234,5'],
  'testo dei campi: virgola italiana, nessuno zero finale e nessun arrotondamento (100 resta 100)',
);
eq(
  [
    fmtVal(82.45, 1),
    fmtVal(82, 0),
    fmtVal(0.8666, 2),
    fmtVal(null),
    fmtDelta(-3.1),
    fmtDelta(2),
    fmtDelta(0),
    fmtDelta(null),
  ],
  ['82,5', '82', '0,87', '', '−3,1', '+2,0', '0,0', ''],
  'formato italiano: virgola, segno meno vero, niente «+» per lo zero',
);

// ---------- una riga = un giorno; più misure dello stesso giorno stanno insieme
const T = 1_700_000_000_000;
let m = emptyMeas();
ok(!hasMeas(m) && !hasMeas(null), 'senza controlli non c’è andamento');
m = upsertRow(m, { d: '2026-01-10', v: { peso: '84,6', vita: 96, fianchi: 104 } }, T);
m = upsertRow(m, { d: '2026-03-10', v: { peso: 82.1, vita: 93 } }, T + 1);
m = upsertRow(m, { d: '2026-02-10', v: { peso: 83.4, vita: '94,5' } }, T + 2);
eq(
  m.rows.map((r) => r.d),
  ['2026-01-10', '2026-02-10', '2026-03-10'],
  'i controlli stanno in ordine di data anche se inseriti alla rinfusa',
);
const nrows = m.rows.length;
m = upsertRow(m, { d: '2026-03-10', v: { grasso: 24.8, peso: 82.3 } }, T + 3);
ok(m.rows.length === nrows, 'un secondo inserimento dello stesso giorno non crea una riga in più');
eq(
  m.rows[2].v,
  { peso: 82.3, vita: 93, grasso: 24.8 },
  'i valori dello stesso giorno si uniscono (il nuovo vince, gli altri restano)',
);
m = upsertRow(m, { d: '2026-03-10', v: { vita: '' } }, T + 4);
ok(m.rows[2].v.vita === undefined && m.rows[2].v.peso === 82.3, 'un valore lasciato vuoto toglie solo quella voce');
const id = m.rows[0].id;
m = upsertRow(m, { id, d: '2026-01-11', v: { peso: 84.9 }, n: 'dopo le feste' }, T + 5);
eq(
  [m.rows[0].d, m.rows[0].v, m.rows[0].n, m.rows[0].id],
  ['2026-01-11', { peso: 84.9 }, 'dopo le feste', id],
  'modificando un controllo con il suo id si sostituisce la riga (data, valori, nota)',
);
const before = JSON.stringify(m);
ok(JSON.stringify(upsertRow(m, { d: 'ieri', v: { peso: 80 } })) === before, 'una data non valida non cambia nulla');
ok(
  upsertRow(emptyMeas(), { d: '2026-01-01', v: { peso: 'boh' } }).rows.length === 0,
  'una riga senza nessun valore né nota non viene creata',
);
ok(upsertRow(emptyMeas(), { d: '2026-01-01', v: {}, n: 'solo una nota' }).rows.length === 1, 'ma con una nota sola sì');
m = removeRow(m, m.rows[1].id, T + 6);
eq(
  m.rows.map((r) => r.d),
  ['2026-01-11', '2026-03-10'],
  'eliminare un controllo toglie solo quella riga',
);

// ---------- serie, valori calcolati, variazioni
m = upsertRow(emptyMeas(), { d: '2026-01-10', v: { peso: 90, vita: 100, fianchi: 105, grasso: 30 } }, T);
m = upsertRow(m, { d: '2026-02-10', v: { peso: 87, vita: 96, fianchi: 104, grasso: 28 } }, T + 1);
m = upsertRow(m, { d: '2026-03-10', v: { peso: 85.5, vita: 94 } }, T + 2);
const ctx = { height: 175 };
eq(
  seriesOf(m, 'peso').map((x) => x.v),
  [90, 87, 85.5],
  'serie del peso in ordine di data',
);
eq(seriesOf(m, 'grasso').length, 2, 'una voce mancante in qualche controllo non crea buchi inventati');
ok(
  Math.abs(valueOf(m.rows[0], 'bmi', ctx) - 90 / 1.75 ** 2) < 1e-9,
  'BMI = peso / altezza² con l’altezza dell’anamnesi',
);
ok(
  valueOf(m.rows[0], 'bmi', {}) === null && seriesOf(m, 'bmi', {}).length === 0,
  'senza altezza il BMI non si inventa',
);
ok(
  Math.abs(valueOf(m.rows[0], 'whr') - 100 / 105) < 1e-9 && valueOf(m.rows[2], 'whr') === null,
  'rapporto vita/fianchi solo se ci sono entrambi',
);
ok(Math.abs(valueOf(m.rows[0], 'whtr', ctx) - 100 / 175) < 1e-9, 'rapporto vita/altezza');
ok(
  Math.abs(valueOf(m.rows[0], 'magra') - 63) < 1e-9 && valueOf(m.rows[2], 'magra') === null,
  'massa magra stimata = peso × (1 − % grasso), solo se c’è la % di grasso',
);
eq(
  keysWithData(m, ctx),
  ['peso', 'vita', 'fianchi', 'grasso', 'bmi', 'whr', 'whtr', 'magra'],
  'le voci con dati: prima quelle digitate, poi le calcolate, nell’ordine del catalogo',
);
eq(
  keysWithData(m, {}),
  ['peso', 'vita', 'fianchi', 'grasso', 'whr', 'magra'],
  'senza altezza non compaiono BMI e rapporto vita/altezza',
);
const ch = changeOf(seriesOf(m, 'peso'));
ok(
  ch.n === 3 && ch.dFirst === -4.5 && ch.dPrev === -1.5 && Math.abs(ch.pFirst - -5) < 1e-9,
  'variazione dal primo (−4,5 kg, −5%) e dall’ultimo controllo (−1,5 kg)',
);
ok(
  changeOf([]) === null && changeOf(seriesOf(m, 'peso').slice(0, 1)).dFirst === null,
  'con un solo valore non c’è variazione',
);
eq(
  [
    toneOf(metricOf(m, 'sit30'), 3),
    toneOf(metricOf(m, 'tug'), -1.2),
    toneOf(metricOf(m, 'tug'), 1),
    toneOf(metricOf(m, 'peso'), -3),
    toneOf(metricOf(m, 'sit30'), 0),
  ],
  ['good', 'good', 'bad', 'flat', 'flat'],
  'colore delle variazioni: solo dove esiste una direzione giusta (test), mai per il peso',
);
eq(
  [
    outOfRef([70, 99], 105),
    outOfRef([70, 99], 90),
    outOfRef([null, 99], 120),
    outOfRef([70, null], 60),
    outOfRef(null, 5),
  ],
  [true, false, true, true, false],
  'valore fuori dall’intervallo scritto dall’utente (anche con un solo estremo)',
);
ok(
  Math.abs(latestOf(m, 'peso').v - 85.5) < 1e-9 &&
    latestOf(m, 'peso').d === '2026-03-10' &&
    latestOf(null, 'peso') === null &&
    latestOf(emptyMeas(), 'peso') === null,
  'ultimo valore registrato con la sua data',
);

// ---------- obiettivi, intervalli, voci personalizzate
m = setGoal(m, 'peso', '78,5', T + 9);
ok(m.goals.peso === 78.5, 'obiettivo scritto all’italiana');
m = setGoal(m, 'peso', '', T + 10);
ok(!('peso' in m.goals), 'un obiettivo vuoto lo toglie');
m = setRef(m, 'glicemia', '70', '99,5', T + 11);
eq(m.refs.glicemia, [70, 99.5], 'intervallo di riferimento del laboratorio');
m = setRef(m, 'ldl', '', '115', T + 12);
eq(m.refs.ldl, [null, 115], 'basta anche un solo estremo');
m = setRef(m, 'glicemia', '', '', T + 13);
ok(!('glicemia' in m.refs), 'senza estremi l’intervallo si toglie');
{
  const r = addCustom(emptyMeas(), { g: 'lab', label: '  Omocisteina ', unit: 'µmol/L' }, T);
  const r2 = addCustom(r.meas, { g: 'lab', label: 'omocisteina', unit: 'µmol/L' }, T + 1);
  ok(
    r.id && r2.id === r.id && r2.meas.custom.length === 1,
    'la stessa voce personalizzata non si duplica (maiuscole e spazi ignorati)',
  );
  const withVal = upsertRow(r.meas, { d: '2026-02-02', v: { [r.id]: 11.2 } }, T + 2);
  ok(
    metricOf(withVal, r.id).label === 'Omocisteina' && keysWithData(withVal).includes(r.id),
    'la voce personalizzata ha il suo grafico',
  );
  ok(
    metricsOfGroup(withVal, 'lab').some((x) => x.id === r.id) &&
      !metricsOfGroup(withVal, 'test').some((x) => x.id === r.id),
    'compare solo nel suo gruppo',
  );
  ok(addCustom(emptyMeas(), { g: 'test', label: '   ' }).id === null, 'senza nome non si crea');
}

// ---------- dati rovinati o di versioni diverse
{
  const junk = normMeas({
    rows: [
      { id: 'a', d: '2026-05-01', v: { peso: '80,5', vita: 'x', altro: null } },
      { id: 'a', d: '2026-05-02', v: { peso: 70 } },
      { id: 'b', d: 'ieri', v: { peso: 70 } },
      { id: 'c', d: '2026-05-03', v: {} },
      { d: '2026-05-04', v: { peso: 70 } },
      null,
    ],
    goals: { peso: 'x', vita: '80' },
    refs: { glicemia: [70], ldl: 'boh', tg: [null, null] },
    custom: [
      { id: 'k1', label: '', g: 'lab' },
      { id: 'k2', label: 'Test mio', g: 'sconosciuto', better: 'su' },
    ],
  });
  eq(
    junk.rows.map((r) => [r.id, r.v]),
    [['a', { peso: 80.5 }]],
    'righe senza data valida, senza id, doppie o vuote vengono scartate; i valori non numerici no',
  );
  eq(
    [junk.goals, junk.refs],
    [{ vita: 80 }, { glicemia: [70, null] }],
    'obiettivi e intervalli non validi vengono scartati',
  );
  eq(
    junk.custom.map((c) => [c.id, c.g, c.better]),
    [['k2', 'body', '']],
    'voci personalizzate: senza nome si scartano, gruppo e direzione non previsti tornano a valori sicuri',
  );
  ok(
    normMeas('boh').rows.length === 0 &&
      normMeas(undefined).custom.length === 0 &&
      normMeas(JSON.parse('[]')).rows.length === 0,
    'un file vecchio o rovinato non rompe nulla',
  );
}

// ---------- unione di due copie dello stesso paziente
{
  const a = upsertRow(
    upsertRow(emptyMeas(), { d: '2026-01-10', v: { peso: 90 } }, 100),
    { d: '2026-02-10', v: { peso: 88 } },
    200,
  );
  const rowA = a.rows[1];
  let b = normMeas(JSON.parse(JSON.stringify(a)));
  b = upsertRow(b, { id: rowA.id, d: '2026-02-10', v: { peso: 87.5 } }, 300); // corretto su un altro dispositivo, dopo
  b = upsertRow(b, { d: '2026-03-10', v: { peso: 86 } }, 400);
  b = setGoal(b, 'peso', 80, 410);
  const x = mergeMeas(a, b);
  eq(
    x.rows.map((r) => r.v.peso),
    [90, 87.5, 86],
    'le righe si sommano e, per la stessa riga, vince la modifica più recente',
  );
  ok(x.goals.peso === 80 && x.u === 410, 'obiettivi: vince la copia modificata per ultima');
  eq(
    mergeMeas(b, a).rows.map((r) => r.v.peso),
    [90, 87.5, 86],
    'il risultato non dipende dall’ordine',
  );
  ok(
    mergeMeas(null, a).rows.length === 2 && mergeMeas(a, undefined).rows.length === 2 && mergeMeas(null, null) === null,
    'se una copia manca resta l’altra',
  );
}

// ---------- esami del sangue: un intervallo per ogni esame, e quelli fuori intervallo vengono segnalati
{
  const labs = METRICS.filter((m) => m.g === 'lab');
  const senza = labs.filter((m) => !LAB_REFS[m.id] && !(LAB_REFS_SEX.M[m.id] && LAB_REFS_SEX.F[m.id])).map((m) => m.id);
  eq(senza, [], 'ogni esame ha un intervallo di riferimento (generico o per sesso)');
  ok(
    labs.every((m) => {
      const r = labRef(null, m.id, 'M') || labRef(null, m.id, 'F');
      return r && (r[0] == null || r[1] == null || r[0] < r[1]);
    }),
    'gli intervalli sono coerenti (minimo < massimo)',
  );
  eq(
    [labRef(null, 'emo', 'M'), labRef(null, 'emo', 'F'), labRef(null, 'emo', '')],
    [
      [13.5, 17.5],
      [12, 15.5],
      [12, 17.5],
    ],
    'emoglobina: intervallo per uomo, donna e, senza sesso, generico',
  );
  eq(
    [labRef(null, 'testo', ''), labRefText(null, 'testo', ''), labRefText(null, 'testo', 'F')],
    [null, 'M 250–900 · F 15–70', '15–70'],
    'testosterone senza sesso: si mostrano i due intervalli, nessun allarme',
  );
  eq(
    labRef({ refs: { emo: [11, 16] } }, 'emo', 'M'),
    [11, 16],
    'l’intervallo indicato per il paziente vince su quello per sesso',
  );
  let mm = upsertRow(emptyMeas(), { d: '2026-01-10', v: { glicemia: 112, hdl: 45, emo: 14, testo: 20 } }, T);
  mm = upsertRow(mm, { d: '2026-03-10', v: { glicemia: 92, hdl: 45, ferr: 20 } }, T + 1);
  eq(
    labAlerts(mm, 'F').map((a) => [a.id, a.dir]),
    [['hdl', 'basso']],
    'donna: HDL 45 è basso (< 50); ferritina 20 e testosterone 20 sono nella norma per lei; la glicemia conta l’ultimo referto (92)',
  );
  eq(
    labAlerts(mm, 'M').map((a) => [a.id, a.dir]),
    [
      ['ferr', 'basso'],
      ['testo', 'basso'],
    ],
    'uomo: HDL 45 va bene (≥ 40), ferritina 20 e testosterone 20 sono bassi',
  );
  eq(
    labAlerts(mm, '').map((a) => a.id),
    [],
    'senza sesso gli esami che ne dipendono non danno allarmi (ferritina generica 15–300 è ok), HDL generico ≥ 40 è ok',
  );
}

// ---------- lettura dal registro (dieta e schede leggono solo ciò che serve)
{
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => (store[k] = String(v)),
  };
  const mm = upsertRow(emptyMeas(), { d: '2026-04-01', v: { peso: 71.2 } }, T);
  store[REG_KEY] = JSON.stringify([
    { id: 'p1', surname: 'Rossi', first: 'Mario', meas: mm },
    { id: 'p2', surname: 'Bianchi', first: 'Anna' },
  ]);
  ok(
    latestOf(measOfName('  ROSSI   mario '), 'peso').v === 71.2,
    'si trova il paziente per «Cognome Nome» (maiuscole e spazi ignorati)',
  );
  ok(
    measOfName('Bianchi Anna') === null && measOfName('Verdi Luca') === null && measOfName('') === null,
    'chi non ha controlli o non esiste dà «niente»',
  );
  store[REG_KEY] = '{non è json';
  ok(measOfName('Rossi Mario') === null, 'un registro rovinato non fa errori');
}

// ---------- controllo aperto dalla scheda «Controllo»: la riga resta anche se ancora vuota (la sua colonna è già nelle Misurazioni)
{
  let mk = upsertRow(emptyMeas(), { d: '2026-11-24', v: {}, n: '', q: {}, k: 1 });
  ok(mk.rows.length === 1 && mk.rows[0].k === 1, 'controllo vuoto aperto: la riga c’è');
  ok(normMeas(JSON.parse(JSON.stringify(mk))).rows.length === 1, 'e sopravvive al salvataggio e alla rilettura');
  ok(
    upsertRow(emptyMeas(), { d: '2026-11-24', v: {}, n: '', q: {} }).rows.length === 0,
    'senza il segno, una riga vuota continua a sparire',
  );
  mk = upsertRow(mk, { d: '2026-11-24', v: { peso: 80 } });
  ok(
    mk.rows.length === 1 && mk.rows[0].k === 1 && mk.rows[0].v.peso === 80,
    'le misure della stessa data entrano nella stessa riga',
  );
  mk = upsertRow(mk, { id: mk.rows[0].id, d: '2026-11-24', v: mk.rows[0].v, n: '', q: { g2: 'si' }, k: 1 });
  ok(
    mk.rows[0].q.g2 === 'si' && mk.rows[0].v.peso === 80,
    'le risposte del colloquio si aggiungono senza toccare le misure',
  );
}

// ultima visita: la misurazione più recente con qualcosa dentro, non oltre oggi
{
  const mv = {
    rows: [
      { d: '2026-05-01', v: { peso: 80 } },
      { d: '2026-09-10', q: { g1: 'si' } },
      { d: '2026-11-01', k: 1 },
      { d: '2027-01-01', v: { peso: 79 } },
    ],
  };
  eq(
    lastVisitOf(mv, '2026-11-30'),
    '2026-09-10',
    'ultima visita: conta il colloquio, non il controllo vuoto né la data futura',
  );
  eq(lastVisitOf({ rows: [] }, '2026-11-30'), '', 'ultima visita: nessuna misurazione');
  eq(lastVisitOf(null, '2026-11-30'), '', 'ultima visita: paziente senza misurazioni');
}

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto ok');
process.exit(bad ? 1 : 0);
