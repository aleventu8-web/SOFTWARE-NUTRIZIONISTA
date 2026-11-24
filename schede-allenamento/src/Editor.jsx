import React, { useState, useMemo } from 'react';
import { Icon, Menu, MenuItem, MenuSep, Cell, TextCommit, Chip, cx } from './ui.jsx';
import { Thumb } from './ExImg.jsx';
import { extraSession } from './autoplan.js';
import { useCons, FlagChip, ConsBar } from './cons.jsx';
import { useLifts, LogPanel, logSummary } from './Lifts.jsx';
import { getEntry } from '../../src/lifts.js';
import {
  fmtRange, fmtRest, fmtRir, parseRange, parseRest, parseRir, sameRange, weekInfo, weekList,
  MUSCLE_LABEL, newExBlock, newGroup, newTextBlock, weekVolume,
} from './engine.js';

const TIERS = ['Principale', 'Secondario', 'Isolamento', 'Core'];
export const defaultSetsFor = (role) => (String(role).startsWith('pri') ? 3 : role === 'core' ? 1 : 2);

function RoleSelect({ plan, value, onChange }) {
  const other = plan.profiles.filter((p) => !TIERS.includes(p.tier));
  return (
    <select className="rolesel" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Ruolo: profilo di progressione" title="Ruolo = profilo di progressione (onda di reps, recuperi e RIR)">
      {TIERS.map((t) => {
        const ps = plan.profiles.filter((p) => p.tier === t);
        return ps.length ? <optgroup key={t} label={t}>{ps.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup> : null;
      })}
      {other.length ? <optgroup label="Altro">{other.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup> : null}
    </select>
  );
}

function NotesEditor({ row, block, itemId, w, dispatch, weekLabel }) {
  const target = itemId ? block.items.find((i) => i.id === itemId) : block;
  const wn = (target.weekNote && target.weekNote[w]) || '';
  const autos = row.noteParts.filter((p) => p.k === 'spec' || p.k === 'uni');
  return (
    <div className="notes">
      <div className="nfield">
        <label>Nota per il cliente <span className="sub">(tutte le settimane)</span></label>
        <TextCommit value={target.noteClient} rows={2} placeholder="Es. indicazioni tecniche, regole generali…" onCommit={(t) => dispatch({ type: 'block.set', id: block.id, itemId, patch: { noteClient: t } })} />
      </div>
      {!itemId && (
        <div className="nfield">
          <label>Nota per il cliente <span className="sub">solo {weekLabel}</span></label>
          <TextCommit value={wn} rows={2} placeholder="Es. Esercizio guida: aumenta il carico quando…" onCommit={(t) => dispatch({ type: 'block.weekNote', id: block.id, w, text: t })} />
        </div>
      )}
      <div className="nfield coach">
        <label><Icon n="lock" s={12} /> Appunto tecnico <span className="sub">(privato: non compare nella scheda cliente)</span></label>
        <TextCommit value={target.noteCoach} rows={2} placeholder="Es. regressione se dolore alla spalla, carico dell'ultimo ciclo…" onCommit={(t) => dispatch({ type: 'block.set', id: block.id, itemId, patch: { noteCoach: t } })} />
      </div>
      {autos.length > 0 && !itemId && (
        <div className="autos">
          <span className="sub">Note automatiche:</span> {autos.map((a) => <Chip key={a.k} tone="auto">{a.text}</Chip>)}
          <button type="button" className="link" onClick={() => dispatch({ type: 'block.over', id: block.id, w, field: 'autoOff', value: row.autoOff ? null : true })}>
            {row.autoOff ? 'Riattiva' : `Nascondi in ${weekLabel}`}
          </button>
        </div>
      )}
    </div>
  );
}

function ExRow({ row, block, itemId, w, plan, dispatch, openPicker, hi, dragProps, inGroup, groupMenu, idxMenu, sessionId, planned }) {
  const [openNote, setOpenNote] = useState(false);
  const [openLog, setOpenLog] = useState(false);
  const lifts = useLifts();
  const logKey = (itemId ? `${block.id}:${itemId}` : block.id) + (row.exId ? `@${row.exId}` : ''); // con l'esercizio: se in seguito lo cambi, quanto scritto resta all'esercizio svolto
  const logged = lifts && sessionId ? getEntry(plan.log, w, sessionId, logKey) : null;
  const scale = plan.params.scale;
  const info = weekInfo(plan.params, w);
  const base = { id: block.id, itemId, w };
  const setCell = (field, val) => {
    const gen = row.gen[field];
    const eq = field === 'sets' ? gen === val : sameRange(gen, val);
    dispatch({ type: 'block.over', ...base, field, value: eq ? null : val });
  };
  const resetCell = (field) => dispatch({ type: 'block.over', ...base, field, value: null });
  const hl = hi && (row.p.includes(hi) || row.s.includes(hi));
  const dim = hi && !hl;
  const hasNote = !!row.noteClient; const hasCoach = !!row.noteCoach;
  const weekLabel = info.label;
  const pickEx = () => openPicker({
    title: inGroup ? 'Scegli esercizio' : 'Sostituisci esercizio', current: row.exId, scopeInfo: { label: weekLabel, variant: info.variant, deload: info.deload },
    onPick: (exId, scope) => dispatch({ type: 'block.exchange', id: block.id, itemId, exId, w, scope }),
  });
  const cons = useCons();
  const flags = cons && row.name ? cons.flagsOf(row) : [];
  const variantBadge = !row.exOv && ((itemId ? block.items.find((i) => i.id === itemId) : block).exId2) ? (info.variant === 1 ? 'B' : 'A') : null;
  return (
    <div className={cx('row', inGroup && 'in-group', hl && 'hl', dim && 'dim', openNote && 'open')}>
      <div className="row-main">
        <div className="c-grip">{dragProps ? <span className="grip" {...dragProps} title="Trascina per riordinare o spostare in un'altra seduta" aria-label="Trascina"><Icon n="grip" s={16} /></span> : null}</div>
        <div className="c-lab">{row.label}</div>
        <div className="c-name">
          <div className="nm-wrap">
            <Thumb id={row.exId} size={44} ph zoom name={row.name} />
            <div className="nm-body">
              <button type="button" className={cx('nm', !row.name && 'empty')} onClick={pickEx} title="Clic per sostituire l'esercizio">{row.name || 'Scegli esercizio…'}</button>
              <div className="meta">
                <FlagChip flags={flags} onClick={pickEx} />
                <RoleSelect plan={plan} value={row.role} onChange={(v) => dispatch({ type: 'block.set', id: block.id, itemId, patch: { role: v } })} />
                {row.p.map((m) => <Chip key={m} tone="muscle">{MUSCLE_LABEL[m]}</Chip>)}
                {variantBadge && <Chip tone="var" title={variantBadge === 'B' ? 'Variante del 2° blocco di settimane' : 'Esercizio del 1° blocco di settimane (anche nel deload)'}>Blocco {variantBadge === 'B' ? '2' : '1'}</Chip>}
                {row.exOv && <Chip tone="ovc" title="Esercizio diverso solo in questa settimana">solo {weekLabel}</Chip>}
                {row.uni && <Chip tone="uni">monolaterale</Chip>}
                {lifts && sessionId && row.name && <Chip tone="logchip" on={!!logged || openLog} onClick={() => setOpenLog((o) => !o)} title="Registra i kg e le ripetizioni svolti, serie per serie"><span data-log-btn style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Icon n="dumbbell" s={11} /> {logged ? logSummary(logged) : 'Carichi'}</span></Chip>}
                {row.spec && row.noteParts.some((p) => p.k === 'spec') && <Chip tone="spec">specializzazione</Chip>}
              </div>
            </div>
          </div>
        </div>
        <div className="c-sets" data-l="Serie">
          {inGroup ? <span className="dash">—</span> : (
            <Cell w={48} label="Serie" text={String(row.sets)} ov={row.ov.sets} parse={(s) => { const n = parseInt(s, 10); return n >= 1 && n <= 30 ? n : null; }} onCommit={(v) => setCell('sets', v)} onReset={() => resetCell('sets')} inputMode="numeric" title={row.ov.sets ? `Eccezione (profilo: ${row.gen.sets})` : 'Numero di serie'} />
          )}
        </div>
        <div className="c-reps" data-l="Reps"><Cell w={76} label="Ripetizioni" text={fmtRange(row.reps)} ov={row.ov.reps} parse={parseRange} onCommit={(v) => setCell('reps', v)} onReset={() => resetCell('reps')} title={row.ov.reps ? `Eccezione (profilo: ${fmtRange(row.gen.reps)})` : 'Range di ripetizioni'} /></div>
        <div className="c-rest" data-l="Recupero">
          {inGroup ? <span className="dash">—</span> : <Cell w={84} label="Recupero" text={fmtRest(row.rest)} ov={row.ov.rest} parse={parseRest} onCommit={(v) => setCell('rest', v)} onReset={() => resetCell('rest')} title={row.ov.rest ? `Eccezione (profilo: ${fmtRest(row.gen.rest)})` : 'Recupero tra le serie'} />}
        </div>
        <div className="c-rir" data-l={scale}><Cell w={64} label={scale} text={fmtRir(row.rir, scale)} ov={row.ov.rir} parse={(s) => parseRir(s, scale)} onCommit={(v) => setCell('rir', v)} onReset={() => resetCell('rir')} title={row.ov.rir ? `Eccezione (profilo: ${fmtRir(row.gen.rir, scale)})` : scale === 'RIR' ? 'Ripetizioni in riserva' : 'Sforzo percepito (RPE)'} /></div>
        <div className="c-act">
          <button type="button" className={cx('iconbtn', (hasNote || hasCoach) && 'has')} onClick={() => setOpenNote((o) => !o)} aria-expanded={openNote} aria-label="Note" title="Note cliente / appunti coach">
            <Icon n={hasCoach && !hasNote ? 'lock' : 'note'} s={15} />{(hasNote || hasCoach) && <i className={cx('dot', hasCoach && 'coach')} />}
          </button>
          <Menu trigger={<button type="button" className="iconbtn" aria-label="Altre azioni"><Icon n="more" s={16} /></button>}>
            {!inGroup && <>
              <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>Duplica</MenuItem>
              <MenuItem icon="arrowUp" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: -1 })}>Sposta su</MenuItem>
              <MenuItem icon="arrowDown" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: 1 })}>Sposta giù</MenuItem>
              {idxMenu}
              <MenuItem icon="merge" onClick={() => dispatch({ type: 'group.make', id: block.id })}>Superserie con l'esercizio successivo</MenuItem>
              <MenuSep />
            </>}
            <MenuItem icon="search" onClick={pickEx}>Sostituisci esercizio…</MenuItem>
            {inGroup && groupMenu}
            {!inGroup && <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>Elimina</MenuItem>}
          </Menu>
        </div>
      </div>
      {openNote && <NotesEditor row={row} block={block} itemId={itemId} w={w} dispatch={dispatch} weekLabel={weekLabel} />}
      {openLog && sessionId && <LogPanel plan={plan} w={w} sid={sessionId} k={logKey} row={row} planned={planned !== undefined ? planned : row.sets} dispatch={dispatch} weekLabel={weekLabel} />}
    </div>
  );
}

