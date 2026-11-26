// Stato dell'app: documento-piano + database alimenti, con undo/redo.
import { uid, findBlock, containerList, cloneWithNewIds, isDescendant } from './engine.js';
import { isEmptyFoods, isEmptyOption } from './readyalts.js';

export const emptyRow = () => ({ id: uid('r'), foodId: null, qty: null, unit: 'g' });
export function newBlock(kind) {
  switch (kind) {
    case 'meal':
      return {
        id: uid('b'),
        type: 'meal',
        title: 'Nuovo pasto',
        children: [{ id: uid('b'), type: 'foods', title: null, rows: [emptyRow()] }],
      };
    case 'alts':
      return {
        id: uid('b'),
        type: 'alts',
        title: 'Alternative',
        count: 'first',
        intro: 'Scegli tra le seguenti opzioni',
        options: [
          {
            id: uid('o'),
            title: 'Opzione A',
            children: [{ id: uid('b'), type: 'foods', title: null, rows: [emptyRow()] }],
          },
          {
            id: uid('o'),
            title: 'Opzione B',
            children: [{ id: uid('b'), type: 'foods', title: null, rows: [emptyRow()] }],
          },
        ],
      };
    case 'foods':
      return { id: uid('b'), type: 'foods', title: null, rows: [emptyRow()] };
    case 'exchange': {
      const a = emptyRow(),
        b = emptyRow();
      return {
        id: uid('b'),
        type: 'exchange',
        title: 'Scegli una delle seguenti opzioni',
        rule: 'kcal',
        count: 'avg',
        refId: a.id,
        rows: [a, b],
      };
    }
    case 'h2':
      return { id: uid('b'), type: 'text', kind: 'h2', text: 'Nuova sezione' };
    case 'h3':
      return { id: uid('b'), type: 'text', kind: 'h3', text: 'Titolo' };
    case 'p':
      return { id: uid('b'), type: 'text', kind: 'p', text: '' };
    case 'ul':
      return { id: uid('b'), type: 'text', kind: 'ul', items: [''] };
    case 'pagebreak':
      return { id: uid('b'), type: 'pagebreak' };
    case 'note':
      return { id: uid('b'), type: 'text', kind: 'note', text: '' };
    case 'table':
      return {
        id: uid('b'),
        type: 'table',
        header: true,
        rows: [
          ['', ''],
          ['', ''],
        ],
      };
    default:
      return { id: uid('b'), type: 'text', kind: 'p', text: '' };
  }
}
const newOption = (n) => ({
  id: uid('o'),
  title: `Opzione ${String.fromCharCode(65 + n)}`,
  children: [{ id: uid('b'), type: 'foods', title: null, rows: [emptyRow()] }],
});

export function blankDoc() {
  return {
    v: 1,
    id: uid('d'),
    title: 'Piano alimentare',
    protocolId: null,
    variant: null,
    mode: 'excel',
    target: null,
    patient: { name: '', date: '' },
    general: [
      { id: uid('b'), type: 'text', kind: 'h3', text: 'Linee guida generali' },
      { id: uid('b'), type: 'text', kind: 'p', text: '' },
    ],
    plan: [newBlock('meal')],
    notes: { show: false, blocks: [{ id: uid('b'), type: 'text', kind: 'p', text: '' }] },
  };
}

