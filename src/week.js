// Piano settimanale: a partire dal piano (protocollo) costruisce una settimana con ALIMENTI SPECIFICI al posto dei gruppi di scambio,
// rispettando i pasti, le grammature e le frequenze settimanali scritte nel protocollo ("Prova a seguire, in linea generale, questo schema").
// Funzioni pure (nessuna dipendenza dal browser): usate dall'app e dai test in Node.
import { displayName, fmtNum, plural, unitInfo, uid } from './engine.js';
import { fqWeight, groupsOfRow, groupOf, effGroup, defaultWdb } from './weekdb.js';

export const DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
export const DAYS_S = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const nz = (s) =>
  String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
const cap1 = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const r5 = (x) => Math.max(5, Math.round(x / 5) * 5);

// ------------------------------------------------------------------ frequenze del protocollo
export const RULE_LABEL = {
  proc: 'Carni processate e affettati',
  red: 'Carne rossa',
  white: 'Carne bianca',
  fatfish: 'Pesce grasso (omega-3)',
  leanfish: 'Pesce magro',
  hgfish: 'Pesci ricchi di mercurio',
  fish: 'Pesce',
  eggs: 'Uova',
  cheese: 'Formaggi freschi',
  dairy: 'Latte e yogurt',
  legumes: 'Legumi',
};
// schema "di casa" (quello dei protocolli mediterranei), usato solo se il protocollo non ne scrive uno
const STD = [
  ['proc', 0, 1, 'week'],
  ['red', 1, 2, 'week'],
  ['white', 2, 3, 'week'],
  ['fatfish', 2, 3, 'week'],
  ['leanfish', 2, 4, 'week'],
  ['eggs', 3, 4, 'week'],
  ['cheese', 2, 3, 'week'],
  ['dairy', 1, 2, 'day'],
  ['hgfish', 0, 1, 'week'],
  ['legumes', 4, 7, 'week'],
];
const KETO = [
  ['proc', 0, 2, 'week'],
  ['red', 0, 1, 'week'],
  ['white', 4, 5, 'week'],
  ['eggs', 3, 4, 'week'],
  ['cheese', 3, 4, 'week'],
];
const FAT_FISH = ['sgombr', 'sardin', 'alic', 'acciug', 'aring', 'salmon'];
const HG_FISH = ['pesce spada', 'tonno rosso', 'verdesca', 'luccio', 'squalo', 'cernia'];
const stem = (t) =>
  nz(t)
    .trim()
    .replace(/[aeio]$/, '');

function ruleKey(rest) {
  if (/mercurio/.test(rest)) return 'hgfish';
  if (/pesce grasso|omega/.test(rest)) return 'fatfish';
  if (/pesce magro/.test(rest)) return 'leanfish';
  if (/process|salum|affettat/.test(rest)) return 'proc';
  if (/carne rossa|\brossa\b/.test(rest)) return 'red';
  if (/carne bianca|\bbianca\b/.test(rest)) return 'white';
  if (/\buov/.test(rest)) return 'eggs';
  if (/formagg/.test(rest)) return 'cheese';
  if (/latte|yogurt/.test(rest)) return 'dairy';
  if (/legum/.test(rest)) return 'legumes';
  if (/pesce/.test(rest)) return 'fish';
  return null;
}
// legge lo schema dalla parte generale del documento (es. "2-3 volte a settimana carne bianca (pollo, tacchino, coniglio)")
export function parseSchema(doc) {
  const lines = [];
  for (const b of doc.general || []) {
    if (b.type !== 'text') continue;
    if (b.kind === 'ul') lines.push(...(b.items || []));
    else
      String(b.text || '')
        .split('\n')
        .forEach((x) => lines.push(x));
  }
  const rules = [];
  const lists = { fatfish: [...FAT_FISH], hgfish: [...HG_FISH] };
  for (const raw of lines) {
    const s = nz(raw);
    const m =
      /(?:(\d+)\s*[-–]\s*(\d+)|max(?:imo)?\.?\s*(\d+)|\b(\d+))\s*volt[ae]\s+(a settimana|alla settimana|al giorno|a giorno|ogni giorno)\s*(.*)$/.exec(
        s,
      );
    if (!m) continue;
    const min = m[1] != null ? +m[1] : m[3] != null ? 0 : +m[4];
    const max = m[2] != null ? +m[2] : m[3] != null ? +m[3] : +m[4];
    const key = ruleKey(m[6]);
    if (!key || rules.some((r) => r.key === key)) continue;
    rules.push({
      key,
      min,
      max,
      per: /giorno/.test(m[5]) ? 'day' : 'week',
      label: RULE_LABEL[key],
      text: String(raw).trim().replace(/:$/, ''),
    });
    const par = /\(([^)]*)\)/.exec(s);
    if (par && (key === 'fatfish' || key === 'hgfish'))
      for (const t of par[1].split(','))
        if (nz(t).trim().length > 3) lists[key].push(key === 'hgfish' ? nz(t).trim() : stem(t));
  }
  if (rules.length) return { rules, lists, source: 'protocollo' };
  return {
    rules: (doc.variant === 'ck' ? KETO : STD).map(([key, min, max, per]) => ({
      key,
      min,
      max,
      per,
      label: RULE_LABEL[key],
      text: '',
    })),
    lists,
    source: 'standard',
  };
}

