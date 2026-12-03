// Agenda degli appuntamenti: funzioni pure (niente DOM né archivio del browser), si provano in Node (test/agenda.test.mjs).
// - date in ora locale scritte come testo: giorno «AAAA-MM-GG», ora «AAAA-MM-GGTHH:MM» (è l'ora dello studio, senza fuso);
// - orari degli studi (anche letti da un promemoria scritto a mano: «martedì 9-18, giovedì 8-21») e primi orari liberi;
// - eventi di Google Calendar: lettura, abbinamento ai pazienti (nome nel titolo in qualunque ordine, oppure email), tipo di visita;
// - testi di conferma e promemoria (WhatsApp), file .ics.
// DATI PERSONALI: gli appuntamenti (`studio.agenda.v1`) restano sul dispositivo e nelle copie protette, come i pazienti.
// A Google Calendar vanno solo titolo, giorno, ora e luogo: mai note, misure o dati clinici.

export const AGENDA_KEY = 'studio.agenda.v1';
export const ONLINE_ID = 'online';
export const STATUSES = ['', 'done', 'noshow', 'cancelled']; // '' = in programma
export const STATUS_LABEL = { '': 'In programma', done: 'Fatto', noshow: 'Non presentato', cancelled: 'Annullato' };

// ---------------- date ----------------
const pad = (n) => String(n).padStart(2, '0');
export const dayStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dtStr = (d) => `${dayStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const RE_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_DT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
export const isDay = (s) => typeof s === 'string' && RE_DAY.test(s);
export const isDt = (s) => typeof s === 'string' && RE_DT.test(s);
// giorno a mezzogiorno (così i conti sui giorni non risentono dell'ora legale), ora al minuto
export function toDate(s) {
  const t = RE_DT.exec(String(s || ''));
  if (t) return new Date(+t[1], +t[2] - 1, +t[3], +t[4], +t[5]);
  const d = RE_DAY.exec(String(s || '').slice(0, 10));
  return d ? new Date(+d[1], +d[2] - 1, +d[3], 12, 0) : null;
}
export const dayOf = (dt) => String(dt || '').slice(0, 10);
export const minOfDay = (dt) => Number(String(dt).slice(11, 13)) * 60 + Number(String(dt).slice(14, 16));
export const hm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const at = (day, min) => `${day}T${hm(Math.max(0, Math.min(1439, min)))}`;
export function addDays(day, n) {
  const d = toDate(dayOf(day));
  d.setDate(d.getDate() + n);
  return dayStr(d);
}
export function addMin(dt, n) {
  const d = toDate(dt);
  d.setMinutes(d.getMinutes() + n);
  return dtStr(d);
}
export const dowOf = (day) => toDate(dayOf(day)).getDay(); // 0 domenica … 6 sabato
export const weekStart = (day) => addDays(day, -((dowOf(day) + 6) % 7)); // la settimana parte dal lunedì
export const diffDays = (a, b) => Math.round((toDate(dayOf(b)) - toDate(dayOf(a))) / 86400000);
export const diffMin = (a, b) => Math.round((toDate(b) - toDate(a)) / 60000);
export const todayStr = () => dayStr(new Date());
export const nowStr = () => dtStr(new Date());

export const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
export const GG = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
export const MESI = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];
export const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0]; // lunedì → domenica
const dd = (day) => toDate(dayOf(day));
// «martedì 9 dicembre» (con l'anno se non è quello di `ref`)
export function fmtDayLong(day, ref) {
  const d = dd(day);
  const y = ref ? dd(ref).getFullYear() : d.getFullYear();
  return `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}${d.getFullYear() !== y ? ' ' + d.getFullYear() : ''}`;
}
// «mar 9 dic»
export const fmtDayShort = (day) => {
  const d = dd(day);
  return `${GG[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()].slice(0, 3)}`;
};
export const fmtWhen = (dt, ref) => `${fmtDayLong(dt, ref)} alle ${String(dt).slice(11, 16)}`;
export const fmtRange = (a, b) => `${String(a).slice(11, 16)}–${String(b).slice(11, 16)}`;
// «oggi», «domani», altrimenti il giorno per esteso
export function relDay(day, today) {
  const n = diffDays(today, day);
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  if (n === -1) return 'ieri';
  return fmtDayLong(day, today);
}
// giorni della griglia di un mese (settimane da lunedì a domenica)
export function monthGrid(day) {
  const first = dayOf(day).slice(0, 8) + '01';
  const month = first.slice(0, 7);
  let d = weekStart(first);
  const weeks = [];
  while (weeks.length < 6) {
    const w = Array.from({ length: 7 }, (_, i) => addDays(d, i));
    if (weeks.length && w[0].slice(0, 7) !== month) break;
    weeks.push(w);
    d = addDays(d, 7);
  }
  return weeks;
}

// ---------------- orari degli studi ----------------
// orario: { d: 0-6 (0 = domenica), from: 'HH:MM', to: 'HH:MM' }
const okHM = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(s);
const hmMin = (s) => (s === '24:00' ? 1440 : Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)));
export function normHours(h) {
  const out = [];
  const seen = new Set();
  for (const x of Array.isArray(h) ? h : []) {
    if (!x || typeof x !== 'object') continue;
    const d = Number(x.d);
    if (!Number.isInteger(d) || d < 0 || d > 6 || !okHM(x.from) || !okHM(x.to) || hmMin(x.from) >= hmMin(x.to))
      continue;
    const k = `${d}|${x.from}|${x.to}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ d, from: x.from, to: x.to });
  }
  return out
    .sort((a, b) => DOW_ORDER.indexOf(a.d) - DOW_ORDER.indexOf(b.d) || hmMin(a.from) - hmMin(b.from))
    .slice(0, 28);
}
// intervalli [da, a] in minuti di un giorno della settimana (uniti se si toccano)
export function intervalsOn(hours, dow) {
  const iv = normHours(hours)
    .filter((x) => x.d === dow)
    .map((x) => [hmMin(x.from), hmMin(x.to)])
    .sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const r of iv) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([...r]);
  }
  return out;
}
export const isOpen = (hours, day, min) => intervalsOn(hours, dowOf(day)).some(([f, t]) => min >= f && min < t);
// dentro l'orario per tutta la durata?
export const fitsHours = (hours, start, end) =>
  dayOf(start) === dayOf(end) &&
  intervalsOn(hours, dowOf(start)).some(([f, t]) => minOfDay(start) >= f && minOfDay(end) <= t);
