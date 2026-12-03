// Home («Nuova visita»): protocolli di serie e propri, cartelle dei pazienti con i loro piani, esportazione e importazione.
import { React, useState, useMemo, useRef } from '../react-shim.js';
import { Ic } from './common.jsx';
import { norm } from '../text.js';
import { fmtDate } from '../dates.js';
import { lastPlanOf } from '../app/plans.js';

const fmt = (iso) => fmtDate(iso) || '—';
const byDate = (a, b) => (b.savedAt || 0) - (a.savedAt || 0);
const initials = (n) =>
  String(n || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

function AddSlot({ protocols, h }) {
  const [id, setId] = useState('');
  const src = protocols.find((x) => x.id === id);
  return (
    <li className="pcard padd" data-add-proto>
      <div className="pc-top">
        <b className="pc-name">+ Aggiungi protocollo</b>
      </div>
      <select value={id} onChange={(e) => setId(e.target.value)} aria-label="Protocollo da copiare" data-add-select>
        <option value="">Scegli il protocollo da copiare…</option>
        {protocols.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      <div className="pc-act">
        <button className="btn primary tiny" disabled={!src} onClick={() => src && h.dup(src)} data-add-go>
          Copia e modifica
        </button>
      </div>
    </li>
  );
}

function Card({ p, h, canStart, showUse = true, useLabel = 'Usa per questo paziente' }) {
  const [del, setDel] = useState(false);
  const [ren, setRen] = useState(null);
  const done = (ok) => {
    const v = ren;
    setRen(null);
    if (ok && v != null) h.rename(p, v);
  };
  return (
    <li
      className={'pcard' + (p.custom ? ' mine' : '')}
      data-proto={p.id}
      draggable={ren === null}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', p.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const src = e.dataTransfer.getData('text/plain');
        if (src) h.moveTo(src, p.id);
      }}
    >
      <div className="pc-top">
        {ren === null ? (
          <b
            className="pc-name"
            role="button"
            tabIndex={0}
            title="Clicca per rinominare"
            onClick={() => setRen(p.name)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setRen(p.name);
            }}
          >
            {p.name}
          </b>
        ) : (
          <input
            className="pc-ren"
            autoFocus
            value={ren}
            aria-label="Nome del protocollo"
            onChange={(e) => setRen(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => done(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') done(true);
              if (e.key === 'Escape') done(false);
            }}
          />
        )}
      </div>
      <div className="pc-act">
        {showUse && (
          <button className="btn primary tiny" disabled={!canStart} onClick={() => h.use(p)}>
            {useLabel}
          </button>
        )}
        {!del && (
          <>
            <button className="btn tiny" onClick={() => h.edit(p)}>
              Modifica
            </button>
            <button className="btn tiny ghost" onClick={() => setDel(true)} title="Elimina questo protocollo">
              <Ic n="trash" s={13} />
            </button>
          </>
        )}
        {del && (
          <>
            <span className="pc-ask">Eliminare?</span>
            <button
              className="btn tiny danger"
              onClick={() => {
                setDel(false);
                h.del(p);
              }}
            >
              Sì, elimina
            </button>
            <button className="btn tiny" onClick={() => setDel(false)}>
              No
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function PatientCard({ pz, h, open, setOpen }) {
  const [del, setDel] = useState(null);
  const plans = [...pz.plans].sort(byDate);
  const last = plans[0];
  return (
    <li className={'zcard' + (open ? ' open' : '')} data-patient={pz.name}>
      <button className="z-head" onClick={() => setOpen(open ? null : pz.id)} aria-expanded={open}>
        <span className="z-ico">
          <Ic n="file" s={16} />
        </span>
        <span className="z-name">{pz.name}</span>
        <span className="z-meta">
          {plans.length} {plans.length === 1 ? 'piano' : 'piani'}
          {last ? ` · ultimo ${fmt(last.date)}` : ''}
        </span>
      </button>
      {open && (
        <div className="z-body">
          {last && (
            <button className="btn primary" data-continue onClick={() => h.continueFrom(pz)}>
              <Ic n="plus" s={14} /> Nuovo piano dall'ultimo ({fmt(last.date)})
            </button>
          )}
          <ul className="z-plans">
            {plans.map((pl) => (
              <li key={pl.id} className="z-plan">
                <div>
                  <b>{fmt(pl.date)}</b>
                  <span className="muted">
                    {' '}
                    · {pl.label || 'Piano'}
                    {pl.kcal ? ` · ${Math.round(pl.kcal)} kcal` : ''}
                  </span>
                </div>
                <div className="pc-act">
                  <button className="btn tiny" onClick={() => h.openPlan(pz, pl)}>
                    Apri
                  </button>
                  {del === pl.id ? (
                    <>
                      <span className="pc-ask">Eliminare?</span>
                      <button
                        className="btn tiny danger"
                        onClick={() => {
                          setDel(null);
                          h.delPlan(pz, pl);
                        }}
                      >
                        Sì
                      </button>
                      <button className="btn tiny" onClick={() => setDel(null)}>
                        No
                      </button>
                    </>
                  ) : (
                    <button className="btn tiny ghost" title="Elimina questo piano" onClick={() => setDel(pl.id)}>
                      <Ic n="trash" s={13} />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="z-foot">
            {del === 'pz' ? (
              <>
                <span className="pc-ask">Eliminare la cartella con tutti i piani?</span>
                <button
                  className="btn tiny danger"
                  onClick={() => {
                    setDel(null);
                    h.delPatient(pz);
                  }}
                >
                  Sì, elimina
                </button>
                <button className="btn tiny" onClick={() => setDel(null)}>
                  No
                </button>
              </>
            ) : (
              <button className="btn tiny ghost" onClick={() => setDel('pz')}>
                <Ic n="trash" s={13} /> Elimina cartella paziente
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

export function Home({ protocols, nHidden, patients, today, h, patDirty, resume, embed }) {
  const E = !!embed; // dentro il programma unico: il paziente lo sceglie il programma unico, qui si sceglie solo il protocollo
  const ctx = embed && embed.patient;
  const [name, setName] = useState('');
  const [date, setDate] = useState(today);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const protoFile = useRef(null);
  const patFile = useRef(null);
  const nm = E ? (ctx ? ctx.name : '') : name.trim();
  const existing = useMemo(() => (nm ? patients.find((p) => norm(p.name) === norm(nm)) : null), [patients, nm]);
  const lastp = existing ? lastPlanOf(existing) : null;
  const sugg = useMemo(
    () => (nm ? patients.filter((p) => norm(p.name).includes(norm(nm)) && !existing).slice(0, 4) : []),
    [patients, nm, existing],
  );
  const list = useMemo(() => {
    const t = norm(q).split(/\s+/).filter(Boolean);
    return protocols.filter((p) => t.every((x) => norm(p.name + ' ' + p.group).includes(x)));
  }, [protocols, q]);
  const sortedPat = useMemo(
    () =>
      [...patients].sort(
        (a, b) =>
          Math.max(0, ...b.plans.map((x) => x.savedAt || 0)) - Math.max(0, ...a.plans.map((x) => x.savedAt || 0)),
      ),
    [patients],
  );
  const hh = { ...h, use: (p) => h.use(p, nm, date) };
  const canStart = !!nm;
  return (
    <main className="home">
      <div className="home-in">
        <header className="home-head">
          <h1>{E ? (ctx ? 'Nuovo piano alimentare' : 'Protocolli alimentari') : 'Nuova visita'}</h1>
          <p>
            {E
              ? ctx
                ? 'Scegli da quale protocollo partire: il piano si salva da solo nella cartella del paziente.'
                : 'Modifica, duplica, riordina o aggiungi i protocolli: restano nella tua libreria e li ritrovi per ogni paziente.'
              : "Scrivi il paziente e la data, poi scegli il protocollo. Ogni piano si salva da solo nella cartella del paziente: ai controlli usa «Nuovo piano dall'ultimo»."}
          </p>
        </header>
        {E && ctx && (
          <section className="visit visit-ctx" data-tour="h-visit">
            <div className="vc-row">
              <div className="vc-who">
                <span className="avatar" aria-hidden="true">
                  {initials(ctx.name)}
                </span>
                <div>
                  <b>{ctx.name}</b>
                  <span className="muted">
                    {existing
                      ? `${existing.plans.length} ${existing.plans.length === 1 ? 'piano' : 'piani'} già in cartella`
                      : 'Primo piano alimentare'}
                  </span>
                </div>
              </div>
              <label className="fld visit-date">
                <span>Data della visita</span>
                <input data-visit-date type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
            </div>
            {existing && lastp && (
              <div className="visit-found" data-found>
                <span>
                  Controllo di routine? Parti dal piano del <b>{fmt(lastp.date)}</b>: si copia e lo aggiorni.
                </span>
                <button className="btn primary tiny" data-continue onClick={() => h.continueFrom(existing, date)}>
                  Nuovo piano dall'ultimo
                </button>
              </div>
            )}
          </section>
        )}
        {!E && (
          <section className="visit" data-tour="h-visit">
            <h2 className="visit-h">
              <span className="stepn">1</span>Chi è il paziente?
            </h2>
            <div className="visit-row">
              <label className="fld visit-name">
                <span>Paziente</span>
                <input
                  data-visit-name
                  placeholder="Cognome Nome"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="off"
                />
              </label>
              <label className="fld visit-date">
                <span>Data</span>
                <input data-visit-date type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
            </div>
            {existing && (
              <div className="visit-found" data-found>
                <span>
                  <b>{existing.name}</b> è già in archivio ({existing.plans.length}{' '}
                  {existing.plans.length === 1 ? 'piano' : 'piani'}).
                </span>
                <button className="btn primary tiny" onClick={() => h.continueFrom(existing, date)}>
                  Nuovo piano dall'ultimo
                </button>
              </div>
            )}
            {!existing && sugg.length > 0 && (
              <div className="visit-sugg">
                Già in archivio:{' '}
                {sugg.map((p) => (
                  <button key={p.id} className="chip" onClick={() => setName(p.name)}>
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
        {resume && (
          <section className="home-sec resume">
            <div className="resume-card">
              <div>
                <span className="eyebrow">Piano in corso</span>
                <b>{resume.title}</b>
                {resume.patient && <span className="muted"> · {resume.patient}</span>}
              </div>
              <button className="btn primary" onClick={h.resume} data-resume>
                Riprendi il piano
              </button>
            </div>
          </section>
        )}
        <section className="home-sec">
          <div className="home-sec-h">
            <h2>
              {E ? (
                ctx ? (
                  lastp ? (
                    'Oppure parti da un protocollo'
                  ) : (
                    'Scegli il protocollo'
                  )
                ) : (
                  'I tuoi protocolli'
                )
              ) : (
                <>
                  <span className="stepn">2</span>Scegli il protocollo
                </>
              )}
            </h2>
            <div className="home-tools">
              {(!E || ctx) && (
                <button
                  className="btn tiny"
                  data-import-pdf
                  disabled={!canStart}
                  title={
                    canStart
                      ? 'Crea il piano da una dieta in PDF: leggo i pasti e li correggi prima di creare il piano'
                      : 'Scrivi prima il paziente'
                  }
                  onClick={() => h.importPdf(nm, date)}
                >
                  <Ic n="upload" s={13} /> Importa da PDF
                </button>
              )}
              <div className="home-search">
                <Ic n="search" s={15} />
                <input
                  placeholder="Cerca…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Cerca un protocollo"
                />
              </div>
            </div>
          </div>
        </section>
        <section className="home-sec" data-tour="h-proto">
          <ul className="pgrid">
            {list.map((p) => (
              <Card
                key={p.id}
                p={p}
                h={hh}
                canStart={canStart}
                showUse={!E || !!ctx}
                useLabel={E ? 'Usa questo protocollo' : 'Usa per questo paziente'}
              />
            ))}
            {!q.trim() && <AddSlot protocols={protocols} h={h} />}
          </ul>
          {!list.length && <p className="muted home-empty">Nessun protocollo trovato.</p>}
          <div className="home-io proto-io">
            <button
              className="btn tiny"
              data-proto-export
              onClick={h.exportMine}
              title="Salva tutti i protocolli in un file"
            >
              <Ic n="download" s={13} /> Esporta tutti i protocolli
            </button>
            <button
              className="btn tiny"
              onClick={() => protoFile.current && protoFile.current.click()}
              title="Carica protocolli da un file esportato"
            >
              <Ic n="upload" s={13} /> Importa
            </button>
            {nHidden > 0 && (
              <button className="btn tiny" data-restore onClick={h.restore}>
                Ripristina i {nHidden} protocolli eliminati
              </button>
            )}
            <input
              ref={protoFile}
              data-io="proto"
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files && e.target.files[0];
                if (f) h.importMine(f);
                e.target.value = '';
              }}
            />
          </div>
        </section>
        {!E && (
          <section className="home-sec" id="pazienti" data-tour="h-pat">
            <div className="home-sec-h">
              <h2>Cartelle pazienti</h2>
              <div className="home-io">
                <button
                  className="btn tiny"
                  data-pat-export
                  onClick={h.exportPat}
                  disabled={!patients.length}
                  title="Copia di sicurezza di tutte le cartelle"
                >
                  <Ic n="download" s={13} /> Esporta tutto
                </button>
                <button
                  className="btn tiny"
                  onClick={() => patFile.current && patFile.current.click()}
                  title="Carica cartelle da un file esportato"
                >
                  <Ic n="upload" s={13} /> Importa
                </button>
                <input
                  ref={patFile}
                  data-io="pat"
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files && e.target.files[0];
                    if (f) h.importPat(f);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
            {patDirty && patients.length > 0 && (
              <p className="fm-dirty home-dirty">
                <Ic n="warn" s={13} /> Cartelle modificate dall'ultima copia di sicurezza: esportale in un file.
              </p>
            )}
            {sortedPat.length ? (
              <ul className="zlist">
                {sortedPat.map((pz) => (
                  <PatientCard key={pz.id} pz={pz} h={h} open={open === pz.id} setOpen={setOpen} />
                ))}
              </ul>
            ) : (
              <p className="muted home-empty">
                Nessun paziente in archivio: la cartella si crea da sola quando avvii il primo piano.
              </p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
