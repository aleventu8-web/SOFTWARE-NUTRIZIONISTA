// Importazione di una dieta scritta fuori dal programma (Word, Excel, testo incollato): riconosce pasti, alternative,
// alimenti e quantità, abbina gli alimenti al database e prepara un piano del programma. Funzioni pure (si provano in Node):
// readOffice (src/officefile.js) legge il file, `readDiet` capisce la struttura, `dietDoc` costruisce il documento.
// Ciò che non si riconosce non si perde: diventa una riga di testo (alimento da collegare) o un paragrafo.
import { uid } from './engine.js';
import { norm } from './text.js';
import { makeMatcher, matchStatus } from './fuzzy.js';
import { eyeMeasures } from './occhio.js';
import { alignCells } from './officefile.js';

// ---------- riconoscimento delle righe ----------
const MEAL_RE =
  /^(prima colazione|colazione|seconda colazione|spuntino|merenda|pranzo|cena|dopo ?cena|pre[ -]?(allenamento|workout|nanna|gara)|post[ -]?(allenamento|workout|gara)|durante (l'?)?allenamento|break)\b/;
const DAY_RE = /^(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|giorno \d+|\d+° giorno)\b/;
const OPT_RE =
  /^(oppure|in alternativa|o in alternativa|alternativa|opzione|scelta|variante)\b\s*(\d+|[a-f]\b)?\s*[:.)\-–]?\s*(.*)$/;
const SKIP_RE =
  /^((piano|schema|programma|regime) (alimentare|nutrizionale|dietetico|dietetica)|dieta\b|paziente\b|nome\b|cognome\b|data\b|sig\.?(ra)?\b|dott\.?(ssa)?\b|totale|kcal totali|calorie totali|fabbisogno)/;
const NOTES_RE =
  /^(note|nota|consigli|indicazioni|raccomandazioni|avvertenze|integrazione|integratori|da evitare|alimenti da evitare|cosa evitare|idee|come misurare|legenda)/;
// intestazioni dei valori nutrizionali nelle tabelle (si ignorano)
const NUTRI_CELL =
  /^(kcal|kj|calorie|p|g|c|f|l|pro|prot|proteine|grassi|lipidi|carboidrati|glucidi|cho|fat|fibre|fibra|zuccheri)\.?$/i;
// titoli di gruppi dentro un pasto che non sono opzioni
const BLOCK_RE =
  /(scegli|condiment|verdur|contorn|carboidrat|protein|grassi|bevand|^frutta\b|spuntin|alternativ|a scelta|pasti principali)/;
const CHOICE_RE =
  /scegli (una|uno|tra|fra)|a scelta|uno (dei|tra|fra) (seguenti|questi)|una (delle|tra) (seguenti|queste)|in alternativa tra/;
const NUMW = {
  un: 1,
  uno: 1,
  una: 1,
  mezzo: 0.5,
  mezza: 0.5,
  due: 2,
  tre: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
  dieci: 10,
};
const MEAS_WORD =
  'cucchiai\\w*|cucchiain\\w*|tazz\\w*|bicchier\\w*|vasett\\w*|fettin\\w*|fett\\w*|panin\\w*|frutt[oi]\\b|uov[ao]|album\\w*|manciat\\w*|scatolett\\w*|misurin\\w*|porzion\\w*|pugn[oi]|palm[oi]|bustin\\w*|confezion\\w*|barrett\\w*|pezz[oi]|noc[ei]\\b|mandorl\\w*|nocciol\\w*|biscott\\w*|gallett\\w*|cracker\\w*|grissin\\w*|quadratin\\w*|ciotol\\w*|piatt[oi]|mestol\\w*|vaschett\\w*|spicch\\w*|cubett\\w*|banan[ae]|mel[ae]\\b|kiwi|pacchett\\w*|tortill\\w*|piadin\\w*|wasa|frisell\\w*|tarall\\w*|datter\\w*|castagn\\w*|oliv[ae]\\b|bottigli\\w*|lattin\\w*|brioche|cornett\\w*|pancake|burger|patat\\w*|filett\\w*|mozzarell\\w*';
const NUM = '(\\d+(?:[.,]\\d+)?|½|¼|¾|\\d\\/\\d|un[oa]?|mezz[oa]|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)';
const toNum = (s) => {
  s = String(s).toLowerCase();
  if (s === '½') return 0.5;
  if (s === '¼') return 0.25;
  if (s === '¾') return 0.75;
  if (/^\d\/\d$/.test(s)) return +s[0] / +s[2];
  if (NUMW[s] != null) return NUMW[s];
  return parseFloat(s.replace(',', '.'));
};
const FREE = /\b(q\.? ?b\.?|quanto basta|a piacere|a volont[aà]|liber[ao]|libere|liberi|a scelta|senza limiti)\b/i;

// la quantità scritta in un testo: { g (grammi o ml), ml, count, word, free, rest (il testo senza la quantità) }
export function parseAmount(text) {
  let t = ' ' + String(text || '').replace(/\s+/g, ' ') + ' ';
  const out = { g: null, ml: false, count: null, word: '', free: '', rest: '' };
  const cut = (m) => {
    t = t.replace(m, ' ');
  };
  // grammi o millilitri: «80 g», «70-80 g», «gr. 20», «200 ml», «1,5 l»
  let m = t.match(
    /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|÷|\/|a)\s*(\d+(?:[.,]\d+)?))?\s*(kg|g|gr|grammi|grammo|ml|cl|dl|l|lt|litr[oi])\b\.?/i,
  );
  if (m) {
    const a = toNum(m[1]),
      b = m[2] ? toNum(m[2]) : a;
    const u = m[3].toLowerCase();
    const f = u === 'kg' || u === 'l' || u === 'lt' || /^litr/.test(u) ? 1000 : u === 'cl' ? 10 : u === 'dl' ? 100 : 1;
    out.g = Math.round(((a + b) / 2) * f * 10) / 10;
    out.ml = /^(ml|cl|dl|l|lt|litr)/.test(u);
    cut(m[0]);
  } else if ((m = t.match(/\b(g|gr|grammi)\.?\s*(\d+(?:[.,]\d+)?)/i))) {
    out.g = toNum(m[2]);
    cut(m[0]);
  }
  // misure: «2 cucchiai», «1 vasetto», «mezza banana», «n. 4», «x 2»
  const re = new RegExp(
    '(?:^|\\s|\\()' +
      NUM +
      '\\s+(' +
      MEAS_WORD +
      ')(?:\\s+(medi[oae]?|grand[ei]|piccol[oiae]|colm[oi]|ras[oi]|scars[oiae]|abbondant[ei]))?(\\s+e\\s+(?:½|mezz[oa]))?(?:\\s+(scars[oiae]|abbondant[ei]))?',
    'i',
  );
  if ((m = t.match(re))) {
    out.count = toNum(m[1]) + (m[4] ? 0.5 : 0); // «1 palmo e ½», «2 cucchiai e mezzo»
    out.word = m[2].toLowerCase();
    t = t.replace(m[0], ' ' + (m[0].startsWith('(') ? '(' : '') + m[2] + ' ');
    // la parola della misura resta solo se è il nome dell'alimento («2 uova», «1 banana»); «2 cucchiai di» sparisce
    if (
      /^(cucchia|tazz|bicchier|vasett|fett|misurin|porzion|pugn|palm|manciat|scatolett|bustin|confezion|ciotol|piatt|mestol|vaschett|spicch|cubett|pacchett|bottigli|lattin|quadratin)/.test(
        out.word,
      )
    )
      t = t.replace(
        new RegExp('\\b' + m[2] + "\\b(\\s+(medi[oae]?|grand[ei]|piccol[oiae]|colm[oi]|ras[oi]))?(\\s+(di|d'))?", 'i'),
        ' ',
      );
  } else if (
    (m = t.match(
      /(?:^|\s)(?:n\.?|nr\.?|num\.?|x|pz\.?|×)\s*(\d+(?:[.,]\d+)?)\b|(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:pz|pezzi|x)\b\.?/i,
    ))
  ) {
    out.count = toNum(m[1] || m[2]);
    cut(m[0]);
  }
  const fm = t.match(FREE);
  if (fm) {
    out.free = fm[0].toLowerCase().replace(/\s+/g, ' ').trim();
    cut(fm[0]);
  }
  // un numero da solo («Uova 2», «Pane integrale 60») vale come pezzi se piccolo (fino a 4), come grammi se più grande
  if (out.g == null && out.count == null && (m = t.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*$|^\s*(\d+(?:[.,]\d+)?)\s/))) {
    const n = toNum(m[1] || m[2]);
    if (n > 4)
      out.g = n; // «Olio 10», «Frutta secca 10»: grammi; «Uova 2», «Fette biscottate 4»: pezzi
    else out.count = n;
    cut(m[0]);
  }
  out.rest = t
    .replace(/\(\s*\)/g, ' ')
    .replace(/\.{2,}|…|_{2,}/g, ' ')
    .replace(/^[\s\-–•*·:>]+/, '')
    .replace(/^(di|d')\s*/i, '')
    .replace(/[\s:,;\-–]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return out;
}
export const hasAmount = (a) => a.g != null || a.count != null || !!a.free;

// pezzi di una riga con più alimenti: «Yogurt 150 g + frutti di bosco 100 g», «latte 200 ml, 4 fette biscottate»
function splitItems(text) {
  let parts = text
    .split(/\s\+\s|;|\s&\s/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [];
  for (const p of parts) {
    const sub = p
      .split(/,(?!\d)\s*|\s+e\s+(?=\d)|\s+con\s+(?=\d)/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sub.length > 1 && sub.filter((s) => hasAmount(parseAmount(s))).length >= 2) out.push(...sub);
    else out.push(p);
  }
  return out;
}
// alternative nella stessa riga: «Pasta 80 g oppure riso 70 g»
const splitAlts = (text) =>
  text
    .split(/\s+(?:oppure|o in alternativa|in alternativa|o anche)\s+|\s+\/\s+(?=\S+.*\d)/i)
    .map((s) => s.trim())
    .filter(Boolean);

const clean = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
const isCaps = (s) => /[A-Z]/.test(s) && s === s.toUpperCase();
const nice = (s) => {
  s = clean(s).replace(/[:.]+$/, '');
  return isCaps(s)
    ? (s.charAt(0) + s.slice(1).toLowerCase()).replace(/(^|\s)([a-z])(?=\s|$)/g, (x) => x.toUpperCase())
    : s;
};
const wordCount = (s) => clean(s).split(' ').filter(Boolean).length;
const stripBullet = (s) => clean(s).replace(/^([-–•*·>]|\d+[.)]|[a-z][.)])\s+/i, '');

// ---------- abbinamento degli alimenti ----------
const FRUITS =
  'mela mele pera pere arancia arance kiwi pesca pesche albicocche ananas mandarini clementine prugne susine cachi melone anguria ciliegie nespole fichi'.split(
    ' ',
  );
const VEG =
  'insalata insalate lattuga rucola spinaci broccoli cavolfiore cavolo cavoli fagiolini carciofi melanzane pomodori funghi asparagi bietole bieta cicoria verza zucca radicchio valeriana songino minestrone'.split(
    ' ',
  );
function preferMap() {
  const by = (name) => (f) => f.name === name;
  const p = {
    pasta: by('Pasta di semola (peso a crudo)'),
    salmone: by('Salmone fresco'),
    olio: by('Olio EVO'),
    latte: by('Latte parzialmente scremato'),
    yogurt: by('Yogurt bianco magro'),
    parmigiano: by('Grana Padano o Parmigiano'),
    grana: by('Grana Padano o Parmigiano'),
    pane: by('Pane (meglio se integrale)'),
    te: by('Bevanda: tè o infuso'),
    tisana: by('Bevanda: tè o infuso'),
    infuso: by('Bevanda: tè o infuso'),
    pesce: by('Pesce (qualsiasi tipo)'),
    carne: by('Carne (qualsiasi taglio)'),
    legumi: by('Legumi cotti (ceci, fagioli, lenticchie, piselli)'),
    uovo: by('Uova'),
    tonno: by('Tonno al naturale'),
    verdura: by('Verdure'),
    frutto: by('Frutta'),
    affettato: by('Affettati (es. prosciutto cotto)'),
  };
  for (const f of FRUITS) p[f] = by('Frutta');
  for (const v of VEG) p[v] = by('Verdure');
  return p;
}
export function foodMatcher(foods) {
  return makeMatcher(
    foods,
    (f) => [f.name, ...Object.values(f.labels || {}).filter((x) => typeof x === 'string')],
    preferMap(),
  );
}

// grammi di una misura per un alimento: unità dell'alimento, misure a occhio, misure di casa generiche
const GENERIC = {
  cucchiaio: 10,
  cucchiaino: 5,
  tazza: 200,
  tazzina: 50,
  bicchiere: 200,
  vasetto: 125,
  misurino: 30,
  scatoletta: 52,
  manciata: 30,
};
const stemW = (w) =>
  norm(w)
    .split(' ')[0]
    .replace(/(io|i|e|a|o)$/, '');
function unitFor(food, word) {
  if (!word) return null;
  const s = stemW(word);
  const u = (food.units || []).find((x) => x.kind !== 'resa' && (stemW(x.name) === s || stemW(x.plural || '') === s));
  if (u) return { unit: u.name, grams: u.grams };
  const e = eyeMeasures(food).find((x) => stemW(x.name) === s);
  if (e) return { grams: e.grams };
  const g = Object.keys(GENERIC).find((k) => stemW(k) === s);
  return g ? { grams: GENERIC[g] } : null;
}
const round5 = (g) => (g >= 20 ? Math.round(g / 5) * 5 : Math.round(g));

// da testo + quantità a riga del piano: { foodId, qty, unit, note?, label? }
export function resolveItem(it, foods) {
  const food = it.foodId ? foods.find((f) => f.id === it.foodId) : null;
  const a = it.amount;
  const freeNote = a.free ? a.free.charAt(0).toUpperCase() + a.free.slice(1) : '';
  if (!food) return { foodId: null, label: it.raw, qty: null, unit: 'g' };
  const row = { foodId: food.id, qty: null, unit: 'g' };
  if (freeNote) row.note = freeNote;
  const uw = a.word ? unitFor(food, a.word) : null;
  if (a.count != null && uw && uw.unit) {
    // misura che l'alimento conosce: si tiene com'è scritta («2 uova», «1 vasetto»)
    row.unit = uw.unit;
    row.qty = a.count;
  } else if (a.g != null) {
    row.unit = a.ml && food.density > 0 ? 'ml' : 'g';
    row.qty = a.g;
  } else if (a.count != null) {
    const nat = !a.word && (food.units || []).find((x) => x.kind !== 'resa' && !/^porzion/.test(x.name));
    if (nat) {
      row.unit = nat.name;
      row.qty = a.count;
    } else if (uw) row.qty = round5(a.count * uw.grams);
    else {
      const e = !a.word && eyeMeasures(food)[0];
      if (e) row.qty = round5(a.count * e.grams);
      else row.note = [`${a.count} ${a.word}`.trim(), freeNote].filter(Boolean).join(' · ');
    }
  }
  return row;
}

// ---------- lettura della struttura ----------
// un elemento letto: { raw, name, amount, cands, status, foodId }
// «Primo piatto: 70 g di pasta», «Secondo: pollo 100 g»: l'etichetta della portata non è l'alimento
const COURSE =
  /^(primo( piatto)?|secondo( piatto)?|contorno|condimento|piatto unico|dessert|dolce|bevanda|bere|frutta|pane|carboidrati|proteine|grassi|verdura|verdure|fonte proteica|fonte di carboidrati)\s*:\s*/i;
// varianti del nome da provare: intero, senza la preparazione («petto di pollo ai ferri» → «petto di pollo»)
const nameVariants = (name) => {
  const out = [name];
  const m =
    /^(.+?)\s+(con|al|ai|alla|alle|allo|in|cott[oaie] al|grigliat\w*|ai ferri|al forno|al vapore|lessat\w*|bollit\w*)\b.*$/i.exec(
      name,
    );
  if (m && m[1].split(' ').length >= 1) out.push(m[1]);
  return out;
};
function item(raw, matcher) {
  let txt = raw;
  const cm = COURSE.exec(clean(raw));
  if (cm && clean(raw).slice(cm[0].length).trim()) txt = clean(raw).slice(cm[0].length);
  const amount = parseAmount(txt);
  const name = amount.rest || (cm ? cm[1] : '') || raw;
  let cands = [];
  for (const v of nameVariants(name)) {
    const c = matcher.match(v, 4);
    if (!cands.length || (c[0] && c[0].score > cands[0].score + 0.04)) cands = c;
  }
  const status = matchStatus(cands);
  return {
    id: uid('it'),
    raw: clean(raw),
    name,
    amount,
    cands: cands.map((c) => ({ id: c.item.id, name: c.item.name, score: c.score })),
    status,
    foodId: status === 'none' ? null : cands[0].item.id,
  };
}
// «Lunedì», «GIORNO 2 –»: un giorno da solo sulla riga (non «Lunedì: pesce 150 g»)
const isDay = (s) => {
  const n = norm(s).trim();
  const m = DAY_RE.exec(n);
  if (!m) return false;
  const rest = n
    .slice(m[0].length)
    .replace(/[:\-–.,()]/g, ' ')
    .trim();
  return !/\d/.test(rest) && wordCount(rest) <= 2;
};
const copyParts = (parts) =>
  JSON.parse(JSON.stringify(parts)).map((p) =>
    p.items ? { ...p, items: p.items.map((x) => ({ ...x, id: uid('it') })) } : p,
  );
function mealHead(text) {
  const s = stripBullet(text);
  const n = norm(s);
  const m = MEAL_RE.exec(n);
  if (!m) return null;
  const colon = s.indexOf(':');
  const head = colon > 0 ? s.slice(0, colon) : s;
  if (wordCount(head) > 6) return null;
  // «Colazione: latte 200 ml, …» → titolo + resto da leggere
  const rest = colon > 0 ? s.slice(colon + 1).trim() : '';
  const hm = /^(.*?)(\s*\(([^)]*)\))?$/.exec(head);
  return { title: nice(hm[1]) || nice(head), rest, time: hm[3] || '' };
}