const shortHM = (s) => (s.endsWith(':00') ? String(Number(s.slice(0, 2))) : `${Number(s.slice(0, 2))}:${s.slice(3)}`);
// «mar 9–18 · gio 8–21»
export function hoursText(hours) {
  const by = new Map();
  for (const x of normHours(hours)) {
    const t = `${shortHM(x.from)}–${shortHM(x.to)}`;
    by.set(x.d, by.has(x.d) ? `${by.get(x.d)}, ${t}` : t);
  }
  return [...by.entries()].map(([d, t]) => `${GG[d]} ${t}`).join(' · ');
}

// promemoria scritto a mano → orari: «martedì 9-18, giovedì 8-21», «lun-ven 9:00-13:00», «mar e gio dalle 15 alle 19»,
// «lunedì 9-13 e 15-19», «mercoledì pomeriggio». È una proposta: l'utente la controlla prima di usarla.
const DAY_NUM = { lun: 1, mar: 2, mer: 3, gio: 4, ven: 5, sab: 6, dom: 0 };
const DAY_W =
  '(lun(?:edi)?|mar(?:tedi)?|mer(?:coledi)?|gio(?:vedi)?|ven(?:erdi)?|sab(?:ato)?|dom(?:enica)?)\\.?(?![a-z])';
const TOKEN = new RegExp(
  `${DAY_W}(?:\\s*-\\s*${DAY_W})?` +
    '|(?:dall[ea]\\s*|dalle ore\\s*)?(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:-|alle|a)\\s*(\\d{1,2})(?:[:.](\\d{2}))?' +
    '|(mattin[ao]|pomeriggio|sera)',
  'g',
);
const PARTS = {
  mattina: ['09:00', '13:00'],
  mattino: ['09:00', '13:00'],
  pomeriggio: ['14:00', '19:00'],
  sera: ['18:00', '21:00'],
};
const nrm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[–—]/g, '-');
export function parseHours(text) {
  const t = nrm(text);
  const out = [];
  let pend = [];
  let last = [];
  let kind = '';
  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(t); m; m = TOKEN.exec(t)) {
    if (m[1]) {
      if (kind === 'time') pend = [];
      const a = DAY_NUM[m[1].slice(0, 3)];
      if (m[2]) {
        const b = DAY_NUM[m[2].slice(0, 3)];
        const ia = DOW_ORDER.indexOf(a);
        const ib = DOW_ORDER.indexOf(b);
        if (ib >= ia) for (let i = ia; i <= ib; i++) pend.push(DOW_ORDER[i]);
      } else pend.push(a);
      kind = 'day';
      continue;
    }
    let from;
    let to;
    if (m[7]) [from, to] = PARTS[m[7]];
    else {
      const h1 = Number(m[3]);
      const h2 = Number(m[5]);
      const m1 = Number(m[4] || 0);
      const m2 = Number(m[6] || 0);
      if (h1 > 23 || h2 > 24 || m1 > 59 || m2 > 59) continue;
      from = `${pad(h1)}:${pad(m1)}`;
      to = h2 === 24 ? '24:00' : `${pad(h2)}:${pad(m2)}`;
      if (hmMin(from) >= hmMin(to)) continue;
    }
    const days = pend.length ? pend : last;
    days.forEach((d) => out.push({ d, from, to }));
    if (pend.length) last = pend;
    kind = 'time';
  }
  return normHours(out);
}

