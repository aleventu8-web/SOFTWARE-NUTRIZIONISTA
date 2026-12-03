// Foto del paziente nell'Andamento: si caricano (anche più insieme), si salvano con data, posa (fronte, lato, retro) e nota,
// si vedono in righe compatte per data e si confrontano due date affiancate, posa per posa.
// DATI SANITARI: le foto stanno solo su questo dispositivo (studio/src/media.js, IndexedDB), rimpicciolite; non vanno nelle copie
// di sicurezza, nella libreria, nel programma né nei PDF.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Ic, Modal, Confirm, cx, toast } from './ui.jsx';
import { fmtDay, todayStamp } from './util.js';
import { POSES, listPhotos, addPhoto, updatePhoto, deletePhoto, MEDIA_EVENT, notifyMedia } from './media.js';

const poseLabel = (id) => (POSES.find((x) => x[0] === id) || POSES[3])[1];
const SHOW_DATES = 3;

// URL temporanei delle immagini (si liberano quando non servono più)
function useUrls(list, field) {
  const [urls, setUrls] = useState({});
  useEffect(() => {
    const next = {};
    for (const r of list) if (r[field]) next[r.id] = URL.createObjectURL(r[field]);
    setUrls(next);
    return () => Object.values(next).forEach((u) => URL.revokeObjectURL(u));
  }, [list, field]);
  return urls;
}

