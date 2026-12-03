// Andamento del paziente nel tempo: misure (peso, circonferenze, composizione), esami del sangue e test fisici.
// Modulo puro (nessun DOM): lo usa la scheda «Andamento» della cartella paziente; i valori più recenti li può leggere anche la dieta.
// DATI SANITARI: stanno nel record del paziente (`meas`), quindi solo sul dispositivo e nei file di copia che salva l'utente.
// Mai nella libreria sincronizzata, nei protocolli, nei PDF o nell'elenco pazienti.
import { REG_KEY } from './constraints.js';
import { parseNum } from './num.js';
import { ageAt, jp7, jp3, rfm, fatFromWaist, fatFromSkin, fatMean, sum7, SKIN } from './body.js';
import { cleanQ } from './checkup.js';

import { normFuel, emptyFuel } from './fuel.js';
import { kv } from './kv.js';

export const MEAS_VERSION = 1;

export const GROUPS = [
  { id: 'body', label: 'Misure', icon: 'user' },
  { id: 'skin', label: 'Pliche', icon: 'clipboard' },
  { id: 'lab', label: 'Esami del sangue', icon: 'heart' },
  { id: 'test', label: 'Test fisici', icon: 'dumbbell' },
];

// better: 'up' = più alto è meglio · 'down' = più basso è meglio · '' = dipende dall'obiettivo: nessun giudizio.
// min/max servono solo a scartare errori di battitura (non sono intervalli clinici). quick = compare per primo nel modulo.
export const METRICS = [
  // misure
  {
    id: 'altezza',
    g: 'body',
    label: 'Altezza',
    unit: 'cm',
    dec: 1,
    min: 80,
    max: 250,
    hint: 'Serve a BMI, rapporto vita/altezza e fabbisogno: vale l’ultima inserita',
  },
  { id: 'peso', g: 'body', label: 'Peso', unit: 'kg', dec: 1, min: 20, max: 400, quick: true },
  {
    id: 'vita',
    g: 'body',
    label: 'Vita',
    unit: 'cm',
    dec: 1,
    min: 30,
    max: 250,
    quick: true,
    hint: 'Punto medio fra l’ultima costola e la cresta iliaca',
  },
  {
    id: 'fianchi',
    g: 'body',
    label: 'Fianchi',
    unit: 'cm',
    dec: 1,
    min: 30,
    max: 250,
    quick: true,
    hint: 'Nel punto di massima circonferenza dei glutei',
  },
  {
    id: 'grasso',
    g: 'body',
    label: 'Massa grassa',
    unit: '%',
    dec: 1,
    min: 1,
    max: 80,
    quick: true,
    hint: 'Con sempre lo stesso metodo (plicometro, adipometro, bioimpedenza)',
  },
  {
    id: 'muscolo',
    g: 'body',
    label: 'Massa muscolare',
    unit: 'kg',
    dec: 1,
    min: 5,
    max: 150,
    hint: 'Misurata con bioimpedenza o altro strumento: sempre lo stesso',
  },
  { id: 'torace', g: 'body', label: 'Torace', unit: 'cm', dec: 1, min: 30, max: 250 },
  { id: 'braccio', g: 'body', label: 'Braccio', unit: 'cm', dec: 1, min: 10, max: 100 },
  { id: 'coscia', g: 'body', label: 'Coscia', unit: 'cm', dec: 1, min: 20, max: 150 },
  {
    id: 'addome',
    g: 'body',
    label: 'Addome',
    unit: 'cm',
    dec: 1,
    min: 30,
    max: 250,
    hint: 'All’altezza dell’ombelico',
  },
  {
    id: 'bflesso',
    g: 'body',
    label: 'Braccio flesso',
    unit: 'cm',
    dec: 1,
    min: 10,
    max: 100,
    hint: 'Bicipite contratto, nel punto di massima circonferenza',
  },
  {
    id: 'spalle',
    g: 'body',
    label: 'Spalle',
    unit: 'cm',
    dec: 1,
    min: 40,
    max: 250,
    hint: 'Circonferenza al massimo sviluppo dei deltoidi',
  },
  { id: 'polpaccio', g: 'body', label: 'Polpaccio', unit: 'cm', dec: 1, min: 15, max: 100 },
  { id: 'avambraccio', g: 'body', label: 'Avambraccio', unit: 'cm', dec: 1, min: 10, max: 80 },
  { id: 'pas', g: 'body', label: 'Pressione massima', unit: 'mmHg', dec: 0, min: 60, max: 260 },
  { id: 'pad', g: 'body', label: 'Pressione minima', unit: 'mmHg', dec: 0, min: 30, max: 160 },
  { id: 'fc', g: 'body', label: 'Frequenza a riposo', unit: 'bpm', dec: 0, min: 30, max: 200 },
  // pliche cutanee (mm): le 7 sedi del foglio, con le stesse sigle usate dalle formule di Jackson-Pollock
  ...SKIN.map(([id, label], i) => ({
    id,
    g: 'skin',
    label,
    unit: 'mm',
    dec: 1,
    min: 1,
    max: 80,
    quick: true,
    ...(i === 0 ? { hint: 'Plica a pinza, sempre sullo stesso lato del corpo. Si legge dopo circa 2 secondi.' } : {}),
  })),
  // esami del sangue (unità più usate nei referti italiani: l'intervallo del laboratorio lo scrivi tu accanto al grafico)
  { id: 'glicemia', g: 'lab', label: 'Glicemia', unit: 'mg/dL', dec: 0, min: 20, max: 700, quick: true },
  { id: 'hba1c', g: 'lab', label: 'Emoglobina glicata (HbA1c)', unit: 'mmol/mol', dec: 0, min: 10, max: 200 },
  { id: 'insulina', g: 'lab', label: 'Insulina', unit: 'µUI/mL', dec: 1, min: 0.1, max: 500 },
  { id: 'colTot', g: 'lab', label: 'Colesterolo totale', unit: 'mg/dL', dec: 0, min: 40, max: 800, quick: true },
  { id: 'ldl', g: 'lab', label: 'Colesterolo LDL', unit: 'mg/dL', dec: 0, min: 10, max: 600, quick: true },
  { id: 'hdl', g: 'lab', label: 'Colesterolo HDL', unit: 'mg/dL', dec: 0, min: 5, max: 200, quick: true },
  { id: 'tg', g: 'lab', label: 'Trigliceridi', unit: 'mg/dL', dec: 0, min: 10, max: 3000, quick: true },
  { id: 'alt', g: 'lab', label: 'ALT (GPT)', unit: 'U/L', dec: 0, min: 1, max: 3000 },
  { id: 'ast', g: 'lab', label: 'AST (GOT)', unit: 'U/L', dec: 0, min: 1, max: 3000 },
  { id: 'ggt', g: 'lab', label: 'Gamma-GT', unit: 'U/L', dec: 0, min: 1, max: 3000 },
  { id: 'creat', g: 'lab', label: 'Creatinina', unit: 'mg/dL', dec: 2, min: 0.1, max: 20 },
  { id: 'uric', g: 'lab', label: 'Acido urico', unit: 'mg/dL', dec: 1, min: 0.5, max: 30 },
  { id: 'tsh', g: 'lab', label: 'TSH', unit: 'mUI/L', dec: 2, min: 0.001, max: 200 },
  { id: 'emo', g: 'lab', label: 'Emoglobina', unit: 'g/dL', dec: 1, min: 3, max: 25 },
  { id: 'fe', g: 'lab', label: 'Ferro (sideremia)', unit: 'µg/dL', dec: 0, min: 5, max: 500 },
  { id: 'ferr', g: 'lab', label: 'Ferritina', unit: 'ng/mL', dec: 0, min: 1, max: 10000 },
  { id: 'vitd', g: 'lab', label: 'Vitamina D (25-OH)', unit: 'ng/mL', dec: 1, min: 1, max: 300 },
  { id: 'b12', g: 'lab', label: 'Vitamina B12', unit: 'pg/mL', dec: 0, min: 20, max: 5000 },
  { id: 'ca', g: 'lab', label: 'Calcio', unit: 'mg/dL', dec: 1, min: 4, max: 20 },
  { id: 'pcr', g: 'lab', label: 'PCR', unit: 'mg/L', dec: 1, min: 0.01, max: 500 },
  { id: 'gb', g: 'lab', label: 'Globuli bianchi', unit: '10³/µL', dec: 1, min: 1, max: 100 },
  { id: 'gr', g: 'lab', label: 'Globuli rossi', unit: '10⁶/µL', dec: 2, min: 1, max: 10 },
  { id: 'hct', g: 'lab', label: 'Ematocrito', unit: '%', dec: 1, min: 10, max: 70 },
  { id: 'mcv', g: 'lab', label: 'Volume corpuscolare medio (MCV)', unit: 'fL', dec: 0, min: 50, max: 150 },
  { id: 'plt', g: 'lab', label: 'Piastrine', unit: '10³/µL', dec: 0, min: 5, max: 1500 },
  { id: 'ves', g: 'lab', label: 'VES', unit: 'mm/h', dec: 0, min: 0, max: 200 },
  { id: 'fib', g: 'lab', label: 'Fibrinogeno', unit: 'mg/dL', dec: 0, min: 50, max: 1500 },
  { id: 'omoc', g: 'lab', label: 'Omocisteina', unit: 'µmol/L', dec: 1, min: 1, max: 200 },
  { id: 'fol', g: 'lab', label: 'Folati (vitamina B9)', unit: 'ng/mL', dec: 1, min: 0.5, max: 100 },
  { id: 'tsat', g: 'lab', label: 'Saturazione della transferrina', unit: '%', dec: 0, min: 1, max: 100 },
  { id: 'transf', g: 'lab', label: 'Transferrina', unit: 'mg/dL', dec: 0, min: 50, max: 800 },
  { id: 'na', g: 'lab', label: 'Sodio', unit: 'mmol/L', dec: 0, min: 100, max: 180 },
  { id: 'k', g: 'lab', label: 'Potassio', unit: 'mmol/L', dec: 1, min: 1.5, max: 9 },
  { id: 'mg', g: 'lab', label: 'Magnesio', unit: 'mg/dL', dec: 1, min: 0.5, max: 6 },
  { id: 'fosf', g: 'lab', label: 'Fosforo', unit: 'mg/dL', dec: 1, min: 0.5, max: 15 },
  { id: 'pth', g: 'lab', label: 'PTH', unit: 'pg/mL', dec: 0, min: 1, max: 2000 },
  { id: 'azot', g: 'lab', label: 'Azotemia (urea)', unit: 'mg/dL', dec: 0, min: 5, max: 500 },
  { id: 'egfr', g: 'lab', label: 'Filtrato glomerulare (eGFR)', unit: 'mL/min', dec: 0, min: 1, max: 200 },
  { id: 'alp', g: 'lab', label: 'Fosfatasi alcalina', unit: 'U/L', dec: 0, min: 5, max: 3000 },
  { id: 'bili', g: 'lab', label: 'Bilirubina totale', unit: 'mg/dL', dec: 2, min: 0.05, max: 40 },
  { id: 'alb', g: 'lab', label: 'Albumina', unit: 'g/dL', dec: 1, min: 0.5, max: 8 },
  { id: 'prot', g: 'lab', label: 'Proteine totali', unit: 'g/dL', dec: 1, min: 2, max: 15 },
  { id: 'amil', g: 'lab', label: 'Amilasi', unit: 'U/L', dec: 0, min: 1, max: 3000 },
  { id: 'ft3', g: 'lab', label: 'FT3', unit: 'pg/mL', dec: 2, min: 0.1, max: 30 },
  { id: 'ft4', g: 'lab', label: 'FT4', unit: 'ng/dL', dec: 2, min: 0.05, max: 10 },
  { id: 'atpo', g: 'lab', label: 'Anti-TPO', unit: 'UI/mL', dec: 0, min: 0, max: 5000 },
  { id: 'cort', g: 'lab', label: 'Cortisolo', unit: 'µg/dL', dec: 1, min: 0.1, max: 100 },
  { id: 'testo', g: 'lab', label: 'Testosterone totale', unit: 'ng/dL', dec: 0, min: 1, max: 3000 },
  { id: 'estr', g: 'lab', label: 'Estradiolo', unit: 'pg/mL', dec: 0, min: 1, max: 3000 },
  { id: 'shbg', g: 'lab', label: 'SHBG', unit: 'nmol/L', dec: 1, min: 1, max: 500 },
  { id: 'prl', g: 'lab', label: 'Prolattina', unit: 'ng/mL', dec: 1, min: 0.1, max: 500 },
  { id: 'igf', g: 'lab', label: 'IGF-1', unit: 'ng/mL', dec: 0, min: 10, max: 1000 },
  { id: 'apob', g: 'lab', label: 'Apolipoproteina B', unit: 'mg/dL', dec: 0, min: 10, max: 400 },
  { id: 'lpa', g: 'lab', label: 'Lipoproteina(a)', unit: 'mg/dL', dec: 0, min: 0.1, max: 500 },
  { id: 'ck', g: 'lab', label: 'CK (creatinchinasi)', unit: 'U/L', dec: 0, min: 1, max: 50000 },
  { id: 'ldh', g: 'lab', label: 'LDH', unit: 'U/L', dec: 0, min: 10, max: 5000 },
  // test fisici (si confronta la stessa persona nel tempo: nessun valore normativo)
  {
    id: 'sit30',
    g: 'test',
    label: 'Alzarsi dalla sedia in 30 s',
    unit: 'rip',
    dec: 0,
    min: 0,
    max: 80,
    better: 'up',
    quick: true,
    hint: 'Da seduti su una sedia di circa 43 cm, braccia incrociate sul petto: alzate complete in 30 secondi.',
  },
  {
    id: 'grip',
    g: 'test',
    label: 'Forza di presa',
    unit: 'kg',
    dec: 1,
    min: 1,
    max: 120,
    better: 'up',
    quick: true,
    hint: 'Dinamometro a mano: il miglior valore su 2–3 prove, sempre con la stessa mano.',
  },
  {
    id: 'pushup',
    g: 'test',
    label: 'Piegamenti massimali',
    unit: 'rip',
    dec: 0,
    min: 0,
    max: 200,
    better: 'up',
    quick: true,
    hint: 'Ripetizioni consecutive con tecnica corretta; usa sempre la stessa versione (standard o sulle ginocchia).',
  },
  {
    id: 'plank',
    g: 'test',
    label: 'Plank',
    unit: 's',
    dec: 0,
    min: 0,
    max: 1800,
    better: 'up',
    quick: true,
    hint: 'Tenuta sugli avambracci con il corpo allineato, fino a perdere la posizione.',
  },
  {
    id: 'balance',
    g: 'test',
    label: 'Equilibrio su un piede',
    unit: 's',
    dec: 0,
    min: 0,
    max: 600,
    better: 'up',
    hint: 'Secondi di tenuta, a occhi aperti: stesso piede e stesse condizioni a ogni controllo.',
  },
  {
    id: 'sitreach',
    g: 'test',
    label: 'Sit and reach',
    unit: 'cm',
    dec: 1,
    min: -60,
    max: 80,
    better: 'up',
    hint: 'Da seduti a gambe distese: la punta dei piedi è lo zero, negativo se le mani non ci arrivano.',
  },
  {
    id: 'walk6',
    g: 'test',
    label: 'Cammino in 6 minuti',
    unit: 'm',
    dec: 0,
    min: 50,
    max: 1200,
    better: 'up',
    hint: 'Distanza percorsa camminando il più veloce possibile per 6 minuti su un percorso piano.',
  },
  {
    id: 'jump',
    g: 'test',
    label: 'Salto verticale',
    unit: 'cm',
    dec: 1,
    min: 3,
    max: 120,
    better: 'up',
    hint: 'Salto con contromovimento e mani sui fianchi: altezza del miglior tentativo.',
  },
  {
    id: 'tug',
    g: 'test',
    label: 'Alzati e cammina (TUG)',
    unit: 's',
    dec: 1,
    min: 2,
    max: 120,
    better: 'down',
    hint: 'Da seduti: alzarsi, camminare 3 metri, tornare e sedersi. Tempo in secondi.',
  },
];

