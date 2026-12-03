// Le sedute come un foglio di calcolo (1/12/2026): le celle Esercizio, Serie, Reps, Carico, Recupero e RIR/RPE di una seduta formano
// una griglia, nello stesso ordine delle schede in Excel (Esercizio, Serie, Ripetizioni, Peso, Pausa).
// Si selezionano più celle trascinando o con Maiusc+clic, si copiano (Ctrl+C, testo con tabulazioni come Excel) e si incolla
// (Ctrl+V) un blocco copiato da Excel, Fogli Google o da un'altra seduta: parte dalla cella in alto a sinistra della selezione,
// e un solo valore incollato su più celle le riempie tutte. Frecce su/giù e Invio passano alla cella sopra o sotto.
// Ogni cella si registra con le sue coordinate (seduta, riga, colonna) e due funzioni: get (il testo mostrato) e act (dal testo
// incollato all'azione da applicare, o null se non valido). Le azioni di un incolla diventano UNA sola modifica (annulla in un passo).
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';

const GridCtx = createContext(null);
const keyOf = (s, r, c) => `${s}|${r}|${c}`;
const norm = (sel) =>
  sel && {
    s: sel.s,
    r0: Math.min(sel.ar, sel.br),
    r1: Math.max(sel.ar, sel.br),
    c0: Math.min(sel.ac, sel.bc),
    c1: Math.max(sel.ac, sel.bc),
  };
const many = (n) => n && (n.r1 > n.r0 || n.c1 > n.c0);

// testo incollato → righe di celle (tabulazioni e a capo, come lo scrivono Excel e Fogli Google; virgolette di Excel tolte)
export function parseTsv(text) {
  const t = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n$/, '');
  if (!t) return [];
  return t.split('\n').map((line) => line.split('\t').map((c) => c.replace(/^"(.*)"$/s, '$1').trim()));
}
export const toTsv = (rows) => rows.map((r) => r.join('\t')).join('\n');

// dove va ogni valore incollato: [{r, c, v}]. Un valore solo su una selezione più grande la riempie tutta.
export function pastePlan(n, data) {
  if (!data.length) return [];
  const out = [];
  if (data.length === 1 && data[0].length === 1 && many(n)) {
    for (let r = n.r0; r <= n.r1; r++) for (let c = n.c0; c <= n.c1; c++) out.push({ r, c, v: data[0][0] });
    return out;
  }
  data.forEach((row, i) => row.forEach((v, j) => out.push({ r: n.r0 + i, c: n.c0 + j, v })));
  return out;
}

