// Vista «Paziente»: anteprima del PDF con le opzioni di esportazione.
import { React, useContext } from '../react-shim.js';
import { Ctx, Ic } from './common.jsx';
import { PatientDoc } from './patientdoc.jsx';
import { PortionsSwitch } from './portions.jsx';
import { portionMode } from '../occhio.js';
import { ops, newBlock } from '../store.js';
import { fmtDate } from '../dates.js';
import { makePaged } from '../paginate.js';

// fogli A4 con i margini e il piè di pagina del PDF (src/pdf.js: pageMargins [44, 50, 44, 60])
const Paged = makePaged(React);
const MARGINS = [44, 50, 44, 60];

export function PatientView({ withGrams, setWithGrams, prac, busy, exportPdf, setView }) {
  const { doc, db, calc, edit } = useContext(Ctx);
  const bad = calc.warnings.filter((w) => w.type === 'avoid');
  const [brkOn, setBrkOn] = React.useState(false); // segni per mettere e togliere le interruzioni di pagina sui fogli
  const breaks = brkOn
    ? {
        add: (containerId, index) => edit(ops.insertBlock(containerId, index, newBlock('pagebreak'))),
        del: (id) => edit(ops.removeBlock(id)),
      }
    : null;
  return (
    <div className="work patient">
      <div className="paper-wrap" data-paged>
        <Paged
          margins={MARGINS}
          foot={{ left: [prac.name, prac.title].filter(Boolean).join(' · '), center: doc.patient.name || '' }}
        >
          <PatientDoc
            doc={{ ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } }}
            db={db}
            calc={calc}
            withGrams={withGrams}
            prac={prac}
            paged
            breaks={breaks}
          />
        </Paged>
      </div>
      <aside className="p-side">
        <div className="sum-card" data-tour="p-opts">
          <span className="eyebrow">Esporta per il paziente</span>
          <p className="muted">
            Questa è l'anteprima del PDF, divisa in pagine come il file: contiene solo parte generale, alimenti con
            grammature o misure casalinghe, testi e (se attive) le note finali. Calorie e valori nutrizionali non
            compaiono, a meno che tu li attivi qui sotto.
          </p>
          {doc.base && (
            <label className="switch" data-changes-switch>
              <input
                type="checkbox"
                checked={doc.showChanges !== false}
                onChange={(e) => edit(ops.setField(['showChanges'], e.target.checked))}
              />
              <span className="sw" />
              <span>
                Evidenzia in rosso le modifiche rispetto al piano{' '}
                {doc.base.at ? 'del ' + fmtDate(doc.base.at) : 'precedente'}
              </span>
            </label>
          )}
          <label className="switch" data-breaks-switch>
            <input type="checkbox" checked={brkOn} onChange={(e) => setBrkOn(e.target.checked)} />
            <span className="sw" />
            <span>
              Interruzioni di pagina: mostra sui fogli dove puoi far iniziare una nuova pagina (e toglierle con ✕)
            </span>
          </label>
          <PortionsSwitch card={false} />
          {portionMode(doc) !== 'eye' && (
            <label className="switch">
              <input type="checkbox" checked={withGrams} onChange={(e) => setWithGrams(e.target.checked)} />
              <span className="sw" />
              <span>Mostra i grammi accanto alle misure casalinghe</span>
            </label>
          )}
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
          {bad.length > 0 && (
            <div className="cons-banner bad" role="alert" data-pdf-conflicts>
              <span className="cb-ic">
                <Ic n="warn" s={16} />
              </span>
              <div className="cb-t">
                <b>
                  {bad.length} {bad.length === 1 ? 'alimento in conflitto' : 'alimenti in conflitto'} con l'anamnesi
                </b>
                <small>{[...new Set(bad.map((w) => w.text))].slice(0, 4).join(' · ')}</small>
              </div>
            </div>
          )}
          <button className="btn primary big" data-tour="p-pdf" onClick={exportPdf} disabled={busy}>
            <Ic n="download" s={16} />{' '}
            {busy ? 'Creo il PDF…' : bad.length ? 'Scarica comunque il PDF' : 'Scarica il PDF'}
          </button>
          <button className="btn" onClick={() => setView('pro')}>
            Torna alla vista professionista
          </button>
        </div>
      </aside>
    </div>
  );
}
