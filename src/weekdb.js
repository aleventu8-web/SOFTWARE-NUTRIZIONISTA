// Database degli alimenti del piano settimanale: alimenti SINGOLI (pasta, riso, merluzzo, petto di pollo…) raccolti per gruppo di scambio.
// Il gruppo decide due cose: da quali righe del protocollo l'alimento può uscire (e quindi con quale grammatura) e in quale elenco compare quando lo scegli a mano.
// La frequenza decide quanto spesso lo usa la generazione automatica; «Mai» = non esce da solo ma resta scegliibile a mano.
// Funzioni pure: nessuna dipendenza dal browser (usate dall'app e dai test in Node).
import { uid } from './engine.js';

export const FQ = [
  { k: 0, label: 'Mai in automatico', short: 'Mai', w: 0 },
  { k: 1, label: 'Raro', short: 'Raro', w: 0.4 },
  { k: 2, label: 'Normale', short: 'Normale', w: 1 },
  { k: 3, label: 'Spesso', short: 'Spesso', w: 2.2 },
];
export const fqWeight = (k) => {
  const f = FQ.find((x) => x.k === k);
  return f ? f.w : 1;
};

export const FAMS = [
  { k: 'cho', label: 'Carboidrati' },
  { k: 'colaz', label: 'Colazione e spuntini' },
  { k: 'pesce', label: 'Pesce' },
  { k: 'carne', label: 'Carne' },
  { k: 'prot', label: 'Latticini, salumi e legumi' },
];

