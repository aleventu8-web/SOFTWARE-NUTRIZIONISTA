// Dati del programma: quali chiavi sono «libreria» (restano nel programma) e quali «dati» (pazienti e dati personali: restano
// sul dispositivo e nei file di copia), anagrafica unica dei pazienti, cartelle, copie di sicurezza.
import { TRASH_KEY, addToTrash } from '../../src/trash.js';
import { deleteAllOf } from './media.js';
import { mergeMeas } from '../../src/track.js';
import { normAnam } from '../../src/constraints.js';
import { normFatt, FATT_KEY } from './fatturato.js';
import { AGENDA_KEY, normAgenda, mergeAgenda, normHours, normAgendaSet } from './agenda.js';
import {
  normName,
  clean,
  joinName,
  smartCase,
  uid,
  readJSON,
  writeJSON,
  lsRaw,
  lsRawSet,
  lsDel,
  isEmptyRaw,
  sigStr,
  tsOf,
  todayStamp,
} from './util.js';

// ---- quali dati sono di cosa ----
// LIBRERIA: protocolli, alimenti, esercizi. Non contiene nulla di personale: si salva anche nel programma.
export const LIB_KEYS = [
  'sd.prot.order.v1', // ordine dei protocolli (dieta)
  'sd.prot.hidden.v1', // protocolli di serie nascosti (dieta)
  'sd.prot.v1', // protocolli propri (dieta)
  'sd.foods.v1', // database alimenti (dieta)
  'sd.foods.seen.v1', // revisione della tabella di serie già applicata agli alimenti (dieta)
  'sd.wdb.v1', // alimenti del piano settimanale (dieta)
  'schede.v1.protocols', // protocolli (allenamento)
  'schede.v1.exercises', // esercizi propri e modifiche (allenamento)
];
// DATI: pazienti e dati personali. Restano solo sul dispositivo e nei file di copia: mai nel programma.
// Sono personali anche le note precompilate e le alternative pronte: lavoro del professionista, non del programma (passando il programma a un'altra persona non restano).
// Personale anche il fatturato (incassi, spese, impostazioni fiscali): solo dispositivo e copie protette, mai nel programma.
export const DATA_KEYS = [
  'studio.prac.v1',
  'studio.patients.v1',
  'sd.pat.v1',
  'schede.v1.plans',
  'sd.notes.v1',
  'sd.alts.v1',
  FATT_KEY,
  TRASH_KEY,
  AGENDA_KEY, // appuntamenti (nome del paziente, giorno, ora, note): dati personali come le cartelle
];
// Profilo professionale: sta nei dati (file di copia) e, come impostazione, anche con la libreria nello spazio privato dell'utente
export const SYNC_KEYS = [...LIB_KEYS, 'studio.prac.v1'];

export const K = {
  prac: 'studio.prac.v1', // profilo: {name, title, studio, contact, albo, pdfAlbo, piva, pec, studios:[{id,name,addr,city,note,hours,color,cal}], online, mailFrom, mailBcc, mailTpl, mailDrafts, agenda}
  pats: 'studio.patients.v1', // anagrafica pazienti
  settings: 'studio.settings.v1', // {cloud:boolean}
  setup: 'studio.setup.v1', // avvio iniziale fatto o saltato
  backup: 'studio.backup.v1', // firme e date delle ultime copie
  cloud: 'studio.cloud.v1', // ultimo stato sincronizzato con il programma
  undo: 'studio.undo.v1', // dati sostituiti dall'ultimo ripristino (per annullarlo)
  tour: 'studio.tour.',
  diet: 'sd.pat.v1',
  train: 'schede.v1.plans',
  legacyPrac: 'sd.prac.v1',
  fatt: FATT_KEY, // fatturato: incassi del mese, extra, spese, impostazioni fiscali
  trash: TRASH_KEY, // cestino dei piani eliminati (15 giorni)
  agenda: AGENDA_KEY, // appuntamenti (studio/src/Agenda.jsx)
  agendaUi: 'studio.agenda.ui.v1', // vista dell'agenda (settimana, giorno…) e studi nascosti: solo interfaccia, fuori dalle copie
  custom: 'anam.custom.v1', // voci aggiunte a mano nell'anamnesi («come ci ha trovato», vecchi studi)
};

const arr = (x) => (Array.isArray(x) ? x : []);
const isDietPz = (x) => x && typeof x === 'object' && x.id && x.name && Array.isArray(x.plans);
const isTrainPlan = (x) => x && typeof x === 'object' && x.id && x.client && Array.isArray(x.sessions);

export const fullName = (p) => joinName(p.surname, p.first);
export const keyOf = (s) => normName(s);
const trainName = (pl) => joinName(pl.client && pl.client.surname, pl.client && pl.client.name);

