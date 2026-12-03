// Allenamento: il programma è fatto di schede (Scheda 1, 2… e scarico), ognuna con nome facoltativo, durata in settimane o mesi e date.
// Nei dati le chiavi restano '1'…'N' e 'D': schede, protocolli e carichi salvati prima si aprono come prima.
import fs from 'node:fs';
import {
  phaseKeys,
  phaseOf,
  phaseList,
  programSummary,
  phaseAt,
  fmtPhaseDur,
  normDur,
  durWeeks,
  addMonths,
  afterDur,
  fmtSpan,
  phaseFileSuffix,
  logKey,
  phaseWord,
  progressOf,
  nextPhaseOf,
  sentOf,
  logWeeks,
  logKeyParts,
  phaseHasData,
  DEF_DUR,
} from '../src/phases.js';
import {
  reduce,
  newPlanFromProtocol,
  resolveWeek,
  planFileName,
  libMap,
  weekInfo,
  planToProtocol,
} from '../schede-allenamento/src/engine.js';
import { setEntry, collect } from '../src/lifts.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const data = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/protocols.json', import.meta.url), 'utf8'));
const libRaw = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/library.json', import.meta.url), 'utf8'));
const lib = libMap(Array.isArray(libRaw) ? libRaw : libRaw.exercises);
const cover = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/cover.json', import.meta.url), 'utf8'));
const prot = data.protocols[0];
const plan = newPlanFromProtocol(
  prot,
  prot.variants[0].id,
  { surname: 'Rossi', name: 'Mario', date: '2026-12-01' },
  cover,
);

// ---------- A. schede, nomi e durate
ok(phaseKeys(plan.params).join(' ') === '1 2 3 4 5 6 D', 'A1. i protocolli di serie: Scheda 1–6 + scarico');
ok(
  phaseOf(plan, '1').label === 'Scheda 1' &&
    phaseOf(plan, 'D').label === 'Scarico' &&
    phaseOf(plan, '3').short === 'S3',
  'A2. nomi di partenza: «Scheda 1», «Scarico»',
);
ok(
  fmtPhaseDur(phaseOf(plan, '1').dur) === '4 settimane' && fmtPhaseDur(phaseOf(plan, 'D').dur) === '1 settimana',
  'A3. durata di partenza: 4 settimane (scarico 1 settimana)',
);
ok(
  fmtPhaseDur({ n: 2, u: 'm' }) === '2 mesi' &&
    fmtPhaseDur({ n: 1, u: 'm' }) === '1 mese' &&
    durWeeks({ n: 2, u: 'm' }) === 9 &&
    durWeeks({ n: 3, u: 'm' }) === 13,
  'A4. durata in mesi: «2 mesi», circa 9 settimane',
);
ok(
  normDur({ n: 0, u: 'w' }).n === DEF_DUR.n &&
    normDur({ n: 500, u: 'm' }).n === 24 &&
    normDur({ n: 3, u: 'x' }).u === 'w',
  'A5. durate non valide tornano a quella di partenza; massimi 104 settimane o 24 mesi',
);

// ---------- B. date
ok(
  addMonths('2026-01-31', 1) === '2026-02-28' &&
    addMonths('2026-11-15', 3) === '2027-02-15' &&
    afterDur('2026-12-01', { n: 4, u: 'w' }) === '2026-12-29',
  "B1. conti sulle date: mesi di lunghezza diversa, cambio d'anno, settimane",
);
let p = reduce(plan, { type: 'phase.set', w: '1', patch: { dur: { n: 2, u: 'm' } } });
p = reduce(p, { type: 'phase.set', w: '2', patch: { dur: { n: 8, u: 'w' }, name: '  Fase di forza ' } });
const L = phaseList(p);
ok(
  L[0].start === '2026-12-01' &&
    L[0].end === '2027-01-31' &&
    L[1].start === '2027-02-01' &&
    L[1].end === '2027-03-28' &&
    L[2].start === '2027-03-29',
  'B2. ogni scheda comincia il giorno dopo la fine della precedente: ' +
    L.slice(0, 3)
      .map((x) => x.start + '→' + x.end)
      .join(', '),
);
ok(
  L[1].label === 'Fase di forza' && L[1].own && !L[2].own,
  'B3. il nome scelto prende il posto di «Scheda 2»; le altre schede tengono la durata di partenza',
);
ok(
  fmtSpan('2026-12-01', '2027-01-31') === '1 dic 2026 – 31 gen 2027' &&
    fmtSpan('2027-02-01', '2027-03-28') === '1 feb – 28 mar 2027',
  "B4. date scritte per esteso, l'anno una volta sola se è lo stesso",
);
const sum = programSummary(p);
ok(
  sum.n === 6 &&
    sum.deload &&
    sum.weeks === 9 + 8 + 4 * 4 + 1 &&
    /^6 schede \+ scarico · circa 34 settimane · 1 dic 2026 – /.test(sum.text),
  'B5. riassunto del programma: ' + sum.text,
);
ok(
  phaseAt(p, '2027-02-10') === '2' && phaseAt(p, '2026-11-30') === '' && phaseAt(p, '2030-01-01') === '',
  'B6. la scheda in corso in un certo giorno',
);
const st = reduce(p, { type: 'plan', patch: { start: '2027-01-11' } });
ok(
  phaseList(st)[0].start === '2027-01-11' && phaseList({ ...plan, date: '' }).every((x) => !x.start),
  "B7. l'inizio del programma si sceglie (di partenza è la data); senza date niente calendario",
);
ok(
  reduce(p, { type: 'phase.set', w: '2', patch: { dur: null, name: '' } }).phases['2'] === undefined,
  'B8. togliendo nome e durata la scheda torna come di partenza',
);

