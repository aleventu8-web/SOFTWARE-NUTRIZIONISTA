// Scheda automatica: sedute dai parametri (giorni, struttura, volume, durata, attrezzatura, priorità) e dai limiti del paziente.
import fs from 'node:fs';
import {
  normAuto,
  buildSessions,
  planFromAuto,
  structureOf,
  weeklySets,
  equipOf,
  summaryOf,
  extraSession,
  GOALS,
  SPLITS,
  EQUIP_PRESETS,
  DEFAULT_AUTO,
} from '../schede-allenamento/src/autoplan.js';
import {
  libMap,
  resolveWeek,
  weekList,
  weekVolume,
  MUSCLES,
  LEVELS,
  sessionMinutes,
} from '../schede-allenamento/src/engine.js';
import { exerciseFlags, LIMIT_NOW } from '../src/constraints.js';

const rd = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const LIB = rd('../schede-allenamento/data/library.json');
const PROT = rd('../schede-allenamento/data/protocols.json').protocols;
const lib = libMap(LIB);
let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const rolesOk = (p) => p.sessions.every((s) => s.blocks.every((b) => p.profiles.some((x) => x.id === b.role)));
const exsOf = (p) => p.sessions.flatMap((s) => s.blocks.filter((b) => b.type === 'ex'));
const base = PROT.find((p) => p.id === 'ul-4');
const mk = (o, extra = {}) =>
  planFromAuto({
    base,
    auto: o,
    who: { surname: 'Rossi', name: 'Mario', date: '2026-11-24' },
    text: {},
    libList: LIB,
    ...extra,
  });

// ---- parametri
const d = normAuto(null);
ok(d.days === 3 && d.split === 'auto' && d.equip.length === 6 && d.minutes === 60, 'parametri di partenza');
const w = normAuto({
  days: 9,
  goal: 'boh',
  split: 'x',
  equip: ['x'],
  priority: ['petto', 'dorso', 'spalle', 'glutei'],
  minutes: 33,
  level: 'dio',
  weeks: 99,
});
ok(
  w.days === 6 &&
    w.goal === 'ipertrofia' &&
    w.split === 'auto' &&
    w.equip.length === 6 &&
    w.priority.length === 3 &&
    w.minutes === 60 &&
    w.level === 'intermedio' &&
    w.weeks === 12 &&
    w.dur.n === 4 &&
    w.dur.u === 'w',
  'parametri non validi riportati a valori validi (al massimo 12 schede, durata di partenza 4 settimane)',
);
ok(
  [1, 2, 3, 4, 5, 6].every((n) => structureOf({ days: n }).sessions.length === n),
  'una seduta per ogni giorno scelto',
);
ok(
  structureOf({ days: 4 }).id === 'ul' &&
    structureOf({ days: 6 }).id === 'ppl' &&
    structureOf({ days: 5 }).id === 'pplul' &&
    structureOf({ days: 2 }).id === 'fullbody',
  'struttura automatica dai giorni',
);
ok(
  structureOf({ days: 6, split: 'ppl' })
    .sessions.map((s) => s.name)
    .join('|') === 'PUSH|PULL|LEGS|PUSH B|PULL B|LEGS B',
  'PPL a 6 giorni: due giri con nomi distinti',
);
const nm = structureOf({ days: 4, split: 'ul' }).sessions.map((s) => s.name);
ok(new Set(nm).size === 4, 'nomi delle sedute tutti diversi: ' + nm.join(', '));
ok(
  !structureOf({ days: 3, split: 'fullbody', core: false }).sessions.some((s) => s.muscles.includes('addome')),
  'senza core niente addome',
);
ok(
  weeklySets({ level: 'intermedio', volume: 'basso' }, 'petto') <
    weeklySets({ level: 'intermedio', volume: 'alto' }, 'petto'),
  'più volume = più serie',
);
ok(
  weeklySets({ level: 'intermedio', priority: ['petto'] }, 'petto') > weeklySets({ level: 'intermedio' }, 'petto'),
  'la priorità aumenta le serie del muscolo',
);
ok(
  weeklySets({ level: 'principiante' }, 'petto') <= weeklySets({ level: 'avanzato' }, 'petto'),
  'il livello alza il volume',
);
ok(
  equipOf({ name: 'Panca piana con bilanciere' }).includes('bilanciere') &&
    equipOf({ name: 'Curl con manubri' }).includes('manubri') &&
    equipOf({ name: 'Lat machine' }).includes('cavi') &&
    equipOf({ name: 'Plank' })[0] === 'corpo',
  'attrezzatura dedotta dal nome',
);
const eqs = (name, extra) =>
  equipOf({ name, ...extra })
    .sort()
    .join('+');