// valori calcolati da altri (non si digitano): servono l'altezza e il sesso dell'anamnesi, la data di nascita o altri valori della stessa riga.
// ctx = { height (cm), sex ('M' | 'F'), born (AAAA-MM-GG), date (del controllo) }: i metodi che dipendono dal sesso restano vuoti se manca (come nel foglio, che ha un
// quadro per l'uomo e uno per la donna).
const S = (c) => (c && (c.sex === 'M' || c.sex === 'F') ? c.sex : null);
const ageOf = (c) => ageAt(c.born, c.date);
const rfmOf = (v, c) => (S(c) && c.height && v.vita ? rfm(S(c), c.height, v.vita) : null);
const jp3Of = (v, c) => {
  const a = ageOf(c);
  const r = S(c) && a != null ? jp3(S(c), a, v) : null;
  return r ? r.pct : null;
};
const jp7Of = (v, c) => {
  const a = ageOf(c);
  const r = S(c) && a != null ? jp7(S(c), a, v) : null;
  return r ? r.pct : null;
};
// % di grasso (Siri o Brozek) dalle pliche, passando dalla densità corporea: la plica misura il grasso sottocutaneo, l'equazione lo trasforma in una stima del grasso TOTALE
const skinFn = (fn, key) => (v, c) => {
  const a = ageOf(c);
  const r = S(c) && a != null ? fn(S(c), a, v) : null;
  return r ? r[key] : null;
};
const skinMixOf = (v, c) => fatFromSkin(rfmOf(v, c), jp3Of(v, c));
const circOf = (v, c) => (S(c) && c.height && v.vita ? fatFromWaist(c.height, v.vita) : null);
export const DERIVED = [
  {
    id: 'bmi',
    g: 'body',
    label: 'BMI',
    unit: 'kg/m²',
    dec: 1,
    needs: 'altezza',
    calc: (v, c) => (c.height && v.peso ? v.peso / (c.height / 100) ** 2 : null),
  },
  {
    id: 'whr',
    g: 'body',
    label: 'Rapporto vita/fianchi',
    unit: '',
    dec: 2,
    calc: (v) => (v.vita && v.fianchi ? v.vita / v.fianchi : null),
  },
  {
    id: 'whtr',
    g: 'body',
    label: 'Rapporto vita/altezza',
    unit: '',
    dec: 2,
    needs: 'altezza',
    calc: (v, c) => (c.height && v.vita ? v.vita / c.height : null),
  },
  {
    id: 'magra',
    g: 'body',
    label: 'Massa magra stimata',
    unit: 'kg',
    dec: 1,
    calc: (v) => (v.peso && v.grasso != null && v.grasso < 100 ? v.peso * (1 - v.grasso / 100) : null),
  },
  {
    id: 'rfm',
    g: 'body',
    label: 'Grasso stimato dalla vita (RFM)',
    unit: '%',
    dec: 1,
    needs: 'altezza e sesso',
    calc: rfmOf,
  },
  {
    id: 'bfCirc',
    g: 'body',
    label: 'Grasso stimato dalle circonferenze',
    unit: '%',
    dec: 1,
    needs: 'altezza e sesso',
    calc: circOf,
  },
  { id: 'sum7', g: 'skin', label: 'Somma delle 7 pliche', unit: 'mm', dec: 1, calc: (v) => sum7(v) },
  {
    id: 'jp7',
    g: 'skin',
    label: 'Grasso a 7 pliche (Jackson-Pollock)',
    unit: '%',
    dec: 1,
    needs: 'sesso e data di nascita',
    calc: jp7Of,
  },
  {
    id: 'jp7b',
    g: 'skin',
    label: 'Grasso a 7 pliche (Brozek)',
    unit: '%',
    dec: 1,
    needs: 'sesso e data di nascita',
    calc: skinFn(jp7, 'pctB'),
  },
  {
    id: 'jp3',
    g: 'skin',
    label: 'Grasso a 3 pliche (Jackson-Pollock)',
    unit: '%',
    dec: 1,
    needs: 'sesso e data di nascita',
    calc: jp3Of,
  },
  {
    id: 'jp3b',
    g: 'skin',
    label: 'Grasso a 3 pliche (Brozek)',
    unit: '%',
    dec: 1,
    needs: 'sesso e data di nascita',
    calc: skinFn(jp3, 'pctB'),
  },
  {
    id: 'bfSkin',
    g: 'skin',
    label: 'Grasso medio da pliche (con RFM)',
    unit: '%',
    dec: 1,
    needs: 'sesso, data di nascita e altezza',
    calc: skinMixOf,
  },
  {
    id: 'bfEst',
    g: 'body',
    label: 'Grasso stimato (media dei metodi)',
    unit: '%',
    dec: 1,
    needs: 'sesso, altezza e, per le pliche, data di nascita',
    calc: (v, c) => fatMean(skinMixOf(v, c), circOf(v, c)),
  },
];

