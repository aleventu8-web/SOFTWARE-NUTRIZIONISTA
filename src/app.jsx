// Applicazione: compone lo stato (src/app/*), le schermate (src/ui/*) e le finestre di dialogo.
import { React, useState, useMemo, useEffect, useRef, createRoot } from './react-shim.js';
import { Ctx, Toast } from './ui/common.jsx';
import { NotesModal } from './ui/notes.jsx';
import { SaveReadyAlt, ManageReadyAlts, PickReadyAlt } from './ui/readyalts.jsx';
import { Home } from './ui/home.jsx';
import { ImportPdfDialog } from './ui/importpdf.jsx';
import { LibraryModal } from './ui/librarymodal.jsx';
import { FoodsManager } from './ui/foodsmanager.jsx';
import { NameModal, PracModal, IOModal } from './ui/dialogs.jsx';
import { TopBar } from './ui/topbar.jsx';
import { ProView } from './ui/proview.jsx';
import { PatientView } from './ui/patientview.jsx';
import { WeekView } from './ui/week/index.jsx';
import { makeDB, calcDoc, uid } from './engine.js';
import { docFromProtocol } from './doc.js';
import { ops } from './store.js';
import { changesOf } from './changes.js';
import { validReady, makeReady, blocksFromReady, altsBlockFromReady } from './readyalts.js';
import { sanitizeWdb, defaultWdb } from './week/db.js';
import { REG } from './registry.js';
import { todayIso } from './dates.js';
import { LS, sigOf, useStored, setSaveFailHandler } from './storage.js';
import { startOffline } from './offline.js';
import { Tour, tourSeen } from './ui/tour.jsx';
import { EMBED, host, useStudioPrac, usePatientCons, usePatientLabs } from './embed.js';
import {
  applyToDoc,
  docDrift,
  effectiveCons,
  setDocCond,
  textFindings,
  findingsByBlock,
  hasCond,
} from './constraints.js';
import { norm } from './text.js';
import { lastPlanOf } from './app/plans.js';
import { useDocState } from './app/docstate.js';
import { useToast } from './app/toast.js';
import { useProtocols } from './app/protocols.js';
import { usePatients } from './app/patients.js';
import { useWeekPlan } from './app/weekplan.js';
import { useExports } from './app/exports.js';
import { kv } from './kv.js';