function GroupBlock({ row, block, w, plan, dispatch, openPicker, hi, dragProps, confirm, sessionId }) {
  const info = weekInfo(plan.params, w);
  const setG = (field, val) => {
    const gen = row.gen[field];
    const eq = field === 'sets' ? gen === val : sameRange(gen, val);
    dispatch({ type: 'block.over', id: block.id, w, field, value: eq ? null : val });
  };
  const defRole = (plan.profiles.find((p) => p.id === 'iso1015') || plan.profiles.find((p) => p.tier === 'Isolamento') || plan.profiles[0]).id;
  const addItem = () => openPicker({ title: 'Aggiungi esercizio al gruppo', onPick: (exId) => dispatch({ type: 'group.item.add', id: block.id, exId, role: defRole }) });
  return (
    <div className="group">
      <div className="group-h">
        <span className="grip" {...dragProps} title="Trascina per riordinare" aria-label="Trascina"><Icon n="grip" s={16} /></span>
        <b className="gk">{row.kindLabel} {row.letter}</b>
        <label className="inl">giri <Cell w={44} label="Giri" text={String(row.sets)} ov={row.ov.sets} parse={(s) => { const n = parseInt(s, 10); return n >= 1 && n <= 20 ? n : null; }} onCommit={(v) => setG('sets', v)} onReset={() => dispatch({ type: 'block.over', id: block.id, w, field: 'sets', value: null })} inputMode="numeric" /></label>
        <label className="inl">rec. a fine giro <Cell w={84} label="Recupero a fine giro" text={fmtRest(row.rest)} ov={row.ov.rest} parse={parseRest} onCommit={(v) => setG('rest', v)} onReset={() => dispatch({ type: 'block.over', id: block.id, w, field: 'rest', value: null })} /></label>
        <RoleSelect plan={plan} value={row.role} onChange={(v) => dispatch({ type: 'block.set', id: block.id, patch: { role: v } })} />
        <span className="sp" />
        <Menu trigger={<button type="button" className="iconbtn" aria-label="Azioni gruppo"><Icon n="more" s={16} /></button>}>
          <MenuItem icon="plus" onClick={addItem}>Aggiungi esercizio</MenuItem>
          <MenuItem icon="split" onClick={() => dispatch({ type: 'group.ungroup', id: block.id })}>Separa in esercizi singoli</MenuItem>
          <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>Duplica gruppo</MenuItem>
          <MenuItem icon="arrowUp" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: -1 })}>Sposta su</MenuItem>
          <MenuItem icon="arrowDown" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: 1 })}>Sposta giù</MenuItem>
          <MenuSep />
          <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>Elimina gruppo</MenuItem>
        </Menu>
      </div>
      {row.items.map((it) => (
        <ExRow key={it.id} row={it} block={block} itemId={it.id} w={w} plan={plan} dispatch={dispatch} openPicker={openPicker} hi={hi} inGroup sessionId={sessionId} planned={row.sets}
          groupMenu={block.items.length > 2 ? <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'group.item.del', id: block.id, itemId: it.id })}>Rimuovi dal gruppo</MenuItem> : null} />
      ))}
    </div>
  );
}

