// Vincoli del paziente (dall'anamnesi) letti da dieta e allenamento. Funzioni pure, senza dipendenze: le usano il programma
// principale (cartella del paziente), la dieta e le schede di allenamento.
//
// Principio: l'anamnesi dice COSA va evitato; qui si decide, alimento per alimento ed esercizio per esercizio, cosa segnalare.
// Sono segnalazioni di supporto: l'ultima parola è sempre del professionista. Dove il nome non basta a sapere cosa contiene un
// prodotto (confezionati, preparati) si segnala «controlla l'etichetta» invece di dare per buono.
//
// DATI SANITARI: l'anamnesi vive solo nella cartella del paziente (chiave studio.patients.v1, solo sul dispositivo). Da qui in
// poi, nei piani, restano solo i vincoli necessari a segnalare i conflitti (doc.avoid), mai la storia clinica.

import { normEnergy, emptyEnergy } from './energy.js';
import { kv } from './kv.js';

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
  // intolleranze senza una variante dedicata: il programma segna come «da valutare» gli alimenti che di solito danno problemi (la tolleranza è individuale)
  {
    id: 'istamina',
    label: 'Intolleranza all’istamina',
    variant: null,
    hint: 'alimenti stagionati, fermentati, conservati',
    watch: [
      'formaggi stagionati',
      'parmigiano',
      'grana',
      'pecorino',
      'salame',
      'prosciutto',
      'bresaola',
      'speck',
      'tonno',
      'sgombro',
      'acciughe',
      'sardine',
      'pomodor',
      'spinaci',
      'melanzane',
      'vino',
      'birra',
      'aceto',
      'cioccolat',
      'crauti',
      'fragole',
      'agrumi',
      'frutta secca',
    ],
  },
  {
    id: 'nichel',
    label: 'Allergia al nichel (SNAS)',
    variant: null,
    hint: 'pomodoro, legumi, cacao, frutta secca…',
    watch: [
      'pomodor',
      'spinaci',
      'legumi',
      'fagioli',
      'lenticchie',
      'ceci',
      'piselli',
      'soia',
      'cacao',
      'cioccolat',
      'frutta secca',
      'mandorl',
      'nocciol',
      'noci',
      'avena',
      'integral',
      'asparagi',
      'cipolla',
      'lievito',
    ],
  },
  {
    id: 'fruttosio',
    label: 'Malassorbimento del fruttosio',
    variant: null,
    hint: 'miele, mele, pere, succhi…',
    watch: [
      'miele',
      'mele',
      'mela',
      'pere',
      'pera',
      'anguria',
      'uva',
      'fichi',
      'succo',
      'succhi',
      'sciroppo',
      'marmellata',
      'datteri',
    ],
  },
];
// I 14 allergeni del Regolamento UE 1169/2011 (allegato II). Il glutine usa la variante «senza glutine».
export const ALLERGENS = [
  // non è tra i 14 allergeni, ma è l'intolleranza più comune: segue la dieta «Senza lattosio» (si accendono e si spengono insieme)
  {
    id: 'lattosio',
    label: 'Intolleranza al lattosio',
    hint: 'zucchero del latte: non è l’allergia alle proteine',
    variant: 'sl',
    intolerance: true,
  },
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
  { id: 'gotta', label: 'Gotta / acido urico alto' },
  { id: 'pcos', label: 'PCOS / insulino-resistenza' },
  { id: 'anemia', label: 'Anemia da carenza di ferro' },
  { id: 'gastrite', label: 'Gastrite / ulcera' },
  { id: 'ibd', label: 'Malattie infiammatorie intestinali' },
  { id: 'diverticolosi', label: 'Diverticolosi' },
  { id: 'dca', label: 'Disturbi alimentari (storia o sospetto)' },
  { id: 'diabete1', label: 'Diabete di tipo 1' },
  { id: 'diabete2', label: 'Diabete di tipo 2' },
  { id: 'prediabete', label: 'Prediabete / glicemia alta' },
  { id: 'sindmet', label: 'Sindrome metabolica' },
  { id: 'obesita', label: 'Obesità' },
  { id: 'sottopeso', label: 'Sottopeso / malnutrizione' },
  { id: 'steatosi', label: 'Steatosi epatica (fegato grasso)' },
  { id: 'ipotiroidismo', label: 'Ipotiroidismo / Hashimoto' },
  { id: 'ipertiroidismo', label: 'Ipertiroidismo / Basedow' },
  { id: 'colesterolo', label: 'Ipercolesterolemia' },
  { id: 'trigliceridi', label: 'Ipertrigliceridemia' },
  { id: 'ipotensione', label: 'Ipotensione' },
  { id: 'scompenso', label: 'Scompenso cardiaco' },
  { id: 'aritmie', label: 'Aritmie / fibrillazione atriale' },
  { id: 'infarto', label: 'Pregresso infarto o ictus' },
  { id: 'trombosi', label: 'Trombosi / terapia anticoagulante' },
  { id: 'venosa', label: 'Insufficienza venosa / linfedema' },
  { id: 'calcoli', label: 'Calcolosi renale' },
  { id: 'irc', label: 'Insufficienza renale cronica / dialisi' },
  { id: 'celiachia', label: 'Celiachia' },
  { id: 'ncgs', label: 'Sensibilità al glutine non celiaca' },
  { id: 'reflusso', label: 'Reflusso gastroesofageo' },
  { id: 'ibs', label: 'Sindrome dell’intestino irritabile' },
  { id: 'crohn', label: 'Morbo di Crohn' },
  { id: 'rcu', label: 'Rettocolite ulcerosa' },
  { id: 'stipsi', label: 'Stipsi cronica' },
  { id: 'sibo', label: 'SIBO' },
  { id: 'biliare', label: 'Calcolosi biliare / colecistectomia' },
  { id: 'pancreatite', label: 'Pancreatite' },
  { id: 'bariatrica', label: 'Chirurgia bariatrica' },
  { id: 'disfagia', label: 'Disfagia' },
  { id: 'malassorbimento', label: 'Malassorbimento' },
  { id: 'artrite', label: 'Artrite reumatoide' },
  { id: 'artrosi', label: 'Artrosi' },
  { id: 'fibromialgia', label: 'Fibromialgia' },
  { id: 'ernia', label: 'Ernia del disco / sciatalgia' },
  { id: 'scoliosi', label: 'Scoliosi' },
  { id: 'sarcopenia', label: 'Sarcopenia' },
  { id: 'lupus', label: 'Lupus' },
  { id: 'sm', label: 'Sclerosi multipla' },
  { id: 'psoriasi', label: 'Psoriasi / artrite psoriasica' },
  { id: 'sjogren', label: 'Sindrome di Sjögren' },
  { id: 'asma', label: 'Asma' },
  { id: 'bpco', label: 'BPCO' },
  { id: 'apnee', label: 'Apnee notturne' },
  { id: 'depressione', label: 'Depressione' },
  { id: 'ansia', label: 'Ansia' },
  { id: 'emicrania', label: 'Emicrania' },
  { id: 'epilessia', label: 'Epilessia' },
  { id: 'parkinson', label: 'Parkinson' },
  { id: 'insonnia', label: 'Insonnia' },
  { id: 'talassemia', label: 'Talassemia / emocromatosi' },
  { id: 'vitd', label: 'Carenza di vitamina D' },
  { id: 'b12', label: 'Carenza di vitamina B12' },
  { id: 'oncologia', label: 'Patologia oncologica / in terapia' },
  { id: 'allattamento', label: 'Allattamento' },
  { id: 'menopausa', label: 'Menopausa' },
  { id: 'endometriosi', label: 'Endometriosi' },
  { id: 'amenorrea', label: 'Amenorrea / ciclo irregolare' },
  { id: 'infertilita', label: 'Infertilità' },
  { id: 'trapianto', label: 'Trapianto d’organo' },
  { id: 'fratture', label: 'Fratture recenti / immobilizzazione' },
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
// risposte a scelta rapida dell'anamnesi (dal foglio del professionista)
export const SMOKE = [
  ['no', 'No'],
  ['ex', 'Ex fumatore'],
  ['si', 'Sì'],
];
export const MENO = [
  ['no', 'No'],
  ['peri', 'In corso'],
  ['si', 'Sì'],
];
export const SLEEPS = [
  ['ok', 'Dorme bene'],
  ['dist', 'Disturbi del sonno'],
];
export const MEALS = [
  ['b', 'Colazione'],
  ['s1', 'Spuntino mattina'],
  ['l', 'Pranzo'],
  ['s2', 'Spuntino pomeridiano'],
  ['d', 'Cena'],
  ['s3', 'Snack serale'],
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
  (({ diet: DIET_BY, allergy: ALLERGEN_BY, choice: CHOICE_BY, cond: COND_BY, zone: ZONE_BY })[kind] || {})[id]?.label ||
  id;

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
  dietsX: [],
  allergiesX: [],
  choicesX: [],
  condsX: [], // voci scritte a mano, fuori dall'elenco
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
  // anagrafica
  cf: '',
  phone: '',
  email: '',
  addr: '',
  cap: '',
  city: '',
  prov: '',
  studio: '', // studio (sede) in cui viene seguito: uno di quelli scritti nel Profilo, oppure «Online»
  source: [],
  sourceX: [], // come ci ha trovato (marketing)
  ref: '', // chi l'ha consigliato (marketing; solo nel foglio Excel, mai nel PDF del paziente)
  promo: '', // data del consenso a ricevere comunicazioni promozionali (WhatsApp, email)
  mktAt: 0, // ultima modifica fatta dalla pagina Marketing (non segna l'anamnesi come compilata)
  // dati e obiettivi
  sex: '',
  born: '',
  height: '',
  weight: '',
  job: '',
  goals: [],
  goalNote: '',
  life: '',
  // anamnesi patologica e farmacologica
  past: '', // patologie pregresse
  gut: '', // disturbi intestinali
  preg: '', // gravidanze
  meno: '', // menopausa: '' · no · peri · si
  smoke: '', // fumo: '' · no · ex · si
  smokeNote: '',
  sleep: '', // '' · ok · dist
  sleepH: '', // ore di sonno a notte
  stress: '', // livello di stress, da 1 a 10
  motiv: '', // motivazione, da 1 a 10
  rel: '', // rapporto con il cibo
  supp: '', // integratori
  // storia nutrizionale e giornata tipo
  cohab: '', // conviventi
  pastDiets: '', // diete passate ed esperienze
  prefs: '', // preferenze alimentari
  day: { b: '', s1: '', l: '', s2: '', d: '', s3: '' },
  water: '', // litri al giorno
  alcohol: '',
  move: '', // attività fisica / movimento
  steps: '', // passi giornalieri medi / km
  // anamnesi familiare e abitudini
  eatOut: '', // frequenza dei pasti fuori casa
  cook: '', // chi cucina in casa
  famObese: '', // sovrappeso / obesità in famiglia
  famComp: '', // complicanze del sovrappeso in famiglia
  // fabbisogno energetico (obiettivo, movimento, sport)
  en: emptyEnergy(),
  // consensi
  privacy: '', // data in cui è stata consegnata l'informativa privacy
  consent: '', // data del consenso al trattamento dei dati sulla salute
  mailOk: '', // data del consenso a ricevere i documenti via email (PDF protetti da password: studio/src/Invio.jsx)
  mailCheck: '', // data in cui il professionista ha verificato con il paziente che l'indirizzo email è giusto
  note: '',
  important: '', // note importanti aggiuntive (cella in alto a destra della pagina): riservate, non vanno nei PDF
});
const TEXTS = [
  'cf',
  'phone',
  'email',
  'addr',
  'cap',
  'city',
  'prov',
  'studio',
  'ref',
  'promo',
  'avoid',
  'habits',
  'meds',
  'labs',
  'health',
  'limitsNote',
  'level',
  'place',
  'cert',
  'sex',
  'born',
  'height',
  'weight',
  'job',
  'goalNote',
  'life',
  'privacy',
  'consent',
  'mailOk',
  'mailCheck',
  'note',
  'past',
  'gut',
  'preg',
  'smokeNote',
  'sleepH',
  'rel',
  'supp',
  'cohab',
  'pastDiets',
  'prefs',
  'water',
  'alcohol',
  'move',
  'steps',
  'eatOut',
  'cook',
  'famObese',
  'famComp',
  'important',
];
// obiettivi del paziente (elenco dell'anamnesi, usato anche dal PDF e dal foglio Excel)
export const GOALS = [
  ['dimagrimento', 'Dimagrimento'],
  ['massa', 'Aumento di massa muscolare'],
  ['ricomposizione', 'Ricomposizione corporea'],
  ['salute', 'Salute e benessere'],
  ['performance', 'Performance sportiva'],
  ['riabilitazione', 'Post-infortunio / riabilitazione'],
  ['patologia', 'Gestione di una patologia'],
  ['gravidanza', 'Gravidanza / post-partum'],
  ['altro', 'Altro'],
];
// visite a distanza: sempre tra gli studi che si possono scegliere (gli studi veri li scrive ognuno nel Profilo)
export const ONLINE = 'Online';
// come ci ha trovato il paziente (le altre risposte si scrivono a mano)
export const SOURCES = [
  ['google', 'Google'],
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['medico', 'Consigliato da un medico'],
  ['passaparola', 'Passaparola'],
  ['doctolib', 'Doctolib'],
  ['miodottore', 'MioDottore'],
  ['sito', 'Sito web'],
  ['palestra', 'Palestra o centro sportivo'],
];
const SOURCE_BY = Object.fromEntries(SOURCES.map(([k]) => [k, 1]));
const oneOf = (x, list) => (list.some(([k]) => k === x) ? x : '');
const scale10 = (x) => {
  const n = parseInt(x, 10);
  return n >= 1 && n <= 10 && String(n) === String(x).trim() ? String(n) : '';
};
const strArr = (a, allowed) =>
  Array.isArray(a) ? a.filter((x) => typeof x === 'string' && (!allowed || allowed[x])) : [];
