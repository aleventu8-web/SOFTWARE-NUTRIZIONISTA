// Pagina «Agenda»: gli appuntamenti come in Google Calendar (settimana, giorno, mese, elenco: studio/src/agenda/Viste.jsx), con gli
// orari degli studi in trasparenza. Clic su un orario libero = nuovo appuntamento; trascinare un appuntamento lo sposta (il bordo sotto cambia la
// durata). A sinistra: calendario del mese, studi da mostrare, promemoria di domani, pazienti «da fissare» per il controllo,
// prenotazioni arrivate da Google Calendar da collegare a una cartella, modifiche da sincronizzare.
// La finestra del nuovo appuntamento è in studio/src/agenda/Appuntamento.jsx (aperta dal guscio, App.jsx), il collegamento con
// Google in studio/src/agenda/sync.js, i calcoli in studio/src/agenda.js.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ic, cx, toast } from './ui.jsx';
import { readJSON, writeJSON } from './util.js';
import { readAgenda, writeAgenda, splitName, K } from './data.js';
import {
  addDays,
  at,
  dayOf,
  dowOf,
  fmtDayLong,
  fmtDayShort,
  fmtWhen,
  hoursText,
  intervalsOn,
  monthGrid,
  normAgendaSet,
  nowStr,
  placesOf,
  todayStr,
  typeOf,
  weekStart,
  dueList,
  apptIndex,
  nameFromTitle,
  waLink,
  waPhone,
  buildIcs,
  eventTitle,
  whereText,
  MESI,
  STATUS_LABEL,
} from './agenda.js';
import {
  gState,
  onG,
  connect,
  fetchRange,
  externalEvents,
  pushSave,
  retryPending,
  pendingCount,
  ignoreEvent,
  adoptEvent,
  takeNews,
  takeNote,
  calName,
} from './agenda/sync.js';
import { patientFacts, reminderText } from './agenda/Appuntamento.jsx';
import { MiniMonth, TimeGrid, MonthView, ListView } from './agenda/Viste.jsx';
import { Details, GooglePill } from './agenda/Dettagli.jsx';
import { AgendaSettings } from './agenda/Impostazioni.jsx';
import { GuidaAgenda } from './agenda/Guida.jsx';
import { saveFile, saveMessage } from './host.js';

const VIEWS = [
  ['day', 'Giorno'],
  ['week', 'Settimana'],
  ['month', 'Mese'],
  ['list', 'Elenco'],
];
const readUi = () => {
  const u = readJSON(K.agendaUi, {}) || {};
  return { view: VIEWS.some((v) => v[0] === u.view) ? u.view : '', hidden: Array.isArray(u.hidden) ? u.hidden : [] };
};
const narrow = () =>
  typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 760px)').matches;

// intervallo di giorni [da, a) mostrato dalla vista
function rangeOf(view, cursor) {
  if (view === 'day') return [cursor, addDays(cursor, 1)];
  if (view === 'week') {
    const s = weekStart(cursor);
    return [s, addDays(s, 7)];
  }
  if (view === 'month') {
    const g = monthGrid(cursor);
    return [g[0][0], addDays(g[g.length - 1][6], 1)];
  }
  return [cursor, addDays(cursor, 28)];
}
function titleOf(view, cursor, today) {
  if (view === 'day') return fmtDayLong(cursor, today).replace(/^./, (c) => c.toUpperCase());
  if (view === 'month') {
    const m = Number(cursor.slice(5, 7)) - 1;
    return `${MESI[m].replace(/^./, (c) => c.toUpperCase())} ${cursor.slice(0, 4)}`;
  }
  if (view === 'list') return `Dal ${fmtDayLong(cursor, today)}`;
  const s = weekStart(cursor);
  const e = addDays(s, 6);
  const ms = Number(s.slice(5, 7)) - 1;
  const me = Number(e.slice(5, 7)) - 1;
  return ms === me
    ? `${Number(s.slice(8))} – ${Number(e.slice(8))} ${MESI[me]} ${e.slice(0, 4)}`
    : `${Number(s.slice(8))} ${MESI[ms].slice(0, 3)} – ${Number(e.slice(8))} ${MESI[me].slice(0, 3)} ${e.slice(0, 4)}`;
}

