// Misurazioni, riquadro «Da una visita all’altra»: confronto fra due date, peso visita per visita, tendenza e peso obiettivo.
import React, { useState, useMemo } from 'react';
import { Ic, cx } from '../ui.jsx';
import { numText } from '../../../src/track.js';
import {
  seriesAt,
  compareRows,
  weightSteps,
  trendOf,
  etaToGoal,
  goalRateMonth,
  fmt,
  fmtSigned,
  itDate,
  itLong,
  spanText,
} from '../../../src/misure.js';

// ---------------------------------------------------------------- da una visita all'altra
export function Confronto({ m, ctx, a, byD, onGoal }) {
  const rows = m.rows;
  const [pair, setPair] = useState(null);
  const n = rows.length;
  const dflt = n >= 2 ? { from: rows[n - 2].d, to: rows[n - 1].d } : null;
  const ok = pair && byD[pair.from] && byD[pair.to];
  const cur = ok ? pair : dflt;
  const [f, t] = cur ? (cur.from <= cur.to ? [cur.from, cur.to] : [cur.to, cur.from]) : [null, null];
  const cmp = cur && f !== t ? compareRows(byD[f], byD[t], ctx) : null;
  const w = cmp && cmp.items.find((i) => i.id === 'peso');
  const opt = (r) => `${itDate(r.d)}${r.v.peso != null ? ` · ${fmt(r.v.peso, 1)} kg` : ''}`;
  const gm = goalRateMonth(a.en);
  const steps = useMemo(() => weightSteps(m), [m]);
  const series = useMemo(() => seriesAt(m, 'peso', ctx), [m, ctx]);
  const tr = useMemo(() => trendOf(series), [series]);
  const goal = m.goals && m.goals.peso != null ? m.goals.peso : null;
  const eta = tr && goal != null && series.length ? etaToGoal(tr, goal, series[series.length - 1].d) : null;
  const coh = tr ? (tr.r2 >= 0.8 ? 'alta' : tr.r2 >= 0.5 ? 'media' : 'bassa') : '';
  const arrow = (d) => (d > 0 ? '↑' : d < 0 ? '↓' : '=');
  let ratio = null;
  if (w && cmp.rate && gm != null) ratio = cmp.rate.perMonth / gm;

  return (
    <section className="card" id="ms-cmp" data-ms-cmp>
      <h2>
        <Ic n="trend" s={16} /> Da una visita all’altra
      </h2>
      {n < 2 ? (
        <p className="hint">
          Servono almeno due controlli con date diverse per vedere quanto è cambiato: aggiungi una colonna nella
          tabella.
        </p>
      ) : (
        <>
          <div className="cmp-pick">
            <label className="fld">
              <span>Da</span>
              <select
                className="sel"
                value={f}
                onChange={(e) => setPair({ from: e.target.value, to: t })}
                data-cmp-from
              >
                {rows.map((r) => (
                  <option key={r.d} value={r.d}>
                    {opt(r)}
                  </option>
                ))}
              </select>
            </label>
            <label className="fld">
              <span>A</span>
              <select className="sel" value={t} onChange={(e) => setPair({ from: f, to: e.target.value })} data-cmp-to>
                {rows.map((r) => (
                  <option key={r.d} value={r.d}>
                    {opt(r)}
                  </option>
                ))}
              </select>
            </label>
            <div className="cmp-q">
              <button
                type="button"
                className="btn sm"
                onClick={() => setPair({ from: rows[n - 2].d, to: rows[n - 1].d })}
                data-cmp-last
              >
                Ultime due visite
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => setPair({ from: rows[0].d, to: rows[n - 1].d })}
                data-cmp-all
              >
                Dall’inizio a oggi
              </button>
            </div>
          </div>
          {!cmp ? (
            <p className="hint">Scegli due date diverse.</p>
          ) : (
            <>
              <p className="cmp-lead" data-cmp-lead>
                Dal <b>{itDate(f)}</b> al <b>{itDate(t)}</b>:{' '}
                <b>
                  {cmp.days} {cmp.days === 1 ? 'giorno' : 'giorni'}
                </b>{' '}
                ({spanText(cmp.days)}).
              </p>
              {w ? (
                <div className="cmp-w" data-cmp-weight>
                  <div className="cmp-big">
                    <small>Peso</small>
                    <b>
                      {fmt(w.a, 1)} → {fmt(w.b, 1)} kg
                    </b>
                    <em className={cx(w.delta < 0 ? 'cmp-dn' : w.delta > 0 ? 'cmp-up' : '')}>
                      {fmtSigned(w.delta, 1)} kg{w.pct != null ? ` (${fmtSigned(w.pct, 1)} %)` : ''}
                    </em>
                  </div>
                  {cmp.rate && (
                    <div className="cmp-big">
                      <small>Ritmo</small>
                      <b data-cmp-rate>{fmtSigned(cmp.rate.perWeek, 2)} kg a settimana</b>
                      <em>
                        {fmtSigned(cmp.rate.perMonth, 1)} kg al mese
                        {cmp.rate.pctWeek != null ? ` · ${fmtSigned(cmp.rate.pctWeek, 2)} % del peso a settimana` : ''}
                      </em>
                    </div>
                  )}
                  {gm != null && cmp.rate && (
                    <div className="cmp-big" data-cmp-goal>
                      <small>Obiettivo dell’anamnesi</small>
                      <b>{fmtSigned(gm, 1)} kg al mese</b>
                      <em>
                        {ratio != null && ratio > 0
                          ? `ritmo reale al ${Math.round(ratio * 100)} % dell’obiettivo`
                          : 'il peso va nella direzione opposta'}
                      </em>
                    </div>
                  )}
                </div>
              ) : (
                <p className="hint">In una delle due date manca il peso: non si può calcolare la variazione di peso.</p>
              )}
              {cmp.days < 14 && w && (
                <p className="hint">
                  Su meno di due settimane il ritmo è poco affidabile: il peso oscilla anche di 1–2 kg da un giorno
                  all’altro per liquidi e sale.
                </p>
              )}
              <div className="mt-sc cmp-t">
                <table>
                  <thead>
                    <tr>
                      <th className="mt-l">Misura</th>
                      <th>{itDate(f)}</th>
                      <th>{itDate(t)}</th>
                      <th>Differenza</th>
                      <th>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cmp.items.map((i) => (
                      <tr key={i.id} data-cmp-row={i.id}>
                        <th className="mt-l" scope="row">
                          {i.label}
                          {i.unit ? <small> {i.unit}</small> : null}
                        </th>
                        <td>{fmt(i.a, i.dec)}</td>
                        <td>{fmt(i.b, i.dec)}</td>
                        <td className={cx('cmp-d', i.delta < 0 ? 'cmp-dn' : i.delta > 0 ? 'cmp-up' : '')}>
                          <b>
                            {arrow(i.delta)} {fmtSigned(i.delta, i.dec)}
                          </b>
                        </td>
                        <td className="cmp-p">{i.pct != null ? fmtSigned(i.pct, 1) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {cmp.items.some((i) => ['fatBest', 'fatKg', 'leanKg'].includes(i.id)) && (
                <p className="hint">
                  Percentuale di grasso, massa grassa e massa magra sono stime (con margine d’errore): conta il
                  confronto nel tempo con lo stesso metodo.
                </p>
              )}
            </>
          )}
        </>
      )}

      {steps.length > 0 && (
        <div className="cmp-steps" data-cmp-steps>
          <h3>Peso visita per visita</h3>
          <div className="mt-sc cmp-t">
            <table>
              <thead>
                <tr>
                  <th className="mt-l">Data</th>
                  <th>Peso (kg)</th>
                  <th>Dalla visita prima</th>
                  <th>Giorni</th>
                  <th>kg a settimana</th>
                  <th>Dalla prima visita</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((s) => (
                  <tr key={s.d}>
                    <th className="mt-l" scope="row">
                      {itDate(s.d)}
                    </th>
                    <td>
                      <b>{fmt(s.v, 1)}</b>
                    </td>
                    <td className={cx('cmp-d', s.delta < 0 ? 'cmp-dn' : s.delta > 0 ? 'cmp-up' : '')}>
                      {s.delta != null ? fmtSigned(s.delta, 1) : '—'}
                    </td>
                    <td>{s.days != null ? s.days : '—'}</td>
                    <td>{s.perWeek != null ? fmtSigned(s.perWeek, 2) : '—'}</td>
                    <td className={cx('cmp-d', s.fromFirst < 0 ? 'cmp-dn' : s.fromFirst > 0 ? 'cmp-up' : '')}>
                      {s.fromFirst != null
                        ? `${fmtSigned(s.fromFirst, 1)}${s.pctFirst != null ? ` (${fmtSigned(s.pctFirst, 1)} %)` : ''}`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cmp-trend" data-cmp-trend>
            {tr ? (
              <p>
                <b>Tendenza di tutte le pesate</b> ({tr.n} pesate): <b>{fmtSigned(tr.perWeek, 2)} kg a settimana</b> (
                {fmtSigned(tr.perMonth, 1)} kg al mese) · coerenza {coh}.
                {eta && (
                  <>
                    {' '}
                    Mantenendo questo ritmo si arriva a <b>{fmt(goal, 1)} kg</b> verso il <b>{itLong(eta.date)}</b>{' '}
                    (circa {spanText(eta.days)}): previsione solo indicativa.
                  </>
                )}
              </p>
            ) : (
              <p className="hint">La tendenza compare con almeno tre pesate distribuite su una settimana o più.</p>
            )}
            <label className="fld cmp-goal">
              <span>Peso obiettivo (kg)</span>
              <input
                key={String(goal)}
                className="inp"
                inputMode="decimal"
                maxLength={6}
                defaultValue={goal != null ? numText(goal) : ''}
                onBlur={(e) => onGoal(e.target.value)}
                data-cmp-goalw
                placeholder="facoltativo"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}
