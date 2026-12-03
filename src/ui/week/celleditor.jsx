// Piano settimanale · modifica di una cella (un pasto di un giorno): righe, alternative, porzioni in proporzione, rigenerazione.
import { React, useState, useMemo, useEffect } from '../../react-shim.js';
import { Ic, Modal } from '../common.jsx';
import { norm } from '../../text.js';
import { displayName, fmtNum } from '../../engine.js';
import {
  DAYS,
  weekOps,
  lineGrams,
  lineKcal,
  altsForLine,
  optionsOfSlot,
  newLine,
  tidy,
  fullPortion,
  shareOf,
} from '../../week/index.js';
import { NameField, QtyField } from './fields.jsx';
import { AltPicker } from './altpicker.jsx';

const cellKcal = (db, cell) => (cell ? cell.lines.reduce((s, l) => s + lineKcal(db, l), 0) : 0);

// ---------------------------------------------------------------- finestra di modifica di una cella (giorno × pasto)
export function CellEditor({ doc, db, calc, edit, onGen, onRegram, wdb, slotId, day, onClose }) {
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
                  avoid={doc.avoid}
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
