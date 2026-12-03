// Porzioni «a occhio»: traduce i grammi in misure che il paziente riconosce senza bilancia (cucchiai, fette, frutti, palmo, pugno…).
// Riferimenti per le misure casalinghe: Standard quantitativi delle porzioni (LARN, SINU) e tabella delle porzioni IEO SmartFood;
// palmo, pugno e manciata seguono il «metodo della mano» (la mano cresce con la persona). Sono stime: i calcoli restano in grammi.
// Funzioni pure, senza DOM: si provano in Node (test/occhio.test.mjs).
import { norm } from './text.js';

// modalità del piano (doc.portions): come compaiono le quantità in grammi nel PDF e nella vista Paziente
export const PORTION_MODES = [
  { key: 'g', label: 'Grammi', hint: 'Solo le grammature' },
  { key: 'both', label: 'Grammi e a occhio', hint: 'Es. «80 g ≈ 1 pugno»' },
  { key: 'eye', label: 'Solo a occhio', hint: 'Per chi non pesa: «1 pugno»' },
];
export const portionMode = (doc) => (doc && (doc.portions === 'both' || doc.portions === 'eye') ? doc.portions : 'g');

// misure note: plurale, femminile (per «scarsa/abbondante»), intera (non si divide: uova, biscotti, frutti) e spiegazione per la legenda
const DEF = {};
const def = (name, plural, f, whole, legend) =>
  (DEF[name] = { name, plural, f: !!f, whole: !!whole, legend: legend || '' });
def('cucchiaio', 'cucchiai', 0, 0, 'da tavola, raso');
def('cucchiaino', 'cucchiaini', 0, 0, 'da tè, raso');
def('tazza', 'tazze', 1, 0, 'da colazione (circa 200 ml)');
def('bicchiere', 'bicchieri', 0, 0, 'da acqua (circa 200 ml)');
def('vasetto', 'vasetti', 0, 0, 'monoporzione, come quello dello yogurt');
def('misurino', 'misurini', 0, 0, 'quello che trovi nella confezione');
def('pugno', 'pugni', 0, 0, 'il tuo pugno chiuso');
def('palmo', 'palmi', 0, 0, 'il palmo della tua mano, dita escluse, spesso quanto un dito');
def('manciata', 'manciate', 1, 0, 'quanto sta nella tua mano chiusa a coppa');
def('piatto', 'piatti', 0, 0, 'un piatto piano pieno');
def('scodella', 'scodelle', 1, 0, 'grande, come quella da insalata');
def('scatoletta', 'scatolette', 1, 0, 'piccola (80 g), già sgocciolata');
def('vaschetta', 'vaschette', 1, 0, 'da 125 g');
def('frutto medio', 'frutti medi', 0, 1, 'grande come una mela media');
def('frutto piccolo', 'frutti piccoli', 0, 1, 'grande come un mandarino');
def('frutto grande', 'frutti grandi', 0, 1, "grande come un'arancia grande");
def('fetta', 'fette', 1, 0);
def('fetta sottile', 'fette sottili', 1, 0);
def('fettina', 'fettine', 1, 0);
def('confezione', 'confezioni', 1, 0);
def('bottiglia', 'bottiglie', 1, 0);
def('mozzarella', 'mozzarelle', 1, 0, 'da 125 g');
def('patata piccola', 'patate piccole', 1, 0);
def('carota', 'carote', 1, 0);
def('zucchina', 'zucchine', 1, 0);
def('finocchio', 'finocchi', 0, 0);
def('cetriolo', 'cetrioli', 0, 0);
def('peperone', 'peperoni', 0, 0);
def('gambo', 'gambi', 0, 1);
def('ravanello', 'ravanelli', 0, 1);
def('pomodorino', 'pomodorini', 0, 1);
def('grappolo piccolo', 'grappoli piccoli', 0, 0);
def('piadina', 'piadine', 1, 0);
def('tortilla', 'tortillas', 1, 0);
def('burger', 'burger', 0, 1);
def('uovo', 'uova', 0, 1);
def('albume', 'albumi', 0, 1);
def('banana', 'banane', 1, 0);
def('biscotto', 'biscotti', 0, 1);
def('barretta', 'barrette', 1, 1);
def('brioche', 'brioche', 1, 1);
def('dattero', 'datteri', 0, 1);
def('pezzo', 'pezzi', 0, 1);
def('castagna', 'castagne', 1, 1);
def('mandorla', 'mandorle', 1, 1);
def('noce', 'noci', 1, 1);
def('nocciola', 'nocciole', 1, 1);
def('oliva', 'olive', 1, 1);
def('quadratino', 'quadratini', 0, 1);
def('galletta', 'gallette', 1, 1);
def('cracker', 'cracker', 0, 1);
def('grissino', 'grissini', 0, 1);
def('tarallo', 'taralli', 0, 1);
def('frisella', 'friselle', 1, 1);
def('pancake', 'pancake', 0, 1);
def('gel', 'gel', 0, 1);
def('fragola', 'fragole', 1, 1);
def('ciliegia', 'ciliegie', 1, 1);
def('mandarino', 'mandarini', 0, 1);
def('kiwi', 'kiwi', 0, 1);