export function Agenda({
  list,
  prac,
  tick,
  onNew,
  onEdit,
  onOpenFolder,
  onCreatePatient,
  onAsk,
  onAfter,
  onSavePrac,
  onOpenProfile,
}) {
  const set = normAgendaSet(prac && prac.agenda);
  const pl = useMemo(() => placesOf(prac, set), [prac]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = todayStr();
  const ui0 = useMemo(readUi, []);
  const [view, setView0] = useState(ui0.view || (narrow() ? 'day' : 'week'));
  const [hidden, setHidden0] = useState(() => new Set(ui0.hidden));
  const [cursor, setCursor] = useState(today);
  const [g, setG] = useState(gState());
  const [pop, setPop] = useState(null); // { item, x, y }
  const [dlg, setDlg] = useState(null); // 'settings' | { guide: sezione }
  const [v, setV] = useState(0); // ridisegna dopo una modifica fatta qui
  const [nowTick, setNowTick] = useState(0);
  const saveUi = (patch) => writeJSON(K.agendaUi, { ...readUi(), ...patch });
  const setView = (x) => {
    setView0(x);
    saveUi({ view: x });
  };
  const setHidden = (s) => {
    setHidden0(s);
    saveUi({ hidden: [...s] });
  };
  useEffect(() => onG(setG), []);
  useEffect(() => {
    const t = setInterval(() => setNowTick((n) => n + 1), 60000); // la linea di «adesso»
    return () => clearInterval(t);
  }, []);
  // collegamento a Google (una volta per sessione; chiede il permesso solo la prima volta)
  useEffect(() => {
    const s = gState();
    if (s.status === 'idle') connect();
  }, []);
  const [from, to] = rangeOf(view, cursor);
  useEffect(() => {
    if (g.status !== 'ready') return undefined;
    const t = setTimeout(() => {
      fetchRange(from, to);
      fetchRange(today, addDays(today, 60)); // prossimi due mesi: «da fissare», prossimi appuntamenti, prenotazioni
    }, 120);
    return () => clearTimeout(t);
  }, [from, to, g.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // novità da Google (prenotazioni collegate, appuntamenti spostati, calendari abbinati)
  useEffect(() => {
    const n = takeNews();
    if (n && (n.adopted || n.moved))
      toast(
        [
          n.adopted
            ? `${n.adopted} ${n.adopted === 1 ? 'appuntamento preso' : 'appuntamenti presi'} da Google Calendar`
            : '',
          n.moved ? `${n.moved} ${n.moved === 1 ? 'spostato' : 'spostati'} in Google Calendar` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      );
    const note = takeNote();
    if (note) toast(note);
    if (n || note) onAfter();
  }, [g.dataV]); // eslint-disable-line react-hooks/exhaustive-deps

  const ag = useMemo(() => readAgenda(), [tick, g.dataV, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(list.map((p) => [p.id, p])), [list]);
  const placeOf = (id) => pl.find((x) => x.id === id) || null;
  const nameOf = (a) => (a.pid && byId.get(a.pid) ? byId.get(a.pid).full : a.who) || 'Senza nome';
  const changed = () => {
    setV((x) => x + 1);
    onAfter();
  };

  // ---- elementi da disegnare ----
  const items = useMemo(() => {
    const out = [];
    for (const a of ag.appts) {
      if (dayOf(a.end) < from || dayOf(a.start) >= to) continue;
      if (hidden.has(a.place || '_none')) continue;
      const P = placeOf(a.place);
      out.push({
        kind: 'appt',
        id: a.id,
        a,
        start: a.start,
        end: a.end,
        title: nameOf(a),
        sub: a.pid || a.type ? typeOf(set, a.type).name : '',
        color: P ? P.color : '#64748b',
        place: P,
      });
    }
    if (g.status === 'ready')
      for (const ev of externalEvents(from, to)) {
        if (ev.allDay) continue;
        const tolink = ev.kind === 'tolink';
        if (tolink ? hidden.has(ev.place || '_none') : hidden.has('_extra')) continue;
        const P = placeOf(ev.place);
        out.push({
          kind: tolink ? 'tolink' : 'busy',
          id: 'g:' + ev.key,
          ev,
          start: ev.start,
          end: ev.end,
          title: ev.title || '(senza titolo)',
          sub: calName(ev.cal),
          color: tolink && P ? P.color : '#94a3b8',
          place: P,
        });
      }
    return out.sort((x, y) => x.start.localeCompare(y.start));
  }, [ag, from, to, hidden, g.syncAt, g.status, pl, byId]); // eslint-disable-line react-hooks/exhaustive-deps
  const allDay = useMemo(
    () => (g.status === 'ready' && !hidden.has('_extra') ? externalEvents(from, to).filter((ev) => ev.allDay) : []),
    [from, to, g.syncAt, g.status, hidden], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // ---- spostare un appuntamento (trascinando) ----
  const move = (id, start, end) => {
    const cur = readAgenda();
    const a = cur.appts.find((x) => x.id === id);
    if (!a || (a.start === start && a.end === end)) return;
    const before = { start: a.start, end: a.end };
    a.start = start;
    a.end = end;
    a.updatedAt = Date.now();
    writeAgenda(cur);
    changed();
    const sync = () =>
      a.gs || (a.g && a.g.id)
        ? pushSave(id).then((r) => {
            if (r.pending) toast(r.error, { tone: 'bad' });
            changed();
          })
        : null;
    sync();
    toast(`Spostato: ${fmtWhen(start, today)}`, {
      action: {
        label: 'Annulla',
        run: () => {
          const c2 = readAgenda();
          const b = c2.appts.find((x) => x.id === id);
          if (!b) return;
          b.start = before.start;
          b.end = before.end;
          b.updatedAt = Date.now();
          writeAgenda(c2);
          changed();
          if (b.gs || (b.g && b.g.id)) pushSave(id).then(changed);
        },
      },
    });
  };
  const setStatus = async (a, status) => {
    const cur = readAgenda();
    const x = cur.appts.find((y) => y.id === a.id);
    if (!x) return;
    x.status = status;
    x.updatedAt = Date.now();
    writeAgenda(cur);
    changed();
    setPop(null);
    toast(`${nameOf(a)}: ${STATUS_LABEL[status].toLowerCase()}`);
    // annullato: si toglie da Google; rimesso in programma: torna in Google
    if ((status === 'cancelled' || a.status === 'cancelled') && (x.gs || (x.g && x.g.id))) {
      const r = await pushSave(x.id);
      if (r.pending) toast(r.error, { tone: 'bad' });
      changed();
    }
  };
  const markRem = (id) => {
    const cur = readAgenda();
    const x = cur.appts.find((y) => y.id === id);
    if (x) {
      x.rem = Date.now();
      writeAgenda(cur);
      changed();
    }
  };
  const openItem = (it, el) => {
    const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 200, right: 200, top: 200 };
    setPop({ it, r });
  };
  const slotNew = (day, min) => {
    const start = at(day, Math.max(0, Math.min(23 * 60 + 45, min)));
    const open = pl.filter(
      (p) => !hidden.has(p.id) && intervalsOn(p.hours, dowOf(day)).some(([f, t]) => min >= f && min < t),
    );
    onNew({ start, place: open[0] ? open[0].id : '' });
  };

  // ---- pannelli a sinistra ----
  const now = nowStr();
  const tomorrow = addDays(today, 1);
  const tmw = ag.appts.filter((a) => dayOf(a.start) === tomorrow && !a.status && a.pid);
  const due = useMemo(() => {
    const idx = apptIndex(ag.appts, now);
    return dueList(
      list.map((p) => ({
        id: p.id,
        full: p.full,
        status: p.status || '',
        last: patientFacts(p, ag.appts, now, idx).last,
        next: idx.next.get(p.id) || null,
        p,
      })),
      { today, weeks: set.ctrlWeeks },
    );
  }, [list, ag, set.ctrlWeeks]); // eslint-disable-line react-hooks/exhaustive-deps
  const toLink = useMemo(
    () =>
      g.status === 'ready'
        ? [...externalEvents(today, addDays(today, 60)), ...externalEvents(from, to)]
            .filter((ev, i, arr) => ev.kind === 'tolink' && arr.findIndex((y) => y.key === ev.key) === i)
            .filter((ev) => ev.start >= today)
            .sort((x, y) => x.start.localeCompare(y.start))
        : [],
    [g.syncAt, g.status, ag, from, to], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const pend = useMemo(() => pendingCount(), [ag, g.dataV]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- tastiera (come Google Calendar): t oggi, g/s/m/e viste, frecce o j/k avanti e indietro, n nuovo ----
  const step = useCallback(
    (dir) => {
      setPop(null);
      setCursor((c) => {
        if (view === 'day') return addDays(c, dir);
        if (view === 'week') return addDays(c, 7 * dir);
        if (view === 'list') return addDays(c, 28 * dir);
        const d = new Date(Number(c.slice(0, 4)), Number(c.slice(5, 7)) - 1 + dir, 1, 12);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
      });
    },
    [view],
  );
  useEffect(() => {
    const f = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || dlg) return;
      const t = e.target;
      if (t && (t.closest('input,textarea,select,[contenteditable="true"]') || t.closest('.modal-back'))) return;
      if (document.querySelector('.modal-back')) return;
      const k = String(e.key).toLowerCase();
      if (k === 't') setCursor(today);
      else if (k === 'g' || k === 'd') setView('day');
      else if (k === 's' || k === 'w') setView('week');
      else if (k === 'm') setView('month');
      else if (k === 'e' || k === 'a') setView('list');
      else if (k === 'arrowright' || k === 'j') step(1);
      else if (k === 'arrowleft' || k === 'k') step(-1);
      else if (k === 'n' || k === 'c') onNew({});
      else if (k === 'escape') setPop(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [step, dlg, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const exportIcs = async () => {
    const rows = ag.appts
      .filter((a) => dayOf(a.start) >= from && dayOf(a.start) < to && a.status !== 'cancelled')
      .map((a) => ({
        id: a.id,
        start: a.start,
        end: a.end,
        title: eventTitle(nameOf(a), a.pid || a.type ? typeOf(set, a.type).name : 'Impegno', set.privacy),
        where: placeOf(a.place) ? whereText(placeOf(a.place)).replace(/^presso /, '') : '',
      }));
    if (!rows.length) {
      toast('Nessun appuntamento in questo periodo', { tone: 'bad' });
      return;
    }
    try {
      await saveFile(`Agenda ${from}.ics`, buildIcs(rows));
      toast('File .ics salvato: aprilo con il tuo calendario per importarlo');
    } catch (e) {
      toast(saveMessage(e), { tone: 'bad' });
    }
  };

  return (
    <main className="page agenda" data-page="agenda" data-view={view}>
      <header className="ag-top">
        <div className="ag-nav">
          <button type="button" className="btn" onClick={() => setCursor(today)} data-ag-today title="Oggi (T)">
            Oggi
          </button>
          <button type="button" className="iconbtn" onClick={() => step(-1)} aria-label="Indietro" data-ag-prev>
            <Ic n="left" s={18} />
          </button>
          <button type="button" className="iconbtn" onClick={() => step(1)} aria-label="Avanti" data-ag-next>
            <Ic n="right" s={18} />
          </button>
          <h1 data-ag-title>{titleOf(view, cursor, today)}</h1>
        </div>
        <div className="seg ag-views" role="group" aria-label="Vista">
          {VIEWS.map(([k, l]) => (
            <button
              type="button"
              key={k}
              className={cx('seg-b', view === k && 'on')}
              onClick={() => setView(k)}
              data-ag-view={k}
            >
              {l}
            </button>
          ))}
        </div>
        <GooglePill
          g={g}
          onOpen={(sec) => setDlg(sec === 'settings' ? 'settings' : { guide: sec })}
          onRefresh={() => fetchRange(from, to, { force: true })}
        />
        <button
          type="button"
          className="iconbtn"
          onClick={() => setDlg('settings')}
          aria-label="Impostazioni dell’agenda"
          title="Impostazioni dell’agenda"
          data-ag-settings
        >
          <Ic n="gear" s={18} />
        </button>
        <button
          type="button"
          className="iconbtn"
          onClick={() => setDlg({ guide: 'start' })}
          aria-label="Guida dell’agenda"
          title="Guida: Google Calendar e prenotazioni"
          data-ag-guide
        >
          <Ic n="info" s={18} />
        </button>
        <button type="button" className="btn primary" onClick={() => onNew({})} data-ag-new data-tour="ag-new">
          <Ic n="plus" s={14} /> Nuovo appuntamento
        </button>
      </header>
      {g.err && g.status === 'ready' && (
        <div className="callout warn ag-warn" role="status">
          <Ic n="alert" s={14} />
          <span>{g.err}</span>
        </div>
      )}

      <div className="ag-wrap">
        <aside className="ag-side" data-tour="ag-side">
          <MiniMonth cursor={cursor} today={today} appts={ag.appts} onPick={(d) => setCursor(d)} />

          <section className="ag-box" data-ag-places>
            <h3>Studi</h3>
            {pl.map((p) => (
              <label key={p.id} className="ag-pl" title={p.hours.length ? hoursText(p.hours) : 'Orari non scritti'}>
                <input
                  type="checkbox"
                  checked={!hidden.has(p.id)}
                  onChange={(e) => {
                    const s = new Set(hidden);
                    e.target.checked ? s.delete(p.id) : s.add(p.id);
                    setHidden(s);
                  }}
                  style={{ accentColor: p.color }}
                  data-ag-place={p.id}
                />
                <i className="dot" style={{ background: p.color }} />
                <span>
                  {p.name}
                  <small>
                    {p.hours.length ? hoursText(p.hours) : 'orari da scrivere'}
                    {p.fromNote ? ' (dal promemoria)' : ''}
                  </small>
                </span>
              </label>
            ))}
            {!pl.length && (
              <p className="hint">
                Nessuno studio:{' '}
                <button type="button" className="link" onClick={onOpenProfile}>
                  scrivili nel Profilo
                </button>{' '}
                con i loro orari.
              </p>
            )}
            {g.status === 'ready' && (
              <label className="ag-pl">
                <input
                  type="checkbox"
                  checked={!hidden.has('_extra')}
                  onChange={(e) => {
                    const s = new Set(hidden);
                    e.target.checked ? s.delete('_extra') : s.add('_extra');
                    setHidden(s);
                  }}
                />
                <i className="dot" style={{ background: '#94a3b8' }} />
                <span>
                  Altri impegni <small>da Google Calendar</small>
                </span>
              </label>
            )}
            {pl.some((p) => !p.hours.length && !p.online) && (
              <p className="hint">
                Scrivi gli orari degli studi:{' '}
                <button type="button" className="link" onClick={() => setDlg('settings')} data-ag-hours-hint>
                  imposta gli orari
                </button>
                , così l’agenda ti propone i posti liberi.
              </p>
            )}
          </section>

          {pend > 0 && (
            <section className="ag-box warn" data-ag-pending>
              <h3>
                <Ic n="refresh" s={14} /> Da sincronizzare <small>{pend}</small>
              </h3>
              <p className="hint">Modifiche non ancora arrivate a Google Calendar.</p>
              <button
                type="button"
                className="btn sm"
                disabled={g.status !== 'ready'}
                onClick={async () => {
                  const r = await retryPending();
                  changed();
                  toast(
                    r.left ? `Restano ${r.left} modifiche da sincronizzare` : 'Tutto sincronizzato con Google Calendar',
                    r.left ? { tone: 'bad' } : undefined,
                  );
                }}
                data-ag-sync
              >
                Sincronizza ora
              </button>
            </section>
          )}

          {tmw.length > 0 && (
            <section className="ag-box" data-ag-tomorrow>
              <h3>
                Domani <small>{tmw.length}</small>
              </h3>
              <p className="hint">Promemoria da mandare su WhatsApp.</p>
              {tmw.map((a) => {
                const p = byId.get(a.pid);
                const phone = p ? (p.anam && p.anam.phone) || p.contact : '';
                return (
                  <div key={a.id} className="ag-li">
                    <span>
                      <b>{a.start.slice(11, 16)}</b> {nameOf(a)}
                    </span>
                    <a
                      className={cx('btn sm wa', a.rem && 'done')}
                      href={waLink(phone, reminderText(a, { p, prac, set, pl }), set.cc)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markRem(a.id)}
                      title={
                        waPhone(phone, set.cc) ? 'Promemoria su WhatsApp' : 'Nessun telefono: scegli tu il contatto'
                      }
                      data-ag-rem={a.id}
                    >
                      <Ic n={a.rem ? 'check' : 'chat'} s={12} /> {a.rem ? 'Mandato' : 'WhatsApp'}
                    </a>
                  </div>
                );
              })}
            </section>
          )}

          <section className="ag-box" data-ag-due data-tour="ag-due">
            <h3>
              Da fissare <small>{due.length}</small>
            </h3>
            <p className="hint">
              Pazienti in corso senza appuntamenti, con l’ultima visita di almeno {set.ctrlWeeks} settimane fa.
            </p>
            {!due.length && <p className="hint">Nessuno: tutti hanno un appuntamento o una visita recente.</p>}
            {due.slice(0, 8).map((r) => (
              <div key={r.id} className="ag-li" data-ag-due-row={r.id}>
                <button type="button" className="ag-li-n" onClick={() => onOpenFolder(r.id)} title="Apri la cartella">
                  <b>{r.full}</b>
                  <small>ultima visita {fmtDayShort(r.last)}</small>
                </button>
                {set.book && (
                  <a
                    className="iconbtn"
                    href={waLink(
                      (r.p.anam && r.p.anam.phone) || r.p.contact,
                      reminderText(
                        { start: today + 'T09:00', end: today + 'T09:30' },
                        { p: r.p, prac, set, pl, kind: 'book' },
                      ),
                      set.cc,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Manda il link per prenotare (WhatsApp)"
                    aria-label={`Manda a ${r.full} il link per prenotare`}
                  >
                    <Ic n="link" s={14} />
                  </a>
                )}
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => onNew({ pid: r.id, type: 'ctrl' })}
                  data-ag-fix={r.id}
                >
                  Fissa
                </button>
              </div>
            ))}
            {due.length > 8 && <p className="hint">e altri {due.length - 8}.</p>}
          </section>

          {toLink.length > 0 && (
            <section className="ag-box" data-ag-tolink>
              <h3>
                Da collegare <small>{toLink.length}</small>
              </h3>
              <p className="hint">
                Appuntamenti nei calendari degli studi che non riconosco: collegali a una cartella.
              </p>
              {toLink.slice(0, 6).map((ev) => (
                <button
                  type="button"
                  key={ev.key}
                  className="ag-li ag-li-btn"
                  onClick={(e) =>
                    openItem(
                      {
                        kind: 'tolink',
                        id: 'g:' + ev.key,
                        ev,
                        start: ev.start,
                        end: ev.end,
                        title: ev.title,
                        sub: calName(ev.cal),
                        place: placeOf(ev.place),
                      },
                      e.currentTarget,
                    )
                  }
                  data-ag-tolink-row
                >
                  <span>
                    <b>
                      {fmtDayShort(ev.start)} {ev.start.slice(11, 16)}
                    </b>{' '}
                    {ev.title || '(senza titolo)'}
                  </span>
                  <Ic n="right" s={14} />
                </button>
              ))}
            </section>
          )}
          <button type="button" className="link small ag-ics" onClick={exportIcs} data-ag-ics>
            <Ic n="download" s={13} /> Esporta questo periodo in un file .ics
          </button>
        </aside>

        <section className="ag-main" aria-label="Calendario">
          {view === 'week' || view === 'day' ? (
            <TimeGrid
              view={view}
              from={from}
              to={to}
              today={today}
              items={items}
              allDay={allDay}
              places={pl.filter((p) => !hidden.has(p.id))}
              set={set}
              nowTick={nowTick}
              onSlot={slotNew}
              onOpen={openItem}
              onMove={move}
              onDay={(d) => {
                setCursor(d);
                setView('day');
              }}
            />
          ) : view === 'month' ? (
            <MonthView
              cursor={cursor}
              today={today}
              items={items}
              onOpen={openItem}
              onDay={(d) => {
                setCursor(d);
                setView('day');
              }}
            />
          ) : (
            <ListView
              from={from}
              to={to}
              today={today}
              items={items}
              byId={byId}
              prac={prac}
              set={set}
              pl={pl}
              onOpen={openItem}
              onRem={markRem}
              onStatus={setStatus}
            />
          )}
        </section>
      </div>

      {pop && (
        <Details
          pop={pop}
          set={set}
          prac={prac}
          pl={pl}
          list={list}
          byId={byId}
          today={today}
          onClose={() => setPop(null)}
          onEdit={(a) => {
            setPop(null);
            onEdit(a.id);
          }}
          onNext={(a) => {
            setPop(null);
            onNew({ pid: a.pid, type: 'ctrl', place: a.place });
          }}
          onStatus={setStatus}
          onRem={markRem}
          onOpenFolder={(id) => {
            setPop(null);
            onOpenFolder(id);
          }}
          onAdopt={(ev, pid, who) => {
            adoptEvent(ev, pid, who);
            setPop(null);
            changed();
            toast(`Collegato a ${who}`);
          }}
          onNewPatient={(ev) => {
            const r = onCreatePatient(splitName(nameFromTitle(ev.title, set.types)));
            if (r && r.ok) {
              adoptEvent(ev, r.id, r.full);
              setPop(null);
              changed();
              toast(`Cartella creata e appuntamento collegato: ${r.full}`);
            }
          }}
          onIgnore={(ev) => {
            ignoreEvent(ev.key);
            setPop(null);
            changed();
            toast('Ok: lo considero un impegno, non un paziente');
          }}
          onResync={async (a) => {
            const cur = readAgenda();
            const x = cur.appts.find((y) => y.id === a.id);
            if (!x) return;
            x.g = null;
            x.gs = true;
            writeAgenda(cur);
            const r = await pushSave(a.id);
            setPop(null);
            changed();
            toast(
              r.synced ? 'Rimesso in Google Calendar' : r.error || 'Non riuscito',
              r.synced ? undefined : { tone: 'bad' },
            );
          }}
        />
      )}
      {dlg === 'settings' && (
        <AgendaSettings
          prac={prac}
          g={g}
          onSavePrac={onSavePrac}
          onClose={() => setDlg(null)}
          onGuide={(sec) => setDlg({ guide: sec })}
          onOpenProfile={() => {
            setDlg(null);
            onOpenProfile();
          }}
        />
      )}
      {dlg && dlg.guide && (
        <GuidaAgenda section={dlg.guide} g={g} onClose={() => setDlg(null)} onSettings={() => setDlg('settings')} />
      )}
    </main>
  );
}
