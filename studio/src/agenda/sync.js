// Agenda ↔ Google Calendar: stato del collegamento, lettura degli eventi, abbinamento ai pazienti, scrittura degli appuntamenti.
// - Gli appuntamenti stanno in `studio.agenda.v1` (studio/src/data.js): dati personali, solo dispositivo e copie protette.
// - Gli eventi letti da Google restano solo in memoria finché la pagina è aperta (nessuna copia nel browser).
// - Un evento di un calendario di studio con cognome e nome di un paziente nel titolo (o la sua email fra gli invitati) diventa
//   un suo appuntamento («preso da Google»): così le prenotazioni fatte dai pazienti o dalla segreteria arrivano nelle cartelle.
// - Un appuntamento spostato in Google Calendar si sposta anche qui; uno fatto qui va in Google (se scelto) nel calendario dello studio.
// - Se Google non risponde, la modifica resta «da sincronizzare» e si riprova con un clic (mai da sola: potrebbe duplicare).
import { readAgenda, writeAgenda, readPrac, writePrac, deriveList } from '../data.js';
import { api, backend, gcalMessage, AUTH_CODES, loadGis, googleSignIn, resetBackend } from './gcal.js';
import {
  placesOf,
  normAgendaSet,
  matchPatient,
  guessType,
  suggestCals,
  eventTitle,
  typeOf,
  addDays,
  dayOf,
  normWords,
} from '../agenda.js';
import { uid } from '../util.js';