// «Cognome Nome» scritto in un solo campo: la prima parola è il cognome
export function splitName(full) {
  const t = clean(full);
  const i = t.indexOf(' ');
  return i < 0 ? { surname: t, first: '' } : { surname: t.slice(0, i), first: t.slice(i + 1) };
}

// ---- profilo professionale ----
// name, title, studio, contact: intestazione dei PDF (le leggono anche dieta e allenamento); albo: iscrizione all'albo, nei PDF se pdfAlbo;
// piva, pec: solo per il professionista; studios: gli studi (sedi) in cui lavora, scelti nell'anamnesi di ogni paziente; online: visite a distanza
export const emptyPrac = () => ({
  name: '',
  title: '',
  studio: '',
  contact: '',
  albo: '',
  pdfAlbo: true,
  piva: '',
  pec: '',
  studios: [],
  online: true,
  mailSubj: '',
  mailBody: '',
  mailFrom: '',
  mailBcc: false, // copia nascosta a sé: spenta finché non la si accende (3/12/2026; il vecchio `mailCopy` non vale più)
  mailTpl: {},
  mailDrafts: [],
  agenda: normAgendaSet({}),
});
const str60 = (x, n = 60) => clean(x).slice(0, n);
export const normStudios = (a) => {
  const out = [];
  const seen = new Set();
  for (const x of Array.isArray(a) ? a : []) {
    if (!x || typeof x !== 'object') continue;
    const name = str60(x.name);
    const k = normName(name);
    if (!name || seen.has(k)) continue;
    seen.add(k);
    out.push({
      id: typeof x.id === 'string' && x.id ? x.id : uid('st'),
      name,
      addr: str60(x.addr, 120),
      city: str60(x.city),
      note: str60(x.note, 160),
      hours: normHours(x.hours), // orari per l'agenda: [{ d: 0-6, from: 'HH:MM', to: 'HH:MM' }]
      color: /^#[0-9a-f]{6}$/i.test(x.color || '') ? x.color : '', // colore nell'agenda (vuoto = di serie)
      cal: typeof x.cal === 'string' ? x.cal.slice(0, 200) : '', // calendario di Google dello studio
    });
  }
  return out.slice(0, 20);
};
// bozze dell'email ai pazienti, una per tipo di documento: diet (diete), train (schede di allenamento), altro (anamnesi, relazione…)
const txt2k = (x, n) =>
  String(x || '')
    .replace(/\r\n?/g, '\n')
    .slice(0, n);
export const normMailTpl = (t) => {
  const out = {};
  for (const k of ['diet', 'train', 'altro']) {
    const x = t && typeof t === 'object' && t[k] && typeof t[k] === 'object' ? t[k] : {};
    out[k] = { subj: txt2k(x.subj, 160).replace(/\n/g, ' '), body: txt2k(x.body, 2000) };
  }
  return out;
};
// bozze scritte da chi usa il programma, salvate dalla finestra «Invia per email» (non più nel Profilo)
export const normMailDrafts = (a) =>
  (Array.isArray(a) ? a : [])
    .filter((x) => x && typeof x === 'object' && clean(x.name) && (clean(x.subj) || clean(x.body)))
    .map((x) => ({
      id: typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : uid('dr'),
      name: clean(x.name).slice(0, 60),
      subj: txt2k(x.subj, 160).replace(/\n/g, ' '),
      body: txt2k(x.body, 2000),
    }))
    .slice(0, 30);
export const readPrac = () => {
  const p = readJSON(K.prac, null);
  if (!p || typeof p !== 'object') return null;
  return {
    ...emptyPrac(),
    ...p,
    studios: normStudios(p.studios),
    pdfAlbo: p.pdfAlbo !== false,
    online: p.online !== false,
    mailBcc: p.mailBcc === true,
    mailTpl: normMailTpl(p.mailTpl),
    mailDrafts: normMailDrafts(p.mailDrafts),
    agenda: normAgendaSet(p.agenda),
  };
};
export const writePrac = (p) =>
  writeJSON(K.prac, {
    name: clean(p.name),
    title: clean(p.title),
    studio: clean(p.studio),
    contact: clean(p.contact),
    albo: str60(p.albo, 120),
    pdfAlbo: p.pdfAlbo !== false,
    piva: str60(p.piva, 20),
    pec: str60(p.pec, 80),
    studios: normStudios(p.studios),
    online: p.online !== false,
    mailSubj: str60(p.mailSubj, 160),
    mailBody: String(p.mailBody || '')
      .replace(/\r\n?/g, '\n')
      .slice(0, 2000),
    mailFrom: str60(p.mailFrom, 120),
    mailBcc: p.mailBcc === true,
    mailTpl: normMailTpl(p.mailTpl),
    mailDrafts: normMailDrafts(p.mailDrafts),
    agenda: normAgendaSet(p.agenda),
  });
