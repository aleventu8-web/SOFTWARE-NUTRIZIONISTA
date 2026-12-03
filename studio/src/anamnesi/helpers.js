// Costanti e piccole funzioni del modulo anamnesi (nessun componente): elenchi di scelte, età, BMI, formato dei numeri.
import { tsOf } from '../util.js';

export const LEVELS = [
  ['principiante', 'Principiante'],
  ['intermedio', 'Intermedio'],
  ['avanzato', 'Avanzato'],
];
export const PLACES = [
  ['palestra', 'Palestra'],
  ['casa', 'Casa'],
  ['outdoor', 'All’aperto'],
  ['misto', 'Misto'],
];
export const SEXES = [
  ['F', 'Donna'],
  ['M', 'Uomo'],
];
export const PARQ = [
  ['', 'Non compilato'],
  ['neg', 'Tutte le risposte NO'],
  ['pos', 'Almeno un SÌ'],
];
export const SEC = [
  ['ana', 'Anagrafica'],
  ['dati', 'Obiettivi'],
  ['alim', 'Alimentazione'],
  ['salute', 'Salute'],
  ['vita', 'Stile di vita'],
  ['esami', 'Esami'],
  ['consensi', 'Consensi'],
  ['alle', 'Allenamento'],
];
export const todayIso = () => new Date().toISOString().slice(0, 10);

export const num = (s) => parseFloat(String(s || '').replace(',', '.'));
export const ageOf = (iso) => {
  const t = tsOf(iso);
  if (!t) return null;
  const d = new Date(t);
  const n = new Date();
  let y = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) y--;
  return y >= 0 && y < 120 ? y : null;
};
export const bmiOf = (h, w) => {
  const hh = num(h) / 100;
  const ww = num(w);
  return hh > 0.5 && hh < 2.5 && ww > 20 && ww < 400 ? Math.round((ww / (hh * hh)) * 10) / 10 : null;
};
export const fmt0 = (n) => Math.round(n).toLocaleString('it-IT');
export const fmt1 = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
