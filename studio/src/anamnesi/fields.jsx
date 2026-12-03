// Elementi del modulo anamnesi usati da tutte le sezioni: casella e pillola da spuntare, sezione (una scheda),
// campo di testo che si allunga, elenco a tendina con ricerca, etichetta del campo.
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Ic, cx } from '../ui.jsx';

// casella da spuntare con titolo e, se serve, una riga di spiegazione
export const Pick = ({ on, onClick, label, hint, dk }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={!!on}
    className={cx('pick', on && 'on')}
    onClick={onClick}
    data-pk={dk}
  >
    <span className="pk-box">{on ? <Ic n="check" s={12} /> : null}</span>
    <span className="pk-t">
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </span>
  </button>
);
// scelta a pillola (una sola, o più d'una)
export const Pill = ({ on, onClick, children, dk }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={!!on}
    className={cx('pill', on && 'on')}
    onClick={onClick}
    data-pk={dk}
  >
    {children}
  </button>
);
// una sezione del modulo: una scheda bianca con il titolo in grassetto (come nel Controllo); la spiegazione (se c'è) sta nella «i» accanto al titolo
export const Sec = ({ id, icon, title, sub, children }) => (
  <section className="card an-sec" id={'an-' + id} data-an={id}>
    <h2 className="an-rh">
      <Ic n={icon} s={15} /> <span>{title}</span>
      {sub && (
        <span className="an-info" title={sub} aria-label={sub} tabIndex={0}>
          <Ic n="info" s={13} />
        </span>
      )}
    </h2>
    <div className="sec-b">{children}</div>
  </section>
);

export const focusNext = (el) => {
  const all = [
    ...document.querySelectorAll(
      '.anam input:not([type=checkbox]):not([type=hidden]):not(.ms-add), .anam textarea, .anam select',
    ),
  ].filter((x) => x.offsetParent !== null && !x.disabled);
  const k = all.indexOf(el);
  if (k >= 0 && all[k + 1]) all[k + 1].focus();
};
// campo di testo che si allunga con quello che scrivi; Invio passa al campo successivo (nei campi lunghi, Maiusc+Invio va a capo)
export function Grow({ multi, rows = 1, onChange, className = 'inp', ...r }) {
  const ref = useRef(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  };
  useLayoutEffect(fit, [r.value]);
  useEffect(() => {
    const on = () => fit();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cx(className, 'grow')}
      onChange={onChange}
      onKeyDown={(e) => {
        if (!multi && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          focusNext(e.currentTarget);
        }
      }}
      {...r}
    />
  );
}
// elenco a tendina con ricerca: si scrive subito, l'elenco si restringe (senza badare ad accenti e maiuscole), Invio sceglie la prima voce
// oppure, dove è consentito, aggiunge quello che hai scritto. Una sola scelta (si toglie con la ×) o più scelte.
const nrm = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

