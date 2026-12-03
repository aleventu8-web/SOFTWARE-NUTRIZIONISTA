// Scheda automatica: costruisce le sedute di un piano a partire da parametri (obiettivo, livello, giorni a settimana, struttura,
// volume, durata, attrezzatura, priorità) e dai limiti del paziente. Puro: nessuna dipendenza dal DOM.
//
// Principio: il programma propone, il professionista decide. Il risultato è una scheda normale, tutta modificabile.
// Le regole sono punti di partenza indicativi (serie per muscolo a settimana dal livello; frequenza dalla struttura) e NON sono
// un protocollo clinico. L'attrezzatura è dedotta dal NOME dell'esercizio: è una stima.
import { normDur, sameDur, DEF_DUR } from '../../src/phases.js';
import {
  MUSCLES,
  LEVELS,
  DEFAULT_PARAMS,
  targetsForLevel,
  uid,
  clone,
  newExBlock,
  newPlanFromProtocol,
  sessionMinutes,
} from './engine.js';

// ============================================================== catalogo dei parametri
export const GOALS = [
  { id: 'ipertrofia', label: 'Massa muscolare (ipertrofia)', hint: 'ripetizioni medie, volume alto' },
  { id: 'forza', label: 'Forza', hint: 'multiarticolari con ripetizioni basse' },
  { id: 'ricomposizione', label: 'Ricomposizione corporea', hint: 'come l’ipertrofia, più lavoro per i grandi gruppi' },
  { id: 'salute', label: 'Salute e benessere', hint: 'tutto il corpo, volume contenuto, esercizi semplici' },
  { id: 'dimagrimento', label: 'Dimagrimento', hint: 'tutto il corpo, ripetizioni più alte, recuperi più brevi' },
];
export const SPLITS = [
  { id: 'auto', label: 'Scelta automatica (dai giorni a settimana)' },
  { id: 'fullbody', label: 'Full body', hint: 'tutto il corpo a ogni seduta' },
  { id: 'ulfb', label: 'Upper / Lower + Full body', hint: '3 sedute' },
  { id: 'ul', label: 'Upper / Lower', hint: 'parte alta e parte bassa alternate' },
  { id: 'ppl', label: 'Push / Pull / Legs', hint: 'spinta, trazione, gambe' },
  { id: 'pplul', label: 'Push / Pull / Legs + Upper / Lower', hint: '5 sedute' },
  { id: 'bro', label: 'Un gruppo per seduta (split classico)', hint: 'petto, dorso, gambe, spalle, braccia' },
];
export const VOLUMES = [
  { id: 'basso', label: 'Basso', at: 0 },
  { id: 'medio', label: 'Medio', at: 0.5 },
  { id: 'alto', label: 'Alto', at: 1 },
];
export const EQUIP = [
  { id: 'bilanciere', label: 'Bilanciere' },
  { id: 'manubri', label: 'Manubri' },
  { id: 'cavi', label: 'Cavi' },
  { id: 'macchine', label: 'Macchine' },
  { id: 'elastici', label: 'Elastici' },
  { id: 'corpo', label: 'Corpo libero' },
];
export const EQUIP_PRESETS = {
  palestra: ['bilanciere', 'manubri', 'cavi', 'macchine', 'elastici', 'corpo'],
  casa: ['manubri', 'elastici', 'corpo'],
  minimo: ['elastici', 'corpo'],
};
export const DURATIONS = [30, 45, 60, 75, 90];
export const DEFAULT_AUTO = {
  goal: 'ipertrofia',
  level: 'intermedio',
  days: 3,
  split: 'auto',
  minutes: 60,
  volume: 'medio',
  equip: EQUIP_PRESETS.palestra,
  priority: [],
  core: true,
  weeks: 6,
  deload: true,
  scale: 'RIR',
  dur: { n: 4, u: 'w' },
};