// rows: id degli alimenti "generici" del protocollo (le righe tipo «Riso, pasta, cous cous, farro, orzo, quinoa») che questo gruppo sostituisce con alimenti specifici
// lenient: se un alimento non è ammesso dalla variante si tiene il nome e si usano le calorie del gruppo (pesce e carne)
export const GROUPS = [
  {
    k: 'cereali',
    fam: 'cho',
    label: 'Pasta, riso e cereali',
    rows: ['f-riso-pasta-cous-cous-farro-orzo-quinoa'],
    note: 'Stessa grammatura della riga «Riso, pasta, cous cous, farro, orzo, quinoa» del protocollo.',
  },
  {
    k: 'minestra',
    fam: 'cho',
    label: 'Pastina e riso per minestra',
    rows: ['f-riso-pasta-cous-cous-farro-orzo-quinoa-per'],
    note: 'Per le righe «per pastina o minestra» del protocollo.',
  },
  {
    k: 'pane',
    fam: 'cho',
    label: 'Pane',
    rows: ['f-pane-meglio-se-integrale'],
    note: 'Stessa grammatura della riga «Pane» del protocollo.',
  },
  {
    k: 'patate',
    fam: 'cho',
    label: 'Patate e simili',
    rows: ['f-patate-possibilmente-con-la-buccia-peso-a-'],
    note: 'Stessa grammatura della riga «Patate»: va bene anche per polenta o altri alimenti con calorie simili alle patate.',
  },
  {
    k: 'gnocchi',
    fam: 'cho',
    label: 'Gnocchi',
    rows: ['f-gnocchi'],
    note: 'Stessa grammatura della riga «Gnocchi» del protocollo.',
  },
  {
    k: 'snack',
    fam: 'cho',
    label: 'Gallette, fette biscottate e crackers (pranzo e cena)',
    rows: ['f-gallette-crackers-grissini-fette-biscottat'],
    note: 'Stessa grammatura della riga «Gallette/crackers/grissini/fette biscottate». «Mai» = non escono da soli, ma puoi sceglierli a mano.',
  },
  {
    k: 'fiocchi',
    fam: 'colaz',
    label: 'Fiocchi e cereali da colazione',
    rows: ['f-fiocchi-d-avena-o-altri-cereali-con-10-di-'],
  },
  { k: 'soffiati', fam: 'colaz', label: 'Cornflakes e riso soffiato', rows: ['f-cornflakes-o-riso-soffiato'] },
  {
    k: 'gallette',
    fam: 'colaz',
    label: 'Gallette e fette biscottate (colazione)',
    rows: ['f-gallette-o-fette-biscottate'],
  },
  {
    k: 'frutta',
    fam: 'colaz',
    label: 'Frutta',
    rows: ['f-frutta'],
    note: 'Con una sola voce («Frutta di stagione») la frutta resta generica; aggiungi frutti specifici per farli ruotare nella settimana.',
  },
  { k: 'secca', fam: 'colaz', label: 'Frutta secca', rows: ['f-frutta-secca'] },
  {
    k: 'creme',
    fam: 'colaz',
    label: 'Frutta secca o creme 100%',
    rows: ['f-frutta-secca-o-crema-di-frutta-secca-100-e'],
  },
  {
    k: 'pesce-m',
    fam: 'pesce',
    label: 'Pesce magro',
    rows: ['f-pesce-magro-vedi-tabella'],
    lenient: true,
    note: 'Grammatura della riga «Pesce magro». Se il protocollo ha una tabella che classifica diversamente un pesce, vale quella del protocollo.',
  },
  {
    k: 'pesce-d',
    fam: 'pesce',
    label: 'Pesce medio',
    rows: ['f-pesce-medio-vedi-tabella'],
    lenient: true,
    note: 'Grammatura della riga «Pesce medio».',
  },
  {
    k: 'pesce-g',
    fam: 'pesce',
    label: 'Pesce grasso (omega-3)',
    rows: ['f-pesce-grasso-vedi-tabella'],
    lenient: true,
    note: 'Grammatura della riga «Pesce grasso».',
  },
  {
    k: 'carne-m',
    fam: 'carne',
    label: 'Carne magra',
    rows: ['f-carne-magra-vedi-tabella'],
    lenient: true,
    note: 'Grammatura della riga «Carne magra». Se il protocollo ha una tabella che classifica diversamente un taglio, vale quella del protocollo.',
  },
  {
    k: 'carne-d',
    fam: 'carne',
    label: 'Carne media (da limitare)',
    rows: ['f-carne-media-da-limitare'],
    lenient: true,
    note: 'Grammatura della riga «Carne media».',
  },
  {
    k: 'carne-g',
    fam: 'carne',
    label: 'Carne grassa (da limitare)',
    rows: ['f-carne-grassa-da-limitare'],
    lenient: true,
    note: 'Grammatura della riga «Carne grassa».',
  },
  {
    k: 'freschi',
    fam: 'prot',
    label: 'Formaggi freschi',
    rows: ['f-formaggio-fresco-fiocchi-di-latte-ricotta-'],
    note: 'Grammatura della riga «Formaggio fresco» del protocollo.',
  },
  { k: 'stagionati', fam: 'prot', label: 'Formaggi stagionati', rows: ['f-formaggio-stagionato'] },
  {
    k: 'affettati',
    fam: 'prot',
    label: 'Affettati',
    rows: ['f-affettati-es-prosciutto-cotto'],
    note: 'Grammatura della riga «Affettati»: il prosciutto crudo ha più calorie del cotto, per questo è «Raro».',
  },
  { k: 'bresaola', fam: 'prot', label: 'Bresaola o fesa di tacchino', rows: ['f-bresaola-o-fesa-di-tacchino'] },
  {
    k: 'legumi',
    fam: 'prot',
    label: 'Legumi',
    rows: ['f-legumi-cotti-ceci-fagioli-lenticchie-pisel'],
    note: 'Grammatura della riga «Legumi cotti» del protocollo.',
  },
];
export const groupOf = (k) => GROUPS.find((g) => g.k === k) || null;

// righe generiche → gruppi (le righe «qualsiasi tipo/taglio» comprendono più classi)
const ROW_EXTRA = {
  'f-pesce-qualsiasi-tipo': ['pesce-m', 'pesce-d', 'pesce-g'],
  'f-carne-qualsiasi-taglio': ['carne-m', 'carne-d'],
};
export function groupsOfRow(foodId) {
  if (ROW_EXTRA[foodId]) return ROW_EXTRA[foodId];
  return GROUPS.filter((g) => g.rows.includes(foodId)).map((g) => g.k);
}

// ------------------------------------------------------------------ contenuto predefinito
// I(gruppo, nome, frequenza, alimento del database per le calorie (o null = calorie del gruppo), porzione di riferimento in g, filtro varianti)
const slug = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
const GF = { only: ['sg', 'fm'] },
  NOGLU = { not: ['sg', 'fm'] };
