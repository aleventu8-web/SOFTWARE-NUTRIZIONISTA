// Agenda (studio/src/agenda.js): date e settimane, orari degli studi (anche letti da un promemoria scritto a mano), primi orari
// liberi, eventi accavallati, eventi di Google Calendar (lettura, abbinamento ai pazienti, tipo di visita, calendari degli studi),
// appuntamenti (dati, unione delle copie, prossimo, «da fissare»), titoli per Google (privacy), messaggi WhatsApp, file .ics.
// Persone inventate («Rossi Mario»…); niente studi veri.
process.env.TZ = 'Europe/Rome';
const A = await import('../studio/src/agenda.js');
const {
  addDays,
  addMin,
  weekStart,
  monthGrid,
  fmtDayLong,
  fmtWhen,
  relDay,
  parseHours,
  normHours,
  intervalsOn,
  isOpen,
  fitsHours,
  hoursText,
  freeSlots,
  overlaps,
  layoutDay,
  normAgenda,
  mergeAgenda,
  normAgendaSet,
  nextOf,
  dueList,
  fromGoogle,
  isPrimaryId,
  matchPatient,
  guessType,
  nameFromTitle,
  suggestCals,
  eventTitle,
  placesOf,
  hoursFor,
  fillMsg,
  msgVars,
  waPhone,
  waLink,
  buildIcs,
  DEFAULT_MSG,
  apptIndex,
} = A;

let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const J = (x) => JSON.stringify(x);

// ---------- date ----------
ok(
  weekStart('2026-12-03') === '2026-11-30' && weekStart('2026-12-06') === '2026-11-30',
  'A1. la settimana parte dal lunedì',
);
ok(
  addDays('2026-03-28', 2) === '2026-03-30' && addDays('2026-12-31', 1) === '2027-01-01',
  'A2. giorni anche col cambio d’ora e d’anno',
);
ok(addMin('2026-12-09T23:45', 30) === '2026-12-10T00:15', 'A3. minuti oltre la mezzanotte');
const g = monthGrid('2026-12-15');
ok(
  g.length === 5 && g[0][0] === '2026-11-30' && g[4][6] === '2027-01-03',
  'A4. griglia del mese da lunedì (dicembre 2026: 5 settimane)',
);
ok(
  fmtDayLong('2026-12-09') === 'mercoledì 9 dicembre' &&
    fmtDayLong('2027-01-04', '2026-12-09') === 'lunedì 4 gennaio 2027',
  'A5. giorno per esteso, anno solo se diverso',
);
ok(fmtWhen('2026-12-09T10:30') === 'mercoledì 9 dicembre alle 10:30', 'A6. «mercoledì 9 dicembre alle 10:30»');
ok(
  relDay('2026-12-04', '2026-12-03') === 'domani' && relDay('2026-12-03', '2026-12-03') === 'oggi',
  'A7. oggi e domani',
);

