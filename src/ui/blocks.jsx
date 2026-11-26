// Blocchi del piano nella vista professionista (pasti, alternative, gruppi di scambio, elenchi di alimenti, testi, tabelle, interruzioni di pagina), con menu «+» e trascinamento per riordinarli.
import { React, useState, useContext, useEffect, Fragment, createContext } from '../react-shim.js';
import { Ctx, Ic, Menu, AutoTextarea } from './common.jsx';
import { RowsTable } from './rows.jsx';
import { GridTable } from './gridtable.jsx';
import { ops, newBlock } from '../store.js';
import { fmtNum, equalizeAlts, findBlock } from '../engine.js';
import { rowShown } from '../changes.js';
import { guessCat, optionFromReady, menuOrder, catLabel } from '../readyalts.js';

const blockOf = (d, id) => findBlock(d, id).block; // il blocco con quell'id dentro il documento
let dragId = null;
const DropCtx = createContext(null); // dove si trova il blocco: {containerId, index}

function Chips({ t, dim }) {
  const { view } = useContext(Ctx);
  if (view !== 'pro' || !t) return null;
  return (
    <span className={'chips' + (dim ? ' dim' : '')} title="kcal · proteine · grassi · carboidrati">
      <b className="num">{fmtNum(t.kcal, 0)}</b>
      <small>kcal</small>
      <span className="num m">P {fmtNum(t.pro, 1)}</span>
      <span className="num m">G {fmtNum(t.fat, 1)}</span>
      <span className="num m">C {fmtNum(t.cho, 1)}</span>
    </span>
  );
}

const ADD_ITEMS = (insert, openLib, scope, openReady) =>
  [
    scope !== 'general' && scope !== 'notes' && { head: 'Alimenti' },
    scope !== 'general' &&
      scope !== 'notes' && {
        icon: 'plus',
        label: 'Pasto (colazione, pranzo, spuntino…)',
        onClick: () => insert('meal'),
      },
    scope !== 'general' &&
      scope !== 'notes' && { icon: 'plus', label: 'Alternative (Colazione A / B / C…)', onClick: () => insert('alts') },
    scope !== 'general' &&
      scope !== 'notes' && { icon: 'plus', label: 'Elenco di alimenti', onClick: () => insert('foods') },
    scope !== 'general' &&
      scope !== 'notes' && {
        icon: 'plus',
        label: 'Gruppo di scambio (una a scelta)',
        onClick: () => insert('exchange'),
      },
    (scope === 'plan' || scope === 'meal' || scope === 'option') && {
      icon: 'lib',
      label: scope === 'plan' ? 'Alternativa pronta (colazione, spuntino…)' : 'Alternativa pronta…',
      onClick: openReady,
    },
    scope !== 'general' && scope !== 'notes' && { sep: true },
    { head: 'Testo' },
    { icon: 'plus', label: 'Titolo di sezione', onClick: () => insert('h2') },
    { icon: 'plus', label: 'Sottotitolo', onClick: () => insert('h3') },
    { icon: 'plus', label: 'Paragrafo di testo libero', onClick: () => insert('p') },
    { icon: 'plus', label: 'Elenco puntato', onClick: () => insert('ul') },
    { icon: 'plus', label: 'Nota / avvertenza', onClick: () => insert('note') },
    { icon: 'plus', label: 'Tabella', onClick: () => insert('table') },
    { sep: true },
    { head: 'Impaginazione' },
    { icon: 'plus', label: 'Interruzione di pagina (nuova pagina nel PDF)', onClick: () => insert('pagebreak') },
    { sep: true },
    { icon: 'lib', label: 'Da un altro protocollo…', onClick: openLib },
  ].filter(Boolean);

