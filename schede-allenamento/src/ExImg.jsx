import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, Modal, cx } from './ui.jsx';
import {
  useExImages,
  images,
  putImages,
  removeImage,
  clearImages,
  hideLibImage,
  restoreLibImage,
  restoreAllLibImages,
  makeThumb,
  matchFiles,
  blobUrlOf,
  fmtBytes,
  fileKey,
} from './eximg.js';

const isImg = (f) => /^image\//.test(f.type) || /\.(gif|png|jpe?g|webp|bmp|avif)$/i.test(f.name || '');

// Miniatura di un esercizio: compare solo se l'interruttore è acceso e l'immagine c'è. Con ph=true lascia un riquadro vuoto per tenere allineate le righe.
export function Thumb({ id, size = 40, ph = false, zoom = false, name = '' }) {
  const im = useExImages();
  const [open, setOpen] = useState(false);
  if (!id || !im.on || !im.canShow) return null;
  if (!im.has(id))
    return ph && im.count > 0 ? (
      <span className="xthumb ph" style={{ width: size, height: size }} aria-hidden="true" />
    ) : null;
  const img = (
    <img
      className="xthumb"
      src={blobUrlOf(id)}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
    />
  );
  if (!zoom) return img;
  return (
    <>
      <button
        type="button"
        className="xthumb-btn"
        style={{ width: size, height: size }}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`Ingrandisci l'immagine${name ? ': ' + name : ''}`}
        title="Clic per ingrandire"
      >
        {img}
      </button>
      {open &&
        createPortal(
          <div onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
            <Modal title={name || 'Esercizio'} onClose={() => setOpen(false)}>
              <BigImage id={id} name={name} />
            </Modal>
          </div>,
          document.body,
        )}
    </>
  );
}

// Immagine grande: con le immagini di serie si vedono tutti i fotogrammi del movimento (partenza → arrivo)
export function BigImage({ id, name = '' }) {
  const im = useExImages();
  const fr = im.frames(id);
  if (fr.length > 1)
    return (
      <div className="xbig">
        <div className="xbig-seq">
          {fr.map((src, i) => (
            <figure key={i}>
              <img src={src} alt={`${name || 'Esercizio'}: fase ${i + 1} di ${fr.length}`} />
              <figcaption>{i === 0 ? 'Partenza' : i === fr.length - 1 ? 'Arrivo' : 'Metà'}</figcaption>
            </figure>
          ))}
        </div>
        <p className="xbig-cr">Illustrazione di serie · licenza CC BY-SA 4.0</p>
      </div>
    );
  return (
    <div className="xbig">
      <img src={blobUrlOf(id)} alt={name || ''} />
    </div>
  );
}

// ---------- immagine di un singolo esercizio (scheda di modifica) ----------
export function ExImgEditor({ ex, flash }) {
  const im = useExImages();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!im.canShow) return null;
  const has = im.has(ex.id);
  const own = im.own(ex.id);
  const fromLib = has && !own;
  const libHidden = im.libHidden(ex.id);
  const pick = async (file) => {
    if (!file) return;
    setErr('');
    if (!isImg(file)) {
      setErr("Questo file non è un'immagine.");
      return;
    }
    setBusy(true);
    try {
      const t = await makeThumb(file);
      await putImages([{ id: ex.id, ...t }]);
      flash(`Immagine salvata (${fmtBytes(t.bytes)})`);
    } catch (e) {
      setErr('Non riesco a leggere questa immagine: prova con un altro file.');
    }
    setBusy(false);
  };
  return (
    <div className="xi-ed" data-tour="x-img-one">
      <div className="xi-prev">
        {has ? (
          im.on ? (
            <Thumb id={ex.id} size={112} zoom name={ex.name} />
          ) : (
            <img src={blobUrlOf(ex.id)} alt="" />
          )
        ) : (
          <Icon n="image" s={26} />
        )}
      </div>
      <div className="xi-side">
        <b>Immagine</b>
        <span className="sub">
          {own
            ? `Tua · peso: ${fmtBytes(images.get(ex.id).bytes)} · solo su questo dispositivo${im.hasLib(ex.id) ? ' (togliendola torna quella di serie)' : ''}`
            : fromLib
              ? 'Di serie (clic per vedere il movimento). Puoi sostituirla con una tua.'
              : libHidden
                ? "Hai tolto l'immagine di serie: puoi rimetterla o caricarne una tua."
                : 'Facoltativa. Viene ridotta a poche decine di KB e resta su questo dispositivo.'}
        </span>
        <div className="xi-btns">
          <label className={cx('btn sm', busy && 'dis')}>
            <Icon n="upload" s={13} /> {has ? 'Cambia immagine' : 'Aggiungi immagine'}
            <input
              type="file"
              accept="image/*"
              hidden
              disabled={busy}
              onChange={(e) => {
                pick(e.target.files && e.target.files[0]);
                e.target.value = '';
              }}
            />
          </label>
          {own && (
            <button
              type="button"
              className="btn sm ghost danger"
              onClick={() => {
                removeImage(ex.id);
                flash(im.hasLib(ex.id) && !libHidden ? 'Immagine tolta: torna quella di serie' : 'Immagine tolta');
              }}
            >
              <Icon n="trash" s={13} /> Togli
            </button>
          )}
          {fromLib && (
            <button
              type="button"
              className="btn sm ghost danger"
              onClick={() => {
                hideLibImage(ex.id);
                flash('Immagine di serie tolta per questo esercizio');
              }}
            >
              <Icon n="trash" s={13} /> Togli
            </button>
          )}
          {libHidden && !own && (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                restoreLibImage(ex.id);
                flash('Immagine di serie rimessa');
              }}
            >
              <Icon n="undo" s={13} /> Rimetti quella di serie
            </button>
          )}
        </div>
        {err && (
          <span className="xi-err" role="alert">
            {err}
          </span>
        )}
      </div>
    </div>
  );
}

