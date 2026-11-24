// Andamento del paziente: misure, esami del sangue e test fisici nel tempo, con grafici.
// DATI SANITARI: stanno nel record del paziente (solo sul dispositivo e nei file di copia che salva l'utente); mai nei PDF né nel programma.
import { CHECKUP, YN, cleanQ, answered } from '../../src/checkup.js';
import React, { useState, useMemo, useEffect } from 'react';
import { Ic, Modal, Confirm, cx, toast } from './ui.jsx';
import {
  GROUPS, METRICS, parseNum, numText, fmtVal, fmtDelta, normMeas, metricOf, metricsOfGroup, seriesOf, keysWithData, changeOf, toneOf, outOfRef,
  upsertRow, removeRow, setGoal, setRef, addCustom,
} from '../../src/track.js';
import { fmtDay, todayStamp } from './util.js';
import { FuelCard } from './Fuel.jsx';
import { Grafici } from './Grafici.jsx';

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

// ---------------- grafico a linea (SVG, senza librerie) ----------------
// pts: [{id, d, v}] in ordine di data · goal: numero · band: [min, max] (uno dei due può mancare)
export function LineChart({ pts, metric, goal, band }) {
  const W = 640;
  const H = 250;
  const L = 48;
  const R = 22;
  const T = 24;
  const B = 34;
  const xs = pts.map((p) => tsDay(p.d));
  const t0 = Math.min(...xs);
  const t1 = Math.max(...xs);
  const vals = [...pts.map((p) => p.v), ...(goal != null ? [goal] : []), ...(band ? band.filter((x) => x != null) : [])];
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.14;
  lo -= pad;
  hi += pad;
  const X = (t) => (t1 === t0 ? (L + W - R) / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const step = niceStep((hi - lo) / 4);
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.round(v / step) * step);
  const td = Number.isInteger(Math.round(step * 1e6) / 1e6) ? 0 : (String(Math.round(step * 1e6) / 1e6).split('.')[1] || '').length;
  const years = new Set(pts.map((p) => p.d.slice(0, 4))).size > 1;
  const labelAt = new Set([0, pts.length - 1]);
  if (pts.length >= 5) labelAt.add(Math.floor((pts.length - 1) / 2));
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(tsDay(p.d)).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const first = pts[0];
  const aria = `Andamento di ${metric.label}: ${pts.length === 1 ? `un solo valore, ${withUnit(metric, last.v)} il ${fmtDay(last.d)}` : `da ${withUnit(metric, first.v)} il ${fmtDay(first.d)} a ${withUnit(metric, last.v)} il ${fmtDay(last.d)}, ${pts.length} controlli`}`;
  const bandTop = band && band[1] != null ? Y(band[1]) : T;
  const bandBot = band && band[0] != null ? Y(band[0]) : H - B;
  return (
    <svg className="trk-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria} data-chart>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="trk-grid" />
          <text x={L - 7} y={Y(v) + 4} textAnchor="end" className="trk-tick">{fmtVal(v, td)}</text>
        </g>
      ))}
      {band && <rect x={L} y={Math.min(bandTop, bandBot)} width={W - L - R} height={Math.abs(bandBot - bandTop)} className="trk-band" data-band />}
      {goal != null && (
        <g data-goal>
          <line x1={L} x2={W - R} y1={Y(goal)} y2={Y(goal)} className="trk-goal" />
          <text x={W - R} y={Y(goal) - 5} textAnchor="end" className="trk-goal-t">Obiettivo {fmtVal(goal, metric.dec)}</text>
        </g>
      )}
      {pts.length > 1 && <path d={path} className="trk-line" />}
      {pts.map((p, i) => (
        <g key={p.id + i}>
          <circle cx={X(tsDay(p.d))} cy={Y(p.v)} r={i === pts.length - 1 ? 5 : 3.5} className={cx('trk-dot', i === pts.length - 1 && 'last')} data-pt>
            <title>{`${fmtDay(p.d)} · ${withUnit(metric, p.v)}`}</title>
          </circle>
          {labelAt.has(i) && (
            <text x={X(tsDay(p.d))} y={H - 12} textAnchor={i === 0 && pts.length > 1 ? 'start' : i === pts.length - 1 && pts.length > 1 ? 'end' : 'middle'} className="trk-tick">{shortDay(p.d, years)}</text>
          )}
        </g>
      ))}
      <text x={Math.min(X(tsDay(last.d)), W - R - 2)} y={Y(last.v) - 10} textAnchor={pts.length > 1 ? 'end' : 'middle'} className="trk-lastv">{fmtVal(last.v, metric.dec)}</text>
    </svg>
  );
}

