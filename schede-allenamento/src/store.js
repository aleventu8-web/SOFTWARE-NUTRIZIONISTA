// Persistenza leggera: localStorage se disponibile, altrimenti solo memoria (il prototipo funziona comunque)
const mem = {};
const PREFIX = 'schede.v1.';

export const store = {
  get(key, fallback) {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      if (raw !== null && raw !== undefined) return JSON.parse(raw);
    } catch (e) { /* storage non disponibile o dato corrotto */ }
    return key in mem ? mem[key] : fallback;
  },
  set(key, value) {
    mem[key] = value;
    try { window.localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch (e) { return false; }
  },
  remove(key) {
    delete mem[key];
    try { window.localStorage.removeItem(PREFIX + key); } catch (e) { /* ignora */ }
  },
};

// Salvataggio file tramite la capability "downloads" della piattaforma (se presente)
export async function saveFile(filename, data) {
  let dl = null;
  try { dl = window.claude && typeof window.claude.use === 'function' ? await window.claude.use('downloads') : null; } catch (e) { dl = null; }
  if (!dl) return { ok: false, reason: 'unavailable' };
  try { await dl.save({ filename, data }); return { ok: true }; } catch (e) { return { ok: false, reason: (e && e.code) || 'error' }; }
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
}

export const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
