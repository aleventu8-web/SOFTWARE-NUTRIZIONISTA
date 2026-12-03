// Pagina «Marketing»: da dove arrivano i pazienti, in quali studi li segui, quanti tornano, chi te li consiglia.
// In fondo la tabella per classificare in fretta i pazienti (studio, canale, chi l'ha consigliato, consenso alle promozioni).
// Le scelte si salvano nell'anamnesi del paziente senza segnarla come compilata. DATI PERSONALI: restano sul dispositivo.
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Ic, cx, toast } from './ui.jsx';
import {
  mktRow,
  mktStats,
  channelsOf,
  studiosOf,
  periodYears,
  promoContacts,
  needsMkt,
  ACTIVE_DAYS,
} from './marketing.js';
import { calcYear, yearOf, fmtEur, MONTHS3 } from './fatturato.js';
import { BarList, Columns, Stat } from './minicharts.jsx';
import { fmtDay, clean, normName, todayStamp } from './util.js';

const pct = (a, b) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');
const PAGE = 40;

function RefInput({ value, onCommit, label }) {
  const [v, setV] = useState(value || '');
  const [f, setF] = useState(false);
  useEffect(() => {
    if (!f) setV(value || '');
  }, [value, f]);
  return (
    <input
      className="inp sm"
      value={v}
      placeholder="—"
      aria-label={label}
      maxLength={80}
      data-mk-ref
      onFocus={() => setF(true)}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        setF(false);
        if (clean(v) !== clean(value)) onCommit(clean(v));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'Escape') {
          setV(value || '');
          setTimeout(() => e.target.blur(), 0);
        }
      }}
    />
  );
}