const str = (x) => (typeof x === 'string' ? x : '');
const freeArr = (a) =>
  [
    ...new Set(
      (Array.isArray(a) ? a : [])
        .filter((x) => typeof x === 'string')
        .map((x) => x.trim().slice(0, 60))
        .filter(Boolean),
    ),
  ].slice(0, 12);
// accetta qualunque cosa (file vecchi o incompleti) e restituisce un'anamnesi valida
export function normAnam(a) {
  const e = emptyAnam();
  if (!a || typeof a !== 'object') return e;
  const lim = {};
  if (a.limits && typeof a.limits === 'object')
    for (const z of Object.keys(a.limits))
      if (ZONE_BY[z] && (a.limits[z] === 1 || a.limits[z] === 2)) lim[z] = a.limits[z];
  // «Senza lattosio» (dieta) e «Intolleranza al lattosio» (allergie e intolleranze) sono la stessa cosa: se ce n'è una, ci sono entrambe
  const diets0 = strArr(a.diets, DIET_BY);
  const all0 = strArr(a.allergies, ALLERGEN_BY);
  const lat = diets0.includes('lattosio') || all0.includes('lattosio');
  if (lat && !diets0.includes('lattosio')) diets0.push('lattosio');
  if (lat && !all0.includes('lattosio')) all0.push('lattosio');
  return {
    ...e,
    ...Object.fromEntries(TEXTS.map((k) => [k, str(a[k])])),
    meno: oneOf(a.meno, MENO),
    smoke: oneOf(a.smoke, SMOKE),
    sleep: oneOf(a.sleep, SLEEPS),
    stress: scale10(a.stress),
    motiv: scale10(a.motiv),
    day: Object.fromEntries(MEALS.map(([k]) => [k, str(a.day && a.day[k])])),
    en: normEnergy(a.en),
    updated: Number(a.updated) || 0,
    mktAt: Number(a.mktAt) || 0,
    diets: diets0,
    allergies: all0,
    choices: strArr(a.choices, CHOICE_BY),
    conds: strArr(a.conds, COND_BY),
    dietsX: freeArr(a.dietsX),
    allergiesX: freeArr(a.allergiesX),
    choicesX: freeArr(a.choicesX),
    condsX: freeArr(a.condsX),
    source: strArr(a.source, SOURCE_BY),
    sourceX: freeArr(a.sourceX),
    goals: strArr(a.goals),
    limits: lim,
    days: Math.max(0, Math.min(7, parseInt(a.days, 10) || 0)),
    parq: { date: str(a.parq && a.parq.date), result: str(a.parq && a.parq.result) },
  };
}
// c'è qualcosa di compilato? (per distinguere «da compilare» da «nessun vincolo»)
export const hasAnam = (a) => !!(a && typeof a === 'object' && Number(a.updated) > 0);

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
const normWord = (w) =>
  nz(w)
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// parole da evitare: «funghi, cipolla; pesce spada» → ['funghi','cipolla','pesce spada']
export const parseAvoid = (t) =>
  [
    ...new Set(
      String(t || '')
        .split(/[,;\n]+/)
        .map(normWord)
        .filter((w) => w.length >= 3),
    ),
  ].slice(0, 40);

