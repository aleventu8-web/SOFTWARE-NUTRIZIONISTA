// Passo 1 · Programma: per chi è e quando (paziente, data, protocollo di partenza), come è diviso (schede e durata),
// le impostazioni che valgono per tutto il programma (livello, scala di sforzo, scarico, cambio degli esercizi, conteggio
// del volume, stima della durata) e i testi iniziali che il paziente legge all'inizio del PDF.
import React, { useState } from 'react';
import { Icon, Cell, Seg, TextCommit, fmtNum } from './ui.jsx';
import { EMBED } from './embed.js';
import { MUSCLES, LEVELS } from './engine.js';
import { isWeekly, phaseOf, phaseInText } from '../../src/phases.js';
import { ProgramCard } from './Program.jsx';
import { GeneralPart } from './General.jsx';
import { StepHead, StepNav } from './app/Steps.jsx';

const Field = ({ label, hint, className, children }) => (
  <div className={'field' + (className ? ' ' + className : '')}>
    <div className="fl">
      <label>{label}</label>
      {hint && <span className="sub">{hint}</span>}
    </div>
    <div className="fc">{children}</div>
  </div>
);
const int = (min, max) => (s) => {
  const n = parseInt(s, 10);
  return n >= min && n <= max ? n : null;
};

function SettingsCard({ plan, dispatch }) {
  const p = plan.params;
  const weekly = isWeekly(p);
  const [adv, setAdv] = useState(false);
  const setT = (m, i, v) => {
    const t = p.targets[m] || LEVELS[p.level].range;
    const n = [...t];
    n[i] = v;
    if (n[0] > n[1]) n[1 - i] = v;
    dispatch({ type: 'target', muscle: m, value: n });
  };
  return (
    <section className="card set-card" data-settings>
      <h2>
        Impostazioni del programma <small>valgono per tutte le {weekly ? 'settimane' : 'schede'}</small>
      </h2>
      <div className="set-grid">
        <Field
          className="stack"
          label="Livello del paziente"
          hint="decide le fasce di volume consigliate (serie a settimana per muscolo)"
        >
          <select
            className="sel"
            value={p.level}
            onChange={(e) => dispatch({ type: 'level', level: e.target.value })}
            data-level
          >
            {Object.entries(LEVELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label} · {v.range[0]}–{v.range[1]} serie/sett.
              </option>
            ))}
          </select>
        </Field>
        <Field
          className="stack"
          label="Scala di sforzo"
          hint={
            p.scale === 'RPE'
              ? 'RPE = 10 − RIR: RPE 8 equivale a 2 ripetizioni in riserva'
              : 'RIR = ripetizioni in riserva prima del cedimento'
          }
        >
          <Seg
            small
            label="Scala"
            value={p.scale}
            onChange={(v) => dispatch({ type: 'param', key: 'scale', value: v })}
            options={[
              { v: 'RIR', l: 'RIR' },
              { v: 'RPE', l: 'RPE' },
            ]}
          />
        </Field>
        <Field
          className="stack"
          label="Cambio degli esercizi"
          hint={`le varianti scelte negli esercizi si alternano ogni… ${weekly ? 'settimane' : 'schede'}`}
        >
          <Seg
            small
            label="Blocco"
            value={p.blockLen}
            onChange={(v) => dispatch({ type: 'param', key: 'blockLen', value: v })}
            options={[2, 3, 4].map((n) => ({ v: n, l: String(n) }))}
          />
        </Field>
        {p.deload && (
          <Field className="stack" label="Serie nello scarico" hint={`rispetto a ${phaseInText(phaseOf(plan, '1'))}`}>
            <Seg
              small
              label="Scarico"
              value={p.deloadFactor}
              onChange={(v) => dispatch({ type: 'param', key: 'deloadFactor', value: v })}
              options={[
                { v: 0.5, l: '50%' },
                { v: 0.67, l: '67%' },
                { v: 0.75, l: '75%' },
              ]}
            />
          </Field>
        )}
      </div>
      <button
        type="button"
        className="link small set-adv"
        onClick={() => setAdv((o) => !o)}
        aria-expanded={adv}
        data-adv
      >
        {adv ? 'Nascondi' : 'Mostra'} le impostazioni avanzate: conteggio del volume, fasce per muscolo, stima della
        durata
      </button>
      {adv && (
        <div className="set-grid adv">
          <div className="psec">
            <h5>Conteggio del volume</h5>
            <Field label="Serie contate">
              <Seg
                small
                label="Conteggio"
                value={p.countMode}
                onChange={(v) => dispatch({ type: 'param', key: 'countMode', value: v })}
                options={[
                  { v: 'diretto', l: 'Dirette' },
                  { v: 'frazionato', l: 'Frazionato' },
                ]}
              />
            </Field>
            <p className="hint small">
              {p.countMode === 'diretto'
                ? 'Conta solo le serie in cui il muscolo è motore principale.'
                : `Conta 1 serie per i motori principali e ×${fmtNum(p.secW)} per i sinergisti (es. tricipiti nella panca).`}
            </p>
            <Field label="Sinergisti" hint="peso nel conteggio frazionato">
              <Seg
                small
                label="Sinergisti"
                value={p.secW}
                onChange={(v) => dispatch({ type: 'param', key: 'secW', value: v })}
                options={[
                  { v: 0, l: '0' },
                  { v: 0.33, l: '⅓' },
                  { v: 0.5, l: '½' },
                ]}
              />
            </Field>
          </div>
          <div className="psec">
            <h5>Fasce per muscolo (serie a settimana)</h5>
            <ul className="tlist">
              {MUSCLES.map((m) => {
                const t = p.targets[m.id];
                return (
                  <li key={m.id}>
                    <label className="chk">
                      <input
                        type="checkbox"
                        checked={!!t}
                        onChange={(e) =>
                          dispatch({
                            type: 'target',
                            muscle: m.id,
                            value: e.target.checked ? [...LEVELS[p.level].range] : null,
                          })
                        }
                      />{' '}
                      {m.label}
                    </label>
                    {t ? (
                      <span className="tin">
                        <Cell
                          w={46}
                          label={`${m.label} minimo`}
                          text={String(t[0])}
                          parse={int(0, 60)}
                          onCommit={(v) => setT(m.id, 0, v)}
                        />{' '}
                        –{' '}
                        <Cell
                          w={46}
                          label={`${m.label} massimo`}
                          text={String(t[1])}
                          parse={int(0, 60)}
                          onCommit={(v) => setT(m.id, 1, v)}
                        />
                      </span>
                    ) : (
                      <span className="sub">non monitorato</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="psec">
            <h5>Stima della durata delle sedute</h5>
            <Field label="Secondi per ripetizione" hint="se l'esercizio non ha un tempo esecutivo">
              <Cell
                w={56}
                label="Secondi per ripetizione"
                text={String(p.secPerRep)}
                parse={(s) => {
                  const n = parseFloat(s.replace(',', '.'));
                  return n >= 1 && n <= 12 ? n : null;
                }}
                onCommit={(v) => dispatch({ type: 'param', key: 'secPerRep', value: v })}
              />
            </Field>
            <Field label="Cambio attrezzo" hint="secondi">
              <Cell
                w={56}
                label="Cambio attrezzo"
                text={String(p.setupSec)}
                parse={int(0, 300)}
                onCommit={(v) => dispatch({ type: 'param', key: 'setupSec', value: v })}
              />
            </Field>
            <Field label="Riscaldamento" hint="minuti">
              <Cell
                w={56}
                label="Riscaldamento"
                text={String(p.warmupMin)}
                parse={int(0, 60)}
                onCommit={(v) => dispatch({ type: 'param', key: 'warmupMin', value: v })}
              />
            </Field>
          </div>
        </div>
      )}
    </section>
  );
}

export default function ProgramPage({ plan, dispatch, confirm, protoEdit, progSig, goTo, passNext }) {
  const fullName = `${plan.client.surname} ${plan.client.name}`.trim();
  return (
    <div className="editor-main doc-page" data-view="program">
      <StepHead plan={plan} view="program" protoEdit={protoEdit}>
        Per chi è, come è diviso nel tempo e le regole che valgono per tutto il programma.
      </StepHead>
      <div className="docmeta" data-tour="e-meta">
        {!protoEdit && plan.protocolName && (
          <span className="from">
            Protocollo di partenza: {plan.protocolName}
            {plan.variant && plan.variant !== 'Base' ? ` · ${plan.variant}` : ''} · visibile solo a te
          </span>
        )}
        {!protoEdit && (
          <div className="pat">
            <label>
              <span>Paziente</span>
              {EMBED ? (
                <input
                  className="ro"
                  readOnly
                  value={fullName}
                  placeholder="Cognome Nome"
                  title="Il nome si cambia nella cartella del paziente"
                  aria-label="Paziente"
                />
              ) : (
                <span className="pat2">
                  <TextCommit
                    multiline={false}
                    value={plan.client.surname}
                    placeholder="Cognome"
                    aria-label="Cognome"
                    onCommit={(v) => dispatch({ type: 'client', patch: { surname: v } })}
                  />
                  <TextCommit
                    multiline={false}
                    value={plan.client.name}
                    placeholder="Nome"
                    aria-label="Nome"
                    onCommit={(v) => dispatch({ type: 'client', patch: { name: v } })}
                  />
                </span>
              )}
            </label>
            <label>
              <span>Data</span>
              <input
                type="date"
                value={plan.date || ''}
                aria-label="Data del programma"
                onChange={(e) => e.target.value && dispatch({ type: 'plan', patch: { date: e.target.value } })}
              />
            </label>
          </div>
        )}
        {plan.auto && plan.autoNotes && plan.autoNotes.length > 0 && (
          <p className="hint small auto-note">
            <Icon n="info" s={12} /> {plan.autoNotes[0]}
          </p>
        )}
      </div>
      <ProgramCard
        plan={plan}
        dispatch={dispatch}
        confirm={confirm}
        protoEdit={protoEdit}
        progSig={progSig}
        goTo={goTo}
        passNext={passNext}
      />
      <SettingsCard plan={plan} dispatch={dispatch} />
      <GeneralPart plan={plan} dispatch={dispatch} protoEdit={protoEdit} />
      <StepNav plan={plan} view="program" protoEdit={protoEdit} goTo={goTo} />
    </div>
  );
}
