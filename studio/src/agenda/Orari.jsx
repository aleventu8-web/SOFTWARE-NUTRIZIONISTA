// Orari di uno studio per l'agenda (giorno, dalle, alle; più fasce nello stesso giorno) e scelta del colore.
// Si usano nel Profilo (studi) e nelle impostazioni dell'agenda. Se lo studio ha solo un promemoria scritto a mano
// («martedì 9-18, giovedì 8-21») si propone di leggerlo come orari (parseHours in studio/src/agenda.js).
import React, { useMemo } from 'react';
import { Ic, Menu, cx } from '../ui.jsx';
import { GIORNI, DOW_ORDER, COLORS, parseHours, hoursText } from '../agenda.js';

const toMin = (s) => (/^\d{2}:\d{2}$/.test(s || '') ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : -1);

export function OrariStudio({ hours, onChange, note, label = 'studio' }) {
  const list = Array.isArray(hours) ? hours : [];
  const set = (i, patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const drop = (i) => onChange(list.filter((_, j) => j !== i));
  const add = () => {
    const used = new Set(list.map((x) => x.d));
    const d = DOW_ORDER.find((x) => !used.has(x) && x !== 0) ?? 1;
    const last = list[list.length - 1];
    onChange([...list, { d, from: last ? last.from : '09:00', to: last ? last.to : '13:00' }]);
  };
  const parsed = useMemo(() => (!list.length && note ? parseHours(note) : []), [note, list.length]);
  return (
    <div className="hrs" data-hours>
      {list.map((h, i) => {
        const bad = toMin(h.from) < 0 || toMin(h.to) < 0 || toMin(h.from) >= toMin(h.to);
        return (
          <div className={cx('hrs-row', bad && 'bad')} key={i} data-hour={i}>
            <select
              className="sel"
              value={h.d}
              onChange={(e) => set(i, { d: Number(e.target.value) })}
              aria-label="Giorno"
              data-f="h-day"
            >
              {DOW_ORDER.map((d) => (
                <option key={d} value={d}>
                  {GIORNI[d]}
                </option>
              ))}
            </select>
            <span className="hrs-w">dalle</span>
            <input
              type="time"
              step="900"
              className="inp"
              value={h.from}
              onChange={(e) => set(i, { from: e.target.value })}
              aria-label="Dalle"
              data-f="h-from"
            />
            <span className="hrs-w">alle</span>
            <input
              type="time"
              step="900"
              className="inp"
              value={h.to}
              onChange={(e) => set(i, { to: e.target.value })}
              aria-label="Alle"
              data-f="h-to"
            />
            <button type="button" className="iconbtn" onClick={() => drop(i)} aria-label="Togli questo orario">
              <Ic n="x" s={14} />
            </button>
            {bad && <small className="hrs-bad">L’orario deve finire dopo l’inizio</small>}
          </div>
        );
      })}
      {parsed.length > 0 && (
        <div className="callout info" data-hours-parsed>
          <Ic n="info" s={14} />
          <span>
            Dal promemoria «{note}» leggo: <b>{hoursText(parsed)}</b>.{' '}
            <button type="button" className="link" onClick={() => onChange(parsed)} data-hours-use>
              Usa questi orari
            </button>
          </span>
        </div>
      )}
      {!list.length && !parsed.length && (
        <p className="hint">Nessun orario: l’agenda non saprà quando ricevi in questo {label}.</p>
      )}
      <button type="button" className="btn sm" onClick={add} data-hours-add>
        <Ic n="plus" s={13} /> {list.length ? 'Aggiungi un altro orario' : 'Aggiungi un orario'}
      </button>
    </div>
  );
}

// pallino del colore con la tavolozza
export function ColorPick({ value, onChange, label = 'Colore nell’agenda' }) {
  return (
    <Menu
      align="left"
      trigger={
        <button type="button" className="cpick" aria-label={label} title={label} data-color-pick>
          <i style={{ background: value }} />
        </button>
      }
    >
      <div className="cpick-pop" role="group" aria-label={label}>
        {COLORS.map((c) => (
          <button
            type="button"
            key={c}
            className={cx('cpick-sw', c === value && 'on')}
            style={{ background: c }}
            onClick={() => onChange(c)}
            aria-label={'Colore ' + c}
            data-color={c}
          />
        ))}
      </div>
    </Menu>
  );
}
