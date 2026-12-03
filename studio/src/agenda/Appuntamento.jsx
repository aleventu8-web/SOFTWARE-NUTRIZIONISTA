// Finestra «Nuovo appuntamento» / «Modifica appuntamento» dell'agenda. Si apre dall'agenda (pulsante o clic su un orario),
// dalla cartella del paziente («Fissa appuntamento») e dall'elenco «Da fissare».
// Incrocia i dati già nel programma: studio scritto nell'anamnesi, ultima visita (misurazioni, appuntamenti, piani), tipo di visita
// (prima visita o controllo), orari dello studio e appuntamenti già presi (anche quelli letti da Google Calendar) per proporre i
// primi orari liberi. Dopo il salvataggio prepara la conferma per il paziente (WhatsApp o da copiare).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Ic, Modal, cx, toast, Avatar } from '../ui.jsx';
import { clean, uid, initials } from '../util.js';
import { searchPatients, splitName, readAgenda, writeAgenda } from '../data.js';
import { lastVisitOf } from '../../../src/track.js';
import {
  addDays,
  addMin,
  dayOf,
  diffMin,
  fitsHours,
  fmtDayShort,
  fmtWhen,
  freeSlots,
  hoursFor,
  hoursText,
  msgVars,
  fillMsg,
  nowStr,
  overlaps,
  placesOf,
  normAgendaSet,
  todayStr,
  typeOf,
  waLink,
  waPhone,
  DEFAULT_MSG,
  STATUS_LABEL,
  lastApptOf,
  dayStr,
} from '../agenda.js';
import { gState, onG, pushSave, pushDelete, busyFromGoogle, calFor, calName, writable } from './sync.js';

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
// il paziente ha già fatto visite o piani? (altrimenti è una prima visita). Ultima visita = la più recente fra misurazioni,
// appuntamenti passati e piani. idx: apptIndex già calcolato (per molti pazienti insieme)
export function patientFacts(p, appts, now = nowStr(), idx = null) {
  const today = dayOf(now);
  const meas = p ? lastVisitOf(p.meas, today) : '';
  const lastA = !p
    ? ''
    : idx
      ? idx.last.get(p.id) || ''
      : (lastApptOf(appts, p.id, now) || { start: '' }).start.slice(0, 10);
  const plan = p && p.last ? dayStr(new Date(p.last)) : '';
  const last = [meas, lastA, plan].filter(Boolean).sort().pop() || '';
  return { last, isNew: !!p && !last && !(p.dPlans || []).length && !(p.tPlans || []).length };
}
// luogo abituale del paziente: lo studio scritto nell'anamnesi
export const placeOfPatient = (p, pl) => {
  const st = norm(p && p.anam && p.anam.studio);
  const hit = st && pl.find((x) => norm(x.name) === st);
  return hit ? hit.id : '';
};

