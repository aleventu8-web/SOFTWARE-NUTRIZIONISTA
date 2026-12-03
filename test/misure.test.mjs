// Misurazioni: formule delle pliche (densità → Siri/Brozek), intervalli di riferimento, variazioni fra visite, tendenza del peso, incolla e copia da Excel.
import * as BODY from '../src/body.js';
import { jp7, jp3, brozek } from '../src/body.js';
import { normMeas, upsertRow, valueOf, METRICS, metricOf, heightFrom } from '../src/track.js';
import {
  layoutOf,
  editIds,
  CALC_LAYOUT,
  resolveSeq,
  valueAt,
  fatOf,
  compareRows,
  weightSteps,
  trendOf,
  etaToGoal,
  goalRateMonth,
  reportModel,
  rateOf,
  seriesAt,
  parseClipboard,
  parseDateCell,
  parseNumCell,
  parseDatesOnly,
  resolveLabel,
  planPaste,
  refOf,
  levelOf,
  COMPARE_IDS,
  tableTSV,
  pasteSummary,
  daysBetween,
  addDays,
  spanText,
  fmt,
  fmtSigned,
  itDate,
} from '../src/misure.js';
import { patientCharts } from '../src/measCharts.js';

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
const near = (a, b, tol, msg) =>
  ok(
    a != null && Math.abs(a - b) <= tol,
    `${msg}${a != null && Math.abs(a - b) <= tol ? '' : ` — ottenuto ${a}, atteso ${b}`}`,
  );

// ---------- formule: densità corporea → % di grasso
// Siri = 495/D − 450 · Brozek = 457/D − 414,2 (a D = 1,05: 21,43 % e 21,03 %)
near(brozek(1.05), 457 / 1.05 - 414.2, 1e-9, 'Brozek: 457/D − 414,2');
const skinM = { pl_pet: 10, pl_add: 20, pl_cos: 15, pl_tri: 12, pl_sop: 14, pl_sub: 16, pl_asc: 9 };
const j7 = jp7('M', 30, skinM);
const S7 = 10 + 20 + 15 + 12 + 14 + 16 + 9;
const dc7 = 1.112 - 0.00043499 * S7 + 0.00000055 * S7 * S7 - 0.00028826 * 30;
near(j7.dc, dc7, 1e-12, 'JP7 uomo: densità = 1,112 − 0,00043499·S + 0,00000055·S² − 0,00028826·età');
near(j7.pct, 495 / dc7 - 450, 1e-9, 'JP7: % di grasso con Siri dalla densità');
near(j7.pctB, 457 / dc7 - 414.2, 1e-9, 'JP7: % di grasso con Brozek dalla stessa densità');
ok(Math.abs(j7.pctB - j7.pct) < 1.5, 'Brozek e Siri differiscono di poco (meno di 1,5 punti percentuali)');
ok(
  jp7('M', 30, { pl_pet: 30, pl_add: 40, pl_cos: 35, pl_tri: 30, pl_sop: 32, pl_sub: 33, pl_asc: 28 }).pctB <
    jp7('M', 30, { pl_pet: 30, pl_add: 40, pl_cos: 35, pl_tri: 30, pl_sop: 32, pl_sub: 33, pl_asc: 28 }).pct,
  'con molto grasso (densità sotto 1,06) Brozek è un po’ sotto Siri',
);
const j3 = jp3('M', 30, skinM);
const S3 = 10 + 20 + 15;
near(
  j3.dc,
  1.10938 - 0.0008267 * S3 + 0.0000016 * S3 * S3 - 0.0002574 * 30,
  1e-12,
  'JP3 uomo: pettorale + addominale + coscia',
);
const j3f = jp3('F', 30, { pl_cos: 18, pl_tri: 14, pl_sop: 12 });
near(
  j3f.dc,
  1.0994921 - 0.0009929 * 44 + 0.0000023 * 44 * 44 - 0.0001392 * 30,
  1e-12,
  'JP3 donna: coscia + tricipite + soprailiaca',
);
// Durnin-Womersley non c'è più: né la formula, né la plica del bicipite, né la riga «4 pliche»
ok(!('durnin' in BODY) && !('DW_SITES' in BODY), 'la formula di Durnin-Womersley è stata tolta');
ok(!METRICS.some((x) => x.id === 'pl_bic'), 'la plica del bicipite (serviva solo a Durnin-Womersley) non c’è più');

// ---------- righe della tabella
const lay = (sex) => layoutOf(sex).flatMap((g) => g.ids);
ok(lay('M').includes('torace') && !lay('F').includes('torace'), 'il torace c’è per gli uomini e non per le donne');
ok(lay('').includes('torace'), 'senza sesso indicato il torace resta (si decide quando si sa)');
eq(
  lay('M').slice(0, 7),
  ['altezza', 'peso', 'vita', 'addome', 'fianchi', 'coscia', 'torace'],
  'altezza in testa, poi lo stesso ordine del foglio: peso, vita, addome, fianchi, coscia, petto',
);
ok(editIds('M').filter((id) => id.startsWith('pl_')).length === 7, 'le 7 pliche del foglio, senza il bicipite');
eq(
  CALC_LAYOUT.flatMap((g) => g.ids).filter((id) => /^(jp|dw|dens|sum)/.test(id)),
  ['jp7', 'jp7b', 'jp3', 'jp3b'],
  'sotto la tabella restano solo le % di grasso a 7 e 3 siti: niente somma, densità o Durnin-Womersley',
);
ok(!COMPARE_IDS.includes('sum7'), 'la somma delle pliche non compare nemmeno nel confronto');

