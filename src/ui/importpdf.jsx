// «Importa da PDF»: legge una dieta in PDF a blocchi (colazioni con le opzioni, spuntini, pranzo e cena con i gruppi «scegli una»,
// condimenti) con src/importpdf.js e mostra la BOZZA, tutta modificabile prima di creare il piano: titoli, tipo di blocco,
// alimento abbinato, grammi, unità, righe e blocchi da togliere o spostare. La parte generale e le note finali non si leggono:
// vengono dal protocollo scelto qui sotto. Il file resta nel computer: si legge nel browser.
import { React, useState, useMemo, useRef } from '../react-shim.js';
import { Modal, Ic } from './common.jsx';
import { FoodSearchInput } from './foodsearch.jsx';
import { pdfRows } from '../pdftext.js';
import { readDietPdf, draftStats, cleanDraft } from '../importpdf.js';
import { makeDB, uid } from '../engine.js';

const KIND = {
  alts: 'Opzioni a scelta',
  meal: 'Pasto',
  exchange: 'Scegli una (gruppo di scambio)',
  foods: 'Elenco di alimenti',
  text: 'Testo',
};
const TEXT_KIND = { h2: 'Titolo di sezione', p: 'Testo', note: 'Nota' };
const MARK = { ok: '', check: 'da controllare', none: 'alimento non trovato' };

// alimenti usati nella bozza: servono a proporre il protocollo più simile
function foodIdsOf(plan) {
  const s = new Set();
  const walk = (b) => {
    (b.rows || []).forEach((r) => r.foodId && s.add(r.foodId));
    (b.children || []).forEach(walk);
    (b.options || []).forEach((o) => o.children.forEach(walk));
  };
  plan.forEach(walk);
  return s;
}
function guessProto(protocols, plan) {
  const mine = foodIdsOf(plan);
  let best = null,
    bestN = -1;
  for (const p of protocols) {
    const ids = foodIdsOf(p.plan || []);
    let n = 0;
    for (const id of ids) if (mine.has(id)) n++;
    const sc = n / Math.max(1, Math.sqrt(ids.size));
    if (sc > bestN) {
      best = p;
      bestN = sc;
    }
  }
  return best ? best.id : '';
}

function Tools({ list, i, onChange }) {
  const mv = (d) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    onChange();
  };
  return (
    <span className="ip-tools">
      <button type="button" className="icon-btn" title="Sposta su" disabled={!i} onClick={() => mv(-1)}>
        <Ic n="up" s={14} />
      </button>
      <button
        type="button"
        className="icon-btn"
        title="Sposta giù"
        disabled={i === list.length - 1}
        onClick={() => mv(1)}
      >
        <Ic n="down" s={14} />
      </button>
      <button
        type="button"
        className="icon-btn"
        title="Togli"
        data-ip-del
        onClick={() => {
          list.splice(i, 1);
          onChange();
        }}
      >
        <Ic n="trash" s={14} />
      </button>
    </span>
  );
}