export function Marketing({ list, prac, fatt, custom, onSetMkt, onOpen, onOpenProfile }) {
  const rows = useMemo(() => list.map(mktRow), [list]);
  const channels = useMemo(() => channelsOf((custom && custom.sources) || [], rows), [custom, rows]);
  const studios = useMemo(() => studiosOf(prac, rows, (custom && custom.studios) || []), [prac, rows, custom]);
  const years = useMemo(() => periodYears(rows), [rows]);
  const [period, setPeriod] = useState('all');
  const [studio, setStudio] = useState('');
  const [only, setOnly] = useState('all'); // tabella: tutti | da classificare
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const tableRef = useRef(null);
  const S = useMemo(() => mktStats(rows, { period, studio }, channels), [rows, period, studio, channels]);
  const chLabel = (id) =>
    (channels.find((c) => c.id === id) || { label: id.startsWith('x:') ? id.slice(2) : id }).label;
  const periodText = period === 'all' ? 'da sempre' : period === '12m' ? 'negli ultimi 12 mesi' : `nel ${period}`;
  // spesa in pubblicità (Fatturato, categoria «Pubblicità e marketing») e costo per nuovo paziente, solo per un anno intero
  const adv = useMemo(() => {
    if (!/^\d{4}$/.test(period) || !fatt) return null;
    const spese = yearOf(fatt, period).spese.filter((x) => x.k === 'mkt');
    const tot = spese.reduce((s, x) => s + x.v, 0);
    return tot > 0 ? { tot, per: S.total > 0 ? tot / S.total : null } : null;
  }, [fatt, period, S.total]);
  const incassi = useMemo(
    () => (/^\d{4}$/.test(period) && fatt ? calcYear(yearOf(fatt, period), fatt.tax, +period).F : 0),
    [fatt, period],
  );

  const shownRows = useMemo(() => {
    const t = normName(q);
    return rows
      .filter((r) => (only === 'todo' ? needsMkt(r) : true))
      .filter((r) => !t || normName(r.full).includes(t))
      .sort((a, b) => (b.first || '').localeCompare(a.first || '') || a.full.localeCompare(b.full, 'it'));
  }, [rows, only, q]);
  useEffect(() => setLimit(PAGE), [only, q]);
  const setSrc = (r, id) => {
    if (!id) onSetMkt(r.id, { source: [], sourceX: [] });
    else if (id.startsWith('x:')) onSetMkt(r.id, { source: [], sourceX: [id.slice(2)] });
    else onSetMkt(r.id, { source: [id], sourceX: [] });
  };
  const copyPhones = async () => {
    const lines = promoContacts(rows, studio === '-' ? '' : studio);
    if (!lines.length) {
      toast('Nessun paziente con consenso e telefono', { tone: 'bad' });
      return;
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast(`Copiati ${lines.length} ${lines.length === 1 ? 'contatto' : 'contatti'}`);
    } catch (e) {
      toast('Non riesco a copiare: il browser non lo permette', { tone: 'bad' });
    }
  };
  const cross = useMemo(() => {
    const st = Object.keys(S.cross);
    const used = new Set();
    st.forEach((s) => Object.keys(S.cross[s]).forEach((c) => used.add(c)));
    const cols = [...channels.map((c) => c.id).filter((id) => used.has(id)), ...(used.has('') ? [''] : [])];
    return {
      st: st.sort((a, b) => (a === 'Non indicato' ? 1 : b === 'Non indicato' ? -1 : a.localeCompare(b, 'it'))),
      cols,
    };
  }, [S.cross, channels]);
  const showCross = cross.st.length >= 2 && cross.cols.length >= 2;
  const goTodo = () => {
    setOnly('todo');
    setTimeout(() => tableRef.current && tableRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  return (
    <main className="page mkt" data-page="mkt">
      <header className="ph">
        <div>
          <h1>Marketing</h1>
          <p>
            Da dove arrivano i tuoi pazienti, in quali studi li segui e quanti tornano. I dati vengono dall’anamnesi e
            restano sul tuo dispositivo.
          </p>
        </div>
        <div className="ph-act">
          <button
            type="button"
            className="btn"
            onClick={copyPhones}
            title="Nome e telefono dei pazienti che hanno dato il consenso alle comunicazioni promozionali"
            data-copy-promo
          >
            <Ic n="copy" s={14} /> Copia i contatti con consenso
          </button>
        </div>
      </header>

      <div className="filters" role="group" aria-label="Filtri">
        <label className="flt">
          <span>Periodo</span>
          <select className="sel" value={period} onChange={(e) => setPeriod(e.target.value)} data-mk-period>
            <option value="all">Da sempre</option>
            <option value="12m">Ultimi 12 mesi</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="flt">
          <span>Studio</span>
          <select className="sel" value={studio} onChange={(e) => setStudio(e.target.value)} data-mk-studio>
            <option value="">Tutti gli studi</option>
            {studios.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
            <option value="-">Senza studio</option>
          </select>
        </label>
        <span className="hint">Periodo = prima visita del paziente.</span>
      </div>

      <div className="kpis">
        <Stat
          dk="total"
          label={period === 'all' ? 'Pazienti' : 'Nuovi pazienti'}
          value={S.total}
          sub={period === 'all' ? `${S.all} in totale` : periodText}
          strong
        />
        <Stat dk="active" label="Attivi" value={S.active} sub={`visti negli ultimi ${ACTIVE_DAYS} giorni`} />
        <Stat
          dk="returning"
          label="Tornati"
          value={pct(S.returning, S.total)}
          sub={`${S.returning} con almeno 2 visite`}
        />
        <Stat dk="promo" label="Consenso promozioni" value={S.promo} sub="possono ricevere offerte" />
        <button type="button" className="mc-stat as-btn" onClick={goTodo} data-stat="todo" disabled={!S.todo}>
          <span className="ms-l">Da classificare</span>
          <b className="ms-v">{S.todo}</b>
          <span className="ms-s">{S.todo ? 'senza studio o canale: sistemali' : 'tutti classificati'}</span>
        </button>
        {adv && (
          <Stat
            dk="adv"
            label="Pubblicità"
            value={fmtEur(adv.tot)}
            sub={adv.per != null ? `${fmtEur(adv.per)} per nuovo paziente` : 'nessun nuovo paziente'}
          />
        )}
      </div>

      <div className="mk-grid">
        <section className="card" data-mk="sources">
          <h2>
            <Ic n="target" s={16} /> Come ti hanno trovato
          </h2>
          <BarList
            rows={S.bySource.map((r) => ({ key: r.id || 'none', label: r.label, n: r.n, none: r.none }))}
            total={S.total}
            empty="Nessun paziente nel periodo."
          />
          {S.bySource.some((r) => !r.none) && <p className="hint">Un paziente con più canali conta in ciascuno.</p>}
        </section>
        {studio === '' ? (
          <section className="card" data-mk="studios">
            <h2>
              <Ic n="pin" s={16} /> Per studio
            </h2>
            <BarList
              rows={S.studioRows.map((r) => ({ key: r.name, label: r.name, n: r.n, none: r.none }))}
              total={S.studioRows.reduce((s, r) => s + r.n, 0)}
              onPick={(r) => setStudio(r.none ? '-' : r.label)}
              empty="Nessun paziente nel periodo."
            />
            {!(prac && prac.studios && prac.studios.length) && (
              <p className="hint">
                Scrivi i tuoi studi nel{' '}
                <button type="button" className="link" onClick={onOpenProfile}>
                  Profilo
                </button>
                : poi li scegli nell’anamnesi o nella tabella qui sotto.
              </p>
            )}
          </section>
        ) : (
          <section className="card" data-mk="studio-one">
            <h2>
              <Ic n="pin" s={16} /> {studio === '-' ? 'Senza studio' : studio}
            </h2>
            <p className="para">
              {S.total} {S.total === 1 ? 'paziente' : 'pazienti'} {periodText}, {S.active} attivi.
            </p>
            <button type="button" className="btn sm" onClick={() => setStudio('')}>
              Tutti gli studi
            </button>
          </section>
        )}
      </div>

      <section className="card" data-mk="months">
        <h2>
          <Ic n="bars" s={16} /> Nuovi pazienti per mese{' '}
          <small>{/^\d{4}$/.test(period) ? period : 'ultimi 12 mesi'}</small>
        </h2>
        <Columns
          data={S.perMonth.map((m) => ({
            key: m.ym,
            label: MONTHS3[+m.ym.slice(5, 7) - 1] + (/^\d{4}$/.test(period) ? '' : ' ' + m.ym.slice(2, 4)),
            n: m.n,
            tip: `${MONTHS3[+m.ym.slice(5, 7) - 1]} ${m.ym.slice(0, 4)}`,
          }))}
          title="Nuovi pazienti per mese"
        />
        <details className="tview">
          <summary>Vedi i numeri</summary>
          <table className="tbl sm">
            <tbody>
              {S.perMonth.map((m) => (
                <tr key={m.ym}>
                  <td>
                    {MONTHS3[+m.ym.slice(5, 7) - 1]} {m.ym.slice(0, 4)}
                  </td>
                  <td className="num">{m.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        {incassi > 0 && S.total > 0 && (
          <p className="hint">
            Nel {period}: {fmtEur(incassi)} di incassi, circa {fmtEur(incassi / S.total)} per nuovo paziente (stima
            grezza: comprende anche chi era già paziente).
          </p>
        )}
      </section>

      {(showCross || S.referrers.length > 0) && (
        <div className="mk-grid">
          {showCross && (
            <section className="card" data-mk="cross">
              <h2>
                <Ic n="grid" s={16} /> Canali per studio
              </h2>
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Studio</th>
                      {cross.cols.map((c) => (
                        <th key={c} className="num">
                          {c ? chLabel(c) : 'Non indicato'}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cross.st.map((s) => (
                      <tr key={s}>
                        <td>{s}</td>
                        {cross.cols.map((c) => (
                          <td key={c} className={cx('num', !(S.cross[s][c] > 0) && 'zero')}>
                            {S.cross[s][c] || '·'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {S.referrers.length > 0 && (
            <section className="card" data-mk="refs">
              <h2>
                <Ic n="users" s={16} /> Chi ti manda pazienti
              </h2>
              <BarList rows={S.referrers.map((r) => ({ key: r.name, label: r.name, n: r.n }))} total={0} />
              <p className="hint">Da «Consigliato da» nell’anamnesi o nella tabella qui sotto.</p>
            </section>
          )}
        </div>
      )}

      <section className="card" data-mk="table" ref={tableRef}>
        <div className="mk-th">
          <h2>
            <Ic n="clipboard" s={16} /> Classifica i pazienti
          </h2>
          <div className="chips">
            <button type="button" className={cx('chipb', only === 'all' && 'on')} onClick={() => setOnly('all')}>
              Tutti <b>{rows.length}</b>
            </button>
            <button
              type="button"
              className={cx('chipb', only === 'todo' && 'on')}
              onClick={() => setOnly('todo')}
              data-mk-todo
            >
              Da classificare <b>{S.todo}</b>
            </button>
          </div>
          <input
            className="inp sm mk-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cerca paziente…"
            aria-label="Cerca paziente nella tabella"
          />
        </div>
        <p className="hint">
          Si salva nell’anamnesi del paziente (Anagrafica e Consensi). Il consenso alle promozioni è la data in cui l’ha
          dato: con la spunta metti oggi.
        </p>
        <div className="tbl-wrap">
          <table className="tbl mk-tbl">
            <thead>
              <tr>
                <th>Paziente</th>
                <th>Studio</th>
                <th>Come ti ha trovato</th>
                <th>Consigliato da</th>
                <th title="Consenso alle comunicazioni promozionali">Promo</th>
                <th>Prima visita</th>
                <th className="num">Visite</th>
              </tr>
            </thead>
            <tbody>
              {shownRows.slice(0, limit).map((r) => {
                const one = r.src.length === 1 ? r.src[0] : r.src.length > 1 ? '*' : '';
                const stIn = !r.studio || studios.some((s) => normName(s.name) === normName(r.studio));
                return (
                  <tr key={r.id} data-mk-row={r.id} className={cx(needsMkt(r) && 'todo')}>
                    <td>
                      <button type="button" className="link" onClick={() => onOpen(r.id)}>
                        {r.full}
                      </button>
                    </td>
                    <td>
                      <select
                        className="sel sm"
                        value={r.studio || ''}
                        onChange={(e) => onSetMkt(r.id, { studio: e.target.value })}
                        aria-label={`Studio di ${r.full}`}
                        data-mk-set-studio
                      >
                        <option value="">—</option>
                        {!stIn && <option value={r.studio}>{r.studio}</option>}
                        {studios.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="sel sm"
                        value={one}
                        onChange={(e) => setSrc(r, e.target.value)}
                        aria-label={`Come ha trovato ${r.full}`}
                        data-mk-set-src
                      >
                        <option value="">—</option>
                        {one === '*' && <option value="*">{r.src.map(chLabel).join(' + ')}</option>}
                        {channels.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <RefInput
                        value={r.ref}
                        label={`Chi ha consigliato ${r.full}`}
                        onCommit={(v) => onSetMkt(r.id, { ref: v })}
                      />
                    </td>
                    <td className="ctr">
                      <input
                        type="checkbox"
                        checked={!!r.promo}
                        onChange={(e) => onSetMkt(r.id, { promo: e.target.checked ? todayStamp() : '' })}
                        aria-label={`Consenso alle promozioni di ${r.full}`}
                        title={r.promo ? `Consenso dato il ${fmtDay(r.promo)}` : 'Nessun consenso'}
                        data-mk-promo
                      />
                    </td>
                    <td className="muted">{r.first ? fmtDay(r.first) : '—'}</td>
                    <td className="num">{r.visits}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!shownRows.length && (
          <p className="empty">{only === 'todo' ? 'Tutti i pazienti hanno studio e canale.' : 'Nessun paziente.'}</p>
        )}
        {shownRows.length > limit && (
          <button
            type="button"
            className="btn"
            style={{ margin: '10px auto 0', display: 'flex' }}
            onClick={() => setLimit(limit + PAGE)}
          >
            Mostra altri {Math.min(PAGE, shownRows.length - limit)}
          </button>
        )}
      </section>
    </main>
  );
}
