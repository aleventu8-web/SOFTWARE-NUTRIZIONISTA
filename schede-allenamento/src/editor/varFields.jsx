// Campi delle variabili dell'esercizio (vars.js): carico, tempo esecutivo, tecnica di intensità, serie di riscaldamento e,
// per il cardio, zona, frequenza cardiaca, velocità, pendenza, intervalli e altre indicazioni.
// Si usano nei dettagli della riga (pagine «Sedute» e scheda singola) e nella finestrella della tabella «Progressione».
// Con isBase si scrive il valore di tutte le schede (proprietà del blocco); altrimenti solo quello della scheda `w` (block.over):
// la casella vuota mostra in grigio il valore delle altre schede, il puntino arancione riporta a quello.
import React, { useMemo } from 'react';
import { Cell, cx } from '../ui.jsx';
import { useLifts } from '../Lifts.jsx';
import { historyOf } from '../../../src/lifts.js';
import { sameVal } from './common.jsx';
import {
  parseLoad,
  fmtLoad,
  nf,
  kgFromPct,
  parseTempo,
  TECHS,
  techDef,
  normTech,
  techShort,
  parseWarm,
  ZONES,
  parseHr,
  parseSpeed,
  parseIncline,
  rangeInput,
  parseHiit,
  hiitInput,
  fmtHiit,
  hiitMin,
  isClear,
  CLEAR,
} from '../vars.js';

// dove si scrive una variabile: tutte le schede o la scheda `w`
export function varWriter({ dispatch, block, itemId, row, w, isBase }) {
  const ids = { id: block.id, itemId };
  const target = itemId ? block.items.find((i) => i.id === itemId) : block;
  return {
    isBase,
    target,
    // valore delle altre schede (per la scheda singola è quello che vale se non scrivi niente)
    base: (k) => (isBase ? row[k] : row.gen[k]),
    ov: (k) => !isBase && !!row.ov[k],
    set: (k, v) => {
      if (isBase) dispatch({ type: 'block.set', ...ids, patch: { [k]: isClear(v) ? undefined : v } });
      else
        dispatch({ type: 'block.over', ...ids, w, field: k, value: isClear(v) || sameVal(row.gen[k], v) ? null : v });
    },
    // «nessuna in questa scheda» quando nelle altre schede c'è
    none: (k) => dispatch({ type: 'block.over', ...ids, w, field: k, value: row.gen[k] ? '' : null }),
    reset: (k) => dispatch({ type: 'block.over', ...ids, w, field: k, value: null }),
  };
}

export const Field = ({ label, hint, children, className }) => (
  <div className={cx('xv', className)}>
    <span className="xv-l">{label}</span>
    <div className="xv-c">{children}</div>
    {hint && <small className="xv-h">{hint}</small>}
  </div>
);
const ph = (wr, k, fmt, ex) => (wr.isBase ? ex : fmt(wr.base(k)) || ex);
const inSheet = (wr) => (wr.isBase ? '' : ' in questa scheda');

// 1RM stimato dall'ultima seduta registrata dell'esercizio (registro carichi del paziente)
function useOneRm(exId) {
  const lifts = useLifts();
  return useMemo(() => {
    if (!lifts || !exId) return null;
    const h = historyOf(lifts.entries, exId).filter((x) => x.stats.e1rm);
    return h.length ? h[h.length - 1].stats.e1rm : null;
  }, [lifts, exId]);
}

