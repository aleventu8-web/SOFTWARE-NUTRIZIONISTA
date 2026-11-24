// Numeri scritti a mano: «82,4», «82.4», « 82 » → numero; il resto (vuoto, lettere, due separatori) → null.
// Unico punto in cui si legge un numero digitato: lo usano le misure, la composizione corporea e il fabbisogno.
export const parseNum = (s) => {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  if (s == null) return null;
  const t = String(s).trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
};