const I = (g, n, fq, f, p, extra = {}) => ({ id: `w-${g}-${slug(n)}`, g, n, f: f || null, fq, p: p || null, ...extra });
const DEFAULTS = [
  I('cereali', 'Pasta', 3, 'f-pasta-di-semola-peso-a-crudo', 80),
  I('cereali', 'Pasta integrale', 2, 'f-riso-o-pasta-integrali', 80),
  I('cereali', 'Riso', 3, 'f-riso', 80),
  I('cereali', 'Riso integrale', 1, 'f-riso-o-pasta-integrali', 80),
  I('cereali', 'Farro', 1, 'f-farro-peso-a-crudo', 80),
  I('cereali', 'Orzo', 1, 'f-orzo-perlato-peso-a-crudo', 80),
  I('cereali', 'Quinoa', 1, 'f-quinoa', 80),
  I('cereali', 'Cous cous', 1, 'f-couscous', 80),
  I('cereali', 'Pasta senza glutine', 3, 'f-pasta-senza-glutine-peso-a-crudo', 80, GF),
  I('cereali', 'Miglio', 2, 'f-miglio-peso-a-crudo', 80, GF),
  I('cereali', 'Grano saraceno', 1, 'f-grano-saraceno-peso-a-crudo', 80, GF),
  I('minestra', 'Pastina (per minestra)', 3, 'f-pasta-di-semola-peso-a-crudo', 30),
  I('minestra', 'Riso (per minestra)', 2, 'f-riso', 30),
  I('minestra', 'Pasta senza glutine (per minestra)', 3, 'f-pasta-senza-glutine-peso-a-crudo', 30, GF),
  I('pane', 'Pane integrale', 3, 'f-pane-meglio-se-integrale', 50),
  I('patate', 'Patate', 2, 'f-patate-possibilmente-con-la-buccia-peso-a-', 200),
  I('patate', 'Patate dolci', 1, 'f-patate-dolci-peso-a-crudo', 200),
  I('gnocchi', 'Gnocchi', 2, 'f-gnocchi', 150),
  I('snack', 'Gallette di riso', 0, null, 30),
  I('snack', 'Fette biscottate', 0, 'f-fette-biscottate', 30),
  I('snack', 'Crackers', 0, 'f-crackers', 30),
  I('snack', 'Grissini', 0, null, 30, NOGLU),
  I('fiocchi', "Fiocchi d'avena", 3, 'f-fiocchi-d-avena', 30),
  I('fiocchi', 'Cornflakes', 2, 'f-cornflakes-o-riso-soffiato', 30),
  I('soffiati', 'Cornflakes', 2, 'f-cornflakes-o-riso-soffiato', 30),
  I('soffiati', 'Riso soffiato', 2, 'f-riso-soffiato', 30),
  I('gallette', 'Gallette di riso', 2, null, 20),
  I('gallette', 'Fette biscottate', 2, 'f-fette-biscottate', 20),
  I('frutta', 'Frutta di stagione', 3, null, 150, { not: ['fm', 'rf'] }),
  I('frutta', 'Kiwi', 2, null, 150, { only: ['fm'] }),
  I('frutta', 'Fragole', 2, null, 150, { only: ['fm'] }),
  I('frutta', 'Ananas', 2, null, 150, { only: ['fm'] }),
  I('frutta', 'Arancia', 2, null, 150, { only: ['fm'] }),
  I('frutta', 'Mandarini', 2, null, 150, { only: ['fm'] }),
  I('frutta', 'Pera', 2, null, 150, { only: ['rf'] }),
  I('frutta', 'Mela cotta', 2, null, 150, { only: ['rf'] }),
  I('secca', 'Mandorle', 2, 'f-mandorle', 30),
  I('secca', 'Noci', 2, 'f-noci', 30),
  I('secca', 'Nocciole', 2, 'f-nocciole', 30),
  I('creme', 'Mandorle', 2, 'f-mandorle', 30),
  I('creme', 'Noci', 2, 'f-noci', 30),
  I('creme', 'Nocciole', 2, 'f-nocciole', 30),
  I('creme', 'Pistacchi', 1, 'f-pistacchi', 30),
  I('creme', 'Burro di arachidi', 2, 'f-burro-di-arachidi', 30),
  I('pesce-m', 'Merluzzo', 2, 'f-merluzzo-nasello', 150),
  I('pesce-m', 'Nasello', 2, 'f-merluzzo-nasello', 150),
  I('pesce-m', 'Spigola', 2, 'f-orata-o-branzino', 150),
  I('pesce-m', 'Sogliola', 2, null, 150),
  I('pesce-m', 'Platessa', 2, null, 150),
  I('pesce-m', 'Rana pescatrice', 2, null, 150),
  I('pesce-m', 'Tonno al naturale', 2, 'f-tonno-al-naturale', 80),
  I('pesce-m', 'Seppia', 1, null, 150),
  I('pesce-m', 'Polpo', 1, null, 150),
  I('pesce-m', 'Calamaro', 1, null, 150),
  I('pesce-m', 'Gamberetti', 1, 'f-gamberi-sgusciati', 150),
  I('pesce-d', 'Orata', 2, 'f-orata-o-branzino', 150),
  I('pesce-d', 'Triglia', 2, null, 150),
  I('pesce-d', 'Dentice', 2, null, 150),
  I('pesce-d', 'Sarago', 2, null, 150),
  I('pesce-d', 'Trota', 2, null, 150),
  I('pesce-d', 'Cozze', 1, null, 150),
  I('pesce-d', 'Vongole', 1, null, 150),
  I('pesce-g', 'Salmone', 2, 'f-salmone-fresco', 150),
  I('pesce-g', 'Sardine', 2, null, 150),
  I('pesce-g', 'Sgombro', 2, null, 150),
  I('pesce-g', 'Alici', 2, null, 150),
  I('pesce-g', 'Aringa', 1, null, 150),
  I('carne-m', 'Petto di pollo', 3, 'f-petto-di-pollo-crudo', 100),
  I('carne-m', 'Petto di tacchino', 3, 'f-petto-di-tacchino-crudo', 100),
  I('carne-m', 'Fesa di manzo', 1, 'f-manzo-magro-crudo', 100),
  I('carne-m', 'Filetto di manzo', 1, 'f-manzo-magro-crudo', 100),
  I('carne-m', 'Girello di manzo', 1, 'f-manzo-magro-crudo', 100),
  I('carne-m', 'Sottofesa di manzo', 1, 'f-manzo-magro-crudo', 100),
  I('carne-m', 'Noce di manzo', 1, 'f-manzo-magro-crudo', 100),
  I('carne-m', 'Lonza di maiale', 1, null, 100),
  I('carne-m', 'Filetto di maiale', 1, null, 100),
  I('carne-m', 'Fesa di vitello', 1, null, 100),
  I('carne-m', 'Girello di vitello', 1, null, 100),
  I('carne-m', 'Cosciotti di coniglio', 1, null, 100),
  I('carne-m', 'Sella di coniglio', 1, null, 100),
  I('carne-m', 'Filetto di agnello', 1, null, 100),
  I('carne-m', 'Cosciotto di agnello', 1, null, 100),
  I('carne-d', 'Cosce di pollo', 2, null, 100),
  I('carne-d', 'Cosce di tacchino', 2, null, 100),
  I('carne-d', 'Controfiletto di manzo', 1, null, 100),
  I('carne-d', 'Scamone di manzo', 1, null, 100),
  I('carne-d', 'Spalla di manzo', 1, null, 100),
  I('carne-d', 'Coscia di maiale', 1, null, 100),
  I('carne-d', 'Carré di maiale', 1, null, 100),
  I('carne-d', 'Carré di agnello', 1, null, 100),
  I('carne-d', 'Lombata di vitello', 1, null, 100),
  I('carne-d', 'Scamone di vitello', 1, null, 100),
  I('carne-g', 'Costata di manzo', 1, null, 100),
  I('carne-g', 'Biancostato di manzo', 1, null, 100),
  I('carne-g', 'Spalla di maiale', 1, null, 100),
  I('carne-g', 'Ali di pollo', 1, null, 100),
  I('carne-g', 'Petto di vitello', 1, null, 100),
  I('freschi', 'Fiocchi di latte', 2, 'f-fiocchi-di-latte', 100),
  I('freschi', 'Ricotta light', 2, 'f-ricotta-light', 100),
  I('freschi', 'Mozzarella', 2, 'f-mozzarella', 100),
  I('freschi', 'Stracchino', 2, 'f-crescenza-stracchino', 100),
  I('freschi', 'Quark', 2, 'f-quark-fiocchi-di-latte', 100),
  I('stagionati', 'Grana Padano', 2, 'f-grana-padano-o-parmigiano', 50),
  I('stagionati', 'Parmigiano Reggiano', 2, 'f-grana-padano-o-parmigiano', 50),
  I('stagionati', 'Pecorino', 1, null, 50),
  I('affettati', 'Prosciutto cotto', 2, 'f-affettati-es-prosciutto-cotto', 50),
  I('affettati', 'Prosciutto crudo', 1, 'f-prosciutto-crudo', 50),
  I('affettati', 'Bresaola', 2, 'f-bresaola', 50),
  I('affettati', 'Fesa di tacchino', 2, 'f-fesa-di-tacchino-affettata', 50),
  I('bresaola', 'Bresaola', 2, 'f-bresaola', 50),
  I('bresaola', 'Fesa di tacchino', 2, 'f-fesa-di-tacchino-affettata', 50),
  I('legumi', 'Ceci cotti', 2, 'f-ceci-cotti', 150),
  I('legumi', 'Fagioli cotti', 2, 'f-fagioli-cotti', 150),
  I('legumi', 'Lenticchie cotte', 2, 'f-lenticchie-cotte', 150),
  I('legumi', 'Piselli', 2, null, 150),
];
// copia nuova a ogni chiamata (l'app la modifica)
export function defaultWdb() {
  return {
    v: 1,
    items: DEFAULTS.map((x) => ({
      ...x,
      only: x.only ? [...x.only] : undefined,
      not: x.not ? [...x.not] : undefined,
    })).map((x) => {
      for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k];
      return x;
    }),
  };
}
export const wdbIsDefault = (w) => !!w && JSON.stringify(w.items) === JSON.stringify(defaultWdb().items);