function TextRow({ row, block, dispatch, dragProps }) {
  return (
    <div className="textblock">
      <div className="tb-h">
        <span className="grip" {...dragProps} aria-label="Trascina"><Icon n="grip" s={16} /></span>
        <TextCommit multiline={false} className="tb-title" value={row.title} placeholder="Titolo (es. Riscaldamento, Regole del periodo)" onCommit={(t) => dispatch({ type: 'block.set', id: block.id, patch: { title: t } })} />
        <button type="button" className={cx('chip', 'toggle', row.vis === 'client' ? 'on' : '')} aria-pressed={row.vis === 'client'} onClick={() => dispatch({ type: 'block.set', id: block.id, patch: { vis: row.vis === 'client' ? 'coach' : 'client' } })} title="Decide se il blocco compare nella scheda cliente">
          <Icon n={row.vis === 'client' ? 'eye' : 'lock'} s={12} /> {row.vis === 'client' ? 'Visibile al cliente' : 'Solo coach'}
        </button>
        <Menu trigger={<button type="button" className="iconbtn" aria-label="Azioni"><Icon n="more" s={16} /></button>}>
          <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>Duplica</MenuItem>
          <MenuItem icon="arrowUp" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: -1 })}>Sposta su</MenuItem>
          <MenuItem icon="arrowDown" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: 1 })}>Sposta giù</MenuItem>
          <MenuSep />
          <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>Elimina</MenuItem>
        </Menu>
      </div>
      <TextCommit rows={3} value={row.body} placeholder="Testo libero: riscaldamento, mobilità, indicazioni tecniche, regole del periodo…" onCommit={(t) => dispatch({ type: 'block.set', id: block.id, patch: { body: t } })} />
    </div>
  );
}