// normalizza qualunque cosa (file vecchi, campi mancanti) in parametri validi
export function normAuto(a) {
  const x = { ...DEFAULT_AUTO, ...(a && typeof a === 'object' ? a : {}) };
  const one = (v, list, d) => (list.some((l) => l.id === v) ? v : d);
  x.goal = one(x.goal, GOALS, DEFAULT_AUTO.goal);
  x.split = one(x.split, SPLITS, 'auto');
  x.volume = one(x.volume, VOLUMES, 'medio');
  x.level = LEVELS[x.level] ? x.level : 'intermedio';
  x.days = Math.min(6, Math.max(1, parseInt(x.days, 10) || 3));
  x.minutes = DURATIONS.includes(parseInt(x.minutes, 10)) ? parseInt(x.minutes, 10) : 60;
  x.equip = Array.isArray(x.equip) ? x.equip.filter((e) => EQUIP.some((q) => q.id === e)) : [];
  if (!x.equip.length) x.equip = EQUIP_PRESETS.palestra;
  x.priority = Array.isArray(x.priority) ? x.priority.filter((m) => MUSCLES.some((q) => q.id === m)).slice(0, 3) : [];
  x.core = x.core !== false;
  x.weeks = Math.min(12, Math.max(1, parseInt(x.weeks, 10) || 6)); // quante schede
  x.dur = normDur(x.dur, DEF_DUR); // quanto dura ognuna
  x.deload = x.deload !== false;
  x.scale = x.scale === 'RPE' ? 'RPE' : 'RIR';
  return x;
}

// ============================================================== struttura delle sedute
// ogni seduta: nome e muscoli (in ordine di importanza: i grandi gruppi per primi)
const UP = ['petto', 'dorso', 'spalle', 'bicipiti', 'tricipiti'];
const LOW = ['quadricipiti', 'ischiocrurali', 'glutei', 'polpacci', 'addome'];
const FB = ['quadricipiti', 'petto', 'dorso', 'ischiocrurali', 'spalle', 'glutei', 'bicipiti', 'tricipiti', 'addome'];
const FB_B = ['ischiocrurali', 'dorso', 'petto', 'quadricipiti', 'glutei', 'spalle', 'tricipiti', 'bicipiti', 'addome'];
const TEMPLATES = {
  fullbody: [
    ['FULL BODY A', FB],
    ['FULL BODY B', FB_B],
    ['FULL BODY C', FB],
  ],
  ulfb: [
    ['UPPER', UP],
    ['LOWER', LOW],
    ['FULL BODY', FB],
  ],
  ul: [
    ['UPPER A', UP],
    ['LOWER A', LOW],
    ['UPPER B', UP],
    ['LOWER B', LOW],
  ],
  ppl: [
    ['PUSH', ['petto', 'spalle', 'tricipiti']],
    ['PULL', ['dorso', 'bicipiti']],
    ['LEGS', LOW],
  ],
  pplul: [
    ['PUSH', ['petto', 'spalle', 'tricipiti']],
    ['PULL', ['dorso', 'bicipiti']],
    ['LEGS', LOW],
    ['UPPER', UP],
    ['LOWER', LOW],
  ],
  bro: [
    ['PETTO E TRICIPITI', ['petto', 'tricipiti']],
    ['DORSO E BICIPITI', ['dorso', 'bicipiti']],
    ['GAMBE', ['quadricipiti', 'ischiocrurali', 'glutei', 'polpacci']],
    ['SPALLE E ADDOME', ['spalle', 'addome']],
    ['BRACCIA', ['bicipiti', 'tricipiti', 'polpacci']],
  ],
};
// struttura suggerita per i giorni a settimana
export const autoSplit = (days) =>
  days <= 2 ? 'fullbody' : days === 3 ? 'fullbody' : days === 4 ? 'ul' : days === 5 ? 'pplul' : 'ppl';