export function AddMenu({ containerId, index, scope, label, cls = '' }) {
  const { dispatch, openLib, openAltPick } = useContext(Ctx);
  const insert = (kind) => dispatch({ type: 'edit', fn: ops.insertBlock(containerId, index, newBlock(kind)) });
  return (
    <Menu
      cls={cls}
      align="left"
      title="Aggiungi blocco"
      trigger={
        label ? (
          <span className="add-label">
            <Ic n="plus" s={15} /> {label}
          </span>
        ) : (
          <Ic n="plus" s={14} />
        )
      }
      items={ADD_ITEMS(insert, () => openLib({ containerId, index }), scope, () => openAltPick({ containerId, index, scope }))}
    />
  );
}

function Slot({ containerId, index, scope }) {
  const { dispatch } = useContext(Ctx);
  const [over, setOver] = useState(false);
  return (
    <div
      className={'slot' + (over ? ' over' : '')}
      onDragOver={(e) => {
        if (dragId) {
          e.preventDefault();
          e.stopPropagation();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (dragId) {
          e.preventDefault();
          e.stopPropagation();
          dispatch({ type: 'edit', fn: ops.moveBlock(dragId, containerId, index) });
          dragId = null;
          setOver(false);
          document.body.classList.remove('dragging');
        }
      }}
    >
      <i className="slot-line" />
      <AddMenu containerId={containerId} index={index} scope={scope} cls="slot-add" />
    </div>
  );
}

export function BlockList({ containerId, blocks, scope, emptyHint }) {
  return (
    <div className="blist" data-container={containerId}>
      {blocks.map((b, i) => (
        <Fragment key={b.id}>
          <Slot containerId={containerId} index={i} scope={scope} />
          <DropCtx.Provider value={{ containerId, index: i }}>
            <Block b={b} list={blocks} index={i} containerId={containerId} scope={scope} />
          </DropCtx.Provider>
        </Fragment>
      ))}
      <Slot containerId={containerId} index={blocks.length} scope={scope} />
      {!blocks.length && <div className="empty-hint">{emptyHint || 'Nessun blocco. Usa + per aggiungerne uno.'}</div>}
    </div>
  );
}

const KINDS = { h2: 'Titolo di sezione', h3: 'Sottotitolo', p: 'Paragrafo', ul: 'Elenco', note: 'Nota' };
const TYPE_LABEL = {
  pagebreak: 'Impaginazione',
  meal: 'Pasto',
  alts: 'Alternative',
  foods: 'Alimenti',
  exchange: 'Scambio',
  text: 'Testo',
  table: 'Tabella',
};

function Shell({ b, list, index, children, title, titleKey = 'title', kindSel, chips, extraMenu, tag, cls = '' }) {
  const { dispatch, fold, textBy } = useContext(Ctx);
  const tf = (textBy && textBy.get(b.id)) || [];
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (fold && fold.n) setCollapsed(fold.v);
  }, [fold && fold.n]); // "Comprimi / Espandi tutto"
  const dc = useContext(DropCtx);
  const [dz, setDz] = useState(null); // dove cadrebbe un blocco trascinato: 'before' | 'after'
  const canDrop = () => !!dragId && dragId !== b.id && !!dc;
  return (
    <section
      className={`block b-${b.type}${b.kind ? ' k-' + b.kind : ''} ${cls}${b.hidden ? ' is-hidden' : ''}${collapsed ? ' collapsed' : ''}${dz ? ' drop-' + dz : ''}`}
      id={'blk-' + b.id}
      data-block={b.id}
      onDragOver={(e) => {
        if (!canDrop()) return;
        e.preventDefault();
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        const z = e.clientY < r.top + r.height / 2 ? 'before' : 'after';
        if (z !== dz) setDz(z);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDz(null);
      }}
      onDrop={(e) => {
        if (!canDrop()) return;
        e.preventDefault();
        e.stopPropagation();
        const z = dz;
        setDz(null);
        dispatch({ type: 'edit', fn: ops.moveBlock(dragId, dc.containerId, z === 'after' ? dc.index + 1 : dc.index) });
        dragId = null;
        document.body.classList.remove('dragging');
      }}
    >
      <header className="block-head">
        <span
          className="grip"
          draggable
          title="Trascina per spostare il blocco"
          onDragStart={(e) => {
            dragId = b.id;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', 'blk');
            document.body.classList.add('dragging');
            const el = e.currentTarget.closest('.block');
            if (el) e.dataTransfer.setDragImage(el, 12, 12);
          }}
          onDragEnd={() => {
            dragId = null;
            document.body.classList.remove('dragging');
          }}
        >
          <Ic n="grip" s={15} />
        </span>
        {(b.type === 'meal' || b.type === 'alts' || b.type === 'foods' || b.type === 'exchange') && (
          <button
            className="icon-btn tiny fold"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Espandi' : 'Comprimi'}
            aria-expanded={!collapsed}
          >
            <Ic n={collapsed ? 'chev' : 'down'} s={14} />
          </button>
        )}
        {b.type !== 'alts' && <span className="tag">{tag || TYPE_LABEL[b.type]}</span>}
        {title}
        {kindSel}
        <span className="grow" />
        {chips}
        {b.hidden && (
          <span className="chip-mini" title="Visibile solo al professionista">
            <Ic n="eyeoff" s={12} /> solo prof.
          </span>
        )}
        <Menu
          title="Opzioni blocco"
          trigger={<Ic n="dots" />}
          items={[
            { icon: 'up', label: 'Sposta su', disabled: index === 0, onClick: () => edit(ops.shiftBlock(b.id, -1)) },
            {
              icon: 'down',
              label: 'Sposta giù',
              disabled: index === list.length - 1,
              onClick: () => edit(ops.shiftBlock(b.id, 1)),
            },
            { icon: 'copy', label: 'Duplica blocco', onClick: () => edit(ops.duplicateBlock(b.id)) },
            {
              icon: b.hidden ? 'eye' : 'eyeoff',
              label: b.hidden ? 'Mostra al paziente' : 'Solo professionista (nascondi al paziente)',
              onClick: () => edit(ops.patchBlock(b.id, { hidden: !b.hidden })),
            },
            ...(extraMenu || []),
            { sep: true },
            { icon: 'trash', label: 'Elimina blocco', danger: true, onClick: () => edit(ops.removeBlock(b.id)) },
          ]}
        />
      </header>
      {!collapsed && <div className="block-body">{children}</div>}
      {!collapsed && tf.length > 0 && (
        <ul className="txt-flags" data-txt-flags>
          {tf.slice(0, 8).map((f, i) => (
            <li key={i} className={f.level} data-txt-flag={f.level}>
              <Ic n="warn" s={13} />
              <span>
                <b>«{f.word}»</b> — {f.why}. <i>{f.sentence.length > 90 ? f.sentence.slice(0, 90) + '…' : f.sentence}</i>
              </span>
            </li>
          ))}
          {tf.length > 8 && <li className="more">… e altri {tf.length - 8}</li>}
        </ul>
      )}
    </section>
  );
}

