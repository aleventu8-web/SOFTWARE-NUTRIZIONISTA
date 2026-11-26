// Viste di lettura e gestione: anteprima del documento per il paziente (PatientDoc), riepilogo nutrizionale (Summary), libreria dei blocchi (LibraryModal) e database alimenti (FoodsManager).
import { React, useState, useMemo, useContext, Fragment } from '../react-shim.js';
import { Ctx, Ic, Modal } from './common.jsx';
import { ImportantCard } from './importantcard.jsx';
import { changesOf } from '../changes.js';
import { fmtDate } from '../dates.js';
import { norm } from '../text.js';
import {
  displayName,
  fmtNum,
  nutriCols,
  NUTRI_HEAD,
  ALT_COUNT_NOTE,
  qtyText,
  macroSplit,
  cloneWithNewIds,
  uid,
} from '../engine.js';
import { ops } from '../store.js';
import { REG } from '../registry.js';
import { saveFile } from '../pdf.js';
import { LS, lsRaw, lsRawSet, lsSet, sigOf } from '../storage.js';
import { foodsRev, syncFoods, syncNote } from '../foodsync.js';
import { todayIso } from '../dates.js';
import { EMBED } from '../embed.js';

// ============================ VISTA PAZIENTE (nessun valore nutrizionale) ============================
function rowForPatient(db, doc, calc, row, withGrams) {
  if (row.hidden) return null;
  const r = calc.byRow[row.id];
  const food = r && r.food;
  const name = food ? displayName(food, doc.variant).name : (row.label || '').trim();
  if (!name) return null;
  const q = r && food ? qtyText(food, r, withGrams) : '';
  return { name, qty: q, note: (row.note || '').trim() };
}

function visibleRows(db, doc, calc, rows, withGrams) {
  return rows.map((r) => ({ r, v: rowForPatient(db, doc, calc, r, withGrams) })).filter((x) => x.v);
}

// valori nutrizionali a destra, abbreviati: kcal · P · G · C (con l'intestazione sulle fasce dei pasti)
function PNut({ t, head }) {
  const v = nutriCols(t);
  return (
    <span className={'p-nut' + (head ? ' head' : '')}>
      {v.map((x, i) => (
        <span key={i} className={'pn' + (i === 0 ? ' k' : '')}>
          {head && <i>{NUTRI_HEAD[i]}</i>}
          <b>{x}</b>
        </span>
      ))}
    </span>
  );
}

function PRows({ items, chg }) {
  return (
    <div className="p-rows">
      {items.map(({ r, v }) => (
        <div className={'p-rw' + (chg && chg.rows.has(r.id) ? ' p-chg' : '')} key={r.id}>
          <div className="p-row">
            <span className="p-name">{v.name}</span>
            <i className="p-dots" />
            <span className="p-qty">{v.qty}</span>
          </div>
          {v.note && <div className="p-rnote">{v.note}</div>}
        </div>
      ))}
    </div>
  );
}

