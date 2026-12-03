// Vincoli dell'anamnesi nelle schede: segnalazioni sugli esercizi in base a infortuni e condizioni del cliente.
// Sono indicazioni di supporto (dal nome e dal muscolo dell'esercizio): la valutazione resta del professionista.
import React, { createContext, useContext, useMemo } from 'react';
import { exerciseFlags, exerciseAlternatives, ZONES } from '../../src/constraints.js';
import { host } from './embed.js';
import { GRAPH } from './data.js';
import { Icon, Chip } from './ui.jsx';

export const ConsCtx = createContext(null);
export const useCons = () => useContext(ConsCtx);

// {cons, name, flagsOf(ex)} per il cliente della scheda aperta; null se non c'è nulla da segnalare per l'allenamento
export function useConsValue(cons, name) {
  return useMemo(() => {
    if (!cons) return null;
    const flagsOf = (ex) => (cons.train ? exerciseFlags(ex, cons.limits, cons.conds, cons.level) : []);
    // le alternative partono dalle varianti vicine nella catena di progressione (più facili per prime), poi dallo stesso lavoro muscolare
    const alternatives = (ex, all, n) =>
      exerciseAlternatives(ex, all, cons.limits, cons.conds, n, cons.level, ex ? GRAPH.near(ex.id, 6) : []);
    return { cons, name, flagsOf, alternatives };
  }, [cons, name]);
}
export const worstOf = (flags) => (flags.some((f) => f.level === 'hard') ? 'hard' : flags.length ? 'soft' : null);
const zoneWord = (z) =>
  ((ZONES.find((x) => x.id === z) || {}).label || z).toLowerCase().replace(/ \(.*/, '').replace(/ \/.*/, '');
export const flagLabel = (flags) => [...new Set(flags.map((f) => zoneWord(f.zone)))].slice(0, 2).join(', ');

// pallino accanto al nome dell'esercizio
export function FlagChip({ flags, onClick }) {
  if (!flags || !flags.length) return null;
  const w = worstOf(flags);
  return (
    <Chip
      tone={w === 'hard' ? 'flag-hard' : 'flag-soft'}
      title={flags.map((f) => f.why).join(' · ') + (onClick ? " — clic per scegliere un'alternativa" : '')}
      onClick={onClick}
    >
      <Icon n="alert" s={11} /> {w === 'hard' ? 'Sconsigliato' : 'Da valutare'}: {flagLabel(flags)}
    </Chip>
  );
}

// tutti gli esercizi usati in un programma (anche nel secondo gruppo di schede e nelle eccezioni)
export function exIdsOfPlan(plan) {
  const seen = new Set();
  (function walk(x) {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      if (typeof x.exId === 'string' && x.exId) seen.add(x.exId);
      if (typeof x.exId2 === 'string' && x.exId2) seen.add(x.exId2);
      for (const v of Object.values(x)) walk(v);
    }
  })(plan && plan.sessions);
  return [...seen];
}

// riquadro sopra la scheda: cosa dice l'anamnesi e quali esercizi della scheda vanno rivisti
export function ConsBar({ plan, lib }) {
  const cx = useCons();
  const rows = useMemo(() => {
    if (!cx || !cx.cons.train) return [];
    return exIdsOfPlan(plan)
      .map((id) => lib.get(id))
      .filter(Boolean)
      .map((e) => ({ e, f: cx.flagsOf(e) }))
      .filter((x) => x.f.length)
      .sort((a, b) => (worstOf(a.f) === worstOf(b.f) ? 0 : worstOf(a.f) === 'hard' ? -1 : 1));
  }, [cx, plan, lib]);
  if (!cx) return null;
  const { cons, name } = cx;
  const first = name.split(' ').slice(1).join(' ') || name;
  const open = () => {
    const h = host();
    if (h && h.openAnamnesi) h.openAnamnesi(name);
  };
  const zones = cons.items.filter(
    (i) =>
      i.kind === 'zone' ||
      (i.kind === 'cond' && ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza'].includes(i.id)),
  );
  const parts = [...zones.map((z) => z.label), ...(cons.level === 'principiante' ? ['livello principiante'] : [])];
  if (!cons.checked)
    return (
      <div className="cons-bar none" role="status" data-cons="none">
        <Icon n="alert" s={15} />
        <span>
          <b>Anamnesi non compilata.</b> Infortuni e limitazioni di {first} non sono stati verificati.
        </span>
        <button type="button" className="btn sm" onClick={open} data-open-anam>
          Compila l'anamnesi
        </button>
      </div>
    );
  if (!cons.train) return null;
  const hard = rows.filter((r) => worstOf(r.f) === 'hard').length;
  return (
    <div
      className={'cons-bar ' + (hard ? 'bad' : rows.length ? 'warn' : 'ok')}
      role="status"
      data-cons={hard ? 'bad' : rows.length ? 'warn' : 'ok'}
    >
      <Icon n={rows.length ? 'alert' : 'check'} s={15} />
      <div className="cb-t">
        <span>
          <b>Anamnesi di {first}:</b> {parts.join(' · ')}.
        </span>
        {rows.length > 0 ? (
          <span>
            {rows.length === 1 ? '1 esercizio da rivedere' : `${rows.length} esercizi da rivedere`}:{' '}
            {rows
              .slice(0, 6)
              .map((r) => r.e.name)
              .join(', ')}
            {rows.length > 6 ? '…' : ''}. Clic sul segnale accanto al nome per scegliere un'alternativa.
          </span>
        ) : (
          <span>Nessun esercizio della scheda è segnalato per questa anamnesi.</span>
        )}
      </div>
      <button type="button" className="btn sm" onClick={open} data-open-anam>
        Apri anamnesi
      </button>
    </div>
  );
}