function DropZone({ sessionId, index, dragId, dispatch }) {
  const [over, setOver] = useState(false);
  if (!dragId) return <div className="dz-idle" />;
  return (
    <div
      className={cx('dz', over && 'over')}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (!over) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const id = e.dataTransfer.getData('text/plain') || dragId; dispatch({ type: 'block.move', id, toSession: sessionId, toIndex: index }); }}
    ><span>Rilascia qui</span></div>
  );
}

function SessionCard({ rs, raw, plan, w, dispatch, openPicker, confirm, hi, dragId, setDragId, lib, idx, count, bySession, collapsed, toggle, otherSessions }) {
  const [openNote, setOpenNote] = useState(false);
  const chips = Object.entries(bySession || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const addEx = () => openPicker({
    title: `Aggiungi esercizio a ${rs.name}`,
    onPick: (exId, scope, ex) => {
      const e = ex || lib.get(exId);
      const role = (e && e.role && plan.profiles.some((p) => p.id === e.role)) ? e.role : (plan.profiles.find((p) => p.id === 'sec812') || plan.profiles[0]).id;
      dispatch({ type: 'block.add', sessionId: raw.id, block: newExBlock(exId, lib, role, defaultSetsFor(role)) });
    },
  });
  const dragFor = (id) => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setTimeout(() => setDragId(id), 0); },
    onDragEnd: () => setDragId(null),
  });
  const min = Math.round(rs.minutes + plan.params.warmupMin);
  const hasSN = !!(raw.note || raw.noteCoach);
  return (
    <section className="sess" id={'sess-' + raw.id} aria-label={rs.name}>
      <header className="sess-h">
        <button type="button" className="iconbtn" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Espandi seduta' : 'Comprimi seduta'}><Icon n={collapsed ? 'right' : 'down'} s={16} /></button>
        <TextCommit multiline={false} className="sess-name" value={raw.name} onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { name: t.toUpperCase() } })} aria-label="Nome seduta" />
        <span className="stat" title={`Stima: ${plan.params.secPerRep}s a ripetizione + recuperi + ${plan.params.setupSec}s di cambio attrezzo, più ${plan.params.warmupMin} min di riscaldamento`}><Icon n="clock" s={13} /> {rs.sets} serie · ≈{min} min</span>
        <span className="chips">{chips.map(([m, n]) => <Chip key={m} tone="muscle" title={`${n} serie dirette di ${MUSCLE_LABEL[m].toLowerCase()} in questa seduta`}>{MUSCLE_LABEL[m]} {Math.round(n * 10) / 10}</Chip>)}</span>
        <span className="sp" />
        <button type="button" className={cx('iconbtn', hasSN && 'has')} onClick={() => setOpenNote((o) => !o)} aria-label="Note della seduta" title="Note della seduta"><Icon n="note" s={15} />{hasSN && <i className="dot" />}</button>
        <Menu trigger={<button type="button" className="btn sm" data-tour={idx === 0 ? 'e-add' : undefined}><Icon n="plus" s={14} /> Aggiungi</button>}>
          <MenuItem icon="plus" onClick={addEx}>Esercizio…</MenuItem>
          <MenuItem icon="merge" onClick={() => dispatch({ type: 'block.add', sessionId: raw.id, block: newGroup('superset', lib) })}>Superserie</MenuItem>
          <MenuItem icon="merge" onClick={() => dispatch({ type: 'block.add', sessionId: raw.id, block: newGroup('triset', lib) })}>Triserie</MenuItem>
          <MenuItem icon="reset" onClick={() => dispatch({ type: 'block.add', sessionId: raw.id, block: newGroup('circuit', lib) })}>Circuito</MenuItem>
          <MenuItem icon="note" onClick={() => dispatch({ type: 'block.add', sessionId: raw.id, block: newTextBlock('Riscaldamento', '') })}>Blocco di testo libero</MenuItem>
        </Menu>
        <Menu trigger={<button type="button" className="iconbtn" aria-label="Azioni seduta"><Icon n="more" s={16} /></button>}>
          <MenuItem icon="copy" onClick={() => dispatch({ type: 'session.dup', id: raw.id })}>Duplica seduta</MenuItem>
          <MenuItem icon="arrowUp" disabled={idx === 0} onClick={() => dispatch({ type: 'session.move', id: raw.id, dir: -1 })}>Sposta su</MenuItem>
          <MenuItem icon="arrowDown" disabled={idx === count - 1} onClick={() => dispatch({ type: 'session.move', id: raw.id, dir: 1 })}>Sposta giù</MenuItem>
          <MenuSep />
          <MenuItem icon="trash" danger onClick={() => confirm({ title: 'Eliminare la seduta?', body: `«${raw.name}» e tutti i suoi esercizi saranno rimossi dal piano.`, yes: 'Elimina', onYes: () => dispatch({ type: 'session.del', id: raw.id }) })}>Elimina seduta</MenuItem>
        </Menu>
      </header>
      {openNote && (
        <div className="notes sess-notes">
          <div className="nfield"><label>Nota per il cliente <span className="sub">(sotto il titolo della seduta)</span></label><TextCommit value={raw.note} onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { note: t } })} placeholder="Es. Inizia sempre dal riscaldamento specifico." /></div>
          <div className="nfield coach"><label><Icon n="lock" s={12} /> Appunto tecnico <span className="sub">(privato)</span></label><TextCommit value={raw.noteCoach} onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { noteCoach: t } })} /></div>
        </div>
      )}
      {!collapsed && (
        <div className="sess-b" data-tour={idx === 0 ? 'e-ex' : undefined}>
          <div className="thead" aria-hidden="true">
            <span className="c-grip" /><span className="c-lab">#</span><span className="c-name">Esercizio</span><span className="c-sets">Serie</span><span className="c-reps">Reps</span><span className="c-rest">Recupero</span><span className="c-rir">{plan.params.scale}</span><span className="c-act" />
          </div>
          {rs.rows.length === 0 && <div className="empty">Seduta vuota: aggiungi un esercizio, un gruppo o un blocco di testo.</div>}
          {rs.rows.map((row, i) => {
            const block = raw.blocks[i];
            const moveItems = otherSessions.length ? <>
              <MenuSep />
              {otherSessions.map((o) => <MenuItem key={o.id} icon="right" onClick={() => dispatch({ type: 'block.move', id: block.id, toSession: o.id, toIndex: 9999 })}>Sposta in {o.name}</MenuItem>)}
            </> : null;
            return (
              <React.Fragment key={block.id}>
                <DropZone sessionId={raw.id} index={i} dragId={dragId} dispatch={dispatch} />
                {row.kind === 'ex' && <ExRow row={row} block={block} w={w} plan={plan} dispatch={dispatch} openPicker={openPicker} hi={hi} dragProps={dragFor(block.id)} idxMenu={moveItems} sessionId={raw.id} />}
                {row.kind === 'group' && <GroupBlock row={row} block={block} w={w} plan={plan} dispatch={dispatch} openPicker={openPicker} hi={hi} dragProps={dragFor(block.id)} confirm={confirm} sessionId={raw.id} />}
                {row.kind === 'text' && <TextRow row={row} block={block} dispatch={dispatch} dragProps={dragFor(block.id)} />}
              </React.Fragment>
            );
          })}
          <DropZone sessionId={raw.id} index={rs.rows.length} dragId={dragId} dispatch={dispatch} />
        </div>
      )}
    </section>
  );
}

