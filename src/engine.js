// Motore di calcolo del piano: funzioni pure, nessuna dipendenza (usato dall'app e dai test Node).
// Tutti i calcoli lavorano su grammi ESATTI e su valori per 100 g del database alimenti.
import { variantKeys, foodConflicts } from './constraints.js';

export const zero = () => ({ kcal: 0, pro: 0, fat: 0, cho: 0, fib: 0 });
export const add = (a, b) => ({
  kcal: a.kcal + b.kcal,
  pro: a.pro + b.pro,
  fat: a.fat + b.fat,
  cho: a.cho + b.cho,
  fib: a.fib + b.fib,
});
export const scale = (a, k) => ({ kcal: a.kcal * k, pro: a.pro * k, fat: a.fat * k, cho: a.cho * k, fib: a.fib * k });
const mround = (x, step) => (step > 0 ? Math.round(x / step + 1e-9) * step : x);

export function makeDB(foods) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  return { foods, byId };
}

// grammi per 1 unità. 'g' = 1; 'ml' usa la densità dell'alimento (se nota); altre unità dalla tabella dell'alimento.
export function unitInfo(food, unit) {
  if (!unit || unit === 'g') return { grams: 1, ok: true };
  const u = food && food.units && food.units.find((x) => x.name === unit);
  if (u) return { grams: u.grams, ok: true, def: u };
  // i ml richiedono una densità nota (1 ml di olio non pesa quanto 1 ml di latte): niente supposizioni silenziose
  if (unit === 'ml' && food && food.density > 0) return { grams: food.density, ok: true };
  return { grams: null, ok: false };
}

export function nutrientsOf(food, grams) {
  if (!food || grams == null || !isFinite(grams)) return zero();
  const p = food.per100,
    k = grams / 100;
  return {
    kcal: (p.kcal || 0) * k,
    pro: (p.pro || 0) * k,
    fat: (p.fat || 0) * k,
    cho: (p.cho || 0) * k,
    fib: (p.fib || 0) * k,
  };
}

// nome mostrato in base alla variante del documento (senza lattosio, FODMAP...). La variante può essere combinata («sl+sg»):
// l'alimento è «non previsto» se una qualsiasi la esclude; il nome è quello della prima variante (in ordine fisso) che lo rinomina.
export function displayName(food, variant) {
  if (!food) return { name: '', unavailable: false };
  if (variant && food.labels) {
    let name = null;
    for (const k of variantKeys(variant)) {
      if (!Object.prototype.hasOwnProperty.call(food.labels, k)) continue;
      const l = food.labels[k];
      if (l === null) return { name: food.name, unavailable: true };
      if (l && name === null && l !== food.name) name = l;
    }
    if (name !== null) return { name, unavailable: false };
  }
  return { name: food.name, unavailable: false };
}

// ---- riga alimento ----------------------------------------------------------
// row: {id, foodId, label?, qty, unit, auto?, step?, hidden?}
// ctx (solo per righe di scambio): {rule, refGrams, refFood}
function resolveRow(db, row, ctx) {
  const food = row.foodId ? db.byId.get(row.foodId) : null;
  const unit = row.unit || 'g';
  const out = { food, unit, qty: row.qty, grams: null, exactGrams: null, shownGrams: null, status: 'ok' };
  if (!food) {
    out.status = row.free ? 'free' : 'unlinked';
    return out;
  }
  const ui = unitInfo(food, unit);
  if (!ui.ok) {
    out.status = 'unit-missing';
    return out;
  }
  out.unitGrams = ui.grams;
  if (row.auto && ctx && ctx.rule && ctx.rule !== 'free' && ctx.refGrams != null && ctx.refFood) {
    const m0 = ctx.refFood.per100[ctx.rule],
      m = food.per100[ctx.rule];
    if (!m || !m0) {
      out.status = 'no-metric';
      return out;
    }
    const exact = (m0 * ctx.refGrams) / m;
    const step = row.step || (unit === 'g' ? 5 : 1);
    const qtyShown = unit === 'g' || unit === 'ml' ? mround(exact / ui.grams, step) : mround(exact / ui.grams, step);
    out.exactGrams = exact;
    out.qty = qtyShown;
    out.shownGrams = qtyShown * ui.grams;
    out.auto = true;
    out.grams = ctx.mode === 'prescribed' ? out.shownGrams : exact;
    return out;
  }
  if (row.qty == null || row.qty === '' || !isFinite(row.qty)) {
    out.status = 'noqty';
    return out;
  }
  out.grams = out.exactGrams = out.shownGrams = row.qty * ui.grams;
  return out;
}

