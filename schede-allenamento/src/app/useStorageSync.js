// Se il programma unico cambia i dati (rinomina o elimina un paziente, ripristina una copia di sicurezza) il programma li segue
// e non li ricopre con uno stato vecchio al prossimo salvataggio.
import { useEffect } from 'react';
import { normCustom } from '../exlib.js';
import { DEFAULT_PROTOCOLS } from '../data.js';
import { sigOf } from '../store.js';
import { clone } from '../engine.js';

export function useStorageSync({ plansRef, setPlans, protocolsRef, setProtocolsState, setCustomState }) {
  useEffect(() => {
    const on = (e) => {
      if (e.storageArea !== window.localStorage || !e.key || e.key.indexOf('schede.v1.') !== 0) return;
      let v;
      try {
        v = e.newValue ? JSON.parse(e.newValue) : null;
      } catch (err) {
        return;
      }
      const k = e.key.slice('schede.v1.'.length);
      if (k === 'plans') {
        const next = Array.isArray(v) ? v : [];
        if (sigOf(next) !== sigOf(plansRef.current)) {
          plansRef.current = next;
          setPlans(next);
        }
      } else if (k === 'protocols') {
        const nv = v || clone(DEFAULT_PROTOCOLS);
        protocolsRef.current = nv;
        setProtocolsState(nv);
      } else if (k === 'exercises') setCustomState(normCustom(v));
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
}
