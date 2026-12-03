// Guida alla prima apertura: pagina di scelta al primo avvio, poi una guida per ogni schermata vista per la prima volta.
import { useState, useEffect } from 'react';
import { tourSeen } from '../Tour.jsx';
import { EMBED } from '../embed.js';

// quale guida spetta alla schermata che si sta vedendo: nel programma aperto «editor» spiega i quattro passi (al passo 1 o 2),
// «weeks» la progressione (passo 3), «client» la consegna (passo 4)
export const tourKeyOf = ({ showEx, plan, view, ctxPatient }) =>
  showEx
    ? 'exercises'
    : plan
      ? view === 'patient'
        ? 'client'
        : view === 'weeks'
          ? 'weeks'
          : 'editor'
      : EMBED
        ? ctxPatient
          ? 'homeE'
          : 'libE'
        : 'home';

// restituisce [guida aperta (o null), per aprirla o chiuderla]
export function useTour({ plan, view, vis, ctxPatient, showEx }) {
  const [tour, setTour] = useState(null);
  useEffect(() => {
    const k = tourKeyOf({ showEx, plan, view, ctxPatient });
    if (!vis || showEx || tourSeen(k)) return undefined;
    const t = setTimeout(() => setTour(k), 500);
    return () => clearTimeout(t);
  }, [!!plan, view, vis, !!ctxPatient, showEx]);

  useEffect(() => {
    if (!vis || !showEx || tourSeen('exercises')) return undefined;
    const t = setTimeout(() => setTour('exercises'), 450);
    return () => clearTimeout(t);
  }, [showEx, vis]);
  return [tour, setTour];
}
