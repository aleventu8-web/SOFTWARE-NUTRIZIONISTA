// Anteprima del documento per il paziente (PatientDoc): è ciò che si vede nella vista «Paziente»; nessun valore nutrizionale, in rosso le modifiche.
import { React } from '../react-shim.js';
// I blocchi del piano sono disegnati qui uno per uno (pasti, alternative, gruppi di scambio, elenchi, testi, tabelle).
import { changesOf } from '../changes.js';
import { fmtDate } from '../dates.js';
import { displayName, nutriCols, NUTRI_HEAD, ALT_COUNT_NOTE, qtyText, optTitle } from '../engine.js';
import { portionMode, eyeSummary, EYE_NOTE } from '../occhio.js';
import { countRows } from '../pdf.js';
// data-pu / data-kn / data-pb: blocchi che non si spezzano, titoli attaccati al blocco dopo, nuove pagine (src/paginate.js),
// con le stesse regole del PDF (src/pdf.js): così la vista Paziente mostra le pagine come il PDF.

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
          <ul className={'p-ul' + red} data-pu>
            {it.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        ) : null;
      }
      if (!(b.text || '').trim()) return null;
      if (b.kind === 'h2')
        return (
          <h2 className={'p-h2' + red} data-kn>
            {b.text}
          </h2>
        );
      if (b.kind === 'h3')
        return (
          <h3 className={'p-h3' + red} data-kn>
            {b.text}
          </h3>
        );
      if (b.kind === 'note')
        return (
          <p className={'p-note' + red} data-pu>
            {b.text}
          </p>
        );
      return (
        <p className={'p-p' + red} data-pu>
          {b.text}
        </p>
      );
    }
    case 'pagebreak':
      return (
        <div className="p-break" data-pb>
          <span>nuova pagina</span>
        </div>
      );
    case 'table': {
      const rows = b.rows.filter((r) => r.some((c) => (c || '').trim()));
      if (!rows.length) return null;
      const cols = Math.max(...rows.map((r) => r.length));
      return (
        <table className="p-table" data-pu={rows.length <= 12 ? '' : undefined}>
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
        <div className="p-group" data-pu>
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
        <div className="p-group p-ex" data-pu>
          {b.title && <div className="p-gt">{b.title}</div>}
          <PRows items={items} chg={chg} />
          {b.note && <p className="p-note">{b.note}</p>}
        </div>
      );
    }
    case 'meal': {
      const kids = b.children.map((c) => <PBlock key={c.id} b={c} {...ctx} level={level + 1} />);
      const tot = doc.nutriMeals && calc.byBlock[b.id] ? calc.byBlock[b.id].tot : null;
      const whole = countRows(b) <= 18 && !b.children.some((c) => c.type === 'pagebreak' && !c.hidden); // come nel PDF: un pasto non si spezza
      const head = (
        <h3 className="p-mt" data-kn>
          <span>{b.title}</span>
          {tot && <PNut t={tot} head />}
        </h3>
      );
      if (whole)
        return (
          <section className="p-meal" data-pu>
            {head}
            {kids}
          </section>
        );
      // pasto lungo: come nel PDF il titolo resta con il primo blocco (con i primi due se il primo è un testo)
      const shown = b.children.filter((c) => !c.hidden);
      const first = shown[0];
      const lead = first && first.type === 'text' && !['h2', 'h3'].includes(first.kind) ? 2 : 1;
      const cut = first ? b.children.indexOf(shown[Math.min(lead, shown.length) - 1]) + 1 : 0;
      return (
        <section className="p-meal">
          <div className="p-lead" data-pu>
            {head}
            {kids.slice(0, cut)}
          </div>
          {kids.slice(cut)}
        </section>
      );
    }
    case 'alts': {
      const showNut = doc.nutriMeals && calc.byBlock[b.id];
      const note = showNut && ALT_COUNT_NOTE.avg;
      return (
        <section className="p-meal p-alts">
          <h3 className="p-mt" data-kn>
            <span>
              {b.title}
              {note && <small className="p-sub">valori: {note}</small>}
            </span>
            {showNut && <PNut t={calc.byBlock[b.id].tot} head />}
          </h3>
          {b.intro && (
            <p className="p-intro" data-kn>
              {b.intro}
            </p>
          )}
          {b.options.map((o, i) => (
            <div
              className="p-opt"
              key={o.id}
              data-pu={
                countRows({ children: o.children }) <= 14 &&
                !o.children.some((c) => c.type === 'pagebreak' && !c.hidden)
                  ? ''
                  : undefined
              }
            >
              <div className="p-ot" data-kn>
                <span className="p-ol">{i + 1}</span>
                <span className="p-otx">{optTitle(o, i) || 'Opzione ' + (i + 1)}</span>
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

// Segni per mettere e togliere le interruzioni di pagina direttamente sui fogli (vista Paziente a pagine).
// Sono alti zero e disegnati sopra la pagina: non spostano niente, quindi l'impaginazione resta quella del PDF.
function BreakMark({ kind, onClick }) {
  return (
    <div className={'p-bmark ' + kind} aria-hidden={false}>
      <button
        type="button"
        onClick={onClick}
        title={kind === 'on' ? 'Togli questa interruzione di pagina' : 'Da qui inizia una nuova pagina'}
      >
        {kind === 'on' ? 'Nuova pagina ✕' : '+'}
      </button>
    </div>
  );
}

export function PatientDoc({ doc, db, calc, withGrams, prac, paged, breaks }) {
  const chg = changesOf(doc, calc); // in rosso ciò che è nuovo o cambiato rispetto al piano ripreso
  const props = { doc, db, calc, withGrams, chg };
  const has = (list) => list.some((b) => !b.hidden);
  const eye = eyeSummary(doc, calc); // le misure a occhio usate, spiegate in fondo
  // blocchi di primo livello, con i segni delle interruzioni di pagina quando si modificano
  const list = (blocks, containerId) =>
    blocks.map((b, i) => {
      const el = <PBlock key={b.id} b={b} {...props} />;
      if (!breaks || b.hidden) return el;
      if (b.type === 'pagebreak')
        return (
          <React.Fragment key={b.id}>
            <BreakMark kind="on" onClick={() => breaks.del(b.id)} />
            {el}
          </React.Fragment>
        );
      const prev = blocks
        .slice(0, i)
        .filter((x) => !x.hidden)
        .pop();
      if ((i === 0 && containerId !== 'plan') || (prev && prev.type === 'pagebreak')) return el;
      // solo dove ha senso iniziare una pagina: titoli, pasti, alternative, tabelle, elenchi di alimenti
      if (b.type === 'text' && !['h2', 'h3'].includes(b.kind)) return el;
      return (
        <React.Fragment key={b.id}>
          <BreakMark kind="add" onClick={() => breaks.add(containerId, i)} />
          {el}
        </React.Fragment>
      );
    });
  return (
    <article className={'paper' + (paged ? ' pdfish' : '')} aria-label="Anteprima per il paziente">
      <header className="p-head" data-pu>
        {paged ? (
          <div className="p-prac">
            {prac.name && <b>{prac.name}</b>}
            {(prac.title || prac.contact) && <span>{[prac.title, prac.contact].filter(Boolean).join('  ·  ')}</span>}
          </div>
        ) : (
          <div className="p-prac">
            <b>{prac.name}</b>
            {prac.title && <span>{prac.title}</span>}
            {prac.contact && <span>{prac.contact}</span>}
          </div>
        )}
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
        {paged && <i className="p-rule" />}
      </header>
      {chg && (chg.rows.size > 0 || chg.texts.size > 0) && (
        <p className="p-legend red" data-p-legend-red data-pu>
          In rosso le modifiche rispetto al piano {chg.at ? 'del ' + fmtDate(chg.at) : 'precedente'}
        </p>
      )}
      {(doc.nutriMeals || doc.nutriTotal) && (
        <p className="p-legend" data-pu>
          kcal · P proteine · G grassi · C carboidrati (in grammi)
        </p>
      )}
      {doc.showImportant && (doc.important || '').trim() && (
        <div className="p-imp" data-p-important data-pu>
          <b>Note importanti</b>
          <p>{doc.important.trim()}</p>
        </div>
      )}
      {has(doc.general) && <div className="p-sec">{list(doc.general, 'general')}</div>}
      <div className="p-sec">{list(doc.plan, 'plan')}</div>
      {doc.nutriTotal && (
        <div className="p-total" data-pu>
          <b>Totale giornaliero</b>
          <PNut t={calc.day} head />
        </div>
      )}
      {eye.legend.length > 0 && (
        <div className="p-eye" data-p-eye data-pu>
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
          <h2 className="p-h2" data-kn>
            Note
          </h2>
          {list(doc.notes.blocks, 'notes')}
        </div>
      )}
    </article>
  );
}
