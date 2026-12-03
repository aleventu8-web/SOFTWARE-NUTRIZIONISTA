// Modalità «incorporata»: l'app gira dentro il programma unico (Studio), in un riquadro (iframe).
// Il programma unico sceglie il paziente, mostra la barra superiore e custodisce il nome dello studio, la libreria e le copie di sicurezza.
// Aperta da sola (come nei test) l'app si comporta come sempre: niente di ciò che segue è attivo.
import { useState, useEffect } from './react-shim.js';
import { REG_KEY, consOfName } from './constraints.js';
import { labAlertsOfName } from './track.js';

export const EMBED = (() => {
  try {
    return window.parent !== window && /(?:^|[?&])embed=1(?:&|$)/.test(location.search);
  } catch (e) {
    return false;
  }
})();
if (EMBED) document.documentElement.classList.add('embedded');

// oggetto messo a disposizione dal programma unico (salvataggio file, eventi, ricerca pazienti)
export const host = () => {
  if (!EMBED) return null;
  try {
    return window.parent.__studioHost || null;
  } catch (e) {
    return null;
  }
};

export const PRAC_KEY = 'studio.prac.v1';
const readJson = (k) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
};
const str = (x) => (typeof x === 'string' ? x.trim() : '');
// intestazione del professionista scelta nel programma unico; null se non c'è (app usata da sola)
export const studioPrac = () => {
  const p = readJson(PRAC_KEY);
  if (!p || typeof p !== 'object') return null;
  // l'iscrizione all'albo (Profilo) segue la qualifica, se il professionista vuole mostrarla nei PDF
  const albo = p.pdfAlbo === false ? '' : str(p.albo);
  return {
    name: str(p.name),
    title: [str(p.title), str(p.studio), albo].filter(Boolean).join(' · '),
    contact: str(p.contact),
  };
};
// come studioPrac, ma si aggiorna da solo quando l'intestazione cambia nel programma unico
export function useStudioPrac() {
  const [p, setP] = useState(() => (EMBED ? studioPrac() : null));
  useEffect(() => {
    if (!EMBED) return undefined;
    const on = (e) => {
      if (e.key === PRAC_KEY || e.key === null) setP(studioPrac());
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
  return p;
}

// Ctrl+K (o Cmd+K) anche da dentro l'app: porta alla ricerca dei pazienti del programma unico
if (EMBED)
  window.addEventListener(
    'keydown',
    (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k') {
        const h = host();
        if (h && h.focusSearch) {
          e.preventDefault();
          h.focusSearch();
        }
      }
    },
    true,
  );

// vincoli dell'anamnesi del paziente con questo nome («Cognome Nome»); null senza paziente o fuori dal programma unico.
// Si aggiorna da solo quando l'anamnesi cambia nella cartella del paziente.
// esami del sangue fuori intervallo del paziente (da mostrare accanto alle patologie); vuoto fuori dal programma unico
export function usePatientLabs(name) {
  const [l, setL] = useState(() => (EMBED && name ? labAlertsOfName(name) : []));
  useEffect(() => {
    if (!EMBED || !name) {
      setL([]);
      return undefined;
    }
    setL(labAlertsOfName(name));
    const on = (e) => {
      if (e.key === REG_KEY || e.key === null) setL(labAlertsOfName(name));
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, [name]);
  return l;
}
export function usePatientCons(name) {
  const [c, setC] = useState(() => (EMBED && name ? consOfName(name) : null));
  useEffect(() => {
    if (!EMBED || !name) {
      setC(null);
      return undefined;
    }
    setC(consOfName(name));
    const on = (e) => {
      if (e.key === REG_KEY || e.key === null) setC(consOfName(name));
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, [name]);
  return c;
}
