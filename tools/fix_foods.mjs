// Revisione tabella alimenti (21/11/2026): correzioni valori, unità, doppioni, fibra, nuove voci. kcal = 4P+4C+9G.
import { FOODS, PROTOCOLS } from '../src/data.js';
import fs from 'node:fs';
const by = new Map(FOODS.map((f) => [f.id, f]));
const r1 = (x) => Math.round(x * 10) / 10;
const kc = (p) => r1(4 * p.pro + 4 * p.cho + 9 * p.fat);
const log = [];
function set(id, v, units) {
  const f = by.get(id);
  if (!f) throw new Error('manca ' + id);
  Object.assign(f.per100, v);
  f.per100.kcal = kc(f.per100);
  if (units)
    for (const [n, g] of Object.entries(units)) {
      const u = f.units.find((x) => x.name === n);
      if (!u) throw new Error('unità ' + n);
      u.grams = g;
    }
  log.push(`${f.name}: P${f.per100.pro} G${f.per100.fat} C${f.per100.cho} F${f.per100.fib} → ${f.per100.kcal} kcal`);
}
// 1) valori sbagliati
set('f-hummus-di-legumi', { pro: 7, fat: 17, cho: 11, fib: 5 });
set('f-tonno-sott-olio-sgocciolato', { pro: 25, fat: 10 });
set('f-edamame-peso-a-cotto', { pro: 11, fat: 5, cho: 9, fib: 5 });
set('f-cioccolato-fondente-75', { pro: 11, fat: 48, cho: 20, fib: 12 });
set('f-zucchero', { cho: 100 });
set('f-panko', { pro: 11, fat: 2, cho: 73, fib: 2.5 });
set('f-frutta-disidratata-fichi-secchi-albicocche', { pro: 3, fat: 1, cho: 62 });
set('f-riso-o-pasta-integrali', { pro: 13, fat: 2.5, cho: 65 });
// 2) albume + uova (miscela uovo intero 50 g/uovo + albume), pesi unitari, tortillas
set('f-albume-2-uova', { pro: 11.6, fat: 4.6, cho: 0 });
set('f-albume-1-uovo', { pro: 11.2, fat: 2.3, cho: 0 });
set('f-banana', {}, { banana: 120 });
set('f-uova', {}, { uovo: 50 });
set('f-uova-e-10g-di-parmigiano', {}, { uovo: 55 });
set('f-tortillas', { pro: 8.5, fat: 7.5, cho: 50, fib: 3.5 });
// 3) fibra mancante (valori medi di etichetta/CREA)
const FIB = {
  'f-enervit-protein-bar-50': 3,
  'f-enervit-protein-bar-26': 5,
  'f-danacol-alla-frutta': 0,
  'f-wasa': 15,
  'f-friselle': 5,
  'f-philadelphia-proteica': 0,
  'f-high-protein-drink-milbona-35g-pro': 0,
  'f-yogurt-proteico-milbona-200g': 0,
  'f-quark-proteico-alla-frutta-lidl': 0,
  'f-cacao-degrassato': 30,
  'f-brioches-da-250kcal': 2,
  'f-farina-di-mandorle': 11,
  'f-maio-stefy': 0,
  'f-stracchino-proteico': 0,
  'f-weetabix': 10,
  'f-muesli': 7,
  'f-drink-high-protein-35g-350g': 0,
  'f-castagne': 8,
};
for (const [id, v] of Object.entries(FIB)) {
  by.get(id).per100.fib = v;
}
log.push('fibra compilata su ' + Object.keys(FIB).length + ' voci');
// 4) doppioni identici e non usati: rimossi (i riferimenti, se ce ne fossero, passano alla voce tenuta)
const MERGE = {
  'f-latte-parzialmente-scremato-o-vegetale': 'f-latte-parzialmente-scremato',
  'f-latte-di-soia-arricchito-con-calcio': 'f-latte-di-soia-non-zuccherato',
  'f-patate-peso-a-crudo': 'f-patate-possibilmente-con-la-buccia-peso-a-',
  'f-legumi-cotti-aggiungi-meta-porzione-di-un-': 'f-legumi-cotti-ceci-fagioli-lenticchie-pisel',
  'f-pan-grattato-farina': 'f-pan-grattato',
  'f-ricotta-highpro': 'f-ricotta-proteica',
};
let pj = JSON.stringify(PROTOCOLS);
for (const [d, k] of Object.entries(MERGE)) {
  const n = pj.split(`"${d}"`).length - 1;
  pj = pj.split(`"${d}"`).join(`"${k}"`);
  log.push(`doppione ${by.get(d).name} → ${by.get(k).name} (${n} riferimenti)`);
}
const prot = JSON.parse(pj);
let foods = FOODS.filter((f) => !MERGE[f.id]);
// 5) nuove voci
const BEV = [
  { name: 'bicchiere', plural: 'bicchieri', grams: 200 },
  { name: 'tazza', plural: 'tazze', grams: 200 },
];
const slug = (s) =>
  'f-' +
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 44);
const NEW = [
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Patate dolci (peso a crudo)', 1.6, 0.1, 17, 3, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Pasta di semola (peso a crudo)', 10.9, 1.4, 79, 3, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Farro (peso a crudo)', 15, 2.5, 64, 7, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Orzo perlato (peso a crudo)', 10, 1.2, 73, 9, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Miglio (peso a crudo)', 11, 4, 69, 3.5, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Grano saraceno (peso a crudo)', 13, 3.4, 62, 10, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Tapioca (peso a crudo)', 0.2, 0, 86, 1, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Pasta senza glutine (peso a crudo)', 7.5, 1.5, 78, 3, 0],
  ['Cereali, pane e derivati (fonti di carboidrati)', 'Pane senza glutine', 3, 5, 45, 3.5, 0],
  ['Latte e bevande vegetali', 'Bevanda di avena', 0.5, 1.5, 7, 0.8, 0, BEV],
  ['Latte e bevande vegetali', 'Bevanda di riso', 0.1, 1, 9.5, 0.2, 0, BEV],
  ['Carne e affettati', 'Prosciutto crudo', 25.9, 18.4, 0, 0, 90],
  ['Carne e affettati', 'Fesa di tacchino (affettata)', 21, 1.5, 1, 0, 50],
  ['Carne e affettati', 'Bresaola', 32, 2.5, 0, 0, 60],
  ['Carne e affettati', 'Petto di pollo (crudo)', 23.3, 0.9, 0, 0, 60],
  ['Carne e affettati', 'Petto di tacchino (crudo)', 23.8, 1, 0, 0, 60],
  ['Carne e affettati', 'Manzo magro (crudo)', 21.5, 3, 0, 0, 60],
  ['Pesce', 'Merluzzo / nasello', 17, 0.5, 0, 0, 55],
  ['Pesce', 'Salmone fresco', 20, 12, 0, 0, 60],
  ['Pesce', 'Orata o branzino', 18.5, 3.5, 0, 0, 60],
  ['Pesce', 'Gamberi (sgusciati)', 18, 0.6, 1, 0, 150],
  ['Frutta secca, semi e creme', 'Mandorle', 22, 53, 5, 12, 0, [{ name: 'mandorla', plural: 'mandorle', grams: 1.25 }]],
  ['Frutta secca, semi e creme', 'Noci', 15, 68, 4, 6, 0, [{ name: 'noce', plural: 'noci', grams: 5 }]],
  ['Frutta secca, semi e creme', 'Nocciole', 13, 64, 6, 8, 0],
  ['Frutta secca, semi e creme', 'Pistacchi', 18, 56, 12, 10, 0],
  ['Grassi e condimenti', 'Burro', 0.8, 83, 0.6, 0, 250],
  ['Legumi', 'Ceci cotti', 8.5, 2.5, 15, 7, 0],
  ['Legumi', 'Lenticchie cotte', 8, 0.4, 13, 7.5, 0],
  ['Legumi', 'Fagioli cotti', 7, 0.5, 13, 6.5, 0],
  ['Frutta', 'Uva', 0.5, 0.1, 16, 1.5, 0],
  ['Frutta', 'Datteri secchi', 2.2, 0.5, 65, 7, 0, [{ name: 'dattero', plural: 'datteri', grams: 10 }]],
  ['Sport e integrazione', 'Maltodestrine', 0, 0, 96, 0, 0],
  ['Sport e integrazione', 'Destrosio', 0, 0, 100, 0, 0],
  ['Sport e integrazione', 'Gel energetico', 0, 0, 62, 0, 0, [{ name: 'gel', plural: 'gel', grams: 40 }]],
  [
    'Sport e integrazione',
    'Barretta energetica ai cereali',
    6,
    8,
    65,
    4,
    0,
    [{ name: 'barretta', plural: 'barrette', grams: 40 }],
  ],
  [
    'Sport e integrazione',
    'Bevanda isotonica',
    0,
    0,
    6,
    0,
    0,
    [{ name: 'bottiglia', plural: 'bottiglie', grams: 500 }],
  ],
];
for (const [cat, name, pro, fat, cho, fib, chol, units] of NEW) {
  const id = slug(name);
  if (foods.some((f) => f.id === id)) throw new Error('id doppio ' + id);
  const per100 = { pro, fat, cho, fib, chol, kcal: 0 };
  per100.kcal = kc(per100);
  const f = {
    id,
    name,
    cat,
    per100,
    labels: {},
    units: (units || []).map((u) => ({
      ...u,
      est: !['bicchiere', 'tazza'].includes(u.name),
      src: 'tabella (valore medio)',
    })),
  };
  let at = -1;
  foods.forEach((x, i) => {
    if (x.cat === cat) at = i;
  });
  if (at < 0) foods.push(f);
  else foods.splice(at + 1, 0, f);
}
log.push(`nuove voci: ${NEW.length}; totale alimenti ${foods.length}`);
fs.writeFileSync(
  new URL('../src/data.js', import.meta.url),
  'export const FOODS = ' + JSON.stringify(foods) + ';\nexport const PROTOCOLS = ' + JSON.stringify(prot) + ';\n',
);
console.log(log.join('\n'));
