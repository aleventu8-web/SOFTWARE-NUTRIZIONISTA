// Fatturato (studio/src/fatturato.js): numeri scritti in vari modi, conto dell'anno (forfettario e cassa), minimi, contributi dedotti,
// passaggio al 15% dopo cinque anni, proiezione, file vecchi o rovinati. Con le regole di un foglio fatto a mano i conti tornano identici.
import { DATA_KEYS, SYNC_KEYS, LIB_KEYS } from '../studio/src/data.js';
import {
  FATT_KEY,
  parseEuro,
  fmtEur,
  normFatt,
  calcYear,
  projectYear,
  rateFor,
  setMonth,
  addItem,
  setItem,
  dropItem,
  addYear,
  setTax,
  yearOf,
  yearsOf,
  speseByKind,
  DEFAULT_TAX,
  SOGLIA_FORF,
} from '../studio/src/fatturato.js';

let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;

// ---- numeri come li scrive una persona
ok(
  parseEuro('2.857') === 2857 &&
    parseEuro('2857,50') === 2857.5 &&
    parseEuro('€ 1.200') === 1200 &&
    parseEuro('1200.5') === 1200.5,
  'importi: «2.857», «2857,50», «€ 1.200», «1200.5»',
);
ok(
  parseEuro('') === null && parseEuro('abc') === null && parseEuro('-5') === null && parseEuro(0) === 0,
  'vuoto, testo e negativi non valgono; lo zero sì',
);
ok(fmtEur(27121) === '27.121 €' && fmtEur(1858.57, 2) === '1.858,57 €', 'formato italiano: «27.121 €», «1.858,57 €»');

// ---- un anno come quello di un foglio di calcolo fatto a mano: 12 mesi + extra
const m2025 = [0, 433, 144, 308, 519, 380, 414, 515, 731, 601, 226, 505];
const m2026 = [2857, 719, 1462, 2847, 1883, 3030, 1931, 1705, 4074, 3381, null, null];
let f = normFatt(null);
m2025.forEach((v, i) => {
  f = setMonth(f, 2025, i, v);
});
m2026.forEach((v, i) => {
  f = setMonth(f, 2026, i, v);
});
f = addItem(f, 2025, 'extra', { t: 'Extra', v: 300 });
f = addItem(f, 2026, 'extra', { t: 'Extra', v: 3232 });
ok(
  JSON.stringify(yearsOf(f)) === '["2025","2026"]' && yearOf(f, 2026).m[10] === null,
  'anni e mesi vuoti (novembre e dicembre 2026 non ancora scritti)',
);

// le stesse regole del foglio: 4% sugli incassi, nessun minimo, maternità 136 €, contributi non dedotti dal reddito
const foglio = { ...DEFAULT_TAX, incl4: false, deduct: false, mat: 136, soggMin: 0, integrMin: 0 };
const a = calcYear(yearOf(f, 2025), foglio, 2025);
ok(
  a.F === 4776 && a.E === 300 && a.total === 5076,
  `2025: fatturato 4.776 €, extra 300 €, totale 5.076 € (${a.F}, ${a.E}, ${a.total})`,
);
ok(
  near(a.RL, 3725.28) && near(a.IS, 186.26) && near(a.SO, 558.79) && near(a.I, 191.04) && a.MAT === 136,
  '2025: reddito 3.725,28 · imposta 186,26 · soggettivo 558,79 · integrativo 191,04 · maternità 136',
);
ok(near(a.N, 4003.91) && near(a.perMonth, 333.66), `2025: netto 4.003,9 € e 333,7 € al mese (${a.N}, ${a.perMonth})`);
const b = calcYear(yearOf(f, 2026), foglio, 2026);
ok(
  b.F === 23889 && b.total === 27121 && near(b.T, 4818.24) && near(b.N, 22302.76) && near(b.perMonth, 1858.56),
  `2026: 23.889 € → tasse e contributi 4.818,24 €, netto 22.302,8 €, 1.858,6 € al mese (${b.T}, ${b.N})`,
);

// ---- impostazioni di serie: 4% già dentro gli incassi, minimi ENPAB, contributi dedotti, maternità 2026
const c = calcYear(yearOf(f, 2026), DEFAULT_TAX, 2026);
ok(
  near(c.I, (23889 * 4) / 104) && near(c.C, 23889 / 1.04) && near(c.RL, (23889 / 1.04) * 0.78),
  'di serie: il 4% è dentro gli incassi (integrativo = 4/104), reddito sul resto',
);
ok(
  near(c.IMP, c.RL - c.SO - c.MAT) && near(c.IS, c.IMP * 0.05),
  'di serie: soggettivo e maternità si sottraggono dal reddito prima dell’imposta al 5%',
);
ok(c.T < b.T && c.N > b.N, `di serie le tasse stimate sono più basse del foglio (${c.T} < ${b.T})`);
const d = calcYear(yearOf(f, 2025), DEFAULT_TAX, 2025);
ok(
  d.SO === 1309 && d.soggAtMin && d.I === Math.max(d.I, 106),
  `2025 con poco fatturato: si paga il soggettivo minimo (1.309 €, ${d.SO})`,
);
const vuoto = calcYear(yearOf(f, 2030), DEFAULT_TAX, 2030);
ok(vuoto.F === 0 && vuoto.T === 0 && vuoto.N === 0, 'un anno senza incassi non ha né minimi né tasse');

