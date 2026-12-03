// Abbinamento «a somiglianza» di un testo scritto a mano (un alimento in un Word, un esercizio in un Excel) alle voci del database.
// Confronta le parole (senza accenti, al singolare grossolano), dà meno peso a quelle generiche («crudo», «fresco», «integrale»)
// e a quelle che nel database non compaiono mai. Funzioni pure: le usano src/importdiet.js e schede-allenamento/src/importfile.js.
import { norm } from './text.js';

const STOP = new Set(
  'di del della dello dei degli delle da dal dalla con col senza a al alla allo ai agli alle in nel nella su sul sulla per tra fra e ed o od oppure il lo la i gli le un uno una es ecc etc tipo vedi tabella solo meglio se possibilmente preferibilmente qualsiasi altro altra altri altre concessa consentita consentito circa q b qb piacere volonta scelta stagione n nr gr g ml kg peso netto scarti scolato'.split(
    ' ',
  ),
);
// parole che precisano ma non cambiano la sostanza: contano la metà
const SOFT = new Set(
  'integrale integrali fresco fresca freschi fresche magro magra magri magre light medio media medi grande piccolo piccola bio biologico misto mista naturale classico classica bianco bianca buccia tritati tritato decorticati intero intera parzialmente secco secca secchi secche'.split(
    ' ',
  ),
);
const stem = (w) => (w.length > 3 ? w.replace(/(io|i|e|a|o)$/, '') : w); // «manubrio» e «manubri», «uovo» e «uova» hanno la stessa radice
// «crudo» e «cotto» contano poco (verdure cotte = verdure) ma distinguono il prosciutto cotto dal crudo
const LIGHT = /^(crud|cott|sgocciolat)[oaie]$/;
const softW = (w) => (LIGHT.test(w) ? 0.25 : SOFT.has(w) ? 0.5 : 1);

// parole di un testo: [{ s: radice, w: peso }]; `paren` = false esclude ciò che sta fra parentesi
export function words(text, { paren = true } = {}) {
  let t = norm(text)
    .replace(/(d'|di )?oliva extra ?vergine|extra ?vergine( di| d'| d)? ?oliva|\bevo\b/g, ' evo ')
    .replace(/[’`]/g, "'");
  if (!paren) t = t.replace(/\([^)]*\)/g, ' ');
  return t
    .replace(/[^a-z0-9%]+/g, ' ')
    .split(' ')
    .filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d/.test(w))
    .map((w) => ({ s: stem(w), w: softW(w) }));
}
const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));

// indice delle voci: names(item) → nomi con cui riconoscerla (nome, alias, nomi nelle varianti…)
export function makeMatcher(items, names, prefer = {}) {
  const idx = items.map((it, i) => {
    const ns = names(it).filter(Boolean);
    return {
      it,
      i,
      forms: ns.map((n) => ({ all: words(n), core: words(n, { paren: false }), n: norm(n).trim() })),
    };
  });
  const vocabSet = new Set();
  idx.forEach((x) => x.forms.forEach((f) => f.all.forEach((w) => vocabSet.add(w.s))));
  const vocab = [...vocabSet];
  const known = (s) => vocabSet.has(s) || vocab.some((v) => same(v, s));
  const pref = new Map(
    Object.entries(prefer).map(([k, v]) => [
      words(k)
        .map((w) => w.s)
        .join(' '),
      v,
    ]),
  );
  // le voci più simili al testo: [{ item, score }] dal più simile; score fra 0 e 1
  function match(text, n = 4) {
    const q = words(text);
    if (!q.length) return [];
    const key = q.map((w) => w.s).join(' ');
    const qn = norm(text).trim();
    const qw = q.map((w) => ({ ...w, w: known(w.s) ? w.w : w.w * 0.25 })); // parole che nel database non ci sono: contano poco
    const qTot = qw.reduce((a, w) => a + w.w, 0);
    const res = [];
    for (const x of idx) {
      let best = 0;
      for (const f of x.forms) {
        if (f.n === qn) {
          best = 1;
          break;
        }
        let hit = 0;
        for (const w of qw) if (f.all.some((c) => same(c.s, w.s))) hit += w.w;
        if (!hit) continue;
        const cTot = f.core.reduce((a, c) => a + c.w, 0) || 1;
        let cHit = 0;
        for (const c of f.core) if (q.some((w) => same(c.s, w.s))) cHit += c.w;
        let sc = 0.7 * (hit / qTot) + 0.3 * Math.min(1, cHit / cTot);
        if (f.core[0] && same(f.core[0].s, q[0].s)) sc += 0.05;
        // il testo intero dentro il nome («prosciutto cotto» in «Affettati (es. prosciutto cotto)»)
        if (
          qn.length >= 5 &&
          new RegExp('(^|[^a-z])' + qn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(f.n)
        )
          sc = Math.max(sc, 0.9);
        best = Math.max(best, Math.min(0.99, sc));
      }
      if (best > 0) res.push({ item: x.it, score: best, i: x.i });
    }
    // parole generiche con una voce preferita («pasta» → pasta di semola, «insalata» → verdure)
    const p = pref.get(key);
    if (p) {
      let hit = res.find((r) => p(r.item));
      if (!hit) {
        const x = idx.find((y) => p(y.it));
        if (x) res.push((hit = { item: x.it, score: 0, i: x.i }));
      }
      if (hit) hit.score = Math.max(hit.score, 0.97);
    }
    res.sort((a, b) => b.score - a.score || a.i - b.i);
    return res.slice(0, n).map(({ item, score }) => ({ item, score: Math.round(score * 100) / 100 }));
  }
  return { match };
}

// quanto è sicuro l'abbinamento: 'ok' (giusto quasi certamente), 'check' (da controllare), 'none' (non trovato)
export function matchStatus(cands) {
  const a = cands[0],
    b = cands[1];
  if (!a || a.score < 0.5) return 'none';
  if (a.score >= 0.8 && (!b || a.score - b.score >= 0.05 || a.score >= 0.97)) return 'ok';
  return 'check';
}
