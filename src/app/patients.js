// Cartelle dei pazienti: ogni piano aperto con un nome si salva da solo nella cartella; riaprire, continuare, eliminare, esportare, importare.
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

export function usePatients({ doc, calc, screen, editProto, setEditProto, openPlan, toast, protoLabel }) {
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
    // un piano «in sospeso» dello stesso protocollo non si duplica: si riapre e si continua (le copie nascono solo da «Riparti dall'ultimo»)
    const pz = patients.find((x) => norm(x.name) === norm(name));
    const lbl = protoLabel(planFromProtocol(p));
    const pend = pz && pz.plans.filter((y) => y.draft && !(y.doc && y.doc.copyOfLast) && y.label === lbl).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
    if (pend) return openSaved(pz, pend);
    const nd = startVisit(planFromProtocol(p), name, date);
    openPlan(nd, `Piano di ${nd.patient.name} avviato da «${p.name}»`);
  };
  const continueFrom = (pz, date, quiet) => {
    const last = lastPlanOf(pz);
    if (!last) return;
    const d = last.doc;
    let nd = {
      ...d,
      id: uid('d'),
      patientId: pz.id,
      patient: { name: pz.name, date: date || todayIso() },
      copyOfLast: true, // «Nuova copia dall'ultimo»: si vede finché è in sospeso
      general: d.general.map(cloneWithNewIds),
      plan: d.plan.map(cloneWithNewIds),
      notes: { ...d.notes, blocks: (d.notes.blocks || []).map(cloneWithNewIds) },
    };
    delete nd.week; // gli id dei pasti sono nuovi: la settimana va ricreata dal nuovo piano
    if (EMBED) nd = applyToDoc(nd, consOfName(pz.name)); // l'anamnesi può essere cambiata dall'ultimo piano
    setEditProto(null);
    setPatients((l) => upsertPlan(l, nd, 0, true));
    // le modifiche rispetto al piano dell'ultimo controllo si vedono in rosso
    openPlan(nd, quiet ? null : `Controllo di ${pz.name}: partito dal piano del ${fmtDate(last.date) || 'precedente'}`, {
      doc: d,
      at: last.date,
    });
  };
  const openSaved = (pz, pl, quiet) => {
    setEditProto(null);
    // un piano che si riprende per rielaborarlo: ciò che il paziente vedeva diventa la base delle modifiche in rosso.
    // La base si rifà se il PDF è stato consegnato dopo l'ultima base, o se il piano è salvato e non ne ha ancora; se si sta ancora lavorando
    // sulle modifiche (base già presente e non consegnata) resta quella; un piano nuovo in sospeso mai consegnato non ha nulla da confrontare.
    const d0 = pl.doc;
    const fresh = !!d0.sent || (!d0.base && !pl.draft);
    openPlan({ ...d0, patientId: pz.id }, quiet ? null : `Aperto il piano di ${pz.name}`, fresh ? { doc: d0, at: pl.date } : null);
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
    setPatients((l) =>
      l
        .map((x) => (x.id === pz.id ? { ...x, plans: x.plans.filter((y) => y.id !== pl.id) } : x))
        .filter((x) => x.plans.length),
    );
    toast('Piano eliminato');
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
    const base = c.screen === 'work' && !c.editProto && c.doc.patient.name.trim() ? c.upsertPlan(c.patients, c.doc, c.calc.day.kcal) : c.patients;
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