export function ApptDialog({ init = {}, list, prac, onClose, onSaved, onCreatePatient, onOpenFolder, onAsk }) {
  const set = normAgendaSet(prac && prac.agenda);
  const pl = useMemo(() => placesOf(prac, set), [prac]); // eslint-disable-line react-hooks/exhaustive-deps
  const ag = readAgenda();
  const old = init.id ? ag.appts.find((x) => x.id === init.id) || null : null;
  const [g, setG] = useState(gState());
  useEffect(() => onG(setG), []);
  const gReady = g.status === 'ready';

  // ---- paziente ----
  const [pid, setPid] = useState((old && old.pid) || init.pid || '');
  const p = list.find((x) => x.id === pid) || null;
  const [q, setQ] = useState(old && !old.pid ? old.who : '');
  const [mode, setMode] = useState(old && !old.pid ? 'free' : ''); // '' paziente in archivio | 'new' nuova cartella | 'free' impegno senza paziente
  const [openList, setOpenList] = useState(false);
  const found = useMemo(() => (clean(q) ? searchPatients(list, q).slice(0, 6) : []), [list, q]);
  const facts = useMemo(() => patientFacts(p, ag.appts), [p]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- tipo, luogo, quando ----
  const firstPlace = () =>
    (init.place && pl.some((x) => x.id === init.place) ? init.place : '') ||
    placeOfPatient(p, pl) ||
    (pl[0] && pl[0].id) ||
    '';
  const [type, setType] = useState((old && old.type) || init.type || (p ? (facts.isNew ? 'first' : 'ctrl') : 'ctrl'));
  const [dur, setDur] = useState(old ? diffMin(old.start, old.end) : typeOf(set, type).min);
  const [place, setPlace] = useState((old && old.place) || firstPlace());
  const [day, setDay] = useState(old ? dayOf(old.start) : init.start ? dayOf(init.start) : '');
  const [time, setTime] = useState(old ? old.start.slice(11, 16) : init.start ? init.start.slice(11, 16) : '');
  const [note, setNote] = useState((old && old.note) || '');
  const [gs, setGs0] = useState(old ? old.gs : gReady);
  const gsTouched = useRef(!!old);
  const setGs = (v) => {
    gsTouched.current = true;
    setGs0(v);
  };
  useEffect(() => {
    if (!gsTouched.current) setGs0(gReady);
  }, [gReady]);
  const [inv, setInv] = useState(old ? old.inv : set.invite);
  const [meet, setMeet] = useState(old ? old.meet : true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const touched = useRef(!!(old || init.start)); // ora scelta a mano: non si cambia da sola
  const P = pl.find((x) => x.id === place) || null;

  // scegliendo il paziente: tipo di visita e studio abituale
  const pickPatient = (x) => {
    setPid(x.id);
    setMode('');
    setQ('');
    setOpenList(false);
    const f = patientFacts(x, ag.appts);
    if (!old && !init.type) {
      const t = f.isNew ? 'first' : 'ctrl';
      setType(t);
      setDur(typeOf(set, t).min);
    }
    if (!old && !init.place) {
      const sp = placeOfPatient(x, pl);
      if (sp) setPlace(sp);
    }
  };
  const pickType = (t) => {
    setType(t);
    setDur(typeOf(set, t).min);
  };
  // da quando proporre: un controllo dopo le settimane scelte dall'ultima visita (mai prima di adesso)
  const today = todayStr();
  const fromDay = useMemo(() => {
    if (init.start) return dayOf(init.start);
    if (type !== 'first' && facts.last) {
      const d = addDays(facts.last, set.ctrlWeeks * 7);
      return d > today ? d : today;
    }
    return today;
  }, [type, facts.last]); // eslint-disable-line react-hooks/exhaustive-deps
  const busyAll = useMemo(
    () => [...ag.appts.filter((x) => x.status !== 'cancelled' && (!old || x.id !== old.id)), ...busyFromGoogle()],
    [g.syncAt], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const slots = useMemo(
    () =>
      freeSlots({
        hours: hoursFor(P, pl),
        from: fromDay <= today ? nowStr() : fromDay + 'T00:00', // mai orari già passati
        days: 35,
        dur: Math.max(5, Number(dur) || 30),
        busy: busyAll,
        max: 6,
        perDay: 2,
      }),
    [place, dur, fromDay, busyAll], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // senza un orario scelto, si parte dal primo posto libero
  useEffect(() => {
    if (touched.current || !slots.length) return;
    setDay(dayOf(slots[0].start));
    setTime(slots[0].start.slice(11, 16));
  }, [slots]);
  const start = day && /^\d{2}:\d{2}$/.test(time) ? `${day}T${time}` : '';
  const end = start ? addMin(start, Math.max(5, Number(dur) || 30)) : '';
  const outside = !!(start && P && P.hours.length && !fitsHours(P.hours, start, end));
  const clash = start ? overlaps(busyAll, start, end) : [];
  const who = p ? p.full : clean(q);
  const missing = [!who && 'il paziente', !start && 'giorno e ora'].filter(Boolean);
  const cal = gs ? calFor({ place }, set, pl) : '';
  const ro = gs && gReady && cal && !writable(cal);
  const email = p && p.anam && p.anam.email;

  const save = async () => {
    if (missing.length || busy) return;
    setBusy(true);
    let id2 = pid;
    let name = who;
    if (!p && mode === 'new') {
      const r = onCreatePatient(splitName(q));
      if (!r || !r.ok) {
        setBusy(false);
        toast('Scrivi almeno il cognome o il nome', { tone: 'bad' });
        return;
      }
      id2 = r.id;
      name = r.full || name;
    }
    const now = Date.now();
    const a = {
      ...(old || {}),
      id: old ? old.id : uid('ap'),
      pid: mode === 'free' ? '' : id2,
      who: name,
      type: mode === 'free' ? '' : type,
      place,
      start,
      end,
      note,
      status: old ? old.status : '',
      gs: !!gs,
      inv: !!(inv && email),
      meet: !!(meet && P && P.online),
      createdAt: old ? old.createdAt : now,
      updatedAt: now,
    };
    const cur = readAgenda();
    const i = cur.appts.findIndex((x) => x.id === a.id);
    if (i >= 0) cur.appts[i] = a;
    else cur.appts.push(a);
    writeAgenda(cur);
    onSaved && onSaved(a);
    let r = { local: true };
    if (gs || (old && old.g && old.g.id)) {
      const prevAtt = old && old.inv && email ? [email] : [];
      r = await pushSave(a.id, { prevAttendees: prevAtt });
      onSaved && onSaved(a);
    }
    setBusy(false);
    setDone({ a: readAgenda().appts.find((x) => x.id === a.id) || a, r });
  };
  const remove = () => {
    if (!old) return;
    const doIt = async (fromGoogle) => {
      const cur = readAgenda();
      const next = { ...cur, appts: cur.appts.filter((x) => x.id !== old.id) };
      if (!fromGoogle && old.g && old.g.id) next.ignored = [...next.ignored, old.g.cal + '|' + old.g.id]; // non riprenderlo da Google
      writeAgenda(next);
      onSaved && onSaved(null);
      onClose();
      if (fromGoogle) {
        const r = await pushDelete(old);
        toast(
          r.pending ? 'Eliminato qui; in Google Calendar si toglie con «Sincronizza»' : 'Appuntamento eliminato',
          r.pending ? { tone: 'bad' } : undefined,
        );
      } else toast('Appuntamento eliminato dall’agenda');
    };
    if (!onAsk) return doIt(!!(old.g && old.g.id));
    onAsk({
      title: 'Eliminare l’appuntamento?',
      danger: true,
      yes: old.g && old.g.id ? 'Elimina anche da Google' : 'Elimina',
      no: 'Annulla',
      body:
        old.g && old.g.id ? (
          <>
            <p className="para">
              {old.who} · {fmtWhen(old.start)}.
            </p>
            <p className="hint">
              È anche in Google Calendar: lo tolgo da lì{old.inv ? ' e Google avvisa il paziente' : ''}. Se preferisci
              tenerlo in Google, usa «Annullato» o cancellalo solo da qui con il menu dell’appuntamento.
            </p>
          </>
        ) : (
          `${old.who} · ${fmtWhen(old.start)}. Non si può annullare.`
        ),
      onYes: () => doIt(!!(old.g && old.g.id)),
    });
  };

  if (done)
    return <Saved done={done} p={p} prac={prac} set={set} pl={pl} onClose={onClose} onOpenFolder={onOpenFolder} />;

  return (
    <Modal
      title={old ? 'Modifica appuntamento' : 'Nuovo appuntamento'}
      onClose={onClose}
      wide
      foot={
        <div className="apd-f">
          {old && (
            <button type="button" className="btn ghost danger-t" onClick={remove} data-appt-del>
              <Ic n="trash" s={14} /> Elimina
            </button>
          )}
          <span className="sp" />
          {missing.length > 0 && <small className="apd-miss">Manca {missing.join(' e ')}</small>}
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!!missing.length || busy}
            onClick={save}
            data-appt-save
          >
            <Ic n="check" s={14} /> {busy ? 'Salvo…' : old ? 'Salva le modifiche' : 'Salva appuntamento'}
          </button>
        </div>
      }
    >
      <div className="apd" data-appt>
        {/* paziente */}
        <section className="apd-sec">
          <h3>Paziente</h3>
          {p ? (
            <div className="apd-who" data-appt-who={p.id}>
              <Avatar text={initials(p.full)} size={36} />
              <div>
                <b>{p.full}</b>
                <small>
                  {facts.last ? `Ultima visita ${fmtDayShort(facts.last)}` : 'Nessuna visita ancora'}
                  {p.anam && p.anam.studio ? ` · ${p.anam.studio}` : ''}
                  {p.anam && p.anam.phone ? ` · ${p.anam.phone}` : p.contact ? ` · ${p.contact}` : ''}
                </small>
              </div>
              {!old && (
                <button type="button" className="link small" onClick={() => setPid('')} data-appt-change>
                  Cambia
                </button>
              )}
            </div>
          ) : (
            <div className="apd-search">
              <input
                className="inp"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setOpenList(true);
                  if (mode === 'new') setMode('');
                }}
                onFocus={() => setOpenList(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && found[0]) {
                    e.preventDefault();
                    pickPatient(found[0]);
                  }
                }}
                placeholder="Cerca il paziente per cognome o nome…"
                autoFocus
                autoComplete="off"
                data-appt-q
              />
              {mode === 'new' && clean(q) && (
                <p className="hint" data-appt-newp>
                  <Ic n="plus" s={12} /> Salvando creo anche la cartella di «{clean(q)}» (cognome e poi nome).
                </p>
              )}
              {mode === 'free' && clean(q) && <p className="hint">Impegno senza paziente: «{clean(q)}».</p>}
              {openList && clean(q) && (
                <div className="apd-pop" role="listbox">
                  {found.map((x) => (
                    <button
                      type="button"
                      key={x.id}
                      className="apd-opt"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickPatient(x)}
                      data-appt-pick={x.id}
                    >
                      <Avatar text={initials(x.full)} size={24} /> <span>{x.full}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="apd-opt new"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMode('new');
                      setOpenList(false);
                      if (!init.type) pickType('first');
                    }}
                    data-appt-new
                  >
                    <Ic n="plus" s={14} /> <span>Nuovo paziente «{clean(q)}»</span>
                  </button>
                  <button
                    type="button"
                    className="apd-opt"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMode('free');
                      setOpenList(false);
                    }}
                    data-appt-free
                  >
                    <Ic n="clock" s={14} /> <span>Impegno senza paziente «{clean(q)}»</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {mode !== 'free' && (
          <section className="apd-sec">
            <h3>Tipo di visita</h3>
            <div className="apd-chips" role="group" aria-label="Tipo di visita">
              {set.types.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className={cx('chipb', type === t.id && 'on')}
                  onClick={() => pickType(t.id)}
                  data-appt-type={t.id}
                >
                  {t.name} <small>{t.min}′</small>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="apd-sec">
          <h3>Dove</h3>
          {pl.length ? (
            <div className="apd-chips" role="group" aria-label="Studio">
              {pl.map((x) => (
                <button
                  type="button"
                  key={x.id}
                  className={cx('chipb', 'apd-place', place === x.id && 'on')}
                  onClick={() => setPlace(x.id)}
                  data-appt-place={x.id}
                  title={x.hours.length ? hoursText(x.hours) : 'Orari non scritti'}
                >
                  <i className="dot" style={{ background: x.color }} /> {x.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="hint">Scrivi i tuoi studi nel Profilo: qui potrai sceglierli con i loro orari.</p>
          )}
          {P && (
            <p className="hint" data-appt-hours>
              {P.hours.length ? (
                <>Orari: {hoursText(P.hours)}</>
              ) : (
                <>Nessun orario scritto per {P.name}: propongo gli orari degli altri studi.</>
              )}
              {P.addr ? ` · ${P.addr}` : ''}
            </p>
          )}
        </section>

        <section className="apd-sec">
          <h3>Quando</h3>
          <div className="apd-when">
            <label className="fld">
              <span>Giorno</span>
              <input
                type="date"
                className="inp"
                value={day}
                onChange={(e) => {
                  touched.current = true;
                  setDay(e.target.value);
                }}
                data-appt-day
              />
            </label>
            <label className="fld">
              <span>Ora</span>
              <input
                type="time"
                step="300"
                className="inp"
                value={time}
                onChange={(e) => {
                  touched.current = true;
                  setTime(e.target.value);
                }}
                data-appt-time
              />
            </label>
            <label className="fld">
              <span>Durata (minuti)</span>
              <input
                type="number"
                min="5"
                max="480"
                step="5"
                className="inp"
                value={dur}
                onChange={(e) => setDur(e.target.value)}
                data-appt-dur
              />
            </label>
          </div>
          {slots.length > 0 && (
            <div className="apd-slots" data-appt-slots>
              <span className="hint">
                Primi orari liberi{P ? ` a ${P.name}` : ''}
                {type !== 'first' && facts.last && fromDay > today
                  ? ` (dal ${fmtDayShort(fromDay)}: ${set.ctrlWeeks} settimane dopo l’ultima visita)`
                  : ''}
                :
              </span>
              <div className="apd-chips">
                {slots.map((s) => (
                  <button
                    type="button"
                    key={s.start}
                    className={cx('chipb', start === s.start && 'on')}
                    onClick={() => {
                      touched.current = true;
                      setDay(dayOf(s.start));
                      setTime(s.start.slice(11, 16));
                    }}
                    data-appt-slot={s.start}
                  >
                    {fmtDayShort(s.start)} · {s.start.slice(11, 16)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {outside && (
            <div className="callout warn" data-appt-outside>
              <Ic n="alert" s={14} />
              <span>
                Fuori dagli orari di {P.name} ({hoursText(P.hours)}). Va bene lo stesso se l’hai concordato.
              </span>
            </div>
          )}
          {clash.length > 0 && (
            <div className="callout warn" data-appt-clash>
              <Ic n="alert" s={14} />
              <span>
                Si sovrappone a:{' '}
                {clash
                  .slice(0, 3)
                  .map((x) => `${x.who || x.title || 'impegno'} (${x.start.slice(11, 16)}–${x.end.slice(11, 16)})`)
                  .join(', ')}
                .
              </span>
            </div>
          )}
        </section>

        <section className="apd-sec">
          <h3>
            Nota <small>solo per te: non va in Google Calendar</small>
          </h3>
          <input
            className="inp"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="es. portare gli esami del sangue"
            maxLength={300}
            data-appt-note
          />
        </section>

        <section className="apd-sec apd-g">
          <h3>Google Calendar</h3>
          {gReady ? (
            <>
              <label className="chk">
                <input type="checkbox" checked={gs} onChange={(e) => setGs(e.target.checked)} data-appt-gs />
                <span>
                  Aggiungi a Google Calendar {cal ? <small>(calendario «{calName(cal) || 'principale'}»)</small> : null}
                </span>
              </label>
              {ro && (
                <p className="hint" data-appt-ro>
                  Su «{calName(cal)}» puoi solo leggere: l’appuntamento resta nell’agenda del programma.
                </p>
              )}
              {gs && email && mode !== 'free' && (
                <label className="chk">
                  <input type="checkbox" checked={inv} onChange={(e) => setInv(e.target.checked)} data-appt-inv />
                  <span>
                    Manda l’invito al paziente <small>(Google gli scrive a {email} con giorno, ora e luogo)</small>
                  </span>
                </label>
              )}
              {gs && P && P.online && (
                <label className="chk">
                  <input type="checkbox" checked={meet} onChange={(e) => setMeet(e.target.checked)} data-appt-meet />
                  <span>Crea il link della videochiamata (Google Meet)</span>
                </label>
              )}
            </>
          ) : (
            <p className="hint" data-appt-nog>
              {g.status === 'checking'
                ? 'Controllo il collegamento con Google Calendar…'
                : 'Google Calendar non è collegato: l’appuntamento resta nell’agenda del programma (lo colleghi dall’agenda, «Collega Google Calendar»).'}
            </p>
          )}
          {old && old.status ? <p className="hint">Stato: {STATUS_LABEL[old.status]}</p> : null}
        </section>
      </div>
    </Modal>
  );
}

// dopo il salvataggio: esito con Google e conferma da mandare al paziente
function Saved({ done, p, prac, set, pl, onClose, onOpenFolder }) {
  const { a, r } = done;
  const place = pl.find((x) => x.id === a.place);
  const typeName = a.type ? typeOf(set, a.type).name : 'Appuntamento';
  const text = fillMsg(
    set.msg.conf || DEFAULT_MSG.conf,
    msgVars(a, { patientFirst: p ? p.first : '', place, typeName, today: todayStr(), prac }),
  );
  const phone = p ? (p.anam && p.anam.phone) || p.contact : '';
  const markConf = () => {
    const ag = readAgenda();
    const x = ag.appts.find((y) => y.id === a.id);
    if (x) {
      x.conf = Date.now();
      writeAgenda(ag);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      markConf();
      toast('Messaggio copiato');
    } catch (e) {
      toast('Copia non riuscita: selezionalo e copialo a mano', { tone: 'bad' });
    }
  };
  return (
    <Modal
      title="Appuntamento salvato"
      onClose={onClose}
      foot={
        <>
          {p && onOpenFolder && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onClose();
                onOpenFolder(p.id);
              }}
            >
              <Ic n="folder" s={14} /> Apri la cartella
            </button>
          )}
          <button type="button" className="btn primary" onClick={onClose} data-appt-close>
            Fatto
          </button>
        </>
      }
    >
      <div className="apd-done" data-appt-done>
        <p className="mail-ok">
          <Ic n="check" s={18} /> {a.who} · {fmtWhen(a.start)}
          {place ? ` · ${place.name}` : ''}
        </p>
        {r.synced && (
          <p className="hint" data-appt-synced>
            <Ic n="check" s={12} /> In Google Calendar{a.inv ? ': Google manda l’invito al paziente' : ''}.
            {a.g && a.g.link ? (
              <>
                {' '}
                <a className="link" href={a.g.link} target="_blank" rel="noopener noreferrer">
                  Apri in Google Calendar
                </a>
              </>
            ) : null}
          </p>
        )}
        {r.readonly && (
          <p className="hint">Il calendario di questo studio è solo in lettura: l’appuntamento resta qui.</p>
        )}
        {r.pending && (
          <div className="callout warn" data-appt-pending>
            <Ic n="alert" s={14} />
            <span>{r.error}</span>
          </div>
        )}
        {a.g && a.g.meet && (
          <p className="hint">
            Videochiamata:{' '}
            <a className="link" href={a.g.meet} target="_blank" rel="noopener noreferrer">
              {a.g.meet}
            </a>
          </p>
        )}
        {p && (
          <div className="apd-msg">
            <b>Conferma per {p.first || p.full}</b>
            <textarea className="inp" readOnly rows={5} value={text} data-appt-msg />
            <div className="apd-msg-b">
              <a
                className="btn wa"
                href={waLink(phone, text, set.cc)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={markConf}
                data-appt-wa
              >
                <Ic n="chat" s={14} />{' '}
                {waPhone(phone, set.cc) ? 'Manda su WhatsApp' : 'Apri WhatsApp (scegli il contatto)'}
              </a>
              <button type="button" className="btn" onClick={copy} data-appt-copy>
                <Ic n="copy" s={14} /> Copia il messaggio
              </button>
            </div>
            {!phone && <p className="hint">Nell’anamnesi non c’è il telefono: scegli tu il contatto in WhatsApp.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}

// conferma a voce o promemoria: testo pronto per WhatsApp
export function reminderText(a, { p, prac, set, pl, kind = 'rem' }) {
  const place = pl.find((x) => x.id === a.place);
  const typeName = a.type ? typeOf(set, a.type).name : 'Appuntamento';
  return fillMsg(
    set.msg[kind] || DEFAULT_MSG[kind],
    msgVars(a, { patientFirst: p ? p.first : '', place, typeName, today: todayStr(), prac, link: set.book }),
  );
}