// intervalli di riferimento scritti nel foglio del professionista: si usano finché per quel paziente non ne indichi uno tuo (setRef)
export const LAB_REFS = {
  glicemia: [70, 100],
  colTot: [null, 200],
  ldl: [null, 100],
  hdl: [40, null],
  tg: [null, 150],
  b12: [200, 900],
  // valori indicativi per adulti, aggiunti dopo: variano con laboratorio, sesso ed età (si possono sostituire per paziente)
  hba1c: [null, 42],
  alt: [null, 41],
  ast: [null, 40],
  ggt: [null, 55],
  creat: [0.6, 1.3],
  uric: [3.5, 7.2],
  tsh: [0.4, 4],
  vitd: [30, null],
  ca: [8.6, 10.2],
  pcr: [null, 5],
  na: [135, 145],
  k: [3.5, 5.1],
  mg: [1.6, 2.6],
  fosf: [2.5, 4.5],
  azot: [15, 50],
  alp: [40, 130],
  bili: [null, 1.2],
  alb: [3.5, 5.2],
  ft3: [2, 4.4],
  ft4: [0.8, 1.8],
  fol: [4, null],
  ves: [null, 20],
  omoc: [null, 15],
  // gli altri esami: intervalli di riferimento comuni nei laboratori italiani (adulti); quando cambiano con il sesso vale la tabella qui sotto
  insulina: [2, 25],
  emo: [12, 17.5],
  fe: [50, 175],
  ferr: [15, 300],
  gb: [4, 10],
  gr: [4, 5.9],
  hct: [36, 53],
  mcv: [80, 100],
  plt: [150, 450],
  fib: [200, 400],
  tsat: [20, 50],
  transf: [200, 360],
  pth: [15, 65],
  egfr: [60, null],
  prot: [6.4, 8.3],
  amil: [28, 100],
  atpo: [null, 35],
  cort: [6, 23],
  prl: [4, 23],
  igf: [75, 300],
  apob: [null, 100],
  lpa: [null, 30],
  ck: [26, 308],
  ldh: [135, 225],
};
// dove l'intervallo dipende dal sesso (si usa quello del paziente; senza sesso resta quello generico, o nessuno per testosterone, estradiolo e SHBG)
export const LAB_REFS_SEX = {
  M: {
    hdl: [40, null],
    alt: [null, 41],
    ast: [null, 40],
    ggt: [null, 61],
    creat: [0.7, 1.3],
    uric: [3.5, 7.2],
    emo: [13.5, 17.5],
    fe: [65, 175],
    ferr: [30, 400],
    gr: [4.5, 5.9],
    hct: [41, 53],
    ck: [39, 308],
    testo: [250, 900],
    estr: [10, 40],
    shbg: [18, 54],
  },
  F: {
    hdl: [50, null],
    alt: [null, 33],
    ast: [null, 32],
    ggt: [null, 36],
    creat: [0.5, 1.1],
    uric: [2.6, 6],
    emo: [12, 15.5],
    fe: [50, 170],
    ferr: [15, 150],
    gr: [4, 5.2],
    hct: [36, 46],
    ck: [26, 192],
    testo: [15, 70],
    estr: [30, 400],
    shbg: [18, 144],
  },
};
// intervallo di un esame: quello indicato per questo paziente, poi quello per il suo sesso, poi quello generico
export const labRef = (meas, id, sex) =>
  (meas && meas.refs && meas.refs[id]) || (sex && LAB_REFS_SEX[sex] && LAB_REFS_SEX[sex][id]) || LAB_REFS[id] || null;
