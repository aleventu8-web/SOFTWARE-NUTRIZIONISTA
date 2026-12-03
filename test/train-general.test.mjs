// Allenamento: parte generale a blocchi liberi (titolo, sottotitolo, paragrafo, elenco, nota) e PDF di una settimana sola.
// I testi della vecchia struttura (principi, riscaldamento, come progredire, legenda) diventano blocchi con lo stesso contenuto.
import fs from 'node:fs';
import {
  normText,
  legacyToBlocks,
  genBlocks,
  genForClient,
  genGroups,
  fitScale,
  hiddenByFold,
  countUnder,
  genSummary,
  newGen,
} from '../schede-allenamento/src/general.js';
import {
  reduce,
  newPlanFromProtocol,
  planToProtocol,
  planFileName,
  DEFAULT_CLIENT_VIEW,
} from '../schede-allenamento/src/engine.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};

const data = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/protocols.json', import.meta.url), 'utf8'));
const cover = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/cover.json', import.meta.url), 'utf8'));
const prot = data.protocols[0];

// ---------- A. vecchia struttura → blocchi
const OLD = {
  principi: [
    { icon: '📈', title: 'Progressione', body: 'Cresci un poco alla volta.' },
    { icon: '•', title: 'Tecnica', body: '' },
  ],
  riscaldamento: [{ time: '5 min', title: 'Cardio leggero', body: 'Cyclette.' }],
  progressione: 'Da 3×8 a 3×10.',
  legenda: [
    { k: 'RIR', v: 'Ripetizioni in riserva' },
    { k: 'ROM', v: 'Range di movimento' },
  ],
  footerTip: 'Annota i carichi.',
  footerRef: '',
  pro: { name: 'Dott. Prova' },
};
const bl = legacyToBlocks(OLD, null, 'RIR');
ok(
  bl.map((b) => b.kind).join(' ') === 'h2 h3 p h3 h2 h3 p h2 p h2 ul',
  'A1. ogni parte diventa titolo + sottotitoli + paragrafi, nello stesso ordine',
);
ok(
  bl[0].text === "Principi dell'allenamento" &&
    bl[5].text === 'Cardio leggero · 5 min' &&
    bl[8].text === 'Da 3×8 a 3×10.',
  'A2. titoli e testi conservati (la durata del riscaldamento accanto al titolo)',
);
ok(
  bl[10].text === 'RIR — Ripetizioni in riserva\nROM — Range di movimento',
  'A3. la legenda diventa un elenco, una voce per riga',
);
ok(
  JSON.stringify(legacyToBlocks(OLD, null, 'RIR')) === JSON.stringify(bl) && bl.every((b, i) => b.id === 'g' + (i + 1)),
  'A4. id fissi: la stessa scheda letta due volte dà gli stessi blocchi',
);
ok(
  /^RPE — /.test(legacyToBlocks(OLD, null, 'RPE')[10].text.split('\n')[0]),
  'A5. con la scala RPE la riga della legenda parla di RPE, come prima',
);
const off = legacyToBlocks(OLD, { ...DEFAULT_CLIENT_VIEW, riscaldamento: false }, 'RIR');
ok(
  off
    .filter((b) => b.hidden)
    .map((b) => b.text)
    .join('|') === 'Riscaldamento|Cardio leggero · 5 min|Cyclette.',
  'A6. una parte spenta nel PDF diventa «solo professionista»: il PDF resta uguale',
);
const n = normText(OLD, null, 'RIR');
ok(
  Array.isArray(n.blocks) &&
    !('principi' in n) &&
    !('legenda' in n) &&
    n.footerTip === 'Annota i carichi.' &&
    n.pro.name === 'Dott. Prova',
  'A7. normText: blocchi al posto della vecchia struttura, piè di pagina e professionista restano',
);
ok('principi' in OLD && OLD.legenda.length === 2, "A8. l'oggetto di partenza non viene toccato");
ok(
  normText({ blocks: [{ id: 'x', kind: 'p', text: 'a' }] }).blocks[0].id === 'x' &&
    normText(undefined).blocks.length === 0,
  'A9. testi già a blocchi: restano come sono; nessun testo: parte generale vuota',
);