// ---------- orari ----------
const P1 = parseHours('martedì 9-18, giovedì 8-21');
ok(
  J(P1) ===
    J([
      { d: 2, from: '09:00', to: '18:00' },
      { d: 4, from: '08:00', to: '21:00' },
    ]),
  'B1. «martedì 9-18, giovedì 8-21»',
);
ok(
  J(parseHours('Lunedì 17-19 e mercoledì 15-19')) ===
    J([
      { d: 1, from: '17:00', to: '19:00' },
      { d: 3, from: '15:00', to: '19:00' },
    ]),
  'B2. due giorni con «e»',
);
ok(
  parseHours('lun-ven 9:00-13:00')
    .map((x) => x.d)
    .join() === '1,2,3,4,5',
  'B3. «lun-ven»',
);
ok(
  J(parseHours('mar e gio dalle 15 alle 19')) ===
    J([
      { d: 2, from: '15:00', to: '19:00' },
      { d: 4, from: '15:00', to: '19:00' },
    ]),
  'B4. «mar e gio dalle 15 alle 19»',
);
ok(
  J(parseHours('lunedì 9-13 e 15-19')) ===
    J([
      { d: 1, from: '09:00', to: '13:00' },
      { d: 1, from: '15:00', to: '19:00' },
    ]),
  'B5. due fasce nello stesso giorno',
);
ok(J(parseHours('venerdì 8.30-12.30')) === J([{ d: 5, from: '08:30', to: '12:30' }]), 'B6. minuti col punto');
ok(J(parseHours('mercoledì pomeriggio')) === J([{ d: 3, from: '14:00', to: '19:00' }]), 'B7. «pomeriggio» = 14-19');
ok(
  parseHours('tutti i giorni su appuntamento').length === 0 && parseHours('').length === 0,
  'B8. niente orari se non ci sono giorni e ore',
);
ok(
  normHours([
    { d: 2, from: '18:00', to: '09:00' },
    { d: 9, from: '09:00', to: '10:00' },
    { d: 1, from: '9', to: '10' },
  ]).length === 0,
  'B9. orari sbagliati scartati',
);
const H = [
  { d: 2, from: '09:00', to: '13:00' },
  { d: 2, from: '12:00', to: '18:00' },
  { d: 4, from: '08:00', to: '21:00' },
];
ok(J(intervalsOn(H, 2)) === J([[540, 1080]]), 'B10. fasce che si toccano unite');
ok(isOpen(H, '2026-12-08', 600) && !isOpen(H, '2026-12-09', 600), 'B11. aperto martedì alle 10, chiuso mercoledì');
ok(
  fitsHours(H, '2026-12-10T20:30', '2026-12-10T21:00') && !fitsHours(H, '2026-12-10T20:45', '2026-12-10T21:15'),
  'B12. dentro o fuori orario per tutta la durata',
);
ok(hoursText(P1) === 'mar 9–18 · gio 8–21', 'B13. orari in breve: «mar 9–18 · gio 8–21»');

// ---------- orari liberi ----------
const tue = [{ d: 2, from: '09:00', to: '12:00' }];
const fs1 = freeSlots({
  hours: tue,
  from: '2026-12-08T00:00',
  days: 14,
  dur: 30,
  busy: [{ start: '2026-12-08T09:30', end: '2026-12-08T10:00' }],
});
ok(
  fs1
    .slice(0, 3)
    .map((s) => s.start.slice(11))
    .join() === '09:00,10:00,10:30',
  'C1. salta l’ora occupata e propone uno dopo l’altro',
);
ok(fs1.length === 6 && fs1[3].start === '2026-12-15T09:00', 'C2. al massimo 3 al giorno, poi la settimana dopo');
const fs2 = freeSlots({ hours: tue, from: '2026-12-08T10:10', days: 1, dur: 60 });
ok(
  fs2.map((s) => s.start.slice(11)).join() === '10:15',
  'C3. si parte da adesso (arrotondato al quarto d’ora) e serve tutta la durata',
);
ok(
  freeSlots({ hours: [], from: '2026-12-08T00:00', days: 7, dur: 30 }).length === 0,
  'C4. senza orari niente proposte',
);
ok(
  overlaps([{ id: 'a', start: '2026-12-08T10:00', end: '2026-12-08T10:30' }], '2026-12-08T10:15', '2026-12-08T10:45')
    .length === 1 &&
    overlaps([{ id: 'a', start: '2026-12-08T10:00', end: '2026-12-08T10:30' }], '2026-12-08T10:30', '2026-12-08T11:00')
      .length === 0,
  'C5. sovrapposizioni (attaccati non si sovrappongono)',
);
const pl = placesOf(
  { studios: [{ id: 's1', name: 'Studio Nord', addr: 'Via Prova 1', city: 'Milano', hours: tue }], online: true },
  normAgendaSet({}),
);
ok(
  pl.length === 2 && pl[1].online && J(hoursFor(pl[1], pl)) === J(tue) && hoursFor(null, []).length === 5,
  'C6. «Online» senza orari usa quelli degli studi; nessuno studio: lun-ven 9-19',
);

// ---------- giornata ----------
const L = layoutDay([
  { id: 'a', s: 540, e: 600 },
  { id: 'b', s: 570, e: 630 },
  { id: 'c', s: 600, e: 660 },
  { id: 'd', s: 700, e: 730 },
]);
ok(
  L.a.col === 0 && L.b.col === 1 && L.c.col === 0 && L.a.cols === 2 && L.c.cols === 2 && L.d.cols === 1,
  'D1. eventi accavallati uno accanto all’altro',
);

