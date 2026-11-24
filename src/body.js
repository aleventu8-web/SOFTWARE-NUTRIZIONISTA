// Composizione corporea e proporzioni: le stesse formule del foglio «ANAMNESI - software» del professionista.
// Modulo puro (nessun DOM): lo usano la scheda «Andamento», l'anamnesi e il foglio Excel.
// Sono stime di supporto, non diagnosi: l'ultima parola è del professionista.
// DATI SANITARI: i valori arrivano dal record del paziente e restano sul dispositivo.
import { parseNum } from './num.js';

const fin = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const pos = (x) => (fin(x) != null && x > 0 ? x : null);

// ============================================================== BMI e intervallo di peso
export const bmiOf = (kg, cm) => (pos(kg) && pos(cm) ? kg / (cm / 100) ** 2 : null);
// classi dell'OMS per gli adulti (sotto i 18 anni si usano i percentili: il programma non li calcola)
export const bmiClass = (b) => (b == null ? '' : b < 18.5 ? 'sottopeso' : b < 25 ? 'normopeso' : b < 30 ? 'sovrappeso' : 'obesità');
// peso con BMI 18,5 · 25 · 40 per l'altezza data
export function weightBand(cm) {
  if (!pos(cm)) return null;
  const h2 = (cm / 100) ** 2;
  return { min: 18.5 * h2, max: 25 * h2, bmi40: 40 * h2 };
}
// Peso di riferimento della colonna «atleta ideale» del foglio: uomo 50 + 0,9·(h−152) · donna 45,5 + 0,9·(h−152)
export const idealWeight = (sex, cm) => (pos(cm) ? (sex === 'F' ? 45.5 : 50) + 0.9 * (cm - 152) : null);
// Fasce di massa grassa del foglio (% sotto · normale · sopra): uomo 12–24, donna 14–35. «top» è la fine della barra «sopra».
export const FAT_RANGE = { M: { lo: 12, hi: 24, top: 39 }, F: { lo: 14, hi: 35, top: 50 } };
export const fatBand = (sex) => FAT_RANGE[sex === 'F' ? 'F' : 'M'];
export const fatClass = (sex, pct) => {
  if (fin(pct) == null) return '';
  const b = fatBand(sex);
  return pct < b.lo ? 'sotto' : pct <= b.hi ? 'normale' : 'sopra';
};
// Riferimenti scritti nel foglio per la donna (massa grassa %)
export const FAT_NOTES_F = [['< 14', 'solo per brevi periodi'], ['15–17', 'atleta'], ['18–24', 'ottimo, attiva'], ['25–30', 'normale'], ['> 32', 'sovrappeso']];

// ============================================================== età
export function ageAt(born, on) {
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(born || ''));
  if (!b) return null;
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(on || '')) || null;
  const now = d ? new Date(+d[1], +d[2] - 1, +d[3]) : new Date();
  let y = now.getFullYear() - +b[1];
  if (now.getMonth() + 1 < +b[2] || (now.getMonth() + 1 === +b[2] && now.getDate() < +b[3])) y--;
  return y >= 0 && y < 120 ? y : null;
}

// ============================================================== pliche (mm)
// Le 7 sedi di Jackson-Pollock, nell'ordine del foglio. Gli id sono quelli delle voci di «Andamento».
export const SKIN = [
  ['pl_pet', 'Pettorale'],
  ['pl_add', 'Addominale'],
  ['pl_cos', 'Coscia'],
  ['pl_tri', 'Tricipite'],
  ['pl_sop', 'Soprailiaca'],
  ['pl_sub', 'Sottoscapolare'],
  ['pl_asc', 'Ascellare'],
];
const SKIN7 = SKIN.map(([id]) => id);
const sites = (s, ids) => {
  const v = ids.map((id) => pos(fin(s && s[id])));
  return v.every((x) => x != null) ? v : null;
};
const siri = (dc) => (dc > 0 ? 495 / dc - 450 : null); // densità corporea → % di grasso (Siri)
export const brozek = (dc) => (dc > 0 ? 457 / dc - 414.2 : null); // densità corporea → % di grasso (Brozek): differisce da Siri di circa 1 punto (più bassa con molto grasso, più alta negli atleti magri)
export const siriOf = siri;

