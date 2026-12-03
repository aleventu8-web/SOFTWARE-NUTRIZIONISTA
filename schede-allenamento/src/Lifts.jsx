// Registro carichi e ripetizioni nella scheda: kg e ripetizioni serie per serie, «ultima volta» e andamento per esercizio.
// I dati stanno nel piano (plan.log), quindi solo sul dispositivo e nei file di copia; non compaiono mai nella scheda per il cliente.
import React, { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { Icon, Modal, TextCommit, Seg, cx } from './ui.jsx';
import {
  collect,
  historyOf,
  lastBefore,
  seriesOf,
  changeOf,
  defaultMetric,
  METRICS,
  statsOf,
  getEntry,
  getSession,
  parseKg,
  parseReps,
  fmtKg,
  progressHint,
  normSets,
  MAX_SETS,
  clientKey,
} from '../../src/lifts.js';
import { fmtRange, fmtRir } from './engine.js';

export const LiftsCtx = createContext(null);
export const useLifts = () => useContext(LiftsCtx);

// {entries, today}: tutte le voci registrate nei piani dello stesso paziente (compreso quello aperto, che può avere modifiche non ancora salvate)
export function useLiftsValue(plan, plans, today) {
  return useMemo(() => {
    if (!plan) return null;
    const named = clientKey(plan.client) !== '';
    const others = named ? (plans || []).filter((x) => x.id !== plan.id) : [];
    return { entries: collect([...others, plan], named ? plan.client : null), today };
  }, [plan, plans, today]);
}

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export const fmtDay = (d) => (d ? `${+d.slice(8, 10)} ${MESI[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
const shortDay = (d, year) => `${+d.slice(8, 10)} ${MESI[+d.slice(5, 7) - 1]}${year ? ' ' + d.slice(2, 4) : ''}`;
const tsDay = (d) => Date.parse(d + 'T12:00:00');
const fmt = (n, dec = 1) => (n == null ? '' : String(Math.round(n * 10 ** dec) / 10 ** dec).replace('.', ','));
const setText = (s) => `${s[0] != null ? fmtKg(s[0]) : '—'}×${s[1] != null ? s[1] : '—'}`;
export const setsText = (sets) => normSets(sets).map(setText).join(' · ');
// riepilogo corto sulla riga dell'esercizio: «60×10» (la serie migliore)
export const logSummary = (entry) => {
  const st = statsOf(entry.sets);
  if (st.top)
    return st.top.kg != null
      ? `${fmtKg(st.top.kg)} kg × ${st.top.reps != null ? st.top.reps : '—'}`
      : `${st.top.reps} rip`;
  return entry.n ? 'nota' : 'Carichi';
};

function niceStep(raw) {
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

// ---------------- grafico a linea (SVG, senza librerie) ----------------
export function LiftChart({ pts, metric }) {
  const W = 640;
  const H = 240;
  const L = 46;
  const R = 22;
  const T = 24;
  const B = 34;
  const xs = pts.map((p) => tsDay(p.d));
  const t0 = Math.min(...xs);
  const t1 = Math.max(...xs);
  let lo = Math.min(...pts.map((p) => p.v));
  let hi = Math.max(...pts.map((p) => p.v));
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.16;
  lo -= pad;
  hi += pad;
  const X = (t) => (t1 === t0 ? (L + W - R) / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const step = niceStep((hi - lo) / 4);
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.round(v / step) * step);
  const td = Number.isInteger(Math.round(step * 1e6) / 1e6)
    ? 0
    : (String(Math.round(step * 1e6) / 1e6).split('.')[1] || '').length;
  const years = new Set(pts.map((p) => p.d.slice(0, 4))).size > 1;
  const labelAt = new Set([0, pts.length - 1]);
  if (pts.length >= 5) labelAt.add(Math.floor((pts.length - 1) / 2));
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(tsDay(p.d)).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const val = (v) => `${fmt(v, metric.dec)} ${metric.unit}`;
  const aria = `Andamento: ${metric.label}. ${pts.length === 1 ? `Un solo valore, ${val(last.v)} il ${fmtDay(last.d)}` : `da ${val(first.v)} il ${fmtDay(first.d)} a ${val(last.v)} il ${fmtDay(last.d)}, ${pts.length} sedute`}`;
  return (
    <svg className="lc-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria} data-lift-chart>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="lc-grid" />
          <text x={L - 7} y={Y(v) + 4} textAnchor="end" className="lc-tick">
            {fmt(v, td)}
          </text>
        </g>
      ))}
      {pts.length > 1 && <path d={path} className="lc-line" />}
      {pts.map((p, i) => (
        <g key={p.id + i}>
          <circle
            cx={X(tsDay(p.d))}
            cy={Y(p.v)}
            r={i === pts.length - 1 ? 5 : 3.5}
            className={cx('lc-dot', i === pts.length - 1 && 'last')}
            data-lift-pt
          >
            <title>{`${fmtDay(p.d)} · ${val(p.v)}`}</title>
          </circle>
          {labelAt.has(i) && (
            <text
              x={X(tsDay(p.d))}
              y={H - 12}
              textAnchor={
                i === 0 && pts.length > 1 ? 'start' : i === pts.length - 1 && pts.length > 1 ? 'end' : 'middle'
              }
              className="lc-tick"
            >
              {shortDay(p.d, years)}
            </text>
          )}
        </g>
      ))}
      <text
        x={Math.min(X(tsDay(last.d)), W - R - 2)}
        y={Y(last.v) - 10}
        textAnchor={pts.length > 1 ? 'end' : 'middle'}
        className="lc-lastv"
      >
        {fmt(last.v, metric.dec)}
      </text>
    </svg>
  );
}

// ---------------- campo numerico: tiene il suo testo e salva quando si esce ----------------
function NumIn({ value, parse, onCommit, ...rest }) {
  const show = (v) => (v == null ? '' : String(v).replace('.', ','));
  const [t, setT] = useState(show(value));
  const [f, setF] = useState(false);
  useEffect(() => {
    if (!f) setT(show(value));
  }, [value, f]);
  const commit = () => {
    setF(false);
    const raw = t.trim();
    const p = raw === '' ? null : parse(raw);
    if (raw !== '' && p == null) {
      setT(show(value));
      return;
    }
    setT(show(p));
    if (p !== value) onCommit(p);
  };
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      {...rest}
      value={t}
      onChange={(e) => setT(e.target.value)}
      onFocus={(e) => {
        setF(true);
        e.target.select();
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.target.blur();
        if (e.key === 'Escape') {
          setT(show(value));
          e.target.blur();
        }
      }}
    />
  );
}

// ---------------- andamento di un esercizio (finestra) ----------------
export function ProgressModal({ entries, exId, name, onClose }) {
  const hist = useMemo(() => historyOf(entries, exId), [entries, exId]);
  const metrics = useMemo(() => ['e1rm', 'kg', 'vol', 'reps'].filter((m) => seriesOf(hist, m).length), [hist]);
  const [metric, setMetric] = useState(() => defaultMetric(hist));
  const m = metrics.includes(metric) ? metric : metrics[0];
  const series = m ? seriesOf(hist, m) : [];
  const ch = changeOf(series);
  const def = m ? METRICS[m] : null;
  return (
    <Modal
      title={`Andamento · ${name}`}
      onClose={onClose}
      wide
      foot={
        <button type="button" className="btn primary" onClick={onClose}>
          Chiudi
        </button>
      }
    >
      <div className="prg" data-lift-progress>
        {!hist.length && (
          <p className="hint">
            Nessuna seduta registrata con una data per questo esercizio: scrivi i carichi nelle schede per vedere
            l’andamento.
          </p>
        )}
        {hist.length > 0 && (
          <>
            {metrics.length > 1 && (
              <Seg
                small
                label="Che cosa mostrare"
                value={m}
                onChange={setMetric}
                options={metrics.map((id) => ({ v: id, l: METRICS[id].label }))}
              />
            )}
            {ch && (
              <p className="prg-sum" data-lift-sum>
                {ch.d != null ? (
                  <>
                    <b>
                      {ch.d > 0 ? '+' : ch.d < 0 ? '−' : ''}
                      {fmt(Math.abs(ch.d), def.dec)} {def.unit}
                    </b>
                    {ch.pct != null && m !== 'reps'
                      ? ` (${ch.pct > 0 ? '+' : ch.pct < 0 ? '−' : ''}${fmt(Math.abs(ch.pct), 1)}%)`
                      : ''}{' '}
                    dalla prima seduta · {ch.n} sedute
                  </>
                ) : (
                  <>Una sola seduta registrata: dalla prossima compare l’andamento.</>
                )}
              </p>
            )}
            {series.length > 0 && <LiftChart pts={series} metric={def} />}
            {def && <p className="hint">{def.hint}</p>}
            <table className="prg-tab" data-lift-table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Serie (kg × ripetizioni)</th>
                  <th>1RM stimato</th>
                </tr>
              </thead>
              <tbody>
                {[...hist].reverse().map((h) => (
                  <tr key={`${h.planId}:${h.w}:${h.sid}:${h.key}`}>
                    <td>{fmtDay(h.d)}</td>
                    <td>
                      {setsText(h.sets)}
                      {h.n ? <em className="prg-n"> — {h.n}</em> : null}
                    </td>
                    <td>{h.stats.e1rm != null ? `${fmt(h.stats.e1rm, 1)} kg` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </Modal>
  );
}

// ---------------- pannello sotto l'esercizio ----------------
export function LogPanel({ plan, w, sid, k, row, planned, dispatch, weekLabel }) {
  const lifts = useLifts();
  const [extra, setExtra] = useState(0);
  const [prog, setProg] = useState(false);
  if (!lifts) return null;
  const { entries, today } = lifts;
  const ses = getSession(plan.log, w, sid);
  const entry = getEntry(plan.log, w, sid, k);
  const saved = entry ? entry.sets : [];
  const n = Math.min(MAX_SETS, Math.max(planned || 1, saved.length) + extra);
  const sets = Array.from({ length: n }, (_, i) => saved[i] || [null, null]);
  const d = (ses && ses.d) || '';
  const note = entry ? entry.n : '';
  const write = (next, n2) =>
    dispatch({
      type: 'log.set',
      w,
      sid,
      key: k,
      id: row.exId,
      nm: row.name,
      sets: next,
      n: n2 == null ? note : n2,
      today,
    });
  const setCell = (i, j, val) => {
    const next = sets.map((s) => [...s]);
    next[i][j] = val;
    // lo stesso carico per le serie successive ancora vuote: si scrive una volta sola e si corregge dove cambia
    if (j === 0 && val != null) for (let x = i + 1; x < next.length; x++) if (next[x][0] == null) next[x][0] = val;
    write(next);
  };
  const last = lastBefore(entries, row.exId, d || today, { planId: plan.id, w, sid, key: k });
  const hint = progressHint(last, row.reps);
  const st = statsOf(sets);
  const scale = plan.params.scale;
  const copyLast = () =>
    write(
      Array.from({ length: Math.max(n, last.sets.length) }, (_, i) =>
        last.sets[i] ? [...last.sets[i]] : [null, null],
      ),
    );
  const hasHist = historyOf(entries, row.exId).length > 0;
  return (
    <div className="logp" data-log-panel>
      <div className="logp-h">
        <span className="logp-t">
          <Icon n="dumbbell" s={14} /> Carichi svolti · <b>{weekLabel}</b>
        </span>
        <label className="logp-d">
          Seduta del{' '}
          <input
            type="date"
            className="inp"
            max={today}
            value={d}
            onChange={(e) => dispatch({ type: 'log.date', w, sid, d: e.target.value })}
            aria-label="Data della seduta"
            data-log-date
          />
        </label>
        <span className="sub">
          Obiettivo: {planned}×{fmtRange(row.reps)} · {scale} {fmtRir(row.rir, scale)}
        </span>
      </div>
      <div className="logp-sets">
        {sets.map((s, i) => (
          <div className="logp-set" key={i}>
            <span className="logp-n">{i + 1}</span>
            <NumIn
              className="logp-in"
              value={s[0]}
              parse={parseKg}
              placeholder="kg"
              aria-label={`Serie ${i + 1}: carico in kg`}
              data-log-kg={i}
              onCommit={(v) => setCell(i, 0, v)}
            />
            <span className="logp-x">×</span>
            <NumIn
              className="logp-in"
              value={s[1]}
              parse={parseReps}
              placeholder={fmtRange(row.reps)}
              aria-label={`Serie ${i + 1}: ripetizioni`}
              data-log-reps={i}
              onCommit={(v) => setCell(i, 1, v)}
            />
          </div>
        ))}
        {n < MAX_SETS && (
          <button type="button" className="btn sm" onClick={() => setExtra(extra + 1)} data-log-addset>
            <Icon n="plus" s={12} /> Serie
          </button>
        )}
      </div>
      <div className="logp-info">
        {last ? (
          <span data-log-last>
            Ultima volta ({fmtDay(last.d)}): <b>{setsText(last.sets)}</b>{' '}
            <button type="button" className="link" onClick={copyLast} data-log-copy>
              Copia
            </button>
          </span>
        ) : (
          <span className="sub">Prima volta che registri questo esercizio.</span>
        )}
        {st.e1rm != null && (
          <span data-log-e1rm>
            1RM stimato: <b>{fmt(st.e1rm, 1)} kg</b>
          </span>
        )}
        {st.volume > 0 && (
          <span>
            Volume: <b>{st.volume} kg</b>
          </span>
        )}
        {hasHist && (
          <button type="button" className="link" onClick={() => setProg(true)} data-log-progress>
            Vedi l’andamento
          </button>
        )}
      </div>
      {hint && (
        <p className="logp-hint" data-log-hint>
          <Icon n="info" s={13} /> {hint.text}
        </p>
      )}
      <label className="logp-note">
        <span className="sub">Nota sulla seduta (solo per te)</span>
        <TextCommit
          rows={1}
          value={note}
          placeholder="Es. ultima serie al cedimento, dolore alla spalla, tecnica da rivedere…"
          onCommit={(t) => write(sets, t)}
          data-log-note
        />
      </label>
      {prog && <ProgressModal entries={entries} exId={row.exId} name={row.name} onClose={() => setProg(false)} />}
    </div>
  );
}