// ---------- appuntamenti ----------
const ag = normAgenda({
  appts: [
    {
      id: 'x',
      start: '2026-12-09T10:00',
      end: '2026-12-09T09:00',
      pid: 'p1',
      status: 'boh',
      g: { cal: 'c1', id: 'e1', link: 'javascript:alert(1)' },
    },
    { start: 'ieri' },
  ],
});
ok(
  ag.appts.length === 1 &&
    ag.appts[0].end === '2026-12-09T10:30' &&
    ag.appts[0].status === '' &&
    ag.appts[0].g.link === '',
  'E1. dati ripuliti: fine dopo l’inizio, stato valido, solo link https',
);
const m = mergeAgenda(
  { appts: [{ id: 'x', start: '2026-12-09T10:00', updatedAt: 5, note: 'vecchia' }] },
  {
    appts: [
      { id: 'x', start: '2026-12-09T11:00', updatedAt: 9, note: 'nuova' },
      { id: 'y', start: '2026-12-10T10:00' },
    ],
    ignored: ['c|e9'],
  },
);
ok(
  m.appts.length === 2 && m.appts[0].note === 'nuova' && m.ignored[0] === 'c|e9',
  'E2. copie unite: vince l’appuntamento più recente',
);
const list = [
  { id: '1', pid: 'p1', start: '2026-12-01T10:00', end: '2026-12-01T10:30', status: 'done' },
  { id: '2', pid: 'p1', start: '2026-12-15T10:00', end: '2026-12-15T10:30', status: '' },
  { id: '3', pid: 'p1', start: '2026-12-10T10:00', end: '2026-12-10T10:30', status: 'cancelled' },
];
ok(
  nextOf(list, 'p1', '2026-12-03T09:00').id === '2' && !nextOf(list, 'p2', '2026-12-03T09:00'),
  'E3. prossimo appuntamento (gli annullati non contano)',
);
const ix = apptIndex(list, '2026-12-03T09:00');
ok(
  ix.next.get('p1').id === '2' && ix.last.get('p1') === '2026-12-01' && !ix.next.has('p2'),
  'E3b. in una passata: prossimo e ultimo appuntamento di ogni paziente',
);
const plN = placesOf(
  { studios: [{ id: 's9', name: 'Studio Est', note: 'martedì 9-18' }], online: false },
  normAgendaSet({}),
);
ok(
  plN.length === 1 && plN[0].fromNote && plN[0].hours[0].d === 2,
  'E3c. studio senza orari: si usano quelli scritti nel promemoria',
);
const due = dueList(
  [
    { id: 'a', full: 'Rossi Mario', status: '', last: '2026-10-01', next: null },
    { id: 'b', full: 'Verdi Anna', status: '', last: '2026-11-30', next: null },
    { id: 'c', full: 'Bianchi Luca', status: 'standby', last: '2026-09-01', next: null },
    { id: 'd', full: 'Neri Sara', status: '', last: '2026-09-01', next: { id: 'z' } },
    { id: 'e', full: 'Gialli Ugo', status: '', last: '2026-11-08', next: null },
  ],
  { today: '2026-12-03', weeks: 4 },
);
ok(
  due.map((x) => x.id).join() === 'a,e' && due[0].due === '2026-10-29',
  'E4. «da fissare»: in corso, senza appuntamenti, ultima visita da 4 settimane (o quasi)',
);
const st = normAgendaSet({
  types: [{ id: 'first', name: 'Prima visita', min: '60' }, { name: '' }],
  privacy: 'x',
  clientId: 'abc',
  cc: '+39',
});
ok(
  st.types.length === 1 &&
    st.types[0].min === 60 &&
    st.privacy === 'full' &&
    st.clientId === '' &&
    st.cc === '39' &&
    st.ctrlWeeks === 4,
  'E5. impostazioni ripulite (ID client di Google solo se valido)',
);
ok(
  normAgendaSet({ clientId: ' 123-abc.apps.googleusercontent.com ' }).clientId === '123-abc.apps.googleusercontent.com',
  'E6. ID client valido',
);