export function constraintsOf(anam) {
  const a = normAnam(anam);
  const variants = [];
  const tags = [];
  const items = [];
  const watch = [];
  for (const id of a.diets) {
    variants.push(DIET_BY[id].variant);
    for (const w of DIET_BY[id].watch || []) watch.push(w);
    items.push({ kind: 'diet', id, label: DIET_BY[id].label });
  }
  for (const id of a.allergies) {
    const al = ALLERGEN_BY[id];
    if (al.variant) variants.push(al.variant);
    else tags.push(id);
    if (al.intolerance && a.diets.includes(id)) continue; // già indicata dalla dieta «Senza lattosio»
    items.push({ kind: 'allergy', id, label: al.intolerance ? al.label : 'Allergia: ' + al.label.toLowerCase() });
  }
  for (const id of a.choices) items.push({ kind: 'choice', id, label: CHOICE_BY[id].label });
  const words = parseAvoid(a.avoid);
  if (words.length) items.push({ kind: 'word', id: 'avoid', label: 'Evita: ' + words.join(', ') });
  const limits = { ...a.limits };
  for (const z of Object.keys(limits))
    items.push({
      kind: 'zone',
      id: z,
      level: limits[z],
      label: ZONE_BY[z].label + (limits[z] === LIMIT_NOW ? '' : ' (pregresso)'),
    });
  // le condizioni che toccano dieta o allenamento: restano segnalazioni, non regole
  const conds = a.conds.filter((c) =>
    ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza', 'dca', 'diabete', 'renale', 'epatica'].includes(c),
  );
  for (const c of a.conds) items.push({ kind: 'cond', id: c, label: COND_BY[c].label });
  for (const [k, list] of [
    ['diet', a.dietsX],
    ['allergy', a.allergiesX],
    ['choice', a.choicesX],
    ['cond', a.condsX],
  ])
    for (const t of list) items.push({ kind: k, id: 'x:' + t, label: t, other: true });
  const out = {
    variants: joinVariants(variants), // es. 'sl+sg' o null
    tags: [...new Set(tags)],
    choices: [...a.choices],
    words,
    watch: [...new Set(watch)],
    limits,
    conds,
    items,
    src: {
      diets: [...a.diets],
      allergies: [...a.allergies],
      choices: [...a.choices],
      conds: [...a.conds],
      avoid: a.avoid,
    }, // scelte che hanno dato questi vincoli (solo in memoria)
    // c'è qualcosa che cambia i piani alimentari / le schede?
    diet: !!(variants.length || tags.length || a.choices.length || words.length || watch.length),
    train: !!(
      Object.keys(limits).length ||
      a.conds.some((c) => ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza'].includes(c)) ||
      a.level === 'principiante'
    ),
    dca: a.conds.includes('dca'),
    days: a.days || 0, // giorni a settimana in cui può allenarsi
    place: a.place || '', // palestra · casa · outdoor · misto
    goals: [...a.goals],
    level: a.level || '', // principiante · intermedio · avanzato (serve a segnalare gli esercizi troppo avanzati)
    checked: hasAnam(anam),
  };
  // firme: servono a capire se i vincoli applicati a un piano sono ancora quelli dell'anamnesi (una per la dieta, una per l'allenamento)
  out.dsig = [
    out.variants || '',
    out.tags.join(','),
    out.choices.join(','),
    out.words.join(','),
    out.watch.join(','),
  ].join('|');
  out.tsig =
    Object.keys(limits)
      .sort()
      .map((z) => z + limits[z])
      .join(',') +
    '|' +
    out.conds.join(',') +
    '|' +
    (a.level === 'principiante' ? 'p' : '');
  return out;
}
// frase breve per banner e tooltip
export function describeDiet(c) {
  const parts = [];
  if (c.variants)
    parts.push(
      variantKeys(c.variants)
        .map((k) => (DIETS.find((d) => d.variant === k) || { label: k }).label)
        .join(' + '),
    );
  const own = (c.src && c.src.diets ? c.src.diets : [])
    .filter((id) => DIET_BY[id] && !DIET_BY[id].variant)
    .map((id) => DIET_BY[id].label);
  if (own.length) parts.push(own.join(' + '));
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
    const raw = kv.getItem(REG_KEY);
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
  [
    'latte',
    'hard',
    /\b(latte|yogurt|yoghurt|skyr|kefir|formagg\w*|grana|parmigian\w*|pecorino|provolone|scamorza|taleggio|brie|feta|burrata|mozzarell\w*|crescenza|stracchino|ricotta|philadelphia|quark|caciotta|robiola|gorgonzola|mascarpone|emmental|groviera|gruyere|camembert|tomino|burro|panna|gelat\w*|budin\w*|milk|milbona|danacol|caseina|whey|brioche\w*)\b/,
    /(latte|yogurt|bevanda|burro) (di|d') ?(soia|cocco|mandorl\w*|riso|avena|arachidi)|o vegetale/,
  ],
  ['latte', 'hard', /proteine in polvere (concentrate|isolate|idrolizzate)/],
  [
    'latte',
    'soft',
    /o vegetale|high protein|enervit|protein bar|zuppa proteica|biscotti|cioccolato|granola|muesli|pancake|maio|cornett\w*|croissant|panettone|crema spalmabile|w[uü]rstel|mortadella/,
  ],
  // glutine
  [
    'glutine',
    'hard',
    /\b(pane|pasta|farro|orzo|seitan|couscous|cous cous|semola|semolino|fette biscottate|grissini|crackers|taralli|piadina|crostini|pan grattato|panko|cornflakes|granola|muesli|weetabix|biscotti|brioche\w*|cornett\w*|croissant|panettone|pandoro|tortillas|wasa|friselle|pizza|ravioli|gnocchi|spatzle|noodles|frumento|segale|kamut|bulgur|bastoncini di pesce|impanat\w*)\b/,
    /senza glutine|di legumi|di soia|di riso|di ceci|di mais|di mandorle|di cocco/,
  ],
  ['glutine', 'hard', /salsa di soia/, /tamari|senza glutine/],
  ['glutine', 'hard', /farina( 00|,| integrale| di (grano|frumento|farro|orzo|segale))/],
  [
    'glutine',
    'soft',
    /avena|pane di soia|barretta|enervit|protein bar|pancake|zuppa proteica|surimi|w[uü]rstel|salsicc\w*/,
  ],
  // uova
  ['uova', 'hard', /\buov\w*|albume|tuorlo|maionese/],
  [
    'uova',
    'soft',
    /pasta fresca|ravioli|gnocchi|spatzle|brioche\w*|biscotti|pancake|maio|dessert proteico|muesli|granola|tortillas|piadina|cornett\w*|croissant|panettone|gelat\w*|budin\w*|surimi|bastoncini di pesce/,
  ],
  // pesce e frutti di mare
  [
    'pesce',
    'hard',
    /\bpesce\b|tonno|salmone|merluzzo|nasello|orata|branzino|acciug\w*|alici|sgombro|trota|sardin\w*|baccal\w*|stoccafisso|pesce spada|halibut|sogliola|platessa|persico|coregone|lavarello|surimi/,
  ],
  ['crostacei', 'hard', /gamber\w*|scampi|aragosta|astice|granchio|mazzancolle|crostace\w*/],
  ['crostacei', 'soft', /\bpesce (magro|medio|grasso|\(qualsiasi)|surimi/],
  ['molluschi', 'hard', /\bcozze|vongole|calamar\w*|polpo|seppi\w*|totan\w*|ostric\w*|molluschi|capesante/],
  ['molluschi', 'soft', /\bpesce (magro|medio|grasso|\(qualsiasi)/],
  // frutta a guscio e arachidi
  ['arachidi', 'hard', /arachid\w*/],
  ['arachidi', 'soft', /frutta secca|enervit|protein bar|barretta|muesli|granola/],
  ['guscio', 'hard', /mandorl\w*|nocciol\w*|\bnoci\b|\bnoce\b|pistacch\w*|anacard\w*|pecan|macadamia|frutta secca/],
  ['guscio', 'soft', /enervit|protein bar|barretta|muesli|granola|cioccolato|mortadella|panettone|gelat\w*/],
  // soia, sesamo, sedano, senape, lupini, solfiti
  ['soia', 'hard', /\bsoia\b|tofu|tempeh|edamame|\bmiso\b/],
  [
    'soia',
    'soft',
    /nuggets vegetali|burger vegetale|enervit|protein bar|barretta|dessert proteico|pancake|zuppa proteica|high protein/,
  ],
  ['sesamo', 'hard', /sesamo|tahina|tahini/],
  ['sesamo', 'soft', /hummus|crackers|grissini/],
  ['sedano', 'hard', /sedano/],
  ['senape', 'hard', /senape/],
  ['senape', 'soft', /\bmaio\b/],
  ['lupini', 'hard', /lupin\w*/],
  [
    'solfiti',
    'soft',
    /frutta disidratata|frutta essiccata|datteri secchi|succo di frutta|(albicocch\w*|prugn\w*|fich\w*) secch\w*|uvett\w*|aceto/,
  ],
  // per le scelte alimentari
  [
    'carne',
    'hard',
    /\bcarne\b|manzo|vitello|maiale|suino|pollo|tacchino|agnello|coniglio|cavallo|prosciutto|bresaola|affettat\w*|speck|salame|mortadella|wurstel|salsicc\w*|coppa|capocollo|pancetta|ragu|ravioli \(con carne\)|mopur/,
    /vegetal\w*|soia/,
  ],
  [
    'maiale',
    'hard',
    /maiale|suino|prosciutto|speck|salame|mortadella|wurstel|salsicc\w*|coppa|capocollo|pancetta|mopur/,
  ],
  ['maiale', 'soft', /\bcarne\b|ravioli|\baffettati\b|ragu/],
  ['miele', 'hard', /\bmiele\b/],
  // prodotti confezionati o preparati: gli ingredienti non si leggono dal nome
  [
    'etichetta',
    'soft',
    /enervit|protein bar|barretta|high protein|zuppa proteica|dessert proteico|pancake|burger vegetale|nuggets|maio|stefy|mopur|weetabix|muesli|granola|brioche\w*|biscotti|danacol|proteic\w*|gel energetico|bevanda isotonica|tortillas|wasa|friselle|crackers|taralli|piadina|pizza|ravioli|gnocchi|spatzle|noodles|panko|pan grattato|cornflakes|crostini|milk pro|milbona|cornett\w*|panettone|gelat\w*|sorbett\w*|budin\w*|crema spalmabile|patatine|popcorn|ketchup|maionese|margarina|senape|salsa di|ragu|surimi|bastoncini di pesce|w[uü]rstel|salsicc\w*|mortadella|salame|bevanda tipo cola|te freddo/,
  ],
];
// formaggi e latticini con pochissimo lattosio: la dieta «senza lattosio» non li esclude
const LOW_LACTOSE =
  /grana|parmigian|pecorino stagionat|provolone|scamorza|taleggio|brie|camembert|emmental|groviera|gruyere|gorgonzola|formaggio stagionato|burro\b|caciotta stagionat/;
const TAG_LABEL = {
  latte: 'latte',
  glutine: 'glutine',
  uova: 'uova',
  pesce: 'pesce',
  crostacei: 'crostacei',
  molluschi: 'molluschi',
  arachidi: 'arachidi',
  guscio: 'frutta a guscio',
  soia: 'soia',
  sesamo: 'sesamo',
  sedano: 'sedano',
  senape: 'senape',
  lupini: 'lupini',
  solfiti: 'solfiti',
  carne: 'carne',
  maiale: 'maiale',
  miele: 'miele',
};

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
const CHOICE_WHY = {
  vegetariano: 'è vegetariano',
  pescetariano: 'è pescetariano',
  vegano: 'è vegano',
  'no-maiale': 'non mangia maiale',
};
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
      else if (soft.has(t))
        add('soft', c + ':' + t, `può contenere ${TAG_LABEL[t] || t}: il paziente ${CHOICE_WHY[c]}`);
    }
  }
  // parole da evitare
  for (const w of avoid.words || []) {
    const stem = w.length >= 5 && /[aeio]$/.test(w) ? w.slice(0, -1) : w;
    if (new RegExp('\\b' + esc(stem)).test(nm)) add('hard', 'word:' + w, `da evitare: «${w}»`);
  }
  // intolleranze da valutare (istamina, nichel, fruttosio): solo «da valutare», la tolleranza è individuale
  for (const w of avoid.watch || []) {
    const stem = w.length >= 5 && /[aeio]$/.test(w) ? w.slice(0, -1) : w;
    if (new RegExp('\\b' + esc(stem)).test(nm))
      add('soft', 'watch:' + w, `di solito da valutare con questa intolleranza: «${w}»`);
  }
  // senza glutine / senza lattosio: oltre alle versioni dedicate, si controlla che non resti un alimento con glutine o latte
  const keys = variantKeys(variant);
  if (keys.includes('sg')) {
    if (unchanged(food, 'sg') && hard.has('glutine'))
      add('hard', 'sg', 'contiene glutine e non ha una versione senza glutine');
    else if (unchanged(food, 'sg') && soft.has('glutine'))
      add('soft', 'sg', 'può contenere glutine (avena, prodotti preparati): serve certificato senza glutine');
  }
  if (
    keys.includes('sl') &&
    unchanged(food, 'sl') &&
    hard.has('latte') &&
    !LOW_LACTOSE.test(nm) &&
    !(avoid.tags || []).includes('latte')
  )
    add('soft', 'sl', 'contiene lattosio e non ha una versione senza lattosio: verifica che sia senza lattosio');
  // prodotti confezionati: con un'allergia o una dieta vegana gli ingredienti vanno letti in etichetta
  if (soft.has('etichetta') && ((avoid.tags || []).length || (avoid.choices || []).includes('vegano')))
    add('soft', 'etichetta', "prodotto confezionato: controlla l'etichetta (ingredienti non verificabili dal nome)");
  return out;
}
export const worst = (list) => (list.some((c) => c.level === 'hard') ? 'hard' : list.length ? 'soft' : null);

// i vincoli salvati nel piano a partire da quelli dell'anamnesi
export const avoidOf = (c) => ({
  tags: [...c.tags],
  choices: [...c.choices],
  words: [...c.words],
  watch: [...(c.watch || [])],
});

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
export const ownVariant = (doc) =>
  joinVariants(variantKeys(doc.variant).filter((k) => !variantKeys(doc.anamVariants).includes(k)));
// Varianti richieste dall'anamnesi che il piano non ha
export const missingVariants = (doc, c) =>
  c ? variantKeys(c.variants).filter((k) => !hasVariant(doc.variant, k)) : [];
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
  [
    'spalla',
    'H',
    /military press|push press|shoulder press|arnold press|handstand|pike push|upright row|tirate al mento|\bdip\b/,
    'spinta sopra la testa o dip: la spalla lavora in posizioni di rischio',
  ],
  [
    'spalla',
    'M',
    /landmine press|alzate (laterali|frontali|a y)|croci|pullover|^panca |floor press|chest press|push up|pec deck|pectoral|svend|pull-?up|trazioni|lat machine presa larga|burpees|turkish/,
    'spinta o trazione che carica la spalla',
  ],
  [
    'gomito',
    'H',
    /estension\w* tricipiti|skull|^panca .*presa stretta|push up a presa stretta|\bdip\b|curl con bilanciere|curl su panca scott|curl polsi|wrist curl/,
    'flesso-estensione del gomito sotto carico',
  ],
  [
    'gomito',
    'M',
    /\bcurl\b|pushdown|kick back|pull-?up|trazioni|rematore|pulley|lat machine|push up|svend|floor press|^panca |row machine/,
    'il gomito lavora sotto carico',
    /leg curl|nordic/,
  ],
  [
    'polso',
    'H',
    /wrist curl|curl polsi|handstand|front squat|push up|burpees|ab wheel|\bdip\b/,
    'polso in appoggio o in estensione sotto carico',
  ],
  [
    'polso',
    'M',
    /plank|mountain climber|curl con bilanciere|^panca |kettlebell|turkish|battle rope|farmer/,
    'presa o appoggio che carica il polso',
  ],
  ['cervicale', 'H', /handstand/, 'carico sul collo in verticale'],
  [
    'cervicale',
    'M',
    /military press|push press|shoulder press|arnold press|scrollate|upright row|squat con bilanciere|good morning|crunch|toe touch|bicycle|elbow to knee/,
    'carico sul collo o trazione della testa',
  ],
  [
    'lombare',
    'H',
    /stacco (da terra|rumeno|a gambe tese|sumo|con trap bar)|rack pull|good morning|hyperextension|hip extension|kettlebell swing|russian twist|toe touch|ab wheel|alzate gambe in sospensione|^leg raise|rematore con bilanciere|rematore a presa inversa|rematore t-bar|squat con bilanciere|front squat|affondi con bilanciere|sit up/,
    'carico assiale o flessione/estensione della colonna sotto carico',
  ],
  [
    'lombare',
    'M',
    /squat (libero|con manubrio|sumo)|leg press|hack squat|affondi|step up|bulgari|military press in piedi|push press|rematore (a un braccio|su panca|con v bar|inverso)|crunch|reverse crunch|bicycle|elbow to knee|hollow|mountain climber|wood chop|pull through|rdl|hip thrust con bilanciere|turkish|farmer|sled|burpees|box jump|jump squat|salto alla corda|corsa|landmine/,
    'sollecita la zona lombare',
  ],
  [
    'anca',
    'H',
    /stacco sumo|squat sumo|affondi laterali|affondi bulgari|\bsquat\b|front squat|hack squat|belt squat|leg press/,
    "flessione profonda e carico sull'anca",
    /sissy/,
  ],
  [
    'anca',
    'M',
    /affondi|step up|abduzione|adduzione|hip thrust|glute bridge|box jump|jump squat|alzate gambe|leg raise|mountain climber|stacco/,
    "sollecita l'anca",
  ],
  [
    'ginocchio',
    'H',
    /leg extension|sissy|\bsquat\b|affondi|step up|bulgari|hack squat|belt squat|box jump|burpees|salto alla corda|corsa|jumping jack|sedia al muro/,
    'flessione del ginocchio sotto carico o impatto',
  ],
  [
    'ginocchio',
    'M',
    /leg press|nordic|leg curl|sled|assault bike|ciclismo|stepmill|mountain climber|kettlebell swing|bike|ellittica|tapis roulant inclinato|vogatore/,
    'sollecita il ginocchio',
  ],
  [
    'caviglia',
    'H',
    /salto alla corda|jump squat|box jump|burpees|jumping jack|corsa|mountain climber/,
    'impatto e rimbalzi',
  ],
  [
    'caviglia',
    'M',
    /calf|step up|affondi|bulgari|sled|stepmill|camminata (su|laterale)|assault bike|squat/,
    'carica la caviglia',
  ],
];
// condizioni: solo segnalazioni da valutare (mai «sconsigliato»)
const XC = [
  [
    'ipertensione',
    /burpees|box jump|jump squat|salto alla corda|assault bike|sled (push|pull)|battle rope|sedia al muro|hollow hold|plank|stacco da terra|squat con bilanciere|leg press|panca piana con bilanciere|thruster|wall ball|slam ball|affondi saltati|skater jump|skip alto|navette|shuttle run/,
    'sforzi intensi o apnea (Valsalva): valuta con il medico',
  ],
  [
    'osteoporosi',
    /russian twist|crunch|toe touch|elbow to knee|bicycle|good morning|stacco rumeno|hyperextension|wood chop|ab wheel|sit up|v-up|toes to bar|flessioni laterali|rotazioni al landmine|slam ball/,
    'flessione o torsione della colonna sotto carico',
  ],
  [
    'gravidanza',
    /burpees|box jump|jump squat|salto alla corda|jumping jack|crunch|ab wheel|leg raise|hollow|reverse crunch|russian twist|toe touch|bicycle|elbow to knee|panca piana|hyperextension|mountain climber|stacco da terra|squat con bilanciere|sit up|v-up|toes to bar|alzate gambe|thruster|wall ball|slam ball|affondi saltati|skater jump|skip alto|navette|shuttle run/,
    'impatti, pressione addominale o posizioni da evitare: valuta con il medico',
  ],
];
XC.push(['cardiopatia', XC[0][1], XC[0][2]]);

