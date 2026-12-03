// Parametri per costruire una scheda: il modulo `AutoForm` (usato in «Impostazioni iniziali» della scelta della scheda) e la finestra
// `AutoDialog`, che serve solo a modificare i parametri di un protocollo «da parametri» già salvato.
import React, { useState, useMemo } from 'react';
import { Modal, Seg, cx } from './ui.jsx';
import { MUSCLES, LEVELS } from './engine.js';
import {
  GOALS,
  SPLITS,
  VOLUMES,
  EQUIP,
  EQUIP_PRESETS,
  DURATIONS,
  normAuto,
  structureOf,
  weeklySets,
  autoSplit,
} from './autoplan.js';

const MUSCLE_LABEL = Object.fromEntries(MUSCLES.map((m) => [m.id, m.label]));
const MAIN = [
  'petto',
  'dorso',
  'spalle',
  'quadricipiti',
  'ischiocrurali',
  'glutei',
  'bicipiti',
  'tricipiti',
  'polpacci',
  'addome',
];

// valori di partenza dai dati del paziente (anamnesi), se ci sono
export function autoFromCons(cons) {
  const a = {};
  if (!cons) return a;
  if (['principiante', 'intermedio', 'avanzato'].includes(cons.level)) a.level = cons.level;
  if (cons.days >= 1 && cons.days <= 7) a.days = Math.min(6, cons.days);
  if (cons.place === 'casa') a.equip = EQUIP_PRESETS.casa;
  else if (cons.place === 'outdoor') a.equip = EQUIP_PRESETS.minimo;
  const g = (cons.goals || [])[0];
  const map = {
    dimagrimento: 'dimagrimento',
    massa: 'ipertrofia',
    ricomposizione: 'ricomposizione',
    salute: 'salute',
    performance: 'forza',
  };
  if (g && map[g]) a.goal = map[g];
  return a;
}

