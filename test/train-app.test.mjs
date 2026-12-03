// Schede di allenamento, parte «app»: storico annulla/ripeti e lettura dei file importati (scheda, cartelle dei pazienti, protocolli).
import fs from 'node:fs';
import { histReducer, sameJson } from '../schede-allenamento/src/app/history.js';
import {
  fileKind,
  planFromFile,
  mergeFoldersFile,
  mergeProtocolsFile,
} from '../schede-allenamento/src/app/importers.js';
import {
  newPlanFromProtocol,
  DEFAULT_CLIENT_VIEW,
  DEFAULT_PARAMS,
  SAVED_DESC,
} from '../schede-allenamento/src/engine.js';

const PROT = JSON.parse(
  fs.readFileSync(new URL('../schede-allenamento/data/protocols.json', import.meta.url), 'utf8'),
).protocols;
let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const throws = (fn) => {
  try {
    fn();
    return false;
  } catch (e) {
    return true;
  }
};
const COVER = { title: 'Copertina di prova', pro: { name: '' } };
const who = (surname, name) => ({ surname, name, date: '2026-11-01' });
const mk = (surname, name) => newPlanFromProtocol(PROT[0], PROT[0].variants[0].id, who(surname, name), COVER);

// ---------- storico annulla/ripeti ----------
const p0 = mk('Rossi', 'Mario');
let h = histReducer({ past: [], present: null, future: [] }, { type: 'load', plan: p0 });
ok(h.present === p0 && !h.past.length && !h.future.length, 'load: la scheda aperta è quella caricata, senza storia');
const rename = (n) => ({ type: 'do', action: { type: 'client', patch: { name: n } } });
h = histReducer(h, rename('Luigi'));
ok(h.present.client.name === 'Luigi' && h.past.length === 1 && h.past[0] === p0, 'una modifica entra nello storico');
ok(histReducer(h, rename('Luigi')) === h, 'una modifica che non cambia nulla non crea passi (stesso stato)');
h = histReducer(h, rename('Carlo'));
const undone = histReducer(h, { type: 'undo' });
ok(undone.present.client.name === 'Luigi' && undone.future.length === 1, 'annulla torna alla modifica precedente');
const redone = histReducer(undone, { type: 'redo' });
ok(redone.present.client.name === 'Carlo' && redone.future.length === 0, 'ripeti la rimette');
ok(
  histReducer(histReducer({ past: [], present: p0, future: [] }, { type: 'undo' }), { type: 'redo' }).present === p0,
  'annulla e ripeti senza storia non fanno nulla',
);
const afterNew = histReducer(undone, rename('Anna'));
ok(
  afterNew.future.length === 0 && afterNew.present.client.name === 'Anna',
  'una nuova modifica dopo «annulla» butta via il «ripeti»',
);
let long = histReducer({ past: [], present: p0, future: [] }, { type: 'load', plan: p0 });
for (let i = 0; i < 130; i++) long = histReducer(long, rename('N' + i));
ok(long.past.length === 100, `lo storico tiene al massimo 100 passi (ne ha ${long.past.length})`);
ok(
  histReducer(h, { type: 'close' }).present === null && histReducer(h, { type: 'close' }).past.length === 0,
  'close svuota tutto',
);
ok(histReducer(h, { type: 'boh' }) === h, 'un tipo sconosciuto non cambia lo stato');

// i carichi registrati (log.*) non entrano in annulla/ripeti: Ctrl+Z non cancella ciò che è già stato scritto
let g = histReducer({ past: [], present: null, future: [] }, { type: 'load', plan: mk('Verdi', 'Sara') });
g = histReducer(g, rename('Sara B'));
const sid = g.present.sessions[0].id;
g = histReducer(g, { type: 'do', action: { type: 'log.date', w: '1', sid, d: '2026-11-02' } });
ok(g.past.length === 1, 'registrare un carico non aggiunge passi allo storico');
ok(
  g.present.log && g.past.every((x) => x.log && sameJson(x.log, g.present.log)),
  'il registro dei carichi è lo stesso in tutto lo storico',
);
const back = histReducer(g, { type: 'undo' });
ok(
  back.present.client.name === 'Sara' && back.present.log && sameJson(back.present.log, g.present.log),
  'annulla toglie la modifica alla scheda ma lascia i carichi già scritti',
);
ok(sameJson({ a: 1, b: [2] }, { a: 1, b: [2] }) && !sameJson({ a: 1 }, { a: 2 }), 'sameJson confronta il contenuto');

// ---------- tipo di file ----------
ok(
  fileKind({ kind: 'plans' }) === 'plans' && fileKind({ kind: 'protocols' }) === 'protocols',
  'fileKind riconosce cartelle e protocolli',
);
ok(
  fileKind({ sessions: [] }) === null &&
    fileKind(null) === null &&
    fileKind([]) === null &&
    fileKind({ kind: 'altro' }) === null,
  'fileKind: altro (una scheda sola, null, elenco) → null',
);

