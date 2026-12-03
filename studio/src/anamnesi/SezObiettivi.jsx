// Sezione «Obiettivi»: gli obiettivi scelti dall'elenco e quello scritto con le parole del paziente.
import React from 'react';
import { GOALS } from '../../../src/constraints.js';
import { Sec, Grow, Drop, Fld } from './fields.jsx';

export function SezObiettivi({ f }) {
  const { a, tog, text } = f;
  return (
    <Sec id="dati" icon="target" title="Obiettivi">
      <Fld label="Obiettivi">
        <Drop
          multi
          items={GOALS.map(([id, l]) => ({ id, label: l }))}
          value={a.goals}
          onPick={(id) => tog('goals', id)}
          dk="goal"
          label="Obiettivi"
          empty="Nessuno"
        />
      </Fld>
      <Fld label="L’obiettivo con le sue parole" hint="(facoltativo)">
        <Grow
          multi
          className="inp"
          rows={1}
          value={a.goalNote}
          onChange={text('goalNote')}
          placeholder="es. perdere 6 kg entro l’estate e stare meglio con la schiena"
          data-f="goalNote"
          autoComplete="off"
        />
      </Fld>
    </Sec>
  );
}