// ---------- calcoli per riga
const ctxM = { height: 180, sex: 'M', born: '1990-05-10' };
let m = normMeas(null);
const T = (d, v) => {
  m = upsertRow(m, { d, v });
};
T('2026-01-10', {
  peso: 90,
  vita: 98,
  fianchi: 104,
  pl_pet: 10,
  pl_add: 20,
  pl_cos: 15,
  pl_tri: 12,
  pl_sop: 14,
  pl_sub: 16,
  pl_asc: 9,
});
T('2026-02-07', { peso: 88, vita: 95, fianchi: 103 });
T('2026-03-07', { peso: 86.5, vita: 92, fianchi: 102, grasso: 20 });
const r1 = m.rows[0];
near(
  valueAt(r1, 'jp7', ctxM),
  jp7('M', 35, skinM).pct,
  1e-9,
  'la % di grasso a 7 pliche usa l’età alla data del controllo',
);
ok(
  valueAt(r1, 'dens7', ctxM) === null && valueAt(r1, 'dw4', ctxM) === null,
  'densità corporea e Durnin-Womersley non sono più righe calcolate',
);
near(valueAt(r1, 'jp7b', ctxM), jp7('M', 35, skinM).pctB, 1e-9, 'Brozek disponibile come riga calcolata');
ok(fatOf(r1, ctxM).source === 'stimata', 'senza massa grassa misurata si usa la stima');
ok(
  fatOf(m.rows[2], ctxM).source === 'misurata' && fatOf(m.rows[2], ctxM).pct === 20,
  'la massa grassa misurata ha la precedenza sulla stima',
);
near(valueAt(m.rows[2], 'fatKg', ctxM), 86.5 * 0.2, 1e-9, 'massa grassa in kg = peso × % / 100');
near(valueAt(m.rows[2], 'leanKg', ctxM), 86.5 * 0.8, 1e-9, 'massa magra in kg = peso − massa grassa');
ok(
  valueAt(m.rows[1], 'fatKg', { sex: 'M' }) === null,
  'senza dati per stimare il grasso (niente altezza né pliche), nessun kg inventato',
);
ok(
  valueAt(m.rows[1], 'fatKg', { height: 180, sex: 'M' }) != null,
  'con la vita e l’altezza la stima dalle circonferenze del foglio c’è',
);
ok(
  valueAt(r1, 'jp7', { height: 180, sex: '', born: '1990-05-10' }) === null,
  'senza il sesso le formule delle pliche restano vuote',
);

// ---------- date e testi
eq(
  [
    daysBetween('2026-01-10', '2026-03-07'),
    daysBetween('2026-03-28', '2026-03-29'),
    daysBetween('2026-10-24', '2026-10-26'),
  ],
  [56, 1, 2],
  'differenza in giorni (anche attraverso il cambio dell’ora legale)',
);
eq(addDays('2026-02-27', 3), '2026-03-02', 'somma di giorni oltre fine mese');
eq(
  [spanText(0), spanText(1), spanText(5), spanText(14), spanText(42), spanText(120), spanText(410)],
  ['stesso giorno', '1 giorno', '5 giorni', '2 settimane', '6 settimane', '4 mesi', '1 anno e 1 mese'],
  'durata in parole',
);
eq(
  [fmt(1.25, 1), fmt(-0.04, 1), fmtSigned(-2.04, 1), fmtSigned(1.5, 1), fmtSigned(0.02, 1)],
  ['1,3', '0,0', '−2,0', '+1,5', '0,0'],
  'numeri all’italiana con segno; mai «−0,0»',
);

// ---------- confronto fra due controlli
const cmp = compareRows(m.rows[0], m.rows[2], ctxM);
eq([cmp.days, cmp.weeks], [56, 8], 'confronto: giorni e settimane fra i due controlli');
const cw = cmp.items.find((i) => i.id === 'peso');
near(cw.delta, -3.5, 1e-9, 'confronto: peso −3,5 kg');
near(cw.pct, (-3.5 / 90) * 100, 1e-9, 'confronto: variazione percentuale sul peso iniziale');
near(cmp.rate.perWeek, -3.5 / 8, 1e-9, 'ritmo: kg a settimana');
near(
  cmp.rate.perMonth,
  (-3.5 / 56) * 30,
  1e-9,
  'ritmo: kg al mese (mese da 30 giorni, come l’obiettivo dell’anamnesi)',
);
near(cmp.rate.pctWeek, (((-3.5 / 56) * 7) / 90) * 100, 1e-9, 'ritmo: % del peso a settimana');
ok(!cmp.items.some((i) => i.id === 'torace'), 'misure non rilevate in uno dei due controlli non compaiono');
ok(
  compareRows(m.rows[0], m.rows[2], { ...ctxM, sex: 'F' }).items.every((i) => i.id !== 'torace'),
  'nessun torace nel confronto delle donne',
);
ok(rateOf(1, 0) === null && rateOf(NaN, 5) === null, 'ritmo senza giorni di distanza: nessun valore');

