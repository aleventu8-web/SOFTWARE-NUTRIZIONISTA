import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Icon, Modal, Chip, cx } from './ui.jsx';
import { MUSCLES, MUSCLE_LABEL, SPEC_GROUPS, SPEC_LABEL, uid } from './engine.js';
import { Thumb } from './ExImg.jsx';

const CATS = [
  ['tutti', 'Tutti'], ['petto', 'Petto'], ['dorso', 'Dorso'], ['spalle', 'Spalle'], ['bicipiti', 'Bicipiti'], ['tricipiti', 'Tricipiti'],
  ['gambe', 'Gambe'], ['glutei', 'Glutei'], ['polpacci', 'Polpacci'], ['addome', 'Addome'], ['altro', 'Altro'],
];
const MAIN = new Set(CATS.map((c) => c[0]));
const catOf = (e) => (MAIN.has(e.cat) ? e.cat : 'altro');
const CAT_OPTIONS = ['petto', 'dorso', 'spalle', 'bicipiti', 'tricipiti', 'gambe', 'glutei', 'polpacci', 'addome', 'trapezi', 'avambracci', 'adduttori', 'cardio', 'condizionamento', 'mobilità'];
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function ExForm({ initial, profiles, onSave, onCancel }) {
  const [e, setE] = useState(initial);
  const tog = (key, m) => setE((x) => ({ ...x, [key]: x[key].includes(m) ? x[key].filter((y) => y !== m) : [...x[key], m] }));
  const ok = e.name.trim().length > 1;
  return (
    <div className="exform">
      <div className="nfield"><label>Nome dell'esercizio</label><input className="inp" value={e.name} onChange={(ev) => setE({ ...e, name: ev.target.value })} autoFocus placeholder="Es. Panca piana con manubri" /></div>
      <div className="grid2">
        <div className="nfield"><label>Categoria</label><select className="sel" value={e.cat} onChange={(ev) => setE({ ...e, cat: ev.target.value })}>{CAT_OPTIONS.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}</select></div>
        <div className="nfield"><label>Ruolo predefinito</label><select className="sel" value={profiles.some((p) => p.id === e.role) ? e.role : profiles[0].id} onChange={(ev) => setE({ ...e, role: ev.target.value })}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      </div>
      <div className="nfield"><label>Muscoli principali <span className="sub">(contano come serie piena)</span></label><div className="chips">{MUSCLES.map((m) => <Chip key={m.id} tone="sel" on={e.p.includes(m.id)} onClick={() => tog('p', m.id)}>{m.label}</Chip>)}</div></div>
      <div className="nfield"><label>Sinergisti <span className="sub">(contano in parte nel volume frazionato)</span></label><div className="chips">{MUSCLES.map((m) => <Chip key={m.id} tone="sel" on={e.s.includes(m.id)} onClick={() => tog('s', m.id)}>{m.label}</Chip>)}</div></div>
      <div className="grid2">
        <div className="nfield"><label>Gruppo per le specializzazioni</label><select className="sel" value={e.spec || ''} onChange={(ev) => setE({ ...e, spec: ev.target.value || null })}><option value="">— nessuno —</option>{SPEC_GROUPS.map((g) => <option key={g} value={g}>{SPEC_LABEL[g]}</option>)}</select></div>
        <div className="nfield"><label>Monolaterale</label><select className="sel" value={e.uni || ''} onChange={(ev) => setE({ ...e, uni: ev.target.value || false })}><option value="">No</option><option value="gamba">Sì — per ogni gamba</option><option value="braccio">Sì — per ogni braccio</option></select></div>
      </div>
      <div className="nfield"><label>Link video / dimostrazione <span className="sub">(facoltativo)</span></label><input className="inp" value={e.media || ''} onChange={(ev) => setE({ ...e, media: ev.target.value })} placeholder="https://…" /></div>
      <div className="form-actions"><button type="button" className="btn" onClick={onCancel}>Annulla</button><button type="button" className="btn primary" disabled={!ok} onClick={() => onSave({ ...e, name: e.name.trim() })}>Salva in libreria</button></div>
    </div>
  );
}