// ---------- C. aggiungere e togliere schede
let q = reduce(p, { type: 'phase.add' });
ok(
  phaseKeys(q.params).join(' ') === '1 2 3 4 5 6 7 D' && phaseOf(q, '7').label === 'Scheda 7',
  'C1. «Aggiungi scheda» la mette in fondo, prima dello scarico',
);
const q2 = reduce(reduce(plan, { type: 'phase.set', w: '6', patch: { dur: { n: 6, u: 'w' } } }), { type: 'phase.add' });
ok(fmtPhaseDur(phaseOf(q2, '7').dur) === '6 settimane', "C2. la scheda nuova dura quanto l'ultima");
const sid = q.sessions[0].id;
const bid = q.sessions[0].blocks[0].id;
q = reduce(q, { type: 'block.over', id: bid, w: '7', field: 'reps', value: [5, 5] });
q = reduce(q, { type: 'weekNote', w: '7', text: 'Nota della scheda 7' });
q = reduce(q, {
  type: 'log.set',
  w: logKey('7', 2),
  sid,
  key: bid,
  id: 'x',
  nm: 'Squat',
  sets: [[100, 5]],
  today: '2027-06-01',
});
q = reduce(q, { type: 'cv', patch: { weeks: '7' } });
ok(
  phaseHasData(q, '7') && !phaseHasData(reduce(plan, { type: 'phase.add' }), '7'),
  'C3. si sa se una scheda ha modifiche, note o carichi (per chiedere conferma prima di toglierla)',
);
const r = reduce(q, { type: 'phase.delLast' });
ok(
  phaseKeys(r.params).join(' ') === '1 2 3 4 5 6 D' &&
    !r.sessions[0].blocks[0].over['7'] &&
    !(r.weekNotes || {})['7'] &&
    !Object.keys(r.log.s).some((k) => k.startsWith('7')) &&
    r.clientView.weeks === 'all',
  "C4. «Togli l'ultima scheda» toglie anche le sue modifiche, note e carichi",
);
let one = plan;
for (let i = 0; i < 10; i++) one = reduce(one, { type: 'phase.delLast' });
ok(phaseKeys(one.params).join(' ') === '1 D', 'C5. resta sempre almeno una scheda');
const noDl = reduce(plan, { type: 'param', key: 'deload', value: false });
ok(phaseKeys(noDl.params).join(' ') === '1 2 3 4 5 6', 'C6. lo scarico finale si toglie e si rimette');

// ---------- C2. programma settimana per settimana
const wkly = reduce(p, { type: 'param', key: 'split', value: 'settimane' });
ok(
  phaseOf(wkly, '2').label === 'Fase di forza' &&
    phaseOf(wkly, '3').label === 'Settimana 3' &&
    phaseOf(wkly, '1').dur.n === 1 &&
    !phaseOf(wkly, '1').own,
  "C7. «Settimana per settimana»: Settimana 1, 2… di una settimana l'una (i nomi scelti restano)",
);
ok(
  programSummary(wkly).text.startsWith('6 settimane + scarico · 1 dic 2026 – ') &&
    phaseList(wkly)[1].start === '2026-12-08',
  'C8. e il calendario va di settimana in settimana: ' + programSummary(wkly).text,
);
ok(
  phaseOf(reduce(wkly, { type: 'param', key: 'split', value: 'schede' }), '1').dur.n === 2,
  'C9. tornando alle schede le durate scritte prima ricompaiono',
);

// ---------- D. il motore usa nomi e date delle schede
const wk = resolveWeek(p, '2', lib);
ok(
  wk.label === 'Fase di forza' && wk.start === '2027-02-01' && wk.dur.n === 8 && wk.idx === 1,
  'D1. resolveWeek dà nome, durata e date; la progressione resta quella della scheda 2',
);
ok(
  weekInfo(plan.params, 'D').label === 'Scarico' && weekInfo(plan.params, '3').label === 'Scheda 3',
  'D2. etichette senza programma: «Scheda 3», «Scarico»',
);
ok(
  JSON.stringify(resolveWeek(plan, '3', lib).sessions) === JSON.stringify(resolveWeek(p, '3', lib).sessions),
  'D3. nomi e durate non cambiano esercizi né valori',
);

