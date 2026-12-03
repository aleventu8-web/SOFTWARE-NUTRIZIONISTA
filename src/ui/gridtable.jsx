// Tabella di testo a celle selezionabili, come «Misurazioni»: si trascina o si usa Maiusc+clic per scegliere più celle;
// copia, taglia, incolla (anche da Excel) e Canc lavorano su tutta la selezione. Le intestazioni A, B, 1, 2… scelgono colonne e righe.
import { React, useState, useRef, useEffect, Fragment } from '../react-shim.js';
import {
  colName,
  widthOf,
  normGrid,
  parseGrid,
  gridText,
  pasteGrid,
  clearGrid,
  dropRows,
  dropCols,
} from '../gridtext.js';

const KEYS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

export function GridTable({ id, rows, header, apply }) {
  const nR = rows.length;
  const nC = widthOf(rows);
  const [sel, setSel] = useState(null); // { a: {r,c} cella di partenza, f: {r,c} cella dove finisce la selezione }
  const [dragging, setDragging] = useState(false);
  const wrap = useRef(null);
  const drag = useRef(false);
  const cl = (v, n) => Math.max(0, Math.min(n - 1, v));
  const rect = sel
    ? {
        r1: cl(Math.min(sel.a.r, sel.f.r), nR),
        r2: cl(Math.max(sel.a.r, sel.f.r), nR),
        c1: cl(Math.min(sel.a.c, sel.f.c), nC),
        c2: cl(Math.max(sel.a.c, sel.f.c), nC),
      }
    : null;
  const multi = !!rect && (rect.r1 !== rect.r2 || rect.c1 !== rect.c2);

  useEffect(() => {
    const up = () => {
      if (drag.current) {
        drag.current = false;
        setDragging(false);
      }
    };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  const el = (r, c) => (wrap.current ? wrap.current.querySelector(`[data-tc="${r}:${c}"]`) : null);
  const focusWrap = () => wrap.current && wrap.current.focus({ preventScroll: true });
  const focusCell = (r, c, all = true) => {
    const x = el(cl(r, nR), cl(c, nC));
    if (x) {
      x.focus();
      if (all) x.select();
    }
  };
  const one = (r, c) => ({ a: { r, c }, f: { r, c } });
  const extendTo = (r, c) => {
    const base = sel ? sel.a : { r, c };
    const f = { r: cl(r, nR), c: cl(c, nC) };
    setSel({ a: base, f });
    if (f.r !== base.r || f.c !== base.c) focusWrap(); // con più celle la tastiera passa alla tabella
  };
  const selectRow = (r) => {
    setSel({ a: { r, c: 0 }, f: { r, c: nC - 1 } });
    focusWrap();
  };
  const selectCol = (c) => {
    setSel({ a: { r: 0, c }, f: { r: nR - 1, c } });
    focusWrap();
  };
  const selectAll = () => {
    setSel({ a: { r: 0, c: 0 }, f: { r: nR - 1, c: nC - 1 } });
    focusWrap();
  };
  const setCell = (i, j, v) => {
    const g = normGrid(rows);
    g[i][j] = v;
    apply(g, `cell:${id}:${i}:${j}`);
  };
  const clearSel = () => {
    if (rect) apply(clearGrid(rows, rect));
  };

  const onMouseDown = (e, r, c) => {
    if (e.button !== 0) return;
    if (e.shiftKey && sel) {
      e.preventDefault();
      extendTo(r, c);
      return;
    }
    setSel(one(r, c));
    drag.current = true;
    setDragging(true);
  };
  const onEnter = (r, c) => {
    if (!drag.current || !sel) return;
    if (sel.f.r === r && sel.f.c === c) return;
    extendTo(r, c);
  };

  const onKeyDown = (e) => {
    const t = e.target;
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    const inCell = t.tagName === 'INPUT' && t.dataset.tc;
    if (inCell && !multi) {
      const [i, j] = t.dataset.tc.split(':').map(Number);
      if (k === 'Enter') {
        e.preventDefault();
        focusCell(i + (e.shiftKey ? -1 : 1), j);
      } else if (k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault();
        const r = i + (k === 'ArrowDown' ? 1 : -1);
        if (e.shiftKey) extendTo(r, j);
        else focusCell(r, j);
      } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        const right = k === 'ArrowRight';
        const edge = right
          ? t.selectionStart === t.value.length && t.selectionEnd === t.value.length
          : t.selectionStart === 0 && t.selectionEnd === 0;
        if (edge) {
          e.preventDefault();
          if (e.shiftKey) extendTo(i, j + (right ? 1 : -1));
          else focusCell(i, j + (right ? 1 : -1));
        }
      } else if (
        mod &&
        (k === 'a' || k === 'A') &&
        (t.value === '' || (t.selectionStart === 0 && t.selectionEnd === t.value.length))
      ) {
        e.preventDefault();
        selectAll(); // Ctrl+A: prima il testo della cella, poi tutta la tabella
      }
      return;
    }
    if (!rect) return;
    if (mod) {
      if (k === 'a' || k === 'A') {
        e.preventDefault();
        selectAll();
      }
      return; // copia, taglia e incolla passano dagli eventi degli appunti
    }
    const f = sel.f;
    if (KEYS[k]) {
      e.preventDefault();
      const nf = { r: cl(f.r + KEYS[k][0], nR), c: cl(f.c + KEYS[k][1], nC) };
      if (e.shiftKey) setSel({ a: sel.a, f: nf });
      else {
        setSel(one(nf.r, nf.c));
        focusCell(nf.r, nf.c);
      }
    } else if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      clearSel();
    } else if (k === 'Enter' || k === 'F2') {
      e.preventDefault();
      focusCell(sel.a.r, sel.a.c, false);
    } else if (k === 'Escape') {
      e.preventDefault();
      setSel(one(sel.a.r, sel.a.c));
      focusCell(sel.a.r, sel.a.c, false);
    } else if (k === 'Tab') {
      e.preventDefault();
      const n = nC * f.r + f.c + (e.shiftKey ? -1 : 1);
      const idx = Math.max(0, Math.min(nR * nC - 1, n));
      focusCell(Math.floor(idx / nC), idx % nC);
    } else if (k.length === 1 && !e.altKey) {
      // si comincia a scrivere con più celle scelte: si scrive nella cella di partenza
      setSel(one(sel.a.r, sel.a.c));
      focusCell(sel.a.r, sel.a.c);
    }
  };

  const onCopy = (e) => {
    if (!rect || !(multi || e.target === wrap.current)) return; // una sola cella: copia normale del suo testo
    e.clipboardData.setData('text/plain', gridText(rows, rect));
    e.preventDefault();
  };
  const onCut = (e) => {
    if (!rect || !multi) return;
    e.clipboardData.setData('text/plain', gridText(rows, rect));
    e.preventDefault();
    clearSel();
  };
  const onPaste = (e) => {
    const data = parseGrid(e.clipboardData.getData('text/plain'));
    if (!data.length) return;
    const grid = data.length > 1 || data[0].length > 1;
    if (!grid && !multi) return; // un solo testo in una cella: incolla normale
    e.preventDefault();
    const res = pasteGrid(rows, rect ? { r: rect.r1, c: rect.c1 } : { r: 0, c: 0 }, data, multi ? rect : null);
    apply(res.rows);
    setSel({ a: { r: res.rect.r1, c: res.rect.c1 }, f: { r: res.rect.r2, c: res.rect.c2 } });
    if (res.rect.r1 !== res.rect.r2 || res.rect.c1 !== res.rect.c2) focusWrap();
  };

  const nSel = rect ? (rect.r2 - rect.r1 + 1) * (rect.c2 - rect.c1 + 1) : 0;
  const inSel = (r, c) => multi && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2;
  const edge = (r, c) =>
    inSel(r, c)
      ? ' sel' +
        (r === rect.r1 ? ' st' : '') +
        (r === rect.r2 ? ' sb' : '') +
        (c === rect.c1 ? ' sl' : '') +
        (c === rect.c2 ? ' sr' : '')
      : '';
  const rowsSel = rect && rect.c1 === 0 && rect.c2 === nC - 1; // intere righe scelte
  const colsSel = rect && rect.r1 === 0 && rect.r2 === nR - 1; // intere colonne scelte

  const addRow = () => apply([...normGrid(rows), Array(nC).fill('')]);
  const addCol = () => apply(normGrid(rows).map((r) => [...r, '']));
  const delRow = () => {
    const r = rowsSel || (rect && multi) ? rect : { r1: nR - 1, r2: nR - 1 };
    if (nR > 1) apply(dropRows(rows, r.r1, r.r2));
    setSel(null);
  };
  const delCol = () => {
    const r = colsSel || (rect && multi) ? rect : { c1: nC - 1, c2: nC - 1 };
    if (nC > 1) apply(dropCols(rows, r.c1, r.c2));
    setSel(null);
  };
  const g = normGrid(rows);
  return (
    <div
      className={'gt-wrap' + (dragging ? ' dragging' : '')}
      ref={wrap}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onCopy={onCopy}
      onCut={onCut}
      onPaste={onPaste}
      data-grid-table={id}
    >
      <div className="grid-tbl gt" style={{ gridTemplateColumns: `26px repeat(${nC}, minmax(80px, 1fr))` }}>
        <button
          type="button"
          className="gt-h gt-corner"
          onClick={selectAll}
          aria-label="Seleziona tutta la tabella"
          title="Seleziona tutta la tabella"
          data-gt-all
        />
        {Array.from({ length: nC }).map((_, j) => (
          <button
            key={'h' + j}
            type="button"
            className={'gt-h gt-ch' + (rect && j >= rect.c1 && j <= rect.c2 ? ' on' : '')}
            onClick={() => selectCol(j)}
            title={`Seleziona la colonna ${colName(j)}`}
            data-gt-col={j}
          >
            {colName(j)}
          </button>
        ))}
        {g.map((r, i) => (
          <Fragment key={i}>
            <button
              type="button"
              className={'gt-h gt-rh' + (rect && i >= rect.r1 && i <= rect.r2 ? ' on' : '')}
              onClick={() => selectRow(i)}
              title={`Seleziona la riga ${i + 1}`}
              data-gt-row={i}
            >
              {i + 1}
            </button>
            {r.map((v, j) => (
              <input
                key={j}
                data-tc={`${i}:${j}`}
                className={
                  (header && i === 0 ? 'th' : '') +
                  edge(i, j) +
                  (!multi && rect && rect.r1 === i && rect.c1 === j ? ' act' : '')
                }
                value={v}
                aria-label={`Cella ${i + 1}.${j + 1}`}
                onChange={(e) => setCell(i, j, e.target.value)}
                onMouseDown={(e) => onMouseDown(e, i, j)}
                onMouseEnter={() => onEnter(i, j)}
                onFocus={() => {
                  if (!drag.current)
                    setSel((s) => (s && s.a.r === i && s.a.c === j && s.f.r === i && s.f.c === j ? s : one(i, j)));
                }}
              />
            ))}
          </Fragment>
        ))}
      </div>
      <div className="tbl-tools">
        <button className="btn tiny" onClick={addRow} data-gt-addrow>
          + riga
        </button>
        <button className="btn tiny" onClick={addCol} data-gt-addcol>
          + colonna
        </button>
        <button
          className="btn tiny"
          onClick={delRow}
          data-gt-delrow
          title={multi || rowsSel ? 'Elimina le righe scelte' : 'Elimina l’ultima riga'}
        >
          − riga
        </button>
        <button
          className="btn tiny"
          onClick={delCol}
          data-gt-delcol
          title={multi || colsSel ? 'Elimina le colonne scelte' : 'Elimina l’ultima colonna'}
        >
          − colonna
        </button>
        {multi && (
          <span className="gt-hint" data-gt-hint>
            {nSel} celle scelte · Ctrl+C copia · Ctrl+V incolla · Canc svuota
          </span>
        )}
      </div>
    </div>
  );
}
