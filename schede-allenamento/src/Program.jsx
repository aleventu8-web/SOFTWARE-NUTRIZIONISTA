// Schede del programma: quante sono, come si chiamano, quanto dura ognuna e quando comincia il programma.
// «Schede e durata» è il riquadro del passo 1 (Programma); PhaseHead è l'intestazione di una scheda aperta dal passo 3 (Progressione).
// I calcoli (date, durate, nomi, aggiungere e togliere schede) sono in src/phases.js.
import React, { useEffect, useState } from 'react';
import { Icon, Seg, TextCommit, cx } from './ui.jsx';
import {
  phaseList,
  phaseOf,
  programSummary,
  phaseAt,
  fmtPhaseDur,
  fmtSpan,
  fmtDay,
  sameDur,
  normDur,
  phaseHasData,
  isWeekly,
  progressOf,
  phaseInText,
  sentOf,
  DEF_DUR,
  DEF_DELOAD_DUR,
} from '../../src/phases.js';

const todayIso = () => new Date().toISOString().slice(0, 10);

// «inviata il 30 nov»: si segna da sola esportando il PDF di quella scheda; qui si toglie o si mette a mano
function SentChip({ plan, w, dispatch, small }) {
  const d = sentOf(plan)[w];
  return d ? (
    <button
      type="button"
      className={cx('sent-chip', 'on', small && 'sm')}
      onClick={() => dispatch({ type: 'phase.sent', w, date: null })}
      title="Consegnata al paziente. Clic per togliere il segno"
      data-sent={w}
    >
      <Icon n="check" s={12} /> inviata {fmtDay(d, false)}
    </button>
  ) : (
    <button
      type="button"
      className={cx('sent-chip', small && 'sm')}
      onClick={() => dispatch({ type: 'phase.sent', w, date: todayIso() })}
      title="Segna come consegnata al paziente oggi (succede da solo quando esporti il PDF di questa scheda)"
      data-sent={w}
    >
      segna inviata
    </button>
  );
}

// a che punto è il programma: ultima scheda inviata e «Passa alla prossima scheda»
function Progress({ plan, passNext }) {
  const pr = progressOf(plan, todayIso());
  if (!pr.last) return null;
  return (
    <div className={cx('prog-pr', pr.done && 'done')} data-prog-progress>
      <Icon n={pr.done ? 'check' : 'right'} s={14} />
      <span>{pr.text}</span>
      {pr.next && passNext && (
        <button type="button" className="btn sm primary" onClick={passNext} data-pass-next>
          Passa alla prossima scheda <Icon n="right" s={13} />
        </button>
      )}
    </div>
  );
}

