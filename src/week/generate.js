// Piano settimanale · generazione: ricerca (ricottura simulata, riproducibile con lo stesso seme) della settimana con il costo più basso.
import { uid } from '../engine.js';
import { norm } from '../text.js';
import { evaluate, infoFromLines } from './cost.js';
import { buildModel } from './model.js';

const rank = (l) =>
  /^olio/i.test(l.n)
    ? 3
    : /^verdure/i.test(l.n)
      ? 2
      : /^t[eè] o infuso|^caff/i.test(norm(l.n)) || l.n === 'Tè o infuso'
        ? 4
        : 0;
// ogni ripetizione dello stesso alimento nella settimana costa un po': a parità di resto si preferisce variare
const PEN_STEP = 1;

const PEN_MAX = 6;
// penalità per posizione nell'ordine di preferenza della settimana (max 6 posizioni)
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ generazione
export function prepare(M) {
  M.on = M.slots.map((s) => s.on);
  M.ref = M.slots.reduce((t, sl, i) => t + (M.on[i] ? sl.refKcal : 0), 0);
  M.keys = [...new Set(Object.values(M.keyByBlock))];
  M.nSig = {};
  for (const sl of M.slots)
    for (const op of sl.options)
      for (const c of op.comps)
        if (c.kind === 'choice') {
          const set = M.nSig[c.key] || (M.nSig[c.key] = new Set());
          c.act.forEach((x) => set.add(x.sig));
        }
  for (const k of Object.keys(M.nSig)) M.nSig[k] = M.nSig[k].size;
  M.gShare = {};
  M.sigShare = {}; // quota di ogni riga del protocollo e di ogni alimento dentro la sua scelta (dalle frequenze del database)
  for (const sl of M.slots)
    for (const op of sl.options)
      for (const c of op.comps)
        if (c.kind === 'choice') {
          const g = M.gShare[c.key] || (M.gShare[c.key] = {});
          const s2 = M.sigShare[c.key] || (M.sigShare[c.key] = {});
          c.act.forEach((x) => {
            if (x.grp) g[x.grp] = (g[x.grp] || 0) + x.w;
            s2[x.sig] = (s2[x.sig] || 0) + x.w;
          });
        }
  for (const sh of [M.gShare, M.sigShare])
    for (const k of Object.keys(sh)) {
      const t = Object.values(sh[k]).reduce((a, b) => a + b, 0) || 1;
      for (const g of Object.keys(sh[k])) sh[k][g] /= t;
    }
}

// Ordine di preferenza della settimana: per ogni scelta (e per ogni classe del protocollo al suo interno: pesci grassi, carni rosse…) si estrae un ordine pesato senza reinserimento.
// Gli alimenti «Spesso» finiscono in cima più spesso, i «Raro» in fondo, ma l'ordine cambia a ogni settimana: chi sta in cima costa meno ed esce più facilmente.
function assignRanks(M, rnd) {
  const RK = M.schema.rules.filter((r) => r.per === 'week').map((r) => r.key);
  for (const sl of M.slots)
    for (const op of sl.options)
      for (const c of op.comps) {
        if (c.kind !== 'choice') continue;
        const groups = new Map();
        for (const cd of c.cands) {
          cd.pen = 0;
          if (!(cd.w > 0)) continue;
          const cls = RK.find((k) => cd.tags.includes(k)) || '-';
          if (!groups.has(cls)) groups.set(cls, []);
          groups.get(cls).push(cd);
        }
        for (const list of groups.values()) {
          if (list.length < 2) continue;
          list
            .map((cd) => ({ cd, k: -Math.log(rnd() || 1e-9) / cd.w }))
            .sort((a, b) => a.k - b.k)
            .forEach((e, i) => {
              e.cd.pen = PEN_STEP * Math.min(i, PEN_MAX);
            });
        }
      }
}

const memoKey = (s, o, c) => s + '|' + o + '|' + c.join(',');

function pickInfo(M, memo, s, p) {
  const k = memoKey(s, p.o, p.c);
  let v = memo.get(k);
  if (v) return v;
  const op = M.slots[s].options[p.o];
  const tags = new Set(op.fixedTags);
  let kcal = op.fixedKcal;
  let pen = 0;
  const sigs = [];
  let ci = 0;
  for (const c of op.comps)
    if (c.kind === 'choice') {
      const cd = c.cands[p.c[ci++]];
      cd.tags.forEach((t) => tags.add(t));
      kcal += cd.kcal;
      pen += cd.pen || 0;
      sigs.push([c.key, cd.sig, cd.grp]);
    }
  v = { tags: [...tags], kcal, sigs, opt: p.o, pen };
  memo.set(k, v);
  return v;
}