// ---------------- primi orari liberi ----------------
// hours: orari del luogo scelto; busy: [{start, end}] già occupati (qualunque studio: non si è in due posti).
// Propone al massimo `perDay` orari al giorno, uno dopo l'altro (prima i buchi, poi di seguito), fino a `max`.
export function freeSlots({ hours, from, days = 28, dur = 30, busy = [], step = 15, max = 8, perDay = 3 }) {
  const out = [];
  const d0 = dayOf(from);
  for (let i = 0, day = d0; i < days && out.length < max; i++, day = addDays(day, 1)) {
    const ivs = intervalsOn(hours, dowOf(day));
    if (!ivs.length) continue;
    const b = busy
      .filter((x) => isDt(x.start) && isDt(x.end) && dayOf(x.start) <= day && dayOf(x.end) >= day)
      .map((x) => [dayOf(x.start) < day ? 0 : minOfDay(x.start), dayOf(x.end) > day ? 1440 : minOfDay(x.end)]);
    let n = 0;
    for (const [f, t] of ivs) {
      let s = Math.ceil(f / step) * step;
      if (day === d0 && isDt(from)) s = Math.max(s, Math.ceil(minOfDay(from) / step) * step);
      while (s + dur <= t && n < perDay && out.length < max) {
        const clash = b.filter(([bf, bt]) => bf < s + dur && bt > s);
        if (clash.length) {
          s = Math.ceil(Math.max(...clash.map((c) => c[1])) / step) * step;
          continue;
        }
        out.push({ start: at(day, s), end: at(day, s + dur) });
        n++;
        s = Math.ceil((s + dur) / step) * step;
      }
    }
  }
  return out;
}
// appuntamenti che si sovrappongono a [start, end)
export const overlaps = (list, start, end, skipId) =>
  list.filter((x) => x && x.id !== skipId && x.start < end && x.end > start);

// ---------------- impaginazione di una giornata (eventi accavallati uno accanto all'altro) ----------------
// items: [{ id, s, e }] in minuti → { id: { col, cols } }
export function layoutDay(items) {
  const sorted = [...items].sort((a, b) => a.s - b.s || b.e - a.e);
  const res = {};
  let group = [];
  let cols = [];
  let end = -1;
  const close = () => {
    group.forEach((id) => {
      res[id].cols = cols.length;
    });
    group = [];
    cols = [];
  };
  for (const it of sorted) {
    if (it.s >= end) {
      close();
      end = -1;
    }
    let c = cols.findIndex((e) => e <= it.s);
    if (c < 0) {
      c = cols.length;
      cols.push(it.e);
    } else cols[c] = it.e;
    res[it.id] = { col: c, cols: 1 };
    group.push(it.id);
    end = Math.max(end, it.e);
  }
  close();
  return res;
}

