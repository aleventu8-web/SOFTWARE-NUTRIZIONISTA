// Scheda di allenamento: valori «per tutte le settimane» (serie di base, reps, recupero, RIR) e modifica di un protocollo.
import fs from 'node:fs';
import {
  reduce,
  newPlanFromProtocol,
  planToProtocol,
  applyPlanToProtocol,
  resolveWeek,
  libMap,
  weekList,
  countFixed,
  countOverrides,
} from '../schede-allenamento/src/engine.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};

const data = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/protocols.json', import.meta.url), 'utf8'));
const lib = libMap(
  JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/library.json', import.meta.url), 'utf8')),
);
const prot = data.protocols.find((p) => p.id === 'ul-4');
const TXT = { principi: [{ icon: '•', title: 'P', body: 'x' }], pro: { name: 'Studio' } };
const plan0 = newPlanFromProtocol(
  prot,
  prot.variants[0].id,
  { surname: 'Rossi', name: 'Mario', date: '2026-10-01' },
  TXT,
);
const weeks = weekList(plan0.params);
const rowOf = (plan, w, si, bi) => resolveWeek(plan, w, lib).sessions[si].rows[bi];

// primo blocco «esercizio» della prima seduta
const si = 0;
const bi = plan0.sessions[si].blocks.findIndex((b) => b.type === 'ex');
const blk = plan0.sessions[si].blocks[bi];

// ---------- serie di base
const before = weeks.map((w) => rowOf(plan0, w, si, bi).sets);
const g1 = rowOf(plan0, '1', si, bi);
const p1 = reduce(plan0, { type: 'block.sets', id: blk.id, w: '1', sets: g1.gen.sets + 2 });
const after = weeks.map((w) => rowOf(p1, w, si, bi).sets);
ok(after[0] === before[0] + 2, 'le serie scritte nella settimana 1 compaiono in settimana 1');
const free = weeks.filter((w) => w !== 'D' && !rowOf(plan0, w, si, bi).ov.sets); // alcune settimane dei protocolli importati hanno già una modifica a mano
ok(
  free.length >= 3 && free.every((w) => rowOf(p1, w, si, bi).sets === rowOf(plan0, w, si, bi).sets + 2),
  'e valgono per tutte le settimane di carico (tranne quelle già modificate a mano)',
);
ok(
  weeks
    .filter((w) => rowOf(plan0, w, si, bi).ov.sets)
    .every((w) => rowOf(p1, w, si, bi).sets === rowOf(plan0, w, si, bi).sets),
  'le settimane già modificate a mano restano com’erano',
);
ok(plan0.sessions[si].blocks[bi].sets === blk.sets, 'la scheda di partenza non cambia (azioni immutabili)');

// un'eccezione della stessa settimana viene sostituita, quelle delle altre settimane restano
let p2 = reduce(plan0, { type: 'block.over', id: blk.id, w: '1', field: 'sets', value: 9 });
p2 = reduce(p2, { type: 'block.over', id: blk.id, w: '3', field: 'sets', value: 7 });
p2 = reduce(p2, { type: 'block.sets', id: blk.id, w: '1', sets: 4 });
ok(
  rowOf(p2, '1', si, bi).sets === 4 && !rowOf(p2, '1', si, bi).ov.sets,
  'scrivere le serie in settimana 1 toglie l’eccezione di settimana 1',
);
ok(rowOf(p2, '3', si, bi).sets === 7 && rowOf(p2, '3', si, bi).ov.sets, 'l’eccezione di un’altra settimana resta');
ok(
  reduce(plan0, { type: 'block.sets', id: blk.id, w: '1', sets: 99 }).sessions[si].blocks[bi].sets === 30,
  'le serie hanno un tetto',
);

// ---------- reps / recupero / RIR per tutte le settimane
const p3 = reduce(plan0, { type: 'block.fixed', id: blk.id, w: '1', field: 'reps', value: [12, 15] });
ok(
  weeks.every((w) => JSON.stringify(rowOf(p3, w, si, bi).reps) === '[12,15]'),
  'reps scritte a mano: uguali in tutte le settimane, anche nel deload',
);
ok(
  weeks.every((w) => !rowOf(p3, w, si, bi).ov.reps),
  'non sono «eccezioni»: il punto arancione compare solo per le modifiche di una settimana',
);
ok(
  weeks.every((w, i) => JSON.stringify(rowOf(p3, w, si, bi).rest) === JSON.stringify(rowOf(plan0, w, si, bi).rest)),
  'recupero e RIR continuano a seguire il tipo di esercizio',
);
ok(countFixed(p3) === 1 && countFixed(plan0) === 0, 'i valori scritti a mano si contano');

const p4 = reduce(p3, { type: 'block.over', id: blk.id, w: '3', field: 'reps', value: [5, 5] });
ok(
  JSON.stringify(rowOf(p4, '3', si, bi).reps) === '[5,5]' && rowOf(p4, '3', si, bi).ov.reps,
  'una modifica di una sola settimana vince sul valore per tutte',
);
ok(
  JSON.stringify(rowOf(p4, '3', si, bi).gen.reps) === '[12,15]',
  'e «gen» (il valore a cui tornare) è quello per tutte le settimane',
);

let p5 = reduce(p3, { type: 'block.over', id: blk.id, w: '1', field: 'reps', value: [3, 3] });
p5 = reduce(p5, { type: 'block.fixed', id: blk.id, w: '1', field: 'reps', value: [8, 10] });
ok(
  JSON.stringify(rowOf(p5, '1', si, bi).reps) === '[8,10]' && !rowOf(p5, '1', si, bi).ov.reps,
  'scrivere reps in settimana 1 sostituisce l’eccezione di quella settimana',
);

