// Programma principale: una sola barra con il menu (Profilo, Pazienti, Agenda, Libreria, Marketing, Fatturato), un solo elenco di
// pazienti, una cartella per paziente con dieta e allenamento, l'agenda degli appuntamenti (con Google Calendar). Le due parti
// (dieta, allenamento) girano in riquadri e ricevono comandi da qui; i dati stanno nell'archivio del browser (src/kv.js: IndexedDB,
// o localStorage se non disponibile).
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Ic, Avatar, Menu, MenuItem, MenuSep, ToastHost, toast, Confirm, cx } from './ui.jsx';
import { Brand, Setup } from './Setup.jsx';
import { Home, Folder, Library, PatientDialog } from './Pages.jsx';
import { AppMenu } from './AppMenu.jsx';
import { Profilo } from './Profilo.jsx';
import { Marketing } from './Marketing.jsx';
import { Fatturato } from './Fatturato.jsx';
import { Agenda } from './Agenda.jsx';
import { ApptDialog } from './agenda/Appuntamento.jsx';
import { connect as gConnect, onG, gState } from './agenda/sync.js';
import { apptIndex, nowStr, dayOf, todayStr } from './agenda.js';
import { studiosOf } from './marketing.js';
import { DataDialog, RestoreDialog, ConflictDialog, PasswordSaveDialog, PasswordOpenDialog } from './Data.jsx';
import { encryptText, decryptText, isProtected, cryptoReady } from './crypt.js';
import Tour, { tourSeen } from './Tour.jsx';
import Cestino from './Cestino.jsx';
import { UscitaDialog } from './Uscita.jsx';
import { sheetFileName } from '../../src/anamSheet.js';
import {
  K,
  DATA_KEYS,
  SYNC_KEYS,
  LIB_KEYS,
  reconcile,
  deriveList,
  searchPatients,
  splitName,
  createPatient,
  updatePatientFields,
  renamePatient,
  deletePatient,
  copyPlanTo,
  deleteDietPlan,
  deleteTrainPlan,
  exportPatientFile,
  buildBackup,
  markBackup,
  readBackupInfo,
  sigOfKeys,
  parseAnyFile,
  applyBackup,
  applyPatientFile,
  applyLegacy,
  undoRestore,
  readPrac,
  writePrac,
  legacyPrac,
  emptyPrac,
  readSettings,
  writeSettings,
  readFatt,
  writeFatt,
  setMkt,
  setMail,
  dropFoundStudio,
  planRecord,
  restorePlanFrom,
  renameStudio,
  readCustom,
  normStudios,
  readAgenda,
} from './data.js';
import { startCloud, syncNow, getCloud, onCloud, resolveConflict } from './cloud.js';
import { saveFile, saveMessage, toLocalData } from './host.js';
import { addFile, notifyMedia } from './media.js';
import {
  clean,
  joinName,
  normName,
  debounce,
  storageUsage,
  readJSON,
  lsRaw,
  lsRawSet,
  daysAgo,
  initials,
  withTimeout,
} from './util.js';
import { kv } from '../../src/kv.js';

const APP_SRC = { diet: 'diet/index.html?embed=1', train: 'train/index.html?embed=1' };
const APP_NAME = { diet: 'Dieta', train: 'Allenamento' };
const LIB_APP = {
  'diet-prot': ['diet', 'Protocolli di dieta'],
  'train-prot': ['train', 'Protocolli di allenamento'],
  foods: ['diet', 'Alimenti'],
  notes: ['diet', 'Note precompilate'],
  alts: ['diet', 'Alternative pronte'],
  exercises: ['train', 'Esercizi'],
};