export function structureOf(auto) {
  const a = normAuto(auto);
  const id = a.split === 'auto' ? autoSplit(a.days) : a.split;
  const tpl = TEMPLATES[id];
  const out = [];
  // ppl con 6 giorni = due giri; le altre strutture si ripetono ciclicamente fino ai giorni scelti
  for (let i = 0; i < a.days; i++) {
    const [name, muscles] = tpl[i % tpl.length];
    const round = Math.floor(i / tpl.length);
    out.push({
      name:
        round > 0 && tpl.length < a.days && tpl.some(([n]) => n === name) && ['ppl', 'ul'].includes(id)
          ? `${name} ${round === 1 ? 'B' : 'C'}`
          : name,
      muscles: a.core ? muscles : muscles.filter((m) => m !== 'addome'),
    });
  }
  // se una struttura a gruppi non compare mai (es. due giorni di split classico) non c'è nulla da fare: resta com'è
  return { id, sessions: out };
}

// ============================================================== volume
const LV_NUM = { base: 1, principiante: 1, intermedio: 2, avanzato: 3 };
// serie dirette per muscolo a settimana, dal livello e dal volume scelto (dentro la fascia del livello)
export function weeklySets(auto, muscle) {
  const a = normAuto(auto);
  const [lo, hi] = LEVELS[a.level].range;
  const v = VOLUMES.find((x) => x.id === a.volume).at;
  let t = lo + (hi - lo) * v;
  if (a.goal === 'salute' || a.goal === 'dimagrimento') t = lo + (hi - lo) * Math.min(v, 0.5);
  if (['addome', 'polpacci', 'trapezi', 'avambracci', 'adduttori'].includes(muscle)) t = Math.max(3, t * 0.6);
  if (['bicipiti', 'tricipiti'].includes(muscle)) t *= 0.85; // le braccia lavorano già come secondari nei multiarticolari
  if (a.priority.includes(muscle)) t *= 1.25;
  if (a.goal === 'ricomposizione' && ['quadricipiti', 'dorso', 'petto', 'glutei', 'ischiocrurali'].includes(muscle))
    t *= 1.1;
  return Math.max(2, Math.round(t));
}

// ============================================================== attrezzatura (stimata dal nome)
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
// ex.eq (facoltativo) = attrezzatura scritta a mano, per i nomi che non la dicono («Alzate posteriori da seduto» si fa con i manubri)
export function equipOf(ex) {
  if (ex && Array.isArray(ex.eq) && ex.eq.length) return [...new Set(ex.eq)];
  const n = norm(ex.name);
  const out = new Set();
  const band = /elastic/.test(n);
  if (band) out.add('elastici');
  if (/bilanciere|safety bar|t-bar|v bar|smith|multipower|trap bar|landmine|rack pull|push press|pendlay/.test(n))
    out.add('bilanciere');
  if (/manubri|manubrio|kettlebell|\bdisco\b|svend|wrist curl/.test(n)) out.add('manubri');
  // pushdown, pulldown, face pull e pallof si fanno ai cavi, salvo la versione con l'elastico
  if (/\bcavi\b|\bcavo\b|lat machine|pulley|low row/.test(n) || (!band && /pushdown|pulldown|face pull|pallof/.test(n)))
    out.add('cavi');
  // «press» da solo non basta: military, shoulder e floor press si fanno con bilanciere o manubri
  if (
    /machine|macchina|chest press|leg press|leg extension|pec deck|hack|multipower|pendulum|belt squat|reverse hyper|hyperextension|hip extension|glute ham|sedia romana|calf raise (da seduto|in piedi)$|calf raise alla pressa/.test(
      n,
    )
  )
    out.add('macchine');
  if (/leg curl/.test(n) && !/fitball|slider|elastic|asciugamano/.test(n)) out.add('macchine');
  if (!out.size) out.add('corpo');
  return [...out];
}
const allowedEquip = (ex, equip) => equipOf(ex).every((q) => equip.includes(q) || q === 'corpo');

