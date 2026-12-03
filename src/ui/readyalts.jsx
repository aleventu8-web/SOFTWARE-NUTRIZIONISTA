// Alternative pronte: salvare una opzione del piano nella libreria e gestire l'elenco (nome, categoria, alimenti e quantità, elimina).
import { React, useState, useMemo, useContext } from '../react-shim.js';
import { Modal, Ic, Ctx } from './common.jsx';
import { BlockList, optionDesc } from './blocks.jsx';
import { ALT_CATS, catLabel } from '../readyalts.js';
import { fmtNum, calcDoc } from '../engine.js';

const nutText = (n) =>
  n ? `${fmtNum(n.kcal, 0)} kcal · P ${fmtNum(n.pro, 0)} · G ${fmtNum(n.fat, 0)} · C ${fmtNum(n.cho, 0)}` : '';

// salva la opzione scelta: nome e categoria
export function SaveReadyAlt({ dlg, onOk, onClose }) {
  const [name, setName] = useState(dlg.name);
  const [cat, setCat] = useState(dlg.cat);
  const go = () => name.trim() && onOk({ name: name.trim(), cat });
  return (
    <Modal
      title="Salva come alternativa pronta"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            Annulla
          </button>
          <button className="btn primary" disabled={!name.trim()} onClick={go} data-ra-save>
            Salva nella libreria
          </button>
        </>
      }
    >
      <p className="muted">
        La alternativa resta nella tua libreria e la inserisci in qualsiasi piano con un clic, dal menu «Alternative
        pronte» di un blocco di alternative.
      </p>
      <label className="fld wide">
        <span>Nome</span>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go()}
          placeholder="es. Yogurt greco, muesli e frutta secca"
          data-ra-name
        />
      </label>
      <label className="fld wide">
        <span>Per quale pasto</span>
        <select value={cat} onChange={(e) => setCat(e.target.value)} data-ra-cat>
          {ALT_CATS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {dlg.desc && <p className="ra-desc">{dlg.desc}</p>}
      {dlg.nut && <p className="ra-nut">{nutText(dlg.nut)}</p>}
    </Modal>
  );
}

// modifica degli alimenti di una alternativa pronta con lo stesso editor del piano (ricerca alimenti, quantità, note), su un piccolo
// documento a parte: niente tocca il piano aperto. «Salva» riscrive la voce della libreria (alimenti, anteprima e valori).
const RA_BLOCK = 'b_ra_edit';
const RA_OPT = 'o_ra_edit';
export function EditReadyAlt({ item, onSave, onClose }) {
  const ctx = useContext(Ctx);
  const [mini, setMini] = useState(() => ({
    mode: ctx.doc && ctx.doc.mode,
    variant: null,
    patient: { name: '', date: '' },
    general: [],
    notes: { blocks: [] },
    plan: [
      {
        id: RA_BLOCK,
        type: 'alts',
        title: item.name,
        options: [{ id: RA_OPT, title: item.name, children: JSON.parse(JSON.stringify(item.children)) }],
      },
    ],
  }));
  const calc = useMemo(() => calcDoc(ctx.db, mini), [ctx.db, mini]);
  const dispatch = (a) => {
    if (a.type !== 'edit') return;
    setMini((m) => {
      const d = JSON.parse(JSON.stringify(m));
      a.fn(d);
      return d;
    });
  };
  const opt = mini.plan[0].options[0];
  const nut = calc.byOption[RA_OPT] && calc.byOption[RA_OPT].tot;
  const save = () =>
    onSave({
      children: JSON.parse(JSON.stringify(opt.children)),
      desc: optionDesc(mini, calc, opt),
      nut: nut ? { kcal: nut.kcal, pro: nut.pro, fat: nut.fat, cho: nut.cho } : null,
    });
  const local = {
    ...ctx,
    doc: mini,
    calc,
    dispatch,
    edit: (fn, key) => dispatch({ type: 'edit', fn, key }),
    changes: null,
    textBy: null,
    textFind: null,
    fold: null,
    view: 'pro',
    variant: null,
    avoid: null,
    openLib: null, // dentro questa finestra niente altre finestre (libreria protocolli, alternative pronte)
    openAltPick: null,
    openAltSave: null,
    openAltManage: null,
  };
  return (
    <Modal
      title={`Modifica «${item.name}»`}
      wide
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            Annulla
          </button>
          <button className="btn primary" onClick={save} disabled={!opt.children.length} data-ra-edit-save>
            Salva l’alternativa
          </button>
        </>
      }
    >
      <p className="muted">
        Cambia alimenti e quantità come nel piano. I piani in cui l’avevi già inserita non cambiano.
      </p>
      {nut && (
        <p className="ra-nut" data-ra-edit-nut>
          {nutText(nut)}
        </p>
      )}
      <div className="ra-editor" data-ra-editor>
        <Ctx.Provider value={local}>
          <BlockList
            containerId={RA_OPT}
            blocks={opt.children}
            scope="option"
            emptyHint="Alternativa vuota: aggiungi un elenco di alimenti con +."
          />
        </Ctx.Provider>
      </div>
    </Modal>
  );
}

