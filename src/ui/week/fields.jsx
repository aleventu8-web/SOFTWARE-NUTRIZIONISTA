// Piano settimanale · campi di una riga della cella: alimento (con ricerca nel database) e quantità.
import { React, useState, useRef } from '../../react-shim.js';
import { Ic } from '../common.jsx';
import { FoodSearchInput } from '../foodsearch.jsx';
import { fmtNum, plural, unitInfo, parseQty } from '../../engine.js';

// unità "canonica" di una riga (la riga mostra il plurale: "uova" → "uovo")
const canon = (food, u) => {
  const x = food && (food.units || []).find((z) => z.name === u || z.plural === u);
  return x ? x.name : u === 'ml' ? 'ml' : 'g';
};

// ---------------------------------------------------------------- nome alimento con ricerca nel database
export function NameField({ line, db, variant, avoid, onPick, onFree, autoFocus, placeholder }) {
  const unlinked = line.q != null && !line.f;
  return (
    <FoodSearchInput
      db={db}
      variant={variant}
      avoid={avoid}
      className={'wk-name' + (unlinked ? ' unlinked' : '')}
      shown={line.n || ''}
      placeholder={placeholder}
      inputProps={{ 'data-line-name': true }}
      autoFocus={autoFocus}
      stopEscape
      onPick={onPick}
      onFree={onFree}
      badge={
        unlinked && (
          <span
            className="chip-warn"
            title="Non collegato al database: calorie non calcolate. Scrivi per cercare un alimento."
          >
            <Ic n="warn" s={13} />
          </span>
        )
      }
    />
  );
}

// ---------------------------------------------------------------- quantità: "80", "80 g", "2 uova", testo libero ("a piacere")
export function QtyField({ line, food, onPatch, pct }) {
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