// intestazione vecchia della parte dieta (se c'è già il nome scritto dall'utente, lo propone al primo avvio)
export const legacyPrac = () => {
  const p = readJSON(K.legacyPrac, null);
  if (!p || typeof p !== 'object' || !clean(p.name)) return null;
  return { name: clean(p.name), title: clean(p.title), studio: '', contact: clean(p.contact) };
};

export const readSettings = () => ({ cloud: true, ...(readJSON(K.settings, {}) || {}) });
export const writeSettings = (patch) => writeJSON(K.settings, { ...readSettings(), ...patch });

// ---- lettura di tutto ----
export function readAll() {
  return {
    reg: arr(readJSON(K.pats, [])).filter((p) => p && p.id && (p.surname || p.first)),
    diet: arr(readJSON(K.diet, [])).filter(isDietPz),
    train: arr(readJSON(K.train, [])).filter(isTrainPlan),
  };
}

// L'anagrafica deve contenere ogni persona che ha una cartella dieta o delle schede (anche create con le versioni precedenti).
// Si parte dalle schede di allenamento perché hanno cognome e nome già separati.
export function reconcile() {
  const { reg, diet, train } = readAll();
  const out = [...reg];
  const seen = new Set(out.map((p) => keyOf(fullName(p))));
  let changed = false;
  const add = (surname, first, ts) => {
    const k = keyOf(joinName(surname, first));
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({
      id: uid('pz'),
      surname: smartCase(surname),
      first: smartCase(first),
      createdAt: ts || Date.now(),
      updatedAt: ts || Date.now(),
    });
    changed = true;
  };
  train.forEach((pl) => add(pl.client.surname, pl.client.name, tsOf(pl.date)));
  diet.forEach((pz) => {
    const { surname, first } = splitName(pz.name);
    add(surname, first, Math.max(0, ...pz.plans.map((x) => x.savedAt || 0)));
  });
  if (changed) writeJSON(K.pats, out);
  return changed;
}

// ---- elenco derivato (una riga per persona) ----
export function deriveList() {
  const { reg, diet, train } = readAll();
  const dietBy = new Map();
  diet.forEach((pz) => dietBy.set(keyOf(pz.name), pz));
  const trainBy = new Map();
  train.forEach((pl) => {
    const k = keyOf(trainName(pl));
    if (!trainBy.has(k)) trainBy.set(k, []);
    trainBy.get(k).push(pl);
  });
  return reg
    .map((p) => {
      const key = keyOf(fullName(p));
      const pz = dietBy.get(key) || null;
      const dPlans = pz ? [...pz.plans].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)) : [];
      const tPlans = [...(trainBy.get(key) || [])].sort((a, b) => tsOf(b.date) - tsOf(a.date));
      const dLast = dPlans[0] ? tsOf(dPlans[0].date) || dPlans[0].savedAt || 0 : 0;
      const tLast = tPlans[0] ? tsOf(tPlans[0].date) : 0;
      return {
        ...p,
        key,
        full: fullName(p),
        pz,
        dPlans,
        tPlans,
        dLast,
        tLast,
        last: Math.max(dLast, tLast, 0),
      };
    })
    .sort((a, b) => (b.last || b.updatedAt || 0) - (a.last || a.updatedAt || 0) || a.full.localeCompare(b.full, 'it'));
}

// ricerca: ogni parola scritta deve iniziare una parola del nome (o, da 3 lettere, comparire nel nome)
export function searchPatients(list, q) {
  const toks = normName(q).split(' ').filter(Boolean);
  if (!toks.length) return list;
  return list
    .map((p) => {
      const n = normName(p.full);
      const words = n.split(' ');
      let score = 0;
      for (const t of toks) {
        if (words.some((w) => w.startsWith(t))) score += words[0].startsWith(t) ? 3 : 2;
        else if (t.length >= 3 && n.includes(t)) score += 1;
        else return null;
      }
      return { p, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || (b.p.last || 0) - (a.p.last || 0))
    .map((x) => x.p);
}

// ---- operazioni sui pazienti ----
export function createPatient({ surname, first, contact = '', notes = '' }) {
  const { reg } = readAll();
  const full = joinName(surname, first);
  const key = keyOf(full);
  if (!key) return { ok: false, reason: 'empty' };
  const ex = reg.find((p) => keyOf(fullName(p)) === key);
  if (ex) return { ok: true, id: ex.id, existed: true };
  const now = Date.now();
  const p = {
    id: uid('pz'),
    surname: smartCase(surname),
    first: smartCase(first),
    contact: clean(contact),
    notes,
    createdAt: now,
    updatedAt: now,
  };
  writeJSON(K.pats, [p, ...reg]);
  return { ok: true, id: p.id, existed: false };
}

export function updatePatientFields(id, patch) {
  const { reg } = readAll();
  writeJSON(
    K.pats,
    reg.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)),
  );
}

