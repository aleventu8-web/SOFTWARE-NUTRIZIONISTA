import { React, useState, useRef, useContext } from '../react-shim.js';
import { Ctx, Ic, Menu, norm } from './common.jsx';
import { ops, emptyRow } from '../store.js';
import { displayName, parseQty, fmtNum, plural, unitInfo } from '../engine.js';

const STEPS_G = [1, 5, 10, 25, 50];
const STEPS_U = [0.25, 0.5, 1];

// ---- ricerca alimenti ------------------------------------------------------
export function searchFoods(foods, q, variant, limit = 8) {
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
    out.push([s, f]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.slice(0, limit).map((x) => x[1]);
}

function FoodInput({ row, food, cellId, onPick, onFree, onNext }) {
  const { db, variant, view } = useContext(Ctx);
  const dn = food ? displayName(food, variant) : null;
  const shown = food ? dn.name : row.label || '';
  // text === null: nessuna modifica in corso, si mostra sempre il valore attuale (così non resta mai un'istantanea vecchia)
  const [text, setText] = useState(null);
  const [hi, setHi] = useState(0);
  const [box, setBox] = useState(null);
  const ref = useRef(null);
  const tRef = useRef(null);
  tRef.current = text;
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
    if (v === '') {
      if (shown) onFree('');
    } else if (norm(v) === norm(shown)) {
      /* invariato */
    } else {
      const ex = db.foods.find((f) => norm(f.name) === norm(v) || norm(displayName(f, variant).name) === norm(v));
      if (ex) onPick(ex);
      else onFree(v);
    }
    setText(null);
  };
  const pick = (f) => {
    onPick(f);
    setText(null);
    setTimeout(() => onNext && onNext(), 0);
  };
  return (
    <div className={'food-in' + (food ? '' : row.free ? ' is-free' : shown ? ' unlinked' : '')}>
      <input
        ref={ref}
        data-cell={cellId + ':f'}
        value={editing ? text : shown}
        placeholder="Cerca un alimento…"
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
              commit(text);
              setTimeout(() => onNext && onNext(), 0);
            }
          } else if (e.key === 'Escape') {
            setText(null);
            ref.current.blur();
          }
        }}
      />
      {!food && shown && !row.free && view === 'pro' && (
        <span
          className="chip-warn"
          title="Non collegato al database: calorie e macro non calcolati. Scrivi per cercare un alimento."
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
                pick(f);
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

function QtyInput({ row, r, food, cellId, auto, onCommit, onNext, onPrev, dispatchFoods }) {
  // text === null: il campo mostra il valore calcolato in tempo reale; si salva solo ciò che l'utente ha scritto davvero
  const [text, setText] = useState(null);
  const [err, setErr] = useState(null);
  const [gr, setGr] = useState('');
  const ref = useRef(null);
  const shown = r.qty == null ? '' : fmtNum(r.qty, 2).replace(/,00$/, '');
  const apply = (t) => {
    const p = parseQty(t, food, row.unit);
    if (p.ok) {
      setErr(null);
      setText(null);
      if (p.empty) onCommit({ qty: null, unit: row.unit || 'g' });
      else onCommit({ qty: p.qty, unit: p.unit });
      return true;
    }
    setErr(p);
    return false;
  };
  const defineUnit = () => {
    const g = parseFloat(String(gr).replace(',', '.'));
    if (!(g > 0) || !food || !err.unknownUnit) return;
    dispatchFoods(food.id, { name: err.unknownUnit, plural: err.unknownUnit, grams: g });
    setErr(null);
    setText(null);
    onCommit({ qty: err.qty, unit: err.unknownUnit });
    setGr('');
  };
  const dirty = text !== null && (text !== shown || auto); // su una riga automatica anche riscrivere lo stesso numero lo "fissa"
  return (
    <div
      className={'qty-in' + (err ? ' bad' : '') + (auto ? ' is-auto' : '')}
      onBlur={(e) => {
        if (err && !e.currentTarget.contains(e.relatedTarget)) {
          setErr(null);
          setText(null);
        }
      }}
    >
      <input
        ref={ref}
        data-cell={cellId + ':q'}
        inputMode="decimal"
        value={text !== null ? text : shown}
        placeholder="qtà"
        aria-label="Quantità"
        title={auto ? 'Calcolata dallo scambio: scrivi per fissare un valore' : 'Es. 150, 2 cucchiai, 1/2 tazza'}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value);
          setErr(null);
        }}
        onBlur={() => {
          if (text !== null && !err) {
            if (dirty) apply(text);
            else setText(null);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (text === null || !dirty || apply(text)) {
              setText(null);
              const go = e.shiftKey ? onPrev : onNext;
              go && go();
            }
          } else if (e.key === 'Escape') {
            setText(null);
            setErr(null);
            ref.current.blur();
          }
        }}
      />
      {err && (
        <div className="qty-err" role="alert">
          <span>{err.error}</span>
          {err.unknownUnit && food && (
            <span className="def">
              <label>
                1 {err.unknownUnit} ={' '}
                <input
                  value={gr}
                  onChange={(e) => setGr(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      defineUnit();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setErr(null);
                      setText(null);
                      if (ref.current) ref.current.focus();
                    }
                  }}
                  placeholder="g"
                  inputMode="decimal"
                  autoFocus
                />{' '}
                g
              </label>
              <button type="button" className="btn tiny" onMouseDown={(e) => e.preventDefault()} onClick={defineUnit}>
                Aggiungi unità
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function UnitSelect({ row, food, r, onChange }) {
  if (!food) return <span className="unit-fix">g</span>;
  const units = food.units || [];
  const q = r.qty == null ? 1 : r.qty;
  const label = (u) => plural(food, u.name, q);
  return (
    <select
      className="unit"
      value={row.unit || 'g'}
      aria-label="Unità di misura"
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="g">g</option>
      {food.density > 0 && !units.some((u) => u.name === 'ml') && <option value="ml">ml</option>}
      {units.map((u) => (
        <option key={u.name} value={u.name}>
          {label(u)}
          {u.est ? ' ~' : ''}
        </option>
      ))}
    </select>
  );
}

export function RowsTable({ block, exchange }) {
  const { db, calc, dispatch, view } = useContext(Ctx);
  const rows = block.rows;
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  const focusCell = (i, col) => {
    const el = document.querySelector(`[data-cell="${block.id}:${i}:${col}"]`);
    if (el) {
      el.focus();
      return true;
    }
    return false;
  };
  const ruleOn = exchange && block.rule && block.rule !== 'free';
  const refId = exchange ? block.refId || (rows[0] && rows[0].id) : null;
  const addAfter = (i) => {
    const row = emptyRow();
    if (exchange && ruleOn) {
      row.auto = true;
    }
    edit(ops.addRow(block.id, i + 1, row));
    setTimeout(() => focusCell(i + 1, 'f'), 30);
  };
  const addFoodUnit = (foodId, u) => dispatch({ type: 'foodUnit', foodId, unit: u });
  const dragRow = useRef(null);
  const [over, setOver] = useState(null);

  return (
    <div className={'rows' + (exchange ? ' exch' : '')}>
      <div className="rows-head" aria-hidden="true">
        <span className="c-grip" />
        <span className="c-food">Alimento</span>
        <span className="c-qty">Quantità</span>
        <span className="c-g">≈ g</span>
        {view === 'pro' && (
          <>
            <span className="c-n">kcal</span>
            <span className="c-n">P</span>
            <span className="c-n">G</span>
            <span className="c-n">C</span>
          </>
        )}
        <span className="c-act" />
      </div>
      {rows.map((row, i) => {
        const r = calc.byRow[row.id] || {
          nutr: { kcal: 0, pro: 0, fat: 0, cho: 0 },
          status: 'ok',
          qty: row.qty,
          unit: row.unit,
        };
        const food = r.food || (row.foodId ? db.byId.get(row.foodId) : null);
        const isRef = exchange && row.id === refId;
        const auto = exchange && ruleOn && !isRef && row.auto && !!food;
        const cid = `${block.id}:${i}`;
        const n = r.nutr || {};
        const showG = row.unit && row.unit !== 'g' && r.grams != null;
        const patch = (p, key) => edit(ops.patchRow(block.id, row.id, p), key || `row:${row.id}`);
        const step = row.step || (row.unit === 'g' || !row.unit ? 5 : 1);
        return (
          <div
            key={row.id}
            data-row-id={row.id}
            className={
              'row' +
              (isRef ? ' is-ref' : '') +
              (row.hidden ? ' is-hidden' : '') +
              (over === i ? ' drop' : '') +
              (r.status === 'unit-missing' ? ' bad' : '')
            }
            onDragOver={(e) => {
              if (dragRow.current != null) {
                e.preventDefault();
                setOver(i);
              }
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              if (dragRow.current != null) {
                e.preventDefault();
                edit(ops.moveRow(block.id, dragRow.current, i));
                dragRow.current = null;
                setOver(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.altKey && e.key === 'ArrowUp') {
                e.preventDefault();
                edit(ops.moveRow(block.id, i, i - 1));
              } else if (e.altKey && e.key === 'ArrowDown') {
                e.preventDefault();
                edit(ops.moveRow(block.id, i, i + 1));
              } else if (e.ctrlKey && e.key === 'Enter') {
                e.preventDefault();
                addAfter(i);
              }
            }}
          >
            <span
              className="c-grip"
              draggable
              onDragStart={(e) => {
                dragRow.current = i;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', 'row');
              }}
              onDragEnd={() => {
                dragRow.current = null;
                setOver(null);
              }}
              title="Trascina per spostare (Alt+↑/↓)"
            >
              {isRef ? (
                <span className="ref-dot" title="Riga di riferimento dello scambio">
                  ●
                </span>
              ) : (
                <Ic n="grip" s={14} />
              )}
            </span>
            <span className="c-food">
              <FoodInput
                row={row}
                food={food}
                cellId={cid}
                onPick={(f) => {
                  const keep = row.unit && f.units && f.units.some((u) => u.name === row.unit) ? row.unit : 'g';
                  const q =
                    row.unit === keep
                      ? row.qty
                      : row.qty != null && r.grams != null
                        ? Math.round(r.grams * 10) / 10
                        : row.qty;
                  patch({ foodId: f.id, label: undefined, free: undefined, unit: keep, qty: q }, null);
                }}
                onFree={(t) => patch(t ? { foodId: null, label: t } : { foodId: null, label: undefined }, null)}
                onNext={() => focusCell(i, 'q')}
              />
            </span>
            <span className="c-qty">
              <QtyInput
                row={row}
                r={r}
                food={food}
                cellId={cid}
                auto={auto}
                dispatchFoods={addFoodUnit}
                onCommit={({ qty, unit }) => patch({ qty, unit, ...(exchange && row.auto ? { auto: false } : {}) })}
                onNext={() => {
                  if (!focusCell(i + 1, 'q')) {
                    if (rows[i].foodId || rows[i].label) addAfter(i);
                  }
                }}
                onPrev={() => focusCell(i - 1, 'q')}
              />
              <UnitSelect
                row={row}
                food={food}
                r={r}
                onChange={(u) => {
                  const ui = unitInfo(food, u);
                  const cur = r.grams;
                  const nq = cur != null && ui.ok && ui.grams ? Math.round((cur / ui.grams) * 100) / 100 : row.qty;
                  patch({ unit: u, qty: auto ? undefined : nq }, null);
                }}
              />
            </span>
            <span className="c-g num">{showG ? `${fmtNum(r.grams, r.grams % 1 ? 1 : 0)} g` : ''}</span>
            {view === 'pro' && (
              <>
                <span className="c-n num">{r.food && r.grams != null ? fmtNum(n.kcal, 1) : ''}</span>
                <span className="c-n num m">{r.food && r.grams != null ? fmtNum(n.pro, 1) : ''}</span>
                <span className="c-n num m">{r.food && r.grams != null ? fmtNum(n.fat, 1) : ''}</span>
                <span className="c-n num m">{r.food && r.grams != null ? fmtNum(n.cho, 1) : ''}</span>
              </>
            )}
            <span className="c-act">
              {exchange && ruleOn && !isRef && (
                <button
                  type="button"
                  className={'icon-btn tiny' + (row.auto ? ' on' : '')}
                  title={
                    row.auto
                      ? 'Quantità calcolata dallo scambio (clic per fissarla)'
                      : 'Quantità manuale (clic per ricalcolare dallo scambio)'
                  }
                  onClick={() => patch({ auto: !row.auto, ...(row.auto ? {} : { qty: undefined }) }, null)}
                >
                  <Ic n="refresh" s={13} />
                </button>
              )}
              {row.hidden && (
                <span className="chip-mini" title="Visibile solo al professionista">
                  <Ic n="eyeoff" s={12} />
                </span>
              )}
              {row.noAvg && (
                <span className="chip-mini" title="Esclusa dalla media del gruppo">
                  fuori media
                </span>
              )}
              <Menu
                title="Opzioni riga"
                trigger={<Ic n="dots" />}
                items={[
                  { icon: 'plus', label: 'Aggiungi riga sotto', hint: 'Ctrl+↵', onClick: () => addAfter(i) },
                  { icon: 'copy', label: 'Duplica riga', onClick: () => edit(ops.duplicateRow(block.id, row.id)) },
                  {
                    icon: 'up',
                    label: 'Sposta su',
                    hint: 'Alt+↑',
                    disabled: i === 0,
                    onClick: () => edit(ops.moveRow(block.id, i, i - 1)),
                  },
                  {
                    icon: 'down',
                    label: 'Sposta giù',
                    hint: 'Alt+↓',
                    disabled: i === rows.length - 1,
                    onClick: () => edit(ops.moveRow(block.id, i, i + 1)),
                  },
                  { sep: true },
                  exchange && {
                    icon: 'pin',
                    label: 'Imposta come riferimento',
                    disabled: isRef,
                    onClick: () =>
                      edit((d) => {
                        // il nuovo riferimento mantiene il valore che si vede ora; il vecchio riferimento passa a "automatico" e segue lo scambio
                        const b = require_find(d, block.id);
                        const old = b.rows.find((x) => x.id === b.refId);
                        const rr = b.rows.find((x) => x.id === row.id);
                        b.refId = row.id;
                        if (r.qty != null) rr.qty = r.qty;
                        rr.auto = false;
                        if (old && old.id !== rr.id && b.rule && b.rule !== 'free' && old.foodId) {
                          old.auto = true;
                          delete old.qty;
                        }
                      }),
                  },
                  exchange && {
                    icon: 'check',
                    label: 'Escludi dalla media',
                    checked: !!row.noAvg,
                    onClick: () => patch({ noAvg: !row.noAvg }, null),
                  },
                  exchange && {
                    icon: 'check',
                    label: `Passo di arrotondamento: ${step} ${row.unit && row.unit !== 'g' ? '' : 'g'}`.trim(),
                    head: null,
                    onClick: () => {
                      const list = row.unit && row.unit !== 'g' ? STEPS_U : STEPS_G;
                      const k = list.indexOf(step);
                      patch({ step: list[(k + 1) % list.length] }, null);
                    },
                  },
                  {
                    icon: row.hidden ? 'eye' : 'eyeoff',
                    label: row.hidden ? 'Mostra al paziente' : 'Solo professionista (nascondi al paziente)',
                    onClick: () => patch({ hidden: !row.hidden }, null),
                  },
                  { sep: true },
                  {
                    icon: 'trash',
                    label: 'Elimina riga',
                    danger: true,
                    onClick: () => edit(ops.removeRow(block.id, row.id)),
                  },
                ]}
              />
            </span>
          </div>
        );
      })}
      <button type="button" className="add-row" onClick={() => addAfter(rows.length - 1)}>
        <Ic n="plus" s={14} /> Aggiungi alimento
      </button>
    </div>
  );
}
import { findBlock } from '../engine.js';
const require_find = (d, id) => findBlock(d, id).block;