// ------------------------------------------------------------------ classificazione degli alimenti per frequenza
const FISH =
  /\b(pesce|merluzz\w*|nasell\w*|sogliol\w*|platess\w*|orat\w*|branzin\w*|spigol\w*|persic\w*|rombo|trot\w*|trigli\w*|dentic\w*|sarag\w*|pagell\w*|rana pescatrice|tonno|salmon\w*|sgombr\w*|sardin\w*|alic\w*|acciug\w*|aring\w*|baccal\w*|stoccafiss\w*|gamber\w*|scamp\w*|mazzancoll\w*|calamar\w*|sepp\w*|polp\w*|cozz\w*|vongol\w*|capesant\w*|ostric\w*|molluschi|crostacei|cernia|luccio|squalo|verdesca)\b/;
export function tagsOfName(name, lists) {
  const s = nz(name);
  const t = new Set();
  if (!s) return t;
  const L = lists || { fatfish: FAT_FISH, hgfish: HG_FISH };
  const proc =
    /bresaola|prosciutt|affettat|fesa di tacchino|salame|speck|mortadella|wurstel|salsiccia|pancetta|\bcoppa\b|bacon|culatello|mopur/.test(
      s,
    );
  if (proc) t.add('proc');
  else {
    if (/\b(pollo|tacchino|coniglio|faraona|anatra)\b/.test(s)) {
      t.add('white');
      t.add('meat');
    }
    if (/\b(manzo|vitello|vitellone|maiale|suino|agnello|cavallo|bovino|scottona|bistecca)\b/.test(s)) {
      t.add('red');
      t.add('meat');
    }
  }
  if (FISH.test(s)) {
    t.add('fish');
    t.add(
      L.hgfish.some((k) => s.includes(k)) ? 'hgfish' : L.fatfish.some((k) => s.includes(k)) ? 'fatfish' : 'leanfish',
    );
  }
  if (/\buov(a|o|e)\b|frittata|omelette/.test(s) && !/all'?uov/.test(s)) t.add('eggs');
  if (
    /\b(legum\w*|ceci|lenticchi\w*|fagioli|pisell\w*|fave|cicerchi\w*|lupini|hummus|edamame|soia disidratata|farina di ceci|pasta di legumi)\b/.test(
      s,
    )
  )
    t.add('legumes');
  if (
    /ricotta|fiocchi di latte|quark|mozzarella|stracchino|crescenza|philadelphia|burrata|formaggio fresco|formaggi freschi|caciotta|primosale|robiola|feta|squacquerone|mascarpone|stracciatella|casatella/.test(
      s,
    )
  )
    t.add('cheese');
  if (
    /\b(yogurt|skyr|kefir)\b|\blatte\b|dessert proteico/.test(s) &&
    !/fiocchi di latte|latte di (mandorla|cocco|riso|avena)|bevanda di (riso|avena|mandorla)|latte di mandorla\/cocco/.test(
      s,
    )
  )
    t.add('dairy');
  return t;
}

// ------------------------------------------------------------------ tabella carne/pesce del protocollo e specificità degli alimenti
const DEF_TABLE = {
  manzo: { m: ['Filetto', 'Fesa', 'Sottofesa', 'Girello', 'Noce'], d: ['Controfiletto', 'Scamone', 'Spalla'], g: [] },
  maiale: { m: ['Lonza', 'Filetto'], d: ['Coscia', 'Carré'], g: [] },
  agnello: { m: ['Filetto', 'Cosciotto'], d: ['Carré'], g: [] },
  vitello: { m: ['Fesa', 'Girello'], d: ['Lombata', 'Scamone'], g: [] },
  pollo: { m: ['Petto'], d: ['Cosce'], g: [] },
  tacchino: { m: ['Petto'], d: ['Cosce'], g: [] },
  coniglio: { m: ['Cosciotti', 'Sella'], d: [], g: [] },
  pesci: {
    m: ['Merluzzo', 'Nasello', 'Spigola', 'Sogliola', 'Platessa', 'Rana pescatrice', 'Tonno al naturale'],
    d: ['Triglia', 'Dentice', 'Sarago', 'Trota', 'Orata'],
    g: ['Salmone', 'Sardine'],
  },
  molluschi: { m: ['Seppia', 'Polpo', 'Calamaro', 'Gamberetti'], d: ['Cozze', 'Vongole'], g: [] },
};
const splitCell = (c) =>
  String(c || '')
    .split(',')
    .map((x) =>
      x
        .replace(/\(.*?\)/g, '')
        .replace(/\.{2,}/g, '')
        .trim(),
    )
    .filter(Boolean);
export function parseTable(doc) {
  const T = JSON.parse(JSON.stringify(DEF_TABLE));
  for (const b of doc.general || []) {
    if (b.type !== 'table' || !b.rows || !b.rows[0] || !/animale/i.test(b.rows[0][0] || '')) continue;
    for (const r of b.rows.slice(1)) {
      const a = nz(r[0]).trim();
      if (!T[a]) continue;
      T[a] = { m: splitCell(r[1]), d: splitCell(r[2]), g: splitCell(r[3]) };
    }
  }
  return T;
}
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

// ------------------------------------------------------------------ righe (lines) del piano settimanale
// { id, f: id alimento (per le calorie), n: nome mostrato, q: quantità, u: unità mostrata, pu: grammi per unità, t: testo libero (se q è vuoto), gx: grammi per il calcolo se q è vuoto, bx: id del gruppo di scambio d'origine }
export const lineText = (l) => (l.q != null ? `${fmtNum(l.q, 2)} ${l.u || 'g'}` : l.t || '');
// il nome del protocollo senza dettagli di cottura/tipologia che in una griglia compatta pesano solo (restano nel database)
export const tidy = (s) =>
  String(s == null ? '' : s)
    .replace(
      /\s*\((peso a crudo|crudo|meglio se integrale|facoltativo|non zuccherat[oi]|senza zuccheri aggiunti|es\.[^)]*|vedi tabella|da limitare|qualsiasi tipo|qualsiasi taglio)\)/gi,
      '',
    )
    .replace(/\s+possibilmente con la buccia/i, ' con buccia')
    .replace(/\s+/g, ' ')
    .trim();
