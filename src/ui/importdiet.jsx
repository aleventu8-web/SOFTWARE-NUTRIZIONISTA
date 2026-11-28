// «Importa da PDF, Word o Excel»: legge una dieta fatta fuori dal programma, mostra cosa ha capito (pasti, opzioni, alimenti
// con la quantità) e lascia correggere gli abbinamenti prima di creare il piano. Il file non esce dal computer.
import { React, useState, useMemo } from '../react-shim.js';
import { Modal, Ic } from './common.jsx';
import { FoodSearchInput } from './foodsearch.jsx';
import { readOffice, textSheets, ACCEPT } from '../officefile.js';
import { readDiet, dietDoc, resolveItem } from '../importdiet.js';
import { makeDB, qtyText, unitInfo } from '../engine.js';

const STATUS = {
  ok: { label: 'riconosciuto', cls: 'ok' },
  check: { label: 'da controllare', cls: 'check' },
  none: { label: 'non trovato: resta come testo da collegare', cls: 'none' },
};

function qtyPreview(it, foods, db) {
  const row = resolveItem(it, foods);
  if (!row.foodId) return '';
  const food = db.byId.get(row.foodId);
  const ui = unitInfo(food, row.unit);
  const g = row.qty != null && ui.ok ? row.qty * ui.grams : null;
  const q = row.qty != null ? qtyText(food, { qty: row.qty, unit: row.unit, grams: g }, row.unit !== 'g') : '';
  return [q, row.note].filter(Boolean).join(' · ') || '—';
}