// ---------- una scheda ----------
const exported = JSON.parse(JSON.stringify(mk('Bianchi', 'Anna')));
exported.protoEdit = true;
delete exported.clientView;
delete exported.text;
delete exported.weekNotes;
delete exported.protocolName;
delete exported.variant;
exported.params = { weeks: 8 };
const imp = planFromFile(exported, null, COVER);
ok(imp.id !== '' && imp.id.startsWith('plan'), 'scheda importata: nuovo id');
ok(imp.client.surname === 'Bianchi' && imp.client.name === 'Anna', 'scheda importata: resta il paziente del file');
ok(
  planFromFile(JSON.parse(JSON.stringify(exported)), { surname: 'Neri', name: 'Gina' }, COVER).client.name === 'Gina',
  'dentro lo Studio il paziente è quello scelto',
);
ok(
  imp.params.weeks === 8 && imp.params.level === DEFAULT_PARAMS.level,
  'parametri mancanti completati con quelli di partenza',
);
ok(sameJson(imp.clientView, DEFAULT_CLIENT_VIEW), 'vista del paziente completata con quella di partenza');
ok(imp.text.title === 'Copertina di prova' && imp.text !== COVER, 'testi mancanti: copia della copertina di partenza');
ok(
  imp.protocolName === 'Importata' && imp.variant === 'Base' && sameJson(imp.weekNotes, {}),
  'nome protocollo, variante e note settimana di default',
);
ok(!('protoEdit' in imp), 'il segno «modifica di un protocollo» non viene importato');
ok(
  /^\d{4}-\d{2}-\d{2}$/.test(planFromFile({ ...JSON.parse(JSON.stringify(exported)), date: '' }, null, COVER).date),
  'senza data si mette quella di oggi',
);
ok(
  throws(() => planFromFile(null, null, COVER)) &&
    throws(() => planFromFile({ sessions: [] }, null, COVER)) &&
    throws(() => planFromFile({ sessions: [], params: {} }, null, COVER)),
  'una scheda non valida lancia un errore',
);

// ---------- cartelle dei pazienti ----------
const A = mk('Rossi', 'Mario');
const B = mk('Verdi', 'Sara');
const C = mk('Bianchi', 'Anna');
const fileFolders = JSON.stringify({
  app: 'schede-allenamento',
  kind: 'plans',
  v: 1,
  plans: [A, C].map((x) => ({ ...x, clientView: { showRest: false } })),
});
const r1 = mergeFoldersFile(fileFolders, [A, B]);
ok(r1.merged.length === 3 && r1.added === 1, "cartelle: si aggiunge solo la scheda che non c'era (id nuovo)");
ok(r1.merged[0] === A && r1.merged[1] === B, "cartelle: le schede già presenti restano com'erano");
ok(
  r1.merged[2].id === C.id && r1.merged[2].clientView.showRest === false && r1.merged[2].clientView.general === true,
  'cartelle: la vista del paziente si completa con i valori di partenza',
);
ok(
  mergeFoldersFile(JSON.stringify([A]), [A]).added === 0,
  'cartelle: anche un elenco semplice; nessuna novità = 0 aggiunte',
);
ok(
  throws(() => mergeFoldersFile('{', [])) &&
    throws(() => mergeFoldersFile('{"plans":[]}', [])) &&
    throws(() => mergeFoldersFile('{"plans":[{"id":"x"}]}', [])) &&
    throws(() => mergeFoldersFile('null', [])),
  'cartelle: file non valido lancia un errore',
);

// ---------- protocolli ----------
const mine = { ...PROT[0], id: 'mio', name: 'Mio', desc: SAVED_DESC };
const fileProt = JSON.stringify({
  app: 'schede-allenamento',
  kind: 'protocols',
  v: 1,
  protocols: [
    { ...PROT[1], name: 'Rinominato' },
    { ...PROT[2], id: 'nuovo-x', name: 'Nuovo' },
  ],
});
const r2 = mergeProtocolsFile(fileProt, [PROT[0], PROT[1], mine]);
ok(r2.count === 2 && r2.merged.length === 4, 'protocolli: uno sostituito, uno aggiunto');
ok(
  r2.merged[1].name === 'Rinominato' && r2.merged[0] === PROT[0] && r2.merged[2] === mine,
  'protocolli: a parità di id vince il file, gli altri restano al loro posto',
);
ok(r2.merged[3].id === 'nuovo-x', 'protocolli: i nuovi vanno in fondo');
ok(mergeProtocolsFile(JSON.stringify([PROT[0]]), []).merged.length === 1, 'protocolli: anche un elenco semplice');
ok(
  throws(() => mergeProtocolsFile('{"protocols":[{"id":"a","name":"b"}]}', [])) &&
    throws(() => mergeProtocolsFile('{"protocols":[]}', [])) &&
    throws(() => mergeProtocolsFile('xx', [])),
  'protocolli: file non valido lancia un errore',
);
// i protocolli salvati in passato con il nome del paziente nella descrizione («Creato dal piano di …») si ripuliscono all'importazione
const withClient = { ...PROT[0], id: 'conNome', desc: 'Creato dal piano di Mario Rossi' };
const r3 = mergeProtocolsFile(JSON.stringify([withClient]), []);
ok(
  r3.merged[0].desc === SAVED_DESC && !JSON.stringify(r3.merged).includes('Mario Rossi'),
  'protocolli: la descrizione col nome del paziente viene ripulita',
);

process.exit(bad ? 1 : 0);
