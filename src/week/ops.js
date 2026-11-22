// Piano settimanale · operazioni sul documento (per edit(fn): ricevono il documento da modificare). Tutte annullabili con Ctrl+Z.
import { uid } from '../engine.js';
import { weekSigOf } from './stats.js';
import { dissolve, leaveMix, mixOf, normalizeMix, rebalanceMix, roundQ, shareOf } from './portions.js';

// ------------------------------------------------------------------ operazioni sul documento (per edit(fn): ricevono una copia profonda del documento)
const cellAt = (d, slotId, day) => d.week && d.week.cells && d.week.cells[slotId] && d.week.cells[slotId][day];

export const weekOps = {
  set: (week) => (d) => {
    d.week = { ...week, sig: weekSigOf(d) };
  },
  clear: () => (d) => {
    delete d.week;
  },
  legend: (on) => (d) => {
    if (d.week) d.week.legend = !!on;
  },
  // modifica una riga; se fa parte di una porzione mista e cambia la quantità, le altre righe si ridistribuiscono in proporzione
  patchLine: (slotId, day, lineId, patch) => (d) => {
    const c = cellAt(d, slotId, day);
    const l = c && c.lines.find((x) => x.id === lineId);
    if (!l) return;
    const same = (k) => patch[k] === undefined || patch[k] === l[k];
    if (l.mx && !(same('u') && same('pu') && same('f') && same('n'))) leaveMix(c, l); // cambia alimento o unità: esce dalla porzione senza toccare le quantità
    if (l.mx && patch.q != null) {
      const rest = { ...patch };
      delete rest.q;
      Object.assign(l, rest);
      rebalanceMix(c, l, patch.q);
    } else Object.assign(l, patch);
    for (const x of c.lines) for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k];
    c.edited = true;
  },
  removeLine: (slotId, day, lineId) => (d) => {
    const c = cellAt(d, slotId, day);
    if (!c) return;
    const l = c.lines.find((x) => x.id === lineId);
    const mx = l && l.mx;
    c.lines = c.lines.filter((x) => x.id !== lineId);
    if (mx) normalizeMix(c, mx);
    c.edited = true;
  },
  addLine: (slotId, day, line, index) => (d) => {
    const c = cellAt(d, slotId, day);
    if (c) {
      c.lines.splice(index == null ? c.lines.length : index, 0, line);
      c.edited = true;
    }
  },
  // sostituisce tutte le righe di un gruppo di scambio (es. "Uova" + "Parmigiano") con le righe di un'alternativa
  replaceGroup: (slotId, day, bx, lines) => (d) => {
    const c = cellAt(d, slotId, day);
    if (!c) return;
    const at = c.lines.findIndex((x) => x.bx === bx);
    if (at < 0) return;
    c.lines = c.lines.filter((x) => x.bx !== bx);
    c.lines.splice(at, 0, ...lines.map((l) => ({ ...l, id: uid('w'), bx })));
    c.edited = true;
  },
  // sostituisce UNA riga: se fa parte di una porzione mista, il nuovo alimento prende la stessa quota
  swapLine: (slotId, day, lineId, lines) => (d) => {
    const c = cellAt(d, slotId, day);
    if (!c) return;
    const i = c.lines.findIndex((x) => x.id === lineId);
    if (i < 0) return;
    const l = c.lines[i];
    const nl = lines.map((x) => ({ ...x, id: uid('w'), bx: l.bx }));
    if (l.mx && nl.length === 1 && nl[0].q != null) {
      const sh = shareOf(l);
      Object.assign(nl[0], { mx: l.mx, rf: nl[0].q, q: roundQ(sh * nl[0].q, nl[0].u) });
      c.lines.splice(i, 1, nl[0]);
    } else {
      if (l.mx) leaveMix(c, l);
      c.lines.splice(i, 1, ...nl);
    }
    c.edited = true;
  },
  // aggiunge accanto a una riga un altro alimento della stessa scelta «in proporzione»: share = quota del nuovo (default: parti uguali);
  // rf = porzione intera della riga di partenza, line = riga del nuovo alimento con la sua porzione intera
  mixAdd: (slotId, day, lineId, line, rf, share) => (d) => {
    const c = cellAt(d, slotId, day);
    if (!c) return;
    const i = c.lines.findIndex((x) => x.id === lineId);
    if (i < 0) return;
    const base = c.lines[i];
    if (base.q == null || !(line && line.q > 0)) return;
    let mx = base.mx;
    let g;
    if (!mx) {
      mx = uid('m');
      base.mx = mx;
      base.rf = rf > 0 ? rf : base.q;
      base.q = base.rf;
    } // la riga di partenza vale 100% finché non si aggiunge qualcosa
    g = mixOf(c, mx);
    const sh = share > 0 && share < 1 ? share : 1 / (g.length + 1);
    const cur = g.reduce((s, x) => s + shareOf(x), 0) || 1;
    g.forEach((x) => {
      x.q = roundQ((shareOf(x) / cur) * (1 - sh) * x.rf, x.u);
    });
    const nl = { ...line, id: uid('w'), bx: base.bx, mx, rf: line.q, q: roundQ(sh * line.q, line.u) };
    c.lines.splice(i + 1, 0, nl);
    c.edited = true;
  },
  // scollega dalla porzione mista: le quantità restano quelle che sono, ma ognuna diventa indipendente
  unmix: (slotId, day, mx) => (d) => {
    const c = cellAt(d, slotId, day);
    if (c) {
      dissolve(mixOf(c, mx));
      c.edited = true;
    }
  },
  prune: (slotId, day) => (d) => {
    const c = cellAt(d, slotId, day);
    if (c) c.lines = c.lines.filter((l) => (l.n && l.n.trim()) || l.q != null || (l.t && l.t.trim()));
  },
  moveLine: (slotId, day, lineId, delta) => (d) => {
    const c = cellAt(d, slotId, day);
    if (!c) return;
    const i = c.lines.findIndex((x) => x.id === lineId);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= c.lines.length) return;
    const [l] = c.lines.splice(i, 1);
    c.lines.splice(j, 0, l);
    c.edited = true;
  },
};