// ---------- E. nomi dei file
ok(
  planFileName(plan) === 'ALLENAMENTO - ROSSI MARIO - 2026 12' &&
    planFileName(plan, 'all') === 'ALLENAMENTO - ROSSI MARIO - 2026 12',
  'E1. tutto il programma: «ALLENAMENTO - COGNOME NOME - AAAA MM»',
);
ok(
  phaseWord(plan.params, true) === 'schede' &&
    planFileName(plan, '1') === 'ALLENAMENTO - ROSSI MARIO - 2026 12 - SCHEDA 1' &&
    planFileName(plan, 'D') === 'ALLENAMENTO - ROSSI MARIO - 2026 12 - SCARICO',
  'E2. una scheda: « - SCHEDA 1», « - SCARICO»',
);
ok(
  phaseFileSuffix(reduce(plan, { type: 'phase.set', w: '2', patch: { name: 'Forza/Potenza' } }), '2') ===
    ' - FORZA POTENZA',
  'E3. con un nome scelto il file lo usa (senza caratteri non ammessi)',
);

// ---------- F. registro carichi: più settimane dentro una scheda
ok(
  logKey('3', 1) === '3' && logKey('3', 4) === '3.4' && logKeyParts('3.4').k === 4 && logKeyParts('D').w === 'D',
  'F1. la settimana 1 di una scheda usa la chiave di sempre, le altre «3.2», «3.3»…',
);
ok(
  logWeeks(p, '1') === 9 && logWeeks(p, '3') === 4 && logWeeks(p, 'D') === 1,
  'F2. quante settimane si possono registrare: quelle della durata',
);
let lg = setEntry(undefined, {
  w: '1.2',
  sid: 's',
  key: 'b',
  id: 'squat',
  nm: 'Squat',
  sets: [[80, 8]],
  today: '2026-12-08',
});
lg = setEntry(lg, { w: '1', sid: 's', key: 'b', id: 'squat', nm: 'Squat', sets: [[75, 8]], today: '2026-12-01' });
lg = setEntry(lg, { w: '1.10', sid: 's', key: 'b', id: 'squat', nm: 'Squat', sets: [[90, 8]], today: '' });
const order = collect([{ id: 'p', client: { surname: 'Rossi', name: 'Mario' }, log: lg }], null)
  .map((e) => e.w)
  .join(' ');
ok(order === '1 1.2 1.10', 'F3. lo storico mette in ordine le settimane della scheda: ' + order);

// ---------- G. schede consegnate e «Passa alla prossima scheda»
let sp = reduce(plan, { type: 'phase.sent', w: '1', date: '2026-12-01' });
let pr = progressOf(sp, '2026-12-05');
ok(
  pr.last === '1' && pr.next === '2' && pr.text === 'Scheda 1 inviata il 1 dic 2026 · prossima: scheda 2',
  'G1. esportata la scheda 1: «' + pr.text + '»',
);
sp = reduce(sp, { type: 'phase.sent', w: '2', date: '2027-01-02' });
ok(
  nextPhaseOf(sp, '2027-01-05') === '3' && sentOf(sp)['1'] === '2026-12-01',
  'G2. dopo la scheda 2 si riparte dalla 3; le date di invio restano',
);
ok(
  progressOf(reduce(sp, { type: 'phase.sent', w: '2', date: null }), '2027-01-05').last === '1',
  'G3. il segno «inviata» si toglie a mano',
);
let all = plan;
for (const w of ['1', '2', '3', '4', '5', '6', 'D']) all = reduce(all, { type: 'phase.sent', w, date: '2027-01-01' });
ok(
  progressOf(all, '2027-02-01').done &&
    nextPhaseOf(all, '2027-02-01') === '' &&
    /programma completato$/.test(progressOf(all, '2027-02-01').text),
  'G4. tutte inviate: programma completato, si passa a un programma nuovo',
);
ok(
  nextPhaseOf(plan, '2026-12-05') === '2' && nextPhaseOf(plan, '2027-01-10') === '3',
  'G5. senza schede segnate si parte dalla scheda in corso secondo le date (o dalla prima)',
);
const del7 = reduce(reduce(reduce(plan, { type: 'phase.add' }), { type: 'phase.sent', w: '7', date: '2027-05-01' }), {
  type: 'phase.delLast',
});
ok(!sentOf(del7)['7'], 'G6. togliendo una scheda si toglie anche il segno «inviata»');
const pp = planToProtocol(reduce(p, { type: 'phase.sent', w: '1', date: '2026-12-01' }), 'Mio');
const back = newPlanFromProtocol(pp, pp.variants[0].id, { surname: 'Rossi', name: 'Mario', date: '2027-01-01' }, cover);
ok(
  pp.phases['2'].name === 'Fase di forza' && !pp.sent && back.phases['1'].dur.u === 'm' && !back.sent,
  'G7. nomi e durate delle schede passano al protocollo e ai programmi nuovi; le schede inviate no',
);

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto a posto');
process.exit(bad ? 1 : 0);
