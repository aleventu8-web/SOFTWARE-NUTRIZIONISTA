// Sezione «Stile di vita»: lavoro, fumo, sonno, stress, motivazione, movimento.
import React from 'react';
import { SMOKE, SLEEPS } from '../../../src/constraints.js';
import { Sec, Grow, Drop, Fld } from './fields.jsx';

export function SezStileDiVita({ f }) {
  const { a, set, one, text } = f;
  return (
    <Sec id="vita" icon="sun" title="Stile di vita">
      <Fld label="Lavoro / attività quotidiana">
        <Grow
          className="inp"
          value={a.job}
          onChange={text('job')}
          placeholder="es. impiegata, sedentario"
          data-f="job"
        />
      </Fld>
      <div className="grid2">
        <Fld label="Fumo">
          <Drop
            items={SMOKE.map(([id, l]) => ({ id, label: l }))}
            value={a.smoke}
            onPick={(id) => one('smoke', id)}
            dk="smoke"
            label="Fumo"
          />
          {a.smoke && a.smoke !== 'no' && (
            <Grow
              className="inp"
              value={a.smokeNote}
              onChange={text('smokeNote')}
              placeholder="quante al giorno, da quanto"
              data-f="smokeNote"
            />
          )}
        </Fld>
        <Fld label="Sonno">
          <Drop
            items={SLEEPS.map(([id, l]) => ({ id, label: l }))}
            value={a.sleep}
            onPick={(id) => one('sleep', id)}
            dk="sleep"
            label="Sonno"
          />
          <input
            className="inp"
            inputMode="decimal"
            maxLength={4}
            value={a.sleepH}
            onChange={text('sleepH')}
            placeholder="ore a notte"
            data-f="sleepH"
          />
        </Fld>
        <Fld label="Stress" hint="da 1 a 10">
          <select className="sel" value={a.stress} onChange={(e) => set({ stress: e.target.value })} data-f="stress">
            <option value="">Non indicato</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </select>
        </Fld>
        <Fld label="Motivazione" hint="da 1 a 10">
          <select className="sel" value={a.motiv} onChange={(e) => set({ motiv: e.target.value })} data-f="motiv">
            <option value="">Non indicato</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </select>
        </Fld>
        <Fld label="Attività fisica e movimento">
          <Grow className="inp" value={a.move} onChange={text('move')} data-f="move" />
        </Fld>
        {a.steps && (
          <Fld
            label="Passi o km al giorno"
            hint="(nota precedente: ora passi, km o minuti si inseriscono in «Dispendio energetico»)"
          >
            <Grow className="inp" value={a.steps} onChange={text('steps')} data-f="steps" />
          </Fld>
        )}
        <Fld label="Con chi vive">
          <Grow className="inp" value={a.cohab} onChange={text('cohab')} data-f="cohab" />
        </Fld>
      </div>
      <Grow
        multi
        className="inp"
        rows={1}
        value={a.life}
        onChange={text('life')}
        placeholder="Sonno (ore e qualità), stress, fumo, alcol, acqua, passi al giorno, lavoro sedentario…"
        aria-label="Stile di vita"
        data-f="life"
      />
    </Sec>
  );
}
