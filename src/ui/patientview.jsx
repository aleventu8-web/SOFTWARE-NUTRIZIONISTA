// Vista «Paziente»: anteprima del PDF con le opzioni di esportazione.
import { React, useContext } from '../react-shim.js';
import { Ctx, Ic } from './common.jsx';
import { PatientDoc } from './views.jsx';
import { ops } from '../store.js';
import { fmtDate } from '../dates.js';

export function PatientView({ withGrams, setWithGrams, prac, busy, exportPdf, setView }) {
  const { doc, db, calc, edit } = useContext(Ctx);
  return (
    <div className="work patient">
      <div className="paper-wrap">
        <PatientDoc
          doc={{ ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } }}
          db={db}
          calc={calc}
          withGrams={withGrams}
          prac={prac}
        />
      </div>
      <aside className="p-side">
        <div className="sum-card" data-tour="p-opts">
          <span className="eyebrow">Esporta per il paziente</span>
          <p className="muted">
            Questa è l'anteprima del PDF: contiene solo parte generale, alimenti con grammature o misure casalinghe,
            testi e (se attive) le note finali. Calorie e valori nutrizionali non compaiono, a meno che tu li attivi qui
            sotto.
          </p>
          <label className="switch">
            <input type="checkbox" checked={withGrams} onChange={(e) => setWithGrams(e.target.checked)} />
            <span className="sw" />
            <span>Mostra i grammi accanto alle misure casalinghe</span>
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={!!doc.nutriMeals}
              onChange={(e) => edit(ops.setField(['nutriMeals'], e.target.checked))}
            />
            <span className="sw" />
            <span>Mostra calorie e valori nutrizionali accanto ai pasti</span>
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={!!doc.nutriTotal}
              onChange={(e) => edit(ops.setField(['nutriTotal'], e.target.checked))}
            />
            <span className="sw" />
            <span>Mostra il totale giornaliero</span>
          </label>
          <button className="btn primary big" data-tour="p-pdf" onClick={exportPdf} disabled={busy}>
            <Ic n="download" s={16} /> {busy ? 'Creo il PDF…' : 'Scarica il PDF'}
          </button>
          <button className="btn" onClick={() => setView('pro')}>
            Torna alla vista professionista
          </button>
        </div>
      </aside>
    </div>
  );
}