// ============================================================== scelta degli esercizi
const COMPOUND = (e) => /^pri/.test(e.role || '');
function roleFor(ex, goal, position) {
  // il ruolo decide ripetizioni, recuperi e serie della progressione
  if (goal === 'forza')
    return COMPOUND(ex) ? 'pri610' : position === 0 ? 'pri610' : ex.role && /^iso/.test(ex.role) ? ex.role : 'sec812';
  if (goal === 'salute' || goal === 'dimagrimento')
    return COMPOUND(ex) || position === 0 ? 'pri812' : /^iso/.test(ex.role || '') ? 'iso1220' : 'sec1015';
  return ex.role || (position === 0 ? 'pri812' : 'sec812');
}

// cons = vincoli del paziente { limits, conds, level } e flagsOf(ex) → [{level:'hard'|'soft'}]
export function buildSessions(lib, autoIn, opts = {}) {
  const a = normAuto(autoIn);
  const flagsOf = opts.flagsOf || (() => []);
  const struct = opts.structure || structureOf(a);
  const maxLv = LV_NUM[a.level] || 2;
  const notes = [];
  // auto: false = esercizio di recupero o di preparazione (cuffia dei rotatori, isometrie per i tendini…): si sceglie a mano
  const pool = lib.filter(
    (e) =>
      e.p &&
      e.p.length &&
      e.cat !== 'cardio' &&
      e.cat !== 'mobilità' &&
      e.cat !== 'condizionamento' &&
      e.role !== undefined &&
      e.auto !== false &&
      !e.dup,
  );
  const ok = pool.filter(
    (e) => (e.lv || 1) <= maxLv && allowedEquip(e, a.equip) && !flagsOf(e).some((f) => f.level === 'hard'),
  );
  const used = new Map(opts.usedInit || []); // id esercizio → quante volte nel piano (per variare tra le sedute)
  const usedPat = new Map(); // famiglia di movimento (blk) → volte
  // quante sedute colpiscono ogni muscolo (frequenza settimanale)
  const freq = {};
  for (const s of struct.sessions) for (const m of s.muscles) freq[m] = (freq[m] || 0) + 1;

  const candidates = (m) => ok.filter((e) => e.p[0] === m);
  const sessions = struct.sessions.map((s, si) => {
    const blocks = [];
    const lines = []; // [{ m, sets }] in ordine
    for (const m of s.muscles) {
      const perSession = opts.setsFor ? opts.setsFor(m) : Math.max(2, Math.round(weeklySets(a, m) / freq[m]));
      lines.push({ m, sets: perSession });
    }
    // tetto di durata: si tolgono le serie dai muscoli meno importanti finché la seduta sta nei minuti scelti
    const build = () => {
      const bl = [];
      let pos = 0;
      for (const { m, sets } of lines) {
        if (sets <= 0) continue;
        // numero di esercizi: 1 fino a 4 serie, 2 fino a 8, 3 oltre
        const nEx = sets <= 4 ? 1 : sets <= 8 ? 2 : 3;
        const cand = candidates(m);
        if (!cand.length) {
          notes.push({
            id: 'nomuscle',
            m,
            text: `Nessun esercizio adatto per ${(MUSCLES.find((x) => x.id === m) || {}).label || m} con l’attrezzatura e i limiti indicati.`,
          });
          continue;
        }
        const chosen = [];
        for (let k = 0; k < nEx; k++) {
          const score = (e) => {
            let sc = 0;
            if (chosen.includes(e)) return -1e9;
            if (k === 0 && COMPOUND(e)) sc += 6; // il primo esercizio del muscolo: il multiarticolare
            if (k > 0 && !COMPOUND(e)) sc += 2;
            if (k > 0 && chosen.some((c) => c.blk === e.blk)) sc -= 5; // niente due esercizi della stessa famiglia nello stesso muscolo
            sc -= (used.get(e.id) || 0) * 4; // varia fra le sedute
            sc -= (usedPat.get(e.blk) || 0) * 1;
            if (flagsOf(e).length) sc -= 3; // segnalazioni leggere: l’ultima scelta
            if (a.goal === 'salute' || a.goal === 'dimagrimento') sc -= ((e.lv || 1) - 1) * 2; // esercizi semplici
            if (/pri/.test(e.role || '') && a.goal === 'forza' && k === 0) sc += 2;
            sc += ((e.id.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) + si * 13 + k * 7) % 5) * 0.1; // spareggio stabile
            return sc;
          };
          const best = [...cand].sort((x, y) => score(y) - score(x))[0];
          if (best && score(best) > -1e8) chosen.push(best);
        }
        // serie ripartite fra gli esercizi del muscolo (il primo prende il resto)
        const per = Math.floor(sets / chosen.length);
        let rest = sets - per * chosen.length;
        chosen.forEach((e, k) => {
          const n = Math.min(6, Math.max(1, per + (k === 0 ? rest : 0)));
          const b = newExBlock(e.id, new Map([[e.id, e]]), roleFor(e, a.goal, k === 0 && pos === 0 ? 0 : 1), n);
          b.role = roleFor(e, a.goal, k === 0 ? 0 : 1);
          bl.push({ b, m, e });
          pos++;
        });
      }
      return bl;
    };
    const params = { ...DEFAULT_PARAMS };
    const minutesOf = (bl) => {
      let sec = 0;
      for (const { b } of bl) {
        const w = waveOfRole(opts.profiles, b.role);
        sec += b.sets * (w.rep * params.secPerRep + w.rest) + params.setupSec;
      }
      return sec / 60;
    };
    let bl = build();
    // si accorcia togliendo prima gli isolamenti dei muscoli meno prioritari, poi una serie alla volta
    let guard = 300;
    while (minutesOf(bl) > a.minutes + 3 && guard-- > 0) {
      const order = [...lines].reverse().filter((l) => l.sets > 2 && !a.priority.includes(l.m));
      const cut = order.find((l) => l.sets > 2) || [...lines].reverse().find((l) => l.sets > 2);
      if (!cut) {
        const drop = [...lines].reverse().find((l) => l.sets > 0 && !a.priority.includes(l.m) && l.m !== s.muscles[0]);
        if (!drop) break;
        drop.sets = 0;
      } else cut.sets -= 1;
      bl = build();
    }
    // si tolgono gli esercizi duplicati fra più muscoli e si ordina: multiarticolari prima
    const seen = new Set();
    bl = bl.filter(({ e }) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
    bl.sort((x, y) => (COMPOUND(y.e) ? 1 : 0) - (COMPOUND(x.e) ? 1 : 0) || 0);
    if (a.core) {
      // il core in coda
      const ci = bl.findIndex(({ m }) => m === 'addome');
      if (ci > -1) {
        const [c] = bl.splice(ci, 1);
        bl.push(c);
      }
    }
    for (const { b, e, m } of bl) {
      used.set(e.id, (used.get(e.id) || 0) + 1);
      usedPat.set(e.blk, (usedPat.get(e.blk) || 0) + 1);
      void m;
      blocks.push(b);
    }
    return { id: uid('s'), name: s.name, note: '', noteCoach: '', blocks };
  });
  return { sessions, notes, structure: struct.id };
}
// ripetizioni e recupero medi dei ruoli (per stimare la durata prima di avere il profilo)
const REPS = {
  pri610: 8,
  pri810: 9,
  pri812: 10,
  sec812: 10,
  sec1015: 12,
  iso1015: 12,
  iso1220: 15,
  iso1015g: 12,
  iso1020: 15,
  core: 15,
};
const REST = {
  pri610: 150,
  pri810: 140,
  pri812: 140,
  sec812: 105,
  sec1015: 90,
  iso1015: 75,
  iso1220: 60,
  iso1015g: 75,
  iso1020: 60,
  core: 45,
};
const avgRep = (r) => REPS[r] || 10;
const avgRest = (r) => REST[r] || 90;
// ripetizioni e recupero medi della prima settimana del profilo (se i profili non ci sono, i valori medi dei ruoli)
function waveOfRole(profiles, role) {
  const p = profiles && profiles.find((x) => x.id === role);
  const w = p && p.waves && p.waves[0];
  if (!w) return { rep: avgRep(role), rest: avgRest(role) };
  return { rep: (w.reps[0] + w.reps[1]) / 2, rest: (w.rest[0] + w.rest[1]) / 2 };
}

