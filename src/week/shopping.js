// Lista della spesa: somma gli alimenti della settimana (solo i pasti inclusi e i giorni scelti) e li divide per reparto del supermercato.
// Funzioni pure (nessuna dipendenza dal browser). I pesi sono quelli del piano: a crudo e al netto degli scarti, salvo dove il nome dice altro.
import { fmtNum } from '../engine.js';
import { norm } from '../text.js';
import { DAYS, DAYS_S, lineGrams } from './lines.js';

// reparti nell'ordine in cui di solito si fa il giro del supermercato
export const SECTIONS = [
  { id: 'veg', label: 'Frutta e verdura' },
  { id: 'bread', label: 'Pane, pasta, riso e cereali' },
  { id: 'meat', label: 'Carne e salumi' },
  { id: 'fish', label: 'Pesce' },
  { id: 'dairy', label: 'Uova, latte, yogurt e formaggi' },
  { id: 'pulses', label: 'Legumi e proteine vegetali' },
  { id: 'fats', label: 'Olio, frutta secca e semi' },
  { id: 'pantry', label: 'Dispensa, dolci e bevande' },
  { id: 'supp', label: 'Integratori e prodotti proteici' },
  { id: 'other', label: 'Altro' },
];

// categoria del database degli alimenti → reparto
const BY_CAT = {
  Frutta: 'veg',
  Verdura: 'veg',
  'Cereali, pane e derivati (fonti di carboidrati)': 'bread',
  'Cereali da colazione e sostituti del pane': 'bread',
  'Carne e affettati': 'meat',
  Pesce: 'fish',
  Uova: 'dairy',
  'Latte e bevande vegetali': 'dairy',
  'Yogurt e latti fermentati': 'dairy',
  Formaggi: 'dairy',
  Legumi: 'pulses',
  'Alternative vegetali alle proteine': 'pulses',
  'Grassi e condimenti': 'fats',
  'Frutta secca, semi e creme': 'fats',
  'Dolcificanti, condimenti dolci e spezie': 'pantry',
  'Salse e condimenti': 'pantry',
  'Cioccolato e cacao': 'pantry',
  'Dolci e snack': 'pantry',
  Bevande: 'pantry',
  'Proteine in polvere': 'supp',
  'Prodotti proteici pronti': 'supp',
  'Sport e integrazione': 'supp',
};
// per gli alimenti aggiunti a mano (categorie libere) e per le eccezioni nei nomi (l'avocado sta fra i «grassi» ma si compra con la frutta,
// burro e panna con i latticini)
const NAME_RULES = [
  [/\bavocado\b/, 'veg'],
  [/^(burro|panna)\b(?!.*(arachid|mandorl|frutta secca|nocciol|pistacc))/, 'dairy'],
  [
    /\b(banan|platano|mela\b|mele\b|pera\b|pere\b|arancia|arance|mandarin|kiwi|fragol|mirtill|lampon|frutti di bosco|frutta|uva\b|ananas|pesca|pesche|albicocc|melone|anguria|limone|verdur|insalata|rucola|pomodor|zucchin|spinaci|carota|carote|finocch|cetriol|sedano|peperon|melanzan|broccol|cavolfior|cavolo|funghi|patata|patate)/,
    'veg',
  ],
  [
    /\b(pane|pasta|riso|farro|orzo|quinoa|couscous|cous cous|avena|fiocchi|cornflakes|fette biscottate|gallette|crackers|cracker|grissini|tortilla|wrap|piadina|gnocchi|noodles|biscott|wasa|friselle|panko|weetabix|muesli|granola|brioche|cornett|croissant|plumcake|pancake)/,
    'bread',
  ],
  [
    /\b(pollo|tacchino|manzo|vitello|maiale|agnello|coniglio|prosciutto|bresaola|speck|salume|affettat|carne|hamburger|salsiccia|fesa)/,
    'meat',
  ],
  [
    /\b(pesce|salmone|tonno|merluzzo|orata|branzino|spigola|trota|gamber|calamar|polpo|sogliola|nasello|sgombro|acciug|sardin|cozze|vongole|baccal)/,
    'fish',
  ],
  [
    /\b(latte|yogurt|kefir|formaggio|mozzarella|ricotta|parmigian|grana|pecorino|scamorza|feta|fiocchi di latte|skyr|uova|uovo|albume|philadelphia|stracchino|mascarpone|caprino|burrata|crescenza|quark|panna)/,
    'dairy',
  ],
  [/\b(legum|ceci|fagioli|lenticchie|piselli|soia|tofu|tempeh|seitan|edamame|hummus|burger vegetal)/, 'pulses'],
  [/\b(olio|olive|noci|mandorle|nocciole|pistacchi|anacardi|arachidi|castagne|semi|burro di|crema di)\b/, 'fats'],
  [/\b(proteine|whey|barretta|protein|integrator|maltodestrin|destrosio|gel |isotonic|creatina)/, 'supp'],
  [
    /\b(t[eè]\b|infus|caff[eè]|acqua|succo|zucchero|miele|marmellata|cioccolat|cacao|dolcificant|spezie|aceto|sale\b|maio|maionese|ketchup|senape|salsa)/,
    'pantry',
  ],
];

