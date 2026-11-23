import React, { useState, useMemo, useRef } from 'react';
import { Icon, Menu, MenuItem, MenuSep, Modal, Seg, Chip, cx } from './ui.jsx';
import { LEVELS, uid, clone } from './engine.js';
import { fmtDate } from './Client.jsx';
import { todayIso } from './store.js';

const keyOf = (p) => `${(p.client.surname || '').trim().toUpperCase()}|${(p.client.name || '').trim().toUpperCase()}`;

function ProtocolCard({ p, idx, count, vid, setVid, onUse, onRename, onDup, onMove, onDelete }) {
  const v = p.variants.find((x) => x.id === vid) || p.variants[0];
  const nEx = v.sessions.reduce((a, s) => a + s.blocks.filter((b) => b.type !== 'text').length, 0);
  return (
    <article className="pcard">
      <div className="pc-h">
        <h3>{p.name}</h3>
        <Menu trigger={<button type="button" className="iconbtn" aria-label={`Azioni per ${p.name}`}><Icon n="more" s={16} /></button>}>
          <MenuItem icon="edit" onClick={onRename}>Rinomina</MenuItem>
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
        <button type="button" className="btn primary sm" onClick={onUse}>Usa questo <Icon n="right" s={14} /></button>
      </div>
    </article>
  );
}

export default function Home({ protocols, setProtocols, defaultProtocols, plans, onCreate, onOpen, onNextCycle, onDeletePlan, onImportFile, confirm, onGuide }) {
  const [surname, setSurname] = useState('');
  const [name, setName] = useState('');
  const [date, setDate] = useState(todayIso());
  const [setup, setSetup] = useState({ level: '', weeks: '', deload: '', scale: '' });
  const [vids, setVids] = useState({});
  const [dlg, setDlg] = useState(null); // {type:'add'|'rename', ...}
  const [dlgName, setDlgName] = useState('');
  const [dlgFrom, setDlgFrom] = useState('');
  const fileRef = useRef(null);

  const groups = useMemo(() => {
    const m = new Map();
    for (const p of plans) { const k = keyOf(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    const arr = [...m.entries()].map(([k, list]) => ({ k, list: list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || 0) }));
    arr.sort((a, b) => (b.list[0].date || '').localeCompare(a.list[0].date || ''));
    return arr;
  }, [plans]);

  const missing = defaultProtocols.filter((d) => !protocols.some((p) => p.id === d.id));
  const use = (p) => onCreate({ protocol: p, variantId: vids[p.id] || p.variants[0].id, who: { surname: surname.trim(), name: name.trim(), date }, setup });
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
          <h1>Schede di allenamento</h1>
          <p>Scegli un protocollo, adattalo al cliente e consegna una scheda pulita.</p>
        </div>
        <div className="home-actions">
          <button type="button" className="btn" onClick={onGuide}><Icon n="info" s={14} /> Guida</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) onImportFile(f); e.target.value = ''; }} />
          <button type="button" className="btn" onClick={() => fileRef.current && fileRef.current.click()}><Icon n="upload" s={14} /> Importa scheda (.json)</button>
        </div>
      </header>

      <div className="callout info wide"><Icon n="info" s={14} /><span><b>Prototipo dimostrativo.</b> Le schede restano solo in questo browser (nessun server). Usa nomi di fantasia: il salvataggio protetto dei dati dei clienti è previsto nella versione completa.</span></div>

      <section className="card" data-tour="h-cliente">
        <h2><span className="stepn">1</span> Cliente e data</h2>
        <div className="grid3">
          <label className="fld"><span>Cognome</span><input className="inp" value={surname} onChange={(e) => setSurname(e.target.value)} placeholder="es. Rossi" autoComplete="off" /></label>
          <label className="fld"><span>Nome</span><input className="inp" value={name} onChange={(e) => setName(e.target.value)} placeholder="es. Mario" autoComplete="off" /></label>
          <label className="fld"><span>Data della scheda</span><input className="inp" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        </div>
      </section>

      <section className="card" data-tour="h-setup">
        <h2><span className="stepn">2</span> Impostazioni iniziali <small>facoltative · si possono cambiare in ogni momento nel piano</small></h2>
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
      </section>

      <section data-tour="h-proto">
        <h2 className="sec-h"><span className="stepn">3</span> Protocollo</h2>
        <div className="pgrid">
          {protocols.map((p, i) => (
            <ProtocolCard key={p.id} p={p} idx={i} count={protocols.length} vid={vids[p.id] || p.variants[0].id} setVid={(v) => setVids((x) => ({ ...x, [p.id]: v }))}
              onUse={() => use(p)} onRename={() => openRename(p)} onDup={() => dup(p)} onMove={(d) => move(i, d)} onDelete={() => del(p)} />
          ))}
          <button type="button" className="pcard add" onClick={openAdd}><Icon n="plus" s={22} /><b>Aggiungi protocollo</b><span>copia uno esistente e personalizzalo</span></button>
        </div>
        {missing.length > 0 && (
          <p className="hint small restore">Mancano {missing.length} protocolli di base. <button type="button" className="link" onClick={() => setProtocols([...protocols, ...clone(missing)])}>Ripristina</button></p>
        )}
      </section>

      <section className="card" data-tour="h-recenti">
        <h2>Clienti recenti <small>{groups.length ? 'riparti dall\'ultima scheda salvata' : 'le schede create compaiono qui'}</small></h2>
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
      </section>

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
