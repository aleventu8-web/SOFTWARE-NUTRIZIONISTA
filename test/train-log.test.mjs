// Scheda di allenamento e registro carichi: le azioni del piano, il registro che non si copia e il protocollo senza nome del cliente.
import fs from 'node:fs';
import {
  reduce,
  newPlanFromProtocol,
  planToProtocol,
  scrubProtocols,
  SAVED_DESC,
} from '../schede-allenamento/src/engine.js';
import { collect, historyOf, getEntry, hasLog } from '../src/lifts.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};

const data = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/protocols.json', import.meta.url), 'utf8'));
const prot = data.protocols.find((p) => p.id === 'ul-4');
const plan0 = newPlanFromProtocol(prot, 'base', { surname: 'Rossi', name: 'Mario', date: '2026-10-01' }, {});
const sid = plan0.sessions[0].id;
const blk = plan0.sessions[0].blocks[0];
const key = `${blk.id}@${blk.exId}`;

// ---------- scrittura nel piano
const act = (extra) => ({
  type: 'log.set',
  w: '1',
  sid,
  key,
  id: blk.exId,
  nm: 'Squat',
  today: '2026-10-05',
  ...extra,
});
let p1 = reduce(
  plan0,
  act({
    sets: [
      [60, 10],
      [60, 9],
    ],
    n: 'ok',
  }),
);
ok(hasLog(p1.log) && !plan0.log, 'il registro nasce nel piano nuovo e l’originale non cambia');
ok(JSON.stringify(getEntry(p1.log, '1', sid, key).sets) === '[[60,10],[60,9]]', 'serie scritte nel posto giusto');
ok(p1.log.s['1'][sid].d === '2026-10-05', 'la seduta prende la data di oggi alla prima voce');

p1 = reduce(p1, { type: 'log.date', w: '1', sid, d: '2026-10-01' });
ok(p1.log.s['1'][sid].d === '2026-10-01', 'data della seduta modificabile');
p1 = reduce(
  p1,
  act({
    sets: [
      [62.5, 10],
      [62.5, 9],
    ],
    n: '',
    today: '2026-10-09',
  }),
);
ok(p1.log.s['1'][sid].d === '2026-10-01', 'una nuova scrittura non cambia la data già scelta');

const same = reduce(
  p1,
  act({
    sets: [
      [62.5, 10],
      [62.5, 9],
    ],
    n: '',
    today: '2026-10-09',
  }),
);
ok(JSON.stringify(same) === JSON.stringify(p1), 'riscrivere gli stessi valori non cambia nulla');

// ---------- il resto della scheda non cambia e le modifiche alla scheda non toccano il registro
const p2 = reduce(p1, { type: 'client', patch: { name: 'Marco' } });
ok(JSON.stringify(p2.log) === JSON.stringify(p1.log), 'cambiare altro nella scheda lascia il registro com’è');
const pCell = reduce(p1, { type: 'block.over', id: blk.id, itemId: undefined, w: '2', field: 'sets', value: 5 });
ok(JSON.stringify(pCell.log) === JSON.stringify(p1.log), 'cambiare le serie previste lascia il registro com’è');

// ---------- svuotare cancella
const p3 = reduce(p1, act({ sets: [], n: '' }));
ok(!hasLog(p3.log) || !getEntry(p3.log, '1', sid, key), 'svuotando le serie la voce sparisce');
ok(
  !p3.log || !p3.log.s['1'] || !p3.log.s['1'][sid] || p3.log.s['1'][sid].d === '2026-10-01',
  'la data della seduta resta anche senza voci',
);

// ---------- storico tra piani dello stesso paziente
const planB = { ...newPlanFromProtocol(prot, 'base', { surname: 'Rossi', name: 'Mario', date: '2026-11-01' }, {}) };
const planC = { ...newPlanFromProtocol(prot, 'base', { surname: 'Bianchi', name: 'Luca', date: '2026-11-01' }, {}) };
const sidB = planB.sessions[0].id;
const bB = planB.sessions[0].blocks[0];
const pB = reduce(planB, {
  type: 'log.set',
  w: '1',
  sid: sidB,
  key: `${bB.id}@${bB.exId}`,
  id: bB.exId,
  nm: 'Squat',
  sets: [[65, 8]],
  n: '',
  today: '2026-11-03',
});
const pC = reduce(planC, {
  type: 'log.set',
  w: '1',
  sid: planC.sessions[0].id,
  key: 'x',
  id: blk.exId,
  nm: 'Squat',
  sets: [[100, 5]],
  n: '',
  today: '2026-11-04',
});
const rossi = collect([p1, pB, pC], { surname: 'Rossi', name: 'Mario' });
ok(rossi.length === 2 && rossi.every((e) => e.ex === blk.exId), 'lo storico unisce le schede dello stesso paziente');
ok(
  historyOf(rossi, blk.exId)
    .map((h) => h.d)
    .join() === '2026-10-01,2026-11-03',
  'in ordine di data, senza i dati di altri pazienti',
);

// ---------- salva come protocollo: niente nome del cliente, niente registro
const proto = planToProtocol(p1, 'Mio protocollo');
const txt = JSON.stringify(proto);
ok(!/Rossi|Mario/.test(txt), 'il protocollo salvato non contiene il nome del cliente');
ok(proto.desc === SAVED_DESC, 'descrizione neutra');
ok(
  !('log' in proto) && !txt.includes('"log"') && !txt.includes('62.5'),
  'il protocollo non contiene il registro dei carichi',
);

// ---------- protocolli salvati in passato con il nome nella descrizione
const old = [
  { id: 'a', name: 'A', desc: 'Creato dal piano Rossi Mario' },
  { id: 'b', name: 'B', desc: 'Parti da zero' },
];
const cl = scrubProtocols(old);
ok(
  cl[0].desc === SAVED_DESC && cl[1].desc === 'Parti da zero' && cl !== old,
  'le descrizioni con il nome vengono ripulite',
);
ok(scrubProtocols(cl) === cl, 'se non c’è nulla da ripulire la lista resta la stessa (nessuna scrittura inutile)');
ok(old[0].desc === 'Creato dal piano Rossi Mario', 'la lista di partenza non viene modificata');

console.log(bad ? `\n${bad} FALLITI` : '\nTUTTO OK');
process.exit(bad ? 1 : 0);