// elenco delle alternative pronte: rinomina, cambia categoria, modifica alimenti e quantità, elimina
export function ManageReadyAlts({ items, onChange, onDelete, onClose }) {
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const cur = editing && items.find((x) => x.id === editing);
  if (cur)
    return (
      <EditReadyAlt
        item={cur}
        onClose={() => setEditing(null)}
        onSave={(p) => {
          onChange(cur.id, p);
          setEditing(null);
        }}
      />
    );
  const list = items.filter((x) => !q.trim() || (x.name + ' ' + x.desc).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal
      title="Alternative pronte"
      wide
      onClose={onClose}
      foot={
        <button className="btn primary" onClick={onClose}>
          Fatto
        </button>
      }
    >
      <p className="muted">
        Per aggiungerne una: nel piano apri il menu ⋯ di una alternativa e scegli «Salva tra le alternative pronte». Si
        inseriscono dal menu «Alternative pronte» di ogni blocco di alternative. «Modifica» cambia alimenti e quantità.
      </p>
      {items.length > 5 && (
        <input
          className="inp"
          placeholder="Cerca…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Cerca"
        />
      )}
      {!items.length && (
        <p className="empty-hint" data-ra-empty>
          Nessuna alternativa pronta per ora.
        </p>
      )}
      <ul className="ra-list">
        {list.map((x) => (
          <li key={x.id} className="ra-row" data-ra={x.id}>
            <div className="ra-main">
              <input
                className="title-in"
                value={x.name}
                aria-label="Nome"
                onChange={(e) => onChange(x.id, { name: e.target.value })}
                onBlur={(e) => !e.target.value.trim() && onChange(x.id, { name: 'Alternativa' })}
              />
              <select value={x.cat} onChange={(e) => onChange(x.id, { cat: e.target.value })} aria-label="Pasto">
                {ALT_CATS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
              <button
                className="btn small"
                title="Cambia alimenti e quantità"
                onClick={() => setEditing(x.id)}
                data-ra-edit
              >
                <Ic n="edit" s={14} /> Modifica
              </button>
              <button className="icon-btn" title="Elimina dalla libreria" onClick={() => onDelete(x.id)} data-ra-del>
                <Ic n="trash" s={15} />
              </button>
            </div>
            <div className="ra-meta">
              <span className="chip-mini">{catLabel(x.cat)}</span>
              {x.nut && <span className="ra-nut">{nutText(x.nut)}</span>}
            </div>
            {x.desc && <p className="ra-desc">{x.desc}</p>}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

// scelta di una alternativa pronta da inserire (dal «+» del piano o dentro un pasto): ricerca, filtro per pasto, un clic su «Inserisci»
export function PickReadyAlt({ items, target, onPick, onManage, onClose }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('tutte');
  const into = target && target.scope === 'plan' ? 'come nuove «Alternative» del piano' : 'in questo pasto';
  const list = items.filter(
    (x) =>
      (cat === 'tutte' || x.cat === cat) &&
      (!q.trim() || (x.name + ' ' + x.desc).toLowerCase().includes(q.trim().toLowerCase())),
  );
  return (
    <Modal
      title="Inserisci una alternativa pronta"
      wide
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onManage}>
            Gestisci l’elenco
          </button>
          <button className="btn" onClick={onClose}>
            Chiudi
          </button>
        </>
      }
    >
      <p className="muted">Si inserisce {into}, con un clic.</p>
      {items.length > 0 && (
        <div className="ra-filter">
          <input
            className="inp"
            placeholder="Cerca…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Cerca"
            data-ra-search
          />
          <div className="seg" role="group" aria-label="Pasto">
            {[['tutte', 'Tutte'], ...ALT_CATS].map(([k, l]) => (
              <button
                key={k}
                type="button"
                className={cat === k ? 'on' : ''}
                onClick={() => setCat(k)}
                data-ra-cat-filter={k}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}
      {!items.length && (
        <p className="empty-hint" data-ra-empty>
          Nessuna alternativa pronta per ora: dal menu ⋯ di una alternativa scegli «Salva tra le alternative pronte».
        </p>
      )}
      {items.length > 0 && !list.length && <p className="empty-hint">Nessun risultato.</p>}
      <ul className="ra-list">
        {list.map((x) => (
          <li key={x.id} className="ra-row pick" data-ra-pick={x.id}>
            <div className="ra-main">
              <b className="ra-name">{x.name}</b>
              <span className="chip-mini">{catLabel(x.cat)}</span>
              <span className="grow" />
              <button className="btn primary small" onClick={() => onPick(x)} data-ra-insert>
                Inserisci
              </button>
            </div>
            {x.nut && <p className="ra-nut">{nutText(x.nut)}</p>}
            {x.desc && <p className="ra-desc">{x.desc}</p>}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