const p6 = reduce(p3, { type: 'block.fixed', id: blk.id, field: 'reps', value: null });
ok(!p6.sessions[si].blocks[bi].fixed, 'tornando al tipo di esercizio il campo «fixed» sparisce');
ok(
  weeks.every((w) => JSON.stringify(rowOf(p6, w, si, bi).reps) === JSON.stringify(rowOf(plan0, w, si, bi).reps)),
  'e le settimane tornano come prima',
);

// ---------- gruppi (superserie): reps e RIR per esercizio, recupero a fine giro
const withGroup = reduce(plan0, { type: 'group.make', id: blk.id });
const gi = withGroup.sessions[si].blocks.findIndex((b) => b.type === 'group');
const grp = withGroup.sessions[si].blocks[gi];
const pg = reduce(withGroup, {
  type: 'block.fixed',
  id: grp.id,
  itemId: grp.items[0].id,
  field: 'reps',
  value: [10, 12],
});
const pg2 = reduce(pg, { type: 'block.fixed', id: grp.id, field: 'rest', value: [90, 90] });
const rg = (pl, w) => resolveWeek(pl, w, lib).sessions[si].rows[gi];
ok(
  weeks.every((w) => JSON.stringify(rg(pg2, w).items[0].reps) === '[10,12]'),
  'superserie: reps fisse sul primo esercizio, in ogni settimana',
);
ok(
  weeks.every((w) => JSON.stringify(rg(pg2, w).rest) === '[90,90]'),
  'superserie: recupero a fine giro fisso',
);
ok(
  JSON.stringify(rg(pg2, '1').items[1].reps) === JSON.stringify(rg(withGroup, '1').items[1].reps),
  'il secondo esercizio non cambia',
);
ok(countFixed(pg2) === 2, 'anche nei gruppi i valori fissi si contano');

// ---------- ripristina tutto
let pr = reduce(p3, { type: 'block.over', id: blk.id, w: '2', field: 'rest', value: [60, 60] });
pr = reduce(pr, { type: 'regen' });
ok(
  countOverrides(pr) === 0 && countFixed(pr) === 1,
  '«Ripristina» toglie le eccezioni e lascia i valori per tutte le settimane',
);
pr = reduce(pr, { type: 'regen', fixed: true });
ok(countFixed(pr) === 0, 'con l’opzione in più toglie anche quelli');

// ---------- nessun cambiamento per le schede che non usano nulla di tutto questo
const plain = JSON.stringify(weeks.map((w) => resolveWeek(plan0, w, lib)));
const stripped = JSON.parse(JSON.stringify(plan0));
for (const s of stripped.sessions)
  for (const b of s.blocks) {
    b.fixed = {};
    if (b.items)
      b.items.forEach((i) => {
        i.fixed = {};
      });
  }
ok(
  JSON.stringify(weeks.map((w) => resolveWeek(stripped, w, lib))) === plain,
  '«fixed» vuoto = scheda identica a prima',
);

// ---------- modifica di un protocollo
let edit = newPlanFromProtocol(prot, prot.variants[0].id, { surname: '', name: '', date: '2026-10-01' }, TXT);
edit = reduce(edit, { type: 'block.sets', id: edit.sessions[si].blocks[bi].id, w: '1', sets: 5 });
edit = reduce(edit, { type: 'text', patch: { blocks: [{ id: 'g1', kind: 'p', text: 'Testo del protocollo' }] } });
const saved = applyPlanToProtocol(prot, prot.variants[0].id, edit);
ok(saved.id === prot.id && saved.name === prot.name, 'il protocollo modificato resta lo stesso (id e nome)');
const back = newPlanFromProtocol(
  saved,
  saved.variants[0].id,
  { surname: 'Bianchi', name: 'Anna', date: '2026-11-01' },
  { ...TXT, pro: { name: 'Altro studio' } },
);
ok(rowOf(back, '1', si, bi).sets === rowOf(edit, '1', si, bi).sets, 'una scheda nuova riparte dalle serie modificate');
ok(back.text.blocks.length === 1 && back.text.blocks[0].text === 'Testo del protocollo', 'e dai testi modificati');
ok(
  back.text.pro.name === 'Altro studio' && !('pro' in saved.text),
  'ma il professionista è sempre quello attuale e non viene salvato nel protocollo',
);
ok(
  back.client.surname === 'Bianchi' && !JSON.stringify(saved).includes('Rossi'),
  'nessun nome di paziente nel protocollo',
);
if (prot.variants.length > 1) {
  const other = prot.variants[1];
  const so = saved.variants.find((v) => v.id === other.id);
  ok(JSON.stringify(so.sessions) === JSON.stringify(other.sessions), 'le altre varianti non cambiano');
}
ok(prot.variants[0].sessions[si].blocks[bi].sets === blk.sets, 'il protocollo di partenza non viene toccato (copia)');
const asNew = planToProtocol(plan0, 'Mio');
ok(
  asNew.text &&
    !('pro' in asNew.text) &&
    asNew.text.blocks.some((b) => b.kind === 'h3' && b.text === 'P') &&
    !('principi' in asNew.text),
  '«Salva come protocollo» porta i testi, senza il professionista',
);

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto a posto');
process.exit(bad ? 1 : 0);