// ---- spese extra: tolgono dal netto, non dalle tasse (nel forfettario non si scaricano)
let g = addItem(f, 2026, 'spese', { t: 'Corso', v: 400, k: 'formazione' });
g = addItem(g, 2026, 'spese', { t: 'Annunci', v: 150, k: 'mkt' });
const e = calcYear(yearOf(g, 2026), DEFAULT_TAX, 2026);
ok(
  e.S === 550 && near(e.T, c.T) && near(e.N, c.N - 550),
  'le spese extra tolgono dal netto ma non cambiano tasse e contributi',
);
ok(
  JSON.stringify(speseByKind(yearOf(g, 2026)).map((x) => x.k)) === '["formazione","mkt"]',
  'spese per categoria, dalla più alta',
);
const id = yearOf(g, 2026).spese[0].id;
g = setItem(g, 2026, 'spese', id, { v: 100 });
ok(calcYear(yearOf(g, 2026), DEFAULT_TAX, 2026).S === 250, 'una spesa modificata');
g = dropItem(g, 2026, 'spese', id);
ok(yearOf(g, 2026).spese.length === 1, 'una spesa tolta');

// ---- extra: compensi sportivi a parte
g = addItem(g, 2026, 'extra', { t: 'ASD', v: 6000, k: 'sport' });
const s = calcYear(yearOf(g, 2026), DEFAULT_TAX, 2026);
ok(
  s.sport === 6000 && s.E === 9232 && near(s.T, c.T),
  'gli extra (anche i compensi sportivi) non sono tassati e si sommano al netto',
);

// ---- aliquota: 5% nei primi cinque anni dall'apertura, poi 15%
const t5 = { ...DEFAULT_TAX, start: '2024' };
ok(
  rateFor(2028, t5) === 5 &&
    rateFor(2029, t5) === 15 &&
    rateFor(2029, DEFAULT_TAX) === 5 &&
    rateFor(2029, { ...t5, rate: 15 }) === 15,
  'aperta nel 2024: 5% fino al 2028, dal 2029 15% (senza anno resta quella scelta)',
);

// ---- proiezione dell'anno in corso
ok(
  projectYear(yearOf(f, 2026), 9) === Math.round((23889 / 10) * 12 * 100) / 100,
  'proiezione: media dei mesi scritti × 12',
);
ok(projectYear(yearOf(f, 2026), 0) === null, 'con un solo mese scritto non si proietta');
ok(SOGLIA_FORF === 85000, 'soglia del forfettario 85.000 €');

// ---- file vecchi o rovinati, impostazioni fuori misura
const sporco = normFatt({
  years: { 2025: { m: ['1.000', 'x', null, 5], extra: [{ v: 'abc' }, { v: '10', k: 'boh' }] }, abc: {}, 1800: {} },
  tax: { coeff: 500, rate: 'x', start: '20', mat: -1 },
});
ok(
  JSON.stringify(Object.keys(sporco.years)) === '["2025"]' &&
    sporco.years['2025'].m[0] === 1000 &&
    sporco.years['2025'].m[1] === null &&
    sporco.years['2025'].m[3] === 5,
  'anni e mesi non validi scartati',
);
ok(
  sporco.years['2025'].extra.length === 1 && sporco.years['2025'].extra[0].k === 'altro',
  'voci senza importo scartate, categoria sconosciuta → «Altro»',
);
ok(
  sporco.tax.coeff === 78 && sporco.tax.rate === 5 && sporco.tax.start === '' && sporco.tax.mat === 103.29,
  'impostazioni fuori misura → valori di serie',
);
const t2 = setTax(f, { soggMin: 654.5, incl4: false });
ok(t2.tax.soggMin === 654.5 && t2.tax.incl4 === false && t2.tax.deduct === true, 'impostazioni cambiate una per volta');
ok(addYear(f, 2027).years['2027'] && addYear(f, 'xx') === f, 'anno aggiunto; anno non valido ignorato');

// ---- privacy: il fatturato è un dato personale (dispositivo e copie protette), mai nella libreria né nello spazio del programma
ok(
  DATA_KEYS.includes(FATT_KEY) && !SYNC_KEYS.includes(FATT_KEY) && !LIB_KEYS.includes(FATT_KEY),
  'PRIVACY: fatturato tra i dati personali, mai nella libreria né nel programma (db)',
);

console.log(fails ? `fatturato: ${fails} controlli falliti` : 'fatturato: tutto ok');
process.exit(fails ? 1 : 0);
