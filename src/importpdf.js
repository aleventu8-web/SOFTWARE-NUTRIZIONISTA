// Lettura a blocchi di una dieta in PDF (colazioni, spuntini, pasti, gruppi «scegli una delle seguenti», condimenti), funzioni pure.
// Dalle righe del PDF (src/pdftext.js: testo, posizione, grandezza, grassetto) ricava i blocchi del piano come quelli dei protocolli:
// `alts` (opzioni: «Colazione mediterranea», «Pancake»…), `meal` (Pranzo, Cena…), `exchange` (gruppo di scambio), `foods`, `text`.
// Legge SOLO il piano: la parte generale (linee guida, tabelle, legenda) prima del primo pasto e le «Note» in fondo si saltano,
// perché vengono dal protocollo scelto. Ogni riga ha l'alimento abbinato alla tabella alimenti con un grado di sicurezza
// (`ok`, `check` da controllare, `none` non trovato): la bozza si rivede e si corregge prima di creare il piano (src/ui/importpdf.jsx).
import { makeMatcher, matchStatus } from './fuzzy.js';
import { norm } from './text.js';
import { uid } from './engine.js';

const clean = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
// due pezzi di una riga andata a capo («l’» + «avocado» → «l’avocado»)
const join = (a, b) => clean(/['’]$/.test(a) ? a + b : a + ' ' + b);
// «COLAZIONE» → «Colazione», «SPUNTINI (MATTINA & POMERIGGIO)» → «Spuntini (mattina & pomeriggio)»; il resto com'è
export function sentence(s) {
  const t = clean(s).replace(/\s*:$/, '');
  if (t !== t.toUpperCase() || !/[A-ZÀ-Ù]{3}/.test(t)) return t;
  const l = t.toLowerCase();
  return l.charAt(0).toUpperCase() + l.slice(1);
}

// ---------- abbinamento degli alimenti ----------
const FRUITS =
  'mela mele pera pere arancia arance kiwi pesca pesche albicocche ananas mandarini clementine prugne susine cachi melone anguria ciliegie nespole fichi banana banane'.split(
    ' ',
  );
const VEG =
  'insalata insalate lattuga rucola spinaci broccoli cavolfiore cavolo cavoli fagiolini carciofi melanzane pomodori funghi asparagi bietole bieta cicoria verza zucca radicchio valeriana songino minestrone'.split(
    ' ',
  );
function preferMap() {
  const by = (name) => (f) => f.name === name;
  const p = {
    pasta: by('Pasta di semola (peso a crudo)'),
    olio: by('Olio EVO'),
    latte: by('Latte parzialmente scremato'),
    pane: by('Pane (meglio se integrale)'),
    te: by('Bevanda: tè o infuso'),
    tisana: by('Bevanda: tè o infuso'),
    pesce: by('Pesce (qualsiasi tipo)'),
    carne: by('Carne (qualsiasi taglio)'),
    legumi: by('Legumi cotti (ceci, fagioli, lenticchie, piselli)'),
    uovo: by('Uova'),
    uova: by('Uova'),
    verdura: by('Verdure'),
    verdure: by('Verdure'),
    frutto: by('Frutta'),
    frutta: by('Frutta'),
  };
  for (const f of FRUITS) p[f] = by('Frutta');
  for (const v of VEG) p[v] = by('Verdure');
  return p;
}
export function foodMatcher(foods) {
  return makeMatcher(
    foods,
    (f) => [f.name, ...Object.values(f.labels || {}).filter((x) => typeof x === 'string')],
    preferMap(),
  );
}
const stemW = (w) => norm(w).replace(/(io|i|e|a|o)$/, '');
const unitOf = (food, word) => {
  if (!food || !word) return null;
  const s = stemW(word);
  return (food.units || []).find((u) => stemW(u.name) === s || stemW(u.plural || '') === s) || null;
};

// riga di testo → riga del piano: «250 g Latte proteico», «1 Porzione di frutta», «2 Uova intere», «Acqua»
const QTY = /^(\d+(?:[.,]\d+)?)\s*(g|gr|grammi|ml|kg|l)?\.?\s+(\S.*)$/i;
export const isQtyLine = (t) => QTY.test(clean(t));
export function readRow(text, foods, matcher) {
  const t = clean(text);
  const m = t.match(QTY);
  let qty = null,
    unit = 'g',
    name = t,
    count = false;
  if (m) {
    qty = parseFloat(m[1].replace(',', '.'));
    const u = (m[2] || '').toLowerCase();
    name = clean(m[3]);
    if (u === 'kg' || u === 'l') qty *= 1000;
    else if (!u) count = true; // «1 Porzione di frutta», «2 Uova intere»
  }
  const row = { id: uid('r'), foodId: null, qty, unit: 'g', src: t };
  // per i conteggi si prova anche senza la misura davanti («Porzione di frutta» → «frutta»)
  const lead = count ? name.match(/^(\S+)\s+(?:di\s+|d['’])?(.+)$/i) : null;
  let cands = matcher.match(name, 4);
  if (lead) {
    const alt = matcher.match(lead[2], 4);
    if (alt[0] && (!cands[0] || alt[0].score > cands[0].score + 0.05) && unitOf(alt[0].item, lead[1])) cands = alt;
  }
  const st = matchStatus(cands);
  row.match = st;
  row.cands = cands.map((c) => c.item.id);
  if (st === 'none') {
    row.free = true;
    row.label = name;
    if (count && qty != null) row.label = t; // senza alimento la misura resta scritta («1 Panino»)
    if (count) row.qty = null;
    return row;
  }
  const food = cands[0].item;
  row.foodId = food.id;
  if (count) {
    const u = (lead && unitOf(food, lead[1])) || (food.units || [])[0];
    if (u) row.unit = u.name;
    else {
      // conteggio senza misura nota per questo alimento: grammi da scrivere
      row.qty = null;
      row.match = 'check';
      row.why = `«${t}»: scrivi i grammi`;
    }
  }
  if (unit) row.unit = row.unit || unit;
  return row;
}

// ---------- righe del PDF → segni ----------
// h1/h2 titoli grandi, title titolo in grassetto (opzione), para testo a sinistra, food riga con quantità rientrata, sub testo rientrato
function tokens(rows) {
  if (!rows.length) return [];
  const sizes = rows.map((r) => r.size).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)] || 10;
  const left = Math.min(...rows.filter((r) => Math.abs(r.size - body) < 0.5).map((r) => r.xs[0]));
  const gaps = [];
  for (let i = 1; i < rows.length; i++) if (rows[i].page === rows[i - 1].page) gaps.push(rows[i - 1].y - rows[i].y);
  gaps.sort((a, b) => a - b);
  const lh = gaps.filter((g) => g > body * 0.8)[0]
    ? gaps.filter((g) => g > body * 0.8)[Math.floor(gaps.filter((g) => g > body * 0.8).length / 3)]
    : body * 1.5;
  const out = [];
  rows.forEach((r, i) => {
    const text = clean(r.cells.join(' '));
    if (!text) return;
    const prev = rows[i - 1];
    const gap = !prev || prev.page !== r.page ? false : prev.y - r.y > lh * 1.45;
    const indent = r.xs[0] - left > body * 1.2;
    let kind;
    if (r.size >= body * 1.6) kind = 'h1';
    else if (r.size >= body * 1.2) kind = 'h2';
    else if (indent) kind = isQtyLine(text) ? 'food' : 'sub';
    else if (r.bold) kind = 'title';
    else kind = isQtyLine(text) && r.cells.length === 1 ? 'food' : 'para';
    const last = out[out.length - 1];
    // paragrafo andato a capo: una sola riga di testo
    if (
      kind === 'para' &&
      last &&
      last.kind === 'para' &&
      !gap &&
      !/[.:!?]$/.test(last.text) &&
      r.cells.length === 1 &&
      last.cells === 1
    ) {
      last.text = join(last.text, text);
      return;
    }
    out.push({ kind, text, gap, cells: r.cells.length, page: r.page });
  });
  return out;
}

const MEAL =
  /colazion|spuntin|merend|pranzo|cena|\bpasti\b|\bpasto\b|peri[- ]?allen|pre[- ]?(allen|work|nanna)|post[- ]?(allen|work)|allenament|alleni|integrazion/i;
const STOP = /^(note( finali)?|annotazioni|consigli finali)\b/i;
const INTRO = /scegli tra le seguenti|in base al tuo gusto|scegli una delle seguenti opzioni in base/i;
const CHOOSE = /scegli|una delle seguenti|uno dei seguenti|una tra|uno tra|a scelta tra/i;
const open = (s) => (s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length || /(,|\bdi|\be|\bo|-)$/i.test(s);

// ---------- lettura del piano ----------
// rows: righe di pdfRows(); foods: tabella alimenti. → { plan: [blocchi], skipped: numero di righe saltate (parte generale e note),
// who: nome in testa al PDF (se c'è), warn: [] }
export function readDietPdf(rows, foods) {
  const matcher = foodMatcher(foods);
  const tk = tokens(rows);
  const who =
    rows[0] &&
    rows[0].page === 0 &&
    !rows[0].bold &&
    rows[0].cells.length === 1 &&
    /^[A-ZÀ-Ù][a-zà-ù'’]+(\s+[A-ZÀ-Ù][a-zà-ù'’]+)+$/.test(clean(rows[0].cells[0]))
      ? clean(rows[0].cells[0])
      : '';
  let start = tk.findIndex((t) => (t.kind === 'h1' || t.kind === 'h2' || t.kind === 'title') && MEAL.test(t.text));
  if (start < 0) {
    // nessun titolo di pasto: dal titolo che precede la prima riga con quantità
    const f = tk.findIndex((t) => t.kind === 'food');
    start = f < 0 ? tk.length : f;
    while (start > 0 && !/^h|title/.test(tk[start - 1].kind)) start--;
    if (start > 0) start--;
  }
  let end = tk.findIndex(
    (t, i) => i > start && (t.kind === 'h1' || t.kind === 'h2' || t.kind === 'title') && STOP.test(t.text),
  );
  if (end < 0) end = tk.length;
  const T = tk.slice(start, end);
  const skipped = start + (tk.length - end);

  const plan = [];
  let meal = null; // pasto aperto
  let alts = null; // gruppo di opzioni aperto
  let opt = null; // opzione aperta
  let grp = null; // elenco di alimenti o gruppo di scambio aperto
  let pend = null; // titolo in attesa: diventa gruppo di opzioni, pasto o titolo di sezione
  let note = null; // nota aperta (testo che continua sulla riga sotto)
  const holder = () => (opt ? opt.children : meal ? meal.children : plan);
  const closeGrp = () => {
    if (grp && !grp.rows.length) {
      // titolo senza alimenti sotto: era un testo
      const i = grp._in.indexOf(grp);
      if (i >= 0) grp._in.splice(i, 1, { id: uid('b'), type: 'text', kind: 'p', text: grp.title });
    }
    if (grp) delete grp._in;
    grp = null;
    note = null;
  };
  const closeAll = () => {
    closeGrp();
    meal = alts = opt = null;
  };
  const flushPend = (asMeal) => {
    if (!pend) return;
    const p = pend;
    pend = null;
    if (asMeal) {
      meal = { id: uid('b'), type: 'meal', title: sentence(p.text), children: [] };
      plan.push(meal);
    } else plan.push({ id: uid('b'), type: 'text', kind: 'h2', text: sentence(p.text) });
  };
  const newGrp = (title, exchange) => {
    closeGrp();
    const into = holder();
    grp = exchange
      ? {
          id: uid('b'),
          type: 'exchange',
          title: title || 'Scegli una delle seguenti opzioni',
          rows: [],
          rule: 'kcal',
          count: 'avg',
        }
      : { id: uid('b'), type: 'foods', title: title || null, rows: [] };
    grp._in = into;
    into.push(grp);
    return grp;
  };
  const addText = (text, kind) => {
    closeGrp();
    const b = { id: uid('b'), type: 'text', kind, text };
    holder().push(b);
    note = b;
  };

  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    const next = T[i + 1];
    if (t.kind === 'h1' || t.kind === 'h2') {
      flushPend(false);
      closeAll();
      pend = t;
      continue;
    }
    if (t.kind === 'para') {
      // testo che continua sulla riga sotto (stesso paragrafo)
      if (note && note.type === 'text' && !t.gap && !/[.:!?]$/.test(note.text)) {
        note.text = join(note.text, t.text);
        continue;
      }
      if (INTRO.test(t.text) && next && next.kind === 'title') {
        // «Scegli tra le seguenti opzioni…»: poi le opzioni
        closeGrp();
        if (pend) {
          const p = pend;
          pend = null;
          alts = { id: uid('b'), type: 'alts', title: sentence(p.text), count: 'first', options: [], intro: t.text };
          plan.push(alts);
          meal = null;
        } else if (meal && !meal.children.length) {
          // il pasto aperto diventa un gruppo di opzioni
          const i0 = plan.indexOf(meal);
          alts = { id: uid('b'), type: 'alts', title: meal.title, count: 'first', options: [], intro: t.text };
          plan.splice(i0, 1, alts);
          meal = null;
        } else {
          alts = {
            id: uid('b'),
            type: 'alts',
            title: 'Scegli una delle seguenti opzioni',
            count: 'first',
            options: [],
            intro: t.text,
          };
          holder().push(alts);
        }
        opt = null;
        continue;
      }
      // titolo di un gruppo: «Condimento:», «Carboidrati (scegli una delle seguenti opzioni):», «…uno dei seguenti carboidrati:»
      const followed = next && next.kind === 'food';
      const isHead = /:$/.test(t.text) || (CHOOSE.test(t.text) && followed);
      if (isHead && (followed || t.text.length <= 70)) {
        if (pend) flushPend(true);
        if (alts && !opt) alts = null;
        const ttl = t.text.replace(/\s*:$/, '');
        if (CHOOSE.test(ttl) && ttl.length > 70) {
          addText(t.text, 'p');
          newGrp('', true);
        } else newGrp(ttl, CHOOSE.test(ttl));
        continue;
      }
      // testo semplice: sotto un titolo grande è un'introduzione della sezione, sotto un titolo medio apre il pasto
      if (pend) flushPend(pend.kind === 'h2');
      if (alts) {
        alts = opt = null;
      }
      // «Verdure: quantità libera, indicativamente 200 g (…)»: come nei protocolli, elenco «Verdure» con la nota sotto
      const vg = /^verdure\b[^:]*:\s*(.+)$/i.exec(t.text);
      const veg = vg && foods.find((f) => f.id === 'f-verdure');
      if (vg && veg) {
        closeGrp();
        const g = /(\d+)\s*g\b/.exec(vg[1]);
        const b = {
          id: uid('b'),
          type: 'foods',
          title: 'Verdure',
          note: vg[1].charAt(0).toUpperCase() + vg[1].slice(1),
          vegname: 'Verdure',
          rows: [
            { id: uid('r'), foodId: veg.id, hidden: true, unit: 'g', qty: g ? +g[1] : null, match: 'ok', src: t.text },
          ],
        };
        holder().push(b);
        note = b;
        continue;
      }
      addText(t.text, 'p');
      continue;
    }
    if (t.kind === 'title') {
      if (alts) {
        closeGrp();
        opt = { id: uid('o'), title: sentence(t.text), children: [] };
        alts.options.push(opt);
        continue;
      }
      // titoli in grassetto senza «scegli tra»: diventano opzioni di un gruppo se ne arrivano più d'uno, altrimenti un pasto
      closeGrp();
      const moreTitles = T.slice(i + 1).findIndex((x) => x.kind === 'title' || x.kind === 'h1' || x.kind === 'h2');
      const nextIsTitle = moreTitles >= 0 && T[i + 1 + moreTitles].kind === 'title';
      if (nextIsTitle) {
        const base = pend
          ? sentence(pend.text)
          : meal && !meal.children.length
            ? meal.title
            : 'Scegli una delle seguenti opzioni';
        if (meal && !meal.children.length) plan.splice(plan.indexOf(meal), 1);
        pend = null;
        meal = null;
        alts = { id: uid('b'), type: 'alts', title: base, count: 'first', options: [] };
        plan.push(alts);
        opt = { id: uid('o'), title: sentence(t.text), children: [] };
        alts.options.push(opt);
      } else {
        flushPend(false);
        meal = { id: uid('b'), type: 'meal', title: sentence(t.text), children: [] };
        plan.push(meal);
      }
      continue;
    }
    if (t.kind === 'food') {
      if (pend) flushPend(true);
      if (alts && !opt) {
        alts = null;
      }
      if (!grp || (t.gap && grp.rows.length)) newGrp(null, false);
      grp.rows.push(readRow(t.text, foods, matcher));
      note = null;
      continue;
    }
    if (t.kind === 'sub') {
      const last = grp && grp.rows[grp.rows.length - 1];
      // nome lungo andato a capo («…crema di» + «pistacchio, crema di nocciola)»)
      if (last && !t.gap && !note && open(last.src)) {
        const nr = readRow(join(last.src, t.text), foods, matcher);
        grp.rows[grp.rows.length - 1] = { ...nr, id: last.id };
        continue;
      }
      // nota che continua
      const noteText = note && (note.type === 'text' ? note.text : note.note || '');
      if (note && !t.gap && noteText && !/[.!?]$/.test(noteText)) {
        if (note.type === 'exchange' || note.type === 'foods') note.note = join(note.note, t.text);
        else note.text = join(note.text, t.text);
        continue;
      }
      const words = t.text.split(' ').length;
      const sentenceLike = /[.!?]$/.test(t.text) || words > 8;
      if (/^oppure\b/i.test(t.text) || (sentenceLike && !(grp && grp.type === 'exchange'))) {
        // «oppure cioccolato fondente >75%»: nota fra gli alimenti, poi si continua in un elenco nuovo
        addText(t.text, 'note');
        continue;
      }
      if (sentenceLike && grp && grp.type === 'exchange') {
        grp.note = grp.note ? join(grp.note, t.text) : t.text;
        note = grp;
        continue;
      }
      // alimento senza quantità («Acqua», «Dolcificante / aroma»)
      if (pend) flushPend(true);
      if (!grp || (t.gap && grp.rows.length)) newGrp(null, false);
      grp.rows.push(readRow(t.text, foods, matcher));
      continue;
    }
  }
  flushPend(false);
  closeGrp();
  // gruppi di scambio: la prima riga fa da riferimento; i grammi restano quelli scritti nel PDF
  const fix = (b) => {
    if (b.type === 'exchange') {
      b.rows.forEach((r) => (r.auto = false));
      if (b.rows[0]) b.refId = b.rows[0].id;
    }
    (b.children || []).forEach(fix);
    (b.options || []).forEach((o) => o.children.forEach(fix));
  };
  plan.forEach(fix);
  // gruppi di opzioni rimasti senza opzioni: si tolgono
  const out = plan.filter((b) => b.type !== 'alts' || b.options.length);
  return { plan: out, skipped, who };
}

// ---------- dalla bozza al piano ----------
// conta le righe da guardare: { rows, check, none }
export function draftStats(plan) {
  const s = { rows: 0, check: 0, none: 0 };
  const walk = (b) => {
    for (const r of b.rows || []) {
      s.rows++;
      if (!r.foodId) s.none++;
      else if (r.match === 'check') s.check++;
    }
    (b.children || []).forEach(walk);
    (b.options || []).forEach((o) => o.children.forEach(walk));
  };
  plan.forEach(walk);
  return s;
}
// toglie i campi della bozza (testo letto, candidati, grado di sicurezza)
export function cleanDraft(plan) {
  const row = ({ src, match, cands, why, ...r }) =>
    r.foodId ? (delete r.free, delete r.label, r) : { ...r, free: true, label: r.label || src || '' }; // eslint-disable-line no-unused-vars
  const blk = (b) => {
    const o = { ...b };
    if (o.rows) o.rows = o.rows.map(row);
    if (o.children) o.children = o.children.map(blk);
    if (o.options) o.options = o.options.map((x) => ({ ...x, children: x.children.map(blk) }));
    return o;
  };
  return JSON.parse(JSON.stringify(plan.map(blk)));
}