// legge i fogli (da readOffice) e restituisce la struttura riconosciuta:
// { general: [{kind, text}], meals: [{ title, options: [{ title, parts: [...] }] }], notes: [{kind, text}], counts }
// parts: { t: 'items', items } | { t: 'choice', items } (una riga «A oppure B») | { t: 'text', text }
export function readDiet(sheet, foods, { patientName } = {}) {
  const matcher = foodMatcher(foods);
  const general = [],
    notes = [],
    meals = [];
  const who = patientName
    ? norm(patientName)
        .split(' ')
        .filter((w) => w.length > 2)
    : [];
  let meal = null,
    opt = null,
    day = '',
    inNotes = false,
    started = false,
    choice = null; // gruppo «scegli una delle seguenti» aperto: gli alimenti che seguono sono alternative
  const newMeal = (title) => {
    choice = null;
    const key = norm(title);
    // nei piani settimanali lo stesso pasto torna ogni giorno: diventa un'opzione per giorno
    meal = day ? meals.find((m) => m.key === key) : null;
    if (!meal) {
      meal = { title, key, options: [] };
      meals.push(meal);
    }
    opt = { title: day || '', parts: [] };
    meal.options.push(opt);
    inNotes = false;
  };
  const newOption = (title) => {
    if (!meal) return;
    choice = null;
    if (opt && !opt.parts.length && !opt.title) {
      opt.title = title || '';
      return;
    }
    opt = { title: title || '', parts: [] };
    meal.options.push(opt);
  };
  const pushText = (text, kind = 'p') => {
    const t = clean(text);
    if (!t) return;
    choice = null;
    if (inNotes || !meal) (meal ? notes : general).push({ kind, text: t });
    else opt.parts.push({ t: 'text', text: t });
  };
  // una riga di alimenti dentro un pasto; false se non sembra una riga di alimenti
  const foodLine = (text, force) => {
    if (!force && /[.!?]$/.test(text.trim()) && wordCount(text) >= 5) return false; // una frase, non un elenco di alimenti
    const alts = splitAlts(text);
    const groups = alts.map((a) => splitItems(a).map((p) => item(p, matcher)));
    const all = groups.flat();
    const good = all.filter((x) => hasAmount(x.amount) || x.status === 'ok');
    const short = all.every((x) => wordCount(x.name) <= 7 || (x.status === 'ok' && wordCount(x.name) <= 14));
    if (!force && !(short && good.length === all.length && all.length)) return false;
    if (choice) choice.items.push(...groups.flat());
    else if (groups.length > 1 && groups.every((g) => g.length === 1))
      opt.parts.push({ t: 'choice', items: groups.map((g) => g[0]) });
    else {
      const items = groups.flat();
      const last = opt.parts[opt.parts.length - 1];
      if (last && last.t === 'items') last.items.push(...items);
      else opt.parts.push({ t: 'items', items });
    }
    return true;
  };
  const line = (raw, info = {}) => {
    const text = clean(raw);
    if (!text) return;
    const n = norm(text);
    if (!started && SKIP_RE.test(n)) return;
    if (who.length >= 2 && who.every((w) => n.includes(w))) return; // il nome del paziente non si copia nel piano
    if (isDay(text)) {
      day = nice(text);
      return;
    }
    // «Colazione con latte» sotto «Colazione», in tabella: un'opzione dello stesso pasto, non un pasto nuovo
    if (meal && info.sub && !inNotes && n.startsWith(meal.key + ' ')) {
      newOption(nice(text));
      return;
    }
    const mh = mealHead(text);
    if (mh && (info.level || info.bold || isCaps(text) || mh.rest || wordCount(text) <= 6)) {
      started = true;
      newMeal(mh.title);
      if (mh.time) opt.parts.push({ t: 'text', text: `Orario: ${mh.time}` });
      if (mh.rest) foodLine(mh.rest, true) || pushText(mh.rest);
      return;
    }
    started = true;
    // «Lunedì: pesce 150 g» dentro un pasto: un'opzione per giorno
    const dm = meal && !inNotes ? /^([a-zàèéìòù]+)\s*:\s*(.+)$/i.exec(text) : null;
    if (dm && DAY_RE.test(norm(dm[1]))) {
      // le righe scritte prima dei giorni valgono per tutti i giorni: si ripetono in ogni opzione
      if (!meal.dayMode) {
        meal.dayMode = true;
        meal.common = meal.options.length === 1 && !meal.options[0].title ? meal.options[0].parts : [];
        if (meal.common.length || (meal.options.length === 1 && !meal.options[0].title)) meal.options = [];
      }
      opt = { title: nice(dm[1]), parts: copyParts(meal.common || []) };
      meal.options.push(opt);
      foodLine(dm[2], true) || pushText(dm[2]);
      return;
    }
    if (meal && !inNotes && info.sub && !hasAmount(parseAmount(text)) && wordCount(text) <= 6) {
      newOption(nice(text));
      return;
    }
    const om = meal && !inNotes ? OPT_RE.exec(n) : null;
    if (om && wordCount(text) <= 8) {
      const rest = clean(text.slice(text.length - om[3].length));
      if (rest && hasAmount(parseAmount(rest))) {
        newOption('');
        foodLine(rest, true);
      } else newOption(rest ? nice(rest) : '');
      return;
    }
    const heading = info.level > 0 || (info.bold && wordCount(text) <= 6) || (isCaps(text) && wordCount(text) <= 5);
    if (
      heading &&
      meal &&
      !inNotes &&
      !NOTES_RE.test(n) &&
      wordCount(text) <= 6 &&
      !hasAmount(parseAmount(text)) &&
      !BLOCK_RE.test(n)
    ) {
      // titolo in grassetto dentro un pasto («Yogurt con frutta», «Opzione salata»): un'opzione del pasto
      newOption(nice(text).replace(/^[A-H]\s+(?=\S)/, ''));
      return;
    }
    // «Carboidrati (scegli una delle seguenti opzioni)», «A scelta tra:»: gli alimenti sotto sono alternative fra loro
    if (meal && !inNotes && CHOICE_RE.test(n) && wordCount(text) <= 12) {
      // in cima al pasto, prima delle opzioni, è solo l'introduzione alle opzioni
      if (/^scegli (tra|fra) le seguenti opzioni/.test(n) && meal.options.length === 1 && !opt.parts.length) return;
      choice = { t: 'choice', title: nice(text).replace(/:$/, ''), items: [] };
      opt.parts.push(choice);
      return;
    }
    if (heading) {
      if (meal && NOTES_RE.test(n)) inNotes = true;
      if (inNotes || !meal) (meal ? notes : general).push({ kind: 'h3', text: nice(text) });
      else pushText(nice(text), 'h3');
      return;
    }
    if (meal && meal.dayMode && !inNotes) {
      // dopo i giorni: una riga comune a tutti (es. «Contorno: verdure a piacere») va in ogni giorno
      const dayOpts = meal.options;
      const body = stripBullet(text);
      for (const o of dayOpts) {
        opt = o;
        if (!(wordCount(body) <= 14 && foodLine(body))) pushText(body);
      }
      return;
    }
    if (meal && !inNotes) {
      const body = stripBullet(text);
      if (wordCount(body) <= 14 && foodLine(body)) return;
      if (choice && wordCount(body) <= 24 && hasAmount(parseAmount(body)) && foodLine(body, true)) return; // nome lungo dentro un gruppo a scelta
    }
    pushText(stripBullet(text), info.list ? 'li' : 'p');
  };

  // ---- tabelle: intestazioni riconosciute, settimane (giorni in colonna o in riga)
  const lines = sheet.lines || [];
  let cols = null,
    headXs = null;
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i];
    const cells = (cols && headXs && L.xs ? alignCells(L, headXs) : L.cells || []).map((c) =>
      String(c == null ? '' : c),
    );
    const filled = cells.map((c, j) => [c.trim(), j]).filter(([c]) => c);
    if (!filled.length) {
      if (L.table == null) cols = null;
      continue;
    }
    if (filled.length === 1 && !cols) {
      // in una tabella, una riga con solo un titolo seguita da righe con le quantità è il titolo di un'opzione («Yogurt con frutta»)
      const nx = lines.slice(i + 1).find((x) => (x.cells || []).some((c) => String(c || '').trim()));
      const sub =
        !!nx &&
        (nx.cells || []).filter((c) => String(c || '').trim()).length >= 2 &&
        (nx.cells || []).some((c) => /^\s*\d+([.,]\d+)?\s*$/.test(String(c || '')));
      for (const part of filled[0][0].split('\n')) line(part, { ...L, sub });
      continue;
    }
    const hc = headerCols(cells);
    if (hc) {
      cols = hc;
      headXs = L.xs || null; // PDF: posizione delle colonne
      continue;
    }
    const days = cells.map((c, j) => (isDay(c) ? [nice(c), j] : null)).filter(Boolean);
    const mealsHead = cells
      .map((c, j) => (MEAL_RE.test(norm(c)) && wordCount(c) <= 5 ? [nice(c), j] : null))
      .filter(Boolean);
    if (days.length >= 2 || mealsHead.length >= 2) {
      // griglia: una riga d'intestazione (giorni o pasti) e sotto le celle
      const byDay = days.length >= 2;
      const headers = byDay ? days : mealsHead;
      let k = i + 1;
      for (; k < lines.length; k++) {
        const rc = (lines[k].cells || []).map((c) => String(c == null ? '' : c));
        if (!rc.some((c) => c.trim())) break;
        const label = nice(rc.find((c, j) => c.trim() && !headers.some((h) => h[1] === j)) || '');
        for (const [h, j] of headers) {
          const cell = rc[j] || '';
          if (!cell.trim()) continue;
          day = byDay ? h : label;
          newMeal(byDay ? label || 'Pasto' : h);
          for (const part of cell.split('\n')) {
            const t = stripBullet(part);
            if (t) foodLine(t) || pushText(t);
          }
        }
      }
      day = '';
      i = k - 1;
      continue;
    }
    if (cols) {
      const get = (j) => (j == null ? '' : clean(cells[j]));
      const m = get(cols.meal);
      if (m) {
        const mh = mealHead(m);
        newMeal(mh ? mh.title : nice(m));
      }
      const what = get(cols.food);
      if (!what) continue;
      if (!meal) newMeal('Pasto');
      const qn = get(cols.qty);
      const bare = /^\d+([.,]\d+)?$/.test(qn);
      const q = [
        qn,
        get(cols.unit) || (bare && (+qn.replace(',', '.') > 4 || cols.qtyUnit === 'ml') ? cols.qtyUnit : ''),
      ]
        .join(' ')
        .trim();
      const note = get(cols.note);
      const txt = q ? `${what} ${q}` : what;
      if (!foodLine(txt, !!q)) pushText(txt);
      if (note) pushText(note);
      continue;
    }
    // righe senza intestazione: testo + la prima quantità dopo il testo («Pasta | 80 | g | 285 | 10…»: kcal e macro non si leggono)
    const firstMeal = mealHead(filled[0][0]);
    let cellsLeft = filled.filter(([c]) => !NUTRI_CELL.test(c));
    if (firstMeal && filled.length > 1) {
      newMeal(firstMeal.title);
      cellsLeft = cellsLeft.slice(1);
    }
    const isNum = (c) => /^\d+([.,]\d+)?$/.test(c);
    const ti = cellsLeft.findIndex(([c]) => !isNum(c));
    if (ti < 0) continue;
    const txt = cellsLeft[ti][0].replace(/\n/g, ' ');
    const after = cellsLeft.slice(ti + 1).map(([c]) => c);
    const q = after.find((c) => isNum(c) || hasAmount(parseAmount(c)));
    let qs = q || '';
    if (q && isNum(q)) {
      const nx = after[after.indexOf(q) + 1];
      if (nx && /^(g|gr|grammi|ml|pz|porzion[ei]|cucchia\w*|fett\w*)$/i.test(nx.trim())) qs += ' ' + nx.trim();
      else if (+q.replace(',', '.') > 4) qs += ' g';
    }
    const rest = after.filter((c) => c !== q && !isNum(c) && !NUTRI_CELL.test(c.trim()));
    line([txt, qs, ...rest].filter(Boolean).join(' '), L);
  }
  // niente pasti riconosciuti ma alimenti sì: un pasto unico, da sistemare
  const counts = { meals: meals.length, items: 0, ok: 0, check: 0, none: 0 };
  for (const m of meals)
    for (const o of m.options)
      for (const p of o.parts)
        if (p.items)
          for (const it of p.items) {
            counts.items++;
            counts[it.status]++;
          }
  return { general, meals, notes, counts };
}