export function LoadField({ wr, row }) {
  const cur = row.load;
  const t = wr.target.load;
  const oneRm = useOneRm(row.exId);
  const setLoad = (v) => wr.set('load', wr.isBase && v && t && t.step && t.u === v.u ? { ...v, step: t.step } : v);
  const kg = cur && cur.u === '%' && oneRm ? [kgFromPct(cur.v[0], oneRm), kgFromPct(cur.v[1], oneRm)] : null;
  return (
    <Field
      label="Carico"
      hint={
        kg
          ? `≈ ${nf(kg[0])}${kg[1] !== kg[0] ? `–${nf(kg[1])}` : ''} kg (1RM stimato dal registro: ${nf(oneRm)} kg)`
          : 'in kg oppure in % di 1RM (es. 70%)'
      }
    >
      <Cell
        w={118}
        label={`Carico${inSheet(wr)}`}
        text={fmtLoad(cur)}
        placeholder={ph(wr, 'load', fmtLoad, 'es. 60 kg o 70%')}
        parse={(s) => parseLoad(s, cur ? cur.u : (wr.base('load') || {}).u)}
        onCommit={setLoad}
        ov={wr.ov('load')}
        onReset={() => wr.reset('load')}
        className="xv-in"
      />
      {wr.isBase && t && (
        <span className="xv-step" data-load-step>
          +
          <Cell
            w={56}
            label="Aumento del carico a ogni scheda"
            text={t.step ? nf(t.step) : ''}
            placeholder="0"
            parse={(s) => {
              const x = parseFloat(String(s).replace(',', '.'));
              return !String(s).trim() ? 0 : Number.isFinite(x) && Math.abs(x) <= (t.u === '%' ? 10 : 50) ? x : null;
            }}
            onCommit={(x) => wr.set('load', { u: t.u, v: t.v, ...(x ? { step: x } : {}) })}
            className="xv-in"
          />{' '}
          {t.u === '%' ? '%' : 'kg'} a scheda
        </span>
      )}
    </Field>
  );
}

export function TempoField({ wr, row }) {
  return (
    <Field label="Tempo esecutivo" hint="discesa – pausa – salita – pausa, in secondi (X = esplosivo)">
      <Cell
        w={96}
        label={`Tempo esecutivo${inSheet(wr)}`}
        text={row.tempo || ''}
        placeholder={ph(wr, 'tempo', (x) => x || '', 'es. 3-1-1-0')}
        parse={parseTempo}
        onCommit={(v) => wr.set('tempo', v)}
        ov={wr.ov('tempo')}
        onReset={() => wr.reset('tempo')}
        className="xv-in"
      />
    </Field>
  );
}

export function WarmField({ wr, row }) {
  return (
    <Field label="Serie di riscaldamento" hint="prima delle serie allenanti, non contano nel volume">
      <Cell
        w={56}
        label={`Serie di riscaldamento${inSheet(wr)}`}
        text={row.warm ? String(row.warm) : ''}
        placeholder={ph(wr, 'warm', (x) => (x ? String(x) : ''), '0')}
        parse={parseWarm}
        onCommit={(v) => wr.set('warm', v)}
        ov={wr.ov('warm')}
        onReset={() => wr.reset('warm')}
        inputMode="numeric"
        className="xv-in"
      />
    </Field>
  );
}

// select con, nella scheda singola, «come nelle altre schede» e «nessuna»
function OvSelect({ wr, k, value, options, label, baseText, onPick }) {
  const v = wr.isBase ? value || '' : !wr.ov(k) ? '__def' : value || 'none';
  return (
    <select
      className={cx('sel', 'xv-sel', wr.ov(k) && 'ov')}
      value={v}
      aria-label={label}
      onChange={(e) => {
        const x = e.target.value;
        if (x === '__def') wr.reset(k);
        else if (x === 'none' || x === '') wr.isBase ? wr.set(k, CLEAR) : wr.none(k);
        else onPick(x);
      }}
    >
      {wr.isBase ? (
        <option value="">Nessuna</option>
      ) : (
        <>
          <option value="__def">Come nelle altre schede{baseText ? ` (${baseText})` : ' (nessuna)'}</option>
          <option value="none">Nessuna in questa scheda</option>
        </>
      )}
      {options}
    </select>
  );
}