// durata: numero + settimane/mesi. Il numero si conferma uscendo dalla casella o con Invio
export function DurInput({ value, onChange, label = 'Durata', own }) {
  const [n, setN] = useState(String(value.n));
  useEffect(() => setN(String(value.n)), [value.n]);
  const commit = () => {
    const v = Math.round(Number(String(n).replace(',', '.')));
    if (!Number.isFinite(v) || v < 1) {
      setN(String(value.n));
      return;
    }
    if (v !== value.n) onChange(normDur({ n: v, u: value.u }));
  };
  return (
    <span className={cx('dur', own && 'own')} data-dur>
      <input
        className="inp dur-n"
        type="number"
        min={1}
        max={value.u === 'm' ? 24 : 104}
        inputMode="numeric"
        value={n}
        aria-label={`${label}: quante`}
        onChange={(e) => setN(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <select
        className="sel dur-u"
        value={value.u}
        aria-label={`${label}: settimane o mesi`}
        onChange={(e) => onChange(normDur({ n: value.n, u: e.target.value }))}
      >
        <option value="w">{value.n === 1 ? 'settimana' : 'settimane'}</option>
        <option value="m">{value.n === 1 ? 'mese' : 'mesi'}</option>
      </select>
    </span>
  );
}

// togliere una scheda: se ha modifiche, note o carichi si chiede prima
const askRemove = (plan, w, confirm, dispatch) => {
  const ph = phaseOf(plan, w);
  const go = () => dispatch(w === 'D' ? { type: 'param', key: 'deload', value: false } : { type: 'phase.delLast' });
  if (!phaseHasData(plan, w)) {
    go();
    return;
  }
  confirm({
    title: `Togliere «${ph.label}»?`,
    body: `«${ph.label}» ha modifiche fatte solo lì, note o carichi registrati: togliendola si perdono. Le altre schede non cambiano.`,
    yes: 'Togli',
    onYes: go,
  });
};

export function ProgramCard({ plan, dispatch, confirm, protoEdit, progSig, goTo, passNext }) {
  // «‹ Programma» da una scheda: il riquadro si porta in vista
  useEffect(() => {
    if (!progSig) return;
    setTimeout(() => {
      const el = document.querySelector('[data-prog]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 30);
  }, [progSig]);
  const pr = protoEdit ? { last: '' } : progressOf(plan, todayIso());
  const p = plan.params;
  const weekly = isWeekly(p);
  const sum = programSummary(plan);
  const list = sum.list;
  const now = protoEdit ? '' : phaseAt(plan, todayIso());
  const nLoad = list.filter((x) => !x.deload).length;
  const cv = plan.clientView || {};
  const defDur = normDur(p.dur, DEF_DUR);
  const setDur = (ph, d) => {
    const def = ph.deload ? normDur(p.deloadDur, DEF_DELOAD_DUR) : defDur;
    dispatch({ type: 'phase.set', w: ph.w, patch: { dur: sameDur(d, def) ? null : d } });
  };
  return (
    <section className="gp prog open" data-prog data-tour="e-prog">
      <div className="gp-h static">
        <span className="gp-t">
          <h2>{weekly ? 'Settimane del programma' : 'Schede e durata'}</h2>
          <span className="sub">
            {weekly
              ? 'Il programma va settimana per settimana: ogni settimana ha i suoi valori.'
              : 'Quante schede, quanto dura ciascuna e quando comincia il programma. Il paziente vede la durata solo se lo scegli.'}
          </span>
        </span>
        <span className="gp-s" data-prog-sum>
          {pr.last ? `${sum.text.split(' · ')[0]} · ${pr.text}` : sum.text}
        </span>
      </div>
      <div className="gp-b prog-b">
        {!protoEdit && <Progress plan={plan} passNext={passNext} />}
        <div className="prog-top">
          <div className="prog-f">
            <span className="lbl">Come dividi il programma</span>
            <Seg
              small
              label="Come dividi il programma"
              value={weekly ? 'settimane' : 'schede'}
              onChange={(v) =>
                dispatch({ type: 'param', key: 'split', value: v === 'settimane' ? 'settimane' : undefined })
              }
              options={[
                { v: 'schede', l: 'In schede (settimane o mesi)' },
                { v: 'settimane', l: 'Settimana per settimana' },
              ]}
            />
          </div>
          {!protoEdit && (
            <label className="prog-f">
              <span className="lbl">Inizio</span>
              <input
                className="inp"
                type="date"
                value={plan.start || plan.date || ''}
                aria-label="Inizio del programma"
                data-prog-start
                onChange={(e) =>
                  dispatch({
                    type: 'plan',
                    patch: { start: e.target.value && e.target.value !== plan.date ? e.target.value : undefined },
                  })
                }
              />
            </label>
          )}
          {!weekly && (
            <div className="prog-f">
              <span className="lbl">Durata di ogni scheda</span>
              <DurInput
                value={defDur}
                label="Durata di ogni scheda"
                onChange={(d) => dispatch({ type: 'param', key: 'dur', value: sameDur(d, DEF_DUR) ? undefined : d })}
              />
            </div>
          )}
        </div>
        <div
          className="prog-list"
          role="table"
          aria-label={weekly ? 'Settimane del programma' : 'Schede del programma'}
        >
          {list.map((ph) => {
            const lastLoad = !ph.deload && ph.n === nLoad && nLoad > 1;
            return (
              <div
                key={ph.w}
                className={cx('prog-r', ph.deload && 'dl', now === ph.w && 'now')}
                role="row"
                data-phase={ph.w}
              >
                <span className="prog-k" aria-hidden="true">
                  {ph.deload ? <Icon n="reset" s={13} /> : ph.w}
                </span>
                <TextCommit
                  multiline={false}
                  className="prog-name"
                  value={ph.name}
                  placeholder={phaseOf({ params: p }, ph.w).label}
                  aria-label={`Nome di ${ph.label}`}
                  onCommit={(v) => dispatch({ type: 'phase.set', w: ph.w, patch: { name: v } })}
                />
                {weekly ? (
                  <span className="prog-dur1">1 settimana</span>
                ) : (
                  <DurInput
                    value={ph.dur}
                    own={ph.own}
                    label={`Durata di ${ph.label}`}
                    onChange={(d) => setDur(ph, d)}
                  />
                )}
                <span className="prog-d">
                  {ph.start ? fmtSpan(ph.start, ph.end) : ''}
                  {now === ph.w && <b className="prog-now">in corso</b>}
                </span>
                <span className="prog-s">
                  {!protoEdit && <SentChip plan={plan} w={ph.w} dispatch={dispatch} small />}
                </span>
                <button
                  type="button"
                  className="btn sm ghost prog-open"
                  onClick={() => goTo && goTo('weeks', ph.w)}
                  title={`Apri ${phaseInText(ph)} nella Progressione per vederla o cambiarla solo lì`}
                  data-phase-open={ph.w}
                >
                  Apri <Icon n="right" s={13} />
                </button>
                <span className="prog-x">
                  {(lastLoad || ph.deload) && (
                    <button
                      type="button"
                      className="iconbtn"
                      title={ph.deload ? 'Togli lo scarico finale' : `Togli ${ph.label}`}
                      aria-label={`Togli ${ph.label}`}
                      onClick={() => askRemove(plan, ph.w, confirm, dispatch)}
                      data-phase-del={ph.w}
                    >
                      <Icon n="trash" s={14} />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <div className="prog-add">
          <button
            type="button"
            className="btn sm"
            onClick={() => dispatch({ type: 'phase.add' })}
            disabled={nLoad >= 24}
            data-phase-add
          >
            <Icon n="plus" s={13} /> {weekly ? 'Aggiungi settimana' : 'Aggiungi scheda'}
          </button>
          {!p.deload && (
            <button
              type="button"
              className="btn sm"
              onClick={() => dispatch({ type: 'param', key: 'deload', value: true })}
              data-phase-deload
            >
              <Icon n="plus" s={13} /> Scarico finale
            </button>
          )}
          {!protoEdit && (
            <label className="chk prog-pdf" title="Sotto il titolo di ogni scheda, nel PDF e nella Consegna">
              <input
                type="checkbox"
                checked={!!cv.showPhaseDur}
                onChange={(e) => dispatch({ type: 'cv', patch: { showPhaseDur: e.target.checked } })}
                data-prog-pdf
              />{' '}
              Mostra durata e date al paziente
            </label>
          )}
        </div>
        <p className="hint small">
          {weekly
            ? 'Ogni settimana ha ripetizioni, recuperi e RIR dalla progressione del tipo di esercizio; li vedi e li correggi nel passo 3 · Progressione.'
            : 'Da una scheda all’altra ripetizioni, recuperi e RIR seguono la progressione del tipo di esercizio. Vuoi gli stessi valori per tutto il periodo? Tieni una scheda sola, oppure scrivili nel passo 2 · Sedute: valgono per tutte le schede.'}{' '}
          I valori di una sola scheda si cambiano nel passo 3 · Progressione.
        </p>
      </div>
    </section>
  );
}

// intestazione della scheda aperta nella pagina «Schede»: nome, durata, date
export function PhaseHead({ plan, w, dispatch, confirm, protoEdit, toProgram, passNext }) {
  const ph = phaseList(plan).find((x) => x.w === w) || phaseOf(plan, w);
  const p = plan.params;
  const weekly = isWeekly(p);
  const nLoad = Math.max(1, Number(p.weeks) || 1);
  const canDel = w === 'D' || (Number(w) === nLoad && nLoad > 1);
  const now = !protoEdit && phaseAt(plan, todayIso()) === w;
  const def = ph.deload ? normDur(p.deloadDur, DEF_DELOAD_DUR) : normDur(p.dur, DEF_DUR);
  return (
    <div className={cx('ph-head', ph.deload && 'dl')} data-phase-head={w}>
      {toProgram && (
        <button
          type="button"
          className="btn sm ghost ph-back"
          onClick={toProgram}
          title="Torna a «Schede e durata» nel passo 1 · Programma"
          data-to-program
        >
          <Icon n="left" s={13} /> Programma
        </button>
      )}
      <TextCommit
        multiline={false}
        className="ph-name"
        value={ph.name}
        placeholder={phaseOf({ params: p }, w).label}
        aria-label="Nome della scheda"
        onCommit={(v) => dispatch({ type: 'phase.set', w, patch: { name: v } })}
      />
      {weekly ? (
        <span className="ph-dur1">1 settimana</span>
      ) : (
        <DurInput
          value={ph.dur}
          own={ph.own}
          label="Durata della scheda"
          onChange={(d) => dispatch({ type: 'phase.set', w, patch: { dur: sameDur(d, def) ? null : d } })}
        />
      )}
      {ph.start && <span className="ph-dates">{fmtSpan(ph.start, ph.end)}</span>}
      {now && <b className="prog-now">in corso</b>}
      {!protoEdit && <SentChip plan={plan} w={w} dispatch={dispatch} />}
      <span className="sp" />
      {!protoEdit && passNext && progressOf(plan, todayIso()).last === w && progressOf(plan, todayIso()).next && (
        <button type="button" className="btn sm primary" onClick={passNext} data-pass-next>
          Passa a {phaseInText(phaseOf(plan, progressOf(plan, todayIso()).next))} <Icon n="right" s={13} />
        </button>
      )}
      {canDel && (
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => askRemove(plan, w, confirm, dispatch)}
          data-phase-del={w}
        >
          <Icon n="trash" s={13} />{' '}
          {w === 'D' ? 'Togli lo scarico' : `Togli ${weekly ? 'questa settimana' : 'questa scheda'}`}
        </button>
      )}
    </div>
  );
}

export const durText = (ph) => (ph && ph.dur ? fmtPhaseDur(ph.dur) : '');
