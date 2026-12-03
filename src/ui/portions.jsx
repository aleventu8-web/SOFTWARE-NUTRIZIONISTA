// «Porzioni per il paziente»: come compaiono nel PDF e nella vista Paziente le quantità in grammi
// (solo grammi · grammi e porzioni a occhio · solo a occhio). La scelta è del piano (doc.portions).
import { React, useContext } from '../react-shim.js';
import { Ctx } from './common.jsx';
import { ops } from '../store.js';
import { PORTION_MODES, portionMode, eyeSummary } from '../occhio.js';

const short = (n) => n.replace(/\s*\(.*$/, ''); // «Frutta secca o crema… (es. …)» → senza la parentesi

export function PortionsSwitch({ card = true }) {
  const { doc, calc, edit } = useContext(Ctx);
  const mode = portionMode(doc);
  const miss = mode === 'g' ? [] : eyeSummary(doc, calc).missing;
  return (
    <div className={(card ? 'sum-card ' : '') + 'eye-sw'} data-portions>
      <span className="eyebrow">Porzioni per il paziente</span>
      <div className="seg small eye-seg" role="radiogroup" aria-label="Porzioni per il paziente">
        {PORTION_MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={mode === m.key}
            className={mode === m.key ? 'on' : ''}
            title={m.hint}
            data-portions-mode={m.key}
            onClick={() => edit(ops.setField(['portions'], m.key === 'g' ? undefined : m.key))}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="muted eye-s">
        {mode === 'g'
          ? 'Per chi non vuole pesare: aggiungi le porzioni a occhio (cucchiai, fette, palmo, pugno…).'
          : mode === 'both'
            ? 'Accanto ai grammi compare la porzione a occhio, es. «80 g ≈ 1 pugno». In fondo al PDF spiego le misure usate.'
            : 'Al posto dei grammi compare la porzione a occhio, es. «1 pugno». In fondo al PDF spiego le misure usate.'}
      </p>
      {miss.length > 0 && (
        <p className="muted eye-miss" data-eye-missing>
          Restano in grammi (senza misura a occhio): {miss.slice(0, 5).map(short).join(', ')}
          {miss.length > 5 ? '…' : ''}. La misura si aggiunge da Alimenti.
        </p>
      )}
    </div>
  );
}