export const refText = (r) =>
  !r ? '' : r[0] != null && r[1] != null ? `${r[0]}–${r[1]}` : r[0] != null ? `≥ ${r[0]}` : `≤ ${r[1]}`;
// testo dell'intervallo da mostrare: senza il sesso, per gli esami che ne dipendono, i due intervalli
export function labRefText(meas, id, sex) {
  const r = labRef(meas, id, sex);
  if (r) return refText(r);
  if (!sex && LAB_REFS_SEX.M[id] && LAB_REFS_SEX.F[id])
    return `M ${refText(LAB_REFS_SEX.M[id])} · F ${refText(LAB_REFS_SEX.F[id])}`;
  return '';
}

const BY = Object.fromEntries(METRICS.map((m) => [m.id, m]));
const DBY = Object.fromEntries(DERIVED.map((m) => [m.id, m]));

// ============================================================== numeri
// «82,4», «82.4», « 82 » → numero; il resto (vuoto, lettere, due separatori) → null (vedi num.js)
export { parseNum };
// arrotonda «per eccesso a metà» in modo simmetrico (82,45 → 82,5 e −82,45 → −82,5), senza i soliti errori dei decimali binari:
// 70,5 × 0,7 in binario fa 49,349999999999994, ma per chi lo calcola a mano è 49,35 → 49,4
const round = (v, dec) => {
  const f = 10 ** dec;
  const x = Number((Math.abs(v) * f).toPrecision(12));
  return ((v < 0 ? -1 : 1) * Math.round(x)) / f;
};
// numero «come lo si scrive in un campo»: virgola italiana, nessuno zero in fondo, nessun arrotondamento (68,9 → «68,9», 100 → «100»)
export const numText = (v) =>
  v == null || !Number.isFinite(v) ? '' : String(Number(v.toPrecision(12))).replace('.', ',');
