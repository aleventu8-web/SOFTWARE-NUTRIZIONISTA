// Fabbisogno energetico: src/energy.js riproduce il foglio «ANAMNESI - software» (basale = media di Harris-Benedict e Mifflin, TEF/NEAT 10 %, passi, sport = MET·kg·h·freq, obiettivo kg/mese·7000/30).
import {
  harrisBenedict,
  mifflin,
  bmrOf,
  energyOf,
  normEnergy,
  hasEnergy,
  waterOf,
  leucineOf,
  SPORTS,
  SPORT_BY,
  num,
} from '../src/energy.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const near = (a, b, tol = 0.01) => a != null && Math.abs(a - b) <= tol;

// valori di controllo del foglio con altezza e peso a zero, età 30
ok(
  near(harrisBenedict('M', 0, 0, 30), -136.2, 0.05) && near(harrisBenedict('F', 0, 0, 30), 514.8, 0.05),
  'Harris-Benedict: -136,2 uomo e 514,8 donna (come nel foglio vuoto)',
);
ok(
  near(mifflin('M', 0, 0, 30), -145) && near(mifflin('F', 0, 0, 30), -311),
  'Mifflin-St Jeor: -145 uomo e -311 donna (come nel foglio vuoto)',
);
const b0 = bmrOf('M', 0, 0, 30);
ok(near(b0.avg, -140.6, 0.05) && near(b0.avg * 0.1, -14.06, 0.01), 'basale -141 e quota TEF/NEAT -14 (foglio vuoto)');
ok(near(-(2 * 7000) / 30, -466.67, 0.01), 'obiettivo: 2 kg/mese = -467 kcal/giorno');

// uomo 30 anni, 180 cm, 80 kg, 8000 passi, palestra 1 h × 3, perdita 1 kg/mese, proteine 1,8 g/kg
const en = normEnergy({ loss: '1', prot: '1,8', steps: '8000', sport: { palestra: { h: '1', f: '3' } } });
const r = energyOf({ sex: 'M', age: 30, kg: 80, cm: 180, en });
ok(r.ok && r.missing.length === 0, 'dati completi');
ok(
  near(r.bmr.hb, 1864.545, 0.001) && near(r.bmr.mif, 1780, 0.001) && near(r.bmr.avg, 1822.2725, 0.001),
  'basale: HB 1864,5 · Mifflin 1780 · media 1822,3',
);
ok(
  near(r.tef, 182.227, 0.001) && near(r.walk.steps, 360, 0.001) && near(r.walk.total, 360, 0.001),
  'TEF/NEAT 182 kcal · 8000 passi = 360 kcal',
);
ok(
  r.rows.length === 1 && near(r.rows[0].week, 1440, 0.001) && near(r.sportDay, 205.714, 0.001),
  'palestra: 6 MET × 80 kg × 1 h × 3 = 1440 kcal/sett (206 al giorno)',
);
ok(
  near(r.maintenance, 2570.214, 0.001) && near(r.goal, -233.333, 0.001) && near(r.target, 2336.881, 0.001),
  'mantenimento 2570 · obiettivo -233 · fabbisogno 2337 kcal',
);
ok(
  near(r.prot.g, 144) && near(r.prot.kcal, 576) && near(r.prot.pct, (576 / r.target) * 100, 0.001),
  'proteine: 1,8 g/kg × 80 = 144 g (576 kcal)',
);
ok(
  r.fatDefault === true && r.fatPct === 30 && near(r.fat.kcal, 701.064, 0.001) && near(r.fat.g, 77.896, 0.001),
  'grassi: senza altra indicazione il 30 % delle kcal (segnalato come valore predefinito)',
);
ok(
  near(r.carb.kcal, 1059.816, 0.001) && near(r.carb.g, 264.954, 0.001) && near(r.carb.simple, 52.991, 0.001),
  'carboidrati = il resto (265 g), di cui semplici il 20 % (53 g)',
);
ok(
  near(r.fatSplit.sat, 25.965, 0.001) &&
    near(r.fatSplit.mono, 38.948, 0.001) &&
    near(r.fatSplit.poly, 12.983, 0.001) &&
    near(r.fatSplit.sat + r.fatSplit.mono + r.fatSplit.poly, r.fat.g, 0.0001),
  'grassi saturi : mono : poli = 2 : 3 : 1',
);
ok(
  near(r.prot.kcal + r.fat.kcal + r.carb.kcal, r.target, 0.001) &&
    near(r.prot.pct + r.fat.pct + r.carb.pct, 100, 0.001),
  'le percentuali dei macro sommano 100 %',
);
ok(
  near(r.water.lo, 2.4) && near(r.water.hi, 3.2) && near(r.leucine, 3.6),
  'acqua 2,4–3,2 L (30–40 ml/kg) · leucina 3,6 g a pasto',
);
ok(
  near(waterOf(90).lo, 2.7) && near(waterOf(90).hi, 3.6) && waterOf(0) === null && leucineOf(0) === null,
  'acqua per 90 kg = 2,7–3,6 L (come nel foglio)',
);
ok(
  r.parts.length === 4 &&
    near(
      r.parts.reduce((s, p) => s + p.pct, 0),
      100,
      0.001,
    ) &&
    near(r.parts[0].kcal, r.bmr.avg),
  'ripartizione del dispendio: basale, TEF/NEAT, cammino, sport (somma 100 %)',
);
ok(r.warn.length === 0, 'nessun avviso per un caso regolare');

