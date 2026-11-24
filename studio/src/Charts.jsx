// Grafici piccoli in SVG per il quadro d'insieme dell'anamnesi (nessuna libreria).
import React from 'react';

const f1 = (x) => String(Math.round(x * 10) / 10).replace('.', ',');

// barra con zone colorate e un segno sul valore. zones: [{ from, to, color, label }]
export function RangeBar({ label, value, unit, zones, min, max, text }) {
  const span = max - min;
  const pct = (x) => Math.max(0, Math.min(100, ((x - min) / span) * 100));
  const has = value != null && Number.isFinite(value);
  return (
    <div className="rb" data-chart="range">
      <div className="rb-h">
        <span>{label}</span>
        <b>{has ? `${f1(value)}${unit ? ' ' + unit : ''}` : '—'}</b>
      </div>
      <div className="rb-bar" role="img" aria-label={`${label}: ${has ? f1(value) : 'non disponibile'}${unit ? ' ' + unit : ''}${text ? ', ' + text : ''}`}>
        {zones.map((z, i) => (
          <i key={i} style={{ left: pct(z.from) + '%', width: Math.max(0, pct(z.to) - pct(z.from)) + '%', background: z.color }} title={z.label} />
        ))}
        {has && <u style={{ left: pct(value) + '%' }} />}
      </div>
      {text && <small className="rb-t">{text}</small>}
    </div>
  );
}

// anello. parts: [{ label, value, color }]
export function Donut({ parts, center, size = 104 }) {
  const tot = parts.reduce((s, p) => s + (p.value > 0 ? p.value : 0), 0);
  if (!(tot > 0)) return null;
  const r = 38;
  const C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="dn" data-chart="donut">
      <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.value / tot) * 100)}%`).join(', ')}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="#eef2f5" strokeWidth="14" />
        {parts.map((p, i) => {
          if (!(p.value > 0)) return null;
          const len = (p.value / tot) * C;
          const el = <circle key={i} cx="50" cy="50" r={r} fill="none" stroke={p.color} strokeWidth="14" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 50 50)" />;
          acc += len;
          return el;
        })}
        {center && (
          <text x="50" y="54" textAnchor="middle" fontSize="13" fontWeight="600" fill="#18222d">
            {center}
          </text>
        )}
      </svg>
      <ul className="dn-l">
        {parts.map((p, i) => (
          <li key={i}>
            <i style={{ background: p.color }} />
            {p.label} <b>{p.note || `${Math.round((p.value / tot) * 100)}%`}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

// barre orizzontali con valori con segno (scostamenti): rows [{ label, value }], oltre ±warn diventa rossa
export function DevBars({ rows, warn = 10, unit = '%' }) {
  if (!rows.length) return null;
  const max = Math.max(15, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className="db" data-chart="dev">
      {rows.map((r) => (
        <div className="db-r" key={r.label}>
          <span>{r.label}</span>
          <div className="db-t">
            <i className="db-0" />
            <b style={{ width: (Math.abs(r.value) / max) * 50 + '%', [r.value >= 0 ? 'left' : 'right']: '50%', background: Math.abs(r.value) > warn ? '#b91c1c' : '#0f766e' }} />
          </div>
          <em>{(r.value > 0 ? '+' : r.value < 0 ? '−' : '') + f1(Math.abs(r.value))}{unit}</em>
        </div>
      ))}
    </div>
  );
}

// barra impilata: parts [{ label, value, color }]
export function Stack({ parts, unit = 'kcal' }) {
  const tot = parts.reduce((s, p) => s + (p.value > 0 ? p.value : 0), 0);
  if (!(tot > 0)) return null;
  return (
    <div className="sk" data-chart="stack">
      <div className="sk-bar" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round(p.value)} ${unit}`).join(', ')}>
        {parts.map((p, i) => (p.value > 0 ? <i key={i} style={{ width: (p.value / tot) * 100 + '%', background: p.color }} title={`${p.label}: ${Math.round(p.value)} ${unit}`} /> : null))}
      </div>
      <ul className="dn-l">
        {parts.map((p, i) => (
          <li key={i}>
            <i style={{ background: p.color }} />
            {p.label} <b>{Math.round(p.value)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

// piccola linea (andamento): points [{ x: label, y }]
export function Spark({ points, color = '#0f766e', label }) {
  const pts = points.filter((p) => p.y != null && Number.isFinite(p.y));
  if (pts.length < 2) return null;
  const ys = pts.map((p) => p.y);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const sp = hi - lo || 1;
  const w = 220;
  const h = 46;
  const X = (i) => 6 + (i * (w - 12)) / (pts.length - 1);
  const Y = (y) => h - 6 - ((y - lo) / sp) * (h - 12);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ');
  return (
    <div className="sp" data-chart="spark">
      <span>{label}</span>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={`${label}: da ${f1(ys[0])} a ${f1(ys[ys.length - 1])}`}>
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <circle key={i} cx={X(i)} cy={Y(p.y)} r="2.6" fill="#fff" stroke={color} strokeWidth="1.6" />
        ))}
      </svg>
      <b>
        {f1(ys[0])} → {f1(ys[ys.length - 1])}
      </b>
    </div>
  );
}