// ---- calcolo ricorsivo ---------------------------------------------------------
// Ritorna { byBlock, byRow, byOption, day, warnings }
export function calcDoc(db, doc, opts) {
  const mode = (opts && opts.mode) || doc.mode || 'excel';
  const res = { byBlock: {}, byRow: {}, byOption: {}, warnings: [], mode };
  const variant = doc.variant || null;

  function rowCalc(row, ctx, where) {
    const r = resolveRow(db, row, ctx && { ...ctx, mode });
    r.nutr = r.food && r.grams != null ? nutrientsOf(r.food, r.grams) : zero();
    res.byRow[row.id] = r;
    if (r.status === 'unlinked' && String(row.label || '').trim())
      res.warnings.push({
        type: 'unlinked',
        rowId: row.id,
        where,
        text: `“${row.label || 'riga vuota'}” non è collegato a un alimento`,
      });
    if (r.status === 'unit-missing')
      res.warnings.push({
        type: 'unit',
        rowId: row.id,
        where,
        text: `Unità “${row.unit}” non definita per ${r.food ? r.food.name : ''}`,
      });
    if (r.status === 'no-metric')
      res.warnings.push({
        type: 'metric',
        rowId: row.id,
        where,
        text: `Scambio impossibile: ${r.food.name} non ha il valore di riferimento`,
      });
    if (variant && r.food) {
      const dn = displayName(r.food, variant);
      if (dn.unavailable)
        res.warnings.push({
          type: 'variant',
          rowId: row.id,
          where,
          text: `${r.food.name}: non previsto nella variante scelta`,
        });
    }
    if (doc.avoid) {
      // vincoli dell'anamnesi (allergie, scelte alimentari, alimenti da evitare): vale anche per le righe scritte a mano
      const subject = r.food || (String(row.label || '').trim() ? { name: row.label } : null);
      const cf = subject ? foodConflicts(subject, doc.avoid, variant) : [];
      if (cf.length) r.conflicts = cf;
      for (const c of cf)
        res.warnings.push({
          type: c.level === 'hard' ? 'avoid' : 'avoid-soft',
          rowId: row.id,
          where,
          text: `${subject.name}: ${c.why}`,
        });
    }
    return r;
  }

  function sumChildren(children, where) {
    let t = zero();
    for (const c of children || []) {
      const n = block(c, where);
      if (c.inTotal !== false) t = add(t, n);
    }
    return t;
  }

  function block(b, where) {
    const w = b.title || where;
    let contrib = zero();
    switch (b.type) {
      case 'text':
      case 'table':
        break;
      case 'foods': {
        let t = zero();
        for (const r of b.rows || []) t = add(t, rowCalc(r, null, w).nutr);
        res.byBlock[b.id] = { tot: t, contrib: t };
        contrib = t;
        break;
      }
      case 'exchange': {
        const rows = b.rows || [];
        const refRow = rows.find((r) => r.id === b.refId) || rows[0];
        let refGrams = null,
          refFood = null;
        if (refRow) {
          const rr = rowCalc(refRow, null, w);
          refGrams = rr.grams;
          refFood = rr.food;
        }
        const ctx = { rule: b.rule, refGrams, refFood };
        const items = rows.map((r) => (r === refRow ? res.byRow[r.id] : rowCalc(r, ctx, w)));
        const usable = items.filter((r, i) => r && r.food && r.grams != null && !rows[i].noAvg);
        let avg = zero();
        if (usable.length) {
          for (const r of usable) avg = add(avg, r.nutr);
          avg = scale(avg, 1 / usable.length);
        }
        const refN = refRow && res.byRow[refRow.id] ? res.byRow[refRow.id].nutr : zero();
        const pinRow = b.pinId && rows.find((r) => r.id === b.pinId);
        const mode2 = b.count || 'avg';
        contrib =
          mode2 === 'ref'
            ? refN
            : mode2 === 'pin' && pinRow
              ? res.byRow[pinRow.id].nutr
              : mode2 === 'none'
                ? zero()
                : avg;
        res.byBlock[b.id] = { tot: contrib, contrib, avg, ref: refN };
        break;
      }
      case 'alts': {
        const opts2 = b.options || [];
        const tots = opts2.map((o) => {
          const t = sumChildren(o.children, o.title || w);
          res.byOption[o.id] = { tot: t };
          return t;
        });
        const mode2 = b.count || 'first';
        if (!tots.length) contrib = zero();
        else if (mode2 === 'first') contrib = tots[0];
        else if (mode2 === 'avg') {
          contrib = zero();
          for (const t of tots) contrib = add(contrib, t);
          contrib = scale(contrib, 1 / tots.length);
        } else if (mode2 === 'pin') {
          const k = Math.max(
            0,
            opts2.findIndex((o) => o.id === b.pinId),
          );
          contrib = tots[k];
        } else if (mode2 === 'max') contrib = tots.reduce((a, t) => (t.kcal > a.kcal ? t : a), tots[0]);
        else contrib = zero();
        res.byBlock[b.id] = { tot: contrib, contrib };
        break;
      }
      case 'meal': {
        const t = sumChildren(b.children, w);
        res.byBlock[b.id] = { tot: t, contrib: t };
        contrib = t;
        break;
      }
      default:
        break;
    }
    return contrib;
  }

  res.day = sumChildren(doc.plan, '');
  return res;
}