// "2 uova", "1 banana" (il nome coincide con l'unità) oppure "Pane integrale 30 g"
const sameWord = (n, u) => {
  const a = nz(n).replace(/[^a-z]/g, ''),
    b = nz(u).replace(/[^a-z]/g, '');
  return (
    !!a &&
    !!b &&
    (a === b ||
      (a.slice(0, -1) === b.slice(0, -1) && Math.abs(a.length - b.length) <= 1) ||
      b.startsWith(a.slice(0, Math.max(3, a.length - 1))))
  );
};
export function lineParts(l) {
  if (l.q == null) return { name: l.n || '', qty: l.t || '' };
  const q = fmtNum(l.q, 2);
  const u = l.u || 'g';
  if (u !== 'g' && u !== 'ml' && sameWord(l.n, u)) return { name: `${q} ${u}`, qty: '' };
  return { name: l.n || '', qty: `${q} ${u}` };
}
export const lineLabel = (l) => {
  const p = lineParts(l);
  return p.qty ? `${p.name} ${p.qty}` : p.name;
};
export const lineGrams = (l) => (l.q != null ? l.q * (l.pu || 1) : l.gx || 0);
export const lineKcal = (db, l) => {
  const f = l.f && db.byId.get(l.f);
  return f ? (lineGrams(l) * (f.per100.kcal || 0)) / 100 : 0;
};
const mkLine = (o) => ({ q: null, u: 'g', pu: 1, ...o });
const rank = (l) =>
  /^olio/i.test(l.n)
    ? 3
    : /^verdure/i.test(l.n)
      ? 2
      : /^t[eè] o infuso|^caff/i.test(nz(l.n)) || l.n === 'Tè o infuso'
        ? 4
        : 0;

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
// wdb: database degli alimenti del piano settimanale (src/weekdb.js); se manca si usa quello predefinito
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
    return !!f && !displayName(f, variant).unavailable;
  };

  // alimenti del database settimanale che possono uscire da una riga generica del protocollo (null se la riga non ha un gruppo)
  function dbEntries(food) {
    const gks = groupsOfRow(food.id);
    if (!gks.length) return null;
    const out = [];
    for (const it of W.items) {
      const gk = effGroup(it, table);
      if (!gks.includes(gk)) continue;
      if (it.only && !it.only.includes(variant)) continue;
      if (it.not && it.not.includes(variant)) continue;
      out.push({ n: it.n, id: it.f, w: fqWeight(it.fq), it: it.id, gk, lenient: !!(groupOf(it.g) || {}).lenient });
    }
    return out;
  }

  // candidati di una riga (uno solo se non esistono specifici)
  function rowCands(row) {
    if (row.hidden) return null;
    const r = calc.byRow[row.id];
    const food = r && r.food;
    if (!food) return DRINK.test(nz(row.label)) ? [mk([mkLine({ n: 'Tè o infuso', t: '' })])] : null;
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
        } else if (f2.id === food.id && KEEP_UNIT.test(nz(unit))) {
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
        const key = nz(String(c.title || 'scelta').replace(/\(.*?\)/g, '')).trim() || 'scelta';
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

// ------------------------------------------------------------------ calcolo dei costi (frequenze, varietà, equilibrio)
const DUP = ['meat', 'fish', 'eggs', 'legumes', 'cheese', 'proc'];
const REPEAT = 1.5; // ogni ripetizione dello stesso alimento nella settimana costa un po': a parità di resto si preferisce variare
const PEN_STEP = 1;
const PEN_MAX = 6; // penalità per posizione nell'ordine di preferenza della settimana (max 6 posizioni)
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function evaluate(M, cells) {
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

function infoFromLines(M, db, lines) {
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

// ------------------------------------------------------------------ generazione
function prepare(M) {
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
export const newLine = (o) => ({ id: uid('w'), ...mkLine(o) });

// ------------------------------------------------------------------ firma del piano (per accorgersi che il piano è cambiato dopo la creazione della settimana)
export function weekSigOf(doc) {
  const t = JSON.stringify([doc.variant || null, doc.plan]);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + t.length;
}

// ------------------------------------------------------------------ porzioni miste (es. metà porzione di pasta e metà di pane)
// Le righe con lo stesso `mx` formano UNA porzione: rf = quantità della porzione intera di quell'alimento (es. pasta 70 g, pane 100 g),
// la quota di una riga è q / rf e la somma delle quote è sempre 1. Con 70 g di pasta e 50 g di pane (quota 50%) restano 35 g di pasta.
const roundQ = (x, u) =>
  u === 'g' || u === 'ml' ? Math.max(5, Math.round(x / 5) * 5) : Math.max(0.5, Math.round(x * 2) / 2);
export const shareOf = (l) => (l && l.mx && l.rf > 0 && l.q != null ? l.q / l.rf : 0);
const mixOf = (c, mx) => c.lines.filter((x) => x.mx === mx);
const dissolve = (ls) =>
  ls.forEach((x) => {
    delete x.mx;
    delete x.rf;
  });
// riporta a 1 la somma delle quote mantenendo i rapporti; se resta una sola riga torna alla porzione intera
function normalizeMix(c, mx) {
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
function leaveMix(c, l) {
  const mx = l.mx;
  if (!mx) return;
  delete l.mx;
  delete l.rf;
  const g = mixOf(c, mx);
  if (g.length === 1) dissolve(g);
}
// la riga l passa alla quantità q: le altre si ridistribuiscono in proporzione
function rebalanceMix(c, l, q) {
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
    const want = names.map(nz).sort().join('|');
    return (
      list.find(
        (cd) =>
          cd.lines
            .map((l) => nz(l.n))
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
        if (x.q != null && nz(x.n) === nz(n)) {
          if (!first) first = x;
          if (x.u === first.u && x.pu === first.pu) q += x.q;
        }
    return first ? { ...first, q: Math.round(q * 100) / 100 } : null;
  };
  const line1 = (bx, n) => {
    if (!bx) return fixedLine(n);
    const list = cat.get(bx || '') || [];
    for (const cd of list) {
      const l = cd.lines.find((x) => nz(x.n) === nz(n) && x.q != null);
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
      const r = cd ? cd.lines.find((x) => nz(x.n) === nz(l.n) && x.q != null) : line1(bx, l.n);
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
    (x) => x.lines && x.lines.length === 1 && nz(x.lines[0].n) === nz(line.n) && x.lines[0].q != null,
  );
  return a ? a.lines[0].q : line.q;
}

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
