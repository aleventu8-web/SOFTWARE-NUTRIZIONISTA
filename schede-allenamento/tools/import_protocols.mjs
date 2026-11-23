// Importa i 5 file Excel (già convertiti in plans_source.json) nel modello a profili + eccezioni.
// Misura la fedeltà del motore: quante celle riproduce da solo e quante restano come "eccezioni".
import fs from 'node:fs';
import { parseRange, parseRest, resolveWeek, libMap, weekList, DEFAULT_PARAMS, clone, fmtRange, fmtRest } from '../src/engine.js';

const P = JSON.parse(fs.readFileSync(new URL('../data/plans_source.json', import.meta.url)));
const lib = JSON.parse(fs.readFileSync(new URL('../data/library.json', import.meta.url)));
const cover = JSON.parse(fs.readFileSync(new URL('../data/cover.json', import.meta.url)));

// ---- rifinitura libreria: monolaterali + ruoli di default
const OLDROLE = { principale: 'pri610', secondario: 'sec812', iso1015: 'iso1015', iso1220: 'iso1220', core: 'core' };
for (const e of lib) {
  const n = e.name.toLowerCase();
  e.uni = false;
  if (/affondi|step up|gamba singola|bulgari/.test(n)) e.uni = 'gamba';
  if (/a un braccio|monobraccio|braccio singolo|concentrato/.test(n)) e.uni = 'braccio';
  if (e.role) e.role = OLDROLE[e.role] || e.role;
}
const byName = new Map(lib.map((e) => [e.name, e]));
const idOf = (name) => { const e = byName.get(name); if (!e) throw new Error('Esercizio non in libreria: ' + name); return e.id; };

// ---- profili: uno per ogni chiave W1 (reps, recupero, RIR) — onda modale
const W = ['1', '2', '3', '4', '5', '6', 'DELOAD'];
const keyOf = (x) => `${x.reps}|${x.rest}|${x.rir}`;
const waves = new Map();
for (const short of Object.keys(P)) for (const sex of Object.keys(P[short])) {
  const wk = P[short][sex];
  wk['1'].sessions.forEach((s, si) => s.ex.forEach((e, ei) => {
    const wave = W.map((w) => keyOf(wk[w].sessions[si].ex[ei]));
    const k = wave[0];
    if (!waves.has(k)) waves.set(k, new Map());
    const m = waves.get(k); const wk2 = wave.join('#'); m.set(wk2, (m.get(wk2) || 0) + 1);
  }));
}
const PROFILE_NAMES = {
  "8–12|2'|1-3": ['sec812', 'Secondario', 'Secondario 8–12'],
  "12–20|1–1,5'|0-2": ['iso1220', 'Isolamento', 'Isolamento 12–20'],
  "10–15|1–1,5'|0-2": ['iso1015', 'Isolamento', 'Isolamento 10–15'],
  "6–10|2–3'|1-3": ['pri610', 'Principale', 'Principale 6–10'],
  "10–15|1,5–2'|0-2": ['iso1015g', 'Isolamento', 'Isolamento 10–15 (rec. 1,5–2′)'],
  "8–12|2–3'|1-3": ['pri812', 'Principale', 'Principale 8–12'],
  "10–20|1'|0-2": ['core', 'Core', 'Core 10–20'],
  "8–12|2'|0-2": ['sec812b', 'Secondario', 'Secondario 8–12 (RIR 0–2)'],
  "10–20|1–1,5'|0-2": ['iso1020', 'Isolamento', 'Isolamento 10–20'],
  "10–15|2'|1-3": ['sec1015', 'Secondario', 'Secondario 10–15'],
  "8–12|1–1,5'|0-2": ['iso812', 'Isolamento', 'Isolamento 8–12'],
  "8–10|2–3'|1-3": ['pri810', 'Principale', 'Principale 8–10'],
  "8–15|1–1,5'|0-2": ['iso815', 'Isolamento', 'Isolamento 8–15'],
};
const parseCell = (s) => { const [reps, rest, rir] = s.split('|'); return { reps: parseRange(reps), rest: parseRest(rest), rir: parseRange(rir).map(Math.round), sets: 0 }; };
const profiles = [];
const profByKey = new Map();
for (const [k, [id, tier, name]] of Object.entries(PROFILE_NAMES)) {
  const m = waves.get(k); if (!m) throw new Error('chiave senza onda: ' + k);
  const modal = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0].split('#');
  profiles.push({ id, tier, name, waves: modal.map(parseCell) });
  profByKey.set(k, id);
}
const tierOrder = { Principale: 0, Secondario: 1, Isolamento: 2, Core: 3 };
profiles.sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier] || a.name.localeCompare(b.name, 'it'));