const S = {
  mode: 'none', // 'claude' | 'google' | 'none'
  status: 'idle', // idle | checking | ready | signin | not_connected | needs_reauth | unavailable | denied | off | none | error
  err: '', // ultimo problema (frase per l'utente)
  code: '',
  calendars: [], // [{ id, name, primary, role }]
  roles: {}, // calendario → accessRole letto dagli eventi
  cache: new Map(), // `${cal}|${da}|${a}` → { at, events, complete, error }
  loading: 0,
  syncAt: 0,
  news: null, // { adopted, moved, at }: da dire una volta
  note: '', // calendari abbinati da soli agli studi
  dataV: 0, // cambia quando l'agenda sul dispositivo è stata aggiornata da qui
};
const subs = new Set();
const snap = () => ({ ...S, cache: undefined });
export const gState = snap;
export function onG(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
const emit = () => subs.forEach((f) => f(snap()));
const setS = (patch) => {
  Object.assign(S, patch);
  emit();
};

// ---------------- impostazioni, luoghi, calendari ----------------
export const settings = () => normAgendaSet((readPrac() || {}).agenda);
export function saveSettings(patch) {
  const pr = readPrac();
  if (!pr) return;
  writePrac({ ...pr, agenda: { ...normAgendaSet(pr.agenda), ...patch } });
}
export const places = () => placesOf(readPrac(), settings());
const primaryCal = () => (S.calendars.find((c) => c.primary) || {}).id || '';
export const calName = (id) => (S.calendars.find((c) => c.id === id) || {}).name || '';
export const roleOf = (cal) => S.roles[cal] || (S.calendars.find((c) => c.id === cal) || {}).role || '';
export const writable = (cal) => !!cal && !['reader', 'freeBusyReader'].includes(roleOf(cal));
// calendario in cui va un appuntamento: quello dello studio, altrimenti quello «per gli altri appuntamenti», altrimenti il principale
export function calFor(a, set = settings(), pl = places()) {
  const p = pl.find((x) => x.id === a.place);
  return (p && p.cal) || set.defCal || primaryCal();
}
// calendari letti: quelli degli studi e quello di serie (appuntamenti, si abbinano ai pazienti) e quelli scelti come «altri impegni»
export function watched(set = settings(), pl = places()) {
  const out = [];
  const add = (id, kind, place) => {
    if (id && !out.some((x) => x.id === id)) out.push({ id, kind, place });
  };
  pl.forEach((p) => add(p.cal, 'appt', p.id));
  add(set.defCal || primaryCal(), 'appt', '');
  set.extra.forEach((id) => add(id, 'extra', ''));
  return out;
}

// ---------------- collegamento ----------------
function fail(e) {
  const c = (e && e.code) || '';
  const st =
    c === 'needs_reauth'
      ? 'needs_reauth'
      : c === 'server_not_connected' || c === 'server_not_found'
        ? 'not_connected'
        : c === 'not_in_manifest' || c === 'approval_required' || c === 'consent_required'
          ? 'denied'
          : c === 'needs_signin'
            ? 'signin'
            : c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed'
              ? 'unavailable'
              : 'error';
  // permesso negato: non si chiede di nuovo da solo a ogni apertura (si ricollega con «Collega»)
  if (st === 'denied') saveSettings({ google: 'off' });
  setS({ status: st, err: gcalMessage(e), code: c });
}
// interactive: l'utente ha premuto «Collega» (si può chiedere il permesso anche se prima era stato negato)
export async function connect({ interactive = false } = {}) {
  const set = settings();
  if (set.google === 'off' && !interactive) {
    setS({ status: 'off', err: '', code: '' });
    return snap();
  }
  setS({ status: 'checking', err: '', code: '' });
  if (interactive) resetBackend();
  let b;
  try {
    b = await backend(set.clientId);
  } catch (e) {
    b = { mode: 'none', status: 'none' };
  }
  S.mode = b.mode;
  if (b.mode === 'none' || b.status === 'unavailable' || b.status === 'not_connected' || b.status === 'needs_reauth') {
    setS({
      status: b.status,
      err:
        b.status === 'not_connected'
          ? gcalMessage({ code: 'server_not_connected' })
          : b.status === 'needs_reauth'
            ? gcalMessage({ code: 'needs_reauth' })
            : b.status === 'unavailable'
              ? gcalMessage({ code: 'not_granted' })
              : '',
    });
    return snap();
  }
  if (b.status === 'signin') {
    loadGis().catch(() => {}); // pronto per il clic su «Accedi con Google»
    setS({ status: 'signin' });
    return snap();
  }
  try {
    const cals = await api(S.mode).listCalendars();
    S.calendars = cals;
    if (set.google === 'off') saveSettings({ google: 'auto' });
    autoMap();
    setS({ status: 'ready', err: '', code: '' });
  } catch (e) {
    fail(e);
  }
  return snap();
}
// fuori da Claude: da chiamare direttamente nel clic su «Accedi con Google»
export function signIn() {
  return googleSignIn(settings().clientId)
    .then(() => connect({ interactive: true }))
    .catch((e) => {
      fail(e);
      return snap();
    });
}
export function disconnect() {
  saveSettings({ google: 'off' });
  S.cache.clear();
  setS({ status: 'off', calendars: [], err: '', code: '' });
}
// alla prima connessione: calendari degli studi riconosciuti dal nome, calendario principale per gli altri appuntamenti
function autoMap() {
  const pr = readPrac();
  if (!pr) return;
  const set = normAgendaSet(pr.agenda);
  const sug = suggestCals(placesOf(pr, set), S.calendars);
  const done = [];
  const studios = (pr.studios || []).map((s) => {
    if (!sug[s.id]) return s;
    done.push(`${s.name} → «${calName(sug[s.id])}»`);
    return { ...s, cal: sug[s.id] };
  });
  const def = !set.defCal && primaryCal() ? primaryCal() : '';
  if (!done.length && !def) return;
  writePrac({ ...pr, studios, agenda: { ...set, ...(def ? { defCal: def } : {}) } });
  if (done.length)
    S.note = `Ho abbinato i calendari di Google ai tuoi studi: ${done.join(', ')}. Puoi cambiarli nelle impostazioni dell’agenda.`;
  S.dataV++;
}

// ---------------- lettura degli eventi ----------------
const key = (cal, from, to) => `${cal}|${from}|${to}`;
const ts = (x) => {
  const t = Date.parse(x || '');
  return Number.isFinite(t) ? t : 0;
};
const newer = (a, b) => !!a && ts(a) > ts(b);
// evento tolto da Google (o da non riprendere più): via dalle letture in memoria e mai più abbinato a un paziente
function forget(cal, id) {
  if (!cal || !id) return;
  for (const hit of S.cache.values()) hit.events = hit.events.filter((e) => !(e.cal === cal && e.gid === id));
  const ag = readAgenda();
  const k = cal + '|' + id;
  if (!ag.ignored.includes(k)) writeAgenda({ ...ag, ignored: [...ag.ignored, k] });
}
// legge gli eventi di [from, to) da tutti i calendari seguiti, poi li abbina agli appuntamenti e ai pazienti
export async function fetchRange(from, to, { force = false } = {}) {
  if (S.status !== 'ready') return false;
  const cals = watched();
  if (!cals.length) return false;
  S.loading++;
  emit();
  try {
    let warn = '';
    await Promise.all(
      cals.map(async (c) => {
        const k = key(c.id, from, to);
        const hit = S.cache.get(k);
        if (hit && !force && !hit.error && Date.now() - hit.at < 60000) return;
        try {
          const r = await api(S.mode).listEvents(c.id, from, to, force);
          S.cache.set(k, { at: Date.now(), events: r.events, complete: r.complete });
          if (r.role) S.roles[c.id] = r.role;
        } catch (e) {
          S.cache.set(k, { at: Date.now(), events: hit ? hit.events : [], complete: false, error: e.code || 'error' });
          if (AUTH_CODES.includes(e.code)) throw e;
          warn = `${calName(c.id) || 'Un calendario'}: ${gcalMessage(e)}`;
        }
      }),
    );
    await reconcile(from, to);
    setS({ syncAt: Date.now(), err: warn, code: warn ? 'partial' : '' });
    return true;
  } catch (e) {
    fail(e);
    return false;
  } finally {
    S.loading--;
    emit();
  }
}
const pats = () =>
  deriveList().map((p) => ({
    id: p.id,
    surname: p.surname,
    first: p.first,
    full: p.full,
    email: (p.anam && p.anam.email) || '',
  }));
// luogo dall'indirizzo scritto nell'evento
function placeByLoc(loc, pl) {
  const w = new Set(normWords(loc));
  if (!w.size) return '';
  const hit = pl.filter((p) => {
    const a = normWords(p.addr).filter((x) => x.length > 2 && !/^\d+$/.test(x));
    return a.length && a.slice(0, 2).every((x) => w.has(x));
  });
  return hit.length === 1 ? hit[0].id : '';
}
async function reconcile(from, to) {
  const set = settings();
  const pl = places();
  const people = pats();
  const ag = readAgenda();
  const byKey = new Map(ag.appts.filter((a) => a.g && a.g.id).map((a) => [a.g.cal + '|' + a.g.id, a]));
  const seen = new Set();
  const full = new Set();
  let changed = false;
  let adopted = 0;
  let moved = 0;
  for (const c of watched(set, pl)) {
    const hit = S.cache.get(key(c.id, from, to));
    if (!hit) continue;
    if (hit.complete && !hit.error) full.add(c.id);
    for (const ev of hit.events) {
      if (ev.allDay || ev.status === 'cancelled') continue;
      const k = c.id + '|' + ev.gid;
      seen.add(k);
      const a = byKey.get(k);
      if (a) {
        // cambiato in Google dopo l'ultima volta (e qui niente modifiche da mandare): vale Google.
        // Solo se l'evento è più recente di quello che sappiamo: una lettura vecchia (in memoria) non riporta indietro niente.
        if (!a.g.pend && newer(ev.updated, a.g.up)) {
          if (ev.start !== a.start || ev.end !== a.end) {
            a.start = ev.start;
            a.end = ev.end;
            a.updatedAt = Date.now();
            moved++;
          }
          a.g.up = ev.updated;
          changed = true;
        }
        if ((ev.link && ev.link !== a.g.link) || (ev.meet && ev.meet !== a.g.meet) || a.g.gone) {
          a.g.link = ev.link || a.g.link;
          a.g.meet = ev.meet || a.g.meet;
          a.g.gone = false;
          changed = true;
        }
        continue;
      }
      if (c.kind !== 'appt' || ag.ignored.includes(k) || ag.del.some((d) => d.cal === c.id && d.id === ev.gid))
        continue;
      const m = matchPatient(ev, people);
      if (!m || !m.pid) continue;
      const p = people.find((x) => x.id === m.pid);
      const na = {
        id: uid('ap'),
        pid: m.pid,
        who: p.full,
        type: guessType(ev.title, set.types),
        place: c.place || placeByLoc(ev.loc, pl) || '',
        start: ev.start,
        end: ev.end,
        note: '',
        status: '',
        gs: true,
        inv: false,
        meet: !!ev.meet,
        g: {
          cal: c.id,
          id: ev.gid,
          up: ev.updated,
          link: ev.link,
          meet: ev.meet,
          pend: '',
          gone: false,
          src: 'google',
        },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      ag.appts.push(na);
      byKey.set(k, na);
      adopted++;
      changed = true;
    }
  }
  if (changed) writeAgenda(ag);
  // collegati ma non più trovati nel loro calendario: spostati in un'altra data o cancellati in Google?
  const unseen = ag.appts
    .filter(
      (a) =>
        a.g &&
        a.g.id &&
        !a.g.pend &&
        !a.g.gone &&
        a.status !== 'cancelled' &&
        full.has(a.g.cal) &&
        !seen.has(a.g.cal + '|' + a.g.id) &&
        dayOf(a.start) >= from &&
        dayOf(a.start) < to,
    )
    .slice(0, 8);
  const found = [];
  for (const a of unseen) {
    try {
      found.push([a.id, await api(S.mode).getEvent(a.g.cal, a.g.id)]);
    } catch (e) {
      /* si riprova al prossimo aggiornamento */
    }
  }
  if (found.length) {
    patchMany(found, (a, ev) => {
      if (a.g && a.g.pend) return; // nel frattempo modificato qui
      if (!ev) a.g.gone = true;
      else if (newer(ev.updated, a.g.up) || ev.start !== a.start) {
        if (ev.start !== a.start || ev.end !== a.end) moved++;
        a.start = ev.start;
        a.end = ev.end;
        a.g.up = ev.updated;
        a.updatedAt = Date.now();
      }
    });
    changed = true;
  }
  if (changed) S.dataV++;
  if (adopted || moved) S.news = { adopted, moved, at: Date.now() };
}
// eventi letti da Google non collegati a un appuntamento (in [from, to)):
// - «tolink» (da collegare a una cartella): quelli dei calendari degli studi, e quelli del calendario di serie che sembrano visite
//   (tipo di visita nel titolo, oppure un invitato: le prenotazioni online hanno l'email di chi prenota);
// - «busy» (altri impegni, in grigio): tutti gli altri, quelli dei calendari scelti come impegni e quelli segnati «non è un paziente».
export function externalEvents(from, to) {
  const ag = readAgenda();
  const linked = new Set(ag.appts.filter((a) => a.g && a.g.id).map((a) => a.g.cal + '|' + a.g.id));
  const out = [];
  const set = settings();
  for (const c of watched(set)) {
    const hit = S.cache.get(key(c.id, from, to));
    if (!hit) continue;
    for (const ev of hit.events) {
      const k = c.id + '|' + ev.gid;
      if (linked.has(k) || ev.status === 'cancelled') continue;
      const ignored = ag.ignored.includes(k);
      const visit = c.place ? true : !!guessType(ev.title, set.types) || ev.emails.length > 0;
      const kind = c.kind === 'appt' && !ignored && !ev.allDay && visit ? 'tolink' : 'busy';
      out.push({ ...ev, kind, place: c.place, ignored, key: k });
    }
  }
  return out;
}
// tutti gli eventi di Google letti finora (per non proporre orari occupati)
export function busyFromGoogle() {
  const ag = readAgenda();
  const linked = new Set(ag.appts.filter((a) => a.g && a.g.id).map((a) => a.g.cal + '|' + a.g.id));
  const by = new Map();
  for (const hit of S.cache.values())
    for (const ev of hit.events)
      if (!ev.allDay && !ev.free && ev.status !== 'cancelled' && !linked.has(ev.cal + '|' + ev.gid))
        by.set(ev.cal + '|' + ev.gid, { id: 'g:' + ev.gid, start: ev.start, end: ev.end, title: ev.title });
  return [...by.values()];
}

// ---------------- scrittura ----------------
// cambia degli appuntamenti rileggendo l'agenda (nel frattempo l'utente può averne salvati altri)
function patchMany(pairs, fn) {
  const ag = readAgenda();
  let n = 0;
  for (const [id, arg] of pairs) {
    const a = ag.appts.find((x) => x.id === id);
    if (a) {
      fn(a, arg);
      n++;
    }
  }
  if (n) writeAgenda(ag);
  return n;
}
const patch = (id, fn) => patchMany([[id, null]], (a) => fn(a));
const AMBIGUOUS = ['server_unavailable', 'upstream_error', 'cancelled'];
function inputOf(a, set = settings(), pl = places()) {
  const place = pl.find((x) => x.id === a.place);
  const p = deriveList().find((x) => x.id === a.pid);
  const email = (p && p.anam && p.anam.email) || '';
  return {
    summary: eventTitle(p ? p.full : a.who, typeOf(set, a.type).name, set.privacy),
    start: a.start,
    end: a.end,
    location: place ? (place.online ? 'Online' : [place.name, place.addr].filter(Boolean).join(', ')) : '',
    description: '',
    attendees: a.inv && email ? [email] : [],
    meet: !!(a.meet && place && place.online),
    notify: !!(a.inv && email),
  };
}
const linkOf = (cal, ev, prev) => ({
  cal,
  id: ev.gid,
  up: ev.updated,
  link: ev.link,
  meet: ev.meet || (prev && prev.meet) || '',
  pend: '',
  gone: false,
  err: '',
  src: prev && prev.src ? prev.src : '',
});
// stesso evento già creato in Google da un tentativo non andato a buon fine (stesso titolo e stessa ora)?
async function findTwin(cal, inp) {
  try {
    const r = await api(S.mode).listEvents(cal, dayOf(inp.start), addDays(inp.start, 1), true);
    return r.events.find((e) => e.title === inp.summary && e.start === inp.start) || null;
  } catch (e) {
    return null;
  }
}
// porta in Google l'appuntamento salvato qui. Restituisce { synced } | { local } | { pending, error, code }
export async function pushSave(id, { prevAttendees, retry } = {}) {
  const set = settings();
  const pl = places();
  const a = readAgenda().appts.find((x) => x.id === id);
  if (!a) return { local: true };
  const want = a.gs && a.status !== 'cancelled';
  const cal = want ? calFor(a, set, pl) : '';
  if (!want && !(a.g && a.g.id)) return { local: true };
  if (S.status !== 'ready') {
    patch(id, (x) => {
      x.g = {
        ...(x.g || { cal, id: '' }),
        cal: (x.g && x.g.cal) || cal,
        pend: want ? (x.g && x.g.id ? 'update' : 'create') : 'delete',
      };
    });
    return {
      pending: true,
      error: 'Google Calendar non è collegato: l’appuntamento si sincronizza quando ti ricolleghi.',
    };
  }
  const G = api(S.mode);
  try {
    if (!want || !writable(cal)) {
      // non più in Google (tolta la spunta, annullato) o calendario solo in lettura
      if (a.g && a.g.id) {
        await G.remove(a.g.cal, a.g.id, a.inv);
        forget(a.g.cal, a.g.id);
        patch(id, (x) => {
          x.g = null;
        });
      }
      await G.invalidate();
      return want ? { local: true, readonly: true } : { synced: true };
    }
    const inp = inputOf(a, set, pl);
    let ev;
    if (a.g && a.g.id && a.g.cal === cal) ev = await G.update(cal, a.g.id, inp, { attendees: prevAttendees || [] });
    else {
      ev = retry && a.g && a.g.pend === 'create' ? await findTwin(cal, inp) : null;
      if (!ev) ev = await G.create(cal, inp);
      if (a.g && a.g.id && a.g.cal !== cal) {
        // cambiato studio: l'evento passa al calendario del nuovo studio
        await G.remove(a.g.cal, a.g.id, false).catch(() => queueDel(a.g, false));
        forget(a.g.cal, a.g.id);
      }
    }
    if (!ev || !ev.gid) throw Object.assign(new Error('risposta senza evento'), { code: 'upstream_error' });
    patch(id, (x) => {
      x.g = linkOf(cal, ev, x.g);
    });
    for (const hit of S.cache.values())
      hit.events = hit.events.map((e) => (e.cal === cal && e.gid === ev.gid ? { ...e, ...ev } : e));
    await G.invalidate();
    S.dataV++;
    emit();
    return { synced: true };
  } catch (e) {
    patch(id, (x) => {
      x.g = {
        ...(x.g || { id: '' }),
        cal: (x.g && x.g.id && x.g.cal) || cal,
        pend: want ? (x.g && x.g.id ? 'update' : 'create') : 'delete',
        err: e.code || 'error',
      };
    });
    if (AUTH_CODES.includes(e.code)) fail(e);
    S.dataV++;
    emit();
    return {
      pending: true,
      code: e.code,
      error:
        gcalMessage(e) +
        (AMBIGUOUS.includes(e.code) ? ' Controlla in Google Calendar prima di riprovare: potrebbe esserci già.' : ''),
    };
  }
}
function queueDel(g, inv) {
  const ag = readAgenda();
  if (!ag.del.some((d) => d.cal === g.cal && d.id === g.id)) ag.del.push({ cal: g.cal, id: g.id, inv: !!inv });
  writeAgenda(ag);
}
// appuntamento eliminato qui: si toglie anche da Google (se non riesce, si riprova con «Sincronizza»)
export async function pushDelete(old) {
  if (!old || !old.g || !old.g.id) return { local: true };
  forget(old.g.cal, old.g.id); // anche se Google non risponde subito, non va ripreso come appuntamento
  if (S.status !== 'ready') {
    queueDel(old.g, old.inv);
    return { pending: true };
  }
  try {
    await api(S.mode).remove(old.g.cal, old.g.id, old.inv);
    await api(S.mode).invalidate();
    S.dataV++;
    emit();
    return { synced: true };
  } catch (e) {
    queueDel(old.g, old.inv);
    if (AUTH_CODES.includes(e.code)) fail(e);
    return { pending: true, error: gcalMessage(e) };
  }
}
export const pendingCount = () => {
  const ag = readAgenda();
  return ag.del.length + ag.appts.filter((a) => a.g && a.g.pend).length;
};
// «Sincronizza»: manda a Google le modifiche rimaste indietro (solo dopo un clic: un nuovo tentativo potrebbe duplicare)
export async function retryPending() {
  if (S.status !== 'ready') return { left: pendingCount() };
  const G = api(S.mode);
  let fails = 0;
  for (const d of readAgenda().del) {
    try {
      await G.remove(d.cal, d.id, d.inv);
      const ag = readAgenda();
      writeAgenda({ ...ag, del: ag.del.filter((x) => !(x.cal === d.cal && x.id === d.id)) });
    } catch (e) {
      fails++;
      if (AUTH_CODES.includes(e.code)) {
        fail(e);
        return { left: pendingCount() };
      }
    }
  }
  for (const a of readAgenda().appts.filter((x) => x.g && x.g.pend)) {
    const r = await pushSave(a.id, { retry: true });
    if (r.pending) fails++;
    if (S.status !== 'ready') break;
  }
  await G.invalidate();
  S.dataV++;
  emit();
  return { left: pendingCount(), fails };
}

// ---------------- eventi di Google da collegare ----------------
export function ignoreEvent(k) {
  const ag = readAgenda();
  if (!ag.ignored.includes(k)) writeAgenda({ ...ag, ignored: [...ag.ignored, k] });
  S.dataV++;
  emit();
}
// evento di Google → appuntamento di un paziente (scelto a mano)
export function adoptEvent(ev, pid, who) {
  const set = settings();
  const ag = readAgenda();
  const id = uid('ap');
  ag.appts.push({
    id,
    pid,
    who,
    type: guessType(ev.title, set.types),
    place: ev.place || placeByLoc(ev.loc, places()) || '',
    start: ev.start,
    end: ev.end,
    note: '',
    status: '',
    gs: true,
    inv: false,
    meet: !!ev.meet,
    g: { cal: ev.cal, id: ev.gid, up: ev.updated, link: ev.link, meet: ev.meet, pend: '', gone: false, src: 'google' },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  ag.ignored = ag.ignored.filter((x) => x !== ev.cal + '|' + ev.gid);
  writeAgenda(ag);
  S.dataV++;
  emit();
  return id;
}
export const takeNews = () => {
  const n = S.news;
  S.news = null;
  return n;
};
export const takeNote = () => {
  const n = S.note;
  S.note = '';
  return n;
};
