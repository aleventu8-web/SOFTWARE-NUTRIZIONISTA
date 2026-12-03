// Carboidrati nei giorni di allenamento: il programma propone un punto di partenza (fasce Academy/DC/ACSM 2016), decide il professionista.
// DATI SANITARI: peso e scelte stanno nei controlli del paziente (solo sul dispositivo e nei file di copia); mai nei PDF.
import React from 'react';
import { Ic, cx } from './ui.jsx';
import { FUEL_LEVELS, FUEL_REF, KCAL_PER_G_CARB, proposeFuel, fuelPlan, fuelNotes } from '../../src/fuel.js';
import { latestOf, setFuel, numText, parseNum } from '../../src/track.js';
import { fmtDay } from './util.js';

const nf = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function FuelCard({ meas, anamDays, onChange }) {
  const f = meas.fuel;
  const w = latestOf(meas, 'peso');
  const days = f.days || anamDays || 0;
  const plan = fuelPlan(w && w.v, { ...f, days });
  const notes = fuelNotes(f, f.lvl);
  const set = (patch) => onChange(setFuel(meas, patch));
  const pickLevel = (id) => {
    const pr = proposeFuel(id);
    // cambiando livello il programma ripropone i valori solo se non li hai già scritti tu
    set(f.rest == null && f.train == null ? { lvl: id, ...pr } : { lvl: id });
  };
  const num = (k) => (e) => set({ [k]: parseNum(e.target.value) == null ? null : parseNum(e.target.value) });
  return (
    <section className="card fuel" data-fuel>
      <h2>
        <Ic n="leaf" s={16} /> Carboidrati nei giorni di allenamento
      </h2>
      <p className="hint">
        Un punto di partenza per decidere quanti carboidrati dare nei giorni in cui il paziente si allena rispetto ai
        giorni di riposo. Il programma propone, <b>decidi tu</b>: i valori si possono cambiare e non modificano da soli
        nessuna dieta.
      </p>
      <div className="fld">
        <span>Quanto è impegnativo l’allenamento</span>
        <div className="pills" role="radiogroup" aria-label="Impegno dell’allenamento">
          {FUEL_LEVELS.map((l) => (
            <button
              type="button"
              key={l.id}
              role="radio"
              aria-checked={f.lvl === l.id}
              className={cx('pill', f.lvl === l.id && 'on')}
              onClick={() => pickLevel(l.id)}
              data-fuel-lvl={l.id}
              title={l.hint}
            >
              {l.label}
            </button>
          ))}
        </div>
        {f.lvl && (
          <small className="hint">
            {FUEL_LEVELS.find((l) => l.id === f.lvl).hint}: {FUEL_LEVELS.find((l) => l.id === f.lvl).lo}–
            {FUEL_LEVELS.find((l) => l.id === f.lvl).hi} g/kg al giorno
          </small>
        )}
      </div>
      <div className="fuel-grid">
        <label className="fld">
          <span>
            Giorno di riposo <small>(g/kg)</small>
          </span>
          <input
            className="inp"
            inputMode="decimal"
            value={f.rest == null ? '' : numText(f.rest)}
            onChange={num('rest')}
            data-fuel-rest
            aria-label="Carboidrati nel giorno di riposo, grammi per chilo"
          />
        </label>
        <label className="fld">
          <span>
            Giorno di allenamento <small>(g/kg)</small>
          </span>
          <input
            className="inp"
            inputMode="decimal"
            value={f.train == null ? '' : numText(f.train)}
            onChange={num('train')}
            data-fuel-train
            aria-label="Carboidrati nel giorno di allenamento, grammi per chilo"
          />
        </label>
        <div className="fld">
          <span>Giorni di allenamento a settimana</span>
          <div className="pills" role="radiogroup" aria-label="Giorni di allenamento a settimana">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button
                type="button"
                key={n}
                role="radio"
                aria-checked={days === n}
                className={cx('pill', days === n && 'on')}
                onClick={() => set({ days: n })}
                data-fuel-days={n}
              >
                {n}
              </button>
            ))}
          </div>
          {!f.days && anamDays > 0 && (
            <small className="hint">
              Proposto dall’anamnesi: {anamDays} {anamDays === 1 ? 'giorno' : 'giorni'}.
            </small>
          )}
        </div>
      </div>
      {f.lvl && (
        <button type="button" className="btn sm" onClick={() => set(proposeFuel(f.lvl))} data-fuel-propose>
          <Ic n="reset" s={13} /> Rimetti i valori proposti
        </button>
      )}

      {!w && (
        <p className="callout warn" data-fuel-noweight>
          <Ic n="alert" s={14} />
          <span>Serve il peso: registralo in un controllo e qui compaiono i grammi.</span>
        </p>
      )}
      {w && !plan && (
        <p className="hint" data-fuel-wait>
          Scegli l’impegno dell’allenamento (o scrivi i due valori) per vedere i grammi.
        </p>
      )}
      {plan && (
        <div className="fuel-res" data-fuel-res>
          <table>
            <thead>
              <tr>
                <th />
                <th>Carboidrati</th>
                <th>g/kg</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Giorno di riposo</th>
                <td data-fuel-g="rest">
                  <b>{nf(plan.rest)} g</b>
                </td>
                <td>{numText(f.rest)}</td>
              </tr>
              <tr>
                <th>Giorno di allenamento</th>
                <td data-fuel-g="train">
                  <b>{nf(plan.train)} g</b>
                </td>
                <td>{numText(f.train)}</td>
              </tr>
              <tr className="diff">
                <th>Differenza</th>
                <td data-fuel-g="diff">
                  {plan.diffG >= 0 ? '+' : '−'}
                  {nf(Math.abs(plan.diffG))} g{' '}
                  <small>
                    ({plan.diffKcal >= 0 ? '+' : '−'}
                    {nf(Math.abs(plan.diffKcal))} kcal)
                  </small>
                </td>
                <td />
              </tr>
            </tbody>
          </table>
          <p className="hint" data-fuel-week>
            Con {plan.days} {plan.days === 1 ? 'giorno' : 'giorni'} di allenamento la media della settimana è{' '}
            <b>{nf(plan.avgG)} g al giorno</b> ({numText(plan.avgGkg)} g/kg), calcolata sul peso di{' '}
            {numText(plan.weight)} kg del {fmtDay(w.d)}. {KCAL_PER_G_CARB} kcal per grammo di carboidrato.
          </p>
          {notes.map((n) => (
            <p className="callout warn" key={n} data-fuel-note>
              <Ic n="alert" s={14} />
              <span>{n}</span>
            </p>
          ))}
        </div>
      )}
      <p className="hint fuel-ref">
        Fasce di riferimento (g di carboidrati per kg al giorno): leggero 3–5 · moderato 5–7 · alto 6–10 · molto alto
        8–12. Pensate per persone molto attive e atleti: con poco allenamento, patologie (per esempio diabete) o
        obiettivo di dimagrimento valuta caso per caso, tenendo conto del totale delle calorie. Fonte: {FUEL_REF}.
      </p>
    </section>
  );
}