ok(
  eqs('Shoulder press da seduto con manubri') === 'manubri' &&
    eqs('Military press in piedi con bilanciere') === 'bilanciere' &&
    eqs('Chest press') === 'macchine' &&
    eqs('Leg press a 45 gradi') === 'macchine',
  '«press» da solo non vuol dire macchina: shoulder e military press con manubri o bilanciere',
);
ok(
  eqs('Calf raise a corpo libero') === 'corpo' &&
    eqs('Calf raise da seduto') === 'macchine' &&
    eqs('Leg curl con fitball') === 'corpo' &&
    eqs('Leg curl') === 'macchine',
  'calf raise e leg curl: macchina solo quando serve',
);
ok(
  eqs('Pushdown tricipiti con elastico') === 'elastici' &&
    eqs('Face pull') === 'cavi' &&
    eqs('Face pull con elastico') === 'elastici' &&
    eqs('Pulley con barra') === 'cavi',
  'pushdown e face pull: cavi, oppure solo elastico',
);
ok(
  [...lib.values()].filter((e) => e.auto === false).length >= 8,
  'esercizi di recupero (cuffia, isometrie per i tendini) esclusi dalla scheda automatica: «auto: false»',
);
ok(
  eqs('Landmine press') === 'bilanciere' &&
    eqs('Rack pull') === 'bilanciere' &&
    eqs('Alzate posteriori da seduto', { eq: ['manubri'] }) === 'manubri',
  'landmine e rack pull: bilanciere; attrezzatura scritta a mano (eq) vince sul nome',
);

// ---- tutte le combinazioni principali
let combos = 0,
  fail = [];
for (const goal of GOALS.map((g) => g.id))
  for (const days of [1, 2, 3, 4, 5, 6])
    for (const level of ['principiante', 'intermedio', 'avanzato'])
      for (const equip of ['palestra', 'casa']) {
        combos++;
        const a = { goal, days, level, equip: EQUIP_PRESETS[equip], minutes: 60, volume: 'medio' };
        const p = mk(a);
        const ex = exsOf(p);
        const issues = [];
        if (p.sessions.length !== days) issues.push('sedute');
        if (!p.sessions.every((s) => s.blocks.length >= 3)) issues.push('sedute troppo corte');
        if (!ex.every((b) => lib.has(b.exId))) issues.push('esercizio non in libreria');
        if (!rolesOk(p)) issues.push('ruolo senza profilo');
        const maxLv = { principiante: 1, intermedio: 2, avanzato: 3 }[level];
        if (!ex.every((b) => lib.get(b.exId).lv <= maxLv)) issues.push('livello');
        if (equip === 'casa' && !ex.every((b) => equipOf(lib.get(b.exId)).every((q) => EQUIP_PRESETS.casa.includes(q))))
          issues.push('attrezzatura');
        if (!p.sessions.every((s) => new Set(s.blocks.map((b) => b.exId)).size === s.blocks.length))
          issues.push('esercizio doppio nella seduta');
        if (ex.some((b) => lib.get(b.exId).auto === false)) issues.push('esercizio di recupero proposto in automatico');
        const wk = resolveWeek(p, '1', lib);
        if (!wk.sessions.every((s) => s.rows.length && s.minutes > 10)) issues.push('settimana non calcolabile');
        if (issues.length) fail.push(`${goal}/${days}/${level}/${equip}: ${issues.join(', ')}`);
      }
ok(
  fail.length === 0,
  `${combos} combinazioni: sedute, livelli, attrezzatura, ruoli, settimane calcolabili${fail.length ? ' — ' + fail.slice(0, 4).join(' ; ') : ''}`,
);

// ---- durata
const durs = {};
for (const m of [30, 45, 60, 90]) {
  const p = mk({ days: 3, minutes: m, volume: 'alto', level: 'avanzato' });
  const wk = resolveWeek(p, '1', lib);
  durs[m] = Math.max(...wk.sessions.map((s) => s.minutes));
}
ok(
  durs[30] < durs[60] && durs[60] <= 90 && durs[30] <= 50,
  'la durata scelta limita la seduta: ' +
    JSON.stringify(Object.fromEntries(Object.entries(durs).map(([k, v]) => [k, Math.round(v)]))),
);

// ---- volume reale vs richiesto
{
  const p = mk({ days: 4, level: 'intermedio', volume: 'medio', minutes: 90 });
  const wk = resolveWeek(p, '1', lib);
  const v = weekVolume({ sessions: wk.sessions }, lib, p.params).vol;
  const [lo, hi] = LEVELS.intermedio.range;
  const big = ['petto', 'dorso', 'quadricipiti', 'ischiocrurali', 'spalle'];
  ok(
    big.every((m) => v[m].frac >= lo * 0.6 && v[m].frac <= hi * 1.4),
    'serie settimanali dei grandi gruppi vicine alla fascia del livello: ' +
      big.map((m) => `${m} ${v[m].frac}`).join(', '),
  );
  const pp = mk({ days: 4, level: 'intermedio', volume: 'medio', minutes: 90, priority: ['spalle'] });
  const v2 = weekVolume({ sessions: resolveWeek(pp, '1', lib).sessions }, lib, pp.params).vol;
  ok(v2.spalle.direct >= v.spalle.direct, 'la priorità sulle spalle non le riduce');
}