// il modulo con tutti i parametri della scheda; `a` sono i parametri (già normalizzati), `setA` li cambia.
// Una regola sola per l'aspetto: menu a tendina per le scelte con nomi lunghi, pulsanti affiancati per le scelte brevi,
// pillole (tutte uguali: grigie, verdi se scelte) per le scelte multiple.
export function AutoForm({ a, setA }) {
  const set = (k, v) => setA((x) => normAuto({ ...x, [k]: v }));
  const tog = (k, id) =>
    setA((x) => normAuto({ ...x, [k]: x[k].includes(id) ? x[k].filter((y) => y !== id) : [...x[k], id] }));
  const st = useMemo(() => structureOf(a), [a]);
  const eq = EQUIP_PRESETS;
  const preset = (Object.entries(eq).find(
    ([, v]) => v.length === a.equip.length && v.every((q) => a.equip.includes(q)),
  ) || ['su misura'])[0];
  const muscles = [...new Set(st.sessions.flatMap((s) => s.muscles))];
  const yn = [
    { v: true, l: 'Sì' },
    { v: false, l: 'No' },
  ];
  return (
    <div className="af" data-af>
      <div className="af-row c3">
        <label className="fld">
          <span>Obiettivo</span>
          <select
            className="sel"
            value={a.goal}
            onChange={(e) => set('goal', e.target.value)}
            data-auto-f="goal"
            title={(GOALS.find((g) => g.id === a.goal) || {}).hint}
          >
            {GOALS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="fld">
          <span>Livello</span>
          <select className="sel" value={a.level} onChange={(e) => set('level', e.target.value)} data-auto-f="level">
            {Object.entries(LEVELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label} ({v.range[0]}–{v.range[1]} serie/muscolo)
              </option>
            ))}
          </select>
        </label>
        <label className="fld">
          <span>Struttura delle sedute</span>
          <select className="sel" value={a.split} onChange={(e) => set('split', e.target.value)} data-auto-f="split">
            {SPLITS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id === 'auto'
                  ? `Automatica (${(SPLITS.find((x) => x.id === autoSplit(a.days)) || {}).label})`
                  : s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="af-row c3">
        <div className="fld">
          <span>Allenamenti a settimana</span>
          <Seg
            small
            label="Allenamenti a settimana"
            value={a.days}
            onChange={(v) => set('days', v)}
            options={[1, 2, 3, 4, 5, 6].map((n) => ({ v: n, l: String(n) }))}
          />
        </div>
        <div className="fld">
          <span>Durata massima di una seduta</span>
          <Seg
            small
            label="Durata"
            value={a.minutes}
            onChange={(v) => set('minutes', v)}
            options={DURATIONS.map((n) => ({ v: n, l: `${n}′` }))}
          />
        </div>
        <div className="fld">
          <span>
            Volume <small>(serie per muscolo nella fascia del livello)</small>
          </span>
          <Seg
            small
            label="Volume"
            value={a.volume}
            onChange={(v) => set('volume', v)}
            options={VOLUMES.map((v) => ({ v: v.id, l: v.label }))}
          />
        </div>
      </div>
      <div className="af-row c4">
        <div className="fld">
          <span>
            Schede nel programma <small>(poi ne aggiungi o togli)</small>
          </span>
          <Seg
            small
            label="Schede nel programma"
            value={a.weeks}
            onChange={(v) => set('weeks', v)}
            options={[1, 2, 3, 4, 5, 6].map((n) => ({ v: n, l: String(n) }))}
          />
        </div>
        <div className="fld">
          <span>Durata di ogni scheda</span>
          <Seg
            small
            label="Durata di ogni scheda"
            value={durKey(a.dur)}
            onChange={(v) =>
              set(
                'dur',
                DURS.find((d) => durKey(d) === v),
              )
            }
            options={DURS.map((d) => ({ v: durKey(d), l: d.u === 'm' ? `${d.n} mesi` : `${d.n} sett.` }))}
          />
        </div>
        <div className="fld">
          <span>Scarico finale</span>
          <Seg small label="Scarico finale" value={!!a.deload} onChange={(v) => set('deload', v)} options={yn} />
        </div>
        <div className="fld">
          <span>Scala di intensità</span>
          <Seg
            small
            label="Scala"
            value={a.scale}
            onChange={(v) => set('scale', v)}
            options={[
              { v: 'RIR', l: 'RIR' },
              { v: 'RPE', l: 'RPE' },
            ]}
          />
        </div>
        <div className="fld">
          <span>Addominali in coda</span>
          <Seg small label="Addominali" value={!!a.core} onChange={(v) => set('core', v)} options={yn} />
        </div>
      </div>
      <div className="fld">
        <span>
          Attrezzatura disponibile <small>(dedotta dal nome dell’esercizio: controlla la scheda finale)</small>
        </span>
        <div className="af-line">
          <Seg
            small
            label="Attrezzatura"
            value={preset}
            onChange={(k) => eq[k] && set('equip', eq[k])}
            options={[
              { v: 'palestra', l: 'Palestra' },
              { v: 'casa', l: 'Casa' },
              { v: 'minimo', l: 'Elastici e corpo libero' },
              { v: 'su misura', l: 'Su misura' },
            ]}
          />
          <div className="auto-chips">
            {EQUIP.map((q) => (
              <button
                type="button"
                key={q.id}
                className={cx('achip', a.equip.includes(q.id) && 'on')}
                aria-pressed={a.equip.includes(q.id)}
                onClick={() => tog('equip', q.id)}
                data-auto-eq={q.id}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="fld">
        <span>
          Muscoli da privilegiare <small>(fino a 3: più serie)</small>
        </span>
        <div className="auto-chips">
          {MAIN.map((m) => (
            <button
              type="button"
              key={m}
              className={cx('achip', a.priority.includes(m) && 'on')}
              aria-pressed={a.priority.includes(m)}
              onClick={() => tog('priority', m)}
              data-auto-pr={m}
            >
              {MUSCLE_LABEL[m]}
            </button>
          ))}
        </div>
      </div>
      <div className="auto-prev" data-auto-prev>
        <div className="af-line">
          <b>Anteprima</b>
          {st.sessions.map((s, i) => (
            <span key={i} className="achip static">
              {s.name}
            </span>
          ))}
        </div>
        <small className="hint small">
          Serie a settimana per muscolo (punto di partenza):{' '}
          {muscles
            .filter((m) => MAIN.includes(m))
            .map((m) => `${MUSCLE_LABEL[m].toLowerCase()} ${weeklySets(a, m)}`)
            .join(' · ')}
          .
        </small>
      </div>
    </div>
  );
}

// durate proposte per le schede (dopo si cambiano scheda per scheda nel riquadro «Schede e durata»)
const DURS = [
  { n: 4, u: 'w' },
  { n: 6, u: 'w' },
  { n: 8, u: 'w' },
  { n: 3, u: 'm' },
];
const durKey = (d) => (d ? `${d.n}${d.u}` : '4w');

// riassunto in una riga dei parametri (per «Impostazioni iniziali» chiusa)
export function autoLine(a) {
  const g = (GOALS.find((x) => x.id === a.goal) || {}).label || '';
  const sp = (SPLITS.find((x) => x.id === (a.split === 'auto' ? autoSplit(a.days) : a.split)) || {}).label || '';
  const n = a.weeks || 1;
  const dur = a.dur ? (a.dur.u === 'm' ? `${a.dur.n} mesi` : `${a.dur.n} sett.`) : '';
  return [
    g.replace(/ \(.*\)$/, ''),
    (LEVELS[a.level] || {}).label,
    `${a.days}×/sett.`,
    sp,
    `${a.minutes} min`,
    `volume ${a.volume}`,
    `${n === 1 ? '1 scheda' : n + ' schede'}${dur ? ' da ' + dur : ''}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

// finestra per modificare i parametri di un protocollo «da parametri» già salvato
export function AutoDialog({ initial, name, onClose, onSubmit }) {
  const [a, setA] = useState(() => normAuto(initial));
  const [pname, setPname] = useState(name || '');
  const go = () => onSubmit(a, pname.trim());
  return (
    <Modal
      title="Parametri del protocollo"
      onClose={onClose}
      wide
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button type="button" className="btn primary" disabled={!pname.trim()} onClick={go} data-auto-go>
            Salva i parametri
          </button>
        </>
      }
    >
      <div className="auto" data-auto>
        <p className="hint">
          Ogni volta che usi il protocollo la scheda viene costruita sul paziente, con i suoi limiti.
        </p>
        <label className="fld">
          <span>Nome del protocollo</span>
          <input className="inp" value={pname} onChange={(e) => setPname(e.target.value)} data-auto-name />
        </label>
        <AutoForm a={a} setA={setA} />
      </div>
    </Modal>
  );
}
