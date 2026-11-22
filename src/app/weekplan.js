// Piano settimanale: creazione, rigenerazione e ricalcolo delle grammature (il PDF è in exports.js).
import { useState } from '../react-shim.js';
import { generateWeek, weekOps, buildModel, regramWeek, weekSigOf } from '../week/index.js';

export function useWeekPlan({ doc, db, calc, wdb, edit, toast, setView }) {
  const [gen, setGen] = useState(false);
  // piano settimanale: la ricerca dura circa mezzo secondo, quindi si lascia ridisegnare la pagina prima di iniziare
  const makeWeek = (opts, msg) => {
    setGen(true);
    setTimeout(() => {
      try {
        const w = generateWeek(doc, db, calc, { week: doc.week || null, wdb, ...opts });
        edit(weekOps.set(w));
        if (msg) toast(msg);
      } catch (e) {
        toast('Non sono riuscito a creare il piano settimanale: ' + ((e && e.message) || 'errore'));
      }
      setGen(false);
    }, 30);
  };
  // stessi alimenti e stessi giorni: le quantità tornano a quelle del protocollo (le porzioni in proporzione mantengono le loro quote). only: { slot, day } oppure null per tutta la settimana
  const regramWeekNow = (only, msg) => {
    try {
      edit((d) => {
        if (!d.week) return;
        const w = regramWeek(d, db, calc, d.week, wdb, only || undefined);
        d.week = only ? w : { ...w, sig: weekSigOf(d) };
      });
      if (msg) toast(msg);
    } catch (e) {
      toast('Non sono riuscito a ricalcolare le grammature: ' + ((e && e.message) || 'errore'));
    }
  };
  const createWeek = () => {
    setView('week');
    let n = 0;
    try {
      n = buildModel(doc, db, calc, wdb).slots.length;
    } catch (e) {
      n = 0;
    }
    if (n > 0) makeWeek({ week: null }, 'Piano settimanale creato: clicca una cella per modificarla'); // senza pasti la vista spiega perché non c'è nulla da distribuire
  };
  return { gen, makeWeek, regramWeekNow, createWeek };
}