// ============================================================== piano completo
// base = un protocollo di serie (serve per profili di progressione e parametri); lib = Map degli esercizi
export function planFromAuto({ base, auto, who, text, libList, flagsOf }) {
  const a = normAuto(auto);
  const { sessions, notes, structure } = buildSessions(libList, a, { flagsOf, profiles: base.profiles });
  const variant = base.variants[0];
  const p = newPlanFromProtocol(
    { ...base, variants: [{ ...variant, sessions: [], spec: [], weekNotes: {} }] },
    variant.id,
    who,
    text,
  );
  p.sessions = sessions;
  p.protocolId = 'auto';
  p.protocolName = 'Scheda dalle impostazioni';
  p.variant = (SPLITS.find((s) => s.id === structure) || { label: structure }).label;
  p.params.level = a.level;
  p.params.targets = targetsForLevel(a.level);
  p.params.weeks = a.weeks;
  p.params.deload = a.deload;
  p.params.dur = sameDur(a.dur, DEF_DUR) ? undefined : { ...a.dur };
  p.params.scale = a.scale;
  p.params.spec = [];
  p.weekNotes = {
    1: goalNote(a.goal),
    D: 'Settimana di scarico: stessi carichi dell’ultima settimana ma con meno serie e lontano dal cedimento.',
  };
  p.auto = a; // i parametri restano nella scheda: servono a rigenerarla
  p.autoNotes = notes.map((n) => n.text);
  return p;
}
function goalNote(goal) {
  return (
    {
      ipertrofia:
        'Lavora con ripetizioni in riserva e aumenta il carico quando completi tutte le ripetizioni previste.',
      forza: 'Nei multiarticolari cerca la massima qualità: recuperi lunghi e carico crescente a parità di tecnica.',
      ricomposizione: 'Allenamento a volume medio-alto: cura l’alimentazione e il recupero.',
      salute: 'Esegui con tecnica pulita e sensazione di controllo: l’obiettivo è la costanza.',
      dimagrimento: 'Mantieni l’intensità e i carichi: è ciò che protegge la massa magra durante il dimagrimento.',
    }[goal] || ''
  );
}
// riepilogo dei numeri della scheda (serie per muscolo a settimana)
export function summaryOf(plan, libMap) {
  const sets = {};
  let ex = 0;
  for (const s of plan.sessions)
    for (const b of s.blocks) {
      if (b.type !== 'ex') continue;
      const e = libMap.get(b.exId);
      if (!e) continue;
      ex++;
      sets[e.p[0]] = (sets[e.p[0]] || 0) + b.sets;
    }
  const mins = plan.sessions.map((s) =>
    Math.round(
      sessionMinutes(
        s.blocks
          .filter((b) => b.type === 'ex')
          .map((b) => ({
            kind: 'ex',
            sets: b.sets,
            reps: [avgRep(b.role), avgRep(b.role)],
            rest: [avgRest(b.role), avgRest(b.role)],
          })),
        DEFAULT_PARAMS,
      ),
    ),
  );
  return { sets, exercises: ex, minutes: mins };
}

