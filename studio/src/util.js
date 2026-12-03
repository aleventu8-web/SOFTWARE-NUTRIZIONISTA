// Funzioni di servizio del programma principale: nomi, firme, date, lettura e scrittura sicure di localStorage.

// confronto dei nomi: minuscole, senza accenti, spazi singoli («Rossi  Mario» = «rossi mario»)
export const normName = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const clean = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
export const joinName = (a, b) => clean(`${clean(a)} ${clean(b)}`);

// «ROSSI» e «rossi» diventano «Rossi» (anche dopo apostrofo o trattino); le parole già scritte con maiuscole e minuscole non si toccano
export const smartCase = (s) =>
  clean(s)
    .split(' ')
    .map((w) =>
      w && (w === w.toUpperCase() || w === w.toLowerCase())
        ? w.toLowerCase().replace(/(^|['’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
        : w,
    )
    .join(' ');

// firma veloce di un testo (lunghezza + hash): serve a capire se qualcosa è cambiato, non è una protezione
export const sigStr = (t) => {
  t = String(t == null ? '' : t);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return t.length + ':' + (h >>> 0).toString(36);
};

export const uid = (p = 'p') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const lsRaw = (k) => {
  try {
    return window.localStorage.getItem(k);
  } catch (e) {
    return null;
  }
};
export const lsRawSet = (k, v) => {
  try {
    window.localStorage.setItem(k, v);
    return true;
  } catch (e) {
    return false;
  }
};
export const lsDel = (k) => {
  try {
    window.localStorage.removeItem(k);
  } catch (e) {
    /* storage non disponibile */
  }
};
export const readJSON = (k, fb) => {
  try {
    const v = window.localStorage.getItem(k);
    return v ? JSON.parse(v) : fb;
  } catch (e) {
    return fb;
  }
};
export const writeJSON = (k, v) => lsRawSet(k, JSON.stringify(v));

// valori «vuoti» che le due parti del programma scrivono da sole all'avvio: per i confronti equivalgono a «niente»
export const isEmptyRaw = (raw) => raw == null || raw === '' || raw === 'null' || raw === '[]' || raw === '{}';

// date
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export const tsOf = (x) => {
  if (!x) return 0;
  if (typeof x === 'number') return x;
  const t = Date.parse(String(x).length === 10 ? x + 'T12:00:00' : x);
  return Number.isNaN(t) ? 0 : t;
};
export const fmtDay = (x) => {
  const t = tsOf(x);
  if (!t) return '';
  const d = new Date(t);
  return `${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtTime = (t) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const daysAgo = (x) => {
  const t = tsOf(x);
  return t ? Math.floor((Date.now() - t) / 86400000) : null;
};
export const agoText = (x) => {
  const d = daysAgo(x);
  if (d == null) return '';
  if (d <= 0) return 'oggi';
  if (d === 1) return 'ieri';
  if (d < 31) return `${d} giorni fa`;
  const m = Math.floor(d / 30);
  if (m < 12) return m === 1 ? '1 mese fa' : `${m} mesi fa`;
  const y = Math.floor(d / 365);
  return y === 1 ? '1 anno fa' : `${y} anni fa`;
};
export const todayStamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const initials = (s) =>
  clean(s)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// una sola esecuzione dopo una pausa nelle chiamate
export const debounce = (fn, ms) => {
  let t = null;
  const f = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  f.now = (...a) => {
    clearTimeout(t);
    return fn(...a);
  };
  f.cancel = () => clearTimeout(t);
  return f;
};
export const withTimeout = (p, ms, what = 'timeout') =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(Object.assign(new Error(what), { code: 'timeout' })), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t);
        res(v);
      },
      (e) => {
        clearTimeout(t);
        rej(e);
      },
    );
  });

// uso stimato della memoria del browser (circa 5 milioni di caratteri per sito)
export const storageUsage = () => {
  try {
    let n = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      n += k.length + (window.localStorage.getItem(k) || '').length;
    }
    return { used: n, pct: Math.min(100, Math.round((n / 5000000) * 100)) };
  } catch (e) {
    return { used: 0, pct: 0 };
  }
};
