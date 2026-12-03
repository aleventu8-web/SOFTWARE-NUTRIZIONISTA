// Passo 3 · Progressione: in alto le schede del programma («Tutte le schede» e una per una). «Tutte le schede» è la tabella
// esercizio per esercizio (ProgressTable.jsx); aprendo una scheda la si vede intera come la riceve il paziente: nome e durata,
// nota della scheda, valori modificabili solo lì (puntino arancione) e registro dei carichi svolti.
import React, { useState, useMemo } from 'react';
import { Icon, TextCommit, cx } from './ui.jsx';
import { ConsBar } from './cons.jsx';
import {
  isWeekly,
  phaseOf,
  phaseInText,
  logKey as phaseLogKey,
  logWeeks,
  phaseList,
  fmtSpan,
} from '../../src/phases.js';
import { weekVolume, MUSCLE_LABEL } from './engine.js';
import { PhaseHead } from './Program.jsx';
import { words, LogWeekCtx } from './editor/common.jsx';
import SessionCard from './editor/SessionCard.jsx';
import ProgressTable from './ProgressTable.jsx';
import { ProgressRules } from './Sidebar.jsx';
import { StepHead, StepNav } from './app/Steps.jsx';

const addD = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const durShort = (d) => (d ? (d.u === 'm' ? `${d.n} ${d.n === 1 ? 'mese' : 'mesi'}` : `${d.n} sett.`) : '');

