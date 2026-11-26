import React, { useState, useReducer, useMemo, useEffect, useRef } from 'react';
import { Icon, Menu, MenuItem, MenuSep, Modal, Seg, Toast } from './ui.jsx';
import Editor from './Editor.jsx';
import { SidePanel, ProfilesModal } from './Sidebar.jsx';
import Picker from './Picker.jsx';
import ClientView, { clientDocHtml, clientText } from './Client.jsx';
import Home from './Home.jsx';
import Tour, { tourSeen } from './Tour.jsx';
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
  reduce, resolveWeek, weekList, libMap, newPlanFromProtocol, planToProtocol, applyPlanToProtocol, planFileName, clone, uid, targetsForLevel,
  DEFAULT_PARAMS, scrubProtocols, withoutOverrides,
} from './engine.js';

const DEFAULT_CV = { principi: true, riscaldamento: true, progressione: true, legenda: true, showRest: true, showRir: true, showNotes: true, weeks: 'all', showDuration: false, showImages: true };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// storico annulla/ripeti
function histReducer(h, a) {
  switch (a.type) {
    case 'do': {
      const next = reduce(h.present, a.action);
      if (same(next, h.present)) return h;
      if (a.action.type.startsWith('log.')) {
        // i carichi registrati non fanno parte di annulla/ripeti: Ctrl+Z annulla le modifiche alla scheda, mai i dati già scritti
        const L = next.log;
        const withLog = (x) => { const c = { ...x }; if (L) c.log = L; else delete c.log; return c; };
        return { past: h.past.map(withLog), present: next, future: h.future.map(withLog) };
      }
      return { past: [...h.past.slice(-99), h.present], present: next, future: [] };
    }
    case 'undo': return h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h;
    case 'redo': return h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h;
    case 'load': return { past: [], present: a.plan, future: [] };
    case 'close': return { past: [], present: null, future: [] };
    default: return h;
  }
}

class Boundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="boundary">
        <h2>Qualcosa è andato storto</h2>
        <p>{String(this.state.err && this.state.err.message)}</p>
        <button type="button" className="btn primary" onClick={() => this.setState({ err: null })}>Riprova</button>
      </div>
    );
  }
}