// ---------- peso visita per visita
const st = weightSteps(m);
eq(
  st.map((s) => s.v),
  [90, 88, 86.5],
  'visita per visita: i pesi',
);
eq([st[1].days, st[2].days, st[0].days], [28, 28, null], 'visita per visita: giorni dalla precedente');
near(st[2].delta, -1.5, 1e-9, 'visita per visita: variazione dalla precedente');
near(st[2].fromFirst, -3.5, 1e-9, 'visita per visita: variazione dalla prima');
near(st[2].perWeek, -1.5 / 4, 1e-9, 'visita per visita: kg a settimana');

// ---------- tendenza del peso
ok(
  trendOf([
    { d: '2026-01-01', v: 90 },
    { d: '2026-02-01', v: 88 },
  ]) === null,
  'con due sole pesate non c’è una tendenza',
);
ok(
  trendOf([
    { d: '2026-01-01', v: 90 },
    { d: '2026-01-03', v: 89 },
    { d: '2026-01-05', v: 89 },
  ]) === null,
  'pesate in meno di una settimana: nessuna tendenza',
);
const line = [0, 7, 14, 21, 28].map((k, i) => ({ d: addDays('2026-01-01', k), v: 90 - i }));
const tr = trendOf(line);
near(tr.perWeek, -1, 1e-9, 'tendenza su punti allineati: −1 kg a settimana');
near(tr.r2, 1, 1e-9, 'tendenza: R² = 1 se i punti sono su una retta');
near(tr.at('2026-01-15'), 88, 1e-9, 'la retta di tendenza passa dai punti');
const noisy = trendOf([
  { d: '2026-01-01', v: 90 },
  { d: '2026-01-08', v: 90.5 },
  { d: '2026-01-15', v: 88.5 },
  { d: '2026-01-22', v: 88.7 },
  { d: '2026-01-29', v: 87 },
]);
ok(noisy.perWeek < -0.5 && noisy.perWeek > -1.5, 'tendenza con pesate irregolari: pendenza intermedia');
const eta = etaToGoal(tr, 80, '2026-01-29');
eq(eta && eta.days, 42, 'se il ritmo resta questo: da 86 kg a −1 kg/settimana, 80 kg fra 6 settimane (42 giorni)');
ok(etaToGoal(tr, 95, '2026-01-29') === null, 'obiettivo nella direzione opposta: nessuna previsione');
ok(
  etaToGoal(
    trendOf([
      { d: '2026-01-01', v: 90 },
      { d: '2026-01-08', v: 90 },
      { d: '2026-01-15', v: 90 },
    ]),
    80,
    '2026-01-15',
  ) === null,
  'peso fermo: nessuna previsione',
);
eq(
  [
    goalRateMonth({ loss: '2', gain: '' }),
    goalRateMonth({ loss: '', gain: '1,5' }),
    goalRateMonth({ loss: '', gain: '' }),
    goalRateMonth(null),
  ],
  [-2, 1.5, null, null],
  'obiettivo dell’anamnesi in kg al mese',
);

// ---------- riepilogo
const rep = reportModel(m, ctxM, {});
eq(
  [rep.from, rep.to, rep.days, rep.visits],
  ['2026-01-10', '2026-03-07', 56, 3],
  'riepilogo: periodo e numero di controlli',
);
const tp = rep.tiles.find((t) => t.id === 'peso');
eq([tp.from, tp.to, tp.n, tp.days], [90, 86.5, 3, 56], 'riepilogo: peso dall’inizio a oggi');
ok(
  rep.circ.some((c) => c.id === 'vita') &&
    rep.circ.some((c) => c.id === 'fianchi') &&
    !rep.circ.some((c) => c.id === 'torace'),
  'riepilogo: circonferenze con almeno due valori',
);
ok(rep.usesSkin === true, 'riepilogo: segnala che c’è una stima da pliche');
ok(reportModel(m, ctxM, { from: '2026-02-07' }).visits === 2, 'riepilogo: si può partire da un controllo successivo');
ok(reportModel(normMeas(null), ctxM, {}) === null, 'riepilogo senza controlli: nessun risultato');
// grafici per il paziente: nomi con simboli speciali non rompono né iniettano nulla nell'immagine
{
  const brutto = 'D\'Angelo & <img src=x onerror=alert(1)> "Co"';
  const ch = patientCharts(rep, { studio: brutto, name: brutto });
  ok(
    ch.length >= 4 && ch.every((c) => c.svg.startsWith('<svg') && c.svg.trim().endsWith('</svg>')),
    'grafici per il paziente: almeno 4 immagini SVG complete',
  );
  ok(
    ch.every((c) => !/<img|onerror=alert/i.test(c.svg.replace(/&lt;img[^]*?&gt;/g, ''))) &&
      ch.some((c) => c.svg.includes('&lt;img')),
    'nomi con < > & " sono scritti come testo (escape), non come codice',
  );
  const senza = patientCharts(rep, { studio: 'Studio', name: '', goalWeight: false });
  ok(
    senza.some((c) => c.id === 'peso') && !senza.find((c) => c.id === 'peso').svg.includes('Obiettivo'),
    'peso obiettivo nascosto su richiesta',
  );
}