// protocollo da parametri: le sedute di esempio sono costruite senza limiti di nessun paziente; i parametri restano nel protocollo
// e ogni volta che lo si usa la scheda viene ricostruita sul paziente (con i suoi limiti)
export function protocolFromAuto({ base, auto, name, libList, id }) {
  const a = normAuto(auto);
  const { sessions, structure } = buildSessions(libList, a, { profiles: base.profiles });
  const params = clone(base.params || {});
  params.level = a.level;
  params.targets = targetsForLevel(a.level);
  params.weeks = a.weeks;
  params.deload = a.deload;
  params.scale = a.scale;
  params.dur = sameDur(a.dur, DEF_DUR) ? undefined : { ...a.dur };
  return {
    id: id || uid('prot'),
    name,
    desc: describeAuto(a, structure),
    auto: a,
    params,
    profiles: clone(base.profiles),
    weekNotes: {},
    variants: [{ id: 'base', label: 'Base', spec: [], sessions, weekNotes: {} }],
  };
}
export function describeAuto(auto, structure) {
  const a = normAuto(auto);
  const g = (GOALS.find((x) => x.id === a.goal) || {}).label || '';
  const sp =
    (SPLITS.find((x) => x.id === (structure || (a.split === 'auto' ? autoSplit(a.days) : a.split))) || {}).label || '';
  return `${g.replace(/ \(.*/, '')} · ${a.days} ${a.days === 1 ? 'seduta' : 'sedute'} a settimana · ${sp.replace(/ \(.*/, '')} · volume ${a.volume}`;
}

