// Piano settimanale · modello: dal piano (pasti → opzioni → componenti) ai posti da riempire nella settimana, con alimenti candidati, grammature e frequenze.
import { displayName, plural, unitInfo } from '../engine.js';
import { variantKeys, foodConflicts } from '../constraints.js';
import { fqWeight, groupsOfRow, groupOf, effGroup, defaultWdb } from './db.js';
import { norm } from '../text.js';
import { parseSchema, parseTable, tagsOfName } from './protocol.js';
import { lineKcal, mkLine, tidy } from './lines.js';

const cap1 = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

const r5 = (x) => Math.max(5, Math.round(x / 5) * 5);

const SHORT = {
  'f-albume-in-brick-per-comodita': 'Albume',
  'f-pane-meglio-se-integrale': 'Pane integrale',
  'f-patate-possibilmente-con-la-buccia-peso-a-': 'Patate',
  'f-bevanda-te-o-infuso': 'Tè o infuso',
  'f-frutta': 'Frutta di stagione',
  'f-frutti-di-bosco-o-altra-frutta-concessa': 'Frutti di bosco',
  'f-latte-scremato-o-vegetale': 'Latte scremato',
  'f-fiocchi-d-avena-o-altri-cereali-con-10-di-': "Fiocchi d'avena",
  'f-proteine-in-polvere-concentrate': 'Proteine in polvere',
};

const KEEP_UNIT = /uov|vasett|banan|barrett|panin|brioche|biscott|bottigl|pancake/;

const DRINK = /te o infuso|caffe/;

function slotTitle(b) {
  let t = String(b.title || '')
    .replace(/\(.*?\)/g, '')
    .trim();
  const m = /^(\d+)\s+(.+)$/.exec(t);
  if (m) t = `${m[2]} ${m[1]}`;
  if (t && t === t.toUpperCase()) t = t.toLowerCase();
  return cap1(t) || 'Pasto';
}

const capOf = (title) => {
  const m = /max\w*\.?\s*(\d+)\s*volt/i.exec(String(title || ''));
  return m ? +m[1] : null;
};