// ---------- intervalli di riferimento: colori (1 arancione, 2 rosso) e fumetto
{
  const F = { sex: 'F' };
  const M = { sex: 'M' };
  eq(
    [80, 80.1, 88, 88.1].map((v) => levelOf('vita', v, F)),
    [0, 1, 1, 2],
    'vita donna: oltre 80 cm arancione, oltre 88 cm rosso',
  );
  eq(
    [94, 94.1, 102, 102.1].map((v) => levelOf('vita', v, M)),
    [0, 1, 1, 2],
    'vita uomo: oltre 94 cm arancione, oltre 102 cm rosso',
  );
  eq(
    [20.9, 21, 21.9, 22].map((v) => levelOf('braccio', v, F)),
    [2, 1, 1, 0],
    'braccio donna: sotto 21 cm indice di malnutrizione (rosso), 21–22 attenzione',
  );
  eq(levelOf('braccio', 20, M), 2, 'braccio uomo: stessa soglia dell’MNA');
  eq(
    [levelOf('bmi', 15, M), levelOf('bmi', 17, M), levelOf('bmi', 22, M), levelOf('bmi', 27, M), levelOf('bmi', 31, M)],
    [2, 1, 0, 1, 2],
    'BMI: classi dell’OMS',
  );
  eq(
    [levelOf('jp7', 10, M), levelOf('jp7', 18, M), levelOf('jp7', 27, M), levelOf('jp7', 32, M)],
    [1, 0, 1, 2],
    '% di grasso uomo: fascia 12–24 del foglio',
  );
  eq(
    [levelOf('jp3', 12, F), levelOf('jp3', 25, F), levelOf('jp3', 34, F), levelOf('jp3', 42, F)],
    [1, 0, 1, 2],
    '% di grasso donna: fascia 14–32',
  );
  eq([levelOf('whr', 0.79, F), levelOf('whr', 0.82, F), levelOf('whr', 0.9, F)], [0, 1, 2], 'vita/fianchi donna');
  eq(
    [levelOf('pas', 118, M), levelOf('pas', 135, M), levelOf('pas', 150, M), levelOf('pad', 92, M)],
    [0, 1, 2, 2],
    'pressione',
  );
  eq(
    [levelOf('grip', 14, F), levelOf('grip', 22, { sex: 'F', age: 30 }), levelOf('grip', 28, { sex: 'F', age: 30 })],
    [2, 1, 0],
    'dinamometro: sotto 16 kg rosso, sotto l’atteso per età arancione',
  );
  eq(levelOf('vita', 120, {}), 0, 'senza sesso non si colora (si mostrano entrambi gli intervalli nel fumetto)');
  const noSex = refOf('vita', {});
  ok(
    noSex.lines
      .filter((x) => x.h)
      .map((x) => x.h)
      .join() === 'Uomo,Donna',
    'senza sesso il fumetto della vita riporta uomo e donna',
  );
  ok(
    refOf('vita', F).lines.some(
      (x) => x.l === 1 && /80 cm/.test(x.t) && /rischio cardiovascolare moderato/.test(x.t),
    ) && refOf('vita', F).lines.some((x) => x.l === 2 && /88 cm/.test(x.t)),
    'fumetto della vita (donna): 80 e 88 cm con le diciture richieste',
  );
  ok(
    refOf('braccio', F).lines.some((x) => /< 21 cm.*malnutrizione/.test(x.t || '')),
    'fumetto del braccio: indice di malnutrizione sotto 21 cm',
  );
  ok(
    refOf('peso', { sex: 'M', height: 180 }).lines[0].n.includes('59,9') && refOf('peso', {}) === null,
    'fumetto del peso: intervallo per l’altezza (BMI 18,5–25), solo se c’è l’altezza',
  );
  ok(
    ['fianchi', 'pl_tri', 'sum7', 'dw4'].every((id) => refOf(id, F) === null),
    'le voci senza riferimenti non hanno fumetto',
  );
}

// ---------- date incollate (anche nella riga «Misura»)
eq(parseDatesOnly('24/11/2026'), ['2026-11-24'], 'una sola data');
eq(
  parseDatesOnly('Misura\t10/11/2026\t24/11/2026\t01/12/2026'),
  ['2026-11-10', '2026-11-24', '2026-12-01'],
  'riga d’intestazione con «Misura» davanti',
);
eq(
  parseDatesOnly('10/11/2026\n24/11/2026\n10/11/2026'),
  ['2026-11-10', '2026-11-24'],
  'colonna di date, senza doppioni',
);
ok(
  parseDatesOnly('Peso\t90') === null &&
    parseDatesOnly('89,5') === null &&
    parseDatesOnly('Misura\t10/11/2026\n Peso\t90\t88') === null &&
    parseDatesOnly('') === null,
  'numeri e tabelle con valori non sono «solo date»',
);

