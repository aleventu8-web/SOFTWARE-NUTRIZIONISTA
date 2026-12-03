// Libreria esercizi personale: cosa è stato aggiunto, modificato o nascosto rispetto alla libreria di base.
// Forma salvata: { added: [esercizio], edited: { id: esercizio }, removed: [id] }
import { sigOf } from './store.js';

export const normCustom = (c) => ({
  added: (c && c.added) || [],
  edited: (c && c.edited) || {},
  removed: (c && c.removed) || [],
});

// tutti gli esercizi (anche i nascosti): servono a leggere le schede già fatte
export const allExercises = (base, c) => [...base.map((e) => c.edited[e.id] || e), ...c.added];
// `dup`: doppione di un altro esercizio della libreria di base (il suo id). Resta solo per leggere le schede già fatte:
// non compare nella libreria, nel selettore né nella scheda automatica.
export const isDup = (e) => !!(e && e.dup);
// quelli che si vedono nella libreria e nel selettore
export const visibleExercises = (base, c) =>
  allExercises(base, c).filter((e) => !c.removed.includes(e.id) && !isDup(e));

export const isBase = (base, id) => base.some((e) => e.id === id);

export function saveEx(base, c, ex) {
  if (c.added.some((e) => e.id === ex.id)) return { ...c, added: c.added.map((e) => (e.id === ex.id ? ex : e)) };
  const orig = base.find((e) => e.id === ex.id);
  const edited = { ...c.edited };
  if (orig && sigOf(orig) === sigOf(ex))
    delete edited[ex.id]; // tornato uguale all'originale
  else edited[ex.id] = ex;
  return { ...c, edited };
}
export const addEx = (c, ex) => ({ ...c, added: [...c.added, ex] });
// un esercizio aggiunto si elimina; uno di base si nasconde (le schede che lo usano continuano a funzionare)
export function removeEx(base, c, id) {
  if (c.added.some((e) => e.id === id)) return { ...c, added: c.added.filter((e) => e.id !== id) };
  return { ...c, removed: c.removed.includes(id) ? c.removed : [...c.removed, id] };
}
export const restoreEx = (c, id) => {
  const edited = { ...c.edited };
  delete edited[id];
  return { ...c, edited, removed: c.removed.filter((x) => x !== id) };
};
// file importato = la libreria intera: si ricostruisce la differenza rispetto alla base
export function fromList(base, list) {
  const ids = new Set(list.map((e) => e.id));
  const baseIds = new Set(base.map((e) => e.id));
  const edited = {};
  for (const e of list) {
    const o = base.find((b) => b.id === e.id);
    if (o && sigOf(o) !== sigOf(e)) edited[e.id] = e;
  }
  return {
    added: list.filter((e) => !baseIds.has(e.id)),
    edited,
    removed: base.filter((b) => !ids.has(b.id)).map((b) => b.id),
  };
}
export const validEx = (e) =>
  e && typeof e.id === 'string' && typeof e.name === 'string' && Array.isArray(e.p) && Array.isArray(e.s);

// in quante schede salvate compare ogni esercizio
export function usageMap(plans) {
  const m = new Map();
  for (const p of plans) {
    const seen = new Set();
    (function walk(x) {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') {
        if (typeof x.exId === 'string') seen.add(x.exId);
        if (typeof x.exId2 === 'string') seen.add(x.exId2);
        for (const v of Object.values(x)) walk(v);
      }
    })(p.sessions);
    for (const id of seen) m.set(id, (m.get(id) || 0) + 1);
  }
  return m;
}