// ---------- Google Calendar ----------
const ev = fromGoogle(
  {
    id: 'e1',
    status: 'confirmed',
    htmlLink: 'https://www.google.com/calendar/event?eid=xyz',
    updated: '2026-11-14T13:44:55Z',
    summary: 'Rossi Mario - Controllo',
    location: 'Via Prova 1',
    start: { dateTime: '2026-11-26T14:00:00+01:00', timeZone: 'Europe/Rome' },
    end: { dateTime: '2026-11-26T14:30:00+01:00', timeZone: 'Europe/Rome' },
    attendees: [
      { email: 'Mario.Rossi@esempio.it', responseStatus: 'accepted' },
      { email: 'studio@group.calendar.google.com', organizer: true },
    ],
    hangoutLink: 'https://meet.google.com/abc-defg-hij',
  },
  'cal1',
);
ok(
  ev.start === '2026-11-26T14:00' && ev.end === '2026-11-26T14:30' && ev.cal === 'cal1',
  'F1. evento letto nell’ora locale',
);
ok(
  J(ev.emails) === J(['mario.rossi@esempio.it']) && ev.meet === 'https://meet.google.com/abc-defg-hij',
  'F2. invitati (senza l’organizzatore) e link Meet',
);
const allDay = fromGoogle(
  { id: 'h', summary: 'Festa', start: { date: '2026-12-08' }, end: { date: '2026-12-09' } },
  'c',
);
ok(
  allDay.allDay && allDay.start === '2026-12-08T00:00' && !fromGoogle({ summary: 'x' }, 'c'),
  'F3. eventi di tutto il giorno; eventi senza id scartati',
);
ok(
  isPrimaryId('nome@gmail.com') &&
    !isPrimaryId('abc@group.calendar.google.com') &&
    !isPrimaryId('it.italian#holiday@group.v.calendar.google.com'),
  'F4. calendario principale = indirizzo email',
);
const PZ = [
  { id: 'p1', surname: 'Rossi', first: 'Mario', email: '' },
  { id: 'p2', surname: 'Rossi', first: 'Anna', email: 'anna@esempio.it' },
  { id: 'p3', surname: 'De Luca', first: 'Gian Marco', email: '' },
  { id: 'p4', surname: 'Bianchi', first: '', email: '' },
];
ok(
  J(matchPatient({ title: 'Rossi Mario - Controllo' }, PZ)) === J({ pid: 'p1', how: 'name' }),
  'F5. nome nel titolo (Cognome Nome)',
);
ok(
  matchPatient({ title: 'Mario Rossi – Visita di controllo nutrizionale' }, PZ).pid === 'p1',
  'F6. anche Nome Cognome',
);
ok(matchPatient({ title: 'Prima visita (Gian Marco De Luca)' }, PZ).pid === 'p3', 'F7. cognomi e nomi composti');
ok(matchPatient({ title: 'Controllo', emails: ['ANNA@esempio.it'] }, PZ).pid === 'p2', 'F8. email dell’invitato');
ok(
  !matchPatient({ title: 'Rossi - controllo' }, PZ) && !matchPatient({ title: 'Bianchi controllo' }, PZ),
  'F9. solo il cognome non basta',
);
ok(
  J(matchPatient({ title: 'Rossi Mario e Rossi Anna' }, PZ).ambiguous) === J(['p1', 'p2']),
  'F10. due pazienti nello stesso titolo: da scegliere',
);
ok(
  guessType('Rossi Mario - Controllo') === 'ctrl' &&
    guessType('Prima visita (Giulia Neri)') === 'first' &&
    guessType('Pacchetto 3 mesi - X', [{ id: 'pk', name: 'Pacchetto 3 mesi' }]) === 'pk' &&
    guessType('Riunione') === '',
  'F11. tipo di visita dal titolo',
);
ok(
  nameFromTitle('Prima visita (Giulia Neri)') === 'Giulia Neri' &&
    nameFromTitle('Neri Giulia - Visita di controllo nutrizionale') === 'Neri Giulia',
  'F12. nome per creare la cartella',
);
const places = [
  { id: 's1', name: 'Studio Nord', addr: 'Via Prova 1' },
  { id: 's2', name: 'Lago', addr: 'Centro Benessere, Via Due 2' },
  { id: 's3', name: 'Studio Sud', addr: '' },
  { id: 'online', name: 'Online', online: true },
];
const cals = [
  { id: 'me@gmail.com', name: 'me@gmail.com' },
  { id: 'a@group.calendar.google.com', name: 'Visite - Nord' },
  { id: 'b@group.calendar.google.com', name: 'Benessere Società Cooperativa' },
  { id: 'c@group.calendar.google.com', name: 'Pagamenti' },
];
ok(
  J(suggestCals(places, cals)) === J({ s1: 'a@group.calendar.google.com', s2: 'b@group.calendar.google.com' }),
  'F13. calendari proposti per gli studi (anche da indirizzo o nome del centro)',
);
ok(
  Object.keys(
    suggestCals(
      [
        { id: 'x', name: 'Studio Nord' },
        { id: 'y', name: 'Nord Due' },
      ],
      cals,
    ),
  ).length === 0,
  'F14. stesso calendario per due studi: nessuna proposta',
);
ok(
  eventTitle('Rossi Mario', 'Visita di controllo', 'full') === 'Rossi Mario – Visita di controllo' &&
    eventTitle('Rossi Mario', 'Visita di controllo', 'initials') === 'R. M. – Visita di controllo' &&
    eventTitle('Rossi Mario', 'Prima visita', 'type') === 'Prima visita',
  'F15. titolo per Google: nome, iniziali o solo il tipo',
);