export const sum7 = (s) => {
  const v = sites(s, SKIN7);
  return v ? v.reduce((a, b) => a + b, 0) : null;
};
// 7 pliche (Jackson-Pollock 1978/1980): { sum, dc, pct } oppure null
export function jp7(sex, age, s) {
  const S = sum7(s);
  if (S == null || pos(age) == null) return null;
  const dc = sex === 'F' ? 1.097 - 0.00046971 * S + 0.00000056 * S * S - 0.00012828 * age : 1.112 - 0.00043499 * S + 0.00000055 * S * S - 0.00028826 * age;
  const pct = siri(dc);
  return pct == null ? null : { sum: S, dc, pct, pctB: brozek(dc) };
}
// 3 pliche: uomo pettorale+addominale+coscia · donna coscia+tricipite+soprailiaca
export function jp3(sex, age, s) {
  const v = sites(s, sex === 'F' ? ['pl_cos', 'pl_tri', 'pl_sop'] : ['pl_pet', 'pl_add', 'pl_cos']);
  if (!v || pos(age) == null) return null;
  const S = v[0] + v[1] + v[2];
  const dc = sex === 'F' ? 1.0994921 - 0.0009929 * S + 0.0000023 * S * S - 0.0001392 * age : 1.10938 - 0.0008267 * S + 0.0000016 * S * S - 0.0002574 * age;
  const pct = siri(dc);
  return pct == null ? null : { sum: S, dc, pct, pctB: brozek(dc) };
}
// Durnin-Womersley (1974), 4 pliche: bicipite, tricipite, sottoscapolare, soprailiaca. Densità = c − m·log10(somma), poi Siri.
// Coefficienti per sesso e fascia d'età (sotto i 17 anni quelli degli adolescenti).
export const DW_SITES = ['pl_bic', 'pl_tri', 'pl_sub', 'pl_sop'];
const DW = {
  M: [[17, 1.1533, 0.0643], [20, 1.162, 0.063], [30, 1.1631, 0.0632], [40, 1.1422, 0.0544], [50, 1.162, 0.07], [Infinity, 1.1715, 0.0779]],
  F: [[17, 1.1369, 0.0598], [20, 1.1549, 0.0678], [30, 1.1599, 0.0717], [40, 1.1423, 0.0632], [50, 1.1333, 0.0612], [Infinity, 1.1339, 0.0645]],
};
export function durnin(sex, age, s) {
  const v = sites(s, DW_SITES);
  if (!v || pos(age) == null || (sex !== 'M' && sex !== 'F')) return null;
  const S = v.reduce((a, b) => a + b, 0);
  const row = DW[sex].find(([max]) => age < max);
  const dc = row[1] - row[2] * Math.log10(S);
  const pct = siri(dc);
  return pct == null ? null : { sum: S, dc, pct, pctB: brozek(dc) };
}
// Faulkner (4 pliche: tricipite, sottoscapolare, soprailiaca, addominale): stima rapida, più «morbida»
export function faulkner(s) {
  const v = sites(s, ['pl_tri', 'pl_sub', 'pl_sop', 'pl_add']);
  return v ? { sum: v.reduce((a, b) => a + b, 0), pct: 0.153 * v.reduce((a, b) => a + b, 0) + 5.783 } : null;
}
// Quando il foglio sconsiglia la formula a 7 pliche: sovrappeso/obesità, somma > 120 mm, persona anziana, pliche molto asimmetriche.
// «Asimmetriche» = una plica di almeno il doppio della mediana delle altre (criterio del programma: il foglio non lo quantifica).
export function jp7Cautions({ bmi, age, skin }) {
  const out = [];
  if (fin(bmi) != null && bmi >= 25) out.push('persona in sovrappeso o obesa');
  const S = sum7(skin);
  if (S != null && S > 120) out.push('somma delle pliche oltre 120 mm');
  if (fin(age) != null && age >= 65) out.push('persona anziana');
  const v = sites(skin, SKIN7);
  if (v) {
    const sorted = [...v].sort((a, b) => a - b);
    const med = sorted[3];
    if (Math.max(...v) >= 2 * med) out.push('pliche molto asimmetriche');
  }
  return out;
}