const wpick = (rnd, cands, not) => {
  let tot = 0;
  cands.forEach((c, i) => {
    if (i !== not) tot += c.w;
  });
  let x = rnd() * tot;
  let last = -1;
  for (let i = 0; i < cands.length; i++) {
    if (i === not || !(cands[i].w > 0)) continue;
    last = i;
    x -= cands[i].w;
    if (x <= 0) return i;
  }
  return last >= 0 ? last : Math.max(0, not === 0 ? 1 : 0);
};

const randPick = (M, rnd, s, o) => {
  const op = M.slots[s].options[o];
  return { o, c: op.comps.filter((c) => c.kind === 'choice').map((c) => wpick(rnd, c.cands, -1)) };
};

const optPick = (M, rnd, s) => {
  const op = M.slots[s].options;
  return Math.floor(rnd() * op.length);
};

// Cerca la combinazione migliore. frozen[d][s]: info delle celle già fissate (modificate a mano o non da rigenerare); free[d][s]: celle da (ri)generare.
function search(M, db, rnd, free, frozenInfo, opts = {}) {
  const memo = new Map();
  const freeList = [];
  for (let d = 0; d < 7; d++) for (let s = 0; s < M.slots.length; s++) if (M.on[s] && free(d, s)) freeList.push([d, s]);
  const st = Array.from({ length: 7 }, () => new Array(M.slots.length).fill(null));
  const lockOpt = opts.lockOpt || {};
  const init = () => {
    for (const [d, s] of freeList) {
      const o = lockOpt[d + ':' + s] != null ? lockOpt[d + ':' + s] : optPick(M, rnd, s);
      st[d][s] = randPick(M, rnd, s, o);
    }
  };
  const cellsOf = () =>
    Array.from({ length: 7 }, (_, d) =>
      M.slots.map((sl, s) => (!M.on[s] ? null : st[d][s] ? pickInfo(M, memo, s, st[d][s]) : frozenInfo(d, s))),
    );
  const movable = freeList.filter(
    ([d, s]) =>
      (M.slots[s].options.length > 1 && lockOpt[d + ':' + s] == null) ||
      M.slots[s].options.some((o) => o.comps.some((c) => c.kind === 'choice')),
  );
  if (!movable.length) {
    init();
    return st;
  }
  let best = null,
    bestCost = Infinity;
  for (let rs = 0; rs < (opts.restarts || 3); rs++) {
    init();
    let cost = evaluate(M, cellsOf());
    const N = opts.iters || Math.min(9000, 1500 + 350 * movable.length);
    const T0 = 8,
      T1 = 0.05;
    let locBest = cost,
      locSt = st.map((r) => r.slice());
    for (let i = 0; i < N; i++) {
      const T = T0 * Math.pow(T1 / T0, i / N);
      const [d, s] = movable[Math.floor(rnd() * movable.length)];
      const old = st[d][s];
      const sl = M.slots[s];
      let nw;
      // scambio tra due giorni dello stesso pasto: non cambia quante volte compare ciascuna opzione, ma sposta dove
      if (rnd() < 0.22) {
        const same = movable.filter(
          ([d2, s2]) => s2 === s && d2 !== d && lockOpt[d2 + ':' + s2] == null && lockOpt[d + ':' + s] == null,
        );
        if (same.length) {
          const [d2] = same[Math.floor(rnd() * same.length)];
          const o2 = st[d2][s];
          st[d][s] = o2;
          st[d2][s] = old;
          const nc2 = evaluate(M, cellsOf());
          const dl2 = nc2 - cost;
          if (dl2 <= 0 || rnd() < Math.exp(-dl2 / T)) {
            cost = nc2;
            if (cost < locBest) {
              locBest = cost;
              locSt = st.map((r) => r.slice());
            }
          } else {
            st[d][s] = old;
            st[d2][s] = o2;
          }
          continue;
        }
      }
      const chooseOpt = sl.options.length > 1 && lockOpt[d + ':' + s] == null && rnd() < 0.35;
      if (chooseOpt) {
        let o = optPick(M, rnd, s);
        if (o === old.o) o = (o + 1) % sl.options.length;
        nw = randPick(M, rnd, s, o);
      } else {
        const op = sl.options[old.o];
        const chs = op.comps.filter((c) => c.kind === 'choice');
        if (!chs.length) continue;
        const ci = Math.floor(rnd() * chs.length);
        const c = old.c.slice();
        c[ci] = wpick(rnd, chs[ci].cands, old.c[ci]);
        nw = { o: old.o, c };
      }
      st[d][s] = nw;
      const nc = evaluate(M, cellsOf());
      const dl = nc - cost;
      if (dl <= 0 || rnd() < Math.exp(-dl / T)) {
        cost = nc;
        if (cost < locBest) {
          locBest = cost;
          locSt = st.map((r) => r.slice());
        }
      } else st[d][s] = old;
    }
    if (locBest < bestCost) {
      bestCost = locBest;
      best = locSt;
    }
  }
  return best;
}

