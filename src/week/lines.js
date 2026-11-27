// Piano settimanale · giorni e «righe» delle celle (alimento, quantità, unità, testo libero): lettura, etichette, grammi e kcal.
import { fmtNum, uid } from '../engine.js';
import { norm } from '../text.js';
import { eyeConvertible } from '../occhio.js';

export const DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];

export const DAYS_S = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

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
  const a = norm(n).replace(/[^a-z]/g, ''),
    b = norm(u).replace(/[^a-z]/g, '');
  return (
    !!a &&
    !!b &&
    (a === b ||
      (a.slice(0, -1) === b.slice(0, -1) && Math.abs(a.length - b.length) <= 1) ||
      b.startsWith(a.slice(0, Math.max(3, a.length - 1))))
  );
};

// eye (facoltativo, da lineEye): porzioni a occhio del piano, «Pasta 80 g ≈ 1 pugno» o «Pasta 1 pugno»
export function lineParts(l, eye) {
  if (l.q == null) return { name: l.n || '', qty: l.t || '' };
  const q = fmtNum(l.q, 2);
  const u = l.u || 'g';
  if (u !== 'g' && u !== 'ml' && sameWord(l.n, u)) return { name: `${q} ${u}`, qty: '' };
  const e = eye && eyeConvertible(u) ? eye.of(l) : null;
  if (e) return { name: l.n || '', qty: eye.mode === 'eye' ? e.text : `${q} ${u} ≈ ${e.text}` };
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

export const mkLine = (o) => ({ q: null, u: 'g', pu: 1, ...o });

export const newLine = (o) => ({ id: uid('w'), ...mkLine(o) });
