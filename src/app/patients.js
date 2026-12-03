// Cartelle dei pazienti: ogni piano aperto con un nome si salva da solo nella cartella; riaprire, continuare, eliminare, esportare, importare.
import { addToTrash, TRASH_DAYS } from '../trash.js';
import { useState, useEffect, useRef } from '../react-shim.js';
import { uid, cloneWithNewIds } from '../engine.js';
import { saveFile } from '../pdf.js';
import { norm } from '../text.js';
import { todayIso, fmtDate } from '../dates.js';
import { LS, lsRaw, lsRawSet, lsSet, sigOf, useStored } from '../storage.js';
import { planFromProtocol, isPatient, lastPlanOf, putPlan, settlePlan } from './plans.js';
import { saveError } from './exports.js';
import { EMBED } from '../embed.js';
import { applyToDoc, consOfName } from '../constraints.js';
import { baseFor, clearRedMarks } from '../changes.js';

export function usePatients({ doc, calc, db, screen, editProto, setEditProto, openPlan, toast, protoLabel }) {
  const [patients, setPatients] = useStored(LS.pat, (a) => (Array.isArray(a) ? a.filter(isPatient) : []));
  const [patExp, setPatExp] = useState(() => lsRaw(LS.patExp) || sigOf([]));
  const [savedAt, setSavedAt] = useState(0);
  const upsertPlan = (list, d, kcal, draftNew) => putPlan(list, d, kcal, protoLabel(d), draftNew);
  const pidFor = (name) => {
    const f = patients.find((x) => norm(x.name) === norm(name));
    return f ? f.id : uid('pz');
  };
  const startVisit = (d, name, date) => {
    const pid = pidFor(name);
    let nd = { ...d, patientId: pid, patient: { name: name.trim(), date: date || todayIso() } };
    if (EMBED) nd = applyToDoc(nd, consOfName(name)); // allergie, intolleranze e scelte dell'anamnesi entrano da sole nel piano
    setEditProto(null);
    setPatients((l) => upsertPlan(l, nd, 0, true));
    return nd;
  };
  const startFromProtocol = (p, name, date) => {
    // un piano «in sospeso» dello stesso protocollo non si duplica: si riapre e si continua (le copie nascono solo da «Nuovo piano dall'ultimo»)
    const pz = patients.find((x) => norm(x.name) === norm(name));
    const lbl = protoLabel(planFromProtocol(p));
    const pend =
      pz &&
      pz.plans
        .filter((y) => y.draft && !(y.doc && y.doc.copyOfLast) && y.label === lbl)
        .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
    if (pend) return openSaved(pz, pend);
    const nd = startVisit(planFromProtocol(p), name, date);
    openPlan(nd, `Piano di ${nd.patient.name} avviato da «${p.name}»`);
  };
  // piano letto da un PDF (src/importpdf.js, bozza rivista in src/ui/importpdf.jsx): i pasti dal PDF, parte generale e note dal protocollo
  // scelto; nasce in sospeso nella cartella del paziente, come uno da protocollo, e si salva solo con «Salva»
  const startFromImport = (plan, p, name, date, file) => {
    const base = p
      ? planFromProtocol(p)
      : planFromProtocol({ id: 'import', name: 'Importato da PDF', general: [], plan: [], notes: [] });
    const nd = startVisit({ ...base, target: null, plan: plan.map(cloneWithNewIds), importedFrom: file }, name, date);
    let n = 0;
    const walk = (b) => {
      (b.rows || []).forEach((r) => !r.foodId && n++);
      (b.children || []).forEach(walk);
      (b.options || []).forEach((o) => o.children.forEach(walk));
    };
    nd.plan.forEach(walk);
    openPlan(
      nd,
      `Piano di ${nd.patient.name} importato da «${file}»` + (n ? `: ${n} righe da collegare a un alimento` : ''),
    );
  };
  // «Nuovo piano dall'ultimo»: un file nuovo, copia dell'ultimo piano salvato; in rosso ciò che cambia rispetto a quello.
  // Il rosso messo a mano nel piano di partenza non si porta dietro. Se c'è già una copia in sospeso dallo stesso piano, si riapre quella.
  const continueFrom = (pz, date, quiet) => {
    const last = lastPlanOf(pz);
    if (!last) return;
    const pend = pz.plans.find((y) => y.draft && y.doc && y.doc.copyOfLast && y.doc.copyOf === last.id);
    if (pend) {
      openSaved(pz, pend, quiet);
      if (!quiet) toast("C'era già un nuovo piano in sospeso partito dall'ultimo: l'ho riaperto");
      return;
    }
    const d = last.doc;
    let nd = {
      ...d,
      id: uid('d'),
      patientId: pz.id,
      patient: { name: pz.name, date: date || todayIso() },
      copyOfLast: true, // «Nuovo piano dall'ultimo»: si vede finché è in sospeso
      copyOf: last.id,
      general: d.general.map(cloneWithNewIds),
      plan: d.plan.map(cloneWithNewIds),
      notes: { ...d.notes, blocks: (d.notes.blocks || []).map(cloneWithNewIds) },
    };
    delete nd.week; // gli id dei pasti sono nuovi: la settimana va ricreata dal nuovo piano
    delete nd.base;
    delete nd.sent;
    clearRedMarks(nd);
    if (EMBED) nd = applyToDoc(nd, consOfName(pz.name)); // l'anamnesi può essere cambiata dall'ultimo piano
    setEditProto(null);
    // le modifiche rispetto al piano di partenza si vedono in rosso: la base è ciò che il paziente vedeva in quel piano
    nd = { ...nd, base: baseFor(db, d, nd, last.date) };
    setPatients((l) => upsertPlan(l, nd, 0, true));
    openPlan(
      nd,
      quiet ? null : `Nuovo piano di ${pz.name} partito da quello del ${fmtDate(last.date) || 'precedente'}`,
    );
  };
  // riapre un piano della cartella così com'è: la base del rosso resta quella con cui è nato (il piano da cui è partito)
  const openSaved = (pz, pl, quiet) => {
    setEditProto(null);
    openPlan({ ...pl.doc, patientId: pz.id }, quiet ? null : `Aperto il piano di ${pz.name}`);
  };
  // il piano di un paziente per id (usato dal programma unico che contiene l'app)
  const findPlan = (planId) => {
    for (const pz of patients) {
      const pl = pz.plans.find((y) => y.id === planId);
      if (pl) return { pz, pl };
    }
    return null;
  };
  const delPlan = (pz, pl) => {
    addToTrash('diet', pl, { id: pz.id, name: pz.name });
    setPatients((l) =>
      l
        .map((x) => (x.id === pz.id ? { ...x, plans: x.plans.filter((y) => y.id !== pl.id) } : x))
        .filter((x) => x.plans.length),
    );
    toast(`Piano spostato nel cestino: si cancella tra ${TRASH_DAYS} giorni`);
  };
  const delPatient = (pz) => {
    setPatients((l) => l.filter((x) => x.id !== pz.id));
    toast('Cartella eliminata');
  };
  // salvataggio automatico del piano aperto nella cartella del paziente
  useEffect(() => {
    if (screen !== 'work' || editProto || !doc.patient.name.trim()) return undefined;
    const t = setTimeout(() => {
      setPatients((l) => upsertPlan(l, doc, calc.day.kcal));
      setSavedAt(Date.now());
    }, 700);
    return () => clearTimeout(t);
  }, [doc, screen, editProto]); // eslint-disable-line react-hooks/exhaustive-deps
  // alla chiusura della scheda il piano si salva subito nella cartella, senza aspettare il ritardo
  const now = useRef(null);
  now.current = { patients, doc, calc, screen, editProto, upsertPlan };
  useEffect(() => {
    const flush = () => {
      const c = now.current;
      if (document.visibilityState !== 'hidden' || c.screen !== 'work' || c.editProto || !c.doc.patient.name.trim())
        return;
      lsSet(LS.pat, c.upsertPlan(c.patients, c.doc, c.calc.day.kcal));
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, []);
  // salva subito il piano aperto nella cartella, senza aspettare il ritardo del salvataggio automatico
  const flushNow = () => {
    const c = now.current;
    if (c.screen !== 'work' || c.editProto || !c.doc.patient.name.trim()) return;
    const next = c.upsertPlan(c.patients, c.doc, c.calc.day.kcal);
    if (next === c.patients) return;
    lsSet(LS.pat, next);
    setPatients(next);
    setSavedAt(Date.now());
  };
  // «Salva»: il piano non è più in sospeso
  const settle = (planId) => {
    const c = now.current;
    const base =
      c.screen === 'work' && !c.editProto && c.doc.patient.name.trim()
        ? c.upsertPlan(c.patients, c.doc, c.calc.day.kcal)
        : c.patients;
    const next = settlePlan(base, planId);
    lsSet(LS.pat, next);
    setPatients(next);
    setSavedAt(Date.now());
    toast('Piano salvato');
  };
  const exportPat = async () => {
    try {
      await saveFile(
        `pazienti_${todayIso()}.json`,
        JSON.stringify({ app: 'software-dieta', kind: 'patients', v: 1, patients }, null, 1),
      );
      const sg = sigOf(patients);
      lsRawSet(LS.patExp, sg);
      setPatExp(sg);
      toast('Cartelle esportate');
    } catch (e) {
      toast(saveError(e));
    }
  };
  const importPat = (f) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        const arr = Array.isArray(j) ? j : j.patients;
        if (!Array.isArray(arr) || !arr.length || !arr.every(isPatient)) throw new Error('formato');
        const merged = arr.reduce(
          (acc, x) => {
            const i = acc.findIndex((y) => y.id === x.id);
            if (i < 0) return [...acc, x];
            const ids = new Set(acc[i].plans.map((p) => p.id));
            acc[i] = { ...acc[i], plans: [...acc[i].plans, ...x.plans.filter((p) => !ids.has(p.id))] };
            return acc;
          },
          patients.map((x) => ({ ...x })),
        );
        setPatients(merged);
        const sg = sigOf(merged);
        lsRawSet(LS.patExp, sg);
        setPatExp(sg);
        toast(`Importate ${arr.length} cartelle`);
      } catch (e) {
        toast('File non valido: serve un file di cartelle esportato da questa app');
      }
    };
    r.readAsText(f);
  };
  return {
    patients,
    patExp,
    savedAt,
    settle,
    startFromProtocol,
    startFromImport,
    continueFrom,
    openSaved,
    delPlan,
    delPatient,
    exportPat,
    importPat,
    flushNow,
    findPlan,
  };
}
