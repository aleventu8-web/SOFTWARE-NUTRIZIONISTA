// Documento aperto + database alimenti + cronologia per annulla/ripeti, con salvataggio automatico nel browser.
import { useReducer, useEffect, useRef } from '../react-shim.js';
import { reducer } from '../store.js';
import { docFromProtocol } from '../doc.js';
import { REG } from '../registry.js';
import { LS, lsGet, lsSet } from '../storage.js';
import { EMBED } from '../embed.js';

function initState() {
  const saved = lsGet(LS.doc);
  const foods = lsGet(LS.foods);
  let doc = saved && saved.plan && saved.general && saved.notes ? saved : null;
  if (!doc) doc = docFromProtocol(REG.protocols.find((p) => p.id === 'med-1300') || REG.protocols[0]);
  return {
    doc,
    foods: foods && foods.length ? foods : REG.foods,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,
    resumable: !!(saved && saved.plan && saved.general && saved.notes),
  };
}
function rootReducer(state, a) {
  if (a.type === 'replace')
    return {
      ...state,
      resumable: true,
      doc: a.doc,
      past: [...state.past, state.doc].slice(-150),
      future: [],
      lastKey: null,
    };
  if (a.type === 'foodsExternal') return JSON.stringify(state.foods) === JSON.stringify(a.foods) ? state : { ...state, foods: a.foods };
  if (a.type === 'foodUnit')
    return {
      ...state,
      foods: state.foods.map((f) => (f.id === a.foodId ? { ...f, units: [...(f.units || []), a.unit] } : f)),
    };
  return reducer(state, a);
}

export function useDocState() {
  const [state, dispatch] = useReducer(rootReducer, null, initState);
  const { doc, foods } = state;
  // salvataggio automatico locale (solo comodità del singolo browser)
  useEffect(() => {
    const t = setTimeout(() => lsSet(LS.doc, doc), 500);
    return () => clearTimeout(t);
  }, [doc]);
  useEffect(() => {
    if (foods !== REG.foods) {
      const t = setTimeout(() => lsSet(LS.foods, foods), 500);
      return () => clearTimeout(t);
    }
  }, [foods]);
  // dentro il programma unico la libreria può cambiare da fuori (copia ritrovata nel programma, ripristino): la tabella alimenti la segue
  // e non la ricopre con quella vecchia al prossimo salvataggio
  useEffect(() => {
    if (!EMBED) return undefined;
    const on = (e) => {
      if (e.key !== LS.foods || e.storageArea !== window.localStorage) return;
      let next = null;
      try {
        next = e.newValue ? JSON.parse(e.newValue) : null;
      } catch (err) {
        return;
      }
      dispatch({ type: 'foodsExternal', foods: Array.isArray(next) && next.length ? next : REG.foods });
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
  // chiudendo la scheda o passando ad altro non si aspetta il ritardo di mezzo secondo: si salva subito
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const flush = () => {
      lsSet(LS.doc, latest.current.doc);
      if (latest.current.foods !== REG.foods) lsSet(LS.foods, latest.current.foods);
    };
    const hide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', flush);
    };
  }, []);
  // Ctrl+Z annulla, Ctrl+Maiusc+Z (o Ctrl+Y) ripete
  useEffect(() => {
    const k = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'undo' });
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch({ type: 'redo' });
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return [state, dispatch];
}
