// Sezione «Esami del sangue»: tabella con una colonna per data. I valori si salvano nelle misurazioni (stesso giorno del controllo), non nell'anamnesi.
import React, { useState } from 'react';
import { Ic, cx } from '../ui.jsx';
import { upsertRow, normMeas, labRef, labRefText, outOfRef, metricsOfGroup } from '../../../src/track.js';
import { Sec, Grow, Drop, Fld } from './fields.jsx';
import { todayIso } from './helpers.js';

export function SezEsami({ f, p, onMeas }) {
  const { a, text } = f;
  const [labDate, setLabDate] = useState(todayIso); // data della prossima colonna di esami
  const [labPick, setLabPick] = useState([]); // esami aggiunti dall'elenco, anche se ancora senza valori
  // esami: tabella con una colonna per data; ogni valore si salva nel controllo di quella data (insieme alle misure dello stesso giorno)
  const setLab = (id, d, text) => {
    if (!onMeas) return;
    const row = normMeas(p.meas).rows.find((r) => r.d === d);
    const cur = row && row.v[id] != null ? String(row.v[id]).replace('.', ',') : '';
    if (String(text).trim() === cur) return;
    onMeas(upsertRow(p.meas, { d, v: { [id]: text } }));
  };
  const [labCols, setLabCols] = useState([]); // date aggiunte ma ancora senza valori
  return (
    <Sec
      id="esami"
      icon="heart"
      title="Esami del sangue"
      sub="Scegli gli esami e scrivi i valori. Per confrontare nel tempo aggiungi una colonna con la data del nuovo referto: i valori si salvano nelle misurazioni (grafici dell’Andamento e foglio Excel). Intervalli indicativi per adulti: la valutazione resta tua."
    >
      {(() => {
        const labs = metricsOfGroup(p.meas, 'lab');
        const mrows = normMeas(p.meas).rows;
        const hasAny = (r) => labs.some((m) => r.v[m.id] != null);
        const dated = [...new Set([...mrows.filter(hasAny).map((r) => r.d), ...labCols])].sort();
        const cols = dated.length ? dated : [labDate]; // sempre almeno una colonna in cui scrivere
        const rowOf = (d) => mrows.find((r) => r.d === d);
        const has = (id) =>
          cols.some((d) => {
            const r = rowOf(d);
            return r && r.v[id] != null;
          });
        const shownIds = labs.filter((m) => has(m.id) || labPick.includes(m.id)).map((m) => m.id);
        const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
        const addCol = () => {
          if (labDate && !cols.includes(labDate)) setLabCols((l) => [...l, labDate]);
        };
        const dropCol = (d) => setLabCols((l) => l.filter((x) => x !== d));
        // Invio scende alla riga sotto, nella stessa colonna
        const down = (e, d) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          e.stopPropagation();
          const all = [...document.querySelectorAll(`.lab-tab input[data-lab-d="${d}"]`)];
          const k = all.indexOf(e.currentTarget);
          const nx = all[k + 1];
          if (nx) nx.focus();
          else e.currentTarget.blur();
        };
        return (
          <>
            <div className="lab-bar">
              <div className="lab-add">
                <Drop
                  multi
                  hideChips
                  items={labs.map((m) => ({ id: m.id, label: m.label, hint: m.unit }))}
                  value={shownIds}
                  onPick={(id) => {
                    if (!has(id)) setLabPick((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
                  }}
                  dk="lab"
                  label="Esami da aggiungere"
                  empty="Aggiungi un esame: scrivi per cercare…"
                />
              </div>
              <div className="lab-col">
                <input
                  className="inp"
                  type="date"
                  value={labDate}
                  max={todayIso()}
                  onChange={(e) => e.target.value && setLabDate(e.target.value)}
                  aria-label="Data del referto"
                  data-f="lab-date"
                />
                {dated.length > 0 && (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={addCol}
                    disabled={!onMeas || cols.includes(labDate)}
                    title="Aggiunge una colonna con questa data, per confrontare con i referti precedenti"
                    data-lab-addcol
                  >
                    <Ic n="plus" s={13} /> Colonna
                  </button>
                )}
              </div>
            </div>
            {!onMeas && <p className="hint">Si inseriscono dalla scheda Andamento.</p>}
            {shownIds.length === 0 ? (
              <p className="hint lab-empty">
                Nessun esame in tabella. Aggiungili dall’elenco qui sopra oppure{' '}
                <button
                  type="button"
                  className="link"
                  onClick={() => setLabPick(labs.filter((m) => m.quick).map((m) => m.id))}
                  data-lab-quick
                >
                  inserisci gli esami più comuni
                </button>
                .
              </p>
            ) : (
              <div className="lab-tab-wrap">
                <table className="lab-tab" data-lab-table>
                  <thead>
                    <tr>
                      <th className="lt-n" scope="col">
                        Esame
                      </th>
                      <th className="lt-r" scope="col">
                        Rif.
                      </th>
                      {cols.map((d) => (
                        <th key={d} className="lt-d" scope="col" data-lab-col={d}>
                          {dm(d)}
                          {labCols.includes(d) && !mrows.some((r) => r.d === d && hasAny(r)) && (
                            <button
                              type="button"
                              className="lt-x"
                              aria-label={'Togli la colonna del ' + dm(d)}
                              onClick={() => dropCol(d)}
                            >
                              ×
                            </button>
                          )}
                        </th>
                      ))}
                      <th className="lt-e" aria-hidden="true" />
                    </tr>
                  </thead>
                  <tbody>
                    {shownIds.map((id) => {
                      const mt = labs.find((x) => x.id === id);
                      const ref = labRef(p.meas, id, a.sex);
                      const refTxt = labRefText(p.meas, id, a.sex);
                      return (
                        <tr key={id} data-lab-row={id}>
                          <th className="lt-n" scope="row">
                            {mt.label} <small>{mt.unit}</small>
                          </th>
                          <td className="lt-r">{refTxt}</td>
                          {cols.map((d) => {
                            const r = rowOf(d);
                            const val = r && r.v[id] != null ? r.v[id] : null;
                            const v = val != null ? String(val).replace('.', ',') : '';
                            const out = val != null && outOfRef(ref, val);
                            const low = out && ref[0] != null && val < ref[0];
                            return (
                              <td key={d} className={cx('lt-v', out && 'out', out && (low ? 'basso' : 'alto'))}>
                                <input
                                  key={d + id + v}
                                  className="inp"
                                  inputMode="decimal"
                                  maxLength={8}
                                  defaultValue={v}
                                  onBlur={(e) => setLab(id, d, e.target.value)}
                                  onKeyDown={(e) => down(e, d)}
                                  disabled={!onMeas}
                                  title={
                                    out ? `${low ? 'Sotto' : 'Sopra'} l’intervallo indicativo (${refTxt})` : undefined
                                  }
                                  aria-label={`${mt.label}, ${dm(d)}`}
                                  data-lab={id}
                                  data-lab-d={d}
                                />
                              </td>
                            );
                          })}
                          <td className="lt-e">
                            {!has(id) && (
                              <button
                                type="button"
                                className="lt-x"
                                aria-label={'Togli ' + mt.label}
                                onClick={() => setLabPick((l) => l.filter((x) => x !== id))}
                              >
                                ×
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        );
      })()}
      <Fld label="Altri esami e note sui referti" hint="(per ciò che non è nell’elenco)">
        <Grow multi className="inp" rows={1} value={a.labs} onChange={text('labs')} data-f="labs" />
      </Fld>
    </Sec>
  );
}