function MatrixView({ plan, lib, allWeeks, weeks, setWeek }) {
  return (
    <div className="matrix">
      <p className="hint">Mappa della progressione: serie × ripetizioni · {plan.params.scale} per ogni esercizio e settimana. Il punto arancione indica un'eccezione manuale; il nome in corsivo indica un esercizio diverso da quello della sett. 1. Clic su una cella per aprire quella settimana.</p>
      {plan.sessions.map((s, si) => (
        <section className="sess" key={s.id}>
          <header className="sess-h"><b className="sess-title">{s.name}</b></header>
          <div className="mx-scroll">
            <table className="mx">
              <thead><tr><th>Esercizio</th>{weeks.map((w) => <th key={w}><button type="button" className="linkbtn" onClick={() => setWeek(w)}>{w === 'D' ? 'Deload' : 'S' + w}</button></th>)}</tr></thead>
              <tbody>
                {allWeeks[0].sessions[si].rows.map((r0, ri) => {
                  if (r0.kind === 'text') return null;
                  const name0 = r0.kind === 'ex' ? r0.name : `${r0.kindLabel} ${r0.letter}: ${r0.items.map((i) => i.name).join(' + ')}`;
                  return (
                    <tr key={r0.blockId}>
                      <td className="mx-n">{name0}</td>
                      {allWeeks.map((aw, wi) => {
                        const r = aw.sessions[si].rows[ri];
                        const ov = r.kind === 'ex' ? Object.keys(r.ov).length > 0 : Object.keys(r.ov).length > 0;
                        const diff = r.kind === 'ex' && r.name !== r0.name;
                        const txt = r.kind === 'ex' ? `${r.sets}×${fmtRange(r.reps)} · ${fmtRir(r.rir, plan.params.scale)}` : `${r.sets}× ${r.items.map((i) => fmtRange(i.reps)).join(' / ')}`;
                        return (
                          <td key={weeks[wi]} className={cx('mx-c', ov && 'ov', weeks[wi] === 'D' && 'dl')}>
                            <button type="button" className="mxbtn" onClick={() => setWeek(weeks[wi])} title={r.kind === 'ex' ? r.name : ''}>
                              <span>{txt}</span>{diff && <em>{r.name}</em>}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

export default function Editor({ plan, lib, dispatch, week, setWeek, allWeeks, openPicker, confirm, hi, setHi }) {
  const weeks = weekList(plan.params);
  const isMap = week === 'MAP';
  const wIdx = Math.max(0, weeks.indexOf(week));
  const cur = allWeeks[wIdx];
  const [dragId, setDragId] = useState(null);
  const [collapsed, setCollapsed] = useState({});
  const consAuto = useCons();
  const addAuto = () => {
    const libList = [...lib.values()].filter((x) => !x.hidden);
    const flagsOf = consAuto ? (x) => consAuto.flagsOf(x) : undefined;
    const r = extraSession({ plan, libList, flagsOf, profiles: plan.profiles });
    if (!r.session.blocks.length) { window.alert('Non trovo esercizi adatti per una nuova seduta con l’attrezzatura e i limiti indicati: aggiungila a mano.'); return; }
    dispatch({ type: 'session.addFull', session: r.session });
  };
  const vol = useMemo(() => weekVolume(cur, lib, plan.params), [cur, lib, plan.params]);
  const info = weekInfo(plan.params, isMap ? '1' : week);
  const jump = (id) => { const el = document.getElementById('sess-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return (
    <div className="editor-main">
      <ConsBar plan={plan} lib={lib} />
      <nav className="weekbar" data-tour="e-weeks" aria-label="Settimane del mesociclo">
        {weeks.map((w, i) => (
          <button type="button" key={w} className={cx('wk', week === w && 'on', w === 'D' && 'dl')} onClick={() => setWeek(w)} aria-current={week === w ? 'true' : undefined}>
            <b>{w === 'D' ? 'Deload' : 'Sett. ' + w}</b><small>{allWeeks[i].sessions.reduce((a, s) => a + s.sets, 0)} serie</small>
          </button>
        ))}
        <button type="button" className={cx('wk', 'map', isMap && 'on')} onClick={() => setWeek('MAP')}><b><Icon n="grid" s={14} /> Mappa</b><small>tutte le settimane</small></button>
      </nav>
      {isMap ? <MatrixView plan={plan} lib={lib} allWeeks={allWeeks} weeks={weeks} setWeek={setWeek} /> : (
        <>
          <div className="weeknote">
            <label><b>{info.label}</b> · nota di settimana per il cliente <span className="sub">(compare sotto il titolo della settimana nella scheda)</span></label>
            <TextCommit rows={2} value={(plan.weekNotes && plan.weekNotes[week]) || ''} placeholder={info.deload ? 'Es. Settimana di scarico: stessi carichi, meno serie, lontano dal cedimento.' : 'Es. Ciclo di accumulo: lavora con 3 ripetizioni in riserva…'} onCommit={(t) => dispatch({ type: 'weekNote', w: week, text: t })} />
          </div>
          <div className="sessnav" data-tour="e-sess" aria-label="Vai alla seduta">
            {plan.sessions.map((s) => <button type="button" key={s.id} className="pill" onClick={() => jump(s.id)}>{s.name}</button>)}
            <button type="button" className="pill add" onClick={() => dispatch({ type: 'session.add' })}><Icon n="plus" s={12} /> Seduta</button>
            <button type="button" className="pill add" onClick={addAuto} data-sess-auto title="Aggiunge una seduta compilata in automatico sui muscoli meno lavorati del piano, tenendo conto dei limiti del cliente"><Icon n="sliders" s={12} /> Seduta in automatico</button>
            <span className="sp" />
            <button type="button" className="link" onClick={() => setCollapsed(Object.fromEntries(plan.sessions.map((s) => [s.id, !Object.values(collapsed).some(Boolean)])))}>{Object.values(collapsed).some(Boolean) ? 'Espandi tutte' : 'Comprimi tutte'}</button>
          </div>
          {hi && <div className="hibar">Evidenzio gli esercizi che lavorano <b>{MUSCLE_LABEL[hi].toLowerCase()}</b> <button type="button" className="link" onClick={() => setHi(null)}>Rimuovi evidenziazione</button></div>}
          {cur.sessions.map((rs, si) => (
            <SessionCard
              key={rs.id} rs={rs} raw={plan.sessions[si]} plan={plan} w={week} dispatch={dispatch} openPicker={openPicker} confirm={confirm}
              hi={hi} dragId={dragId} setDragId={setDragId} lib={lib} idx={si} count={plan.sessions.length} bySession={vol.bySession[si]}
              collapsed={!!collapsed[rs.id]} toggle={() => setCollapsed((c) => ({ ...c, [rs.id]: !c[rs.id] }))}
              otherSessions={plan.sessions.filter((x) => x.id !== rs.id)}
            />
          ))}
          {plan.sessions.length === 0 && <div className="empty big">Nessuna seduta: aggiungine una per iniziare.<br /><button type="button" className="btn primary" onClick={() => dispatch({ type: 'session.add' })}><Icon n="plus" /> Aggiungi seduta</button></div>}
        </>
      )}
    </div>
  );
}
