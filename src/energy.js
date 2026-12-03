// Fabbisogno energetico e macronutrienti: le stesse formule del foglio «ANAMNESI - software» del professionista.
//   metabolismo basale = media di Harris-Benedict e Mifflin-St Jeor · quota TEF/NEAT = 10 % del basale · passi, km e minuti di cammino ·
//   sport = MET × peso × ore × frequenza · obiettivo = kg al mese × 7000 kcal / 30 giorni.
// Modulo puro (nessun DOM). Sono stime di supporto: il programma propone, decide il professionista.

import { parseNum } from './num.js';

export const SPORTS = [
  { id: 'palestra', label: 'Palestra', met: 6 },
  { id: 'ciclo20', label: 'Ciclismo 20 km/h', met: 8 },
  { id: 'ciclo25', label: 'Ciclismo 25 km/h', met: 10 },
  { id: 'camm', label: 'Camminata veloce', met: 4 },
  { id: 'corsa', label: 'Corsa moderata 10 km/h', met: 10 },
  { id: 'nuotom', label: 'Nuoto moderato', met: 8 },
  { id: 'nuotoi', label: 'Nuoto intenso', met: 10 },
  { id: 'yoga', label: 'Yoga / Pilates', met: 3 },
  { id: 'danza', label: 'Danza (ballo moderato)', met: 5.5 },
  { id: 'tennis', label: 'Tennis', met: 7 },
  { id: 'calcio', label: 'Calcio / Basket', met: 8 },
  { id: 'sci', label: 'Sci di fondo moderato', met: 9 },
  { id: 'trekking', label: 'Escursionismo (trekking)', met: 6 },
];
export const SPORT_BY = Object.fromEntries(SPORTS.map((s) => [s.id, s]));

// altre attività a elenco (MET dal Compendium of Physical Activities, valori medi), per l'elenco «Sport» dell'anamnesi
export const EXTRA_SPORTS = [
  ['corsa8', 'Corsa lenta 8 km/h', 8.3],
  ['corsa12', 'Corsa veloce 12 km/h', 11.8],
  ['corsa14', 'Corsa 14 km/h', 14.5],
  ['camml', 'Camminata lenta', 2.8],
  ['cammm', 'Camminata moderata', 3.5],
  ['nordic', 'Nordic walking', 4.8],
  ['ciclol', 'Ciclismo leggero 15 km/h', 5.8],
  ['spinning', 'Spinning', 8.5],
  ['mtb', 'Mountain bike', 8.5],
  ['crossfit', 'CrossFit / circuito', 8],
  ['hiit', 'HIIT', 8],
  ['pesil', 'Pesi leggeri / moderati', 3.5],
  ['pesip', 'Pesi intensi / powerlifting', 6],
  ['corpo', 'Calisthenics / corpo libero', 5],
  ['aerobica', 'Aerobica / step', 7.3],
  ['zumba', 'Zumba / fitness musicale', 6.5],
  ['ellittica', 'Ellittica', 5],
  ['vogatore', 'Vogatore moderato', 7],
  ['tapis', 'Tapis roulant in pendenza', 9],
  ['corda', 'Corda per saltare', 11.8],
  ['boxe', 'Boxe / sacco', 7.8],
  ['arti', 'Arti marziali', 10.3],
  ['pugil', 'Kickboxing / MMA', 10.3],
  ['nuotol', 'Nuoto leggero', 6],
  ['acquag', 'Acquagym', 5.3],
  ['pallav', 'Pallavolo', 4],
  ['basket', 'Basket (partita)', 8],
  ['calciop', 'Calcio (partita)', 8.5],
  ['padel', 'Padel', 6],
  ['squash', 'Squash', 7.3],
  ['badm', 'Badminton', 5.5],
  ['rugby', 'Rugby', 8.3],
  ['golf', 'Golf (a piedi)', 4.8],
  ['sciD', 'Sci alpino', 5.3],
  ['snow', 'Snowboard', 5.3],
  ['pattin', 'Pattinaggio / skateboard', 7],
  ['remo', 'Canottaggio / canoa', 5],
  ['sup', 'Stand-up paddle / kayak', 4],
  ['arram', 'Arrampicata', 7.5],
  ['hike', 'Escursione in salita con zaino', 7.8],
  ['pilates', 'Pilates', 3],
  ['stretch', 'Stretching / mobilità', 2.3],
  ['tai', 'Tai chi', 3],
  ['danzaI', 'Danza intensa', 7.8],
  ['giard', 'Giardinaggio / lavori pesanti', 4.5],
  ['pulizie', 'Pulizie di casa', 3.3],
  ['lavoro', 'Lavoro fisico pesante', 6.5],
  ['bimbi', 'Giocare con i bambini (attivo)', 4],
].map(([id, label, met]) => ({ id, label, met }));

