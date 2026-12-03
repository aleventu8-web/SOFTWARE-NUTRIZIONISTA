// Piano settimanale · cosa chiede il protocollo: frequenze («pesce 2-3 volte»), classificazione degli alimenti per frequenza e tabella carne/pesce.
import { hasVariant } from '../constraints.js';
import { norm } from '../text.js';

// ------------------------------------------------------------------ frequenze del protocollo
export const RULE_LABEL = {
  proc: 'Carni processate e affettati',
  red: 'Carne rossa',
  white: 'Carne bianca',
  fatfish: 'Pesce grasso (omega-3)',
  leanfish: 'Pesce magro',
  hgfish: 'Pesci ricchi di mercurio',
  fish: 'Pesce',
  eggs: 'Uova',
  cheese: 'Formaggi freschi',
  dairy: 'Latte e yogurt',
  legumes: 'Legumi',
};

// schema "di casa" (quello dei protocolli mediterranei), usato solo se il protocollo non ne scrive uno
const STD = [
  ['proc', 0, 1, 'week'],
  ['red', 1, 2, 'week'],
  ['white', 2, 3, 'week'],
  ['fatfish', 2, 3, 'week'],
  ['leanfish', 2, 4, 'week'],
  ['eggs', 3, 4, 'week'],
  ['cheese', 2, 3, 'week'],
  ['dairy', 1, 2, 'day'],
  ['hgfish', 0, 1, 'week'],
  ['legumes', 4, 7, 'week'],
];

const KETO = [
  ['proc', 0, 2, 'week'],
  ['red', 0, 1, 'week'],
  ['white', 4, 5, 'week'],
  ['eggs', 3, 4, 'week'],
  ['cheese', 3, 4, 'week'],
];

const FAT_FISH = ['sgombr', 'sardin', 'alic', 'acciug', 'aring', 'salmon'];

const HG_FISH = ['pesce spada', 'tonno rosso', 'verdesca', 'luccio', 'squalo', 'cernia'];

const stem = (t) =>
  norm(t)
    .trim()
    .replace(/[aeio]$/, '');

function ruleKey(rest) {
  if (/mercurio/.test(rest)) return 'hgfish';
  if (/pesce grasso|omega/.test(rest)) return 'fatfish';
  if (/pesce magro/.test(rest)) return 'leanfish';
  if (/process|salum|affettat/.test(rest)) return 'proc';
  if (/carne rossa|\brossa\b/.test(rest)) return 'red';
  if (/carne bianca|\bbianca\b/.test(rest)) return 'white';
  if (/\buov/.test(rest)) return 'eggs';
  if (/formagg/.test(rest)) return 'cheese';
  if (/latte|yogurt/.test(rest)) return 'dairy';
  if (/legum/.test(rest)) return 'legumes';
  if (/pesce/.test(rest)) return 'fish';
  return null;
}

// legge lo schema dalla parte generale del documento (es. "2-3 volte a settimana carne bianca (pollo, tacchino, coniglio)")
export function parseSchema(doc) {
  const lines = [];
  for (const b of doc.general || []) {
    if (b.type !== 'text') continue;
    if (b.kind === 'ul') lines.push(...(b.items || []));
    else
      String(b.text || '')
        .split('\n')
        .forEach((x) => lines.push(x));
  }
  const rules = [];
  const lists = { fatfish: [...FAT_FISH], hgfish: [...HG_FISH] };
  for (const raw of lines) {
    const s = norm(raw);
    const m =
      /(?:(\d+)\s*[-–]\s*(\d+)|max(?:imo)?\.?\s*(\d+)|\b(\d+))\s*volt[ae]\s+(a settimana|alla settimana|al giorno|a giorno|ogni giorno)\s*(.*)$/.exec(
        s,
      );
    if (!m) continue;
    const min = m[1] != null ? +m[1] : m[3] != null ? 0 : +m[4];
    const max = m[2] != null ? +m[2] : m[3] != null ? +m[3] : +m[4];
    const key = ruleKey(m[6]);
    if (!key || rules.some((r) => r.key === key)) continue;
    rules.push({
      key,
      min,
      max,
      per: /giorno/.test(m[5]) ? 'day' : 'week',
      label: RULE_LABEL[key],
      text: String(raw).trim().replace(/:$/, ''),
    });
    const par = /\(([^)]*)\)/.exec(s);
    if (par && (key === 'fatfish' || key === 'hgfish'))
      for (const t of par[1].split(','))
        if (norm(t).trim().length > 3) lists[key].push(key === 'hgfish' ? norm(t).trim() : stem(t));
  }
  if (rules.length) return { rules, lists, source: 'protocollo' };
  return {
    rules: (hasVariant(doc.variant, 'ck') ? KETO : STD).map(([key, min, max, per]) => ({
      key,
      min,
      max,
      per,
      label: RULE_LABEL[key],
      text: '',
    })),
    lists,
    source: 'standard',
  };
}

