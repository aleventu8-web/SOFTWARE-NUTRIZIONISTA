// Carboidrati nei giorni di allenamento: il programma PROPONE un punto di partenza, decide il professionista.
// Riferimento: Thomas, Erdman, Burke. Position of the Academy of Nutrition and Dietetics, Dietitians of Canada and the American College
// of Sports Medicine: Nutrition and Athletic Performance. J Acad Nutr Diet 2016;116:501-528 (fasce di carboidrati in g/kg di peso al giorno).
// Le fasce sono pensate per atleti e persone molto attive: per chi si allena poco servono più cautela e giudizio clinico.
// DATI SANITARI: il peso viene dai controlli del paziente; il risultato resta nella cartella del paziente e non entra mai nei PDF.

// numero come lo scrive chi compila: virgola o punto (stessa regola dei controlli, senza dipendere da loro)
const parseNum = (s) => {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  if (s == null) return null;
  const t = String(s).trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
};

export const FUEL_REF =
  'Academy of Nutrition and Dietetics, Dietitians of Canada, ACSM (2016): Nutrition and Athletic Performance';
export const FUEL_LEVELS = [
  { id: 'light', label: 'Leggero', hint: 'bassa intensità o attività di abilità', lo: 3, hi: 5 },
  { id: 'moderate', label: 'Moderato', hint: 'circa 1 ora al giorno', lo: 5, hi: 7 },
  { id: 'high', label: 'Alto', hint: '1–3 ore al giorno di esercizio da moderato a intenso', lo: 6, hi: 10 },
  { id: 'very', label: 'Molto alto', hint: 'oltre 4–5 ore al giorno', lo: 8, hi: 12 },
];
const LV = Object.fromEntries(FUEL_LEVELS.map((l) => [l.id, l]));
export const KCAL_PER_G_CARB = 4;
const MAX_G_KG = 14; // oltre non ha senso: è un errore di battitura
const r1 = (x) => Math.round(x * 10) / 10;

export const emptyFuel = () => ({ lvl: '', rest: null, train: null, days: 0, u: 0 });

// forma sicura (da file o da registro): livello valido, g/kg numerici tra 0 e 14, giorni da 0 a 7
export function normFuel(x) {
  const f = emptyFuel();
  if (!x || typeof x !== 'object') return f;
  f.lvl = LV[x.lvl] ? x.lvl : '';
  for (const k of ['rest', 'train']) {
    const n = parseNum(x[k]);
    f[k] = n != null && n >= 0 && n <= MAX_G_KG ? r1(n) : null;
  }
  const d = Math.round(Number(x.days));
  f.days = d >= 0 && d <= 7 ? d : 0;
  f.u = Number(x.u) || 0;
  return f;
}
export const hasFuel = (f) => !!f && (!!f.lvl || f.rest != null || f.train != null);

// proposta di partenza: giorno di riposo al centro della fascia «leggero», giorno di allenamento al centro della fascia scelta
export function proposeFuel(lvl) {
  const L = LV[lvl];
  if (!L) return null;
  const mid = (l) => r1((l.lo + l.hi) / 2);
  return { rest: mid(LV.light), train: mid(L) };
}

// numeri della settimana. weight in kg, f = {rest, train, days}. Ritorna null se manca qualcosa di indispensabile.
export function fuelPlan(weight, f) {
  const w = parseNum(weight);
  if (!(w > 20 && w < 400) || !f || f.rest == null || f.train == null) return null;
  const days = Math.min(7, Math.max(0, Math.round(Number(f.days) || 0)));
  const rest = Math.round(f.rest * w);
  const train = Math.round(f.train * w);
  const diffG = train - rest;
  const weekG = train * days + rest * (7 - days);
  const avgG = Math.round(weekG / 7);
  return {
    weight: w,
    days,
    rest,
    train,
    diffG,
    diffKcal: diffG * KCAL_PER_G_CARB,
    weekG,
    avgG,
    avgGkg: r1(avgG / w),
    // dove cadono i valori scelti rispetto alle fasce di riferimento
    restInBand: bandOf(f.rest),
    trainInBand: bandOf(f.train),
  };
}

// fasce di riferimento che contengono il valore (g/kg)
export function bandOf(gkg) {
  return FUEL_LEVELS.filter((l) => gkg >= l.lo && gkg <= l.hi).map((l) => l.id);
}

// avvisi da mostrare accanto ai numeri (testo breve, mai bloccanti)
export function fuelNotes(f, lvl) {
  const out = [];
  if (!f || f.rest == null || f.train == null) return out;
  if (f.train < f.rest)
    out.push('Il giorno di allenamento ha meno carboidrati del giorno di riposo: controlla che sia voluto.');
  const L = LV[lvl];
  if (L && (f.train < L.lo || f.train > L.hi))
    out.push(
      `Il valore del giorno di allenamento è fuori dalla fascia «${L.label.toLowerCase()}» (${L.lo}–${L.hi} g/kg): va bene se lo hai deciso tu, motivalo nelle note.`,
    );
  if (f.train > LV.high.hi) out.push('Valori molto alti: sono pensati per atleti con molte ore di allenamento.');
  return out;
}