// percentuali energetiche P×4 / F×9 / C×4 sul totale dei tre macro
export function macroSplit(t) {
  const p = t.pro * 4,
    f = t.fat * 9,
    c = t.cho * 4,
    s = p + f + c;
  if (!s) return { pro: 0, fat: 0, cho: 0 };
  return { pro: (p / s) * 100, fat: (f / s) * 100, cho: (c / s) * 100 };
}

// ---- parsing quantità "alla Excel": "150", "150 g", "2 cucchiai", "1/2 tazza", "un cucchiaio" ----------------
const WORDS = { un: 1, uno: 1, una: 1, mezzo: 0.5, mezza: 0.5, metà: 0.5, mezzi: 0.5 };
export function parseQty(text, food, currentUnit) {
  const raw = String(text == null ? '' : text)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (raw === '') return { ok: true, qty: null, unit: currentUnit || 'g', empty: true };
  const m = raw.match(
    /^(?:(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?|(un|uno|una|mezzo|mezza|metà))?(?:\s*e\s*(mezzo|mezza|\d+\s*\/\s*\d+))?\s*([a-zà-ù.%]*(?:\s+[a-zà-ù]+)*)$/,
  );
  if (!m) return { ok: false, error: 'Quantità non riconosciuta' };
  let qty;
  if (m[1] != null) {
    qty = parseFloat(m[1].replace(',', '.'));
    if (m[2]) qty = qty / parseFloat(m[2]);
  } else if (m[3]) qty = WORDS[m[3]];
  else qty = 1;
  if (m[4]) {
    const e = m[4];
    if (/mezz/.test(e)) qty += 0.5;
    else {
      const [a, b] = e.split('/').map((x) => parseFloat(x));
      qty += a / b;
    }
  }
  let u = (m[5] || '').trim().replace(/\.$/, '');
  if (u === '') {
    if (m[1] == null && !m[3]) return { ok: false, error: 'Quantità non riconosciuta' };
    return { ok: true, qty, unit: currentUnit || 'g' };
  }
  if (['g', 'gr', 'grammi', 'grammo', 'gramm'].includes(u)) return { ok: true, qty, unit: 'g' };
  if (['kg', 'chilo', 'chili'].includes(u)) return { ok: true, qty: qty * 1000, unit: 'g' };
  if (['ml', 'millilitri', 'cc'].includes(u)) {
    if (!food || food.density > 0 || (food.units || []).some((x) => x.name === 'ml'))
      return { ok: true, qty, unit: 'ml' };
    return { ok: false, error: 'Per usare i ml serve la densità di questo alimento', unknownUnit: 'ml', qty };
  }
  if (food && food.units) {
    const ux =
      food.units.find((x) => x.name === u || x.plural === u) ||
      food.units.find((x) => u.length >= 3 && (x.name.startsWith(u) || (x.plural || '').startsWith(u)));
    if (ux) return { ok: true, qty, unit: ux.name };
  }
  return { ok: false, error: `Unità “${u}” non definita per questo alimento`, unknownUnit: u, qty };
}

export function fmtNum(x, d = 1) {
  if (x == null || !isFinite(x)) return '–';
  const r = Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  return String(r).replace('.', ',');
}
export function plural(food, unit, qty) {
  if (!unit || unit === 'g' || unit === 'ml') return unit || 'g';
  const u = food && food.units && food.units.find((x) => x.name === unit);
  if (!u) return unit;
  return Math.abs(qty - 1) < 1e-9 ? u.name : u.plural || u.name;
}
// testo quantità per il paziente: "150 g" / "2 cucchiai (20 g)"
export function qtyText(food, r, withGrams) {
  if (r == null || r.qty == null) return '';
  const q = fmtNum(r.qty, 2);
  if (r.unit === 'g' || r.unit === 'ml') return `${q} ${r.unit}`;
  const base = `${q} ${plural(food, r.unit, r.qty)}`;
  const g = r.shownGrams != null ? r.shownGrams : r.grams;
  return withGrams && g != null && r.unit !== 'g' ? `${base} (${fmtNum(g, 0)} g)` : base;
}

// ---- operazioni sull'albero di blocchi ----------------------------------------------------------
let _n = 0;
export const uid = (p = 'x') =>
  `${p}${Date.now().toString(36)}${(_n++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
export function cloneWithNewIds(b) {
  const c = JSON.parse(JSON.stringify(b));
  (function re(x) {
    if (Array.isArray(x)) return x.forEach(re);
    if (x && typeof x === 'object') {
      if (typeof x.id === 'string') x.id = uid(x.id[0] || 'x');
      Object.values(x).forEach(re);
    }
  })(c);
  // i riferimenti (refId, pinId) devono seguire i nuovi id delle righe: ricostruiti per posizione
  (function fix(x, orig) {
    if (Array.isArray(x)) return x.forEach((v, i) => fix(v, orig && orig[i]));
    if (x && typeof x === 'object') {
      if (x.rows && orig && orig.rows) {
        if (orig.refId) {
          const k = orig.rows.findIndex((r) => r.id === orig.refId);
          if (k >= 0) x.refId = x.rows[k].id;
        }
        if (orig.pinId) {
          const k = orig.rows.findIndex((r) => r.id === orig.pinId);
          if (k >= 0) x.pinId = x.rows[k].id;
        }
      }
      if (x.options && orig && orig.options && orig.pinId) {
        const k = orig.options.findIndex((o) => o.id === orig.pinId);
        if (k >= 0) x.pinId = x.options[k].id;
      }
      for (const k of Object.keys(x)) if (orig && orig[k] !== undefined) fix(x[k], orig[k]);
    }
  })(c, b);
  return c;
}

// trova il contenitore (array) che contiene l'id; ritorna {list, index, parent}
export function findBlock(doc, id) {
  const roots = [
    ['general', doc.general],
    ['plan', doc.plan],
    ['notes', doc.notes.blocks],
  ];
  function scan(list, parent, root) {
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.id === id) return { list, index: i, block: b, parent, root };
      if (b.children) {
        const r = scan(b.children, b, root);
        if (r) return r;
      }
      if (b.options)
        for (const o of b.options) {
          if (o.id === id)
            return { list: b.options, index: b.options.indexOf(o), block: o, parent: b, root, isOption: true };
          const r = scan(o.children, o, root);
          if (r) return r;
        }
    }
    return null;
  }
  for (const [name, list] of roots) {
    const r = scan(list, null, name);
    if (r) return r;
  }
  return null;
}
// lista di destinazione per id contenitore: 'general' | 'plan' | 'notes' | id di pasto/opzione
export function containerList(doc, cid) {
  if (cid === 'general') return doc.general;
  if (cid === 'plan') return doc.plan;
  if (cid === 'notes') return doc.notes.blocks;
  const f = findBlock(doc, cid);
  return f && f.block.children ? f.block.children : null;
}
export function isDescendant(block, id) {
  const walk = (b) => {
    if (b.id === id) return true;
    if (b.children && b.children.some(walk)) return true;
    if (b.options && b.options.some((o) => o.id === id || o.children.some(walk))) return true;
    return false;
  };
  return walk(block);
}

// valori nutrizionali abbreviati, nell'ordine kcal · P (proteine) · G (grassi) · C (carboidrati), come testi interi
export const NUTRI_HEAD = ['kcal', 'P', 'G', 'C'];
export function nutriCols(t) {
  if (!t) return ['', '', '', ''];
  const r = (x) => fmtNum(x, 0);
  return [r(t.kcal), r(t.pro), r(t.fat), r(t.cho)];
}
// la stessa cosa su una riga di testo: «420 kcal · P 28 · G 12 · C 45»
export function nutriLine(t) {
  if (!t) return '';
  const v = nutriCols(t);
  return `${v[0]} kcal · P ${v[1]} · G ${v[2]} · C ${v[3]}`;
}
export const ALT_COUNT_NOTE = {
  first: 'opzione A',
  avg: 'media delle opzioni',
  pin: 'opzione scelta',
  max: 'opzione più calorica',
};

// ---- alternative simili ----------------------------------------------------------
// Per ogni blocco "alternative" (es. le colazioni) regola le quantità delle opzioni in modo che i valori nutrizionali si avvicinino a quelli
// dell'opzione di riferimento (la prima/quella scelta, oppure la media se nel totale conta la media).
// Priorità: 1) calorie (quasi esatte), 2) proteine, 3) carboidrati e grassi (solo un po'). Si muovono le quantità dei singoli alimenti
// (da 0,5x a 2x), con una piccola penalità per cambiare troppo le ricette. Muta il documento passato (bozza). Ritorna { changed }.
const W = { kcal: 400, pro: 4, cho: 0.4, fat: 0.4 };
const LAMBDA = 0.02;
const LO = 0.5,
  HI = 2;
const PIECE = /uov|fett|biscott|vasett|barrett|gallett|pezz|cucchiain/i;
export function equalizeAlts(db, doc, onlyId) {
  const calc = calcDoc(db, doc);
  let changed = 0;
  const walk = (list, fn) => {
    for (const b of list || []) {
      fn(b);
      if (b.children) walk(b.children, fn);
      if (b.options) b.options.forEach((o) => walk(o.children, fn));
    }
  };
  const ok = (r) => !r.auto && r.foodId && isFinite(r.qty) && r.qty > 0;
  const zero4 = () => ({ kcal: 0, pro: 0, cho: 0, fat: 0 });
  const partsOf = (o) => {
    const levers = [];
    walk(o.children, (b) => {
      if (b.type === 'foods')
        for (const r of b.rows || []) {
          const c = calc.byRow[r.id];
          if (!r.hidden && c && c.nutr && c.grams != null && ok(r)) levers.push({ row: r, n: c.nutr });
        }
      else if (b.type === 'exchange') {
        const vis = (b.rows || []).filter((r) => !r.hidden && r.foodId);
        const ref = vis.find((r) => r.id === b.refId);
        if (ref && ok(ref) && vis.every((r) => r === ref || r.auto) && calc.byBlock[b.id])
          levers.push({ row: ref, n: calc.byBlock[b.id].tot });
      }
    });
    return levers;
  };
  walk(doc.plan, (b) => {
    if (b.type !== 'alts' || (onlyId && b.id !== onlyId) || (b.options || []).length < 2) return;
    const tots = b.options.map((o) => ({ ...zero4(), ...((calc.byOption[o.id] || {}).tot || {}) }));
    const mode = b.count || 'first';
    const fixedIdx =
      mode === 'first'
        ? 0
        : mode === 'pin'
          ? Math.max(
              0,
              b.options.findIndex((o) => o.id === b.pinId),
            )
          : -1;
    const T =
      fixedIdx >= 0
        ? tots[fixedIdx]
        : Object.fromEntries(Object.keys(W).map((k) => [k, tots.reduce((s, t) => s + t[k], 0) / tots.length]));
    if (!(T.kcal > 0)) return;
    const sc2 = {
      kcal: T.kcal * T.kcal,
      pro: Math.max(T.pro, 5) ** 2,
      cho: Math.max(T.cho, 10) ** 2,
      fat: Math.max(T.fat, 5) ** 2,
    };
    let any = false;
    b.options.forEach((o, i) => {
      if (i === fixedIdx) return;
      const lv = partsOf(o);
      if (!lv.length) return;
      const x = lv.map(() => 1);
      const t = tots[i];
      const res = {};
      for (const k of Object.keys(W)) res[k] = t[k] - T[k];
      const J = (r, xs) =>
        Object.keys(W).reduce((s, k) => s + (W[k] / sc2[k]) * r[k] * r[k], 0) +
        LAMBDA * xs.reduce((s, v) => s + (v - 1) ** 2, 0);
      const j0 = J(res, x);
      for (let it = 0; it < 80; it++) {
        for (let j = 0; j < lv.length; j++) {
          let num = LAMBDA * (x[j] - 1),
            den = LAMBDA;
          for (const k of Object.keys(W)) {
            const w = W[k] / sc2[k];
            num += w * res[k] * (lv[j].n[k] || 0);
            den += w * (lv[j].n[k] || 0) ** 2;
          }
          const nx = Math.min(HI, Math.max(LO, x[j] - num / den));
          const d = nx - x[j];
          if (d) {
            for (const k of Object.keys(W)) res[k] += d * (lv[j].n[k] || 0);
            x[j] = nx;
          }
        }
      }
      if (J(res, x) >= j0 * 0.98) return;
      // quantità reali: arrotondamento (5 g / 1 g / mezza porzione / pezzo intero) e poi ritocchi a gradini per avvicinarsi ancora
      const stepOf = (r, q) => {
        const g = !r.unit || r.unit === 'g' || r.unit === 'ml';
        return g ? (q >= 30 ? 5 : 1) : PIECE.test(r.unit) ? 1 : 0.5;
      };
      const q0 = lv.map((l) => l.row.qty);
      const q1 = lv.map((l, j) =>
        Math.max(stepOf(l.row, q0[j] * x[j]), mround(q0[j] * x[j], stepOf(l.row, q0[j] * x[j]))),
      );
      const resOf = (qs) => {
        const r2 = {};
        for (const k of Object.keys(W)) {
          r2[k] = t[k] - T[k];
          lv.forEach((l, j) => {
            r2[k] += (qs[j] / q0[j] - 1) * (l.n[k] || 0);
          });
        }
        return r2;
      };
      const xsOf = (qs) => qs.map((q, j) => q / q0[j]);
      for (let it = 0; it < 40; it++) {
        const cur = J(resOf(q1), xsOf(q1));
        let best = null;
        lv.forEach((l, j) => {
          for (const dir of [-1, 1]) {
            const st = stepOf(l.row, q1[j]);
            const nq = q1[j] + dir * st;
            if (nq < st || nq / q0[j] < LO - 1e-9 || nq / q0[j] > HI + 1e-9) continue;
            const qs = q1.slice();
            qs[j] = nq;
            const e = J(resOf(qs), xsOf(qs));
            if (e < cur - 1e-9 && (!best || e < best.e)) best = { qs, e };
          }
        });
        if (!best) break;
        q1.splice(0, q1.length, ...best.qs);
      }
      lv.forEach((l, j) => {
        l.row.qty = q1[j];
      });
      any = true;
    });
    if (any) changed++;
  });
  return { changed };
}