// ---- mutazioni sul documento (ricevono una copia profonda: si possono modificare liberamente) ----
export const ops = {
  setField: (path, value) => (d) => {
    let o = d;
    for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
    o[path[path.length - 1]] = value;
  },
  patchBlock: (id, patch) => (d) => {
    const f = findBlock(d, id);
    if (f) Object.assign(f.block, patch);
  },
  patchRow: (blockId, rowId, patch) => (d) => {
    const f = findBlock(d, blockId);
    const r = f && f.block.rows && f.block.rows.find((x) => x.id === rowId);
    if (r) {
      Object.assign(r, patch);
      for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k];
    }
  },
  addRow: (blockId, index, row) => (d) => {
    const f = findBlock(d, blockId);
    if (f && f.block.rows) f.block.rows.splice(index == null ? f.block.rows.length : index, 0, row || emptyRow());
  },
  removeRow: (blockId, rowId) => (d) => {
    const f = findBlock(d, blockId);
    if (!f) return;
    const b = f.block;
    b.rows = b.rows.filter((r) => r.id !== rowId);
    if (b.type === 'exchange') {
      if (b.refId === rowId) b.refId = b.rows[0] && b.rows[0].id;
      if (b.pinId === rowId) delete b.pinId;
    }
    if (!b.rows.length && b.type !== 'table') b.rows.push(emptyRow());
    if (b.type === 'exchange' && !b.refId) b.refId = b.rows[0].id;
  },
  moveRow: (blockId, from, to) => (d) => {
    const f = findBlock(d, blockId);
    if (!f) return;
    const rows = f.block.rows;
    if (to < 0 || to >= rows.length || from === to) return;
    const [r] = rows.splice(from, 1);
    rows.splice(to, 0, r);
  },
  duplicateRow: (blockId, rowId) => (d) => {
    const f = findBlock(d, blockId);
    if (!f) return;
    const i = f.block.rows.findIndex((r) => r.id === rowId);
    if (i >= 0) {
      const c = { ...f.block.rows[i], id: uid('r') };
      delete c.auto;
      f.block.rows.splice(i + 1, 0, c);
    }
  },
  insertBlock: (containerId, index, block) => (d) => {
    const l = containerList(d, containerId);
    if (l) l.splice(index == null ? l.length : index, 0, block);
  },
  removeBlock: (id) => (d) => {
    const f = findBlock(d, id);
    if (f) f.list.splice(f.index, 1);
  },
  duplicateBlock: (id) => (d) => {
    const f = findBlock(d, id);
    if (f) f.list.splice(f.index + 1, 0, cloneWithNewIds(f.block));
  },
  moveBlock: (id, toContainer, toIndex) => (d) => {
    const f = findBlock(d, id);
    const dest = containerList(d, toContainer);
    if (!f || !dest) return;
    if (
      !f.isOption &&
      toContainer !== 'general' &&
      toContainer !== 'plan' &&
      toContainer !== 'notes' &&
      (toContainer === id || isDescendant(f.block, toContainer))
    )
      return;
    const same = f.list === dest;
    f.list.splice(f.index, 1);
    let idx = toIndex == null ? dest.length : toIndex;
    if (same && f.index < idx) idx -= 1;
    dest.splice(Math.max(0, Math.min(idx, dest.length)), 0, f.block);
  },
  shiftBlock: (id, delta) => (d) => {
    const f = findBlock(d, id);
    if (!f) return;
    const to = f.index + delta;
    if (to < 0 || to >= f.list.length) return;
    const [b] = f.list.splice(f.index, 1);
    f.list.splice(to, 0, b);
  },
  addOption: (altsId) => (d) => {
    const f = findBlock(d, altsId);
    if (f) f.block.options.push(newOption(f.block.options.length));
  },
  // inserisce in un blocco di alternative una opzione già pronta (con id nuovi): prende il posto della prima opzione ancora vuota, altrimenti va in fondo
  addReadyOption: (altsId, option) => (d) => {
    const f = findBlock(d, altsId);
    if (!f || !f.block.options) return;
    const i = f.block.options.findIndex(isEmptyOption);
    if (i < 0) return void f.block.options.push(option);
    if (f.block.pinId === f.block.options[i].id) f.block.pinId = option.id;
    f.block.options[i] = option;
  },
  // inserisce in un pasto o in una alternativa i blocchi di una voce pronta (id nuovi): se il contenitore ha solo un elenco vuoto, lo sostituiscono
  insertReadyBlocks: (containerId, index, blocks) => (d) => {
    const l = containerList(d, containerId);
    if (!l) return;
    if (l.length === 1 && isEmptyFoods(l[0])) return void l.splice(0, 1, ...blocks);
    l.splice(index == null ? l.length : index, 0, ...blocks);
  },
  removeOption: (altsId, optId) => (d) => {
    const f = findBlock(d, altsId);
    if (!f || f.block.options.length <= 1) return;
    f.block.options = f.block.options.filter((o) => o.id !== optId);
    if (f.block.pinId === optId) delete f.block.pinId;
  },
  duplicateOption: (altsId, optId) => (d) => {
    const f = findBlock(d, altsId);
    if (!f) return;
    const i = f.block.options.findIndex((o) => o.id === optId);
    if (i >= 0) {
      const c = cloneWithNewIds(f.block.options[i]);
      c.title = (c.title || '') + ' (copia)';
      f.block.options.splice(i + 1, 0, c);
    }
  },
  shiftOption: (altsId, optId, delta) => (d) => {
    const f = findBlock(d, altsId);
    if (!f) return;
    const o = f.block.options;
    const i = o.findIndex((x) => x.id === optId);
    const to = i + delta;
    if (i < 0 || to < 0 || to >= o.length) return;
    const [x] = o.splice(i, 1);
    o.splice(to, 0, x);
  },
  patchOption: (optId, patch) => (d) => {
    const f = findBlock(d, optId);
    if (f) Object.assign(f.block, patch);
  },
};

const LIMIT = 150;
export function reducer(state, a) {
  switch (a.type) {
    case 'edit': {
      const doc = JSON.parse(JSON.stringify(state.doc));
      a.fn(doc);
      const now = Date.now();
      const coalesce = a.key && state.lastKey === a.key && now - state.lastAt < 1200;
      return {
        ...state,
        doc,
        past: coalesce ? state.past : [...state.past, state.doc].slice(-LIMIT),
        future: [],
        lastKey: a.key || null,
        lastAt: now,
      };
    }
    case 'setDoc':
      return { ...state, doc: a.doc, past: [], future: [], lastKey: null };
    case 'undo': {
      if (!state.past.length) return state;
      const prev = state.past[state.past.length - 1];
      return {
        ...state,
        doc: prev,
        past: state.past.slice(0, -1),
        future: [state.doc, ...state.future],
        lastKey: null,
      };
    }
    case 'redo': {
      if (!state.future.length) return state;
      const nx = state.future[0];
      return { ...state, doc: nx, past: [...state.past, state.doc], future: state.future.slice(1), lastKey: null };
    }
    case 'foods':
      return { ...state, foods: a.foods };
    default:
      return state;
  }
}
