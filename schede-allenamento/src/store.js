import { host } from './embed.js';

// Persistenza leggera: localStorage se disponibile, altrimenti solo memoria (il programma funziona comunque)
const mem = {};
const PREFIX = 'schede.v1.';

export const store = {
  get(key, fallback) {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      if (raw !== null && raw !== undefined) return JSON.parse(raw);
    } catch (e) {
      /* storage non disponibile o dato corrotto */
    }
    return key in mem ? mem[key] : fallback;
  },
  set(key, value) {
    mem[key] = value;
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  },
  remove(key) {
    delete mem[key];
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch (e) {
      /* ignora */
    }
  },
};

// Salvataggio file: dentro Claude tramite la capability "downloads" della piattaforma; in un browser normale con il download classico.
// Restituisce {ok} oppure {ok:false, reason} (reason: 'declined' | 'unavailable' | codice dell'errore).
export async function saveFile(filename, data) {
  // dentro il programma unico il salvataggio passa da lì (è la pagina principale a ricevere il permesso di Claude)
  const h = host();
  if (h && typeof h.saveFile === 'function') {
    try {
      await h.saveFile(filename, data);
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: (e && e.code) || 'error' };
    }
  }
  const inClaude = typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function';
  if (inClaude) {
    let dl = null;
    try {
      dl = await window.claude.use('downloads');
    } catch (e) {
      dl = null;
    }
    if (!dl) return { ok: false, reason: 'unavailable' };
    try {
      await dl.save({ filename, data });
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: (e && e.code) || 'error' };
    }
  }
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: 'unavailable' };
  }
}

// firma veloce di un dato (per avvisare quando ci sono modifiche non ancora esportate)
export const sigOf = (x) => {
  const t = JSON.stringify(x);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return t.length + ':' + h;
};

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    return false;
  }
}

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Pazienti della parte dieta (stesso browser): servono a proporre i nomi già in archivio anche qui.
export function dietPatientNames() {
  try {
    const a = JSON.parse(window.localStorage.getItem('sd.pat.v1') || '[]');
    return Array.isArray(a) ? a.map((x) => String((x && x.name) || '').trim()).filter(Boolean) : [];
  } catch (e) {
    return [];
  }
}