export function sectionOf(food, name) {
  const n = norm(name || (food && food.name) || '');
  for (const [re, sec] of NAME_RULES.slice(0, 2)) if (re.test(n)) return sec; // eccezioni note: prima della categoria
  if (food && BY_CAT[food.cat]) return BY_CAT[food.cat];
  for (const [re, sec] of NAME_RULES.slice(2)) if (re.test(n)) return sec;
  if (food && food.name) {
    const m = norm(food.name);
    for (const [re, sec] of NAME_RULES.slice(2)) if (re.test(m)) return sec;
  }
  return 'other';
}

// latte e bevande: nel piano sono in grammi, ma si comprano a volume (1 g ≈ 1 ml: lo scarto è di qualche per cento, irrilevante per la spesa)
const isLiquid = (food, name) =>
  !!(food && (food.cat === 'Latte e bevande vegetali' || food.cat === 'Bevande')) ||
  /^(latte|bevanda|succo|spremuta)\b/.test(norm(name));

// prodotti che si comprano in confezione e durano più di una settimana (frutta secca e creme, semi, olio, burro, olive, miele, marmellate,
// zucchero e dolcificanti, spezie, cacao, proteine in polvere, maltodestrine): nella lista solo il nome, «20 g di burro di arachidi» non serve a chi fa la spesa
const PACK_CAT = new Set([
  'Frutta secca, semi e creme',
  'Dolcificanti, condimenti dolci e spezie',
  'Proteine in polvere',
]);
const PACK_RE =
  /^(olio|olive|burro|margarina|frutta secca|crema di|crema spalmabile|mandorl|noci\b|nocciol|pistacc|anacard|arachid|pinoli|semi\b|tahin|cocco grattugiat|miele|sciroppo|marmellat|confettur|zucchero|dolcificant|eritritolo|stevia|cannella|vaniglia|spezie|sale\b|pepe\b|aceto|maionese|ketchup|senape|salsa di soia|succo di limone|cacao|proteine in polvere|whey|maltodestrin|destrosio)/;
export const isPackaged = (food, name) => {
  const n = norm(name || (food && food.name) || '');
  if (/^burro\b/.test(n) || PACK_RE.test(n)) return true;
  if (!food) return false;
  if (PACK_CAT.has(food.cat)) return true;
  return /^(olio|olive|burro|cacao|maltodestrin|destrosio)/.test(norm(food.name || ''));
};

// ---------------------------------------------------------------- quantità
export const fmtGrams = (g) => {
  const r = Math.round(g);
  return r >= 1000 ? `${fmtNum(r / 1000, 2)} kg` : `${r} g`;
};
export const fmtMl = (ml) => {
  const r = Math.round(ml);
  return r >= 1000 ? `${fmtNum(r / 1000, 2)} l` : `${r} ml`;
};
// «uovo» e «uova», «fetta» e «fette»: stesso pezzo (stesse prime tre lettere e stessi grammi per pezzo)
const unitKey = (l) =>
  norm(l.u || '')
    .replace(/[^a-z]/g, '')
    .slice(0, 3) +
  ':' +
  Math.round((l.pu || 1) * 10);

