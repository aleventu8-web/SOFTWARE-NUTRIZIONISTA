// Allenamento: variabili dell'esercizio oltre a serie, ripetizioni, recupero e RIR (carico in kg o % di 1RM con aumento a scheda,
// tempo esecutivo, tecnica di intensità, serie di riscaldamento, dettagli del cardio) e le schede fatte prima che restano uguali.
import fs from 'node:fs';
import {
  reduce,
  newPlanFromProtocol,
  resolveWeek,
  libMap,
  weekList,
  countOverrides,
  changeBase,
  findBlock,
  newExBlock,
} from '../schede-allenamento/src/engine.js';
import {
  parseLoad,
  fmtLoad,
  loadAt,
  parseTempo,
  tempoSec,
  normTech,
  techShort,
  techText,
  parseWarm,
  warmText,
  parseZone,
  parseHr,
  parseSpeed,
  normHiit,
  fmtHiit,
  cardioLine,
  patientLines,
  legendFor,
  varSig,
  kgFromPct,
  CLEAR,
} from '../schede-allenamento/src/vars.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- lettura e scrittura dei valori ----------
ok(
  eq(parseLoad('60'), { u: 'kg', v: [60, 60] }) &&
    eq(parseLoad('22,5 kg'), { u: 'kg', v: [22.5, 22.5] }) &&
    eq(parseLoad('60-65'), { u: 'kg', v: [60, 65] }),
  'A1. carico in kg: «60», «22,5 kg», «60-65»',
);
ok(
  eq(parseLoad('75%'), { u: '%', v: [75, 75] }) &&
    eq(parseLoad('70–75 % 1RM'), { u: '%', v: [70, 75] }) &&
    eq(parseLoad('80 1rm'), { u: '%', v: [80, 80] }),
  'A2. carico in % di 1RM: «75%», «70–75 % 1RM», «80 1rm»',
);
ok(
  parseLoad('') === CLEAR && parseLoad('abc') === null && parseLoad('200%') === null && parseLoad('0') === null,
  'A3. vuoto = togli; testo, 200% e 0 non validi',
);
ok(
  fmtLoad({ u: 'kg', v: [22.5, 25] }) === '22,5–25 kg' && fmtLoad({ u: '%', v: [70, 70] }) === '70% 1RM',
  'A4. scritto per il paziente: «22,5–25 kg», «70% 1RM»',
);
ok(
  eq(loadAt({ u: '%', v: [70, 70], step: 2.5 }, 3), { u: '%', v: [75, 75] }) &&
    eq(loadAt({ u: 'kg', v: [40, 40] }, 4), { u: 'kg', v: [40, 40] }),
  'A5. aumento a scheda: 70% +2,5% → scheda 3 = 75%; senza aumento resta uguale',
);
ok(
  kgFromPct(70, 100) === 70 && kgFromPct(75, 83) === 62.5 && kgFromPct(70, 0) === null,
  'A6. kg dal 1RM stimato, arrotondati a 0,5 kg',
);
ok(
  parseTempo('3110') === '3-1-1-0' &&
    parseTempo('3-0-x-1') === '3-0-X-1' &&
    parseTempo('2/1/1') === '2-1-1-0' &&
    parseTempo('31') === null &&
    parseTempo('') === CLEAR,
  'A7. tempo esecutivo: «3110», «3-0-x-1», «2/1/1»',
);
ok(tempoSec('3-1-X-0') === 5, 'A8. secondi di una ripetizione con il tempo (X = 1 s)');
ok(
  eq(normTech({ k: 'drop', n: 9 }), { k: 'drop', n: 3 }) &&
    normTech({ k: 'boh' }) === null &&
    eq(normTech({ k: 'pyr', all: true }), { k: 'pyr' }),
  'A9. tecnica: limiti e voci sconosciute',
);
ok(
  techShort({ k: 'drop', n: 2 }) === 'Drop set ×2 · ultima serie' &&
    /ogni serie/.test(techShort({ k: 'rp', n: 1, all: true })) &&
    techShort({ k: 'cluster', n: 3 }) === 'Cluster da 3',
  'A10. tecnica in breve per il professionista',
);
ok(
  /^Drop set nell’ultima serie: .*20–30%.*\(due volte\)\.$/.test(techText({ k: 'drop', n: 2 })) &&
    /15 secondi/.test(techText({ k: 'rp', n: 1 })),
  'A11. tecnica spiegata al paziente',
);
ok(
  parseWarm('2') === 2 &&
    parseWarm('0') === CLEAR &&
    parseWarm('9') === null &&
    /^Prima 2 serie di riscaldamento/.test(warmText(2)),
  'A12. serie di riscaldamento',
);
ok(
  parseZone('Z2') === 2 &&
    parseZone('zona 4') === 4 &&
    parseZone('7') === null &&
    eq(parseHr('120-135'), [120, 135]) &&
    parseHr('300') === null &&
    eq(parseSpeed('5,5'), [5.5, 5.5]),
  'A13. cardio: zona, frequenza cardiaca, velocità',
);
ok(
  eq(normHiit({ n: '8', on: '30', off: '90' }), { n: 8, on: 30, off: 90 }) &&
    normHiit({ n: 0, on: 30 }) === null &&
    fmtHiit({ n: 8, on: 30, off: 90 }) === '8 × 30″ intenso + 1′30″ recupero',
  'A14. intervalli HIIT',
);
ok(
  cardioLine({ zone: 2, speed: [5.5, 5.5], incline: [8, 8], intensity: 'braccia libere' }, true) ===
    'Zona 2 (facile, riesci a parlare tranquillamente) · 5,5 km/h · pendenza 8% · braccia libere',
  'A15. riga del cardio per il paziente',
);
ok(
  eq(patientLines({ tempo: '3-1-1-0', tech: null, warm: 0 }), ['Tempo 3-1-1-0']) && patientLines({}).length === 0,
  "A16. righe sotto il nome: solo quello che c'è",
);
ok(
  legendFor([{ kind: 'ex', load: { u: '%', v: [70, 70] }, tempo: '3-1-1-0' }]).length === 2 &&
    legendFor([{ kind: 'ex', load: { u: 'kg', v: [60, 60] } }]).length === 0,
  'A17. spiegazioni in fondo solo per % di 1RM e tempo',
);
ok(
  varSig({ kind: 'ex', load: null, tempo: null, tech: null, warm: null }) === '',
  'A18. senza variabili la firma è vuota',
);

