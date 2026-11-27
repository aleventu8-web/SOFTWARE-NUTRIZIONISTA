// Database alimenti (FoodsManager): cerca, correggi, aggiungi e nascondi alimenti; esporta e importa la tabella.
import { React, useState, useMemo, useContext } from '../react-shim.js';
import { Ctx, Ic, Modal } from './common.jsx';
import { norm } from '../text.js';
import { fmtNum, uid } from '../engine.js';
import { REG } from '../registry.js';
import { saveFile } from '../pdf.js';
import { LS, lsRaw, lsRawSet, lsSet, sigOf } from '../storage.js';
import { foodsRev, syncFoods, syncNote } from '../foodsync.js';
import { todayIso } from '../dates.js';
import { EMBED } from '../embed.js';

export function FoodsManager({ onClose }) {
  const { doc, foods, setFoods, toast } = useContext(Ctx);
  const [expSig, setExpSig] = useState(() => lsRaw(LS.foodsExp) || sigOf(REG.foods));
  const dirty = sigOf(foods) !== expSig;
  const [ioMsg, setIoMsg] = useState('');
  const doExport = async () => {
    try {
      await saveFile(
        'alimenti_' + todayIso() + '.json',
        JSON.stringify({ app: 'software-dieta', kind: 'foods', v: 1, rev: foodsRev(REG.foods), foods }, null, 1),
      );
      const sg = sigOf(foods);
      lsRawSet(LS.foodsExp, sg);
      setExpSig(sg);
      setIoMsg('Alimenti esportati.');
    } catch (e) {
      setIoMsg(e && e.message ? e.message : 'Esportazione annullata.');
    }
  };
  const doImport = (file) => {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const j = JSON.parse(String(rd.result));
        const arr = Array.isArray(j) ? j : j.foods;
        if (!Array.isArray(arr) || !arr.length || !arr.every((x) => x && x.id && x.name && x.per100))
          throw new Error('forma');
        {
          // un file esportato prima di una revisione della tabella di serie riceve le novità (alimenti nuovi, etichette corrette)
          const r = syncFoods(arr, REG.foods, j.rev);
          setFoods(r.foods);
          lsSet(LS.foodsSeen, r.rev);
          const sg = sigOf(r.foods);
          lsRawSet(LS.foodsExp, sg);
          setExpSig(sg);
          const note = syncNote(r);
          setIoMsg('Importati ' + arr.length + ' alimenti (sostituiscono la tabella attuale).' + (note ? ' ' + note + '.' : ''));
          if (toast) toast('Alimenti importati');
        }
      } catch (e) {
        setIoMsg('File non valido: serve un file di alimenti esportato da questa app.');
      }
    };
    rd.readAsText(file);
  };
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const [cat, setCat] = useState('');
  const cats = useMemo(() => [...new Set(foods.map((f) => f.cat))], [foods]);
  const list = useMemo(() => {
    const t = norm(q).split(/\s+/).filter(Boolean);
    return foods.filter((f) => (!cat || f.cat === cat) && t.every((x) => norm(f.name + ' ' + f.cat).includes(x)));
  }, [foods, q, cat]);
  const f = sel && foods.find((x) => x.id === sel);
  const used = useMemo(() => {
    const s = new Set();
    (function w(x) {
      if (Array.isArray(x)) x.forEach(w);
      else if (x && typeof x === 'object') {
        if (x.foodId) s.add(x.foodId);
        Object.values(x).forEach(w);
      }
    })(doc);
    return s;
  }, [doc]);
  const upd = (id, fn) =>
    setFoods(
      foods.map((x) => {
        if (x.id !== id) return x;
        const c = JSON.parse(JSON.stringify(x));
        fn(c);
        return c;
      }),
    );
  const num = (v) => {
    const n = parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : 0;
  };
  const atw = f ? f.per100.pro * 4 + f.per100.cho * 4 + f.per100.fat * 9 : 0;
  const add = () => {
    const id = uid('f-');
    setFoods([
      {
        id,
        name: 'Nuovo alimento',
        cat: 'Aggiunte personali',
        per100: { pro: 0, fat: 0, cho: 0, fib: 0, chol: 0, kcal: 0 },
        labels: {},
        units: [],
      },
      ...foods,
    ]);
    setSel(id);
    setQ('');
    setCat('');
  };
  const NF = (label, k) => (
    <label className="fld">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={f.per100[k]}
        onChange={(e) =>
          upd(f.id, (c) => {
            c.per100[k] = e.target.value;
          })
        }
        onBlur={() =>
          upd(f.id, (c) => {
            c.per100[k] = num(c.per100[k]);
          })
        }
      />
    </label>
  );
  return (
    <Modal title="Database alimenti" onClose={onClose} wide>
      <div className="fm">
        <div className="fm-l">
          <div className="fm-search" data-tour="f-search">
            <Ic n="search" s={15} />
            <input autoFocus placeholder="Cerca alimento…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Tutte le categorie</option>
              {cats.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <button className="btn tiny wide" data-tour="f-new" onClick={add}>
            <Ic n="plus" s={13} /> Nuovo alimento
          </button>
          <div className="fm-io" data-tour="f-io">
            <button className="btn tiny" onClick={doExport} title="Salva la tabella alimenti in un file .json">
              <Ic n="download" s={13} /> Esporta alimenti
            </button>
            <label className="btn tiny" title="Carica un file di alimenti: sostituisce la tabella attuale">
              <Ic n="upload" s={13} /> Importa alimenti
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  doImport(e.target.files && e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {EMBED ? (
            <p className="fm-ok muted">Le modifiche si salvano da sole e restano nel programma.</p>
          ) : dirty ? (
            <p className="fm-dirty">
              <Ic n="warn" s={13} /> Modifiche non ancora esportate: salvale in un file.
            </p>
          ) : (
            <p className="fm-ok muted">Nessuna modifica da esportare.</p>
          )}
          {ioMsg && (
            <p className="fm-msg" role="status">
              {ioMsg}
            </p>
          )}
          <ul className="fm-list">
            {list.slice(0, 120).map((x) => (
              <li key={x.id}>
                <button className={sel === x.id ? 'on' : ''} onClick={() => setSel(x.id)}>
                  <span>{x.name}</span>
                  <small className="num">{fmtNum(x.per100.kcal, 0)}</small>
                </button>
              </li>
            ))}
            {list.length > 120 && <li className="more">+{list.length - 120} altri: restringi la ricerca</li>}
          </ul>
        </div>
        <div className="fm-r" data-tour="f-edit">
          {!f ? (
            <div className="empty-hint">
              Seleziona un alimento per vederne i valori, le unità di misura e i nomi nelle varianti.
            </div>
          ) : (
            <div className="fm-ed">
              <label className="fld wide">
                <span>Nome</span>
                <input
                  value={f.name}
                  onChange={(e) =>
                    upd(f.id, (c) => {
                      c.name = e.target.value;
                    })
                  }
                />
              </label>
              <label className="fld wide">
                <span>Categoria</span>
                <input
                  list="cats"
                  value={f.cat}
                  onChange={(e) =>
                    upd(f.id, (c) => {
                      c.cat = e.target.value;
                    })
                  }
                />
                <datalist id="cats">
                  {cats.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
              <h4>Valori per 100 g</h4>
              <div className="fld-row">
                {NF('Proteine', 'pro')}
                {NF('Grassi', 'fat')}
                {NF('Carboidrati', 'cho')}
                {NF('Fibre', 'fib')}
                {NF('kcal', 'kcal')}
              </div>
              <p className={'fm-check' + (Math.abs(atw - f.per100.kcal) > 3 ? ' off' : '')}>
                {Math.abs(atw - f.per100.kcal) > 3 ? (
                  <>
                    <Ic n="warn" s={13} /> Le kcal indicate non tornano con i macro (P×4 + C×4 + G×9 = {fmtNum(atw, 1)}
                    ).{' '}
                  </>
                ) : (
                  <>
                    <Ic n="check" s={13} /> kcal coerenti con i macro ({fmtNum(atw, 1)}).{' '}
                  </>
                )}
                <button
                  className="btn tiny"
                  onClick={() =>
                    upd(f.id, (c) => {
                      c.per100.kcal = Math.round(atw * 10) / 10;
                    })
                  }
                >
                  Ricalcola kcal
                </button>
              </p>
              <h4>
                Unità di misura <small>grammi corrispondenti a 1 unità: il calcolo usa sempre i grammi</small>
              </h4>
              <table className="fm-units">
                <thead>
                  <tr>
                    <th>Unità</th>
                    <th>Plurale</th>
                    <th>Grammi</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(f.units || []).map((u, i) => (
                    <tr key={i}>
                      <td>
                        <input
                          value={u.name}
                          onChange={(e) =>
                            upd(f.id, (c) => {
                              c.units[i].name = e.target.value;
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          value={u.plural || ''}
                          onChange={(e) =>
                            upd(f.id, (c) => {
                              c.units[i].plural = e.target.value;
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="num"
                          inputMode="decimal"
                          value={u.grams}
                          onChange={(e) =>
                            upd(f.id, (c) => {
                              c.units[i].grams = e.target.value;
                            })
                          }
                          onBlur={() =>
                            upd(f.id, (c) => {
                              c.units[i].grams = num(c.units[i].grams);
                            })
                          }
                        />
                        {u.est && (
                          <span className="chip-mini" title={u.src}>
                            stima
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          className="icon-btn tiny"
                          onClick={() =>
                            upd(f.id, (c) => {
                              c.units.splice(i, 1);
                            })
                          }
                          title="Rimuovi"
                        >
                          <Ic n="x" s={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!(f.units || []).length && (
                    <tr>
                      <td colSpan={4} className="muted">
                        Nessuna unità: solo grammi e millilitri.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <button
                className="btn tiny"
                onClick={() =>
                  upd(f.id, (c) => {
                    (c.units = c.units || []).push({ name: 'cucchiaio', plural: 'cucchiai', grams: 10 });
                  })
                }
              >
                <Ic n="plus" s={13} /> Aggiungi unità
              </button>
              <h4>
                Nome nelle varianti <small>"—" = non previsto nella variante</small>
              </h4>
              <div className="fm-var">
                {REG.variants.map((v) => {
                  const l = f.labels ? f.labels[v.key] : undefined;
                  return (
                    <label key={v.key} className="fld">
                      <span>{v.name}</span>
                      <input
                        value={l === null ? '—' : l || ''}
                        placeholder={f.name}
                        onChange={(e) =>
                          upd(f.id, (c) => {
                            c.labels = c.labels || {};
                            const t = e.target.value;
                            if (t.trim() === '—' || t.trim() === '-') c.labels[v.key] = null;
                            else if (t === '') delete c.labels[v.key];
                            else c.labels[v.key] = t;
                          })
                        }
                      />
                    </label>
                  );
                })}
              </div>
              <p className="muted">{used.has(f.id) ? 'Usato nel piano corrente.' : 'Non usato nel piano corrente.'}</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