// ---------- grafici di grasso e massa magra: stessa unità (% o kg) su una scala sola; rapporti nel tempo
{
  const mm = (() => {
    let q = normMeas(null);
    for (const [d, v] of [
      ['2026-01-10', { peso: 90, grasso: 24, vita: 100, fianchi: 104 }],
      ['2026-02-07', { peso: 88, grasso: 22, vita: 97, fianchi: 103 }],
      ['2026-03-07', { peso: 86.5, grasso: 20, vita: 94, fianchi: 102 }],
    ])
      q = upsertRow(q, { d, v });
    return q;
  })();
  const r = reportModel(mm, ctxM, {});
  const pc = patientCharts(r, { studio: 'Studio', name: 'Mario', unit: '%' });
  const kg = patientCharts(r, { studio: 'Studio', name: 'Mario', unit: 'kg' });
  const gm = (arr) => arr.find((c) => c.id === 'grasso-magra');
  ok(
    !!gm(pc) && gm(pc).svg.startsWith('<svg') && gm(pc).svg.trim().endsWith('</svg>'),
    'grasso e massa magra: un solo grafico a linee con almeno due controlli',
  );
  ok(
    (gm(pc).svg.match(/<polyline/g) || []).length === 2 && (gm(kg).svg.match(/<polyline/g) || []).length === 2,
    'due linee nello stesso grafico (una scala sola)',
  );
  ok(
    /Massa magra \(%\)/.test(gm(pc).svg) &&
      /Grasso corporeo \(%\)/.test(gm(pc).svg) &&
      !/Massa magra \(kg\)/.test(gm(pc).svg),
    'unità %: tutte e due le linee sono percentuali',
  );
  ok(
    /Massa magra \(kg\)/.test(gm(kg).svg) &&
      /Massa grassa \(kg\)/.test(gm(kg).svg) &&
      !/Grasso corporeo \(%\)/.test(gm(kg).svg),
    'unità kg: tutte e due le linee sono in chilogrammi',
  );
  ok(
    /−4,0 punti/.test(gm(pc).svg) && /−4,0 punti/.test(gm(pc).svg),
    'in % il titolo dice di quanti punti cambia la composizione',
  );
  ok(
    /kg/.test(gm(kg).svg.match(/<title>[^<]*/)[0]) && /Massa grassa −/.test(gm(kg).svg.match(/<title>[^<]*/)[0]),
    'in kg il titolo dice di quanti kg cambiano grasso e massa magra',
  );
  const comp = (arr) => arr.find((c) => c.id === 'composizione');
  ok(
    /100/.test(comp(pc).svg) && / %<\/text>/.test(comp(pc).svg) && !/% sopra le barre/.test(comp(pc).svg),
    'barre in %: ogni barra è il 100 % del peso',
  );
  ok(/% sopra le barre/.test(comp(kg).svg), 'barre in kg: la % di grasso è scritta sopra');
  ok(
    !pc.some((c) => c.id === 'pliche' || c.id === 'sport'),
    'niente grafico della somma delle pliche né il vecchio grafico a due pannelli',
  );
  ok(
    pc.every((c) => ['peso', 'comp', 'misure'].includes(c.g)),
    'ogni grafico appartiene a un gruppo',
  );
  const wh = pc.find((c) => c.id === 'whtr');
  ok(
    !!wh && /0,50/.test(wh.svg) && /Fascia di riferimento/.test(wh.svg) && /0,60/.test(wh.svg),
    'rapporto vita/altezza nel tempo, con fascia sotto 0,50 e soglia 0,60',
  );
  ok(!!pc.find((c) => c.id === 'whr') && !!pc.find((c) => c.id === 'bmi'), 'anche vita/fianchi e BMI nel tempo');
  ok(
    /oltre 94 cm/.test(pc.find((c) => c.id === 'vita').svg) && /oltre 102 cm/.test(pc.find((c) => c.id === 'vita').svg),
    'la vita mostra le soglie dell’uomo (94 e 102 cm)',
  );
  const uno = patientCharts(
    reportModel(upsertRow(normMeas(null), { d: '2026-01-10', v: { peso: 90, grasso: 24 } }), ctxM, {}),
    { studio: 'S', name: '' },
  );
  ok(!uno.some((c) => c.id === 'grasso-magra'), 'con un solo controllo non si disegna una linea');
  ok(
    !uno.some((c) => ['whtr', 'whr', 'bmi', 'vita'].includes(c.id)),
    'con un solo controllo nessun andamento dei rapporti',
  );
}

// ---------- appunti: separatori, virgole, unità
eq(
  parseClipboard('89,5\t90\r\n91\t\r\n\r\n'),
  [
    ['89,5', '90'],
    ['91', ''],
  ],
  'appunti: tabulazioni, a capo di Windows, righe vuote finali tolte',
);
eq(parseClipboard('"a b"\t5\n'), [['a b', '5']], 'appunti: celle fra virgolette');
eq(
  [
    parseDateCell('24/11/2026'),
    parseDateCell('24-11-26'),
    parseDateCell('4.1.2026'),
    parseDateCell('2026-11-24'),
    parseDateCell('31/02/2026'),
    parseDateCell('89,5'),
    parseDateCell('2026'),
  ],
  ['2026-11-24', '2026-11-24', '2026-01-04', '2026-11-24', null, null, null],
  'date di Excel in vari formati; date impossibili e numeri no',
);
eq(
  [
    parseNumCell('89,5').n,
    parseNumCell('89.5 kg').n,
    parseNumCell('1.234,5').n,
    parseNumCell('−3,2').n,
    parseNumCell('').empty,
    parseNumCell('#NUM!').bad,
    parseNumCell('abc').bad,
  ],
  [89.5, 89.5, 1234.5, -3.2, true, true, true],
  'numeri di Excel: virgola o punto, unità, migliaia, meno tipografico, errori',
);
eq(
  [
    resolveLabel('Petto'),
    resolveLabel('B.flesso'),
    resolveLabel('Vita (cm)'),
    resolveLabel('Subscapolare'),
    resolveLabel('Peso (kg)'),
    resolveLabel('Dinamometro'),
    resolveLabel('boh'),
  ],
  ['torace', 'bflesso', 'vita', 'pl_sub', 'peso', 'grip', null],
  'nomi delle righe del foglio riconosciuti',
);
eq(
  [resolveLabel('Coscia'), resolveLabel('Coscia', { plica: true }), resolveLabel('Addome'), resolveLabel('Addominale')],
  ['coscia', 'pl_cos', 'addome', 'pl_add'],
  '«Coscia» è circonferenza o plica secondo il contesto; addome e addominale sono diversi',
);
ok(resolveLabel('% GRASSO') === null, 'il «% grasso» calcolato del foglio non si scambia per la massa grassa misurata');