// ---------------- tipi di visita, colori, impostazioni ----------------
export const DEFAULT_TYPES = [
  { id: 'first', name: 'Prima visita', min: 60 },
  { id: 'ctrl', name: 'Visita di controllo', min: 30 },
];
// colori degli studi (chiari abbastanza per il testo bianco); «Online» ha il suo
export const COLORS = [
  '#0f766e',
  '#2563eb',
  '#c2410c',
  '#7c3aed',
  '#be185d',
  '#15803d',
  '#a16207',
  '#0e7490',
  '#475569',
];
export const ONLINE_COLOR = '#7c3aed';
export const colorOf = (s, i) =>
  s && /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : COLORS[(i || 0) % COLORS.length];
const str = (x, n = 120) =>
  String(x == null ? '' : x)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
const txt = (x, n) =>
  String(x == null ? '' : x)
    .replace(/\r\n?/g, '\n')
    .slice(0, n);
const https = (u) => (typeof u === 'string' && /^https:\/\/[^\s<>"]+$/.test(u) ? u.slice(0, 600) : '');
const num = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : 0);
const strArr = (a, n) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x).slice(-n) : []);
export function normTypes(t) {
  const out = [];
  const seen = new Set();
  for (const x of Array.isArray(t) && t.length ? t : DEFAULT_TYPES) {
    if (!x || typeof x !== 'object') continue;
    const id = str(x.id, 40) || 'ty' + Math.random().toString(36).slice(2, 8);
    const name = str(x.name, 60);
    if (!name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, min: Math.min(480, Math.max(5, Math.round(Number(x.min) || 30))) });
  }
  return (out.length ? out : DEFAULT_TYPES.map((x) => ({ ...x }))).slice(0, 20);
}
// messaggi di serie: {nome} {tipo} {quando} {giorno} {ora} {dove} {meet} {link} {professionista}
export const DEFAULT_MSG = {
  conf: 'Ciao {nome}, ti confermo l’appuntamento: {tipo}, {quando}, {dove}.\n{meet}\nA presto!\n{professionista}',
  rem: 'Ciao {nome}, ti ricordo l’appuntamento di {giorno} alle {ora}, {dove} ({tipo}).\n{meet}\nSe hai un imprevisto avvisami appena puoi. A presto!\n{professionista}',
  book: 'Ciao {nome}, è il momento del prossimo controllo. Puoi prenotarlo qui, scegliendo giorno e ora: {link}\nA presto!\n{professionista}',
};
export const MSG_KINDS = [
  ['conf', 'Conferma'],
  ['rem', 'Promemoria'],
  ['book', 'Invito a prenotare'],
];
export function normAgendaSet(s) {
  const o = s && typeof s === 'object' ? s : {};
  const m = o.msg && typeof o.msg === 'object' ? o.msg : {};
  const online = o.online && typeof o.online === 'object' ? o.online : {};
  const h = (x, lo, hi) =>
    Number.isInteger(Number(x)) && x !== '' && x != null ? Math.min(hi, Math.max(lo, Number(x))) : null;
  return {
    types: normTypes(o.types),
    ctrlWeeks: Math.min(26, Math.max(1, Math.round(Number(o.ctrlWeeks) || 4))),
    privacy: ['full', 'initials', 'type'].includes(o.privacy) ? o.privacy : 'full',
    cc:
      String(o.cc || '39')
        .replace(/\D/g, '')
        .slice(0, 4) || '39',
    book: https(o.book),
    msg: { conf: txt(m.conf, 1000), rem: txt(m.rem, 1000), book: txt(m.book, 1000) },
    defCal: str(o.defCal, 200),
    extra: strArr(o.extra, 20), // calendari mostrati solo come «altri impegni»
    online: {
      hours: normHours(online.hours),
      color: /^#[0-9a-f]{6}$/i.test(online.color || '') ? online.color : '',
      cal: str(online.cal, 200),
    },
    weekend: ['auto', 'show', 'hide'].includes(o.weekend) ? o.weekend : 'auto',
    from: h(o.from, 0, 22),
    to: h(o.to, 2, 24),
    google: o.google === 'off' ? 'off' : 'auto',
    clientId: /^[\w.-]+\.apps\.googleusercontent\.com$/.test(String(o.clientId || '').trim())
      ? String(o.clientId).trim()
      : '',
    invite: !!o.invite,
  };
}
export const typeOf = (set, id) =>
  (set.types || DEFAULT_TYPES).find((t) => t.id === id) || { id: id || '', name: 'Appuntamento', min: 30 };