const m = (name, grams) => ({ ...DEF[name], grams });
const FRUTTO = [m('frutto medio', 150), m('frutto grande', 200), m('frutto piccolo', 100)];

// regole sul nome (minuscolo, senza accenti): la prima che corrisponde vale. Una lista vuota = nessuna misura (resta in grammi).
const BY_NAME = [
  [
    /spinaci o frutti|\bqb\b|cannella|vaniglia|dolcificante|eritritolo|aroma|spezie|\bcaffe\b|mopur|nuggets|gamber|^burrata|^feta\b|avocado|platano|\bmiso\b|soia disidratata/,
    [],
  ],
  [
    /gnocchi|ravioli|tortellini|spatzle|pizza|polenta|noodles|crostini|\bpasta\b.*\bfresc|zuppa|minestrone|vellutata/,
    [],
  ],
  [/acqua|succo|spremut/, [m('bicchiere', 200)]],
  [/\bte\b|infuso|tisana/, [m('tazza', 200)]],
  [/kefir/, [m('bicchiere', 200)]],
  [/^latte|^bevanda (di|vegetale)|\blatte (di|scremato|intero|parz)/, [m('tazza', 200), m('bicchiere', 200)]],
  [/skyr|yogurt greco/, [m('vasetto', 150)]],
  [/yogurt/, [m('vasetto', 125)]],
  [/proteine|whey|\bin polvere\b/, [m('misurino', 30)]],
  [/maltodestrin|destrosio/, [m('cucchiaio', 10)]],
  [/farina|pan ?grattato|panko|crema di riso/, [m('cucchiaio', 10)]],
  [/gallett/, [m('galletta', 8)]],
  [/cracker/, [m('cracker', 6)]],
  [/grissin/, [m('grissino', 5)]],
  [/taralli|tarallin/, [m('tarallo', 10)]],
  [/frisell/, [m('frisella', 30)]],
  [/wasa/, [m('fetta', 11)]],
  [/fette biscottate/, [m('fetta', 10)]],
  [/pastina|per pastina|minestr/, [m('cucchiaio', 11)]],
  [/\bpasta\b|spaghetti|penne|fusilli|maccheroni/, [m('pugno', 80)]],
  [/weetabix/, [m('biscotto', 19)]],
  [/muesli|granola/, [m('cucchiaio', 10)]],
  [/avena/, [m('cucchiaio', 8)]],
  [/soffiat|corn ?flakes/, [m('tazza', 25)]],
  [/quinoa|cous ?cous/, [m('cucchiaio', 15)]],
  [/\briso\b|farro|orzo|grano saraceno|miglio|tapioca/, [m('cucchiaio', 20)]],
  [/piadin/, [m('piadina', 100)]],
  [/tortill/, [m('tortilla', 50)]],
  [/\bpane\b|panino|pan bauletto/, [m('fetta', 50), m('fetta sottile', 25)]],
  [/patat/, [m('patata piccola', 100)]],
  [/castagn/, [m('castagna', 10)]],
  [/hummus/, [m('cucchiaio', 15)]],
  [/legumi secchi|(ceci|fagioli|lenticchie) secch/, [m('cucchiaio', 14)]],
  [/legumi|\bceci\b|fagioli\b|lenticchi|piselli|edamame|lupini/, [m('cucchiaio', 20), m('piatto', 300)]],
  [/tonno/, [m('scatoletta', 52)]],
  [/salmone affumicato/, [m('fetta', 10)]],
  [/bresaola/, [{ ...m('fettina', 9), whole: true }]],
  [/prosciutto crudo|speck/, [{ ...m('fetta', 12), whole: true }]],
  [/prosciutto cotto|affettat|fesa di tacchino/, [{ ...m('fetta', 15), whole: true }]],
  [/burger/, [m('burger', 100)]],
  [
    /pesce|merluzzo|nasello|orata|branzino|salmone|platessa|sogliola|trota|spigola|baccala|halibut|sgombro|rana pescatrice|triglia|dentice|sarago|sardin|alici|acciugh|aringa|cernia|rombo|ricciola|palombo/,
    [m('palmo', 100)],
  ],
  [/tofu|tempeh|seitan|straccetti/, [m('palmo', 100)]],
  [
    /pollo|tacchino|manzo|vitello|maiale|carne|lonza|coniglio|agnello|cavallo|hamburger|bistecca|fesa/,
    [m('palmo', 100)],
  ],
  [/grana|parmigian|formaggio grattugiato/, [m('cucchiaio', 10)]],
  [
    /ricotta|fiocchi di latte|quark|philadelphia|spalmabil|crescenza|stracchino|robiola|formagg(io|i) (fresc|magr|grass)|cremos/,
    [m('cucchiaio', 25)],
  ],
  [/mozzarell|fiordilatte/, [m('mozzarella', 125)]],
  [
    /stagionat|provolone|scamorza|taleggio|brie|caciotta|pecorino|emmental|fontina|asiago|edamer|formagg/,
    [m('fetta', 25)],
  ],
  [/albume/, [m('albume', 33)]],
  [/\buov/, [m('uovo', 50)]],
  [/frutti di bosco|mirtill|lampon|more di gelso/, [m('vaschetta', 125)]],
  [/disidratat|essiccat|secchi|secche/, [m('pezzo', 10)]],
  [/dattero|datteri/, [m('dattero', 10)]],
  [/\buva\b/, [m('grappolo piccolo', 150)]],
  [/banana/, [m('banana', 120)]],
  [/fragol/, [m('fragola', 15)]],
  [/ciliegie\b/, [m('ciliegia', 7)]],
  [/ananas/, [m('fetta', 100)]],
  [/melone|anguria/, [m('fetta', 200)]],
  [/mandarin|clementin/, [m('mandarino', 75)]],
  [/kiwi/, [m('kiwi', 75)]],
  [
    /^frutta( di stagione| fresca|$)|^mel[ae]\b|^per[ae]\b|^aranc|^pesche?\b|^albicocch|^prugn|^susin|^mango|^cachi|^fich|^nettarin|^frutto/,
    FRUTTO,
  ],
  [/\bsemi\b|\bchia\b|\blino\b|canapa/, [m('cucchiaio', 8), m('cucchiaino', 3)]],
  [/passata|pelati|polpa di pomodoro/, [m('cucchiaio', 15)]],
  [/pomodorin|ciliegin/, [m('pomodorino', 15)]],
  [/carot/, [m('carota', 60)]],
  [/finocchi/, [m('finocchio', 200)]],
  [/cetriol/, [m('cetriolo', 200)]],
  [/sedano/, [m('gambo', 40)]],
  [/ravanell/, [m('ravanello', 15)]],
  [/peperon/, [m('peperone', 200)]],
  [/zucchin/, [m('zucchina', 100)]],
  [/insalat|lattuga|rucola|valerian|songino|misticanza|indivia|radicchio/, [m('scodella', 80)]],
  [
    /verdur|ortaggi|broccol|spinaci|bieta|biete|cavol|\bzucca\b|melanzan|fagiolini|carciof|asparag|minestrone/,
    [m('piatto', 400)],
  ],
  [/^frutta secca/, [m('manciata', 30)]],
  [/burro di|crema di|tahin/, [m('cucchiaino', 5), m('cucchiaio', 15)]],
  [/pistacch|anacard|arachid/, [m('manciata', 30)]],
  [/mandorl/, [m('mandorla', 1.5)]],
  [/\bnoci\b|\bnoce\b/, [m('noce', 5)]],
  [/nocciol/, [m('nocciola', 1.5)]],
  [/cocco/, [m('cucchiaio', 5)]],
  [/cioccolat/, [m('quadratino', 5)]],
  [/cacao/, [m('cucchiaino', 3), m('cucchiaio', 8)]],
  [/\bolio\b/, [m('cucchiaio', 10), m('cucchiaino', 5)]],
  [/maio|maionese/, [m('cucchiaino', 5), m('cucchiaio', 15)]],
  [/burro|margarina/, [m('cucchiaino', 5)]],
  [/\boliv/, [m('oliva', 4)]],
  [/zucchero/, [m('cucchiaino', 5)]],
  [/miele/, [m('cucchiaino', 7)]],
  [/marmellat|confettur|composta/, [m('cucchiaino', 8)]],
  [/biscott/, [m('biscotto', 10)]],
];