// ---------- nella scheda ----------
const data = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/protocols.json', import.meta.url), 'utf8'));
const lib = libMap(
  JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/library.json', import.meta.url), 'utf8')),
);
const prot = data.protocols.find((p) => p.id === 'ul-4');
const plan0 = newPlanFromProtocol(
  prot,
  prot.variants[0].id,
  { surname: 'Rossi', name: 'Mario', date: '2026-10-01' },
  { pro: { name: 'Studio' } },
);
const weeks = weekList(plan0.params);
const row = (plan, w, si = 0, bi = 0) => resolveWeek(plan, w, lib).sessions[si].rows[bi];
const b0 = plan0.sessions[0].blocks.find((b) => b.type === 'ex');
const bi0 = plan0.sessions[0].blocks.indexOf(b0);

// le schede fatte prima: stessi valori, stessa firma del rosso, stessa durata
const base0 = changeBase(plan0, lib);
const r0 = row(plan0, '1', 0, bi0);
ok(
  r0.load === null && r0.tempo === null && r0.tech === null && r0.warm === null && r0.intensity === '',
  'B1. un programma senza le variabili nuove non ne ha',
);
const min0 = resolveWeek(plan0, '1', lib).sessions[0].minutes;

// carico per tutte le schede con aumento a scheda
let p = reduce(plan0, { type: 'block.set', id: b0.id, patch: { load: { u: '%', v: [70, 70], step: 2.5 } } });
ok(
  fmtLoad(row(p, '1', 0, bi0).load) === '70% 1RM' && fmtLoad(row(p, '4', 0, bi0).load) === '77,5% 1RM',
  'B2. carico che sale: scheda 1 = 70%, scheda 4 = 77,5%',
);
ok(
  fmtLoad(row(p, 'D', 0, bi0).load) === fmtLoad(row(p, String(plan0.params.weeks), 0, bi0).load),
  "B3. lo scarico tiene il carico dell'ultima scheda",
);
// una scheda sola
p = reduce(p, { type: 'block.over', id: b0.id, w: '3', field: 'load', value: { u: 'kg', v: [60, 60] } });
const r3 = row(p, '3', 0, bi0);
ok(
  fmtLoad(r3.load) === '60 kg' &&
    r3.ov.load === true &&
    fmtLoad(r3.gen.load) === '75% 1RM' &&
    !row(p, '2', 0, bi0).ov.load,
  "B4. carico scritto solo nella scheda 3 (puntino arancione), le altre seguono l'aumento",
);
ok(countOverrides(p) === countOverrides(plan0) + 1, 'B5. conta come modifica di una scheda sola');
// rosso: la riga col carico nuovo risulta cambiata rispetto alla scheda di partenza
const withBase = { ...p, base: base0 };
ok(
  row(withBase, '1', 0, bi0).chg === 'changed' && row({ ...plan0, base: base0 }, '1', 0, bi0).chg === null,
  'B6. rosso: il carico nuovo segna la riga; senza variabili nuove nessun rosso',
);
// tempo, riscaldamento e tecnica: durata stimata
p = reduce(p, { type: 'block.set', id: b0.id, patch: { tempo: '4-1-1-0', warm: 2, tech: { k: 'drop', n: 2 } } });
const rr = row(p, '1', 0, bi0);
const min1 = resolveWeek(p, '1', lib).sessions[0].minutes;
ok(
  rr.tempo === '4-1-1-0' && rr.warm === 2 && rr.tech.k === 'drop' && min1 > min0 + 2,
  `B7. tempo, riscaldamento e tecnica allungano la seduta (${min0.toFixed(1)} → ${min1.toFixed(1)} min)`,
);
ok(
  eq(patientLines(rr), ['Tempo 4-1-1-0', techText({ k: 'drop', n: 2 }), warmText(2)]),
  'B8. il paziente legge tempo, tecnica e riscaldamento',
);
// la tecnica solo nelle ultime schede
p = reduce(p, { type: 'block.over', id: b0.id, w: '2', field: 'tech', value: { k: 'rp', n: 1 } });
ok(row(p, '2', 0, bi0).tech.k === 'rp' && row(p, '1', 0, bi0).tech.k === 'drop', 'B9. tecnica diversa in una scheda');
// «Annulla le modifiche di una sola scheda» toglie anche carichi e tecniche della singola scheda, non quelli di tutte le schede
const pr = reduce(p, { type: 'regen' });
ok(
  countOverrides(pr) === 0 &&
    fmtLoad(row(pr, '3', 0, bi0).load) === '75% 1RM' &&
    row(pr, '1', 0, bi0).tempo === '4-1-1-0',
  'B10. annulla le modifiche di una scheda: restano i valori di tutte le schede',
);
const pf = reduce(p, { type: 'regen', fixed: true });
ok(
  row(pf, '1', 0, bi0).tempo === '4-1-1-0' && !!row(pf, '1', 0, bi0).load,
  'B11. «ripristina i valori scritti a mano» non tocca carico e tempo',
);

