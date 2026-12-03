// Scheda «Cosa cambia nei piani»: riepilogo di come l'anamnesi influisce su dieta e schede, piani già salvati da aggiornare, pulsanti per crearne di nuovi.
import React, { useMemo } from 'react';
import { Ic } from '../ui.jsx';
import { ZONES, LIMIT_NOW, LIMIT_PAST, labelOf, describeDiet, docDrift } from '../../../src/constraints.js';
import { fmtDay } from '../util.js';

export function CosaCambia({ a, cons, p, onNew, onOpenPlan }) {
  const stale = useMemo(() => p.dPlans.filter((pl) => pl.doc && docDrift(pl.doc, cons)), [p.dPlans, cons]);
  const first = p.first || p.surname;
  const zonesNow = ZONES.filter((z) => a.limits[z.id] === LIMIT_NOW);
  const zonesPast = ZONES.filter((z) => a.limits[z.id] === LIMIT_PAST);
  const condLabels = [...a.conds.map((c) => labelOf('cond', c)), ...(a.condsX || [])];
  return (
    <div className="card an-sum" data-anam-sum>
      <h2>
        <Ic n="clipboard" s={16} /> Cosa cambia nei piani
      </h2>
      {!cons.checked && (
        <p className="hint">
          Finché l’anamnesi non è compilata, dieta e schede non possono segnalare intolleranze, allergie e infortuni di{' '}
          {first}.
        </p>
      )}
      <div className="sum-blk" data-sum="diet">
        <h3>
          <Ic n="leaf" s={14} /> Dieta
        </h3>
        {cons.diet ? (
          <>
            <p>
              Ogni nuova dieta parte già come <b>{describeDiet(cons)}</b>.
            </p>
            <p className="hint">
              Gli alimenti in conflitto sono segnati in rosso (o «da verificare in etichetta» per i prodotti
              confezionati) ed esclusi dalla settimana generata.
            </p>
          </>
        ) : (
          <p className="hint">Nessun vincolo alimentare: i piani non cambiano.</p>
        )}
      </div>
      <div className="sum-blk" data-sum="train">
        <h3>
          <Ic n="dumbbell" s={14} /> Allenamento
        </h3>
        {cons.train ? (
          <>
            {zonesNow.length > 0 && (
              <p>
                Sconsigliati gli esercizi a rischio per: <b>{zonesNow.map((z) => z.label.toLowerCase()).join(', ')}</b>.
              </p>
            )}
            {zonesPast.length > 0 && (
              <p>
                Da valutare (pregresso): <b>{zonesPast.map((z) => z.label.toLowerCase()).join(', ')}</b>.
              </p>
            )}
            {cons.conds.some((c) => ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza'].includes(c)) && (
              <p>
                Da tenere presente:{' '}
                <b>
                  {cons.conds
                    .filter((c) => ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza'].includes(c))
                    .map((c) => labelOf('cond', c).toLowerCase())
                    .join(', ')}
                </b>
                .
              </p>
            )}
            {cons.level === 'principiante' && (
              <p data-sum-level>
                Livello <b>principiante</b>: gli esercizi avanzati sono segnalati e, nella scelta dell'esercizio,
                compaiono prima le varianti più facili.
              </p>
            )}
            <p className="hint">
              Le schede segnalano gli esercizi del paziente e propongono alternative per lo stesso lavoro muscolare.
            </p>
          </>
        ) : (
          <p className="hint">Nessuna limitazione: le schede non cambiano.</p>
        )}
      </div>
      {condLabels.length > 0 && (
        <div className="sum-blk">
          <h3>
            <Ic n="heart" s={14} /> Condizioni segnalate
          </h3>
          <p>{condLabels.join(' · ')}</p>
        </div>
      )}
      {stale.length > 0 && (
        <div className="callout warn" data-anam-stale>
          <Ic n="alert" s={14} />
          <div>
            {stale.length === 1
              ? '1 piano alimentare già salvato non segue'
              : `${stale.length} piani alimentari già salvati non seguono`}{' '}
            ancora questa anamnesi. Aprilo e premi «Applica al piano».
            <div className="stale-l">
              {stale.slice(0, 4).map((pl) => (
                <button type="button" key={pl.id} className="link small" onClick={() => onOpenPlan('diet', pl.id)}>
                  {fmtDay(pl.date || pl.savedAt)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="sum-act">
        <button type="button" className="btn primary" onClick={() => onNew('diet')} data-anam-new-diet>
          <Ic n="leaf" s={14} /> Nuova dieta
        </button>
        <button type="button" className="btn primary" onClick={() => onNew('train')} data-anam-new-train>
          <Ic n="dumbbell" s={14} /> Nuova scheda
        </button>
      </div>
      <p className="hint">
        Sono segnalazioni di supporto basate sui nomi di alimenti ed esercizi: l’ultima parola è sempre tua.
      </p>
    </div>
  );
}
