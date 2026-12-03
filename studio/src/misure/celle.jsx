// Celle della tabella delle Misurazioni: valore modificabile (Cell) e risultato calcolato in sola lettura (CalcCell).
import React, { useState, useEffect, useRef, memo } from 'react';
import { cx } from '../ui.jsx';
import { fmt, itDate } from '../../../src/misure.js';

// ---------------------------------------------------------------- cella della tabella
export const Cell = memo(function Cell({ r, c, id, d, value, label, sel, active, lv, api }) {
  const [txt, setTxt] = useState(value);
  const [bad, setBad] = useState(null);
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    // il valore è cambiato (conferma di questa cella, incolla, Canc, Annulla): ciò che è scritto si allinea subito, anche se la cella ha il cursore.
    // Altrimenti, uscendo dalla cella, il testo vecchio verrebbe riscritto sopra il valore incollato o annullato.
    setTxt(value);
    setBad(null);
  }, [value]);
  const dirty = txt !== value;
  const finish = () => {
    if (txt === value) {
      setBad(null);
      return;
    }
    const res = api.current.commitCell(d, id, txt);
    if (res && res.bad) setBad(res);
    else setBad(null);
  };
  const hintBad = bad
    ? bad.bad === 'scala'
      ? `Fuori scala (${fmt(bad.min, 0)}–${fmt(bad.max, 0)} ${bad.unit})`
      : 'Non è un numero'
    : '';
  return (
    <td
      className={cx(sel && 'in-sel', active && 'active', lv === 1 && 'lv1', lv === 2 && 'lv2')}
      data-lv={lv || undefined}
    >
      <input
        className={cx('inp', bad && 'bad')}
        inputMode="decimal"
        maxLength={9}
        value={txt}
        title={hintBad}
        aria-label={`${label}, ${itDate(d)}`}
        aria-invalid={bad ? 'true' : undefined}
        data-mt-cell
        data-mr={r}
        data-mc={c}
        data-mid={id}
        data-md={d}
        data-dirty={dirty ? '1' : '0'}
        onFocus={() => api.current.focusCell(r, c)}
        onBlur={finish}
        onChange={(e) => {
          setTxt(e.target.value);
          setBad(null);
          api.current.typing(r, c);
        }}
        onMouseDown={(e) => api.current.down(e, r, c)}
        onMouseEnter={() => api.current.enter(r, c)}
        onKeyDown={(e) => {
          const k = e.key;
          const el = e.currentTarget;
          if (k === 'Escape') {
            setTxt(value);
            setBad(null);
            api.current.collapse();
            return;
          }
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (k === 'Enter') {
            e.preventDefault();
            api.current.move(r + (e.shiftKey ? -1 : 1), c);
            return;
          }
          if (k === 'ArrowDown' || k === 'ArrowUp') {
            e.preventDefault();
            if (e.shiftKey) api.current.extend(r + (k === 'ArrowDown' ? 1 : -1), c, 0);
            else api.current.move(r + (k === 'ArrowDown' ? 1 : -1), c);
            return;
          }
          if (k === 'ArrowRight' || k === 'ArrowLeft') {
            const edge =
              k === 'ArrowRight'
                ? el.selectionStart === el.value.length && el.selectionEnd === el.value.length
                : el.selectionStart === 0 && el.selectionEnd === 0;
            if (!edge && !e.shiftKey) return;
            if (e.shiftKey && !edge) return;
            e.preventDefault();
            if (e.shiftKey) api.current.extend(r, c + (k === 'ArrowRight' ? 1 : -1), 0);
            else api.current.move(r, c + (k === 'ArrowRight' ? 1 : -1));
          }
        }}
      />
    </td>
  );
});

// risultato calcolato (sola lettura, ma selezionabile e copiabile)
export const CalcCell = memo(function CalcCell({ r, c, text, sel, api, title, lv }) {
  return (
    <td
      className={cx('mt-cv', sel && 'in-sel', lv === 1 && 'lv1', lv === 2 && 'lv2')}
      data-lv={lv || undefined}
      title={title}
      data-mr={r}
      data-mc={c}
      onMouseDown={(e) => api.current.down(e, r, c)}
      onMouseEnter={() => api.current.enter(r, c)}
    >
      {text || '—'}
    </td>
  );
});