// numero all'italiana, con le cifre decimali date (le virgole, non i punti)
export const fmtVal = (v, dec = 1) => {
  if (v == null || !Number.isFinite(v)) return '';
  return round(v, dec).toFixed(dec).replace('.', ',');
};
export const fmtDelta = (d, dec = 1) =>
  d == null ? '' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtVal(Math.abs(d), dec)}`;

// ============================================================== struttura dei dati
export const emptyMeas = () => ({
  v: MEAS_VERSION,
  u: 0,
  rows: [],
  goals: {},
  refs: {},
  custom: [],
  fuel: emptyFuel(),
});

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (d) => typeof d === 'string' && ISO.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00'));
const cleanVals = (v) => {
  const out = {};
  if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      const n = parseNum(x);
      if (n != null) out[k] = n;
    }
  return out;
};
const byDate = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.u || 0) - (b.u || 0));

export function normMeas(x) {
  const m = emptyMeas();
  if (!x || typeof x !== 'object') return m;
  m.u = Number(x.u) || 0;
  m.fuel = normFuel(x.fuel);
  const seen = new Set();
  for (const r of Array.isArray(x.rows) ? x.rows : []) {
    if (!r || typeof r.id !== 'string' || !isDate(r.d) || seen.has(r.id)) continue;
    const v = cleanVals(r.v);
    const q = cleanQ(r.q);
    const n = typeof r.n === 'string' ? r.n.trim() : '';
    // k: controllo aperto dalla scheda «Controllo» anche se ancora vuoto: la sua colonna c'è già nelle Misurazioni
    if (!Object.keys(v).length && !n && !Object.keys(q).length && !r.k) continue;
    seen.add(r.id);
    m.rows.push({ id: r.id, d: r.d, v, n, q, u: Number(r.u) || 0, ...(r.k ? { k: 1 } : {}) });
  }
  m.rows.sort(byDate);
  for (const [k, g] of Object.entries(x.goals && typeof x.goals === 'object' ? x.goals : {})) {
    const n = parseNum(g);
    if (n != null) m.goals[k] = n;
  }
  for (const [k, r] of Object.entries(x.refs && typeof x.refs === 'object' ? x.refs : {})) {
    if (!Array.isArray(r)) continue;
    const lo = parseNum(r[0]);
    const hi = parseNum(r[1]);
    if (lo != null || hi != null) m.refs[k] = [lo, hi];
  }
  const ids = new Set();
  for (const c of Array.isArray(x.custom) ? x.custom : []) {
    if (!c || typeof c.id !== 'string' || ids.has(c.id) || !String(c.label || '').trim()) continue;
    ids.add(c.id);
    m.custom.push({
      id: c.id,
      g: GROUPS.some((g) => g.id === c.g) ? c.g : 'body',
      label: String(c.label).trim().slice(0, 60),
      unit: String(c.unit || '')
        .trim()
        .slice(0, 14),
      dec: Math.min(3, Math.max(0, Number(c.dec) || 1)),
      better: c.better === 'up' || c.better === 'down' ? c.better : '',
    });
  }
  return m;
}
export const hasMeas = (m) => !!m && Array.isArray(m.rows) && m.rows.length > 0;
// giorno dell'ultima visita: la misurazione più recente con dentro qualcosa (misure, colloquio o note), non oltre oggi; '' se non ce n'è.
// Un controllo aperto e lasciato vuoto non conta.
export function lastVisitOf(meas, today) {
  let best = '';
  for (const r of meas && Array.isArray(meas.rows) ? meas.rows : []) {
    if (!r || !isDate(r.d) || (today && r.d > today)) continue;
    const full =
      (r.v && Object.keys(r.v).length) || (r.q && Object.keys(r.q).length) || (typeof r.n === 'string' && r.n.trim());
    if (full && r.d > best) best = r.d;
  }
  return best;
}

// definizione di una voce (del catalogo, calcolata o personalizzata di questo paziente)
export function metricOf(meas, key) {
  if (BY[key]) return BY[key];
  if (DBY[key]) return { ...DBY[key], derived: true };
  const c = meas && Array.isArray(meas.custom) ? meas.custom.find((x) => x.id === key) : null;
  return c ? { ...c, custom: true, min: -1e9, max: 1e9 } : null;
}
export const metricsOfGroup = (meas, g) => [
  ...METRICS.filter((m) => m.g === g),
  ...((meas && meas.custom) || []).filter((c) => c.g === g).map((c) => metricOf(meas, c.id)),
];

// altezza che vale oggi: l'ultima scritta nelle misurazioni; se non ce n'è, quella dell'anamnesi (pazienti salvati prima)
export function heightFrom(meas, legacy) {
  let best = null;
  for (const r of (meas && meas.rows) || []) if (r.v && r.v.altezza != null && (!best || r.d >= best.d)) best = r;
  const h = best
    ? best.v.altezza
    : typeof legacy === 'number'
      ? legacy
      : parseFloat(String(legacy == null ? '' : legacy).replace(',', '.'));
  return Number.isFinite(h) && h > 80 && h < 250 ? h : null;
}

// ============================================================== valori e serie
// ctx = { height } (cm, dall'anamnesi)
export function valueOf(row, key, ctx = {}) {
  if (row.v[key] != null) return row.v[key];
  const d = DBY[key];
  if (!d) return null;
  const v = d.calc(row.v, { ...ctx, date: row.d });
  return v != null && Number.isFinite(v) ? v : null;
}
export function seriesOf(meas, key, ctx = {}) {
  const out = [];
  for (const r of meas.rows) {
    const v = valueOf(r, key, ctx);
    if (v != null) out.push({ id: r.id, d: r.d, v });
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}
// voci con almeno un valore, nell'ordine del catalogo (prima quelle digitate, poi quelle calcolate, poi le personalizzate)
export function keysWithData(meas, ctx = {}) {
  const out = [];
  const has = (k) => meas.rows.some((r) => valueOf(r, k, ctx) != null);
  for (const m of METRICS) if (has(m.id)) out.push(m.id);
  for (const m of DERIVED) if (has(m.id)) out.push(m.id);
  for (const c of meas.custom || []) if (has(c.id)) out.push(c.id);
  return out;
}
export function changeOf(series) {
  if (!series.length) return null;
  const first = series[0];
  const last = series[series.length - 1];
  const prev = series.length > 1 ? series[series.length - 2] : null;
  return {
    n: series.length,
    first,
    last,
    prev,
    dFirst: series.length > 1 ? last.v - first.v : null,
    dPrev: prev ? last.v - prev.v : null,
    pFirst: series.length > 1 && first.v ? ((last.v - first.v) / Math.abs(first.v)) * 100 : null,
  };
}
// come colorare una variazione: «good» = nella direzione giusta, «bad» = nell'altra, «flat» = nessun giudizio
export const toneOf = (metric, delta) => {
  if (delta == null || delta === 0 || !metric || !metric.better) return 'flat';
  return (metric.better === 'up') === delta > 0 ? 'good' : 'bad';
};
// il valore sta fuori dall'intervallo che l'utente ha indicato per questa voce?
export const outOfRef = (ref, v) =>
  !!ref && v != null && ((ref[0] != null && v < ref[0]) || (ref[1] != null && v > ref[1]));

// ============================================================== modifiche (tutte restituiscono una copia nuova)
const newId = (now) => 'm' + Math.random().toString(36).slice(2, 8) + now.toString(36).slice(-4);
// Aggiunge o modifica un controllo. Con `id` sostituisce quella riga; senza, i valori si uniscono alla riga dello stesso giorno
// (così un referto e una misura dello stesso giorno stanno insieme). Un valore vuoto (null) toglie quella voce.
export function upsertRow(meas, { id, d, v, n, q, k }, now = Date.now()) {
  const m = normMeas(meas);
  if (!isDate(d)) return m;
  const vals = cleanVals(v);
  const note = typeof n === 'string' ? n.trim() : '';
  let row = id ? m.rows.find((r) => r.id === id) : m.rows.find((r) => r.d === d);
  if (row && id) {
    if (k) row.k = 1;
    row.d = d;
    row.v = vals;
    row.n = note;
    if (q !== undefined) row.q = cleanQ(q); // senza `q` le risposte del colloquio restano com'erano
  } else if (row) {
    if (k) row.k = 1;
    const merged = { ...row.v };
    for (const [k, x] of Object.entries(v || {})) {
      const num = parseNum(x);
      if (num == null) delete merged[k];
      else merged[k] = num;
    }
    row.v = merged;
    if (note) row.n = note;
    if (q && typeof q === 'object') {
      const mq = { ...(row.q || {}) };
      for (const [k, x] of Object.entries(q)) {
        const c = cleanQ({ [k]: x });
        if (c[k] != null) mq[k] = c[k];
        else delete mq[k];
      }
      row.q = mq;
    }
  } else {
    row = { id: id || newId(now), d, v: vals, n: note, q: cleanQ(q), u: now, ...(k ? { k: 1 } : {}) };
    m.rows.push(row);
  }
  row.u = now;
  m.rows = m.rows.filter((r) => r.k || Object.keys(r.v).length || r.n || Object.keys(r.q || {}).length);
  m.rows.sort(byDate);
  m.u = now;
  return m;
}
export function removeRow(meas, id, now = Date.now()) {
  const m = normMeas(meas);
  m.rows = m.rows.filter((r) => r.id !== id);
  m.u = now;
  return m;
}
export function setGoal(meas, key, value, now = Date.now()) {
  const m = normMeas(meas);
  const n = parseNum(value);
  if (n == null) delete m.goals[key];
  else m.goals[key] = n;
  m.u = now;
  return m;
}
export function setRef(meas, key, lo, hi, now = Date.now()) {
  const m = normMeas(meas);
  const a = parseNum(lo);
  const b = parseNum(hi);
  if (a == null && b == null) delete m.refs[key];
  else m.refs[key] = [a, b];
  m.u = now;
  return m;
}
// voce personalizzata (es. un esame o un test che non è nell'elenco); restituisce { meas, id }
export function addCustom(meas, { g, label, unit, better }, now = Date.now()) {
  const m = normMeas(meas);
  const name = String(label || '').trim();
  if (!name) return { meas: m, id: null };
  const same = m.custom.find((c) => c.g === g && c.label.toLowerCase() === name.toLowerCase());
  if (same) return { meas: m, id: same.id };
  const id = 'c' + Math.random().toString(36).slice(2, 7);
  m.custom.push({
    id,
    g,
    label: name.slice(0, 60),
    unit: String(unit || '')
      .trim()
      .slice(0, 14),
    dec: 1,
    better: better === 'up' || better === 'down' ? better : '',
  });
  m.u = now;
  return { meas: normMeas(m), id };
}

// unione di due copie dello stesso paziente (file di copia, altro dispositivo): le righe si sommano, per ogni riga vince la più recente;
// obiettivi e intervalli: vince la copia modificata per ultima
export function mergeMeas(a, b) {
  if (!a || !b) return a || b || null;
  const A = normMeas(a);
  const B = normMeas(b);
  const rows = new Map(A.rows.map((r) => [r.id, r]));
  for (const r of B.rows) {
    const x = rows.get(r.id);
    if (!x || (r.u || 0) > (x.u || 0)) rows.set(r.id, r);
  }
  const [old, cur] = B.u > A.u ? [A, B] : [B, A];
  const custom = new Map(old.custom.map((c) => [c.id, c]));
  for (const c of cur.custom) custom.set(c.id, c);
  return {
    v: MEAS_VERSION,
    u: Math.max(A.u, B.u),
    rows: [...rows.values()].sort(byDate),
    goals: { ...old.goals, ...cur.goals },
    refs: { ...old.refs, ...cur.refs },
    custom: [...custom.values()],
    fuel: B.fuel.u > A.fuel.u ? B.fuel : A.fuel,
  };
}

// ============================================================== lettura dal registro (solo sul dispositivo)
const keyOfName = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
// paziente del registro con questo nome («Cognome Nome»), o null
function patientOfName(name) {
  const k = keyOfName(name);
  if (!k) return null;
  try {
    const raw = kv.getItem(REG_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return null;
    return list.find((x) => x && keyOfName(`${x.surname || ''} ${x.first || ''}`) === k) || null;
  } catch (e) {
    return null;
  }
}
// controlli del paziente con questo nome («Cognome Nome»), o null
export function measOfName(name) {
  const p = patientOfName(name);
  return p && p.meas ? normMeas(p.meas) : null;
}
// esami del sangue fuori intervallo del paziente con questo nome (per il piano alimentare)
export function labAlertsOfName(name) {
  const p = patientOfName(name);
  if (!p || !p.meas) return [];
  const sex = p.anam && (p.anam.sex === 'M' || p.anam.sex === 'F') ? p.anam.sex : '';
  return labAlerts(normMeas(p.meas), sex);
}
// esami del sangue fuori intervallo, nell'ultimo referto di ciascuno: [{ id, label, unit, dec, v, d, ref, dir: 'alto' | 'basso' }]
export function labAlerts(meas, sex) {
  if (!meas || !Array.isArray(meas.rows)) return [];
  const out = [];
  for (const mt of metricsOfGroup(meas, 'lab')) {
    const s = seriesOf(meas, mt.id);
    if (!s.length) continue;
    const last = s[s.length - 1];
    const ref = labRef(meas, mt.id, sex);
    if (!outOfRef(ref, last.v)) continue;
    out.push({
      id: mt.id,
      label: mt.label,
      unit: mt.unit,
      dec: mt.dec,
      v: last.v,
      d: last.d,
      ref,
      dir: ref[0] != null && last.v < ref[0] ? 'basso' : 'alto',
    });
  }
  return out;
}
// ultimo valore registrato di una voce, con la sua data: { v, d } o null
export function latestOf(meas, key, ctx = {}) {
  if (!meas) return null;
  const s = seriesOf(meas, key, ctx);
  return s.length ? { v: s[s.length - 1].v, d: s[s.length - 1].d } : null;
}

// carboidrati nei giorni di allenamento: salva la scelta del professionista insieme ai controlli del paziente
export function setFuel(meas, patch, now = Date.now()) {
  const m = normMeas(meas);
  m.fuel = normFuel({ ...m.fuel, ...patch, u: now });
  m.u = Math.max(m.u, now);
  return m;
}