// Livello dell'esercizio (1 principiante · 2 intermedio · 3 avanzato, indicativo) e del paziente (dall'anamnesi)
export const LEVEL_NUM = { principiante: 1, intermedio: 2, avanzato: 3 };
// Un esercizio avanzato per un principiante si segnala come «da valutare» (mai «sconsigliato»): spesso basta una versione più accessibile.
export function levelFlag(ex, level) {
  const want = LEVEL_NUM[level];
  const lv = ex && Number(ex.lv);
  if (!want || !(lv >= 1 && lv <= 3) || lv - want < 2) return null;
  return {
    level: 'soft',
    zone: 'livello',
    why: `esercizio avanzato per un ${level}: valuta una versione più accessibile`,
  };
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
    if (r.load === 'H')
      out.push({ level: now ? 'hard' : 'soft', zone: z, why: `${label}${now ? '' : ' (pregresso)'}: ${r.why}` });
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
    return (e.p || [])[0] === p0
      ? 4
      : 2 + (e.cat === ex.cat ? 2 : 0) + (e.role && e.role === ex.role ? 1 : 0) + (e.uni === ex.uni ? 0.5 : 0);
  };
  return all
    .map((e) => [score(e), e])
    .filter(([s, e]) => s >= 0 && !exerciseFlags(e, limits, conds, level).length)
    .sort((a, b) => b[0] - a[0] || String(a[1].name).localeCompare(String(b[1].name), 'it'))
    .slice(0, n)
    .map(([, e]) => e);
}