// intestazione di una tabella: quali colonne sono pasto, alimento, quantità, unità, note
function headerCols(cells) {
  const n = cells.map((c) => norm(c).trim());
  const find = (re) => {
    const j = n.findIndex((c) => re.test(c));
    return j < 0 ? null : j;
  };
  const food = find(/^(aliment|cib[oi]|prodott|ingredient|descrizion|cosa mangiare|pietanz|piatt)/);
  const qty = find(/^(quantit\w*|q\.? ?ta|g|gr|grammi|peso|dose|dosi|porzion\w*|ml)\b/);
  if (food == null || qty == null) return null;
  return {
    food,
    qty,
    meal: find(/^(pasto|pasti|momento|orario)/),
    unit: find(/^(unita|misura|u\.? ?m)\b/),
    note: find(/^(note|nota|indicazion|commento)/),
    qtyUnit: /^ml\b/.test(n[qty]) ? 'ml' : 'g',
  };
}

// ---------- dal riconosciuto al piano ----------
const TXT = (kind, text) =>
  kind === 'li'
    ? { id: uid('b'), type: 'text', kind: 'ul', items: [text] }
    : { id: uid('b'), type: 'text', kind, text };
function textBlocks(list) {
  const out = [];
  for (const x of list) {
    const last = out[out.length - 1];
    if (x.kind === 'li' && last && last.kind === 'ul') last.items.push(x.text);
    else out.push(TXT(x.kind, x.text));
  }
  return out;
}
const rowOf = (it, foods) => ({ id: uid('r'), ...resolveItem(it, foods) });
function partsToBlocks(parts, foods) {
  const out = [];
  for (const p of parts) {
    if (p.t === 'text') {
      out.push(TXT(p.text.startsWith('Orario:') ? 'note' : 'p', p.text));
    } else if (p.t === 'items') {
      const last = out[out.length - 1];
      const rows = p.items.filter((x) => !x.skip).map((x) => rowOf(x, foods));
      if (!rows.length) continue;
      if (last && last.type === 'foods') last.rows.push(...rows);
      else out.push({ id: uid('b'), type: 'foods', title: null, rows });
    } else if (p.t === 'choice') {
      const rows = p.items.filter((x) => !x.skip).map((x) => ({ ...rowOf(x, foods), auto: false }));
      if (!rows.length) continue;
      out.push({
        id: uid('b'),
        type: 'exchange',
        title: p.title || 'Scegli una delle seguenti opzioni',
        rule: 'free',
        count: 'avg',
        refId: rows[0].id,
        rows,
      });
    }
  }
  return out;
}
const LETTER = (i) => String.fromCharCode(65 + i);
// il documento del programma (stessa forma di docFromProtocol) a partire da ciò che readDiet ha riconosciuto
export function dietDoc(parsed, foods) {
  const plan = [];
  for (const m of parsed.meals) {
    const opts = m.options.filter((o) => o.parts.length);
    if (!opts.length) continue;
    if (opts.length === 1) {
      plan.push({ id: uid('b'), type: 'meal', title: m.title, children: partsToBlocks(opts[0].parts, foods) });
    } else {
      plan.push({
        id: uid('b'),
        type: 'alts',
        title: m.title,
        count: 'first',
        intro: 'Scegli tra le seguenti opzioni',
        options: opts.map((o, i) => ({
          id: uid('o'),
          title: o.title || `Opzione ${LETTER(i)}`,
          children: partsToBlocks(o.parts, foods),
        })),
      });
    }
  }
  return {
    v: 1,
    id: uid('d'),
    title: 'Piano alimentare',
    protocolId: 'import', // il nome del file non si salva: può contenere il nome del paziente (e un protocollo creato dal piano lo porterebbe in libreria)
    variant: null,
    target: null,
    patient: { name: '', date: '' },
    general: textBlocks(parsed.general),
    plan,
    notes: { show: true, blocks: textBlocks(parsed.notes) },
  };
}
