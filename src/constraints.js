// Vincoli del paziente (dall'anamnesi) letti da dieta e allenamento. Funzioni pure, senza dipendenze: le usano il programma
// principale (cartella del paziente), la dieta e le schede di allenamento.
//
// Principio: l'anamnesi dice COSA va evitato; qui si decide, alimento per alimento ed esercizio per esercizio, cosa segnalare.
// Sono segnalazioni di supporto: l'ultima parola è sempre del professionista. Dove il nome non basta a sapere cosa contiene un
// prodotto (confezionati, preparati) si segnala «controlla l'etichetta» invece di dare per buono.
//
// DATI SANITARI: l'anamnesi vive solo nella cartella del paziente (chiave studio.patients.v1, solo sul dispositivo). Da qui in
// poi, nei piani, restano solo i vincoli necessari a segnalare i conflitti (doc.avoid), mai la storia clinica.

const nz = (s) =>
  String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ============================================================== catalogo (quello che si spunta nell'anamnesi)
// Diete speciali già previste dal programma (varianti del piano alimentare)
export const DIETS = [
  { id: 'lattosio', label: 'Senza lattosio', variant: 'sl', hint: 'Intolleranza al lattosio' },
  { id: 'celiachia', label: 'Senza glutine', variant: 'sg', hint: 'Celiachia o sensibilità al glutine' },
  { id: 'reflusso', label: 'Reflusso', variant: 'rf', hint: 'Reflusso gastroesofageo' },
  { id: 'fodmap', label: 'FODMAP', variant: 'fm', hint: 'Colon irritabile: dieta a basso contenuto di FODMAP' },
];
// I 14 allergeni del Regolamento UE 1169/2011 (allegato II). Il glutine usa la variante «senza glutine».
export const ALLERGENS = [
  { id: 'glutine', label: 'Cereali con glutine', hint: 'grano, segale, orzo, avena…', variant: 'sg' },
  { id: 'latte', label: 'Latte (proteine)', hint: 'allergia al latte: non è lo stesso del lattosio' },
  { id: 'uova', label: 'Uova' },
  { id: 'pesce', label: 'Pesce' },
  { id: 'crostacei', label: 'Crostacei', hint: 'gamberi, scampi, granchio…' },
  { id: 'molluschi', label: 'Molluschi', hint: 'cozze, vongole, calamari, polpo…' },
  { id: 'arachidi', label: 'Arachidi' },
  { id: 'guscio', label: 'Frutta a guscio', hint: 'mandorle, nocciole, noci, pistacchi…' },
  { id: 'soia', label: 'Soia' },
  { id: 'sedano', label: 'Sedano' },
  { id: 'senape', label: 'Senape' },
  { id: 'sesamo', label: 'Sesamo' },
  { id: 'solfiti', label: 'Solfiti' },
  { id: 'lupini', label: 'Lupini' },
];
export const CHOICES = [
  { id: 'vegetariano', label: 'Vegetariano', hint: 'niente carne e pesce' },
  { id: 'pescetariano', label: 'Pescetariano', hint: 'niente carne' },
  { id: 'vegano', label: 'Vegano', hint: 'nessun alimento di origine animale' },
  { id: 'no-maiale', label: 'Senza maiale' },
];
// Condizioni che cambiano dieta o allenamento. Il programma le ricorda: non dà indicazioni cliniche.
export const CONDITIONS = [
  { id: 'diabete', label: 'Diabete' },
  { id: 'ipertensione', label: 'Ipertensione' },
  { id: 'dislipidemia', label: 'Colesterolo / trigliceridi alti' },
  { id: 'tiroide', label: 'Tiroide' },
  { id: 'renale', label: 'Malattia renale' },
  { id: 'epatica', label: 'Malattia epatica' },
  { id: 'cardiopatia', label: 'Cuore' },
  { id: 'osteoporosi', label: 'Osteoporosi' },
  { id: 'gravidanza', label: 'Gravidanza / allattamento' },
  { id: 'dca', label: 'Disturbi alimentari (storia o sospetto)' },
];
export const ZONES = [
  { id: 'spalla', label: 'Spalla' },
  { id: 'gomito', label: 'Gomito' },
  { id: 'polso', label: 'Polso / mano' },
  { id: 'cervicale', label: 'Collo' },
  { id: 'lombare', label: 'Schiena (lombare)' },
  { id: 'anca', label: 'Anca' },
  { id: 'ginocchio', label: 'Ginocchio' },
  { id: 'caviglia', label: 'Caviglia / piede' },
];
// stato di una zona: 1 = dolore o limitazione attuale · 2 = pregresso (recuperato, da riguardare)
export const LIMIT_NOW = 1;
export const LIMIT_PAST = 2;

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
const DIET_BY = byId(DIETS);
const ALLERGEN_BY = byId(ALLERGENS);
const CHOICE_BY = byId(CHOICES);
const COND_BY = byId(CONDITIONS);
const ZONE_BY = byId(ZONES);
export const labelOf = (kind, id) =>
  (({ diet: DIET_BY, allergy: ALLERGEN_BY, choice: CHOICE_BY, cond: COND_BY, zone: ZONE_BY })[kind] || {})[id]?.label || id;

// ============================================================== anamnesi: forma e pulizia
export const emptyAnam = () => ({
  v: 1,
  updated: 0,
  // alimentazione
  diets: [],
  allergies: [],
  choices: [],
  avoid: '', // alimenti da evitare o non graditi, separati da virgola
  habits: '',
  // salute
  conds: [],
  meds: '',
  labs: '',
  health: '',
  // allenamento
  limits: {},
  limitsNote: '',
  level: '',
  days: 0,
  place: '',
  parq: { date: '', result: '' },
  cert: '',
  // dati e obiettivi
  sex: '',
  born: '',
  height: '',
  weight: '',
  job: '',
  goals: [],
  goalNote: '',
  life: '',
  // consensi
  privacy: '', // data in cui è stata consegnata l'informativa privacy
  consent: '', // data del consenso al trattamento dei dati sulla salute
  note: '',
});
const strArr = (a, allowed) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && (!allowed || allowed[x])) : []);
const str = (x) => (typeof x === 'string' ? x : '');
// accetta qualunque cosa (file vecchi o incompleti) e restituisce un'anamnesi valida
export function normAnam(a) {
  const e = emptyAnam();
  if (!a || typeof a !== 'object') return e;
  const lim = {};
  if (a.limits && typeof a.limits === 'object')
    for (const z of Object.keys(a.limits)) if (ZONE_BY[z] && (a.limits[z] === 1 || a.limits[z] === 2)) lim[z] = a.limits[z];
  return {
    ...e,
    ...Object.fromEntries(['avoid', 'habits', 'meds', 'labs', 'health', 'limitsNote', 'level', 'place', 'cert', 'sex', 'born', 'height', 'weight', 'job', 'goalNote', 'life', 'privacy', 'consent', 'note'].map((k) => [k, str(a[k])])),
    updated: Number(a.updated) || 0,
    diets: strArr(a.diets, DIET_BY),
    allergies: strArr(a.allergies, ALLERGEN_BY),
    choices: strArr(a.choices, CHOICE_BY),
    conds: strArr(a.conds, COND_BY),
    goals: strArr(a.goals),
    limits: lim,
    days: Math.max(0, Math.min(7, parseInt(a.days, 10) || 0)),
    parq: { date: str(a.parq && a.parq.date), result: str(a.parq && a.parq.result) },
  };
}
// c'è qualcosa di compilato? (per distinguere «da compilare» da «nessun vincolo»)
export const hasAnam = (a) => !!(a && typeof a === 'object' && (Number(a.updated) > 0));