// Marketing: studio, «come ci ha trovato», chi l'ha consigliato, consenso alle comunicazioni promozionali.
// Stanno nell'anamnesi ma non la segnano come compilata (non tocca «updated»: i controlli clinici restano da fare).
const MKT_FIELDS = ['studio', 'source', 'sourceX', 'ref', 'promo'];
export function setMkt(id, patch) {
  const { reg } = readAll();
  const p = reg.find((x) => x.id === id);
  if (!p) return false;
  const a = normAnam(p.anam);
  const clean1 = Object.fromEntries(Object.entries(patch || {}).filter(([k]) => MKT_FIELDS.includes(k)));
  const next = normAnam({ ...a, ...clean1, mktAt: Date.now() });
  updatePatientFields(id, { anam: next });
  return true;
}
// Invio dei documenti via email (studio/src/Invio.jsx). Indirizzo, consenso e verifica dell'indirizzo stanno nell'anamnesi
// (senza segnarla come compilata, come il Marketing); password dei PDF e registro degli invii in `mail` del record del paziente.
// DATI PERSONALI: solo dispositivo e file di copia.
const MAIL_FIELDS = ['email', 'mailOk', 'mailCheck'];
export function setMail(id, anamPatch, mailPatch) {
  const { reg } = readAll();
  const p = reg.find((x) => x.id === id);
  if (!p) return false;
  const patch = {};
  if (anamPatch) {
    const a = normAnam(p.anam);
    const c1 = Object.fromEntries(
      Object.entries(anamPatch)
        .filter(([k]) => MAIL_FIELDS.includes(k))
        .map(([k, v]) => [k, clean(v).slice(0, 80)]),
    );
    patch.anam = normAnam({ ...a, ...c1, mktAt: Date.now() });
  }
  if (mailPatch) {
    const m = readMail(p);
    const next = { ...m, ...mailPatch };
    patch.mail = {
      pass: String(next.pass || '').slice(0, 40),
      log: (Array.isArray(next.log) ? next.log : []).slice(-200),
    };
  }
  updatePatientFields(id, patch);
  return true;
}
export const readMail = (p) => {
  const m = p && p.mail && typeof p.mail === 'object' ? p.mail : {};
  return {
    pass: typeof m.pass === 'string' ? m.pass : '',
    log: Array.isArray(m.log) ? m.log.filter((x) => x && typeof x === 'object') : [],
  };
};

// studio rinominato nel Profilo: si aggiorna in tutte le anamnesi che lo usavano (e nell'elenco delle voci scritte a mano)
export function renameStudio(from, to) {
  const a0 = normName(from);
  const b = clean(to);
  if (!a0 || !b || a0 === normName(b)) return 0;
  const { reg } = readAll();
  let n = 0;
  const now = Date.now();
  const out = reg.map((p) => {
    if (!p.anam || normName(p.anam.studio) !== a0) return p;
    n++;
    return { ...p, anam: { ...p.anam, studio: b, mktAt: now }, updatedAt: now };
  });
  if (n) writeJSON(K.pats, out);
  const c = readJSON(K.custom, null);
  if (c && Array.isArray(c.studios) && c.studios.some((x) => normName(x) === a0))
    writeJSON(K.custom, { ...c, studios: c.studios.filter((x) => normName(x) !== a0) });
  return n;
}
// voce sbagliata fra gli studi trovati nelle anamnesi (es. un testo finito per errore nel campo «Studio»): si toglie da tutte
// le anamnesi che la usano (il campo resta vuoto) e dalle voci scritte a mano. Restituisce quante anamnesi ha cambiato.
export function dropFoundStudio(name) {
  const a0 = normName(name);
  if (!a0) return 0;
  const { reg } = readAll();
  let n = 0;
  const now = Date.now();
  const out = reg.map((p) => {
    if (!p.anam || normName(p.anam.studio) !== a0) return p;
    n++;
    return { ...p, anam: { ...p.anam, studio: '', mktAt: now }, updatedAt: now };
  });
  if (n) writeJSON(K.pats, out);
  const c = readJSON(K.custom, null);
  if (c && Array.isArray(c.studios) && c.studios.some((x) => normName(x) === a0))
    writeJSON(K.custom, { ...c, studios: c.studios.filter((x) => normName(x) !== a0) });
  return n;
}
// voci scritte a mano nell'anamnesi (studi di prima del Profilo, «come ci ha trovato» aggiunti da te)
export const readCustom = () => {
  const o = readJSON(K.custom, {}) || {};
  return {
    studios: Array.isArray(o.studios) ? o.studios.filter((x) => typeof x === 'string') : [],
    sources: Array.isArray(o.sources) ? o.sources.filter((x) => typeof x === 'string') : [],
  };
};