// la donna usa i coefficienti suoi
const rf = energyOf({ sex: 'F', age: 35, kg: 65, cm: 165, en: normEnergy({}) });
ok(
  near(rf.bmr.hb, 1418.228, 0.001) && near(rf.bmr.mif, 1345.25, 0.001) && near(rf.bmr.avg, 1381.739, 0.001),
  'donna 35 anni, 165 cm, 65 kg: HB 1418 · Mifflin 1345',
);
ok(
  rf.prot && rf.prot.g === undefined && rf.carb === undefined,
  'senza proteine g/kg i macro non si calcolano (non si inventa)',
);
ok(
  near(rf.target, rf.maintenance, 0.0001) && near(rf.target, rf.bmr.avg + rf.tef, 0.0001),
  'senza movimento né obiettivo: basale + TEF/NEAT',
);

// aumento di peso: segno positivo
const gain = energyOf({ sex: 'M', age: 30, kg: 80, cm: 180, en: normEnergy({ gain: '0,5' }) });
ok(
  near(gain.goal, (0.5 * 7000) / 30, 0.001) && gain.target > gain.maintenance,
  'aumento 0,5 kg/mese = +117 kcal/giorno',
);
const both = energyOf({ sex: 'M', age: 30, kg: 80, cm: 180, en: normEnergy({ gain: '1', loss: '1' }) });
ok(
  near(both.goal, 0) && both.warn.some((w) => w.id === 'both'),
  'perdita e aumento insieme si annullano: avviso (come nel foglio, dove le due righe si sommano)',
);

// cammino: passi, km e minuti si sommano come nel foglio; avviso se più di uno
const walk = energyOf({ sex: 'M', age: 30, kg: 80, cm: 180, en: normEnergy({ steps: '10000', km: '2', walk: '30' }) });
ok(
  near(walk.walk.total, 450 + 120 + 180, 0.001) && walk.warn.some((w) => w.id === 'walk'),
  'passi 0,045 + km 60 + minuti 6 (somma) con avviso di possibile doppio conteggio',
);