const rowsM = editIds('M');
const rowsF = editIds('F');
const cols = ['2026-01-10', '2026-02-07', '2026-03-07'];

// incolla posizionale: una colonna di numeri dalla riga «Peso» della prima data
let pl = planPaste({ text: '89,5\n95\n96\n104\n61', anchor: { row: 1, col: 1 }, rows: rowsM, cols });
eq(pl.mode, 'positional', 'solo numeri: incolla posizionale');
eq(
  pl.writes.map((w) => [w.d, w.id, w.text]),
  [
    ['2026-02-07', 'peso', '89,5'],
    ['2026-02-07', 'vita', '95'],
    ['2026-02-07', 'addome', '96'],
    ['2026-02-07', 'fianchi', '104'],
    ['2026-02-07', 'coscia', '61'],
  ],
  'posizionale: parte dalla cella di partenza e scende',
);
// blocco 3 righe × 2 colonne, celle vuote non cancellano
pl = planPaste({ text: '88\t87\n\t94\n99\t', anchor: { row: 1, col: 0 }, rows: rowsM, cols });
eq(
  pl.writes.map((w) => [w.d, w.id, w.text]),
  [
    ['2026-01-10', 'peso', '88'],
    ['2026-02-07', 'peso', '87'],
    ['2026-02-07', 'vita', '94'],
    ['2026-01-10', 'addome', '99'],
  ],
  'posizionale: blocco a più colonne; le celle vuote non scrivono nulla',
);
// oltre le colonne visibili e oltre l'ultima riga
pl = planPaste({ text: '80\t81\t82\t83', anchor: { row: 0, col: 2 }, rows: rowsM, cols });
eq(
  [pl.count, pl.ignored.overflowCols],
  [1, 3],
  'più colonne di quelle visibili: le eccedenti non si incollano e si segnalano',
);
pl = planPaste({
  text: Array.from({ length: 40 }, (_, i) => 50 + i).join('\n'),
  anchor: { row: rowsM.length - 2, col: 0 },
  rows: rowsM,
  cols,
});
eq([pl.count, pl.ignored.overflowRows], [2, 38], 'più righe di quelle disponibili: le eccedenti si segnalano');
// valori fuori scala e non numerici
pl = planPaste({ text: '890\nabc\n95', anchor: { row: 0, col: 0 }, rows: rowsM, cols });
eq(
  [pl.count, pl.ignored.outOfScale, pl.ignored.nonNumeric],
  [1, 1, 1],
  'valori impossibili (890 kg) o non numerici: scartati e contati',
);