// ---- agenda (appuntamenti): dati personali, solo dispositivo e copie protette ----
export const readAgenda = () => normAgenda(readJSON(K.agenda, null));
export const writeAgenda = (a) => writeJSON(K.agenda, normAgenda(a));

// ---- fatturato (dati personali del professionista) ----
export const readFatt = () => normFatt(readJSON(K.fatt, null));
export const writeFatt = (f) => writeJSON(K.fatt, normFatt(f));

// cambia cognome e nome ovunque: anagrafica, cartella dieta (anche dentro ogni piano), schede di allenamento
export function renamePatient(id, { surname, first }) {
  const { reg, diet, train } = readAll();
  const p = reg.find((x) => x.id === id);
  if (!p) return { ok: false, reason: 'missing' };
  const sn = smartCase(surname);
  const fn = smartCase(first);
  const newFull = joinName(sn, fn);
  const newKey = keyOf(newFull);
  if (!newKey) return { ok: false, reason: 'empty' };
  const oldKey = keyOf(fullName(p));
  if (newKey !== oldKey && reg.some((x) => x.id !== id && keyOf(fullName(x)) === newKey))
    return { ok: false, reason: 'exists' };
  writeJSON(
    K.pats,
    reg.map((x) => (x.id === id ? { ...x, surname: sn, first: fn, updatedAt: Date.now() } : x)),
  );
  if (diet.some((pz) => keyOf(pz.name) === oldKey))
    writeJSON(
      K.diet,
      diet.map((pz) =>
        keyOf(pz.name) === oldKey
          ? {
              ...pz,
              name: newFull,
              plans: pz.plans.map((pl) => ({
                ...pl,
                doc: pl.doc ? { ...pl.doc, patient: { ...(pl.doc.patient || {}), name: newFull } } : pl.doc,
              })),
            }
          : pz,
      ),
    );
  if (train.some((pl) => keyOf(trainName(pl)) === oldKey))
    writeJSON(
      K.train,
      train.map((pl) =>
        keyOf(trainName(pl)) === oldKey ? { ...pl, client: { ...pl.client, surname: sn, name: fn } } : pl,
      ),
    );
  return { ok: true };
}

export function deletePatient(id) {
  const { reg, diet, train } = readAll();
  const p = reg.find((x) => x.id === id);
  if (!p) return;
  const key = keyOf(fullName(p));
  writeJSON(
    K.pats,
    reg.filter((x) => x.id !== id),
  );
  writeJSON(
    K.diet,
    diet.filter((pz) => keyOf(pz.name) !== key),
  );
  writeJSON(
    K.train,
    train.filter((pl) => keyOf(trainName(pl)) !== key),
  );
  const ag = readAgenda(); // i suoi appuntamenti (in Google Calendar restano: si cancellano da lì)
  if (ag.appts.some((a) => a.pid === id)) writeAgenda({ ...ag, appts: ag.appts.filter((a) => a.pid !== id) });
  deleteAllOf(id).catch(() => {}); // foto e PDF del paziente (solo sul dispositivo)
}
// eliminare un piano lo sposta nel cestino (src/trash.js): si ripristina entro 15 giorni, poi si cancella da solo
export function deleteDietPlan(pzId, planId) {
  const diet = readAll().diet;
  const pz = diet.find((x) => x.id === pzId);
  const pl = pz && pz.plans.find((x) => x.id === planId);
  if (pl) addToTrash('diet', pl, { id: pz.id, name: pz.name });
  writeJSON(
    K.diet,
    diet.map((x) => (x.id === pzId ? { ...x, plans: x.plans.filter((y) => y.id !== planId) } : x)),
  );
}
// copia una dieta o una scheda nella cartella di un'altra persona: nasce «in sospeso» e senza i dati personali del paziente di partenza
// (vincoli dell'anamnesi, note importanti, registro dei carichi, confronto in rosso)
export function copyPlanTo(app, planId, destId) {
  const { reg, diet, train } = readAll();
  const dest = reg.find((x) => x.id === destId);
  if (!dest) return null;
  const full = fullName(dest);
  if (app === 'diet') {
    const src = diet.flatMap((pz) => pz.plans).find((x) => x.id === planId);
    if (!src || !src.doc) return null;
    let pz = diet.find((x) => keyOf(x.name) === keyOf(full));
    const id = uid('d');
    const {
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
      week,
      ...keep
    } = src.doc; // eslint-disable-line no-unused-vars
    const doc = {
      ...keep,
      ...(week ? { week } : {}),
      id,
      patientId: pz ? pz.id : undefined,
      patient: { ...(src.doc.patient || {}), name: full },
    };
    const entry = { ...src, id, savedAt: Date.now(), draft: true, doc };
    if (!pz) {
      pz = { id: uid('pz'), name: full, plans: [] };
      doc.patientId = pz.id;
      writeJSON(K.diet, [pz, ...diet]);
    }
    writeJSON(
      K.diet,
      readAll().diet.map((x) => (x.id === pz.id ? { ...x, plans: [entry, ...x.plans] } : x)),
    );
    return full;
  }
  const src = train.find((x) => x.id === planId);
  if (!src) return null;
  const { important, log, copyOfLast, sent, start, base, ...keep } = src; // eslint-disable-line no-unused-vars
  const { surname, first } = { surname: dest.surname, first: dest.first };
  writeJSON(K.train, [
    {
      ...keep,
      id: uid('t'),
      draft: true,
      savedAt: Date.now(),
      client: { ...(src.client || {}), surname, name: first },
    },
    ...train,
  ]);
  return full;
}
export function deleteTrainPlan(planId) {
  const train = readAll().train;
  const pl = train.find((x) => x.id === planId);
  if (pl) addToTrash('train', pl);
  writeJSON(
    K.train,
    train.filter((x) => x.id !== planId),
  );
}

