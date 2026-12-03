// Verifica indipendente: ricostruisce ogni scheda dai protocolli (come fa l'app) e la confronta con i 70 fogli originali
import fs from 'node:fs';
import { resolveWeek, libMap, newPlanFromProtocol, fmtRange, fmtRest, fmtRir } from '../src/engine.js';
const P = JSON.parse(fs.readFileSync(new URL('../data/plans_source.json', import.meta.url)));
const D = JSON.parse(fs.readFileSync(new URL('../data/protocols.json', import.meta.url)));
const lib = libMap(JSON.parse(fs.readFileSync(new URL('../data/library.json', import.meta.url))));
const cover = JSON.parse(fs.readFileSync(new URL('../data/cover.json', import.meta.url)));
const MAP = {
  A_fullbody_2: 'fullbody-2',
  B_ul_fb_3: 'ul-fb-3',
  C_ul_4: 'ul-4',
  D_ppl_6: 'ppl-6',
  E_pplul_5: 'pplul-5',
};
const dash = (s) => String(s).replace(/[–—−]/g, '-').replace(/\s+/g, ' ').trim();
const tot = { sheets: 0, cells: 0, bad: 0 };
const by = { name: 0, sets: 0, reps: 0, rest: 0, rir: 0, note: 0, shape: 0 };
let weekNoteOnly = 0;
const samples = [];
for (const [short, pid] of Object.entries(MAP)) {
  const proto = D.protocols.find((p) => p.id === pid);
  for (const sex of ['UOMO', 'DONNA']) {
    const plan = newPlanFromProtocol(proto, sex.toLowerCase(), { surname: 'X', name: 'Y', date: '2026-11-23' }, cover);
    for (const [wkSrc, wk] of [
      ['1', '1'],
      ['2', '2'],
      ['3', '3'],
      ['4', '4'],
      ['5', '5'],
      ['6', '6'],
      ['DELOAD', 'D'],
    ]) {
      tot.sheets++;
      const res = resolveWeek(plan, wk, lib);
      const src = P[short][sex][wkSrc];
      if (res.sessions.length !== src.sessions.length) {
        by.shape++;
        continue;
      }
      res.sessions.forEach((rs, si) => {
        const ss = src.sessions[si];
        if (rs.rows.length !== ss.ex.length) {
          by.shape++;
          return;
        }
        rs.rows.forEach((r, ei) => {
          const e = ss.ex[ei];
          tot.cells += 6;
          const chk = (k, a, b) => {
            if (k === 'note' && b !== '' && a === '' && si === 0 && ei === 0 && dash(plan.weekNotes[wk] || '') === b) {
              weekNoteOnly++;
              return;
            }
            if (a !== b) {
              by[k]++;
              tot.bad++;
              if (samples.length < 8)
                samples.push(`${short}/${sex}/${wk}/${si}.${ei} ${k}: motore="${a}" origine="${b}"`);
            }
          };
          chk('name', r.name, e.name);
          chk('sets', String(r.sets), String(e.sets));
          chk('reps', dash(fmtRange(r.reps)), dash(e.reps));
          chk('rest', dash(fmtRest(r.rest)), dash(e.rest));
          chk('rir', dash(fmtRir(r.rir, 'RIR')), dash(e.rir));
          chk('note', dash(r.noteClient), dash(e.note || ''));
        });
      });
    }
  }
}
console.log(
  JSON.stringify({
    fogli: tot.sheets,
    celle_confrontate: tot.cells,
    differenze: tot.bad,
    per_campo: by,
    note_di_settimana_spostate_a_livello_settimana: weekNoteOnly,
  }),
);
if (samples.length) console.log(samples.join('\n'));