// ---------- B. testi di partenza e schede nuove
ok(
  Array.isArray(cover.blocks) && cover.blocks.length > 5 && !('principi' in cover),
  'B1. i testi di partenza sono già a blocchi',
);
const plan = newPlanFromProtocol(
  prot,
  prot.variants[0].id,
  { surname: 'Rossi', name: 'Mario', date: '2026-11-30' },
  cover,
);
ok(
  plan.text.blocks.length === cover.blocks.length && plan.clientView.general === true,
  'B2. una scheda nuova parte dai testi di partenza, con la parte generale nel PDF',
);
const rpe = newPlanFromProtocol(
  { ...prot, params: { ...prot.params, scale: 'RPE' } },
  prot.variants[0].id,
  { surname: 'Rossi', name: 'Mario', date: '2026-11-30' },
  cover,
);
const legOf = (p) => p.text.blocks.find((b) => b.kind === 'ul').text;
ok(
  /^RPE — /m.test(legOf(rpe)) && !/^RIR — /m.test(legOf(rpe)) && /^RIR — /m.test(legOf(plan)),
  'B3. scheda con scala RPE: la legenda di partenza parla di RPE',
);
ok(fitScale(cover.blocks, 'RIR') === cover.blocks, 'B4. con RIR i blocchi restano gli stessi');
const fromOld = newPlanFromProtocol(
  { ...prot, text: OLD },
  prot.variants[0].id,
  { surname: 'Rossi', name: 'Mario', date: '2026-11-30' },
  cover,
);
ok(
  fromOld.text.blocks.length === bl.length &&
    fromOld.text.footerTip === 'Annota i carichi.' &&
    !('principi' in fromOld.text),
  'B5. protocollo salvato con la vecchia struttura: i suoi testi diventano blocchi',
);

// ---------- C. modifica, lettura di schede vecchie, protocollo
const legacyPlan = { ...plan, text: { ...OLD }, clientView: { ...plan.clientView, legenda: false } };
ok(
  genBlocks(legacyPlan).length === bl.length && genBlocks(legacyPlan).at(-1).hidden === true,
  'C1. una scheda salvata prima si legge a blocchi, senza modificarla',
);
ok(
  !genForClient(legacyPlan).some((b) => b.text.startsWith('RIR')),
  'C2. e il PDF non mostra la legenda che era spenta',
);
const ed = reduce(legacyPlan, { type: 'text', patch: { footerRef: 'Rif.' } });
ok(
  Array.isArray(ed.text.blocks) &&
    !('principi' in ed.text) &&
    ed.text.footerRef === 'Rif.' &&
    ed.text.blocks.length === bl.length,
  'C3. alla prima modifica la scheda passa ai blocchi',
);
const added = reduce(plan, { type: 'text', patch: { blocks: [...plan.text.blocks, newGen('note', 'Bevi acqua')] } });
ok(
  added.text.blocks.at(-1).kind === 'note' &&
    added.text.blocks.at(-1).text === 'Bevi acqua' &&
    plan.text.blocks.length === cover.blocks.length,
  'C4. si aggiungono blocchi (nota) senza toccare la scheda di prima',
);
const proto = planToProtocol(legacyPlan, 'Mio');
ok(
  Array.isArray(proto.text.blocks) && !('principi' in proto.text) && !('pro' in proto.text),
  'C5. «Salva come protocollo» porta i blocchi, senza il professionista',
);

// ---------- D. cosa vede il paziente
const mix = {
  ...plan,
  text: {
    blocks: [
      { id: 'a', kind: 'h2', text: 'Titolo' },
      { id: 'b', kind: 'p', text: '  ' },
      { id: 'c', kind: 'p', text: 'Riservato', hidden: true },
      { id: 'd', kind: 'p', text: 'Visibile' },
    ],
  },
};
ok(
  genForClient(mix)
    .map((b) => b.id)
    .join('') === 'ad',
  'D1. al paziente niente blocchi vuoti né «solo professionista»',
);
ok(
  genForClient({ ...mix, clientView: { ...mix.clientView, general: false } }).length === 0,
  "D2. con «Parte generale» spenta nel PDF non c'è nulla",
);
ok(
  genForClient({ ...mix, clientView: { ...mix.clientView, general: undefined } }).length === 2,
  "D3. le schede di prima (senza l'opzione) la mostrano",
);

