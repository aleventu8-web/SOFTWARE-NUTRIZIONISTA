import { React, useState, useEffect, useMemo, useReducer, useRef, createRoot } from './react-shim.js';
import { Ctx, Ic, Menu, Modal, Toast } from './ui/common.jsx';
import { BlockList } from './ui/blocks.jsx';
import { norm } from './text.js';
import { NotesModal } from './ui/notes.jsx';
import { Home } from './ui/home.jsx';
import { PatientDoc, Summary, LibraryModal, FoodsManager } from './ui/views.jsx';
import { reducer, ops } from './store.js';
import { makeDB, calcDoc, uid, cloneWithNewIds, equalizeAlts } from './engine.js';
import { docFromProtocol } from './doc.js';
import { makePdfBlob, saveFile } from './pdf.js';
import { WeekView } from './ui/week/index.jsx';
import { generateWeek, weekOps, buildModel, regramWeek, weekSigOf } from './week/index.js';
import { defaultWdb, sanitizeWdb, wdbIsDefault } from './week/db.js';
import { makeWeekPdf } from './week/pdf.js';
import { REG } from './registry.js';

const LS = {
  notes: 'sd.notes.v1',
  ord: 'sd.prot.order.v1',
  hid: 'sd.prot.hidden.v1',
  pat: 'sd.pat.v1',
  patExp: 'sd.pat.exported.v1',
  prot: 'sd.prot.v1',
  protExp: 'sd.prot.exported.v1',
  doc: 'sd.doc.v1',
  foods: 'sd.foods.v1',
  prac: 'sd.prac.v1',
  tip: 'sd.tip.v1',
  wdb: 'sd.wdb.v1',
};
const lsGet = (k) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
};
const lsSet = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {
    /* spazio esaurito o storage non disponibile */
  }
};

function initState() {
  const saved = lsGet(LS.doc);
  const foods = lsGet(LS.foods);
  let doc = saved && saved.plan && saved.general && saved.notes ? saved : null;
  if (!doc) doc = docFromProtocol(REG.protocols.find((p) => p.id === 'med-1300') || REG.protocols[0]);
  return {
    doc,
    foods: foods && foods.length ? foods : REG.foods,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,
    resumable: !!(saved && saved.plan && saved.general && saved.notes),
  };
}
function rootReducer(state, a) {
  if (a.type === 'replace')
    return {
      ...state,
      resumable: true,
      doc: a.doc,
      past: [...state.past, state.doc].slice(-150),
      future: [],
      lastKey: null,
    };
  if (a.type === 'foodUnit')
    return {
      ...state,
      foods: state.foods.map((f) => (f.id === a.foodId ? { ...f, units: [...(f.units || []), a.unit] } : f)),
    };
  return reducer(state, a);
}
const saveError = (e) => {
  const c = e && e.code;
  if (c === 'declined') return 'Salvataggio annullato';
  if (c === 'rate_limited') return 'C’è già una richiesta di salvataggio aperta: attendi un momento e riprova';
  if (c === 'unavailable' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed')
    return 'Il salvataggio di file non è disponibile in questa vista: apri la pagina da claude.ai';
  return 'Operazione non riuscita: ' + ((e && e.message) || 'errore');
};
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || '';
};
const sigOf = (x) => {
  const t = JSON.stringify(x);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return t.length + ':' + h;
};
const lsRaw = (k) => {
  try {
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
};
const lsRawSet = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch (e) {
    /* storage non disponibile */
  }
};
const MINE = 'Altri protocolli';
// documento di un protocollo (di serie o proprio), senza dati del paziente
const protoDoc = (p) => (p.custom ? JSON.parse(JSON.stringify(p.snapshot)) : docFromProtocol(p));
// nuovo piano da un protocollo: id nuovi, paziente vuoto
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
// i piani partono senza note finali: le note del protocollo restano disponibili nell'elenco "Note precompilate"
function planFromProtocol(p, { keepNotes = false } = {}) {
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
function NameModal({ dlg, onOk, onClose }) {
  const [v, setV] = useState(dlg.value);
  const go = () => {
    const n = v.trim();
    if (n) onOk(n);
  };
  return (
    <Modal
      title={dlg.title}
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            Annulla
          </button>
          <button className="btn primary" disabled={!v.trim()} onClick={go}>
            {dlg.ok}
          </button>
        </>
      }
    >
      {dlg.hint && <p className="muted">{dlg.hint}</p>}
      <label className="fld wide">
        <span>Nome del protocollo</span>
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go();
          }}
        />
      </label>
    </Modal>
  );
}

function Section({ title, desc, right, children, id, dim }) {
  return (
    <section className={'section' + (dim ? ' dim' : '')} id={id}>
      <header className="sec-head">
        <div>
          <h2>{title}</h2>
          {desc && <p>{desc}</p>}
        </div>
        <div className="sec-right">{right}</div>
      </header>
      {children}
    </section>
  );
}

