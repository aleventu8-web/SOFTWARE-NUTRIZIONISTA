// Archiviazione locale (localStorage) del browser: lettura e scrittura che non falliscono mai, e stato che si salva da solo.
import { useState, useEffect } from './react-shim.js';

// Chiavi di localStorage. Non vanno rinominate: i dati già salvati dagli utenti non verrebbero più ritrovati.
export const LS = {
  notes: 'sd.notes.v1', // note precompilate create dall'utente
  ord: 'sd.prot.order.v1', // ordine dei protocolli nella home
  hid: 'sd.prot.hidden.v1', // protocolli di serie nascosti
  pat: 'sd.pat.v1', // cartelle dei pazienti
  patExp: 'sd.pat.exported.v1', // firma delle cartelle all'ultima esportazione (per avvisare se ci sono modifiche non esportate)
  prot: 'sd.prot.v1', // protocolli dell'utente
  doc: 'sd.doc.v1', // piano aperto
  foods: 'sd.foods.v1', // database alimenti modificato
  foodsExp: 'sd.foods.exported.v1', // firma degli alimenti all'ultima esportazione
  prac: 'sd.prac.v1', // intestazione del documento (nome, qualifica, contatti)
  tip: 'sd.tip.v1', // suggerimento «Come si usa» già letto
  wdb: 'sd.wdb.v1', // alimenti del piano settimanale (modificabili)
};
export const lsGet = (k) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
};
let onSaveFail = null; // chi vuole essere avvisato quando il browser non riesce a salvare
export const setSaveFailHandler = (f) => {
  onSaveFail = f;
};
export const lsSet = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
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
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
};
export const lsRawSet = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch (e) {
    /* storage non disponibile */
  }
};

// Stato letto una volta all'avvio da localStorage (`read` controlla il formato e dà il valore di partenza) e riscritto a ogni modifica.
export function useStored(key, read) {
  const [value, setValue] = useState(() => read(lsGet(key)));
  useEffect(() => {
    lsSet(key, value);
  }, [value]);
  return [value, setValue];
}
