// Programmi di allenamento: schermata principale. Tiene lo stato (protocolli, programmi, esercizi), il salvataggio automatico e le
// esportazioni, e sceglie tra Home e i quattro passi del programma aperto: 1 Programma (ProgramPage), 2 Sedute (SessionsPage),
// 3 Progressione (ProgressPage) e 4 Consegna (ClientView). I pezzi che non dipendono dallo stato stanno in app/: storico
// annulla/ripeti, importazione file, comandi per lo Studio, guida, barra in alto, passi, finestre di dialogo.
import { addToTrash } from '../../src/trash.js';
import { GridProvider } from './grid.jsx';
import React, { useState, useReducer, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import { phaseOf, phaseInText, nextPhaseOf } from '../../src/phases.js';
import { Toast } from './ui.jsx';
import ProgramPage from './ProgramPage.jsx';
import SessionsPage from './SessionsPage.jsx';
import ProgressPage from './ProgressPage.jsx';
import { SidePanel, ProfilesModal } from './Sidebar.jsx';
import Picker from './Picker.jsx';
import ClientView, { clientDocHtml, clientText } from './Client.jsx';
import Home from './Home.jsx';
import Tour from './Tour.jsx';
import ExerciseManager from './Exercises.jsx';
import { makePlanPdfBlob } from './pdf.js';
import { normCustom, allExercises, visibleExercises, saveEx, addEx } from './exlib.js';
import { DEFAULT_PROTOCOLS, LIBRARY, COVER, PROFILES } from './data.js';
import { store, saveFile, copyText, todayIso, sigOf } from './store.js';
import { EMBED, host, studioPro, usePatientCons } from './embed.js';
import { ConsCtx, useConsValue } from './cons.jsx';
import { planFromAuto } from './autoplan.js';
import { LiftsCtx, useLiftsValue } from './Lifts.jsx';
import {
  resolveWeek,
  weekList,
  libMap,
  newPlanFromProtocol,
  planToProtocol,
  applyPlanToProtocol,
  planFileName,
  clone,
  uid,
  targetsForLevel,
  scrubProtocols,
  withoutOverrides,
  changeBase,
} from './engine.js';
import { histReducer, sameJson } from './app/history.js';
import Boundary from './app/Boundary.jsx';
import TopBar from './app/TopBar.jsx';
import { StepBar } from './app/Steps.jsx';
import { SaveProtocolDialog, ConfirmDialog, CopyTextDialog } from './app/Dialogs.jsx';
import { fileKind, planFromFile, mergeFoldersFile, mergeProtocolsFile } from './app/importers.js';
import { makeEmbedApi } from './app/embedApi.js';
import { useTour, tourKeyOf } from './app/useTour.js';
import { useStorageSync } from './app/useStorageSync.js';

function App() {
  const [protocols, setProtocolsState] = useState(() => {
    const saved = store.get('protocols', null);
    if (!saved) return clone(DEFAULT_PROTOCOLS);
    const clean = scrubProtocols(saved); // protocolli salvati in passato con il nome del cliente nella descrizione
    if (clean !== saved) store.set('protocols', clean);
    return clean;
  });
  const protocolsRef = useRef(protocols);
  protocolsRef.current = protocols;
  const setProtocols = (p) => {
    protocolsRef.current = p;
    setProtocolsState(p);
    store.set('protocols', p);
  };
  const [custom, setCustomState] = useState(() => normCustom(store.get('exercises', null)));
  const setCustom = (c) => {
    setCustomState(c);
    store.set('exercises', c);
  };
  const exercises = useMemo(() => visibleExercises(LIBRARY, custom), [custom]); // quelli che si vedono nella libreria e nel selettore
  const lib = useMemo(() => libMap(allExercises(LIBRARY, custom)), [custom]); // tutti, anche i nascosti: servono alle schede già fatte
  const [exSig, setExSigState] = useState(() => store.get('exercises.exported', null) || sigOf(LIBRARY));
  const setExSig = (g) => {
    setExSigState(g);
    store.set('exercises.exported', g);
  };
  const [plansSig, setPlansSigState] = useState(() => store.get('plans.exported', null) || sigOf([]));
  const setPlansSig = (g) => {
    setPlansSigState(g);
    store.set('plans.exported', g);
  };
  const [showEx, setShowEx] = useState(false);
  const [ctxPatient, setCtxPatient] = useState(null); // paziente scelto dal programma unico (solo in modalità incorporata); senza paziente si mostra la libreria dei protocolli
  const [vis, setVis] = useState(!EMBED); // dentro il programma unico il programma resta caricato anche quando non si vede: le guide partono solo se visibile
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState(() => store.get('plans', []));
  const plansRef = useRef(plans);
  const [hs, hdispatch] = useReducer(histReducer, { past: [], present: null, future: [] });
  const plan = hs.present;
  const planRef = useRef(null);
  planRef.current = plan;
  const pname = plan && !plan.protoEdit ? `${plan.client.surname} ${plan.client.name}`.trim() : null;
  const liftsV = useLiftsValue(plan, plans, todayIso()); // registro carichi: storico del paziente su tutti i suoi piani
  const consV = useConsValue(usePatientCons(pname), pname); // anamnesi del paziente: segnala gli esercizi non adatti (solo dentro il programma unico)

  // modifica di un protocollo (senza paziente): la scheda aperta non finisce nelle cartelle, le modifiche valgono solo se le salvi
  const [protoEdit, setProtoEditState] = useState(null); // { id, variantId, name }
  const protoRef = useRef(null);
  const protoBase = useRef(null); // la scheda com'era all'apertura o all'ultimo salvataggio: serve a sapere se ci sono modifiche da salvare
  const setProtoEdit = (v) => {
    protoRef.current = v;
    setProtoEditState(v);
  };
  const protoDirty = !!(protoEdit && plan && protoBase.current && !sameJson(plan, protoBase.current));

  // passo aperto: 'program' = 1 Programma, 'pro' = 2 Sedute, 'weeks' = 3 Progressione (week: 'MAP' = tabella, oppure una scheda), 'patient' = 4 Consegna
  const [view, setView] = useState('pro');
  const [week, setWeek] = useState('MAP');
  // navigazione dentro il programma: «Indietro» riporta alla pagina e alla scheda di prima
  const navRef = useRef([]);
  const [navN, setNavN] = useState(0);
  const go = (v, w) => {
    const nv = v || view;
    const nw = w !== undefined ? w : week;
    if (nv === view && nw === week) return;
    navRef.current = [...navRef.current.slice(-40), { view, week }];
    setNavN(navRef.current.length);
    setView(nv);
    setWeek(nw);
  };
  const goBack = () => {
    const st = navRef.current.pop();
    setNavN(navRef.current.length);
    if (st) {
      setView(st.view);
      setWeek(st.week);
    }
  };
  const backRef = useRef(null);
  backRef.current = goBack;
  const resetNav = () => {
    navRef.current = [];
    setNavN(0);
  };
  const [progSig, setProgSig] = useState(0); // porta in vista «Schede e durata» del passo 1
  const toProgram = () => {
    go('program');
    setProgSig((n) => n + 1);
  };
  const [hi, setHi] = useState(null);
  const [picker, setPicker] = useState(null);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [saveProto, setSaveProto] = useState(null);
  const [fallback, setFallback] = useState(null);
  const [toast, setToast] = useState('');
  const [savedAt, setSavedAt] = useState(null);
  const tRef = useRef(0);
  const flash = (m) => {
    setToast(m);
    clearTimeout(tRef.current);
    tRef.current = setTimeout(() => setToast(''), 2800);
  };
  const confirm = (c) => setConfirmDlg(c);
  const dispatch = (action) => hdispatch({ type: 'do', action });

  // ----- salvataggio automatico (non per i protocolli: quelli si salvano con «Salva protocollo») -----
  // «in sospeso»: una scheda nuova resta in lavorazione finché non la salvi con «Salva scheda»; fa fede quanto è già in archivio
  const persistPlan = (p0, forceDraft) => {
    const prev = plansRef.current;
    const i = prev.findIndex((x) => x.id === p0.id);
    const p = { ...p0 };
    delete p.draft;
    // in sospeso finché non premi «Salva scheda»: una scheda nuova, e anche una già salvata che cambia (resta lo stesso file)
    const changed =
      i >= 0 &&
      (() => {
        const { draft, ...was } = prev[i];
        return JSON.stringify(was) !== JSON.stringify(p);
      })(); // eslint-disable-line no-unused-vars
    if (forceDraft || (i >= 0 && (prev[i].draft || changed))) p.draft = true;
    const next = i >= 0 ? prev.map((x, j) => (j === i ? p : x)) : [p, ...prev];
    plansRef.current = next;
    setPlans(next);
    store.set('plans', next);
  };
  const isDraft = !!(plan && !protoEdit && plans.some((x) => x.id === plan.id && x.draft));
  const settlePlan = () => {
    if (!plan) return;
    const p = { ...plan };
    delete p.draft;
    const next = plansRef.current.some((x) => x.id === p.id)
      ? plansRef.current.map((x) => (x.id === p.id ? p : x))
      : [p, ...plansRef.current];
    plansRef.current = next;
    setPlans(next);
    store.set('plans', next);
    setSavedAt(new Date());
    flash('Programma salvato');
  };
  const persistNow = () => {
    if (planRef.current && !protoRef.current) persistPlan(planRef.current);
  };
  useEffect(() => {
    if (!plan || protoEdit) return undefined;
    const t = setTimeout(() => {
      persistPlan(plan);
      setSavedAt(new Date());
    }, 450);
    return () => clearTimeout(t);
  }, [plan, protoEdit]);
  useEffect(() => {
    const flushAll = () => persistNow();
    window.addEventListener('pagehide', flushAll);
    return () => window.removeEventListener('pagehide', flushAll);
  }, []);

  // ----- scorciatoie annulla/ripeti (fuori dai campi di testo) -----
  useEffect(() => {
    const h = (e) => {
      const t = e.target;
      const tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (e.altKey && e.key === 'ArrowLeft' && backRef.current) {
        e.preventDefault();
        backRef.current();
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = String(e.key).toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        hdispatch({ type: 'undo' });
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        hdispatch({ type: 'redo' });
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // ----- derivati -----
  const weeks = useMemo(() => (plan ? weekList(plan.params) : []), [plan]);
  const allWeeks = useMemo(() => (plan ? weeks.map((w) => resolveWeek(plan, w, lib)) : []), [plan, weeks, lib]);
  const baseWeek = useMemo(() => (plan ? resolveWeek(withoutOverrides(plan), '1', lib) : null), [plan, lib]); // la scheda «come l'hai progettata»
  const curWeek = week === 'MAP' || weeks.includes(week) ? week : 'MAP';

  // ----- apertura / creazione -----
  // un programma nuovo si apre dal passo 1 (paziente, schede e durata), uno già fatto dalle sedute
  const openPlan = (p, v = 'pro') => {
    hdispatch({ type: 'load', plan: p });
    setWeek('MAP');
    setView(v);
    resetNav();
    setHi(null);
    setSavedAt(null);
  };
  const leaveProto = () => {
    protoBase.current = null;
    setProtoEdit(null);
  };
  const createPlan = ({ protocol, variantId, who, setup, auto, flagsOf }) => {
    leaveProto();
    if (auto) {
      // scheda automatica dai parametri
      const base = DEFAULT_PROTOCOLS.find((x) => x.id === 'ul-4') || DEFAULT_PROTOCOLS[0];
      const p = planFromAuto({
        base,
        auto,
        who,
        text: { ...COVER, pro: studioPro() || COVER.pro },
        libList: exercises,
        flagsOf: flagsOf || undefined,
      });
      // rifare la scheda dalle impostazioni non crea un'altra bozza: sostituisce quella in sospeso dello stesso paziente
      const sw = (c) =>
        (c.surname || '').trim().toLowerCase() === (who.surname || '').trim().toLowerCase() &&
        (c.name || '').trim().toLowerCase() === (who.name || '').trim().toLowerCase();
      const pendA =
        (who.surname || who.name) &&
        plansRef.current.find((x) => x.draft && x.protocolId === 'auto' && !x.copyOfLast && sw(x.client || {}));
      if (pendA) p.id = pendA.id;
      openPlan(p, 'program');
      persistPlan(p, true);
      flash(
        p.autoNotes && p.autoNotes.length
          ? p.autoNotes[0]
          : 'Programma creato dalle impostazioni: modificalo come vuoi, poi «Salva come protocollo» lo rende riusabile',
      );
      return;
    }
    const p = newPlanFromProtocol(protocol, variantId, who, { ...COVER, pro: studioPro() || COVER.pro });
    // una scheda «in sospeso» dello stesso protocollo e paziente non si duplica: si riapre (le copie nascono solo da «Nuova scheda dall'ultima»)
    const sameWho = (c) =>
      (c.surname || '').trim().toLowerCase() === (who.surname || '').trim().toLowerCase() &&
      (c.name || '').trim().toLowerCase() === (who.name || '').trim().toLowerCase();
    const pend = plansRef.current.find(
      (x) =>
        x.draft && !x.copyOfLast && x.protocolId === p.protocolId && x.variant === p.variant && sameWho(x.client || {}),
    );
    if (pend && (who.surname || who.name)) {
      openPlan(clone(pend));
      flash("Hai già un programma in sospeso di questo tipo: l'ho riaperto");
      return;
    }
    if (setup.level) {
      p.params.level = setup.level;
      p.params.targets = targetsForLevel(setup.level);
    }
    if (setup.weeks) p.params.weeks = Number(setup.weeks);
    if (setup.deload) p.params.deload = setup.deload === 'si';
    if (setup.scale) p.params.scale = setup.scale;
    openPlan(p, 'program');
    persistPlan(p, true);
  };
  const openSaved = (id) => {
    const p = plansRef.current.find((x) => x.id === id);
    if (p) {
      leaveProto();
      openPlan(clone(p));
    }
  };
  // «Nuova scheda dall'ultima»: un file nuovo copiato dalla scheda indicata; se ne esiste già una copia in sospeso da quella, si riapre
  const nextCycle = (id, quiet) => {
    const src = plansRef.current.find((x) => x.id === id);
    if (!src) return;
    leaveProto();
    const pend = plansRef.current.find((x) => x.draft && x.copyOfLast && x.copyOf === src.id);
    if (pend) {
      openPlan(clone(pend));
      if (!quiet) flash("C'era già un nuovo programma in sospeso partito da questo: l'ho riaperto");
      return;
    }
    const p = clone(src);
    p.id = uid('plan');
    p.date = todayIso();
    p.copyOfLast = true;
    p.copyOf = src.id;
    delete p.log;
    delete p.sent;
    delete p.start;
    if (p.clientView) p.clientView = { ...p.clientView, weeks: 'all' }; // il registro dei carichi resta nel piano di origine
    // rosso: ciò che cambia rispetto alla scheda di partenza; il rosso vecchio (base e segni a mano) non si porta dietro
    p.base = changeBase({ ...src, base: null }, lib);
    delete p.showChanges;
    for (const sess of p.sessions) for (const b of sess.blocks) delete b.red;
    openPlan(p);
    persistPlan(p, true);
    if (!quiet) flash("Nuovo programma creato dall'ultimo salvato");
  };
  // «Passa alla prossima scheda»: apre l'ultimo programma sulla scheda dopo l'ultima inviata (e la sceglie per il PDF);
  // se il programma è finito crea un programma nuovo dall'ultimo, come prima
  const openPhase = (src, w) => {
    leaveProto();
    openPlan(clone(src));
    dispatch({ type: 'cv', patch: { weeks: w } });
    navRef.current = [{ view: 'pro', week: 'MAP' }];
    setNavN(1);
    setView('weeks');
    setWeek(w);
  };
  const continuePlan = (id, quiet) => {
    const src = plansRef.current.find((x) => x.id === id);
    if (!src) return;
    const w = nextPhaseOf(src, todayIso());
    if (!w) {
      nextCycle(id, quiet);
      return;
    }
    openPhase(src, w);
    if (!quiet) flash(`Ora lavori su ${phaseInText(phaseOf(src, w))}: il PDF paziente è di questa scheda`);
  };
  // dentro il programma aperto
  const passNext = () => {
    const w = nextPhaseOf(plan, todayIso());
    if (!w) return;
    dispatch({ type: 'cv', patch: { weeks: w } });
    go('weeks', w);
    flash(`Ora lavori su ${phaseInText(phaseOf(plan, w))}: il PDF paziente è di questa scheda`);
  };
  const dupPlan = () => {
    const p = clone(plan);
    p.id = uid('plan');
    delete p.log;
    delete p.sent;
    persistPlan(plan);
    openPlan(p);
    persistPlan(p, true);
    flash('Programma duplicato');
  };
  const deletePlan = (id) => {
    const gone = plansRef.current.find((x) => x.id === id);
    if (gone) addToTrash('train', gone);
    const next = plansRef.current.filter((x) => x.id !== id);
    plansRef.current = next;
    setPlans(next);
    store.set('plans', next);
  };
  const goHome = () => {
    persistNow();
    leaveProto();
    hdispatch({ type: 'close' });
  };

  // ----- protocolli: modifica, esporta, importa -----
  const startProtoEdit = (p, vid) => {
    persistNow();
    const v = p.variants.find((x) => x.id === vid) || p.variants[0];
    const pl = newPlanFromProtocol(
      p,
      v.id,
      { surname: '', name: '', date: todayIso() },
      { ...COVER, pro: studioPro() || COVER.pro },
    );
    pl.protocolName = p.name;
    pl.protoEdit = true;
    protoBase.current = pl;
    setProtoEdit({ id: p.id, variantId: v.id, name: p.name });
    openPlan(pl);
    flash(`Stai modificando «${p.name}»`);
  };
  const saveProtoEdit = () => {
    const pe = protoRef.current;
    const cur = planRef.current;
    if (!pe || !cur) return;
    if (!protocolsRef.current.some((x) => x.id === pe.id)) {
      flash('Questo protocollo non esiste più nella libreria');
      return;
    }
    const { protoEdit: _a, ...clean } = cur;
    setProtocols(protocolsRef.current.map((x) => (x.id === pe.id ? applyPlanToProtocol(x, pe.variantId, clean) : x)));
    protoBase.current = cur;
    setSavedAt(new Date());
    flash('Protocollo salvato');
  };
  const closeProtoEdit = () => {
    const done = () => {
      leaveProto();
      hdispatch({ type: 'close' });
    };
    if (protoDirty)
      confirm({
        title: 'Chiudere senza salvare?',
        body: 'Le modifiche a questo protocollo non sono state salvate: chiudendo andranno perse.',
        yes: 'Chiudi senza salvare',
        onYes: done,
      });
    else done();
  };
  const exportProtocols = async () => {
    const r = await saveFile(
      `protocolli_allenamento_${todayIso()}.json`,
      JSON.stringify({ app: 'schede-allenamento', kind: 'protocols', v: 1, protocols: protocolsRef.current }, null, 1),
    );
    flash(r.ok ? 'Protocolli esportati' : failMsg(r));
  };
  const importProtocols = (file) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const { merged, count } = mergeProtocolsFile(String(r.result), protocolsRef.current);
        setProtocols(merged);
        flash(`Importati ${count} protocolli`);
      } catch (e) {
        flash('File non valido: serve un file di protocolli esportato da questo programma');
      }
    };
    r.readAsText(file);
  };

  const importFile = (file) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        const kind = fileKind(j);
        if (kind === 'plans') {
          importFolders(file);
          return;
        }
        if (kind === 'protocols') {
          importProtocols(file);
          return;
        }
        const p = planFromFile(j, EMBED && ctxPatient ? ctxPatient : null, COVER);
        leaveProto();
        openPlan(p);
        flash('Programma importato');
      } catch (e) {
        flash('File non valido: serve un .json esportato da questo programma');
      }
    };
    r.readAsText(file);
  };

  // ----- libreria esercizi personale -----
  const addExercise = (ex) => setCustom(addEx(custom, ex));
  const updateExercise = (ex) => setCustom(saveEx(LIBRARY, custom, ex));

  // ----- esportazioni -----
  const exportJson = async () => {
    const data = JSON.stringify(plan, null, 2);
    const r = await saveFile(planFileName(plan) + '.json', data);
    if (r.ok) flash('Programma esportato (.json)');
    else if (r.reason === 'declined') flash('Esportazione annullata');
    else
      setFallback({
        title: 'Copia il programma (.json)',
        text: data,
        hint: 'Incolla il testo in un file con estensione .json: potrai reimportarlo dalla pagina di scelta del protocollo.',
      });
  };
  const failMsg = (r) =>
    r.reason === 'declined'
      ? 'Salvataggio annullato'
      : r.reason === 'rate_limited'
        ? "C'è già una richiesta di salvataggio aperta: attendi un momento e riprova"
        : 'Il salvataggio di file non è disponibile in questa vista: apri la pagina da claude.ai';
  // `week` = una scheda sola ('1', '2'… o 'D') o 'all'; senza, vale la scelta della Consegna («Cosa consegni»)
  const exportPdf = async (week) => {
    const w = typeof week === 'string' ? week : plan.clientView.weeks || 'all';
    const p = w === plan.clientView.weeks ? plan : { ...plan, clientView: { ...plan.clientView, weeks: w } };
    setBusy(true);
    try {
      const blob = await makePlanPdfBlob({ plan: p, allWeeks });
      const r = await saveFile(planFileName(plan, w) + '.pdf', blob);
      flash(
        r.ok
          ? w === 'all'
            ? 'PDF per il paziente pronto'
            : `PDF pronto: ${phaseOf(plan, w).label} (segnata come inviata)`
          : failMsg(r),
      );
      // una scheda sola consegnata al paziente: resta scritto nel programma, così si sa da dove ripartire
      if (r.ok && w !== 'all' && !protoEdit) dispatch({ type: 'phase.sent', w, date: todayIso() });
    } catch (e) {
      flash('Operazione non riuscita: ' + ((e && e.message) || 'errore'));
    }
    setBusy(false);
  };
  const exportFolders = async () => {
    const r = await saveFile(
      `schede_${todayIso()}.json`,
      JSON.stringify({ app: 'schede-allenamento', kind: 'plans', v: 1, plans: plansRef.current }, null, 1),
    );
    if (r.ok) {
      setPlansSig(sigOf(plansRef.current));
      flash('Cartelle dei pazienti esportate');
    } else flash(failMsg(r));
  };
  const importFolders = (file) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const { merged, added } = mergeFoldersFile(String(r.result), plansRef.current);
        plansRef.current = merged;
        setPlans(merged);
        store.set('plans', merged);
        setPlansSig(sigOf(merged));
        flash(`Importati ${added} programmi`);
      } catch (e) {
        flash('File non valido: serve un file di programmi di allenamento esportato da qui');
      }
    };
    r.readAsText(file);
  };
  const saveHtml = async () => {
    const html = clientDocHtml(plan, allWeeks);
    const r = await saveFile(planFileName(plan, plan.clientView.weeks) + '.html', html);
    if (r.ok) flash('Pagina scaricata: aprila e usa Stampa → Salva come PDF');
    else if (r.reason === 'declined') flash('Download annullato');
    else
      setFallback({
        title: 'Copia la pagina (HTML)',
        text: html,
        hint: 'Incolla il codice in un file .html e aprilo nel browser: poi Stampa → Salva come PDF.',
      });
  };
  const copyClient = async (wk) => {
    const text = clientText(plan, allWeeks, wk);
    if (await copyText(text)) {
      flash('Testo copiato: incollalo in WhatsApp');
      if (wk && wk !== 'all' && !protoEdit) dispatch({ type: 'phase.sent', w: wk, date: todayIso() });
    } else setFallback({ title: 'Copia il testo per WhatsApp', text, hint: 'Seleziona tutto e copia.' });
  };
  const submitSaveProto = () => {
    const nm = (saveProto || '').trim();
    if (!nm) return;
    const { protoEdit: _a, ...clean } = plan;
    const pr = planToProtocol(clean, nm);
    setProtocols([...protocolsRef.current, pr]);
    setSaveProto(null);
    flash('Protocollo salvato nella libreria');
  };

  // se il programma unico cambia i dati (rinomina o elimina un paziente, ripristina una copia di sicurezza) il programma li segue
  useStorageSync({ plansRef, setPlans, protocolsRef, setProtocolsState, setCustomState });

  // guida della schermata che si sta vedendo
  const tourKeyNow = () => tourKeyOf({ showEx, plan, view, ctxPatient });
  const [tour, setTour] = useTour({ plan, view, vis, ctxPatient, showEx });

  // comandi usati dal programma unico che contiene il programma (solo in modalità incorporata)
  const apiRef = useRef(null);
  apiRef.current = makeEmbedApi({
    plansRef,
    planRef,
    persistNow,
    settlePlan,
    nextCycle: continuePlan,
    leaveProto,
    hdispatch,
    openPlan,
    setCtxPatient,
    setShowEx,
    setVis,
    setTour,
    tourKeyNow,
    state: { plan, protoEdit, ctxPatient, view, showEx },
  });
  useEffect(() => {
    if (!EMBED) return undefined;
    window.__studioApp = { app: 'train', call: (n, ...a) => apiRef.current[n](...a) };
    const h = host();
    if (h && h.ready) h.ready('train');
    return () => {
      delete window.__studioApp;
    };
  }, []);

  // aprendo una scheda (o cambiando passo) si riparte dall'alto, non dalla posizione della pagina precedente
  useEffect(() => {
    try {
      window.scrollTo(0, 0);
    } catch (e) {
      /* ignora */
    }
  }, [plan ? plan.id : null, view, !!protoEdit]);
  // altezza delle barre in alto (barra e passi): serve a ciò che resta attaccato sotto di loro (schede, colonna a destra)
  const barsRef = useRef(null);
  useLayoutEffect(() => {
    const el = barsRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const put = () =>
      document.documentElement.style.setProperty('--bars-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!plan]);

  return (
    <ConsCtx.Provider value={consV}>
      <LiftsCtx.Provider value={liftsV}>
        <div className="app">
          {!plan ? (
            <Home
              protocols={protocols}
              setProtocols={setProtocols}
              defaultProtocols={DEFAULT_PROTOCOLS}
              libList={exercises}
              plans={plans}
              onCreate={createPlan}
              onOpen={openSaved}
              onNextCycle={continuePlan}
              onCopyCycle={nextCycle}
              onDeletePlan={deletePlan}
              onImportFile={importFile}
              confirm={confirm}
              onGuide={() => setTour(tourKeyNow())}
              onExercises={() => setShowEx(true)}
              plansDirty={sigOf(plans) !== plansSig}
              onExportFolders={exportFolders}
              onImportFolders={importFolders}
              onEditProtocol={startProtoEdit}
              onExportProtocols={exportProtocols}
              onImportProtocols={importProtocols}
              embed={EMBED ? { patient: ctxPatient } : null}
            />
          ) : (
            <>
              <div className="bars" ref={barsRef}>
                <TopBar
                  plan={plan}
                  protoEdit={protoEdit}
                  protoDirty={protoDirty}
                  isDraft={isDraft}
                  savedAt={savedAt}
                  busy={busy}
                  canBack={navN > 0}
                  onBack={goBack}
                  canUndo={!!hs.past.length}
                  canRedo={!!hs.future.length}
                  goHome={goHome}
                  closeProtoEdit={closeProtoEdit}
                  saveProtoEdit={saveProtoEdit}
                  onSettle={settlePlan}
                  onExercises={() => setShowEx(true)}
                  onGuide={() => setTour(tourKeyNow())}
                  onUndo={() => hdispatch({ type: 'undo' })}
                  onRedo={() => hdispatch({ type: 'redo' })}
                  exportPdf={exportPdf}
                  exportJson={exportJson}
                  dupPlan={dupPlan}
                  newFromThis={() => nextCycle(plan.id)}
                  passNext={passNext}
                  onSaveAsProtocol={() => setSaveProto(`${plan.protocolName} – personalizzato`)}
                />
                <StepBar
                  plan={plan}
                  view={view === 'patient' && protoEdit ? 'pro' : view}
                  onStep={(v) => go(v, v === 'weeks' && view === 'weeks' ? 'MAP' : undefined)}
                  protoEdit={!!protoEdit}
                />
              </div>

              {protoEdit && (
                <div className="proto-banner" role="status" data-proto-banner>
                  <b>Stai modificando un tuo protocollo</b>
                  <span>
                    «{protoEdit.name}». Le modifiche valgono solo se le salvi con «Salva protocollo»: i programmi già
                    creati non cambiano.
                  </span>
                </div>
              )}

              {view === 'patient' && !protoEdit ? (
                <ClientView
                  plan={plan}
                  allWeeks={allWeeks}
                  dispatch={dispatch}
                  onPdf={exportPdf}
                  busy={busy}
                  onSaveHtml={saveHtml}
                  onCopyText={copyClient}
                  week={curWeek === 'MAP' ? '1' : curWeek}
                  goTo={go}
                />
              ) : (
                <div className={view === 'weeks' && curWeek === 'MAP' ? 'layout wide' : 'layout'}>
                  <GridProvider dispatch={dispatch} onInfo={flash}>
                    {view === 'program' && (
                      <ProgramPage
                        plan={plan}
                        dispatch={dispatch}
                        confirm={confirm}
                        protoEdit={!!protoEdit}
                        progSig={progSig}
                        goTo={go}
                        passNext={passNext}
                      />
                    )}
                    {view === 'weeks' && (
                      <ProgressPage
                        plan={plan}
                        lib={lib}
                        dispatch={dispatch}
                        week={curWeek}
                        setWeek={(w) => go(undefined, w)}
                        allWeeks={allWeeks}
                        openPicker={setPicker}
                        confirm={confirm}
                        hi={hi}
                        setHi={setHi}
                        protoEdit={!!protoEdit}
                        toProgram={toProgram}
                        passNext={passNext}
                        goTo={go}
                        openProfiles={() => setProfilesOpen(true)}
                      />
                    )}
                    {(view === 'pro' || (view === 'patient' && protoEdit)) && (
                      <SessionsPage
                        plan={plan}
                        lib={lib}
                        dispatch={dispatch}
                        baseWeek={baseWeek}
                        openPicker={setPicker}
                        confirm={confirm}
                        hi={hi}
                        setHi={setHi}
                        protoEdit={!!protoEdit}
                        goTo={go}
                      />
                    )}
                  </GridProvider>
                  {!(view === 'weeks' && curWeek === 'MAP') && (
                    <SidePanel
                      plan={plan}
                      lib={lib}
                      allWeeks={allWeeks}
                      baseWeek={baseWeek}
                      week={curWeek}
                      hi={hi}
                      setHi={setHi}
                      dispatch={dispatch}
                      protoEdit={protoEdit}
                      view={view === 'patient' ? 'pro' : view}
                    />
                  )}
                </div>
              )}
            </>
          )}

          {picker && plan && (
            <Picker
              spec={picker}
              exercises={exercises}
              profiles={plan.profiles}
              onClose={() => setPicker(null)}
              onAdd={addExercise}
              onUpdate={updateExercise}
            />
          )}
          {showEx && (
            <ExerciseManager
              base={LIBRARY}
              custom={custom}
              setCustom={setCustom}
              exportedSig={exSig}
              setExportedSig={setExSig}
              plans={plans}
              profiles={plan ? plan.profiles : PROFILES}
              onClose={() => {
                setShowEx(false);
                const h = host();
                if (h && h.event) h.event('train', 'exercises-closed');
              }}
              flash={flash}
              onGuide={() => setTour('exercises')}
            />
          )}
          {profilesOpen && plan && (
            <ProfilesModal plan={plan} dispatch={dispatch} onClose={() => setProfilesOpen(false)} />
          )}
          {saveProto !== null && (
            <SaveProtocolDialog
              name={saveProto}
              setName={setSaveProto}
              onClose={() => setSaveProto(null)}
              onSubmit={submitSaveProto}
            />
          )}
          {confirmDlg && <ConfirmDialog dlg={confirmDlg} onClose={() => setConfirmDlg(null)} />}
          {fallback && <CopyTextDialog dlg={fallback} onClose={() => setFallback(null)} flash={flash} />}
          {tour && <Tour key={tour} name={tour} onClose={() => setTour(null)} />}
          <Toast msg={toast} />
        </div>
      </LiftsCtx.Provider>
    </ConsCtx.Provider>
  );
}

export default function Root() {
  return (
    <Boundary>
      <App />
    </Boundary>
  );
}