// dati mancanti
const miss = energyOf({ sex: '', age: 0, kg: 0, cm: 0, en: normEnergy({ loss: '2' }) });
ok(
  !miss.ok && ['sesso', 'età', 'altezza', 'peso'].every((m) => miss.missing.includes(m)) && miss.bmr === undefined,
  'mancano sesso, età, altezza, peso → nessun numero',
);
ok(near(miss.goal, -466.667, 0.001), 'l’obiettivo si legge anche senza gli altri dati');
const miss2 = energyOf({ sex: 'M', age: 30, kg: 0, cm: 180, en: normEnergy({}) });
ok(!miss2.ok && miss2.missing.join() === 'peso', 'manca solo il peso');

// avvisi di prudenza
const low = energyOf({ sex: 'F', age: 35, kg: 65, cm: 165, en: normEnergy({ loss: '4' }) });
ok(low.target < low.bmr.avg && low.warn.some((w) => w.id === 'low'), 'fabbisogno sotto il basale: avviso');
const preg = energyOf({ sex: 'F', age: 30, kg: 65, cm: 165, en: normEnergy({ loss: '2' }), conds: ['gravidanza'] });
ok(
  preg.warn.some((w) => w.id === 'preg'),
  'in gravidanza un deficit calorico è segnalato',
);
const dca = energyOf({ sex: 'F', age: 30, kg: 65, cm: 165, en: normEnergy({ loss: '1' }), conds: ['dca'] });
ok(
  dca.warn.some((w) => w.id === 'dca'),
  'con disturbi alimentari un deficit è segnalato',
);
const ren = energyOf({ sex: 'M', age: 50, kg: 80, cm: 175, en: normEnergy({ prot: '2' }), conds: ['renale'] });
ok(
  ren.warn.some((w) => w.id === 'ren'),
  'proteine alte con una malattia renale: avviso',
);
const neg = energyOf({ sex: 'M', age: 30, kg: 80, cm: 180, en: normEnergy({ prot: '5', fat: '60' }) });
ok(
  neg.carb.kcal < 0 && neg.warn.some((w) => w.id === 'carb'),
  'proteine e grassi oltre il fabbisogno: carboidrati negativi segnalati',
);

// altre attività
const extra = energyOf({
  sex: 'M',
  age: 30,
  kg: 80,
  cm: 180,
  en: normEnergy({ extra: [{ n: 'Arrampicata', met: '7,5', h: '2', f: '1' }] }),
});
ok(
  extra.rows.length === 1 && extra.rows[0].label === 'Arrampicata' && near(extra.rows[0].week, 7.5 * 80 * 2 * 1, 0.001),
  'attività aggiuntiva con MET scelto da te',
);

// catalogo sport del foglio
ok(
  SPORTS.length === 13 &&
    SPORT_BY.palestra.met === 6 &&
    SPORT_BY.danza.met === 5.5 &&
    SPORT_BY.sci.met === 9 &&
    SPORT_BY.trekking.met === 6 &&
    SPORT_BY.ciclo25.met === 10,
  '13 sport con i MET del foglio',
);

// normalizzazione: valori puliti, ignoti scartati
const n = normEnergy({
  loss: '2',
  evil: 'x',
  sport: { palestra: { h: '1', f: '3', zzz: 1 }, inesistente: { h: '9', f: '9' } },
  extra: [null, { n: 'a'.repeat(200), met: '3' }],
});
ok(
  n.loss === '2' &&
    n.evil === undefined &&
    n.sport.palestra &&
    !n.sport.inesistente &&
    n.extra.length === 1 &&
    n.extra[0].n.length === 40,
  'normalizzazione: campi ignoti scartati, testi accorciati',
);
ok(
  !hasEnergy(normEnergy(null)) && hasEnergy({ loss: '1' }) && hasEnergy({ sport: { tennis: { h: '1', f: '1' } } }),
  'si capisce se c’è almeno un dato inserito',
);
ok(
  num('82,4') === 82.4 && num(' 82 ') === 82 && num('a') === null && num('') === null && num(null) === null,
  'numeri scritti a mano',
);

process.exit(bad ? 1 : 0);