export function GridProvider({ dispatch, onInfo, children }) {
  const reg = useRef(new Map());
  const [sel, setSel] = useState(null); // { s, ar, ac, br, bc }
  const selRef = useRef(sel);
  selRef.current = sel;
  const drag = useRef(false);
  const pend = useRef(null);
  const api = useRef(null);
  const out = useRef({ dispatch, onInfo });
  out.current = { dispatch, onInfo };
  const info = (m) => out.current.onInfo && out.current.onInfo(m);

  const cellsOf = (n) => {
    const rows = [];
    for (let r = n.r0; r <= n.r1; r++) {
      const line = [];
      for (let c = n.c0; c <= n.c1; c++) {
        const it = reg.current.get(keyOf(n.s, r, c));
        line.push(it ? it.get() : '');
      }
      rows.push(line);
    }
    return rows;
  };
  const focusCell = (s, r, c) => {
    const el = document.querySelector(`[data-gs="${s}"][data-gr="${r}"][data-gc="${c}"]`);
    const inp = el && (el.querySelector('input') || el.querySelector('button'));
    if (inp) inp.focus();
    return !!inp;
  };
  const doPaste = (n, text) => {
    const data = parseTsv(text);
    const plan = pastePlan(n, data);
    const actions = [];
    let skipped = 0;
    for (const { r, c, v } of plan) {
      const it = reg.current.get(keyOf(n.s, r, c));
      if (!it) {
        if (v !== '') skipped++;
        continue;
      }
      if (v === '' || v === it.get()) continue;
      const a = it.act(v);
      if (a) actions.push(...(Array.isArray(a) ? a : [a]));
      else skipped++;
    }
    if (actions.length) out.current.dispatch(actions.length === 1 ? actions[0] : { type: 'batch', actions });
    info(
      actions.length
        ? `Incollato in ${actions.length} ${actions.length === 1 ? 'cella' : 'celle'}` +
            (skipped ? ` · ${skipped} valori non validi o fuori dalla seduta, saltati` : '')
        : 'Niente da incollare qui: valori non validi o fuori dalla seduta',
    );
    setSel({
      s: n.s,
      ar: n.r0,
      ac: n.c0,
      br: Math.max(n.r1, n.r0 + data.length - 1),
      bc: Math.max(n.c1, n.c0 + Math.max(...data.map((x) => x.length)) - 1),
    });
  };
  api.current = { cellsOf, doPaste };

  useEffect(() => {
    const where = (el) => {
      const c = el && el.closest && el.closest('[data-gr]');
      return c ? { s: c.dataset.gs, r: +c.dataset.gr, c: +c.dataset.gc } : null;
    };
    const onCopy = (e) => {
      const n = norm(selRef.current);
      if (!many(n)) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', toTsv(api.current.cellsOf(n)));
      info('Celle copiate: si incollano anche in Excel');
    };
    const onPaste = (e) => {
      const text = e.clipboardData && e.clipboardData.getData('text/plain');
      if (text == null) return;
      const n0 = norm(selRef.current);
      const at = where(document.activeElement);
      const multiText = /[\t\n]/.test(text.replace(/\n$/, ''));
      // in una casella aperta con un valore solo: incolla normale dentro la casella
      const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (!many(n0) && !multiText && (typing || !n0)) return;
      const n = many(n0) || (!typing && n0) ? n0 : at ? { s: at.s, r0: at.r, r1: at.r, c0: at.c, c1: at.c } : null;
      if (!n) return;
      e.preventDefault();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      api.current.doPaste(n, text);
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && many(norm(selRef.current))) setSel(null);
    };
    const up = () => {
      drag.current = false;
      document.body.classList.remove('g-drag');
      const t = pend.current;
      pend.current = null;
      if (t && t.isConnected && !many(norm(selRef.current))) t.focus();
    };
    const down = (e) => {
      if (!e.target.closest || !e.target.closest('[data-gr]')) {
        if (selRef.current) setSel(null);
      }
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mouseup', up);
    document.addEventListener('mousedown', down);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mouseup', up);
      document.removeEventListener('mousedown', down);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ctx = {
    reg: reg.current,
    sel: norm(sel),
    many: many(norm(sel)),
    start: (s, r, c, shift) => {
      const cur = selRef.current;
      if (shift && cur && cur.s === s) setSel({ ...cur, br: r, bc: c });
      else setSel({ s, ar: r, ac: c, br: r, bc: c });
      drag.current = true;
    },
    over: (s, r, c) => {
      const cur = selRef.current;
      if (!drag.current || !cur || cur.s !== s || (cur.br === r && cur.bc === c)) return;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      pend.current = null;
      document.body.classList.add('g-drag');
      setSel({ ...cur, br: r, bc: c });
    },
    move: (s, r, c, dr) => focusCell(s, r + dr, c),
    clear: () => setSel(null),
    pendFocus: (t) => {
      pend.current = t;
    },
  };
  return <GridCtx.Provider value={ctx}>{children}</GridCtx.Provider>;
}

// per una cella: registra get/act e restituisce le proprietà da mettere sul contenitore (coordinate, selezione, mouse)
export function useGridCell(grid, get, act) {
  const g = useContext(GridCtx);
  const fns = useRef({ get, act });
  fns.current = { get, act };
  const on = !!(g && grid && grid.s != null && grid.r != null);
  const k = on ? keyOf(grid.s, grid.r, grid.c) : '';
  useEffect(() => {
    if (!on) return undefined;
    const it = { get: () => fns.current.get(), act: (v) => fns.current.act(v) };
    g.reg.set(k, it);
    return () => {
      if (g.reg.get(k) === it) g.reg.delete(k);
    };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  const onMouseDown = useCallback(
    (e) => {
      if (!on || e.button !== 0) return;
      g.start(grid.s, grid.r, grid.c, e.shiftKey);
      // la casella non si apre subito: così trascinando si selezionano le celle (e non si trascina il testo); si apre al rilascio
      const t = e.target;
      if (e.shiftKey || (t.tagName === 'INPUT' && document.activeElement !== t)) {
        e.preventDefault();
        if (!e.shiftKey && t.tagName === 'INPUT') g.pendFocus(t);
      }
    },
    [on, g, grid && grid.s, grid && grid.r, grid && grid.c],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return { props: {}, selected: false, move: null };
  const n = g.sel;
  const selected = !!(
    g.many &&
    n &&
    n.s === String(grid.s) &&
    grid.r >= n.r0 &&
    grid.r <= n.r1 &&
    grid.c >= n.c0 &&
    grid.c <= n.c1
  );
  return {
    props: {
      'data-gs': grid.s,
      'data-gr': grid.r,
      'data-gc': grid.c,
      onMouseDown,
      onMouseEnter: () => g.over(grid.s, grid.r, grid.c),
      onDragStart: (e) => e.preventDefault(),
    },
    selected,
    move: (dr) => g.move(grid.s, grid.r, grid.c, dr),
  };
}