function App() {
  // documento aperto (con annulla/ripeti) e calcoli derivati
  const [state, dispatch] = useDocState();
  const { doc, foods } = state;
  const labs = usePatientLabs(doc.patient.name); // esami del sangue fuori intervallo (segnalati sopra il piano, come le patologie)
  const consBase = usePatientCons(doc.patient.name); // vincoli dell'anamnesi del paziente (solo dentro il programma unico)
  const cons = useMemo(() => effectiveCons(consBase, doc.cond), [consBase, doc.cond]); // + condizioni scelte nel piano
  const db = useMemo(() => makeDB(foods), [foods]);
  const calc = useMemo(() => calcDoc(db, doc), [db, doc]);
  const changes = useMemo(() => changesOf(doc, calc), [doc, calc]); // cosa è cambiato rispetto al piano ripreso (in rosso)
  const setFoods = (f) => dispatch({ type: 'foods', foods: f });
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  // schermata (home / lavoro), vista del piano (professionista / paziente / settimana) e finestre aperte
  const [screen, setScreen] = useState('home');
  const [view, setView] = useState('pro');
  const [nameDlg, setNameDlg] = useState(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [lib, setLib] = useState(null);
  const [showFoods, setShowFoods] = useState(false);
  const [showPrac, setShowPrac] = useState(false);
  const [showIO, setShowIO] = useState(false);
  const [importFor, setImportFor] = useState(null); // «Importa da PDF»: { name, date } del paziente
  const [toastMsg, toast] = useToast();
  // preferenze e dati propri del professionista
  const [customNotes, setCustomNotes] = useStored(LS.notes, (a) => (Array.isArray(a) ? a : []));
  const [readyAlts, setReadyAlts] = useStored(LS.alts, (a) => (Array.isArray(a) ? a.filter(validReady) : [])); // alternative pronte
  const [altDlg, setAltDlg] = useState(null); // { mode: 'save', option, name, cat, desc, nut } | { mode: 'manage' } | { mode: 'pick', target }
  const [pracOwn, setPrac] = useStored(LS.prac, (a) => a || { name: '', title: '', contact: '' });
  // dentro il programma unico l'intestazione è quella scelta lì (nome, qualifica, studio, contatti)
  const studio = useStudioPrac();
  const prac = studio || pracOwn;
  // paziente scelto dal programma unico (solo in modalità incorporata): senza paziente si mostra la libreria dei protocolli
  const [ctxPatient, setCtxPatient] = useState(null);
  const [wdb, setWdb] = useStored(LS.wdb, (a) => sanitizeWdb(a) || defaultWdb()); // database degli alimenti del piano settimanale (modificabile)
  const [fold, setFold] = useState({ n: 0, v: false });
  const [withGrams, setWithGrams] = useState(true);

  // se il browser non riesce a salvare (spazio esaurito) lo si dice subito: bisogna esportare i dati
  useEffect(() => {
    setSaveFailHandler(() =>
      toast('Attenzione: il browser non riesce a salvare. Esporta il piano (File → Salva piano) per non perderlo'),
    );
    return () => setSaveFailHandler(null);
  });
  // all'apertura: se la tabella alimenti salvata è stata aggiornata con le novità di serie, lo si dice una volta
  useEffect(() => {
    if (state.foodsNote) toast(state.foodsNote);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // apre un piano nell'editor (la base del rosso, se c'è, è già nel piano: la mette «Nuovo piano dall'ultimo»)
  const openPlan = (d, msg) => {
    const nd = d;
    dispatch({ type: 'replace', doc: nd });
    setView('pro');
    setScreen('work');
    if (msg) toast(msg);
  };
  const protocols = useProtocols({ doc, dispatch, toast, openPlan, setScreen, setNameDlg });
  const { userProts, hidden, allProts, editProto } = protocols;
  // guida a finestrelle: parte da sola la prima volta che si apre una schermata, e si rivede dal pulsante «Guida»
  const [tour, setTour] = useState(null);
  const [vis, setVis] = useState(!EMBED); // dentro il programma unico l'app resta caricata anche quando non si vede: le guide partono solo se visibile
  const tourKey =
    screen === 'home' ? (EMBED ? (ctxPatient ? 'homeE' : 'libE') : 'home') : view === 'pro' ? 'work' : view;
  useEffect(() => {
    if (!vis || editProto || showFoods || tourSeen(tourKey)) return undefined;
    const t = setTimeout(() => setTour(tourKey), 600);
    return () => clearTimeout(t);
  }, [tourKey, !!editProto, vis, showFoods]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!vis || !showFoods || tourSeen('foods')) return undefined;
    const t = setTimeout(() => setTour('foods'), 450);
    return () => clearTimeout(t);
  }, [showFoods, vis]);
  const pats = usePatients({
    doc,
    calc,
    db,
    screen,
    editProto,
    setEditProto: protocols.setEditProto,
    openPlan,
    toast,
    protoLabel: protocols.protoLabel,
  });
  const { patients } = pats;
  const isDraft = !!patients.some((x) => x.plans.some((y) => y.id === doc.id && y.draft));
  // anamnesi cambiata (o piano fatto prima): il piano non segue ancora i vincoli attuali del paziente
  const drift = !!(cons && (EMBED || hasCond(doc.cond)) && screen === 'work' && !editProto && docDrift(doc, cons));
  // testi del piano (parte generale, note, tabelle) che contrastano con le condizioni attive
  const textFind = useMemo(() => (cons ? textFindings(doc, cons) : []), [doc, cons]);
  const textBy = useMemo(() => findingsByBlock(textFind), [textFind]);
  // condizioni scelte nel piano: si sommano a quelle dell'anamnesi e aggiornano varianti ed esclusioni
  const setCond = (c) => {
    edit((d) => {
      const nd = setDocCond(d, c, consBase);
      for (const k of ['cond', 'variant', 'anamVariants', 'avoid', 'anamSig']) {
        if (nd[k] === undefined || nd[k] === null) delete d[k];
        else d[k] = nd[k];
      }
      if (nd.variant === null) d.variant = null;
    }, 'cond');
  };
  const applyCons = () => {
    edit((d) => {
      const nd = applyToDoc(d, cons);
      d.variant = nd.variant;
      d.anamSig = nd.anamSig;
      if (nd.anamVariants) d.anamVariants = nd.anamVariants;
      if (nd.avoid) d.avoid = nd.avoid;
      else delete d.avoid;
    }, 'anam');
    toast("Vincoli dell'anamnesi applicati al piano (Ctrl+Z per annullare)");
  };
  // comandi usati dal programma unico che contiene l'app (solo in modalità incorporata)
  const apiRef = useRef(null);
  apiRef.current = {
    flush: () => pats.flushNow(),
    // anamnesi in PDF (solo i campi compilati) con l'intestazione dello studio; lo salva poi il programma principale
    anamPdf: async (args) => (await import('./anamPdf.js')).makeAnamPdfBlob({ ...args, prac }),
    // relazione sull'andamento per il paziente (solo misure e grafici scelti); le immagini dei grafici arrivano già pronte dal programma principale
    measReport: async (args) => (await import('./measPdf.js')).makeMeasReportBlob({ ...args, prac }),
    // schermata di scelta del protocollo per un paziente; senza paziente, la libreria dei protocolli
    chooser: (patient) => {
      pats.flushNow();
      if (editProto) protocols.exitEdit();
      setCtxPatient(patient && patient.name ? { name: patient.name } : null);
      setShowFoods(false);
      setScreen('home');
    },
    // v = 'patient': si apre direttamente la vista Paziente (dall'archivio dei PDF della cartella)
    open: (planId, v) => {
      const hit = pats.findPlan(planId);
      if (!hit) return false;
      pats.flushNow();
      setCtxPatient({ name: hit.pz.name });
      setShowFoods(false);
      pats.openSaved(hit.pz, hit.pl, true);
      if (v === 'patient') setTimeout(() => setView('patient'), 0);
      return true;
    },
    next: (name) => {
      const pz = patients.find((x) => norm(x.name) === norm(name));
      if (!pz || !lastPlanOf(pz)) return false;
      pats.flushNow();
      setCtxPatient({ name: pz.name });
      setShowFoods(false);
      pats.continueFrom(pz, undefined, true);
      return true;
    },
    foods: () => setShowFoods(true),
    notes: () => setNotesOpen(true),
    alts: () => setAltDlg({ mode: 'manage' }),
    visible: (v) => {
      setVis(!!v);
      if (!v) setTour(null);
    },
    guide: () => setTour(showFoods ? 'foods' : tourKey),
    where: () => ({
      screen,
      view,
      editProto: !!editProto,
      patient: doc.patient.name,
      planId: doc.id,
      foods: showFoods,
    }),
    // «Salva» chiesto dal programma principale quando esci da un piano in sospeso (stesso effetto del pulsante «Salva»)
    settle: () => {
      if (screen !== 'work' || editProto || !doc.patient.name.trim()) return false;
      pats.settle(doc.id);
      return true;
    },
  };
  useEffect(() => {
    if (!EMBED) return undefined;
    window.__studioApp = { app: 'diet', call: (n, ...a) => apiRef.current[n](...a) };
    const h = host();
    if (h && h.ready) h.ready('diet');
    return () => {
      delete window.__studioApp;
    };
  }, []);
  const week = useWeekPlan({ doc, db, calc, wdb, edit, toast, setView });
  const files = useExports({
    doc,
    calc,
    foods,
    wdb,
    prac,
    withGrams,
    toast,
    dispatch,
    setFoods,
    setWdb,
    openPaste: () => setShowIO(true),
  });
  const { importText } = files;
  // prima di esportare un piano con alimenti in conflitto con l'anamnesi si chiede una seconda conferma (premere di nuovo)
  const armed = useRef(0);
  const guard =
    (fn, withText = false) =>
    (...args) => {
      const bad =
        calc.warnings.filter((w) => w.type === 'avoid').length +
        (withText ? textFind.filter((f) => f.level === 'hard').length : 0);
      if (!bad || Date.now() - armed.current < 12000) {
        armed.current = 0;
        return fn(...args);
      }
      armed.current = Date.now();
      toast(
        `Attenzione: ${bad} ${bad === 1 ? 'punto è' : 'punti sono'} in conflitto con le condizioni di ${doc.patient.name || 'questo piano'} (alimenti o testi). Premi di nuovo per esportare comunque`,
      );
    };
  const pdfGuarded = guard(files.exportPdf, true); // il PDF del piano contiene anche i testi (linee guida, note, tabelle)
  const weekPdfGuarded = guard(files.exportWeekPdf);
  const shopPdfGuarded = guard(files.exportShoppingPdf);

  const goHome = () => {
    if (editProto) protocols.exitEdit();
    else setScreen('home');
  };
  const resetLocal = () => {
    try {
      kv.removeItem(LS.doc);
      kv.removeItem(LS.foods);
    } catch (e) {
      /* storage non disponibile */
    }
    dispatch({ type: 'replace', doc: docFromProtocol(REG.protocols[0]) });
    setFoods(REG.foods);
    toast('Ripristinato lo stato iniziale');
  };
  const addNotes = (blocks) => {
    const mk = (b) =>
      b.kind === 'ul'
        ? { id: uid('b'), type: 'text', kind: 'ul', items: [...b.items] }
        : { id: uid('b'), type: 'text', kind: b.kind, text: b.text };
    edit((d) => {
      const l = d.notes.blocks;
      if (
        l.length === 1 &&
        l[0].type === 'text' &&
        !(l[0].text || '').trim() &&
        !(l[0].items || []).some((x) => x.trim())
      )
        l.length = 0;
      blocks.forEach((b) => l.push(mk(b)));
    });
    toast('Nota aggiunta alle note finali');
  };
  // azioni della home
  const homeH = {
    moveTo: protocols.moveProtoTo,
    use: pats.startFromProtocol,
    importPdf: (name, date) => setImportFor({ name, date }),
    dup: protocols.dupProto,
    edit: protocols.startEdit,
    rename: protocols.renameProto,
    del: protocols.delProto,
    resume: () => setScreen('work'),
    exportMine: protocols.exportMine,
    importMine: protocols.importMine,
    continueFrom: pats.continueFrom,
    openPlan: pats.openSaved,
    delPlan: pats.delPlan,
    delPatient: pats.delPatient,
    exportPat: pats.exportPat,
    importPat: pats.importPat,
    restore: protocols.restoreHidden,
  };
  // letto da tutti i componenti del documento (blocchi, righe, tabelle)
  const ctx = {
    db,
    calc,
    doc,
    foods,
    setFoods,
    edit,
    toast,
    dispatch,
    view,
    variant: doc.variant,
    avoid: doc.avoid,
    cons,
    consBase,
    labs,
    drift,
    changes,
    readyAlts,
    openAltSave: (d) => setAltDlg({ mode: 'save', ...d }),
    openAltManage: () => setAltDlg({ mode: 'manage' }),
    openAltPick: (target) => setAltDlg({ mode: 'pick', target }),
    applyCons,
    setCond,
    textFind,
    textBy,
    openLib: setLib,
    fold,
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className={'app v-' + view + (EMBED && screen === 'home' ? ' no-bar' : '')}>
        <TopBar
          screen={screen}
          view={view}
          setView={setView}
          editProto={editProto}
          savedAt={pats.savedAt}
          draft={isDraft}
          onSettle={() => pats.settle(doc.id)}
          canUndo={state.past.length > 0}
          canRedo={state.future.length > 0}
          busy={files.busy}
          goHome={goHome}
          setShowFoods={setShowFoods}
          onGuide={() => setTour(showFoods ? 'foods' : tourKey)}
          exportPdf={pdfGuarded}
          exportWeekPdf={weekPdfGuarded}
          saveJson={files.saveJson}
          importText={importText}
          setShowIO={setShowIO}
          setShowPrac={EMBED ? () => host() && host().openSettings && host().openSettings() : setShowPrac}
          saveAsProto={protocols.saveAsProto}
          resetLocal={EMBED ? null : resetLocal}
        />

        {screen === 'home' ? (
          <Home
            protocols={allProts}
            nHidden={hidden.length}
            h={homeH}
            patients={patients}
            today={todayIso()}
            patDirty={sigOf(patients) !== pats.patExp}
            embed={EMBED ? { patient: ctxPatient } : null}
            resume={
              state.resumable && !editProto && !EMBED
                ? { title: doc.title || 'Piano alimentare', patient: doc.patient.name }
                : null
            }
          />
        ) : view === 'pro' ? (
          <ProView
            editProto={editProto}
            userProts={userProts}
            saveEditedProto={protocols.saveEditedProto}
            exitEdit={protocols.exitEdit}
            gen={week.gen}
            createWeek={week.createWeek}
            setView={setView}
            setFold={setFold}
            setNotesOpen={setNotesOpen}
          />
        ) : view === 'week' ? (
          <WeekView
            doc={doc}
            db={db}
            calc={calc}
            wdb={wdb}
            setWdb={setWdb}
            edit={edit}
            gen={week.gen}
            busy={files.busy}
            onGen={week.makeWeek}
            onRegram={week.regramWeekNow}
            onCreate={week.createWeek}
            onPdf={weekPdfGuarded}
            onShopPdf={shopPdfGuarded}
            setView={setView}
          />
        ) : (
          <PatientView
            withGrams={withGrams}
            setWithGrams={setWithGrams}
            prac={prac}
            busy={files.busy}
            exportPdf={pdfGuarded}
            setView={setView}
          />
        )}
        {lib && <LibraryModal target={lib} onClose={() => setLib(null)} />}
        {showFoods && (
          <FoodsManager
            onClose={() => {
              setShowFoods(false);
              const h = host();
              if (h && h.event) h.event('diet', 'foods-closed');
            }}
          />
        )}
        {showPrac && <PracModal prac={prac} onSave={setPrac} onClose={() => setShowPrac(false)} />}
        {importFor && (
          <ImportPdfDialog
            foods={foods}
            protocols={allProts}
            patientName={importFor.name}
            onClose={() => setImportFor(null)}
            onCreate={({ plan, protocolId, file }) => {
              setImportFor(null);
              pats.startFromImport(
                plan,
                allProts.find((p) => p.id === protocolId) || null,
                importFor.name,
                importFor.date,
                file,
              );
            }}
          />
        )}
        {showIO && (
          <IOModal
            doc={doc}
            foods={foods}
            wdb={wdb}
            foodsChanged={foods !== REG.foods}
            onImport={importText}
            onClose={() => setShowIO(false)}
            toast={toast}
          />
        )}
        {notesOpen && (
          <NotesModal
            custom={customNotes}
            protoNotes={doc.protoNotes}
            onAdd={addNotes}
            onSave={(n) => setCustomNotes((l) => [...l.filter((x) => x.id !== n.id), n])}
            onDelete={(id) => setCustomNotes((l) => l.filter((x) => x.id !== id))}
            onClose={() => setNotesOpen(false)}
          />
        )}
        {altDlg && altDlg.mode === 'save' && (
          <SaveReadyAlt
            dlg={altDlg}
            onClose={() => setAltDlg(null)}
            onOk={({ name, cat }) => {
              setReadyAlts((l) => [...l, makeReady(altDlg.option, { name, cat, desc: altDlg.desc, nut: altDlg.nut })]);
              setAltDlg(null);
              toast(`«${name}» salvata tra le alternative pronte`);
            }}
          />
        )}
        {altDlg && altDlg.mode === 'pick' && (
          <PickReadyAlt
            items={readyAlts}
            target={altDlg.target}
            onClose={() => setAltDlg(null)}
            onManage={() => setAltDlg({ mode: 'manage' })}
            onPick={(item) => {
              const t = altDlg.target;
              dispatch({
                type: 'edit',
                fn:
                  t.scope === 'plan'
                    ? ops.insertBlock(t.containerId, t.index, altsBlockFromReady(item))
                    : ops.insertReadyBlocks(t.containerId, t.index, blocksFromReady(item)),
              });
              setAltDlg(null);
            }}
          />
        )}
        {altDlg && altDlg.mode === 'manage' && (
          <ManageReadyAlts
            items={readyAlts}
            onClose={() => setAltDlg(null)}
            onChange={(id, p) => setReadyAlts((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))}
            onDelete={(id) => setReadyAlts((l) => l.filter((x) => x.id !== id))}
          />
        )}
        {nameDlg && <NameModal dlg={nameDlg} onOk={nameDlg.run} onClose={() => setNameDlg(null)} />}
        {tour && <Tour key={tour} name={tour} onClose={() => setTour(null)} />}
        <Toast msg={toastMsg} />
      </div>
    </Ctx.Provider>
  );
}

async function boot() {
  const root = createRoot(document.getElementById('root'));
  try {
    const [foods, protocols] = await Promise.all([
      fetch('data/foods.json').then((r) => {
        if (!r.ok) throw new Error('foods');
        return r.json();
      }),
      fetch('data/protocols.json').then((r) => {
        if (!r.ok) throw new Error('protocols');
        return r.json();
      }),
    ]);
    REG.foods = foods;
    REG.protocols = protocols;
    root.render(<App />);
    startOffline();
  } catch (e) {
    root.render(
      <div className="boot-err">
        <h2>Non riesco a caricare i dati</h2>
        <p>
          Il database alimenti e i protocolli non sono stati caricati ({String(e && e.message)}). Ricarica la pagina.
        </p>
        <button className="btn primary" onClick={() => location.reload()}>
          Ricarica
        </button>
      </div>,
    );
  }
}
boot();