export default function Picker({ spec, exercises, profiles, onClose, onAdd, onUpdate }) {
  const { title, current, onPick, scopeInfo } = spec;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('tutti');
  const [scope, setScope] = useState('block');
  const [form, setForm] = useState(null); // null | {mode:'new'|'edit', ex}
  const inp = useRef(null);
  useEffect(() => { if (inp.current) inp.current.focus(); }, []);
  const list = useMemo(() => {
    const nq = norm(q).trim();
    return exercises.filter((e) => (cat === 'tutti' || catOf(e) === cat) && (!nq || norm(e.name).includes(nq) || norm(e.alias).includes(nq) || (e.p || []).some((m) => norm(MUSCLE_LABEL[m]).includes(nq))));
  }, [exercises, q, cat]);
  const pick = (id, ex) => { onPick(id, scope, ex); onClose(); };
  const defRole = (profiles.find((p) => p.id === 'sec812') || profiles[0]).id;
  const blank = { id: uid('ex'), name: q.trim(), alias: '', cat: cat === 'tutti' || cat === 'altro' ? 'petto' : cat, p: [], s: [], spec: null, uni: false, role: defRole, media: '' };
  return (
    <Modal title={form ? (form.mode === 'new' ? 'Nuovo esercizio' : 'Modifica esercizio') : title} onClose={onClose} wide>
      {form ? (
        <ExForm initial={form.ex} profiles={profiles} onCancel={() => setForm(null)} onSave={(ex) => { if (form.mode === 'new') { onAdd(ex); pick(ex.id, ex); } else { onUpdate(ex); setForm(null); } }} />
      ) : (
        <>
          <div className="psearch"><Icon n="search" s={16} /><input ref={inp} className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca per nome o muscolo (es. «panca», «glutei»)…" aria-label="Cerca esercizio" onKeyDown={(e) => { if (e.key === 'Enter' && list.length) pick(list[0].id); }} /></div>
          <div className="chips cats">{CATS.map(([k, l]) => <Chip key={k} tone="sel" on={cat === k} onClick={() => setCat(k)}>{l}</Chip>)}</div>
          {scopeInfo && !scopeInfo.deload && (
            <div className="scope" role="radiogroup" aria-label="Dove applicare la sostituzione">
              <label className="chk"><input type="radio" name="scope" checked={scope === 'block'} onChange={() => setScope('block')} /> {scopeInfo.variant === 1 ? 'Per tutto il 2° blocco di settimane' : 'Per tutto il 1° blocco di settimane (e il deload)'}</label>
              <label className="chk"><input type="radio" name="scope" checked={scope === 'week'} onChange={() => setScope('week')} /> Solo {scopeInfo.label}</label>
            </div>
          )}
          <ul className="plist" role="listbox" aria-label="Esercizi">
            {list.map((e) => (
              <li key={e.id} className={cx(e.id === current && 'cur')}>
                <button type="button" className="pitem" role="option" aria-selected={e.id === current} onClick={() => pick(e.id)}>
                  <Thumb id={e.id} size={36} ph />
                  <b>{e.name}</b>{e.alias && <i className="alias">{e.alias}</i>}
                  <span className="chips">{(e.p || []).map((m) => <Chip key={m} tone="muscle">{MUSCLE_LABEL[m]}</Chip>)}{e.uni && <Chip tone="uni">monolaterale</Chip>}</span>
                </button>
                <button type="button" className="iconbtn" aria-label={`Modifica ${e.name}`} title="Modifica muscoli e impostazioni" onClick={() => setForm({ mode: 'edit', ex: { ...e, p: [...(e.p || [])], s: [...(e.s || [])] } })}><Icon n="edit" s={14} /></button>
              </li>
            ))}
            {list.length === 0 && <li className="empty">Nessun esercizio trovato.</li>}
          </ul>
          <div className="pfoot"><button type="button" className="btn" onClick={() => setForm({ mode: 'new', ex: blank })}><Icon n="plus" s={14} /> Crea nuovo esercizio{q.trim() ? ` «${q.trim()}»` : ''}</button></div>
        </>
      )}
    </Modal>
  );
}
