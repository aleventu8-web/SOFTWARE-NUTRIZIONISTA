// Grafici del programma principale per Marketing e Fatturato (SVG e HTML, nessuna libreria): linee per anno con mirino e
// riquadro dei valori, colonne, barre ordinate, misuratore di una soglia, riquadri con un numero.
// Regole: segni sottili, griglia leggera, testi sempre con i colori del testo (mai quello della serie), legenda con 2 o più serie,
// ogni valore leggibile anche senza passare il mouse (etichette o tabella accanto).
import React, { useState, useRef, useLayoutEffect } from 'react';
import { Ic, cx } from './ui.jsx';

// colori delle serie (anni): ordine fisso, verificato per i daltonici; un anno tiene il suo colore finché non se ne aggiungono di più vecchi
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600'];
const INK = '#18222d';
const MUT = '#5b6a79';
const GRID = '#edf1f5';
const BASE = '#c2ccd6';

function useWidth(fb = 640) {
  const ref = useRef(null);
  const [w, setW] = useState(fb);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const up = () => {
      const x = Math.floor(el.clientWidth);
      if (x > 0) setW(Math.max(240, x));
    };
    up();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', up);
      return () => window.removeEventListener('resize', up);
    }
    const ro = new ResizeObserver(up);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
// massimo «tondo» e tacche dell'asse (al più 5 intervalli); int: solo numeri interi (conteggi di persone)
export function niceScale(max, int = false) {
  if (!(max > 0)) return { max: 1, step: 1, ticks: [0, 1] };
  const raw = max / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  let step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => max / s <= 5) || 10 * p;
  if (int) step = Math.max(1, Math.ceil(step));
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return { max: top, step, ticks };
}
const fin = (n) => typeof n === 'number' && Number.isFinite(n);