// ============================================================== stime dalle circonferenze
// Relative Fat Mass (Woolcott e Bergman, 2018): uomo 64 − 20·altezza/vita · donna 76 − 20·altezza/vita
export const rfm = (sex, cm, waist) => (pos(cm) && pos(waist) ? (sex === 'F' ? 76 : 64) - 20 * (cm / waist) : null);
// «MEDIA % (circonferenze)» del foglio: 75 · (vita/altezza) − 15
export const fatFromWaist = (cm, waist) => (pos(cm) && pos(waist) ? 75 * (waist / cm) - 15 : null);
// «MEDIA % (pliche)» del foglio: 15 % stima dalla vita + 85 % formula a 3 pliche. Senza la vita resta la formula a 3 pliche.
export const fatFromSkin = (rfmPct, jp3Pct) => (jp3Pct == null ? null : rfmPct == null ? jp3Pct : 0.15 * rfmPct + 0.85 * jp3Pct);
// massa grassa stimata: media delle stime disponibili (pliche e circonferenze)
export const fatMean = (a, b) => {
  const v = [a, b].filter((x) => fin(x) != null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};

// ============================================================== forma e proporzioni (circonferenze in cm)
export const whr = (c) => (pos(c && c.vita) && pos(c && c.fianchi) ? c.vita / c.fianchi : null);
export const whtr = (cm, c) => (pos(cm) && pos(c && c.vita) ? c.vita / cm : null);
export function shapeOf(sex, ratio) {
  if (fin(ratio) == null) return '';
  const [a, b] = sex === 'F' ? [0.78, 0.85] : [0.9, 1];
  return ratio < a ? 'Ginoide' : ratio <= b ? 'Armonica' : 'Androide';
}
// Proporzioni dell'atleta (soglie del foglio). Ogni riga: { id, label, value, ok, text }
export function proportions(sex, c) {
  const F = sex === 'F';
  const out = [];
  const r = (a, b) => (pos(c && c[a]) && pos(c && c[b]) ? c[a] / c[b] : null);
  const add = (id, label, value, ok, text) => value != null && out.push({ id, label, value, ok, text });
  let v = r('vita', 'fianchi');
  add('vf', 'Vita/fianchi', v, v < (F ? 0.8 : 0.9), v < (F ? 0.8 : 0.9) ? 'OK vita-fianchi' : 'Da monitorare');
  v = r('vita', 'spalle');
  add('vs', 'Vita/spalle', v, v < 0.7, v < 0.7 ? 'OK forma a V' : 'Spalle da potenziare, vita da ridurre');
  v = r('torace', 'vita');
  add('tv', 'Torace/vita', v, v > (F ? 1.3 : 1.4), v > (F ? 1.3 : 1.4) ? 'OK torace' : 'Torace migliorabile');
  v = r('spalle', 'vita');
  add('sv', 'Spalle/vita', v, v > (F ? 1.4 : 1.5), v > (F ? 1.4 : 1.5) ? 'OK spalle-vita' : 'Spalle da potenziare');
  v = r('bflesso', 'polpaccio');
  const [hi, lo] = F ? [0.9, 0.8] : [0.95, 0.85];
  add('bp', 'Braccio flesso/polpaccio', v, v > hi, v > hi ? 'OK' : v < lo ? 'Bicipite basso, polpaccio alto' : 'Polpaccio basso, bicipite alto');
  v = r('coscia', 'polpaccio');
  const [cl, ch] = F ? [1.5, 1.7] : [1.6, 1.8];
  add('cp', 'Coscia/polpaccio', v, v >= cl && v <= ch, v >= cl && v <= ch ? 'OK' : 'Squilibrio');
  v = r('avambraccio', 'bflesso');
  add('ab', 'Avambraccio/braccio flesso', v, v > 0.9, v > 0.9 ? 'OK' : 'Avambraccio basso');
  return out;
}
// Proporzioni di riferimento del foglio: circonferenza attesa = coefficiente × altezza
export const REF_PROP = {
  M: { vita: 0.44, fianchi: 0.53, coscia: 0.31, torace: 0.58, braccio: 0.16, bflesso: 0.16, spalle: 0.62, polpaccio: 0.2, avambraccio: 0.13 },
  F: { vita: 0.38, fianchi: 0.58, coscia: 0.33, braccio: 0.14, bflesso: 0.15, spalle: 0.56, polpaccio: 0.19, avambraccio: 0.12 },
};
export const CIRC = [
  ['vita', 'Vita'],
  ['addome', 'Addome'],
  ['fianchi', 'Fianchi'],
  ['coscia', 'Coscia'],
  ['torace', 'Torace'],
  ['braccio', 'Braccio'],
  ['bflesso', 'Braccio flesso'],
  ['spalle', 'Spalle'],
  ['polpaccio', 'Polpaccio'],
  ['avambraccio', 'Avambraccio'],
];
// «Distribuzione dei volumi»: scostamento di ogni circonferenza (in %) da quella attesa per l'altezza
export function volumes(sex, cm, c) {
  const ref = REF_PROP[sex === 'F' ? 'F' : 'M'];
  const out = [];
  if (!pos(cm)) return out;
  for (const [id, label] of CIRC) {
    if (ref[id] == null || !pos(c && c[id])) continue;
    const exp = ref[id] * cm;
    out.push({ id, label, value: c[id], expected: exp, dev: (c[id] / exp - 1) * 100 });
  }
  return out;
}

// ============================================================== forza di presa (dinamometro)
// kg attesi per età (foglio): [da, a, uomo, donna]
const GRIP = [
  [20, 29, [44, 50], [27, 31]],
  [30, 39, [42, 48], [25, 30]],
  [40, 49, [40, 46], [24, 29]],
  [50, 59, [38, 44], [22, 27]],
  [60, 69, [35, 42], [20, 25]],
];
export const GRIP_LOW = { M: 27, F: 16 }; // sotto questi valori: «problematico»
export function gripRef(sex, age) {
  if (pos(age) == null || age < 20) return null;
  const F = sex === 'F';
  const row = GRIP.find(([a, b]) => age >= a && age <= b);
  const low = GRIP_LOW[F ? 'F' : 'M'];
  if (!row) return { lo: null, hi: F ? 20 : 35, text: F ? 'meno di 20 kg' : 'meno di 35 kg', low };
  const [lo, hi] = F ? row[3] : row[2];
  return { lo, hi, text: `${lo}–${hi} kg`, low };
}

// ============================================================== tutto insieme
// in: { sex, age, height (cm), weight (kg), circ: {vita,...}, skin: {pl_pet,...}, measuredFat (%) }
const numbers = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, v]) => [k, parseNum(v)]));
export function analyse(input = {}) {
  const { sex, measuredFat = null } = input;
  const age = parseNum(input.age);
  const circ = numbers(input.circ);
  const skin = numbers(input.skin);
  const s = sex === 'F' ? 'F' : sex === 'M' ? 'M' : '';
  const cm = pos(parseNum(input.height));
  const kg = pos(parseNum(input.weight));
  const bmi = bmiOf(kg, cm);
  const band = weightBand(cm);
  const wr = whr(circ);
  const j7 = s ? jp7(s, age, skin) : null;
  const j3 = s ? jp3(s, age, skin) : null;
  const fk = faulkner(skin);
  const rf = s && cm ? rfm(s, cm, circ.vita) : null;
  const fSkin = fatFromSkin(rf, j3 ? j3.pct : null);
  const fCirc = fatFromWaist(cm, circ.vita);
  const est = fatMean(fSkin, fCirc);
  const meas = pos(parseNum(measuredFat));
  const fm = meas != null && meas < 100 ? { pct: meas, source: 'misurata' } : est != null ? { pct: est, source: 'stimata' } : null;
  const fmKg = fm && kg ? (kg * fm.pct) / 100 : null;
  return {
    sex: s,
    bmi,
    bmiClass: bmiClass(bmi),
    band,
    whtr: whtr(cm, circ),
    whr: wr,
    shape: s ? shapeOf(s, wr) : '',
    jp7: j7,
    jp3: j3,
    faulkner: fk,
    rfm: rf,
    fatSkin: fSkin,
    fatCirc: fCirc,
    fatEst: est,
    fm,
    fmKg,
    ffmPct: fm ? 100 - fm.pct : null,
    ffmKg: fmKg != null ? kg - fmKg : null,
    fatBand: s ? fatBand(s) : null,
    fatClass: fm && s ? fatClass(s, fm.pct) : '',
    proportions: s ? proportions(s, circ) : [],
    volumes: s ? volumes(s, cm, circ) : [],
    cautions: j7 ? jp7Cautions({ bmi, age, skin }) : [],
  };
}
