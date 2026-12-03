// Vista «Professionista»: titolo e paziente, parte generale, piano alimentare, note finali e riepilogo.
// Dal contesto legge piano, database, calcoli e `edit`; le props portano ciò che dipende dalla schermata.
import { React, useContext, useState } from '../react-shim.js';
import { Ctx, Ic } from './common.jsx';
import { BlockList } from './blocks.jsx';
import { GeneralDoc } from './general.jsx';
import { Summary } from './summary.jsx';
import { ConsBanner, CondPanel } from './consbanner.jsx';
import { ops, newBlock } from '../store.js';
import { equalizeAlts } from '../engine.js';
import { REG } from '../registry.js';
import { todayIso } from '../dates.js';
import { EMBED } from '../embed.js';

function Section({ title, desc, right, children, id, dim, tour }) {
  return (
    <section className={'section' + (dim ? ' dim' : '')} id={id} data-tour={tour}>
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

// «Parte generale» in un riquadro che si apre e si chiude, come nelle schede di allenamento: chiusa, mostra di cosa è fatta e lascia il piano subito sotto.
function GeneralCard({ blocks, editProto, children }) {
  const [open, setOpen] = useState(false);
  const heads = [];
  let tables = 0;
  let texts = 0;
  for (const b of blocks || []) {
    if (b.type === 'table') tables++;
    else if (b.type === 'text' && /^h/.test(b.kind || '') && (b.text || '').trim())
      heads.push(b.text.trim().replace(/[:.]+$/, ''));
    else if (b.type === 'text') texts++;
  }
  const short = (t) => (t.length > 34 ? t.slice(0, 33).trimEnd() + '…' : t);
  const bits = heads.slice(0, 3).map(short);
  if (heads.length > 3) bits.push(`altri ${heads.length - 3} titoli`);
  if (!heads.length && texts) bits.push(texts === 1 ? '1 testo' : `${texts} testi`);
  if (tables) bits.push(tables === 1 ? '1 tabella' : `${tables} tabelle`);
  return (
    <section className={'gp' + (open ? ' open' : '')} id="sec-general" data-gp>
      <button type="button" className="gp-h" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="gp-t">
          <h2>Parte generale</h2>
          <span className="sub">
            Introduzione e indicazioni valide per tutto il piano. Compare all'inizio del PDF
            {editProto ? ' (si salva nel protocollo)' : ''}.
          </span>
        </span>
        <span className="gp-s">{open ? 'Chiudi' : bits.join(' · ') || 'Vuota'}</span>
        <Ic n={open ? 'down' : 'chev'} s={16} />
      </button>
      {open && <div className="gp-b">{children}</div>}
    </section>
  );
}

export function ProView({
  editProto,
  userProts,
  saveEditedProto,
  exitEdit,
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
        {!editProto && <ConsBanner />}
        {!editProto && <CondPanel />}
        <div className="docmeta" data-tour="w-meta">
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
                  readOnly={EMBED}
                  title={EMBED ? 'Il nome si cambia nella cartella del paziente' : undefined}
                  className={EMBED ? 'ro' : undefined}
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
        <GeneralCard blocks={doc.general} editProto={editProto}>
          <GeneralDoc blocks={doc.general} />
        </GeneralCard>
        <Section
          id="sec-plan"
          tour="w-plan"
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
                data-add-pagebreak
                title="Aggiunge in fondo al piano un'interruzione di pagina: trascinala dove vuoi che inizi la pagina nuova"
                onClick={() => edit(ops.insertBlock('plan', null, newBlock('pagebreak')))}
              >
                <Ic n="plus" s={13} /> Interruzione di pagina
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
              <button
                className="btn tiny"
                title="Aggiunge in fondo alle note un'interruzione di pagina"
                onClick={() => edit(ops.insertBlock('notes', null, newBlock('pagebreak')))}
              >
                <Ic n="plus" s={13} /> Interruzione di pagina
              </button>
              <button className="btn tiny" data-notes-lib onClick={() => setNotesOpen(true)}>
                <Ic n="plus" s={13} /> Note precompilate
              </button>
            </>
          }
        >
          <BlockList containerId="notes" blocks={doc.notes.blocks} scope="notes" emptyHint="Nessuna nota." />
        </Section>
      </main>
      <Summary doc={doc} calc={calc} withImportant={!editProto} />
    </div>
  );
}