// ---------- messaggi ----------
const a1 = { start: '2026-12-04T10:00', end: '2026-12-04T10:30', g: null };
const place = { name: 'Studio Nord', addr: 'Via Prova 1, Milano' };
const v = msgVars(a1, {
  patientFirst: 'Mario',
  place,
  typeName: 'Visita di controllo',
  today: '2026-12-03',
  prac: { name: 'Dott. Prova' },
});
const conf = fillMsg(DEFAULT_MSG.conf, v);
ok(
  conf ===
    'Ciao Mario, ti confermo l’appuntamento: visita di controllo, venerdì 4 dicembre alle 10:00, presso Studio Nord, Via Prova 1, Milano.\nA presto!\nDott. Prova',
  'G1. conferma (la riga del link della videochiamata sparisce se non c’è)',
);
ok(
  /domani, venerdì 4 dicembre alle 10:00/.test(fillMsg(DEFAULT_MSG.rem, v)),
  'G2. promemoria: «domani, venerdì 4 dicembre alle 10:00»',
);
const vOn = msgVars(
  { ...a1, g: { meet: 'https://meet.google.com/x' } },
  {
    patientFirst: 'Mario',
    place: { online: true, name: 'Online' },
    typeName: 'Prima visita',
    today: '2026-12-03',
    prac: {},
  },
);
ok(
  /online \(videochiamata\)/.test(fillMsg(DEFAULT_MSG.conf, vOn)) &&
    /meet\.google\.com\/x/.test(fillMsg(DEFAULT_MSG.conf, vOn)),
  'G3. visita online con il link Meet',
);
ok(
  waPhone('333 123 4567') === '393331234567' &&
    waPhone('+41 79 123 45 67') === '41791234567' &&
    waPhone('0039 333 1234567') === '393331234567' &&
    waPhone('12') === '',
  'G4. numero per WhatsApp con prefisso',
);
ok(
  waLink('3331234567', 'Ciao è') === 'https://wa.me/393331234567?text=Ciao%20%C3%A8' &&
    waLink('', 'x') === 'https://wa.me/?text=x',
  'G5. link WhatsApp (senza numero si sceglie il contatto)',
);

// ---------- .ics ----------
const ics = buildIcs(
  [
    {
      id: 'ap1',
      start: '2026-12-09T10:00',
      end: '2026-12-09T10:30',
      title: 'Rossi Mario – Controllo',
      where: 'Studio Nord, Via Prova 1',
      desc: 'riga1\nriga2',
    },
  ],
  new Date(Date.UTC(2026, 11, 3, 9, 0, 0)),
);
ok(
  /BEGIN:VCALENDAR\r\n/.test(ics) &&
    /DTSTART:20261209T100000\r\n/.test(ics) &&
    /LOCATION:Studio Nord\\, Via Prova 1\r\n/.test(ics) &&
    /DESCRIPTION:riga1\\nriga2/.test(ics) &&
    /DTSTAMP:20261203T090000Z/.test(ics),
  'H1. file .ics con ora locale e testi protetti',
);

process.exit(fails ? 1 : 0);