export function ImportDietDialog({ foods, patientName, onClose, onCreate }) {
  const db = useMemo(() => makeDB(foods), [foods]);
  const [file, setFile] = useState(null); // { name, sheets }
  const [sheet, setSheet] = useState(0);
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [parsed, setParsed] = useState(null);
  const [onlyDoubt, setOnlyDoubt] = useState(false);
  const [, force] = useState(0);
  const parse = (f, i) => setParsed(readDiet(f.sheets[i], foods, { patientName }));
  const load = async (name, sheets) => {
    // il foglio con più alimenti riconosciuti è quello di partenza
    let best = 0,
      bestN = -1;
    sheets.forEach((s, i) => {
      const n = readDiet(s, foods).counts.items;
      if (n > bestN) {
        best = i;
        bestN = n;
      }
    });
    const f = { name, sheets };
    setFile(f);
    setSheet(best);
    parse(f, best);
  };
  const pick = async (fl) => {
    if (!fl) return;
    setErr('');
    setBusy(true);
    try {
      const r = await readOffice(fl.name, new Uint8Array(await fl.arrayBuffer()));
      await load(fl.name, r.sheets);
    } catch (e) {
      setErr(e && e.message ? e.message : 'Non riesco a leggere questo file.');
    }
    setBusy(false);
  };
  const fromText = () => {
    setErr('');
    load('Testo incollato', textSheets(paste));
  };
  const items = parsed
    ? parsed.meals.flatMap((m) => m.options.flatMap((o) => o.parts.flatMap((p) => p.items || [])))
    : [];
  const nOk = items.filter((x) => x.foodId && x.status === 'ok').length;
  const nDoubt = items.filter((x) => x.status === 'check' && x.foodId).length;
  const nText = items.filter((x) => !x.foodId).length;
  const create = () => onCreate(dietDoc(parsed, foods), file.name);
  const setFood = (it, id) => {
    it.foodId = id;
    it.status = id ? 'ok' : 'none'; // scelto a mano: è giusto
    it.touched = true;
    force((x) => x + 1);
  };
  return (
    <Modal
      title="Importa una dieta (PDF, Word, Excel)"
      wide
      onClose={onClose}
      foot={
        parsed ? (
          <>
            <button
              className="btn"
              onClick={() => {
                setParsed(null);
                setFile(null);
              }}
            >
              Scegli un altro file
            </button>
            <button className="btn primary" data-import-create disabled={!items.length} onClick={create}>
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
      {!parsed && (
        <div className="imp-pick">
          <p className="muted">
            Carica la dieta come ce l'hai: PDF, Word (.docx), Excel (.xlsx) o testo. Il programma riconosce pasti,
            alternative («oppure», «scegli una delle seguenti»), alimenti e quantità; prima di creare il piano ti mostra
            cosa ha capito. Il file resta sul tuo computer. I PDF scansionati (foto della pagina) non hanno testo da
            leggere.
          </p>
          <label
            className="imp-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pick(e.dataTransfer.files && e.dataTransfer.files[0]);
            }}
          >
            <Ic n="upload" s={18} />
            <span>{busy ? 'Leggo il file…' : 'Trascina qui il file o clicca per sceglierlo'}</span>
            <input
              type="file"
              accept={ACCEPT}
              hidden
              data-import-file
              onChange={(e) => {
                pick(e.target.files && e.target.files[0]);
                e.target.value = '';
              }}
            />
          </label>
          <details className="imp-paste">
            <summary>Oppure incolla il testo</summary>
            <textarea
              value={paste}
              data-import-text
              rows={8}
              placeholder={
                'COLAZIONE\nLatte parzialmente scremato 200 ml\nFette biscottate 4\noppure\nYogurt greco 150 g…'
              }
              onChange={(e) => setPaste(e.target.value)}
            />
            <button className="btn tiny" disabled={!paste.trim()} onClick={fromText} data-import-read>
              Leggi il testo
            </button>
          </details>
          {err && (
            <p className="imp-err" role="alert">
              {err}
            </p>
          )}
        </div>
      )}
      {parsed && (
        <div className="imp-rev" data-import-review>
          <div className="imp-sum">
            <b>{file.name}</b>
            {file.sheets.length > 1 && (
              <select
                value={sheet}
                aria-label="Foglio da importare"
                onChange={(e) => {
                  setSheet(+e.target.value);
                  parse(file, +e.target.value);
                }}
              >
                {file.sheets.map((s, i) => (
                  <option key={i} value={i}>
                    Foglio «{s.name}»
                  </option>
                ))}
              </select>
            )}
            <span data-import-counts>
              {parsed.meals.length} pasti · {items.length} alimenti:{' '}
              <span className="imp-n ok">{nOk} riconosciuti</span>
              {nDoubt > 0 && <span className="imp-n check"> · {nDoubt} da controllare</span>}
              {nText > 0 && <span className="imp-n none"> · {nText} da collegare</span>}
              {parsed.general.length + parsed.notes.length > 0 &&
                ` · ${parsed.general.length + parsed.notes.length} testi (indicazioni e note)`}
            </span>
            {(nDoubt > 0 || nText > 0) && (
              <label className="imp-only">
                <input type="checkbox" checked={onlyDoubt} onChange={(e) => setOnlyDoubt(e.target.checked)} /> Solo le
                righe da guardare
              </label>
            )}
          </div>
          {!items.length && (
            <p className="imp-err">
              Non ho trovato alimenti con quantità. Controlla che il file contenga i pasti (Colazione, Pranzo…) con gli
              alimenti e i grammi, oppure incolla il testo.
            </p>
          )}
          {parsed.meals.map((m, mi) => (
            <section key={mi} className="imp-meal">
              <h3>{m.title}</h3>
              {m.options.map((o, oi) => (
                <div key={oi} className="imp-opt">
                  {m.options.length > 1 && <h4>{o.title || `Opzione ${String.fromCharCode(65 + oi)}`}</h4>}
                  {o.parts.map((p, pi) =>
                    p.t === 'text' ? (
                      !onlyDoubt && (
                        <p key={pi} className="imp-text">
                          {p.text}
                        </p>
                      )
                    ) : (
                      <ul key={pi} className={'imp-items' + (p.t === 'choice' ? ' choice' : '')}>
                        {p.t === 'choice' && !onlyDoubt && <li className="imp-choice">A scelta fra:</li>}
                        {p.items.map((it) =>
                          onlyDoubt && it.status === 'ok' && !it.touched ? null : (
                            <li
                              key={it.id}
                              className={'imp-it ' + STATUS[it.foodId ? it.status : 'none'].cls}
                              data-import-item={it.status}
                            >
                              <span className="imp-dot" title={STATUS[it.foodId ? it.status : 'none'].label} />
                              <span className="imp-raw" title="Come è scritto nel file">
                                {it.raw}
                              </span>
                              <FoodSearchInput
                                db={db}
                                className="imp-food"
                                shown={it.foodId ? (db.byId.get(it.foodId) || {}).name : ''}
                                placeholder="Collega a un alimento…"
                                inputProps={{ 'data-import-food': it.id }}
                                onPick={(f) => setFood(it, f.id)}
                                onFree={() => setFood(it, null)}
                                onClear={() => setFood(it, null)}
                              />
                              <span className="imp-q num">{it.foodId ? qtyPreview(it, foods, db) : 'come testo'}</span>
                            </li>
                          ),
                        )}
                      </ul>
                    ),
                  )}
                </div>
              ))}
            </section>
          ))}
          {!onlyDoubt && parsed.general.length + parsed.notes.length > 0 && (
            <p className="muted imp-foot">
              Indicazioni generali e note finali vanno nelle parti di testo del piano. Dopo puoi modificare tutto come
              in ogni altro piano.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
