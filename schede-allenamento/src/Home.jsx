// Pagina di scelta: paziente e data, impostazioni iniziali facoltative, protocolli (di serie e propri), cartelle dei pazienti con le loro schede, esportazione e importazione.
import React, { useState, useMemo, useRef } from 'react';
import { Icon, Menu, MenuItem, Seg, Chip } from './ui.jsx';
import { LEVELS, uid, clone } from './engine.js';
import { fmtDate } from './Client.jsx';
import { todayIso, dietPatientNames } from './store.js';
import { usePatientCons } from './embed.js';
import { AutoDialog, autoFromCons } from './AutoDialog.jsx';
import { protocolFromAuto, normAuto } from './autoplan.js';
import { exerciseFlags } from '../../src/constraints.js';

const initials = (a, b) => `${(a || '').trim().charAt(0)}${(b || '').trim().charAt(0)}`.toUpperCase();
const keyOf = (p) => `${(p.client.surname || '').trim().toUpperCase()}|${(p.client.name || '').trim().toUpperCase()}`;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// «+ Aggiungi protocollo»: copia uno esistente e lo apre subito per modificarlo
function AddSlot({ protocols, onCopy }) {
  const [id, setId] = useState('');
  const src = protocols.find((x) => x.id === id);
  return (
    <li className="pcard padd" data-add-proto>
      <div className="pc-top"><b className="pc-name">+ Aggiungi protocollo</b></div>
      <select className="sel" value={id} onChange={(e) => setId(e.target.value)} aria-label="Protocollo da copiare" data-add-select>
        <option value="">Scegli il protocollo da copiare…</option>
        {protocols.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      <div className="pc-act">
        <button type="button" className="btn primary sm" disabled={!src} onClick={() => src && onCopy(src)} data-add-go>Copia e modifica</button>
      </div>
    </li>
  );
}

function ProtocolCard({ p, vid, setVid, canUse, showUse, onUse, onEdit, onRename, onDelete, onDropOn }) {
  const [del, setDel] = useState(false);
  const [ren, setRen] = useState(null);
  const v = p.variants.find((x) => x.id === vid) || p.variants[0];
  const nEx = v.sessions.reduce((a, s) => a + s.blocks.filter((b) => b.type !== 'text').length, 0);
  const done = (ok) => { const t = ren; setRen(null); if (ok && t != null && t.trim() && t.trim() !== p.name) onRename(t.trim()); };
  return (
    <li
      className="pcard" data-proto={p.id} draggable={ren === null}
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); const src = e.dataTransfer.getData('text/plain'); if (src) onDropOn(src); }}
    >
      <div className="pc-top">
        {ren === null
          ? <b className="pc-name" role="button" tabIndex={0} title="Clic per rinominare" onClick={() => setRen(p.name)} onKeyDown={(e) => { if (e.key === 'Enter') setRen(p.name); }}>{p.name}{p.auto && <span className="auto-badge" title="Protocollo da parametri: la scheda si costruisce sul paziente">da parametri</span>}</b>
          : <input className="pc-ren" autoFocus value={ren} aria-label="Nome del protocollo" onChange={(e) => setRen(e.target.value)} onFocus={(e) => e.target.select()} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); }} />}
      </div>
      {p.desc && <p className="pc-d">{p.desc}</p>}
      <div className="pc-s">{v.sessions.map((s) => <Chip key={s.id} tone="muscle">{s.name}</Chip>)}</div>
      <div className="pc-m">{v.sessions.length} sedut{v.sessions.length === 1 ? 'a' : 'e'} · {nEx} esercizi/gruppi</div>
      {p.variants.length > 1 && <div className="pc-v"><Seg small label="Variante" value={v.id} onChange={setVid} options={p.variants.map((x) => ({ v: x.id, l: x.label }))} /></div>}
      <div className="pc-act">
        {showUse && <button type="button" className="btn primary sm" disabled={!canUse} onClick={onUse}>Usa questo protocollo</button>}
        {!del && (
          <>
            <button type="button" className="btn sm" onClick={onEdit} data-edit-proto>{p.auto ? 'Parametri' : 'Modifica'}</button>
            <button type="button" className="btn sm ghost" onClick={() => setDel(true)} title="Elimina questo protocollo" aria-label="Elimina questo protocollo"><Icon n="trash" s={13} /></button>
          </>
        )}
        {del && (
          <>
            <span className="pc-ask">Eliminare?</span>
            <button type="button" className="btn sm danger" onClick={() => { setDel(false); onDelete(); }}>Sì, elimina</button>
            <button type="button" className="btn sm" onClick={() => setDel(false)}>No</button>
          </>
        )}
      </div>
    </li>
  );
}

