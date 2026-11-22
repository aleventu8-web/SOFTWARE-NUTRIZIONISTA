// Applicazione: compone lo stato (src/app/*), le schermate (src/ui/*) e le finestre di dialogo.
import { React, useState, useMemo, useEffect, createRoot } from './react-shim.js';
import { Ctx, Toast } from './ui/common.jsx';
import { NotesModal } from './ui/notes.jsx';
import { Home } from './ui/home.jsx';
import { LibraryModal, FoodsManager } from './ui/views.jsx';
import { NameModal, PracModal, IOModal } from './ui/dialogs.jsx';
import { TopBar } from './ui/topbar.jsx';
import { ProView } from './ui/proview.jsx';
import { PatientView } from './ui/patientview.jsx';
import { WeekView } from './ui/week/index.jsx';
import { makeDB, calcDoc, uid } from './engine.js';
import { docFromProtocol } from './doc.js';
import { sanitizeWdb, defaultWdb } from './week/db.js';
import { REG } from './registry.js';
import { todayIso } from './dates.js';
import { LS, lsGet, lsSet, sigOf, useStored, setSaveFailHandler } from './storage.js';
import { startOffline } from './offline.js';
import { useDocState } from './app/docstate.js';
import { useToast } from './app/toast.js';
import { useProtocols } from './app/protocols.js';
import { usePatients } from './app/patients.js';
import { useWeekPlan } from './app/weekplan.js';
import { useExports } from './app/exports.js';

function App() {
  // documento aperto (con annulla/ripeti) e calcoli derivati
  const [state, dispatch] = useDocState();
  const { doc, foods } = state;
  const db = useMemo(() => makeDB(foods), [foods]);
  const calc = useMemo(() => calcDoc(db, doc), [db, doc]);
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
  const [toastMsg, toast] = useToast();
  // preferenze e dati propri del professionista
  const [customNotes, setCustomNotes] = useStored(LS.notes, (a) => (Array.isArray(a) ? a : []));
  const [prac, setPrac] = useStored(
    LS.prac,
    (a) => a || { name: 'Dott. Alessio Venturelli', title: 'Biologo Nutrizionista', contact: '' },
  );
  const [wdb, setWdb] = useStored(LS.wdb, (a) => sanitizeWdb(a) || defaultWdb()); // database degli alimenti del piano settimanale (modificabile)
  const [tip, setTip] = useState(() => !lsGet(LS.tip));
  const [fold, setFold] = useState({ n: 0, v: false });
  const [withGrams, setWithGrams] = useState(true);

  // se il browser non riesce a salvare (spazio esaurito) lo si dice subito: bisogna esportare i dati
  useEffect(() => {
    setSaveFailHandler(() =>
      toast('Attenzione: il browser non riesce a salvare. Esporta il piano (File → Salva piano) per non perderlo'),
    );
    return () => setSaveFailHandler(null);
  });
  const openPlan = (d, msg) => {
    dispatch({ type: 'replace', doc: d });
    setView('pro');
    setScreen('work');
    if (msg) toast(msg);
  };
  const protocols = useProtocols({ doc, dispatch, toast, openPlan, setScreen, setNameDlg });
  const { userProts, hidden, allProts, editProto } = protocols;
  const pats = usePatients({
    doc,
    calc,
    screen,
    editProto,
    setEditProto: protocols.setEditProto,
    openPlan,
    toast,
    protoLabel: protocols.protoLabel,
  });
  const { patients } = pats;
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

  const goHome = () => {
    if (editProto) protocols.exitEdit();
    else setScreen('home');
  };
  const resetLocal = () => {
    try {
      localStorage.removeItem(LS.doc);
      localStorage.removeItem(LS.foods);
    } catch (e) {
      /* storage non disponibile */
    }
    dispatch({ type: 'replace', doc: docFromProtocol(REG.protocols[0]) });
    setFoods(REG.foods);
    toast('Ripristinato lo stato iniziale');
  };
  const dismissTip = () => {
    setTip(false);
    lsSet(LS.tip, 1);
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
    openLib: setLib,
    fold,
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className={'app v-' + view}>
        <TopBar
          screen={screen}
          view={view}
          setView={setView}
          editProto={editProto}
          savedAt={pats.savedAt}
          canUndo={state.past.length > 0}
          canRedo={state.future.length > 0}
          busy={files.busy}
          goHome={goHome}
          setShowFoods={setShowFoods}
          exportPdf={files.exportPdf}
          exportWeekPdf={files.exportWeekPdf}
          saveJson={files.saveJson}
          importText={importText}
          setShowIO={setShowIO}
          setShowPrac={setShowPrac}
          saveAsProto={protocols.saveAsProto}
          resetLocal={resetLocal}
        />

        {screen === 'home' ? (
          <Home
            protocols={allProts}
            nHidden={hidden.length}
            h={homeH}
            patients={patients}
            today={todayIso()}
            patDirty={sigOf(patients) !== pats.patExp}
            resume={
              state.resumable && !editProto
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
            tip={tip}
            dismissTip={dismissTip}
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
            onPdf={files.exportWeekPdf}
            setView={setView}
          />
        ) : (
          <PatientView
            withGrams={withGrams}
            setWithGrams={setWithGrams}
            prac={prac}
            busy={files.busy}
            exportPdf={files.exportPdf}
            setView={setView}
          />
        )}
        {lib && <LibraryModal target={lib} onClose={() => setLib(null)} />}
        {showFoods && <FoodsManager onClose={() => setShowFoods(false)} />}
        {showPrac && <PracModal prac={prac} onSave={setPrac} onClose={() => setShowPrac(false)} />}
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
        {nameDlg && <NameModal dlg={nameDlg} onOk={nameDlg.run} onClose={() => setNameDlg(null)} />}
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