// luoghi in cui si ricevono: studi del Profilo (con orari, colore e calendario Google) più «Online» se attivo.
// Uno studio senza orari ma con il promemoria scritto a mano («martedì 9-18, giovedì 8-21») usa gli orari letti da lì.
export function placesOf(prac, set) {
  const out = ((prac && prac.studios) || []).map((s, i) => {
    const own = normHours(s.hours);
    const fromNote = own.length ? [] : parseHours(s.note);
    return {
      id: s.id,
      name: s.name,
      addr: [s.addr, s.city && !normWords(s.name).includes(normWords(s.city)[0]) ? s.city : '']
        .filter(Boolean)
        .join(', '),
      hours: own.length ? own : fromNote,
      fromNote: fromNote.length > 0,
      color: colorOf(s, i),
      cal: s.cal || '',
      note: s.note || '',
    };
  });
  if (!prac || prac.online !== false)
    out.push({
      id: ONLINE_ID,
      name: 'Online',
      addr: '',
      hours: normHours(set && set.online && set.online.hours),
      color: (set && set.online && set.online.color) || ONLINE_COLOR,
      cal: (set && set.online && set.online.cal) || '',
      online: true,
    });
  return out;
}
// orari usati per proporre i posti liberi: quelli del luogo; se non ne ha, l'unione di tutti gli studi; se nessuno, lun-ven 9-19
export function hoursFor(place, places) {
  if (place && place.hours && place.hours.length) return place.hours;
  const all = normHours((places || []).flatMap((p) => p.hours || []));
  if (all.length) return all;
  return [1, 2, 3, 4, 5].map((d) => ({ d, from: '09:00', to: '19:00' }));
}

// ---------------- appuntamenti ----------------
const normG = (g) =>
  g && typeof g === 'object' && typeof g.cal === 'string' && g.cal
    ? {
        cal: str(g.cal, 200),
        id: str(g.id, 200),
        up: str(g.up, 40),
        link: https(g.link),
        meet: https(g.meet),
        pend: ['create', 'update', 'delete'].includes(g.pend) ? g.pend : '',
        inv: !!g.inv,
        gone: !!g.gone,
        err: str(g.err, 40),
        src: g.src === 'google' ? 'google' : '',
      }
    : null;
