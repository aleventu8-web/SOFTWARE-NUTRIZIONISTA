// Riepilogo nutrizionale del professionista (Summary): totali, macro, avvisi e vincoli; accanto al piano nella vista «Professionista».
import { React, useContext } from '../react-shim.js';
import { Ctx, Ic } from './common.jsx';
import { ImportantCard } from './importantcard.jsx';
import { PortionsSwitch } from './portions.jsx';
import { fmtDate } from '../dates.js';
import { fmtNum, macroSplit } from '../engine.js';
import { ops } from '../store.js';

function jumpRow(rowId) {
  const el = document.querySelector(`[data-row-id="${rowId}"]`);
  if (el) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1600);
  }
}
function WarnList({ list }) {
  return (
    <ul className="warns">
      {list.slice(0, 14).map((w, i) => (
        <li key={i}>
          <button className="wl" onClick={() => jumpRow(w.rowId)}>
            {w.text}
            {w.where ? <small> · {String(w.where).slice(0, 30)}</small> : null}
          </button>
        </li>
      ))}
      {list.length > 14 && <li className="muted">… e altri {list.length - 14}</li>}
    </ul>
  );
}

export function Summary({ doc, calc, withImportant = true }) {
  const hard = calc.warnings.filter((w) => w.type !== 'variant' && w.type !== 'avoid-soft');
  const soft = calc.warnings.filter((w) => w.type === 'variant');
  const check = calc.warnings.filter((w) => w.type === 'avoid-soft'); // dall'anamnesi: «controlla l'etichetta»
  const { dispatch, changes } = useContext(Ctx);
  const d = calc.day,
    sp = macroSplit(d),
    tgt = doc.target && doc.target.kcal;
  const delta = tgt ? d.kcal - tgt : null;
  const pct = tgt ? Math.min(130, (d.kcal / tgt) * 100) : 0;
  const blocks = doc.plan.filter((b) => ['meal', 'alts', 'exchange', 'foods'].includes(b.type));
  const max = Math.max(1, ...blocks.map((b) => (calc.byBlock[b.id] ? calc.byBlock[b.id].tot.kcal : 0)));
  const outs = blocks.filter((b) => b.inTotal === false);
  const toggle = (b) =>
    dispatch({
      type: 'edit',
      fn: ops.patchBlock(b.id, { inTotal: b.inTotal === false ? undefined : false }),
      key: 'intot:' + b.id,
    });
  const jump = (id) => {
    const el = document.getElementById('blk-' + id) || document.querySelector(`[data-cell^="${id}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };
  const m = (label, g, p, cls) => (
    <div className={'mac ' + cls}>
      <span className="mac-l">{label}</span>
      <span className="mac-bar">
        <i style={{ width: Math.min(100, p) + '%' }} />
      </span>
      <span className="mac-v num">{fmtNum(g, 0)} g</span>
      <span className="mac-p num">{fmtNum(p, 0)}%</span>
    </div>
  );
  return (
    <aside className="summary" aria-label="Riepilogo giornaliero">
      {withImportant && <ImportantCard doc={doc} />}
      {withImportant && doc.base && (
        <div className={'sum-card chg-card' + (changes ? '' : ' off')} data-changes-card>
          <span className="eyebrow">
            Modifiche rispetto al piano {doc.base.at ? 'del ' + fmtDate(doc.base.at) : 'precedente'}
          </span>
          {!changes ? (
            <p className="muted">Evidenziazione in rosso spenta (la riattivi dalla vista Paziente).</p>
          ) : changes.count === 0 ? (
            <p className="muted">
              Nessuna modifica finora. Ciò che cambi o aggiungi comparirà in rosso, anche nel PDF.
            </p>
          ) : (
            <>
              <p className="chg-n">
                {[
                  changes.nChanged && `${changes.nChanged} ${changes.nChanged === 1 ? 'cambiato' : 'cambiati'}`,
                  changes.nNew && `${changes.nNew} ${changes.nNew === 1 ? 'nuovo' : 'nuovi'}`,
                  changes.nManual && `${changes.nManual} ${changes.nManual === 1 ? 'segnato' : 'segnati'} a mano`,
                  changes.nTexts && `${changes.nTexts} ${changes.nTexts === 1 ? 'testo' : 'testi'}`,
                  changes.removed.length &&
                    `${changes.removed.length} ${changes.removed.length === 1 ? 'tolto' : 'tolti'}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {changes.removed.length > 0 && (
                <p className="muted chg-rm">
                  Tolti (non compaiono nel PDF):{' '}
                  {changes.removed
                    .map((x) => x[0])
                    .slice(0, 6)
                    .join(', ')}
                  {changes.removed.length > 6 ? '…' : ''}
                </p>
              )}
            </>
          )}
        </div>
      )}
      <div className="sum-card">
        <div className="sum-top">
          <span className="eyebrow">Totale giornaliero</span>
          <label className="tgt" title="Fabbisogno di riferimento">
            <span>Obiettivo</span>
            <input
              inputMode="numeric"
              value={tgt || ''}
              placeholder="kcal"
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                dispatch({ type: 'edit', fn: ops.setField(['target'], v > 0 ? { kcal: v } : null), key: 'target' });
              }}
            />
          </label>
        </div>
        <div className="sum-kcal">
          <b className="num">{fmtNum(d.kcal, 0)}</b>
          <span>kcal</span>
          {delta != null && (
            <em className={'delta' + (Math.abs(delta) <= 50 ? ' ok' : '')}>
              {Math.abs(delta) < 0.5 ? (
                'in linea con l’obiettivo'
              ) : (
                <>
                  {delta > 0 ? '+' : '−'}
                  {fmtNum(Math.abs(delta), 0)} vs obiettivo
                </>
              )}
            </em>
          )}
        </div>
        {tgt ? (
          <div className="prog" aria-hidden="true">
            <i style={{ width: Math.min(100, pct) + '%' }} className={pct > 108 ? 'over' : ''} />
          </div>
        ) : null}
        <div className="macs">
          {m('Proteine', d.pro, sp.pro, 'p')}
          {m('Grassi', d.fat, sp.fat, 'f')}
          {m('Carboidrati', d.cho, sp.cho, 'c')}
        </div>
        <div className="sum-fib">
          <span>Fibre</span>
          <b className="num">{fmtNum(d.fib, 1)} g</b>
        </div>
        {outs.length > 0 && (
          <p className="sum-out" data-sum-out>
            Fuori dal totale:{' '}
            {outs
              .map((b) => {
                const t = calc.byBlock[b.id] && calc.byBlock[b.id].tot;
                return `${b.title || 'senza nome'}${t ? ` (${fmtNum(t.kcal, 0)} kcal)` : ''}`;
              })
              .join(', ')}
          </p>
        )}
      </div>
      <div className="sum-card">
        <span className="eyebrow">Per pasto</span>
        <p className="sum-hint">Togli la spunta per tenere un pasto o uno spuntino fuori dal totale giornaliero.</p>
        <ul className="meals">
          {blocks.map((b) => {
            const t = calc.byBlock[b.id] && calc.byBlock[b.id].tot;
            const ex = b.inTotal === false;
            return (
              <li key={b.id} className={ex ? 'ex' : ''}>
                <input
                  type="checkbox"
                  className="ml-in"
                  checked={!ex}
                  onChange={() => toggle(b)}
                  data-in-total={b.id}
                  title={
                    ex ? 'Fuori dal totale: clicca per contarlo' : 'Conta nel totale: togli la spunta per escluderlo'
                  }
                  aria-label={`${b.title || 'Pasto'}: conta nel totale giornaliero`}
                />
                <button className="meal-link" onClick={() => jump(b.id)}>
                  <span className="ml-t">{b.title || (b.type === 'foods' ? 'Alimenti' : 'Gruppo')}</span>
                  <span className="ml-k num">{t ? fmtNum(t.kcal, 0) : '–'}</span>
                  <span className="ml-b">
                    <i style={{ width: (t ? (t.kcal / max) * 100 : 0) + '%' }} />
                  </span>
                </button>
                {ex && <small>fuori dal totale</small>}
                {b.type === 'alts' && <small>media</small>}
              </li>
            );
          })}
        </ul>
      </div>
      {withImportant && <PortionsSwitch />}
      {hard.length > 0 && (
        <div className="sum-card warn">
          <span className="eyebrow">
            <Ic n="warn" s={13} /> Da controllare ({hard.length})
          </span>
          <WarnList list={hard} />
        </div>
      )}
      {check.length > 0 && (
        <details className="sum-card soft" data-avoid-soft>
          <summary>Da verificare in etichetta ({check.length})</summary>
          <WarnList list={check} />
        </details>
      )}
      {soft.length > 0 && (
        <details className="sum-card soft">
          <summary>Alimenti non previsti nella variante ({soft.length})</summary>
          <WarnList list={soft} />
        </details>
      )}
    </aside>
  );
}
