// Composizione corporea: le formule di src/body.js riproducono i numeri del foglio «ANAMNESI - software» (7 e 3 pliche, RFM, BMI, proporzioni, forza di presa).
import {
  bmiOf,
  bmiClass,
  weightBand,
  fatClass,
  ageAt,
  jp7,
  jp3,
  faulkner,
  jp7Cautions,
  rfm,
  fatFromWaist,
  fatFromSkin,
  fatMean,
  whr,
  whtr,
  shapeOf,
  proportions,
  volumes,
  gripRef,
  analyse,
  sum7,
  idealWeight,
} from '../src/body.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const near = (a, b, tol = 0.01) => a != null && Math.abs(a - b) <= tol;

// valori di esempio scritti nel foglio (uomo 30 anni, donna 30 anni)
const skinM = { pl_pet: 7.5, pl_add: 13, pl_cos: 12, pl_tri: 8, pl_sop: 10, pl_sub: 12, pl_asc: 12 };
const skinF = { pl_pet: 14, pl_add: 20, pl_cos: 16, pl_tri: 17.5, pl_sop: 17.5, pl_sub: 17.5, pl_asc: 16 };

ok(near(sum7(skinM), 74.5) && near(sum7(skinF), 118.5), 'somma delle 7 pliche (74,5 · 118,5)');
const m7 = jp7('M', 30, skinM);
const f7 = jp7('F', 30, skinF);
ok(
  m7 && near(m7.pct, 10.89, 0.01) && near(m7.dc, 1.074, 0.001),
  `7 pliche uomo = 10,89 % (${m7 && m7.pct.toFixed(2)})`,
);
ok(
  f7 && near(f7.pct, 23.52, 0.05) && near(f7.dc, 1.0454, 0.001),
  `7 pliche donna = 23,52 % (${f7 && f7.pct.toFixed(2)})`,
);
const m3 = jp3('M', 30, skinM);
const f3 = jp3('F', 30, skinF);
ok(
  m3 && near(m3.sum, 32.5) && near(m3.pct, 9.83, 0.01),
  `3 pliche uomo (petto, addome, coscia) = 9,83 % (${m3 && m3.pct.toFixed(2)})`,
);
ok(
  f3 && near(f3.sum, 51) && near(f3.pct, 21.13, 0.05),
  `3 pliche donna (coscia, tricipite, soprailiaca) = 21,13 % (${f3 && f3.pct.toFixed(2)})`,
);
ok(
  jp7('M', 30, { ...skinM, pl_asc: '' }) === null && jp7('M', null, skinM) === null,
  'mancando una plica o l’età non si inventa nulla',
);
ok(jp3('M', 30, { pl_pet: 7.5, pl_add: 13 }) === null, '3 pliche incomplete → nessun risultato');
const fk = faulkner(skinM);
ok(
  fk && near(fk.sum, 8 + 12 + 10 + 13) && near(fk.pct, 0.153 * 43 + 5.783, 0.001),
  'Faulkner (tricipite, sottoscapolare, soprailiaca, addome)',
);

// BMI e intervallo di peso
ok(near(bmiOf(80, 180), 24.69, 0.01) && bmiOf(0, 180) === null && bmiOf(80, 0) === null, 'BMI');
ok(
  bmiClass(18.4) === 'sottopeso' &&
    bmiClass(18.5) === 'normopeso' &&
    bmiClass(25) === 'sovrappeso' &&
    bmiClass(30) === 'obesità' &&
    bmiClass(null) === '',
  'classi di BMI',
);
const wb = weightBand(180);
ok(
  near(wb.min, 59.94, 0.01) && near(wb.max, 81, 0.01) && near(wb.bmi40, 129.6, 0.01),
  'peso con BMI 18,5 · 25 · 40 per 180 cm',
);
ok(
  fatClass('M', 11) === 'sotto' &&
    fatClass('M', 12) === 'normale' &&
    fatClass('M', 24) === 'normale' &&
    fatClass('M', 25) === 'sopra',
  'fasce di grasso uomo 12–24 %',
);
ok(
  fatClass('F', 13) === 'sotto' &&
    fatClass('F', 20) === 'normale' &&
    fatClass('F', 36) === 'sopra' &&
    fatClass('F', null) === '',
  'fasce di grasso donna 14–35 %',
);

