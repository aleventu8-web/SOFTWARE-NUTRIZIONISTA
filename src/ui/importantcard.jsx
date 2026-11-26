// «Note importanti» del piano: una cella in alto a destra per ciò che il professionista non deve dimenticare di questo piano.
// Restano nel piano del paziente e non compaiono nel PDF, salvo che si spunti «Mostra nel PDF del paziente».
import { React, useContext } from '../react-shim.js';
import { Ctx, Ic, AutoTextarea } from './common.jsx';
import { ops } from '../store.js';

export function ImportantCard({ doc }) {
  const { edit } = useContext(Ctx);
  const text = doc.important || '';
  const filled = !!text.trim();
  return (
    <div className={'imp-card' + (filled ? ' filled' : '')} data-important>
      <div className="imp-h">
        <Ic n="warn" s={15} />
        <b>Note importanti</b>
      </div>
      <AutoTextarea
        value={text}
        rows={2}
        className="imp-t"
        placeholder="es. allergia grave, da richiamare dopo gli esami, non si pesa…"
        onChange={(v) => edit(ops.setField(['important'], v), 'important')}
      />
      <label className="imp-pdf">
        <input
          type="checkbox"
          checked={!!doc.showImportant}
          disabled={!filled}
          onChange={(e) => edit(ops.setField(['showImportant'], e.target.checked))}
          data-important-pdf
        />
        <span>Mostra nel PDF del paziente</span>
      </label>
      <p className="imp-s">
        {doc.showImportant && filled
          ? 'Compare in cima al PDF e nell’anteprima del paziente.'
          : 'Solo per te: restano nel piano e non compaiono nel PDF.'}
      </p>
    </div>
  );
}