function TitleInput({ b, placeholder = 'Titolo', field = 'title', cls = '' }) {
  const { dispatch } = useContext(Ctx);
  return (
    <input
      className={'title-in ' + cls}
      value={b[field] || ''}
      title={b[field] || ''}
      placeholder={placeholder}
      aria-label="Titolo del blocco"
      onChange={(e) =>
        dispatch({ type: 'edit', fn: ops.patchBlock(b.id, { [field]: e.target.value }), key: 'title:' + b.id })
      }
    />
  );
}

function TextBlock({ b, list, index }) {
  const { dispatch } = useContext(Ctx);
  const set = (p, key) => dispatch({ type: 'edit', fn: ops.patchBlock(b.id, p), key: key || 'txt:' + b.id });
  const sel = (
    <select
      className="kind-sel"
      aria-label="Tipo di testo"
      value={b.kind}
      onChange={(e) => {
        const k = e.target.value;
        const p = { kind: k };
        if (k === 'ul' && b.kind !== 'ul') {
          p.items = (b.text || '').split('\n').filter((x) => x.trim() !== '');
          if (!p.items.length) p.items = [''];
          p.text = undefined;
        }
        if (k !== 'ul' && b.kind === 'ul') {
          p.text = (b.items || []).join('\n');
          p.items = undefined;
        }
        set(p, null);
      }}
    >
      {Object.entries(KINDS).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
  return (
    <Shell b={b} list={list} index={index} tag="Testo" kindSel={sel}>
      {b.kind === 'ul' ? (
        <AutoTextarea
          className="t-ul"
          value={(b.items || []).join('\n')}
          placeholder="Una voce per riga"
          onChange={(v) => set({ items: v.split('\n') })}
        />
      ) : (
        <AutoTextarea
          className={'t-' + b.kind}
          value={b.text}
          placeholder={
            b.kind === 'h2' || b.kind === 'h3'
              ? 'Titolo…'
              : 'Scrivi qui il testo (indicazioni pratiche, regole di cottura, avvisi…)'
          }
          onChange={(v) => set({ text: v })}
        />
      )}
    </Shell>
  );
}

function TableBlock({ b, list, index }) {
  const { dispatch } = useContext(Ctx);
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  // la tabella lavora su righe intere: scrivere una cella, incollare o eliminare righe e colonne sostituiscono le righe del blocco
  const apply = (rows, key) =>
    edit((d) => {
      blockOf(d, b.id).rows = rows;
    }, key);
  return (
    <Shell
      b={b}
      list={list}
      index={index}
      tag="Tabella"
      extraMenu={[
        {
          icon: 'check',
          label: 'Prima riga come intestazione',
          checked: !!b.header,
          onClick: () => edit(ops.patchBlock(b.id, { header: !b.header })),
        },
      ]}
    >
      <GridTable id={b.id} rows={b.rows} header={!!b.header} apply={apply} />
    </Shell>
  );
}
function FoodsBlock({ b, list, index }) {
  const { calc, dispatch } = useContext(Ctx);
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  const t = calc.byBlock[b.id] && calc.byBlock[b.id].tot;
  return (
    <Shell
      b={b}
      list={list}
      index={index}
      cls={b.title ? '' : 'untitled'}
      title={<TitleInput b={b} placeholder="Titolo (facoltativo)" />}
      chips={<Chips t={t} />}
    >
      {(b.title || b.note) && (
        <div className="note-in">
          <AutoTextarea
            className="t-note"
            value={b.note || ''}
            placeholder="Nota in corsivo sotto il titolo (facoltativa)"
            onChange={(v) => edit(ops.patchBlock(b.id, { note: v }), 'note:' + b.id)}
          />
        </div>
      )}
      <RowsTable block={b} />
    </Shell>
  );
}

const RULES = [
  ['kcal', 'Stesse calorie (isocalorico)', 'Isocalorico'],
  ['pro', 'Stesse proteine (isoproteico)', 'Isoproteico'],
  ['free', 'Quantità libere, nessun calcolo', 'Libero'],
];
const COUNTS = {
  avg: 'Media delle opzioni',
  ref: 'Solo la riga di riferimento',
  pin: 'Opzione scelta',
  none: 'Non contare nel totale',
};

function ExchangeBlock({ b, list, index }) {
  const { calc, dispatch, view } = useContext(Ctx);
  const info = calc.byBlock[b.id];
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  const setRule = (rule) =>
    edit((d) => {
      const x = blockOf(d, b.id);
      x.rule = rule;
      const ref = x.refId || (x.rows[0] && x.rows[0].id);
      x.refId = ref;
      x.rows.forEach((r) => {
        if (rule === 'free') r.auto = false;
        else if (r.id !== ref && r.foodId) {
          r.auto = true;
          delete r.qty;
        }
      });
    });
  return (
    <Shell
      b={b}
      list={list}
      index={index}
      title={<TitleInput b={b} placeholder="Titolo del gruppo (es. Carboidrati)" />}
      chips={<Chips t={info && info.avg} dim />}
    >
      {b.hint && b.hint !== b.title && <div className="hint-line">{b.hint}</div>}
      <div className="ex-ctl">
        {b.rows.filter((r) => !r.hidden).length > 1 && (
          <div className="ex-rule" role="group" aria-label="Tipo di scambio">
            <span className="ex-rule-l">Scambia per</span>
            <div className="seg small">
              {RULES.map(([k, v, short]) => (
                <button key={k} className={(b.rule || 'free') === k ? 'on' : ''} title={v} onClick={() => setRule(k)}>
                  {short}
                </button>
              ))}
            </div>
          </div>
        )}
        <label>
          Nel totale conta{' '}
          <select value={b.count || 'avg'} onChange={(e) => edit(ops.patchBlock(b.id, { count: e.target.value }))}>
            {Object.entries(COUNTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {b.count === 'pin' && (
          <label>
            scelta{' '}
            <select value={b.pinId || ''} onChange={(e) => edit(ops.patchBlock(b.id, { pinId: e.target.value }))}>
              <option value="">—</option>
              {b.rows.map((r, i) => (
                <option key={r.id} value={r.id}>
                  {i + 1}.{' '}
                  {(calc.byRow[r.id] && calc.byRow[r.id].food
                    ? calc.byRow[r.id].food.name
                    : r.label || 'riga ' + (i + 1)
                  ).slice(0, 38)}
                </option>
              ))}
            </select>
          </label>
        )}
        {b.repaired && view === 'pro' && (
          <span
            className="chip-warn"
            title="Nell'Excel le quantità di questo gruppo erano rotte (#REF!/#N/A): qui sono ricalcolate dallo scambio isocalorico."
          >
            <Ic n="warn" s={13} /> ricalcolato
          </span>
        )}
      </div>
      <RowsTable block={b} exchange />
      {b.note ? (
        <div className="note-in">
        <AutoTextarea
          className="t-note"
          value={b.note || ''}
          placeholder="Nota sotto il gruppo (facoltativa), es. indicazioni per i legumi"
          onChange={(v) => edit(ops.patchBlock(b.id, { note: v }), 'note:' + b.id)}
        />
      </div>
      ) : null}
    </Shell>
  );
}

function PageBreakBlock({ b, list, index }) {
  return (
    <Shell
      b={b}
      list={list}
      index={index}
      cls="pagebreak"
      title={
        <span className="pb-label">
          <Ic n="lib" s={14} /> Interruzione di pagina <small>— da qui il PDF riparte su una nuova pagina</small>
        </span>
      }
    />
  );
}

function MealBlock({ b, list, index }) {
  const { calc, dispatch } = useContext(Ctx);
  const info = calc.byBlock[b.id];
  const excl = b.inTotal === false;
  return (
    <Shell
      b={b}
      list={list}
      index={index}
      cls={excl ? 'excluded' : ''}
      title={<TitleInput b={b} placeholder="Nome del pasto" cls="meal-title" />}
      chips={<Chips t={info && info.tot} />}
      extraMenu={[
        {
          icon: 'check',
          label: 'Conta nel totale giornaliero',
          checked: !excl,
          onClick: () => dispatch({ type: 'edit', fn: ops.patchBlock(b.id, { inTotal: excl ? undefined : false }) }),
        },
      ]}
    >
      {excl && <div className="hint-line">Non conteggiato nel totale giornaliero</div>}
      <BlockList
        containerId={b.id}
        blocks={b.children}
        scope="meal"
        emptyHint="Pasto vuoto: aggiungi alimenti, un gruppo di scambio o del testo."
      />
    </Shell>
  );
}

const ALT_COUNT = {
  first: 'La prima opzione',
  avg: 'La media delle opzioni',
  pin: "L'opzione scelta",
  max: "L'opzione più calorica",
  none: 'Nessuna (non contare)',
};
// elenco degli alimenti di una opzione, com'è adesso («Yogurt greco 150 g · Frutta 1 porzione…»), per l'anteprima nella libreria
function optionDesc(doc, calc, o) {
  const out = [];
  (function walk(blocks) {
    for (const x of blocks || []) {
      if (x.hidden) continue;
      for (const r of x.rows && x.type !== 'table' ? x.rows : []) {
        const s = rowShown(doc, calc, r);
        if (s) out.push([s[0], s[1]].filter(Boolean).join(' '));
      }
      walk(x.children);
    }
  })(o.children);
  const t = out.join(' · ');
  return t.length > 160 ? t.slice(0, 157) + '…' : t;
}

function AltsBlock({ b, list, index }) {
  const { calc, dispatch, view, db, doc, readyAlts, openAltSave, openAltManage } = useContext(Ctx);
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  const info = calc.byBlock[b.id];
  const cat = guessCat(b.title);
  // alternative pronte da inserire con un clic: prima quelle del pasto di questo blocco, poi le altre
  const { mine, rest } = menuOrder(readyAlts || [], cat);
  const readyItem = (x) => ({
    icon: 'plus',
    label: x.name,
    hint: x.nut ? Math.round(x.nut.kcal) + ' kcal' : undefined,
    onClick: () => edit(ops.addReadyOption(b.id, optionFromReady(x))),
  });
  const readyItems = [
    mine.length > 0 && { head: catLabel(cat) },
    ...mine.map(readyItem),
    rest.length > 0 && { head: mine.length ? 'Altre alternative pronte' : 'Alternative pronte' },
    ...rest.map(readyItem),
    !(readyAlts || []).length && { head: 'Nessuna alternativa pronta' },
    { sep: true },
    { icon: 'lib', label: 'Gestisci le alternative pronte…', onClick: openAltManage },
  ];
  return (
    <Shell
      b={b}
      list={list}
      index={index}
      title={<TitleInput b={b} placeholder="Nome (es. Colazione)" cls="meal-title" />}
      chips={<Chips t={info && info.tot} />}
    >
      {view === 'pro' &&
        b.options.length > 1 &&
        (() => {
          const v = b.options.map((o) => calc.byOption[o.id] && calc.byOption[o.id].tot).filter(Boolean);
          if (v.length < 2) return null;
          const rg = (k) => {
            const x = v.map((n) => n[k]);
            return [Math.min(...x), Math.max(...x)];
          };
          const [k0, k1] = rg('kcal'),
            [p0, p1] = rg('pro');
          return (
            <div className="ex-spread" data-spread>
              Tra le opzioni: {Math.round(k0)}–{Math.round(k1)} kcal · proteine {p0.toFixed(1).replace('.', ',')}–
              {p1.toFixed(1).replace('.', ',')} g{' '}
              <button
                type="button"
                className="btn tiny"
                data-similar-block
                onClick={() => {
                  edit((d) => {
                    equalizeAlts(db, d, b.id);
                  });
                }}
              >
                Rendi simili
              </button>
            </div>
          );
        })()}
      <div className="ex-ctl tight">
        <label>
          Nel totale conta{' '}
          <select value={b.count || 'first'} onChange={(e) => edit(ops.patchBlock(b.id, { count: e.target.value }))}>
            {Object.entries(ALT_COUNT).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <AutoTextarea
        className="t-intro"
        value={b.intro || ''}
        placeholder="Frase introduttiva (facoltativa): es. Scegli tra le seguenti opzioni"
        onChange={(v) => edit(ops.patchBlock(b.id, { intro: v }), 'intro:' + b.id)}
      />
      <div className="options">
        {b.options.map((o, i) => {
          const ot = calc.byOption[o.id] && calc.byOption[o.id].tot;
          const counted =
            b.count === 'pin'
              ? b.pinId === o.id || (!b.pinId && i === 0)
              : b.count === 'first'
                ? i === 0
                : b.count === 'avg' || (b.count === 'max' && ot && info && Math.abs(info.tot.kcal - ot.kcal) < 1e-9);
          return (
            <div key={o.id} className={'option' + (counted ? ' counted' : '')} data-option={o.id}>
              <div className="option-head">
                <span
                  className="opt-letter"
                  title={counted ? 'Conteggiata nel totale giornaliero' : 'Non conteggiata nel totale'}
                >
                  {String.fromCharCode(65 + i)}
                </span>
                <input
                  className="title-in"
                  value={o.title || ''}
                  placeholder="Nome dell'opzione"
                  aria-label="Nome opzione"
                  onChange={(e) => edit(ops.patchOption(o.id, { title: e.target.value }), 'opt:' + o.id)}
                />
                <span className="grow" />
                {b.count === 'pin' && (
                  <button
                    className={'btn tiny' + (counted ? ' on' : '')}
                    onClick={() => edit(ops.patchBlock(b.id, { pinId: o.id }))}
                  >
                    {counted ? '✓ conteggiata' : 'usa questa'}
                  </button>
                )}
                <Chips t={ot} dim={!counted} />
                <Menu
                  title="Opzioni alternativa"
                  trigger={<Ic n="dots" />}
                  items={[
                    {
                      icon: 'up',
                      label: 'Sposta su',
                      disabled: i === 0,
                      onClick: () => edit(ops.shiftOption(b.id, o.id, -1)),
                    },
                    {
                      icon: 'down',
                      label: 'Sposta giù',
                      disabled: i === b.options.length - 1,
                      onClick: () => edit(ops.shiftOption(b.id, o.id, 1)),
                    },
                    {
                      icon: 'copy',
                      label: 'Duplica alternativa',
                      onClick: () => edit(ops.duplicateOption(b.id, o.id)),
                    },
                    {
                      icon: 'lib',
                      label: 'Salva tra le alternative pronte…',
                      onClick: () =>
                        openAltSave({ option: o, name: o.title || '', cat, desc: optionDesc(doc, calc, o), nut: ot || null }),
                    },
                    { sep: true },
                    {
                      icon: 'trash',
                      label: 'Elimina alternativa',
                      danger: true,
                      disabled: b.options.length <= 1,
                      onClick: () => edit(ops.removeOption(b.id, o.id)),
                    },
                  ]}
                />
              </div>
              <BlockList containerId={o.id} blocks={o.children} scope="option" emptyHint="Alternativa vuota." />
            </div>
          );
        })}
      </div>
      <div className="alts-add">
        <button type="button" className="add-row" onClick={() => edit(ops.addOption(b.id))} data-add-option>
          <Ic n="plus" s={14} /> Aggiungi alternativa
        </button>
        <Menu
          title="Inserisci una alternativa già pronta"
          btn="add-row"
          align="left"
          cls="ready-menu"
          trigger={
            <span data-ready-menu>
              <Ic n="lib" s={14} /> Alternative pronte
            </span>
          }
          items={readyItems}
        />
      </div>
    </Shell>
  );
}

function Block(props) {
  const { b } = props;
  switch (b.type) {
    case 'text':
      return <TextBlock {...props} />;
    case 'table':
      return <TableBlock {...props} />;
    case 'foods':
      return <FoodsBlock {...props} />;
    case 'exchange':
      return <ExchangeBlock {...props} />;
    case 'meal':
      return <MealBlock {...props} />;
    case 'alts':
      return <AltsBlock {...props} />;
    case 'pagebreak':
      return <PageBreakBlock {...props} />;
    default:
      return null;
  }
}