// età
ok(
  ageAt('1996-06-01', '2026-11-24') === 30 &&
    ageAt('1996-12-01', '2026-11-24') === 29 &&
    ageAt('', '2026-11-24') === null,
  'età dalla data di nascita',
);
ok(
  ageAt('1996-11-24', '2026-11-24') === 30 && ageAt('1996-11-25', '2026-11-24') === 29,
  'compleanno nel giorno stesso',
);

// RFM e circonferenze
ok(
  near(rfm('M', 180, 85), 64 - 20 * (180 / 85), 0.001) &&
    near(rfm('F', 165, 75), 76 - 20 * (165 / 75), 0.001) &&
    rfm('M', 180, 0) === null,
  'RFM uomo e donna',
);
ok(near(fatFromWaist(180, 90), 75 * 0.5 - 15, 0.001), 'stima dalla vita: 75 · vita/altezza − 15');
ok(
  near(fatFromSkin(20, 10), 0.15 * 20 + 0.85 * 10, 0.001) &&
    near(fatFromSkin(null, 10), 10) &&
    fatFromSkin(20, null) === null,
  'media «pliche» = 15 % RFM + 85 % 3 pliche',
);
ok(
  near(fatMean(10, 20), 15) && near(fatMean(null, 20), 20) && fatMean(null, null) === null,
  'media delle stime disponibili',
);
ok(near(whr({ vita: 80, fianchi: 100 }), 0.8) && whr({ vita: 80 }) === null, 'vita/fianchi');
ok(near(whtr(180, { vita: 90 }), 0.5) && whtr(0, { vita: 90 }) === null, 'vita/altezza');
ok(
  shapeOf('M', 0.85) === 'Ginoide' &&
    shapeOf('M', 0.9) === 'Armonica' &&
    shapeOf('M', 0.95) === 'Armonica' &&
    shapeOf('M', 1.01) === 'Androide',
  'conformazione uomo',
);
ok(
  shapeOf('F', 0.75) === 'Ginoide' &&
    shapeOf('F', 0.8) === 'Armonica' &&
    shapeOf('F', 0.9) === 'Androide' &&
    shapeOf('F', null) === '',
  'conformazione donna',
);

// proporzioni dell'atleta
const circM = {
  vita: 80,
  fianchi: 100,
  spalle: 125,
  torace: 115,
  bflesso: 39,
  polpaccio: 40,
  coscia: 68,
  avambraccio: 36,
};
const pr = Object.fromEntries(proportions('M', circM).map((p) => [p.id, p]));
ok(pr.vf.ok && pr.vs.ok && pr.tv.ok && pr.sv.ok, 'proporzioni uomo ben fatte → tutte OK');
ok(pr.bp.ok && pr.cp.ok && pr.ab.ok, 'braccio/polpaccio, coscia/polpaccio e avambraccio/braccio nei limiti');
ok(
  near(pr.vs.value, 0.64, 0.001) && near(pr.tv.value, 1.4375, 0.001) && near(pr.cp.value, 1.7, 0.001),
  'valori dei rapporti',
);
const bpLow = proportions('M', { bflesso: 32, polpaccio: 40 }).find((p) => p.id === 'bp');
const bpMid = proportions('M', { bflesso: 36, polpaccio: 40 }).find((p) => p.id === 'bp');
ok(
  !bpLow.ok && /bicipite basso/i.test(bpLow.text) && !bpMid.ok && /polpaccio basso/i.test(bpMid.text),
  'braccio/polpaccio: sotto 0,85 «bicipite basso», tra 0,85 e 0,95 «polpaccio basso»',
);
ok(
  !proportions('M', { coscia: 50, polpaccio: 40 }).find((p) => p.id === 'cp').ok,
  'coscia/polpaccio fuori da 1,6–1,8 → squilibrio',
);
ok(
  !proportions('M', { avambraccio: 30, bflesso: 40 }).find((p) => p.id === 'ab').ok,
  'avambraccio/braccio sotto 0,9 → avambraccio basso',
);
const prBad = Object.fromEntries(proportions('M', { vita: 100, fianchi: 100, spalle: 110 }).map((p) => [p.id, p]));
ok(
  prBad.vf.ok === false && prBad.vs.ok === false && /spalle/i.test(prBad.vs.text),
  'vita larga e spalle strette → da monitorare',
);
ok(proportions('M', {}).length === 0, 'senza circonferenze nessuna riga');
const cp = proportions('F', { coscia: 60, polpaccio: 36 }).find((p) => p.id === 'cp');
ok(cp && near(cp.value, 60 / 36, 0.001) && cp.ok, 'coscia/polpaccio donna 1,5–1,7');