// con le date in alto e i nomi delle righe (come il foglio del professionista): le date nuove diventano colonne
const sheet = [
  'MISURAZIONI ANTROPOMETRICHE',
  'Data\t24/11/2026\t15/12/2026',
  'Età\t30\t#NUM!',
  'Altezza (cm)\t190\t190',
  'Peso (kg)\t89\t87,5',
  'Vita\t92\t90',
  'Addome\t\t95',
  'Fianchi\t100\t',
  'Coscia\t60\t59',
  'Petto\t101\t102',
  'Braccio\t35\t',
  'B.flesso\t38\t',
  'Spalle\t120\t',
  'Polpaccio\t40\t',
  'Avambraccio\t30\t',
].join('\n');
pl = planPaste({ text: sheet, anchor: { row: 0, col: 0 }, rows: rowsM, cols });
eq(pl.mode, 'dated', 'foglio con le date in alto: formato riconosciuto');
eq(pl.newDates, ['2026-11-24', '2026-12-15'], 'le date del foglio diventano nuove colonne');
const get = (d, id) => (pl.writes.find((w) => w.d === d && w.id === id) || {}).text;
eq(
  [
    get('2026-11-24', 'peso'),
    get('2026-12-15', 'peso'),
    get('2026-11-24', 'torace'),
    get('2026-12-15', 'addome'),
    get('2026-11-24', 'addome'),
  ],
  ['89', '87,5', '101', '95', undefined],
  'valori nelle righe giuste (petto → torace, celle vuote ignorate)',
);
eq(
  [get('2026-11-24', 'coscia'), pl.ignored.rows],
  ['60', []],
  'senza nomi di pliche, «Coscia» è la circonferenza; età e altezza (calcolate nel foglio) non sono segnalate',
);
// stesso foglio per una donna: niente torace
pl = planPaste({ text: sheet, anchor: { row: 0, col: 0 }, rows: rowsF, cols, sex: 'F' });
ok(
  !pl.writes.some((w) => w.id === 'torace') && pl.ignored.hidden > 0 && /torace non previsto/.test(pasteSummary(pl)),
  'donna: il torace del foglio non viene incollato e lo si dice',
);
// pliche: «Coscia» diventa la plica perché ci sono nomi di sole pliche
pl = planPaste({
  text: 'Pettorale\t10\nAddominale\t20\nCoscia\t15\nTricipite\t12\nSoprailiaca\t14\nSubscapolare\t16\nAscellare\t9',
  anchor: { row: 0, col: 0 },
  rows: rowsM,
  cols,
});
eq(pl.mode, 'labelled', 'nomi senza date: si parte dalla colonna in cui si incolla');
eq(
  pl.writes.map((w) => w.id),
  ['pl_pet', 'pl_add', 'pl_cos', 'pl_tri', 'pl_sop', 'pl_sub', 'pl_asc'],
  'blocco delle pliche: «Coscia» = plica',
);
ok(
  pl.writes.every((w) => w.d === '2026-01-10'),
  'nomi senza date: va nella colonna di partenza',
);
// registro «una riga per visita»
pl = planPaste({
  text: 'Data\tPeso\tVita\tFianchi\n01/02/2026\t91\t96\t105\n01/03/2026\t89,5\t94\t',
  anchor: { row: 0, col: 0 },
  rows: rowsM,
  cols,
});
eq(pl.mode, 'visits', 'registro con una visita per riga: riconosciuto');
eq(
  pl.writes.map((w) => [w.d, w.id, w.text]),
  [
    ['2026-02-01', 'peso', '91'],
    ['2026-02-01', 'vita', '96'],
    ['2026-02-01', 'fianchi', '105'],
    ['2026-03-01', 'peso', '89,5'],
    ['2026-03-01', 'vita', '94'],
  ],
  'registro: ogni riga è una data',
);
eq(planPaste({ text: '', rows: rowsM, cols }), null, 'appunti vuoti: niente da fare');
ok(
  /Incollati 5 valori in 1 data/.test(
    pasteSummary(planPaste({ text: '1\n2\n3', anchor: { row: 0, col: 0 }, rows: rowsM, cols })),
  ) === false,
  'riepilogo coerente con il numero reale (3 valori, non 5)',
);
ok(
  /Incollati 3 valori in 1 data/.test(
    pasteSummary(planPaste({ text: '80\n90\n100', anchor: { row: 0, col: 0 }, rows: rowsM, cols })),
  ),
  'riepilogo: «Incollati 3 valori in 1 data»',
);

// applicare un piano: i valori finiscono nel record, senza toccare il resto
let mm = normMeas(null);
mm = upsertRow(mm, { d: '2026-01-10', v: { peso: 90, vita: 98 } });
pl = planPaste({
  text: 'Data\t10/01/2026\t07/02/2026\nPeso\t\t88\nVita\t97\t',
  anchor: { row: 0, col: 0 },
  rows: rowsM,
  cols,
});
for (const w of pl.writes) mm = upsertRow(mm, { d: w.d, v: { [w.id]: w.text } });
eq(
  mm.rows.map((r) => [r.d, r.v.peso, r.v.vita]),
  [
    ['2026-01-10', 90, 97],
    ['2026-02-07', 88, undefined],
  ],
  'dopo l’incolla: la vita del 10/01 è aggiornata, il peso non toccato, la nuova data creata',
);