// ---- limiti del paziente
{
  const lim = { spalla: LIMIT_NOW, ginocchio: LIMIT_NOW };
  const flagsOf = (e) => exerciseFlags(e, lim, [], '');
  const p = mk({ days: 4, level: 'avanzato' }, { flagsOf });
  const hard = exsOf(p).filter((b) => flagsOf(lib.get(b.exId)).some((f) => f.level === 'hard'));
  ok(hard.length === 0, 'nessun esercizio sconsigliato per dolore attuale (spalla e ginocchio)');
  const free = exsOf(mk({ days: 4, level: 'avanzato' })).filter((b) =>
    flagsOf(lib.get(b.exId)).some((f) => f.level === 'hard'),
  );
  ok(free.length >= 1, 'senza limiti quegli esercizi sarebbero entrati (il filtro serve): ' + free.length);
}

// ---- varietà e ripetibilità
{
  const a = { days: 4, split: 'ul', level: 'intermedio' };
  const p1 = mk(a),
    p2 = mk(a);
  ok(
    JSON.stringify(p1.sessions.map((s) => s.blocks.map((b) => [b.exId, b.sets, b.role]))) ===
      JSON.stringify(p2.sessions.map((s) => s.blocks.map((b) => [b.exId, b.sets, b.role]))),
    'stessi parametri = stessa scheda',
  );
  const [ua, , ub] = p1.sessions;
  const same = ua.blocks.filter((b) => ub.blocks.some((x) => x.exId === b.exId)).length;
  ok(
    same <= Math.ceil(ua.blocks.length / 2),
    `Upper A e Upper B non sono uguali (${same} esercizi in comune su ${ua.blocks.length})`,
  );
  ok(
    p1.sessions.every((s) => s.blocks.length <= 10),
    'seduta con al massimo 10 esercizi',
  );
}

// ---- piano completo
{
  const p = mk({ goal: 'forza', days: 3, weeks: 5, deload: false, scale: 'RPE', level: 'avanzato' });
  ok(
    p.params.weeks === 5 && p.params.deload === false && p.params.scale === 'RPE' && p.params.level === 'avanzato',
    'parametri del piano (schede, scarico, scala, livello)',
  );
  const p8 = mk({ weeks: 1, dur: { n: 8, u: 'w' } });
  ok(p8.params.weeks === 1 && p8.params.dur.n === 8, 'una scheda sola da 8 settimane');
  ok(
    weekList(p.params).length === 5 &&
      p.protocolId === 'auto' &&
      p.auto.goal === 'forza' &&
      p.client.surname === 'Rossi',
    'il piano ricorda i parametri e il cliente',
  );
  ok(p.sessions[0].blocks[0].role === 'pri610', 'forza: il primo esercizio ha il profilo a ripetizioni basse');
  const s = summaryOf(p, lib);
  ok(s.exercises > 8 && s.minutes.length === 3, 'riepilogo: esercizi e minuti per seduta');
  const sal = mk({ goal: 'salute', days: 2, level: 'base' });
  ok(
    exsOf(sal).every((b) => lib.get(b.exId).lv === 1),
    'salute con livello base: solo esercizi semplici',
  );
}
// ---- poco materiale
{
  const p = mk({ days: 3, equip: ['elastici'], minutes: 45 });
  ok(
    p.sessions.length === 3,
    'con la sola attrezzatura minima la scheda si crea comunque' +
      (p.autoNotes.length ? ` (avvisi: ${p.autoNotes.length})` : ''),
  );
}
// ---- seduta in più compilata in automatico
{
  const p = mk({ days: 3, split: 'fullbody', level: 'intermedio' });
  const before = p.sessions.length;
  const r = extraSession({ plan: p, libList: LIB, profiles: p.profiles });
  ok(r.session.blocks.length >= 3 && r.muscles.length >= 2, 'seduta extra con esercizi: ' + r.session.name);
  ok(
    r.session.blocks.every((b) => p.profiles.some((x) => x.id === b.role)),
    'seduta extra: ruoli validi',
  );
  const p2 = { ...p, sessions: [...p.sessions, r.session] };
  ok(
    p2.sessions.length === before + 1 &&
      weekList(p2.params).every((wk) => resolveWeek(p2, wk, lib).sessions.length === before + 1),
    'seduta extra: settimane calcolabili',
  );
  // con limite alla spalla non entrano esercizi vietati
  const flagsOf = (e) => exerciseFlags(e, { spalla: LIMIT_NOW }, [], 'intermedio');
  const r2 = extraSession({ plan: p, libList: LIB, flagsOf, profiles: p.profiles });
  ok(
    r2.session.blocks.every((b) => !flagsOf(lib.get(b.exId)).some((f) => f.level === 'hard')),
    'seduta extra: nessun esercizio vietato',
  );
  // una seconda seduta extra prende muscoli diversi/meno lavorati e non ripete la stessa
  const r3 = extraSession({ plan: p2, libList: LIB, profiles: p.profiles });
  ok(r3.session.blocks.length > 0 && r3.session.id !== r.session.id, 'seconda seduta extra generabile');
}
process.exit(bad ? 1 : 0);