// ------------------------------------------------------------------ modello: pasti → opzioni → componenti (fissi / a rotazione / scelte con frequenza)
// wdb: database degli alimenti del piano settimanale (src/week/db.js); se manca si usa quello predefinito
export function buildModel(doc, db, calc, wdb) {
  const variant = doc.variant || null;
  const schema = parseSchema(doc);
  const table = parseTable(doc);
  const W = wdb || defaultWdb();
  const avail = new Set();
  const keyByBlock = {};
  const egg = db.byId.get('f-uova');
  const eggG =
    egg && (egg.units || []).find((u) => u.name === 'uovo') ? egg.units.find((u) => u.name === 'uovo').grams : 50;
  // vincoli dell'anamnesi: ciò che è in conflitto (allergie, scelte, alimenti da evitare) non esce da solo nella settimana
  const blocked = (food) => !!doc.avoid && foodConflicts(food, doc.avoid, variant).some((c) => c.level === 'hard');
  const vkeys = variantKeys(variant);
  const kcalOf = (lines) => lines.reduce((s, l) => s + lineKcal(db, l), 0);
  // le frequenze del protocollo valgono solo per ciò che può uscire da solo (peso > 0): un alimento «Mai» resta scegliibile a mano ma non fa scattare le regole
  const mk = (lines, w = 1) => {
    const tags = new Set();
    lines.forEach((l) => tagsOfName(l.n, schema.lists).forEach((t) => tags.add(t)));
    if (w > 0) tags.forEach((t) => avail.add(t));
    return { n: lines[0].n, sig: lines[0].n, lines, tags: [...tags], kcal: kcalOf(lines), w };
  };
  const okFood = (id) => {
    const f = id && db.byId.get(id);
    return !!f && !displayName(f, variant).unavailable && !blocked(f);
  };

  // alimenti del database settimanale che possono uscire da una riga generica del protocollo (null se la riga non ha un gruppo)
  function dbEntries(food) {
    const gks = groupsOfRow(food.id);
    if (!gks.length) return null;
    const out = [];
    for (const it of W.items) {
      const gk = effGroup(it, table);
      if (!gks.includes(gk)) continue;
      if (it.only && !vkeys.some((k) => it.only.includes(k))) continue;
      if (it.not && vkeys.some((k) => it.not.includes(k))) continue;
      if (blocked({ name: it.n })) continue;
      out.push({ n: it.n, id: it.f, w: fqWeight(it.fq), it: it.id, gk, lenient: !!(groupOf(it.g) || {}).lenient });
    }
    return out;
  }

  // candidati di una riga (uno solo se non esistono specifici)
  function rowCands(row) {
    if (row.hidden) return null;
    const r = calc.byRow[row.id];
    const food = r && r.food;
    if (!food) return DRINK.test(norm(row.label)) ? [mk([mkLine({ n: 'Tè o infuso', t: '' })])] : null;
    // le righe scritte nel protocollo restano anche se la variante le segna "non previste" (il PDF standard le mostra comunque)
    const dn = displayName(food, variant);
    const own = dn.unavailable ? food.name : dn.name;
    if (food.id === 'f-bevanda-te-o-infuso') return [mk([mkLine({ n: 'Tè o infuso', t: '' })])];
    if (r.qty == null || !(r.grams > 0)) return null;
    const unit = row.unit || 'g';
    const shown = r.qty;
    const gSh = r.shownGrams != null ? r.shownGrams : r.grams; // le grammature sono quelle del protocollo: nessun ritocco per alimento
    const eggLine = (n) => mkLine({ n: 'Uova', f: 'f-uova', q: n, u: n === 1 ? 'uovo' : 'uova', pu: eggG });
    const nEggs = () => (unit === 'g' ? Math.max(1, Math.round(gSh / eggG)) : Math.max(1, shown));
    if (food.id === 'f-uova-e-10g-di-parmigiano')
      return [
        mk([eggLine(nEggs()), mkLine({ n: 'Parmigiano Reggiano', f: 'f-grana-padano-o-parmigiano', q: 10, u: 'g' })]),
      ];
    if (food.id === 'f-uova') return [mk([eggLine(nEggs())])];
    if (food.id === 'f-albume-2-uova' || food.id === 'f-albume-1-uovo')
      return [
        mk([
          mkLine({ n: 'Albume', f: 'f-albume-in-brick-per-comodita', q: r5(gSh), u: 'g' }),
          eggLine(food.id === 'f-albume-2-uova' ? 2 : 1),
        ]),
      ];
    const entries = dbEntries(food);
    const rl = tidy(own !== food.name ? own : SHORT[food.id] || food.name);
    const generic = [{ n: rl, id: food.id, w: 1 }];
    const build = (list) => {
      const out = [];
      for (const e of list) {
        const cf = e.id && e.id !== food.id && okFood(e.id) ? db.byId.get(e.id) : null;
        if (e.id && e.id !== food.id && !cf && !e.lenient) continue; // specifico non ammesso nella variante
        const f2 = cf || food;
        const dn2 = cf ? displayName(cf, variant).name : null;
        const name = tidy(cf && dn2 !== cf.name ? dn2 : e.n);
        let q, u, pu;
        if (unit === 'g' || unit === 'ml') {
          q = shown;
          u = unit;
          pu = 1;
        } else if (f2.id === food.id && KEEP_UNIT.test(norm(unit))) {
          q = shown;
          u = plural(food, unit, shown);
          pu = unitInfo(food, unit).grams;
        } else {
          q = gSh;
          u = 'g';
          pu = 1;
        }
        if (u === 'g') q = Math.round(q * 10) / 10;
        const c = mk([mkLine({ n: name, f: f2.id, q, u, pu })], e.w == null ? 1 : e.w);
        c.it = e.it || null;
        c.gk = e.gk || null;
        c.rl = rl;
        out.push(c);
      }
      return out;
    };
    let out = build(entries && entries.length ? entries : generic);
    if (!out.length) out = build(generic);
    out.forEach((c) => {
      c.grp = row.id;
    });
    return out;
  }
  const verdure = (b) => {
    const f = db.byId.get('f-verdure');
    const dn = f ? displayName(f, variant) : { name: 'Verdure' };
    const m = /max\w*\.?\s*(\d+)\s*g/i.exec((b.title || '') + ' ' + (b.note || '')); // dopo "splitVeg" il limite sta nella nota
    return mkLine({
      n: dn.unavailable ? 'Verdure' : dn.name,
      f: f ? f.id : null,
      t: m ? `max ${m[1]} g` : 'a piacere',
      gx: 200,
    });
  };
  // un componente ha tutti i candidati (cands: anche quelli «solo a mano») e quelli attivi (act: peso > 0) con cui lavora la generazione
  const fin = (comp) => {
    const pos = comp.cands.filter((x) => x.w > 0);
    if (!pos.length) {
      comp.cands.forEach((x) => {
        x.w = 1;
        x.tags.forEach((t) => avail.add(t));
      });
      comp.act = comp.cands;
    } else comp.act = pos;
    return comp;
  };
  function compsOf(children) {
    const out = [];
    for (const c of children || []) {
      if (c.hidden) continue;
      if (c.type === 'foods') {
        if (/^verdure/i.test(c.title || '')) {
          const l = verdure(c);
          const cd = mk([l]);
          out.push(fin({ kind: 'fixed', cands: [cd] }));
          continue;
        }
        for (const row of c.rows || []) {
          const cs = rowCands(row);
          if (!cs) continue;
          out.push(fin(cs.length === 1 ? { kind: 'fixed', cands: cs } : { kind: 'cosm', blockId: row.id, cands: cs }));
        }
      } else if (c.type === 'exchange') {
        const cands = [];
        for (const row of c.rows || []) cands.push(...(rowCands(row) || []));
        if (!cands.length) continue;
        const key = norm(String(c.title || 'scelta').replace(/\(.*?\)/g, '')).trim() || 'scelta';
        keyByBlock[c.id] = key;
        out.push(fin(cands.length === 1 ? { kind: 'fixed', cands } : { kind: 'choice', key, blockId: c.id, cands }));
      }
    }
    return out;
  }
  const slots = [];
  for (const b of doc.plan || []) {
    if (b.hidden || !['meal', 'alts', 'exchange', 'foods'].includes(b.type)) continue;
    const opts =
      b.type === 'alts' ? b.options : [{ id: b.id, title: '', children: b.type === 'meal' ? b.children : [b] }];
    const options = opts
      .map((o) => {
        const comps = compsOf(o.children);
        const fixedTags = new Set();
        let fixedKcal = 0;
        for (const c of comps) {
          if (c.kind === 'choice') c.act.forEach((x) => x.tags.forEach((t) => avail.add(t)));
          else {
            const tw = c.act.reduce((s, x) => s + x.w, 0) || 1;
            fixedKcal += c.act.reduce((s, x) => s + x.kcal * x.w, 0) / tw;
            c.act.forEach((x) => x.tags.forEach((t) => fixedTags.add(t)));
          }
        }
        return { id: o.id, title: o.title || '', cap: capOf(o.title), comps, fixedTags: [...fixedTags], fixedKcal };
      })
      .filter((o) => o.comps.length);
    if (!options.length) continue;
    slots.push({
      id: b.id,
      title: slotTitle(b),
      on: !(b.inTotal === false) && !/allenament|workout/i.test(b.title || ''),
      alts: b.type === 'alts',
      options,
      refKcal: calc.byBlock[b.id] ? calc.byBlock[b.id].contrib.kcal : 0,
    });
  }
  slots.forEach((s) => s.options.forEach((o) => o.fixedTags.forEach((t) => avail.add(t))));
  return { slots, schema, avail, keyByBlock, variant, table };
}