// ---- uscita da un piano aperto (studio/src/Uscita.jsx) ----
// Entrando in dieta o allenamento il guscio tiene il contenuto della chiave dei piani com'era (`raw`): uscendo da un piano
// «in sospeso» si può tornare a quella versione («Esci senza salvare»). Un piano che allora non c'era si toglie e basta.
const planList = (app, raw) => {
  try {
    const v = JSON.parse(raw == null ? 'null' : raw);
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
};
export function planRecord(app, planId, raw) {
  const list = planList(app, raw === undefined ? lsRaw(app === 'diet' ? K.diet : K.train) : raw);
  if (app === 'diet') {
    for (const pz of list) {
      const pl = (pz.plans || []).find((y) => y.id === planId);
      if (pl) return { ...pl, who: pz.name, pzId: pz.id };
    }
    return null;
  }
  const pl = list.find((x) => x && x.id === planId);
  return pl ? { ...pl, who: trainName(pl) } : null;
}
export function restorePlanFrom(app, planId, raw) {
  const before = planRecord(app, planId, raw);
  if (app === 'diet') {
    const cur = readAll().diet;
    const was = planList('diet', raw);
    const next = cur
      .map((pz) => {
        if (!pz.plans.some((y) => y.id === planId)) return pz;
        const { who, pzId, ...entry } = before || {}; // eslint-disable-line no-unused-vars
        const plans = before
          ? pz.plans.map((y) => (y.id === planId ? entry : y))
          : pz.plans.filter((y) => y.id !== planId);
        return { ...pz, plans };
      })
      .filter((pz) => pz.plans.length || was.some((x) => x.id === pz.id)); // cartella dieta nata solo per quel piano: si toglie
    writeJSON(K.diet, next);
  } else {
    const cur = readAll().train;
    const { who, ...entry } = before || {}; // eslint-disable-line no-unused-vars
    writeJSON(K.train, before ? cur.map((x) => (x.id === planId ? entry : x)) : cur.filter((x) => x.id !== planId));
  }
  return before ? 'restored' : 'removed';
}

// ---- file di una cartella paziente ----
export function exportPatientFile(id) {
  const p = deriveList().find((x) => x.id === id);
  if (!p) return null;
  const { key, full, pz, dPlans, tPlans, last, dLast, tLast, ...reg } = p; // eslint-disable-line no-unused-vars
  const agenda = readAgenda().appts.filter((a) => a.pid === id);
  return {
    name: `cartella ${p.full}.json`,
    text: JSON.stringify(
      {
        studio: 1,
        kind: 'patient',
        v: 2,
        savedAt: new Date().toISOString(),
        patient: reg,
        diet: pz,
        train: tPlans,
        ...(agenda.length ? { agenda } : {}),
      },
      null,
      1,
    ),
  };
}

// ---- unione di cartelle (da file o da copie di sicurezza) ----
const newer = (a, b) => ((b.savedAt || 0) > (a.savedAt || 0) ? b : a);
export function mergeDiet(cur, inc) {
  const out = cur.map((x) => ({ ...x, plans: [...x.plans] }));
  inc.filter(isDietPz).forEach((pz) => {
    const i = out.findIndex((x) => x.id === pz.id || keyOf(x.name) === keyOf(pz.name));
    if (i < 0) return out.push({ ...pz });
    const ids = new Map(out[i].plans.map((p) => [p.id, p]));
    pz.plans.forEach((p) => ids.set(p.id, ids.has(p.id) ? newer(ids.get(p.id), p) : p));
    out[i] = { ...out[i], plans: [...ids.values()] };
  });
  return out;
}
export function mergeTrain(cur, inc) {
  const have = new Set(cur.map((p) => p.id));
  return [...cur, ...inc.filter(isTrainPlan).filter((p) => !have.has(p.id))];
}
// anamnesi: vince la più recente (non quella «già presente»), perché è un dato clinico che si aggiorna nel tempo
// (conta anche l'ultima modifica fatta dalla pagina Marketing: studio, «come ci ha trovato», consenso)
const anamAt = (x) => Math.max(Number(x && x.updated) || 0, Number(x && x.mktAt) || 0);
const newerAnam = (a, b) => (a && b ? (anamAt(b) > anamAt(a) ? b : a) : a || b);
export function mergeReg(cur, inc) {
  const out = [...cur];
  inc
    .filter((p) => p && p.id && (p.surname || p.first))
    .forEach((p) => {
      const i = out.findIndex((x) => x.id === p.id || keyOf(fullName(x)) === keyOf(fullName(p)));
      if (i < 0) out.push(p);
      else {
        const merged = { ...p, ...Object.fromEntries(Object.entries(out[i]).filter(([, v]) => v !== '' && v != null)) };
        const an = newerAnam(out[i].anam, p.anam);
        if (an) merged.anam = an;
        const me = mergeMeas(out[i].meas, p.meas); // controlli: le righe si sommano, per ogni riga vince la più recente
        if (me) merged.meas = me;
        out[i] = merged;
      }
    });
  return out;
}

// ---- copie di sicurezza ----
export const KIND_LABEL = {
  data: 'copia dei pazienti e dei dati personali',
  library: 'copia della libreria',
  full: 'copia completa (libreria e pazienti)',
  patient: 'cartella di un paziente',
};

// raccolta delle chiavi in forma di testo; i valori vuoti («[]», «{}») equivalgono a «non c'è»
export function collect(keys) {
  const data = {};
  keys.forEach((k) => {
    const raw = lsRaw(k);
    if (!isEmptyRaw(raw)) data[k] = raw;
  });
  return data;
}
export const sigOfKeys = (keys) => {
  const d = collect(keys);
  return sigStr(
    JSON.stringify(
      Object.keys(d)
        .sort()
        .map((k) => [k, d[k]]),
    ),
  );
};
export function buildBackup(kind) {
  const keys = kind === 'data' ? DATA_KEYS : kind === 'library' ? LIB_KEYS : [...LIB_KEYS, ...DATA_KEYS];
  return {
    name: `backup-${kind === 'data' ? 'pazienti' : kind === 'library' ? 'libreria' : 'completo'}-${todayStamp()}.json`,
    text: JSON.stringify({ studio: 1, kind, v: 2, savedAt: new Date().toISOString(), data: collect(keys) }),
  };
}
export const readBackupInfo = () => readJSON(K.backup, {}) || {};
export const markBackup = (kind) => {
  const cur = readBackupInfo();
  const now = Date.now();
  const next = { ...cur };
  if (kind === 'data' || kind === 'full') next.data = { sig: sigOfKeys(DATA_KEYS), at: now };
  if (kind === 'library' || kind === 'full') next.lib = { sig: sigOfKeys(LIB_KEYS), at: now };
  writeJSON(K.backup, next);
};

// Riconosce il tipo di file aperto. Restituisce {type, ...} oppure {type:'unknown'}.
export function parseAnyFile(text) {
  let j;
  try {
    j = JSON.parse(text);
  } catch (e) {
    return { type: 'unknown' };
  }
  if (j && j.studio === 1 && j.data && typeof j.data === 'object') {
    const kind = j.kind || 'full'; // le copie del vecchio programma unico non avevano il tipo: erano complete
    const keys = Object.keys(j.data).filter((k) => LIB_KEYS.includes(k) || DATA_KEYS.includes(k));
    if (!keys.length) return { type: 'unknown' };
    return {
      type: 'backup',
      kind,
      savedAt: j.savedAt || '',
      data: Object.fromEntries(keys.map((k) => [k, String(j.data[k])])),
    };
  }
  if (j && j.studio === 1 && j.kind === 'patient' && j.patient) return { type: 'patient', file: j };
  if (j && j.app === 'software-dieta' && Array.isArray(j.patients) && j.patients.every(isDietPz))
    return { type: 'diet-folders', patients: j.patients };
  if (j && j.app === 'schede-allenamento' && Array.isArray(j.plans) && j.plans.every(isTrainPlan))
    return { type: 'train-folders', plans: j.plans };
  if (Array.isArray(j) && j.length && j.every(isDietPz)) return { type: 'diet-folders', patients: j };
  if (Array.isArray(j) && j.length && j.every(isTrainPlan)) return { type: 'train-folders', plans: j };
  if (j && Array.isArray(j.sessions) && j.params && Array.isArray(j.profiles)) return { type: 'single-plan' };
  return { type: 'unknown' };
}

// Applica i dati di un file. mode: 'merge' (unisce a quello che c'è) o 'replace' (sostituisce). Salva prima i dati sostituiti per poter annullare.
export function saveUndo(keys) {
  const snap = {};
  keys.forEach((k) => (snap[k] = lsRaw(k)));
  const ok = lsRawSet(K.undo, JSON.stringify({ at: Date.now(), snap }));
  if (!ok) lsDel(K.undo);
  return ok;
}
export function undoRestore() {
  const u = readJSON(K.undo, null);
  if (!u || !u.snap) return false;
  Object.entries(u.snap).forEach(([k, v]) => (v == null ? lsDel(k) : lsRawSet(k, v)));
  lsDel(K.undo);
  return true;
}
export function applyBackup(data, { scope, mode }) {
  // scope: 'data' | 'library' | 'both' — quali parti del file usare
  const useData = scope !== 'library';
  const useLib = scope !== 'data';
  const keys = [...(useLib ? LIB_KEYS : []), ...(useData ? DATA_KEYS : [])];
  const incoming = Object.fromEntries(Object.entries(data).filter(([k]) => keys.includes(k)));
  if (!Object.keys(incoming).length) return { ok: false, reason: 'empty' };
  const undo = saveUndo(mode === 'replace' ? keys : Object.keys(incoming));
  const parse = (k) => {
    try {
      return JSON.parse(incoming[k]);
    } catch (e) {
      return null;
    }
  };
  if (mode === 'replace') {
    keys.forEach((k) => (k in incoming ? lsRawSet(k, incoming[k]) : lsDel(k)));
  } else {
    // librerie: l'unione non ha senso (protocolli e alimenti si sostituiscono); i dati si uniscono
    LIB_KEYS.filter((k) => k in incoming).forEach((k) => lsRawSet(k, incoming[k]));
    if (incoming[K.pats]) writeJSON(K.pats, mergeReg(readAll().reg, arr(parse(K.pats))));
    if (incoming[K.diet]) writeJSON(K.diet, mergeDiet(readAll().diet, arr(parse(K.diet))));
    if (incoming[K.train]) writeJSON(K.train, mergeTrain(readAll().train, arr(parse(K.train))));
    if (incoming[K.agenda]) writeAgenda(mergeAgenda(readAgenda(), parse(K.agenda)));
    if (incoming[K.prac] && !(readPrac() && clean(readPrac().name))) lsRawSet(K.prac, incoming[K.prac]);
  }
  reconcile();
  return { ok: true, n: Object.keys(incoming).length, undo };
}
export function applyPatientFile(f) {
  const { reg, diet, train } = readAll();
  const p = f.patient;
  writeJSON(K.pats, mergeReg(reg, [p]));
  if (f.diet && isDietPz(f.diet)) writeJSON(K.diet, mergeDiet(diet, [f.diet]));
  if (Array.isArray(f.train)) writeJSON(K.train, mergeTrain(train, f.train));
  if (Array.isArray(f.agenda)) {
    // gli appuntamenti seguono il paziente: se nel file ha un altro id, prendono quello della cartella in cui finisce
    const here = readAll().reg.find((x) => x.id === p.id || keyOf(fullName(x)) === keyOf(fullName(p)));
    const appts = f.agenda.map((a) => ({ ...a, pid: here ? here.id : a.pid }));
    writeAgenda(mergeAgenda(readAgenda(), { appts }));
  }
  reconcile();
  return fullName(p);
}
export function applyLegacy(parsed) {
  if (parsed.type === 'diet-folders') writeJSON(K.diet, mergeDiet(readAll().diet, parsed.patients));
  else if (parsed.type === 'train-folders') writeJSON(K.train, mergeTrain(readAll().train, parsed.plans));
  reconcile();
}