// ---- protocolli
const META = [
  ['A_fullbody_2', 'fullbody-2', 'Full Body 1/2 sett', 'Full body, 1–2 sedute a settimana'],
  ['B_ul_fb_3', 'ul-fb-3', 'UL + Full Body 3 sett', 'Upper, Lower e Full Body: 3 sedute'],
  ['C_ul_4', 'ul-4', 'Upper/Lower 4 sett', 'Upper A/B e Lower A/B: 4 sedute'],
  ['E_pplul_5', 'pplul-5', 'PPL + UL 5 sett', 'Push, Pull, Legs + Upper, Lower: 5 sedute'],
  ['D_ppl_6', 'ppl-6', 'PPL 6 sett', 'Push/Pull/Legs A e B: 6 sedute'],
];
const SEX = [['UOMO', 'uomo', 'Uomo'], ['DONNA', 'donna', 'Donna']];
const stats = { cells: 0, ok: 0, byField: {}, noteSlots: 0, noteOk: 0, nameExceptions: 0, overrides: 0 };
const bump = (f, ok) => { stats.cells++; if (ok) stats.ok++; const b = (stats.byField[f] = stats.byField[f] || { n: 0, ok: 0 }); b.n++; if (ok) b.ok++; };
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const parseAct = (x) => ({ sets: x.sets, reps: parseRange(x.reps), rest: parseRest(x.rest), rir: parseRange(x.rir).map(Math.round) });
const specGroupOf = (note) => { const m = /^Specializzazione (\w+)/.exec(note); return m ? m[1] : null; };
const ACC = /^Ciclo di accumulo/; const DEL = /^Settimana di scarico/;