function App() {
  const [protocols, setProtocolsState] = useState(() => {
    const saved = store.get('protocols', null);
    if (!saved) return clone(DEFAULT_PROTOCOLS);
    const clean = scrubProtocols(saved); // protocolli salvati in passato con il nome del cliente nella descrizione
    if (clean !== saved) store.set('protocols', clean);
    return clean;
  });
  const protocolsRef = useRef(protocols); protocolsRef.current = protocols;
  const setProtocols = (p) => { protocolsRef.current = p; setProtocolsState(p); store.set('protocols', p); };
  const [custom, setCustomState] = useState(() => normCustom(store.get('exercises', null)));
  const setCustom = (c) => { setCustomState(c); store.set('exercises', c); };
  const exercises = useMemo(() => visibleExercises(LIBRARY, custom), [custom]); // quelli che si vedono nella libreria e nel selettore
  const lib = useMemo(() => libMap(allExercises(LIBRARY, custom)), [custom]); // tutti, anche i nascosti: servono alle schede già fatte
  const [exSig, setExSigState] = useState(() => store.get('exercises.exported', null) || sigOf(LIBRARY));
  const setExSig = (g) => { setExSigState(g); store.set('exercises.exported', g); };
  const [plansSig, setPlansSigState] = useState(() => store.get('plans.exported', null) || sigOf([]));
  const setPlansSig = (g) => { setPlansSigState(g); store.set('plans.exported', g); };
  const [showEx, setShowEx] = useState(false);
  const [ctxPatient, setCtxPatient] = useState(null); // paziente scelto dal programma unico (solo in modalità incorporata); senza paziente si mostra la libreria dei protocolli
  const [vis, setVis] = useState(!EMBED); // dentro il programma unico il programma resta caricato anche quando non si vede: le guide partono solo se visibile
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState(() => store.get('plans', []));
  const plansRef = useRef(plans);
  const [hs, hdispatch] = useReducer(histReducer, { past: [], present: null, future: [] });
  const plan = hs.present;
  const planRef = useRef(null); planRef.current = plan;
  const pname = plan && !plan.protoEdit ? `${plan.client.surname} ${plan.client.name}`.trim() : null;
  const liftsV = useLiftsValue(plan, plans, todayIso()); // registro carichi: storico del paziente su tutti i suoi piani
  const consV = useConsValue(usePatientCons(pname), pname); // anamnesi del paziente: segnala gli esercizi non adatti (solo dentro il programma unico)

  // modifica di un protocollo (senza paziente): la scheda aperta non finisce nelle cartelle, le modifiche valgono solo se le salvi
  const [protoEdit, setProtoEditState] = useState(null); // { id, variantId, name }
  const protoRef = useRef(null);
  const protoBase = useRef(null); // la scheda com'era all'apertura o all'ultimo salvataggio: serve a sapere se ci sono modifiche da salvare
  const setProtoEdit = (v) => { protoRef.current = v; setProtoEditState(v); };
  const protoDirty = !!(protoEdit && plan && protoBase.current && !same(plan, protoBase.current));

  const [view, setView] = useState('pro'); // 'pro' = Professionista, 'patient' = Paziente, 'weeks' = Settimane
  const [week, setWeek] = useState('MAP');
  const [hi, setHi] = useState(null);
  const [picker, setPicker] = useState(null);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [saveProto, setSaveProto] = useState(null);
  const [fallback, setFallback] = useState(null);
  const [toast, setToast] = useState('');
  const [savedAt, setSavedAt] = useState(null);
  const tRef = useRef(0);
  const flash = (m) => { setToast(m); clearTimeout(tRef.current); tRef.current = setTimeout(() => setToast(''), 2800); };
  const confirm = (c) => setConfirmDlg(c);
  const dispatch = (action) => hdispatch({ type: 'do', action });

  // ----- salvataggio automatico (non per i protocolli: quelli si salvano con «Salva protocollo») -----
  // «in sospeso»: una scheda nuova resta in lavorazione finché non la salvi con «Salva scheda»; fa fede quanto è già in archivio
  const persistPlan = (p0, forceDraft) => {
    const prev = plansRef.current; const i = prev.findIndex((x) => x.id === p0.id);
    const p = { ...p0 }; delete p.draft;
    if (forceDraft || (i >= 0 && prev[i].draft)) p.draft = true;
    const next = i >= 0 ? prev.map((x, j) => (j === i ? p : x)) : [p, ...prev];
    plansRef.current = next; setPlans(next); store.set('plans', next);
  };
  const isDraft = !!(plan && !protoEdit && plans.some((x) => x.id === plan.id && x.draft));
  const settlePlan = () => {
    if (!plan) return;
    const p = { ...plan }; delete p.draft;
    const next = plansRef.current.some((x) => x.id === p.id) ? plansRef.current.map((x) => (x.id === p.id ? p : x)) : [p, ...plansRef.current];
    plansRef.current = next; setPlans(next); store.set('plans', next); setSavedAt(new Date()); flash('Scheda salvata');
  };
  const persistNow = () => { if (planRef.current && !protoRef.current) persistPlan(planRef.current); };
  useEffect(() => {
    if (!plan || protoEdit) return undefined;
    const t = setTimeout(() => { persistPlan(plan); setSavedAt(new Date()); }, 450);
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
      const t = e.target; const tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = String(e.key).toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); hdispatch({ type: 'undo' }); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); hdispatch({ type: 'redo' }); }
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
  const openPlan = (p) => { hdispatch({ type: 'load', plan: p }); setWeek('MAP'); setView('pro'); setHi(null); setSavedAt(null); };
  const leaveProto = () => { protoBase.current = null; setProtoEdit(null); };
  const createPlan = ({ protocol, variantId, who, setup, auto, flagsOf }) => {
    leaveProto();
    if (auto) { // scheda automatica dai parametri
      const base = DEFAULT_PROTOCOLS.find((x) => x.id === 'ul-4') || DEFAULT_PROTOCOLS[0];
      const p = planFromAuto({ base, auto, who, text: { ...COVER, pro: studioPro() || COVER.pro }, libList: exercises, flagsOf: flagsOf || undefined });
      openPlan(p); persistPlan(p, true);
      if (p.autoNotes && p.autoNotes.length) flash(p.autoNotes[0]);
      return;
    }
    const p = newPlanFromProtocol(protocol, variantId, who, { ...COVER, pro: studioPro() || COVER.pro });
    // una scheda «in sospeso» dello stesso protocollo e paziente non si duplica: si riapre (le copie nascono solo da «Riparti»)
    const sameWho = (c) => (c.surname || '').trim().toLowerCase() === (who.surname || '').trim().toLowerCase() && (c.name || '').trim().toLowerCase() === (who.name || '').trim().toLowerCase();
    const pend = plansRef.current.find((x) => x.draft && !x.copyOfLast && x.protocolId === p.protocolId && x.variant === p.variant && sameWho(x.client || {}));
    if (pend && (who.surname || who.name)) { openPlan(clone(pend)); flash('Hai già una scheda in sospeso di questo tipo: l\'ho riaperta'); return; }
    if (setup.level) { p.params.level = setup.level; p.params.targets = targetsForLevel(setup.level); }
    if (setup.weeks) p.params.weeks = Number(setup.weeks);
    if (setup.deload) p.params.deload = setup.deload === 'si';
    if (setup.scale) p.params.scale = setup.scale;
    openPlan(p); persistPlan(p, true);
  };
  const openSaved = (id) => { const p = plansRef.current.find((x) => x.id === id); if (p) { leaveProto(); openPlan(clone(p)); } };
  const nextCycle = (id) => {
    const src = plansRef.current.find((x) => x.id === id); if (!src) return;
    leaveProto();
    const p = clone(src); p.id = uid('plan'); p.date = todayIso(); p.copyOfLast = true; delete p.log; // il registro dei carichi resta nel piano di origine
    openPlan(p); persistPlan(p, true); flash('Nuova scheda creata dall\'ultima salvata');
  };
  const dupPlan = () => { const p = clone(plan); p.id = uid('plan'); delete p.log; persistPlan(plan); openPlan(p); persistPlan(p, true); flash('Scheda duplicata'); };
  const deletePlan = (id) => { const next = plansRef.current.filter((x) => x.id !== id); plansRef.current = next; setPlans(next); store.set('plans', next); };
  const goHome = () => { persistNow(); leaveProto(); hdispatch({ type: 'close' }); };

  // ----- protocolli: modifica, esporta, importa -----
  const startProtoEdit = (p, vid) => {
    persistNow();
    const v = p.variants.find((x) => x.id === vid) || p.variants[0];
    const pl = newPlanFromProtocol(p, v.id, { surname: '', name: '', date: todayIso() }, { ...COVER, pro: studioPro() || COVER.pro });
    pl.protocolName = p.name; pl.protoEdit = true;
    protoBase.current = pl;
    setProtoEdit({ id: p.id, variantId: v.id, name: p.name });
    openPlan(pl);
    flash(`Stai modificando «${p.name}»`);
  };
  const saveProtoEdit = () => {
    const pe = protoRef.current; const cur = planRef.current;
    if (!pe || !cur) return;
    if (!protocolsRef.current.some((x) => x.id === pe.id)) { flash('Questo protocollo non esiste più nella libreria'); return; }
    const { protoEdit: _a, ...clean } = cur;
    setProtocols(protocolsRef.current.map((x) => (x.id === pe.id ? applyPlanToProtocol(x, pe.variantId, clean) : x)));
    protoBase.current = cur;
    setSavedAt(new Date());
    flash('Protocollo salvato');
  };
  const closeProtoEdit = () => {
    const done = () => { leaveProto(); hdispatch({ type: 'close' }); };
    if (protoDirty) confirm({ title: 'Chiudere senza salvare?', body: 'Le modifiche a questo protocollo non sono state salvate: chiudendo andranno perse.', yes: 'Chiudi senza salvare', onYes: done });
    else done();
  };
  const exportProtocols = async () => {
    const r = await saveFile(`protocolli_allenamento_${todayIso()}.json`, JSON.stringify({ app: 'schede-allenamento', kind: 'protocols', v: 1, protocols: protocolsRef.current }, null, 1));
    flash(r.ok ? 'Protocolli esportati' : failMsg(r));
  };
  const importProtocols = (file) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        const arr = Array.isArray(j) ? j : j.protocols;
        const okP = (x) => x && x.id && x.name && Array.isArray(x.variants) && x.variants.length && x.params && Array.isArray(x.profiles);
        if (!Array.isArray(arr) || !arr.length || !arr.every(okP)) throw new Error('formato');
        const inc = scrubProtocols(arr);
        const cur = protocolsRef.current;
        const merged = [...cur.map((x) => inc.find((y) => y.id === x.id) || x), ...inc.filter((y) => !cur.some((x) => x.id === y.id))];
        setProtocols(merged);
        flash(`Importati ${inc.length} protocolli`);
      } catch (e) { flash('File non valido: serve un file di protocolli esportato da questo programma'); }
    };
    r.readAsText(file);
  };

  const importFile = (file) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const p = JSON.parse(String(r.result));
        if (p && p.kind === 'plans') { importFolders(file); return; }
        if (p && p.kind === 'protocols') { importProtocols(file); return; }
        if (!p || !Array.isArray(p.sessions) || !p.params || !Array.isArray(p.profiles)) throw new Error('formato');
        p.id = uid('plan'); p.client = EMBED && ctxPatient ? { surname: ctxPatient.surname, name: ctxPatient.name } : (p.client || { surname: '', name: '' }); p.date = p.date || todayIso();
        p.params = { ...clone(DEFAULT_PARAMS), ...p.params }; p.text = p.text || clone(COVER); p.weekNotes = p.weekNotes || {};
        p.clientView = { ...DEFAULT_CV, ...(p.clientView || {}) }; p.protocolName = p.protocolName || 'Importata'; p.variant = p.variant || 'Base';
        delete p.protoEdit; leaveProto();
        openPlan(p); flash('Scheda importata');
      } catch (e) { flash('File non valido: serve un .json esportato da questo programma'); }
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
    if (r.ok) flash('Scheda esportata (.json)');
    else if (r.reason === 'declined') flash('Esportazione annullata');
    else setFallback({ title: 'Copia la scheda (.json)', text: data, hint: 'Incolla il testo in un file con estensione .json: potrai reimportarlo dalla pagina di scelta del protocollo.' });
  };
  const failMsg = (r) => (r.reason === 'declined' ? 'Salvataggio annullato' : r.reason === 'rate_limited' ? 'C\'è già una richiesta di salvataggio aperta: attendi un momento e riprova' : 'Il salvataggio di file non è disponibile in questa vista: apri la pagina da claude.ai');
  const exportPdf = async () => {
    setBusy(true);
    try {
      const blob = await makePlanPdfBlob({ plan, allWeeks });
      const r = await saveFile(planFileName(plan) + '.pdf', blob);
      flash(r.ok ? 'PDF per il paziente pronto' : failMsg(r));
    } catch (e) { flash('Operazione non riuscita: ' + ((e && e.message) || 'errore')); }
    setBusy(false);
  };
  const exportFolders = async () => {
    const r = await saveFile(`schede_${todayIso()}.json`, JSON.stringify({ app: 'schede-allenamento', kind: 'plans', v: 1, plans: plansRef.current }, null, 1));
    if (r.ok) { setPlansSig(sigOf(plansRef.current)); flash('Cartelle dei pazienti esportate'); } else flash(failMsg(r));
  };
  const importFolders = (file) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        const arr = Array.isArray(j) ? j : j.plans;
        if (!Array.isArray(arr) || !arr.length || !arr.every((p) => p && p.id && Array.isArray(p.sessions) && p.params && p.client)) throw new Error('formato');
        const have = new Set(plansRef.current.map((x) => x.id));
        const merged = [...plansRef.current, ...arr.filter((p) => !have.has(p.id)).map((p) => ({ ...p, params: { ...clone(DEFAULT_PARAMS), ...p.params }, clientView: { ...DEFAULT_CV, ...(p.clientView || {}) } }))];
        plansRef.current = merged; setPlans(merged); store.set('plans', merged); setPlansSig(sigOf(merged));
        flash(`Importate ${merged.length - have.size} schede`);
      } catch (e) { flash('File non valido: serve un file di schede esportato da questo programma'); }
    };
    r.readAsText(file);
  };
  const saveHtml = async () => {
    const html = clientDocHtml(plan, allWeeks);
    const r = await saveFile(planFileName(plan) + '.html', html);
    if (r.ok) flash('Scheda scaricata: aprila e usa Stampa → Salva come PDF');
    else if (r.reason === 'declined') flash('Download annullato');
    else setFallback({ title: 'Copia la scheda (HTML)', text: html, hint: 'Incolla il codice in un file .html e aprilo nel browser: poi Stampa → Salva come PDF.' });
  };
  const copyClient = async (wk) => {
    const text = clientText(plan, allWeeks, wk);
    if (await copyText(text)) flash('Testo copiato: incollalo in WhatsApp');
    else setFallback({ title: 'Copia il testo per WhatsApp', text, hint: 'Seleziona tutto e copia.' });
  };
  const submitSaveProto = () => {
    const nm = (saveProto || '').trim(); if (!nm) return;
    const { protoEdit: _a, ...clean } = plan;
    const pr = planToProtocol(clean, nm);
    setProtocols([...protocolsRef.current, pr]); setSaveProto(null); flash('Protocollo salvato nella libreria');
  };

  // se il programma unico cambia i dati (rinomina o elimina un paziente, ripristina una copia di sicurezza) il programma li segue
  // e non li ricopre con uno stato vecchio al prossimo salvataggio
  useEffect(() => {
    const on = (e) => {
      if (e.storageArea !== window.localStorage || !e.key || e.key.indexOf('schede.v1.') !== 0) return;
      let v;
      try { v = e.newValue ? JSON.parse(e.newValue) : null; } catch (err) { return; }
      const k = e.key.slice('schede.v1.'.length);
      if (k === 'plans') {
        const next = Array.isArray(v) ? v : [];
        if (sigOf(next) !== sigOf(plansRef.current)) { plansRef.current = next; setPlans(next); }
      } else if (k === 'protocols') { const nv = v || clone(DEFAULT_PROTOCOLS); protocolsRef.current = nv; setProtocolsState(nv); }
      else if (k === 'exercises') setCustomState(normCustom(v));
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);

  // guida della schermata che si sta vedendo
  const tourKeyNow = () => (showEx ? 'exercises' : plan ? (view === 'patient' ? 'client' : view === 'weeks' ? 'weeks' : 'editor') : (EMBED ? (ctxPatient ? 'homeE' : 'libE') : 'home'));

  // comandi usati dal programma unico che contiene il programma (solo in modalità incorporata)
  const apiRef = useRef(null);
  const nk = (c) => `${(c && c.surname) || ''} ${(c && c.name) || ''}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  apiRef.current = {
    flush: () => persistNow(),
    // schermata di scelta del protocollo per un paziente; senza paziente, la libreria dei protocolli
    chooser: (patient) => {
      persistNow(); leaveProto();
      hdispatch({ type: 'close' });
      setCtxPatient(patient && (patient.surname || patient.name) ? { surname: patient.surname || '', name: patient.name || '' } : null);
      setShowEx(false);
    },
    open: (id) => {
      const p = plansRef.current.find((x) => x.id === id);
      if (!p) return false;
      if (planRef.current && planRef.current.id !== id) persistNow();
      leaveProto();
      setCtxPatient({ surname: p.client.surname, name: p.client.name });
      setShowEx(false);
      openPlan(clone(p));
      return true;
    },
    next: (who) => {
      const list = plansRef.current.filter((x) => nk(x.client) === nk(who)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      if (!list.length) return false;
      persistNow(); leaveProto();
      setCtxPatient({ surname: list[0].client.surname, name: list[0].client.name });
      setShowEx(false);
      const p = clone(list[0]); p.id = uid('plan'); p.date = todayIso(); delete p.log;
      openPlan(p); persistPlan(p, true);
      return true;
    },
    exercises: () => setShowEx(true),
    visible: (v) => { setVis(!!v); if (!v) setTour(null); },
    guide: () => setTour(tourKeyNow()),
    where: () => ({ plan: plan && !protoEdit ? plan.id : null, client: plan && !protoEdit ? plan.client : ctxPatient, view, exercises: showEx }),
  };
  useEffect(() => {
    if (!EMBED) return undefined;
    window.__studioApp = { app: 'train', call: (n, ...a) => apiRef.current[n](...a) };
    const h = host();
    if (h && h.ready) h.ready('train');
    return () => { delete window.__studioApp; };
  }, []);

  // Guida alla prima apertura: pagina di scelta al primo avvio, poi una guida per ogni schermata vista per la prima volta.
  const [tour, setTour] = useState(null);
  useEffect(() => {
    const k = plan ? (view === 'patient' ? 'client' : view === 'weeks' ? 'weeks' : 'editor') : EMBED ? (ctxPatient ? 'homeE' : 'libE') : 'home';
    if (!vis || showEx || tourSeen(k)) return undefined;
    const t = setTimeout(() => setTour(k), 500);
    return () => clearTimeout(t);
  }, [!!plan, view, vis, !!ctxPatient, showEx]);

  useEffect(() => {
    if (!vis || !showEx || tourSeen('exercises')) return undefined;
    const t = setTimeout(() => setTour('exercises'), 450);
    return () => clearTimeout(t);
  }, [showEx, vis]);

  // aprendo una scheda (o cambiando vista) si riparte dall'alto, non dalla posizione della pagina precedente
  useEffect(() => { try { window.scrollTo(0, 0); } catch (e) { /* ignora */ } }, [plan ? plan.id : null, view, !!protoEdit]);

  const patientName = plan && !protoEdit ? `${plan.client.surname} ${plan.client.name}`.trim() : '';
  const views = protoEdit ? [{ v: 'pro', l: 'Professionista' }, { v: 'weeks', l: 'Settimane' }] : [{ v: 'pro', l: 'Professionista' }, { v: 'patient', l: 'Paziente' }, { v: 'weeks', l: 'Settimane' }];

  return (
    <ConsCtx.Provider value={consV}>
    <LiftsCtx.Provider value={liftsV}>
    <div className="app">
      {!plan ? (
        <Home protocols={protocols} setProtocols={setProtocols} defaultProtocols={DEFAULT_PROTOCOLS} libList={exercises} plans={plans}
          onCreate={createPlan} onOpen={openSaved} onNextCycle={nextCycle} onDeletePlan={deletePlan} onImportFile={importFile} confirm={confirm} onGuide={() => setTour(tourKeyNow())}
          onExercises={() => setShowEx(true)} plansDirty={sigOf(plans) !== plansSig} onExportFolders={exportFolders} onImportFolders={importFolders}
          onEditProtocol={startProtoEdit} onExportProtocols={exportProtocols} onImportProtocols={importProtocols}
          embed={EMBED ? { patient: ctxPatient } : null} />
      ) : (
        <>
          <header className="topbar">
            {!EMBED && <button type="button" className="btn ghost" onClick={protoEdit ? closeProtoEdit : goHome} data-home><Icon n="left" s={14} /> Home</button>}
            <span className="tb-proto" title={protoEdit ? protoEdit.name : planFileName(plan)} data-tour="e-proto">{protoEdit ? `Protocollo · ${protoEdit.name}` : `${plan.protocolName}${plan.variant && plan.variant !== 'Base' ? ` · ${plan.variant}` : ''}`}</span>
            <button type="button" className="btn ghost" onClick={() => setShowEx(true)} data-tour="e-exlib"><Icon n="book" s={14} /> Esercizi</button>
            <span className="sp" />
            {!EMBED && <button type="button" className="btn ghost" onClick={() => setTour(tourKeyNow())}><Icon n="info" s={14} /> Guida</button>}
            {isDraft && <span className="saved draft" data-draft title="La scheda resta in lavorazione nella cartella del paziente finché non la salvi">In sospeso{plan.copyOfLast ? " · nuova copia dall'ultimo" : ''}</span>}
            {isDraft && <button type="button" className="btn" onClick={settlePlan} data-settle title="Segna la scheda come salvata"><Icon n="save" s={14} /> Salva scheda</button>}
            <span className="saved" aria-live="polite" data-saved title={protoEdit ? 'Le modifiche a un protocollo valgono solo se le salvi' : 'Il salvataggio è automatico'}>
              {protoEdit
                ? (protoDirty ? 'Modifiche non salvate' : savedAt ? `Protocollo salvato · ${savedAt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : 'Nessuna modifica')
                : (isDraft ? 'Salvataggio automatico attivo' : savedAt ? `Salvato${patientName ? ` nella cartella di ${patientName.toUpperCase()}` : ''} · ${savedAt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : '')}
            </span>
            <span data-tour="e-undo" style={{ display: 'inline-flex', gap: 4 }}><button type="button" className="iconbtn" disabled={!hs.past.length} onClick={() => hdispatch({ type: 'undo' })} aria-label="Annulla" title="Annulla (Ctrl+Z)"><Icon n="undo" s={16} /></button>
            <button type="button" className="iconbtn" disabled={!hs.future.length} onClick={() => hdispatch({ type: 'redo' })} aria-label="Ripeti" title="Ripeti (Ctrl+Maiusc+Z)"><Icon n="redo" s={16} /></button></span>
            <span data-tour="e-view"><Seg label="Vista" value={view} onChange={setView} options={views} /></span>
            {protoEdit
              ? <>
                <button type="button" className="btn primary" onClick={saveProtoEdit} disabled={!protoDirty} data-save-proto title="Salva le modifiche nel protocollo"><Icon n="save" s={14} /> Salva protocollo</button>
                <button type="button" className="btn" onClick={closeProtoEdit} data-close-proto>Chiudi</button>
              </>
              : <>
                <button type="button" className="btn primary" disabled={busy} onClick={exportPdf} data-tour="e-pdf" data-topbar-pdf title="PDF per il paziente: senza appunti privati"><Icon n="download" s={14} /> {busy ? 'Creo il PDF…' : 'PDF paziente'}</button>
                <Menu trigger={<button type="button" className="iconbtn" aria-label="Altro" data-more><Icon n="more" s={18} /></button>}>
                  <MenuItem icon="save" onClick={() => setSaveProto(`${plan.protocolName} – personalizzato`)}>Salva come protocollo…</MenuItem>
                  <MenuItem icon="copy" onClick={dupPlan}>Duplica questa scheda</MenuItem>
                  <MenuSep />
                  <MenuItem icon="download" onClick={exportJson}>Esporta scheda (.json)</MenuItem>
                </Menu>
              </>}
          </header>

          {protoEdit && (
            <div className="proto-banner" role="status" data-proto-banner>
              <b>Stai modificando un tuo protocollo</b>
              <span>«{protoEdit.name}». Le modifiche valgono solo se le salvi con «Salva protocollo»: le schede già create non cambiano.</span>
            </div>
          )}

          {view === 'patient' && !protoEdit
            ? <ClientView plan={plan} allWeeks={allWeeks} dispatch={dispatch} onPdf={exportPdf} busy={busy} onSaveHtml={saveHtml} onCopyText={copyClient} week={curWeek === 'MAP' ? '1' : curWeek} />
            : (
              <div className="layout">
                <Editor plan={plan} lib={lib} dispatch={dispatch} mode={view === 'weeks' ? 'week' : 'base'} week={curWeek} setWeek={setWeek} allWeeks={allWeeks} baseWeek={baseWeek} openPicker={setPicker} confirm={confirm} hi={hi} setHi={setHi} protoEdit={!!protoEdit} />
                <SidePanel plan={plan} lib={lib} allWeeks={allWeeks} baseWeek={baseWeek} week={curWeek} hi={hi} setHi={setHi} dispatch={dispatch} openProfiles={() => setProfilesOpen(true)} confirm={confirm} protoEdit={protoEdit} mode={view === 'weeks' ? 'week' : 'base'} />
              </div>
            )}
        </>
      )}

      {picker && plan && <Picker spec={picker} exercises={exercises} profiles={plan.profiles} onClose={() => setPicker(null)} onAdd={addExercise} onUpdate={updateExercise} />}
      {showEx && <ExerciseManager base={LIBRARY} custom={custom} setCustom={setCustom} exportedSig={exSig} setExportedSig={setExSig} plans={plans} profiles={plan ? plan.profiles : PROFILES} onClose={() => { setShowEx(false); const h = host(); if (h && h.event) h.event('train', 'exercises-closed'); }} flash={flash} onGuide={() => setTour('exercises')} />}
      {profilesOpen && plan && <ProfilesModal plan={plan} dispatch={dispatch} onClose={() => setProfilesOpen(false)} />}
      {saveProto !== null && (
        <Modal title="Salva come protocollo" onClose={() => setSaveProto(null)}
          foot={<><button type="button" className="btn" onClick={() => setSaveProto(null)}>Annulla</button><button type="button" className="btn primary" disabled={!saveProto.trim()} onClick={submitSaveProto}>Salva</button></>}>
          <p className="hint">La scheda attuale (sedute, esercizi, serie, tipi di esercizio, parametri e testi) diventa un nuovo protocollo da riusare per altri pazienti. Il nome del paziente e i carichi registrati non vengono copiati; controlla solo che le note scritte a mano non contengano dati personali.</p>
          <label className="fld"><span>Nome del protocollo</span><input className="inp" autoFocus value={saveProto} onChange={(e) => setSaveProto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitSaveProto(); }} /></label>
        </Modal>
      )}
      {confirmDlg && (
        <Modal title={confirmDlg.title} onClose={() => setConfirmDlg(null)}
          foot={<><button type="button" className="btn" onClick={() => setConfirmDlg(null)}>Annulla</button><button type="button" className="btn primary" onClick={() => { const f = confirmDlg.onYes; setConfirmDlg(null); f(); }}>{confirmDlg.yes || 'Conferma'}</button></>}>
          <p>{confirmDlg.body}</p>
        </Modal>
      )}
      {fallback && (
        <Modal title={fallback.title} onClose={() => setFallback(null)} wide
          foot={<><button type="button" className="btn" onClick={() => setFallback(null)}>Chiudi</button><button type="button" className="btn primary" onClick={async () => { flash((await copyText(fallback.text)) ? 'Copiato negli appunti' : 'Copia non disponibile: seleziona il testo e usa Ctrl+C'); }}><Icon n="copy" s={14} /> Copia</button></>}>
          <p className="hint">{fallback.hint}</p>
          <textarea className="inp mono" readOnly rows={14} value={fallback.text} onFocus={(e) => e.target.select()} aria-label="Contenuto da copiare" />
        </Modal>
      )}
      {tour && <Tour key={tour} name={tour} onClose={() => setTour(null)} />}
      <Toast msg={toast} />
    </div>
    </LiftsCtx.Provider>
    </ConsCtx.Provider>
  );
}

export default function Root() { return <Boundary><App /></Boundary>; }
