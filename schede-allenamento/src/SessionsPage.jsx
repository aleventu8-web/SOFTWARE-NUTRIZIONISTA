// Passo 2 · Sedute: gli esercizi di ogni seduta con serie, ripetizioni, recupero, RIR/RPE e carico. Si vedono i valori della
// prima scheda «come progettata»: ciò che scrivi qui vale per tutte le schede (puntino verde), le altre schede le calcola la
// progressione del tipo di esercizio (passo 3). Tipo, tempo, tecnica, riscaldamento, cardio e note sono nei dettagli di ogni riga.
import React, { useState, useMemo } from 'react';
import { Icon } from './ui.jsx';
import { fmtDate } from './Client.jsx';
import { extraSession } from './autoplan.js';
import { useCons, ConsBar } from './cons.jsx';
import { phaseOf, phaseInText } from '../../src/phases.js';
import { MUSCLE_LABEL, weekVolume } from './engine.js';
import { words } from './editor/common.jsx';
import SessionCard from './editor/SessionCard.jsx';
import { StepHead, StepNav } from './app/Steps.jsx';

// riga sopra le sedute: quante righe sono in rosso rispetto al programma di partenza, con l'interruttore per mostrarle o nasconderle
function ChangesBar({ plan, rows, dispatch }) {
  const n = rows.filter((r) => r.chg).length;
  const off = plan.showChanges === false;
  const marks = plan.sessions.some((s) => s.blocks.some((b) => b.red === true));
  if (!plan.base && !marks) return null;
  return (
    <div className="chg-legend" data-changes-card>
      {off ? (
        <span>Il rosso delle modifiche è nascosto (anche nel PDF).</span>
      ) : (
        <span>
          <b>
            {n} {n === 1 ? 'riga in rosso' : 'righe in rosso'}
          </b>
          {plan.base && plan.base.at ? ` rispetto al programma del ${fmtDate(plan.base.at)}` : ''}: si vedono anche
          nella consegna e nel PDF. Dal menu ⋯ di una riga puoi togliere o aggiungere il rosso.
        </span>
      )}
      <button
        type="button"
        className="link small"
        onClick={() => dispatch({ type: 'plan', patch: { showChanges: off ? undefined : false } })}
        data-changes-toggle
      >
        {off ? 'Mostra il rosso' : 'Nascondi il rosso'}
      </button>
    </div>
  );
}

export default function SessionsPage({
  plan,
  lib,
  dispatch,
  baseWeek,
  openPicker,
  confirm,
  hi,
  setHi,
  protoEdit,
  goTo,
}) {
  const W = words(plan);
  const [dragId, setDragId] = useState(null);
  const [collapsed, setCollapsed] = useState({});
  const cons = useCons();
  const cur = baseWeek;
  const vol = useMemo(() => weekVolume(cur, lib, plan.params), [cur, lib, plan.params]);
  const addAuto = () => {
    const libList = [...lib.values()].filter((x) => !x.hidden);
    const flagsOf = cons ? (x) => cons.flagsOf(x) : undefined;
    const r = extraSession({ plan, libList, flagsOf, profiles: plan.profiles });
    if (!r.session.blocks.length) {
      window.alert(
        'Non trovo esercizi adatti per una nuova seduta con l’attrezzatura e i limiti indicati: aggiungila a mano.',
      );
      return;
    }
    dispatch({ type: 'session.addFull', session: r.session });
  };
  const jump = (id) => {
    const el = document.getElementById('sess-' + id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const anyCollapsed = Object.values(collapsed).some(Boolean);
  const toggleAll = () => setCollapsed(Object.fromEntries(plan.sessions.map((s) => [s.id, !anyCollapsed])));
  const toProgress = () => goTo('weeks', 'MAP');
  return (
    <div className="editor-main" data-view="pro">
      <StepHead plan={plan} view="pro" protoEdit={protoEdit}>
        Esercizi, serie, ripetizioni, recuperi, {plan.params.scale} e carico di ogni seduta. Vedi i valori di{' '}
        {phaseInText(phaseOf(plan, '1'))}: quello che scrivi vale per tutte le {W.all} (puntino verde); le altre {W.all}{' '}
        le calcola il tipo di ogni esercizio. Tempo, tecnica, riscaldamento e note sono nei dettagli della riga (
        <Icon n="sliders" s={12} />
        ).
      </StepHead>
      <ConsBar plan={plan} lib={lib} />
      {!protoEdit && (
        <ChangesBar plan={plan} rows={cur ? cur.sessions.flatMap((s) => s.rows) : []} dispatch={dispatch} />
      )}
      <section className="section" data-tour="e-sessions">
        <div className="sessnav" data-tour="e-sess" aria-label="Vai alla seduta">
          {plan.sessions.map((s) => (
            <button type="button" key={s.id} className="pill" onClick={() => jump(s.id)}>
              {s.name}
            </button>
          ))}
          <button type="button" className="pill add" onClick={() => dispatch({ type: 'session.add' })} data-sess-add>
            <Icon n="plus" s={12} /> Seduta
          </button>
          <button
            type="button"
            className="pill add"
            onClick={addAuto}
            data-sess-auto
            title="Aggiunge una seduta compilata in automatico sui muscoli meno lavorati, tenendo conto dei limiti del paziente"
          >
            <Icon n="sliders" s={12} /> Seduta in automatico
          </button>
          <span className="sp" />
          <button type="button" className="link" onClick={toggleAll}>
            {anyCollapsed ? 'Espandi tutte' : 'Comprimi tutte'}
          </button>
        </div>
        {hi && (
          <div className="hibar">
            Evidenzio gli esercizi che lavorano <b>{MUSCLE_LABEL[hi].toLowerCase()}</b>{' '}
            <button type="button" className="link" onClick={() => setHi(null)}>
              Rimuovi evidenziazione
            </button>
          </div>
        )}
        {(cur ? cur.sessions : []).map((rs, si) => (
          <SessionCard
            key={rs.id}
            mode="base"
            rs={rs}
            raw={plan.sessions[si]}
            plan={plan}
            w="1"
            dispatch={dispatch}
            openPicker={openPicker}
            confirm={confirm}
            hi={hi}
            dragId={dragId}
            setDragId={setDragId}
            lib={lib}
            idx={si}
            count={plan.sessions.length}
            bySession={vol.bySession[si]}
            collapsed={!!collapsed[rs.id]}
            toggle={() => setCollapsed((c) => ({ ...c, [rs.id]: !c[rs.id] }))}
            otherSessions={plan.sessions.filter((x) => x.id !== rs.id)}
            onShowProgress={toProgress}
          />
        ))}
        {plan.sessions.length === 0 && (
          <div className="empty big">
            Nessuna seduta: aggiungine una per iniziare.
            <br />
            <button type="button" className="btn primary" onClick={() => dispatch({ type: 'session.add' })}>
              <Icon n="plus" /> Aggiungi seduta
            </button>
          </div>
        )}
      </section>
      <StepNav plan={plan} view="pro" protoEdit={protoEdit} goTo={goTo} />
    </div>
  );
}