function AddDialog({ files, dates, onSave, onClose }) {
  const [d, setD] = useState(dates.length ? dates[dates.length - 1] : todayStamp());
  const [poses, setPoses] = useState(() => files.map((_, i) => POSES[Math.min(i, 2)][0]));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  return (
    <Modal
      title={files.length === 1 ? 'Nuova foto' : `${files.length} nuove foto`}
      onClose={busy ? undefined : onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Annulla
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !d}
            data-ph-save
            onClick={async () => {
              setBusy(true);
              await onSave({ d, poses, note });
              setBusy(false);
            }}
          >
            {busy ? 'Salvo…' : 'Salva'}
          </button>
        </>
      }
    >
      <div className="ph-add">
        <label className="fld">
          <span>Data</span>
          <input type="date" className="inp" value={d} onChange={(e) => setD(e.target.value)} data-ph-date />
          {dates.length > 0 && (
            <small className="hint">
              Di solito è il giorno di un controllo: {dates.slice(-3).map(fmtDay).join(', ')}.
            </small>
          )}
        </label>
        <div className="ph-add-list">
          {files.map((f, i) => (
            <div key={i} className="ph-add-it">
              <img src={previews[i]} alt="" />
              <select
                className="inp"
                value={poses[i]}
                onChange={(e) => setPoses((p) => p.map((x, j) => (j === i ? e.target.value : x)))}
                aria-label="Posa"
                data-ph-pose={i}
              >
                {POSES.map(([id, l]) => (
                  <option key={id} value={id}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <label className="fld">
          <span>Nota (facoltativa)</span>
          <input
            className="inp"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="es. a digiuno, mattina"
          />
        </label>
        <p className="hint">
          <Ic n="shield" s={12} /> Le foto si rimpiccioliscono per occupare poco spazio e restano solo su questo
          dispositivo.
        </p>
      </div>
    </Modal>
  );
}

function Viewer({ rec, onSave, onDelete, onClose }) {
  const url = useMemo(() => URL.createObjectURL(rec.blob), [rec]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const [d, setD] = useState(rec.d);
  const [pose, setPose] = useState(rec.pose);
  const [note, setNote] = useState(rec.note || '');
  const changed = d !== rec.d || pose !== rec.pose || note !== (rec.note || '');
  return (
    <Modal
      title={`${poseLabel(rec.pose)} · ${fmtDay(rec.d)}`}
      wide
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn ghost ph-del" onClick={onDelete} data-ph-delete>
            <Ic n="trash" s={14} /> Elimina
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            Chiudi
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!changed || !d}
            onClick={() => onSave({ d, pose, note })}
            data-ph-update
          >
            Salva
          </button>
        </>
      }
    >
      <div className="ph-view">
        <img src={url} alt={`Foto ${poseLabel(rec.pose)} del ${fmtDay(rec.d)}`} data-ph-big />
        <div className="ph-view-f">
          <label className="fld">
            <span>Data</span>
            <input type="date" className="inp" value={d} onChange={(e) => setD(e.target.value)} />
          </label>
          <label className="fld">
            <span>Posa</span>
            <select className="inp" value={pose} onChange={(e) => setPose(e.target.value)}>
              {POSES.map(([id, l]) => (
                <option key={id} value={id}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="fld">
            <span>Nota</span>
            <input className="inp" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <small className="hint">
            {rec.w}×{rec.h} px · {Math.round(rec.size / 1024)} KB
          </small>
        </div>
      </div>
    </Modal>
  );
}

function Compare({ list, dates }) {
  const [a, setA] = useState(dates[0]);
  const [b, setB] = useState(dates[dates.length - 1]);
  const poses = POSES.map((x) => x[0]).filter((id) => list.some((r) => r.pose === id && (r.d === a || r.d === b)));
  const [pose, setPose] = useState(null);
  const cur = pose && poses.includes(pose) ? pose : poses[0];
  const one = (d) => list.filter((r) => r.d === d && r.pose === cur).slice(-1)[0];
  const ra = one(a);
  const rb = one(b);
  const urls = useUrls(
    useMemo(() => [ra, rb].filter(Boolean), [ra, rb]),
    'blob',
  );
  const side = (r, d, set, lab) => (
    <figure className="ph-cmp-col">
      <figcaption>
        <span>{lab}</span>
        <select
          className="inp sm"
          value={d}
          onChange={(e) => set(e.target.value)}
          aria-label={lab}
          data-ph-cmp={lab === 'Prima' ? 'a' : 'b'}
        >
          {dates.map((x) => (
            <option key={x} value={x}>
              {fmtDay(x)}
            </option>
          ))}
        </select>
      </figcaption>
      {r && urls[r.id] ? (
        <img src={urls[r.id]} alt={`${poseLabel(cur)} del ${fmtDay(d)}`} />
      ) : (
        <div className="ph-none">Nessuna foto «{poseLabel(cur).toLowerCase()}» in questa data</div>
      )}
    </figure>
  );
  return (
    <div className="ph-cmp" data-ph-compare>
      {poses.length > 1 && (
        <div className="seg" role="group" aria-label="Posa">
          {poses.map((id) => (
            <button
              type="button"
              key={id}
              className={cx('seg-b', cur === id && 'on')}
              onClick={() => setPose(id)}
              data-ph-cmp-pose={id}
            >
              {poseLabel(id)}
            </button>
          ))}
        </div>
      )}
      <div className="ph-cmp-row">
        {side(ra, a, setA, 'Prima')}
        {side(rb, b, setB, 'Dopo')}
      </div>
    </div>
  );
}

export function Foto({ p, checkDates = [] }) {
  const [list, setList] = useState([]);
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(null);
  const [open, setOpen] = useState(null);
  const [ask, setAsk] = useState(null);
  const [all, setAll] = useState(false);
  const [cmp, setCmp] = useState(false);
  const inp = useRef(null);
  const load = () =>
    listPhotos(p.id)
      .then((l) => {
        setList(l);
        setErr('');
      })
      .catch((e) => setErr(e.message || 'Foto non disponibili in questo browser'));
  useEffect(() => {
    load();
    const f = (e) => {
      if (!e.detail || e.detail.pid === p.id) load();
    };
    window.addEventListener(MEDIA_EVENT, f);
    return () => window.removeEventListener(MEDIA_EVENT, f);
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const thumbs = useUrls(list, 'thumb');
  const dates = [...new Set(list.map((r) => r.d))].sort();
  const shown = all ? [...dates].reverse() : [...dates].reverse().slice(0, SHOW_DATES);
  const save = async ({ d, poses, note }) => {
    let n = 0;
    for (let i = 0; i < adding.length; i++) {
      try {
        await addPhoto(p.id, adding[i], { d, pose: poses[i], note });
        n++;
      } catch (e) {
        toast(e.message || 'Foto non salvata', { tone: 'bad' });
      }
    }
    setAdding(null);
    notifyMedia(p.id);
    if (n) toast(n === 1 ? 'Foto salvata' : `${n} foto salvate`);
  };
  return (
    <section className="card ph" data-photos>
      <div className="tc-h">
        <h2>
          <Ic n="image" s={17} /> Foto {list.length > 0 && <small>{list.length}</small>}
        </h2>
        <div className="ph-tools">
          {dates.length > 1 && (
            <button
              type="button"
              className={cx('btn sm', cmp && 'on')}
              aria-pressed={cmp}
              onClick={() => setCmp((v) => !v)}
              data-ph-cmp-toggle
            >
              <Ic n="bars" s={13} /> {cmp ? 'Chiudi il confronto' : 'Confronta due date'}
            </button>
          )}
          <button
            type="button"
            className="btn sm primary"
            onClick={() => inp.current && inp.current.click()}
            data-ph-add
          >
            <Ic n="plus" s={13} /> Aggiungi foto
          </button>
          <input
            ref={inp}
            type="file"
            accept="image/*"
            multiple
            hidden
            data-ph-file
            onChange={(e) => {
              const fs = [...e.target.files];
              e.target.value = '';
              if (fs.length) setAdding(fs);
            }}
          />
        </div>
      </div>
      {err && <p className="hint bad">{err}</p>}
      {!err && !list.length && (
        <p className="hint" data-ph-empty>
          Carica le foto del paziente (fronte, lato, retro) a ogni controllo: qui le vedi per data e le confronti.
          Restano solo su questo dispositivo.
        </p>
      )}
      {cmp && dates.length > 1 && <Compare list={list} dates={dates} />}
      {shown.map((d) => {
        const row = list.filter((r) => r.d === d);
        return (
          <div className="ph-row" key={d} data-ph-row={d}>
            <div className="ph-d">
              <b>{fmtDay(d)}</b>
              <small>{row.length === 1 ? '1 foto' : `${row.length} foto`}</small>
            </div>
            <div className="ph-strip">
              {row.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  className="ph-th"
                  onClick={() => setOpen(r)}
                  title={`${poseLabel(r.pose)}${r.note ? ' · ' + r.note : ''}`}
                  data-ph-thumb={r.pose}
                >
                  {thumbs[r.id] && (
                    <img src={thumbs[r.id]} alt={`${poseLabel(r.pose)} del ${fmtDay(d)}`} loading="lazy" />
                  )}
                  <span>{poseLabel(r.pose)}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {dates.length > SHOW_DATES && (
        <button type="button" className="link small" onClick={() => setAll((v) => !v)} data-ph-all>
          {all ? 'Mostra solo le ultime date' : `Mostra tutte le date (${dates.length})`}
        </button>
      )}
      {adding && <AddDialog files={adding} dates={checkDates} onSave={save} onClose={() => setAdding(null)} />}
      {open && (
        <Viewer
          rec={open}
          onClose={() => setOpen(null)}
          onSave={async (patch) => {
            await updatePhoto(open, patch);
            setOpen(null);
            notifyMedia(p.id);
            toast('Foto aggiornata');
          }}
          onDelete={() =>
            setAsk({
              title: 'Eliminare questa foto?',
              danger: true,
              yes: 'Elimina',
              body: 'La foto viene cancellata da questo dispositivo e non si può recuperare.',
              onYes: async () => {
                await deletePhoto(open.id);
                setOpen(null);
                notifyMedia(p.id);
                toast('Foto eliminata');
              },
            })
          }
        />
      )}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </section>
  );
}
