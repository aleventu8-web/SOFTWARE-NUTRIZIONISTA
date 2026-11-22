// Vista «Professionista»: titolo e paziente, parte generale, piano alimentare, note finali e riepilogo.
// Dal contesto legge piano, database, calcoli e `edit`; le props portano ciò che dipende dalla schermata.
import { React, useContext } from '../react-shim.js';
import { Ctx, Ic } from './common.jsx';
import { BlockList } from './blocks.jsx';
import { Summary } from './views.jsx';
import { ops } from '../store.js';
import { equalizeAlts } from '../engine.js';
import { REG } from '../registry.js';
import { todayIso } from '../dates.js';

function Section({ title, desc, right, children, id, dim }) {
  return (
    <section className={'section' + (dim ? ' dim' : '')} id={id}>
      <header className="sec-head">
        <div>
          <h2>{title}</h2>
          {desc && <p>{desc}</p>}
        </div>
        <div className="sec-right">{right}</div>
      </header>
      {children}
    </section>
  );
}

export function ProView({
  editProto,
  userProts,
  saveEditedProto,
  exitEdit,
  tip,
  dismissTip,
  gen,
  createWeek,
  setView,
  setFold,
  setNotesOpen,
}) {
  const { doc, db, calc, edit, toast } = useContext(Ctx);
  return (
    <div className="work">
      <main className="canvas">
        {editProto && (
          <div className="proto-banner" role="status">
            <div>
              <b>Stai modificando un tuo protocollo</b>
              <span>
                {(userProts.find((x) => x.id === editProto.id) || editProto).name}. Le modifiche valgono solo se le
                salvi.
              </span>
            </div>
            <div className="pb-act">
              <button className="btn primary" onClick={saveEditedProto} data-save-proto>
                Salva protocollo
              </button>
              <button className="btn" onClick={exitEdit}>
                Chiudi
              </button>
            </div>
          </div>
        )}
        <div className="docmeta">
          {doc.protocolId && (REG.protocols.find((p) => p.id === doc.protocolId) || {}).name && (
            <span className="from">
              Protocollo di partenza: {(REG.protocols.find((p) => p.id === doc.protocolId) || {}).name} · visibile solo
              a te
            </span>
          )}
          <input
            className="doc-title"
            value={doc.title}
            aria-label="Titolo del piano"
            placeholder="Titolo del piano"
            onChange={(e) => edit(ops.setField(['title'], e.target.value), 'doc-title')}
          />
          {!editProto && (
            <div className="pat">
              <label>
                <span>Paziente</span>
                <input
                  value={doc.patient.name}
                  placeholder="Cognome Nome"
                  onChange={(e) => edit(ops.setField(['patient', 'name'], e.target.value), 'pat-name')}
                />
              </label>
              <label>
                <span>Data</span>
                <input
                  type="date"
                  value={doc.patient.date || ''}
                  onChange={(e) => edit(ops.setField(['patient', 'date'], e.target.value), 'pat-date')}
                />
              </label>
              {!doc.patient.date && (
                <button className="btn tiny" onClick={() => edit(ops.setField(['patient', 'date'], todayIso()))}>
                  oggi
                </button>
              )}
            </div>
          )}
        </div>
        {tip && (
          <div className="tip" role="note">
            <b>Come si usa.</b> Scrivi nelle celle come in Excel: <kbd>Invio</kbd> passa alla riga successiva, nella
            quantità puoi scrivere <i>150</i>, <i>2 cucchiai</i>, <i>1/2 tazza</i>. Trascina i blocchi dalla maniglia{' '}
            <Ic n="grip" s={13} />, usa <b>+</b> tra i blocchi per aggiungerne.{' '}
            <button className="btn tiny" onClick={dismissTip}>
              Ho capito
            </button>
          </div>
        )}
        <Section
          id="sec-general"
          title="Parte generale"
          desc="Introduzione e indicazioni valide per tutto il piano. Compare all'inizio del PDF."
        >
          <BlockList containerId="general" blocks={doc.general} scope="general" emptyHint="Nessun testo iniziale." />
        </Section>
        <Section
          id="sec-plan"
          title="Piano alimentare"
          desc="Pasti, alternative, spuntini e testi liberi, in qualsiasi ordine."
          right={
            <>
              <button
                className="btn tiny"
                data-week-open
                title="Distribuisce il piano sui 7 giorni con alimenti specifici, seguendo frequenze, grammature e pasti del protocollo"
                disabled={gen}
                onClick={() => (doc.week ? setView('week') : createWeek())}
              >
                <Ic n="calendar" s={13} /> {doc.week ? 'Piano settimanale' : 'Crea piano settimanale'}
              </button>
              <button
                className="btn tiny"
                data-similar
                title="Rende simili calorie e proteine delle alternative di ogni pasto (es. le colazioni): regola le quantità in grammi delle opzioni rispetto all'opzione di riferimento"
                onClick={() => {
                  const probe = JSON.parse(JSON.stringify(doc));
                  const r = equalizeAlts(db, probe);
                  edit((d) => {
                    equalizeAlts(db, d);
                  });
                  toast(
                    r.changed
                      ? `Alternative rese più simili in ${r.changed} ${r.changed === 1 ? 'pasto' : 'pasti'}: prima le calorie, poi le proteine (Ctrl+Z per annullare)`
                      : 'Le alternative sono già il più simili possibile',
                  );
                }}
              >
                Alternative simili
              </button>
              <button
                className="btn tiny"
                title="Comprime tutti i blocchi: utile per riordinarli trascinandoli"
                onClick={() => setFold((f) => ({ n: f.n + 1, v: true }))}
              >
                Comprimi tutto
              </button>
              <button className="btn tiny" onClick={() => setFold((f) => ({ n: f.n + 1, v: false }))}>
                Espandi tutto
              </button>
            </>
          }
        >
          <BlockList containerId="plan" blocks={doc.plan} scope="plan" />
        </Section>
        <Section
          id="sec-notes"
          title="Note finali"
          desc="Facoltative: se ne scrivi, compaiono in fondo al PDF."
          right={
            <>
              <button className="btn tiny" data-notes-lib onClick={() => setNotesOpen(true)}>
                <Ic n="plus" s={13} /> Note precompilate
              </button>
            </>
          }
        >
          <BlockList containerId="notes" blocks={doc.notes.blocks} scope="notes" emptyHint="Nessuna nota." />
        </Section>
      </main>
      <Summary doc={doc} calc={calc} />
    </div>
  );
}