// 7 giorni di un componente a rotazione: ogni alimento compare in proporzione al suo peso, distribuito in modo regolare
function cosmSeq(cands, rnd) {
  const n = cands.length;
  const tot = cands.reduce((s, c) => s + c.w, 0) || 1;
  const cur = cands.map(() => rnd() * tot);
  const out = [];
  for (let d = 0; d < 7; d++) {
    for (let i = 0; i < n; i++) cur[i] += cands[i].w;
    let b = 0;
    for (let i = 1; i < n; i++) if (cur[i] > cur[b]) b = i;
    cur[b] -= tot;
    out.push(b);
  }
  return out;
}

function renderPick(M, s, p, d, seqs) {
  const op = M.slots[s].options[p.o];
  const lines = [];
  let ci = 0;
  op.comps.forEach((c, i) => {
    if (c.kind === 'fixed') lines.push(...c.cands[0].lines.map((l) => ({ ...l })));
    else if (c.kind === 'cosm')
      lines.push(...c.act[(seqs[s + ':' + p.o + ':' + i] || [])[d] || 0].lines.map((l) => ({ ...l, bx: c.blockId })));
    else lines.push(...c.cands[p.c[ci++]].lines.map((l) => ({ ...l, bx: c.blockId })));
  });
  const merged = [];
  for (const l of lines) {
    const m =
      l.q != null && l.f
        ? merged.find((x) => x.q != null && x.f === l.f && x.n === l.n && x.u === l.u && x.pu === l.pu)
        : null;
    if (m) m.q = Math.round((m.q + l.q) * 100) / 100;
    else merged.push({ ...l });
  }
  return merged
    .map((l, i) => [l, i])
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1])
    .map(([l]) => ({ ...l, id: uid('w') }));
}

// opts: { seed, week (esistente), cell: {d, id, opt?} (solo quella cella), slot: id (solo quel pasto), day: n (solo quel giorno), avoid: true }
export function generateWeek(doc, db, calc, opts = {}) {
  const M = buildModel(doc, db, calc, opts.wdb);
  const prev = opts.week || null;
  const seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9);
  const meals = M.slots.map((s) => {
    const p = prev && prev.meals && prev.meals.find((m) => m.id === s.id);
    return { id: s.id, title: s.title, on: p ? p.on : s.on };
  });
  M.slots.forEach((s, i) => {
    s.on = meals[i].on;
  });
  prepare(M);
  const rnd = mulberry(seed);
  assignRanks(M, rnd);
  const idx = (id) => M.slots.findIndex((s) => s.id === id);
  const only = opts.cell
    ? (d, s) => d === opts.cell.d && s === idx(opts.cell.id)
    : opts.slot
      ? (d, s) => s === idx(opts.slot)
      : opts.day != null
        ? (d) => d === opts.day
        : () => true;
  const cellOf = (d, s) => {
    const c = prev && prev.cells && prev.cells[M.slots[s].id];
    return c && c[d] ? c[d] : null;
  };
  // le celle non da rigenerare restano com'erano (anche se modificate a mano): contano per le frequenze
  const has = (d, s) => !!cellOf(d, s);
  const frozenInfo = (d, s) => {
    const c = cellOf(d, s);
    return c ? infoFromLines(M, db, c.lines) : { tags: [], kcal: 0, sigs: [], opt: 0 };
  };
  const lockOpt = {};
  if (opts.cell && opts.cell.opt != null) {
    const si = idx(opts.cell.id);
    const oi = M.slots[si].options.findIndex((o) => o.id === opts.cell.opt);
    if (oi >= 0) lockOpt[opts.cell.d + ':' + si] = oi;
  }
  // se una cella ha già contenuto e non va rigenerata, resta; le altre si generano (anche pasti appena accesi)
  const free = (d, s) => (only(d, s) && !(opts.keepEdited && has(d, s) && cellOf(d, s).edited)) || !has(d, s);
  const st = search(M, db, rnd, free, frozenInfo, { lockOpt, restarts: opts.restarts, iters: opts.iters });
  const seqs = {};
  M.slots.forEach((sl, s) =>
    sl.options.forEach((op, o) =>
      op.comps.forEach((c, i) => {
        if (c.kind === 'cosm') seqs[s + ':' + o + ':' + i] = cosmSeq(c.act, rnd);
      }),
    ),
  );
  const cells = {};
  M.slots.forEach((sl, s) => {
    if (!M.on[s]) {
      if (prev && prev.cells && prev.cells[sl.id]) cells[sl.id] = prev.cells[sl.id];
      return;
    }
    cells[sl.id] = Array.from({ length: 7 }, (_, d) => {
      if (st[d][s] && free(d, s)) return { o: sl.options[st[d][s].o].id, lines: renderPick(M, s, st[d][s], d, seqs) };
      return cellOf(d, s) || { o: null, lines: [] };
    });
  });
  // la riga sui pesi a crudo è una nota: spenta di default
  return { v: 1, seed, legend: prev ? !!prev.legend : false, meals, cells, schema: M.schema.source };
}