// superserie: carico e tempo passano agli esercizi del gruppo e tornano indietro separando
const s1 = plan0.sessions[0];
const iA = s1.blocks.findIndex((b, i) => b.type === 'ex' && s1.blocks[i + 1] && s1.blocks[i + 1].type === 'ex');
let pg = reduce(plan0, {
  type: 'block.set',
  id: s1.blocks[iA].id,
  patch: { load: { u: 'kg', v: [30, 30] }, tempo: '3-0-1-0' },
});
pg = reduce(pg, { type: 'group.make', id: s1.blocks[iA].id });
const g = pg.sessions[0].blocks[iA];
const rg = row(pg, '1', 0, iA);
ok(
  g.type === 'group' && fmtLoad(rg.items[0].load) === '30 kg' && rg.items[0].tempo === '3-0-1-0',
  "C1. superserie: l'esercizio porta con sé carico e tempo",
);
pg = reduce(pg, {
  type: 'block.over',
  id: g.id,
  itemId: g.items[1].id,
  w: '2',
  field: 'load',
  value: { u: 'kg', v: [12, 12] },
});
ok(
  fmtLoad(row(pg, '2', 0, iA).items[1].load) === '12 kg' && row(pg, '2', 0, iA).items[1].ov.load,
  'C2. carico di un esercizio del gruppo in una scheda sola',
);
pg = reduce(pg, { type: 'group.ungroup', id: g.id });
ok(fmtLoad(row(pg, '1', 0, iA).load) === '30 kg', 'C3. separando il gruppo il carico resta');

