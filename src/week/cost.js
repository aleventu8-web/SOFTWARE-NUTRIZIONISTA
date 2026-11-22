// Piano settimanale · costo di una settimana (frequenze, varietà, equilibrio): più è basso, meglio la settimana rispetta lo schema del protocollo.
import { tagsOfName } from './protocol.js';
import { lineKcal } from './lines.js';

// ------------------------------------------------------------------ calcolo dei costi (frequenze, varietà, equilibrio)
const DUP = ['meat', 'fish', 'eggs', 'legumes', 'cheese', 'proc'];

const REPEAT = 1.5;

export function evaluate(M, cells) {
  const S = M.schema;
  let cost = 0;
  const cnt = Object.create(null);
  const dayCnt = [];
  const kd = new Array(7).fill(0);
  for (let d = 0; d < 7; d++) {
    const dc = Object.create(null);
    dayCnt.push(dc);
    for (const c of cells[d]) {
      if (!c) continue;
      kd[d] += c.kcal;
      cost += c.pen || 0;
      for (const t of c.tags) {
        cnt[t] = (cnt[t] || 0) + 1;
        dc[t] = (dc[t] || 0) + 1;
      }
    }
  }
  for (const r of S.rules) {
    if (!M.avail.has(r.key)) continue;
    if (r.per === 'week') {
      const n = cnt[r.key] || 0;
      if (n > r.max) cost += 40 * (n - r.max);
      if (n < r.min) cost += 12 * (r.min - n);
      cost += 0.5 * (n - (r.min + r.max) / 2) ** 2;
    } else
      for (let d = 0; d < 7; d++) {
        const n = dayCnt[d][r.key] || 0;
        if (n < r.min) cost += 20 * (r.min - n);
        if (n > r.max) cost += 20 * (n - r.max);
      }
  }
  for (let d = 0; d < 7; d++)
    for (const t of DUP) {
      const n = dayCnt[d][t] || 0;
      if (n > 1) cost += 7 * (n - 1);
    }
  M.slots.forEach((sl, s) => {
    if (!M.on[s]) return;
    if (sl.options.length > 1) {
      const uses = new Array(sl.options.length).fill(0);
      let prev = -1;
      for (let d = 0; d < 7; d++) {
        const c = cells[d][s];
        if (!c) continue;
        uses[c.opt]++;
        if (c.opt === prev) cost += 5;
        prev = c.opt;
      }
      const allow = Math.ceil(7 / sl.options.length);
      sl.options.forEach((op, i) => {
        if (uses[i] > allow) cost += 6 * (uses[i] - allow);
        if (op.cap != null && uses[i] > op.cap) cost += 40 * (uses[i] - op.cap);
      });
    }
  });
  for (const key of M.keys) {
    const seq = [];
    for (let d = 0; d < 7; d++)
      cells[d].forEach((c, s) => {
        if (!c) return;
        for (const [k, sig, grp] of c.sigs) if (k === key) seq.push([d, s, sig, grp]);
      });
    const by = {},
      byG = {};
    seq.forEach(([, , g, grp]) => {
      by[g] = (by[g] || 0) + 1;
      if (grp) byG[grp] = (byG[grp] || 0) + 1;
    });
    const base = Math.max(2, Math.ceil(seq.length / Math.max(1, M.nSig[key] || 1)));
    const ss = M.sigShare[key] || {}; // un alimento «Spesso» può ripetersi più di uno «Raro»
    for (const g of Object.keys(by)) {
      if (by[g] > 1) cost += REPEAT * (by[g] - 1);
      const allow = ss[g] != null ? Math.max(base, Math.ceil(seq.length * ss[g] * 1.15)) : base;
      if (by[g] > allow) cost += 5 * (by[g] - allow);
    }
    const sh = M.gShare[key] || {}; // ogni riga del protocollo può comparire in proporzione al suo peso
    for (const g of Object.keys(byG)) {
      const a = Math.max(1, Math.ceil(seq.length * (sh[g] != null ? sh[g] : 0.2) * 1.15));
      if (byG[g] > a) cost += 4 * (byG[g] - a);
    }
    seq.forEach(([d, s, g], i) => {
      const p = seq[i - 1];
      if (p && p[2] === g) cost += 4;
      if (p && p[0] === d && p[2] === g) cost += 8;
    });
  }
  // calorie: ogni giorno vicino a quelle del protocollo (se manca il riferimento, alla media della settimana)
  const mean = kd.reduce((a, b) => a + b, 0) / 7;
  const ref = M.ref > 0 ? M.ref : mean;
  // entro ±2% non c'è penalità (sono pochi kcal): così a parità di calorie decidono le frequenze scelte nel database, non le differenze di pochi grammi
  if (ref > 0) {
    for (let d = 0; d < 7; d++) {
      const e = Math.max(0, Math.abs((kd[d] - ref) / ref) - 0.02);
      cost += 900 * e * e;
    }
    const mr = (mean - ref) / ref;
    cost += 20000 * mr * mr;
  } // e la media della settimana non deve scostarsi dal protocollo
  return cost;
}

export function infoFromLines(M, db, lines) {
  const tags = new Set();
  let kcal = 0;
  const sigs = [];
  const seen = new Set();
  for (const l of lines || []) {
    tagsOfName(l.n, M.schema.lists).forEach((t) => tags.add(t));
    kcal += lineKcal(db, l);
    if (l.bx && M.keyByBlock[l.bx] && !seen.has(l.bx)) {
      seen.add(l.bx);
      sigs.push([M.keyByBlock[l.bx], l.n]);
    }
  }
  return { tags: [...tags], kcal, sigs, opt: 0 };
}
