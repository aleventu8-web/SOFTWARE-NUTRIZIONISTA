// Piano settimanale · database degli alimenti del piano (modificabile): gruppi, frequenze, porzioni di riferimento, varianti.
import { React, useState, useEffect } from '../../react-shim.js';
import { Ic, Modal } from '../common.jsx';
import { norm } from '../../text.js';
import { displayName } from '../../engine.js';
import { FQ, FAMS, GROUPS, groupOf, newItem, itemsOfGroup, defaultWdb } from '../../week/db.js';
import { NameField } from './fields.jsx';

// ---------------------------------------------------------------- database degli alimenti del piano settimanale
const VAR_NAME = { sl: 'senza lattosio', sg: 'senza glutine', rf: 'reflusso', fm: 'FODMAP', ck: 'chetogenica' };

const varText = (it) =>
  it.only
    ? 'solo ' + it.only.map((v) => VAR_NAME[v] || v).join(' / ')
    : it.not
      ? 'non per ' + it.not.map((v) => VAR_NAME[v] || v).join(' / ')
      : '';

export function WeekDbEditor({ db, wdb, setWdb, variant, onClose }) {
  const [gk, setGk] = useState('cereali');
  const [q, setQ] = useState('');
  const [conf, setConf] = useState(false);
  const [name, setName] = useState('');
  const g = groupOf(gk);
  const s = norm(q).trim();
  const rows = s
    ? wdb.items.filter((x) => norm(x.n + ' ' + ((groupOf(x.g) || {}).label || '')).includes(s))
    : itemsOfGroup(wdb, gk);
  const upd = (id, p) => setWdb({ ...wdb, items: wdb.items.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const del = (id) => setWdb({ ...wdb, items: wdb.items.filter((x) => x.id !== id) });
  const add = () => {
    const n = name.trim();
    if (!n) return;
    setWdb({ ...wdb, items: [...wdb.items, newItem(gk, n)] });
    setName('');
  };
  const defOf = (k) => defaultWdb().items.filter((x) => x.g === k);
  const groupChanged =
    JSON.stringify(itemsOfGroup(wdb, gk).map(({ id, ...r }) => r)) !==
    JSON.stringify(defOf(gk).map(({ id, ...r }) => r));
  const restoreGroup = () =>
    setWdb({ ...wdb, items: GROUPS.flatMap((x) => (x.k === gk ? defOf(gk) : itemsOfGroup(wdb, x.k))) });
  useEffect(() => {
    if (!conf) return;
    const t = setTimeout(() => setConf(false), 4000);
    return () => clearTimeout(t);
  }, [conf]);
  return (
    <Modal
      wide
      title="Alimenti del piano settimanale"
      onClose={onClose}
      foot={
        <>
          <button
            className={'btn' + (conf ? ' danger' : '')}
            data-wdb-reset
            onClick={() => {
              if (conf) {
                setWdb(defaultWdb());
                setConf(false);
              } else setConf(true);
            }}
          >
            {conf ? 'Conferma: ripristina tutto' : 'Ripristina i valori predefiniti'}
          </button>
          <span className="grow" />
          <button className="btn primary" data-wdb-done onClick={onClose}>
            Fine
          </button>
        </>
      }
    >
      <p className="muted wdb-intro">
        Sono gli alimenti <b>specifici</b> che il piano settimanale può usare al posto dei gruppi di scambio del
        protocollo (pasta, riso, pane, patate, gnocchi, pesci, carni…). La <b>frequenza</b> decide quanto spesso escono
        da soli: «Mai in automatico» li lascia disponibili solo se li scegli tu. Le <b>grammature</b> arrivano sempre
        dal protocollo. Le modifiche valgono dalla prossima generazione.
      </p>
      <div className="wdb">
        <nav className="wdb-nav" aria-label="Gruppi di alimenti">
          {FAMS.map((f) => (
            <div key={f.k} className="wdb-fam">
              <span className="wdb-famh">{f.label}</span>
              {GROUPS.filter((x) => x.fam === f.k).map((x) => (
                <button
                  key={x.k}
                  type="button"
                  data-wdb-group={x.k}
                  className={'wdb-g' + (x.k === gk && !s ? ' on' : '')}
                  onClick={() => {
                    setGk(x.k);
                    setQ('');
                  }}
                >
                  <span>{x.label}</span>
                  <small className="num">{itemsOfGroup(wdb, x.k).length}</small>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <section className="wdb-main">
          <label className="pk-search wdb-find">
            <Ic n="search" s={14} />
            <input
              data-wdb-search
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cerca in tutto il database…"
              aria-label="Cerca in tutto il database"
            />
          </label>
          <div className="wdb-gh">
            <div>
              <h3>{s ? `Risultati per «${q.trim()}»` : g.label}</h3>
              {!s && g.note && <p className="muted">{g.note}</p>}
            </div>
            {!s && groupChanged && (
              <button className="btn tiny" data-wdb-reset-group onClick={restoreGroup}>
                <Ic n="undo" s={12} /> Ripristina il gruppo
              </button>
            )}
          </div>
          <ul className="wdb-list">
            <li className="wdb-row wdb-hd" aria-hidden="true">
              <span>Alimento</span>
              <span>Frequenza</span>
              <span>Calorie come…</span>
              <span />
            </li>
            {rows.map((it) => {
              const lf = it.f ? db.byId.get(it.f) : null;
              const vt = varText(it);
              const gg = groupOf(it.g);
              return (
                <li key={it.id} className="wdb-row" data-wdb-item={it.id} data-fq={it.fq}>
                  <span className="wdb-nm">
                    <input
                      data-wdb-name
                      value={it.n}
                      aria-label="Nome"
                      onChange={(e) => upd(it.id, { n: e.target.value })}
                      onBlur={() => {
                        if (!it.n.trim()) del(it.id);
                      }}
                    />
                    {(s || vt) && (
                      <small>
                        {s && gg ? gg.label : ''}
                        {s && vt ? ' · ' : ''}
                        {vt}
                      </small>
                    )}
                  </span>
                  <select
                    data-wdb-fq
                    value={it.fq}
                    aria-label="Frequenza"
                    className={'wdb-fq fq' + it.fq}
                    onChange={(e) => upd(it.id, { fq: +e.target.value })}
                  >
                    {FQ.map((f) => (
                      <option key={f.k} value={f.k}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <span className="wdb-lk">
                    <NameField
                      line={{ n: lf ? displayName(lf, variant).name : '', q: null }}
                      db={db}
                      variant={variant}
                      placeholder="come il gruppo"
                      onPick={(f) => upd(it.id, { f: f.id })}
                      onFree={() => {}}
                    />
                    {it.f && (
                      <button
                        className="icon-btn"
                        data-wdb-unlink
                        title="Usa le calorie del gruppo"
                        aria-label="Usa le calorie del gruppo"
                        onClick={() => upd(it.id, { f: null })}
                      >
                        <Ic n="x" s={13} />
                      </button>
                    )}
                  </span>
                  <button
                    className="icon-btn"
                    data-wdb-del
                    title="Elimina dal database"
                    aria-label={`Elimina ${it.n}`}
                    onClick={() => del(it.id)}
                  >
                    <Ic n="trash" s={15} />
                  </button>
                </li>
              );
            })}
            {!rows.length && (
              <li className="muted wdb-none">
                {s ? 'Nessun alimento corrisponde.' : 'Nessun alimento in questo gruppo: aggiungine uno qui sotto.'}
              </li>
            )}
          </ul>
          <div className="wdb-add">
            <input
              data-wdb-new
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Nuovo alimento in «${g.label}» (es. Branzino)`}
              aria-label="Nuovo alimento"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <button className="btn" data-wdb-add disabled={!name.trim()} onClick={add}>
              <Ic n="plus" s={13} /> Aggiungi
            </button>
          </div>
          <p className="muted wk-hint">
            «Calorie come…» serve a calcolare le calorie dell'alimento; se non lo scegli si usano quelle del gruppo (la
            riga del protocollo).
          </p>
        </section>
      </div>
    </Modal>
  );
}
