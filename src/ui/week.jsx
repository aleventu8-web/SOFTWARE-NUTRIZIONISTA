import { React, useState, useMemo, useRef, useEffect, useLayoutEffect } from '../react-shim.js';
import { Ic, Modal, Menu, norm } from './common.jsx';
import { searchFoods } from './rows.jsx';
import { displayName, fmtNum, plural, unitInfo, parseQty } from '../engine.js';
import {
  DAYS,
  DAYS_S,
  weekStats,
  weekOps,
  weekSigOf,
  buildModel,
  lineParts,
  lineLabel,
  lineGrams,
  lineKcal,
  altsForLine,
  optionsOfSlot,
  newLine,
  tidy,
  fullPortion,
  shareOf,
} from '../week.js';
import { FQ, FAMS, GROUPS, groupOf, newItem, itemsOfGroup, defaultWdb } from '../weekdb.js';

const BAR_H = 84;
const STATUS = { ok: 'ok', low: 'sotto', high: 'sopra', warn: 'da rivedere' };
const rangeText = (r) => (r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`);
const cellKcal = (db, cell) => (cell ? cell.lines.reduce((s, l) => s + lineKcal(db, l), 0) : 0);
// unità "canonica" di una riga (la riga mostra il plurale: "uova" → "uovo")
const canon = (food, u) => {
  const x = food && (food.units || []).find((z) => z.name === u || z.plural === u);
  return x ? x.name : u === 'ml' ? 'ml' : 'g';
};

// ---------------------------------------------------------------- stato iniziale: nessun piano settimanale
function WeekEmpty({ doc, db, calc, wdb, onCreate, onDb, gen }) {
  const n = useMemo(() => {
    try {
      return buildModel(doc, db, calc, wdb).slots.length;
    } catch (e) {
      return 0;
    }
  }, [doc.plan, doc.variant, db, wdb]);
  return (
    <div className="work wk-work wk-solo">
      <main className="wk-main">
        <div className="wk-empty">
          <span className="wk-empty-ic">
            <Ic n="calendar" s={30} sw={1.5} />
          </span>
          <h2>Piano settimanale</h2>
          <p>
            Distribuisce il piano sui 7 giorni con <b>alimenti specifici</b> al posto dei gruppi di scambio, rispettando
            i <b>pasti</b>, le <b>grammature</b> e le <b>frequenze</b> settimanali del protocollo (carne rossa, pesce,
            uova, legumi…). Poi puoi modificare ogni cella e scaricare un PDF che sta in <b>una pagina</b>, senza note.
          </p>
          {n > 0 ? (
            <>
              <button className="btn primary big" data-week-create disabled={gen} onClick={onCreate}>
                <Ic n="calendar" s={16} /> {gen ? 'Creo la settimana…' : 'Crea piano settimanale'}
              </button>
              <button className="btn" data-wdb-open onClick={onDb}>
                <Ic n="list" s={14} /> Alimenti del piano settimanale…
              </button>
              <p className="wk-empty-sub">
                Pasta, pane, riso, patate, gnocchi, pesci, carni… con la frequenza con cui il piano li usa: li scegli tu
                nel database.
              </p>
            </>
          ) : (
            <p className="wk-empty-warn" role="status">
              Questo piano non contiene pasti da distribuire sulla settimana (solo indicazioni generali). Aggiungi
              almeno un pasto con degli alimenti nella vista Professionista.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------- nome alimento con ricerca nel database
function NameField({ line, db, variant, onPick, onFree, autoFocus, placeholder = 'Cerca un alimento…' }) {
  const [text, setText] = useState(null);
  const [hi, setHi] = useState(0);
  const [box, setBox] = useState(null);
  const ref = useRef(null);
  const tRef = useRef(null);
  tRef.current = text;
  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus();
  }, []);
  const shown = line.n || '';
  const editing = text !== null;
  const matches = editing ? searchFoods(db.foods, text, variant) : [];
  const place = () => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const h = 8 * 38 + 8;
    setBox({
      left: r.left,
      top: r.bottom + h > window.innerHeight ? Math.max(8, r.top - h - 2) : r.bottom + 2,
      width: Math.max(r.width, 340),
    });
  };
  const commit = (t) => {
    if (t === null) return;
    const v = t.trim();
    if (v !== '' && norm(v) !== norm(shown)) {
      const ex = db.foods.find((f) => norm(f.name) === norm(v) || norm(displayName(f, variant).name) === norm(v));
      if (ex) onPick(ex);
      else onFree(v);
    }
    setText(null);
  };
  return (
    <div className={'wk-name' + (line.q != null && !line.f ? ' unlinked' : '')}>
      <input
        ref={ref}
        data-line-name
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
              onPick(matches[hi]);
              setText(null);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              commit(text);
            }
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setText(null);
            ref.current.blur();
          }
        }}
      />
      {line.q != null && !line.f && (
        <span
          className="chip-warn"
          title="Non collegato al database: calorie non calcolate. Scrivi per cercare un alimento."
        >
          <Ic n="warn" s={13} />
        </span>
      )}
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
                onPick(f);
                setText(null);
              }}
              onMouseEnter={() => setHi(i)}
            >
              <span className="ac-n">{displayName(f, variant).name}</span>
              <span className="ac-c">{f.cat}</span>
              <span className="ac-k">{fmtNum(f.per100.kcal, 0)} kcal</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- quantità: "80", "80 g", "2 uova", testo libero ("a piacere")
function QtyField({ line, food, onPatch, pct }) {
  const [text, setText] = useState(null);
  const [err, setErr] = useState('');
  const skip = useRef(false); // Invio/Esc tolgono il fuoco: il blur non deve confermare una seconda volta
  const shown = line.q != null ? `${fmtNum(line.q, 2)} ${line.u || 'g'}` : line.t || '';
  const commit = (t) => {
    setText(null);
    const v = (t || '').trim();
    if (v === shown) {
      setErr('');
      return;
    }
    if (v === '') {
      setErr('');
      onPatch({ q: null, t: '' });
      return;
    }
    const p = parseQty(v, food, canon(food, line.u));
    if (p.ok && !p.empty) {
      const u = p.unit;
      const pu = u === 'g' ? 1 : (food ? unitInfo(food, u).grams : 1) || 1;
      setErr('');
      onPatch({
        q: Math.round(p.qty * 100) / 100,
        u: u === 'g' || u === 'ml' ? u : plural(food, u, p.qty),
        pu,
        t: undefined,
      });
    } else if (!/^[\d.,/]/.test(v)) {
      setErr('');
      onPatch({ q: null, t: v });
    } // testo libero
    else {
      setErr(p.error || 'Quantità non riconosciuta');
      setText(v);
    }
  };
  return (
    <div className={'wk-qty' + (err ? ' bad' : '') + (pct != null ? ' has-pct' : '')}>
      <input
        data-line-qty
        value={text !== null ? text : shown}
        aria-label="Quantità"
        placeholder="qtà"
        title="Es. 80, 80 g, 2 uova, a piacere"
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value);
          setErr('');
        }}
        onBlur={() => {
          if (skip.current) {
            skip.current = false;
            return;
          }
          if (text !== null) commit(text);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            skip.current = true;
            commit(text !== null ? text : shown);
            e.target.blur();
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            skip.current = true;
            setText(null);
            setErr('');
            e.target.blur();
          }
        }}
      />
      {pct != null && (
        <span className="wk-pct num" data-line-pct title="Quota della porzione intera di questo alimento">
          {pct}%
        </span>
      )}
      {err && (
        <span className="qty-err" role="alert">
          {err}
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- elenco con ricerca (sostituisci con… / aggiungi in proporzione)
function AltPicker({ alts, onPick, title, head, icon, attrs, isOn }) {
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

// ---------------------------------------------------------------- finestra di modifica di una cella (giorno × pasto)
function CellEditor({ doc, db, calc, edit, onGen, onRegram, wdb, slotId, day, onClose }) {
  const week = doc.week;
  const meal = week && week.meals.find((m) => m.id === slotId);
  const cell = week && week.cells[slotId] && week.cells[slotId][day];
  const variant = doc.variant;
  const [focusId, setFocusId] = useState(null);
  const options = useMemo(
    () => (cell ? optionsOfSlot(doc, db, calc, slotId, wdb) : []),
    [doc.plan, doc.variant, db, slotId, !!cell, wdb],
  );
  const bxKey = cell ? cell.lines.map((l) => l.bx || '').join(',') : '';
  const groups = useMemo(() => {
    const out = {};
    if (cell) for (const l of cell.lines) if (l.bx && !out[l.bx]) out[l.bx] = altsForLine(doc, db, calc, l, wdb);
    return out;
  }, [doc.plan, doc.variant, db, bxKey, wdb]);
  useEffect(() => {
    if (!cell) onClose();
  }, [!!cell]);
  if (!cell || !meal) return null;
  const key = `wk-${slotId}-${day}`;
  const patch = (id, p, k) => edit(weekOps.patchLine(slotId, day, id, p), k || `${key}-${id}`);
  const hasEmpty = cell.lines.some((l) => !((l.n && l.n.trim()) || l.q != null || (l.t && l.t.trim())));
  const close = () => {
    if (hasEmpty) edit(weekOps.prune(slotId, day));
    onClose();
  }; // le righe rimaste vuote si tolgono alla chiusura
  const pick = (l, f) => {
    const g = lineGrams(l);
    const grams = g > 0 ? g : l.q != null ? l.q : 100;
    patch(
      l.id,
      {
        f: f.id,
        n: tidy(displayName(f, variant).name),
        q: Math.round(grams * 10) / 10,
        u: 'g',
        pu: 1,
        t: undefined,
        gx: undefined,
      },
      `${key}-${l.id}-n`,
    );
  };
  const seen = new Set();
  const names = (ls) => ls.map((x) => norm(x.n || '')).join('+');
  const curNames = (bx) => names(cell.lines.filter((x) => x.bx === bx && !x.mx)); // l'alternativa in uso porta la spunta (si confrontano gli alimenti, non i grammi: i grammi si possono aver cambiato)
  const single = (a) => a.lines.length === 1 && a.lines[0].q != null;
  const nm = (a) => norm(a.lines[0].n);
  const mixLast = {};
  cell.lines.forEach((l, i) => {
    if (l.mx) mixLast[l.mx] = i;
  });
  return (
    <Modal
      wide
      title={`${DAYS[day]} · ${meal.title}`}
      onClose={close}
      foot={
        <>
          <span className="wk-cellk muted">
            ≈ <b className="num">{fmtNum(cellKcal(db, cell), 0)}</b> kcal · solo per te, non compare nel PDF
          </span>
          <span className="grow" />
          <button
            className="btn"
            data-cell-regram
            title="Stessi alimenti: le quantità tornano a quelle del protocollo (le proporzioni restano)"
            onClick={() => onRegram({ slot: slotId, day }, 'Grammature della cella ricalcolate')}
          >
            <Ic n="refresh" s={14} /> Ricalcola grammature
          </button>
          <button
            className="btn"
            data-cell-regen
            onClick={() => onGen({ cell: { d: day, id: slotId } }, 'Cella rigenerata')}
          >
            <Ic n="refresh" s={14} /> Rigenera questa cella
          </button>
          <button className="btn primary" data-cell-done onClick={close}>
            Fine
          </button>
        </>
      }
    >
      {options.length > 1 && (
        <div className="wk-opts">
          <span className="eyebrow">Opzione del protocollo</span>
          <div className="wk-opt-list">
            {options.map((o, i) => (
              <button
                key={o.id}
                data-cell-opt={o.id}
                className={'btn tiny' + (cell.o === o.id ? ' on' : '')}
                onClick={() => {
                  if (cell.o !== o.id)
                    onGen({ cell: { d: day, id: slotId, opt: o.id } }, `Opzione ${String.fromCharCode(65 + i)}`);
                }}
              >
                {String.fromCharCode(65 + i)}
                {o.title ? ` · ${o.title}` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      <ul className="wk-lines">
        {cell.lines.map((l, i) => {
          const food = l.f ? db.byId.get(l.f) : null;
          const first = l.bx && !seen.has(l.bx);
          if (l.bx) seen.add(l.bx);
          const alts = l.bx ? groups[l.bx] || [] : [];
          const inGroup = cell.lines.filter((x) => x.bx === l.bx);
          const used = new Set(inGroup.map((x) => norm(x.n || '')));
          const own = l.q != null && (alts.some((a) => single(a) && nm(a) === norm(l.n)) || !!l.f); // vale anche per un alimento scelto a mano o tolto dal database: la porzione intera è la quantità attuale
          const mixAlts =
            own && (l.mx || inGroup.length === 1) ? alts.filter((a) => single(a) && !used.has(nm(a))) : [];
          const swapAlts = l.mx
            ? alts.filter((a) => single(a) && (nm(a) === norm(l.n) || !used.has(nm(a))))
            : first
              ? alts
              : [];
          const pct = l.mx ? Math.round(shareOf(l) * 100) : null;
          return (
            <React.Fragment key={l.id}>
              <li className={'wk-ln' + (l.mx ? ' mixed' : '')} data-line={l.id} data-mixed={l.mx ? '1' : undefined}>
                <NameField
                  line={l}
                  db={db}
                  variant={variant}
                  autoFocus={focusId === l.id}
                  onPick={(f) => pick(l, f)}
                  onFree={(t) => patch(l.id, { n: t, f: null }, `${key}-${l.id}-n`)}
                />
                <QtyField line={l} food={food} pct={pct} onPatch={(p) => patch(l.id, p, `${key}-${l.id}-q`)} />
                <span className="wk-ln-act">
                  {mixAlts.length ? (
                    <AltPicker
                      alts={mixAlts}
                      icon="mix"
                      title="Aggiungi un altro alimento in proporzione (es. ½ pasta + ½ pane)"
                      head="Aggiungi in proporzione"
                      attrs={{ 'data-line-mix': '' }}
                      onPick={(a) =>
                        edit(weekOps.mixAdd(slotId, day, l.id, a.lines[0], l.mx ? l.rf : fullPortion(alts, l)))
                      }
                    />
                  ) : (
                    <span className="icon-btn ghost" aria-hidden="true" />
                  )}
                  {swapAlts.length > 1 ? (
                    <AltPicker
                      alts={swapAlts}
                      icon="swap"
                      title="Cambia con un'alternativa del protocollo"
                      head="Alternative del protocollo (stessa fonte)"
                      attrs={{ 'data-line-swap': '' }}
                      isOn={(a) => (l.mx ? nm(a) === norm(l.n) : names(a.lines) === curNames(l.bx))}
                      onPick={(a) =>
                        l.mx
                          ? edit(weekOps.swapLine(slotId, day, l.id, a.lines))
                          : edit(weekOps.replaceGroup(slotId, day, l.bx, a.lines))
                      }
                    />
                  ) : (
                    <span className="icon-btn ghost" aria-hidden="true" />
                  )}
                  <button
                    className="icon-btn"
                    data-line-del
                    title="Togli questa riga"
                    onClick={() => edit(weekOps.removeLine(slotId, day, l.id))}
                  >
                    <Ic n="trash" s={15} />
                  </button>
                </span>
              </li>
              {l.mx && mixLast[l.mx] === i && (
                <li className="wk-mixnote" data-mixnote>
                  <Ic n="mix" s={13} />
                  <span>
                    Porzione in proporzione: se cambi i grammi di un alimento, gli altri si ricalcolano e la somma resta
                    una porzione.
                  </span>
                  <button
                    className="btn tiny"
                    data-mix-unlink
                    title="Le quantità restano, ma ogni riga diventa indipendente"
                    onClick={() => edit(weekOps.unmix(slotId, day, l.mx))}
                  >
                    <Ic n="unlink" s={12} /> Scollega
                  </button>
                </li>
              )}
            </React.Fragment>
          );
        })}
        {!cell.lines.length && <li className="muted wk-none">Nessun alimento in questa cella.</li>}
      </ul>
      <div>
        <button
          className="btn tiny"
          data-line-add
          onClick={() => {
            const nl = newLine({ n: '', q: null, t: '' });
            setFocusId(nl.id);
            edit(weekOps.addLine(slotId, day, nl));
          }}
        >
          <Ic n="plus" s={13} /> Aggiungi alimento
        </button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- database degli alimenti del piano settimanale
const VAR_NAME = { sl: 'senza lattosio', sg: 'senza glutine', rf: 'reflusso', fm: 'FODMAP', ck: 'chetogenica' };
const varText = (it) =>
  it.only
    ? 'solo ' + it.only.map((v) => VAR_NAME[v] || v).join(' / ')
    : it.not
      ? 'non per ' + it.not.map((v) => VAR_NAME[v] || v).join(' / ')
      : '';
function WeekDbEditor({ db, wdb, setWdb, variant, onClose }) {
  const [gk, setGk] = useState('cereali');
  const [q, setQ] = useState('');
  const [conf, setConf] = useState(false);
  const [name, setName] = useState('');
  const g = groupOf(gk);
  const s = norm(q).trim();
  const rows = s
    ? wdb.items.filter((x) => norm(x.n + ' ' + ((groupOf(x.g) || {}).label || '')).includes(s))
    : itemsOfGroup(wdb, gk);
  const upd = (id, p) => setWdb({ ...wdb, items: wdb.items.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const del = (id) => setWdb({ ...wdb, items: wdb.items.filter((x) => x.id !== id) });
  const add = () => {
    const n = name.trim();
    if (!n) return;
    setWdb({ ...wdb, items: [...wdb.items, newItem(gk, n)] });
    setName('');
  };
  const defOf = (k) => defaultWdb().items.filter((x) => x.g === k);
  const groupChanged =
    JSON.stringify(itemsOfGroup(wdb, gk).map(({ id, ...r }) => r)) !==
    JSON.stringify(defOf(gk).map(({ id, ...r }) => r));
  const restoreGroup = () =>
    setWdb({ ...wdb, items: GROUPS.flatMap((x) => (x.k === gk ? defOf(gk) : itemsOfGroup(wdb, x.k))) });
  useEffect(() => {
    if (!conf) return;
    const t = setTimeout(() => setConf(false), 4000);
    return () => clearTimeout(t);
  }, [conf]);
  return (
    <Modal
      wide
      title="Alimenti del piano settimanale"
      onClose={onClose}
      foot={
        <>
          <button
            className={'btn' + (conf ? ' danger' : '')}
            data-wdb-reset
            onClick={() => {
              if (conf) {
                setWdb(defaultWdb());
                setConf(false);
              } else setConf(true);
            }}
          >
            {conf ? 'Conferma: ripristina tutto' : 'Ripristina i valori predefiniti'}
          </button>
          <span className="grow" />
          <button className="btn primary" data-wdb-done onClick={onClose}>
            Fine
          </button>
        </>
      }
    >
      <p className="muted wdb-intro">
        Sono gli alimenti <b>specifici</b> che il piano settimanale può usare al posto dei gruppi di scambio del
        protocollo (pasta, riso, pane, patate, gnocchi, pesci, carni…). La <b>frequenza</b> decide quanto spesso escono
        da soli: «Mai in automatico» li lascia disponibili solo se li scegli tu. Le <b>grammature</b> arrivano sempre
        dal protocollo. Le modifiche valgono dalla prossima generazione.
      </p>
      <div className="wdb">
        <nav className="wdb-nav" aria-label="Gruppi di alimenti">
          {FAMS.map((f) => (
            <div key={f.k} className="wdb-fam">
              <span className="wdb-famh">{f.label}</span>
              {GROUPS.filter((x) => x.fam === f.k).map((x) => (
                <button
                  key={x.k}
                  type="button"
                  data-wdb-group={x.k}
                  className={'wdb-g' + (x.k === gk && !s ? ' on' : '')}
                  onClick={() => {
                    setGk(x.k);
                    setQ('');
                  }}
                >
                  <span>{x.label}</span>
                  <small className="num">{itemsOfGroup(wdb, x.k).length}</small>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <section className="wdb-main">
          <label className="pk-search wdb-find">
            <Ic n="search" s={14} />
            <input
              data-wdb-search
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cerca in tutto il database…"
              aria-label="Cerca in tutto il database"
            />
          </label>
          <div className="wdb-gh">
            <div>
              <h3>{s ? `Risultati per «${q.trim()}»` : g.label}</h3>
              {!s && g.note && <p className="muted">{g.note}</p>}
            </div>
            {!s && groupChanged && (
              <button className="btn tiny" data-wdb-reset-group onClick={restoreGroup}>
                <Ic n="undo" s={12} /> Ripristina il gruppo
              </button>
            )}
          </div>
          <ul className="wdb-list">
            <li className="wdb-row wdb-hd" aria-hidden="true">
              <span>Alimento</span>
              <span>Frequenza</span>
              <span>Calorie come…</span>
              <span />
            </li>
            {rows.map((it) => {
              const lf = it.f ? db.byId.get(it.f) : null;
              const vt = varText(it);
              const gg = groupOf(it.g);
              return (
                <li key={it.id} className="wdb-row" data-wdb-item={it.id} data-fq={it.fq}>
                  <span className="wdb-nm">
                    <input
                      data-wdb-name
                      value={it.n}
                      aria-label="Nome"
                      onChange={(e) => upd(it.id, { n: e.target.value })}
                      onBlur={() => {
                        if (!it.n.trim()) del(it.id);
                      }}
                    />
                    {(s || vt) && (
                      <small>
                        {s && gg ? gg.label : ''}
                        {s && vt ? ' · ' : ''}
                        {vt}
                      </small>
                    )}
                  </span>
                  <select
                    data-wdb-fq
                    value={it.fq}
                    aria-label="Frequenza"
                    className={'wdb-fq fq' + it.fq}
                    onChange={(e) => upd(it.id, { fq: +e.target.value })}
                  >
                    {FQ.map((f) => (
                      <option key={f.k} value={f.k}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <span className="wdb-lk">
                    <NameField
                      line={{ n: lf ? displayName(lf, variant).name : '', q: null }}
                      db={db}
                      variant={variant}
                      placeholder="come il gruppo"
                      onPick={(f) => upd(it.id, { f: f.id })}
                      onFree={() => {}}
                    />
                    {it.f && (
                      <button
                        className="icon-btn"
                        data-wdb-unlink
                        title="Usa le calorie del gruppo"
                        aria-label="Usa le calorie del gruppo"
                        onClick={() => upd(it.id, { f: null })}
                      >
                        <Ic n="x" s={13} />
                      </button>
                    )}
                  </span>
                  <button
                    className="icon-btn"
                    data-wdb-del
                    title="Elimina dal database"
                    aria-label={`Elimina ${it.n}`}
                    onClick={() => del(it.id)}
                  >
                    <Ic n="trash" s={15} />
                  </button>
                </li>
              );
            })}
            {!rows.length && (
              <li className="muted wdb-none">
                {s ? 'Nessun alimento corrisponde.' : 'Nessun alimento in questo gruppo: aggiungine uno qui sotto.'}
              </li>
            )}
          </ul>
          <div className="wdb-add">
            <input
              data-wdb-new
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Nuovo alimento in «${g.label}» (es. Branzino)`}
              aria-label="Nuovo alimento"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <button className="btn" data-wdb-add disabled={!name.trim()} onClick={add}>
              <Ic n="plus" s={13} /> Aggiungi
            </button>
          </div>
          <p className="muted wk-hint">
            «Calorie come…» serve a calcolare le calorie dell'alimento; se non lo scegli si usano quelle del gruppo (la
            riga del protocollo).
          </p>
        </section>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- pannello laterale (solo per il professionista)
