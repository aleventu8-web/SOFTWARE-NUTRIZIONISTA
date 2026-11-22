// Documento-piano: creazione di un nuovo documento da un protocollo.
import { uid } from './engine.js';
// crea un documento-piano da un protocollo (copia profonda; mantiene gli id dei blocchi per poter confrontare con l'Excel)
export function docFromProtocol(p, { keepIds = false } = {}) {
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const d = {
    v: 1,
    id: uid('d'),
    title: 'Piano alimentare',
    /* il nome del protocollo (con le kcal) resta riservato al professionista */ protocolId: p.id,
    variant: p.variant || null,
    mode: 'excel',
    target: p.kcal ? { kcal: p.kcal } : null,
    patient: { name: '', date: '' },
    general: clone(p.general),
    plan: clone(p.plan),
    notes: { show: !!p.notesShow, blocks: clone(p.notes) },
  };
  return d;
}
