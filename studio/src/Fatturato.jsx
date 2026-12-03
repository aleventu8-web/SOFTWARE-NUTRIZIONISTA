// Pagina «Fatturato»: incassi di ogni mese per anno (come un foglio di confronto), grafico mese per mese, conto stimato di tasse e
// contributi (regime forfettario e cassa di previdenza), guadagni extra non tassati, spese extra, netto dell'anno e al mese.
// DATI PERSONALI: chiave studio.fatt.v1, solo sul dispositivo e nelle copie protette da password; mai nello spazio del programma.
import React, { useState, useEffect, useMemo } from 'react';
import { Ic, Switch, cx } from './ui.jsx';
import {
  MONTHS,
  MONTHS3,
  SOGLIA_FORF,
  SOGLIA_SPORT,
  SOGLIA_SPORT_INPS,
  DEFAULT_TAX,
  REGIMES,
  taxMissing,
  EXTRA_KINDS,
  SPESA_KINDS,
  calcYear,
  projectYear,
  yearsOf,
  yearOf,
  setMonth,
  addItem,
  setItem,
  dropItem,
  addYear,
  dropYear,
  setTax,
  parseEuro,
  fmtEur,
  fmtIn,
  fmtPct,
  speseByKind,
} from './fatturato.js';
import { LineChart, BarList, Meter, Stat, SERIES } from './minicharts.jsx';

const eur2 = (n) => fmtEur(n, 2);
const axisEur = (n) => fmtEur(n);

// campo per un importo: mostra «2.857» e quando lo modifichi accetta «2857,50», «€ 1.200»…; Invio passa alla riga sotto
function EuroIn({ value, onCommit, label, dk, className, placeholder = '' }) {
  const [v, setV] = useState(fmtIn(value));
  const [f, setF] = useState(false);
  useEffect(() => {
    if (!f) setV(fmtIn(value));
  }, [value, f]);
  const commit = () => {
    const t = v.trim();
    const n = t === '' ? null : parseEuro(t);
    if (t !== '' && n == null) {
      setV(fmtIn(value));
      return;
    } // non è un importo: torna com'era
    if (n !== (value == null ? null : value)) onCommit(n);
  };
  return (
    <input
      className={cx('inp eur', className)}
      value={v}
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      data-eur={dk}
      onFocus={(e) => {
        setF(true);
        e.target.select();
      }}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        setF(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setV(fmtIn(value));
          setTimeout(() => e.target.blur(), 0);
        } else if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const cell = e.target.closest('[data-cell]');
          if (!cell) {
            if (e.key === 'Enter') e.target.blur();
            return;
          }
          e.preventDefault();
          const [y, m] = cell.getAttribute('data-cell').split(':');
          const next = document.querySelector(`[data-cell="${y}:${+m + (e.key === 'ArrowUp' ? -1 : 1)}"] input`);
          if (next) next.focus();
          else e.target.blur();
        }
      }}
    />
  );
}

// campo di testo delle impostazioni: si salva quando esci dal campo (o con Invio)
// riassunto delle impostazioni fiscali sulla barra del riquadro: solo i valori scritti, niente trattini per quelli vuoti
function taxSummary(t, missing) {
  const p = (v) => fmtPct(v / 100);
  const parts = [];
  if (t.regime === 'ord') parts.push('Ordinario · IRPEF a scaglioni' + (t.addiz ? ` + addizionali ${p(t.addiz)}` : ''));
  else {
    parts.push('Forfettario' + (t.coeff != null ? ` ${p(t.coeff)}` : ''));
    if (t.rate != null) parts.push(`imposta ${t.rate}%` + (t.start ? ` (dal ${+t.start + 5}: 15%)` : ''));
  }
  const cassa = [t.sogg != null ? p(t.sogg) : '', t.integr != null ? p(t.integr) : ''].filter(Boolean).join(' + ');
  if (t.cassa || cassa) parts.push([t.cassa || 'cassa', cassa].filter(Boolean).join(' '));
  if (missing.length) parts.push('da completare');
  return parts.join(' · ');
}