// ---------- barra «Immagini» del database esercizi ----------
export function ImgBar({ exercises, flash }) {
  const im = useExImages();
  const [files, setFiles] = useState(null);
  const [askClear, setAskClear] = useState(false);
  const dirRef = useRef(null);
  useEffect(() => {
    if (dirRef.current) {
      dirRef.current.setAttribute('webkitdirectory', '');
      dirRef.current.setAttribute('directory', '');
    }
  }, []);
  const take = (list) => {
    const arr = Array.from(list || []).filter(isImg);
    if (arr.length) setFiles(arr);
    else flash('Nessuna immagine nei file scelti');
  };
  if (!im.canShow) {
    return (
      <div className="fm-img warn">
        <Icon n="alert" s={14} />
        <span>
          In questo ambiente il browser non permette di mostrare le immagini caricate: la funzione resta spenta e il
          programma funziona come sempre.
        </span>
      </div>
    );
  }
  return (
    <div className="fm-img" data-tour="x-img">
      <div className="fm-img-h">
        <Icon n="image" s={15} />
        <b>Immagini</b>
        <span className="sub">
          {im.count
            ? `${im.count} esercizi con immagine` +
              (im.ownCount ? ` · ${im.ownCount} tue (${fmtBytes(im.bytes)})` : '') +
              (im.hiddenCount ? ` · ${im.hiddenCount} di serie tolte` : '')
            : 'nessuna ancora'}
        </span>
      </div>
      <div className="fm-io">
        <label className="btn sm" title="Scegli uno o più file immagine (anche GIF: si usa il primo fotogramma)">
          <Icon n="upload" s={13} /> Aggiungi
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              take(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
        <label className="btn sm" title="Scegli una cartella intera: i file si abbinano da soli ai nomi degli esercizi">
          <Icon n="folder" s={13} /> Da cartella
          <input
            ref={dirRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              take(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <label
        className="chk fm-sw"
        title="Spegni per tornare alla tabella senza immagini: le immagini non vengono cancellate"
      >
        <input type="checkbox" checked={im.on} onChange={(e) => images.setOn(e.target.checked)} /> Mostra le immagini
        nel programma e nelle schede
      </label>
      {im.ownCount > 0 &&
        (askClear ? (
          <div className="fm-img-ask">
            <span className="sub">
              Togliere tutte le {im.ownCount} immagini tue? Dove c'è, torna l'immagine di serie.
            </span>
            <button
              type="button"
              className="btn sm danger"
              onClick={() => {
                clearImages();
                setAskClear(false);
                flash('Immagini tue tolte');
              }}
            >
              Sì, togli tutte
            </button>
            <button type="button" className="btn sm" onClick={() => setAskClear(false)}>
              No
            </button>
          </div>
        ) : (
          <button type="button" className="btn sm ghost danger" onClick={() => setAskClear(true)}>
            <Icon n="trash" s={13} /> Togli tutte le immagini tue
          </button>
        ))}
      {im.hiddenCount > 0 && (
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            restoreAllLibImages();
            flash('Immagini di serie rimesse');
          }}
        >
          <Icon n="undo" s={13} /> Rimetti le {im.hiddenCount} immagini di serie tolte
        </button>
      )}
      <p className="fm-img-note">
        {im.libCount} esercizi hanno già un'immagine di serie (disegni di Workout Guide di Bryl Lim ed Everkinetic,
        licenza{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.it" target="_blank" rel="noopener noreferrer">
          CC BY-SA 4.0
        </a>
        , ritagliati e ricolorati; nelle schede compare la riga dei crediti). Le tue immagini le sostituiscono: i file
        scelti non vanno online, ne resta una copia piccola solo su questo dispositivo (non entra nelle copie di
        sicurezza).
      </p>
      {!im.persistent && (
        <p className="fm-img-note warn">
          Questo browser non permette di conservare le immagini: restano finché tieni aperto il programma.
        </p>
      )}
      {files && <ImportDialog files={files} exercises={exercises} onClose={() => setFiles(null)} flash={flash} />}
    </div>
  );
}

// ---------- finestra di controllo dell'abbinamento ----------
const FLT = [
  ['', 'Tutte'],
  ['check', 'Da controllare'],
  ['none', 'Non riconosciute'],
  ['ok', 'Abbinate'],
];
const TONE = { ok: 'ok', check: 'warn', none: 'mut', dup: 'mut' };
const LABEL = { ok: 'abbinata', check: 'da controllare', none: 'non riconosciuta', dup: 'doppione' };

function ImportDialog({ files, exercises, onClose, flash }) {
  const sorted = useMemo(() => [...exercises].sort((a, b) => a.name.localeCompare(b.name, 'it')), [exercises]);
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const [rows, setRows] = useState(() =>
    matchFiles(files, exercises).map((r, i) => ({
      ...r,
      i,
      use: r.status === 'ok' || r.status === 'check',
      manual: false,
    })),
  );
  const [flt, setFlt] = useState('');
  const [limit, setLimit] = useState(60);
  const [edit, setEdit] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);
  const [, setTick] = useState(0);
  const thumbs = useRef(new Map()); // indice riga -> miniatura | 'err'
  const alive = useRef(true);
  const working = useRef(false);
  const latest = useRef({ rows, vis: [] });
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const statusOf = (r) => (r.manual ? 'ok' : r.status);
  const counts = useMemo(() => {
    const c = { check: 0, none: 0, ok: 0, dup: 0 };
    rows.forEach((r) => {
      c[statusOf(r)] += 1;
    });
    return c;
  }, [rows]);
  const filtered = useMemo(
    () =>
      rows.filter((r) => !flt || (flt === 'ok' ? statusOf(r) === 'ok' || statusOf(r) === 'dup' : statusOf(r) === flt)),
    [rows, flt],
  );
  const vis = filtered.slice(0, limit);
  latest.current = { rows, vis };

  // le miniature si preparano a poco a poco (una alla volta) per le righe visibili e scelte
  const pump = async () => {
    if (working.current) return;
    working.current = true;
    try {
      while (alive.current) {
        const r = latest.current.vis.find((x) => x.use && x.exId && !thumbs.current.has(x.i));
        if (!r) break;
        try {
          thumbs.current.set(r.i, await makeThumb(r.file));
        } catch (e) {
          thumbs.current.set(r.i, 'err');
        }
        if (alive.current) setTick((t) => t + 1);
      }
    } finally {
      working.current = false;
    }
  };
  useEffect(() => {
    pump();
  });

  const setRow = (i, patch) => setRows((rs) => rs.map((r) => (r.i === i ? { ...r, ...patch } : r)));
  const choose = (i, exId) => {
    thumbs.current.delete(i);
    if (!exId) setRow(i, { exId: null, use: false, manual: false });
    else setRow(i, { exId, use: true, manual: true });
    setEdit(-1);
  };

  const chosen = rows.filter((r) => r.use && r.exId);
  const uniq = useMemo(() => {
    const m = new Map();
    chosen.forEach((r) => {
      if (!m.has(r.exId)) m.set(r.exId, r);
    });
    return m;
  }, [chosen]);
  const dupChosen = chosen.length - uniq.size;
  const replaces = [...uniq.keys()].filter((id) => images.has(id)).length;

  const run = async () => {
    setBusy(true);
    const out = [];
    let bad = 0;
    let n = 0;
    for (const [exId, r] of uniq) {
      n++;
      setProg({ n, tot: uniq.size });
      let t = thumbs.current.get(r.i);
      if (!t || t === 'err') {
        try {
          t = await makeThumb(r.file);
          thumbs.current.set(r.i, t);
        } catch (e) {
          t = null;
        }
      }
      if (t) out.push({ id: exId, ...t });
      else bad++;
      if (!alive.current) return;
    }
    const ok = out.length ? await putImages(out) : true;
    const bytes = out.reduce((s, x) => s + x.bytes, 0);
    flash(
      `${out.length} immagini aggiunte (${fmtBytes(bytes)})${bad ? ` · ${bad} non leggibili` : ''}${ok ? '' : ' · solo per questa sessione'}`,
    );
    onClose();
  };

  const thumbOf = (r) => {
    const t = thumbs.current.get(r.i);
    if (t && t !== 'err') return <img className="xthumb" src={t.src} alt="" width="40" height="40" />;
    return (
      <span className={cx('xthumb ph', t === 'err' && 'bad')} aria-hidden="true">
        {t === 'err' ? '!' : ''}
      </span>
    );
  };

  return (
    <Modal
      title="Aggiungi immagini agli esercizi"
      onClose={busy ? () => {} : onClose}
      wide
      foot={
        <>
          <span className="xi-sum">
            {uniq.size ? (
              <>
                Verranno aggiunte <b>{uniq.size}</b> immagini
                {replaces ? ` (${replaces} sostituiscono quelle già presenti)` : ''}
                {dupChosen ? ` · ${dupChosen} file in più per lo stesso esercizio ignorati` : ''}.
              </>
            ) : (
              'Nessuna immagine selezionata.'
            )}
          </span>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Annulla
          </button>
          <button type="button" className="btn primary" onClick={run} disabled={busy || !uniq.size}>
            {busy && prog ? `Preparo… ${prog.n}/${prog.tot}` : `Aggiungi ${uniq.size || ''} immagini`}
          </button>
        </>
      }
    >
      <p className="hint small">
        Ho abbinato <b>{files.length}</b> file ai nomi degli esercizi. Controlla le righe «da controllare» e scegli a
        mano quelle «non riconosciute»; togli la spunta a ciò che non vuoi. Le immagini vengono ridotte a poche decine
        di KB ciascuna.
      </p>
      <div className="xi-flt" role="group" aria-label="Filtra">
        {FLT.map(([k, l]) => {
          const n = k === '' ? rows.length : k === 'ok' ? counts.ok + counts.dup : counts[k];
          return (
            <button
              key={k || 'all'}
              type="button"
              className={cx('chip sel', flt === k && 'on')}
              aria-pressed={flt === k}
              onClick={() => {
                setFlt(k);
                setLimit(60);
              }}
            >
              {l} · {n}
            </button>
          );
        })}
      </div>
      <ul className="xi-list">
        {vis.map((r) => {
          const st = statusOf(r);
          const e = r.exId ? byId.get(r.exId) : null;
          return (
            <li key={r.i} className={cx(!r.use && 'off')}>
              <input
                type="checkbox"
                checked={!!r.use}
                disabled={!r.exId}
                onChange={(ev) => setRow(r.i, { use: ev.target.checked })}
                aria-label="Usa questa immagine"
              />
              {thumbOf(r)}
              <div className="xi-names">
                <span className="xi-file" title={r.file.webkitRelativePath || r.file.name}>
                  {fileKey(r.file) || r.file.name}
                </span>
                {edit === r.i ? (
                  <select
                    className="sel"
                    autoFocus
                    value={r.exId || ''}
                    onChange={(ev) => choose(r.i, ev.target.value)}
                    onBlur={() => setEdit(-1)}
                    aria-label="Esercizio a cui abbinare l'immagine"
                  >
                    <option value="">— non usare —</option>
                    {sorted.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                        {images.has(x.id) ? " (ha già un'immagine)" : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="xi-to">
                    {e ? (
                      <>
                        → <b>{e.name}</b>
                      </>
                    ) : (
                      <i>nessun esercizio</i>
                    )}
                    <span className={cx('chip', TONE[st])}>{manualLabel(r, st)}</span>
                    <button type="button" className="linkbtn" onClick={() => setEdit(r.i)}>
                      {e ? 'Cambia' : 'Scegli'}
                    </button>
                  </span>
                )}
              </div>
            </li>
          );
        })}
        {filtered.length === 0 && <li className="more">Nessun file in questa categoria.</li>}
      </ul>
      {filtered.length > limit && (
        <button type="button" className="btn sm wide" onClick={() => setLimit((l) => l + 120)}>
          Mostra altre {Math.min(120, filtered.length - limit)} righe ({filtered.length - limit} nascoste)
        </button>
      )}
    </Modal>
  );
}
const manualLabel = (r, st) => (r.manual ? 'scelta tua' : LABEL[st]);