// ============================================================== SCELTE FATTE NEL PIANO (oltre a quelle dell'anamnesi)
// Il professionista può accendere condizioni e intolleranze anche direttamente nel piano (doc.cond): si sommano a quelle dell'anamnesi.
// DATI SANITARI: restano nel piano del paziente (solo dispositivo); non entrano mai in un protocollo (snapshotOf le toglie).
export const emptyCond = () => ({ diets: [], allergies: [], choices: [], conds: [] });
export function normCond(x) {
  const c = emptyCond();
  if (!x || typeof x !== 'object') return c;
  return {
    diets: strArr(x.diets, DIET_BY),
    allergies: strArr(x.allergies, ALLERGEN_BY),
    choices: strArr(x.choices, CHOICE_BY),
    conds: strArr(x.conds, COND_BY),
  };
}
export const hasCond = (x) => {
  const c = normCond(x);
  return !!(c.diets.length || c.allergies.length || c.choices.length || c.conds.length);
};
const uniq = (a, b) => [...new Set([...(a || []), ...(b || [])])];
// vincoli complessivi: anamnesi del paziente (se c'è) + scelte del piano
export function effectiveCons(base, cond) {
  const c = normCond(cond);
  const src = (base && base.src) || { diets: [], allergies: [], choices: [], conds: [], avoid: '' };
  if (!hasCond(c)) return base || null;
  const eff = constraintsOf({
    ...emptyAnam(),
    updated: 1,
    diets: uniq(src.diets, c.diets),
    allergies: uniq(src.allergies, c.allergies),
    choices: uniq(src.choices, c.choices),
    conds: uniq(src.conds, c.conds),
    avoid: src.avoid || '',
    limits: (base && base.limits) || {},
    level: (base && base.level) || '',
  });
  eff.checked = !!(base && base.checked); // l'anamnesi resta «non compilata» finché non lo è davvero
  eff.fromPlan = true;
  return eff;
}
// scrive le scelte nel piano e allinea varianti ed esclusioni. Le varianti scelte a mano dal menu restano; si tolgono solo quelle
// che i vincoli precedenti avevano aggiunto e che i nuovi non richiedono più.
export function setDocCond(doc, cond, base) {
  const c = normCond(cond);
  const before = effectiveCons(base, doc.cond);
  const after = effectiveCons(base, c);
  const next = { ...doc };
  if (hasCond(c)) next.cond = c;
  else delete next.cond;
  const oldV = variantKeys(before && before.variants);
  const newV = variantKeys(after && after.variants);
  const have = variantKeys(doc.variant).filter((k) => !oldV.includes(k) || newV.includes(k));
  next.variant = joinVariants([...have, ...newV]);
  const added = newV.filter((k) => !variantKeys(doc.variant).includes(k) || variantKeys(doc.anamVariants).includes(k));
  const anamV = joinVariants([...variantKeys(doc.anamVariants).filter((k) => newV.includes(k)), ...added]);
  if (anamV) next.anamVariants = anamV;
  else delete next.anamVariants;
  if (after && after.diet) next.avoid = avoidOf(after);
  else delete next.avoid;
  if (after && (after.diet || hasCond(c))) next.anamSig = after.dsig;
  else if (!after || !after.diet) delete next.anamSig;
  return next;
}