// canDelete(id)/onDelete(id): voci dell'elenco che si possono cancellare (il cestino compare accanto)
export function Drop({
  items,
  value,
  onPick,
  dk,
  label,
  empty = 'Scrivi per cercare…',
  multi,
  others = [],
  onAddOther,
  onDropOther,
  hideChips,
  canDelete,
  onDelete,
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const ref = useRef(null);
  const inp = useRef(null);
  const close = () => {
    setOpen(false);
    setQ('');
    setHi(0);
  };
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => {
      if (ref.current && !ref.current.contains(e.target)) close();
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const vals = multi ? value : value === '' || value == null ? [] : [value];
  const sel = items.filter((d) => vals.includes(d.id));
  const toks = nrm(q).split(/\s+/).filter(Boolean);
  const shown = (d) => !toks.length || toks.every((t) => nrm(d.label).includes(t));
  const vis = items.filter(shown);
  const typed = q.trim();
  const canAdd =
    !!onAddOther &&
    typed.length > 0 &&
    !others.some((x) => nrm(x) === nrm(typed)) &&
    !items.some((d) => nrm(d.label) === nrm(typed));
  const rowsN = vis.length + (canAdd ? 1 : 0);
  const choose = (k) => {
    if (k < vis.length) {
      onPick(vis[k].id);
      if (multi) {
        setQ('');
        setHi(0);
      } else close();
    } else if (canAdd) {
      onAddOther(typed.slice(0, 60));
      setQ('');
      setHi(0);
    }
    if (inp.current) inp.current.focus();
  };
  return (
    <div className={cx('ms', open && 'open')} ref={ref} data-ms={dk}>
      <div
        className="ms-b"
        onClick={() => {
          setOpen(true);
          if (inp.current) inp.current.focus();
        }}
      >
        <span className="ms-v">
          {!hideChips &&
            sel.map((d) => (
              <i key={d.id} className="ms-c">
                {d.label}
                <button
                  type="button"
                  className="ms-x"
                  aria-label={'Togli ' + d.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPick(d.id);
                  }}
                >
                  ×
                </button>
              </i>
            ))}
          {others.map((t) => (
            <i key={'x' + t} className="ms-c other">
              {t}
              <button
                type="button"
                className="ms-x"
                aria-label={'Togli ' + t}
                onClick={(e) => {
                  e.stopPropagation();
                  onDropOther && onDropOther(t);
                }}
              >
                ×
              </button>
            </i>
          ))}
          <input
            ref={inp}
            className="ms-in"
            value={q}
            aria-label={label}
            role="combobox"
            aria-expanded={open}
            placeholder={!hideChips && (sel.length || others.length) ? '' : empty}
            data-ms-open={dk}
            data-ms-add={dk}
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setHi(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setOpen(true);
                setHi((h) => Math.min(h + 1, Math.max(0, rowsN - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHi((h) => Math.max(h - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                if (open && rowsN > 0 && typed) choose(Math.min(hi, rowsN - 1));
                else if (open && rowsN > 0 && hi > 0) choose(Math.min(hi, rowsN - 1));
                else focusNext(e.currentTarget);
              } else if (e.key === 'Escape') {
                e.stopPropagation();
                close();
              } else if (e.key === 'Backspace' && !q) {
                if (others.length && onDropOther) onDropOther(others[others.length - 1]);
                else if (sel.length) onPick(sel[sel.length - 1].id);
              }
            }}
          />
        </span>
        <button
          type="button"
          className="ms-chev"
          tabIndex={-1}
          aria-label="Apri l’elenco"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
        >
          <Ic n="chevron" s={15} />
        </button>
      </div>
      <div className="ms-pop" hidden={!open} role="listbox" aria-label={label}>
        {vis.length === 0 && !canAdd && <p className="ms-none">Nessun risultato</p>}
        {items.map((d) => {
          const k = vis.indexOf(d);
          return (
            <div
              key={d.id}
              hidden={k < 0}
              className={cx('ms-row', k === hi && 'hi')}
              onMouseEnter={() => k >= 0 && setHi(k)}
            >
              <Pick
                on={vals.includes(d.id)}
                onClick={() => choose(k)}
                label={d.label}
                hint={d.hint}
                dk={dk + ':' + d.id}
              />
              {onDelete && canDelete && canDelete(d.id) && (
                <button
                  type="button"
                  className="ms-del"
                  title={`Cancella «${d.label}» dall'elenco`}
                  aria-label={`Cancella ${d.label} dall'elenco`}
                  data-ms-del={dk + ':' + d.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(d.id);
                    if (inp.current) inp.current.focus();
                  }}
                >
                  <Ic n="trash" s={13} />
                </button>
              )}
            </div>
          );
        })}
        {canAdd && (
          <button
            type="button"
            className={cx('ms-addrow', hi === vis.length && 'hi')}
            onClick={() => choose(vis.length)}
            onMouseEnter={() => setHi(vis.length)}
            data-ms-addrow={dk}
          >
            <Ic n="plus" s={13} /> Aggiungi «{typed}»
          </button>
        )}
      </div>
    </div>
  );
}
export const Fld = ({ label, hint, children }) => (
  <label className="fld">
    <span>
      {label} {hint && <small>{hint}</small>}
    </span>
    {children}
  </label>
);
