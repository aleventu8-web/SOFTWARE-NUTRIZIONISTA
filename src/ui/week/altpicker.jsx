// Piano settimanale · scelta di un'alternativa per una riga o per l'intero pasto.
import { React, useState, useMemo, useRef, useEffect, useLayoutEffect } from '../../react-shim.js';
import { Ic } from '../common.jsx';
import { norm } from '../../text.js';
import { lineLabel } from '../../week/index.js';

// ---------------------------------------------------------------- elenco con ricerca (sostituisci con… / aggiungi in proporzione)
export function AltPicker({ alts, onPick, title, head, icon, attrs, isOn }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState(null);
  const wrap = useRef(null);
  const inp = useRef(null);
  const listRef = useRef(null);
  const items = useMemo(() => alts.map((a) => ({ a, label: a.lines.map(lineLabel).join(' + ') })), [alts]);
  const list = useMemo(() => {
    const s = norm(q).trim();
    return s ? items.filter((x) => norm(x.label + ' ' + (x.a.rl || '')).includes(s)) : items;
  }, [items, q]);
  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (wrap.current && !wrap.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  useLayoutEffect(() => {
    if (!open || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    const mw = 340,
      mh = 410;
    setPos({
      left: Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw)),
      top: r.bottom + mh + 12 > window.innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4,
    });
  }, [open]);
  useEffect(() => {
    if (open && pos && inp.current) inp.current.focus();
  }, [open, !!pos]);
  useEffect(() => {
    setHi(0);
  }, [q]);
  useEffect(() => {
    const el = listRef.current && listRef.current.querySelector('.pk-item.hi');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [hi, open]);
  const choose = (x) => {
    setOpen(false);
    setQ('');
    onPick(x.a);
  };
  return (
    <span className="menu" ref={wrap}>
      <button
        type="button"
        className="icon-btn"
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        {...attrs}
        onClick={() => {
          setQ('');
          setOpen(!open);
        }}
      >
        <Ic n={icon} s={15} />
      </button>
      {open && pos && (
        <div className="pk-pop" style={{ left: pos.left, top: pos.top }} data-pk>
          <div className="pk-head">{head}</div>
          <label className="pk-search">
            <Ic n="search" s={14} />
            <input
              ref={inp}
              value={q}
              placeholder="Cerca…"
              aria-label="Cerca"
              data-pk-search
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHi((h) => Math.min(h + 1, list.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHi((h) => Math.max(h - 1, 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (list[hi]) choose(list[hi]);
                } else if (e.key === 'Escape') {
                  e.stopPropagation();
                  setOpen(false);
                }
              }}
            />
          </label>
          <ul className="pk-list" ref={listRef} role="listbox">
            {list.map((x, i) => {
              const on = isOn ? isOn(x.a) : false;
              const sh = i === 0 || list[i - 1].a.rl !== x.a.rl;
              return (
                <React.Fragment key={i + x.label}>
                  {sh && x.a.rl && (
                    <li className="pk-grp" role="presentation">
                      {x.a.rl}
                    </li>
                  )}
                  <li
                    role="option"
                    aria-selected={on}
                    className={'pk-item' + (i === hi ? ' hi' : '')}
                    data-pick={x.label}
                    onMouseEnter={() => setHi(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(x);
                    }}
                  >
                    <span className="pk-n">{x.label}</span>
                    {x.a.man && (
                      <span className="pk-tag" title="Non esce da solo nel piano settimanale: lo scegli tu">
                        a mano
                      </span>
                    )}
                    {on && (
                      <span className="pk-ck">
                        <Ic n="check" s={14} />
                      </span>
                    )}
                  </li>
                </React.Fragment>
              );
            })}
            {!list.length && (
              <li className="pk-none" role="presentation">
                Nessun risultato
              </li>
            )}
          </ul>
        </div>
      )}
    </span>
  );
}
