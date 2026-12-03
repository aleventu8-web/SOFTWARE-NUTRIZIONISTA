// Piano settimanale · vista «Settimana»: stato vuoto, griglia dei 7 giorni con la cella aperta e database degli alimenti.
import { React, useState, useMemo } from '../../react-shim.js';
import { Ic } from '../common.jsx';
import { DAYS, weekStats, weekSigOf, buildModel, lineParts } from '../../week/index.js';
import { WeekSide } from './side.jsx';
import { lineEye } from '../../occhio.js';
import { CellEditor } from './celleditor.jsx';
import { WeekDbEditor } from './dbeditor.jsx';
import { ShoppingDialog } from './shopping.jsx';

// ---------------------------------------------------------------- stato iniziale: nessun piano settimanale
function WeekEmpty({ doc, db, calc, wdb, onCreate, onDb, gen }) {
  const n = useMemo(() => {
    try {
      return buildModel(doc, db, calc, wdb).slots.length;
    } catch (e) {
      return 0;
    }
  }, [doc.plan, doc.variant, db, wdb]);
  return (
    <div className="work wk-work wk-solo">
      <main className="wk-main">
        <div className="wk-empty">
          <span className="wk-empty-ic">
            <Ic n="calendar" s={30} sw={1.5} />
          </span>
          <h2>Piano settimanale</h2>
          <p>
            Distribuisce il piano sui 7 giorni con <b>alimenti specifici</b> al posto dei gruppi di scambio, rispettando
            i <b>pasti</b>, le <b>grammature</b> e le <b>frequenze</b> settimanali del protocollo (carne rossa, pesce,
            uova, legumi…). Poi puoi modificare ogni cella e scaricare un PDF che sta in <b>una pagina</b>, senza note.
          </p>
          {n > 0 ? (
            <>
              <button className="btn primary big" data-week-create disabled={gen} onClick={onCreate}>
                <Ic n="calendar" s={16} /> {gen ? 'Creo la settimana…' : 'Crea piano settimanale'}
              </button>
              <button className="btn" data-wdb-open onClick={onDb}>
                <Ic n="list" s={14} /> Alimenti del piano settimanale…
              </button>
              <p className="wk-empty-sub">
                Pasta, pane, riso, patate, gnocchi, pesci, carni… con la frequenza con cui il piano li usa: li scegli tu
                nel database.
              </p>
            </>
          ) : (
            <p className="wk-empty-warn" role="status">
              Questo piano non contiene pasti da distribuire sulla settimana (solo indicazioni generali). Aggiungi
              almeno un pasto con degli alimenti nella vista Professionista.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------- vista completa
function WeekEditor({ doc, db, calc, wdb, edit, onGen, onRegram, onDb, onShop, gen, onPdf, busy, setView }) {
  const week = doc.week;
  const [sel, setSel] = useState(null);
  const stats = useMemo(() => weekStats(doc, db, calc, week, wdb), [doc, db, calc, week, wdb]);
  const eye = lineEye(doc, db); // porzioni a occhio del piano, come nel PDF
  const stale = week.sig !== weekSigOf(doc);
  const meals = week.meals.filter((m) => m.on && week.cells[m.id]);
  return (
    <div className="work wk-work">
      <main className="wk-main">
        {stale && (
          <div className="wk-stale" role="status" data-week-stale>
            <Ic n="warn" s={16} />
            <span>
              <b>Il piano è cambiato</b> dopo la creazione della settimana (pasti, quantità o variante): gli alimenti
              qui sotto potrebbero non coincidere più.
            </span>
            <button
              className="btn tiny"
              data-stale-regram
              disabled={gen}
              title="Stessi alimenti e stessi giorni: le quantità seguono il piano attuale"
              onClick={() => onRegram(null, 'Grammature aggiornate al piano attuale: alimenti e giorni invariati')}
            >
              Aggiorna le grammature
            </button>
            <button
              className="btn tiny"
              data-stale-recreate
              disabled={gen}
              onClick={() => onGen({ week: null }, 'Settimana ricreata dal piano attuale')}
            >
              Ricrea dal piano attuale
            </button>
          </div>
        )}
        <div className={'wk-wrap' + (gen ? ' busy' : '')}>
          <table className="wk-grid" data-week-grid>
            <thead>
              <tr>
                <th className="wk-corner" scope="col">
                  <span className="sr-only">Pasto</span>
                </th>
                {DAYS.map((d, i) => (
                  <th key={d} scope="col">
                    <span>{d}</span>
                    <button
                      className="wk-mini"
                      data-regen-day={i}
                      title={`Rigenera ${d}`}
                      aria-label={`Rigenera ${d}`}
                      disabled={gen}
                      onClick={() => onGen({ day: i }, `${d} rigenerato`)}
                    >
                      <Ic n="refresh" s={12} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {meals.map((m) => (
                <tr key={m.id}>
                  <th scope="row">
                    <span>{m.title}</span>
                    <button
                      className="wk-mini"
                      data-regen-slot={m.id}
                      title={`Rigenera «${m.title}» per tutta la settimana`}
                      aria-label={`Rigenera ${m.title}`}
                      disabled={gen}
                      onClick={() => onGen({ slot: m.id }, `«${m.title}» rigenerato`)}
                    >
                      <Ic n="refresh" s={12} />
                    </button>
                  </th>
                  {DAYS.map((d, i) => {
                    const c = week.cells[m.id][i];
                    return (
                      <td key={d}>
                        <button
                          type="button"
                          className={'wk-cell' + (c && c.edited ? ' edited' : '')}
                          data-cell={`${m.id}:${i}`}
                          aria-label={`${d}, ${m.title}: modifica`}
                          onClick={() => setSel({ slotId: m.id, day: i })}
                        >
                          {c && c.lines.length ? (
                            c.lines.map((l) => {
                              const p = lineParts(l, eye);
                              return (
                                <span className={'wk-line' + (l.mx ? ' mixed' : '')} key={l.id}>
                                  <span className="wk-n">{p.name || '—'}</span>
                                  {p.qty && <b className="wk-q"> {p.qty}</b>}
                                </span>
                              );
                            })
                          ) : (
                            <span className="wk-empty-cell">vuoto</span>
                          )}
                          {c && c.edited && <i className="wk-dot" title="Modificata a mano" />}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted wk-foot">Così com'è: è ciò che il paziente vedrà nel PDF (senza note e senza calorie).</p>
      </main>
      <WeekSide
        doc={doc}
        db={db}
        week={week}
        stats={stats}
        onGen={onGen}
        onRegram={onRegram}
        onDb={onDb}
        onShop={onShop}
        onPdf={onPdf}
        busy={busy}
        gen={gen}
        edit={edit}
        setView={setView}
      />
      {sel && (
        <CellEditor
          doc={doc}
          db={db}
          calc={calc}
          wdb={wdb}
          edit={edit}
          onGen={onGen}
          onRegram={onRegram}
          slotId={sel.slotId}
          day={sel.day}
          onClose={() => setSel(null)}
        />
      )}
    </div>
  );
}

export function WeekView(props) {
  const [dbOpen, setDbOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const onDb = () => setDbOpen(true);
  return (
    <>
      {props.doc.week ? (
        <WeekEditor {...props} onDb={onDb} onShop={() => setShopOpen(true)} />
      ) : (
        <WeekEmpty
          doc={props.doc}
          db={props.db}
          calc={props.calc}
          wdb={props.wdb}
          onCreate={props.onCreate}
          onDb={onDb}
          gen={props.gen}
        />
      )}
      {shopOpen && props.doc.week && (
        <ShoppingDialog
          doc={props.doc}
          db={props.db}
          week={props.doc.week}
          onPdf={props.onShopPdf}
          busy={props.busy}
          onClose={() => setShopOpen(false)}
        />
      )}
      {dbOpen && (
        <WeekDbEditor
          db={props.db}
          wdb={props.wdb}
          setWdb={props.setWdb}
          variant={props.doc.variant}
          onClose={() => setDbOpen(false)}
        />
      )}
    </>
  );
}