function PBlock({ b, doc, db, calc, withGrams, chg, level = 0 }) {
  if (b.hidden) return null;
  const ctx = { doc, db, calc, withGrams, chg };
  const red = chg && chg.texts.has(b.id) ? ' p-chg' : ''; // paragrafo nuovo o cambiato rispetto al piano ripreso
  switch (b.type) {
    case 'text': {
      if (b.kind === 'ul') {
        const it = (b.items || []).filter((x) => x.trim());
        return it.length ? (
          <ul className={'p-ul' + red}>
            {it.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        ) : null;
      }
      if (!(b.text || '').trim()) return null;
      if (b.kind === 'h2') return <h2 className={'p-h2' + red}>{b.text}</h2>;
      if (b.kind === 'h3') return <h3 className={'p-h3' + red}>{b.text}</h3>;
      if (b.kind === 'note') return <p className={'p-note' + red}>{b.text}</p>;
      return <p className={'p-p' + red}>{b.text}</p>;
    }
    case 'pagebreak':
      return (
        <div className="p-break">
          <span>nuova pagina</span>
        </div>
      );
    case 'table': {
      const rows = b.rows.filter((r) => r.some((c) => (c || '').trim()));
      if (!rows.length) return null;
      const cols = Math.max(...rows.map((r) => r.length));
      return (
        <table className="p-table">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {Array.from({ length: cols }).map((_, j) =>
                  b.header && i === 0 ? <th key={j}>{r[j]}</th> : <td key={j}>{r[j]}</td>,
                )}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case 'foods': {
      const items = visibleRows(db, doc, calc, b.rows, withGrams);
      if (!items.length && !(b.title || '').trim()) return null;
      return (
        <div className="p-group">
          {b.title && <div className="p-gt">{b.title}</div>}
          {b.note && <p className="p-note">{b.note}</p>}
          {items.length > 0 && <PRows items={items} chg={chg} />}
        </div>
      );
    }
    case 'exchange': {
      const items = visibleRows(db, doc, calc, b.rows, withGrams);
      if (!items.length) return null;
      return (
        <div className="p-group p-ex">
          {b.title && <div className="p-gt">{b.title}</div>}
          <PRows items={items} chg={chg} />
          {b.note && <p className="p-note">{b.note}</p>}
        </div>
      );
    }
    case 'meal': {
      const kids = b.children.map((c) => <PBlock key={c.id} b={c} {...ctx} level={level + 1} />);
      const tot = doc.nutriMeals && calc.byBlock[b.id] ? calc.byBlock[b.id].tot : null;
      return (
        <section className="p-meal">
          <h3 className="p-mt">
            <span>{b.title}</span>
            {tot && <PNut t={tot} head />}
          </h3>
          {kids}
        </section>
      );
    }
    case 'alts': {
      const showNut = doc.nutriMeals && b.count !== 'none' && calc.byBlock[b.id];
      const note = showNut && ALT_COUNT_NOTE[b.count || 'first'];
      return (
        <section className="p-meal p-alts">
          <h3 className="p-mt">
            <span>
              {b.title}
              {note && <small className="p-sub">valori: {note}</small>}
            </span>
            {showNut && <PNut t={calc.byBlock[b.id].tot} head />}
          </h3>
          {b.intro && <p className="p-intro">{b.intro}</p>}
          {b.options.map((o, i) => (
            <div className="p-opt" key={o.id}>
              <div className="p-ot">
                <span className="p-ol">{String.fromCharCode(65 + i)}</span>
                <span className="p-otx">{o.title}</span>
                {doc.nutriMeals && calc.byOption[o.id] && <PNut t={calc.byOption[o.id].tot} />}
              </div>
              {o.children.map((c) => (
                <PBlock key={c.id} b={c} {...ctx} level={level + 2} />
              ))}
            </div>
          ))}
        </section>
      );
    }
    default:
      return null;
  }
}

export function PatientDoc({ doc, db, calc, withGrams, prac }) {
  const chg = changesOf(doc, calc); // in rosso ciò che è nuovo o cambiato rispetto al piano ripreso
  const props = { doc, db, calc, withGrams, chg };
  const has = (list) => list.some((b) => !b.hidden);
  return (
    <article className="paper" aria-label="Anteprima per il paziente">
      <header className="p-head">
        <div className="p-prac">
          <b>{prac.name}</b>
          {prac.title && <span>{prac.title}</span>}
          {prac.contact && <span>{prac.contact}</span>}
        </div>
        <h1 className="p-title">{doc.title || 'Piano alimentare'}</h1>
        <div className="p-meta">
          {doc.patient.name && (
            <span>
              Paziente: <b>{doc.patient.name}</b>
            </span>
          )}
          {doc.patient.date && (
            <span>
              Data: <b>{doc.patient.date}</b>
            </span>
          )}
        </div>
      </header>
      {chg && (chg.rows.size > 0 || chg.texts.size > 0) && (
        <p className="p-legend red" data-p-legend-red>
          In rosso le modifiche rispetto al piano {chg.at ? 'del ' + fmtDate(chg.at) : 'precedente'}
        </p>
      )}
      {(doc.nutriMeals || doc.nutriTotal) && <p className="p-legend">kcal · P proteine · G grassi · C carboidrati (in grammi)</p>}
      {doc.showImportant && (doc.important || '').trim() && (
        <div className="p-imp" data-p-important>
          <b>Note importanti</b>
          <p>{doc.important.trim()}</p>
        </div>
      )}
      {has(doc.general) && (
        <div className="p-sec">
          {doc.general.map((b) => (
            <PBlock key={b.id} b={b} {...props} />
          ))}
        </div>
      )}
      <div className="p-sec">
        {doc.plan.map((b) => (
          <PBlock key={b.id} b={b} {...props} />
        ))}
      </div>
      {doc.nutriTotal && (
        <div className="p-total">
          <b>Totale giornaliero</b>
          <PNut t={calc.day} head />
        </div>
      )}
      {has(doc.notes.blocks) && (
        <div className="p-sec p-notes">
          <h2 className="p-h2">Note</h2>
          {doc.notes.blocks.map((b) => (
            <PBlock key={b.id} b={b} {...props} />
          ))}
        </div>
      )}
    </article>
  );
}

// ============================ RIEPILOGO PROFESSIONISTA ============================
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
          <span className="eyebrow">Modifiche rispetto al piano {doc.base.at ? 'del ' + fmtDate(doc.base.at) : 'precedente'}</span>
          {!changes ? (
            <p className="muted">Evidenziazione in rosso spenta (la riattivi dalla vista Paziente).</p>
          ) : changes.count === 0 ? (
            <p className="muted">Nessuna modifica finora. Ciò che cambi o aggiungi comparirà in rosso, anche nel PDF.</p>
          ) : (
            <>
              <p className="chg-n">
                {[
                  changes.nChanged && `${changes.nChanged} ${changes.nChanged === 1 ? 'cambiato' : 'cambiati'}`,
                  changes.nNew && `${changes.nNew} ${changes.nNew === 1 ? 'nuovo' : 'nuovi'}`,
                  changes.nTexts && `${changes.nTexts} ${changes.nTexts === 1 ? 'testo' : 'testi'}`,
                  changes.removed.length && `${changes.removed.length} ${changes.removed.length === 1 ? 'tolto' : 'tolti'}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {changes.removed.length > 0 && (
                <p className="muted chg-rm">
                  Tolti (non compaiono nel PDF): {changes.removed.map((x) => x[0]).slice(0, 6).join(', ')}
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
      </div>
      <div className="sum-card">
        <span className="eyebrow">Per pasto</span>
        <ul className="meals">
          {blocks.map((b) => {
            const t = calc.byBlock[b.id] && calc.byBlock[b.id].tot;
            const ex = b.inTotal === false;
            return (
              <li key={b.id} className={ex ? 'ex' : ''}>
                <button className="meal-link" onClick={() => jump(b.id)}>
                  <span className="ml-t">{b.title || (b.type === 'foods' ? 'Alimenti' : 'Gruppo')}</span>
                  <span className="ml-k num">{t ? fmtNum(t.kcal, 0) : '–'}</span>
                  <span className="ml-b">
                    <i style={{ width: (t ? (t.kcal / max) * 100 : 0) + '%' }} />
                  </span>
                </button>
                {ex && <small>non conteggiato</small>}
                {b.type === 'alts' && b.count !== 'none' && (
                  <small>
                    {
                      { first: 'conta la prima opzione', avg: 'media', pin: 'opzione scelta', max: 'la più calorica' }[
                        b.count || 'first'
                      ]
                    }
                  </small>
                )}
              </li>
            );
          })}
        </ul>
      </div>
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
      <div className="sum-foot">
        <div className="seg small" role="group" aria-label="Modalità di calcolo">
          <button
            className={calc.mode !== 'prescribed' ? 'on' : ''}
            onClick={() => dispatch({ type: 'edit', fn: ops.setField(['mode'], 'excel') })}
            title="Come nell'Excel: i nutrienti usano i grammi esatti dello scambio"
          >
            Grammi esatti
          </button>
          <button
            className={calc.mode === 'prescribed' ? 'on' : ''}
            onClick={() => dispatch({ type: 'edit', fn: ops.setField(['mode'], 'prescribed') })}
            title="I nutrienti usano i grammi arrotondati che leggerà il paziente"
          >
            Grammi prescritti
          </button>
        </div>
        <p>
          {calc.mode === 'prescribed'
            ? 'I nutrienti usano i grammi arrotondati che vede il paziente.'
            : "Come nell'Excel: i nutrienti usano i grammi esatti dello scambio, anche se al paziente si prescrive il valore arrotondato."}
        </p>
      </div>
    </aside>
  );
}

// ============================ LIBRERIA BLOCCHI ============================
function blockLabel(b) {
  if (b.type === 'text') return (b.text || (b.items || []).join(' · ')).slice(0, 70) || 'Testo';
  if (b.type === 'table') return `Tabella ${b.rows.length}×${(b.rows[0] || []).length}`;
  return b.title || (b.type === 'foods' ? 'Elenco alimenti' : 'Blocco');
}
const TL = {
  meal: 'Pasto',
  alts: 'Alternative',
  foods: 'Alimenti',
  exchange: 'Scambio',
  text: 'Testo',
  table: 'Tabella',
};
export function LibraryModal({ target, onClose }) {
  const { dispatch } = useContext(Ctx);
  const [pid, setPid] = useState(REG.protocols[0].id);
  const p = REG.protocols.find((x) => x.id === pid);
  const sections = [
    ['Parte generale', p.general],
    ['Piano alimentare', p.plan],
    ['Note', p.notes],
  ];
  const insert = (b) => {
    dispatch({ type: 'edit', fn: ops.insertBlock(target.containerId, target.index, cloneWithNewIds(b)) });
    onClose();
  };
  return (
    <Modal title="Inserisci un blocco da un protocollo" onClose={onClose} wide>
      <div className="lib">
        <ul className="lib-p">
          {REG.protocols.map((x) => (
            <li key={x.id}>
              <button className={x.id === pid ? 'on' : ''} onClick={() => setPid(x.id)}>
                {x.name}
                <small>{x.group}</small>
              </button>
            </li>
          ))}
        </ul>
        <div className="lib-b">
          {sections.map(([name, list]) =>
            list.length ? (
              <Fragment key={name}>
                <h4>{name}</h4>
                {list.map((b) => (
                  <button key={b.id} className="lib-item" onClick={() => insert(b)}>
                    <span className="tag">{TL[b.type]}</span>
                    <span>{blockLabel(b)}</span>
                    <span className="lib-ins">Inserisci</span>
                  </button>
                ))}
              </Fragment>
            ) : null,
          )}
        </div>
      </div>
    </Modal>
  );
}

// ============================ DATABASE ALIMENTI ============================
export function FoodsManager({ onClose }) {
  const { doc, foods, setFoods, toast } = useContext(Ctx);
  const [expSig, setExpSig] = useState(() => lsRaw(LS.foodsExp) || sigOf(REG.foods));
  const dirty = sigOf(foods) !== expSig;
  const [ioMsg, setIoMsg] = useState('');
  const doExport = async () => {
    try {
      await saveFile(
        'alimenti_' + todayIso() + '.json',
        JSON.stringify({ app: 'software-dieta', kind: 'foods', v: 1, rev: foodsRev(REG.foods), foods }, null, 1),
      );
      const sg = sigOf(foods);
      lsRawSet(LS.foodsExp, sg);
      setExpSig(sg);
      setIoMsg('Alimenti esportati.');
    } catch (e) {
      setIoMsg(e && e.message ? e.message : 'Esportazione annullata.');
    }
  };
  const doImport = (file) => {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const j = JSON.parse(String(rd.result));
        const arr = Array.isArray(j) ? j : j.foods;
        if (!Array.isArray(arr) || !arr.length || !arr.every((x) => x && x.id && x.name && x.per100))
          throw new Error('forma');
        {
          // un file esportato prima di una revisione della tabella di serie riceve le novità (alimenti nuovi, etichette corrette)
          const r = syncFoods(arr, REG.foods, j.rev);
          setFoods(r.foods);
          lsSet(LS.foodsSeen, r.rev);
          const sg = sigOf(r.foods);
          lsRawSet(LS.foodsExp, sg);
          setExpSig(sg);
          const note = syncNote(r);
          setIoMsg('Importati ' + arr.length + ' alimenti (sostituiscono la tabella attuale).' + (note ? ' ' + note + '.' : ''));
          if (toast) toast('Alimenti importati');
        }
      } catch (e) {
        setIoMsg('File non valido: serve un file di alimenti esportato da questa app.');
      }
    };
    rd.readAsText(file);
  };
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const [cat, setCat] = useState('');
  const cats = useMemo(() => [...new Set(foods.map((f) => f.cat))], [foods]);
  const list = useMemo(() => {
    const t = norm(q).split(/\s+/).filter(Boolean);
    return foods.filter((f) => (!cat || f.cat === cat) && t.every((x) => norm(f.name + ' ' + f.cat).includes(x)));
  }, [foods, q, cat]);
  const f = sel && foods.find((x) => x.id === sel);
  const used = useMemo(() => {
    const s = new Set();
    (function w(x) {
      if (Array.isArray(x)) x.forEach(w);
      else if (x && typeof x === 'object') {
        if (x.foodId) s.add(x.foodId);
        Object.values(x).forEach(w);
      }
    })(doc);
    return s;
  }, [doc]);
  const upd = (id, fn) =>
    setFoods(
      foods.map((x) => {
        if (x.id !== id) return x;
        const c = JSON.parse(JSON.stringify(x));
        fn(c);
        return c;
      }),
    );
  const num = (v) => {
    const n = parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : 0;
  };
  const atw = f ? f.per100.pro * 4 + f.per100.cho * 4 + f.per100.fat * 9 : 0;
  const add = () => {
    const id = uid('f-');
    setFoods([
      {
        id,
        name: 'Nuovo alimento',
        cat: 'Aggiunte personali',
        per100: { pro: 0, fat: 0, cho: 0, fib: 0, chol: 0, kcal: 0 },
        labels: {},
        units: [],
      },
      ...foods,
    ]);
    setSel(id);
    setQ('');
    setCat('');
  };
  const NF = (label, k) => (
    <label className="fld">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={f.per100[k]}
        onChange={(e) =>
          upd(f.id, (c) => {
            c.per100[k] = e.target.value;
          })
        }
        onBlur={() =>
          upd(f.id, (c) => {
            c.per100[k] = num(c.per100[k]);
          })
        }
      />
    </label>
  );
  return (
    <Modal title="Database alimenti" onClose={onClose} wide>
      <div className="fm">
        <div className="fm-l">
          <div className="fm-search" data-tour="f-search">
            <Ic n="search" s={15} />
            <input autoFocus placeholder="Cerca alimento…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Tutte le categorie</option>
              {cats.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <button className="btn tiny wide" data-tour="f-new" onClick={add}>
            <Ic n="plus" s={13} /> Nuovo alimento
          </button>
          <div className="fm-io" data-tour="f-io">
            <button className="btn tiny" onClick={doExport} title="Salva la tabella alimenti in un file .json">
              <Ic n="download" s={13} /> Esporta alimenti
            </button>
            <label className="btn tiny" title="Carica un file di alimenti: sostituisce la tabella attuale">
              <Ic n="upload" s={13} /> Importa alimenti
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  doImport(e.target.files && e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {EMBED ? (
            <p className="fm-ok muted">Le modifiche si salvano da sole e restano nel programma.</p>
          ) : dirty ? (
            <p className="fm-dirty">
              <Ic n="warn" s={13} /> Modifiche non ancora esportate: salvale in un file.
            </p>
          ) : (
            <p className="fm-ok muted">Nessuna modifica da esportare.</p>
          )}
          {ioMsg && (
            <p className="fm-msg" role="status">
              {ioMsg}
            </p>
          )}
          <ul className="fm-list">
            {list.slice(0, 120).map((x) => (
              <li key={x.id}>
                <button className={sel === x.id ? 'on' : ''} onClick={() => setSel(x.id)}>
                  <span>{x.name}</span>
                  <small className="num">{fmtNum(x.per100.kcal, 0)}</small>
                </button>
              </li>
            ))}
            {list.length > 120 && <li className="more">+{list.length - 120} altri: restringi la ricerca</li>}
          </ul>
        </div>
        <div className="fm-r" data-tour="f-edit">
          {!f ? (
            <div className="empty-hint">
              Seleziona un alimento per vederne i valori, le unità di misura e i nomi nelle varianti.
            </div>
          ) : (
            <div className="fm-ed">
              <label className="fld wide">
                <span>Nome</span>
                <input
                  value={f.name}
                  onChange={(e) =>
                    upd(f.id, (c) => {
                      c.name = e.target.value;
                    })
                  }
                />
              </label>
              <label className="fld wide">
                <span>Categoria</span>
                <input
                  list="cats"
                  value={f.cat}
                  onChange={(e) =>
                    upd(f.id, (c) => {
                      c.cat = e.target.value;
                    })
                  }
                />
                <datalist id="cats">
                  {cats.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
              <h4>Valori per 100 g</h4>
              <div className="fld-row">
                {NF('Proteine', 'pro')}
                {NF('Grassi', 'fat')}
                {NF('Carboidrati', 'cho')}
                {NF('Fibre', 'fib')}
                {NF('kcal', 'kcal')}
              </div>
              <p className={'fm-check' + (Math.abs(atw - f.per100.kcal) > 3 ? ' off' : '')}>
                {Math.abs(atw - f.per100.kcal) > 3 ? (
                  <>
                    <Ic n="warn" s={13} /> Le kcal indicate non tornano con i macro (P×4 + C×4 + G×9 = {fmtNum(atw, 1)}
                    ).{' '}
                  </>
                ) : (
                  <>
                    <Ic n="check" s={13} /> kcal coerenti con i macro ({fmtNum(atw, 1)}).{' '}
                  </>
                )}
                <button
                  className="btn tiny"
                  onClick={() =>
                    upd(f.id, (c) => {
                      c.per100.kcal = Math.round(atw * 10) / 10;
                    })
                  }
                >
                  Ricalcola kcal
                </button>
              </p>
              <h4>
                Unità di misura <small>grammi corrispondenti a 1 unità: il calcolo usa sempre i grammi</small>
              </h4>
              <table className="fm-units">
                <thead>
                  <tr>
                    <th>Unità</th>
                    <th>Plurale</th>
                    <th>Grammi</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(f.units || []).map((u, i) => (
                    <tr key={i}>
                      <td>
                        <input
                          value={u.name}
                          onChange={(e) =>
                            upd(f.id, (c) => {
                              c.units[i].name = e.target.value;
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          value={u.plural || ''}
                          onChange={(e) =>
                            upd(f.id, (c) => {
                              c.units[i].plural = e.target.value;
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="num"
                          inputMode="decimal"
                          value={u.grams}
                          onChange={(e) =>
                            upd(f.id, (c) => {
                              c.units[i].grams = e.target.value;
                            })
                          }
                          onBlur={() =>
                            upd(f.id, (c) => {
                              c.units[i].grams = num(c.units[i].grams);
                            })
                          }
                        />
                        {u.est && (
                          <span className="chip-mini" title={u.src}>
                            stima
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          className="icon-btn tiny"
                          onClick={() =>
                            upd(f.id, (c) => {
                              c.units.splice(i, 1);
                            })
                          }
                          title="Rimuovi"
                        >
                          <Ic n="x" s={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!(f.units || []).length && (
                    <tr>
                      <td colSpan={4} className="muted">
                        Nessuna unità: solo grammi e millilitri.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <button
                className="btn tiny"
                onClick={() =>
                  upd(f.id, (c) => {
                    (c.units = c.units || []).push({ name: 'cucchiaio', plural: 'cucchiai', grams: 10 });
                  })
                }
              >
                <Ic n="plus" s={13} /> Aggiungi unità
              </button>
              <h4>
                Nome nelle varianti <small>"—" = non previsto nella variante</small>
              </h4>
              <div className="fm-var">
                {REG.variants.map((v) => {
                  const l = f.labels ? f.labels[v.key] : undefined;
                  return (
                    <label key={v.key} className="fld">
                      <span>{v.name}</span>
                      <input
                        value={l === null ? '—' : l || ''}
                        placeholder={f.name}
                        onChange={(e) =>
                          upd(f.id, (c) => {
                            c.labels = c.labels || {};
                            const t = e.target.value;
                            if (t.trim() === '—' || t.trim() === '-') c.labels[v.key] = null;
                            else if (t === '') delete c.labels[v.key];
                            else c.labels[v.key] = t;
                          })
                        }
                      />
                    </label>
                  );
                })}
              </div>
              <p className="muted">{used.has(f.id) ? 'Usato nel piano corrente.' : 'Non usato nel piano corrente.'}</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
