// Sezione «Allenamento»: zone con dolore o limitazioni (segnalano gli esercizi nelle schede), livello, luogo, PAR-Q+, certificato.
import React from 'react';
import { Ic, cx } from '../ui.jsx';
import { ZONES, LIMIT_NOW, LIMIT_PAST } from '../../../src/constraints.js';
import { Sec, Grow, Drop, Fld } from './fields.jsx';
import { LEVELS, PLACES, PARQ } from './helpers.js';

export function SezAllenamento({ f }) {
  const { a, aRef, set, one, text, setZone } = f;
  return (
    <Sec
      id="alle"
      icon="dumbbell"
      title="Allenamento (facoltativo)"
      sub="Indica dove ha dolore o limitazioni: gli esercizi a rischio vengono segnalati nelle schede e, di default, nascosti dalla scelta degli esercizi."
    >
      <div className="zones" role="group" aria-label="Zone con dolore o limitazioni">
        {ZONES.map((z) => {
          const v = a.limits[z.id] || 0;
          return (
            <div className="zone" key={z.id}>
              <span className="z-n">{z.label}</span>
              <div className="seg" role="radiogroup" aria-label={z.label}>
                {[
                  [0, 'Ok'],
                  [LIMIT_NOW, 'Attuale'],
                  [LIMIT_PAST, 'Pregresso'],
                ].map(([n, l]) => (
                  <button
                    type="button"
                    key={n}
                    role="radio"
                    aria-checked={v === n}
                    className={cx('seg-b', v === n && 'on', n === LIMIT_NOW && 'now', n === LIMIT_PAST && 'past')}
                    onClick={() => setZone(z.id, n)}
                    data-zone={z.id}
                    data-v={n}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p className="hint">
        <b>Attuale</b>: dolore o limitazione in corso, gli esercizi più a rischio sono sconsigliati. <b>Pregresso</b>:
        recuperato, gli esercizi più impegnativi restano da valutare.
      </p>
      <Fld label="Dettagli" hint="(diagnosi, cosa scatena il dolore, indicazioni del fisioterapista)">
        <Grow multi className="inp" rows={1} value={a.limitsNote} onChange={text('limitsNote')} data-f="limitsNote" />
      </Fld>
      <div className="grid2">
        <Fld label="Livello">
          <Drop
            items={LEVELS.map(([id, l]) => ({ id, label: l }))}
            value={a.level}
            onPick={(id) => one('level', id)}
            dk="level"
            label="Livello"
          />
        </Fld>
        <Fld label="Dove si allena">
          <Drop
            items={PLACES.map(([id, l]) => ({ id, label: l }))}
            value={a.place}
            onPick={(id) => one('place', id)}
            dk="place"
            label="Dove si allena"
          />
        </Fld>
      </div>
      <Fld label="Giorni a settimana in cui può allenarsi">
        <Drop
          items={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: n, label: String(n) }))}
          value={a.days || ''}
          onPick={(n) => set({ days: aRef.current.days === n ? 0 : n })}
          dk="days"
          label="Giorni a settimana"
        />
      </Fld>
      <div className="parq">
        <b>PAR-Q+</b> <small>(questionario di idoneità all’attività fisica)</small>
        <p className="hint">
          Il questionario ufficiale è gratuito e non si può modificare né riprodurre: compilalo dal sito ufficiale{' '}
          <b>www.parqplus.org</b> e qui registra solo data ed esito.
        </p>
        <div className="grid2">
          <Fld label="Data">
            <input
              className="inp"
              type="date"
              value={a.parq.date}
              onChange={(e) => set({ parq: { ...aRef.current.parq, date: e.target.value } })}
              data-f="parq-date"
            />
          </Fld>
          <Fld label="Esito">
            <select
              className="sel"
              value={a.parq.result}
              onChange={(e) => set({ parq: { ...aRef.current.parq, result: e.target.value } })}
              data-f="parq-result"
            >
              {PARQ.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Fld>
        </div>
        {a.parq.result === 'pos' && (
          <p className="callout warn">
            <Ic n="alert" s={14} />
            <span>
              Con almeno un SÌ il PAR-Q+ prevede domande di approfondimento e, secondo l’esito, il parere di un medico o
              di un professionista qualificato prima di iniziare.
            </span>
          </p>
        )}
      </div>
      <Fld label="Certificato medico" hint="(tipo e scadenza)">
        <Grow
          className="inp"
          value={a.cert}
          onChange={text('cert')}
          placeholder="es. non agonistico, scade 03/2027"
          data-f="cert"
        />
      </Fld>
    </Sec>
  );
}