// se il nome non dice nulla, la categoria (minuscolo, senza accenti)
const BY_CAT = [
  [/frutta secca/, [m('manciata', 30)]],
  [/^frutta/, FRUTTO],
  [/verdur/, [m('piatto', 400)]],
  [/pesce|carne|alternative vegetali/, [m('palmo', 100)]],
  [/^uova/, [m('uovo', 50)]],
  [/yogurt/, [m('vasetto', 125)]],
  [/^latte/, [m('tazza', 200), m('bicchiere', 200)]],
  [/formagg/, [m('fetta', 25)]],
  [/legumi/, [m('cucchiaio', 20)]],
  [/cereali da colazione/, [m('cucchiaio', 10)]],
  [/proteine in polvere/, [m('misurino', 30)]],
  [/cioccolat/, [m('quadratino', 5)]],
  [/grassi e condimenti/, [m('cucchiaio', 10), m('cucchiaino', 5)]],
];

// confezione indicata nel nome: «Zuppa proteica (400g)», «Burger vegetale (110g)»
function packageMeasure(n) {
  const x = n.match(/\((\d+(?:[.,]\d+)?)\s*g\)/);
  if (!x) return null;
  const grams = parseFloat(x[1].replace(',', '.'));
  if (!(grams > 0)) return null;
  const name = /burger/.test(n)
    ? 'burger'
    : /drink|bevanda|latte/.test(n)
      ? 'bottiglia'
      : /yogurt|quark|skyr|dessert/.test(n)
        ? 'vasetto'
        : 'confezione';
  return { ...DEF[name], grams };
}