// distribuzione dei volumi
const vols = volumes('M', 180, { vita: 79.2, spalle: 111.6 });
ok(
  vols.length === 2 &&
    near(vols[0].expected, 0.44 * 180, 0.001) &&
    near(vols[0].dev, 0, 0.01) &&
    near(vols[1].dev, 0, 0.01),
  'volumi: scostamento 0 quando coincide col riferimento',
);
ok(near(volumes('F', 165, { vita: 75 })[0].dev, (75 / (0.38 * 165) - 1) * 100, 0.001), 'volumi donna');

// forza di presa
ok(
  gripRef('M', 30).text === '42–48 kg' && gripRef('F', 30).text === '25–30 kg' && gripRef('M', 25).text === '44–50 kg',
  'forza di presa per età (30–39: uomo 42–48, donna 25–30)',
);
ok(
  gripRef('M', 72).text === 'meno di 35 kg' &&
    gripRef('F', 72).text === 'meno di 20 kg' &&
    gripRef('M', 18) === null &&
    gripRef('M', 30).low === 27 &&
    gripRef('F', 30).low === 16,
  'oltre i 70 anni e soglie «problematico»',
);

// cautele per le 7 pliche
ok(jp7Cautions({ bmi: 22, age: 30, skin: skinM }).length === 0, 'nessuna cautela per un normopeso con pliche regolari');
const cau = jp7Cautions({ bmi: 31, age: 70, skin: { ...skinM, pl_add: 60, pl_sub: 40 } });
ok(
  cau.some((c) => /sovrappeso/.test(c)) &&
    cau.some((c) => /anziana/.test(c)) &&
    cau.some((c) => /120/.test(c)) &&
    cau.some((c) => /asimmetriche/.test(c)),
  'sovrappeso, anziano, somma > 120 e pliche asimmetriche segnalati',
);

// analisi complessiva
const a = analyse({ sex: 'M', age: 30, height: 180, weight: 80, circ: { vita: '92', fianchi: '98' }, skin: skinM });
ok(near(a.bmi, 24.69, 0.01) && a.bmiClass === 'normopeso', 'analisi: BMI');
ok(
  a.shape === 'Armonica' && near(a.whr, 92 / 98, 0.0001),
  'analisi: conformazione (vita/fianchi 0,94 → armonica; i numeri scritti a mano «92» valgono come numeri)',
);
const expRfm = 64 - 20 * (180 / 92);
ok(
  near(a.rfm, expRfm, 0.001) && near(a.fatSkin, 0.15 * expRfm + 0.85 * m3.pct, 0.001),
  'analisi: RFM e media delle pliche',
);
ok(
  near(a.fatCirc, 75 * (92 / 180) - 15, 0.001) && near(a.fatEst, (a.fatSkin + a.fatCirc) / 2, 0.001),
  'analisi: stima da circonferenze e media finale',
);
ok(
  a.fm.source === 'stimata' && near(a.fmKg, (80 * a.fm.pct) / 100, 0.001) && near(a.ffmKg, 80 - a.fmKg, 0.001),
  'analisi: massa grassa e magra in kg',
);
const a2 = analyse({ sex: 'M', age: 30, height: '180', weight: '80,5', measuredFat: '14' });
ok(
  a2.fm.source === 'misurata' && near(a2.fm.pct, 14) && a2.fatClass === 'normale' && near(a2.fmKg, 80.5 * 0.14, 0.001),
  'un valore misurato (bioimpedenza, plicometro) prevale sulla stima',
);
const a3 = analyse({ sex: '', age: 30, height: 180, weight: 80, skin: skinM });
ok(
  a3.jp7 === null && a3.jp3 === null && a3.fm === null && near(a3.bmi, 24.69, 0.01),
  'senza sesso non si stima la massa grassa, il BMI sì',
);
const a4 = analyse({});
ok(
  near(idealWeight('M', 180), 50 + 0.9 * 28, 0.001) &&
    near(idealWeight('F', 165), 45.5 + 0.9 * 13, 0.001) &&
    idealWeight('M', 0) === null,
  'peso di riferimento del foglio: uomo 50 + 0,9·(h−152), donna 45,5 + 0,9·(h−152)',
);
ok(
  a4.bmi === null && a4.fm === null && a4.proportions.length === 0 && a4.volumes.length === 0,
  'senza dati nessun numero inventato',
);

process.exit(bad ? 1 : 0);
