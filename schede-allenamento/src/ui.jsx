// Pezzi di interfaccia condivisi: icone, menu, finestra (Modal), pulsanti a scelta, celle di testo e di numero, avviso.
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useGridCell } from './grid.jsx';

const P = {
  plus: 'M12 5v14|M5 12h14',
  x: 'M6 6l12 12|M18 6L6 18',
  trash: 'M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6|M10 11v6|M14 11v6',
  copy: 'M9 9h11v11H9z|M5 15H4V4h11v1',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  more: 'M5 12h.01|M12 12h.01|M19 12h.01',
  note: 'M4 4h16v12H8l-4 4V4z',
  lock: 'M6 11h12v9H6z|M8 11V8a4 4 0 0 1 8 0v3',
  undo: 'M9 14L4 9l5-5|M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5|M20 9H10a6 6 0 0 0 0 12h3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z|M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0',
  download: 'M12 3v12|M7 10l5 5 5-5|M5 21h14',
  upload: 'M12 15V3|M7 8l5-5 5 5|M5 21h14',
  check: 'M5 12l5 5 9-10',
  layers: 'M12 3l9 5-9 5-9-5 9-5z|M3 13l9 5 9-5',
  edit: 'M4 20h4L18 10l-4-4L4 16v4z|M13 7l4 4',
  arrowUp: 'M12 19V5|M5 12l7-7 7 7',
  arrowDown: 'M12 5v14|M19 12l-7 7-7-7',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M21 21l-5-5',
  reset: 'M3 12a9 9 0 1 0 3-6.7L3 8|M3 3v5h5',
  file: 'M6 3h8l4 4v14H6z|M14 3v4h4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1|M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  merge: 'M6 3v6a6 6 0 0 0 6 6h6|M18 9l3 3-3 3|M6 21v-3',
  split: 'M6 3v18|M18 3v18|M10 8h4|M10 16h4',
  sliders: 'M4 6h10|M18 6h2|M4 12h4|M12 12h8|M4 18h12|M20 18h0|M16 4v4|M8 10v4|M18 16v4',
  chart: 'M4 20V10|M10 20V4|M16 20v-7|M22 20H2',
  book: 'M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4V4z|M8 20V4',
  save: 'M5 3h12l3 3v15H5z|M8 3v6h8V3|M8 21v-7h8v7',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z',
  alert: 'M12 3l10 18H2L12 3z|M12 10v5|M12 18h.01',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 16v-5|M12 8h.01',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 7v5l3 2',
  grid: 'M4 4h7v7H4z|M13 4h7v7h-7z|M4 13h7v7H4z|M13 13h7v7h-7z',
  image: 'M4 5h16v14H4z|M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z|M4 17l5-5 4 4 3-3 4 4',
  folder: 'M3 6h6l2 2h10v11H3z',
  dumbbell: 'M6 7v10|M3 9.5v5|M18 7v10|M21 9.5v5|M6 12h12',
  trend: 'M3 17l6-6 4 4 8-8|M15 7h6v6',
};

export const Icon = ({ n, s = 16, ...r }) => {
  if (n === 'grip') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...r}>
        {[
          [9, 6],
          [15, 6],
          [9, 12],
          [15, 12],
          [9, 18],
          [15, 18],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="1.6" />
        ))}
      </svg>
    );
  }
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...r}
    >
      {(P[n] || '').split('|').map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
};

export function Menu({ trigger, children, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState(align);
  const ref = useRef(null);
  // se il menu uscirebbe dallo schermo (barra andata a capo, telefono) si apre dall'altro lato
  useLayoutEffect(() => {
    if (!open) {
      setSide(align);
      return;
    }
    const m = ref.current && ref.current.querySelector('.menu');
    if (!m) return;
    const r = m.getBoundingClientRect();
    if (r.left < 4 && side === 'right') setSide('left');
    else if (r.right > window.innerWidth - 4 && side === 'left') setSide('right');
  }, [open, side, align]);
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const k = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('keydown', k);
    };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      {React.cloneElement(trigger, {
        onClick: (e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        },
        'aria-haspopup': 'menu',
        'aria-expanded': open,
      })}
      {open && (
        <div className={'menu ' + side} role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}
export const MenuItem = ({ icon, children, onClick, danger, disabled }) => (
  <button
    type="button"
    role="menuitem"
    className={'mi' + (danger ? ' danger' : '')}
    disabled={disabled}
    onClick={onClick}
  >
    {icon ? <Icon n={icon} s={14} /> : <span style={{ width: 14 }} />}
    <span>{children}</span>
  </button>
);
export const MenuSep = () => <div className="msep" role="separator" />;

const modalStack = []; // finestre aperte, dalla più vecchia alla più recente: il tasto Esc chiude solo l'ultima
export function Modal({ title, onClose, children, wide, foot }) {
  const me = useRef({});
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const id = me.current;
    modalStack.push(id);
    const h = (e) => {
      if (e.key === 'Escape' && modalStack[modalStack.length - 1] === id) closeRef.current();
    };
    window.addEventListener('keydown', h);
    return () => {
      window.removeEventListener('keydown', h);
      const i = modalStack.indexOf(id);
      if (i >= 0) modalStack.splice(i, 1);
    };
  }, []);
  return (
    <div
      className="modal-back"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-h">
          <h3>{title}</h3>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Chiudi">
            <Icon n="x" />
          </button>
        </div>
        <div className="modal-b">{children}</div>
        {foot && <div className="modal-f">{foot}</div>}
      </div>
    </div>
  );
}

