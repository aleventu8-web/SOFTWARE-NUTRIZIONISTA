// «Chip» con i vincoli del paziente (intestazione della cartella): allergie, diete, zone con dolore, esami fuori intervallo.
import React from 'react';
import { cx } from '../ui.jsx';
import { fmtVal } from '../../../src/track.js';

export function ConsChips({ cons, labs = [], onClick }) {
  const fromCons = cons && cons.checked ? cons.items : [];
  if (!fromCons.length && !labs.length) return null;
  const order = { allergy: 0, diet: 1, choice: 2, word: 3, zone: 4, cond: 5, lab: 6 };
  const items = [
    ...fromCons,
    ...labs.map((l) => ({
      kind: 'lab',
      id: l.id,
      label: `${l.label} ${l.dir === 'alto' ? '↑' : '↓'} ${fmtVal(l.v, l.dec)} ${l.unit}`,
      dir: l.dir,
    })),
  ].sort((x, y) => order[x.kind] - order[y.kind]);
  const max = 7;
  return (
    <div className="cchips" data-cons-chips>
      {items.slice(0, max).map((i) => (
        <button
          type="button"
          key={i.kind + i.id}
          className={cx('cchip', i.kind, i.dir)}
          onClick={onClick}
          title={i.kind === 'lab' ? 'Esame del sangue fuori intervallo: apri l’anamnesi' : 'Apri l’anamnesi'}
        >
          {i.label}
        </button>
      ))}
      {items.length > max && (
        <button type="button" className="cchip more" onClick={onClick} title="Apri l’anamnesi">
          +{items.length - max}
        </button>
      )}
    </div>
  );
}