// ---------------------------------------------------------------- la lista
// week: piano settimanale del documento · db: database degli alimenti (con byId) · days: indici 0–6 dei giorni da includere (tutti se manca)
export function shoppingList(week, db, { days } = {}) {
  const chosen =
    days && days.length
      ? [...new Set(days)].filter((d) => d >= 0 && d < 7).sort((a, b) => a - b)
      : [0, 1, 2, 3, 4, 5, 6];
  const dset = new Set(chosen);
  const meals = ((week && week.meals) || []).filter((m) => m.on && week.cells && week.cells[m.id]);
  const acc = new Map();
  for (const m of meals)
    for (let d = 0; d < 7; d++) {
      if (!dset.has(d)) continue;
      const c = week.cells[m.id][d];
      for (const l of (c && c.lines) || []) {
        const name = String(l.n || '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!name) continue;
        const key = norm(name);
        let it = acc.get(key);
        if (!it) {
          const food = l.f && db && db.byId ? db.byId.get(l.f) : null;
          it = {
            key,
            name,
            section: sectionOf(food, name),
            liquid: isLiquid(food, name),
            pack: isPackaged(food, name),
            grams: 0,
            plain: 0,
            allMl: true,
            approx: 0,
            notes: [],
            pieces: new Map(),
            times: 0,
            days: new Set(),
          };
          acc.set(key, it);
        }
        it.times++;
        it.days.add(d);
        if (l.q == null) {
          // senza quantità («a piacere», «max 200 g»): si elenca, e con i grammi stimati del piano si dà un ordine di grandezza
          it.allMl = false;
          if (l.gx) it.approx += l.gx;
          const t = String(l.t || '').trim();
          if (t && !it.notes.includes(t)) it.notes.push(t);
          continue;
        }
        it.grams += lineGrams(l);
        if (!l.u || l.u === 'g' || l.u === 'ml') {
          it.plain++;
          if (l.u !== 'ml') it.allMl = false;
        } else {
          it.allMl = false;
          const k = unitKey(l);
          const u = it.pieces.get(k) || { q: 0, one: null, many: null };
          u.q += l.q;
          if (l.q === 1) u.one = u.one || l.u;
          else u.many = u.many || l.u;
          it.pieces.set(k, u);
        }
      }
    }
  const items = [];
  for (const it of acc.values()) {
    // a pezzi solo se tutte le righe usano lo stesso pezzo (le uova: «uovo» e «uova» sono lo stesso); altrimenti vale il peso totale
    const one = !it.plain && it.pieces.size === 1 ? [...it.pieces.values()][0] : null;
    const out = {
      key: it.key,
      name: it.name,
      section: it.section,
      times: it.times,
      days: [...it.days].sort((a, b) => a - b),
      grams: it.grams,
      approx: it.approx,
      notes: it.notes,
      pieces: one ? { q: one.q, unit: one.q === 1 ? one.one || one.many : one.many || one.one } : null,
      ml: !one && it.grams > 0 && it.allMl,
      liquid: it.liquid,
      pack: it.pack,
    };
    out.qty = qtyText(out);
    items.push(out);
  }
  const collator = new Intl.Collator('it');
  const sections = SECTIONS.map((s) => ({
    id: s.id,
    label: s.label,
    items: items.filter((i) => i.section === s.id).sort((a, b) => collator.compare(a.name, b.name)),
  })).filter((s) => s.items.length);
  return { days: chosen, sections, count: items.length, totalGrams: items.reduce((sum, i) => sum + (i.grams || 0), 0) };
}

// «14 uova (≈ 840 g)», «1,2 kg», «1,5 l», «a piacere · ≈ 2,8 kg», oppure vuoto se non c'è alcuna indicazione o se il prodotto si compra in confezione
export function qtyText(it) {
  if (it.pack) return ''; // in confezione: solo il nome
  if (it.pieces) {
    const p = `${fmtNum(it.pieces.q, 1)} ${it.pieces.unit || ''}`.trim();
    return it.grams > 0 ? `${p} (≈ ${fmtGrams(it.grams)})` : p;
  }
  if (it.grams > 0) return it.ml ? fmtMl(it.grams) : it.liquid ? fmtMl(it.grams) : fmtGrams(it.grams);
  const parts = [];
  if (it.notes && it.notes.length) parts.push(it.notes.join(', '));
  if (it.approx > 0) parts.push(`≈ ${fmtGrams(it.approx)}`);
  return parts.join(' · ');
}

// «tutta la settimana», «Lun, Mar, Mer»
export const daysLabel = (days) =>
  !days || days.length === 7 ? 'tutta la settimana' : days.map((d) => DAYS_S[d]).join(', ');
export const daysLong = (days) =>
  !days || days.length === 7 ? 'lunedì–domenica' : days.map((d) => DAYS[d].toLowerCase()).join(', ');

// testo da incollare in un messaggio o in un promemoria
export function shoppingText(list, { patient = '', title = 'Lista della spesa' } = {}) {
  const out = [`${title.toUpperCase()}${patient ? ' — ' + patient : ''}`, `Giorni: ${daysLabel(list.days)}`];
  for (const s of list.sections) {
    out.push('', s.label.toUpperCase());
    for (const i of s.items) out.push(i.qty ? `- ${i.name}: ${i.qty}` : `- ${i.name}`);
  }
  return out.join('\n');
}