export const Seg = ({ value, onChange, options, small, label }) => (
  <div className={'seg' + (small ? ' sm' : '')} role="group" aria-label={label}>
    {options.map((o) => (
      <button
        type="button"
        key={String(o.v)}
        aria-pressed={value === o.v}
        className={value === o.v ? 'on' : ''}
        onClick={() => onChange(o.v)}
      >
        {o.l}
      </button>
    ))}
  </div>
);

// testo con salvataggio all'uscita dal campo (così l'annulla/ripeti ha passi sensati)
// grow: il riquadro di testo si allunga con il testo (come nella dieta), senza barra di scorrimento
export function TextCommit({
  value,
  onCommit,
  rows = 2,
  placeholder,
  multiline = true,
  className = '',
  grow = false,
  ...r
}) {
  const [v, setV] = useState(value || '');
  const [f, setF] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!f) setV(value || '');
  }, [value, f]);
  useEffect(() => {
    const el = ref.current;
    if (!grow || !multiline || !el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  }, [v, grow, multiline]);
  const El = multiline ? 'textarea' : 'input';
  return (
    <El
      ref={ref}
      className={'inp ' + className + (grow && multiline ? ' grow' : '')}
      value={v}
      rows={multiline ? (grow ? 1 : rows) : undefined}
      placeholder={placeholder}
      onFocus={() => setF(true)}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        setF(false);
        if (v !== (value || '')) onCommit(v);
      }}
      onKeyDown={
        !multiline
          ? (e) => {
              if (e.key === 'Enter') e.target.blur();
            }
          : undefined
      }
      {...r}
    />
  );
}

// cella numerica/testuale con parsing; "ov" = modificato a mano solo in una scheda (puntino arancione),
// "fx" = scritto a mano per tutte le schede, al posto del tipo di esercizio (puntino verde)
export function Cell({
  text,
  onCommit,
  parse,
  ov,
  fx,
  onReset,
  w = 70,
  label,
  title,
  className = '',
  inputMode,
  grid,
  act,
  placeholder,
  resetTitle,
}) {
  // nella griglia della seduta (grid.jsx): selezione di più celle, copia e incolla da Excel, frecce su/giù
  const gc = useGridCell(
    grid,
    () => text,
    (s) => {
      const p = parse(String(s));
      return p === null || p === undefined || Number.isNaN(p) ? null : act ? act(p) : null;
    },
  );
  const [v, setV] = useState(text);
  const [f, setF] = useState(false);
  const skip = useRef(false);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (!f) setV(text);
  }, [text, f]);
  const commit = () => {
    setF(false);
    if (skip.current) {
      skip.current = false;
      setV(text);
      return;
    }
    if (v === text) return;
    const p = parse(v);
    if (p === null || p === undefined || Number.isNaN(p)) {
      setV(text);
      setBad(true);
      setTimeout(() => setBad(false), 700);
      return;
    }
    onCommit(p);
  };
  return (
    <div
      className={
        'cell' +
        (ov ? ' ov' : '') +
        (fx && !ov ? ' fx' : '') +
        (bad ? ' bad' : '') +
        (gc.selected ? ' gsel' : '') +
        ' ' +
        className
      }
      style={{ width: w }}
      title={title}
      {...gc.props}
    >
      <input
        value={v}
        inputMode={inputMode}
        aria-label={label}
        placeholder={placeholder}
        onChange={(e) => setV(e.target.value)}
        onFocus={(e) => {
          setF(true);
          e.target.select();
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            skip.current = true;
            e.target.blur();
            return;
          }
          if (gc.move && (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            e.target.blur();
            gc.move(e.key === 'ArrowUp' ? -1 : 1);
            return;
          }
          if (e.key === 'Enter') e.target.blur();
        }}
      />
      {ov && (
        <button
          type="button"
          className="ovdot"
          aria-label="Torna al valore della progressione"
          title={
            resetTitle || 'Modificato a mano solo in questa scheda — clic per tornare al valore della progressione'
          }
          onClick={onReset}
        />
      )}
      {fx && !ov && (
        <button
          type="button"
          className="ovdot fxdot"
          aria-label="Torna al valore del tipo di esercizio"
          title="Scritto da te: vale per tutte le schede — clic per tornare al valore del tipo di esercizio"
          onClick={onReset}
        />
      )}
    </div>
  );
}

export const Chip = ({ children, tone = '', title, onClick, on }) =>
  onClick ? (
    <button
      type="button"
      title={title}
      className={'chip ' + tone + (on ? ' on' : '')}
      onClick={onClick}
      aria-pressed={on}
    >
      {children}
    </button>
  ) : (
    <span title={title} className={'chip ' + tone}>
      {children}
    </span>
  );

export function Toast({ msg }) {
  return msg ? (
    <div className="toast" role="status">
      {msg}
    </div>
  ) : null;
}

export const fmtNum = (n) => (Math.round(n * 10) / 10).toString().replace('.', ',');
export const cx = (...a) => a.filter(Boolean).join(' ');