// costanti del foglio
export const K = {
  stepKcal: 0.045, // kcal per passo
  kmKcal: 60, // kcal per km a piedi
  minKcal: 6, // kcal per minuto di cammino
  tef: 0.1, // quota TEF/NEAT sul basale
  kcalKg: 7000, // kcal per kg di peso perso o preso
  days: 30, // giorni del mese
  leucine: 0.045, // g di leucina per kg a pasto
  waterLo: 30, // ml di acqua per kg al giorno
  waterHi: 40,
  fatDefault: 30, // % delle kcal ai grassi se non indicata
  carbSimple: 0.2, // quota di carboidrati semplici
  fatSplit: [2, 3, 1], // saturi : monoinsaturi : polinsaturi
  kcalP: 4,
  kcalC: 4,
  kcalF: 9,
};

export const num = parseNum;
const nn = (s) => {
  const n = num(s);
  return n != null && n > 0 ? n : 0;
};

// metabolismo basale con le due formule (sesso 'F' o 'M')
export const harrisBenedict = (sex, kg, cm, age) =>
  sex === 'F' ? 655.095 + 9.563 * kg + 1.8496 * cm - 4.6756 * age : 66.473 + 13.7516 * kg + 5.0033 * cm - 6.755 * age;
export const mifflin = (sex, kg, cm, age) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'F' ? -161 : 5);
export function bmrOf(sex, kg, cm, age) {
  const hb = harrisBenedict(sex, kg, cm, age);
  const mif = mifflin(sex, kg, cm, age);
  return { hb, mif, avg: (hb + mif) / 2 };
}
export const waterOf = (kg) => (kg > 0 ? { lo: (kg * K.waterLo) / 1000, hi: (kg * K.waterHi) / 1000 } : null);
export const leucineOf = (kg) => (kg > 0 ? kg * K.leucine : null);

export const emptyEnergy = () => ({
  loss: '',
  gain: '',
  prot: '',
  fat: '',
  steps: '',
  km: '',
  walk: '',
  sport: {},
  extra: [],
});
const str = (x, max = 12) => (typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, max) : '');
export function normEnergy(e) {
  const o = emptyEnergy();
  if (!e || typeof e !== 'object') return o;
  for (const k of ['loss', 'gain', 'prot', 'fat', 'steps', 'km', 'walk']) o[k] = str(e[k]);
  if (e.sport && typeof e.sport === 'object')
    for (const id of Object.keys(SPORT_BY)) {
      const r = e.sport[id];
      if (r && typeof r === 'object') o.sport[id] = { h: str(r.h), f: str(r.f), met: str(r.met) };
    }
  if (Array.isArray(e.extra))
    o.extra = e.extra
      .slice(0, 12)
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({ n: str(r.n, 40), met: str(r.met), h: str(r.h), f: str(r.f) }));
  return o;
}
// c'è almeno un dato inserito dal professionista?
export const hasEnergy = (e) => {
  const x = normEnergy(e);
  return !!(
    x.loss ||
    x.gain ||
    x.prot ||
    x.fat ||
    x.steps ||
    x.km ||
    x.walk ||
    Object.keys(x.sport).length ||
    x.extra.length
  );
};