// ============================================================== TESTI DEL PIANO: note, linee guida, tabelle
// Le parti scritte a mano (parte generale, note, tabelle, titoli dei pasti) possono contraddire le condizioni del paziente
// (es. «puoi mangiare la pizza» con la celiachia). Si controllano le frasi una per una e si segnala la parola che crea il problema.
// Sono segnalazioni di supporto: il professionista decide se la frase va cambiata. Una frase che dice già «senza glutine», «senza lattosio»,
// «limita…», «evita…» non si segnala.
const EXEMPT_GEN =
  /\b(non esagerare|limita\w*|riduci\w*|evita\w*|moderat\w*|poco|poca|pochi|senza sale|con moderazione)\b/;
const MEAT =
  'carne|carni|pollo|tacchino|manzo|vitello|maiale|agnello|coniglio|salumi|affettat\\w*|prosciutt\\w*|bresaola|salame|speck|pancetta|wurstel|salsicc\\w*|hamburger|bistecca|arrosto|fesa|petto di';
const FISH = 'pesce|tonno|salmone|merluzzo|orata|branzino|sgombro|acciughe|sardine|trota|baccal\\w*|platessa|nasello';
// [attivazione, livello, parole, eccezioni della frase, motivo]
const TR = [
  [
    'glutine',
    'hard',
    'pane|pasta|pizza|farina|biscott\\w*|fette biscottate|crackers?|grissin\\w*|couscous|seitan|orzo|farro|segale|semola|piadina|focaccia|gnocchi|muesli|corn ?flakes|panin\\w*|brioche|cornett\\w*|crostat\\w*|pangrattato|birra|kamut|bulgur|tramezzin\\w*|wrap|avena|frumento|grano',
    /senza glutine|gluten free|\bsg\b|solo (riso|mais)|riso|quinoa|saraceno|miglio|amaranto/,
    'contiene glutine: indica la versione senza glutine',
  ],
  [
    'glutine',
    'soft',
    'cereali|prodotti da forno|dolci|surgelat\\w*|in scatola|scatolame|conserv\\w*|preparat\\w*|insaccati|salse',
    /senza glutine|gluten free|\bsg\b|certificat\\w*/,
    "può contenere glutine: controlla l'etichetta o indica «senza glutine»",
  ],
  [
    'lattosio',
    'hard',
    'latte|yogurt|ricotta|mozzarella|panna|gelato|stracchino|mascarpone|philadelphia|formaggio fresco|formaggi freschi|besciamella|budino|cappuccino|latticini',
    /senza lattosio|delattosat\\w*|\bsl\b|lactose free|vegetal\\w*|di soia|di riso|di mandorla|di avena|di cocco|bevanda (di|a base)|plant/,
    'contiene lattosio: indica la versione senza lattosio',
  ],
  [
    'lattosio',
    'soft',
    'formaggi|formaggio|burro|parmigiano|grana',
    /senza lattosio|delattosat\\w*|\bsl\b|stagionat\\w*/,
    'i formaggi stagionati hanno pochissimo lattosio, i freschi molto: valuta caso per caso',
  ],
  [
    'latte',
    'hard',
    'latte|yogurt|ricotta|mozzarella|panna|gelato|formaggi\\w*|burro|latticini|besciamella|mascarpone|stracchino|parmigiano|grana|cappuccino',
    /senza latte|vegetal\\w*|di soia|di riso|di mandorla|di avena|di cocco/,
    'contiene proteine del latte: allergia al latte',
  ],
  ['uova', 'hard', 'uova|uovo|frittata|maionese|albume|tuorlo|omelette|carbonara', /senza uova/, 'contiene uova'],
  ['pesce', 'hard', FISH, /senza pesce/, 'è pesce'],
  ['crostacei', 'hard', 'gamberi?|scampi|granchio|aragosta|crostacei|mazzancolle', null, 'sono crostacei'],
  ['molluschi', 'hard', 'cozze|vongole|calamari|polpo|seppia|molluschi|ostriche|totani', null, 'sono molluschi'],
  ['arachidi', 'hard', 'arachid\\w*|burro di arachidi', null, 'contiene arachidi'],
  [
    'guscio',
    'hard',
    'mandorl\\w*|noci|noce|nocciol\\w*|pistacch\\w*|anacardi|frutta secca|frutta a guscio|pinoli|pecan',
    null,
    'è frutta a guscio',
  ],
  ['soia', 'hard', 'soia|tofu|edamame|tempeh', null, 'contiene soia'],
  ['sedano', 'hard', 'sedano', null, 'contiene sedano'],
  ['senape', 'hard', 'senape', null, 'contiene senape'],
  ['sesamo', 'hard', 'sesamo|tahin\\w*', null, 'contiene sesamo'],
  [
    'solfiti',
    'soft',
    "vino|aceto|frutta secca|conserv\\w*|sott'aceto",
    null,
    "può contenere solfiti: controlla l'etichetta",
  ],
  ['lupini', 'hard', 'lupini?', null, 'contiene lupini'],
  [
    'vegetariano',
    'hard',
    MEAT + '|' + FISH + '|crostacei|molluschi',
    /senza carne|vegetarian\\w*/,
    'il paziente è vegetariano',
  ],
  ['pescetariano', 'hard', MEAT, /senza carne|pescetarian\\w*|petto di (pesce)/, 'il paziente è pescetariano'],
  [
    'vegano',
    'hard',
    MEAT + '|' + FISH + '|latte|yogurt|formaggi\\w*|uova|uovo|miele|burro|ricotta|mozzarella|panna|latticini|gelato',
    /vegetal\\w*|di soia|di riso|di mandorla|di avena|vegan\\w*/,
    'il paziente è vegano',
  ],
  [
    'no-maiale',
    'hard',
    'maiale|prosciutt\\w*|speck|salame|pancetta|guanciale|salsicc\\w*|wurstel|mortadella|lardo|cotechino|salumi',
    null,
    'il paziente non mangia maiale',
  ],
  // condizioni e diete: promemoria, mai divieti
  [
    'ipertensione',
    'soft',
    "sale|salumi|insaccati|dadi|salse|in scatola|sott'olio|salamoia|snack salati",
    EXEMPT_GEN,
    'con ipertensione: valuta cosa dire sul sale',
  ],
  [
    'diabete',
    'soft',
    'zucchero|zuccheri|dolci|miele|succhi|bibite|marmellat\\w*|merendine|torte?|gelato|cioccolat\\w*',
    EXEMPT_GEN,
    'con diabete: valuta cosa dire su zuccheri e dolci',
  ],
  [
    'pcos',
    'soft',
    'zucchero|zuccheri|dolci|bibite|succhi|merendine|farine raffinate|pane bianco',
    EXEMPT_GEN,
    'con insulino-resistenza: valuta cosa dire su zuccheri e dolci',
  ],
  [
    'dislipidemia',
    'soft',
    'carne rossa|salumi|insaccati|burro|fritt\\w*|formaggi grassi|frattaglie|uova|dolci',
    EXEMPT_GEN,
    'con colesterolo/trigliceridi alti: valuta grassi saturi e zuccheri',
  ],
  [
    'gotta',
    'soft',
    'carne rossa|frattaglie|interiora|fegato|birra|alcol|crostacei|sardine|acciughe|bibite|zuccher\\w*',
    EXEMPT_GEN,
    'con acido urico alto: valuta carni, alcol e zuccheri',
  ],
  [
    'reflusso',
    'soft',
    'caff\\w*|cioccolat\\w*|menta|agrumi|fritt\\w*|alcol|vino|birra|bibite gassate|pomodor\\w*|cipolla|spezie',
    EXEMPT_GEN,
    'con reflusso: caffè, cioccolato, fritti, agrumi e alcol possono peggiorarlo',
  ],
  [
    'gastrite',
    'soft',
    'caff\\w*|alcol|vino|birra|peperoncino|piccante|agrumi|fritt\\w*|cioccolat\\w*|spezie',
    EXEMPT_GEN,
    'con gastrite: caffè, alcol, piccante e fritti possono dare fastidio',
  ],
  [
    'epatica',
    'soft',
    'alcol|vino|birra|superalcolici|fritt\\w*|zuccher\\w*',
    EXEMPT_GEN,
    'con malattia epatica: valuta alcol, fritti e zuccheri',
  ],
  [
    'renale',
    'soft',
    'sale|legumi|frutta secca|integral\\w*|proteine',
    EXEMPT_GEN,
    'con malattia renale: valuta sale, proteine, potassio e fosforo con lo specialista',
  ],
  [
    'anemia',
    'soft',
    'caff\\w*|tè|the|latte',
    /lontan\\w*|distanza/,
    "con carenza di ferro: caffè, tè e latte ai pasti riducono l'assorbimento",
  ],
  [
    'ibd',
    'soft',
    'integral\\w*|crusca|fibre|legumi|semi|frutta secca',
    EXEMPT_GEN,
    'con malattia infiammatoria intestinale: valuta le fibre nelle fasi attive',
  ],
  [
    'gravidanza',
    'soft',
    'alcol|vino|birra|crudo|crudi|sushi|tartare|carpaccio|fegato|uova crude|formaggi a latte crudo|salumi|pesce spada|tonno',
    /cott\\w*|pastorizzat\\w*/,
    'in gravidanza/allattamento: alcol, crudi e alcuni pesci vanno valutati',
  ],
  [
    'fodmap',
    'soft',
    'cipolla|aglio|legumi|mele|pere|miele|latte|grano|pane|pasta|cavolfiore|funghi',
    /senza|poco|piccol\\w* porzion\\w*|\bfm\b/,
    'con dieta FODMAP: questo alimento può essere ricco di FODMAP',
  ],
  [
    'istamina',
    'soft',
    'formaggi stagionati|salumi|tonno|pesce conservato|pomodor\\w*|spinaci|melanzane|vino|aceto|cioccolat\\w*|fermentat\\w*|crauti|birra',
    EXEMPT_GEN,
    "con intolleranza all'istamina: alimenti stagionati, fermentati e conservati vanno valutati",
  ],
  [
    'nichel',
    'soft',
    'pomodor\\w*|spinaci|legumi|cacao|cioccolat\\w*|frutta secca|integral\\w*|avena',
    EXEMPT_GEN,
    'con allergia al nichel: questi alimenti ne contengono di più',
  ],
  [
    'fruttosio',
    'soft',
    'miele|mele|pere|succhi|fichi|anguria|uva|sciroppo|marmellat\\w*',
    EXEMPT_GEN,
    'con malassorbimento del fruttosio: questi alimenti ne contengono molto',
  ],
];
const TR_RE = TR.map(([t, lv, w, ex, why]) => [t, lv, new RegExp('(^|[^a-z])(' + w + ')(?![a-z])', 'g'), ex, why]);

