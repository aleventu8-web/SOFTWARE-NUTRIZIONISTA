// Parte generale della scheda: testi liberi all'inizio del PDF, a blocchi come la parte generale della dieta
// (titolo, sottotitolo, paragrafo, elenco, nota). Funzioni pure: niente DOM, si provano in Node.
// Fino al 30/11/2026 la parte generale aveva una struttura fissa (principi con icona, riscaldamento a fasi,
// «Come progredire», legenda): `normText` la trasforma in blocchi, con lo stesso contenuto e lo stesso ordine.

export const GEN_KINDS = {
  h2: 'Titolo',
  h3: 'Sottotitolo',
  p: 'Paragrafo',
  ul: 'Elenco',
  note: 'Nota',
  pb: 'Nuova pagina',
};
const LEGACY = ['principi', 'riscaldamento', 'progressione', 'legenda'];
const RPE_LINE = 'RPE — Sforzo percepito su scala 1–10: RPE 8 = ti restano circa 2 ripetizioni prima del cedimento.';

let _n = 0;
export const genId = () => 'g' + Math.random().toString(36).slice(2, 7) + (++_n).toString(36);
export const newGen = (kind = 'p', text = '') => ({ id: genId(), kind: GEN_KINDS[kind] ? kind : 'p', text });

const str = (s) => (typeof s === 'string' ? s : s == null ? '' : String(s));
const isLegacy = (t) => !!t && !Array.isArray(t.blocks) && LEGACY.some((k) => k in t);

// testi della vecchia struttura → blocchi. `cv` = vista del paziente della scheda: una parte che il professionista
// aveva spento nel PDF diventa «solo professionista», così il PDF resta identico. Gli id sono fissi (g1, g2…):
// la stessa scheda letta due volte dà gli stessi blocchi.
export function legacyToBlocks(t, cv, scale) {
  const out = [];
  const add = (kind, text, hidden) => {
    const b = { id: 'g' + (out.length + 1), kind, text: str(text) };
    if (hidden) b.hidden = true;
    out.push(b);
  };
  const off = (k) => !!cv && cv[k] === false;
  const pr = Array.isArray(t.principi) ? t.principi : [];
  if (pr.length) {
    add('h2', "Principi dell'allenamento", off('principi'));
    for (const x of pr) {
      if (str(x.title).trim()) add('h3', x.title, off('principi'));
      if (str(x.body).trim()) add('p', x.body, off('principi'));
    }
  }
  const wu = Array.isArray(t.riscaldamento) ? t.riscaldamento : [];
  if (wu.length) {
    add('h2', 'Riscaldamento', off('riscaldamento'));
    for (const x of wu) {
      const head = [str(x.title).trim(), str(x.time).trim()].filter(Boolean).join(' · ');
      if (head) add('h3', head, off('riscaldamento'));
      if (str(x.body).trim()) add('p', x.body, off('riscaldamento'));
    }
  }
  if (str(t.progressione).trim()) {
    add('h2', 'Come progredire', off('progressione'));
    add('p', t.progressione, off('progressione'));
  }
  const lg = Array.isArray(t.legenda) ? t.legenda : [];
  if (lg.length) {
    add('h2', 'Legenda', off('legenda'));
    const lines = lg.map((x) =>
      scale === 'RPE' && x.k === 'RIR' ? RPE_LINE : [str(x.k).trim(), str(x.v).trim()].filter(Boolean).join(' — '),
    );
    add('ul', lines.filter(Boolean).join('\n'), off('legenda'));
  }
  return out;
}

// testi della scheda nella forma attuale: { blocks, footerTip, footerRef, pro? }. Non cambia l'oggetto ricevuto.
export function normText(t, cv, scale) {
  const src = t || {};
  const out = { ...src };
  out.blocks = isLegacy(src) ? legacyToBlocks(src, cv, scale) : Array.isArray(src.blocks) ? src.blocks : [];
  for (const k of LEGACY) delete out[k];
  if (typeof out.footerTip !== 'string') out.footerTip = '';
  if (typeof out.footerRef !== 'string') out.footerRef = '';
  return out;
}

// i blocchi della parte generale di una scheda (o di un protocollo, che non ha vista del paziente)
export const genBlocks = (plan) =>
  normText(plan && plan.text, plan && plan.clientView, plan && plan.params && plan.params.scale).blocks;

// quello che vede il paziente: niente blocchi «solo professionista» né vuoti; senza la parte generale se spenta
export function genForClient(plan) {
  const cv = (plan && plan.clientView) || {};
  if (cv.general === false) return [];
  const out = [];
  for (const b of genBlocks(plan)) {
    if (b.hidden) continue;
    if (b.kind === 'pb') {
      // un'interruzione di pagina serve solo tra due testi: mai all'inizio né due di fila
      if (out.length && out[out.length - 1].kind !== 'pb') out.push(b);
      continue;
    }
    if (str(b.text).trim()) out.push(b);
  }
  while (out.length && out[out.length - 1].kind === 'pb') out.pop();
  return out;
}

// gruppi da tenere sulla stessa pagina del PDF: un titolo o un sottotitolo con i testi che lo seguono
// (un titolo seguito subito da un sottotitolo sta nello stesso gruppo). `pb` chiude il gruppo e manda il seguente
// a pagina nuova. Ritorna [{ blocks, breakBefore, size }] (size = caratteri, per non bloccare gruppi lunghi più di una pagina).
export function genGroups(blocks) {
  const groups = [];
  let cur = null;
  let brk = false;
  for (const b of blocks) {
    if (b.kind === 'pb') {
      if (cur) cur = null;
      brk = groups.length > 0;
      continue;
    }
    const head = b.kind === 'h2' || b.kind === 'h3';
    const joinHead = cur && b.kind === 'h3' && cur.blocks.length === 1 && cur.blocks[0].kind === 'h2';
    if (!cur || (head && !joinHead)) {
      cur = { blocks: [], breakBefore: brk, size: 0 };
      groups.push(cur);
      brk = false;
    }
    cur.blocks.push(b);
    cur.size += str(b.text).length + 80;
  }
  return groups;
}

// scala RIR/RPE: nelle schede nuove la riga della legenda segue la scala scelta
export function fitScale(blocks, scale) {
  if (scale !== 'RPE') return blocks;
  return blocks.map((b) =>
    b.kind === 'ul'
      ? {
          ...b,
          text: str(b.text)
            .split('\n')
            .map((l) => (/^RIR\b/.test(l.trim()) ? RPE_LINE : l))
            .join('\n'),
        }
      : b,
  );
}

// comprimere i titoli: le stesse regole della dieta (src/docfold.js)
export { hiddenByFold, countUnder } from '../../src/docfold.js';

// riassunto per l'intestazione chiusa della «Parte generale»: i primi titoli, o quanti testi
export function genSummary(blocks) {
  const heads = blocks
    .filter((b) => b.kind === 'h2' && str(b.text).trim())
    .map((b) =>
      str(b.text)
        .trim()
        .replace(/[:.]+$/, ''),
    );
  const short = (s) => (s.length > 30 ? s.slice(0, 29).trimEnd() + '…' : s);
  const bits = heads.slice(0, 3).map(short);
  if (heads.length > 3) bits.push(`altri ${heads.length - 3} titoli`);
  if (!heads.length && blocks.length) bits.push(blocks.length === 1 ? '1 testo' : `${blocks.length} testi`);
  return bits.join(' · ');
}
