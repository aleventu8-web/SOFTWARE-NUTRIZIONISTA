// Operazioni sui piani e sui protocolli (funzioni pure, senza stato): da protocollo a piano, copie per i protocolli propri, cartelle dei pazienti.
import { docFromProtocol } from '../doc.js';
import { uid, cloneWithNewIds } from '../engine.js';
import { norm } from '../text.js';
import { ownVariant } from '../constraints.js';

export const MINE = 'Altri protocolli';
// documento di un protocollo (di serie o proprio), senza dati del paziente
export const protoDoc = (p) => (p.custom ? JSON.parse(JSON.stringify(p.snapshot)) : docFromProtocol(p));
// "Verdure: quantità libera, …" diventa titolo "Verdure" + nota in corsivo sotto
function splitVeg(b) {
  const m = b.type === 'foods' && !b.note && /^Verdure:\s*([\s\S]+)$/.exec(b.title || '');
  if (m) {
    b.title = 'Verdure';
    b.note = m[1].charAt(0).toUpperCase() + m[1].slice(1);
  }
  (b.children || []).forEach(splitVeg);
  (b.options || []).forEach((o) => (o.children || []).forEach(splitVeg));
}
// nuovo piano da un protocollo: id nuovi, paziente vuoto.
// i piani partono senza note finali: le note del protocollo restano disponibili nell'elenco "Note precompilate"
export function planFromProtocol(p, { keepNotes = false } = {}) {
  const d = protoDoc(p);
  const pn = (d.notes.blocks || []).length ? d.notes.blocks : d.protoNotes || [];
  const nd = {
    ...d,
    id: uid('d'),
    protocolId: p.id,
    patient: { name: '', date: '' },
    general: d.general.map(cloneWithNewIds),
    plan: d.plan.map(cloneWithNewIds),
    notes: { ...d.notes, blocks: keepNotes ? (d.notes.blocks || []).map(cloneWithNewIds) : [] },
    protoNotes: keepNotes ? d.protoNotes : pn.map(cloneWithNewIds),
  };
  nd.plan.forEach(splitVeg);
  nd.general.forEach(splitVeg);
  return nd;
}

// il piano settimanale è di un paziente: non entra nei protocolli. Nemmeno i vincoli dell'anamnesi (dati sanitari del paziente) né le note importanti del piano.
export const snapshotOf = (d) => {
  const {
    week,
    avoid,
    cond,
    anamSig,
    anamVariants,
    important,
    showImportant,
    base,
    showChanges,
    sent,
    copyOfLast,
    ...rest
  } = d; // eslint-disable-line no-unused-vars
  const out = { ...rest, patient: { name: '', date: '' } };
  if (anamSig || anamVariants) out.variant = ownVariant(d); // la variante arrivata dall'anamnesi (es. senza lattosio) non entra nel protocollo
  return out;
};
export const isPatient = (x) => x && x.id && x.name && Array.isArray(x.plans);
// l'ultimo piano SALVATO (quelli in sospeso non contano: «Nuovo piano dall'ultimo» parte da ciò che hai salvato); se non ce n'è,
// l'ultimo che non sia a sua volta una copia in sospeso, e solo in mancanza d'altro l'ultimo in assoluto
export const lastPlanOf = (pz) => {
  const by = (a, b) => (b.savedAt || 0) - (a.savedAt || 0);
  const all = [...pz.plans].sort(by);
  return all.find((y) => !y.draft) || all.find((y) => !(y.doc && y.doc.copyOfLast)) || all[0];
};
// cartella paziente: si trova per id (se il piano è già collegato) o per nome; se manca si crea.
// `label` è il nome del protocollo di partenza, mostrato nell'elenco dei piani.
export const putPlan = (list, d, kcal, label, draftNew = false) => {
  const nm = d.patient.name.trim();
  const key = norm(nm);
  const pz = (d.patientId && list.find((x) => x.id === d.patientId)) || list.find((x) => norm(x.name) === key);
  const kc = Math.round(kcal || 0);
  // niente da salvare se il piano è identico a quello già in cartella: così aprirlo e richiuderlo non lo fa risultare «modificato»
  const old = pz && pz.plans.find((y) => y.id === d.id);
  if (
    old &&
    old.label === label &&
    old.kcal === kc &&
    (old.date || '') === (d.patient.date || '') &&
    pz.name === nm &&
    JSON.stringify(old.doc) === JSON.stringify(d)
  )
    return list;
  const entry = {
    id: d.id,
    date: d.patient.date || '',
    savedAt: Date.now(),
    label,
    kcal: kc,
    doc: d,
  };
  // «in sospeso»: un piano nuovo resta in lavorazione finché non lo salvi tu; un piano già salvato che cambia torna in sospeso
  // (sullo stesso file) finché non premi di nuovo «Salva». Cambiare solo il totale (es. un nuovo modo di calcolarlo) non conta.
  const changed = !!old && JSON.stringify(old.doc) !== JSON.stringify(d);
  if (old ? old.draft || changed : draftNew) entry.draft = true;
  if (!pz) return [{ id: d.patientId || uid('pz'), name: nm, plans: [entry] }, ...list];
  return list.map((x) =>
    x.id === pz.id ? { ...x, name: nm, plans: [entry, ...x.plans.filter((y) => y.id !== d.id)] } : x,
  );
};
// segna il piano come salvato (toglie «in sospeso»)
export const settlePlan = (list, planId) =>
  list.map((x) =>
    x.plans.some((y) => y.id === planId && y.draft)
      ? {
          ...x,
          plans: x.plans.map((y) => {
            if (y.id !== planId) return y;
            const { draft, ...r } = y;
            return r;
          }),
        }
      : x,
  ); // eslint-disable-line no-unused-vars