function SchedaView({
  plan,
  lib,
  dispatch,
  week,
  cur,
  openPicker,
  confirm,
  hi,
  setHi,
  protoEdit,
  toProgram,
  passNext,
  goTo,
}) {
  const W = words(plan);
  const info = cur;
  // registro carichi: in una scheda di più settimane si sceglie la settimana (la 1 usa la chiave della scheda)
  const [logWk, setLogWk] = useState(1);
  const nLogWk = logWeeks(plan, week);
  const phStart = (phaseList(plan).find((x) => x.w === week) || {}).start || '';
  const logDates = Array.from({ length: nLogWk }, (_, i) =>
    phStart ? fmtSpan(addD(phStart, i * 7), addD(phStart, i * 7 + 6)) : '',
  );
  const lk = Math.min(logWk, nLogWk);
  const logCtx = useMemo(
    () => (nLogWk > 1 ? { key: phaseLogKey(week, lk), label: `${phaseOf(plan, week).label} · settimana ${lk}` } : null),
    [nLogWk, week, lk, plan],
  );
  const [collapsed, setCollapsed] = useState({});
  const vol = useMemo(() => weekVolume(cur, lib, plan.params), [cur, lib, plan.params]);
  const jump = (id) => {
    const el = document.getElementById('wsess-' + id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const anyCollapsed = Object.values(collapsed).some(Boolean);
  const toggleAll = () => setCollapsed(Object.fromEntries(plan.sessions.map((s) => [s.id, !anyCollapsed])));
  return (
    <>
      <PhaseHead
        plan={plan}
        w={week}
        dispatch={dispatch}
        confirm={confirm}
        protoEdit={protoEdit}
        toProgram={toProgram}
        passNext={passNext}
      />
      <p className="wkhint" data-tour="w-hint">
        Qui cambi <b>solo {phaseInText(phaseOf(plan, week))}</b>: i valori modificati hanno il puntino arancione e un
        clic sul puntino li riporta a quelli della progressione. Per cambiare tutte le {W.all} usa il passo 2 · Sedute.
      </p>
      <div className="weeknote">
        <label>
          <b>{phaseOf(plan, week).label}</b> · nota per il paziente{' '}
          <span className="sub">(compare sotto il titolo della {W.one} nel PDF)</span>
        </label>
        <TextCommit
          rows={2}
          value={(plan.weekNotes && plan.weekNotes[week]) || ''}
          placeholder={
            info.deload
              ? 'Es. Scarico: stessi carichi, meno serie, lontano dal cedimento.'
              : 'Es. In questa scheda lavora con 3 ripetizioni in riserva e avvicinati a 1 nelle ultime settimane…'
          }
          onCommit={(t) => dispatch({ type: 'weekNote', w: week, text: t })}
        />
      </div>
      <div className="sessnav" data-tour="w-sess" aria-label="Vai alla seduta">
        {plan.sessions.map((s) => (
          <button type="button" key={s.id} className="pill" onClick={() => jump(s.id)}>
            {s.name}
          </button>
        ))}
        <span className="sp" />
        {!protoEdit && nLogWk > 1 && (
          <label
            className="logwk"
            title="I carichi si registrano settimana per settimana: scegli quale stai scrivendo"
            data-log-week
          >
            <Icon n="dumbbell" s={13} /> Carichi della
            <select
              className="sel mini"
              value={lk}
              onChange={(e) => setLogWk(Number(e.target.value))}
              aria-label="Settimana dei carichi"
            >
              {Array.from({ length: nLogWk }, (_, i) => (
                <option key={i} value={i + 1}>
                  settimana {i + 1}
                  {logDates[i] ? ` (${logDates[i]})` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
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
      <LogWeekCtx.Provider value={logCtx}>
        {cur.sessions.map((rs, si) => (
          <SessionCard
            key={rs.id}
            mode="week"
            rs={rs}
            raw={plan.sessions[si]}
            plan={plan}
            w={week}
            dispatch={dispatch}
            openPicker={openPicker}
            confirm={confirm}
            hi={hi}
            lib={lib}
            idx={si}
            count={plan.sessions.length}
            bySession={vol.bySession[si]}
            collapsed={!!collapsed[rs.id]}
            toggle={() => setCollapsed((c) => ({ ...c, [rs.id]: !c[rs.id] }))}
            otherSessions={[]}
            onShowProgress={() => goTo('weeks', 'MAP')}
          />
        ))}
      </LogWeekCtx.Provider>
      {plan.sessions.length === 0 && <div className="empty big">Nessuna seduta: aggiungile nel passo 2 · Sedute.</div>}
    </>
  );
}

export default function ProgressPage({
  plan,
  lib,
  dispatch,
  week,
  setWeek,
  allWeeks,
  openPicker,
  confirm,
  hi,
  setHi,
  protoEdit,
  toProgram,
  passNext,
  goTo,
  openProfiles,
}) {
  const W = words(plan);
  const weekly = isWeekly(plan.params);
  const weeks = allWeeks.map((x) => x.w);
  const isMap = week === 'MAP' || !weeks.includes(week);
  const cur = isMap ? null : allWeeks[weeks.indexOf(week)];
  return (
    <div className="editor-main" data-view="weeks">
      <StepHead plan={plan} view="weeks" protoEdit={protoEdit}>
        Come cambia ogni esercizio da una {W.one} all’altra. I valori arrivano dal tipo di esercizio; li correggi in una{' '}
        {W.one} sola con un clic sulla cella, oppure aprendo la {W.one}.
      </StepHead>
      <ConsBar plan={plan} lib={lib} />
      <nav className="weekbar" data-tour="w-weeks" aria-label={`${W.page} del programma`}>
        <button type="button" className={cx('wk', 'map', isMap && 'on')} onClick={() => setWeek('MAP')} data-wk-map>
          <b>
            <Icon n="grid" s={14} /> Tutte le {W.all}
          </b>
          <small>tabella della progressione</small>
        </button>
        {allWeeks.map((aw) => (
          <button
            type="button"
            key={aw.w}
            className={cx('wk', week === aw.w && 'on', aw.w === 'D' && 'dl')}
            onClick={() => setWeek(aw.w)}
            aria-current={week === aw.w ? 'true' : undefined}
            data-wk={aw.w}
          >
            <b>{aw.label}</b>
            <small>
              {weekly ? '' : durShort(aw.dur) + ' · '}
              {aw.sessions.reduce((a, s) => a + s.sets, 0)} serie
            </small>
          </button>
        ))}
        <button
          type="button"
          className="wk add"
          onClick={() => {
            dispatch({ type: 'phase.add' });
            setWeek(String(Math.min(24, (Number(plan.params.weeks) || 1) + 1)));
          }}
          disabled={(Number(plan.params.weeks) || 1) >= 24}
          title={
            weekly
              ? 'Aggiungi una settimana in fondo (prima dello scarico)'
              : 'Aggiungi una scheda in fondo (prima dello scarico), con la stessa durata dell’ultima'
          }
          data-wk-add
        >
          <b>
            <Icon n="plus" s={13} /> {weekly ? 'Settimana' : 'Scheda'}
          </b>
          <small>aggiungi</small>
        </button>
      </nav>
      {isMap && !protoEdit && plan.important && String(plan.important).trim() && (
        // la tabella è a tutta larghezza, senza la colonna a destra: le note importanti restano in vista qui (solo per te)
        <p className="imp-banner" data-important-banner>
          <Icon n="lock" s={13} /> <b>Note importanti:</b> {plan.important}
        </p>
      )}
      {isMap ? (
        <>
          <ProgressRules plan={plan} dispatch={dispatch} openProfiles={openProfiles} confirm={confirm} />
          <ProgressTable
            plan={plan}
            lib={lib}
            allWeeks={allWeeks}
            weeks={weeks}
            dispatch={dispatch}
            openPicker={openPicker}
            openWeek={setWeek}
          />
        </>
      ) : (
        <SchedaView
          key={week}
          plan={plan}
          lib={lib}
          dispatch={dispatch}
          week={week}
          cur={cur}
          openPicker={openPicker}
          confirm={confirm}
          hi={hi}
          setHi={setHi}
          protoEdit={protoEdit}
          toProgram={toProgram}
          passNext={passNext}
          goTo={goTo}
        />
      )}
      <StepNav plan={plan} view="weeks" protoEdit={protoEdit} goTo={goTo} />
    </div>
  );
}