export function normAppt(a) {
  if (!a || typeof a !== 'object' || !isDt(a.start)) return null;
  const start = String(a.start).slice(0, 16);
  const end = isDt(a.end) && String(a.end).slice(0, 16) > start ? String(a.end).slice(0, 16) : addMin(start, 30);
  return {
    id: str(a.id, 40) || 'ap' + Math.random().toString(36).slice(2, 10),
    pid: str(a.pid, 40),
    who: str(a.who, 80),
    type: str(a.type, 40),
    place: str(a.place, 40),
    start,
    end,
    note: txt(a.note, 1000),
    status: STATUSES.includes(a.status) ? a.status : '',
    gs: !!a.gs, // da tenere anche in Google Calendar
    inv: !!a.inv, // invito al paziente via email (lo manda Google Calendar)
    meet: !!a.meet, // link di Google Meet (visite online)
    g: normG(a.g),
    conf: num(a.conf), // conferma mandata (istante)
    rem: num(a.rem), // promemoria mandato (istante)
    createdAt: num(a.createdAt) || Date.now(),
    updatedAt: num(a.updatedAt) || Date.now(),
  };
}
export function normAgenda(x) {
  const o = x && typeof x === 'object' ? x : {};
  const seen = new Set();
  const appts = [];
  for (const a of (Array.isArray(o.appts) ? o.appts : []).map(normAppt).filter(Boolean)) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    appts.push(a);
  }
  appts.sort((a, b) => a.start.localeCompare(b.start));
  return {
    v: 1,
    appts: appts.slice(-5000),
    ignored: strArr(o.ignored, 1000), // eventi di Google da non abbinare («cal|id»)
    del: (Array.isArray(o.del) ? o.del : [])
      .filter((d) => d && typeof d.cal === 'string' && typeof d.id === 'string' && d.cal && d.id)
      .slice(-200)
      .map((d) => ({ cal: d.cal, id: d.id, inv: !!d.inv })), // da togliere anche da Google (non riuscito)
  };
}
// copie unite: per ogni appuntamento vince il più recente
export function mergeAgenda(cur, inc) {
  const a = normAgenda(cur);
  const b = normAgenda(inc);
  const by = new Map(a.appts.map((x) => [x.id, x]));
  for (const x of b.appts) if (!by.has(x.id) || x.updatedAt > by.get(x.id).updatedAt) by.set(x.id, x);
  return normAgenda({
    appts: [...by.values()],
    ignored: [...new Set([...a.ignored, ...b.ignored])],
    del: [...a.del, ...b.del.filter((d) => !a.del.some((x) => x.cal === d.cal && x.id === d.id))],
  });
}
// prossimo appuntamento in programma di un paziente (da adesso in poi)
export const nextOf = (appts, pid, now) =>
  appts.filter((a) => a.pid === pid && !a.status && a.end > now).sort((a, b) => a.start.localeCompare(b.start))[0] ||
  null;
// ultimo appuntamento passato (non annullato né saltato)
export const lastApptOf = (appts, pid, now) =>
  appts
    .filter((a) => a.pid === pid && a.status !== 'cancelled' && a.status !== 'noshow' && a.end <= now)
    .sort((a, b) => b.start.localeCompare(a.start))[0] || null;

// per ogni paziente: prossimo appuntamento in programma e giorno dell'ultimo appuntamento passato (una sola passata, anche con
// migliaia di appuntamenti)
export function apptIndex(appts, now) {
  const next = new Map();
  const last = new Map();
  for (const a of appts) {
    if (!a.pid) continue;
    if (!a.status && a.end > now) {
      const c = next.get(a.pid);
      if (!c || a.start < c.start) next.set(a.pid, a);
    } else if (a.status !== 'cancelled' && a.status !== 'noshow' && a.end <= now) {
      const d = dayOf(a.start);
      if (!last.has(a.pid) || d > last.get(a.pid)) last.set(a.pid, d);
    }
  }
  return { next, last };
}
// «Da fissare»: pazienti in corso, senza appuntamenti in programma, con l'ultima visita di almeno `weeks` settimane fa
// (o che lo sarà entro `soon` giorni). rows: [{ id, status, last: 'AAAA-MM-GG', next: appuntamento in programma o null }]
export function dueList(rows, { today, weeks = 4, soon = 7 }) {
  return rows
    .filter((r) => !r.status && r.last && !r.next)
    .map((r) => ({ ...r, due: addDays(r.last, weeks * 7) }))
    .filter((r) => r.due <= addDays(today, soon))
    .sort((a, b) => a.due.localeCompare(b.due) || String(a.full || '').localeCompare(String(b.full || ''), 'it'));
}