// ------------------------------------------------------------------ classificazione degli alimenti per frequenza
const FISH =
  /\b(pesce|merluzz\w*|nasell\w*|sogliol\w*|platess\w*|orat\w*|branzin\w*|spigol\w*|persic\w*|rombo|trot\w*|trigli\w*|dentic\w*|sarag\w*|pagell\w*|rana pescatrice|tonno|salmon\w*|sgombr\w*|sardin\w*|alic\w*|acciug\w*|aring\w*|baccal\w*|stoccafiss\w*|gamber\w*|scamp\w*|mazzancoll\w*|calamar\w*|sepp\w*|polp\w*|cozz\w*|vongol\w*|capesant\w*|ostric\w*|molluschi|crostacei|cernia|luccio|squalo|verdesca)\b/;

export function tagsOfName(name, lists) {
  const s = norm(name);
  const t = new Set();
  if (!s) return t;
  const L = lists || { fatfish: FAT_FISH, hgfish: HG_FISH };
  const proc =
    /bresaola|prosciutt|affettat|fesa di tacchino|salame|speck|mortadella|wurstel|salsiccia|pancetta|\bcoppa\b|bacon|culatello|mopur/.test(
      s,
    );
  if (proc) t.add('proc');
  else {
    if (/\b(pollo|tacchino|coniglio|faraona|anatra)\b/.test(s)) {
      t.add('white');
      t.add('meat');
    }
    if (/\b(manzo|vitello|vitellone|maiale|suino|agnello|cavallo|bovino|scottona|bistecca)\b/.test(s)) {
      t.add('red');
      t.add('meat');
    }
  }
  if (FISH.test(s)) {
    t.add('fish');
    t.add(
      L.hgfish.some((k) => s.includes(k)) ? 'hgfish' : L.fatfish.some((k) => s.includes(k)) ? 'fatfish' : 'leanfish',
    );
  }
  if (/\buov(a|o|e)\b|frittata|omelette/.test(s) && !/all'?uov/.test(s)) t.add('eggs');
  if (
    /\b(legum\w*|ceci|lenticchi\w*|fagioli|pisell\w*|fave|cicerchi\w*|lupini|hummus|edamame|soia disidratata|farina di ceci|pasta di legumi)\b/.test(
      s,
    )
  )
    t.add('legumes');
  if (
    /ricotta|fiocchi di latte|quark|mozzarella|stracchino|crescenza|philadelphia|burrata|formaggio fresco|formaggi freschi|caciotta|primosale|robiola|feta|squacquerone|mascarpone|stracciatella|casatella/.test(
      s,
    )
  )
    t.add('cheese');
  if (
    /\b(yogurt|skyr|kefir)\b|\blatte\b|dessert proteico/.test(s) &&
    !/fiocchi di latte|latte di (mandorla|cocco|riso|avena)|bevanda di (riso|avena|mandorla)|latte di mandorla\/cocco/.test(
      s,
    )
  )
    t.add('dairy');
  return t;
}

// ------------------------------------------------------------------ tabella carne/pesce del protocollo e specificità degli alimenti
const DEF_TABLE = {
  manzo: { m: ['Filetto', 'Fesa', 'Sottofesa', 'Girello', 'Noce'], d: ['Controfiletto', 'Scamone', 'Spalla'], g: [] },
  maiale: { m: ['Lonza', 'Filetto'], d: ['Coscia', 'Carré'], g: [] },
  agnello: { m: ['Filetto', 'Cosciotto'], d: ['Carré'], g: [] },
  vitello: { m: ['Fesa', 'Girello'], d: ['Lombata', 'Scamone'], g: [] },
  pollo: { m: ['Petto'], d: ['Cosce'], g: [] },
  tacchino: { m: ['Petto'], d: ['Cosce'], g: [] },
  coniglio: { m: ['Cosciotti', 'Sella'], d: [], g: [] },
  pesci: {
    m: ['Merluzzo', 'Nasello', 'Spigola', 'Sogliola', 'Platessa', 'Rana pescatrice', 'Tonno al naturale'],
    d: ['Triglia', 'Dentice', 'Sarago', 'Trota', 'Orata'],
    g: ['Salmone', 'Sardine'],
  },
  molluschi: { m: ['Seppia', 'Polpo', 'Calamaro', 'Gamberetti'], d: ['Cozze', 'Vongole'], g: [] },
};

const splitCell = (c) =>
  String(c || '')
    .split(',')
    .map((x) =>
      x
        .replace(/\(.*?\)/g, '')
        .replace(/\.{2,}/g, '')
        .trim(),
    )
    .filter(Boolean);

export function parseTable(doc) {
  const T = JSON.parse(JSON.stringify(DEF_TABLE));
  for (const b of doc.general || []) {
    if (b.type !== 'table' || !b.rows || !b.rows[0] || !/animale/i.test(b.rows[0][0] || '')) continue;
    for (const r of b.rows.slice(1)) {
      const a = norm(r[0]).trim();
      if (!T[a]) continue;
      T[a] = { m: splitCell(r[1]), d: splitCell(r[2]), g: splitCell(r[3]) };
    }
  }
  return T;
}