// copia: tabella con intestazione ricopiabile da Excel
const tsv = tableTSV({
  dates: ['2026-01-10', '2026-02-07'],
  ids: ['peso', 'vita'],
  cellText: (d, id) => (id === 'peso' ? (d === '2026-01-10' ? '90' : '88,5') : ''),
});
eq(
  tsv,
  '\t10/01/2026\t07/02/2026\nPeso\t90\t88,5\nVita\t\t',
  'copia della tabella: date, nomi delle righe, celle vuote',
);
// copiare e incollare dà gli stessi valori (andata e ritorno)
const back = planPaste({ text: tsv, anchor: { row: 0, col: 0 }, rows: rowsM, cols: [] });
eq(
  back.writes.map((w) => [w.d, w.id, w.text]),
  [
    ['2026-01-10', 'peso', '90'],
    ['2026-02-07', 'peso', '88,5'],
  ],
  'andata e ritorno: copia → incolla restituisce gli stessi valori',
);
// andata e ritorno COMPLETO: ogni cella di misura (uomo e donna) torna uguale; i risultati calcolati non vengono mai scritti; coscia e plica della coscia restano distinte
{
  const BYM = Object.fromEntries(METRICS.map((x) => [x.id, x]));
  for (const sx of ['M', 'F']) {
    const ids = editIds(sx);
    const dts = ['2026-09-01', '2026-10-01', '2026-11-01'];
    const val = (d, id) =>
      String(
        Math.round(((BYM[id] ? (BYM[id].min + BYM[id].max) / 4 : 20) + dts.indexOf(d) + ids.indexOf(id) / 10) * 10) /
          10,
      ).replace('.', ',');
    const calcIds = CALC_LAYOUT.flatMap((g) => g.ids);
    const txt = tableTSV({
      dates: dts,
      ids: [...ids, ...calcIds],
      cellText: (d, id) => (ids.includes(id) ? val(d, id) : '12,3'),
    });
    for (const grp of ['body', 'skin', '']) {
      const pp = planPaste({ text: txt, anchor: { row: 0, col: 0 }, rows: ids, cols: dts, sex: sx, anchorGroup: grp });
      const got = new Map(pp.writes.map((w) => [`${w.d}|${w.id}`, w.text]));
      const sbagli = [];
      for (const id of ids) for (const d of dts) if (got.get(`${d}|${id}`) !== val(d, id)) sbagli.push(`${d}|${id}`);
      ok(
        !sbagli.length && pp.count === ids.length * dts.length,
        `andata e ritorno completo (${sx}, partenza «${grp || '—'}»): ${pp.count} celle su ${ids.length * dts.length}${sbagli.length ? ` — diverse: ${sbagli.slice(0, 3)}` : ''}`,
      );
      ok(
        pp.writes.every((w) => ids.includes(w.id)) && !pp.ignored.rows.length && pp.ignored.calc === calcIds.length,
        `copia → incolla (${sx}): i ${calcIds.length} risultati calcolati sono ignorati e dichiarati, nessuna riga «non riconosciuta»`,
      );
    }
  }
}
// «Massa grassa» (kg, risultato) non è la % di grasso misurata: non finisce mai nella riga della massa grassa misurata
pl = planPaste({
  text: 'Peso\t90\nMassa grassa\t19,5\nMassa magra\t70,5\nMassa grassa misurata\t21',
  anchor: { row: 0, col: 0 },
  rows: rowsM,
  cols,
});
eq(
  pl.writes.map((w) => [w.id, w.text]),
  [
    ['peso', '90'],
    ['grasso', '21'],
  ],
  '«Massa grassa» (kg) ignorata; «Massa grassa misurata» (%) entra',
);
ok(
  /1? ?righe? di risultati ignorat/.test(pasteSummary(pl)) || /2 righe di risultati ignorate/.test(pasteSummary(pl)),
  'si dice che le righe dei risultati non sono state incollate',
);
// foglio dell'utente: «Coscia» compare due volte (circonferenza e plica) e il titolo delle sezioni non è una riga persa
pl = planPaste({
  text: [
    'MISURAZIONI ANTROPOMETRICHE',
    'Peso\t90',
    'Vita\t95',
    'Fianchi\t100',
    'Coscia\t60',
    'Torace\t105',
    'PLICHE',
    'Pettorale\t10',
    'Tricipite\t12',
    'Addominale\t20',
    'Soprailiaca\t14',
    'Coscia\t18',
    '% grasso\t15',
  ].join('\n'),
  anchor: { row: 0, col: 0 },
  rows: rowsM,
  cols: ['2026-11-24'],
  sex: 'M',
  anchorGroup: 'body',
});
eq(
  Object.fromEntries(pl.writes.map((w) => [w.id, w.text])),
  {
    peso: '90',
    vita: '95',
    fianchi: '100',
    coscia: '60',
    torace: '105',
    pl_pet: '10',
    pl_tri: '12',
    pl_add: '20',
    pl_sop: '14',
    pl_cos: '18',
  },
  'foglio con «Coscia» due volte: la prima è la circonferenza, la seconda la plica',
);
ok(!pl.ignored.rows.length, 'i titoli delle sezioni («MISURAZIONI ANTROPOMETRICHE», «PLICHE») non sono righe perse');
eq(
  [
    resolveSeq(['Coscia', 'Tricipite', 'Soprailiaca'], 'body'),
    resolveSeq(['Coscia', 'Vita'], 'skin'),
    resolveSeq(['Coscia'], 'skin'),
    resolveSeq(['Coscia'], 'body'),
  ],
  [['pl_cos', 'pl_tri', 'pl_sop'], ['coscia', 'vita'], ['pl_cos'], ['coscia']],
  '«Coscia»: la decidono le righe vicine, altrimenti il punto in cui si incolla',
);
eq(
  seriesAt(m, 'peso', ctxM).map((p) => p.v),
  [90, 88, 86.5],
  'serie del peso',
);
eq(itDate('2026-03-07'), '07/03/2026', 'data all’italiana');
void valueOf;

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto ok');
process.exit(bad ? 1 : 0);

// ---------- altezza: riga delle misurazioni (vale l'ultima), con ripiego sull'anamnesi dei pazienti già salvati
{
  let q = normMeas(null);
  eq(heightFrom(q, '172'), 172, 'senza misure vale l’altezza scritta nell’anamnesi (pazienti salvati prima)');
  eq(heightFrom(q, ''), null, 'senza nulla: nessuna altezza');
  q = upsertRow(q, { d: '2026-01-10', v: { altezza: 170, peso: 70 } });
  q = upsertRow(q, { d: '2026-03-10', v: { altezza: 172, peso: 71 } });
  q = upsertRow(q, { d: '2026-04-10', v: { peso: 72 } });
  eq(heightFrom(q, '165'), 172, 'vale l’ultima altezza inserita, anche se l’ultima visita non la ripete');
  ok(valueOf(q.rows[0], 'bmi', { height: heightFrom(q, '') }) > 23.8, 'il BMI usa l’altezza delle misurazioni');
  ok(!!metricOf(q, 'altezza') && METRICS.find((x) => x.id === 'altezza').unit === 'cm', 'altezza è una misura in cm');
  const pl2 = planPaste({
    text: 'Misura\t10/04/2026\nAltezza\t173\nPeso\t72',
    anchor: { row: 1, col: 1 },
    rows: editIds('M'),
    cols: ['2026-04-10'],
  });
  ok(
    pl2.writes.some((w) => w.id === 'altezza' && w.text === '173'),
    'il foglio con la riga «Altezza» la incolla',
  );
}
