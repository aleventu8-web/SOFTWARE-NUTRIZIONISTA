// Sezione «Alimentazione»: diete speciali, scelte, allergie e intolleranze (vincoli che cambiano i piani alimentari), abitudini e giornata tipo.
import React from 'react';
import { DIETS, ALLERGENS, CHOICES, MEALS } from '../../../src/constraints.js';
import { Sec, Grow, Drop, Fld } from './fields.jsx';

export function SezAlimentazione({ f }) {
  const { a, aRef, set, tog, togLink, addX, dropX, text } = f;
  return (
    <Sec
      id="alim"
      icon="leaf"
      title="Alimentazione"
      sub="Queste scelte cambiano i piani alimentari di questo paziente: il programma imposta la variante giusta, segna gli alimenti in conflitto e li esclude dalla settimana generata."
    >
      <div className="grid2">
        <Fld label="Diete speciali">
          <Drop
            multi
            items={DIETS}
            value={a.diets}
            onPick={(id) => togLink('diets', id)}
            dk="diet"
            label="Diete speciali"
            empty="Nessuna"
            others={a.dietsX}
            onAddOther={(t) => addX('dietsX', t)}
            onDropOther={(t) => dropX('dietsX', t)}
          />
        </Fld>
        <Fld label="Scelte alimentari">
          <Drop
            multi
            items={CHOICES}
            value={a.choices}
            onPick={(id) => tog('choices', id)}
            dk="choice"
            label="Scelte alimentari"
            empty="Nessuna"
            others={a.choicesX}
            onAddOther={(t) => addX('choicesX', t)}
            onDropOther={(t) => dropX('choicesX', t)}
          />
        </Fld>
      </div>
      <Fld label="Allergie e intolleranze" hint="(i 14 allergeni del Regolamento UE 1169/2011 e il lattosio)">
        <Drop
          multi
          items={ALLERGENS}
          value={a.allergies}
          onPick={(id) => togLink('allergies', id)}
          dk="allergy"
          label="Allergie e intolleranze"
          empty="Nessuna"
          others={a.allergiesX}
          onAddOther={(t) => addX('allergiesX', t)}
          onDropOther={(t) => dropX('allergiesX', t)}
        />
      </Fld>
      <Fld
        label="Alimenti da evitare o non graditi"
        hint="(separati da virgola: il programma segna ogni alimento che li contiene)"
      >
        <Grow
          className="inp"
          value={a.avoid}
          onChange={text('avoid')}
          placeholder="es. funghi, cipolla, coriandolo"
          data-f="avoid"
        />
      </Fld>
      <Fld label="Abitudini alimentari">
        <Grow
          multi
          className="inp"
          rows={1}
          value={a.habits}
          onChange={text('habits')}
          placeholder="Pasti al giorno e orari, dove mangia, chi cucina, appetito e fame nervosa, spuntini, bevande…"
          data-f="habits"
        />
      </Fld>
      <div className="grid2">
        <Fld label="Preferenze alimentari">
          <Grow
            className="inp"
            value={a.prefs}
            onChange={text('prefs')}
            placeholder="cibi che ama, cucina preferita"
            data-f="prefs"
          />
        </Fld>
        <Fld label="Diete fatte in passato ed esperienze">
          <Grow className="inp" value={a.pastDiets} onChange={text('pastDiets')} data-f="pastDiets" />
        </Fld>
        <Fld label="Rapporto con il cibo" hint="(fame nervosa, abbuffate, senso di colpa…)">
          <Grow className="inp" value={a.rel} onChange={text('rel')} data-f="rel" />
        </Fld>
        <Fld label="Pasti fuori casa" hint="(quanti a settimana)">
          <Grow className="inp" value={a.eatOut} onChange={text('eatOut')} data-f="eatOut" />
        </Fld>
        <Fld label="Chi cucina in casa">
          <Grow className="inp" value={a.cook} onChange={text('cook')} data-f="cook" />
        </Fld>
        <Fld label="Acqua" hint="litri al giorno">
          <input
            className="inp"
            inputMode="decimal"
            maxLength={5}
            value={a.water}
            onChange={text('water')}
            data-f="water"
          />
        </Fld>
        <Fld label="Alcol">
          <Grow
            className="inp"
            value={a.alcohol}
            onChange={text('alcohol')}
            placeholder="es. 2 bicchieri nel weekend"
            data-f="alcohol"
          />
        </Fld>
      </div>
      <Fld label="Giornata tipo">
        <div className="day-grid">
          {MEALS.map(([id, l]) => (
            <label key={id} className="day-i">
              <span>{l}</span>
              <Grow
                className="inp"
                value={a.day[id]}
                onChange={(e) => set({ day: { ...aRef.current.day, [id]: e.target.value } })}
                data-f={'day-' + id}
              />
            </label>
          ))}
        </div>
      </Fld>
    </Sec>
  );
}