const FEM_E = new Set(['noce', 'brioche', 'fette', 'confezione', 'porzione']);
// plurale italiano di una misura scritta a mano: «tappo» → «tappi», «tazza» → «tazze», «fetta sottile» → «fette sottili»
export function guessPlural(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .map((w) =>
      /io$/.test(w)
        ? w.slice(0, -1)
        : /[cg]a$/.test(w)
          ? w.slice(0, -1) + 'he'
          : /[cg]o$/.test(w)
            ? w.slice(0, -1) + 'hi'
            : /a$/.test(w)
              ? w.slice(0, -1) + 'e'
              : /[oe]$/.test(w)
                ? w.slice(0, -1) + 'i'
                : w,
    )
    .join(' ');
}
// una misura scritta dal professionista (unità dell'alimento o misura a occhio personalizzata): completa plurale, genere, «intera»
function fromUser(u) {
  const name = String(u.name || '').trim();
  const known = DEF[name];
  const last = norm(name).split(' ')[0];
  return {
    name,
    plural: String(u.plural || '').trim() || (known ? known.plural : guessPlural(name)),
    f: known ? known.f : /a$/.test(last) || FEM_E.has(last),
    whole: known ? known.whole : false,
    legend: known ? known.legend : '',
    grams: +u.grams,
  };
}

const SKIP_UNIT = /^(g|ml|porzione|porzioni)$/;
// righe da tradurre: in grammi o millilitri, o in «porzioni» (troppo vaghe per chi non pesa: «1 porzione» di frutta → «1 frutto medio»)
export const eyeConvertible = (unit) => !unit || unit === 'g' || unit === 'ml' || /^porzion/.test(norm(unit));
// le misure candidate per un alimento, in ordine di preferenza. food.eye: misura scelta dal professionista ({name, plural, grams}) o false = nessuna
export function eyeMeasures(food) {
  if (!food) return [];
  if (food.eye === false) return [];
  if (food.eye && food.eye.name && +food.eye.grams > 0) return [fromUser(food.eye)];
  const out = [];
  for (const u of food.units || []) {
    if (!u || u.kind === 'resa' || !(+u.grams > 0) || SKIP_UNIT.test(norm(u.name).trim())) continue;
    out.push(fromUser(u));
  }
  const n = norm(food.name);
  const pk = packageMeasure(n);
  if (pk) return dedupe([...out, pk]);
  if (/\+|\d\s*g\b/.test(n)) return out; // composti («Albume + 2 uova», «Uova e 10g di parmigiano»): solo le unità dell'alimento
  const hit = BY_NAME.find(([re]) => re.test(n)) || BY_CAT.find(([re]) => re.test(norm(food.cat)));
  if (hit) out.push(...hit[1].map((x) => ({ ...x })));
  return dedupe(out);
}
const dedupe = (list) => list.filter((x, i) => list.findIndex((y) => y.name === x.name) === i);

// la misura automatica (senza personalizzazioni): per mostrarla come suggerimento nella gestione degli alimenti
export const autoEyeMeasure = (food) => (food ? eyeMeasures({ ...food, eye: undefined })[0] || null : null);

const MAX_ERR = 0.35; // oltre questo scarto la misura non rappresenta la quantità
// mezzi solo fino a 2 e ½ («½ cucchiaio», «1 fetta e ½»); da 3 in su numeri interi, più facili da contare
const roundFor = (n, whole) => (whole || n >= 2.75 ? Math.round(n) : Math.round(n * 2) / 2);

