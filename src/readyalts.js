// Alternative pronte: opzioni di colazione, spuntino… salvate una volta e inserite nei piani con un clic.
// Sono lavoro personale del professionista (nessun dato del paziente): restano sul dispositivo e nei file di copia dei dati, non nel programma.
import { uid, cloneWithNewIds } from './engine.js';

export const ALT_CATS = [
  ['colazione', 'Colazione'],
  ['spuntino', 'Spuntino / merenda'],
  ['altro', 'Altro'],
];
export const catLabel = (c) => (ALT_CATS.find((x) => x[0] === c) || ALT_CATS[2])[1];
// categoria probabile dal nome del pasto in cui si lavora («Colazione», «Spuntino del mattino», «Merenda»…)
export function guessCat(title) {
  const t = String(title || '').toLowerCase();
  if (/colazion|breakfast/.test(t)) return 'colazione';
  if (/spuntin|merenda|break|snack/.test(t)) return 'spuntino';
  return 'altro';
}
export const validReady = (x) =>
  !!x && typeof x.id === 'string' && typeof x.name === 'string' && Array.isArray(x.children) && x.children.length > 0;

// nuova voce dalla opzione di un piano. `desc` è l'elenco degli alimenti com'era in quel momento (anteprima), `nut` i valori della opzione.
export function makeReady(option, { name, cat, desc, nut }) {
  return {
    id: uid('ra'),
    name: String(name || '').trim(),
    cat: ALT_CATS.some((c) => c[0] === cat) ? cat : 'altro',
    desc: String(desc || ''),
    nut: nut ? { kcal: nut.kcal, pro: nut.pro, fat: nut.fat, cho: nut.cho } : null,
    children: JSON.parse(JSON.stringify(option.children)),
  };
}
// la voce diventa una opzione nuova (id nuovi) da aggiungere a un blocco di alternative
export const optionFromReady = (item) => cloneWithNewIds({ id: 'o', title: item.name, children: item.children });
// un elenco di alimenti ancora vuoto (nessun alimento scelto): chi inserisce una alternativa pronta lo sostituisce invece di affiancarlo
export const isEmptyFoods = (b) =>
  !!b && b.type === 'foods' && (b.rows || []).every((r) => !r.foodId && !(r.label && String(r.label).trim()));
export const isEmptyOption = (o) => !!o && (o.children || []).length > 0 && o.children.every(isEmptyFoods);
// i blocchi della voce, con id nuovi, da mettere dentro un pasto o una alternativa
export const blocksFromReady = (item) => cloneWithNewIds({ id: 'x', children: item.children }).children;
// un blocco «Alternative» nuovo (Colazione, Spuntino…) con questa sola opzione: le altre si aggiungono dal menu del blocco
export function altsBlockFromReady(item) {
  const o = optionFromReady(item);
  return {
    id: uid('b'),
    type: 'alts',
    title: item.cat === 'colazione' ? 'Colazione' : item.cat === 'spuntino' ? 'Spuntino' : 'Alternative',
    count: 'first',
    intro: 'Scegli tra le seguenti opzioni',
    options: [o],
  };
}
// voci da mostrare nel menu di un blocco: prima la categoria del pasto, poi le altre
export function menuOrder(items, cat) {
  const mine = items.filter((x) => x.cat === cat);
  const rest = items.filter((x) => x.cat !== cat);
  return { mine, rest };
}
