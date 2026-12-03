// Menu del programma: si apre cliccando il nome «Software Coach» in alto a sinistra e porta alle sezioni
// (Profilo, Pazienti, Agenda, Libreria, Marketing, Fatturato, Cestino), ai dati e copie di sicurezza e alla guida.
import React, { useState, useEffect, useRef } from 'react';
import { Ic, cx } from './ui.jsx';
import { Brand } from './Setup.jsx';

export const SECTIONS = [
  { id: 'profile', label: 'Profilo', icon: 'user', desc: 'I tuoi dati e gli studi in cui lavori' },
  { id: 'home', label: 'Pazienti', icon: 'users', desc: 'Elenco e cartelle dei pazienti' },
  {
    id: 'agenda',
    label: 'Agenda',
    icon: 'calendar',
    desc: 'Appuntamenti, visite e controlli (anche con Google Calendar)',
  },
  { id: 'lib', label: 'Libreria', icon: 'book', desc: 'Protocolli, alimenti ed esercizi' },
  { id: 'mkt', label: 'Marketing', icon: 'target', desc: 'Da dove arrivano i pazienti, per studio' },
  { id: 'fatt', label: 'Fatturato', icon: 'euro', desc: 'Incassi, tasse, spese e netto' },
  { id: 'trash', label: 'Cestino', icon: 'trash', desc: 'Piani eliminati: si ripristinano entro 15 giorni' },
];

// section: id della sezione in cui sei (anche dentro una cartella o un piano)
export function AppMenu({ section, onGo, onData, onGuide, warnData }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const pop = useRef(null);
  const cur = SECTIONS.find((s) => s.id === section);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    const esc = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        const b = box.current && box.current.querySelector('.brand');
        if (b) b.focus();
      }
    };
    const blur = () => setOpen(false); // clic dentro dieta o allenamento (riquadri): il menu si chiude
    document.addEventListener('mousedown', out);
    window.addEventListener('keydown', esc, true);
    window.addEventListener('blur', blur);
    const first =
      pop.current &&
      (pop.current.querySelector('[aria-current="page"]') || pop.current.querySelector('[role="menuitem"]'));
    if (first) first.focus();
    return () => {
      document.removeEventListener('mousedown', out);
      window.removeEventListener('keydown', esc, true);
      window.removeEventListener('blur', blur);
    };
  }, [open]);
  const move = (e) => {
    const items = [...(pop.current ? pop.current.querySelectorAll('[role="menuitem"]') : [])];
    const i = items.indexOf(document.activeElement);
    let j = null;
    if (e.key === 'ArrowDown') j = (i + 1) % items.length;
    else if (e.key === 'ArrowUp') j = (i - 1 + items.length) % items.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = items.length - 1;
    if (j != null && items[j]) {
      e.preventDefault();
      items[j].focus();
    }
  };
  const go = (fn) => {
    setOpen(false);
    fn();
  };
  return (
    <div className="appnav" ref={box}>
      <button
        type="button"
        className={cx('brand', open && 'open')}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        data-nav-menu
        data-tour="nav-menu"
        title="Menu: Profilo, Pazienti, Agenda, Libreria, Marketing, Fatturato"
      >
        <Brand s={28} />
        <span className="brand-t">
          <b>Software Coach</b>
          <small>{cur ? cur.label : 'Menu'}</small>
        </span>
        <Ic n="chevron" s={15} />
      </button>
      {open && (
        <div className="appmenu" role="menu" aria-label="Sezioni del programma" ref={pop} onKeyDown={move}>
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="menuitem"
              className={cx('am-it', s.id === section && 'on')}
              aria-current={s.id === section ? 'page' : undefined}
              onClick={() => go(() => onGo(s.id))}
              data-go={s.id}
            >
              <span className="am-ic">
                <Ic n={s.icon} s={17} />
              </span>
              <span className="am-t">
                <b>{s.label}</b>
                <small>{s.desc}</small>
              </span>
            </button>
          ))}
          <div className="menu-sep" />
          <button type="button" role="menuitem" className="am-it small" onClick={() => go(onData)} data-go="dati">
            <span className="am-ic">
              <Ic n="shield" s={16} />
            </span>
            <span className="am-t">
              <b>Dati e copie di sicurezza</b>
              {warnData ? (
                <small className="warn">Modifiche non ancora salvate in un file</small>
              ) : (
                <small>Salva o ripristina una copia</small>
              )}
            </span>
          </button>
          <button type="button" role="menuitem" className="am-it small" onClick={() => go(onGuide)} data-go="guida">
            <span className="am-ic">
              <Ic n="info" s={16} />
            </span>
            <span className="am-t">
              <b>Guida</b>
              <small>Spiegazione passo passo di questa pagina</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
