// Seconda revisione tabella alimenti (21/11/2026):
// 1) "Albume + 2 uova" / "Albume + 1 uovo": la quantità del protocollo è il peso dell'ALBUME, con le uova aggiunte (200 g di albume + 2 uova = 34 g di proteine,
//    cioè i P 17 g / 100 g dell'Excel). Rimessi i valori originali: con la lettura "peso totale" la quantità nei BODYBUILDING passava da 200 a 325 g.
// 2) Le voci nuove dichiarano in quali varianti NON sono ammesse (null = non prevista), così il piano settimanale non propone pasta di frumento a un celiaco ecc.
import { FOODS, PROTOCOLS } from '../src/data.js';
import fs from 'node:fs';
const by = new Map(FOODS.map((f) => [f.id, f]));
const log = [];
const kc = (p) => Math.round((4 * p.pro + 4 * p.cho + 9 * p.fat) * 10) / 10;
for (const id of ['f-albume-2-uova', 'f-albume-1-uovo']) {
  const f = by.get(id);
  Object.assign(f.per100, { pro: 17, fat: 8, cho: 0 });
  f.per100.kcal = kc(f.per100);
  log.push(`${f.name}: P17 G8 → ${f.per100.kcal} kcal (valori originali)`);
}
const NO = (...v) => Object.fromEntries(v.map((k) => [k, null]));
const LAB = {
  'f-pasta-di-semola-peso-a-crudo': NO('sg', 'fm', 'ck'),
  'f-farro-peso-a-crudo': NO('sg', 'fm', 'ck'),
  'f-orzo-perlato-peso-a-crudo': NO('sg', 'fm', 'ck'),
  'f-patate-dolci-peso-a-crudo': NO('ck'),
  'f-miglio-peso-a-crudo': NO('ck'),
  'f-grano-saraceno-peso-a-crudo': NO('ck'),
  'f-tapioca-peso-a-crudo': NO('ck'),
  'f-pasta-senza-glutine-peso-a-crudo': NO('ck'),
  'f-pane-senza-glutine': NO('ck'),
  'f-bevanda-di-avena': { sg: 'Bevanda di avena senza glutine', fm: null, ck: null },
  'f-bevanda-di-riso': NO('ck'),
  'f-pistacchi': NO('fm'),
  'f-ceci-cotti': { fm: 'Ceci in scatola sciacquati', ck: null },
  'f-lenticchie-cotte': { fm: 'Lenticchie in scatola sciacquate', ck: null },
  'f-fagioli-cotti': NO('fm', 'ck'),
  'f-uva': NO('ck'),
  'f-datteri-secchi': NO('fm', 'ck'),
  'f-maltodestrine': NO('ck'),
  'f-destrosio': NO('ck'),
  'f-gel-energetico': NO('ck'),
  'f-barretta-energetica-ai-cereali': NO('ck'),
  'f-bevanda-isotonica': NO('ck'),
};
for (const [id, l] of Object.entries(LAB)) {
  const f = by.get(id);
  if (!f) throw new Error('manca ' + id);
  f.labels = { ...l };
}
log.push(`varianti dichiarate su ${Object.keys(LAB).length} voci nuove`);
fs.writeFileSync(
  new URL('../src/data.js', import.meta.url),
  'export const FOODS = ' + JSON.stringify(FOODS) + ';\nexport const PROTOCOLS = ' + JSON.stringify(PROTOCOLS) + ';\n',
);
console.log(log.join('\n'));