// ============================================================== varianti del piano (anche combinate: «sl+sg»)
const VARIANT_ORDER = ['sg', 'sl', 'fm', 'rf', 'ck']; // se più varianti rinominano lo stesso alimento vince la prima
export const variantKeys = (v) => (v ? String(v).split('+').filter(Boolean) : []);
export const hasVariant = (v, k) => variantKeys(v).includes(k);
export const joinVariants = (keys) => {
  const set = new Set(keys.filter(Boolean));
  const out = [...VARIANT_ORDER.filter((k) => set.has(k)), ...[...set].filter((k) => !VARIANT_ORDER.includes(k))];
  return out.length ? out.join('+') : null;
};

// ============================================================== vincoli: sintesi dell'anamnesi
const normWord = (w) => nz(w).replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
// parole da evitare: «funghi, cipolla; pesce spada» → ['funghi','cipolla','pesce spada']
export const parseAvoid = (t) =>
  [...new Set(String(t || '').split(/[,;\n]+/).map(normWord).filter((w) => w.length >= 3))].slice(0, 40);

export function constraintsOf(anam) {
  const a = normAnam(anam);
  const variants = [];
  const tags = [];
  const items = [];
  for (const id of a.diets) {
    variants.push(DIET_BY[id].variant);
    items.push({ kind: 'diet', id, label: DIET_BY[id].label });
  }
  for (const id of a.allergies) {
    const al = ALLERGEN_BY[id];
    if (al.variant) variants.push(al.variant);
    else tags.push(id);
    items.push({ kind: 'allergy', id, label: 'Allergia: ' + al.label.toLowerCase() });
  }
  for (const id of a.choices) items.push({ kind: 'choice', id, label: CHOICE_BY[id].label });
  const words = parseAvoid(a.avoid);
  if (words.length) items.push({ kind: 'word', id: 'avoid', label: 'Evita: ' + words.join(', ') });
  const limits = { ...a.limits };
  for (const z of Object.keys(limits)) items.push({ kind: 'zone', id: z, level: limits[z], label: ZONE_BY[z].label + (limits[z] === LIMIT_NOW ? '' : ' (pregresso)') });
  // le condizioni che toccano dieta o allenamento: restano segnalazioni, non regole
  const conds = a.conds.filter((c) => ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza', 'dca', 'diabete', 'renale', 'epatica'].includes(c));
  for (const c of a.conds) items.push({ kind: 'cond', id: c, label: COND_BY[c].label });
  const out = {
    variants: joinVariants(variants), // es. 'sl+sg' o null
    tags: [...new Set(tags)],
    choices: [...a.choices],
    words,
    limits,
    conds,
    items,
    // c'è qualcosa che cambia i piani alimentari / le schede?
    diet: !!(variants.length || tags.length || a.choices.length || words.length),
    train: !!(Object.keys(limits).length || a.conds.some((c) => ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza'].includes(c)) || a.level === 'principiante'),
    dca: a.conds.includes('dca'),
    level: a.level || '', // principiante · intermedio · avanzato (serve a segnalare gli esercizi troppo avanzati)
    checked: hasAnam(anam),
  };
  // firme: servono a capire se i vincoli applicati a un piano sono ancora quelli dell'anamnesi (una per la dieta, una per l'allenamento)
  out.dsig = [out.variants || '', out.tags.join(','), out.choices.join(','), out.words.join(',')].join('|');
  out.tsig = Object.keys(limits).sort().map((z) => z + limits[z]).join(',') + '|' + out.conds.join(',') + '|' + (a.level === 'principiante' ? 'p' : '');
  return out;
}
// frase breve per banner e tooltip
export function describeDiet(c) {
  const parts = [];
  if (c.variants) parts.push(variantKeys(c.variants).map((k) => (DIETS.find((d) => d.variant === k) || { label: k }).label).join(' + '));
  if (c.tags.length) parts.push('senza ' + c.tags.map((t) => ALLERGEN_BY[t].label.toLowerCase()).join(', '));
  if (c.choices.length) parts.push(c.choices.map((t) => CHOICE_BY[t].label.toLowerCase()).join(', '));
  if (c.words.length) parts.push('evita ' + c.words.join(', '));
  return parts.join(' · ');
}

// ============================================================== lettura del paziente dal registro (solo sul dispositivo)
export const REG_KEY = 'studio.patients.v1';
const keyOfName = (s) => nz(s).replace(/\s+/g, ' ').trim();
// anamnesi del paziente con questo nome («Cognome Nome»), o null
export function anamOfName(name) {
  const k = keyOfName(name);
  if (!k) return null;
  try {
    const raw = localStorage.getItem(REG_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return null;
    const p = list.find((x) => x && keyOfName(`${x.surname || ''} ${x.first || ''}`) === k);
    return p && p.anam ? normAnam(p.anam) : null;
  } catch (e) {
    return null;
  }
}
export const consOfName = (name) => constraintsOf(anamOfName(name));

// ============================================================== DIETA: cosa contiene un alimento (dal nome)
// Ogni regola: [vincolo, livello, riconosce, escludi?]. «hard»: contiene di sicuro (secondo ricetta tipica);
// «soft»: può contenerlo (dipende da marca o ricetta). Il nome mostrato non basta per i prodotti confezionati: vedi 'etichetta'.
const RULES = [
  // latte (proteine): non è il lattosio
  ['latte', 'hard', /\b(latte|yogurt|yoghurt|skyr|kefir|formagg\w*|grana|parmigian\w*|pecorino|provolone|scamorza|taleggio|brie|feta|burrata|mozzarell\w*|crescenza|stracchino|ricotta|philadelphia|quark|caciotta|robiola|gorgonzola|burro|panna|milk|milbona|danacol|caseina|whey|brioche\w*)\b/, /(latte|yogurt|bevanda|burro) (di|d') ?(soia|cocco|mandorl\w*|riso|avena|arachidi)|o vegetale/],
  ['latte', 'hard', /proteine in polvere (concentrate|isolate|idrolizzate)/],
  ['latte', 'soft', /o vegetale|high protein|enervit|protein bar|zuppa proteica|biscotti|cioccolato|granola|muesli|pancake|maio/],
  // glutine
  ['glutine', 'hard', /\b(pane|pasta|farro|orzo|seitan|couscous|cous cous|semola|fette biscottate|grissini|crackers|taralli|piadina|crostini|pan grattato|panko|cornflakes|granola|muesli|weetabix|biscotti|brioche\w*|tortillas|wasa|friselle|pizza|ravioli|gnocchi|spatzle|noodles|frumento|segale|kamut|bulgur)\b/, /senza glutine|di legumi|di soia|di riso|di ceci|di mais|di mandorle|di cocco/],
  ['glutine', 'hard', /farina( 00|,| integrale| di (grano|frumento|farro|orzo|segale))/],
  ['glutine', 'soft', /avena|pane di soia|barretta|enervit|protein bar|pancake|zuppa proteica/],
  // uova
  ['uova', 'hard', /\buov\w*|albume|tuorlo|maionese/],
  ['uova', 'soft', /pasta fresca|ravioli|gnocchi|spatzle|brioche\w*|biscotti|pancake|maio|dessert proteico|muesli|granola|tortillas|piadina/],
  // pesce e frutti di mare
  ['pesce', 'hard', /\bpesce\b|tonno|salmone|merluzzo|nasello|orata|branzino|acciug\w*|alici|sgombro|trota|sardin\w*|baccal\w*|stoccafisso|pesce spada|halibut/],
  ['crostacei', 'hard', /gamber\w*|scampi|aragosta|astice|granchio|mazzancolle|crostace\w*/],
  ['crostacei', 'soft', /\bpesce (magro|medio|grasso|\(qualsiasi)/],
  ['molluschi', 'hard', /\bcozze|vongole|calamar\w*|polpo|seppi\w*|totan\w*|ostric\w*|molluschi|capesante/],
  ['molluschi', 'soft', /\bpesce (magro|medio|grasso|\(qualsiasi)/],
  // frutta a guscio e arachidi
  ['arachidi', 'hard', /arachid\w*/],
  ['arachidi', 'soft', /frutta secca|enervit|protein bar|barretta|muesli|granola/],
  ['guscio', 'hard', /mandorl\w*|nocciol\w*|\bnoci\b|\bnoce\b|pistacch\w*|anacard\w*|pecan|macadamia|frutta secca/],
  ['guscio', 'soft', /enervit|protein bar|barretta|muesli|granola|cioccolato/],
  // soia, sesamo, sedano, senape, lupini, solfiti
  ['soia', 'hard', /\bsoia\b|tofu|tempeh|edamame|\bmiso\b/],
  ['soia', 'soft', /nuggets vegetali|burger vegetale|enervit|protein bar|barretta|dessert proteico|pancake|zuppa proteica|high protein/],
  ['sesamo', 'hard', /sesamo|tahina|tahini/],
  ['sesamo', 'soft', /hummus|crackers|grissini/],
  ['sedano', 'hard', /sedano/],
  ['senape', 'hard', /senape/],
  ['senape', 'soft', /\bmaio\b/],
  ['lupini', 'hard', /lupin\w*/],
  ['solfiti', 'soft', /frutta disidratata|datteri secchi|succo di frutta/],
  // per le scelte alimentari
  ['carne', 'hard', /\bcarne\b|manzo|vitello|maiale|suino|pollo|tacchino|prosciutto|bresaola|affettat\w*|speck|salame|mortadella|wurstel|pancetta|ravioli \(con carne\)|mopur/, /vegetal\w*|soia/],
  ['maiale', 'hard', /maiale|suino|prosciutto|speck|salame|mortadella|wurstel|pancetta|mopur/],
  ['maiale', 'soft', /\bcarne\b|ravioli|\baffettati\b/],
  ['miele', 'hard', /\bmiele\b/],
  // prodotti confezionati o preparati: gli ingredienti non si leggono dal nome
  ['etichetta', 'soft', /enervit|protein bar|barretta|high protein|zuppa proteica|dessert proteico|pancake|burger vegetale|nuggets|maio|stefy|mopur|weetabix|muesli|granola|brioche\w*|biscotti|danacol|proteic\w*|gel energetico|bevanda isotonica|tortillas|wasa|friselle|crackers|taralli|piadina|pizza|ravioli|gnocchi|spatzle|noodles|panko|pan grattato|cornflakes|crostini|milk pro|milbona/],
];
// formaggi e latticini con pochissimo lattosio: la dieta «senza lattosio» non li esclude
const LOW_LACTOSE = /grana|parmigian|pecorino stagionat|provolone|scamorza|taleggio|brie|formaggio stagionato|burro\b|caciotta stagionat/;
const TAG_LABEL = { latte: 'latte', glutine: 'glutine', uova: 'uova', pesce: 'pesce', crostacei: 'crostacei', molluschi: 'molluschi', arachidi: 'arachidi', guscio: 'frutta a guscio', soia: 'soia', sesamo: 'sesamo', sedano: 'sedano', senape: 'senape', lupini: 'lupini', solfiti: 'solfiti', carne: 'carne', maiale: 'maiale', miele: 'miele' };

const memo = new Map();
// {hard:Set, soft:Set} dei vincoli di un alimento, dal nome (solo il nome base: le varianti non cambiano gli ingredienti)
export function foodTags(food) {
  const name = nz(food && food.name);
  if (memo.has(name)) return memo.get(name);
  const hard = new Set();
  const soft = new Set();
  for (const [tag, level, re, un] of RULES) {
    if (!re.test(name) || (un && un.test(name))) continue;
    (level === 'hard' ? hard : soft).add(tag);
  }
  for (const t of hard) soft.delete(t);
  const out = { hard, soft };
  if (memo.size > 2000) memo.clear();
  memo.set(name, out);
  return out;
}

const CHOICE_TAGS = {
  vegetariano: ['carne', 'pesce', 'crostacei', 'molluschi'],
  pescetariano: ['carne'],
  vegano: ['carne', 'pesce', 'crostacei', 'molluschi', 'latte', 'uova', 'miele'],
  'no-maiale': ['maiale'],
};
const CHOICE_WHY = { vegetariano: 'è vegetariano', pescetariano: 'è pescetariano', vegano: 'è vegano', 'no-maiale': 'non mangia maiale' };
const unchanged = (food, key) => {
  const l = food && food.labels && food.labels[key];
  return l === undefined || l === food.name; // nessuna versione dedicata: il nome non indica «senza glutine» / «senza lattosio»
};

// Conflitti di un alimento con i vincoli del piano.
//   avoid: {tags, choices, words} salvato nel piano (doc.avoid) · variant: variante del piano (anche «sl+sg»)
// Ritorna [{level:'hard'|'soft', tag, why}] (vuoto se va bene). Ogni conflitto ha il motivo in italiano.
export function foodConflicts(food, avoid, variant) {
  if (!food || !avoid) return [];
  const out = [];
  const add = (level, tag, why) => {
    if (!out.some((c) => c.tag === tag && c.level === level)) out.push({ level, tag, why });
  };
  const nm = nz(food.name);
  const { hard, soft } = foodTags(food);
  // allergie
  for (const t of avoid.tags || []) {
    if (hard.has(t)) add('hard', t, `contiene ${TAG_LABEL[t] || t}`);
    else if (soft.has(t)) add('soft', t, `può contenere ${TAG_LABEL[t] || t}: controlla l'etichetta`);
  }
  // scelte alimentari
  for (const c of avoid.choices || []) {
    for (const t of CHOICE_TAGS[c] || []) {
      if (hard.has(t)) add('hard', c + ':' + t, `${TAG_LABEL[t] || t}: il paziente ${CHOICE_WHY[c]}`);
      else if (soft.has(t)) add('soft', c + ':' + t, `può contenere ${TAG_LABEL[t] || t}: il paziente ${CHOICE_WHY[c]}`);
    }
  }
  // parole da evitare
  for (const w of avoid.words || []) {
    const stem = w.length >= 5 && /[aeio]$/.test(w) ? w.slice(0, -1) : w;
    if (new RegExp('\\b' + esc(stem)).test(nm)) add('hard', 'word:' + w, `da evitare: «${w}»`);
  }
  // senza glutine / senza lattosio: oltre alle versioni dedicate, si controlla che non resti un alimento con glutine o latte
  const keys = variantKeys(variant);
  if (keys.includes('sg')) {
    if (unchanged(food, 'sg') && hard.has('glutine')) add('hard', 'sg', 'contiene glutine e non ha una versione senza glutine');
    else if (unchanged(food, 'sg') && soft.has('glutine')) add('soft', 'sg', 'può contenere glutine (avena, prodotti preparati): serve certificato senza glutine');
  }
  if (keys.includes('sl') && unchanged(food, 'sl') && hard.has('latte') && !LOW_LACTOSE.test(nm) && !(avoid.tags || []).includes('latte'))
    add('soft', 'sl', 'contiene lattosio e non ha una versione senza lattosio: verifica che sia senza lattosio');
  // prodotti confezionati: con un'allergia o una dieta vegana gli ingredienti vanno letti in etichetta
  if (soft.has('etichetta') && ((avoid.tags || []).length || (avoid.choices || []).includes('vegano'))) add('soft', 'etichetta', "prodotto confezionato: controlla l'etichetta (ingredienti non verificabili dal nome)");
  return out;
}
export const worst = (list) => (list.some((c) => c.level === 'hard') ? 'hard' : list.length ? 'soft' : null);

// i vincoli salvati nel piano a partire da quelli dell'anamnesi
export const avoidOf = (c) => ({ tags: [...c.tags], choices: [...c.choices], words: [...c.words] });
export const avoidIsEmpty = (a) => !a || !((a.tags || []).length || (a.choices || []).length || (a.words || []).length);

// Applica i vincoli dell'anamnesi a un piano: unisce le varianti, copia le esclusioni e annota la «firma» dei vincoli applicati,
// così si vede quando l'anamnesi cambia dopo. Non toglie nulla da solo (le varianti scelte a mano restano).
export function applyToDoc(doc, c) {
  if (!c || (!c.diet && !doc.anamSig)) return doc;
  const have = variantKeys(doc.variant);
  const added = variantKeys(c.variants).filter((k) => !have.includes(k)); // quelle aggiunte dall'anamnesi (non scelte dal professionista)
  const variant = joinVariants([...have, ...variantKeys(c.variants)]);
  const next = { ...doc, variant, anamSig: c.dsig };
  if (added.length) next.anamVariants = joinVariants([...variantKeys(doc.anamVariants), ...added]);
  // doc.avoid c'è finché il piano segue un'anamnesi con vincoli alimentari (anche solo varianti: serve ai controlli su glutine e lattosio)
  if (c.diet) next.avoid = avoidOf(c);
  else delete next.avoid;
  return next;
}
// la variante del piano senza quelle arrivate dall'anamnesi: è quella che può entrare in un protocollo (che non è di nessun paziente)
export const ownVariant = (doc) => joinVariants(variantKeys(doc.variant).filter((k) => !variantKeys(doc.anamVariants).includes(k)));
// Varianti richieste dall'anamnesi che il piano non ha
export const missingVariants = (doc, c) => (c ? variantKeys(c.variants).filter((k) => !hasVariant(doc.variant, k)) : []);
// il piano è allineato all'anamnesi? false se l'anamnesi ha vincoli che il piano non ha applicato (o li ha cambiati dopo)
export function docDrift(doc, c) {
  if (!c) return false;
  if (missingVariants(doc, c).length) return true;
  if ((doc.anamSig || '') === c.dsig) return false;
  return c.diet || !!doc.anamSig; // niente vincoli né ora né prima: nulla da dire
}

// ============================================================== ALLENAMENTO: quali esercizi sollecitano una zona
// [zona, carico, riconosce, motivo, escludi?]: «H» = carico alto sulla zona · «M» = carico medio.
// Zona con limitazione attuale: H → sconsigliato (hard), M → da valutare (soft). Zona pregressa: solo H → da valutare.
const X = [
  ['spalla', 'H', /military press|push press|shoulder press|arnold press|handstand|pike push|upright row|tirate al mento|\bdip\b/, 'spinta sopra la testa o dip: la spalla lavora in posizioni di rischio'],
  ['spalla', 'M', /landmine press|alzate (laterali|frontali|a y)|croci|pullover|^panca |floor press|chest press|push up|pec deck|pectoral|svend|pull-?up|trazioni|lat machine presa larga|burpees|turkish/, 'spinta o trazione che carica la spalla'],
  ['gomito', 'H', /estension\w* tricipiti|skull|^panca .*presa stretta|push up a presa stretta|\bdip\b|curl con bilanciere|curl su panca scott|curl polsi|wrist curl/, 'flesso-estensione del gomito sotto carico'],
  ['gomito', 'M', /\bcurl\b|pushdown|kick back|pull-?up|trazioni|rematore|pulley|lat machine|push up|svend|floor press|^panca |row machine/, 'il gomito lavora sotto carico', /leg curl|nordic/],
  ['polso', 'H', /wrist curl|curl polsi|handstand|front squat|push up|burpees|ab wheel|\bdip\b/, 'polso in appoggio o in estensione sotto carico'],
  ['polso', 'M', /plank|mountain climber|curl con bilanciere|^panca |kettlebell|turkish|battle rope|farmer/, 'presa o appoggio che carica il polso'],
  ['cervicale', 'H', /handstand/, 'carico sul collo in verticale'],
  ['cervicale', 'M', /military press|push press|shoulder press|arnold press|scrollate|upright row|squat con bilanciere|good morning|crunch|toe touch|bicycle|elbow to knee/, 'carico sul collo o trazione della testa'],
  ['lombare', 'H', /stacco (da terra|rumeno|a gambe tese|sumo|con trap bar)|rack pull|good morning|hyperextension|hip extension|kettlebell swing|russian twist|toe touch|ab wheel|alzate gambe in sospensione|^leg raise|rematore con bilanciere|rematore a presa inversa|rematore t-bar|squat con bilanciere|front squat|affondi con bilanciere|sit up/, 'carico assiale o flessione/estensione della colonna sotto carico'],
  ['lombare', 'M', /squat (libero|con manubrio|sumo)|leg press|hack squat|affondi|step up|bulgari|military press in piedi|push press|rematore (a un braccio|su panca|con v bar|inverso)|crunch|reverse crunch|bicycle|elbow to knee|hollow|mountain climber|wood chop|pull through|rdl|hip thrust con bilanciere|turkish|farmer|sled|burpees|box jump|jump squat|salto alla corda|corsa|landmine/, 'sollecita la zona lombare'],
  ['anca', 'H', /stacco sumo|squat sumo|affondi laterali|affondi bulgari|\bsquat\b|front squat|hack squat|belt squat|leg press/, 'flessione profonda e carico sull\'anca', /sissy/],
  ['anca', 'M', /affondi|step up|abduzione|adduzione|hip thrust|glute bridge|box jump|jump squat|alzate gambe|leg raise|mountain climber|stacco/, 'sollecita l\'anca'],
  ['ginocchio', 'H', /leg extension|sissy|\bsquat\b|affondi|step up|bulgari|hack squat|belt squat|box jump|burpees|salto alla corda|corsa|jumping jack|sedia al muro/, 'flessione del ginocchio sotto carico o impatto'],
  ['ginocchio', 'M', /leg press|nordic|leg curl|sled|assault bike|ciclismo|stepmill|mountain climber|kettlebell swing|bike|ellittica|tapis roulant inclinato|vogatore/, 'sollecita il ginocchio'],
  ['caviglia', 'H', /salto alla corda|jump squat|box jump|burpees|jumping jack|corsa|mountain climber/, 'impatto e rimbalzi'],
  ['caviglia', 'M', /calf|step up|affondi|bulgari|sled|stepmill|camminata (su|laterale)|assault bike|squat/, 'carica la caviglia'],
];
// condizioni: solo segnalazioni da valutare (mai «sconsigliato»)
const XC = [
  ['ipertensione', /burpees|box jump|jump squat|salto alla corda|assault bike|sled push|battle rope|sedia al muro|hollow hold|plank|stacco da terra|squat con bilanciere|leg press|panca piana con bilanciere/, 'sforzi intensi o apnea (Valsalva): valuta con il medico'],
  ['osteoporosi', /russian twist|crunch|toe touch|elbow to knee|bicycle|good morning|stacco rumeno|hyperextension|wood chop|ab wheel|sit up/, 'flessione o torsione della colonna sotto carico'],
  ['gravidanza', /burpees|box jump|jump squat|salto alla corda|jumping jack|crunch|ab wheel|leg raise|hollow|reverse crunch|russian twist|toe touch|bicycle|elbow to knee|panca piana|hyperextension|mountain climber|stacco da terra|squat con bilanciere/, 'impatti, pressione addominale o posizioni da evitare: valuta con il medico'],
];
XC.push(['cardiopatia', XC[0][1], XC[0][2]]);

// Livello dell'esercizio (1 principiante · 2 intermedio · 3 avanzato, indicativo) e del paziente (dall'anamnesi)
export const LEVEL_NUM = { principiante: 1, intermedio: 2, avanzato: 3 };
const LEVEL_WORD = { 1: 'principiante', 2: 'intermedio', 3: 'avanzato' };
export const levelWord = (n) => LEVEL_WORD[n] || '';
// Un esercizio avanzato per un principiante si segnala come «da valutare» (mai «sconsigliato»): spesso basta una versione più accessibile.
export function levelFlag(ex, level) {
  const want = LEVEL_NUM[level];
  const lv = ex && Number(ex.lv);
  if (!want || !(lv >= 1 && lv <= 3) || lv - want < 2) return null;
  return { level: 'soft', zone: 'livello', why: `esercizio avanzato per un ${level}: valuta una versione più accessibile` };
}

// Carico di un esercizio su una zona: { load: 'H'|'M', why } oppure null.
// Se l'esercizio ha le zone scritte (ex.z = {zona: 'H'|'M'}, per le varianti aggiunte) valgono quelle e le zone non elencate sono a basso carico;
// altrimenti si riconosce dal nome (tabella X).
function loadOnZone(ex, name, z) {
  if (ex.z && typeof ex.z === 'object') {
    const l = ex.z[z];
    if (l !== 'H' && l !== 'M') return null;
    const rule = X.find((r) => r[0] === z && r[1] === l);
    return { load: l, why: rule ? rule[3] : 'sollecita la zona' };
  }
  const hits = X.filter((r) => r[0] === z && r[2].test(name) && !(r[4] && r[4].test(name)));
  if (!hits.length) return null;
  const high = hits.find((r) => r[1] === 'H');
  return high ? { load: 'H', why: high[3] } : { load: 'M', why: hits[0][3] };
}

// Segnalazioni di un esercizio per i limiti del paziente. limits: {zona: 1|2}; conds: ['gravidanza', …]; level: livello del paziente
// Ritorna [{level:'hard'|'soft', zone, why}], ordinato dal più grave.
export function exerciseFlags(ex, limits, conds, level) {
  if (!ex) return [];
  const name = nz(ex.name);
  const out = [];
  const lim = limits || {};
  for (const z of Object.keys(lim)) {
    const r = loadOnZone(ex, name, z);
    if (!r) continue;
    const now = lim[z] === LIMIT_NOW;
    const label = ZONE_BY[z] ? ZONE_BY[z].label.toLowerCase().replace(/ \(.*/, '') : z;
    if (r.load === 'H') out.push({ level: now ? 'hard' : 'soft', zone: z, why: `${label}${now ? '' : ' (pregresso)'}: ${r.why}` });
    else if (now) out.push({ level: 'soft', zone: z, why: `${label}: ${r.why}` });
  }
  for (const c of conds || []) {
    const r = XC.find((x) => x[0] === c);
    if (r && r[1].test(name)) out.push({ level: 'soft', zone: c, why: `${labelOf('cond', c).toLowerCase()}: ${r[2]}` });
  }
  const lf = levelFlag(ex, level);
  if (lf) out.push(lf);
  out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'hard' ? -1 : 1));
  return out;
}
// alternative dello stesso lavoro muscolare, senza segnalazioni (ordinate per somiglianza).
// near: id delle varianti vicine (più facili o più difficili, dalla più vicina) — passano davanti alle altre, anche se i muscoli non coincidono del tutto
export function exerciseAlternatives(ex, all, limits, conds, n = 4, level = '', near = []) {
  if (!ex) return [];
  const p0 = (ex.p || [])[0];
  const pos = new Map(near.map((id, i) => [id, i]));
  const score = (e) => {
    if (e.id === ex.id) return -1;
    if (pos.has(e.id)) return 20 - pos.get(e.id) * 0.01;
    const shared = (e.p || []).filter((m) => (ex.p || []).includes(m)).length;
    if (!shared && !(ex.cat === 'cardio' && e.cat === 'cardio')) return -1;
    return (e.p || [])[0] === p0 ? 4 : 2 + (e.cat === ex.cat ? 2 : 0) + (e.role && e.role === ex.role ? 1 : 0) + (e.uni === ex.uni ? 0.5 : 0);
  };
  return all
    .map((e) => [score(e), e])
    .filter(([s, e]) => s >= 0 && !exerciseFlags(e, limits, conds, level).length)
    .sort((a, b) => b[0] - a[0] || String(a[1].name).localeCompare(String(b[1].name), 'it'))
    .slice(0, n)
    .map(([, e]) => e);
}
