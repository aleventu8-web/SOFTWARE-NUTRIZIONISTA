import React, { useState, useMemo, useRef } from 'react';
import { Icon, Menu, MenuItem, MenuSep, Modal, Seg, Chip, cx } from './ui.jsx';
import { LEVELS, uid, clone } from './engine.js';
import { fmtDate } from './Client.jsx';
import { todayIso, dietPatientNames } from './store.js';
import { EMBED, usePatientCons } from './embed.js';
import { AutoDialog, autoFromCons } from './AutoDialog.jsx';
import { protocolFromAuto, normAuto } from './autoplan.js';
import { exerciseFlags } from '../../src/constraints.js';

const initials = (a, b) => `${(a || '').trim().charAt(0)}${(b || '').trim().charAt(0)}`.toUpperCase();
const keyOf = (p) => `${(p.client.surname || '').trim().toUpperCase()}|${(p.client.name || '').trim().toUpperCase()}`;

function ProtocolCard({ p, idx, count, vid, setVid, onUse, onRename, onDup, onMove, onDelete, onAuto }) {
  const v = p.variants.find((x) => x.id === vid) || p.variants[0];
  const nEx = v.sessions.reduce((a, s) => a + s.blocks.filter((b) => b.type !== 'text').length, 0);
  return (
    <article className="pcard">
      <div className="pc-h">
        <h3>{p.name}{p.auto && <span className="auto-badge" title="Protocollo da parametri: la scheda si costruisce sul paziente">da parametri</span>}</h3>
        <Menu trigger={<button type="button" className="iconbtn" aria-label={`Azioni per ${p.name}`}><Icon n="more" s={16} /></button>}>
          <MenuItem icon="edit" onClick={onRename}>Rinomina</MenuItem>
          {p.auto && <MenuItem icon="sliders" onClick={onAuto}>Parametri…</MenuItem>}
          <MenuItem icon="copy" onClick={onDup}>Duplica</MenuItem>
          <MenuItem icon="arrowUp" disabled={idx === 0} onClick={() => onMove(-1)}>Sposta prima</MenuItem>
          <MenuItem icon="arrowDown" disabled={idx === count - 1} onClick={() => onMove(1)}>Sposta dopo</MenuItem>
          <MenuSep />
          <MenuItem icon="trash" danger onClick={onDelete}>Elimina</MenuItem>
        </Menu>
      </div>
      <p className="pc-d">{p.desc}</p>
      <div className="pc-s">{v.sessions.map((s) => <Chip key={s.id} tone="muscle">{s.name}</Chip>)}</div>
      <div className="pc-m">{v.sessions.length} sedut{v.sessions.length === 1 ? 'a' : 'e'} · {nEx} esercizi/gruppi in totale</div>
      <div className="pc-f">
        {p.variants.length > 1 ? <Seg small label="Variante" value={v.id} onChange={setVid} options={p.variants.map((x) => ({ v: x.id, l: x.label }))} /> : <span />}
        {onUse ? <button type="button" className="btn primary sm" onClick={onUse}>Usa questo <Icon n="right" s={14} /></button> : <span />}
      </div>
    </article>
  );
}

