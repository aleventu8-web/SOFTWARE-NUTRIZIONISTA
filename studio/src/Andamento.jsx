// Andamento del paziente: misure e test fisici nel tempo, con un grafico grande dove scegli le voci da vedere.
// DATI SANITARI: stanno nel record del paziente (solo sul dispositivo e nei file di copia che salva l'utente); mai nei PDF né nel programma.
import { cleanQ } from '../../src/checkup.js';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Ic, Modal, Confirm, cx, toast } from './ui.jsx';
import {
  GROUPS,
  METRICS,
  parseNum,
  numText,
  fmtVal,
  fmtDelta,
  normMeas,
  metricOf,
  metricsOfGroup,
  seriesOf,
  keysWithData,
  changeOf,
  toneOf,
  upsertRow,
  removeRow,
  setGoal,
  addCustom,
  heightFrom,
} from '../../src/track.js';
import { fmtDay, todayStamp } from './util.js';
import { seriesAt } from '../../src/misure.js';
import { FuelCard } from './Fuel.jsx';
import { Grafici } from './Grafici.jsx';
import { Foto } from './Foto.jsx';

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const shortDay = (iso, year) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MESI[m - 1]}${year ? ' ' + String(y).slice(2) : ''}`;
};
const tsDay = (iso) => Date.parse(iso + 'T12:00:00');
const unitOf = (m) => (m && m.unit ? ' ' + m.unit : '');
const withUnit = (m, v) => `${fmtVal(v, m.dec)}${unitOf(m)}`;

function niceStep(raw) {
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

// ---------------- grafico grande e interattivo (SVG, senza librerie) ----------------
const PAL = ['#0f766e', '#b45309', '#6d28d9', '#2563eb', '#be123c', '#4d7c0f', '#0e7490', '#a16207'];
const MAX_SEL = 8;
// primo grafico (1/12/2026): massa grassa (rosso) e massa muscolare (blu) in kg nel tempo. La massa grassa è peso × % di grasso
// (misurata o stimata, src/misure.js); la muscolare è quella misurata, altrimenti la massa magra (peso − grasso), detto chiaramente.
const COMP = {
  fatKg: { id: 'fatKg', g: 'comp', label: 'Massa grassa (kg)', unit: 'kg', dec: 1, derived: true, color: '#dc2626' },
  muscKg: {
    id: 'muscKg',
    g: 'comp',
    label: 'Massa muscolare (kg)',
    unit: 'kg',
    dec: 1,
    derived: true,
    color: '#2563eb',
  },
};
const RANGES = [
  ['all', 'Tutto'],
  ['12', '12 mesi'],
  ['6', '6 mesi'],
  ['3', '3 mesi'],
];
const addMonths = (iso, n) => {
  const [y, mo, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + n, d));
  return t.toISOString().slice(0, 10);
};

function BigChart({ items, goal }) {
  // items: [{ m: metrica, color, pts: [{id,d,v}] }]
  const W = 1000;
  const H = 440;
  const L = 60;
  const R = 60;
  const T = 22;
  const B = 44;
  const [mode, setMode] = useState('real');
  const [hov, setHov] = useState(null);
  const svg = useRef(null);
  const units = [...new Set(items.map((x) => x.m.unit || ''))];
  const canReal = units.length <= 2;
  const norm = mode === 'norm' || !canReal;
  const all = items.flatMap((x) => x.pts.map((p) => tsDay(p.d)));
  const dates = [...new Set(items.flatMap((x) => x.pts.map((p) => p.d)))].sort();
  const t0 = Math.min(...all);
  const t1 = Math.max(...all);
  const X = (t) => (t1 === t0 ? (L + W - R) / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const Yb = (f) => T + (1 - f) * (H - T - B); // f da 0 a 1
  // un'asse per ogni unità (al massimo due); in confronto ogni voce è riportata fra il suo minimo e il suo massimo
  const axes = units.slice(0, 2).map((u) => {
    const its = items.filter((x) => (x.m.unit || '') === u);
    const vs = its.flatMap((x) => x.pts.map((p) => p.v));
    if (goal != null && items.length === 1) vs.push(goal);
    let lo = Math.min(...vs);
    let hi = Math.max(...vs);
    if (lo === hi) {
      lo -= 1;
      hi += 1;
    }
    const pad = (hi - lo) * 0.12;
    lo -= pad;
    hi += pad;
    const step = niceStep((hi - lo) / 5);
    const ticks = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.round(v / step) * step);
    const dec = Number.isInteger(Math.round(step * 1e6) / 1e6)
      ? 0
      : (String(Math.round(step * 1e6) / 1e6).split('.')[1] || '').length;
    return { u, lo, hi, ticks, dec };
  });
  const axOf = (x) => axes.findIndex((a) => a.u === (x.m.unit || ''));
  const frac = (x, v) => {
    if (norm) {
      const vs = x.pts.map((p) => p.v);
      const lo = Math.min(...vs);
      const hi = Math.max(...vs);
      return hi === lo ? 0.5 : 0.08 + ((v - lo) / (hi - lo)) * 0.84;
    }
    const a = axes[axOf(x)];
    return (v - a.lo) / (a.hi - a.lo);
  };
  const years = new Set(dates.map((d) => d.slice(0, 4))).size > 1;
  const nx = Math.min(6, dates.length);
  const xt = [];
  if (t1 === t0) xt.push(t0);
  else for (let i = 0; i < nx; i++) xt.push(t0 + ((t1 - t0) * i) / (nx - 1));
  const labelOf = (t) => shortDay(new Date(t).toISOString().slice(0, 10), years);
  const at = (e) => {
    const r = svg.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    dates.forEach((d, i) => {
      if (Math.abs(X(tsDay(d)) - x) < Math.abs(X(tsDay(dates[best])) - x)) best = i;
    });
    setHov(best);
  };
  const hd = hov != null && dates[hov] ? dates[hov] : null;
  const hx = hd ? X(tsDay(hd)) : 0;
  const rows = hd ? items.map((x) => ({ x, p: x.pts.find((q) => q.d === hd) })).filter((r) => r.p) : [];
  return (
    <div className="bc" data-bigchart>
      <div className="bc-tools">
        {canReal && items.length > 1 && (
          <div className="seg" role="group" aria-label="Scala del grafico">
            <button
              type="button"
              className={cx('seg-b', !norm && 'on')}
              aria-pressed={!norm}
              onClick={() => setMode('real')}
              data-bc-mode="real"
            >
              Valori reali
            </button>
            <button
              type="button"
              className={cx('seg-b', norm && 'on')}
              aria-pressed={norm}
              onClick={() => setMode('norm')}
              data-bc-mode="norm"
            >
              Confronto
            </button>
          </div>
        )}
        {norm && items.length > 1 && (
          <span className="hint">
            Confronto: ogni voce è riportata fra il suo minimo e il suo massimo, per vedere come si muovono insieme. I
            valori veri sono nel riquadro quando passi il mouse.
          </span>
        )}
        {!canReal && <span className="hint">Hai scelto voci con più di due unità diverse: le metto a confronto.</span>}
      </div>
      <div className="bc-wrap">
        <svg
          ref={svg}
          className="bc-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Grafico di ${items.map((x) => x.m.label).join(', ')}`}
          data-chart
          onPointerMove={at}
          onPointerDown={at}
          onPointerLeave={() => setHov(null)}
        >
          {norm
            ? [0, 0.25, 0.5, 0.75, 1].map((f) => (
                <line key={f} x1={L} x2={W - R} y1={Yb(f)} y2={Yb(f)} className="trk-grid" />
              ))
            : axes[0].ticks.map((v) => {
                const f = (v - axes[0].lo) / (axes[0].hi - axes[0].lo);
                return (
                  <g key={v}>
                    <line x1={L} x2={W - R} y1={Yb(f)} y2={Yb(f)} className="trk-grid" />
                    <text x={L - 8} y={Yb(f) + 4} textAnchor="end" className="bc-tick">
                      {fmtVal(v, axes[0].dec)}
                    </text>
                  </g>
                );
              })}
          {!norm && axes[0].u && (
            <text x={L - 8} y={T - 8} textAnchor="end" className="bc-unit">
              {axes[0].u}
            </text>
          )}
          {!norm &&
            axes[1] &&
            axes[1].ticks.map((v) => {
              const f = (v - axes[1].lo) / (axes[1].hi - axes[1].lo);
              return (
                <text key={v} x={W - R + 8} y={Yb(f) + 4} textAnchor="start" className="bc-tick">
                  {fmtVal(v, axes[1].dec)}
                </text>
              );
            })}
          {!norm && axes[1] && axes[1].u && (
            <text x={W - R + 8} y={T - 8} textAnchor="start" className="bc-unit">
              {axes[1].u}
            </text>
          )}
          {xt.map((t, i) => (
            <text
              key={i}
              x={X(t)}
              y={H - 14}
              textAnchor={i === 0 && xt.length > 1 ? 'start' : i === xt.length - 1 && xt.length > 1 ? 'end' : 'middle'}
              className="bc-tick"
            >
              {labelOf(t)}
            </text>
          ))}
          {!norm && goal != null && items.length === 1 && (
            <g data-goal>
              <line
                x1={L}
                x2={W - R}
                y1={Yb((goal - axes[0].lo) / (axes[0].hi - axes[0].lo))}
                y2={Yb((goal - axes[0].lo) / (axes[0].hi - axes[0].lo))}
                className="trk-goal"
              />
              <text
                x={W - R}
                y={Yb((goal - axes[0].lo) / (axes[0].hi - axes[0].lo)) - 6}
                textAnchor="end"
                className="trk-goal-t"
              >
                Obiettivo {fmtVal(goal, items[0].m.dec)}
              </text>
            </g>
          )}
          {hd && <line x1={hx} x2={hx} y1={T} y2={H - B} className="bc-cross" />}
          {items.map((x) => (
            <g key={x.m.id} data-bc-series={x.m.id}>
              {x.pts.length > 1 && (
                <path
                  d={x.pts
                    .map((p, i) => `${i ? 'L' : 'M'}${X(tsDay(p.d)).toFixed(1)} ${Yb(frac(x, p.v)).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke={x.color}
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {x.pts.map((p, i) => (
                <circle
                  key={p.id + i}
                  cx={X(tsDay(p.d))}
                  cy={Yb(frac(x, p.v))}
                  r={hd === p.d ? 6.5 : i === x.pts.length - 1 ? 5 : 3.6}
                  fill={hd === p.d || i === x.pts.length - 1 ? x.color : '#fff'}
                  stroke={x.color}
                  strokeWidth="2"
                  data-pt
                />
              ))}
            </g>
          ))}
        </svg>
        {hd && (
          <div
            className="bc-tip"
            style={{ left: `${(hx / W) * 100}%` }}
            data-bc-tip
            data-flip={hx > W * 0.6 ? '1' : undefined}
          >
            <b>{fmtDay(hd)}</b>
            {rows.map((r) => (
              <span key={r.x.m.id}>
                <i style={{ background: r.x.color }} />
                {r.x.m.label} <b>{withUnit(r.x.m, r.p.v)}</b>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// campo numerico che salva quando si esce dal campo; tiene il testo suo, quindi salvare un campo non ricrea gli altri
function NumField({ value, onCommit, ...rest }) {
  const [t, setT] = useState(numText(value));
  useEffect(() => {
    setT(numText(value));
  }, [value]);
  return (
    <input
      className="inp"
      inputMode="decimal"
      autoComplete="off"
      {...rest}
      value={t}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => {
        setT(numText(parseNum(t)));
        onCommit(t);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

// ---------------- modulo: nuovo controllo / modifica ----------------
const GROUPS_UI = GROUPS.filter((g) => g.id !== 'lab'); // gli esami del sangue non si inseriscono da qui

function CheckupDialog({ meas, row, onSave, onCustom, onClose }) {
  const [d, setD] = useState(row ? row.d : todayStamp());
  const [note, setNote] = useState(row ? row.n : '');
  const [vals, setVals] = useState(() =>
    Object.fromEntries(Object.entries(row ? row.v : {}).map(([k, v]) => [k, numText(v)])),
  );
  const [tab, setTab] = useState('body');
  const [more, setMore] = useState({});
  const [adding, setAdding] = useState(false);
  const [cust, setCust] = useState({ label: '', unit: '', better: '' });
  const q = cleanQ(row ? row.q : {}); // le risposte del colloquio si scrivono nella scheda «Controllo»: qui restano com'erano

  const list = (g) => metricsOfGroup(meas, g);
  const err = {};
  for (const [k, t] of Object.entries(vals)) {
    if (!String(t).trim()) continue;
    const n = parseNum(t);
    const m = metricOf(meas, k);
    if (n == null) err[k] = 'Scrivi un numero';
    else if (m && (n < m.min || n > m.max)) err[k] = `Valore insolito: controlla (atteso fra ${m.min} e ${m.max})`;
  }
  const filled = (g) => list(g).filter((m) => String(vals[m.id] || '').trim()).length;
  const total = GROUPS_UI.reduce((s, g) => s + filled(g.id), 0);
  const ok =
    (total > 0 || note.trim() || Object.keys(q).length > 0) &&
    !Object.keys(err).length &&
    /^\d{4}-\d{2}-\d{2}$/.test(d);
  const submit = (e) => {
    e && e.preventDefault();
    if (!ok) return;
    const v = {};
    for (const m of [...METRICS, ...(meas.custom || [])]) {
      const t = String(vals[m.id] == null ? '' : vals[m.id]).trim();
      if (t) v[m.id] = parseNum(t); // ciò che è vuoto non si manda: su un controllo nuovo non tocca la riga dello stesso giorno, su una modifica la voce sparisce
    }
    onSave({ id: row && row.id, d, v, n: note, q });
  };
  const addOwn = () => {
    if (!cust.label.trim()) return;
    const id = onCustom({ g: tab, ...cust });
    setAdding(false);
    setCust({ label: '', unit: '', better: '' });
    if (id)
      setTimeout(() => {
        const el = document.querySelector(`[data-v="${id}"]`);
        if (el) el.focus();
      }, 30);
  };
  const items = list(tab);
  const quick = items.filter((m) => m.quick || m.custom || String(vals[m.id] || '').trim());
  const rest = items.filter((m) => !quick.includes(m));
  const shown = more[tab] ? items : quick;
  return (
    <Modal
      title={row ? 'Modifica il controllo' : 'Aggiungi misure, esami o test'}
      onClose={onClose}
      wide
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button type="button" className="btn primary" disabled={!ok} onClick={submit} data-trk-save>
            Salva
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="mform" data-trk-form>
        <div className="mf-top">
          <label className="fld">
            <span>Data</span>
            <input
              className="inp"
              type="date"
              value={d}
              max={todayStamp()}
              onChange={(e) => setD(e.target.value)}
              data-trk-date
            />
          </label>
          <div className="seg" role="tablist" aria-label="Che cosa registri">
            {GROUPS_UI.map((g) => (
              <button
                type="button"
                key={g.id}
                role="tab"
                aria-selected={tab === g.id}
                className={cx('seg-b', tab === g.id && 'on')}
                onClick={() => setTab(g.id)}
                data-trk-tab={g.id}
              >
                {g.label}
                {filled(g.id) ? <b className="seg-n">{filled(g.id)}</b> : null}
              </button>
            ))}
          </div>
        </div>
        <p className="hint">
          Compila solo ciò che hai misurato oggi. Se registri più cose nello stesso giorno finiscono nello stesso
          controllo.
        </p>
        <div className="mf-grid">
          {shown.map((m) => (
            <label className={cx('fld mf-f', err[m.id] && 'bad')} key={m.id}>
              <span>
                {m.label} <small>{m.unit}</small>
              </span>
              <input
                className="inp"
                inputMode="decimal"
                autoComplete="off"
                value={vals[m.id] == null ? '' : vals[m.id]}
                onChange={(e) => setVals({ ...vals, [m.id]: e.target.value })}
                data-v={m.id}
                aria-invalid={!!err[m.id]}
              />
              {err[m.id] ? (
                <small className="mf-err">{err[m.id]}</small>
              ) : m.hint ? (
                <small className="mf-hint">{m.hint}</small>
              ) : null}
            </label>
          ))}
        </div>
        <div className="mf-more">
          {rest.length > 0 && (
            <button type="button" className="link small" onClick={() => setMore({ ...more, [tab]: !more[tab] })}>
              {more[tab] ? 'Mostra meno voci' : `Altre voci (${rest.length})`}
            </button>
          )}
          {!adding && (
            <button type="button" className="link small" onClick={() => setAdding(true)} data-trk-custom>
              Aggiungi una voce che non c’è
            </button>
          )}
        </div>
        {adding && (
          <div className="mf-own" data-trk-own>
            <label className="fld">
              <span>Nome</span>
              <input
                className="inp"
                value={cust.label}
                onChange={(e) => setCust({ ...cust, label: e.target.value })}
                placeholder={
                  tab === 'lab' ? 'es. Omocisteina' : tab === 'test' ? 'es. Squat con carico (5 RM)' : 'es. Polpaccio'
                }
                data-own-label
              />
            </label>
            <label className="fld">
              <span>Unità</span>
              <input
                className="inp"
                value={cust.unit}
                onChange={(e) => setCust({ ...cust, unit: e.target.value })}
                placeholder="es. cm"
                data-own-unit
              />
            </label>
            {tab === 'test' && (
              <label className="fld">
                <span>Meglio</span>
                <select
                  className="sel"
                  value={cust.better}
                  onChange={(e) => setCust({ ...cust, better: e.target.value })}
                >
                  <option value="">Non so / dipende</option>
                  <option value="up">Un valore più alto</option>
                  <option value="down">Un valore più basso</option>
                </select>
              </label>
            )}
            <button
              type="button"
              className="btn sm primary"
              onClick={addOwn}
              disabled={!cust.label.trim()}
              data-own-add
            >
              Aggiungi
            </button>
            <button type="button" className="btn sm" onClick={() => setAdding(false)}>
              Annulla
            </button>
          </div>
        )}
        <label className="fld">
          <span>
            Nota <small>(facoltativa, solo per te)</small>
          </span>
          <textarea
            className="inp"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="es. a digiuno, dopo le vacanze, referto del laboratorio X"
            data-trk-note
          />
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function Andamento({ p, prac, onSave, onReport, onTalk }) {
  const [m, setM] = useState(() => normMeas(p.meas));
  const [dlg, setDlg] = useState(null); // {row?}
  const [ask, setAsk] = useState(null);
  const [sel, setSel] = useState(null); // voci scelte per il grafico (null = quella di partenza)
  const height = useMemo(() => {
    return heightFrom(m, p.anam && p.anam.height);
  }, [m, p.anam]);
  const sex = p.anam && (p.anam.sex === 'M' || p.anam.sex === 'F') ? p.anam.sex : '';
  const born = (p.anam && p.anam.born) || '';
  const ctx = useMemo(() => ({ height, sex, born }), [height, sex, born]);
  const keys = useMemo(() => keysWithData(m, ctx).filter((k) => (metricOf(m, k) || {}).g !== 'lab'), [m, ctx]); // niente esami del sangue in Andamento
  const [range, setRange] = useState('all');
  const comp = useMemo(() => {
    const fat = seriesAt(m, 'fatKg', ctx);
    const mus = seriesAt(m, 'muscolo', ctx);
    const lean = seriesAt(m, 'leanKg', ctx);
    const useMus = mus.length > 0;
    return {
      fatKg: fat,
      muscKg: useMus ? mus : lean,
      muscLabel: useMus ? 'Massa muscolare (kg)' : 'Massa magra (kg)',
      lean: !useMus,
    };
  }, [m, ctx]);
  const compKeys = ['fatKg', 'muscKg'].filter((k) => comp[k].length);
  const allKeys = [...compKeys, ...keys];
  const metaOfKey = (k) =>
    COMP[k] ? { ...COMP[k], label: k === 'muscKg' ? comp.muscLabel : COMP[k].label } : metricOf(m, k);
  const chosen =
    sel === null
      ? compKeys.length
        ? compKeys
        : [keys.includes('peso') ? 'peso' : keys[0]].filter(Boolean)
      : sel.filter((k) => allKeys.includes(k));
  const toggle = (k) => {
    const cur = chosen.includes(k) ? chosen.filter((x) => x !== k) : [...chosen, k].slice(-MAX_SEL);
    setSel(cur);
  };
  useEffect(() => {
    setM(normMeas(p.meas));
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (next) => {
    setM(next);
    onSave(next);
  };
  const save = ({ id, d, v, n, q }) => {
    const next = upsertRow(m, { id, d, v, n, q });
    commit(next);
    setDlg(null);
    toast('Controllo salvato');
  };
  const del = (r) =>
    setAsk({
      title: 'Eliminare questo controllo?',
      body: `Il controllo del ${fmtDay(r.d)} sparisce da questa cartella. Non si può annullare.`,
      yes: 'Elimina',
      danger: true,
      onYes: () => {
        commit(removeRow(m, r.id));
        toast('Controllo eliminato');
      },
    });
  const custom = (def) => {
    const r = addCustom(m, def);
    setM(r.meas);
    onSave(r.meas);
    return r.id;
  };
  const allLast = m.rows.length ? m.rows[m.rows.length - 1].d : '';
  const from = range === 'all' || !allLast ? '' : addMonths(allLast, -Number(range));
  const colorOf = (k) => (COMP[k] ? COMP[k].color : PAL[chosen.filter((x) => !COMP[x]).indexOf(k) % PAL.length]);
  const items = chosen
    .map((k) => {
      const full = COMP[k] ? comp[k].map((x, j) => ({ id: k + j, ...x })) : seriesOf(m, k, ctx);
      const pts = from ? full.filter((x) => x.d >= from) : full;
      return { m: metaOfKey(k), color: colorOf(k), pts, full };
    })
    .filter((x) => x.m && x.pts.length);
  const one = chosen.length === 1 && !COMP[chosen[0]] ? metricOf(m, chosen[0]) : null;
  const goal = one && m.goals[one.id] != null ? m.goals[one.id] : null;
  // i controlli aperti dalla scheda «Controllo» e ancora senza dati non fanno storia
  const rowsDesc = [...m.rows].filter((r) => Object.keys(r.v).length || r.n || Object.keys(r.q || {}).length).reverse();
  const nameOf = (k) => metricOf(m, k);

  return (
    <div className="trk" data-trk>
      <p className="hint an-priv">
        <Ic n="shield" s={13} /> Sono dati sanitari: restano solo su questo dispositivo, nella cartella del paziente e
        nei file che salvi tu. Non entrano nella libreria, non vanno nello spazio del programma e non compaiono mai nei
        PDF.
      </p>

      <div className="trk-bar">
        <button type="button" className="btn primary" onClick={() => setDlg({})} data-trk-new>
          <Ic n="plus" s={14} /> Aggiungi esami o test
        </button>
        {m.rows.length > 0 && (
          <a
            href="#trk-ch"
            className="link small"
            onClick={(e) => {
              e.preventDefault();
              const el = document.getElementById('trk-ch');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            data-trk-to-charts
          >
            Grafici per il paziente
          </a>
        )}
        <span className="hint trk-sub">
          {m.rows.length
            ? `${m.rows.length} ${m.rows.length === 1 ? 'controllo' : 'controlli'} · ultimo il ${fmtDay(m.rows[m.rows.length - 1].d)}`
            : 'Nessun controllo ancora'}
        </span>
      </div>

      {!m.rows.length && (
        <div className="card trk-empty" data-trk-empty>
          <h2>
            <Ic n="trend" s={17} /> Come cambia il paziente nel tempo
          </h2>
          <p className="para">
            Registra peso e circonferenze e i test fisici a ogni controllo: il programma disegna l’andamento e la
            variazione dal primo valore. Il primo controllo è il punto di partenza.
          </p>
          <button type="button" className="btn primary" onClick={() => setDlg({})}>
            <Ic n="plus" s={14} /> Aggiungi esami o test
          </button>
        </div>
      )}

      {m.rows.length > 0 && !height && keys.includes('peso') && (
        <p className="hint" data-trk-noheight>
          <Ic n="info" s={13} /> Con l’altezza nell’anamnesi compaiono anche BMI e rapporto vita/altezza.
        </p>
      )}

      {keys.length > 0 && (
        <section className="card trk-chart" data-trk-chart>
          <div className="tc-h">
            <h2>
              <Ic n="trend" s={17} /> Andamento
            </h2>
            <div className="seg" role="group" aria-label="Periodo">
              {RANGES.map(([id, l]) => (
                <button
                  type="button"
                  key={id}
                  className={cx('seg-b', range === id && 'on')}
                  aria-pressed={range === id}
                  onClick={() => setRange(id)}
                  data-bc-range={id}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="trk-groups bc-pick" data-bc-pick>
            {compKeys.length > 0 && (
              <div className="bc-g" data-trk-group="comp">
                <span className="bc-gl">Composizione (kg)</span>
                <div className="bc-chips">
                  {compKeys.map((k) => {
                    const on = chosen.includes(k);
                    const col = COMP[k].color;
                    return (
                      <button
                        type="button"
                        key={k}
                        className={cx('bc-chip', on && 'on')}
                        aria-pressed={on}
                        onClick={() => toggle(k)}
                        data-tile={k}
                        style={on ? { borderColor: col, boxShadow: `inset 0 0 0 1px ${col}` } : undefined}
                      >
                        {on && <i style={{ background: col }} />}
                        {metaOfKey(k).label}
                      </button>
                    );
                  })}
                </div>
                {comp.lean && chosen.includes('muscKg') && (
                  <small className="hint" data-comp-lean>
                    Senza la massa muscolare misurata (bioimpedenza) uso la massa magra: peso meno massa grassa.
                  </small>
                )}
              </div>
            )}
            {GROUPS.filter((g) => g.id !== 'lab').map((g) => {
              const gk = keys.filter((k) => (metricOf(m, k) || {}).g === g.id);
              if (!gk.length) return null;
              return (
                <div key={g.id} className="bc-g" data-trk-group={g.id}>
                  <span className="bc-gl">{g.label}</span>
                  <div className="bc-chips">
                    {gk.map((k) => {
                      const mm = metricOf(m, k);
                      const on = chosen.includes(k);
                      const col = on ? colorOf(k) : null;
                      return (
                        <button
                          type="button"
                          key={k}
                          className={cx('bc-chip', on && 'on')}
                          aria-pressed={on}
                          onClick={() => toggle(k)}
                          data-tile={k}
                          style={on ? { borderColor: col, boxShadow: `inset 0 0 0 1px ${col}` } : undefined}
                        >
                          {on && <i style={{ background: col }} />}
                          {mm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {items.length > 0 ? (
            <>
              <BigChart key={items.map((x) => x.m.id).join('|')} items={items} goal={goal} />
              <table className="trk-tab bc-sum" data-trk-tab-vals>
                <thead>
                  <tr>
                    <th>Voce</th>
                    <th>Ultimo valore</th>
                    <th>Variazione dal primo</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((x) => {
                    const c = changeOf(x.full);
                    return (
                      <tr key={x.m.id}>
                        <td>
                          <i className="bc-dot" style={{ background: x.color }} />
                          {x.m.label}
                        </td>
                        <td>
                          <b>{withUnit(x.m, c.last.v)}</b> <small>{fmtDay(c.last.d)}</small>
                        </td>
                        <td className={toneOf(x.m, c.dFirst)}>
                          {c.dFirst != null
                            ? `${fmtDelta(c.dFirst, x.m.dec)}${unitOf(x.m)}${x.m.id === 'peso' && c.pFirst != null ? ` (${fmtDelta(c.pFirst, 1)}%)` : ''}`
                            : 'un solo valore'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {one && !one.derived && (
                <div className="tc-set">
                  <div className="tc-range" data-goal-set>
                    <span>Obiettivo per {one.label.toLowerCase()}</span>
                    <NumField
                      key={one.id + 'g'}
                      value={goal}
                      aria-label="Obiettivo"
                      placeholder="facoltativo"
                      data-goal-in
                      onCommit={(t) => commit(setGoal(m, one.id, t))}
                    />
                    <small>{one.unit}</small>
                  </div>
                </div>
              )}
              {one && one.derived && (
                <p className="hint">Valore calcolato dagli altri dati e dall’altezza: non si inserisce.</p>
              )}
            </>
          ) : (
            <p className="hint" data-bc-none>
              {chosen.length
                ? 'Nel periodo scelto non ci sono valori: allarga il periodo.'
                : 'Scegli una o più voci qui sopra per vederle nel grafico.'}
            </p>
          )}
        </section>
      )}

      <Foto p={p} checkDates={m.rows.map((r) => r.d)} />

      {m.rows.length > 0 && <Grafici m={m} ctx={ctx} p={p} prac={prac} onReport={onReport} />}

      {rowsDesc.length > 0 && (
        <section className="card trk-hist" data-trk-hist>
          <h2>
            <Ic n="clock" s={16} /> Tutti i controlli <small>{rowsDesc.length}</small>
          </h2>
          <ul>
            {rowsDesc.map((r) => (
              <li key={r.id} data-trk-row={r.d}>
                <div className="th-main">
                  <b>{fmtDay(r.d)}</b>
                  <div className="th-vals">
                    {Object.entries(r.v).map(([k, v]) => {
                      const mm = nameOf(k);
                      return mm ? (
                        <span className="th-v" key={k}>
                          {mm.label} <b>{fmtVal(v, mm.dec)}</b>
                          {mm.unit ? <small> {mm.unit}</small> : null}
                        </span>
                      ) : null;
                    })}
                  </div>
                  {r.n && <p className="th-note">{r.n}</p>}
                  {Object.keys(r.q || {}).length > 0 && (
                    <span className="th-v" data-trk-talk-n>
                      Colloquio <b>{Object.keys(r.q).length}</b>{' '}
                      {Object.keys(r.q).length === 1 ? 'risposta' : 'risposte'}
                    </span>
                  )}
                </div>
                <div className="th-act">
                  {onTalk && (
                    <button type="button" className="btn sm" onClick={() => onTalk(r.d)} data-trk-open-talk>
                      <Ic n="edit" s={13} /> Colloquio
                    </button>
                  )}
                  <button type="button" className="btn sm" onClick={() => setDlg({ row: r })} data-trk-edit>
                    <Ic n="edit" s={13} /> Modifica
                  </button>
                  <button
                    type="button"
                    className="iconbtn"
                    onClick={() => del(r)}
                    aria-label={`Elimina il controllo del ${fmtDay(r.d)}`}
                    data-trk-del
                  >
                    <Ic n="trash" s={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {m.rows.length > 0 && keys.includes('peso') && (
        <FuelCard meas={m} anamDays={Number(p.anam && p.anam.days) || 0} onChange={commit} />
      )}

      {dlg && <CheckupDialog meas={m} row={dlg.row} onSave={save} onCustom={custom} onClose={() => setDlg(null)} />}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}
