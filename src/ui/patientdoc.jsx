// Anteprima del documento per il paziente (PatientDoc): è ciò che si vede nella vista «Paziente»; nessun valore nutrizionale, in rosso le modifiche.
import { React } from '../react-shim.js';
// I blocchi del piano sono disegnati qui uno per uno (pasti, alternative, gruppi di scambio, elenchi, testi, tabelle).
import { changesOf } from '../changes.js';
import { fmtDate } from '../dates.js';
import { displayName, nutriCols, NUTRI_HEAD, ALT_COUNT_NOTE, qtyText } from '../engine.js';
import { portionMode, eyeSummary, EYE_NOTE } from '../occhio.js';

function rowForPatient(db, doc, calc, row, withGrams) {
  if (row.hidden) return null;
  const r = calc.byRow[row.id];
  const food = r && r.food;
  const name = food ? displayName(food, doc.variant).name : (row.label || '').trim();
  if (!name) return null;
  const q = r && food ? qtyText(food, r, withGrams, portionMode(doc)) : '';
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
      const showNut = doc.nutriMeals && calc.byBlock[b.id];
      const note = showNut && ALT_COUNT_NOTE.avg;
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
  const eye = eyeSummary(doc, calc); // le misure a occhio usate, spiegate in fondo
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
      {eye.legend.length > 0 && (
        <div className="p-eye" data-p-eye>
          <b>Come misurare le porzioni a occhio</b>
          <ul>
            {eye.legend.map((x) => (
              <li key={x.name}>
                <b>{x.name}:</b> {x.text}
              </li>
            ))}
          </ul>
          <small>{EYE_NOTE}</small>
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