// ---------- D2. interruzioni di pagina e gruppi tenuti insieme nel PDF
const P = (id, kind, text = 'x') => ({ id, kind, text });
const withPb = {
  ...plan,
  text: {
    blocks: [
      P('a', 'pb', ''),
      P('b', 'h2', 'Titolo'),
      P('c', 'h3', 'Sotto'),
      P('d', 'p'),
      P('e', 'pb', ''),
      P('f', 'pb', ''),
      P('g', 'h3', 'Altro'),
      P('h', 'p'),
      P('i', 'pb', ''),
    ],
  },
};
ok(
  genForClient(withPb)
    .map((b) => b.id)
    .join('') === 'bcdegh',
  "D4. «Nuova pagina» resta solo tra due testi: mai all'inizio, in fondo o due di fila",
);
const gg = genGroups(genForClient(withPb));
ok(
  gg.length === 2 &&
    gg[0].blocks.map((b) => b.id).join('') === 'bcd' &&
    !gg[0].breakBefore &&
    gg[1].breakBefore &&
    gg[1].blocks.map((b) => b.id).join('') === 'gh',
  'D5. gruppi: titolo + sottotitolo + testi insieme; dopo «Nuova pagina» il gruppo comincia su pagina nuova',
);
const g3 = genGroups([P('a', 'p'), P('b', 'h3'), P('c', 'p'), P('d', 'ul'), P('e', 'h2'), P('f', 'note')]);
ok(
  g3.map((g) => g.blocks.map((b) => b.id).join('')).join('|') === 'a|bcd|ef',
  'D6. ogni titolo o sottotitolo apre un gruppo con i testi che lo seguono',
);

// ---------- E. comprimere i titoli
const doc = [
  { id: 't1', kind: 'h2' },
  { id: 's1', kind: 'h3' },
  { id: 'p1', kind: 'p' },
  { id: 's2', kind: 'h3' },
  { id: 'p2', kind: 'p' },
  { id: 't2', kind: 'h2' },
  { id: 'p3', kind: 'p' },
];
const ids = (set) => [...set].join(' ');
ok(
  ids(hiddenByFold(doc, new Set(['t1']))) === 's1 p1 s2 p2',
  'E1. un titolo compresso nasconde tutto fino al titolo seguente',
);
ok(
  ids(hiddenByFold(doc, new Set(['s1']))) === 'p1',
  'E2. un sottotitolo compresso nasconde fino al sottotitolo seguente',
);
ok(
  ids(hiddenByFold(doc, new Set(['t1', 't2']))) === 's1 p1 s2 p2 p3' && hiddenByFold(doc, new Set()).size === 0,
  'E3. «Comprimi tutto» lascia vedere solo i titoli',
);
ok(
  countUnder(doc, 0) === 4 && countUnder(doc, 1) === 1 && countUnder(doc, 5) === 1,
  'E4. quanti testi ci sono sotto un titolo',
);
ok(
  genSummary(cover.blocks).startsWith("Principi dell'allenamento · Riscaldamento") && genSummary([]) === '',
  'E5. riassunto della parte generale chiusa: i titoli',
);

// ---------- F. nome del PDF di una scheda sola (i dettagli in train-schede.test)
ok(
  planFileName(plan) === 'ALLENAMENTO - ROSSI MARIO - 2026 11' &&
    planFileName(plan, '1') === 'ALLENAMENTO - ROSSI MARIO - 2026 11 - SCHEDA 1',
  'F1. una scheda sola: il numero nel nome del file',
);

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto a posto');
process.exit(bad ? 1 : 0);