// campo numerico che salva quando si esce dal campo; tiene il testo suo, quindi salvare un campo non ricrea gli altri
function NumField({ value, onCommit, ...rest }) {
  const [t, setT] = useState(numText(value));
  useEffect(() => { setT(numText(value)); }, [value]);
  return (
    <input
      className="inp"
      inputMode="decimal"
      autoComplete="off"
      {...rest}
      value={t}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => { setT(numText(parseNum(t))); onCommit(t); }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
}

// ---------------- modulo: nuovo controllo / modifica ----------------
function CheckupDialog({ meas, row, onSave, onCustom, onClose }) {
  const [d, setD] = useState(row ? row.d : todayStamp());
  const [note, setNote] = useState(row ? row.n : '');
  const [vals, setVals] = useState(() => Object.fromEntries(Object.entries(row ? row.v : {}).map(([k, v]) => [k, numText(v)])));
  const [tab, setTab] = useState('body');
  const [more, setMore] = useState({});
  const [adding, setAdding] = useState(false);
  const [cust, setCust] = useState({ label: '', unit: '', better: '' });
  const [q, setQ] = useState(() => cleanQ(row ? row.q : {}));
  const setAns = (id, v) => setQ((cur) => { const n = { ...cur }; if (v === '' || v == null) delete n[id]; else n[id] = v; return n; });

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
  const total = GROUPS.reduce((s, g) => s + filled(g.id), 0);
  const nAns = answered(q);
  const ok = (total > 0 || note.trim() || nAns > 0) && !Object.keys(err).length && /^\d{4}-\d{2}-\d{2}$/.test(d);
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
    if (id) setTimeout(() => { const el = document.querySelector(`[data-v="${id}"]`); if (el) el.focus(); }, 30);
  };
  const items = list(tab);
  const quick = items.filter((m) => m.quick || m.custom || String(vals[m.id] || '').trim());
  const rest = items.filter((m) => !quick.includes(m));
  const shown = more[tab] ? items : quick;
  return (
    <Modal
      title={row ? 'Modifica controllo' : 'Nuovo controllo'}
      onClose={onClose}
      wide
      foot={<><button type="button" className="btn" onClick={onClose}>Annulla</button><button type="button" className="btn primary" disabled={!ok} onClick={submit} data-trk-save>Salva controllo</button></>}
    >
      <form onSubmit={submit} className="mform" data-trk-form>
        <div className="mf-top">
          <label className="fld"><span>Data</span><input className="inp" type="date" value={d} max={todayStamp()} onChange={(e) => setD(e.target.value)} data-trk-date /></label>
          <div className="seg" role="tablist" aria-label="Che cosa registri">
            {GROUPS.map((g) => (
              <button type="button" key={g.id} role="tab" aria-selected={tab === g.id} className={cx('seg-b', tab === g.id && 'on')} onClick={() => setTab(g.id)} data-trk-tab={g.id}>
                {g.label}{filled(g.id) ? <b className="seg-n">{filled(g.id)}</b> : null}
              </button>
            ))}
            <button type="button" role="tab" aria-selected={tab === 'talk'} className={cx('seg-b', tab === 'talk' && 'on')} onClick={() => setTab('talk')} data-trk-tab="talk">
              Colloquio{nAns ? <b className="seg-n">{nAns}</b> : null}
            </button>
          </div>
        </div>
        {tab === 'talk' ? (
          <div className="talk" data-trk-talk>
            <p className="hint">Le domande del colloquio di controllo: rispondi solo a quelle che hai fatto. Le risposte restano nella cartella del paziente.</p>
            {CHECKUP.map((sec) => (
              <fieldset key={sec.id} className="talk-s">
                <legend>{sec.title}</legend>
                {sec.q.map((x) => (
                  <div className="talk-q" key={x.id}>
                    <span>{x.l}</span>
                    {x.t === 'text' && <textarea className="inp" rows={1} value={q[x.id] || ''} onChange={(e) => setAns(x.id, e.target.value)} data-q={x.id} />}
                    {x.t === 'num' && <input className="inp" inputMode="decimal" maxLength={6} value={q[x.id] || ''} onChange={(e) => setAns(x.id, e.target.value)} data-q={x.id} />}
                    {x.t === 'scale' && (
                      <div className="pills sc">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                          <button type="button" key={n} role="checkbox" aria-checked={q[x.id] === String(n)} className={cx('pill', q[x.id] === String(n) && 'on')} onClick={() => setAns(x.id, q[x.id] === String(n) ? '' : String(n))} data-q={x.id} data-qv={n}>{n}</button>
                        ))}
                      </div>
                    )}
                    {x.t === 'yn' && (
                      <div className="pills">
                        {YN.map(([k, l]) => (
                          <button type="button" key={k} role="checkbox" aria-checked={q[x.id] === k} className={cx('pill', q[x.id] === k && 'on')} onClick={() => setAns(x.id, q[x.id] === k ? '' : k)} data-q={x.id} data-qv={k}>{l}</button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </fieldset>
            ))}
          </div>
        ) : (<>
        <p className="hint">Compila solo ciò che hai misurato oggi. Se registri più cose nello stesso giorno finiscono nello stesso controllo.</p>
        <div className="mf-grid">
          {shown.map((m) => (
            <label className={cx('fld mf-f', err[m.id] && 'bad')} key={m.id}>
              <span>{m.label} <small>{m.unit}</small></span>
              <input className="inp" inputMode="decimal" autoComplete="off" value={vals[m.id] == null ? '' : vals[m.id]} onChange={(e) => setVals({ ...vals, [m.id]: e.target.value })} data-v={m.id} aria-invalid={!!err[m.id]} />
              {err[m.id] ? <small className="mf-err">{err[m.id]}</small> : m.hint ? <small className="mf-hint">{m.hint}</small> : null}
            </label>
          ))}
        </div>
        <div className="mf-more">
          {rest.length > 0 && <button type="button" className="link small" onClick={() => setMore({ ...more, [tab]: !more[tab] })}>{more[tab] ? 'Mostra meno voci' : `Altre voci (${rest.length})`}</button>}
          {!adding && <button type="button" className="link small" onClick={() => setAdding(true)} data-trk-custom>Aggiungi una voce che non c’è</button>}
        </div>
        {adding && (
          <div className="mf-own" data-trk-own>
            <label className="fld"><span>Nome</span><input className="inp" value={cust.label} onChange={(e) => setCust({ ...cust, label: e.target.value })} placeholder={tab === 'lab' ? 'es. Omocisteina' : tab === 'test' ? 'es. Squat con carico (5 RM)' : 'es. Polpaccio'} data-own-label /></label>
            <label className="fld"><span>Unità</span><input className="inp" value={cust.unit} onChange={(e) => setCust({ ...cust, unit: e.target.value })} placeholder="es. cm" data-own-unit /></label>
            {tab === 'test' && (
              <label className="fld"><span>Meglio</span>
                <select className="sel" value={cust.better} onChange={(e) => setCust({ ...cust, better: e.target.value })}>
                  <option value="">Non so / dipende</option><option value="up">Un valore più alto</option><option value="down">Un valore più basso</option>
                </select>
              </label>
            )}
            <button type="button" className="btn sm primary" onClick={addOwn} disabled={!cust.label.trim()} data-own-add>Aggiungi</button>
            <button type="button" className="btn sm" onClick={() => setAdding(false)}>Annulla</button>
          </div>
        )}
        </>)}
        <label className="fld"><span>Nota <small>(facoltativa, solo per te)</small></span><textarea className="inp" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="es. a digiuno, dopo le vacanze, referto del laboratorio X" data-trk-note /></label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

// ---------------- tessera di una voce (riepilogo + selezione del grafico) ----------------
function Tile({ m, series, sel, onClick }) {
  const c = changeOf(series);
  const tone = toneOf(m, c && c.dFirst);
  return (
    <button type="button" className={cx('trk-tile', sel && 'on')} onClick={onClick} aria-pressed={sel} data-tile={m.id}>
      <span className="t-l">{m.label}</span>
      <span className="t-v">{fmtVal(c.last.v, m.dec)}{m.unit ? <small>{m.unit}</small> : null}</span>
      <span className={cx('t-d', tone)}>{c.dFirst != null ? `${fmtDelta(c.dFirst, m.dec)} dal primo` : fmtDay(c.last.d)}</span>
    </button>
  );
}

export function Andamento({ p, prac, onSave, onReport }) {
  const [m, setM] = useState(() => normMeas(p.meas));
  const [dlg, setDlg] = useState(null); // {row?}
  const [ask, setAsk] = useState(null);
  const [sel, setSel] = useState('');
  const height = useMemo(() => {
    const h = parseNum(p.anam && p.anam.height);
    return h && h > 80 && h < 250 ? h : null;
  }, [p.anam]);
  const sex = p.anam && (p.anam.sex === 'M' || p.anam.sex === 'F') ? p.anam.sex : '';
  const born = (p.anam && p.anam.born) || '';
  const ctx = useMemo(() => ({ height, sex, born }), [height, sex, born]);
  const keys = useMemo(() => keysWithData(m, ctx), [m, ctx]);
  const cur = sel && keys.includes(sel) ? sel : keys.includes('peso') ? 'peso' : keys[0] || '';
  useEffect(() => { setM(normMeas(p.meas)); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (next) => {
    setM(next);
    onSave(next);
  };
  const save = ({ id, d, v, n, q }) => {
    const next = upsertRow(m, { id, d, v, n, q });
    const first = Object.keys(v).find((k) => v[k] != null);
    commit(next);
    if (first) setSel(first);
    setDlg(null);
    toast('Controllo salvato');
  };
  const del = (r) => setAsk({
    title: 'Eliminare questo controllo?',
    body: `Il controllo del ${fmtDay(r.d)} sparisce da questa cartella. Non si può annullare.`,
    yes: 'Elimina', danger: true,
    onYes: () => { commit(removeRow(m, r.id)); toast('Controllo eliminato'); },
  });
  const custom = (def) => {
    const r = addCustom(m, def);
    setM(r.meas);
    onSave(r.meas);
    return r.id;
  };
  const metric = cur ? metricOf(m, cur) : null;
  const series = cur ? seriesOf(m, cur, ctx) : [];
  const ch = changeOf(series);
  const goal = cur && m.goals[cur] != null ? m.goals[cur] : null;
  const band = cur && m.refs[cur] ? m.refs[cur] : null;
  const isLab = metric && metric.g === 'lab';
  const rowsDesc = [...m.rows].reverse();
  const rev = [...series].reverse();
  const nameOf = (k) => metricOf(m, k);

  return (
    <div className="trk" data-trk>
      <p className="hint an-priv">
        <Ic n="shield" s={13} /> Sono dati sanitari: restano solo su questo dispositivo, nella cartella del paziente e nei file che salvi tu. Non entrano nella libreria,
        non vanno nello spazio del programma e non compaiono mai nei PDF.
      </p>

      <div className="trk-bar">
        <button type="button" className="btn primary" onClick={() => setDlg({})} data-trk-new><Ic n="plus" s={14} /> Nuovo controllo</button>
        {m.rows.length > 0 && <a href="#trk-ch" className="link small" onClick={(e) => { e.preventDefault(); const el = document.getElementById('trk-ch'); if (el) el.scrollIntoView({ behavior: 'smooth' }); }} data-trk-to-charts>Grafici per il paziente</a>}
        <span className="hint trk-sub">{m.rows.length ? `${m.rows.length} ${m.rows.length === 1 ? 'controllo' : 'controlli'} · ultimo il ${fmtDay(m.rows[m.rows.length - 1].d)}` : 'Nessun controllo ancora'}</span>
      </div>

      {!m.rows.length && (
        <div className="card trk-empty" data-trk-empty>
          <h2><Ic n="trend" s={17} /> Come cambia il paziente nel tempo</h2>
          <p className="para">Registra peso e circonferenze, gli esami del sangue e i test fisici a ogni controllo: il programma disegna l’andamento e la variazione dal primo valore. Il primo controllo è il punto di partenza.</p>
          <button type="button" className="btn primary" onClick={() => setDlg({})}><Ic n="plus" s={14} /> Aggiungi il primo controllo</button>
        </div>
      )}

      {m.rows.length > 0 && !height && keys.includes('peso') && (
        <p className="hint" data-trk-noheight><Ic n="info" s={13} /> Con l’altezza nell’anamnesi compaiono anche BMI e rapporto vita/altezza.</p>
      )}

      {keys.length > 0 && (
        <div className="trk-groups">
          {GROUPS.map((g) => {
            const gk = keys.filter((k) => (metricOf(m, k) || {}).g === g.id);
            if (!gk.length) return null;
            return (
              <section key={g.id} className="trk-g" data-trk-group={g.id}>
                <h3>{g.label}</h3>
                <div className="trk-tiles">
                  {gk.map((k) => <Tile key={k} m={nameOf(k)} series={seriesOf(m, k, ctx)} sel={k === cur} onClick={() => setSel(k)} />)}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {metric && series.length > 0 && (
        <section className="card trk-chart" data-trk-chart={cur}>
          <div className="tc-h">
            <h2>{metric.label} <small>{metric.unit}</small></h2>
            {ch && (
              <p className="tc-sum">
                {ch.dFirst != null ? (
                  <>
                    <b className={toneOf(metric, ch.dFirst)}>{fmtDelta(ch.dFirst, metric.dec)}{unitOf(metric)}{metric.id === 'peso' && ch.pFirst != null ? ` (${fmtDelta(ch.pFirst, 1)}%)` : ''}</b> dal primo controllo
                    {ch.dPrev != null && ch.n > 2 && <> · <b className={toneOf(metric, ch.dPrev)}>{fmtDelta(ch.dPrev, metric.dec)}{unitOf(metric)}</b> dall’ultimo</>}
                  </>
                ) : <>Un solo valore: dal prossimo controllo compare l’andamento.</>}
              </p>
            )}
          </div>
          <LineChart pts={series} metric={metric} goal={goal} band={band} />
          {isLab && band && outOfRef(band, ch.last.v) && <p className="tc-flag" data-out-of-ref><Ic n="alert" s={13} /> L’ultimo valore ({withUnit(metric, ch.last.v)}) è fuori dall’intervallo che hai indicato.</p>}
          {metric.derived && <p className="hint">Valore calcolato dagli altri {metric.id === 'magra' ? 'dati (peso e massa grassa)' : metric.id === 'bmi' || metric.id === 'whtr' ? 'dati e dall’altezza dell’anamnesi' : 'dati'}: non si inserisce a mano.</p>}
          {metric.hint && !metric.derived && <p className="hint">{metric.hint}</p>}
          {!metric.derived && (
            <div className="tc-set">
              {isLab ? (
                <div className="tc-range" data-ref-set>
                  <span>Intervallo del laboratorio</span>
                  <NumField key={cur + 'a'} value={band ? band[0] : null} aria-label="Minimo" placeholder="min" data-ref-min
                    onCommit={(t) => commit(setRef(m, cur, t, band && band[1] != null ? band[1] : ''))} />
                  <span>–</span>
                  <NumField key={cur + 'b'} value={band ? band[1] : null} aria-label="Massimo" placeholder="max" data-ref-max
                    onCommit={(t) => commit(setRef(m, cur, band && band[0] != null ? band[0] : '', t))} />
                  <small>{metric.unit}</small>
                </div>
              ) : (
                <div className="tc-range" data-goal-set>
                  <span>Obiettivo</span>
                  <NumField key={cur + 'g'} value={goal} aria-label="Obiettivo" placeholder="facoltativo" data-goal-in
                    onCommit={(t) => commit(setGoal(m, cur, t))} />
                  <small>{metric.unit}</small>
                </div>
              )}
            </div>
          )}
          <table className="trk-tab" data-trk-tab-vals>
            <thead><tr><th>Data</th><th>Valore</th><th>Variazione</th></tr></thead>
            <tbody>
              {rev.slice(0, 12).map((s, i) => {
                const before = rev[i + 1];
                const dl = before ? s.v - before.v : null;
                return (
                  <tr key={s.id + i}>
                    <td>{fmtDay(s.d)}</td>
                    <td><b>{withUnit(metric, s.v)}</b></td>
                    <td className={toneOf(metric, dl)}>{dl != null ? fmtDelta(dl, metric.dec) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {m.rows.length > 0 && <Grafici m={m} ctx={ctx} p={p} prac={prac} onReport={onReport} />}

      {rowsDesc.length > 0 && (
        <section className="card trk-hist" data-trk-hist>
          <h2><Ic n="clock" s={16} /> Tutti i controlli <small>{rowsDesc.length}</small></h2>
          <ul>
            {rowsDesc.map((r) => (
              <li key={r.id} data-trk-row={r.d}>
                <div className="th-main">
                  <b>{fmtDay(r.d)}</b>
                  <div className="th-vals">
                    {Object.entries(r.v).map(([k, v]) => {
                      const mm = nameOf(k);
                      return mm ? <span className="th-v" key={k}>{mm.label} <b>{fmtVal(v, mm.dec)}</b>{mm.unit ? <small> {mm.unit}</small> : null}</span> : null;
                    })}
                  </div>
                  {r.n && <p className="th-note">{r.n}</p>}
                </div>
                <div className="th-act">
                  <button type="button" className="btn sm" onClick={() => setDlg({ row: r })} data-trk-edit><Ic n="edit" s={13} /> Modifica</button>
                  <button type="button" className="iconbtn" onClick={() => del(r)} aria-label={`Elimina il controllo del ${fmtDay(r.d)}`} data-trk-del><Ic n="trash" s={15} /></button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {m.rows.length > 0 && keys.includes('peso') && <FuelCard meas={m} anamDays={Number(p.anam && p.anam.days) || 0} onChange={commit} />}

      {dlg && <CheckupDialog meas={m} row={dlg.row} onSave={save} onCustom={custom} onClose={() => setDlg(null)} />}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}
