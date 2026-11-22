// Piano settimanale · porzioni miste (es. metà porzione di pasta e metà di pane) e rigenerazione delle sole grammature.
import { norm } from '../text.js';
import { buildModel } from './model.js';

// ------------------------------------------------------------------ porzioni miste (es. metà porzione di pasta e metà di pane)
// Le righe con lo stesso `mx` formano UNA porzione: rf = quantità della porzione intera di quell'alimento (es. pasta 70 g, pane 100 g),
// la quota di una riga è q / rf e la somma delle quote è sempre 1. Con 70 g di pasta e 50 g di pane (quota 50%) restano 35 g di pasta.
export const roundQ = (x, u) =>
  u === 'g' || u === 'ml' ? Math.max(5, Math.round(x / 5) * 5) : Math.max(0.5, Math.round(x * 2) / 2);

export const shareOf = (l) => (l && l.mx && l.rf > 0 && l.q != null ? l.q / l.rf : 0);

export const mixOf = (c, mx) => c.lines.filter((x) => x.mx === mx);

export const dissolve = (ls) =>
  ls.forEach((x) => {
    delete x.mx;
    delete x.rf;
  });

// riporta a 1 la somma delle quote mantenendo i rapporti; se resta una sola riga torna alla porzione intera
export function normalizeMix(c, mx) {
  const g = mixOf(c, mx);
  if (!g.length) return;
  if (g.length === 1) {
    g[0].q = g[0].rf;
    dissolve(g);
    return;
  }
  const tot = g.reduce((s, x) => s + shareOf(x), 0) || 1;
  g.forEach((x) => {
    x.q = roundQ((shareOf(x) / tot) * x.rf, x.u);
  });
}

// una riga esce dalla porzione senza cambiare le quantità (le altre restano com'erano; se ne resta una sola, anche lei è libera)
export function leaveMix(c, l) {
  const mx = l.mx;
  if (!mx) return;
  delete l.mx;
  delete l.rf;
  const g = mixOf(c, mx);
  if (g.length === 1) dissolve(g);
}

// la riga l passa alla quantità q: le altre si ridistribuiscono in proporzione
export function rebalanceMix(c, l, q) {
  const others = mixOf(c, l.mx).filter((x) => x !== l);
  const mx = l.mx;
  if (!others.length || !(l.rf > 0)) {
    l.q = q;
    dissolve([l]);
    return;
  }
  const sh = q / l.rf;
  if (sh >= 0.995) {
    c.lines = c.lines.filter((x) => !others.includes(x));
    l.q = q;
    dissolve([l]);
    return;
  } // porzione intera (o più): gli altri non servono più
  if (sh <= 0.005) {
    c.lines = c.lines.filter((x) => x !== l);
    normalizeMix(c, mx);
    return;
  }
  const rest = others.reduce((s, x) => s + shareOf(x), 0) || 1;
  l.q = q;
  others.forEach((x) => {
    x.q = roundQ((shareOf(x) / rest) * (1 - sh) * x.rf, x.u);
  });
}

// ------------------------------------------------------------------ grammature dal protocollo (stessi alimenti, stessi giorni)
// Riporta le quantità di ogni riga a quelle del protocollo attuale senza cambiare alimenti, giorni e porzioni miste (le quote restano).
// only: { slot, day } per limitarsi a un pasto o a un giorno. Le righe che non corrispondono a nulla nel protocollo (alimenti scritti a mano) restano come sono.
function regramCell(sl, cell) {
  if (!cell || !cell.lines || !cell.lines.length) return cell;
  const opts = sl.options.filter((o) => cell.o == null || o.id === cell.o);
  const use = opts.length ? opts : sl.options.slice(0, 1);
  const cat = new Map();
  const push = (k, cd) => {
    if (!cat.has(k)) cat.set(k, []);
    cat.get(k).push(cd);
  };
  for (const o of use) for (const c of o.comps) for (const cd of c.cands) push(c.kind === 'fixed' ? '' : c.blockId, cd);
  const find = (bx, names) => {
    // il candidato con le stesse righe (stessi nomi), altrimenti null
    const list = cat.get(bx || '') || [];
    const want = names
      .map((x) => norm(x))
      .sort()
      .join('|');
    return (
      list.find(
        (cd) =>
          cd.lines
            .map((l) => norm(l.n))
            .sort()
            .join('|') === want,
      ) || null
    );
  };
  // righe fisse: lo stesso alimento può comparire in più componenti dello stesso pasto e in generazione viene sommato (es. 20 g + 20 g di fiocchi d'avena)
  const fixedLine = (n) => {
    let first = null,
      q = 0;
    for (const cd of cat.get('') || [])
      for (const x of cd.lines)
        if (x.q != null && norm(x.n) === norm(n)) {
          if (!first) first = x;
          if (x.u === first.u && x.pu === first.pu) q += x.q;
        }
    return first ? { ...first, q: Math.round(q * 100) / 100 } : null;
  };
  const line1 = (bx, n) => {
    if (!bx) return fixedLine(n);
    const list = cat.get(bx || '') || [];
    for (const cd of list) {
      const l = cd.lines.find((x) => norm(x.n) === norm(n) && x.q != null);
      if (l) return l;
    }
    return null;
  };
  const lines = cell.lines.map((l) => ({ ...l }));
  const done = new Set();
  // porzioni miste
  const mixes = [...new Set(lines.filter((l) => l.mx).map((l) => l.mx))];
  for (const mx of mixes) {
    const g = lines.filter((l) => l.mx === mx);
    const refs = g.map((l) => line1(l.bx, l.n));
    g.forEach((l) => done.add(l));
    if (refs.some((r) => !r)) continue;
    g.forEach((l, i) => {
      const r = refs[i];
      const sh = shareOf(l);
      l.rf = r.q;
      l.u = r.u;
      l.pu = r.pu;
      l.q = roundQ(sh * r.q, r.u);
    });
  }
  // righe semplici: per gruppo di scambio (stesso bx), così uova + parmigiano restano un blocco solo
  const byBx = new Map();
  lines.forEach((l) => {
    if (done.has(l) || l.q == null) return;
    const k = l.bx || '';
    if (!byBx.has(k)) byBx.set(k, []);
    byBx.get(k).push(l);
  });
  for (const [bx, g] of byBx) {
    const cd = bx
      ? find(
          bx,
          g.map((l) => l.n),
        )
      : null;
    for (const l of g) {
      const r = cd ? cd.lines.find((x) => norm(x.n) === norm(l.n) && x.q != null) : line1(bx, l.n);
      if (!r) continue;
      l.q = r.q;
      l.u = r.u;
      l.pu = r.pu;
    }
  }
  return { ...cell, lines };
}

export function regramWeek(doc, db, calc, week, wdb, only) {
  const M = buildModel(doc, db, calc, wdb);
  const cells = { ...week.cells };
  for (const sl of M.slots) {
    const col = week.cells && week.cells[sl.id];
    if (!col || (only && only.slot && only.slot !== sl.id)) continue;
    cells[sl.id] = col.map((cell, day) => (only && only.day != null && only.day !== day ? cell : regramCell(sl, cell)));
  }
  return { ...week, cells };
}

// quantità intera (porzione del protocollo) dell'alimento di una riga, per sapere quanto vale il 100% quando si aggiunge un altro alimento in proporzione
export function fullPortion(alts, line) {
  const a = (alts || []).find(
    (x) => x.lines && x.lines.length === 1 && norm(x.lines[0].n) === norm(line.n) && x.lines[0].q != null,
  );
  return a ? a.lines[0].q : line.q;
}
