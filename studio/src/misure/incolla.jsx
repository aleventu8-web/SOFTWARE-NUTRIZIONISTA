// Finestra «Incolla da Excel» delle Misurazioni: legge il testo copiato da un foglio e lo mette nelle righe e nelle date giuste.
import React, { useState, useMemo } from 'react';
import { Modal, cx } from '../ui.jsx';
import { rowLabel, planPaste, parseDatesOnly, pasteSummary, itDate } from '../../../src/misure.js';

// ---------------------------------------------------------------- finestra «Incolla da Excel»
export function PasteDialog({ onClose, onApply, onDates, dates, editIds, sex, groups, start }) {
  const [text, setText] = useState('');
  const [row, setRow] = useState(start.row);
  const [date, setDate] = useState(start.date);
  const cols = useMemo(() => (date && !dates.includes(date) ? [...dates, date].sort() : dates), [dates, date]);
  const groupOf = (id) => (groups.find((g) => g.ids.includes(id)) || {}).id || '';
  const plan = useMemo(
    () =>
      text.trim()
        ? planPaste({
            text,
            anchor: { row: Math.max(0, editIds.indexOf(row)), col: Math.max(0, cols.indexOf(date)) },
            rows: editIds,
            cols,
            sex,
            anchorGroup: groupOf(row),
          })
        : null,
    [text, row, date, cols, editIds, sex], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const MODE = {
    dated:
      'Righe con le date: le date diventano colonne (anche nuove) e i nomi delle righe dicono dove vanno i valori.',
    visits: 'Una visita per riga: la prima colonna contiene le date, le colonne seguenti le misure.',
    labelled: 'Nomi delle misure nella prima colonna: i valori vanno nella data scelta qui sotto.',
    positional:
      'Solo numeri: partono dalla misura e dalla data scelte qui sotto e proseguono verso il basso e verso destra.',
  };
  const onlyDates = useMemo(() => (text.trim() ? parseDatesOnly(text) : null), [text]);
  const freshDates = onlyDates ? onlyDates.filter((d) => !dates.includes(d)) : [];
  const ids = plan ? editIds.filter((id) => plan.ids.includes(id)) : [];
  const pd = plan ? plan.dates.slice(0, 8) : [];
  const at = {};
  if (plan) for (const w of plan.writes) at[`${w.d}|${w.id}`] = w.text;
  return (
    <Modal
      title="Incolla da Excel"
      wide
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={onlyDates ? !freshDates.length : !plan || !plan.count}
            onClick={() => (onlyDates ? onDates(freshDates) : onApply(plan))}
            data-ms-paste-ok
          >
            {onlyDates
              ? `Aggiungi ${freshDates.length} ${freshDates.length === 1 ? 'colonna' : 'colonne'}`
              : plan && plan.count
                ? `Inserisci ${plan.count} ${plan.count === 1 ? 'valore' : 'valori'}`
                : 'Inserisci'}
          </button>
        </>
      }
    >
      <p className="para">
        Copia le celle in Excel (anche un’intera colonna o tabella) e incollale qui con <kbd>Ctrl</kbd>+<kbd>V</kbd>. Le
        virgole, i punti e le unità («89,5 kg») vengono capiti; le celle vuote non cancellano nulla.
      </p>
      <textarea
        className="inp ms-pt"
        rows={7}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Incolla qui"
        data-ms-paste-text
        spellCheck={false}
      />
      {onlyDates && (
        <div className="ms-plan" data-ms-plan="dates">
          <p className="hint">
            Hai incollato solo date: diventano colonne vuote della tabella, dove poi scrivere o incollare i valori.
          </p>
          <p className={cx('ms-res', !freshDates.length && 'bad')} data-ms-summary>
            {freshDates.length
              ? `Nuove date: ${freshDates.map(itDate).join(', ')}`
              : 'Queste date ci sono già nella tabella'}
          </p>
        </div>
      )}
      {plan && !onlyDates && (
        <div className="ms-plan" data-ms-plan={plan.mode}>
          <p className="hint">{MODE[plan.mode]}</p>
          {(plan.mode === 'positional' || plan.mode === 'labelled') && (
            <div className="ms-start">
              {plan.mode === 'positional' && (
                <label className="fld">
                  <span>Parte dalla misura</span>
                  <select className="sel" value={row} onChange={(e) => setRow(e.target.value)} data-ms-start-row>
                    {editIds.map((id) => (
                      <option key={id} value={id}>
                        {rowLabel(id)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="fld">
                <span>Della data</span>
                <input
                  className="inp"
                  type="date"
                  value={date}
                  max="2100-12-31"
                  onChange={(e) => setDate(e.target.value)}
                  data-ms-start-date
                />
              </label>
            </div>
          )}
          <p className={cx('ms-res', !plan.count && 'bad')} data-ms-summary>
            {pasteSummary(plan)}
          </p>
          {plan.newDates.length > 0 && <p className="hint">Nuove date: {plan.newDates.map(itDate).join(', ')}</p>}
          {plan.count > 0 && (
            <div className="mt-sc ms-prev">
              <table>
                <thead>
                  <tr>
                    <th className="mt-l">Anteprima</th>
                    {pd.map((d) => (
                      <th key={d}>{itDate(d)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ids.slice(0, 14).map((id) => (
                    <tr key={id}>
                      <th className="mt-l">{rowLabel(id)}</th>
                      {pd.map((d) => (
                        <td key={d} className="mt-cv">
                          {at[`${d}|${id}`] || ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {(ids.length > 14 || plan.dates.length > 8) && (
                <p className="hint">Anteprima parziale: verranno inseriti tutti i valori.</p>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