function Field({ value, onCommit, dk, ...rest }) {
  const txt = value == null ? '' : String(value);
  const [v, setV] = useState(txt);
  const [f, setF] = useState(false);
  useEffect(() => {
    if (!f) setV(txt);
  }, [txt, f]);
  return (
    <input
      className="inp"
      value={v}
      data-tax={dk}
      {...rest}
      onFocus={() => setF(true)}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        setF(false);
        if (v !== txt) onCommit(v.trim());
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

// elenco di guadagni extra o spese extra di un anno
function Items({ list, kinds, onAdd, onSet, onDrop, kind, total, empty }) {
  return (
    <div className="it-list" data-items={kind}>
      {list.length > 0 && (
        <div className="tbl-wrap">
          <table className="tbl it-tbl">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrizione</th>
                <th>Tipo</th>
                <th className="num">Importo</th>
                <th aria-label="Azioni" />
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id} data-item={x.id}>
                  <td>
                    <input
                      className="inp sm"
                      type="date"
                      value={x.d}
                      onChange={(e) => onSet(x.id, { d: e.target.value })}
                      aria-label="Data"
                    />
                  </td>
                  <td>
                    <input
                      className="inp sm"
                      defaultValue={x.t}
                      onBlur={(e) => e.target.value !== x.t && onSet(x.id, { t: e.target.value })}
                      placeholder="es. descrizione"
                      aria-label="Descrizione"
                      data-item-t
                    />
                  </td>
                  <td>
                    <select
                      className="sel sm"
                      value={x.k}
                      onChange={(e) => onSet(x.id, { k: e.target.value })}
                      aria-label="Tipo"
                    >
                      {kinds.map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num">
                    <EuroIn
                      value={x.v}
                      onCommit={(n) => onSet(x.id, { v: n == null ? 0 : n })}
                      label="Importo"
                      dk={kind + '-v'}
                    />
                  </td>
                  <td>
                    <button type="button" className="iconbtn" onClick={() => onDrop(x.id)} aria-label="Togli">
                      <Ic n="trash" s={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Totale</td>
                <td className="num">
                  <b>{eur2(total)}</b>
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {!list.length && <p className="empty">{empty}</p>}
      <button type="button" className="btn sm" onClick={onAdd} data-add-item={kind}>
        <Ic n="plus" s={13} /> Aggiungi
      </button>
    </div>
  );
}

export function Fatturato({ fatt, onChange, onAsk }) {
  const now = new Date();
  const cy = String(now.getFullYear());
  const cm = now.getMonth();
  const years = useMemo(() => yearsOf(fatt, [cy]), [fatt, cy]);
  const [sel, setSel] = useState(cy);
  const [showTax, setShowTax] = useState(false);
  useEffect(() => {
    if (!years.includes(sel)) setSel(cy);
  }, [years, sel, cy]);
  const res = useMemo(
    () => Object.fromEntries(years.map((y) => [y, calcYear(yearOf(fatt, y), fatt.tax, +y)])),
    [fatt, years],
  );
  const r = res[sel] || calcYear(yearOf(fatt, sel), fatt.tax, +sel);
  const yr = yearOf(fatt, sel);
  const proj = sel === cy ? projectYear(yr, cm) : null;
  const projRes =
    proj != null ? calcYear({ ...yr, m: [proj / 12, ...Array(11).fill(proj / 12)] }, fatt.tax, +sel) : null;
  // nel grafico gli anni con almeno un mese scritto (al più gli ultimi 4), con i colori in ordine fisso
  const chartYears = years.filter((y) => yearOf(fatt, y).m.some((v) => v != null)).slice(-4);
  const series = chartYears.map((y, i) => ({ key: y, label: y, color: SERIES[i], values: yearOf(fatt, y).m }));
  const taxCols = years.filter((y) => res[y].F > 0 || res[y].E > 0 || res[y].S > 0 || y === sel);
  const t = fatt.tax;
  const ord = t.regime === 'ord';
  const missing = taxMissing(t);
  const pct = (v) => (v == null ? '—' : fmtPct(v / 100));
  const upd = (f) => onChange(f);
  const addPrevYear = () => upd(addYear(fatt, String(+years[0] - 1)));
  const addNextYear = () => upd(addYear(fatt, String(+years[years.length - 1] + 1)));
  const askDropYear = (y) => {
    const has = res[y].F > 0 || res[y].E > 0 || res[y].S > 0;
    const go = () => upd(dropYear(fatt, y));
    if (!has || !onAsk) {
      go();
      return;
    }
    onAsk({
      title: `Togliere il ${y}?`,
      danger: true,
      yes: 'Togli l’anno',
      body: `Si cancellano gli incassi, gli extra e le spese del ${y}. Se ti servono, salva prima una copia dei dati.`,
      onYes: go,
    });
  };
  const sportOver = r.sport > SOGLIA_SPORT_INPS;
  const kinds = speseByKind(yr);

  return (
    <main className="page fatt" data-page="fatt">
      <header className="ph">
        <div>
          <h1>Fatturato</h1>
          <p>
            Incassi del mese, tasse e contributi stimati e quanto ti resta. Solo sul tuo dispositivo e nelle copie
            protette da password.
          </p>
        </div>
        <div className="yr-tabs" role="tablist" aria-label="Anno">
          {years.map((y) => (
            <button
              key={y}
              type="button"
              role="tab"
              aria-selected={y === sel}
              className={cx('chipb', y === sel && 'on')}
              onClick={() => setSel(y)}
              data-year={y}
            >
              {y}
            </button>
          ))}
          <button
            type="button"
            className="chipb"
            onClick={addPrevYear}
            title="Aggiungi l’anno precedente"
            data-add-year
          >
            <Ic n="plus" s={13} /> {+years[0] - 1}
          </button>
        </div>
      </header>

      <div className="kpis">
        <Stat
          dk="F"
          strong
          label={`Fatturato ${sel}`}
          value={fmtEur(r.F)}
          sub={
            proj != null
              ? `se continui così ~${fmtEur(proj)} a fine anno`
              : r.months
                ? `${r.months} ${r.months === 1 ? 'mese scritto' : 'mesi scritti'}`
                : 'nessun mese scritto'
          }
        />
        <Stat
          dk="T"
          label="Tasse e contributi"
          value={fmtEur(r.T)}
          sub={r.F > 0 ? `metti da parte il ${fmtPct(r.setAside)} di ogni incasso` : '—'}
        />
        <Stat dk="N" label="Netto dell’anno" value={fmtEur(r.N)} sub="incassi + extra − tasse − spese" />
        <Stat
          dk="M"
          label="Netto al mese"
          value={fmtEur(r.perMonth)}
          sub={projRes ? `a fine anno ~${fmtEur(projRes.perMonth)}` : 'netto dell’anno ÷ 12'}
        />
      </div>
      <div className="meters">
        {!ord && (
          <Meter
            label="Soglia del regime forfettario"
            value={proj != null ? Math.max(r.F, proj) : r.F}
            max={SOGLIA_FORF}
            fmt={(n) => fmtEur(n)}
            note={proj != null ? 'con la proiezione a fine anno' : 'oltre 100.000 € si esce subito dal forfettario'}
          />
        )}
        {r.sport > 0 && (
          <Meter
            label="Compensi sportivi esenti"
            value={r.sport}
            max={SOGLIA_SPORT}
            fmt={(n) => fmtEur(n)}
            warnAt={0.9}
            note={
              sportOver
                ? `sopra ${fmtEur(SOGLIA_SPORT_INPS)} sono dovuti i contributi INPS (non calcolati qui)`
                : `esenti da IRPEF fino a ${fmtEur(SOGLIA_SPORT)} l’anno`
            }
          />
        )}
      </div>

      <section className="card" data-fatt="table">
        <div className="card-h">
          <h2>
            <Ic n="euro" s={16} /> Confronto fatturato
          </h2>
          <button type="button" className="btn sm" onClick={addNextYear} data-add-next>
            <Ic n="plus" s={13} /> Anno {+years[years.length - 1] + 1}
          </button>
        </div>
        <p className="hint">
          Scrivi l’incasso di ogni mese (anche «2.857» o «2857,50»): Invio passa al mese dopo. Il mese in corso è in
          grassetto.
        </p>
        <div className="tbl-wrap">
          <table className="tbl ft-tbl">
            <thead>
              <tr>
                <th>Mese</th>
                {years.map((y) => (
                  <th key={y} className={cx('num', y === sel && 'sel')}>
                    <span className="yh">
                      <button type="button" className="link" onClick={() => setSel(y)}>
                        Fatturato {y}
                      </button>
                      {years.length > 1 && (
                        <button
                          type="button"
                          className="iconbtn xs"
                          onClick={() => askDropYear(y)}
                          aria-label={`Togli il ${y}`}
                          title={`Togli il ${y}`}
                        >
                          <Ic n="x" s={12} />
                        </button>
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MONTHS.map((m, i) => (
                <tr key={m} className={cx(i === cm && 'cur')}>
                  <td>{m}</td>
                  {years.map((y) => (
                    <td
                      key={y}
                      className={cx('num', y === sel && 'sel', y === cy && i === cm && 'now')}
                      data-cell={`${y}:${i}`}
                    >
                      <EuroIn
                        value={yearOf(fatt, y).m[i]}
                        onCommit={(n) => upd(setMonth(fatt, y, i, n))}
                        label={`${m} ${y}`}
                        dk={`m-${y}-${i}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="extra">
                <td>
                  Extra <small>(non tassati)</small>
                </td>
                {years.map((y) => (
                  <td key={y} className={cx('num', y === sel && 'sel')}>
                    {res[y].E ? fmtEur(res[y].E) : <span className="muted">—</span>}
                  </td>
                ))}
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td>Totale</td>
                {years.map((y) => (
                  <td key={y} className={cx('num', y === sel && 'sel')} data-total={y}>
                    {fmtEur(res[y].total)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="card" data-fatt="chart">
        <h2>
          <Ic n="trend" s={16} /> Mese per mese {chartYears.length > 1 ? <small>{chartYears.join(' · ')}</small> : null}
        </h2>
        {series.some((s) => s.values.some((v) => v != null)) ? (
          <LineChart
            series={series}
            labels={MONTHS3.map((x) => x.charAt(0).toUpperCase() + x.slice(1))}
            fmt={(n) => fmtEur(n)}
            fmtAxis={axisEur}
            title={`Fatturato mese per mese: ${chartYears.join(', ')}`}
          />
        ) : (
          <p className="empty">Scrivi gli incassi nella tabella qui sopra: il grafico si disegna da solo.</p>
        )}
      </section>

      <section className="card" data-fatt="tax">
        <h2>
          <Ic n="clipboard" s={16} /> Tasse e contributi <small>stima</small>
        </h2>
        <div className="tbl-wrap">
          <table className="tbl tx-tbl">
            <thead>
              <tr>
                <th>Voce</th>
                {taxCols.map((y) => (
                  <th key={y} className={cx('num', y === sel && 'sel')}>
                    {y}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="b">
                <td>Fatturato (senza extra)</td>
                {taxCols.map((y) => (
                  <td key={y} className="num">
                    {eur2(res[y].F)}
                  </td>
                ))}
              </tr>
              <tr className="grp">
                <td colSpan={taxCols.length + 1}>Cassa di previdenza{t.cassa ? ` (${t.cassa})` : ''}</td>
              </tr>
              <tr>
                <td>
                  Contributo integrativo {pct(t.integr)}
                  {t.incl4 ? ' (compreso negli incassi)' : ''}
                </td>
                {taxCols.map((y) => (
                  <td key={y} className="num">
                    {eur2(res[y].I)}
                    {res[y].integrAtMin ? <i className="tag">minimo</i> : null}
                  </td>
                ))}
              </tr>
              {t.incl4 && (
                <tr>
                  <td>Compensi senza il {pct(t.integr)}</td>
                  {taxCols.map((y) => (
                    <td key={y} className="num muted">
                      {eur2(res[y].C)}
                    </td>
                  ))}
                </tr>
              )}
              <tr>
                <td>{ord ? 'Reddito (compensi meno le spese)' : `Reddito forfettario (${pct(t.coeff)})`}</td>
                {taxCols.map((y) => (
                  <td key={y} className="num muted">
                    {eur2(res[y].RL)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>Contributo soggettivo {pct(t.sogg)} del reddito</td>
                {taxCols.map((y) => (
                  <td key={y} className="num">
                    {eur2(res[y].SO)}
                    {res[y].soggAtMin ? (
                      <i className="tag" title={`Il ${pct(t.sogg)} è sotto il minimo: si paga il minimo`}>
                        minimo
                      </i>
                    ) : null}
                  </td>
                ))}
              </tr>
              <tr>
                <td>Contributo di maternità</td>
                {taxCols.map((y) => (
                  <td key={y} className="num">
                    {eur2(res[y].MAT)}
                  </td>
                ))}
              </tr>
              <tr className="grp">
                <td colSpan={taxCols.length + 1}>{ord ? 'Regime ordinario (IRPEF)' : 'Regime forfettario'}</td>
              </tr>
              {t.deduct && (
                <tr>
                  <td>Contributi sottratti dal reddito</td>
                  {taxCols.map((y) => (
                    <td key={y} className="num muted">
                      −{eur2(res[y].DED)}
                    </td>
                  ))}
                </tr>
              )}
              <tr>
                <td>Reddito su cui paghi l’imposta</td>
                {taxCols.map((y) => (
                  <td key={y} className="num muted">
                    {eur2(res[y].IMP)}
                  </td>
                ))}
              </tr>
              {ord && (
                <tr>
                  <td>IRPEF lorda (23% · 33% · 43%)</td>
                  {taxCols.map((y) => (
                    <td key={y} className="num muted">
                      {eur2(res[y].LORDA)}
                    </td>
                  ))}
                </tr>
              )}
              {ord && t.detr ? (
                <tr>
                  <td>Detrazioni</td>
                  {taxCols.map((y) => (
                    <td key={y} className="num muted">
                      −{eur2(res[y].DETR)}
                    </td>
                  ))}
                </tr>
              ) : null}
              {ord && t.addiz ? (
                <tr>
                  <td>Addizionali regionale e comunale ({pct(t.addiz)})</td>
                  {taxCols.map((y) => (
                    <td key={y} className="num muted">
                      {eur2(res[y].ADD)}
                    </td>
                  ))}
                </tr>
              ) : null}
              <tr>
                <td>{ord ? 'Imposte sul reddito' : 'Imposta sostitutiva'}</td>
                {taxCols.map((y) => (
                  <td key={y} className="num">
                    {eur2(res[y].IS)} <i className="tag soft">{res[y].rate}%</i>
                  </td>
                ))}
              </tr>
              <tr className="b">
                <td>Totale tasse e contributi</td>
                {taxCols.map((y) => (
                  <td key={y} className="num" data-tax-total={y}>
                    {eur2(res[y].T)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>+ Guadagni extra (non tassati)</td>
                {taxCols.map((y) => (
                  <td key={y} className="num">
                    {eur2(res[y].E)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>− Spese extra</td>
                {taxCols.map((y) => (
                  <td key={y} className="num">
                    {eur2(res[y].S)}
                  </td>
                ))}
              </tr>
              <tr className="b big">
                <td>Netto dell’anno</td>
                {taxCols.map((y) => (
                  <td key={y} className="num" data-net={y}>
                    {eur2(res[y].N)}
                  </td>
                ))}
              </tr>
              <tr className="b">
                <td>Netto al mese («stipendio»)</td>
                {taxCols.map((y) => (
                  <td key={y} className="num" data-month={y}>
                    {eur2(res[y].perMonth)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        {missing.length > 0 && (
          <p className="hint warn" data-tax-missing>
            Per una stima completa scrivi nelle impostazioni fiscali qui sotto: {missing.join(', ')}. Finché mancano
            valgono 0.
          </p>
        )}
        <p className="hint">
          Stima per orientarti: usa le impostazioni qui sotto. Le date e gli importi dei versamenti (acconti e saldi) li
          calcola il tuo commercialista.
        </p>
      </section>

      <div className="fatt-items">
        <section className="card" data-fatt="extra">
          <h2>
            <Ic n="plus" s={16} /> Guadagni extra {sel} <small>non tassati</small>
          </h2>
          <Items
            kind="extra"
            list={yr.extra}
            kinds={EXTRA_KINDS}
            total={r.E}
            empty="Nessun guadagno extra."
            onAdd={() => upd(addItem(fatt, sel, 'extra', { k: 'altro' }))}
            onSet={(id, p) => upd(setItem(fatt, sel, 'extra', id, p))}
            onDrop={(id) => upd(dropItem(fatt, sel, 'extra', id))}
          />
          <p className="hint">
            Si sommano al netto senza tasse. Per i compensi sportivi dilettantistici l’esenzione IRPEF vale fino a{' '}
            {fmtEur(SOGLIA_SPORT)} l’anno; sopra {fmtEur(SOGLIA_SPORT_INPS)} sono dovuti i contributi INPS.
          </p>
        </section>
        <section className="card" data-fatt="spese">
          <h2>
            <Ic n="trash" s={16} /> Spese extra {sel}
          </h2>
          <Items
            kind="spese"
            list={yr.spese}
            kinds={SPESA_KINDS}
            total={r.S}
            empty="Nessuna spesa."
            onAdd={() => upd(addItem(fatt, sel, 'spese', { k: 'altro' }))}
            onSet={(id, p) => upd(setItem(fatt, sel, 'spese', id, p))}
            onDrop={(id) => upd(dropItem(fatt, sel, 'spese', id))}
          />
          {kinds.length > 1 && (
            <BarList
              rows={kinds.map((k) => ({ key: k.k, label: k.label, n: k.v }))}
              total={r.S}
              fmt={(n) => fmtEur(n)}
            />
          )}
          <p className="hint">
            {ord
              ? 'Tolgono dal netto e, nell’ordinario, anche dal reddito su cui paghi le imposte.'
              : 'Tolgono dal netto. Nel forfettario non riducono le tasse: le spese sono già considerate dal coefficiente.'}
          </p>
        </section>
      </div>

      <section className={cx('card set-card', showTax && 'open')} data-fatt="settings">
        <button
          type="button"
          className="set-h"
          onClick={() => setShowTax((o) => !o)}
          aria-expanded={showTax}
          data-tax-toggle
        >
          <h2>
            <Ic n="sliders" s={16} /> Impostazioni fiscali
          </h2>
          <span className="muted">{taxSummary(t, missing)}</span>
          <Ic n="chevron" s={16} />
        </button>
        {showTax && (
          <div className="set-b">
            <div className="grid3">
              <label className="fld">
                <span>Regime fiscale</span>
                <select
                  className="sel"
                  value={t.regime}
                  onChange={(e) => upd(setTax(fatt, { regime: e.target.value }))}
                  data-tax="regime"
                >
                  {REGIMES.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {ord ? (
              <>
                <div className="grid3">
                  <label className="fld">
                    <span>Addizionali regionale e comunale (%)</span>
                    <Field
                      inputMode="decimal"
                      value={t.addiz}
                      placeholder="es. 2,5"
                      onCommit={(x) => upd(setTax(fatt, { addiz: x }))}
                      dk="addiz"
                    />
                  </label>
                  <label className="fld">
                    <span>Detrazioni d’imposta (€ l’anno)</span>
                    <EuroIn
                      className="boxed"
                      value={t.detr}
                      onCommit={(n) => upd(setTax(fatt, { detr: n }))}
                      label="Detrazioni d’imposta"
                      dk="detr"
                    />
                  </label>
                </div>
                <p className="hint">
                  Nell’ordinario il reddito è dato dai compensi meno le spese che scrivi qui sopra; l’IRPEF si calcola
                  con gli scaglioni 2026 (23% fino a 28.000 €, 33% fino a 50.000 €, 43% oltre). Le detrazioni le trovi
                  nella dichiarazione dell’anno prima o te le dice il commercialista.
                </p>
              </>
            ) : (
              <>
                <div className="grid3">
                  <label className="fld">
                    <span>Coefficiente di redditività (%)</span>
                    <Field
                      inputMode="decimal"
                      value={t.coeff}
                      onCommit={(x) => upd(setTax(fatt, { coeff: x }))}
                      dk="coeff"
                    />
                  </label>
                  <label className="fld">
                    <span>Imposta sostitutiva</span>
                    <select
                      className="sel"
                      value={t.rate == null ? '' : t.rate}
                      onChange={(e) => upd(setTax(fatt, { rate: e.target.value }))}
                      data-tax="rate"
                    >
                      <option value="">Scegli…</option>
                      <option value={5}>5% (nuova attività, primi 5 anni)</option>
                      <option value={15}>15%</option>
                      {t.rate != null && t.rate !== 5 && t.rate !== 15 && <option value={t.rate}>{t.rate}%</option>}
                    </select>
                  </label>
                  <label className="fld">
                    <span>Anno di apertura della partita IVA</span>
                    <Field
                      inputMode="numeric"
                      maxLength={4}
                      value={t.start}
                      placeholder="es. 2024"
                      onCommit={(x) => upd(setTax(fatt, { start: x }))}
                      dk="start"
                    />
                  </label>
                </div>
                <p className="hint">
                  Il coefficiente dipende dalla tua attività (codice ATECO): per esempio 78% per le professioni
                  sanitarie e tecniche. Con il 5% e l’anno di apertura scritto, dal sesto anno il conto passa da solo al
                  15%.
                </p>
              </>
            )}
            <div className="grid3">
              <label className="fld">
                <span>Cassa di previdenza</span>
                <Field
                  value={t.cassa}
                  placeholder="es. ENPAB, INPS gestione separata"
                  onCommit={(x) => upd(setTax(fatt, { cassa: x }))}
                  dk="cassa"
                />
              </label>
              <label className="fld">
                <span>Contributo soggettivo (% del reddito)</span>
                <Field inputMode="decimal" value={t.sogg} onCommit={(x) => upd(setTax(fatt, { sogg: x }))} dk="sogg" />
              </label>
              <label className="fld">
                <span>Soggettivo minimo (€ l’anno)</span>
                <EuroIn
                  className="boxed"
                  value={t.soggMin}
                  onCommit={(n) => upd(setTax(fatt, { soggMin: n }))}
                  label="Soggettivo minimo"
                  dk="soggMin"
                />
              </label>
              <label className="fld">
                <span>Contributo integrativo (%)</span>
                <Field
                  inputMode="decimal"
                  value={t.integr}
                  onCommit={(x) => upd(setTax(fatt, { integr: x }))}
                  dk="integr"
                />
              </label>
              <label className="fld">
                <span>Integrativo minimo (€ l’anno)</span>
                <EuroIn
                  className="boxed"
                  value={t.integrMin}
                  onCommit={(n) => upd(setTax(fatt, { integrMin: n }))}
                  label="Integrativo minimo"
                  dk="integrMin"
                />
              </label>
              <label className="fld">
                <span>Contributo di maternità (€ l’anno)</span>
                <EuroIn
                  className="boxed"
                  value={t.mat}
                  onCommit={(n) => upd(setTax(fatt, { mat: n }))}
                  label="Contributo di maternità"
                  dk="mat"
                />
              </label>
            </div>
            <p className="hint">
              Scrivi i valori della tua cassa (li trovi sul suo sito o te li dà il commercialista). Per esempio ENPAB
              2026, biologi: soggettivo 15% con minimo 1.309 € (654,50 € in misura ridotta), integrativo 4% con minimo
              106 €, maternità 103,29 €. Lascia vuoti i minimi che non hai.
            </p>
            <div className="sw-row">
              <Switch
                on={t.incl4}
                onChange={(on) => upd(setTax(fatt, { incl4: on }))}
                label="Gli incassi comprendono il contributo integrativo"
                id="tax-incl4"
              />
              <label htmlFor="tax-incl4">
                Gli incassi che scrivi comprendono già il contributo integrativo addebitato in fattura
              </label>
            </div>
            <div className="sw-row">
              <Switch
                on={t.deduct}
                onChange={(on) => upd(setTax(fatt, { deduct: on }))}
                label="Sottrai i contributi dal reddito"
                id="tax-deduct"
              />
              <label htmlFor="tax-deduct">
                Sottrai soggettivo e maternità dal reddito su cui paghi l’imposta (i contributi obbligatori versati si
                deducono)
              </label>
            </div>
            <button type="button" className="btn sm" onClick={() => upd(setTax(fatt, DEFAULT_TAX))} data-tax-reset>
              Svuota le impostazioni
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
