// «Importa da PDF, Word o Excel»: legge una scheda fatta fuori dal programma, mostra sedute ed esercizi riconosciuti (serie,
// ripetizioni, recupero, RIR) e lascia correggere gli abbinamenti con la libreria prima di creare la scheda.
// Il file non esce dal computer. Gli esercizi che non ci sono diventano esercizi nuovi della libreria personale.
import React, { useState, useMemo } from 'react';
import { Modal, Icon } from './ui.jsx';
import { readOffice, textSheets, ACCEPT } from '../../src/officefile.js';
import { readTraining } from './importfile.js';
import { fmtRange, fmtRest } from './engine.js';

const ST = { ok: 'riconosciuto', check: 'da controllare', none: 'non in libreria: diventa un esercizio nuovo' };

export default function ImportDialog({ exercises, patientName, onClose, onCreate }) {
  const [file, setFile] = useState(null);
  const [sheet, setSheet] = useState(0);
  const [parsed, setParsed] = useState(null);
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [, force] = useState(0);
  const byName = useMemo(() => new Map(exercises.map((e) => [e.name.toLowerCase(), e])), [exercises]);
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const parse = (f, i) => setParsed(readTraining(f.sheets[i], exercises, { patientName }));
  const load = (name, sheets) => {
    let best = 0,
      bestN = -1;
    sheets.forEach((s, i) => {
      const n = readTraining(s, exercises).counts.exercises;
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
      load(fl.name, r.sheets);
    } catch (e) {
      setErr(e && e.message ? e.message : 'Non riesco a leggere questo file.');
    }
    setBusy(false);
  };
  const rows = parsed ? parsed.sessions.flatMap((s) => s.rows.filter((r) => !r.t)) : [];
  const nOk = rows.filter((r) => r.exId && r.status === 'ok').length;
  const nCheck = rows.filter((r) => r.exId && r.status === 'check').length;
  const nNew = rows.filter((r) => !r.exId).length;
  const setEx = (r, name) => {
    const e = byName.get(String(name || '').trim().toLowerCase());
    r.exId = e ? e.id : null;
    r.status = e ? 'ok' : 'none';
    if (!e && name.trim()) r.name = name.trim();
    force((x) => x + 1);
  };
  const values = (r) =>
    [r.sets ? `${r.sets}×${r.reps ? fmtRange(r.reps) + (r.timed ? '″' : '') : '?'}` : r.reps ? fmtRange(r.reps) : '', r.rest ? `rec ${fmtRest(r.rest)}` : '', r.rir ? `RIR ${fmtRange(r.rir)}` : '', r.load]
      .filter(Boolean)
      .join(' · ');
  return (
    <Modal
      title="Importa una scheda (PDF, Word, Excel)"
      wide
      onClose={onClose}
      foot={
        parsed ? (
          <>
            <button type="button" className="btn" onClick={() => { setParsed(null); setFile(null); }}>Scegli un altro file</button>
            <button type="button" className="btn primary" data-import-create disabled={!rows.length} onClick={() => onCreate(parsed, file.name)}>Crea la scheda</button>
          </>
        ) : (
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
        )
      }
    >
      {!parsed && (
        <div className="imp-pick">
          <p className="muted">Carica la scheda come ce l'hai: PDF, Word (.docx), Excel (.xlsx) o testo. Il programma riconosce sedute (Giorno A, Upper…), esercizi, serie × ripetizioni, recupero, RIR/RPE, carico e note; prima di creare la scheda ti mostra cosa ha capito. Il file resta sul tuo computer. I PDF scansionati (foto della pagina) non hanno testo da leggere.</p>
          <label className="imp-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files && e.dataTransfer.files[0]); }}>
            <Icon n="upload" s={18} />
            <span>{busy ? 'Leggo il file…' : 'Trascina qui il file o clicca per sceglierlo'}</span>
            <input type="file" accept={ACCEPT} hidden data-import-file onChange={(e) => { pick(e.target.files && e.target.files[0]); e.target.value = ''; }} />
          </label>
          <details className="imp-paste">
            <summary>Oppure incolla il testo</summary>
            <textarea value={paste} rows={8} data-import-text placeholder={"GIORNO A\nPanca piana 4x8 rec 2'\nLat machine 3x10-12 rec 90''…"} onChange={(e) => setPaste(e.target.value)} />
            <button type="button" className="btn sm" disabled={!paste.trim()} onClick={() => load('Testo incollato', textSheets(paste))}>Leggi il testo</button>
          </details>
          {err && <p className="imp-err" role="alert">{err}</p>}
        </div>
      )}
      {parsed && (
        <div className="imp-rev" data-import-review>
          <div className="imp-sum">
            <b>{file.name}</b>
            {file.sheets.length > 1 && (
              <select className="sel" value={sheet} aria-label="Foglio da importare" data-import-sheet onChange={(e) => { setSheet(+e.target.value); parse(file, +e.target.value); }}>
                {file.sheets.map((s, i) => <option key={i} value={i}>Foglio «{s.name}»</option>)}
              </select>
            )}
            <span data-import-counts>
              {parsed.sessions.length} sedute · {rows.length} esercizi: <span className="imp-n ok">{nOk} riconosciuti</span>
              {nCheck > 0 && <span className="imp-n check"> · {nCheck} da controllare</span>}
              {nNew > 0 && <span className="imp-n none"> · {nNew} nuovi</span>}
            </span>
          </div>
          {!rows.length && <p className="imp-err">Non ho trovato esercizi. Controlla che il file abbia i giorni (Giorno A, Seduta 1…) e gli esercizi con serie e ripetizioni (es. «Panca piana 4x8»), oppure incolla il testo.</p>}
          {parsed.general.length > 0 && <p className="imp-text">{parsed.general.join(' · ')}</p>}
          <datalist id="imp-ex-names">{exercises.map((e) => <option key={e.id} value={e.name} />)}</datalist>
          {parsed.sessions.map((s, si) => (
            <section key={si} className="imp-meal">
              <h3>{s.title}</h3>
              <ul className="imp-items">
                {s.rows.map((r, ri) =>
                  r.t ? (
                    <li key={ri} className="imp-text">{r.text}</li>
                  ) : (
                    <li key={r.id} className={'imp-it ' + (r.exId ? r.status : 'none')} data-import-item={r.exId ? r.status : 'none'}>
                      <span className="imp-dot" title={ST[r.exId ? r.status : 'none']} />
                      <span className="imp-raw" title="Come è scritto nel file">{r.raw}</span>
                      <input
                        className="inp imp-exin"
                        list="imp-ex-names"
                        data-import-ex={r.id}
                        defaultValue={r.exId ? (byId.get(r.exId) || {}).name : r.name}
                        key={r.exId || 'new-' + r.name}
                        title={r.exId ? 'Esercizio della libreria (scrivi per cambiarlo)' : 'Non è in libreria: sarà aggiunto come esercizio nuovo (puoi sceglierne uno simile)'}
                        onBlur={(e) => setEx(r, e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      />
                      <span className="imp-q">{values(r) || '—'}</span>
                    </li>
                  ),
                )}
              </ul>
            </section>
          ))}
          <p className="muted imp-foot">I valori del file valgono per tutte le settimane (puntino verde): poi puoi cambiare settimane, progressione e scarico come in ogni altra scheda.</p>
        </div>
      )}
    </Modal>
  );
}