function countText(r, mm) {
  const k = Math.floor(r + 1e-9);
  const half = r - k > 0.25;
  if (k === 0) return `½ ${mm.name}`;
  const noun = k === 1 ? mm.name : mm.plural;
  return `${k} ${noun}${half ? ' e ½' : ''}`;
}
const qual = (mm, many, more) =>
  more ? (many ? 'abbondanti' : 'abbondante') : mm.f ? (many ? 'scarse' : 'scarsa') : many ? 'scarsi' : 'scarso';

// la porzione a occhio per una quantità in grammi: { text: "1 pugno scarso", name, legend } oppure null (resta in grammi)
export function eyePortion(food, grams) {
  if (!food || !(grams > 0)) return null;
  const cands = eyeMeasures(food);
  let best = null;
  cands.forEach((mm, i) => {
    const n = grams / mm.grams;
    const r = roundFor(n, mm.whole);
    if (!(r > 0)) return;
    const err = Math.abs(n - r) / n;
    if (err > MAX_ERR) return;
    const frac = r % 1 !== 0;
    const score =
      err +
      (r < 1 ? 0.12 : 0) +
      (!mm.whole ? 0.01 * r + (r > 6 ? 0.05 * (r - 6) : 0) : 0) + // meglio «2 cucchiai» che «6 cucchiaini»
      i * 0.03 +
      (frac && r > 1 ? 0.06 : 0); // i mezzi oltre l'1 («2 fette e ½») si leggono peggio
    if (!best || score < best.score) best = { mm, r, n, score, err };
  });
  if (!best) return null;
  const { mm, r, n } = best;
  let text = countText(r, mm);
  // «scarso / abbondante» solo per misure divisibili e conteggi tondi (1, 2, ½): sui mezzi lo scarto è già piccolo
  if (!mm.whole && (r % 1 === 0 || r === 0.5) && r < 10) {
    const d = (n - r) / r;
    if (Math.abs(d) > 0.12) text += ' ' + qual(mm, r > 1, d > 0);
  }
  return { text, name: mm.name, legend: mm.legend, count: r };
}

// tutte le righe visibili (con alimento) di un elenco di blocchi del piano
function eachRow(blocks, fn) {
  for (const b of blocks || []) {
    if (!b || b.hidden) continue;
    if (b.rows && (b.type === 'foods' || b.type === 'exchange')) b.rows.forEach((row) => !row.hidden && fn(row));
    if (b.children) eachRow(b.children, fn);
    if (b.options) b.options.forEach((o) => eachRow(o.children, fn));
  }
}
const inGrams = (r) => r && r.food && r.qty != null && eyeConvertible(r.unit);
const gramsOf = (r) => (r.shownGrams != null ? r.shownGrams : r.grams);

// per il PDF e la vista Paziente: le misure usate (con la loro spiegazione) e gli alimenti rimasti senza misura
export function eyeSummary(doc, calc) {
  const used = new Map(),
    missing = new Set();
  if (portionMode(doc) === 'g') return { legend: [], missing: [] };
  const blocks = [...(doc.general || []), ...(doc.plan || []), ...((doc.notes && doc.notes.blocks) || [])];
  eachRow(blocks, (row) => {
    const r = calc.byRow[row.id];
    if (!inGrams(r)) return;
    const e = eyePortion(r.food, gramsOf(r));
    if (!e) missing.add(r.food.name);
    else if (e.legend && !used.has(e.name)) used.set(e.name, e.legend);
  });
  const order = Object.keys(DEF);
  const legend = [...used.entries()]
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([name, text]) => ({ name: name[0].toUpperCase() + name.slice(1), text }));
  return { legend, missing: [...missing] };
}

// piano settimanale: la porzione a occhio di una riga (l.n nome mostrato, l.f alimento del database per categoria e unità).
// of(l) restituisce { text, name, legend } come eyePortion, oppure null
export function lineEye(doc, db) {
  const mode = portionMode(doc);
  if (mode === 'g') return null;
  return {
    mode,
    of(l) {
      const f = l.f && db && db.byId ? db.byId.get(l.f) : null;
      const food = {
        name: l.n || (f ? f.name : ''),
        cat: f ? f.cat : '',
        units: f ? f.units : [],
        eye: f ? f.eye : undefined,
      };
      return eyePortion(food, l.q * (l.pu || 1));
    },
  };
}

export const EYE_NOTE = 'Le porzioni a occhio sono indicative: se puoi, ogni tanto controllale con la bilancia.';