// identificatori attivi (varianti, allergie, scelte, condizioni, diete) a partire dai vincoli complessivi
export function activeTriggers(c) {
  const out = new Set();
  if (!c) return out;
  for (const k of variantKeys(c.variants)) {
    if (k === 'sg') out.add('glutine');
    if (k === 'sl') out.add('lattosio');
    if (k === 'rf') out.add('reflusso');
    if (k === 'fm') out.add('fodmap');
  }
  for (const t of c.tags || []) out.add(t);
  for (const t of c.choices || []) out.add(t);
  for (const t of c.conds || []) out.add(t);
  const src = c.src || {};
  for (const d of src.diets || []) out.add(d === 'celiachia' ? 'glutine' : d);
  for (const a of src.allergies || []) if (a === 'glutine') out.add('glutine');
  return out;
}

// testi di un blocco (senza i sotto-blocchi): [{where, text}]
function textsOfBlock(b) {
  const out = [];
  if (!b) return out;
  if (b.type === 'text') {
    if (b.kind === 'ul') for (const it of b.items || []) out.push(it);
    else out.push(b.text || '');
  } else if (b.type === 'table') {
    for (const r of b.rows || []) for (const cell of r) out.push(cell || '');
  }
  return out.filter((t) => String(t).trim());
}
function walk(blocks, area, fn) {
  for (const b of blocks || []) {
    fn(b, area);
    if (b.children) walk(b.children, area, fn);
    if (b.options) for (const o of b.options) walk(o.children, area, fn);
  }
}

