// Marketing (studio/src/marketing.js): prima e ultima visita, visite, canali (di serie e scritti a mano), studi del Profilo,
// periodo, attivi, ritorni, «da classificare», incrocio studio × canale, nuovi per mese, chi consiglia, numeri con consenso.
import {
  mktRow,
  mktStats,
  channelsOf,
  studiosOf,
  inPeriod,
  monthsFor,
  periodYears,
  promoContacts,
  needsMkt,
  dayOf,
} from '../studio/src/marketing.js';

let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const TODAY = '2026-11-29';
const meas = (...ds) => ({ rows: ds.map((d, i) => ({ id: 'r' + i + d, d, v: { peso: 70 } })) });
const pz = (id, full, anam, extra = {}) => ({
  id,
  full,
  surname: full.split(' ')[0],
  first: full.split(' ')[1] || '',
  anam,
  createdAt: Date.parse('2026-01-02T12:00:00'),
  dPlans: [],
  tPlans: [],
  ...extra,
});

const list = [
  pz(
    'a',
    'Rossi Mario',
    { studio: 'Studio Nord', source: ['google'], promo: '2026-03-01', phone: '333 1' },
    { meas: meas('2026-03-01', '2026-04-10', '2026-11-20') },
  ),
  pz(
    'b',
    'Verdi Anna',
    { studio: 'Studio Nord', source: ['passaparola'], ref: 'Rossi Mario' },
    { meas: meas('2025-06-05') },
  ),
  pz(
    'c',
    'Bianchi Luca',
    { studio: 'Online', source: ['instagram', 'passaparola'], ref: ' rossi mario ', promo: '2026-02-01', phone: '' },
    { dPlans: [{ date: '2026-02-01' }], tPlans: [{ date: '2026-02-01' }, { date: '2026-09-15' }] },
  ),
  pz('d', 'Neri Sara', { sourceX: ['Volantino palestra'] }, { createdAt: Date.parse('2026-10-05T10:00:00') }),
  pz('e', 'Gialli Paolo', {}, { meas: meas('2026-11-02') }),
];
const rows = list.map(mktRow);
const R = Object.fromEntries(rows.map((r) => [r.id, r]));

ok(
  R.a.first === '2026-01-02' && R.a.last === '2026-11-20' && R.a.visits === 3,
  'Rossi: prima visita = cartella creata, ultima = ultimo controllo, 3 visite',
);
ok(R.b.first === '2025-06-05' && R.b.visits === 1, 'Verdi: un controllo nel 2025 (prima della cartella)');
ok(
  R.c.visits === 2 && R.c.last === '2026-09-15' && R.c.src.join() === 'instagram,passaparola',
  'Bianchi: piano e scheda nello stesso giorno contano una visita; due canali',
);
ok(
  R.d.src.join() === 'x:Volantino palestra' && R.d.visits === 0 && R.d.first === '2026-10-05',
  'Neri: canale scritto a mano, nessuna visita ancora',
);
ok(needsMkt(R.d) && needsMkt(R.e) && !needsMkt(R.a), 'da classificare: senza studio o senza canale');
ok(dayOf('2026-02-01T23:30:00') === '2026-02-01' && dayOf(0) === '', 'giorno di una data');

const ch = channelsOf(['Evento in farmacia'], rows);
ok(
  ch.some((c) => c.id === 'google') &&
    ch.some((c) => c.id === 'x:Evento in farmacia') &&
    ch.some((c) => c.id === 'x:Volantino palestra'),
  'canali: di serie, scritti a mano e trovati nei pazienti',
);
ok(
  !channelsOf(['google'], []).some((c) => c.id === 'x:google'),
  'una voce scritta a mano uguale a una di serie non si ripete',
);

const st = studiosOf({ studios: [{ name: 'Studio Nord' }, { name: 'Studio Sud' }], online: true }, rows, [
  'Vecchio studio',
]);
ok(
  st.map((s) => s.name).join('|') === 'Studio Nord|Studio Sud|Online|Vecchio studio' && st[0].profile && !st[3].profile,
  'studi: quelli del Profilo, Online, poi quelli trovati prima del Profilo',
);
ok(
  !studiosOf({ studios: [], online: false }, []).some((s) => s.name === 'Online'),
  'senza visite online «Online» non si propone',
);

ok(
  inPeriod('2026-03-01', '2026') &&
    !inPeriod('2025-12-31', '2026') &&
    inPeriod('2025-12-31', '12m', TODAY) &&
    !inPeriod('2025-11-01', '12m', TODAY) &&
    inPeriod('', 'all'),
  'periodo: anno, ultimi 12 mesi, tutto',
);
ok(
  monthsFor('2026')[0] === '2026-01' &&
    monthsFor('12m', TODAY)[0] === '2025-12' &&
    monthsFor('12m', TODAY)[11] === '2026-11',
  'mesi del grafico',
);
ok(periodYears(rows).join() === '2026,2025', 'anni con nuovi pazienti, dal più recente');

const all = mktStats(rows, { period: 'all' }, ch, TODAY);
ok(all.total === 5 && all.todo === 2, `tutti: 5 pazienti, 2 da classificare (${all.total}, ${all.todo})`);
ok(all.active === 4, `attivi negli ultimi 90 giorni: tutti tranne Verdi, vista nel 2025 (${all.active})`);
ok(all.returning === 2, `tornati (almeno 2 visite): Rossi e Bianchi (${all.returning})`);
ok(all.promo === 2, 'con consenso alle comunicazioni: 2');
const pp = all.bySource.find((x) => x.id === 'passaparola');
ok(
  pp && pp.n === 2 && all.bySource[0].id === 'passaparola' && all.bySource.at(-1).none && all.bySource.at(-1).n === 1,
  'canali: passaparola 2 (primo), «Non indicato» 1 in fondo',
);
ok(
  all.studioRows[0].name === 'Studio Nord' &&
    all.studioRows[0].n === 2 &&
    all.studioRows.at(-1).none &&
    all.studioRows.at(-1).n === 2,
  'studi: Studio Nord 2, «Non indicato» 2 in fondo',
);
ok(
  all.cross['Studio Nord'].google === 1 && all.cross.Online.instagram === 1 && all.cross['Non indicato'][''] === 1,
  'incrocio studio × canale',
);
ok(all.referrers.length === 1 && all.referrers[0].n === 2, 'chi consiglia: «Rossi Mario» scritto in due modi conta 2');

const y26 = mktStats(rows, { period: '2026' }, ch, TODAY);
ok(
  y26.total === 4 && y26.perMonth.length === 12 && y26.perMonth[0].n === 3 && y26.perMonth[9].n === 1,
  `2026: 4 nuovi; 3 a gennaio, 1 a ottobre (${y26.perMonth.map((x) => x.n).join(',')})`,
);
const nord = mktStats(rows, { period: 'all', studio: 'studio nord' }, ch, TODAY);
ok(nord.total === 2 && nord.all === 2, 'filtro per studio (maiuscole e spazi non contano)');
const senza = mktStats(rows, { period: 'all', studio: '-' }, ch, TODAY);
ok(senza.total === 2, 'filtro «senza studio»');

const tel = promoContacts(rows);
ok(
  tel.length === 1 && tel[0] === 'Rossi Mario: 333 1',
  'numeri da copiare: solo chi ha dato il consenso e ha un telefono',
);
ok(promoContacts(rows, 'Online').length === 0, 'numeri filtrati per studio');

console.log(fails ? `marketing: ${fails} controlli falliti` : 'marketing: tutto ok');
process.exit(fails ? 1 : 0);
