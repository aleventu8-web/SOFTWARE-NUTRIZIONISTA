// Aggiornamento della tabella alimenti già salvata nel browser con le novità della tabella di serie (data/foods.json).
//
// Chi ha modificato la propria tabella la vede al posto di quella di serie, quindi gli alimenti aggiunti o le etichette corrette
// dopo non le riceverebbe mai. La tabella di serie ha una revisione: ogni alimento porta
//   since  la revisione in cui è stato aggiunto
//   rev    la revisione in cui sono cambiati i suoi valori o le sue etichette delle varianti (senza lattosio, senza glutine…)
//   was    le etichette di prima, per variante: stringa · null = «non previsto» · false = nessuna etichetta
//   was100 i valori per 100 g di prima (tutti), se sono stati corretti
// La tabella salvata si aggiorna senza perdere nulla di ciò che l'utente ha fatto:
//   · gli alimenti nuovi si aggiungono, a meno che non ci sia già un alimento con lo stesso id o lo stesso nome
//   · un'etichetta corretta si cambia solo se nella tabella salvata ha ancora il valore di prima (se l'utente l'ha già
//     modificata a mano resta com'è); lo stesso per i valori per 100 g, che si cambiano solo se sono ancora tutti quelli di prima
//   · ciò che l'utente ha cancellato non torna, perché una revisione già vista non si ripete
const ABSENT = Symbol('assente');
const ORDER = ['sl', 'sg', 'rf', 'fm', 'ck']; // ordine abituale delle varianti nelle etichette
const key = (s) =>
  String(s || '')
    .trim()
    .toLowerCase();

// revisione della tabella di serie (1 = prima che esistessero le revisioni)
export const foodsRev = (defaults) => (defaults || []).reduce((m, f) => Math.max(m, f.since || 0, f.rev || 0), 1);

// copia dell'alimento di serie senza i campi che servono solo all'aggiornamento
const clean = (f) => {
  const { since, rev, was, was100, ...rest } = f;
  return JSON.parse(JSON.stringify(rest));
};

const getLab = (food, k) =>
  food.labels && Object.prototype.hasOwnProperty.call(food.labels, k) ? food.labels[k] : ABSENT;
const wasOf = (v) => (v === false ? ABSENT : v);
// valori per 100 g uguali a quelli di prima (null e assente valgono uguale; i numeri salvati come testo contano come numeri)
const P100 = ['pro', 'fat', 'cho', 'fib', 'chol', 'kcal'];
const sameP100 = (a, b) =>
  !!a &&
  !!b &&
  P100.every((k) => {
    const x = a[k] == null || a[k] === '' ? null : Number(a[k]);
    const y = b[k] == null || b[k] === '' ? null : Number(b[k]);
    return x === y || (x !== null && y !== null && Math.abs(x - y) < 1e-9);
  });

// stored: tabella salvata · defaults: tabella di serie · seen: ultima revisione già applicata a `stored` (assente = 1)
// Ritorna { foods, rev, added, fixed }: `rev` è la revisione da segnare come vista, `foods` è `stored` stesso se non c'è nulla da fare.
export function syncFoods(stored, defaults, seen) {
  const rev = foodsRev(defaults);
  const from = Number.isFinite(Number(seen)) && Number(seen) >= 1 ? Number(seen) : 1;
  const out = { foods: stored, rev, added: 0, fixed: 0 };
  if (!Array.isArray(stored) || !stored.length || !Array.isArray(defaults) || from >= rev) return out;
  let foods = stored.slice();
  const ids = new Set(foods.map((f) => f.id));
  const names = new Set(foods.map((f) => key(f.name)));
  // etichette e valori corretti
  const fixedIds = new Set();
  for (const d of defaults) {
    if (!(d.rev > from) || (!d.was && !d.was100)) continue;
    const i = foods.findIndex((f) => f.id === d.id);
    if (i < 0) continue;
    let labels = null;
    for (const k of Object.keys(d.was || {})) {
      const cur = getLab(foods[i], k);
      const old = wasOf(d.was[k]);
      if (cur !== old) continue; // l'utente l'ha già cambiata: resta la sua
      labels = labels || { ...(foods[i].labels || {}) };
      if (Object.prototype.hasOwnProperty.call(d.labels || {}, k)) labels[k] = d.labels[k];
      else delete labels[k];
    }
    if (labels) {
      labels = Object.fromEntries(
        [...ORDER, ...Object.keys(labels).filter((k) => !ORDER.includes(k))]
          .filter((k) => k in labels)
          .map((k) => [k, labels[k]]),
      );
      foods[i] = { ...foods[i], labels };
      fixedIds.add(d.id);
    }
    // valori per 100 g: solo se l'utente non li ha toccati (anche uno solo cambiato a mano: restano i suoi)
    if (d.was100 && d.per100 && sameP100(foods[i].per100, d.was100)) {
      foods[i] = { ...foods[i], per100: { ...d.per100 } };
      fixedIds.add(d.id);
    }
  }
  out.fixed = fixedIds.size;
  // alimenti nuovi: vicino a quello che li precede nella tabella di serie
  defaults.forEach((d, di) => {
    if (!(d.since > from) || ids.has(d.id) || names.has(key(d.name))) return;
    let at = foods.length;
    for (let j = di - 1; j >= 0; j--) {
      const p = foods.findIndex((f) => f.id === defaults[j].id);
      if (p >= 0) {
        at = p + 1;
        break;
      }
    }
    foods.splice(at, 0, clean(d));
    ids.add(d.id);
    names.add(key(d.name));
    out.added++;
  });
  out.foods = out.added || out.fixed ? foods : stored;
  return out;
}

// frase per l'avviso all'utente («2 alimenti nuovi, 5 alimenti corretti»), vuota se non è cambiato nulla
export function syncNote(r) {
  const parts = [];
  if (r.added) parts.push(r.added === 1 ? '1 alimento nuovo' : `${r.added} alimenti nuovi`);
  if (r.fixed)
    parts.push(
      r.fixed === 1 ? '1 alimento corretto (valori o etichette)' : `${r.fixed} alimenti corretti (valori o etichette)`,
    );
  return parts.length ? 'Tabella alimenti aggiornata: ' + parts.join(', ') : '';
}
