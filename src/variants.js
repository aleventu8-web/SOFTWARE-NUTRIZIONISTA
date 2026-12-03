// Varianti degli esercizi: catene di progressione (dal più facile al più difficile) e vicini di un esercizio.
// Funzioni pure, senza dipendenze: i dati (data/progressions.json) li passa chi le usa.
//
// Una catena è una lista ordinata di id: [facile, …, difficile]. Lo stesso esercizio può stare in più catene
// (es. la trazione compare tra le trazioni e tra i passi verso la prima trazione).

export function makeGraph(chains) {
  const list = (Array.isArray(chains) ? chains : []).filter((c) => c && Array.isArray(c.steps) && c.steps.length > 1);
  const where = new Map(); // id → [{chain, index}]
  for (const c of list)
    c.steps.forEach((id, i) => {
      if (!where.has(id)) where.set(id, []);
      where.get(id).push({ chain: c, index: i });
    });

  const side = (id, dir) => {
    const found = new Map(); // id vicino → distanza minima
    for (const { chain, index } of where.get(id) || []) {
      for (let d = 1; ; d++) {
        const j = index + dir * d;
        if (j < 0 || j >= chain.steps.length) break;
        const other = chain.steps[j];
        if (other === id) continue;
        if (!found.has(other) || found.get(other) > d) found.set(other, d);
      }
    }
    return found;
  };
  // vicini più facili e più difficili, dal più vicino; un id non può stare da entrambe le parti (vale la distanza minore)
  const neighbors = (id, max = 4) => {
    const lo = side(id, -1);
    const hi = side(id, 1);
    for (const k of [...lo.keys()])
      if (hi.has(k)) {
        if (lo.get(k) <= hi.get(k)) hi.delete(k);
        else lo.delete(k);
      }
    const sort = (m) =>
      [...m.entries()]
        .sort((a, b) => a[1] - b[1])
        .map(([k]) => k)
        .slice(0, max);
    return { easier: sort(lo), harder: sort(hi) };
  };
  return {
    chains: list,
    has: (id) => where.has(id),
    chainsOf: (id) => (where.get(id) || []).map((w) => w.chain),
    neighbors,
    // id vicini in un solo elenco: prima i più facili (dal più vicino), poi i più difficili. Serve a proporre alternative
    near: (id, max = 4) => {
      const n = neighbors(id, max);
      return [...n.easier, ...n.harder];
    },
  };
}

// controllo dei dati: ritorna un elenco di problemi (vuoto se tutto torna). exById: Map o oggetto id → esercizio
export function checkChains(chains, exById) {
  const get = (id) => (exById instanceof Map ? exById.get(id) : exById[id]);
  const out = [];
  const seen = new Set();
  for (const c of chains || []) {
    if (!c.id || seen.has(c.id)) out.push(`catena senza id o doppia: ${c.id}`);
    seen.add(c.id);
    if (!Array.isArray(c.steps) || c.steps.length < 2) {
      out.push(`catena «${c.id}»: servono almeno 2 esercizi`);
      continue;
    }
    if (new Set(c.steps).size !== c.steps.length) out.push(`catena «${c.id}»: un esercizio compare due volte`);
    let prev = 0;
    for (const id of c.steps) {
      const e = get(id);
      if (!e) {
        out.push(`catena «${c.id}»: esercizio inesistente ${id}`);
        continue;
      }
      const lv = Number(e.lv) || 0;
      if (lv && lv < prev) out.push(`catena «${c.id}»: il livello scende a «${e.name}» (${lv} dopo ${prev})`);
      if (lv) prev = lv;
    }
  }
  return out;
}
