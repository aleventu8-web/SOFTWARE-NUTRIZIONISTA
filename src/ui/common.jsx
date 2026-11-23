// Elementi di interfaccia condivisi: contesto del documento (Ctx), icone, menu a comparsa, campo di testo che si adatta, avviso (Toast) e finestra (Modal).
import { React, useState, useEffect, useRef, useLayoutEffect, createContext } from '../react-shim.js';

export const Ctx = createContext(null);

const P = {
  grip: 'M9 5h2v2H9zM13 5h2v2h-2zM9 11h2v2H9zM13 11h2v2h-2zM9 17h2v2H9zM13 17h2v2h-2z',
  plus: 'M12 5v14M5 12h14',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  up: 'M6 14l6-6 6 6',
  down: 'M6 10l6 6 6-6',
  x: 'M6 6l12 12M18 6L6 18',
  chev: 'M9 6l6 6-6 6',
  check: 'M5 12l5 5 9-10',
  eyeoff:
    'M3 3l18 18M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 8.5 4.5 9.5 6a14 14 0 0 1-3.2 3.6M6.3 7.6A14 14 0 0 0 2.5 12C3.500 13.500 7 18 12 18c1.500 0 2.800-.4 4-.9',
  eye: 'M2.500 12C3.500 10.500 7 6 12 6s8.500 4.500 9.500 6c-1 1.500-4.500 6-9.500 6S3.500 13.500 2.500 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  pin: 'M12 3v10M8 7l4-4 4 4M7 13h10M12 13v8',
  warn: 'M12 4l9 16H3zM12 10v4M12 17v.5',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12',
  redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0 0 12',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5',
  db: 'M5 6c0-1.500 3-3 7-3s7 1.500 7 3-3 3-7 3-7-1.500-7-3zM5 6v12c0 1.500 3 3 7 3s7-1.500 7-3V6M5 12c0 1.500 3 3 7 3s7-1.500 7-3',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-5M12 8h.01',
  link: 'M10 14a4 4 0 0 0 5.600 0l3-3a4 4 0 0 0-5.600-5.600l-1 1M14 10a4 4 0 0 0-5.600 0l-3 3a4 4 0 0 0 5.600 5.600l1-1',
  refresh: 'M20 11a8 8 0 0 0-14-4M4 4v4h4M4 13a8 8 0 0 0 14 4M20 20v-4h-4',
  mix: 'M12 3a9 9 0 1 0 9 9h-9zM15 3.600A9 9 0 0 1 20.400 9H15z',
  unlink: 'M9 15l-1.500 1.500a3.500 3.500 0 0 1-5-5L5 8.500M15 9l1.500-1.500a3.500 3.500 0 0 1 5 5L19 15.500M4 4l16 16',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  swap: 'M5 9h13l-3-3M19 15H6l3 3',
  lib: 'M4 5h4v14H4zM10 5h4v14h-4zM16 6l4-1 2 14-4 1z',
  cart: 'M3 4h2l2.500 11h10.500l2-8H6.500M9.500 20h.01M17 20h.01',
};
export const Ic = ({ n, s = 16, sw = 1.7, cls = '' }) => (
  <svg
    className={'ic ' + cls}
    width={s}
    height={s}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={sw}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={P[n]} />
  </svg>
);

// piccolo menu a comparsa (si chiude cliccando fuori o con Esc)
export function Menu({ trigger, items, align = 'right', title, cls = '', btn = 'icon-btn' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useEffect(() => {
    if (!open) return;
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
  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const mw = 260,
      mh = Math.min(420, 36 * items.length + 16);
    const left =
      align === 'right'
        ? Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw))
        : Math.max(8, Math.min(window.innerWidth - mw - 8, r.left));
    const top = r.bottom + mh + 12 > window.innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4;
    setPos({ left, top });
  }, [open]);
  return (
    <span className={'menu ' + cls} ref={ref}>
      <button
        type="button"
        className={btn}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open && pos && (
        <div className="menu-pop" role="menu" style={{ left: pos.left, top: pos.top }}>
          {items.filter(Boolean).map((it, i) =>
            it.sep ? (
              <div key={i} className="menu-sep" />
            ) : it.head ? (
              <div key={i} className="menu-head">
                {it.head}
              </div>
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                className={'menu-item' + (it.danger ? ' danger' : '')}
                disabled={it.disabled}
                onClick={() => {
                  setOpen(false);
                  it.onClick && it.onClick();
                }}
              >
                {it.icon && <Ic n={it.icon} s={15} />}
                <span>{it.label}</span>
                {it.checked != null && (
                  <span className="menu-check">{it.checked ? <Ic n="check" s={14} /> : null}</span>
                )}
                {it.hint && <kbd>{it.hint}</kbd>}
              </button>
            ),
          )}
        </div>
      )}
    </span>
  );
}

export function AutoTextarea({ value, onChange, className = '', placeholder, rows = 1, onKeyDown, id }) {
  const r = useRef(null);
  const fit = () => {
    const el = r.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 2 + 'px';
    }
  };
  useLayoutEffect(fit, [value]);
  useEffect(() => {
    // dopo il caricamento del font e ai cambi di larghezza l'altezza va ricalcolata
    let t;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    const ro =
      typeof ResizeObserver !== 'undefined' && r.current
        ? new ResizeObserver(() => {
            clearTimeout(t);
            t = setTimeout(fit, 30);
          })
        : null;
    if (ro) ro.observe(r.current.parentElement || r.current);
    return () => {
      clearTimeout(t);
      if (ro) ro.disconnect();
    };
  }, []);
  return (
    <textarea
      id={id}
      ref={r}
      rows={rows}
      className={'auto-ta ' + className}
      value={value || ''}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      spellCheck
    />
  );
}

export function Toast({ msg }) {
  return msg ? (
    <div className="toast" role="status">
      {msg}
    </div>
  ) : null;
}

export function Modal({ title, onClose, children, wide, foot }) {
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  return (
    <div
      className="modal-back"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} title="Chiudi">
            <Ic n="x" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}
