// Comandi che il programma unico (Studio) può dare al programma quando lo contiene in un riquadro (modalità incorporata):
// scegliere il paziente, aprire o rinnovare una scheda, aprire la libreria esercizi, guida, dove ci si trova.
// Si ricrea a ogni disegno della schermata, così «where» vede sempre lo stato attuale.
import { clone } from '../engine.js';

// nome e cognome in forma confrontabile: minuscolo, senza accenti né spazi doppi
const nk = (c) =>
  `${(c && c.surname) || ''} ${(c && c.name) || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function makeEmbedApi({
  plansRef,
  planRef,
  persistNow,
  settlePlan,
  nextCycle,
  leaveProto,
  hdispatch,
  openPlan,
  setCtxPatient,
  setShowEx,
  setVis,
  setTour,
  tourKeyNow,
  state,
}) {
  const { plan, protoEdit, ctxPatient, view, showEx } = state;
  return {
    flush: () => persistNow(),
    // schermata di scelta del protocollo per un paziente; senza paziente, la libreria dei protocolli
    chooser: (patient) => {
      persistNow();
      leaveProto();
      hdispatch({ type: 'close' });
      setCtxPatient(
        patient && (patient.surname || patient.name)
          ? { surname: patient.surname || '', name: patient.name || '' }
          : null,
      );
      setShowEx(false);
    },
    // v = 'patient': si apre direttamente il passo 4 · Consegna (dall'archivio dei PDF della cartella); altrimenti le sedute
    open: (id, v) => {
      const p = plansRef.current.find((x) => x.id === id);
      if (!p) return false;
      if (planRef.current && planRef.current.id !== id) persistNow();
      leaveProto();
      setCtxPatient({ surname: p.client.surname, name: p.client.name });
      setShowEx(false);
      openPlan(clone(p), v === 'patient' ? 'patient' : 'pro');
      return true;
    },
    // «Nuova scheda dall'ultima»: parte dall'ultima scheda SALVATA del paziente (quelle in sospeso non contano, se ce n'è una salvata)
    next: (who) => {
      const list = plansRef.current
        .filter((x) => nk(x.client) === nk(who))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      if (!list.length) return false;
      persistNow();
      leaveProto();
      setCtxPatient({ surname: list[0].client.surname, name: list[0].client.name });
      setShowEx(false);
      nextCycle((list.find((x) => !x.draft) || list.find((x) => !x.copyOfLast) || list[0]).id, true);
      return true;
    },
    exercises: () => setShowEx(true),
    visible: (v) => {
      setVis(!!v);
      if (!v) setTour(null);
    },
    guide: () => setTour(tourKeyNow()),
    where: () => ({
      plan: plan && !protoEdit ? plan.id : null,
      client: plan && !protoEdit ? plan.client : ctxPatient,
      view,
      exercises: showEx,
    }),
    // «Salva» chiesto dal programma principale quando esci da un programma in sospeso (come «Salva scheda»)
    settle: () => {
      if (!plan || protoEdit || !settlePlan) return false;
      persistNow();
      settlePlan();
      return true;
    },
  };
}
