// Pezzi comuni alle pagine del programma di allenamento: parole «scheda/settimana», intervalli di schede, scelta del tipo
// di esercizio con il riassunto della sua progressione, settimana dei carichi, esercizio dal nome incollato.
import React from 'react';
import { makeMatcher, matchStatus } from '../../../src/fuzzy.js';
import { isWeekly } from '../../../src/phases.js';
import { profilesOf, getProfile, weekInfo, fmtRange, fmtRest, fmtRir, fmtDur } from '../engine.js';

export const TIERS = ['Principale', 'Secondario', 'Isolamento', 'Core', 'Cardio'];
export const defaultSetsFor = (role) =>
  String(role).startsWith('pri') ? 3 : role === 'core' || role === 'cardio' ? 1 : 2;
export const sameVal = (a, b) =>
  JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

// schede che usano la prima (0) o la seconda (1) serie di esercizi, es. "1–3" e "4–6"
export function weekRangeText(params, variant) {
  const ns = [];
  for (let n = 1; n <= params.weeks; n++) if (weekInfo(params, String(n)).variant === variant) ns.push(n);
  if (!ns.length) return '';
  const out = [];
  let a = ns[0];
  let b = ns[0];
  for (const n of ns.slice(1)) {
    if (n === b + 1) b = n;
    else {
      out.push(a === b ? String(a) : `${a}–${b}`);
      a = n;
      b = n;
    }
  }
  out.push(a === b ? String(a) : `${a}–${b}`);
  return out.join(', ');
}
export const weekTag = (w) => (w === 'D' ? 'scarico' : 'S' + w);
// parole dei testi: «scheda/schede» o, per i programmi settimana per settimana, «settimana/settimane» (src/phases.js)
export const words = (plan) => {
  const wk = isWeekly(plan.params);
  return {
    one: wk ? 'settimana' : 'scheda',
    all: wk ? 'settimane' : 'schede',
    abbr: wk ? 'sett.' : 'schede',
    page: wk ? 'Settimane' : 'Schede',
  };
};
// settimana dei carichi dentro la scheda aperta (una scheda di 8 settimane ha 8 sedute per ogni giorno di allenamento)
export const LogWeekCtx = React.createContext(null);

export function TypeSelect({ plan, value, onChange, className = 'rolesel' }) {
  const profiles = profilesOf(plan);
  const other = profiles.filter((p) => !TIERS.includes(p.tier));
  return (
    <select
      className={className}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Tipo di esercizio"
      title="Tipo di esercizio: decide come cambiano ripetizioni, recuperi e sforzo da una scheda all'altra"
    >
      {TIERS.map((t) => {
        const ps = profiles.filter((p) => p.tier === t);
        return ps.length ? (
          <optgroup key={t} label={t}>
            {ps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
      {other.length ? (
        <optgroup label="Altro">
          {other.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
      ) : null}
    </select>
  );
}

// come cambia un tipo di esercizio dalla prima all'ultima scheda del programma: «10–12 → 6–8 rip · 1′30″ → 2′ · RIR 3 → 1»
export function typeTrend(plan, role) {
  const prof = getProfile(plan, role);
  const n = Math.max(1, Number(plan.params.weeks) || 1);
  const a = prof.waves[weekInfo(plan.params, '1').idx] || prof.waves[0];
  const b = prof.waves[weekInfo(plan.params, String(n)).idx] || a;
  const arrow = (x, y, f) => (f(x) === f(y) ? f(x) : `${f(x)} → ${f(y)}`);
  if (prof.tier === 'Cardio') return arrow(a.reps, b.reps, fmtDur);
  const scale = plan.params.scale;
  const sets = (w) => (w.sets ? `${w.sets > 0 ? '+' : ''}${w.sets} serie` : 'serie di base');
  return [
    `${arrow(a.reps, b.reps, fmtRange)} rip`,
    arrow(a.rest, b.rest, fmtRest),
    `${scale} ${arrow(a.rir, b.rir, (r) => fmtRir(r, scale))}`,
    a.sets || b.sets ? arrow(a, b, sets) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

// esercizio della libreria dal nome incollato: uguale (senza maiuscole e accenti), poi il più simile se è abbastanza sicuro
const exMatchers = new WeakMap();
export function findExByName(lib, name) {
  const t = String(name || '').trim();
  if (!t || !lib) return null;
  let m = exMatchers.get(lib);
  if (!m) {
    m = makeMatcher([...lib.values()], (e) => [e.name]);
    exMatchers.set(lib, m);
  }
  const c = m.match(t, 3);
  return matchStatus(c) === 'none' ? null : c[0].item;
}
