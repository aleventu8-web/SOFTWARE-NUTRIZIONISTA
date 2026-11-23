// Piano settimanale · verifica (quanto la settimana rispetta lo schema), alternative per una riga o un pasto, firma del piano.
import { buildModel } from './model.js';
import { prepare } from './generate.js';
import { infoFromLines } from './cost.js';

// ------------------------------------------------------------------ verifica: quanto la settimana rispetta lo schema del protocollo
export function weekStats(doc, db, calc, week, wdb) {
  const M = buildModel(doc, db, calc, wdb);
  prepare(M);
  const on = (week.meals || []).filter((m) => m.on);
  const cnt = {};
  const dayCnt = Array.from({ length: 7 }, () => ({}));
  const kd = new Array(7).fill(0);
  let unknown = 0;
  for (const m of on)
    for (let d = 0; d < 7; d++) {
      const c = week.cells[m.id] && week.cells[m.id][d];
      if (!c) continue;
      for (const l of c.lines) if (l.q != null && !l.f) unknown++;
      const inf = infoFromLines(M, db, c.lines);
      kd[d] += inf.kcal;
      for (const t of inf.tags) {
        cnt[t] = (cnt[t] || 0) + 1;
        dayCnt[d][t] = (dayCnt[d][t] || 0) + 1;
      }
    }
  const rules = M.schema.rules
    .filter((r) => M.avail.has(r.key) || (cnt[r.key] || 0) > 0)
    .map((r) => {
      if (r.per === 'day') {
        const bad = [];
        for (let d = 0; d < 7; d++) {
          const n = dayCnt[d][r.key] || 0;
          if (n < r.min || n > r.max) bad.push(d);
        }
        return { ...r, bad, status: bad.length ? 'warn' : 'ok', count: null };
      }
      const n = cnt[r.key] || 0;
      return { ...r, count: n, status: n > r.max ? 'high' : n < r.min ? 'low' : 'ok' };
    });
  const full = kd.filter((k) => k > 0);
  return {
    rules,
    kcal: kd,
    kcalAvg: full.length ? full.reduce((a, b) => a + b, 0) / full.length : 0,
    kcalRef: calc && calc.day ? calc.day.kcal : 0,
    unknown,
    source: M.schema.source,
  };
}

// alternative del protocollo per una riga già generata (per "sostituisci con…") e per cambiare l'opzione di una colazione/spuntino
// tutte le alternative della riga (anche quelle «solo a mano», man: true): gk = gruppo del database, rl = nome della riga del protocollo
export function altsForLine(doc, db, calc, line, wdb) {
  if (!line || !line.bx) return [];
  const M = buildModel(doc, db, calc, wdb);
  for (const sl of M.slots)
    for (const op of sl.options)
      for (const c of op.comps)
        if ((c.kind === 'choice' || c.kind === 'cosm') && c.blockId === line.bx)
          return c.cands.map((x) => ({
            n: x.n,
            lines: x.lines.map((l) => ({ ...l })),
            blockId: c.blockId,
            gk: x.gk || null,
            rl: x.rl || '',
            it: x.it || null,
            man: !c.act.includes(x),
          }));
  return [];
}

export function optionsOfSlot(doc, db, calc, slotId, wdb) {
  const M = buildModel(doc, db, calc, wdb);
  const sl = M.slots.find((s) => s.id === slotId);
  return sl ? sl.options.map((o) => ({ id: o.id, title: o.title })) : [];
}

// ------------------------------------------------------------------ firma del piano (per accorgersi che il piano è cambiato dopo la creazione della settimana)
export function weekSigOf(doc) {
  // le esclusioni dell'anamnesi contano solo se ci sono: così le settimane già salvate restano «aggiornate»
  const t = JSON.stringify(doc.avoid ? [doc.variant || null, doc.plan, doc.avoid] : [doc.variant || null, doc.plan]);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + t.length;
}
