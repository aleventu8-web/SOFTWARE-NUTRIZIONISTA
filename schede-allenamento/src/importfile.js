// Importazione di una scheda di allenamento scritta fuori dal programma (Word, Excel, testo incollato): riconosce sedute
// (Giorno A, Upper…), esercizi, serie, ripetizioni, recupero, RIR/RPE, carico e note, abbina gli esercizi alla libreria e
// prepara la scheda. Funzioni pure (si provano in Node): il file lo legge readOffice (../../src/officefile.js).
// Gli esercizi che non sono in libreria diventano esercizi nuovi della libreria personale (muscoli da completare).
import { norm } from '../../src/text.js';
import { makeMatcher, matchStatus } from '../../src/fuzzy.js';
import { alignCells } from '../../src/officefile.js';
import { parseRange, parseRest, uid, clone, newPlanFromProtocol } from './engine.js';

const SESSION_RE =
  /^(giorno|seduta|allenamento|workout|day|sessione|scheda|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|push|pull|legs?|upper|lower|full ?body|total ?body|gambe|petto|dorso|schiena|spalle|braccia|glutei|addome|core)\b/;
const SKIP_RE = /^((programma|scheda|piano) (di )?allenamento|scheda\b.*(allenamento|palestra)|cliente\b|nome\b|cognome\b|data\b|atleta\b|paziente\b)/;
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const wc = (s) => clean(s).split(' ').filter(Boolean).length;
const isCaps = (s) => /[A-Z]/.test(s) && s === s.toUpperCase();
const nice = (s) => {
  s = clean(s).replace(/[:.]+$/, '');
  // «GIORNO A» → «Giorno A»: minuscolo tranne la prima lettera e le lettere isolate
  return isCaps(s) && s.length > 3 ? (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\b([a-z])\b/g, (x) => x.toUpperCase()) : s;
};
const SEC = `(?:''|"|”|″|sec(?:ondi)?\\b|s\\b)`;
const MIN = `(?:'|’|′|min(?:uti)?\\b|m\\b)`;