function WeekSide({ doc, db, week, stats, onGen, onRegram, onDb, onPdf, busy, gen, edit, setView }) {
  const ref = stats.kcalRef || stats.kcalAvg || 1;
  const top = Math.max(ref, ...stats.kcal) * 1.08;
  const nOk = stats.rules.filter((r) => r.status === 'ok').length;
  return (
    <aside className="summary wk-side">
      <div className="sum-card">
        <span className="eyebrow">
          <Ic n="calendar" s={14} /> Piano settimanale
        </span>
        <button className="btn primary big" data-week-pdf onClick={onPdf} disabled={busy}>
          <Ic n="download" s={16} /> {busy ? 'Creo il PDF…' : 'Scarica il PDF (1 pagina)'}
        </button>
        <div className="wk-actions">
          <Menu
            align="left"
            btn="btn"
            title="Rigenera"
            trigger={
              <>
                <Ic n="refresh" s={14} /> Rigenera <Ic n="down" s={13} />
              </>
            }
            items={[
              { head: 'Stessi alimenti e stessi giorni' },
              {
                label: 'Solo le grammature (dal protocollo)',
                onClick: () =>
                  onRegram(null, 'Grammature ricalcolate: alimenti e giorni invariati (Ctrl+Z per annullare)'),
                icon: 'refresh',
              },
              { sep: true },
              { head: 'Nuovi alimenti' },
              {
                label: 'Tutta la settimana',
                onClick: () => onGen({}, 'Settimana rigenerata (Ctrl+Z per annullare)'),
                icon: 'refresh',
              },
              {
                label: 'Solo le celle non modificate',
                onClick: () => onGen({ keepEdited: true }, 'Rigenerate le celle non modificate (Ctrl+Z per annullare)'),
                icon: 'refresh',
              },
              { sep: true },
              {
                label: 'Elimina il piano settimanale',
                danger: true,
                icon: 'trash',
                onClick: () => {
                  edit(weekOps.clear());
                },
              },
            ]}
          />
          <button className="btn" data-week-back onClick={() => setView('pro')}>
            Torna al piano
          </button>
        </div>
        <button className="btn wk-dbbtn" data-wdb-open onClick={onDb}>
          <Ic n="list" s={14} /> Alimenti del piano settimanale…
        </button>
        <label className="switch">
          <input
            type="checkbox"
            data-week-legend
            checked={!!week.legend}
            onChange={(e) => edit(weekOps.legend(e.target.checked))}
          />
          <span className="sw" />
          <span>Riga sui pesi a crudo nel PDF</span>
        </label>
        <p className="muted wk-hint">
          Le note finali non sono incluse. Clic su una cella per cambiare alimenti e grammi, o per aggiungere un altro
          alimento <b>in proporzione</b> (<Ic n="mix" s={12} />
          ); <Ic n="refresh" s={12} /> accanto a giorni e pasti rigenera quella riga o colonna.
        </p>
      </div>
      <div className="sum-card">
        <span className="eyebrow">
          Rispetto al protocollo <small className="muted">· solo per te</small>
        </span>
        <p className="muted wk-hint">
          {stats.source === 'protocollo'
            ? 'Frequenze lette dallo schema scritto nel protocollo.'
            : 'Il protocollo non indica frequenze: si usa lo schema standard mediterraneo.'}{' '}
          {nOk}/{stats.rules.length} rispettate.
        </p>
        <ul className="wk-rules">
          {stats.rules.map((r) => (
            <li key={r.key} className={'wk-rule ' + r.status} data-rule={r.key} data-status={r.status}>
              <span className="wk-rl">{r.label}</span>
              <span className="wk-rv num">
                {r.per === 'day'
                  ? r.bad.length
                    ? `fuori: ${r.bad.map((i) => DAYS_S[i]).join(', ')}`
                    : `${rangeText(r)} al giorno`
                  : `${r.count} su ${rangeText(r)}`}
              </span>
              <span className={'wk-chip ' + r.status}>{STATUS[r.status]}</span>
            </li>
          ))}
        </ul>
        {stats.unknown > 0 && (
          <p className="wk-hint warn">
            <Ic n="warn" s={13} /> {stats.unknown} righe non collegate al database: calorie non calcolate.
          </p>
        )}
      </div>
      <div className="sum-card">
        <span className="eyebrow">
          Calorie per giorno <small className="muted">· solo per te</small>
        </span>
        <div className="wk-bars" data-week-kcal>
          <i
            className="wk-ref"
            style={{ bottom: 16 + (ref / top) * BAR_H }}
            title={`Protocollo: ${Math.round(ref)} kcal`}
          />
          {stats.kcal.map((k, i) => (
            <div key={i} className="wk-bar" title={`${DAYS[i]}: ${Math.round(k)} kcal`}>
              <span className="num">{Math.round(k)}</span>
              <i style={{ height: Math.max(2, (k / top) * BAR_H) }} />
              <b>{DAYS_S[i]}</b>
            </div>
          ))}
        </div>
        <p className="muted wk-hint">
          Media {fmtNum(stats.kcalAvg, 0)} kcal · protocollo {fmtNum(stats.kcalRef, 0)} kcal (linea).
        </p>
      </div>
      {week.meals.length > 1 && (
        <div className="sum-card">
          <span className="eyebrow">Pasti inclusi</span>
          {week.meals.map((m) => (
            <label key={m.id} className="switch">
              <input
                type="checkbox"
                data-week-meal={m.id}
                checked={m.on}
                disabled={gen}
                onChange={(e) =>
                  onGen(
                    {
                      slot: m.id,
                      week: {
                        ...week,
                        meals: week.meals.map((x) => (x.id === m.id ? { ...x, on: e.target.checked } : x)),
                      },
                    },
                    e.target.checked ? `«${m.title}» aggiunto` : `«${m.title}» tolto`,
                  )
                }
              />
              <span className="sw" />
              <span>{m.title}</span>
            </label>
          ))}
        </div>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------- vista completa
function WeekEditor({ doc, db, calc, wdb, edit, onGen, onRegram, onDb, gen, onPdf, busy, setView }) {
  const week = doc.week;
  const [sel, setSel] = useState(null);
  const stats = useMemo(() => weekStats(doc, db, calc, week, wdb), [doc, db, calc, week, wdb]);
  const stale = week.sig !== weekSigOf(doc);
  const meals = week.meals.filter((m) => m.on && week.cells[m.id]);
  return (
    <div className="work wk-work">
      <main className="wk-main">
        {stale && (
          <div className="wk-stale" role="status" data-week-stale>
            <Ic n="warn" s={16} />
            <span>
              <b>Il piano è cambiato</b> dopo la creazione della settimana (pasti, quantità o variante): gli alimenti
              qui sotto potrebbero non coincidere più.
            </span>
            <button
              className="btn tiny"
              data-stale-regram
              disabled={gen}
              title="Stessi alimenti e stessi giorni: le quantità seguono il piano attuale"
              onClick={() => onRegram(null, 'Grammature aggiornate al piano attuale: alimenti e giorni invariati')}
            >
              Aggiorna le grammature
            </button>
            <button
              className="btn tiny"
              data-stale-recreate
              disabled={gen}
              onClick={() => onGen({ week: null }, 'Settimana ricreata dal piano attuale')}
            >
              Ricrea dal piano attuale
            </button>
          </div>
        )}
        <div className={'wk-wrap' + (gen ? ' busy' : '')}>
          <table className="wk-grid" data-week-grid>
            <thead>
              <tr>
                <th className="wk-corner" scope="col">
                  <span className="sr-only">Pasto</span>
                </th>
                {DAYS.map((d, i) => (
                  <th key={d} scope="col">
                    <span>{d}</span>
                    <button
                      className="wk-mini"
                      data-regen-day={i}
                      title={`Rigenera ${d}`}
                      aria-label={`Rigenera ${d}`}
                      disabled={gen}
                      onClick={() => onGen({ day: i }, `${d} rigenerato`)}
                    >
                      <Ic n="refresh" s={12} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {meals.map((m) => (
                <tr key={m.id}>
                  <th scope="row">
                    <span>{m.title}</span>
                    <button
                      className="wk-mini"
                      data-regen-slot={m.id}
                      title={`Rigenera «${m.title}» per tutta la settimana`}
                      aria-label={`Rigenera ${m.title}`}
                      disabled={gen}
                      onClick={() => onGen({ slot: m.id }, `«${m.title}» rigenerato`)}
                    >
                      <Ic n="refresh" s={12} />
                    </button>
                  </th>
                  {DAYS.map((d, i) => {
                    const c = week.cells[m.id][i];
                    return (
                      <td key={d}>
                        <button
                          type="button"
                          className={'wk-cell' + (c && c.edited ? ' edited' : '')}
                          data-cell={`${m.id}:${i}`}
                          aria-label={`${d}, ${m.title}: modifica`}
                          onClick={() => setSel({ slotId: m.id, day: i })}
                        >
                          {c && c.lines.length ? (
                            c.lines.map((l) => {
                              const p = lineParts(l);
                              return (
                                <span className={'wk-line' + (l.mx ? ' mixed' : '')} key={l.id}>
                                  <span className="wk-n">{p.name || '—'}</span>
                                  {p.qty && <b className="wk-q"> {p.qty}</b>}
                                </span>
                              );
                            })
                          ) : (
                            <span className="wk-empty-cell">vuoto</span>
                          )}
                          {c && c.edited && <i className="wk-dot" title="Modificata a mano" />}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted wk-foot">Così com'è: è ciò che il paziente vedrà nel PDF (senza note e senza calorie).</p>
      </main>
      <WeekSide
        doc={doc}
        db={db}
        week={week}
        stats={stats}
        onGen={onGen}
        onRegram={onRegram}
        onDb={onDb}
        onPdf={onPdf}
        busy={busy}
        gen={gen}
        edit={edit}
        setView={setView}
      />
      {sel && (
        <CellEditor
          doc={doc}
          db={db}
          calc={calc}
          wdb={wdb}
          edit={edit}
          onGen={onGen}
          onRegram={onRegram}
          slotId={sel.slotId}
          day={sel.day}
          onClose={() => setSel(null)}
        />
      )}
    </div>
  );
}

export function WeekView(props) {
  const [dbOpen, setDbOpen] = useState(false);
  const onDb = () => setDbOpen(true);
  return (
    <>
      {props.doc.week ? (
        <WeekEditor {...props} onDb={onDb} />
      ) : (
        <WeekEmpty
          doc={props.doc}
          db={props.db}
          calc={props.calc}
          wdb={props.wdb}
          onCreate={props.onCreate}
          onDb={onDb}
          gen={props.gen}
        />
      )}
      {dbOpen && (
        <WeekDbEditor
          db={props.db}
          wdb={props.wdb}
          setWdb={props.setWdb}
          variant={props.doc.variant}
          onClose={() => setDbOpen(false)}
        />
      )}
    </>
  );
}
