import React, { useMemo, useState } from 'react';
import { Icon, Modal, Chip, cx } from './ui.jsx';
import { MUSCLES, MUSCLE_LABEL, SPEC_GROUPS, SPEC_LABEL, uid } from './engine.js';
import { saveFile, sigOf, todayIso } from './store.js';
import { EMBED } from './embed.js';
import {
  allExercises,
  visibleExercises,
  isDup,
  saveEx,
  addEx,
  removeEx,
  restoreEx,
  fromList,
  validEx,
  usageMap,
  isBase,
} from './exlib.js';
import { Thumb, ImgBar, ExImgEditor } from './ExImg.jsx';
import { useExImages } from './eximg.js';

export const CAT_OPTIONS = [
  'petto',
  'dorso',
  'spalle',
  'bicipiti',
  'tricipiti',
  'gambe',
  'glutei',
  'polpacci',
  'addome',
  'trapezi',
  'avambracci',
  'adduttori',
  'cardio',
  'condizionamento',
  'mobilità',
  'altro',
];
const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Database esercizi: stesso schema del database alimenti (elenco a sinistra, scheda di modifica a destra, esporta e importa).
export default function ExerciseManager({
  base,
  custom,
  setCustom,
  exportedSig,
  setExportedSig,
  plans,
  profiles,
  onClose,
  flash,
  onGuide,
}) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sel, setSel] = useState(null);
  const [showHidden, setShowHidden] = useState(false);
  const [ioMsg, setIoMsg] = useState('');
  const [askDel, setAskDel] = useState(false);
  const [noImg, setNoImg] = useState(false);
  const im = useExImages();

  const all = useMemo(() => allExercises(base, custom), [base, custom]);
  const shown = useMemo(
    () => (showHidden ? all.filter((e) => !isDup(e)) : visibleExercises(base, custom)),
    [all, base, custom, showHidden],
  );
  const hiddenIds = useMemo(() => new Set(custom.removed), [custom.removed]);
  const uses = useMemo(() => usageMap(plans), [plans]);
  const cats = useMemo(
    () => [...new Set(all.map((e) => e.cat || 'altro'))].sort((a, b) => a.localeCompare(b, 'it')),
    [all],
  );

  const list = useMemo(() => {
    const t = norm(q).split(/\s+/).filter(Boolean);
    return [...shown]
      .sort((a, b) => a.name.localeCompare(b.name, 'it'))
      .filter(
        (e) =>
          (!cat || (e.cat || 'altro') === cat) &&
          (!noImg || !im.has(e.id)) &&
          t.every((x) =>
            norm(`${e.name} ${e.alias || ''} ${e.cat} ${(e.p || []).map((m) => MUSCLE_LABEL[m]).join(' ')}`).includes(
              x,
            ),
          ),
      );
  }, [shown, q, cat, noImg, im.count]);
  const ex = sel && all.find((e) => e.id === sel);
  const dirty = sigOf(visibleExercises(base, custom).map((e) => e)) !== exportedSig;
  const role = (e) => (profiles.some((p) => p.id === e.role) ? e.role : '');

  const upd = (patch) => setCustom(saveEx(base, custom, { ...ex, ...patch }));
  const tog = (key, m) => upd({ [key]: ex[key].includes(m) ? ex[key].filter((y) => y !== m) : [...ex[key], m] });
  const add = () => {
    const e = {
      id: uid('ex'),
      name: 'Nuovo esercizio',
      alias: '',
      cat: cat && cat !== 'altro' ? cat : 'petto',
      p: [],
      s: [],
      spec: null,
      uni: false,
      role: (profiles.find((p) => p.id === 'sec812') || profiles[0]).id,
      media: '',
    };
    setCustom(addEx(custom, e));
    setSel(e.id);
    setQ('');
    setAskDel(false);
  };
  const remove = () => {
    setCustom(removeEx(base, custom, ex.id));
    setSel(null);
    setAskDel(false);
    flash(
      isBase(base, ex.id)
        ? 'Esercizio nascosto dalla libreria (le schede già fatte non cambiano)'
        : 'Esercizio eliminato',
    );
  };

  const doExport = async () => {
    const vis = visibleExercises(base, custom);
    const r = await saveFile(
      `esercizi_${todayIso()}.json`,
      JSON.stringify({ app: 'schede-allenamento', kind: 'exercises', v: 1, exercises: vis }, null, 1),
    );
    if (r.ok) {
      setExportedSig(sigOf(vis));
      setIoMsg('Esercizi esportati.');
      flash('Esercizi esportati');
    } else
      setIoMsg(
        r.reason === 'declined'
          ? 'Esportazione annullata.'
          : 'Il salvataggio di file non è disponibile in questa vista: apri la pagina da claude.ai.',
      );
  };
  const doImport = (file) => {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const j = JSON.parse(String(rd.result));
        const arr = Array.isArray(j) ? j : j.exercises;
        if (!Array.isArray(arr) || !arr.length || !arr.every(validEx)) throw new Error('forma');
        const norm2 = arr.map((e) => ({
          alias: '',
          cat: 'altro',
          spec: null,
          uni: false,
          role: null,
          media: '',
          ...e,
        }));
        setCustom(fromList(base, norm2));
        setExportedSig(sigOf(norm2));
        setSel(null);
        setIoMsg(`Importati ${arr.length} esercizi (sostituiscono la libreria attuale).`);
        flash('Esercizi importati');
      } catch (e) {
        setIoMsg('File non valido: serve un file di esercizi esportato da questo programma.');
      }
    };
    rd.readAsText(file);
  };

  return (
    <Modal title="Database esercizi" onClose={onClose} wide>
      <div className="fm" data-tour="x-all">
        <div className="fm-l">
          <div className="fm-search" data-tour="x-search">
            <Icon n="search" s={15} />
            <input
              autoFocus
              placeholder="Cerca esercizio o muscolo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Cerca esercizio"
            />
            <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria">
              <option value="">Tutte le categorie</option>
              {cats.map((c) => (
                <option key={c} value={c}>
                  {cap(c)}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn sm wide" onClick={add} data-tour="x-new">
            <Icon n="plus" s={13} /> Nuovo esercizio
          </button>
          <div className="fm-io" data-tour="x-io">
            <button
              type="button"
              className="btn sm"
              onClick={doExport}
              title="Salva la libreria esercizi in un file .json"
            >
              <Icon n="download" s={13} /> Esporta esercizi
            </button>
            <label className="btn sm" title="Carica un file di esercizi: sostituisce la libreria attuale">
              <Icon n="upload" s={13} /> Importa esercizi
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
            <button type="button" className="btn sm ghost" onClick={onGuide} title="Come funziona questa tabella">
              <Icon n="info" s={13} /> Guida
            </button>
          </div>
          <ImgBar exercises={visibleExercises(base, custom)} flash={flash} />
          {EMBED ? (
            <p className="fm-ok">Le modifiche si salvano da sole e restano nel programma.</p>
          ) : dirty ? (
            <p className="fm-dirty">
              <Icon n="alert" s={13} /> Modifiche non ancora esportate: salvale in un file.
            </p>
          ) : (
            <p className="fm-ok">Nessuna modifica da esportare.</p>
          )}
          {ioMsg && (
            <p className="fm-msg" role="status">
              {ioMsg}
            </p>
          )}
          <ul className="fm-list" aria-label="Esercizi">
            {list.slice(0, 150).map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className={cx(sel === e.id && 'on', hiddenIds.has(e.id) && 'hid')}
                  onClick={() => {
                    setSel(e.id);
                    setAskDel(false);
                  }}
                >
                  <Thumb id={e.id} size={38} ph />
                  <span className="fm-it">
                    <span>
                      {e.name}
                      {hiddenIds.has(e.id) && <em> · nascosto</em>}
                    </span>
                    <small>
                      {(e.p || [])
                        .slice(0, 2)
                        .map((m) => MUSCLE_LABEL[m])
                        .join(', ') || cap(e.cat)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
            {list.length > 150 && <li className="more">+{list.length - 150} altri: restringi la ricerca</li>}
            {list.length === 0 && <li className="more">Nessun esercizio trovato.</li>}
          </ul>
          <label className="chk fm-hid">
            <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Mostra
            anche gli esercizi nascosti ({custom.removed.length})
          </label>
          {im.count > 0 && im.canShow && (
            <label className="chk fm-hid">
              <input type="checkbox" checked={noImg} onChange={(e) => setNoImg(e.target.checked)} /> Solo gli esercizi
              senza immagine ({shown.filter((e) => !im.has(e.id)).length})
            </label>
          )}
          <p className="fm-count">
            {list.length} esercizi{cat || q ? ' trovati' : ''}
          </p>
        </div>

        <div className="fm-r" data-tour="x-edit">
          {!ex ? (
            <div className="empty-hint">
              Seleziona un esercizio per vedere e modificare muscoli, tipo di esercizio e opzioni. Le modifiche valgono
              per le nuove schede e per quelle già fatte.
            </div>
          ) : (
            <div className="fm-ed">
              <ExImgEditor ex={ex} flash={flash} />
              <label className="fld wide">
                <span>Nome</span>
                <input
                  className="inp"
                  value={ex.name}
                  onChange={(e) => upd({ name: e.target.value })}
                  onBlur={() => {
                    if (!ex.name.trim()) upd({ name: 'Esercizio senza nome' });
                  }}
                />
              </label>
              <label className="fld wide">
                <span>
                  Altro nome / sigla <small className="sub">(facoltativo, compare nella ricerca)</small>
                </span>
                <input className="inp" value={ex.alias || ''} onChange={(e) => upd({ alias: e.target.value })} />
              </label>
              <div className="grid2">
                <label className="fld">
                  <span>Categoria</span>
                  <select className="sel" value={ex.cat || 'altro'} onChange={(e) => upd({ cat: e.target.value })}>
                    {[...new Set([...CAT_OPTIONS, ex.cat || 'altro'])].map((c) => (
                      <option key={c} value={c}>
                        {cap(c)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="fld">
                  <span>
                    Tipo di esercizio predefinito <small className="sub">(serie e ripetizioni di partenza)</small>
                  </span>
                  <select className="sel" value={role(ex)} onChange={(e) => upd({ role: e.target.value || null })}>
                    <option value="">— nessuno (cardio, mobilità…) —</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <h4>
                Muscoli principali <small>contano come serie piena nel volume</small>
              </h4>
              <div className="chips">
                {MUSCLES.map((m) => (
                  <Chip key={m.id} tone="sel" on={ex.p.includes(m.id)} onClick={() => tog('p', m.id)}>
                    {m.label}
                  </Chip>
                ))}
              </div>
              <h4>
                Sinergisti <small>contano in parte nel volume frazionato</small>
              </h4>
              <div className="chips">
                {MUSCLES.map((m) => (
                  <Chip key={m.id} tone="sel" on={ex.s.includes(m.id)} onClick={() => tog('s', m.id)}>
                    {m.label}
                  </Chip>
                ))}
              </div>
              <div className="grid2">
                <label className="fld">
                  <span>Gruppo per le specializzazioni</span>
                  <select className="sel" value={ex.spec || ''} onChange={(e) => upd({ spec: e.target.value || null })}>
                    <option value="">— nessuno —</option>
                    {SPEC_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {SPEC_LABEL[g]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="fld">
                  <span>Monolaterale</span>
                  <select className="sel" value={ex.uni || ''} onChange={(e) => upd({ uni: e.target.value || false })}>
                    <option value="">No</option>
                    <option value="gamba">Sì — per ogni gamba</option>
                    <option value="braccio">Sì — per ogni braccio</option>
                  </select>
                </label>
              </div>
              <label className="fld wide">
                <span>
                  Link video / dimostrazione <small className="sub">(facoltativo)</small>
                </span>
                <input
                  className="inp"
                  value={ex.media || ''}
                  onChange={(e) => upd({ media: e.target.value })}
                  placeholder="https://…"
                />
              </label>
              <div className="fm-foot">
                <span className="sub">
                  {uses.get(ex.id)
                    ? `Usato in ${uses.get(ex.id)} sched${uses.get(ex.id) === 1 ? 'a salvata' : 'e salvate'}.`
                    : 'Non è ancora in nessuna scheda salvata.'}
                </span>
                <span className="sp" />
                {isBase(base, ex.id) && (custom.edited[ex.id] || hiddenIds.has(ex.id)) && (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setCustom(restoreEx(custom, ex.id));
                      flash("Esercizio ripristinato com'era in origine");
                    }}
                  >
                    <Icon n="reset" s={13} /> Ripristina originale
                  </button>
                )}
                {!hiddenIds.has(ex.id) &&
                  (askDel ? (
                    <>
                      <span className="sub">{isBase(base, ex.id) ? 'Nascondere dalla libreria?' : 'Eliminare?'}</span>
                      <button type="button" className="btn sm danger" onClick={remove}>
                        Sì
                      </button>
                      <button type="button" className="btn sm" onClick={() => setAskDel(false)}>
                        No
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn sm ghost danger" onClick={() => setAskDel(true)}>
                      <Icon n="trash" s={13} /> {isBase(base, ex.id) ? 'Nascondi' : 'Elimina'}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
