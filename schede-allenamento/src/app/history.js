// Storico annulla/ripeti della scheda aperta: si usa con useReducer (vedi App.jsx).
import { reduce } from '../engine.js';

// uguali come contenuto (confronto sul testo JSON)
export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function histReducer(h, a) {
  switch (a.type) {
    case 'do': {
      const next = reduce(h.present, a.action);
      if (sameJson(next, h.present)) return h;
      if (a.action.type.startsWith('log.')) {
        // i carichi registrati non fanno parte di annulla/ripeti: Ctrl+Z annulla le modifiche alla scheda, mai i dati già scritti
        const L = next.log;
        const withLog = (x) => {
          const c = { ...x };
          if (L) c.log = L;
          else delete c.log;
          return c;
        };
        return { past: h.past.map(withLog), present: next, future: h.future.map(withLog) };
      }
      return { past: [...h.past.slice(-99), h.present], present: next, future: [] };
    }
    case 'undo':
      return h.past.length
        ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
        : h;
    case 'redo':
      return h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h;
    case 'load':
      return { past: [], present: a.plan, future: [] };
    case 'close':
      return { past: [], present: null, future: [] };
    default:
      return h;
  }
}