function RowEd({ r, rows, i, db, onChange }) {
  const food = r.foodId ? db.byId.get(r.foodId) : null;
  const units = ['g', ...((food && food.units) || []).map((u) => u.name)];
  const st = !r.foodId ? 'none' : r.match === 'check' ? 'check' : 'ok';
  return (
    <div className={'ip-row ' + st} data-ip-row={st}>
      <span className="ip-dot" title={MARK[st] || 'riconosciuto'} />
      <input
        className="ip-qty"
        inputMode="decimal"
        value={r.qty == null ? '' : String(r.qty).replace('.', ',')}
        placeholder="—"
        aria-label="Quantità"
        data-ip-qty
        onChange={(e) => {
          const v = e.target.value.replace(',', '.').trim();
          r.qty = v === '' ? null : isFinite(+v) ? +v : r.qty;
          onChange();
        }}
      />
      <select
        className="ip-unit"
        value={units.includes(r.unit) ? r.unit : 'g'}
        aria-label="Unità"
        onChange={(e) => {
          r.unit = e.target.value;
          onChange();
        }}
      >
        {units.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
      <div className="ip-food">
        <FoodSearchInput
          db={db}
          shown={food ? food.name : r.label || ''}
          inputProps={{ 'data-ip-food': '' }}
          onPick={(f) => {
            r.foodId = f.id;
            r.match = 'ok';
            delete r.free;
            delete r.label;
            if (r.unit !== 'g' && !(f.units || []).some((u) => u.name === r.unit))
              r.unit = (f.units || [])[0] ? f.units[0].name : 'g';
            onChange();
          }}
          onFree={(t) => {
            r.foodId = null;
            r.label = t;
            r.match = 'none';
            onChange();
          }}
        />
        {st !== 'ok' && (
          <small className="ip-src">
            {r.why ||
              (st === 'none'
                ? 'Non trovato: cerca l’alimento giusto, oppure resta come testo.'
                : 'Controlla l’alimento.')}{' '}
            Nel PDF: «{r.src}»
          </small>
        )}
      </div>
      <button
        type="button"
        className="icon-btn"
        title="Togli la riga"
        onClick={() => {
          rows.splice(i, 1);
          onChange();
        }}
      >
        <Ic n="x" s={14} />
      </button>
    </div>
  );
}

function BlockEd({ b, list, i, db, onChange }) {
  const head = (
    <div className="ip-bh">
      {b.type === 'foods' || b.type === 'exchange' ? (
        <select
          className="ip-kind"
          value={b.type}
          data-ip-kind
          onChange={(e) => {
            b.type = e.target.value;
            if (b.type === 'exchange') {
              b.rule = b.rule || 'kcal';
              b.count = b.count || 'avg';
              b.rows.forEach((r) => (r.auto = false));
              b.refId = b.rows[0] ? b.rows[0].id : null;
              b.title = b.title || 'Scegli una delle seguenti opzioni';
            }
            onChange();
          }}
        >
          <option value="foods">{KIND.foods}</option>
          <option value="exchange">{KIND.exchange}</option>
        </select>
      ) : (
        <span className={'ip-chip ' + b.type}>{b.type === 'text' ? TEXT_KIND[b.kind] || 'Testo' : KIND[b.type]}</span>
      )}
      {b.type !== 'text' && (
        <input
          className="ip-title"
          value={b.title || ''}
          placeholder={b.type === 'foods' ? 'Senza titolo' : 'Titolo'}
          aria-label="Titolo"
          data-ip-title
          onChange={(e) => {
            b.title = e.target.value;
            onChange();
          }}
        />
      )}
      {b.type === 'text' && b.kind === 'h2' && (
        <input
          className="ip-title"
          value={b.text}
          aria-label="Titolo"
          data-ip-title
          onChange={(e) => {
            b.text = e.target.value;
            onChange();
          }}
        />
      )}
      <Tools list={list} i={i} onChange={onChange} />
    </div>
  );
  return (
    <div className={'ip-b ' + b.type + (b.type === 'text' ? ' ' + b.kind : '')} data-ip-block={b.type}>
      {head}
      {b.type === 'text' && b.kind !== 'h2' && (
        <textarea
          className="ip-text"
          rows={Math.min(4, Math.ceil((b.text || '').length / 90) || 1)}
          value={b.text}
          onChange={(e) => {
            b.text = e.target.value;
            onChange();
          }}
        />
      )}
      {(b.type === 'foods' || b.type === 'exchange') && (
        <div className="ip-rows">
          {b.rows.map((r, k) => (
            <RowEd key={r.id} r={r} rows={b.rows} i={k} db={db} onChange={onChange} />
          ))}
          <button
            type="button"
            className="btn tiny ghost"
            onClick={() => {
              b.rows.push({ id: uid('r'), foodId: null, qty: null, unit: 'g', match: 'none', src: '', label: '' });
              onChange();
            }}
          >
            <Ic n="plus" s={13} /> Alimento
          </button>
          {b.note != null && (
            <textarea
              className="ip-text"
              rows={2}
              value={b.note}
              aria-label="Nota del gruppo"
              onChange={(e) => {
                b.note = e.target.value;
                onChange();
              }}
            />
          )}
        </div>
      )}
      {b.type === 'meal' && <BlockList list={b.children} db={db} onChange={onChange} />}
      {b.type === 'alts' && (
        <div className="ip-opts">
          {b.options.map((o, k) => (
            <div className="ip-opt" key={o.id} data-ip-opt>
              <div className="ip-bh">
                <span className="ip-chip opt">Opzione {k + 1}</span>
                <input
                  className="ip-title"
                  value={o.title || ''}
                  aria-label="Nome dell'opzione"
                  data-ip-opt-title
                  onChange={(e) => {
                    o.title = e.target.value;
                    onChange();
                  }}
                />
                <Tools list={b.options} i={k} onChange={onChange} />
              </div>
              <BlockList list={o.children} db={db} onChange={onChange} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BlockList({ list, db, onChange }) {
  return (
    <div className="ip-list">
      {list.map((b, i) => (
        <BlockEd key={b.id} b={b} list={list} i={i} db={db} onChange={onChange} />
      ))}
    </div>
  );
}

export function ImportPdfDialog({ foods, protocols, patientName, onClose, onCreate }) {
  const db = useMemo(() => makeDB(foods), [foods]);
  const [draft, setDraft] = useState(null); // { plan, skipped, who, file }
  const [, setV] = useState(0);
  const [proto, setProto] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const changed = () => setV((v) => v + 1);
  const pick = async (fl) => {
    if (!fl) return;
    setErr('');
    setBusy(true);
    try {
      if (!/\.pdf$/i.test(fl.name)) throw new Error('Scegli un file PDF.');
      const r = readDietPdf(pdfRows(new Uint8Array(await fl.arrayBuffer())), foods);
      if (!r.plan.length) throw new Error('Non ho trovato pasti né alimenti con le grammature in questo PDF.');
      setDraft({ ...r, file: fl.name });
      setProto(guessProto(protocols, r.plan));
    } catch (e) {
      setErr(e.message || String(e));
    }
    setBusy(false);
  };
  const st = draft ? draftStats(draft.plan) : null;
  const other = draft && draft.who && patientName && draft.who.toLowerCase() !== patientName.toLowerCase();
  const create = () => onCreate({ plan: cleanDraft(draft.plan), protocolId: proto, file: draft.file });
  return (
    <Modal
      title={draft ? `Bozza da «${draft.file}»` : 'Importa una dieta da PDF'}
      wide
      onClose={onClose}
      foot={
        draft ? (
          <>
            <label className="ip-proto">
              <span>Parte generale e note da</span>
              <select value={proto} onChange={(e) => setProto(e.target.value)} data-ip-proto>
                {protocols.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                <option value="">Nessun protocollo (solo i pasti)</option>
              </select>
            </label>
            <button className="btn" onClick={() => setDraft(null)}>
              Cambia file
            </button>
            <button className="btn primary" onClick={create} data-ip-create>
              Crea il piano
            </button>
          </>
        ) : (
          <button className="btn" onClick={onClose}>
            Annulla
          </button>
        )
      }
    >
      {!draft ? (
        <div className="imp-pick" data-ip-pick>
          <p>
            Scegli il PDF di una dieta
            {patientName ? (
              <>
                {' '}
                di <b>{patientName}</b>
              </>
            ) : null}
            . Leggo solo i pasti a blocchi (colazioni e le loro opzioni, spuntini, pranzo, cena, gruppi «scegli una»,
            condimenti) con alimenti e grammi; la parte generale e le note finali le prendi da un protocollo. Prima di
            creare il piano vedi la bozza e la correggi.
          </p>
          <button
            type="button"
            className="imp-drop"
            onClick={() => fileRef.current && fileRef.current.click()}
            disabled={busy}
          >
            <Ic n="upload" s={18} /> {busy ? 'Leggo il PDF…' : 'Scegli il PDF…'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,application/pdf"
            hidden
            data-ip-file
            onChange={(e) => pick(e.target.files[0])}
          />
          {err && (
            <p className="imp-err" data-ip-err>
              {err}
            </p>
          )}
          <p className="muted small">
            Il file non esce dal computer: si legge qui nel browser. I PDF scansionati (foto) non si leggono.
          </p>
        </div>
      ) : (
        <div className="ip" data-ip-draft>
          <div className="ip-sum" data-ip-sum>
            <span>
              <b>{st.rows}</b> alimenti letti
            </span>
            {st.check > 0 && (
              <span className="imp-n check">
                <b>{st.check}</b> da controllare
              </span>
            )}
            {st.none > 0 && (
              <span className="imp-n none">
                <b>{st.none}</b> non trovati
              </span>
            )}
            {!st.check && !st.none && <span className="imp-n ok">tutti riconosciuti</span>}
            <span className="muted">
              Parte generale e note del PDF saltate: vengono dal protocollo che scegli in fondo.
            </span>
          </div>
          {other && (
            <p className="callout warn" data-ip-other>
              <Ic n="warn" s={14} /> Nel PDF c’è scritto «{draft.who}», ma il piano va nella cartella di {patientName}:
              controlla di aver scelto il file giusto.
            </p>
          )}
          <p className="muted small">
            Tutto qui si può cambiare: titoli, tipo di blocco, alimento (scrivi per cercarlo), grammi, unità; frecce per
            spostare, cestino per togliere. In giallo gli alimenti da controllare, in rosso quelli non trovati.
          </p>
          <BlockList list={draft.plan} db={db} onChange={changed} />
        </div>
      )}
    </Modal>
  );
}