// ---------------- ricerca nella barra (da tutte le schermate tranne l’elenco pazienti) ----------------
function TopSearch({ list, onOpen, onCreate, inputRef }) {
  const [v, setV] = useState('');
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const res = useMemo(() => (clean(v) ? searchPatients(list, v).slice(0, 6) : []), [list, v]);
  const box = useRef(null);
  useEffect(() => {
    const on = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, []);
  const pick = (id) => {
    setV('');
    setOpen(false);
    onOpen(id);
  };
  const key = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIdx((i) => Math.min(res.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (res[idx]) pick(res[idx].id);
      else if (clean(v)) {
        const s = splitName(v);
        setV('');
        setOpen(false);
        onCreate(s);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      e.target.blur();
    }
  };
  return (
    <div className="tsearch" ref={box} data-topsearch>
      <Ic n="search" s={15} />
      <input
        ref={inputRef}
        value={v}
        onChange={(e) => {
          setV(e.target.value);
          setOpen(true);
          setIdx(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={key}
        placeholder="Cerca paziente…"
        aria-label="Cerca paziente"
        autoComplete="off"
        spellCheck={false}
      />
      <kbd>Ctrl K</kbd>
      {open && clean(v) && (
        <div className="tsearch-pop" role="listbox">
          {res.map((p, i) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={i === idx}
              className={cx('ts-it', i === idx && 'on')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p.id)}
            >
              <Avatar text={initials(p.full)} size={26} /> <span>{p.full}</span>
            </button>
          ))}
          {!res.length && (
            <button
              type="button"
              className="ts-it on"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const s = splitName(v);
                setV('');
                setOpen(false);
                onCreate(s);
              }}
            >
              <Ic n="plus" s={15} /> <span>Crea «{clean(v)}»</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------- riquadri delle due parti ----------------
function Stage({ show, mounted, gen, frames, label }) {
  return (
    <div className={cx('stage', show && 'on')} data-stage={show || ''}>
      {['diet', 'train'].map((a) =>
        mounted[a] ? (
          <iframe
            key={a + gen}
            ref={(el) => {
              if (el) frames.current[a] = el;
            }}
            className={cx(show === a && 'on')}
            src={APP_SRC[a]}
            title={APP_NAME[a]}
            allow="clipboard-write"
            data-app={a}
          />
        ) : null,
      )}
      {show && <span className="sr-only">{label}</span>}
    </div>
  );
}

export default function App() {
  const [boot, setBoot] = useState('loading'); // loading | conflict | ready
  const [gen, setGen] = useState(0); // cambia quando i riquadri vanno ricaricati
  const [tick, setTick] = useState(0);
  const [page, setPage] = useState({ name: 'home' }); // home | folder{id} | lib | app{app, id?, lib?, intent} | profile | agenda | mkt | fatt
  const [q, setQ] = useState('');
  const [prac, setPrac] = useState(() => readPrac());
  const [fatt, setFatt] = useState(() => readFatt());
  const [setupDone, setSetupDone] = useState(() => lsRaw(K.setup) === '1');
  const configured = setupDone || !!(prac && clean(prac.name)); // il nome è già scritto (anche arrivato dal programma su un altro dispositivo)
  const [cloud, setCloud] = useState(getCloud());
  const [dlg, setDlg] = useState(null); // {t:'prac'|'data'|'new'|'edit'|'restore', ...}
  const [ask, setAsk] = useState(null);
  const [tour, setTour] = useState(null);
  const [mounted, setMounted] = useState({ diet: false, train: false });
  const [dirty, setDirty] = useState({ data: false, lib: false, usage: { used: 0, pct: 0 } });
  const [undo, setUndo] = useState(() => {
    const u = readJSON(K.undo, null);
    return u && u.at && Date.now() - u.at < 48 * 3600e3 ? { at: u.at } : null;
  });
  const [hideBanner, setHideBanner] = useState(false);
  const homeInput = useRef(null);
  const topInput = useRef(null);
  const fileInput = useRef(null);
  const frames = useRef({});
  const readyRef = useRef({});
  const waiters = useRef({});
  const pageRef = useRef(page);
  pageRef.current = page;
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  // ---------- dati ----------
  const bump = useMemo(() => debounce(() => setTick((t) => t + 1), 120), []);
  const list = useRef([]);
  const lst = useMemo(() => {
    if (boot !== 'ready') return list.current;
    if (page.name === 'app') return list.current;
    list.current = deriveList();
    return list.current;
  }, [tick, page.name, boot]); // eslint-disable-line react-hooks/exhaustive-deps
  const scheduleSync = useMemo(
    () =>
      debounce(() => {
        syncNow();
      }, 2500),
    [],
  );
  const afterOwnWrite = useCallback(() => {
    setTick((t) => t + 1);
    scheduleSync();
  }, [scheduleSync]);

  useEffect(() => onCloud(setCloud), []);
  // agenda aggiornata da Google Calendar (prenotazioni collegate, appuntamenti spostati): si ridisegnano elenco e cartelle
  const gDataV = useRef(gState().dataV);
  useEffect(
    () =>
      onG((g) => {
        if (g.dataV !== gDataV.current) {
          gDataV.current = g.dataV;
          setPrac(readPrac()); // calendari abbinati agli studi alla prima connessione
          setTick((t) => t + 1);
        }
      }),
    [],
  );

  // ---------- collegamento con le due parti ----------
  const whenReady = (app) =>
    readyRef.current[app]
      ? Promise.resolve(true)
      : new Promise((res) => {
          (waiters.current[app] = waiters.current[app] || []).push(res);
          setTimeout(() => res(false), 25000);
        });
  const callApp = useCallback(async (app, name, ...args) => {
    if (!mountedRef.current[app]) return undefined;
    if (!(await whenReady(app))) return undefined;
    try {
      const w = frames.current[app] && frames.current[app].contentWindow;
      return await w.__studioApp.call(name, ...args);
    } catch (e) {
      return undefined;
    }
  }, []);
  const flushAll = useCallback(async () => {
    for (const a of ['diet', 'train']) if (mountedRef.current[a] && readyRef.current[a]) await callApp(a, 'flush');
  }, [callApp]);
  // chiude i piani aperti nelle due parti, dopo averli salvati (prima di cambiare i dati dei pazienti)
  const closeOpenPlans = useCallback(async () => {
    for (const a of ['diet', 'train'])
      if (mountedRef.current[a] && readyRef.current[a]) {
        await callApp(a, 'flush');
        await callApp(a, 'chooser', null);
      }
  }, [callApp]);
  // Prima di cambiare la libreria o i pazienti dall'esterno (ripristino, annulla, libreria trovata nel programma) le due parti
  // vengono chiuse dopo aver salvato: così nessuna delle due può riscrivere un dato vecchio mentre lo sostituiamo.
  const unloadApps = useCallback(async () => {
    await closeOpenPlans();
    readyRef.current = {};
    setMounted({ diet: false, train: false });
    await new Promise((r) => setTimeout(r, 150));
  }, [closeOpenPlans]);
  // ...e poi si rimettono se la schermata attuale le mostra (le altre si caricano quando servono)
  const remountApps = useCallback(() => {
    const p = pageRef.current;
    if (p.name === 'app') setMounted((m) => ({ ...m, [p.app]: true }));
    setGen((g) => g + 1);
  }, []);

  const searchFocus = useCallback(() => {
    const el = pageRef.current.name === 'home' ? homeInput.current : topInput.current;
    if (el) {
      el.focus();
      el.select && el.select();
    }
  }, []);
  const openSettings = useCallback(() => {
    go({ name: 'profile' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // ogni PDF salvato resta anche nella cartella del paziente (studio/src/media.js, solo su questo dispositivo): il paziente è quello
  // aperto, altrimenti quello il cui nome compare nel nome del file. Si conserva anche se poi il salvataggio sul computer è annullato.
  const keepPdf = async (filename, data, kind) => {
    try {
      if (!/\.pdf$/i.test(filename || '')) return;
      const pg = pageRef.current;
      let pid = pg.id && list.current.some((x) => x.id === pg.id) ? pg.id : null;
      if (!pid) {
        const fk = normName(String(filename).replace(/[-_.]+/g, ' '));
        const hit = list.current
          .filter((x) => x.key && fk.includes(x.key))
          .sort((a, b) => b.key.length - a.key.length)[0];
        pid = hit ? hit.id : null;
      }
      if (!pid) return;
      const app = kind || (pg.name === 'app' ? pg.app : null);
      let planId = null;
      if (app === 'diet' || app === 'train') {
        const w = await callApp(app, 'where');
        planId = (w && (app === 'diet' ? w.planId : w.plan)) || null;
      }
      const bytes = await toLocalData(data);
      await addFile(pid, filename, new Blob([bytes], { type: 'application/pdf' }), { kind: app || 'altro', planId });
      notifyMedia(pid);
    } catch (e) {
      /* l'archivio è un di più: il salvataggio del file va avanti lo stesso */
    }
  };
  // anamnesi in PDF (solo i campi compilati): la crea la parte «dieta» (ha già il PDF e l'intestazione dello studio), la salva questa pagina
  const anamPdf = useCallback(
    async (args) => {
      try {
        if (!mountedRef.current.diet) {
          setMounted((m) => ({ ...m, diet: true }));
          await new Promise((r) => setTimeout(r, 120));
        }
        const blob = await callApp('diet', 'anamPdf', args);
        if (!blob) {
          toast('Non riesco a creare il PDF adesso: riprova tra un momento', { tone: 'bad' });
          return;
        }
        const fn = sheetFileName(args && args.name).replace(/\.xlsx$/, '.pdf');
        await keepPdf(fn, blob, 'anam');
        await saveFile(fn, blob);
        toast('Anamnesi salvata (PDF)');
      } catch (e) {
        toast(saveMessage(e), { tone: 'bad' });
      }
    },
    [callApp],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  // relazione per il paziente (PDF con i grafici scelti): la crea la parte «dieta» (ha pdfmake e l'intestazione dello studio), la salva questa pagina
  const measReportPdf = useCallback(
    async (args) => {
      try {
        if (!mountedRef.current.diet) {
          setMounted((m) => ({ ...m, diet: true }));
          await new Promise((r) => setTimeout(r, 120));
        }
        const { file, ...rest } = args;
        const blob = await callApp('diet', 'measReport', rest);
        if (!blob) {
          toast('Non riesco a creare il PDF adesso: riprova tra un momento', { tone: 'bad' });
          return;
        }
        await keepPdf(file || 'Percorso.pdf', blob, 'report');
        await saveFile(file || 'Percorso.pdf', blob);
        toast('Relazione salvata (PDF)');
      } catch (e) {
        toast(saveMessage(e), { tone: 'bad' });
      }
    },
    [callApp],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  // foglio Excel dell'anamnesi (dati, percentuali e grafici): lo costruisce la pagina, qui si salva
  const exportAnamSheet = useCallback(async (filename, bytes) => {
    try {
      await saveFile(filename, bytes);
      toast('Foglio Excel salvato');
    } catch (e) {
      toast(saveMessage(e), { tone: 'bad' });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // oggetto che le due parti trovano in window.parent.__studioHost
  useEffect(() => {
    window.__studioHost = {
      saveFile: async (filename, data) => {
        await keepPdf(filename, data);
        return saveFile(filename, data);
      },
      ready: (app) => {
        readyRef.current[app] = true;
        (waiters.current[app] || []).forEach((f) => f(true));
        waiters.current[app] = [];
      },
      openSettings: () => openSettings(),
      // la dieta e le schede rimandano qui («Compila l'anamnesi»): si apre la scheda Anamnesi della cartella di quel paziente
      openAnamnesi: (name) => {
        const p = list.current.find((x) => x.key === normName(name));
        if (p) go({ name: 'folder', id: p.id, tab: 'anam', n: Date.now() });
      },
      focusSearch: () => {
        if (pageRef.current.name === 'app') go({ name: 'home' }).then(() => setTimeout(searchFocus, 60));
        else searchFocus();
      },
      event: (app, name) => {
        if (name === 'foods-closed' || name === 'exercises-closed') {
          const p = pageRef.current;
          if (p.name === 'app' && p.lib) go({ name: 'lib' });
        }
      },
    };
    return () => {
      delete window.__studioHost;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- avvio ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      reconcile();
      let r = 'none';
      try {
        r = await withTimeout(startCloud(), 30000, 'avvio');
      } catch (e) {
        r = 'unavailable';
      }
      if (!alive) return;
      setTick((t) => t + 1);
      setPrac(readPrac());
      setBoot(r === 'conflict' ? 'conflict' : 'ready');
    })();
    return () => {
      alive = false;
    };
  }, []);

  // ---------- salvataggio non riuscito (spazio del browser esaurito): avviso, al massimo uno al minuto ----------
  useEffect(() => {
    let last = 0;
    return kv.onError(() => {
      if (Date.now() - last < 60000) return;
      last = Date.now();
      toast('Il browser non è riuscito a salvare le ultime modifiche: salva subito una copia (file).', { tone: 'bad' });
    });
  }, []);

  // ---------- modifiche ai dati fatte da altre pagine (le due parti) ----------
  useEffect(() => {
    const on = (e) => {
      const k = e.key;
      if (k === null) {
        bump();
        scheduleSync();
        return;
      }
      if (DATA_KEYS.includes(k)) bump();
      if (SYNC_KEYS.includes(k)) scheduleSync();
      if (k === K.prac) setPrac(readPrac());
      if (k === K.fatt) setFatt(readFatt());
    };
    const hide = () => {
      if (document.visibilityState === 'hidden') scheduleSync.now();
    };
    const off = kv.onChange(on);
    document.addEventListener('visibilitychange', hide);
    return () => {
      off();
      document.removeEventListener('visibilitychange', hide);
    };
  }, [bump, scheduleSync]);

  // copie di sicurezza: «modifiche non ancora salvate in un file»
  useEffect(() => {
    if (boot !== 'ready' || page.name === 'app') return undefined;
    const t = setTimeout(() => {
      const info = readBackupInfo();
      setDirty({
        data: sigOfKeys(DATA_KEYS) !== (info.data && info.data.sig) && lsRaw(K.pats) != null,
        lib: sigOfKeys(LIB_KEYS) !== (info.lib && info.lib.sig) && !!LIB_KEYS.some((k) => lsRaw(k)),
        usage: storageUsage(),
      });
    }, 700);
    return () => clearTimeout(t);
  }, [tick, page.name, dlg && dlg.t, boot]);

  // ---------- scorciatoia Ctrl/Cmd+K ----------
  useEffect(() => {
    const f = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k') {
        e.preventDefault();
        searchFocus();
      }
    };
    window.addEventListener('keydown', f, true);
    return () => window.removeEventListener('keydown', f, true);
  }, [searchFocus]);

  // ---------- navigazione ----------
  // uscendo da un piano «in sospeso» si chiede se salvarlo, lasciarlo in lavorazione o uscire senza salvare (Uscita.jsx).
  // enterRef: i piani com'erano entrando in dieta o allenamento, per tornare indietro con «Esci senza salvare».
  const enterRef = useRef(null);
  const openPlanStatus = useCallback(async () => {
    const pg = pageRef.current;
    if (pg.name !== 'app' || pg.lib || !mountedRef.current[pg.app] || !readyRef.current[pg.app]) return null;
    await callApp(pg.app, 'flush');
    const w = await callApp(pg.app, 'where');
    const planId = pg.app === 'diet' ? (w && w.screen === 'work' && !w.editProto ? w.planId : null) : w && w.plan;
    if (!planId) return null;
    const now = planRecord(pg.app, planId);
    if (!now || !now.draft) return null;
    const enter = enterRef.current && enterRef.current.app === pg.app ? enterRef.current.raw : undefined;
    const before = enter === undefined ? now : planRecord(pg.app, planId, enter);
    return {
      app: pg.app,
      planId,
      isNew: !before,
      wasDraft: !!(before && before.draft),
      label:
        (pg.app === 'diet' ? now.label : now.protocolName) || (pg.app === 'diet' ? 'Piano alimentare' : 'Programma'),
      who: now.who,
      enter,
      canDiscard: enter !== undefined,
    };
  }, [callApp]);
  const leaveGuard = useCallback(
    async (to) => {
      const st = await openPlanStatus();
      if (!st) return true;
      if (
        to &&
        to.name === 'app' &&
        to.app === st.app &&
        to.intent &&
        to.intent.t === 'open' &&
        to.intent.planId === st.planId
      )
        return true; // resti sullo stesso piano
      const choice = await new Promise((res) => setDlg({ t: 'leave', st, res }));
      setDlg(null);
      if (choice === 'stay') return false;
      if (choice === 'save') {
        if (await callApp(st.app, 'settle')) toast(st.app === 'diet' ? 'Piano salvato' : 'Programma salvato');
      } else if (choice === 'discard' && st.enter !== undefined) {
        // chiude il piano nella parte e aspetta che sia chiuso davvero (altrimenti il salvataggio successivo lo riscriverebbe),
        // poi si torna alla versione di prima
        await callApp(st.app, 'chooser', null);
        for (let i = 0; i < 40; i++) {
          const w = await callApp(st.app, 'where');
          const open = st.app === 'diet' ? w && w.screen === 'work' : w && w.plan;
          if (!open) break;
          await new Promise((r) => setTimeout(r, 25));
        }
        const r = restorePlanFrom(st.app, st.planId, st.enter);
        toast(
          r === 'removed' ? 'Piano nuovo eliminato senza salvarlo' : 'Uscito senza salvare: il piano è tornato com’era',
        );
      } else if (choice === 'keep')
        toast('Lasciato in lavorazione: lo trovi nella cartella e nell’elenco dei pazienti');
      setTick((t) => t + 1);
      return true;
    },
    [openPlanStatus, callApp],
  );
  const go = useCallback(
    async (to) => {
      if (!(await leaveGuard(to))) return false;
      await flushAll();
      if (to.name === 'app' && !to.lib)
        enterRef.current = { app: to.app, raw: lsRaw(to.app === 'diet' ? K.diet : K.train) };
      if (to.name === 'app') setMounted((m) => (m[to.app] ? m : { ...m, [to.app]: true }));
      setPage(to);
      setTimeout(() => {
        const el = document.querySelector('main.page');
        if (el) el.scrollTop = 0;
      }, 0);
      return true;
    },
    [flushAll, leaveGuard],
  );
  const patientOf = (id) => lst.find((p) => p.id === id) || null;
  const openFolder = (id) => {
    setQ('');
    go({ name: 'folder', id });
  };
  const newPlan = (id, app) => go({ name: 'app', app, id, intent: { t: 'chooser' } });
  const nextPlan = (id, app) => go({ name: 'app', app, id, intent: { t: 'next' } });
  const openPlan = (id, app, planId, view) => go({ name: 'app', app, id, intent: { t: 'open', planId, view } });
  // passaggio rapido fra le parti del paziente aperto: apre l'ultimo piano, o la scelta del nuovo se non ce n'è ancora
  const jump = (id, what) => {
    if (what === 'anam') return go({ name: 'folder', id, tab: 'anam', n: Date.now() });
    const p = patientOf(id);
    const app = what;
    const rows = (app === 'diet' ? p && p.dPlans : p && p.tPlans) || [];
    const last = [...rows].sort((a, b) =>
      String(b.savedAt || b.date || '').localeCompare(String(a.savedAt || a.date || '')),
    )[0];
    return last ? openPlan(id, app, last.id) : newPlan(id, app);
  };
  const openLib = (tile) => {
    const [app] = LIB_APP[tile];
    go({
      name: 'app',
      app,
      lib: tile,
      intent: {
        t:
          tile === 'foods'
            ? 'foods'
            : tile === 'notes'
              ? 'notes'
              : tile === 'alts'
                ? 'alts'
                : tile === 'exercises'
                  ? 'exercises'
                  : 'library',
      },
    });
  };

  // comandi alle parti quando si entra in una schermata che le mostra; le altre vengono nascoste
  useEffect(() => {
    if (boot !== 'ready') return undefined;
    let dead = false;
    (async () => {
      const apps = ['diet', 'train'];
      if (page.name !== 'app') {
        for (const a of apps) if (mountedRef.current[a] && readyRef.current[a]) callApp(a, 'visible', false);
        return;
      }
      const other = page.app === 'diet' ? 'train' : 'diet';
      if (mountedRef.current[other] && readyRef.current[other]) callApp(other, 'visible', false);
      const p = page.id ? lst.find((x) => x.id === page.id) : null;
      const who = p ? { surname: p.surname, name: p.first, full: p.full } : null;
      const forDiet = who ? { name: who.full } : null;
      const arg = page.app === 'diet' ? forDiet : who;
      const it = page.intent || { t: 'chooser' };
      if (it.t === 'chooser' || it.t === 'library') await callApp(page.app, 'chooser', arg);
      else if (it.t === 'open') {
        const ok = await callApp(page.app, 'open', it.planId, it.view);
        if (!ok) await callApp(page.app, 'chooser', arg);
      } else if (it.t === 'next') {
        const ok = await callApp(page.app, 'next', page.app === 'diet' ? who && who.full : who);
        if (!ok) await callApp(page.app, 'chooser', arg);
      } else if (it.t === 'foods') {
        await callApp(page.app, 'chooser', null);
        await callApp(page.app, 'foods');
      } else if (it.t === 'notes' || it.t === 'alts') {
        await callApp(page.app, 'chooser', null);
        await callApp(page.app, it.t);
      } else if (it.t === 'exercises') {
        await callApp(page.app, 'chooser', null);
        await callApp(page.app, 'exercises');
      }
      if (!dead) callApp(page.app, 'visible', true);
    })();
    return () => {
      dead = true;
    };
  }, [page, boot, gen]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- agenda ----------
  // finestra del nuovo appuntamento (o della modifica): si apre da ogni pagina; collega Google Calendar se non l'ha già fatto
  const openAppt = (init) => {
    if (gState().status === 'idle') gConnect();
    setDlg({ t: 'appt', init: init || {} });
  };
  // cartella creata al volo dall'agenda (nuovo paziente di una prima visita o di una prenotazione)
  const quickPatient = (nm) => {
    const r = createPatient(nm || {});
    if (!r.ok) return r;
    afterOwnWrite();
    const p = deriveList().find((x) => x.id === r.id);
    if (!r.existed) toast(`Cartella creata: ${p ? p.full : ''}`);
    return { ...r, full: p ? p.full : '' };
  };
  const agendaNow = useMemo(() => {
    const ag = readAgenda();
    const today = todayStr();
    return {
      by: apptIndex(ag.appts, nowStr()).next, // prossimo appuntamento di ogni paziente
      today: ag.appts.filter((a) => dayOf(a.start) === today && a.status !== 'cancelled').length,
    };
  }, [lst, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- azioni sui pazienti ----------
  const onCreate = (nm) =>
    setDlg({ t: 'new', initial: nm && (nm.surname || nm.first) ? { surname: nm.surname, first: nm.first } : {} });
  const doCreate = (v) => {
    const r = createPatient(v);
    setDlg(null);
    if (!r.ok) return;
    afterOwnWrite();
    toast(r.existed ? 'Esiste già: ho aperto la sua cartella' : 'Cartella creata');
    openFolder(r.id);
  };
  const doEdit = async (p, v) => {
    const changed =
      normName(joinName(v.surname, v.first)) !== p.key || clean(v.surname) !== p.surname || clean(v.first) !== p.first;
    if (changed) {
      await closeOpenPlans();
      const r = renamePatient(p.id, v);
      if (!r.ok) {
        toast(r.reason === 'exists' ? 'Esiste già un paziente con questo nome' : 'Scrivi almeno il cognome o il nome', {
          tone: 'bad',
        });
        return;
      }
    }
    if (clean(v.contact) !== clean(p.contact)) updatePatientFields(p.id, { contact: clean(v.contact) });
    setDlg(null);
    afterOwnWrite();
    toast('Dati aggiornati');
  };
  const doDelete = (p) =>
    setAsk({
      title: `Eliminare ${p.full}?`,
      danger: true,
      yes: 'Elimina definitivamente',
      body: (
        <>
          <p className="para">
            Verranno eliminati dal dispositivo l’anagrafica, {p.dPlans.length}{' '}
            {p.dPlans.length === 1 ? 'piano alimentare' : 'piani alimentari'} e {p.tPlans.length}{' '}
            {p.tPlans.length === 1 ? 'programma di allenamento' : 'programmi di allenamento'}
            {readAgenda().appts.some((a) => a.pid === p.id)
              ? ', con i suoi appuntamenti in agenda (in Google Calendar restano: se serve, cancellali da lì)'
              : ''}
            . L’operazione non si può annullare.
          </p>
          <p className="hint">
            Se vuoi conservarli, chiudi questa finestra e usa prima «Salva la cartella in un file».
          </p>
        </>
      ),
      onYes: async () => {
        await closeOpenPlans();
        deletePatient(p.id);
        setPage({ name: 'home' });
        afterOwnWrite();
        toast('Paziente eliminato');
      },
    });
  const doDeletePlan = (p, app, id) =>
    setAsk({
      title: app === 'diet' ? 'Eliminare il piano alimentare?' : 'Eliminare il programma di allenamento?',
      danger: true,
      yes: 'Elimina',
      body:
        'Il piano va nel cestino: lo puoi ripristinare nella cartella di ' +
        p.full +
        ' per 15 giorni, poi si cancella definitivamente.',
      onYes: async () => {
        await closeOpenPlans();
        if (app === 'diet') deleteDietPlan(p.pz.id, id);
        else deleteTrainPlan(id);
        afterOwnWrite();
        toast('Spostato nel cestino (15 giorni)');
      },
    });
  // password delle copie con dati dei pazienti: solo in memoria, finché la pagina resta aperta (null = non ancora chiesta)
  const pwdRef = useRef(null);
  // salva un file con dati sanitari: con la password di questa sessione, oppure la chiede prima (o salva in chiaro se lo scegli)
  const saveHealthFile = (f, after) => {
    const go = async (pwd) => {
      try {
        const text = pwd
          ? await encryptText(f.text, pwd, { kind: f.kind || 'data', savedAt: new Date().toISOString() })
          : f.text;
        const name = pwd ? f.name.replace(/\.json$/, '-protetta.json') : f.name;
        await saveFile(name, text);
        if (after) after(!!pwd);
      } catch (e) {
        toast(saveMessage(e), { tone: 'bad' });
      }
    };
    if (pwdRef.current || !cryptoReady()) {
      go(pwdRef.current);
      return;
    }
    setDlg({
      t: 'pwd-save',
      go: (pwd) => {
        if (pwd) pwdRef.current = pwd;
        setDlg(null);
        go(pwd);
      },
    });
  };
  const doCopyPlan = async (app, planId, destId) => {
    await closeOpenPlans();
    const name = copyPlanTo(app, planId, destId);
    afterOwnWrite();
    toast(
      name ? `Copiato nella cartella di ${name} (in sospeso)` : 'Copia non riuscita',
      name ? undefined : { tone: 'bad' },
    );
  };
  const doExportPatient = (p) => {
    const f = exportPatientFile(p.id);
    if (!f) return;
    saveHealthFile({ ...f, kind: 'patient' }, (prot) =>
      toast(prot ? 'Cartella salvata in un file protetto da password' : 'Cartella salvata in un file'),
    );
  };

  // ---------- profilo, copie di sicurezza, file ----------
  // profilo: si salva da solo mentre scrivi (pagina «Profilo»)
  const saveProfile = (v) => {
    writePrac(v);
    lsRawSet(K.setup, '1');
    setSetupDone(true);
    setPrac(readPrac());
    afterOwnWrite();
  };
  // nuovo studio scritto nell'anamnesi di un paziente: entra anche nel Profilo
  const addStudio = (name) => {
    const cur = readPrac() || emptyPrac();
    const studios = normStudios([...(cur.studios || []), { name }]);
    if (studios.length === (cur.studios || []).length) return;
    writePrac({ ...cur, studios });
    setPrac(readPrac());
    afterOwnWrite();
    toast(`«${clean(name)}» aggiunto ai tuoi studi (Profilo)`);
  };
  const doRenameStudio = (a, b) => {
    const n = renameStudio(a, b);
    if (n) afterOwnWrite();
    return n;
  };
  const doSetMkt = (id, patch) => {
    setMkt(id, patch);
    afterOwnWrite();
  };
  const saveFatt = (f) => {
    writeFatt(f);
    setFatt(readFatt());
    setTick((t) => t + 1);
  };
  const finishSetup = async (v, cloudOn) => {
    writePrac(v);
    writeSettings({ cloud: cloudOn });
    lsRawSet(K.setup, '1');
    setSetupDone(true);
    setPrac(readPrac());
    if (!cloudOn) startCloud();
    else scheduleSync.now();
    setTick((t) => t + 1);
  };
  const skipSetup = () => {
    lsRawSet(K.setup, '1');
    setSetupDone(true);
  };

  const doSave = async (kind) => {
    const f = buildBackup(kind);
    const done = (prot) => {
      markBackup(kind);
      setTick((t) => t + 1);
      setDirty((d) => ({ ...d, data: kind === 'library' ? d.data : false, lib: kind === 'data' ? d.lib : false }));
      toast(prot ? 'Copia salvata e protetta da password' : 'Copia salvata');
    };
    if (kind !== 'library') {
      saveHealthFile({ ...f, kind }, done);
      return;
    } // pazienti e copia completa: dati sanitari
    try {
      await saveFile(f.name, f.text);
      done(false);
    } catch (e) {
      toast(saveMessage(e), { tone: 'bad' });
    }
  };
  const openProtected = async (name, text, pwd) => {
    setDlg({ t: 'pwd-open', name, text, busy: true });
    try {
      const plain = await decryptText(text, pwd);
      pwdRef.current = pwdRef.current || pwd;
      setDlg({ t: 'restore', name, parsed: parseAnyFile(plain) });
    } catch (e) {
      setDlg({ t: 'pwd-open', name, text, error: 'Password sbagliata (o file rovinato). Riprova.' });
    }
  };
  const readFile = (file) => {
    const r = new FileReader();
    r.onload = () => {
      const text = String(r.result);
      if (isProtected(text)) setDlg({ t: 'pwd-open', name: file.name, text });
      else setDlg({ t: 'restore', name: file.name, parsed: parseAnyFile(text) });
    };
    r.onerror = () => toast('Non riesco a leggere il file', { tone: 'bad' });
    r.readAsText(file);
  };
  const doRestore = async (parsed, opt) => {
    await unloadApps();
    let msg = 'Fatto';
    let canUndo = false;
    if (parsed.type === 'backup') {
      const r = applyBackup(parsed.data, opt);
      if (!r.ok) {
        remountApps();
        toast('Nel file non c’è niente da ripristinare', { tone: 'bad' });
        return;
      }
      msg = 'Copia ripristinata';
      canUndo = !!r.undo;
    } else if (parsed.type === 'patient') msg = `Cartella di ${applyPatientFile(parsed.file)} aggiunta`;
    else {
      applyLegacy(parsed);
      msg = 'Cartelle aggiunte';
    }
    setDlg(null);
    setUndo(canUndo ? { at: Date.now() } : null);
    remountApps();
    setTick((t) => t + 1);
    setPrac(readPrac());
    setFatt(readFatt());
    scheduleSync.now();
    toast(msg, canUndo ? { action: { label: 'Annulla', run: doUndo } } : undefined);
  };
  const doUndo = async () => {
    await unloadApps();
    const ok = undoRestore();
    if (ok) {
      setUndo(null);
      setTick((t) => t + 1);
      setPrac(readPrac());
      setFatt(readFatt());
      scheduleSync.now();
      toast('Ripristino annullato');
    }
    remountApps();
  };
  // (ri)collega la libreria al programma: se nel programma c'è una libreria più recente viene scaricata qui
  const connectCloud = async () => {
    await unloadApps();
    const r = await startCloud();
    if (r === 'pulled') {
      setPrac(readPrac());
      setTick((t) => t + 1);
    }
    remountApps();
  };
  const setCloudOn = async (on) => {
    writeSettings({ cloud: on });
    if (on) await connectCloud();
    else await startCloud();
  };
  const retryCloud = () => connectCloud();
  const chooseConflict = async (choice) => {
    if (choice === 'cloud') await unloadApps();
    const ok = await resolveConflict(choice);
    if (ok && choice === 'cloud') {
      setPrac(readPrac());
      setTick((t) => t + 1);
    }
    if (choice === 'cloud') remountApps();
    if (boot === 'conflict') {
      setTick((t) => t + 1);
      setBoot('ready');
    }
  };

  // ---------- guida ----------
  const pageTour = ['home', 'folder', 'lib', 'profile', 'agenda', 'mkt', 'fatt'].includes(page.name) ? page.name : null;
  useEffect(() => {
    if (boot !== 'ready' || !configured || !pageTour || tour || dlg || tourSeen(pageTour)) return undefined;
    const t = setTimeout(() => setTour(pageTour), 700);
    return () => clearTimeout(t);
  }, [pageTour, boot, configured, !!dlg]); // eslint-disable-line react-hooks/exhaustive-deps
  const guide = () => {
    if (page.name === 'app') callApp(page.app, 'guide');
    else if (pageTour) setTour(pageTour);
  };

  // ---------- disegno ----------
  if (boot === 'loading')
    return (
      <div className="splash">
        <Brand s={46} />
        <p>Carico il programma e la tua libreria…</p>
      </div>
    );
  if (boot === 'conflict')
    return (
      <div className="splash">
        <Brand s={46} />
        <ConflictDialog at={cloud.conflict && cloud.conflict.cloudAt} onChoose={chooseConflict} />
        <ToastHost />
      </div>
    );
  if (!configured)
    return (
      <>
        <Setup initial={prac || legacyPrac() || emptyPrac()} cloudPossible onDone={finishSetup} onSkip={skipSetup} />
        <ToastHost />
      </>
    );

  const cur = page.id ? patientOf(page.id) : null;
  const lastBackup = readBackupInfo();
  const dataOld = !lastBackup.data || daysAgo(lastBackup.data.at) >= 7;
  const warnData = dirty.data && dataOld && lst.length > 0;
  const noName = !(prac && clean(prac.name));
  const stageShow = page.name === 'app' ? page.app : null;
  const inApp = page.name === 'app';
  const crumb = inApp ? (page.lib ? LIB_APP[page.lib][1] : APP_NAME[page.app]) : '';
  // sezione del menu in cui sei (anche dentro una cartella o un piano)
  const section =
    page.name === 'lib' || (inApp && page.lib)
      ? 'lib'
      : ['profile', 'agenda', 'mkt', 'fatt', 'trash'].includes(page.name)
        ? page.name
        : 'home';
  const custom = readCustom();
  // nell'anamnesi si scelgono solo gli studi del Profilo (più «Online» se attivo): nessuno studio preimpostato né preso da altri pazienti
  const studioNames = studiosOf(prac).map((x) => x.name);

  return (
    <div className="shell" data-page-name={page.name}>
      <header className="sbar">
        <AppMenu
          section={section}
          warnData={warnData}
          onGo={(id) => go({ name: id })}
          onData={() => setDlg({ t: 'data' })}
          onGuide={guide}
        />
        {cur && (page.name === 'folder' || (inApp && !page.lib)) && (
          <div className="pjump" role="group" aria-label={`Passa a: ${cur.full}`}>
            {[
              ['anam', 'Anamnesi', 'user'],
              ['diet', 'Dieta', 'leaf'],
              ['train', 'Allenamento', 'dumbbell'],
            ].map(([k, l, ic]) => (
              <button
                type="button"
                key={k}
                data-jump={k}
                aria-pressed={(k === 'anam' && page.name === 'folder') || (inApp && page.app === k)}
                className={cx('pj', ((k === 'anam' && page.name === 'folder') || (inApp && page.app === k)) && 'on')}
                onClick={() => jump(cur.id, k)}
              >
                <Ic n={ic} s={14} />
                <span>{l}</span>
              </button>
            ))}
          </div>
        )}
        {inApp && (
          <div className="crumb" aria-label="Dove sei">
            {cur ? (
              <>
                <button
                  type="button"
                  className="crumb-b"
                  onClick={() => go({ name: 'folder', id: cur.id, tab: page.app, n: Date.now() })}
                  data-crumb-folder
                  title={page.app === 'diet' ? 'Torna alle diete del paziente' : 'Torna agli allenamenti del paziente'}
                >
                  <Ic n="left" s={14} /> {cur.full}
                </button>
                <span className="crumb-sep">/</span>
                <b>{crumb}</b>
              </>
            ) : (
              <>
                <button type="button" className="crumb-b" onClick={() => go({ name: 'lib' })} data-crumb-lib>
                  <Ic n="left" s={14} /> Libreria
                </button>
                <span className="crumb-sep">/</span>
                <b>{crumb}</b>
              </>
            )}
          </div>
        )}
        <span className="sp" />
        {page.name !== 'home' && <TopSearch list={lst} onOpen={openFolder} onCreate={onCreate} inputRef={topInput} />}
        {page.name !== 'agenda' && (
          <button
            type="button"
            className="btn ghost nav-agenda"
            onClick={() => go({ name: 'agenda' })}
            title="Agenda: appuntamenti, visite e controlli"
            data-nav="agenda"
          >
            <Ic n="calendar" s={15} />
            <span className="hide-s">Agenda</span>
            {agendaNow.today > 0 && (
              <small className="nb" title="Appuntamenti di oggi">
                {agendaNow.today}
              </small>
            )}
          </button>
        )}
        <button
          type="button"
          className="btn ghost"
          onClick={guide}
          disabled={page.name === 'app' ? false : !pageTour}
          data-guide
        >
          <Ic n="info" s={15} />
          <span className="hide-s">Guida</span>
        </button>
        <button
          type="button"
          className="btn ghost nav-data"
          onClick={() => setDlg({ t: 'data' })}
          data-tour="nav-data"
          data-nav="dati"
          title="Dati e copie di sicurezza"
        >
          <Ic n="shield" s={15} />
          <span className="hide-s">Dati</span>
          {(warnData || cloud.status === 'conflict' || (cloud.status === 'error' && readSettings().cloud)) && (
            <i className="dotw" aria-label="Attenzione" />
          )}
        </button>
        <Menu
          trigger={
            <button type="button" className="me" data-tour="nav-me" data-nav="studio" aria-label="Il tuo profilo">
              <Avatar
                text={
                  prac && clean(prac.name)
                    ? initials(prac.name.replace(/^(dott\.?ssa|dott\.?|dr\.?|prof\.?)\s+/i, ''))
                    : ''
                }
                size={30}
              />
            </button>
          }
        >
          <div className="menu-head">
            <b>{prac && clean(prac.name) ? prac.name : 'Nome non impostato'}</b>
            <small>
              {[prac && prac.title, prac && prac.studio].filter(Boolean).join(' · ') || 'Aggiungi qualifica e studio'}
            </small>
          </div>
          <MenuSep />
          <MenuItem icon="user" onClick={() => go({ name: 'profile' })}>
            Profilo: dati, intestazione dei PDF e studi
          </MenuItem>
          <MenuItem icon="shield" onClick={() => setDlg({ t: 'data' })}>
            Dati e copie di sicurezza…
          </MenuItem>
          <MenuItem
            icon="info"
            onClick={() => {
              if (page.name !== 'home') go({ name: 'home' }).then(() => setTimeout(() => setTour('home'), 150));
              else setTour('home');
            }}
          >
            Rivedi la guida iniziale
          </MenuItem>
        </Menu>
      </header>

      {page.name === 'home' && (noName || warnData) && !hideBanner && (
        <div className="banner" role="status">
          <Ic n="alert" s={15} />
          {noName ? (
            <span>
              Non hai ancora scritto il tuo nome: i PDF non avranno l’intestazione.{' '}
              <button type="button" className="link" onClick={() => go({ name: 'profile' })}>
                Scrivilo ora
              </button>
            </span>
          ) : (
            <span>
              Hai modifiche ai pazienti non ancora salvate in un file
              {lastBackup.data
                ? ` (ultima copia ${new Date(lastBackup.data.at).toLocaleDateString('it-IT')})`
                : ''}.{' '}
              <button type="button" className="link" onClick={() => doSave('data')}>
                Salva una copia ora
              </button>
            </span>
          )}
          <button type="button" className="iconbtn" onClick={() => setHideBanner(true)} aria-label="Nascondi">
            <Ic n="x" s={14} />
          </button>
        </div>
      )}

      {page.name === 'home' && (
        <Home
          list={lst}
          q={q}
          setQ={setQ}
          inputRef={homeInput}
          onOpen={openFolder}
          onNew={newPlan}
          onCreate={onCreate}
          onOpenFile={() => fileInput.current && fileInput.current.click()}
          nextBy={agendaNow.by}
        />
      )}
      {page.name === 'folder' &&
        (cur ? (
          <Folder
            key={cur.id + ':' + (page.tab || '') + ':' + (page.n || 0)}
            tab0={page.tab}
            p={cur}
            prac={prac}
            onBack={() => go({ name: 'home' })}
            onNew={(app) => newPlan(cur.id, app)}
            onNext={(app) => nextPlan(cur.id, app)}
            onOpenPlan={(app, id, view) => openPlan(cur.id, app, id, view)}
            onDeletePlan={(app, id) => doDeletePlan(cur, app, id)}
            onCopyPlan={doCopyPlan}
            onOpenTrash={() => go({ name: 'trash' })}
            onStatus={(patch) => {
              updatePatientFields(cur.id, patch);
              setTick((t) => t + 1);
            }}
            onMail={(anamPatch, mailPatch) => {
              setMail(cur.id, anamPatch, mailPatch);
              afterOwnWrite();
            }}
            patients={lst}
            onEdit={() => setDlg({ t: 'edit', p: cur })}
            onDelete={() => doDelete(cur)}
            onExport={() => doExportPatient(cur)}
            onNotes={(v) => {
              updatePatientFields(cur.id, { notes: v });
              setTick((t) => t + 1);
            }}
            onAnam={(anam) => {
              updatePatientFields(cur.id, { anam });
              afterOwnWrite();
            }}
            onAnamPdf={anamPdf}
            onMeasReport={measReportPdf}
            onExportSheet={exportAnamSheet}
            onMeas={(meas) => {
              updatePatientFields(cur.id, { meas });
              afterOwnWrite();
            }}
            studios={studioNames}
            onAddStudio={addStudio}
            nextAppt={agendaNow.by.get(cur.id) || null}
            onSchedule={() => openAppt({ pid: cur.id })}
            onEditAppt={(id) => openAppt({ id })}
          />
        ) : (
          <main className="page">
            <p className="empty">
              Paziente non trovato.{' '}
              <button type="button" className="link" onClick={() => go({ name: 'home' })}>
                Torna all’elenco
              </button>
            </p>
          </main>
        ))}
      {page.name === 'lib' && <Library onOpen={openLib} />}
      {page.name === 'profile' && (
        <Profilo
          key={'pr' + gen}
          prac={readPrac() || emptyPrac()} // sempre quello salvato: la finestra di invio e l'agenda scrivono nel profilo anche da sole
          list={lst}
          custom={custom}
          onSave={saveProfile}
          onRenameStudio={doRenameStudio}
          onDropFound={(name) => {
            const n = dropFoundStudio(name);
            afterOwnWrite();
            toast(n ? `«${name}» tolto da ${n} ${n === 1 ? 'anamnesi' : 'anamnesi'}` : `«${name}» tolto dall’elenco`);
          }}
          onOpenMkt={() => go({ name: 'mkt' })}
          onOpenAgenda={() => go({ name: 'agenda' })}
          onAsk={setAsk}
        />
      )}
      {page.name === 'agenda' && (
        <Agenda
          list={lst}
          prac={prac || emptyPrac()}
          tick={tick}
          onNew={openAppt}
          onEdit={(id) => openAppt({ id })}
          onOpenFolder={openFolder}
          onCreatePatient={quickPatient}
          onAsk={setAsk}
          onAfter={afterOwnWrite}
          onSavePrac={(v) => {
            writePrac(v);
            setPrac(readPrac());
            afterOwnWrite();
          }}
          onOpenProfile={() => go({ name: 'profile' })}
        />
      )}
      {page.name === 'mkt' && (
        <Marketing
          list={lst}
          prac={prac || emptyPrac()}
          fatt={fatt}
          custom={custom}
          onSetMkt={doSetMkt}
          onOpen={openFolder}
          onOpenProfile={() => go({ name: 'profile' })}
        />
      )}
      {page.name === 'fatt' && <Fatturato fatt={fatt} onChange={saveFatt} onAsk={setAsk} />}
      {page.name === 'trash' && (
        <Cestino
          onAsk={setAsk}
          onAfter={afterOwnWrite}
          onOpenWho={(e) => {
            toast(`Ripristinato nella cartella di ${e.who || 'senza nome'}`);
          }}
        />
      )}
      <Stage show={stageShow} mounted={mounted} gen={gen} frames={frames} label={crumb} />

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files && e.target.files[0];
          if (f) readFile(f);
          e.target.value = '';
        }}
      />
      {dlg && dlg.t === 'new' && (
        <PatientDialog
          title="Nuovo paziente"
          yes="Crea cartella"
          initial={dlg.initial}
          onSave={doCreate}
          onClose={() => setDlg(null)}
          onDuplicate={(v) => lst.some((p) => p.key === normName(joinName(v.surname, v.first)))}
        />
      )}
      {dlg && dlg.t === 'edit' && (
        <PatientDialog
          title="Modifica dati"
          yes="Salva"
          initial={{ surname: dlg.p.surname, first: dlg.p.first, contact: dlg.p.contact || '' }}
          onSave={(v) => doEdit(dlg.p, v)}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg && dlg.t === 'data' && (
        <DataDialog
          cloud={cloud}
          cloudOn={readSettings().cloud}
          onCloud={setCloudOn}
          onRetry={retryCloud}
          info={readBackupInfo()}
          dirtyData={dirty.data}
          dirtyLib={dirty.lib}
          usage={dirty.usage}
          undo={undo}
          onUndo={doUndo}
          onSave={doSave}
          onOpenFile={() => fileInput.current && fileInput.current.click()}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg && dlg.t === 'appt' && (
        <ApptDialog
          init={dlg.init}
          list={lst}
          prac={prac || emptyPrac()}
          onClose={() => setDlg(null)}
          onSaved={() => setTick((t) => t + 1)}
          onCreatePatient={quickPatient}
          onOpenFolder={openFolder}
          onAsk={setAsk}
        />
      )}
      {dlg && dlg.t === 'leave' && <UscitaDialog st={dlg.st} onChoose={dlg.res} />}
      {dlg && dlg.t === 'pwd-save' && <PasswordSaveDialog onSave={dlg.go} onClose={() => setDlg(null)} />}
      {dlg && dlg.t === 'pwd-open' && (
        <PasswordOpenDialog
          key={dlg.error || 'p'}
          name={dlg.name}
          error={dlg.error}
          busy={dlg.busy}
          onOpen={(pwd) => openProtected(dlg.name, dlg.text, pwd)}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg && dlg.t === 'restore' && (
        <RestoreDialog
          parsed={dlg.parsed}
          name={dlg.name}
          onApply={(opt) => doRestore(dlg.parsed, opt)}
          onClose={() => setDlg(null)}
        />
      )}
      {cloud.status === 'conflict' && boot === 'ready' && (
        <ConflictDialog at={cloud.conflict && cloud.conflict.cloudAt} onChoose={chooseConflict} />
      )}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
      {tour && <Tour name={tour} onClose={() => setTour(null)} />}
      <ToastHost />
    </div>
  );
}
