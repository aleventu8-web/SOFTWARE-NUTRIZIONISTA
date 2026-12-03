// I quattro passi del programma di allenamento: 1 Programma (paziente, schede e durata, impostazioni, testi iniziali),
// 2 Sedute (esercizi e valori per tutte le schede), 3 Progressione (scheda per scheda), 4 Consegna (PDF e messaggio al paziente).
// StepBar sta sotto la barra in alto; StepHead apre ogni pagina; StepNav la chiude con «indietro» e «avanti».
// I nomi delle viste ('program', 'pro', 'weeks', 'patient') sono quelli di sempre: li usano lo Studio e i test.
import React from 'react';
import { Icon, cx } from '../ui.jsx';
import { isWeekly } from '../../../src/phases.js';

export function stepsOf(plan, protoEdit) {
  const wk = plan && isWeekly(plan.params);
  const all = [
    {
      v: 'program',
      n: 1,
      l: 'Programma',
      d: wk ? 'paziente, settimane, impostazioni' : 'paziente, schede e durata, impostazioni',
    },
    { v: 'pro', n: 2, l: 'Sedute', d: 'esercizi e valori di partenza' },
    { v: 'weeks', n: 3, l: 'Progressione', d: wk ? 'settimana per settimana' : 'scheda per scheda' },
    { v: 'patient', n: 4, l: 'Consegna', d: 'PDF e messaggio al paziente' },
  ];
  return protoEdit ? all.slice(0, 3) : all;
}

export function StepBar({ plan, view, onStep, protoEdit }) {
  const steps = stepsOf(plan, protoEdit);
  const cur = steps.findIndex((s) => s.v === view);
  return (
    <nav className="stepbar" aria-label="Passi del programma" data-tour="e-view">
      {steps.map((s, i) => (
        <React.Fragment key={s.v}>
          {i > 0 && (
            <span className="st-sep" aria-hidden="true">
              <Icon n="right" s={14} />
            </span>
          )}
          <button
            type="button"
            className={cx('st', s.v === view && 'on', i < cur && 'done')}
            onClick={() => onStep(s.v)}
            aria-current={s.v === view ? 'step' : undefined}
            data-step={s.v}
          >
            <span className="st-n">{s.n}</span>
            <span className="st-t">
              <b>{s.l}</b>
              <small>{s.d}</small>
            </span>
          </button>
        </React.Fragment>
      ))}
    </nav>
  );
}

export function StepHead({ plan, view, protoEdit, children }) {
  const s = stepsOf(plan, protoEdit).find((x) => x.v === view);
  if (!s) return null;
  return (
    <header className="step-h" data-step-head={view}>
      <span className="stepn">{s.n}</span>
      <div>
        <h1>{s.l}</h1>
        {children && <p>{children}</p>}
      </div>
    </header>
  );
}

export function StepNav({ plan, view, protoEdit, goTo }) {
  const steps = stepsOf(plan, protoEdit);
  const i = steps.findIndex((s) => s.v === view);
  const prev = i > 0 ? steps[i - 1] : null;
  const next = i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
  return (
    <div className="step-nav" data-step-nav>
      {prev ? (
        <button type="button" className="btn" onClick={() => goTo(prev.v)}>
          <Icon n="left" s={14} /> {prev.n} · {prev.l}
        </button>
      ) : (
        <span />
      )}
      {next && (
        <button type="button" className="btn primary" onClick={() => goTo(next.v)} data-step-next>
          Avanti: {next.n} · {next.l} <Icon n="right" s={14} />
        </button>
      )}
    </div>
  );
}
