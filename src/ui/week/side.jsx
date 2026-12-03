// Piano settimanale · colonna laterale: verifica delle frequenze del protocollo, calorie per giorno e comandi di rigenerazione.
import { React } from '../../react-shim.js';
import { Ic, Menu } from '../common.jsx';
import { fmtNum } from '../../engine.js';
import { DAYS, DAYS_S, weekOps } from '../../week/index.js';

const BAR_H = 84;

const STATUS = { ok: 'ok', low: 'sotto', high: 'sopra', warn: 'da rivedere' };

const rangeText = (r) => (r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`);

// ---------------------------------------------------------------- pannello laterale (solo per il professionista)
export function WeekSide({ doc, db, week, stats, onGen, onRegram, onDb, onShop, onPdf, busy, gen, edit, setView }) {
  const ref = stats.kcalRef || stats.kcalAvg || 1;
  const top = Math.max(ref, ...stats.kcal) * 1.08;
  const nOk = stats.rules.filter((r) => r.status === 'ok').length;
  return (
    <aside className="summary wk-side">
      <div className="sum-card">
        <span className="eyebrow">
          <Ic n="calendar" s={14} /> Piano settimanale
        </span>
        <button className="btn primary big" data-week-pdf onClick={onPdf} disabled={busy}>
          <Ic n="download" s={16} /> {busy ? 'Creo il PDF…' : 'Scarica il PDF (1 pagina)'}
        </button>
        <div className="wk-actions">
          <Menu
            align="left"
            btn="btn"
            title="Rigenera"
            trigger={
              <>
                <Ic n="refresh" s={14} /> Rigenera <Ic n="down" s={13} />
              </>
            }
            items={[
              { head: 'Stessi alimenti e stessi giorni' },
              {
                label: 'Solo le grammature (dal protocollo)',
                onClick: () =>
                  onRegram(null, 'Grammature ricalcolate: alimenti e giorni invariati (Ctrl+Z per annullare)'),
                icon: 'refresh',
              },
              { sep: true },
              { head: 'Nuovi alimenti' },
              {
                label: 'Tutta la settimana',
                onClick: () => onGen({}, 'Settimana rigenerata (Ctrl+Z per annullare)'),
                icon: 'refresh',
              },
              {
                label: 'Solo le celle non modificate',
                onClick: () => onGen({ keepEdited: true }, 'Rigenerate le celle non modificate (Ctrl+Z per annullare)'),
                icon: 'refresh',
              },
              { sep: true },
              {
                label: 'Elimina il piano settimanale',
                danger: true,
                icon: 'trash',
                onClick: () => {
                  edit(weekOps.clear());
                },
              },
            ]}
          />
          <button className="btn" data-week-back onClick={() => setView('pro')}>
            Torna al piano
          </button>
        </div>
        <button
          className="btn wk-dbbtn"
          data-shop-open
          onClick={onShop}
          title="Somma gli alimenti della settimana, per reparto"
        >
          <Ic n="cart" s={14} /> Lista della spesa…
        </button>
        <button className="btn wk-dbbtn" data-wdb-open onClick={onDb}>
          <Ic n="list" s={14} /> Alimenti del piano settimanale…
        </button>
        <label className="switch">
          <input
            type="checkbox"
            data-week-legend
            checked={!!week.legend}
            onChange={(e) => edit(weekOps.legend(e.target.checked))}
          />
          <span className="sw" />
          <span>Riga sui pesi a crudo nel PDF</span>
        </label>
        <p className="muted wk-hint">
          Le note finali non sono incluse. Clic su una cella per cambiare alimenti e grammi, o per aggiungere un altro
          alimento <b>in proporzione</b> (<Ic n="mix" s={12} />
          ); <Ic n="refresh" s={12} /> accanto a giorni e pasti rigenera quella riga o colonna.
        </p>
      </div>
      <div className="sum-card">
        <span className="eyebrow">
          Rispetto al protocollo <small className="muted">· solo per te</small>
        </span>
        <p className="muted wk-hint">
          {stats.source === 'protocollo'
            ? 'Frequenze lette dallo schema scritto nel protocollo.'
            : 'Il protocollo non indica frequenze: si usa lo schema standard mediterraneo.'}{' '}
          {nOk}/{stats.rules.length} rispettate.
        </p>
        <ul className="wk-rules">
          {stats.rules.map((r) => (
            <li key={r.key} className={'wk-rule ' + r.status} data-rule={r.key} data-status={r.status}>
              <span className="wk-rl">{r.label}</span>
              <span className="wk-rv num">
                {r.per === 'day'
                  ? r.bad.length
                    ? `fuori: ${r.bad.map((i) => DAYS_S[i]).join(', ')}`
                    : `${rangeText(r)} al giorno`
                  : `${r.count} su ${rangeText(r)}`}
              </span>
              <span className={'wk-chip ' + r.status}>{STATUS[r.status]}</span>
            </li>
          ))}
        </ul>
        {stats.unknown > 0 && (
          <p className="wk-hint warn">
            <Ic n="warn" s={13} /> {stats.unknown} righe non collegate al database: calorie non calcolate.
          </p>
        )}
      </div>
      <div className="sum-card">
        <span className="eyebrow">
          Calorie per giorno <small className="muted">· solo per te</small>
        </span>
        <div className="wk-bars" data-week-kcal>
          <i
            className="wk-ref"
            style={{ bottom: 16 + (ref / top) * BAR_H }}
            title={`Protocollo: ${Math.round(ref)} kcal`}
          />
          {stats.kcal.map((k, i) => (
            <div key={i} className="wk-bar" title={`${DAYS[i]}: ${Math.round(k)} kcal`}>
              <span className="num">{Math.round(k)}</span>
              <i style={{ height: Math.max(2, (k / top) * BAR_H) }} />
              <b>{DAYS_S[i]}</b>
            </div>
          ))}
        </div>
        <p className="muted wk-hint">
          Media {fmtNum(stats.kcalAvg, 0)} kcal · protocollo {fmtNum(stats.kcalRef, 0)} kcal (linea).
        </p>
      </div>
      {week.meals.length > 1 && (
        <div className="sum-card">
          <span className="eyebrow">Pasti inclusi</span>
          {week.meals.map((m) => (
            <label key={m.id} className="switch">
              <input
                type="checkbox"
                data-week-meal={m.id}
                checked={m.on}
                disabled={gen}
                onChange={(e) =>
                  onGen(
                    {
                      slot: m.id,
                      week: {
                        ...week,
                        meals: week.meals.map((x) => (x.id === m.id ? { ...x, on: e.target.checked } : x)),
                      },
                    },
                    e.target.checked ? `«${m.title}» aggiunto` : `«${m.title}» tolto`,
                  )
                }
              />
              <span className="sw" />
              <span>{m.title}</span>
            </label>
          ))}
        </div>
      )}
    </aside>
  );
}
