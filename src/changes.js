// Modifiche rispetto al piano ripreso. Quando si riprende un piano (o si parte da quello dell'ultimo controllo) si ricorda ciò che il paziente
// vedeva (nome, quantità e nota di ogni alimento, testo dei paragrafi): ciò che poi cambia o si aggiunge si colora in rosso, nel piano e nel PDF.
// Si confronta ciò che si legge nel documento (non i dati interni): una quantità che cambia perché cambia la riga di riferimento di uno scambio conta.
import { displayName, qtyText, calcDoc } from './engine.js';

export const RED = '#c0262d';

// nome, quantità (con i grammi) e nota di una riga, come li vede il paziente; null se la riga è vuota
export function rowShown(doc, calc, row) {
  const r = calc.byRow[row.id];
  const food = r && r.food;
  const name = String(food ? displayName(food, doc.variant).name : row.label || '').trim();
  if (!name) return null;
  return [name, r && food ? qtyText(food, r, true) : '', String(row.note || '').trim()];
}
export const textShown = (b) =>
  b.kind === 'ul'
    ? (b.items || [])
        .map((x) => String(x).trim())
        .filter(Boolean)
        .join('\n')
    : String(b.text || '').trim();

// scorre tutti i blocchi del documento (parte generale, piano, note finali)
function eachBlock(doc, f) {
  const visit = (b) => {
    f(b);
    (b.children || []).forEach(visit);
    (b.options || []).forEach((o) => (o.children || []).forEach(visit));
  };
  [...(doc.general || []), ...(doc.plan || []), ...((doc.notes && doc.notes.blocks) || [])].forEach(visit);
}

// tutto ciò che il paziente legge nel documento: { rows: {idRiga: [nome, quantità, nota]}, texts: {idBlocco: testo} }
export function shownMap(doc, calc) {
  const rows = {};
  const texts = {};
  eachBlock(doc, (b) => {
    if (b.type === 'text') {
      const t = textShown(b);
      if (t) texts[b.id] = t;
    } else if (b.rows && b.type !== 'table')
      for (const r of b.rows) {
        const s = rowShown(doc, calc, r);
        if (s) rows[r.id] = s;
      }
  });
  return { rows, texts };
}

// id del documento di partenza → id del nuovo (stessa struttura: se il nuovo è una copia gli id sono diversi, ma l'ordine è lo stesso)
function pairIds(a, b, out) {
  (a || []).forEach((x, i) => {
    const y = (b || [])[i];
    if (!y) return;
    out.set(x.id, y.id);
    (x.rows || []).forEach((r, k) => y.rows && y.rows[k] && out.set(r.id, y.rows[k].id));
    pairIds(x.children, y.children, out);
    (x.options || []).forEach((o, k) => y.options && y.options[k] && pairIds(o.children, y.options[k].children, out));
  });
}

// ciò che il paziente vedeva nel documento di partenza, con gli id del documento nuovo. `at` è la data di quel piano.
export function baseFor(db, oldDoc, newDoc, at) {
  const ids = new Map();
  pairIds(oldDoc.general, newDoc.general, ids);
  pairIds(oldDoc.plan, newDoc.plan, ids);
  pairIds(oldDoc.notes && oldDoc.notes.blocks, newDoc.notes && newDoc.notes.blocks, ids);
  const was = shownMap(oldDoc, calcDoc(db, oldDoc));
  const rows = {};
  const texts = {};
  for (const [id, s] of Object.entries(was.rows)) if (ids.has(id)) rows[ids.get(id)] = s;
  for (const [id, s] of Object.entries(was.texts)) if (ids.has(id)) texts[ids.get(id)] = s;
  return { at: at || '', rows, texts };
}

// rosso messo o tolto a mano dal menu della riga: `row.red` true = sempre in rosso, false = mai in rosso, assente = automatico
function redMarks(doc) {
  const out = new Map();
  eachBlock(doc, (b) => {
    if (b.rows && b.type !== 'table')
      for (const r of b.rows) if (r.red === true || r.red === false) out.set(r.id, r.red);
  });
  return out;
}

// cosa è cambiato adesso rispetto alla base: righe e testi nuovi o diversi, e cosa è stato tolto, più le righe segnate a mano.
// null se il rosso è spento, o se non c'è una base e nessuna riga è segnata a mano.
export function changesOf(doc, calc) {
  if (doc.showChanges === false) return null;
  const base = doc.base;
  const marks = redMarks(doc);
  if (!base && ![...marks.values()].some(Boolean)) return null;
  const cur = shownMap(doc, calc);
  const rows = new Map();
  const texts = new Map();
  if (base) {
    for (const [id, s] of Object.entries(cur.rows)) {
      const b = base.rows[id];
      if (!b) rows.set(id, { kind: 'new' });
      else if (b[0] !== s[0] || b[1] !== s[1] || b[2] !== s[2]) rows.set(id, { kind: 'changed', was: b });
    }
    for (const [id, t] of Object.entries(cur.texts)) {
      const b = base.texts[id];
      if (b == null) texts.set(id, { kind: 'new' });
      else if (b !== t) texts.set(id, { kind: 'changed' });
    }
  }
  for (const [id, v] of marks) {
    if (!cur.rows[id]) continue;
    if (v === false) rows.delete(id);
    else if (!rows.has(id)) rows.set(id, { kind: 'manual' });
  }
  const removed = base
    ? Object.keys(base.rows)
        .filter((id) => !cur.rows[id])
        .map((id) => base.rows[id])
    : [];
  const n = (k) => [...rows.values()].filter((x) => x.kind === k).length;
  return {
    at: (base && base.at) || '',
    rows,
    texts,
    removed,
    nNew: n('new'),
    nChanged: n('changed'),
    nManual: n('manual'),
    nTexts: texts.size,
    count: rows.size + texts.size + removed.length,
  };
}
// toglie i segni di rosso messi a mano (per un piano nuovo che parte da un altro: il rosso vecchio non si porta dietro). Muta il documento.
export function clearRedMarks(doc) {
  eachBlock(doc, (b) => {
    if (b.rows) for (const r of b.rows) delete r.red;
  });
  return doc;
}
// «era: Pane 50 g» per il suggerimento sulla riga cambiata
export const wasText = (c) =>
  c && c.was ? [c.was[0], c.was[1]].filter(Boolean).join(' · ') + (c.was[2] ? ` (${c.was[2]})` : '') : '';
