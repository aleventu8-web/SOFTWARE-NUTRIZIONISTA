// Allenamento: tipo di esercizio «Cardio» (camminata, tapis roulant, bike…): durata in minuti al posto delle ripetizioni, niente recupero né RIR,
// intensità scritta a mano, minuti della seduta, serie e volume per muscolo che non lo contano. Vale anche per le schede fatte prima del tipo Cardio.
import fs from 'node:fs';
import {
  reduce,
  newPlanFromProtocol,
  resolveWeek,
  libMap,
  weekList,
  newExBlock,
  getProfile,
  profilesOf,
  rowCells,
  CARDIO,
  weekVolume,
} from '../schede-allenamento/src/engine.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const data = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/protocols.json', import.meta.url), 'utf8'));
const libList = JSON.parse(
  fs.readFileSync(new URL('../schede-allenamento/data/library.json', import.meta.url), 'utf8'),
);
const lib = libMap(libList);
const prot = data.protocols.find((p) => p.id === 'ul-4');
const plan0 = newPlanFromProtocol(
  prot,
  prot.variants[0].id,
  { surname: 'Rossi', name: 'Mario', date: '2026-10-01' },
  { principi: [], pro: {} },
);

ok(
  !plan0.profiles.some((p) => p.id === 'cardio') && profilesOf(plan0).some((p) => p.id === 'cardio'),
  'schede fatte prima: il tipo Cardio c’è lo stesso, senza cambiare la scheda salvata',
);
ok(getProfile(plan0, 'cardio') === CARDIO, 'getProfile trova il Cardio');

const tread = 'camminata-su-tapis-roulant-inclinato';
const blk = newExBlock(tread, lib);
ok(blk.role === 'cardio' && blk.sets === 1, 'un esercizio della categoria cardio nasce con il tipo Cardio e 1 serie');

const s0 = plan0.sessions[0];
let p = reduce(plan0, { type: 'block.add', sessionId: s0.id, block: blk });
const row = (pl, w = '1') => resolveWeek(pl, w, lib).sessions[0].rows.find((r) => r.blockId === blk.id);
const r1 = row(p);
ok(
  r1.cardio === true && r1.reps[0] === 20 && r1.rest[0] === 0,
  `settimana 1: 20 minuti, nessun recupero (${JSON.stringify(r1.reps)})`,
);
ok(
  JSON.stringify(rowCells(r1)) === JSON.stringify({ reps: '20 min', rest: '—', rir: '—' }),
  'colonne: «20 min», trattini per recupero e RIR',
);
ok(row(p, '3').reps[0] === 30 && row(p, 'D').reps[0] === 15, 'progressione dei minuti: 30 in S3, 15 nel deload');

// mezz'ora per tutte le settimane, con l'intensità
p = reduce(p, { type: 'block.fixed', id: blk.id, field: 'reps', value: [30, 30] });
p = reduce(p, { type: 'block.set', id: blk.id, patch: { intensity: 'pendenza 10%, 5,5 km/h' } });
const weeks = weekList(p.params);
ok(
  weeks.every((w) => row(p, w).reps[0] === 30),
  '30 minuti scritti a mano valgono per tutte le settimane',
);
ok(
  row(p).intensity === 'pendenza 10%, 5,5 km/h' && rowCells(row(p)).reps === '30 min',
  'intensità e durata pronte per il paziente',
);

// serie della seduta e volume: il cardio non conta; i minuti sì
const w1a = resolveWeek(plan0, '1', lib).sessions[0];
const w1b = resolveWeek(p, '1', lib).sessions[0];
ok(w1b.sets === w1a.sets, `le serie della seduta non contano il cardio (${w1a.sets} → ${w1b.sets})`);
const d = w1b.minutes - w1a.minutes;
ok(d >= 30 && d < 32, `la durata della seduta cresce di circa 30 minuti (+${d.toFixed(1)})`);
const va = weekVolume(resolveWeek(plan0, '1', lib), lib, p.params),
  vb = weekVolume(resolveWeek(p, '1', lib), lib, p.params);
ok(JSON.stringify(va) === JSON.stringify(vb), 'il volume per muscolo non cambia');

// un esercizio di forza passato a Cardio, e il tipo Cardio che si modifica
const forza = s0.blocks.find((b) => b.type === 'ex');
const p2 = reduce(p, { type: 'block.set', id: forza.id, patch: { role: 'cardio' } });
ok(
  row({ ...p2 }, '1') && resolveWeek(p2, '1', lib).sessions[0].rows.find((r) => r.blockId === forza.id).cardio,
  'cambiando il tipo in Cardio la riga diventa cardio',
);
const p3 = reduce(p, { type: 'profile.wave', id: 'cardio', week: 0, field: 'reps', value: [40, 40] });
ok(
  p3.profiles.some((x) => x.id === 'cardio') &&
    getProfile(p3, 'cardio').waves[0].reps[0] === 40 &&
    CARDIO.waves[0].reps[0] === 20,
  'modificare il Cardio lo salva nella scheda (il tipo di serie resta com’era)',
);

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto ok');
process.exit(bad ? 1 : 0);
