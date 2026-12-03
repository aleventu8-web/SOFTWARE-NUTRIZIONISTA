// Dettagli di un esercizio, sotto la sua riga: come progredisce (tipo di esercizio), carico ed esecuzione (o i dettagli del cardio),
// esercizio diverso nelle ultime schede e note. Nella pagina «Sedute» valgono per tutte le schede; in una scheda aperta
// dalla «Progressione» valgono solo per quella scheda (puntino arancione).
import React from 'react';
import { Icon, Chip, TextCommit, cx } from '../ui.jsx';
import { phaseOf } from '../../../src/phases.js';
import { getProfile } from '../engine.js';
import { TypeSelect, typeTrend, words, weekRangeText } from './common.jsx';
import { varWriter, LoadField, TempoField, TechField, WarmField, CardioFields } from './varFields.jsx';

function Notes({ isBase, row, block, itemId, target, w, dispatch, weekLabel, W }) {
  if (!isBase) {
    const wn = (target.weekNote && target.weekNote[w]) || '';
    const autos = row.noteParts.filter((p) => p.k === 'spec' || p.k === 'uni');
    return (
      <>
        <div className="nfield">
          <label>
            Nota per il paziente <span className="sub">solo {weekLabel}</span>
          </label>
          <TextCommit
            value={wn}
            rows={2}
            placeholder="Es. Esercizio guida: aumenta il carico quando…"
            onCommit={(t) => dispatch({ type: 'block.weekNote', id: block.id, w, text: t })}
          />
        </div>
        {(target.noteClient || target.noteCoach) && (
          <div className="nfield">
            <label>Note di tutte le {W.all}</label>
            <p className="hint small">
              {target.noteClient && (
                <>
                  Per il paziente: {target.noteClient}
                  <br />
                </>
              )}
              {target.noteCoach && (
                <>
                  <Icon n="lock" s={11} /> Privata: {target.noteCoach}
                  <br />
                </>
              )}
              Si cambiano nella pagina «Sedute».
            </p>
          </div>
        )}
        {autos.length > 0 && (
          <div className="autos">
            <span className="sub">Note automatiche:</span>{' '}
            {autos.map((a) => (
              <Chip key={a.k} tone="auto">
                {a.text}
              </Chip>
            ))}
            <button
              type="button"
              className="link"
              onClick={() =>
                dispatch({ type: 'block.over', id: block.id, w, field: 'autoOff', value: row.autoOff ? null : true })
              }
            >
              {row.autoOff ? 'Riattiva' : `Nascondi in ${weekLabel}`}
            </button>
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <div className="nfield">
        <label>
          Nota per il paziente <span className="sub">(in tutte le {W.all})</span>
        </label>
        <TextCommit
          value={target.noteClient}
          rows={2}
          placeholder="Es. indicazioni tecniche, regole generali…"
          onCommit={(t) => dispatch({ type: 'block.set', id: block.id, itemId, patch: { noteClient: t } })}
        />
      </div>
      <div className="nfield coach">
        <label>
          <Icon n="lock" s={12} /> Appunto tecnico{' '}
          <span className="sub">(privato: non compare nella scheda del paziente)</span>
        </label>
        <TextCommit
          value={target.noteCoach}
          rows={2}
          placeholder="Es. regressione se dolore alla spalla, carico dell'ultimo ciclo…"
          onCommit={(t) => dispatch({ type: 'block.set', id: block.id, itemId, patch: { noteCoach: t } })}
        />
      </div>
    </>
  );
}

export default function ExDetails({
  mode,
  row,
  block,
  itemId,
  w,
  plan,
  lib,
  dispatch,
  openPicker,
  inGroup,
  onShowProgress,
}) {
  const isBase = mode === 'base';
  const W = words(plan);
  const weekLabel = phaseOf(plan, w).label;
  const wr = varWriter({ dispatch, block, itemId, row, w, isBase });
  const target = wr.target;
  const ids = { id: block.id, itemId };
  const cardio = row.cardio && !inGroup;
  // esercizio diverso nel secondo blocco di schede (es. schede 4–6)
  const canV2 = isBase && plan.params.weeks > (plan.params.blockLen || 3);
  const v2 = target.exId2 && target.exId2 !== target.exId ? target.exId2 : '';
  const range2 = weekRangeText(plan.params, 1);
  const pickV2 = () =>
    openPicker({
      title: `Esercizio delle ${W.all} ${range2}`,
      current: v2 || row.exId,
      onPick: (exId) => dispatch({ type: 'block.variant', ...ids, exId }),
    });
  return (
    <div className={cx('exd', !isBase && 'wk')} data-ex-details>
      <section className="exd-s exd-prog">
        <h6>Progressione</h6>
        {isBase ? (
          <TypeSelect
            plan={plan}
            value={row.role}
            className="sel exd-type"
            onChange={(v) => dispatch({ type: 'block.set', ...ids, patch: { role: v } })}
          />
        ) : (
          <b className="exd-tn">{getProfile(plan, row.role).name}</b>
        )}
        <p className="exd-trend" title={`Dalla ${W.one} 1 all'ultima`}>
          {typeTrend(plan, row.role)}
        </p>
        {onShowProgress && (
          <button type="button" className="link small" onClick={onShowProgress} data-show-progress>
            Vedi e cambia {W.one} per {W.one}
          </button>
        )}
        {canV2 && !inGroup && (
          <div className="exd-v2">
            <span className="sub">
              Nelle {W.all} {range2}:
            </span>
            <button type="button" className="link" onClick={pickV2} data-variant-pick>
              {v2 ? (lib.get(v2) || {}).name || '(non in libreria)' : 'stesso esercizio · cambia…'}
            </button>
            {v2 && (
              <button
                type="button"
                className="iconbtn"
                aria-label={`Stesso esercizio in tutte le ${W.all}`}
                title={`Stesso esercizio in tutte le ${W.all}`}
                onClick={() => dispatch({ type: 'block.variant', ...ids, exId: '' })}
              >
                <Icon n="x" s={13} />
              </button>
            )}
          </div>
        )}
        {!isBase && <p className="hint small">Il tipo di esercizio si cambia nella pagina «Sedute».</p>}
      </section>
      <section className="exd-s exd-vars">
        <h6>
          {cardio ? 'Dettagli del cardio' : 'Carico ed esecuzione'}
          {!isBase && <small> solo {weekLabel}</small>}
        </h6>
        <div className="xv-grid">
          {cardio ? (
            <CardioFields wr={wr} row={row} />
          ) : (
            <>
              <LoadField wr={wr} row={row} />
              <TempoField wr={wr} row={row} />
              {!inGroup && <TechField wr={wr} row={row} />}
              {!inGroup && <WarmField wr={wr} row={row} />}
            </>
          )}
        </div>
      </section>
      {(isBase || !itemId) && (
        <section className="exd-s exd-notes">
          <h6>Note</h6>
          <Notes
            isBase={isBase}
            row={row}
            block={block}
            itemId={itemId}
            target={target}
            w={w}
            dispatch={dispatch}
            weekLabel={weekLabel}
            W={W}
          />
        </section>
      )}
    </div>
  );
}