// cardio
const cardioEx = [...lib.values()].find((e) => e.cat === 'cardio');
let pc = reduce(plan0, { type: 'block.add', sessionId: s1.id, block: newExBlock(cardioEx.id, lib, 'cardio', 1) });
const cb = pc.sessions[0].blocks[pc.sessions[0].blocks.length - 1];
pc = reduce(pc, {
  type: 'block.set',
  id: cb.id,
  patch: { zone: 2, speed: [5.5, 5.5], incline: [10, 10], hiit: { n: 6, on: 30, off: 60 }, intensity: 'senza tenersi' },
});
const rc = row(pc, '1', 0, pc.sessions[0].blocks.length - 1);
ok(
  rc.cardio &&
    rc.zone === 2 &&
    eq(rc.speed, [5.5, 5.5]) &&
    rc.load === null &&
    cardioLine(rc, false) === 'Zona 2 · 5,5 km/h · pendenza 10% · 6 × 30″ intenso + 1′ recupero · senza tenersi',
  'D1. cardio: zona, velocità, pendenza, intervalli e nota libera',
);
pc = reduce(pc, { type: 'block.over', id: cb.id, w: '4', field: 'speed', value: [6, 6] });
ok(
  eq(row(pc, '4', 0, pc.sessions[0].blocks.length - 1).speed, [6, 6]) &&
    eq(row(pc, '3', 0, pc.sessions[0].blocks.length - 1).speed, [5.5, 5.5]),
  'D2. velocità diversa solo nella scheda 4',
);
ok(
  !!findBlock(pc, cb.id) && weeks.length === plan0.params.weeks + (plan0.params.deload ? 1 : 0),
  'D3. il programma resta coerente',
);

// tecniche aggiunte il 3/12 (richiesta di Alessio): myo-reps, tenuta isometrica, ripetizioni parziali
ok(
  techShort({ k: 'myo', n: 3 }) === 'Myo-reps ×3 · ultima serie' &&
    techShort({ k: 'iso', n: 20, all: true }) === 'Tenuta isometrica 20" · ogni serie' &&
    techShort({ k: 'part', n: 5 }) === 'Parziali ×5 · ultima serie',
  'T9. myo-reps, tenuta isometrica e parziali per il professionista',
);
ok(
  /3–5 respiri/.test(techText({ k: 'myo', n: 3 })) &&
    /resta fermo .* per 20 secondi/.test(techText({ k: 'iso', n: 20 })) &&
    /altre 5 ripetizioni a metà movimento/.test(techText({ k: 'part', n: 5 })),
  'T10. e spiegate a parole per il paziente',
);

console.log(bad ? `\n${bad} controlli NON superati` : '\nTutto a posto');
process.exit(bad ? 1 : 0);
