// Ricerca alimenti con elenco a comparsa: usata dalle righe del piano (rows.jsx) e dalle celle del piano settimanale (week.jsx).
import { React, useState, useRef, useEffect } from '../react-shim.js';
import { displayName, fmtNum } from '../engine.js';
import { norm } from '../text.js';
import { foodConflicts, worst } from '../constraints.js';

// Cerca nel database ignorando maiuscole e accenti: prima i nomi che iniziano con il testo, poi quelli con una parola che inizia così.
// Con vincoli dell'anamnesi (avoid) gli alimenti in conflitto passano in fondo e portano il motivo.
function searchFoods(foods, q, variant, avoid, limit = 8) {
  const toks = norm(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  const out = [];
  for (const f of foods) {
    const dn = displayName(f, variant).name;
    const hay = norm(f.name + ' ' + dn + ' ' + (f.cat || ''));
    if (!toks.every((t) => hay.includes(t))) continue;
    const n = norm(f.name);
    let s = 0;
    if (n.startsWith(toks[0])) s -= 10;
    else if (n.split(/[\s(/]/).some((w) => w.startsWith(toks[0]))) s -= 5;
    s += n.length / 100;
    const cf = avoid ? foodConflicts(f, avoid, variant) : [];
    const w = worst(cf);
    if (w === 'hard') s += 1000;
    else if (w === 'soft') s += 100;
    out.push([s, f, cf]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.slice(0, limit).map((x) => Object.assign(Object.create(x[1]), { _cf: x[2] }));
}

const LIST_H = 8 * 38 + 8; // altezza massima dell'elenco (8 voci): serve a decidere se aprirlo sopra o sotto il campo

// Campo di testo con elenco dei risultati.
//  shown      testo mostrato quando non si sta scrivendo (il valore attuale, così non resta mai un'istantanea vecchia)
//  onPick     scelto un alimento del database · onFree: testo libero che non corrisponde a nessun alimento
//  onClear    (facoltativo) campo svuotato · onDone: (facoltativo) dopo la scelta o la conferma con Invio (es. passare alla cella dopo)
//  badge      elemento mostrato accanto al campo (es. avviso «non collegato al database»)
//  inputProps attributi in più per l'input (i test e gli spostamenti con la tastiera li usano per ritrovarlo)
export function FoodSearchInput({
  db,
  variant,
  avoid,
  className,
  shown,
  placeholder = 'Cerca un alimento…',
  inputProps,
  autoFocus,
  stopEscape,
  badge,
  onPick,
  onFree,
  onClear,
  onDone,
  onEmpty,
}) {
  // text === null: nessuna modifica in corso
  const [text, setText] = useState(null);
  const [hi, setHi] = useState(0);
  const [box, setBox] = useState(null);
  const ref = useRef(null);
  const tRef = useRef(null);
  tRef.current = text;
  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus();
  }, []);
  const editing = text !== null;
  const matches = editing ? searchFoods(db.foods, text, variant, avoid) : [];
  const place = () => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setBox({
      left: r.left,
      top: r.bottom + LIST_H > window.innerHeight ? Math.max(8, r.top - LIST_H - 2) : r.bottom + 2,
      width: Math.max(r.width, 340),
    });
  };
  const done = () => setTimeout(() => onDone && onDone(), 0);
  const commit = (t) => {
    if (t === null) return;
    const v = t.trim();
    if (v === '') {
      if (shown && onClear) onClear();
    } else if (norm(v) !== norm(shown)) {
      const ex = db.foods.find((f) => norm(f.name) === norm(v) || norm(displayName(f, variant).name) === norm(v));
      if (ex) onPick(ex);
      else onFree(v);
    }
    setText(null);
  };
  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 2 + 'px';
    }
  });
  const pick = (f) => {
    onPick(db.byId.get(f.id) || f);
    setText(null);
    done();
  };
  return (
    <div className={className}>
      <textarea
        ref={ref}
        rows={1}
        className="fit"
        spellCheck={false}
        {...inputProps}
        value={editing ? text : shown}
        placeholder={placeholder}
        aria-label="Alimento"
        onFocus={(e) => {
          setHi(0);
          place();
          e.target.select();
        }}
        onChange={(e) => {
          setText(e.target.value);
          setHi(0);
          place();
        }}
        onBlur={() =>
          setTimeout(() => {
            if (ref.current && document.activeElement !== ref.current && tRef.current !== null) commit(tRef.current);
          }, 130)
        }
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHi((h) => Math.min(h + 1, matches.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHi((h) => Math.max(h - 1, 0));
          } else if (e.key === 'Enter' || e.key === 'Tab') {
            if (editing && text.trim() !== '' && norm(text) !== norm(shown) && matches[hi]) {
              e.preventDefault();
              pick(matches[hi]);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (onEmpty && !shown && (text === null || text.trim() === '')) {
                setText(null);
                setTimeout(onEmpty, 0); // riga vuota: Invio passa al pasto successivo
                return;
              }
              commit(text);
              done();
            }
          } else if (e.key === 'Escape') {
            if (stopEscape) e.stopPropagation();
            setText(null);
            ref.current.blur();
          }
        }}
      />
      {badge}
      {editing && text !== '' && matches.length > 0 && box && (
        <ul className="ac" style={{ left: box.left, top: box.top, width: box.width }} role="listbox">
          {matches.map((f, i) => (
            <li
              key={f.id}
              role="option"
              aria-selected={i === hi}
              className={i === hi ? 'on' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(f);
              }}
              onMouseEnter={() => setHi(i)}
            >
              <span className="ac-n">{displayName(f, variant).name}</span>
              {f._cf && f._cf.length > 0 && (
                <span className={'ac-w ' + worst(f._cf)} title={f._cf.map((c) => c.why).join(' · ')}>
                  {worst(f._cf) === 'hard' ? 'non adatto' : 'da verificare'}: {f._cf[0].why}
                </span>
              )}
              <span className="ac-c">{f.cat}</span>
              <span className="ac-k">{fmtNum(f.per100.kcal, 0)} kcal</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