// i = { sex, age, kg, cm, en (normEnergy), conds: [] }
export function energyOf({ sex, age, kg, cm, en, conds = [] } = {}) {
  const e = normEnergy(en);
  const missing = [];
  if (sex !== 'F' && sex !== 'M') missing.push('sesso');
  if (!(age > 0)) missing.push('età');
  if (!(cm > 0)) missing.push('altezza');
  if (!(kg > 0)) missing.push('peso');
  const warn = [];
  const loss = nn(e.loss);
  const gain = nn(e.gain);
  const goal = ((gain - loss) * K.kcalKg) / K.days;
  if (loss && gain)
    warn.push({
      id: 'both',
      text: 'Hai indicato sia perdita sia aumento di peso: le due voci si compensano. Lasciane una sola.',
    });
  const walk = { steps: nn(e.steps) * K.stepKcal, km: nn(e.km) * K.kmKcal, min: nn(e.walk) * K.minKcal };
  walk.total = walk.steps + walk.km + walk.min;
  const filled = [e.steps, e.km, e.walk].filter((x) => nn(x) > 0).length;
  if (filled > 1)
    warn.push({
      id: 'walk',
      text: 'Passi, km e minuti di cammino sono tre modi di dire la stessa cosa: se li compili tutti le kcal si sommano (come nel foglio). Di solito ne basta uno.',
    });

  const prot = { gkg: nn(e.prot) };
  const out = { ok: missing.length === 0, missing, goal, walk, warn, loss, gain, prot, rows: [] };
  // kcal degli sport: bastano il peso e le sedute (si vedono anche se mancano sesso, età o altezza per il basale)
  if (kg > 0) {
    const rows = [];
    for (const s of SPORTS) {
      const r = e.sport[s.id];
      const h = r ? nn(r.h) : 0;
      const f = r ? nn(r.f) : 0;
      const met = r && nn(r.met) > 0 ? nn(r.met) : s.met; // il MET lo può cambiare il professionista
      if (r) rows.push({ id: s.id, label: s.label, met, h, f, week: met * kg * h * f });
    }
    for (const [i, r] of e.extra.entries()) {
      const met = nn(r.met);
      rows.push({
        id: 'x' + i,
        label: r.n || 'Altra attività',
        met,
        h: nn(r.h),
        f: nn(r.f),
        week: met * kg * nn(r.h) * nn(r.f),
        extra: true,
      });
    }
    for (const r of rows) r.day = r.week / 7;
    out.rows = rows;
    out.sportWeek = rows.reduce((s, r) => s + r.week, 0);
    out.sportDay = out.sportWeek / 7;
  }
  if (out.ok) {
    out.bmr = bmrOf(sex, kg, cm, age);
    out.tef = out.bmr.avg * K.tef;
    out.maintenance = out.bmr.avg + out.tef + walk.total + out.sportDay;
    out.target = out.maintenance + goal;
    out.parts = [
      { id: 'bmr', label: 'Metabolismo basale', kcal: out.bmr.avg },
      { id: 'tef', label: 'Quota TEF/NEAT', kcal: out.tef },
      { id: 'walk', label: 'Cammino', kcal: walk.total },
      { id: 'sport', label: 'Sport', kcal: out.sportDay },
    ].map((p) => ({ ...p, pct: out.maintenance > 0 ? (p.kcal / out.maintenance) * 100 : 0 }));
    // macronutrienti: servono i g/kg di proteine; i grassi, se non indicati, sono il 30 % delle kcal
    const fatPct = nn(e.fat) || K.fatDefault;
    out.fatPct = fatPct;
    out.fatDefault = !nn(e.fat);
    if (out.target > 0 && prot.gkg > 0) {
      prot.g = prot.gkg * kg;
      prot.kcal = prot.g * K.kcalP;
      const fat = { pct: fatPct, kcal: (out.target * fatPct) / 100 };
      fat.g = fat.kcal / K.kcalF;
      const carb = { kcal: out.target - prot.kcal - fat.kcal };
      carb.g = carb.kcal / K.kcalC;
      out.prot = { ...prot, pct: (prot.kcal / out.target) * 100 };
      out.fat = fat;
      out.carb = { ...carb, pct: (carb.kcal / out.target) * 100, simple: Math.max(0, carb.g) * K.carbSimple };
      const t = K.fatSplit.reduce((a, b) => a + b, 0);
      out.fatSplit = {
        sat: (fat.g * K.fatSplit[0]) / t,
        mono: (fat.g * K.fatSplit[1]) / t,
        poly: (fat.g * K.fatSplit[2]) / t,
      };
      if (carb.kcal < 0)
        warn.push({
          id: 'carb',
          text: 'Proteine e grassi superano il fabbisogno: i carboidrati risultano negativi. Rivedi i g/kg o la quota di grassi.',
        });
    }
    out.water = waterOf(kg);
    out.leucine = leucineOf(kg);
    // segnalazioni di prudenza (non bloccano nulla)
    if (out.target < out.bmr.avg)
      warn.push({ id: 'low', text: 'Il fabbisogno risulta inferiore al metabolismo basale: rivedi l’obiettivo.' });
    if (Math.abs(goal) > 1000)
      warn.push({
        id: 'big',
        text: 'Differenza dal mantenimento superiore a 1000 kcal al giorno: valuta se è sostenibile.',
      });
    if (goal < 0 && conds.includes('gravidanza'))
      warn.push({ id: 'preg', text: 'In gravidanza o allattamento non si imposta un deficit calorico.' });
    if (goal < 0 && conds.includes('dca'))
      warn.push({
        id: 'dca',
        text: 'Con disturbi alimentari valuta con cautela deficit e conteggi, e coinvolgi lo specialista.',
      });
    if (prot.gkg > 0 && conds.includes('renale'))
      warn.push({ id: 'ren', text: 'Con una malattia renale l’apporto di proteine va concordato con il nefrologo.' });
  }
  return out;
}
