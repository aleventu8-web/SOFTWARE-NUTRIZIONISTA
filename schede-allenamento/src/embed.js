// Modalità «incorporata»: il programma gira dentro il programma unico (Studio), in un riquadro (iframe).
// Il programma unico sceglie il paziente, mostra la barra superiore e custodisce nome dello studio, libreria e copie di sicurezza.
// Aperto da solo il programma si comporta come sempre: niente di ciò che segue è attivo.
import { useState, useEffect } from 'react';
import { REG_KEY, consOfName } from '../../src/constraints.js';

export const EMBED = (() => {
  try { return window.parent !== window && /(?:^|[?&])embed=1(?:&|$)/.test(window.location.search); } catch (e) { return false; }
})();
if (EMBED) document.documentElement.classList.add('embedded');

// oggetto messo a disposizione dal programma unico (salvataggio file, eventi, ricerca pazienti)
export const host = () => {
  if (!EMBED) return null;
  try { return window.parent.__studioHost || null; } catch (e) { return null; }
};

export const PRAC_KEY = 'studio.prac.v1';
const readPrac = () => {
  try { const v = window.localStorage.getItem(PRAC_KEY); const j = v ? JSON.parse(v) : null; return j && typeof j === 'object' ? j : null; } catch (e) { return null; }
};
const str = (x) => (typeof x === 'string' ? x.trim() : '');
// intestazione del professionista scelta nel programma unico, nella forma usata dalle schede ({name, role, web}); null se non c'è
export const studioPro = () => {
  const p = readPrac();
  if (!p) return null;
  return { name: str(p.name), role: [str(p.title), str(p.studio)].filter(Boolean).join(' · '), web: str(p.contact) };
};
// professionista da mostrare nel documento: quello del programma unico; da solo, quello scritto nella scheda
export const proOf = (plan) => studioPro() || (plan && plan.text && plan.text.pro) || { name: '', role: '', web: '' };
// come studioPro, ma si aggiorna da solo quando l'intestazione cambia nel programma unico
export function useStudioPro() {
  const [p, setP] = useState(() => studioPro());
  useEffect(() => {
    const on = (e) => { if (e.key === PRAC_KEY || e.key === null) setP(studioPro()); };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
  return p;
}

// Ctrl+K (o Cmd+K) anche da dentro il programma: porta alla ricerca dei pazienti del programma unico
if (EMBED) {
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k') {
      const h = host();
      if (h && h.focusSearch) { e.preventDefault(); h.focusSearch(); }
    }
  }, true);
}

// vincoli dell'anamnesi del paziente con questo nome («Cognome Nome»); null senza paziente o fuori dal programma unico.
// Si aggiorna da solo quando l'anamnesi cambia nella cartella del paziente.
export function usePatientCons(name) {
  const [c, setC] = useState(() => (EMBED && name ? consOfName(name) : null));
  useEffect(() => {
    if (!EMBED || !name) { setC(null); return undefined; }
    setC(consOfName(name));
    const on = (e) => { if (e.key === REG_KEY || e.key === null) setC(consOfName(name)); };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, [name]);
  return c;
}