// ---------------- Google Calendar ----------------
// evento di Google (dal connettore di Claude o dall'API) → forma comune; null se illeggibile
export function fromGoogle(e, cal) {
  if (!e || typeof e !== 'object' || !e.id) return null;
  const s = e.start || {};
  const en = e.end || {};
  const allDay = !!s.date && !s.dateTime;
  const start = s.dateTime ? dtStr(new Date(s.dateTime)) : isDay(s.date) ? s.date + 'T00:00' : '';
  if (!isDt(start)) return null;
  let end = en.dateTime ? dtStr(new Date(en.dateTime)) : isDay(en.date) ? en.date + 'T00:00' : '';
  if (!isDt(end) || end <= start) end = allDay ? addMin(start, 1440) : addMin(start, 30);
  const att = Array.isArray(e.attendees) ? e.attendees : [];
  const emails = att
    .filter((x) => x && typeof x.email === 'string' && !x.self && !x.organizer && !x.resource)
    .map((x) => x.email.toLowerCase().trim());
  const video = ((e.conferenceData && e.conferenceData.entryPoints) || []).find(
    (x) => x && x.entryPointType === 'video',
  );
  return {
    gid: String(e.id),
    cal: String(cal || ''),
    title: str(e.summary, 200),
    start,
    end,
    allDay,
    loc: str(e.location, 200),
    emails,
    status: e.status || 'confirmed',
    updated: String(e.updated || ''),
    link: https(e.htmlLink),
    meet: https(e.hangoutLink) || https(video && video.uri),
    free: e.transparency === 'transparent',
  };
}
// calendario principale: il suo id è l'indirizzo email dell'account
export const isPrimaryId = (id) =>
  /^[^@\s#]+@[^@\s]+\.[a-z]{2,}$/i.test(String(id || '')) && !/calendar\.google\.com$/i.test(String(id));

// parole per confrontare i nomi (minuscole, senza accenti)
export const normWords = (s) =>
  nrm(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 1);
// paziente di un evento: stessa email di un invitato, oppure cognome e nome tutti nel titolo (in qualunque ordine).
// patients: [{ id, surname, first, email }]. Restituisce { pid, how } | { ambiguous: [id] } | null
export function matchPatient(ev, patients) {
  const emails = (ev.emails || []).map((x) => String(x).toLowerCase());
  if (emails.length) {
    const hit = patients.filter((p) => p.email && emails.includes(String(p.email).toLowerCase().trim()));
    if (hit.length === 1) return { pid: hit[0].id, how: 'email' };
  }
  const tw = new Set(normWords(ev.title));
  if (!tw.size) return null;
  const score = (p) => normWords(p.surname).length + normWords(p.first).length;
  const hits = patients.filter((p) => {
    const sw = normWords(p.surname);
    const fw = normWords(p.first);
    return sw.length && fw.length && sw.every((w) => tw.has(w)) && fw.every((w) => tw.has(w));
  });
  if (!hits.length) return null;
  const best = Math.max(...hits.map(score));
  const top = hits.filter((p) => score(p) === best);
  return top.length === 1 ? { pid: top[0].id, how: 'name' } : { ambiguous: top.map((p) => p.id) };
}
// tipo di visita dal titolo («Rossi Mario - Controllo», «Prima visita (Giulia Neri)»)
export function guessType(title, types) {
  const t = nrm(title);
  for (const ty of types || [])
    if (!['first', 'ctrl'].includes(ty.id) && nrm(ty.name).length > 2 && t.includes(nrm(ty.name))) return ty.id;
  if (/prima visita|\bprima\b|primo (appuntamento|incontro)|nuovo paziente/.test(t)) return 'first';
  if (/controll|follow.?up|visita di controllo/.test(t)) return 'ctrl';
  return '';
}
// nome probabile nel titolo di una prenotazione (tolti tipo di visita, parentesi e trattini): per creare la cartella
export function nameFromTitle(title, types) {
  let t = String(title || '').replace(/[()[\]|:–—-]+/g, ' ');
  const kill = [
    ...(types || []).map((x) => x.name),
    'prima visita',
    'visita di controllo',
    'controllo',
    'visita',
    'nutrizionale',
    'appuntamento',
    'online',
    'prenotazione',
    'consulenza',
  ];
  for (const k of kill.sort((a, b) => b.length - a.length))
    t = t.replace(new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'ig'), ' ');
  return t.replace(/\s+/g, ' ').trim().slice(0, 60);
}
// calendari di Google proposti per gli studi: una parola caratteristica dello studio (nome, città, indirizzo, nota) nel nome del calendario.
// Solo le proposte senza dubbi (un calendario per studio, mai lo stesso per due studi).
const GENERIC = new Set([
  'studio',
  'studi',
  'visite',
  'visita',
  'centro',
  'calendario',
  'ambulatorio',
  'sede',
  'via',
  'viale',
  'piazza',
  'corso',
  'largo',
  'della',
  'delle',
  'dello',
  'degli',
  'societa',
  'cooperativa',
  'sociale',
  'online',
]);
export function suggestCals(places, calendars) {
  const out = {};
  const used = new Map();
  for (const p of places) {
    if (p.cal || p.online) continue;
    const toks = normWords([p.name, p.addr, p.note].join(' ')).filter(
      (w) => w.length >= 4 && !GENERIC.has(w) && !/^\d+$/.test(w),
    );
    if (!toks.length) continue;
    const cand = calendars.filter((c) => !isPrimaryId(c.id) && toks.some((t) => normWords(c.name).includes(t)));
    if (cand.length !== 1) continue;
    out[p.id] = cand[0].id;
    used.set(cand[0].id, (used.get(cand[0].id) || 0) + 1);
  }
  for (const [k, v] of Object.entries(out)) if (used.get(v) > 1) delete out[k];
  return out;
}

