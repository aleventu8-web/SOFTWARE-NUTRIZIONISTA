// Archiviazione locale del browser (IndexedDB tramite kv.js, o localStorage se non disponibile): lettura e scrittura che non falliscono mai,
// e stato che si salva da solo.
import { useState, useEffect } from './react-shim.js';
import { kv } from './kv.js';

// Chiavi dei dati salvati. Non vanno rinominate: i dati già salvati dagli utenti non verrebbero più ritrovati.
export const LS = {
  notes: 'sd.notes.v1', // note precompilate create dall'utente
  ord: 'sd.prot.order.v1', // ordine dei protocolli nella home
  hid: 'sd.prot.hidden.v1', // protocolli di serie nascosti
  pat: 'sd.pat.v1', // cartelle dei pazienti
  patExp: 'sd.pat.exported.v1', // firma delle cartelle all'ultima esportazione (per avvisare se ci sono modifiche non esportate)
  prot: 'sd.prot.v1', // protocolli dell'utente
  doc: 'sd.doc.v1', // piano aperto
  foods: 'sd.foods.v1', // database alimenti modificato
  foodsSeen: 'sd.foods.seen.v1', // ultima revisione della tabella di serie già applicata alla tabella salvata (vedi foodsync.js)
  foodsExp: 'sd.foods.exported.v1', // firma degli alimenti all'ultima esportazione
  prac: 'sd.prac.v1', // intestazione del documento (nome, qualifica, contatti)
  tip: 'sd.tip.v1', // suggerimento «Come si usa» già letto
  wdb: 'sd.wdb.v1', // alimenti del piano settimanale (modificabili)
  alts: 'sd.alts.v1', // alternative pronte (colazioni, spuntini…) da inserire nei piani
};
export const lsGet = (k) => {
  try {
    const v = kv.getItem(k);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
};
let onSaveFail = null; // chi vuole essere avvisato quando il browser non riesce a salvare
export const setSaveFailHandler = (f) => {
  onSaveFail = f;
};
kv.onError(() => {
  if (onSaveFail) onSaveFail(); // IndexedDB non è riuscito a salvare (spazio esaurito)
});
export const lsSet = (k, v) => {
  try {
    kv.setItem(k, JSON.stringify(v));
  } catch (e) {
    if (onSaveFail) onSaveFail(); // spazio esaurito o storage non disponibile
  }
};
export const sigOf = (x) => {
  const t = JSON.stringify(x);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return t.length + ':' + h;
};
export const lsRaw = (k) => {
  try {
    return kv.getItem(k);
  } catch (e) {
    return null;
  }
};
export const lsRawSet = (k, v) => {
  try {
    kv.setItem(k, v);
  } catch (e) {
    /* storage non disponibile */
  }
};

// Stato letto una volta all'avvio dall'archivio (`read` controlla il formato e dà il valore di partenza) e riscritto a ogni modifica.
// Se il valore cambia da un altro documento dello stesso browser (il programma unico che contiene l'app), lo stato lo segue:
// così rinominare o eliminare un paziente dal programma unico non viene annullato da un salvataggio successivo dell'app.
export function useStored(key, read) {
  const [value, setValue] = useState(() => read(lsGet(key)));
  useEffect(() => {
    lsSet(key, value);
  }, [value]);
  useEffect(() => {
    const on = (e) => {
      if (e.key !== key) return;
      let next;
      try {
        next = read(e.newValue ? JSON.parse(e.newValue) : null);
      } catch (err) {
        return;
      }
      setValue((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
    };
    return kv.onChange(on);
  }, [key]);
  return [value, setValue];
}