export default function Home({ protocols, setProtocols, defaultProtocols, libList, plans, onCreate, onOpen, onNextCycle, onDeletePlan, onImportFile, confirm, onGuide, onExercises, plansDirty, onExportFolders, onImportFolders, embed }) {
  const E = !!embed; // dentro il programma unico: il cliente lo sceglie il programma unico, qui si sceglie solo il protocollo
  const ctx = embed && embed.patient;
  const [surname0, setSurname] = useState('');
  const [name0, setName] = useState('');
  const surname = E ? (ctx ? ctx.surname : '') : surname0;
  const name = E ? (ctx ? ctx.name : '') : name0;
  const [date, setDate] = useState(todayIso());
  const [setup, setSetup] = useState({ level: '', weeks: '', deload: '', scale: '' });
  const [vids, setVids] = useState({});
  const [dlg, setDlg] = useState(null); // {type:'add'|'rename', ...}
  const [dlgName, setDlgName] = useState('');
  const [dlgFrom, setDlgFrom] = useState('');
  const [autoDlg, setAutoDlg] = useState(null); // {mode:'plan'|'protocol'|'edit', id?}
  const patCons = usePatientCons(E && ctx ? `${ctx.surname} ${ctx.name}`.trim() : null);
  const fileRef = useRef(null);
  const foldersRef = useRef(null);

  const groups = useMemo(() => {
    const m = new Map();
    for (const p of plans) { const k = keyOf(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    const arr = [...m.entries()].map(([k, list]) => ({ k, list: list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || 0) }));
    arr.sort((a, b) => (b.list[0].date || '').localeCompare(a.list[0].date || ''));
    return arr;
  }, [plans]);

  // clienti già in archivio, anche quelli della parte dieta (stesso browser)
  const known = useMemo(() => {
    const m = new Map();
    for (const { k } of groups) { const [sn, nm] = k.split('|'); if (sn || nm) m.set(`${sn} ${nm}`.trim(), { surname: sn, name: nm }); }
    for (const full of dietPatientNames()) { const key = full.toUpperCase().replace(/\s+/g, ' '); if (!m.has(key)) { const [sn, ...rest] = key.split(' '); m.set(key, { surname: sn, name: rest.join(' ') }); } }
    return [...m.entries()].map(([label, v]) => ({ label, ...v })).sort((a, b) => a.label.localeCompare(b.label, 'it'));
  }, [groups]);
  const pickKnown = (label) => { const c = known.find((x) => x.label === label); if (c) { setSurname(c.surname.charAt(0) + c.surname.slice(1).toLowerCase()); setName(c.name.split(' ').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ')); } };
  const mine = useMemo(() => (ctx ? (groups.find((g) => g.k === `${(ctx.surname || '').trim().toUpperCase()}|${(ctx.name || '').trim().toUpperCase()}`) || { list: [] }).list : []), [groups, ctx]);
  const lastPlan = mine[0] || null;
  const missing = defaultProtocols.filter((d) => !protocols.some((p) => p.id === d.id));
  const flagsFor = () => (patCons && patCons.train ? (ex) => exerciseFlags(ex, patCons.limits, patCons.conds, patCons.level) : null);
  const useAuto = (a) => onCreate({ auto: normAuto(a), who: { surname: surname.trim(), name: name.trim(), date }, setup: {}, flagsOf: flagsFor() });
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
    onCreate({ protocol: p, variantId: vids[p.id] || p.variants[0].id, who: { surname: surname.trim(), name: name.trim(), date }, setup });
  };
  const baseProto = () => defaultProtocols.find((x) => x.id === 'ul-4') || protocols[0] || defaultProtocols[0];
  const submitAuto = (a, pname) => {
    const d = autoDlg; setAutoDlg(null);
    if (d.mode === 'plan') { useAuto(a); return; }
    const prev = d.mode === 'edit' ? protocols.find((x) => x.id === d.id) : null;
    const np = protocolFromAuto({ base: baseProto(), auto: a, name: pname, libList, id: prev ? prev.id : undefined });
    setProtocols(prev ? protocols.map((x) => (x.id === prev.id ? np : x)) : [...protocols, np]);
  };
  const move = (i, dir) => { const j = i + dir; if (j < 0 || j >= protocols.length) return; const a = [...protocols]; [a[i], a[j]] = [a[j], a[i]]; setProtocols(a); };
  const dup = (p) => { const c = { ...clone(p), id: uid('prot'), name: p.name + ' (copia)' }; const i = protocols.findIndex((x) => x.id === p.id); const a = [...protocols]; a.splice(i + 1, 0, c); setProtocols(a); };
  const del = (p) => confirm({ title: 'Eliminare il protocollo?', body: `«${p.name}» sparisce dalla tua libreria. Le schede già create non cambiano.`, yes: 'Elimina', onYes: () => setProtocols(protocols.filter((x) => x.id !== p.id)) });
  const openAdd = () => { setDlgName(''); setDlgFrom(protocols[0] ? protocols[0].id : ''); setDlg({ type: 'add' }); };
  const openRename = (p) => { setDlgName(p.name); setDlg({ type: 'rename', id: p.id }); };
  const submitDlg = () => {
    const nm = dlgName.trim(); if (!nm) return;
    if (dlg.type === 'add') {
      const src = protocols.find((x) => x.id === dlgFrom) || protocols[0];
      if (src) setProtocols([...protocols, { ...clone(src), id: uid('prot'), name: nm, desc: `Copia di ${src.name}` }]);
    } else setProtocols(protocols.map((x) => (x.id === dlg.id ? { ...x, name: nm } : x)));
    setDlg(null);
  };
  const S = (k, v) => setSetup((s) => ({ ...s, [k]: v }));

  return (
    <div className="home">
      <header className="home-h">
        <div>
          <h1>{E ? (ctx ? 'Nuova scheda di allenamento' : 'Protocolli di allenamento') : 'Schede di allenamento'}</h1>
          <p>{E
            ? (ctx
              ? 'Scegli da quale protocollo partire: la scheda si salva da sola nella cartella del paziente.'
              : 'Modifica, duplica, riordina o aggiungi i protocolli: restano nella tua libreria e li ritrovi per ogni paziente.')
            : 'Scegli un protocollo, adattalo al cliente e consegna una scheda pulita.'}</p>
        </div>
        <div className="home-actions">
          {!E && <button type="button" className="btn" onClick={onExercises} data-tour="h-exlib"><Icon n="book" s={14} /> Esercizi</button>}
          {!E && <button type="button" className="btn" onClick={onGuide}><Icon n="info" s={14} /> Guida</button>}
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) onImportFile(f); e.target.value = ''; }} />
          {(!E || ctx) && <button type="button" className="btn" onClick={() => fileRef.current && fileRef.current.click()}><Icon n="upload" s={14} /> Importa scheda (.json)</button>}
        </div>
      </header>

      {!E && <div className="callout info wide"><Icon n="info" s={14} /><span><b>Prototipo dimostrativo.</b> Le schede restano solo in questo browser (nessun server). Usa nomi di fantasia: il salvataggio protetto dei dati dei clienti è previsto nella versione completa.</span></div>}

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
              <span>Controllo di routine? Riparti dalla scheda del <b>{fmtDate(lastPlan.date)}</b> ({lastPlan.protocolName}): si copia e la aggiorni.</span>
              <button type="button" className="btn primary sm" data-continue onClick={() => onNextCycle(lastPlan.id)}><Icon n="reset" s={13} /> Ciclo successivo</button>
            </div>
          )}
        </section>
      )}

      {!E && <section className="card" data-tour="h-cliente">
        <h2><span className="stepn">1</span> Cliente e data</h2>
        {known.length > 0 && (
          <label className="fld known"><span>Cliente già in archivio <small className="sub">(anche dalla parte dieta)</small></span>
            <select className="sel" value="" onChange={(e) => pickKnown(e.target.value)} aria-label="Cliente già in archivio">
              <option value="">Scegli un cliente…</option>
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

      {(!E || ctx) && <section className="card" data-tour="h-setup">
        <h2>{!E && <span className="stepn">2</span>} Impostazioni iniziali <small>facoltative · si possono cambiare in ogni momento nel piano</small></h2>
        <div className="grid4">
          <label className="fld"><span>Livello del cliente</span>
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
          <label className="fld"><span>Scala di intensità</span>
            <select className="sel" value={setup.scale} onChange={(e) => S('scale', e.target.value)}>
              <option value="">Come da protocollo</option><option value="RIR">RIR (ripetizioni in riserva)</option><option value="RPE">RPE (sforzo percepito)</option>
            </select>
          </label>
        </div>
      </section>}

      <section data-tour="h-proto">
        <h2 className="sec-h">{E ? (ctx ? 'Protocollo' : 'I tuoi protocolli') : <><span className="stepn">3</span> Protocollo</>}</h2>
        <div className="pgrid">
          {protocols.map((p, i) => (
            <ProtocolCard key={p.id} p={p} idx={i} count={protocols.length} vid={vids[p.id] || p.variants[0].id} setVid={(v) => setVids((x) => ({ ...x, [p.id]: v }))}
              onUse={E && !ctx ? null : () => use(p)} onAuto={() => setAutoDlg({ mode: 'edit', id: p.id })} onRename={() => openRename(p)} onDup={() => dup(p)} onMove={(d) => move(i, d)} onDelete={() => del(p)} />
          ))}
          {(!E || ctx) && <button type="button" className="pcard add auto" onClick={() => setAutoDlg({ mode: 'plan' })} data-auto-open><Icon n="sliders" s={22} /><b>Scheda automatica</b><span>dai parametri: giorni, struttura, volume, attrezzatura</span></button>}
          <button type="button" className="pcard add" onClick={() => setAutoDlg({ mode: 'protocol' })} data-auto-proto><Icon n="sliders" s={22} /><b>Protocollo da parametri</b><span>imposti la logica una volta, vale per ogni paziente</span></button>
          <button type="button" className="pcard add" onClick={openAdd}><Icon n="plus" s={22} /><b>Aggiungi protocollo</b><span>copia uno esistente e personalizzalo</span></button>
        </div>
        {missing.length > 0 && (
          <p className="hint small restore">Mancano {missing.length} protocolli di base. <button type="button" className="link" onClick={() => setProtocols([...protocols, ...clone(missing)])}>Ripristina</button></p>
        )}
      </section>

      {!E && <section className="card" data-tour="h-recenti">
        <div className="sec-row">
          <h2>Clienti recenti <small>{groups.length ? 'riparti dall\'ultima scheda salvata' : 'le schede create compaiono qui'}</small></h2>
          <div className="fm-io">
            <button type="button" className="btn sm" onClick={onExportFolders} disabled={!plans.length} title="Salva tutte le schede di tutti i clienti in un file .json"><Icon n="download" s={13} /> Esporta tutte le schede</button>
            <input ref={foldersRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) onImportFolders(f); e.target.value = ''; }} />
            <button type="button" className="btn sm" onClick={() => foldersRef.current && foldersRef.current.click()} title="Aggiunge le schede di un file esportato: quelle già presenti non vengono toccate"><Icon n="upload" s={13} /> Importa schede</button>
          </div>
        </div>
        {plans.length > 0 && (plansDirty
          ? <p className="fm-dirty"><Icon n="alert" s={13} /> Schede non ancora esportate: i dati stanno solo in questo browser, salvale in un file.</p>
          : <p className="fm-ok">Tutte le schede sono state esportate.</p>)}
        {groups.length === 0 && <p className="empty">Ancora nessuna scheda salvata. Compila i passaggi qui sopra e scegli un protocollo.</p>}
        <div className="folders">
          {groups.slice(0, 12).map(({ k, list }) => {
            const [sn, nm] = k.split('|');
            return (
              <div className="folder" key={k}>
                <div className="fo-h"><Icon n="user" s={16} /><b>{(sn + ' ' + nm).trim() || 'SENZA NOME'}</b><span className="sub">{list.length} sched{list.length === 1 ? 'a' : 'e'}</span></div>
                <ul>
                  {list.slice(0, 4).map((p, i) => (
                    <li key={p.id}>
                      <button type="button" className="fo-open" onClick={() => onOpen(p.id)} title="Apri la scheda"><b>{fmtDate(p.date)}</b><span>{p.protocolName}{p.variant && p.variant !== 'Base' ? ' · ' + p.variant : ''}</span></button>
                      {i === 0 && <button type="button" className="btn sm" onClick={() => onNextCycle(p.id)} title="Crea la scheda successiva partendo da questa"><Icon n="reset" s={13} /> Ciclo successivo</button>}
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

      {dlg && (
        <Modal title={dlg.type === 'add' ? 'Nuovo protocollo' : 'Rinomina protocollo'} onClose={() => setDlg(null)}
          foot={<><button type="button" className="btn" onClick={() => setDlg(null)}>Annulla</button><button type="button" className="btn primary" disabled={!dlgName.trim()} onClick={submitDlg}>{dlg.type === 'add' ? 'Crea' : 'Salva'}</button></>}>
          <label className="fld"><span>Nome</span><input className="inp" autoFocus value={dlgName} onChange={(e) => setDlgName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitDlg(); }} placeholder="es. Upper/Lower con priorità spalle" /></label>
          {dlg.type === 'add' && (
            <label className="fld" style={{ marginTop: 12 }}><span>Parti da una copia di</span>
              <select className="sel" value={dlgFrom} onChange={(e) => setDlgFrom(e.target.value)}>{protocols.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
          )}
        </Modal>
      )}
    </div>
  );
}