// Problemi nei testi del piano: [{blockId, area:'general'|'notes'|'plan', level, word, why, trigger, sentence}]
export function textFindings(doc, c) {
  const act = activeTriggers(c);
  if (!doc || !act.size) return [];
  const out = [];
  const seen = new Set();
  const visit = (b, area) => {
    for (const text of textsOfBlock(b)) {
      for (const raw of String(text).split(/[\n.;]+/)) {
        const sentence = raw.trim();
        if (!sentence) continue;
        const n = nz(sentence);
        for (const [t, lv, re, ex, why] of TR_RE) {
          if (!act.has(t)) continue;
          if (ex && ex.test(n)) continue;
          for (const m of n.matchAll(re)) {
            const key = b.id + '|' + t + '|' + m[2] + '|' + sentence;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ blockId: b.id, area, level: lv, word: m[2], why, trigger: t, sentence });
          }
        }
      }
    }
  };
  walk(doc.general, 'general', visit);
  if (doc.notes && doc.notes.show !== false) walk(doc.notes.blocks, 'notes', visit);
  walk(doc.plan, 'plan', (b, area) => {
    if (b.type === 'text' || b.type === 'table') visit(b, area);
  });
  // dentro lo stesso blocco, un livello «hard» assorbe un «soft» sulla stessa frase e parola
  return out.filter(
    (f) =>
      !(
        f.level === 'soft' &&
        out.some(
          (g) =>
            g !== f && g.level === 'hard' && g.blockId === f.blockId && g.sentence === f.sentence && g.word === f.word,
        )
      ),
  );
}
export const findingsByBlock = (list) => {
  const m = new Map();
  for (const f of list) m.set(f.blockId, [...(m.get(f.blockId) || []), f]);
  return m;
};