// controlla un database letto dalla memoria del browser o da un file: restituisce quello ripulito, o null se non è un database valido
export function sanitizeWdb(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.items)) return null;
  const seen = new Set();
  const items = [];
  for (const it of x.items) {
    if (!it || typeof it !== 'object' || !groupOf(it.g)) continue;
    const n = String(it.n == null ? '' : it.n).trim();
    if (!n) continue;
    let id = typeof it.id === 'string' && it.id ? it.id : uid('wi');
    while (seen.has(id)) id = uid('wi');
    seen.add(id);
    const fq = FQ.some((f) => f.k === it.fq) ? it.fq : 2;
    const o = {
      id,
      g: it.g,
      n,
      f: typeof it.f === 'string' && it.f ? it.f : null,
      fq,
      p: isFinite(+it.p) && +it.p > 0 ? Math.round(+it.p * 10) / 10 : null,
    };
    if (Array.isArray(it.only) && it.only.length) o.only = it.only.filter((v) => typeof v === 'string');
    if (Array.isArray(it.not) && it.not.length) o.not = it.not.filter((v) => typeof v === 'string');
    items.push(o);
  }
  return { v: 1, items };
}
export const newItem = (g, n = '') => ({ id: uid('wi'), g, n, f: null, fq: 2, p: null });
export const itemsOfGroup = (wdb, k) => (wdb ? wdb.items : []).filter((x) => x.g === k);

// ------------------------------------------------------------------ classi di pesce e carne secondo la tabella del protocollo
// Il protocollo può avere una tabella «vedi tabella» (animale → tagli magri/medi/grassi) che classifica un alimento diversamente dal database: in quel caso vale il protocollo.
const nz = (s) =>
  String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\bin scatola\b\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const ANIMAL = /^(.+?) di (manzo|maiale|agnello|vitello|pollo|tacchino|coniglio)$/;
export function effGroup(item, table) {
  const g = item.g;
  if (!table || !(g.startsWith('pesce-') || g.startsWith('carne-'))) return g;
  const s = nz(item.n);
  if (g.startsWith('pesce-')) {
    for (const cls of ['m', 'd', 'g'])
      for (const k of ['pesci', 'molluschi'])
        if (((table[k] || {})[cls] || []).some((x) => nz(x) === s)) return 'pesce-' + cls;
    return g;
  }
  const m = ANIMAL.exec(s);
  const t = m && table[m[2]];
  if (t) for (const cls of ['m', 'd', 'g']) if ((t[cls] || []).some((x) => nz(x) === m[1])) return 'carne-' + cls;
  return g;
}