function PracModal({ prac, onSave, onClose }) {
  const [p, setP] = useState(prac);
  return (
    <Modal
      title="Intestazione del documento"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            Annulla
          </button>
          <button
            className="btn primary"
            onClick={() => {
              onSave(p);
              onClose();
            }}
          >
            Salva
          </button>
        </>
      }
    >
      <p className="muted">Compare in alto e nel piè di pagina del PDF per il paziente.</p>
      <label className="fld wide">
        <span>Cognome e nome</span>
        <input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
      </label>
      <label className="fld wide">
        <span>Qualifica</span>
        <input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} />
      </label>
      <label className="fld wide">
        <span>Contatti (facoltativo)</span>
        <input
          value={p.contact}
          placeholder="sito, telefono, email…"
          onChange={(e) => setP({ ...p, contact: e.target.value })}
        />
      </label>
    </Modal>
  );
}

function IOModal({ doc, foodsChanged, foods, wdb, onImport, onClose, toast }) {
  const [text, setText] = useState('');
  const payload = useMemo(
    () =>
      JSON.stringify(
        {
          app: 'software-dieta',
          v: 1,
          doc,
          ...(foodsChanged ? { foods } : {}),
          ...(wdb && !wdbIsDefault(wdb) ? { wdb } : {}),
        },
        null,
        1,
      ),
    [doc, foodsChanged, foods, wdb],
  );
  const [mode, setMode] = useState('export');
  return (
    <Modal title="Salva / apri piano (JSON)" onClose={onClose} wide>
      <div className="seg" role="tablist">
        <button className={mode === 'export' ? 'on' : ''} onClick={() => setMode('export')}>
          Esporta
        </button>
        <button className={mode === 'import' ? 'on' : ''} onClick={() => setMode('import')}>
          Importa
        </button>
      </div>
      {mode === 'export' ? (
        <>
          <p className="muted">
            Se il salvataggio come file non è disponibile, copia il testo e incollalo in un file .json.
          </p>
          <textarea className="io" readOnly value={payload} onFocus={(e) => e.target.select()} />
          <div className="io-act">
            <button
              className="btn"
              onClick={() => {
                try {
                  navigator.clipboard.writeText(payload).then(
                    () => toast('Copiato negli appunti'),
                    () => toast('Copia non riuscita: seleziona il testo e copialo'),
                  );
                } catch (e) {
                  toast('Copia non riuscita: seleziona il testo e copialo');
                }
              }}
            >
              Copia negli appunti
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">
            Incolla qui il contenuto di un file .json esportato in precedenza (sostituisce il piano corrente; puoi
            annullare con Ctrl+Z).
          </p>
          <textarea
            className="io"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='{ "app": "software-dieta" … }'
          />
          <div className="io-act">
            <button
              className="btn primary"
              disabled={!text.trim()}
              onClick={() => {
                if (onImport(text)) onClose();
              }}
            >
              Importa
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

function App() {
  const [state, dispatch] = useReducer(rootReducer, null, initState);
  const { doc, foods } = state;
  const db = useMemo(() => makeDB(foods), [foods]);
  const calc = useMemo(() => calcDoc(db, doc), [db, doc]);
  const [view, setView] = useState('pro');
  const [screen, setScreen] = useState('home');
  const [userProts, setUserProts] = useState(() => {
    const a = lsGet(LS.prot);
    return Array.isArray(a) ? a.filter((x) => x && x.id && x.name && x.snapshot) : [];
  });
  const [editProto, setEditProto] = useState(null); // { id, prev } mentre si modifica un protocollo proprio
  const [nameDlg, setNameDlg] = useState(null);
  const [order, setOrder] = useState(() => {
    const a = lsGet(LS.ord);
    return Array.isArray(a) ? a : [];
  });
  const [notesOpen, setNotesOpen] = useState(false);
  const [customNotes, setCustomNotes] = useState(() => {
    const a = lsGet(LS.notes);
    return Array.isArray(a) ? a : [];
  });
  const [hidden, setHidden] = useState(() => {
    const a = lsGet(LS.hid);
    return Array.isArray(a) ? a : [];
  });
  const [patients, setPatients] = useState(() => {
    const a = lsGet(LS.pat);
    return Array.isArray(a) ? a.filter((x) => x && x.id && x.name && Array.isArray(x.plans)) : [];
  });
  const [patExp, setPatExp] = useState(() => lsRaw(LS.patExp) || sigOf([]));
  const [savedAt, setSavedAt] = useState(0);
  const [lib, setLib] = useState(null);
  const [showFoods, setShowFoods] = useState(false);
  const [showPrac, setShowPrac] = useState(false);
  const [showIO, setShowIO] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const tRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [gen, setGen] = useState(false);
  const [fold, setFold] = useState({ n: 0, v: false });
  const [withGrams, setWithGrams] = useState(true);
  const [prac, setPrac] = useState(
    () => lsGet(LS.prac) || { name: 'Dott. Alessio Venturelli', title: 'Biologo Nutrizionista', contact: '' },
  );
  const [tip, setTip] = useState(() => !lsGet(LS.tip));
  const [wdb, setWdb] = useState(() => sanitizeWdb(lsGet(LS.wdb)) || defaultWdb()); // database degli alimenti del piano settimanale (modificabile)
  const fileRef = useRef(null);
  const toast = (m) => {
    setToastMsg(m);
    clearTimeout(tRef.current);
    tRef.current = setTimeout(() => setToastMsg(''), 3800);
  };
  const setFoods = (f) => dispatch({ type: 'foods', foods: f });
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });

  // salvataggio automatico locale (solo comodità del singolo browser)
  useEffect(() => {
    const t = setTimeout(() => lsSet(LS.doc, doc), 500);
    return () => clearTimeout(t);
  }, [doc]);
  useEffect(() => {
    if (foods !== REG.foods) {
      const t = setTimeout(() => lsSet(LS.foods, foods), 500);
      return () => clearTimeout(t);
    }
  }, [foods]);
  useEffect(() => {
    lsSet(LS.prac, prac);
  }, [prac]);
  useEffect(() => {
    lsSet(LS.wdb, wdb);
  }, [wdb]);
  useEffect(() => {
    lsSet(LS.prot, userProts);
  }, [userProts]);
  useEffect(() => {
    lsSet(LS.pat, patients);
  }, [patients]);
  useEffect(() => {
    lsSet(LS.hid, hidden);
  }, [hidden]);
  useEffect(() => {
    lsSet(LS.notes, customNotes);
  }, [customNotes]);
  useEffect(() => {
    lsSet(LS.ord, order);
  }, [order]);
  useEffect(() => {
    const k = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'undo' });
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch({ type: 'redo' });
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const fileBase = () => {
    // DIETA - COGNOME NOME - AAAA MM
    const nm = (doc.patient.name || '')
      .normalize('NFC')
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleUpperCase('it-IT');
    const m = /^(\d{4})-(\d{2})/.exec(doc.patient.date || '') || /^(\d{4})-(\d{2})/.exec(todayIso());
    return ['DIETA', nm, `${m[1]} ${m[2]}`].filter(Boolean).join(' - ');
  };
  const exportPdf = async () => {
    setBusy(true);
    try {
      const blob = await makePdfBlob({
        doc: { ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } },
        calc,
        withGrams,
        prac,
      });
      await saveFile(`${fileBase()}.pdf`, blob);
      toast('PDF per il paziente pronto');
    } catch (e) {
      toast(saveError(e));
    }
    setBusy(false);
  };
  // piano settimanale: la ricerca dura circa mezzo secondo, quindi si lascia ridisegnare la pagina prima di iniziare
  const makeWeek = (opts, msg) => {
    setGen(true);
    setTimeout(() => {
      try {
        const w = generateWeek(doc, db, calc, { week: doc.week || null, wdb, ...opts });
        edit(weekOps.set(w));
        if (msg) toast(msg);
      } catch (e) {
        toast('Non sono riuscito a creare il piano settimanale: ' + ((e && e.message) || 'errore'));
      }
      setGen(false);
    }, 30);
  };
  // stessi alimenti e stessi giorni: le quantità tornano a quelle del protocollo (le porzioni in proporzione mantengono le loro quote). only: { slot, day } oppure null per tutta la settimana
  const regramWeekNow = (only, msg) => {
    try {
      edit((d) => {
        if (!d.week) return;
        const w = regramWeek(d, db, calc, d.week, wdb, only || undefined);
        d.week = only ? w : { ...w, sig: weekSigOf(d) };
      });
      if (msg) toast(msg);
    } catch (e) {
      toast('Non sono riuscito a ricalcolare le grammature: ' + ((e && e.message) || 'errore'));
    }
  };
  const createWeek = () => {
    setView('week');
    let n = 0;
    try {
      n = buildModel(doc, db, calc, wdb).slots.length;
    } catch (e) {
      n = 0;
    }
    if (n > 0) makeWeek({ week: null }, 'Piano settimanale creato: clicca una cella per modificarla'); // senza pasti la vista spiega perché non c'è nulla da distribuire
  };
  const exportWeekPdf = async () => {
    if (!doc.week) return;
    setBusy(true);
    try {
      const r = await makeWeekPdf({
        doc: { ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } },
        week: doc.week,
        prac,
      });
      await saveFile(`${fileBase().replace(/^DIETA/, 'DIETA SETTIMANALE')}.pdf`, r.blob);
      toast(
        r.pages > 1
          ? `PDF creato, ma occupa ${r.pages} pagine: togli qualche alimento o un pasto per farlo stare in una`
          : 'PDF settimanale pronto (1 pagina)',
      );
    } catch (e) {
      toast(saveError(e));
    }
    setBusy(false);
  };
  const saveJson = async () => {
    try {
      const payload = JSON.stringify(
        {
          app: 'software-dieta',
          v: 1,
          doc,
          ...(foods !== REG.foods ? { foods } : {}),
          ...(wdbIsDefault(wdb) ? {} : { wdb }),
        },
        null,
        1,
      );
      await saveFile(`${fileBase()}.json`, payload);
      toast('Piano salvato');
    } catch (e) {
      if (e && (e.code === 'unavailable' || e.code === 'not_granted' || e.code === 'capability_disabled'))
        setShowIO(true);
      else toast(saveError(e));
    }
  };
  const importText = (t) => {
    try {
      const j = JSON.parse(t);
      const d = j.doc || j;
      if (!d || !Array.isArray(d.plan) || !Array.isArray(d.general) || !d.notes)
        throw new Error('formato non riconosciuto');
      dispatch({ type: 'replace', doc: d });
      if (Array.isArray(j.foods) && j.foods.length) setFoods(j.foods);
      const w = j.wdb && sanitizeWdb(j.wdb);
      if (w && w.items.length) setWdb(w);
      toast('Piano caricato (Ctrl+Z per annullare)');
      return true;
    } catch (e) {
      toast('File non valido: ' + e.message);
      return false;
    }
  };
  // protocolli di serie (salvo quelli eliminati o sostituiti da una versione modificata) + i tuoi, nell'ordine scelto
  const allProts = useMemo(() => {
    const own = new Set(userProts.map((x) => x.id));
    const base = [
      ...REG.protocols.filter((x) => !hidden.includes(x.id) && !own.has(x.id)).map((x) => ({ ...x, custom: false })),
      ...userProts.map((x) => ({ ...x, custom: true, group: x.group || MINE })),
    ];
    const pos = (x) => {
      const i = order.indexOf(x.id);
      return i < 0 ? 1e6 : i;
    };
    return base
      .map((x, i) => [x, i])
      .sort((u, v) => pos(u[0]) - pos(v[0]) || u[1] - v[1])
      .map((u) => u[0]);
  }, [userProts, hidden, order]);
  const openPlan = (d, msg) => {
    dispatch({ type: 'replace', doc: d });
    setView('pro');
    setScreen('work');
    if (msg) toast(msg);
  };
  const protoLabel = (d) =>
    ((allProts.find((x) => x.id === d.protocolId) || {}).name || d.title || 'Piano').replace(/ ·.*$/, '');
  // cartella paziente: si trova per id (se il piano è già collegato) o per nome; se manca si crea
  const upsertPlan = (list, d, kcal) => {
    const nm = d.patient.name.trim();
    const key = norm(nm);
    let pz = (d.patientId && list.find((x) => x.id === d.patientId)) || list.find((x) => norm(x.name) === key);
    const entry = {
      id: d.id,
      date: d.patient.date || '',
      savedAt: Date.now(),
      label: protoLabel(d),
      kcal: Math.round(kcal || 0),
      doc: d,
    };
    if (!pz) return [{ id: d.patientId || uid('pz'), name: nm, plans: [entry] }, ...list];
    return list.map((x) =>
      x.id === pz.id ? { ...x, name: nm, plans: [entry, ...x.plans.filter((y) => y.id !== d.id)] } : x,
    );
  };
  const pidFor = (name) => {
    const f = patients.find((x) => norm(x.name) === norm(name));
    return f ? f.id : uid('pz');
  };
  const startVisit = (d, name, date) => {
    const pid = pidFor(name);
    const nd = { ...d, patientId: pid, patient: { name: name.trim(), date: date || todayIso() } };
    setEditProto(null);
    setPatients((l) => upsertPlan(l, nd, 0));
    return nd;
  };
  const usePlan = (p, name, date) => {
    const nd = startVisit(planFromProtocol(p), name, date);
    openPlan(nd, `Piano di ${nd.patient.name} avviato da «${p.name}»`);
  };
  const lastPlanOf = (pz) => [...pz.plans].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
  const continueFrom = (pz, date) => {
    const last = lastPlanOf(pz);
    if (!last) return;
    const d = last.doc;
    const nd = {
      ...d,
      id: uid('d'),
      patientId: pz.id,
      patient: { name: pz.name, date: date || todayIso() },
      general: d.general.map(cloneWithNewIds),
      plan: d.plan.map(cloneWithNewIds),
      notes: { ...d.notes, blocks: (d.notes.blocks || []).map(cloneWithNewIds) },
    };
    delete nd.week; // gli id dei pasti sono nuovi: la settimana va ricreata dal nuovo piano
    setEditProto(null);
    setPatients((l) => upsertPlan(l, nd, 0));
    openPlan(nd, `Controllo di ${pz.name}: partito dal piano del ${fmtDate(last.date) || 'precedente'}`);
  };
  const openSaved = (pz, pl) => {
    setEditProto(null);
    openPlan({ ...pl.doc, patientId: pz.id }, `Aperto il piano di ${pz.name}`);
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
        if (!Array.isArray(arr) || !arr.length || !arr.every((x) => x && x.id && x.name && Array.isArray(x.plans)))
          throw new Error('formato');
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
  const snapshotOf = (d) => {
    const { week, ...rest } = d;
    return { ...rest, patient: { name: '', date: '' } };
  }; // il piano settimanale è di un paziente: non entra nei protocolli
  const addProto = (name, snap, group) => {
    const np = { id: uid('up-'), name, snapshot: snap, group };
    setUserProts((l) => [np, ...l]);
    return np;
  };
  const startEdit = (p) => {
    setEditProto({ id: p.id, name: p.name, group: p.group, builtin: !p.custom, prev: doc });
    openPlan(planFromProtocol(p, { keepNotes: true }), null);
    toast(`Stai modificando «${p.name}»`);
  };
  const dupProto = (p) =>
    setNameDlg({
      title: 'Duplica protocollo',
      ok: 'Crea e modifica',
      hint: "Si crea una copia con il tuo nome; l'originale non cambia.",
      value: p.name.replace(/ ·.*$/, '') + ' (copia)',
      run: (name) => {
        const np = addProto(name, snapshotOf(protoDoc(p)), p.group);
        setNameDlg(null);
        startEdit({ ...np, custom: true });
      },
    });
  const renameProto = (p, name) => {
    const nm = (name || '').trim();
    if (!nm || nm === p.name) return;
    setUserProts((l) =>
      p.custom
        ? l.map((x) => (x.id === p.id ? { ...x, name: nm } : x))
        : [{ id: p.id, name: nm, snapshot: snapshotOf(protoDoc(p)), group: p.group }, ...l],
    );
    toast('Protocollo rinominato');
  };
  const delProto = (p) => {
    if (p.custom) setUserProts((l) => l.filter((x) => x.id !== p.id));
    if (!p.custom || REG.protocols.some((x) => x.id === p.id)) setHidden((l) => [...l, p.id]);
    toast('Protocollo eliminato');
  };
  const saveAsProto = () =>
    setNameDlg({
      title: 'Salva come protocollo',
      ok: 'Salva protocollo',
      hint: 'Il piano attuale diventa un tuo protocollo, senza i dati del paziente.',
      value:
        (
          ((REG.protocols.find((x) => x.id === doc.protocolId) || userProts.find((x) => x.id === doc.protocolId) || {})
            .name || 'Protocollo') + ''
        ).replace(/ ·.*$/, '') + ' (personalizzato)',
      run: (name) => {
        addProto(name, snapshotOf(doc), (allProts.find((x) => x.id === doc.protocolId) || {}).group);
        setNameDlg(null);
        toast(`Protocollo «${name}» salvato in "I miei protocolli"`);
      },
    });
  const saveEditedProto = () => {
    const e = editProto;
    setUserProts((l) =>
      e.builtin
        ? [{ id: e.id, name: e.name, snapshot: snapshotOf(doc), group: e.group }, ...l]
        : l.map((x) => (x.id === e.id ? { ...x, snapshot: snapshotOf(doc) } : x)),
    );
    setEditProto({ ...e, builtin: false });
    toast('Protocollo salvato');
  };
  const exitEdit = () => {
    const prev = editProto && editProto.prev;
    setEditProto(null);
    if (prev) dispatch({ type: 'replace', doc: prev });
    setScreen('home');
  };
  const goHome = () => {
    if (editProto) exitEdit();
    else setScreen('home');
  };
  const exportMine = async () => {
    try {
      const protocols = allProts.map((x) => ({
        id: x.id,
        name: x.name,
        group: x.group,
        snapshot: snapshotOf(protoDoc(x)),
      }));
      await saveFile(
        `protocolli_${todayIso()}.json`,
        JSON.stringify(
          { app: 'software-dieta', kind: 'protocols', v: 1, order: protocols.map((x) => x.id), protocols },
          null,
          1,
        ),
      );
      toast('Protocolli esportati');
    } catch (e) {
      toast(saveError(e));
    }
  };
  const importMine = (f) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        const arr = Array.isArray(j) ? j : j.protocols;
        if (
          !Array.isArray(arr) ||
          !arr.length ||
          !arr.every((x) => x && x.id && x.name && x.snapshot && Array.isArray(x.snapshot.plan))
        )
          throw new Error('formato');
        setUserProts((l) => [
          ...arr.map((x) => ({ id: x.id, name: x.name, snapshot: x.snapshot, group: x.group })),
          ...l.filter((x) => !arr.some((y) => y.id === x.id)),
        ]);
        setHidden((l) => l.filter((id) => !arr.some((y) => y.id === id)));
        if (Array.isArray(j.order)) setOrder(j.order);
        toast(`Importati ${arr.length} protocolli`);
      } catch (e) {
        toast('File non valido: serve un file di protocolli esportato da questa app');
      }
    };
    r.readAsText(f);
  };
  const moveProtoTo = (srcId, dstId) => {
    if (srcId === dstId) return;
    const ids = allProts.map((x) => x.id).filter((x) => x !== srcId);
    const j = ids.indexOf(dstId);
    if (j < 0) return;
    ids.splice(j, 0, srcId);
    setOrder(ids);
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
  const homeH = {
    moveTo: moveProtoTo,
    use: usePlan,
    dup: dupProto,
    edit: startEdit,
    rename: renameProto,
    del: delProto,
    resume: () => setScreen('work'),
    exportMine,
    importMine,
    continueFrom,
    openPlan: openSaved,
    delPlan,
    delPatient,
    exportPat,
    importPat,
    restore: () => {
      setHidden([]);
      toast('Protocolli ripristinati');
    },
  };
  const varName = (REG.variants.find((v) => v.key === doc.variant) || {}).name;
  const ctx = { db, calc, doc, foods, setFoods, toast, dispatch, view, variant: doc.variant, openLib: setLib, fold };

  return (
    <Ctx.Provider value={ctx}>
      <div className={'app v-' + view}>
        <header className="topbar">
          <div
            className="brand"
            role="button"
            tabIndex={0}
            onClick={goHome}
            onKeyDown={(e) => {
              if (e.key === 'Enter') goHome();
            }}
            title="Torna ai protocolli"
          >
            <span className="logo" aria-hidden="true">
              D
            </span>
            <b>Software Dieta</b>
            <small>prototipo</small>
          </div>
          <button className="tb-btn" data-home onClick={goHome} title="Torna alla pagina iniziale">
            <Ic n="file" s={15} /> Home
          </button>
          {screen === 'work' && (
            <Menu
              align="left"
              title="Variante alimentare"
              btn="tb-btn"
              trigger={
                <>
                  {varName || 'Nessuna variante'} <Ic n="down" s={13} />
                </>
              }
              items={[
                { head: 'Variante (cambia i nomi degli alimenti)' },
                {
                  label: 'Nessuna variante',
                  checked: !doc.variant,
                  onClick: () => edit(ops.setField(['variant'], null)),
                },
                ...REG.variants.map((v) => ({
                  label: v.name,
                  checked: doc.variant === v.key,
                  onClick: () => edit(ops.setField(['variant'], v.key)),
                })),
              ]}
            />
          )}
          <button className="tb-btn" onClick={() => setShowFoods(true)}>
            <Ic n="db" s={15} /> Alimenti
          </button>
          <span className="grow" />
          {screen === 'work' && !editProto && savedAt > 0 && doc.patient.name.trim() && (
            <span className="saved-note" data-saved title={`Salvato nella cartella di ${doc.patient.name.trim()}`}>
              Salvato<span className="sn-more"> nella cartella di {doc.patient.name.trim()}</span>
            </span>
          )}
          {screen === 'work' && (
            <>
              <button
                className="icon-btn"
                title="Annulla (Ctrl+Z)"
                disabled={!state.past.length}
                onClick={() => dispatch({ type: 'undo' })}
              >
                <Ic n="undo" />
              </button>
              <button
                className="icon-btn"
                title="Ripeti (Ctrl+Shift+Z)"
                disabled={!state.future.length}
                onClick={() => dispatch({ type: 'redo' })}
              >
                <Ic n="redo" />
              </button>
              <div className="seg view-sw" role="tablist" aria-label="Vista">
                <button
                  role="tab"
                  aria-selected={view === 'pro'}
                  className={view === 'pro' ? 'on' : ''}
                  onClick={() => setView('pro')}
                >
                  Professionista
                </button>
                <button
                  role="tab"
                  aria-selected={view === 'patient'}
                  className={view === 'patient' ? 'on' : ''}
                  onClick={() => setView('patient')}
                >
                  Paziente
                </button>
                <button
                  role="tab"
                  data-tab-week
                  aria-selected={view === 'week'}
                  className={view === 'week' ? 'on' : ''}
                  onClick={() => setView('week')}
                >
                  Settimana
                </button>
              </div>
              <button
                className="btn primary"
                data-topbar-pdf
                onClick={view === 'week' ? exportWeekPdf : exportPdf}
                disabled={busy || (view === 'week' && !doc.week)}
                title={
                  view === 'week'
                    ? doc.week
                      ? 'PDF del piano settimanale: una pagina, senza note'
                      : 'Crea prima il piano settimanale'
                    : undefined
                }
              >
                <Ic n="download" s={15} />{' '}
                {busy ? 'Creo il PDF…' : view === 'week' ? 'PDF settimanale' : 'PDF paziente'}
              </button>
              <Menu
                title="File"
                trigger={<Ic n="dots" />}
                items={[
                  { icon: 'download', label: 'Salva piano (.json)', onClick: saveJson },
                  {
                    icon: 'upload',
                    label: 'Apri piano (.json)…',
                    onClick: () => fileRef.current && fileRef.current.click(),
                  },
                  { icon: 'copy', label: 'Copia / incolla JSON…', onClick: () => setShowIO(true) },
                  { icon: 'plus', label: 'Salva come protocollo…', onClick: saveAsProto },
                  { sep: true },
                  { icon: 'file', label: 'Intestazione del documento…', onClick: () => setShowPrac(true) },
                  { sep: true },
                  {
                    icon: 'trash',
                    label: 'Annulla tutte le modifiche locali',
                    onClick: () => {
                      try {
                        localStorage.removeItem(LS.doc);
                        localStorage.removeItem(LS.foods);
                      } catch (e) {}
                      dispatch({ type: 'replace', doc: docFromProtocol(REG.protocols[0]) });
                      setFoods(REG.foods);
                      toast('Ripristinato lo stato iniziale');
                    },
                  },
                ]}
              />
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files && e.target.files[0];
                  if (f) {
                    const r = new FileReader();
                    r.onload = () => importText(String(r.result));
                    r.readAsText(f);
                  }
                  e.target.value = '';
                }}
              />
            </>
          )}
        </header>

        {screen === 'home' ? (
          <Home
            protocols={allProts}
            nHidden={hidden.length}
            h={homeH}
            patients={patients}
            today={todayIso()}
            patDirty={sigOf(patients) !== patExp}
            resume={
              state.resumable && !editProto
                ? { title: doc.title || 'Piano alimentare', patient: doc.patient.name }
                : null
            }
          />
        ) : view === 'pro' ? (
          <div className="work">
            <main className="canvas">
              {editProto && (
                <div className="proto-banner" role="status">
                  <div>
                    <b>Stai modificando un tuo protocollo</b>
                    <span>
                      {(userProts.find((x) => x.id === editProto.id) || editProto).name}. Le modifiche valgono solo se
                      le salvi.
                    </span>
                  </div>
                  <div className="pb-act">
                    <button className="btn primary" onClick={saveEditedProto} data-save-proto>
                      Salva protocollo
                    </button>
                    <button className="btn" onClick={exitEdit}>
                      Chiudi
                    </button>
                  </div>
                </div>
              )}
              <div className="docmeta">
                {doc.protocolId && (REG.protocols.find((p) => p.id === doc.protocolId) || {}).name && (
                  <span className="from">
                    Protocollo di partenza: {(REG.protocols.find((p) => p.id === doc.protocolId) || {}).name} · visibile
                    solo a te
                  </span>
                )}
                <input
                  className="doc-title"
                  value={doc.title}
                  aria-label="Titolo del piano"
                  placeholder="Titolo del piano"
                  onChange={(e) => edit(ops.setField(['title'], e.target.value), 'doc-title')}
                />
                {!editProto && (
                  <div className="pat">
                    <label>
                      <span>Paziente</span>
                      <input
                        value={doc.patient.name}
                        placeholder="Cognome Nome"
                        onChange={(e) => edit(ops.setField(['patient', 'name'], e.target.value), 'pat-name')}
                      />
                    </label>
                    <label>
                      <span>Data</span>
                      <input
                        type="date"
                        value={doc.patient.date || ''}
                        onChange={(e) => edit(ops.setField(['patient', 'date'], e.target.value), 'pat-date')}
                      />
                    </label>
                    {!doc.patient.date && (
                      <button className="btn tiny" onClick={() => edit(ops.setField(['patient', 'date'], todayIso()))}>
                        oggi
                      </button>
                    )}
                  </div>
                )}
              </div>
              {tip && (
                <div className="tip" role="note">
                  <b>Come si usa.</b> Scrivi nelle celle come in Excel: <kbd>Invio</kbd> passa alla riga successiva,
                  nella quantità puoi scrivere <i>150</i>, <i>2 cucchiai</i>, <i>1/2 tazza</i>. Trascina i blocchi dalla
                  maniglia <Ic n="grip" s={13} />, usa <b>+</b> tra i blocchi per aggiungerne.{' '}
                  <button
                    className="btn tiny"
                    onClick={() => {
                      setTip(false);
                      lsSet(LS.tip, 1);
                    }}
                  >
                    Ho capito
                  </button>
                </div>
              )}
              <Section
                id="sec-general"
                title="Parte generale"
                desc="Introduzione e indicazioni valide per tutto il piano. Compare all'inizio del PDF."
              >
                <BlockList
                  containerId="general"
                  blocks={doc.general}
                  scope="general"
                  emptyHint="Nessun testo iniziale."
                />
              </Section>
              <Section
                id="sec-plan"
                title="Piano alimentare"
                desc="Pasti, alternative, spuntini e testi liberi, in qualsiasi ordine."
                right={
                  <>
                    <button
                      className="btn tiny"
                      data-week-open
                      title="Distribuisce il piano sui 7 giorni con alimenti specifici, seguendo frequenze, grammature e pasti del protocollo"
                      disabled={gen}
                      onClick={() => (doc.week ? setView('week') : createWeek())}
                    >
                      <Ic n="calendar" s={13} /> {doc.week ? 'Piano settimanale' : 'Crea piano settimanale'}
                    </button>
                    <button
                      className="btn tiny"
                      data-similar
                      title="Rende simili calorie e proteine delle alternative di ogni pasto (es. le colazioni): regola le quantità in grammi delle opzioni rispetto all'opzione di riferimento"
                      onClick={() => {
                        const probe = JSON.parse(JSON.stringify(doc));
                        const r = equalizeAlts(db, probe);
                        edit((d) => {
                          equalizeAlts(db, d);
                        });
                        toast(
                          r.changed
                            ? `Alternative rese più simili in ${r.changed} ${r.changed === 1 ? 'pasto' : 'pasti'}: prima le calorie, poi le proteine (Ctrl+Z per annullare)`
                            : 'Le alternative sono già il più simili possibile',
                        );
                      }}
                    >
                      Alternative simili
                    </button>
                    <button
                      className="btn tiny"
                      title="Comprime tutti i blocchi: utile per riordinarli trascinandoli"
                      onClick={() => setFold((f) => ({ n: f.n + 1, v: true }))}
                    >
                      Comprimi tutto
                    </button>
                    <button className="btn tiny" onClick={() => setFold((f) => ({ n: f.n + 1, v: false }))}>
                      Espandi tutto
                    </button>
                  </>
                }
              >
                <BlockList containerId="plan" blocks={doc.plan} scope="plan" />
              </Section>
              <Section
                id="sec-notes"
                title="Note finali"
                desc="Facoltative: se ne scrivi, compaiono in fondo al PDF."
                right={
                  <>
                    <button className="btn tiny" data-notes-lib onClick={() => setNotesOpen(true)}>
                      <Ic n="plus" s={13} /> Note precompilate
                    </button>
                  </>
                }
              >
                <BlockList containerId="notes" blocks={doc.notes.blocks} scope="notes" emptyHint="Nessuna nota." />
              </Section>
            </main>
            <Summary doc={doc} calc={calc} />
          </div>
        ) : view === 'week' ? (
          <WeekView
            doc={doc}
            db={db}
            calc={calc}
            wdb={wdb}
            setWdb={setWdb}
            edit={edit}
            gen={gen}
            busy={busy}
            onGen={makeWeek}
            onRegram={regramWeekNow}
            onCreate={createWeek}
            onPdf={exportWeekPdf}
            setView={setView}
          />
        ) : (
          <div className="work patient">
            <div className="paper-wrap">
              <PatientDoc
                doc={{ ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } }}
                db={db}
                calc={calc}
                withGrams={withGrams}
                prac={prac}
              />
            </div>
            <aside className="p-side">
              <div className="sum-card">
                <span className="eyebrow">Esporta per il paziente</span>
                <p className="muted">
                  Questa è l'anteprima del PDF: contiene solo parte generale, alimenti con grammature o misure
                  casalinghe, testi e (se attive) le note finali. Calorie e valori nutrizionali non compaiono, a meno
                  che tu li attivi qui sotto.
                </p>
                <label className="switch">
                  <input type="checkbox" checked={withGrams} onChange={(e) => setWithGrams(e.target.checked)} />
                  <span className="sw" />
                  <span>Mostra i grammi accanto alle misure casalinghe</span>
                </label>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={!!doc.nutriMeals}
                    onChange={(e) => edit(ops.setField(['nutriMeals'], e.target.checked))}
                  />
                  <span className="sw" />
                  <span>Mostra calorie e valori nutrizionali accanto ai pasti</span>
                </label>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={!!doc.nutriTotal}
                    onChange={(e) => edit(ops.setField(['nutriTotal'], e.target.checked))}
                  />
                  <span className="sw" />
                  <span>Mostra il totale giornaliero</span>
                </label>
                <button className="btn primary big" onClick={exportPdf} disabled={busy}>
                  <Ic n="download" s={16} /> {busy ? 'Creo il PDF…' : 'Scarica il PDF'}
                </button>
                <button className="btn" onClick={() => setView('pro')}>
                  Torna alla vista professionista
                </button>
              </div>
            </aside>
          </div>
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