// una seduta in più, compilata in automatico: sceglie i muscoli che nel piano hanno meno serie rispetto al livello e li lavora
export function extraSession({ plan, libList, flagsOf, profiles }) {
  const a = normAuto({
    ...(plan.auto || {}),
    level: (plan.params && plan.params.level) || (plan.auto && plan.auto.level) || 'intermedio',
    days: (plan.sessions || []).length + 1,
  });
  const libMap = new Map(libList.map((e) => [e.id, e]));
  const cur = {};
  const add = (id, n) => {
    const e = libMap.get(id);
    if (e && e.p && e.p.length) cur[e.p[0]] = (cur[e.p[0]] || 0) + (Number(n) || 0);
  };
  for (const s of plan.sessions || [])
    for (const b of s.blocks || []) {
      if (b.type === 'ex') add(b.exId, b.sets);
      else if (b.type === 'group') for (const it of b.items || []) add(it.exId, b.sets);
    }
  const main = [
    'petto',
    'dorso',
    'spalle',
    'quadricipiti',
    'ischiocrurali',
    'glutei',
    'bicipiti',
    'tricipiti',
    'polpacci',
    'addome',
  ].filter((m) => m !== 'addome' || a.core);
  const deficit = main.map((m) => ({ m, d: weeklySets(a, m) - (cur[m] || 0) })).sort((x, y) => y.d - x.d);
  let pick = deficit.filter((x) => x.d >= 2).slice(0, 4);
  if (pick.length < 2) pick = deficit.slice(0, 3); // il piano è già completo: si aggiunge comunque una seduta di richiamo sui muscoli meno lavorati
  const muscles = pick.map((x) => x.m);
  const want = Object.fromEntries(pick.map((x) => [x.m, Math.min(10, Math.max(3, x.d))]));
  const used = new Map();
  for (const s of plan.sessions || [])
    for (const b of s.blocks || []) {
      if (b.type === 'ex') used.set(b.exId, (used.get(b.exId) || 0) + 1);
    }
  const n = (plan.sessions || []).length + 1;
  const names = {
    petto: 'PETTO',
    dorso: 'DORSO',
    spalle: 'SPALLE',
    quadricipiti: 'GAMBE',
    ischiocrurali: 'GAMBE',
    glutei: 'GAMBE',
    bicipiti: 'BRACCIA',
    tricipiti: 'BRACCIA',
    polpacci: 'GAMBE',
    addome: 'ADDOME',
  };
  const label = [...new Set(muscles.map((m) => names[m]))].slice(0, 2).join(' E ');
  const r = buildSessions(
    libList,
    { ...a, minutes: a.minutes || 60 },
    {
      flagsOf,
      profiles,
      structure: { id: 'extra', sessions: [{ name: `SEDUTA ${n} - ${label}`, muscles }] },
      setsFor: (m) => want[m] || 3,
      usedInit: used,
    },
  );
  return { session: r.sessions[0], muscles, notes: r.notes };
}