export default function Home({ protocols, setProtocols, defaultProtocols, libList, plans, onCreate, onOpen, onNextCycle, onDeletePlan, onImportFile, confirm, onGuide, onExercises, plansDirty, onExportFolders, onImportFolders, onEditProtocol, onExportProtocols, onImportProtocols, embed }) {
  const E = !!embed; // dentro il programma unico: il paziente lo sceglie il programma unico, qui si sceglie solo il protocollo
  const ctx = embed && embed.patient;
  const [surname0, setSurname] = useState('');
  const [name0, setName] = useState('');
  const surname = E ? (ctx ? ctx.surname : '') : surname0;
  const name = E ? (ctx ? ctx.name : '') : name0;
  const [date, setDate] = useState(todayIso());
  const [setup, setSetup] = useState({ level: '', weeks: '', deload: '', scale: '' });
  const [vids, setVids] = useState({});
  const [q, setQ] = useState('');
  const [autoDlg, setAutoDlg] = useState(null); // {mode:'plan'|'protocol'|'edit', id?}
  const patCons = usePatientCons(E && ctx ? `${ctx.surname} ${ctx.name}`.trim() : null);
  const fileRef = useRef(null);
  const foldersRef = useRef(null);
  const protoRef = useRef(null);

  const groups = useMemo(() => {
    const m = new Map();
    for (const p of plans) { const k = keyOf(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    const arr = [...m.entries()].map(([k, list]) => ({ k, list: list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || 0) }));
    arr.sort((a, b) => (b.list[0].date || '').localeCompare(a.list[0].date || ''));
    return arr;
  }, [plans]);

  // pazienti già in archivio, anche quelli della parte dieta (stesso browser)
  const known = useMemo(() => {
    const m = new Map();
    for (const { k } of groups) { const [sn, nm] = k.split('|'); if (sn || nm) m.set(`${sn} ${nm}`.trim(), { surname: sn, name: nm }); }
    for (const full of dietPatientNames()) { const key = full.toUpperCase().replace(/\s+/g, ' '); if (!m.has(key)) { const [sn, ...rest] = key.split(' '); m.set(key, { surname: sn, name: rest.join(' ') }); } }
    return [...m.entries()].map(([label, v]) => ({ label, ...v })).sort((a, b) => a.label.localeCompare(b.label, 'it'));
  }, [groups]);
  const pickKnown = (label) => { const c = known.find((x) => x.label === label); if (c) { setSurname(c.surname.charAt(0) + c.surname.slice(1).toLowerCase()); setName(c.name.split(' ').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ')); } };
  const mine = useMemo(() => (ctx ? (groups.find((g) => g.k === `${(ctx.surname || '').trim().toUpperCase()}|${(ctx.name || '').trim().toUpperCase()}`) || { list: [] }).list : []), [groups, ctx]);
  const lastPlan = mine.find((x) => !x.draft) || mine.find((x) => !x.copyOfLast) || mine[0] || null; // l'ultima salvata (o, se nessuna è salvata, l'ultima che non è già una copia in sospeso)
  const missing = defaultProtocols.filter((d) => !protocols.some((p) => p.id === d.id));
  const list = useMemo(() => {
    const t = norm(q).split(/\s+/).filter(Boolean);
    return protocols.filter((p) => t.every((x) => norm(`${p.name} ${p.desc || ''}`).includes(x)));
  }, [protocols, q]);
  const flagsFor = () => (patCons && patCons.train ? (ex) => exerciseFlags(ex, patCons.limits, patCons.conds, patCons.level) : null);
  const who = () => ({ surname: surname.trim(), name: name.trim(), date });
  const useAuto = (a) => onCreate({ auto: normAuto(a), who: who(), setup: {}, flagsOf: flagsFor() });
  const use = (p) => {
    if (p.auto) { // protocollo da parametri: si ricostruisce sul paziente; le impostazioni iniziali compilate hanno la precedenza
      const o = { ...p.auto };
      if (setup.level) o.level = setup.level;
      if (setup.weeks) o.weeks = Number(setup.weeks);
      if (setup.deload) o.deload = setup.deload === 'si';
      if (setup.scale) o.scale = setup.scale;
      useAuto(o);
      return;
    }
    onCreate({ protocol: p, variantId: vids[p.id] || p.variants[0].id, who: who(), setup });
  };
  const baseProto = () => defaultProtocols.find((x) => x.id === 'ul-4') || protocols[0] || defaultProtocols[0];
  const submitAuto = (a, pname) => {
    const d = autoDlg; setAutoDlg(null);
    if (d.mode === 'plan') { useAuto(a); return; }
    const prev = d.mode === 'edit' ? protocols.find((x) => x.id === d.id) : null;
    const np = protocolFromAuto({ base: baseProto(), auto: a, name: pname, libList, id: prev ? prev.id : undefined });
    setProtocols(prev ? protocols.map((x) => (x.id === prev.id ? np : x)) : [...protocols, np]);
  };
  const moveTo = (srcId, dstId) => {
    if (srcId === dstId) return;
    const src = protocols.find((x) => x.id === srcId); if (!src) return;
    const rest = protocols.filter((x) => x.id !== srcId);
    const j = rest.findIndex((x) => x.id === dstId); if (j < 0) return;
    rest.splice(j, 0, src); setProtocols(rest);
  };
  const copyAndEdit = (src) => {
    const c = { ...clone(src), id: uid('prot'), name: `${src.name} (copia)`, desc: `Copia di ${src.name}` };
    delete c.auto;
    setProtocols([...protocols, c]);
    onEditProtocol(c, c.variants[0].id);
  };
  const edit = (p) => (p.auto ? setAutoDlg({ mode: 'edit', id: p.id }) : onEditProtocol(p, vids[p.id] || p.variants[0].id));
  const rename = (p, nm) => setProtocols(protocols.map((x) => (x.id === p.id ? { ...x, name: nm } : x)));
  const del = (p) => setProtocols(protocols.filter((x) => x.id !== p.id));
  const S = (k, v) => setSetup((s) => ({ ...s, [k]: v }));
  const setupN = Object.values(setup).filter(Boolean).length;

  return (
    <div className="home">
      <header className="home-h">
        <div>
          <h1>{E ? (ctx ? 'Nuova scheda di allenamento' : 'Protocolli di allenamento') : 'Schede di allenamento'}</h1>
          <p>{E
            ? (ctx
              ? 'Scegli da quale protocollo partire: la scheda si salva da sola nella cartella del paziente.'
              : 'Modifica, duplica, riordina o aggiungi i protocolli: restano nella tua libreria e li ritrovi per ogni paziente.')
            : 'Scrivi il paziente e la data, poi scegli il protocollo. Ogni scheda si salva da sola: ai controlli usa «Nuova scheda dall\'ultima».'}</p>
        </div>
        <div className="home-actions">
          {!E && <button type="button" className="btn" onClick={onExercises} data-tour="h-exlib"><Icon n="book" s={14} /> Esercizi</button>}
          {!E && <button type="button" className="btn" onClick={onGuide}><Icon n="info" s={14} /> Guida</button>}
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) onImportFile(f); e.target.value = ''; }} />
          {(!E || ctx) && <button type="button" className="btn" onClick={() => fileRef.current && fileRef.current.click()}><Icon n="upload" s={14} /> Importa scheda (.json)</button>}
        </div>
      </header>

      {!E && <div className="callout info wide"><Icon n="info" s={14} /><span><b>Prototipo dimostrativo.</b> Le schede restano solo in questo browser (nessun server). Usa nomi di fantasia: il salvataggio protetto dei dati dei pazienti è previsto nella versione completa.</span></div>}

      {E && ctx && (
        <section className="card visit-ctx" data-tour="h-cliente">
          <div className="vc-row">
            <div className="vc-who">
              <span className="avatar" aria-hidden="true">{initials(ctx.surname, ctx.name)}</span>
              <div>
                <b>{`${ctx.surname} ${ctx.name}`.trim()}</b>
                <span className="muted">{mine.length ? `${mine.length} ${mine.length === 1 ? 'scheda' : 'schede'} già in cartella` : 'Prima scheda di allenamento'}</span>
              </div>
            </div>
            <label className="fld visit-date"><span>Data della scheda</span><input className="inp" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          </div>
          {lastPlan && (
            <div className="visit-found">
              <span>Controllo di routine? Parti dalla scheda del <b>{fmtDate(lastPlan.date)}</b> ({lastPlan.protocolName}): si copia e la aggiorni.</span>
              <button type="button" className="btn primary sm" data-continue onClick={() => onNextCycle(lastPlan.id)}><Icon n="reset" s={13} /> Nuova scheda dall'ultima</button>
            </div>
          )}
        </section>
      )}

      {!E && <section className="card" data-tour="h-cliente">
        <h2><span className="stepn">1</span> Chi è il paziente?</h2>
        {known.length > 0 && (
          <label className="fld known"><span>Paziente già in archivio <small className="sub">(anche dalla parte dieta)</small></span>
            <select className="sel" value="" onChange={(e) => pickKnown(e.target.value)} aria-label="Paziente già in archivio">
              <option value="">Scegli un paziente…</option>
              {known.map((c) => <option key={c.label} value={c.label}>{c.label}</option>)}
            </select>
          </label>
        )}
        <div className="grid3">
          <label className="fld"><span>Cognome</span><input className="inp" value={surname} onChange={(e) => setSurname(e.target.value)} placeholder="es. Rossi" autoComplete="off" /></label>
          <label className="fld"><span>Nome</span><input className="inp" value={name} onChange={(e) => setName(e.target.value)} placeholder="es. Mario" autoComplete="off" /></label>
          <label className="fld"><span>Data della scheda</span><input className="inp" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        </div>
      </section>}

      {(!E || ctx) && (
        <details className="setup-det" data-tour="h-setup">
          <summary>Impostazioni iniziali <small>facoltative{setupN ? ` · ${setupN} scelt${setupN === 1 ? 'a' : 'e'}` : ' · si possono cambiare in ogni momento nella scheda'}</small></summary>
          <div className="grid4">
            <label className="fld"><span>Livello del paziente</span>
              <select className="sel" value={setup.level} onChange={(e) => S('level', e.target.value)}>
                <option value="">Come da protocollo</option>
                {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label} ({v.range[0]}–{v.range[1]} serie/muscolo)</option>)}
              </select>
            </label>
            <label className="fld"><span>Settimane di carico</span>
              <select className="sel" value={setup.weeks} onChange={(e) => S('weeks', e.target.value)}>
                <option value="">Come da protocollo</option>
                {[3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} settimane</option>)}
              </select>
            </label>
            <label className="fld"><span>Settimana di deload</span>
              <select className="sel" value={setup.deload} onChange={(e) => S('deload', e.target.value)}>
                <option value="">Come da protocollo</option><option value="si">Sì, in coda</option><option value="no">No</option>
              </select>
            </label>
            <label className="fld"><span>Scala di sforzo</span>
              <select className="sel" value={setup.scale} onChange={(e) => S('scale', e.target.value)}>
                <option value="">Come da protocollo</option><option value="RIR">RIR (ripetizioni in riserva)</option><option value="RPE">RPE (sforzo percepito)</option>
              </select>
            </label>
          </div>
        </details>
      )}

      <section data-tour="h-proto">
        <div className="sec-row">
          <h2 className="sec-h">{E ? (ctx ? (lastPlan ? 'Oppure parti da un protocollo' : 'Scegli il protocollo') : 'I tuoi protocolli') : <><span className="stepn">2</span> Scegli il protocollo</>}</h2>
          <div className="home-search">
            <Icon n="search" s={15} />
            <input placeholder="Cerca…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca un protocollo" />
          </div>
        </div>
        <ul className="pgrid">
          {list.map((p) => (
            <ProtocolCard
              key={p.id} p={p} vid={vids[p.id] || p.variants[0].id} setVid={(v) => setVids((x) => ({ ...x, [p.id]: v }))}
              showUse={!E || !!ctx} canUse={E ? !!ctx : true} onUse={() => use(p)} onEdit={() => edit(p)}
              onRename={(nm) => rename(p, nm)} onDelete={() => del(p)} onDropOn={(src) => moveTo(src, p.id)}
            />
          ))}
          {!q.trim() && <AddSlot protocols={protocols} onCopy={copyAndEdit} />}
          {!q.trim() && (!E || ctx) && <li className="pcard add auto"><button type="button" onClick={() => setAutoDlg({ mode: 'plan' })} data-auto-open><Icon n="sliders" s={22} /><b>Scheda automatica</b><span>dai parametri: giorni, struttura, volume, attrezzatura</span></button></li>}
          {!q.trim() && <li className="pcard add"><button type="button" onClick={() => setAutoDlg({ mode: 'protocol' })} data-auto-proto><Icon n="sliders" s={22} /><b>Protocollo da parametri</b><span>imposti la logica una volta, vale per ogni paziente</span></button></li>}
        </ul>
        {!list.length && <p className="muted home-empty">Nessun protocollo trovato.</p>}
        <div className="proto-io">
          <button type="button" className="btn sm" data-proto-export onClick={onExportProtocols} title="Salva tutti i protocolli in un file"><Icon n="download" s={13} /> Esporta tutti i protocolli</button>
          <button type="button" className="btn sm" onClick={() => protoRef.current && protoRef.current.click()} title="Carica protocolli da un file esportato"><Icon n="upload" s={13} /> Importa</button>
          <input ref={protoRef} data-io="proto" type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) onImportProtocols(f); e.target.value = ''; }} />
          {missing.length > 0 && <button type="button" className="btn sm" data-restore onClick={() => setProtocols([...protocols, ...clone(missing)])}>Ripristina i {missing.length} protocolli di base</button>}
        </div>
      </section>

      {!E && <section className="card" data-tour="h-recenti">
        <div className="sec-row">
          <h2>Cartelle pazienti <small>{groups.length ? '«Nuova scheda dall\'ultima» parte dall\'ultima salvata' : 'le schede create compaiono qui'}</small></h2>
          <div className="fm-io">
            <button type="button" className="btn sm" onClick={onExportFolders} disabled={!plans.length} title="Salva tutte le schede di tutti i pazienti in un file .json"><Icon n="download" s={13} /> Esporta tutto</button>
            <input ref={foldersRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) onImportFolders(f); e.target.value = ''; }} />
            <button type="button" className="btn sm" onClick={() => foldersRef.current && foldersRef.current.click()} title="Aggiunge le schede di un file esportato: quelle già presenti non vengono toccate"><Icon n="upload" s={13} /> Importa</button>
          </div>
        </div>
        {plans.length > 0 && (plansDirty
          ? <p className="fm-dirty"><Icon n="alert" s={13} /> Schede non ancora esportate: i dati stanno solo in questo browser, salvale in un file.</p>
          : <p className="fm-ok">Tutte le schede sono state esportate.</p>)}
        {groups.length === 0 && <p className="empty">Ancora nessuna scheda salvata. Scrivi il paziente e scegli un protocollo.</p>}
        <div className="folders">
          {groups.slice(0, 12).map(({ k, list: pl }) => {
            const [sn, nm] = k.split('|');
            return (
              <div className="folder" key={k}>
                <div className="fo-h"><Icon n="user" s={16} /><b>{(sn + ' ' + nm).trim() || 'SENZA NOME'}</b><span className="sub">{pl.length} sched{pl.length === 1 ? 'a' : 'e'}</span></div>
                <ul>
                  {pl.slice(0, 4).map((p, i) => (
                    <li key={p.id}>
                      <button type="button" className="fo-open" onClick={() => onOpen(p.id)} title="Apri la scheda"><b>{fmtDate(p.date)}</b><span>{p.protocolName}{p.variant && p.variant !== 'Base' ? ' · ' + p.variant : ''}</span></button>
                      {p.id === (pl.find((x) => !x.draft) || pl.find((x) => !x.copyOfLast) || pl[0]).id && <button type="button" className="btn sm" onClick={() => onNextCycle(p.id)} title="Crea la scheda successiva partendo da questa"><Icon n="reset" s={13} /> Nuova scheda da questa</button>}
                      <Menu trigger={<button type="button" className="iconbtn" aria-label="Azioni scheda"><Icon n="more" s={16} /></button>}>
                        <MenuItem icon="trash" danger onClick={() => confirm({ title: 'Eliminare la scheda?', body: `La scheda del ${fmtDate(p.date)} sarà rimossa da questo browser.`, yes: 'Elimina', onYes: () => onDeletePlan(p.id) })}>Elimina scheda</MenuItem>
                      </Menu>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>}

      {autoDlg && (() => {
        const prev = autoDlg.mode === 'edit' ? protocols.find((x) => x.id === autoDlg.id) : null;
        return <AutoDialog key={autoDlg.mode + (autoDlg.id || '')} mode={autoDlg.mode} initial={prev ? prev.auto : autoDlg.mode === 'plan' ? autoFromCons(patCons) : null} name={prev ? prev.name : ''} who={autoDlg.mode === 'plan' ? `${name}`.trim() : ''} onClose={() => setAutoDlg(null)} onSubmit={submitAuto} />;
      })()}
    </div>
  );
}