// recupero in secondi [min, max]: «90''», «1'30», «2'», «2-3'», «2 min», «90 secondi»
export function restSec(str) {
  const s = clean(str).replace(/’|′/g, "'").replace(/”|″/g, '"');
  let m = s.match(/(\d+)\s*(?:'|:|min)\s*(\d{1,2})\s*(?:''|"|sec|s)?/i);
  if (m && !/''/.test(s.slice(0, m.index + String(m[1]).length + 2))) {
    const v = +m[1] * 60 + +m[2];
    return [v, v];
  }
  const r = parseRest(s.replace(/''/g, '"'));
  return r && r[1] > 0 && r[1] <= 1200 ? r : null;
}

// una riga di esercizio: { label (A1…), name, sets, reps, timed, rest, rir, load, side, note }
export function parseExLine(text) {
  let t = ' ' + clean(text).replace(/[’′]/g, "'").replace(/[”″]/g, '"') + ' ';
  const r = { label: '', name: '', sets: null, reps: null, timed: false, rest: null, rir: null, load: '', side: '', note: '' };
  const cut = (m) => (t = t.replace(m, ' '));
  let m = t.match(/^\s*([A-H])\s*([1-9])\s*[).:\-–]?\s+/i);
  if (m) {
    r.label = m[1].toUpperCase() + m[2];
    cut(m[0]);
  } else if ((m = t.match(/^\s*([-–•*·>]|\d+[.)])\s+/))) cut(m[0]);
  // recupero prima di serie×ripetizioni («rec 90''» non deve diventare ripetizioni)
  m = t.match(new RegExp(`\\b(?:rec(?:upero)?|pausa|riposo|rest|r)\\b\\.?\\s*:?\\s*((?:\\d+(?:[.,]\\d+)?\\s*[-–]\\s*)?\\d+(?:[.,]\\d+)?\\s*(?:${SEC}|${MIN}\\s*(?:\\d{1,2}\\s*${SEC}?)?)?)`, 'i'));
  if (m) {
    r.rest = restSec(m[1]);
    cut(m[0]);
  }
  m = t.match(/\b(rir|buffer)\b\s*:?\s*(\d+(?:\s*[-–]\s*\d+)?)/i);
  if (m) {
    r.rir = parseRange(m[2]).map(Math.round);
    cut(m[0]);
  } else if ((m = t.match(/\brpe\b\s*:?\s*(\d+(?:[.,]\d)?(?:\s*[-–]\s*\d+(?:[.,]\d)?)?)/i))) {
    const x = parseRange(m[1]);
    r.rir = [Math.max(0, Math.round(10 - x[1])), Math.max(0, Math.round(10 - x[0]))];
    cut(m[0]);
  }
  m = t.match(/(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)\s*kg\b/i);
  if (m) {
    r.load = m[1].replace(/\s+/g, '') + ' kg';
    cut(m[0]);
  }
  m = t.match(/\bper (gamba|lato|braccio|parte)\b/i);
  if (m) {
    r.side = m[0].toLowerCase();
    cut(m[0]);
  }
  // serie × ripetizioni: «4x8», «3 x 10-12», «3x30''»
  m = t.match(new RegExp(`(\\d+)\\s*[x×*]\\s*(\\d+(?:\\s*[-–/]\\s*\\d+)?)\\s*(${SEC}|${MIN})?`, 'i'));
  if (m) {
    r.sets = +m[1];
    r.reps = parseRange(m[2]);
    r.timed = !!m[3];
    if (m[3] && /^('|min|m\b)/i.test(m[3]) && !/''/.test(m[3])) r.reps = r.reps.map((x) => x * 60);
    cut(m[0]);
  } else if ((m = t.match(/(\d+)\s*serie\b\s*(?:(?:da|di|x|×|per)\s*)?(?:(\d+(?:\s*[-–]\s*\d+)?)\s*(ripetizioni|rip\.?|reps?|secondi|sec|")?)?/i))) {
    r.sets = +m[1];
    if (m[2]) {
      r.reps = parseRange(m[2]);
      r.timed = !!(m[3] && /^(sec|")/i.test(m[3]));
    }
    cut(m[0]);
  }
  if (!r.reps && (m = t.match(/(?:ripetizioni|rip\.?|reps?)\s*:?\s*(\d+(?:\s*[-–]\s*\d+)?)|(\d+(?:\s*[-–]\s*\d+)?)\s*(?:ripetizioni|rip\b\.?|reps?\b)/i))) {
    r.reps = parseRange(m[1] || m[2]);
    cut(m[0]);
  }
  // quel che resta: nome (e, dopo un trattino o tra parentesi, una nota)
  t = t.replace(/\b(serie|ripetizioni|recupero|rec)\b\.?/gi, ' ').replace(/[,;]+\s*$/, '');
  const nm = /^\s*(.*?)\s*(?:[-–:]\s+(.*)|\((.*)\))?\s*$/.exec(t.replace(/\s+/g, ' '));
  r.name = clean(nm[1]).replace(/^[-–:,.\s]+|[-–:,.\s]+$/g, '');
  r.note = clean(nm[2] || nm[3] || '').replace(/^[-–:,.\s]+$/, '');
  // «Addominali: crunch 3x20»: il gruppo muscolare davanti non è il nome
  if (r.note && /^(addominali|addome|core|petto|dorso|schiena|gambe|spalle|braccia|bicipiti|tricipiti|glutei|polpacci|quadricipiti|femorali|cardio|riscaldamento|defaticamento)$/i.test(r.name)) {
    r.name = r.note;
    r.note = '';
  }
  return r;
}
const isExLine = (x) => x.sets != null || x.reps != null;

// abbinamento alla libreria: nomi + alias; parole generiche con l'esercizio più comune
function exMatcher(exercises) {
  const by = (id) => (e) => e.id === id;
  const pref = {
    'panca piana': by('panca-piana-con-bilanciere'),
    'panca inclinata': by('panca-inclinata-con-bilanciere'),
    squat: by('squat-con-bilanciere'),
    stacco: by('stacco-da-terra-con-bilanciere'),
    'stacco da terra': by('stacco-da-terra-con-bilanciere'),
    'stacco rumeno': by('stacco-rumeno-con-bilanciere'),
    rematore: by('rematore-con-bilanciere'),
    trazioni: by('pull-up-a-presa-prona'),
    pulley: by('pulley-con-triangolo'),
    'leg press': by('leg-press-a-45-gradi'),
    affondi: by('affondi-con-manubri'),
    curl: by('curl-con-manubri'),
    'french press': by('estensioni-tricipiti-con-bilanciere-ez'),
    'military press': by('military-press-in-piedi-con-bilanciere'),
    'lento avanti': by('military-press-in-piedi-con-bilanciere'),
    'shoulder press': by('shoulder-press-da-seduto-con-manubri'),
    'alzate laterali': by('alzate-laterali-con-manubri'),
    crunch: by('crunch-a-terra-abs'),
    plank: by('plank-frontale-abs'),
    'hip thrust': by('hip-thrust-con-bilanciere'),
    dip: by('dip'),
    dips: by('dip'),
    piegamenti: by('push-up'),
    flessioni: by('push-up'),
    calf: by('calf-raise-in-piedi'),
    cyclette: by('bike-stazionaria'),
    'tapis roulant': by('camminata-su-tapis-roulant'),
    slanci: by('kickback'),
    'slanci ai cavi': by('kickback'),
  };
  return makeMatcher(exercises, (e) => [e.name, ...String(e.alias || '').split(/[·,;]/)], pref);
}

// modi di dire della palestra → nomi della libreria
function synonyms(name) {
  let n = norm(name);
  n = n.replace(/\blento (avanti|dietro)\b/, /manubr/.test(n) ? 'shoulder press' : 'military press');
  n = n.replace(/\btirate al mento\b/, 'upright row').replace(/\bdistensioni\b/, 'panca').replace(/\bspinte\b/, 'press');
  n = n.replace(/\bpulley basso\b/, 'pulley').replace(/\bflessioni\b|\bpiegamenti\b/, 'push up').replace(/\bbil\.?\b/, 'bilanciere').replace(/\bman\.?\b/, 'manubri');
  return n;
}

// colonne di una tabella: esercizio, serie, ripetizioni, recupero, RIR/RPE, carico, note
function headerCols(cells) {
  const n = cells.map((c) => norm(c).trim());
  const find = (re) => {
    const j = n.findIndex((c) => re.test(c));
    return j < 0 ? null : j;
  };
  const ex = find(/^(esercizi|exercise|movimento)/);
  const sets = find(/^(serie|sets?|n\.? ?serie)\b/);
  const reps = find(/^(ripetizioni|rip\b|reps?|ripet)/);
  if (ex == null || (sets == null && reps == null)) return null;
  return {
    ex,
    sets,
    reps,
    rest: find(/^(pausa|recupero|rec\b|riposo|rest)/),
    rir: find(/^(rir|rpe|buffer|intensita)/),
    rpe: n.some((c) => /^rpe/.test(c)),
    load: find(/^(peso|carico|kg|load)/),
    note: find(/^(appunt|note|nota|indicazion|tecnica|tempo|tut|esecuzione)/),
    sx: find(/^(sx|setsxreps|serie ?x ?rip)/),
  };
}

// legge un foglio (da readOffice): { general: [testi], sessions: [{ title, rows: [riga esercizio | { t: 'text', text }] }], counts }
export function readTraining(sheet, exercises, { patientName } = {}) {
  const matcher = exMatcher(exercises);
  const who = patientName ? norm(patientName).split(' ').filter((w) => w.length > 2) : [];
  const general = [],
    sessions = [];
  let cur = null,
    cols = null,
    started = false;
  const newSession = (title) => {
    cur = { title: nice(title), rows: [] };
    sessions.push(cur);
  };
  const addEx = (x, raw) => {
    if (!cur) newSession(`Seduta ${sessions.length + 1}`);
    const cands = x.name ? matcher.match(synonyms(x.name), 4) : [];
    const status = matchStatus(cands);
    cur.rows.push({
      ...x,
      id: uid('it'),
      raw: clean(raw),
      cands: cands.map((c) => ({ id: c.item.id, name: c.item.name, score: c.score })),
      status,
      exId: status === 'none' ? null : cands[0].item.id,
    });
  };
  const text = (s) => {
    const t = clean(s);
    if (!t) return;
    if (cur) cur.rows.push({ t: 'text', text: t });
    else general.push(t);
  };
  const line = (raw, info = {}) => {
    const s = clean(raw);
    if (!s) return;
    const n = norm(s);
    if (!started && SKIP_RE.test(n)) return;
    if (who.length >= 2 && who.every((w) => n.includes(w))) return;
    const x = parseExLine(s);
    const head = SESSION_RE.test(n) && wc(s) <= 7 && !isExLine(x);
    if (head || ((info.level > 0 || (info.bold && wc(s) <= 6) || (isCaps(s) && wc(s) <= 5)) && !isExLine(x) && matchStatus(matcher.match(s, 2)) !== 'ok')) {
      started = true;
      if (head) newSession(s);
      else text(s);
      return;
    }
    started = true;
    if (isExLine(x) && x.name && wc(x.name) <= 9) return addEx(x, s);
    if (cur && wc(s) <= 6 && !/[.!?]$/.test(s) && matchStatus(matcher.match(s, 2)) === 'ok') return addEx({ ...x, name: x.name || s }, s);
    text(s);
  };
  let headXs = null;
  for (const L of sheet.lines || []) {
    const cells = (cols && headXs && L.xs ? alignCells(L, headXs) : L.cells || []).map((c) => clean(c));
    const filled = cells.filter(Boolean);
    if (!filled.length) continue;
    const hc = headerCols(cells);
    if (hc) {
      cols = hc;
      headXs = L.xs || null; // PDF: posizione delle colonne
      started = true;
      continue;
    }
    if (filled.length === 1) {
      const only = filled[0];
      for (const part of only.split('\n')) line(part, L);
      continue;
    }
    if (cols) {
      const get = (j) => (j == null ? '' : clean(cells[j]));
      const name = get(cols.ex);
      if (!name) continue;
      const x = parseExLine(
        [name, get(cols.sx), get(cols.sets) && get(cols.reps) ? `${get(cols.sets)}x${get(cols.reps)}` : get(cols.sets) ? `${get(cols.sets)} serie` : get(cols.reps) ? `${get(cols.reps)} rip` : ''].join(' '),
      );
      if (cols.sets != null && get(cols.sets) && x.sets == null) x.sets = parseInt(get(cols.sets), 10) || null;
      const rest = get(cols.rest);
      if (rest) x.rest = restSec(rest);
      const rir = get(cols.rir);
      if (rir && parseRange(rir)) {
        const v = parseRange(rir);
        x.rir = cols.rpe ? [Math.max(0, Math.round(10 - v[1])), Math.max(0, Math.round(10 - v[0]))] : v.map(Math.round);
      }
      const load = get(cols.load);
      if (load) x.load = /kg/i.test(load) ? load : `${load} kg`;
      const note = get(cols.note);
      if (note) x.note = [x.note, note].filter(Boolean).join(' · ');
      if (!x.name) x.name = name;
      addEx(x, cells.filter(Boolean).join(' · '));
      continue;
    }
    line(filled.join(' '), L);
  }
  const counts = { sessions: sessions.length, exercises: 0, ok: 0, check: 0, none: 0 };
  for (const s of sessions)
    for (const r of s.rows)
      if (!r.t) {
        counts.exercises++;
        counts[r.status]++;
      }
  return { general, sessions, counts };
}

// esercizio nuovo della libreria personale per un nome che la libreria non conosce
export function newExercise(name, side) {
  const nm = nice(name);
  return { id: uid('ex'), name: nm.charAt(0).toUpperCase() + nm.slice(1), alias: '', cat: 'altro', p: [], s: [], spec: null, uni: side === 'per gamba' ? 'gamba' : side === 'per braccio' ? 'braccio' : false, role: 'sec812', media: '' };
}

const GROUP_KIND = (n) => (n === 2 ? 'superset' : n === 3 ? 'triset' : 'circuit');
function exNote(r) {
  const parts = [];
  if (r.timed && r.reps) parts.push(`${r.reps[0] === r.reps[1] ? r.reps[0] : r.reps.join('–')}″ per serie (tempo, non ripetizioni)`);
  if (r.side) parts.push(`Ripetizioni ${r.side}.`);
  if (r.note) parts.push(r.note);
  return parts.join(' ');
}
const fixedOf = (r, withRest) => {
  const f = {};
  if (r.reps) f.reps = r.reps;
  if (r.rir) f.rir = r.rir;
  if (withRest && r.rest) f.rest = r.rest;
  return f;
};
// la scheda del programma a partire da ciò che readTraining ha riconosciuto.
// base = protocollo «Scheda vuota» (profili e parametri); restituisce { plan, added } (esercizi nuovi da aggiungere alla libreria)
export function trainingPlan(parsed, { base, who, text, lib }) {
  const added = [];
  const exIdFor = (r) => {
    if (r.exId && lib.get(r.exId)) return r.exId;
    const key = norm(r.name);
    let e = added.find((x) => norm(x.name) === key);
    if (!e) added.push((e = newExercise(r.name, r.side)));
    return e.id;
  };
  const p = newPlanFromProtocol(base, base.variants[0].id, who, text);
  p.protocolId = 'import';
  p.protocolName = 'Importata da file';
  p.variant = 'Word/Excel'; // non il nome del file: può contenere il nome del paziente (e «Salva come protocollo» lo porterebbe in libreria)
  p.sessions = parsed.sessions.map((s, si) => {
    const blocks = [];
    const rows = s.rows;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.t === 'text') {
        blocks.push({ id: uid('b'), type: 'text', title: 'Nota', body: r.text, vis: 'client' });
        continue;
      }
      if (r.skip) continue;
      // superserie: A1, A2… consecutivi con la stessa lettera
      if (r.label) {
        const letter = r.label[0];
        const grp = [r];
        while (i + 1 < rows.length && rows[i + 1].label && rows[i + 1].label[0] === letter && !rows[i + 1].skip) grp.push(rows[++i]);
        if (grp.length > 1) {
          const rest = grp.map((x) => x.rest).filter(Boolean).pop();
          blocks.push({
            id: uid('b'),
            type: 'group',
            kind: GROUP_KIND(grp.length),
            sets: Math.max(...grp.map((x) => x.sets || 0)) || 3,
            role: 'iso1015',
            fixed: rest ? { rest } : undefined,
            noteClient: '',
            noteCoach: '',
            over: {},
            items: grp.map((x) => {
              const id = exIdFor(x);
              const e = lib.get(id) || added.find((y) => y.id === id);
              return { id: uid('i'), exId: id, role: (e && e.role) || 'iso1015', fixed: fixedOf(x, false), noteClient: exNote(x), noteCoach: x.load ? `Carico nel file: ${x.load}` : '', over: {} };
            }),
          });
          continue;
        }
      }
      const id = exIdFor(r);
      const e = lib.get(id) || added.find((y) => y.id === id);
      blocks.push({
        id: uid('b'),
        type: 'ex',
        exId: id,
        role: (e && e.role) || 'sec812',
        sets: r.sets || 3,
        fixed: fixedOf(r, true),
        noteClient: exNote(r),
        noteCoach: r.load ? `Carico nel file: ${r.load}` : '',
        over: {},
        weekNote: {},
      });
    }
    return { id: uid('s'), name: s.title || `Seduta ${si + 1}`, note: '', noteCoach: '', blocks };
  });
  p.planNote = parsed.general.join('\n');
  const rows = parsed.sessions.flatMap((s) => s.rows.filter((r) => !r.t));
  // ciò che il file non dice non si inventa: senza RIR o recuperi nel file, la scheda del paziente non li mostra
  if (!rows.some((r) => r.rir)) p.clientView.showRir = false;
  if (!rows.some((r) => r.rest)) p.clientView.showRest = false;
  return { plan: p, added: clone(added) };
}