const protocols = [];
let nProt = 0;
for (const [short, pid, pname, pdesc] of META) {
  const prot = { id: pid, name: pname, desc: pdesc, params: { ...clone(DEFAULT_PARAMS) }, profiles: clone(profiles), variants: [] };
  delete prot.params.targets; delete prot.params.spec; // verranno rigenerati alla creazione del piano
  for (const [SX, vid, vlabel] of SEX) {
    const wk = P[short][SX];
    const s1 = wk['1'].sessions;
    const weekNotes = {};
    const specByWeek = {};
    const sessions = s1.map((s, si) => ({
      id: `${pid}-${vid}-s${si + 1}`, name: s.title, note: '', noteCoach: '',
      blocks: s.ex.map((e, ei) => {
        const x4 = wk['4'].sessions[si].ex[ei];
        const role = profByKey.get(keyOf(e)); if (!role) throw new Error('profilo mancante per ' + keyOf(e));
        const b = { id: `${pid}-${vid}-s${si + 1}-b${ei + 1}`, type: 'ex', exId: idOf(e.name), role, sets: e.sets, noteClient: '', noteCoach: '', over: {}, weekNote: {} };
        if (x4.name !== e.name) b.exId2 = idOf(x4.name);
        return b;
      }),
    }));
    // note di settimana + specializzazioni (derivate dalle note originali)
    for (const w of W) wk[w].sessions.forEach((s) => s.ex.forEach((e) => {
      if (ACC.test(e.note)) weekNotes[w === 'DELOAD' ? 'D' : w] = e.note;
      if (DEL.test(e.note)) weekNotes['D'] = e.note;
      const g = specGroupOf(e.note);
      if (g && /^\d$/.test(w)) { (specByWeek[w] = specByWeek[w] || new Set()).add(g); }
    }));
    const spec = Object.entries(specByWeek).map(([w, set]) => ({ week: Number(w), groups: [...set], extra: 1 }));
    const variant = { id: vid, label: vlabel, spec, weekNotes, sessions };
    // piano di prova per misurare la fedeltà
    const plan = { params: { ...clone(DEFAULT_PARAMS), spec: clone(spec) }, profiles: clone(profiles), sessions: clone(sessions), weekNotes };
    const L = libMap(lib);
    for (const w of weekList(plan.params)) {
      const wkey = w === 'D' ? 'DELOAD' : w;
      // 1) nomi: eccezioni di esercizio per settimana (le specializzazioni dipendono dal nome)
      let res = resolveWeek(plan, w, L);
      res.sessions.forEach((rs, si) => rs.rows.forEach((row, ei) => {
        const act = wk[wkey].sessions[si].ex[ei];
        const nameOk = row.name === act.name; bump('esercizio', nameOk);
        if (!nameOk) { stats.nameExceptions++; const blk = plan.sessions[si].blocks[ei]; blk.over[w] = { ...(blk.over[w] || {}), exId: idOf(act.name) }; }
      }));
      // 2) numeri e note, con i nomi già corretti
      res = resolveWeek(plan, w, L);
      res.sessions.forEach((rs, si) => rs.rows.forEach((row, ei) => {
        const act = wk[wkey].sessions[si].ex[ei];
        const blk = plan.sessions[si].blocks[ei];
        const a = parseAct(act);
        for (const f of ['sets', 'reps', 'rest', 'rir']) {
          const ok = f === 'sets' ? row.sets === a.sets : same(row[f], a[f]);
          bump(f, ok);
          if (!ok) { blk.over[w] = { ...(blk.over[w] || {}), [f]: f === 'sets' ? a.sets : a[f] }; stats.overrides++; }
        }
        let actNote = act.note; if (ACC.test(actNote) || DEL.test(actNote)) actNote = '';
        stats.noteSlots++;
        if (row.noteClient === actNote) stats.noteOk++;
        else {
          const autoText = row.noteParts.filter((p) => p.k === 'spec' || p.k === 'uni').map((p) => p.text).join(' ');
          blk.over[w] = { ...(blk.over[w] || {}) };
          if (autoText) blk.over[w].autoOff = true;
          if (actNote) blk.weekNote[w] = actNote;
        }
      }));
    }
    // pulizia + verifica: dopo le eccezioni la riproduzione deve essere perfetta
    for (const s of plan.sessions) for (const b of s.blocks) { for (const k of Object.keys(b.over)) if (!Object.keys(b.over[k]).length) delete b.over[k]; if (!Object.keys(b.weekNote).length) delete b.weekNote; }
    let bad = 0;
    for (const w of weekList(plan.params)) {
      const wkey = w === 'D' ? 'DELOAD' : w;
      const res = resolveWeek(plan, w, libMap(lib));
      res.sessions.forEach((rs, si) => rs.rows.forEach((row, ei) => {
        const act = wk[wkey].sessions[si].ex[ei]; const a = parseAct(act);
        let actNote = act.note; if (ACC.test(actNote) || DEL.test(actNote)) actNote = '';
        if (row.name !== act.name || row.sets !== a.sets || !same(row.reps, a.reps) || !same(row.rest, a.rest) || !same(row.rir, a.rir) || row.noteClient !== actNote) { bad++; if (bad < 4) console.log('DIFF', short, SX, w, si, ei, row.name, row.sets, fmtRange(row.reps), fmtRest(row.rest), JSON.stringify(row.noteClient), '| ATT', JSON.stringify(act)); }
      }));
    }
    if (bad) console.log(`!! ${short} ${SX}: ${bad} celle non riprodotte dopo le eccezioni`);
    variant.sessions = plan.sessions.map((s, si) => ({ ...s, id: sessions[si].id, blocks: s.blocks.map((b, bi) => ({ ...b, id: sessions[si].blocks[bi].id })) }));
    prot.variants.push(variant);
    nProt++;
  }
  protocols.push(prot);
}

// ruolo di default per esercizio = profilo più usato nei tuoi fogli
const usage = new Map();
for (const p of protocols) for (const v of p.variants) for (const s of v.sessions) for (const b of s.blocks) {
  for (const id of [b.exId, b.exId2]) if (id) { const m = usage.get(id) || new Map(); m.set(b.role, (m.get(b.role) || 0) + 1); usage.set(id, m); }
}
for (const e of lib) { const m = usage.get(e.id); if (m) e.role = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]; }

const report = {
  celleNumericheEsercizio: stats.cells, riprodotteDalMotore: stats.ok, percentuale: +(100 * stats.ok / stats.cells).toFixed(1),
  perCampo: Object.fromEntries(Object.entries(stats.byField).map(([k, v]) => [k, { n: v.n, ok: v.ok, pct: +(100 * v.ok / v.n).toFixed(1) }])),
  note: { slotSettimana: stats.noteSlots, uguali: stats.noteOk, pct: +(100 * stats.noteOk / stats.noteSlots).toFixed(1) },
  eccezioniNumeriche: stats.overrides, eccezioniNome: stats.nameExceptions, fogliSimulati: nProt * 7, profili: profiles.length,
};
fs.writeFileSync(new URL('../data/protocols.json', import.meta.url), JSON.stringify({ profiles, protocols, report }));
fs.writeFileSync(new URL('../data/library.json', import.meta.url), JSON.stringify(lib));
console.log(JSON.stringify(report, null, 1));
