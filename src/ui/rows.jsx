// Righe di un elenco di alimenti: ricerca dell'alimento, quantità (grammi o misure casalinghe) e unità; Invio passa alla riga successiva.
import { React, useState, useRef, useContext } from '../react-shim.js';
import { Ctx, Ic, Menu } from './common.jsx';
import { FoodSearchInput } from './foodsearch.jsx';
import { ops, emptyRow } from '../store.js';
import { displayName, parseQty, fmtNum, plural, unitInfo } from '../engine.js';
import { worst } from '../constraints.js';
import { wasText } from '../changes.js';
import { portionMode, eyePortion, eyeConvertible } from '../occhio.js';

const STEPS_G = [1, 5, 10, 25, 50];
const STEPS_U = [0.25, 0.5, 1];

// ---- alimento: campo di ricerca della riga ---------------------------------
function FoodInput({ row, food, cellId, conflicts, onPick, onFree, onNext, onEmpty }) {
  const { db, variant, avoid, view } = useContext(Ctx);
  const shown = food ? displayName(food, variant).name : row.label || '';
  return (
    <FoodSearchInput
      db={db}
      variant={variant}
      avoid={avoid}
      className={'food-in' + (food ? '' : row.free ? ' is-free' : shown ? ' unlinked' : '')}
      shown={shown}
      inputProps={{ 'data-cell': cellId + ':f' }}
      onPick={onPick}
      onFree={onFree}
      onClear={() => onFree('')}
      onDone={onNext}
      onEmpty={onEmpty}
      badge={
        <>
          {!food && shown && !row.free && view === 'pro' && (
            <span
              className="chip-warn"
              title="Non collegato al database: calorie e macro non calcolati. Scrivi per cercare un alimento."
            >
              <Ic n="warn" s={13} />
            </span>
          )}
          {conflicts && conflicts.length > 0 && (
            <span
              className={'chip-avoid ' + worst(conflicts)}
              data-avoid={worst(conflicts)}
              title={conflicts.map((c) => c.why).join(' · ')}
            >
              <Ic n="warn" s={13} /> {conflicts[0].why.replace(/: controlla l'etichetta.*$/, '')}
            </span>
          )}
        </>
      }
    />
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

// la porzione a occhio che vedrà il paziente (solo per le righe in grammi: «2 uova» è già una misura a occhio)
function EyeHint({ r, food }) {
  if (!food || r.qty == null || !eyeConvertible(r.unit)) return '';
  const e = eyePortion(food, r.shownGrams != null ? r.shownGrams : r.grams);
  return e ? (
    <span className="eye-h" data-eye-hint title="Così nel PDF del paziente">
      {e.text}
    </span>
  ) : (
    <span className="eye-h none" title="Nessuna misura a occhio per questo alimento: resta in grammi (la aggiungi da Alimenti)">
      —
    </span>
  );
}

export function RowsTable({ block, exchange }) {
  const { db, calc, dispatch, view, changes, doc } = useContext(Ctx);
  const eyeOn = portionMode(doc) !== 'g'; // porzioni a occhio attive: si vedono nella colonna accanto alla quantità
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
  // Invio su una riga vuota in fondo: si passa al primo alimento del pasto successivo
  const focusNextMeal = () => {
    const all = [...document.querySelectorAll('[data-cell$=":f"]')];
    const mine = all.filter((e) => (e.getAttribute('data-cell') || '').startsWith(block.id + ':'));
    const last = mine[mine.length - 1];
    const nx = last ? all[all.indexOf(last) + 1] : null;
    if (nx) nx.focus();
    return !!nx;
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
    <div className={'rows' + (exchange ? ' exch' : '') + (eyeOn ? ' eye-on' : '')}>
      <div className="rows-head" aria-hidden="true">
        <span className="c-grip" />
        <span className="c-food">Alimento</span>
        <span className="c-qty">Quantità</span>
        <span className="c-g">{eyeOn ? 'a occhio' : '≈ g'}</span>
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
        const chg = changes && changes.rows.get(row.id); // nuova o cambiata rispetto al piano ripreso
        const hasNote = typeof row.note === 'string'; // una riga con la nota (anche ancora vuota) mostra il campo sotto l'alimento
        return (
          <div
            key={row.id}
            data-row-id={row.id}
            className={
              'row' +
              (isRef ? ' is-ref' : '') +
              (row.hidden ? ' is-hidden' : '') +
              (over === i ? ' drop' : '') +
              (r.conflicts ? ' avoid-' + worst(r.conflicts) : '') +
              (r.status === 'unit-missing' ? ' bad' : '') +
              (chg ? ' chg chg-' + chg.kind : '')
            }
            data-chg={chg ? chg.kind : undefined}
            title={
              chg
                ? chg.kind === 'new'
                  ? 'Nuovo rispetto al piano ripreso'
                  : chg.kind === 'manual'
                    ? 'Segnato in rosso a mano'
                    : 'Prima: ' + wasText(chg)
                : undefined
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
                conflicts={r.conflicts}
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
                onEmpty={() => {
                  if (i === rows.length - 1 && i > 0 && focusNextMeal()) return;
                  focusCell(i, 'q');
                }}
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
                    else focusNextMeal();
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
            <span className="c-g num">{eyeOn && eyeConvertible(r.unit) ? (
                <EyeHint r={r} food={food} />
              ) : showG ? (
                `${fmtNum(r.grams, r.grams % 1 ? 1 : 0)} g`
              ) : (
                ''
              )}</span>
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
                  {
                    icon: 'edit',
                    label: hasNote ? 'Togli la nota sotto l’alimento' : 'Aggiungi una nota sotto l’alimento',
                    onClick: () => patch({ note: hasNote ? undefined : '' }, null),
                  },
                  { icon: 'copy', label: 'Duplica riga', onClick: () => edit(ops.duplicateRow(block.id, row.id)) },
                  {
                    // rosso a mano: si toglie da una riga cambiata, si mette su una riga non cambiata (vale anche nel PDF)
                    icon: 'edit',
                    label: chg ? 'Togli il rosso' : 'Segna in rosso',
                    onClick: () =>
                      patch(
                        {
                          red: chg
                            ? chg.kind === 'manual'
                              ? undefined
                              : false
                            : row.red === false
                              ? undefined
                              : true,
                        },
                        null,
                      ),
                  },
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
            {hasNote && (
              <div className="c-note">
                <input
                  className="row-note"
                  data-cell={cid + ':n'}
                  value={row.note}
                  placeholder="Nota sotto l’alimento (es. a crudo, senza condimento, a scelta…)"
                  aria-label="Nota sotto l’alimento"
                  autoFocus={row.note === ''}
                  onChange={(e) => patch({ note: e.target.value }, `rownote:${row.id}`)}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) patch({ note: undefined }, null); // nota lasciata vuota: il campo sparisce
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.target.blur();
                    }
                  }}
                />
              </div>
            )}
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