// ---------------- linee (una per serie) con mirino ----------------
// series: [{ key, label, color, values: [n | null] }]; labels: etichette dell'asse x; fmt: valore → testo
export function LineChart({ series, labels, fmt, fmtAxis, height = 240, title }) {
  const [ref, W] = useWidth();
  const [hi, setHi] = useState(null);
  const all = series.flatMap((s) => s.values.filter(fin));
  const sc = niceScale(all.length ? Math.max(...all) : 0);
  const fa = fmtAxis || fmt;
  const padL = Math.max(44, Math.max(...sc.ticks.map((t) => fa(t).length)) * 7 + 12);
  const padR = 48;
  const padT = 12;
  const padB = 26;
  const pw = Math.max(80, W - padL - padR);
  const ph = height - padT - padB;
  const n = labels.length;
  const band = pw / n;
  const every = band < 30 ? Math.ceil(30 / band) : 1; // schermo stretto: un'etichetta ogni 2 o 3 mesi
  const xOf = (i) => padL + band * (i + 0.5);
  const yOf = (v) => padT + ph - (v / sc.max) * ph;
  const ends = series.map((s) => {
    let i = s.values.length - 1;
    while (i >= 0 && !fin(s.values[i])) i--;
    return i >= 0 ? { i, y: yOf(s.values[i]) } : null;
  });
  // etichette a fine linea solo se non si sovrappongono (altrimenti bastano legenda e riquadro dei valori)
  const ys = ends
    .filter(Boolean)
    .map((e) => e.y)
    .sort((a, b) => a - b);
  const labelsFit = ys.every((y, k) => k === 0 || y - ys[k - 1] >= 13);
  const lastIdx = Math.max(-1, ...ends.filter(Boolean).map((e) => e.i));
  const pick = (clientX) => {
    const r = ref.current && ref.current.getBoundingClientRect();
    if (!r) return;
    const i = Math.floor((clientX - r.left - padL) / band);
    setHi(i >= 0 && i < n ? i : null);
  };
  const key = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHi((h) => Math.min(n - 1, (h == null ? lastIdx : h) + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHi((h) => Math.max(0, (h == null ? lastIdx : h) - 1));
    } else if (e.key === 'Escape') setHi(null);
  };
  const paths = series.map((s) => {
    let d = '';
    let open = false;
    s.values.forEach((v, i) => {
      if (!fin(v)) {
        open = false;
        return;
      }
      d += `${open ? 'L' : 'M'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`;
      open = true;
    });
    return d;
  });
  const tipLeft = hi != null ? (xOf(hi) > W - 190 ? xOf(hi) - 178 : xOf(hi) + 12) : 0;
  return (
    <div className="mc-line" data-chart="line">
      {series.length > 1 && (
        <ul className="mc-legend" aria-hidden="true">
          {series.map((s) => (
            <li key={s.key}>
              <i className="lk" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div
        className="mc-wrap"
        ref={ref}
        tabIndex={0}
        role="img"
        aria-label={title || 'Grafico'}
        onKeyDown={key}
        onFocus={() => setHi((h) => (h == null ? Math.max(0, lastIdx) : h))}
        onBlur={() => setHi(null)}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerLeave={() => setHi(null)}
      >
        <svg width={W} height={height} aria-hidden="true">
          {sc.ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={padL + pw} y1={yOf(t)} y2={yOf(t)} stroke={t === 0 ? BASE : GRID} strokeWidth="1" />
              <text x={padL - 8} y={yOf(t) + 4} textAnchor="end" fontSize="11" fill={MUT} className="tnum">
                {fa(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            i % every === 0 ? (
              <text key={i} x={xOf(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={MUT}>
                {l}
              </text>
            ) : null,
          )}
          {hi != null && <line x1={xOf(hi)} x2={xOf(hi)} y1={padT} y2={padT + ph} stroke={BASE} strokeWidth="1" />}
          {series.map((s, k) => (
            <g key={s.key}>
              <path
                d={paths[k]}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {/* punti isolati (un mese da solo tra due vuoti) */}
              {s.values.map((v, i) =>
                fin(v) && !fin(s.values[i - 1]) && !fin(s.values[i + 1]) ? (
                  <circle key={i} cx={xOf(i)} cy={yOf(v)} r="3" fill={s.color} />
                ) : null,
              )}
              {ends[k] && (
                <circle cx={xOf(ends[k].i)} cy={ends[k].y} r="4" fill={s.color} stroke="#fff" strokeWidth="2" />
              )}
              {hi != null && fin(s.values[hi]) && (
                <circle cx={xOf(hi)} cy={yOf(s.values[hi])} r="4" fill={s.color} stroke="#fff" strokeWidth="2" />
              )}
              {labelsFit && ends[k] && (
                <text x={xOf(ends[k].i) + 8} y={ends[k].y + 4} fontSize="11" fill={MUT} fontWeight="600">
                  {s.label}
                </text>
              )}
            </g>
          ))}
        </svg>
        {hi != null && (
          <div className="mc-tip" style={{ left: tipLeft, top: 8 }} role="status">
            <div className="mc-tip-h">{labels[hi]}</div>
            {series.map((s) => (
              <div key={s.key} className="mc-tip-r">
                <i className="lk" style={{ background: s.color }} />
                <b>{fin(s.values[hi]) ? fmt(s.values[hi]) : '—'}</b>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- colonne (una serie) ----------------
// data: [{ key, label, n, tip }]; etichetta sul valore più alto e sull'ultimo; il resto nel riquadro al passaggio (e nella tabella)
export function Columns({ data, color = '#0f766e', height = 170, fmt = (n) => String(n), title }) {
  const [ref, W] = useWidth();
  const [hi, setHi] = useState(null);
  const sc = niceScale(Math.max(0, ...data.map((d) => d.n)), true);
  const padL = 30;
  const padR = 8;
  const padT = 18;
  const padB = 24;
  const pw = Math.max(80, W - padL - padR);
  const ph = height - padT - padB;
  const band = pw / Math.max(1, data.length);
  const bw = Math.min(24, Math.max(6, band * 0.6));
  const yOf = (v) => padT + ph - (v / sc.max) * ph;
  const maxN = Math.max(0, ...data.map((d) => d.n));
  const maxI = data.findIndex((d) => d.n === maxN && maxN > 0);
  let lastI = data.length - 1;
  while (lastI >= 0 && !(data[lastI].n > 0)) lastI--;
  const every = band < 34 ? Math.ceil(34 / band) : 1;
  const col = (x, y, w, h) => {
    const r = Math.min(4, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  };
  return (
    <div className="mc-cols" data-chart="columns">
      <div
        className="mc-wrap"
        ref={ref}
        role="img"
        aria-label={title || 'Grafico a colonne'}
        onPointerLeave={() => setHi(null)}
      >
        <svg width={W} height={height} aria-hidden="true">
          {sc.ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={padL + pw} y1={yOf(t)} y2={yOf(t)} stroke={t === 0 ? BASE : GRID} strokeWidth="1" />
              <text x={padL - 6} y={yOf(t) + 4} textAnchor="end" fontSize="11" fill={MUT} className="tnum">
                {fmt(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = padL + band * i + (band - bw) / 2;
            const h = d.n > 0 ? Math.max(2, (d.n / sc.max) * ph) : 0;
            const y = padT + ph - h;
            return (
              <g
                key={d.key}
                onPointerEnter={() => setHi(i)}
                onFocus={() => setHi(i)}
                onBlur={() => setHi(null)}
                tabIndex={0}
                role="img"
                aria-label={`${d.tip || d.label}: ${fmt(d.n)}`}
              >
                <rect x={padL + band * i} y={padT} width={band} height={ph} fill="transparent" />
                {h > 0 && <path d={col(x, y, bw, h)} fill={color} opacity={hi == null || hi === i ? 1 : 0.55} />}
                {(i === maxI || i === lastI) && d.n > 0 && (
                  <text x={x + bw / 2} y={y - 5} textAnchor="middle" fontSize="11" fontWeight="600" fill={INK}>
                    {fmt(d.n)}
                  </text>
                )}
                {i % every === 0 && (
                  <text x={padL + band * (i + 0.5)} y={height - 7} textAnchor="middle" fontSize="11" fill={MUT}>
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hi != null && data[hi] && (
          <div
            className="mc-tip"
            style={{ left: Math.min(W - 150, Math.max(0, padL + band * hi + band / 2 - 70)), top: 0 }}
            role="status"
          >
            <div className="mc-tip-r">
              <b>{fmt(data[hi].n)}</b>
              <span>{data[hi].tip || data[hi].label}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- barre ordinate (una per voce, un solo colore) ----------------
// rows: [{ key, label, n, none }]; total: per le percentuali
export function BarList({ rows, total, color = '#0f766e', fmt = (n) => String(n), onPick, empty = 'Nessun dato' }) {
  const max = Math.max(0, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="hint">{empty}</p>;
  return (
    <ul className="mc-bars" data-chart="bars">
      {rows.map((r) => {
        const pct = total > 0 ? Math.round((r.n / total) * 100) : 0;
        const Tag = onPick ? 'button' : 'div';
        return (
          <li key={r.key}>
            <Tag
              type={onPick ? 'button' : undefined}
              className={cx('mb-row', r.none && 'none')}
              onClick={onPick ? () => onPick(r) : undefined}
              title={`${r.label}: ${fmt(r.n)}${total ? ` (${pct}%)` : ''}`}
            >
              <span className="mb-l">{r.label}</span>
              <span className="mb-t">
                <i
                  style={{
                    width: max > 0 ? `${Math.max(2, (r.n / max) * 100)}%` : 0,
                    background: r.none ? '#b8c3ce' : color,
                  }}
                />
              </span>
              <span className="mb-v">
                <b>{fmt(r.n)}</b>
                {total ? <small>{pct}%</small> : null}
              </span>
            </Tag>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------- misuratore di una soglia ----------------
export function Meter({ label, value, max, fmt, warnAt = 0.8, note }) {
  const p = max > 0 ? value / max : 0;
  const state = p >= 1 ? 'over' : p >= warnAt ? 'near' : 'ok';
  return (
    <div className={cx('mc-meter', state)} data-meter={state}>
      <div className="mm-h">
        <span>{label}</span>
        <b>
          {fmt(value)} <small>di {fmt(max)}</small>
        </b>
      </div>
      <div
        className="mm-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        aria-label={label}
      >
        <i style={{ width: `${Math.min(100, Math.max(0, p * 100))}%` }} />
      </div>
      {state !== 'ok' && (
        <p className="mm-s">
          <Ic n="alert" s={13} /> {state === 'over' ? 'Soglia superata' : 'Vicino alla soglia'}
          {note ? ` · ${note}` : ''}
        </p>
      )}
      {state === 'ok' && note ? <p className="mm-n">{note}</p> : null}
    </div>
  );
}

// ---------------- riquadro con un numero ----------------
export function Stat({ label, value, sub, strong, dk }) {
  return (
    <div className={cx('mc-stat', strong && 'strong')} data-stat={dk}>
      <span className="ms-l">{label}</span>
      <b className="ms-v">{value}</b>
      {sub ? <span className="ms-s">{sub}</span> : null}
    </div>
  );
}
