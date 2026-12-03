// Cestino dei piani eliminati (diete e programmi di allenamento), comune a Studio, dieta e allenamento.
// Eliminare un piano non lo cancella subito: va qui con la data, si può ripristinare nella cartella del paziente e dopo
// TRASH_DAYS giorni si cancella da solo, definitivamente. È un DATO PERSONALE (piani dei pazienti): solo dispositivo e file di copia
// (in DATA_KEYS di studio/src/data.js), mai nel `db`. Le funzioni sui dati sono pure; read/write toccano l'archivio del browser (kv.js).
import { kv } from './kv.js';

export const TRASH_KEY = 'studio.trash.v1';
export const TRASH_DAYS = 15;
const DAY = 86400000;
const DIET = 'sd.pat.v1';
const TRAIN = 'schede.v1.plans';

const keyName = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const rid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- funzioni pure ----------
// voce del cestino. diet: item = voce del piano in sd.pat.v1 ({id, doc, …}), pz = {id, name} della cartella; train: item = programma
export function trashEntry(app, item, pz, now = Date.now()) {
  const who =
    app === 'diet'
      ? (pz && pz.name) || (item.doc && item.doc.patient && item.doc.patient.name) || ''
      : `${(item.client && item.client.surname) || ''} ${(item.client && item.client.name) || ''}`.trim();
  const label = app === 'diet' ? item.label || 'Piano alimentare' : item.protocolName || 'Programma di allenamento';
  const date = app === 'diet' ? item.date || (item.doc && item.doc.date) || '' : item.date || '';
  return {
    id: rid(),
    app,
    deletedAt: now,
    who,
    label,
    date,
    pz: app === 'diet' && pz ? { id: pz.id, name: pz.name } : undefined,
    item,
  };
}
// giorni che restano prima della cancellazione definitiva (almeno 0)
export const daysLeft = (e, now = Date.now()) => Math.max(0, Math.ceil((e.deletedAt + TRASH_DAYS * DAY - now) / DAY));
export const expired = (e, now = Date.now()) => now - e.deletedAt >= TRASH_DAYS * DAY;
// rimette un piano dietetico nella sua cartella (per id, poi per nome; se la cartella non c'è più la ricrea)
export function restoreDiet(patients, e) {
  const list = Array.isArray(patients) ? patients : [];
  const item = { ...e.item };
  let pz = (e.pz && list.find((x) => x.id === e.pz.id)) || list.find((x) => keyName(x.name) === keyName(e.who));
  if (!pz) return [{ id: (e.pz && e.pz.id) || rid(), name: e.who || 'Senza nome', plans: [item] }, ...list];
  return list.map((x) => (x === pz ? { ...x, plans: [item, ...x.plans.filter((p) => p.id !== item.id)] } : x));
}
export function restoreTrain(plans, e) {
  const list = Array.isArray(plans) ? plans : [];
  return [e.item, ...list.filter((p) => p.id !== e.item.id)];
}

// ---------- browser ----------
const read = (k, d) => {
  try {
    const v = JSON.parse(kv.getItem(k));
    return v == null ? d : v;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    kv.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
// il cestino, già senza le voci scadute (e scritto di nuovo se ne ha tolte)
export function readTrash(now = Date.now()) {
  const all = read(TRASH_KEY, []);
  const list = Array.isArray(all) ? all : [];
  const keep = list.filter((e) => e && e.item && !expired(e, now));
  if (keep.length !== list.length) write(TRASH_KEY, keep);
  return keep;
}
export function addToTrash(app, item, pz) {
  const e = trashEntry(app, item, pz);
  write(TRASH_KEY, [e, ...readTrash()]);
  return e;
}
export function dropFromTrash(id) {
  write(
    TRASH_KEY,
    readTrash().filter((e) => e.id !== id),
  );
}
export function emptyTrash() {
  write(TRASH_KEY, []);
}
// ripristina: rimette il piano dove stava e lo toglie dal cestino; restituisce la voce (o null)
export function restoreFromTrash(id) {
  const e = readTrash().find((x) => x.id === id);
  if (!e) return null;
  if (e.app === 'diet') write(DIET, restoreDiet(read(DIET, []), e));
  else write(TRAIN, restoreTrain(read(TRAIN, []), e));
  dropFromTrash(id);
  return e;
}