export function TechField({ wr, row }) {
  const cur = row.tech;
  const d = cur ? techDef(cur.k) : null;
  const put = (patch) => wr.set('tech', normTech({ ...(cur || {}), ...patch }));
  return (
    <Field label="Tecnica di intensità" className="xv-wide">
      <OvSelect
        wr={wr}
        k="tech"
        value={cur ? cur.k : ''}
        label={`Tecnica di intensità${inSheet(wr)}`}
        baseText={techShort(wr.base('tech'))}
        options={TECHS.map((x) => (
          <option key={x.k} value={x.k}>
            {x.label}
          </option>
        ))}
        onPick={(k) =>
          wr.set(
            'tech',
            normTech({ k, n: cur && cur.k === k ? cur.n : undefined, all: cur && cur.k === k ? cur.all : undefined }),
          )
        }
      />
      {d && d.n && (
        <label className="xv-sub">
          {d.n.label}
          <select
            className="sel xv-sel"
            value={cur.n || d.n.def}
            onChange={(e) => put({ n: Number(e.target.value) })}
            aria-label={d.n.label}
          >
            {Array.from({ length: d.n.max - d.n.min + 1 }, (_, i) => d.n.min + i).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      {d && d.where && (
        <select
          className="sel xv-sel"
          value={cur.all ? 'all' : 'last'}
          onChange={(e) => put({ all: e.target.value === 'all' })}
          aria-label="In quali serie"
        >
          <option value="last">solo nell’ultima serie</option>
          <option value="all">in ogni serie</option>
        </select>
      )}
    </Field>
  );
}

const rangeField = (k, label, unit, parse, ex) =>
  function RangeField({ wr, row }) {
    return (
      <Field label={label}>
        <span className="xv-u">
          <Cell
            w={84}
            label={`${label}${inSheet(wr)}`}
            text={rangeInput(row[k])}
            placeholder={ph(wr, k, rangeInput, ex)}
            parse={parse}
            onCommit={(v) => wr.set(k, v)}
            ov={wr.ov(k)}
            onReset={() => wr.reset(k)}
            className="xv-in"
          />{' '}
          {unit}
        </span>
      </Field>
    );
  };
const HrField = rangeField('hr', 'Frequenza cardiaca', 'bpm', parseHr, 'es. 120–135');
const SpeedField = rangeField('speed', 'Velocità', 'km/h', parseSpeed, 'es. 5,5');
const InclineField = rangeField('incline', 'Pendenza', '%', parseIncline, 'es. 8');

export function CardioFields({ wr, row }) {
  const z = row.zone;
  const hm = row.hiit ? hiitMin(row.hiit) : 0;
  const long = hm && row.reps && hm > row.reps[1] + 0.01;
  return (
    <>
      <Field label="Zona di intensità">
        <OvSelect
          wr={wr}
          k="zone"
          value={z ? String(z) : ''}
          label={`Zona di intensità${inSheet(wr)}`}
          baseText={wr.base('zone') ? ZONES[wr.base('zone')].short : ''}
          options={ZONES.slice(1).map((x, i) => (
            <option key={i} value={String(i + 1)}>
              {x.short} · {x.text}
            </option>
          ))}
          onPick={(x) => wr.set('zone', Number(x))}
        />
      </Field>
      <HrField wr={wr} row={row} />
      <SpeedField wr={wr} row={row} />
      <InclineField wr={wr} row={row} />
      <Field
        label="Intervalli (HIIT)"
        hint={
          long
            ? `Gli intervalli durano ${nf(hm)} min: più della durata scritta`
            : row.hiit
              ? fmtHiit(row.hiit)
              : 'ripetute × secondi intensi / secondi di recupero, es. 8 × 30/90'
        }
      >
        <Cell
          w={118}
          label={`Intervalli${inSheet(wr)}`}
          text={hiitInput(row.hiit)}
          placeholder={ph(wr, 'hiit', hiitInput, 'es. 8 × 30/90')}
          parse={parseHiit}
          onCommit={(v) => wr.set('hiit', v)}
          ov={wr.ov('hiit')}
          onReset={() => wr.reset('hiit')}
          className="xv-in"
        />
      </Field>
      <Field label="Altre indicazioni" className="xv-wide">
        <Cell
          w={260}
          label={`Altre indicazioni del cardio${inSheet(wr)}`}
          text={row.intensity || ''}
          placeholder={ph(wr, 'intensity', (x) => x || '', 'es. livello 6, 80–90 rpm')}
          parse={(s) => (String(s).trim() ? String(s).trim().slice(0, 140) : CLEAR)}
          onCommit={(v) => wr.set('intensity', v)}
          ov={wr.ov('intensity')}
          onReset={() => wr.reset('intensity')}
          className="xv-in"
        />
      </Field>
    </>
  );
}
