// Libreria esercizi e catene di progressione: dati coerenti, livelli, zone di carico, varianti vicine e alternative.
import fs from 'node:fs';
import { makeGraph, checkChains } from '../src/variants.js';
import { exerciseFlags, exerciseAlternatives, levelFlag, constraintsOf, emptyAnam } from '../src/constraints.js';
import { EN_ALIAS } from '../schede-allenamento/src/exalias.js';

const rd = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const LIB = rd('../schede-allenamento/data/library.json');
const CH = rd('../schede-allenamento/data/progressions.json').chains;
let bad = 0;
const ok = (c, msg) => { console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`); if (!c) bad++; };

const MUSC = ['petto', 'dorso', 'spalle', 'trapezi', 'bicipiti', 'tricipiti', 'avambracci', 'quadricipiti', 'ischiocrurali', 'glutei', 'adduttori', 'polpacci', 'addome'];
const ZONES = ['spalla', 'gomito', 'polso', 'collo', 'schiena', 'anca', 'ginocchio', 'caviglia', 'cervicale', 'lombare'];
const by = new Map(LIB.map((e) => [e.id, e]));

ok(by.size === LIB.length, `id unici (${LIB.length} esercizi)`);
ok(LIB.every((e) => e.id && e.name && e.cat && Array.isArray(e.p) && (e.role || ['cardio', 'condizionamento', 'mobilità'].includes(e.cat))), 'ogni esercizio ha id, nome, categoria, muscoli e ruolo (cardio, condizionamento e mobilità non ne hanno)');
ok(LIB.every((e) => e.p.every((m) => MUSC.includes(m)) && (e.s || []).every((m) => MUSC.includes(m))), 'muscoli validi');
ok(LIB.every((e) => e.lv === 1 || e.lv === 2 || e.lv === 3), 'ogni esercizio ha un livello 1-3');
ok(new Set(LIB.map((e) => e.name.toLowerCase())).size === LIB.length, 'nomi unici');

const withZ = LIB.filter((e) => e.z);
ok(withZ.length >= 40, `esercizi con zone di carico scritte: ${withZ.length}`);
ok(withZ.every((e) => Object.entries(e.z).every(([z, l]) => (l === 'H' || l === 'M'))), 'zone di carico: solo H o M');
const zoneNames = new Set(); for (const e of withZ) Object.keys(e.z).forEach((z) => zoneNames.add(z));
const known = new Set(Object.keys(constraintsOf({ ...emptyAnam(), updated: 1, limits: {} }).limits || {}));
ok([...zoneNames].every((z) => ZONES.includes(z)), `nomi di zona riconosciuti (${[...zoneNames].join(', ')})`);

// catene
const probs = checkChains(CH, by);
ok(probs.length === 0, `catene coerenti${probs.length ? ': ' + probs.join(' / ') : ` (${CH.length})`}`);
ok(checkChains([{ id: 'x', steps: ['a'] }], new Map()).length > 0, 'una catena con un solo passo è segnalata');
ok(checkChains([{ id: 'x', steps: ['squat-al-box', 'inesistente'] }], by).length > 0, 'un id inesistente è segnalato');
const rev = [{ id: 'r', steps: ['squat-con-bilanciere', 'squat-al-box'] }];
ok(checkChains(rev, by).length > 0, 'un livello che scende è segnalato');

// alias inglesi per gli esercizi nuovi (quelli con zone scritte)
const miss = withZ.filter((e) => !(EN_ALIAS[e.id] || []).length);
ok(miss.length === 0, `alias inglesi per ogni esercizio con zone${miss.length ? ': ' + miss.map((e) => e.id).join(', ') : ''}`);

// grafo
const G = makeGraph(CH);
const sq = G.neighbors('squat-libero');
ok(sq.easier.length > 0 && sq.harder.length > 0 && sq.easier.length <= 4 && sq.harder.length <= 4, 'squat: ci sono varianti più facili e più difficili (max 4 per lato)');
ok(sq.easier.every((id) => by.get(id).lv <= by.get('squat-libero').lv) && sq.harder.every((id) => by.get(id).lv >= by.get('squat-libero').lv), 'più facili non sono più difficili e viceversa');
ok(!sq.easier.some((id) => sq.harder.includes(id)) && !sq.easier.includes('squat-libero'), 'nessun esercizio da entrambe le parti, né se stesso');
ok(G.neighbors('inesistente').easier.length === 0 && G.near('inesistente').length === 0, 'esercizio fuori catena: nessuna variante');
const g2 = makeGraph([{ id: 'a', steps: ['1', '2', '3', '4'] }, { id: 'b', steps: ['0', '2', '5'] }]);
ok(JSON.stringify(g2.neighbors('2', 3)) === JSON.stringify({ easier: ['1', '0'], harder: ['3', '5', '4'] }), 'vicini dalla distanza minore, anche tra catene diverse');
ok(JSON.stringify(g2.neighbors('2', 2).harder) === JSON.stringify(['3', '5']), 'il limite per lato taglia i più lontani');
ok(g2.chainsOf('2').length === 2, 'un esercizio può stare in più catene');
ok(makeGraph(null).near('x').length === 0, 'catene mancanti: nessun errore');
const nonNeg = LIB.filter((e) => G.has(e.id)).length;
ok(nonNeg >= 60, `esercizi inseriti in almeno una catena: ${nonNeg}`);

// livello del paziente
const adv = LIB.find((e) => e.lv === 3);
ok(levelFlag(adv, 'principiante')?.zone === 'livello', 'avanzato per un principiante: segnalazione leggera');
ok(levelFlag(adv, 'intermedio') === null && levelFlag(adv, '') === null, 'per un intermedio o senza livello: nessuna segnalazione');
ok(levelFlag(LIB.find((e) => e.lv === 1), 'principiante') === null, 'esercizio per principianti: nessuna segnalazione');
ok(exerciseFlags(adv, {}, [], 'principiante').some((f) => f.zone === 'livello' && f.level === 'soft'), 'exerciseFlags include il livello');
ok(!exerciseFlags(adv, {}, [], '').some((f) => f.zone === 'livello'), 'senza livello nessuna segnalazione di livello');

// zone esplicite: sollecitano la zona scritta, le altre sono a basso carico
const box = by.get('squat-al-box');
ok(exerciseFlags(box, { ginocchio: 1 }, [], '').length > 0, 'zona scritta (ginocchio) → segnalazione');
ok(exerciseFlags(box, { spalla: 1 }, [], '').length === 0, 'zona non elencata (spalla) → nessuna segnalazione');

// alternative: prima le varianti vicine, poi lo stesso lavoro muscolare
const cur = by.get('squat-libero');
const alt = exerciseAlternatives(cur, LIB, {}, [], 4, '', G.near(cur.id, 6));
ok(alt.length > 0 && alt.length <= 4 && alt.every((e) => e.id !== cur.id), `alternative: ${alt.length}, mai l'esercizio stesso`);
ok(G.near(cur.id, 6).includes(alt[0].id), 'la prima alternativa è una variante vicina nella catena');
const alt2 = exerciseAlternatives(cur, LIB, { ginocchio: 1 }, [], 4, '', G.near(cur.id, 6));
ok(alt2.every((e) => !exerciseFlags(e, { ginocchio: 1 }, [], '').some((f) => f.level === 'hard')), 'con un limite attuale le alternative non sono vietate');

process.exit(bad ? 1 : 0);