// titolo dell'evento in Google Calendar (privacy: nome completo, sole iniziali o solo il tipo di visita)
export function eventTitle(who, typeName, privacy) {
  const name = str(who, 80);
  const ini = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + '.')
    .join(' ');
  if (privacy === 'type' || !name) return typeName;
  return `${privacy === 'initials' ? ini : name} – ${typeName}`;
}

// ---------------- messaggi (WhatsApp, copia) ----------------
const lower1 = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
// «presso Studio X, Via Roma 1» oppure «online (videochiamata)»
export const whereText = (place) =>
  !place
    ? ''
    : place.online
      ? 'online (videochiamata)'
      : `presso ${place.name}${place.addr && !normWords(place.name).join(' ').includes(normWords(place.addr).join(' ')) ? ', ' + place.addr : ''}`;
// riempie un messaggio; le righe con soli segnaposto vuoti spariscono
export function fillMsg(tpl, v) {
  return String(tpl || '')
    .split('\n')
    .map((line) => {
      const had = /\{(\w+)\}/.test(line);
      const out = line.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k] == null ? '' : v[k]) : m));
      return had && !out.trim() ? null : out;
    })
    .filter((l) => l !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
export function msgVars(a, { patientFirst, place, typeName, today, prac, link }) {
  return {
    nome: patientFirst || '',
    tipo: lower1(typeName || 'appuntamento'),
    quando: fmtWhen(a.start, today),
    giorno:
      relDay(dayOf(a.start), today) === 'domani'
        ? `domani, ${fmtDayLong(a.start, today)}`
        : relDay(dayOf(a.start), today),
    ora: a.start.slice(11, 16),
    dove: whereText(place),
    meet: a.g && a.g.meet ? `Link per la videochiamata: ${a.g.meet}` : '',
    link: link || '',
    professionista: (prac && prac.name) || '',
  };
}
// numero per WhatsApp: solo cifre col prefisso del paese (un cellulare italiano scritto senza prefisso prende +39)
export function waPhone(phone, cc = '39') {
  let d = String(phone || '').trim();
  const plus = d.startsWith('+') || d.startsWith('00');
  d = d.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (!plus && cc && !d.startsWith(cc) && d.length >= 6 && d.length <= 11) d = cc + d;
  return d.length >= 8 && d.length <= 15 ? d : '';
}
export const waLink = (phone, text, cc) => {
  const n = waPhone(phone, cc);
  return `https://wa.me/${n}?text=${encodeURIComponent(text || '')}`;
};

// ---------------- file .ics (qualsiasi calendario) ----------------
const icsEsc = (s) =>
  String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
const icsDt = (dt) => dt.replace(/[-:]/g, '').slice(0, 13) + '00';
function fold(line) {
  const out = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  out.push(rest);
  return out.join('\r\n');
}
// items: [{ id, start, end, title, where, desc }] — ora «fluttuante» (quella locale di chi apre il file)
export function buildIcs(items, stamp = new Date()) {
  const ts = stamp.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Software Coach//Agenda//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  for (const it of items) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${it.id}@software-coach`,
      `DTSTAMP:${ts}`,
      `DTSTART:${icsDt(it.start)}`,
      `DTEND:${icsDt(it.end)}`,
      `SUMMARY:${icsEsc(it.title)}`,
    );
    if (it.where) lines.push(`LOCATION:${icsEsc(it.where)}`);
    if (it.desc) lines.push(`DESCRIPTION:${icsEsc(it.desc)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
