// Lettura dei file che il programma esporta e reimporta: una scheda, le cartelle dei pazienti (tutte le schede), i protocolli.
// Sono funzioni pure: ricevono il contenuto del file e restituiscono il risultato; se il file non è valido lanciano un errore
// (chi le chiama mostra «File non valido»). Cosa fare del risultato (salvare, aprire, avvisare) lo decide App.jsx.
import { DEFAULT_CLIENT_VIEW, DEFAULT_PARAMS, clone, scrubProtocols, uid } from '../engine.js';
import { todayIso } from '../store.js';

// tipo di file esportato: 'plans' (cartelle), 'protocols', oppure null (una scheda sola, o altro)
export const fileKind = (parsed) =>
  parsed && (parsed.kind === 'plans' || parsed.kind === 'protocols') ? parsed.kind : null;

// una scheda esportata con «Esporta scheda (.json)»: diventa una scheda nuova (nuovo id; dentro il programma unico, del paziente scelto).
// `cover` = testi di copertina di partenza, per le schede esportate che non li hanno.
export function planFromFile(p, patient, cover) {
  if (!p || !Array.isArray(p.sessions) || !p.params || !Array.isArray(p.profiles)) throw new Error('formato');
  p.id = uid('plan');
  p.client = patient ? { surname: patient.surname, name: patient.name } : p.client || { surname: '', name: '' };
  p.date = p.date || todayIso();
  p.params = { ...clone(DEFAULT_PARAMS), ...p.params };
  p.text = p.text || clone(cover);
  p.weekNotes = p.weekNotes || {};
  p.clientView = { ...DEFAULT_CLIENT_VIEW, ...(p.clientView || {}) };
  p.protocolName = p.protocolName || 'Importata';
  p.variant = p.variant || 'Base';
  delete p.protoEdit;
  return p;
}

// le cartelle dei pazienti: aggiunge le schede che non ci sono già (stesso id = già presente, non si tocca)
export function mergeFoldersFile(text, current) {
  const j = JSON.parse(text);
  const arr = Array.isArray(j) ? j : j.plans;
  if (
    !Array.isArray(arr) ||
    !arr.length ||
    !arr.every((p) => p && p.id && Array.isArray(p.sessions) && p.params && p.client)
  )
    throw new Error('formato');
  const have = new Set(current.map((x) => x.id));
  const merged = [
    ...current,
    ...arr
      .filter((p) => !have.has(p.id))
      .map((p) => ({
        ...p,
        params: { ...clone(DEFAULT_PARAMS), ...p.params },
        clientView: { ...DEFAULT_CLIENT_VIEW, ...(p.clientView || {}) },
      })),
  ];
  return { merged, added: merged.length - have.size };
}

// i protocolli: quelli del file sostituiscono i propri con lo stesso id, gli altri si aggiungono
export function mergeProtocolsFile(text, current) {
  const j = JSON.parse(text);
  const arr = Array.isArray(j) ? j : j.protocols;
  const okP = (x) =>
    x && x.id && x.name && Array.isArray(x.variants) && x.variants.length && x.params && Array.isArray(x.profiles);
  if (!Array.isArray(arr) || !arr.length || !arr.every(okP)) throw new Error('formato');
  const inc = scrubProtocols(arr);
  return {
    merged: [
      ...current.map((x) => inc.find((y) => y.id === x.id) || x),
      ...inc.filter((y) => !current.some((x) => x.id === y.id)),
    ],
    count: inc.length,
  };
}
