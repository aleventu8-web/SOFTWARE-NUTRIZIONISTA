// Editor del programma di allenamento, usato da due pagine: «Professionista» (il programma come progettato, valori per tutte le schede) e «Schede» (eccezioni di una sola scheda e carichi). Sedute, esercizi, superserie, circuiti e blocchi di testo.
import React, { useState, useMemo } from 'react';
import { useGridCell } from './grid.jsx';
import { makeMatcher, matchStatus } from '../../src/fuzzy.js';
import { Icon, Menu, MenuItem, MenuSep, Cell, TextCommit, Chip, cx } from './ui.jsx';
import { Thumb } from './ExImg.jsx';
import { fmtDate } from './Client.jsx';
import { extraSession } from './autoplan.js';
import { useCons, FlagChip, ConsBar } from './cons.jsx';
import { useLifts, LogPanel, logSummary } from './Lifts.jsx';
import { GeneralPart } from './General.jsx';
import { EMBED } from './embed.js';
import { getEntry } from '../../src/lifts.js';
import { isWeekly, phaseOf, phaseInText, logKey as phaseLogKey, logWeeks, phaseList, fmtSpan } from '../../src/phases.js';
import { ProgramCard, PhaseHead } from './Program.jsx';
import {
  fmtRange, fmtRest, fmtRir, fmtDur, profilesOf, parseRange, parseRest, parseRir, sameRange, weekInfo, weekList, overrideWeeks,
  MUSCLE_LABEL, newExBlock, newGroup, newTextBlock, weekVolume,
} from './engine.js';

const TIERS = ['Principale', 'Secondario', 'Isolamento', 'Core', 'Cardio'];
export const defaultSetsFor = (role) => (String(role).startsWith('pri') ? 3 : role === 'core' || role === 'cardio' ? 1 : 2);

// schede che usano la prima (0) o la seconda (1) serie di esercizi, es. "1–3" e "4–6"
export function weekRangeText(params, variant) {
  const ns = [];
  for (let n = 1; n <= params.weeks; n++) if (weekInfo(params, String(n)).variant === variant) ns.push(n);
  if (!ns.length) return '';
  const out = []; let a = ns[0]; let b = ns[0];
  for (const n of ns.slice(1)) { if (n === b + 1) b = n; else { out.push(a === b ? String(a) : `${a}–${b}`); a = n; b = n; } }
  out.push(a === b ? String(a) : `${a}–${b}`);
  return out.join(', ');
}
const addD = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const durShort = (d) => (d ? (d.u === 'm' ? `${d.n} ${d.n === 1 ? 'mese' : 'mesi'}` : `${d.n} sett.`) : '');
const weekTag = (w) => (w === 'D' ? 'scarico' : 'S' + w);
// parole dei testi: «scheda/schede» o, per i programmi settimana per settimana, «settimana/settimane» (src/phases.js)
export const words = (plan) => {
  const wk = isWeekly(plan.params);
  return { one: wk ? 'settimana' : 'scheda', all: wk ? 'settimane' : 'schede', abbr: wk ? 'sett.' : 'schede', page: wk ? 'Settimane' : 'Schede' };
};
// settimana dei carichi dentro la scheda aperta (una scheda di 8 settimane ha 8 sedute per ogni giorno di allenamento)
export const LogWeekCtx = React.createContext(null);

function TypeSelect({ plan, value, onChange }) {
  const profiles = profilesOf(plan);
  const other = profiles.filter((p) => !TIERS.includes(p.tier));
  return (
    <select className="rolesel" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Tipo di esercizio" title="Tipo di esercizio: decide come cambiano ripetizioni, recuperi e sforzo da una scheda all'altra">
      {TIERS.map((t) => {
        const ps = profiles.filter((p) => p.tier === t);
        return ps.length ? <optgroup key={t} label={t}>{ps.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup> : null;
      })}
      {other.length ? <optgroup label="Altro">{other.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup> : null}
    </select>
  );
}

function NotesEditor({ mode, row, block, itemId, w, dispatch, weekLabel, W }) {
  const target = itemId ? block.items.find((i) => i.id === itemId) : block;
  if (mode === 'week') {
    const wn = (target.weekNote && target.weekNote[w]) || '';
    const autos = row.noteParts.filter((p) => p.k === 'spec' || p.k === 'uni');
    return (
      <div className="notes">
        <div className="nfield">
          <label>Nota per il paziente <span className="sub">solo {weekLabel}</span></label>
          <TextCommit value={wn} rows={2} placeholder="Es. Esercizio guida: aumenta il carico quando…" onCommit={(t) => dispatch({ type: 'block.weekNote', id: block.id, w, text: t })} />
        </div>
        {(target.noteClient || target.noteCoach) && (
          <div className="nfield">
            <label>Note valide per tutte le {W.all}</label>
            <p className="hint small">{target.noteClient && <>Per il paziente: {target.noteClient}<br /></>}{target.noteCoach && <><Icon n="lock" s={11} /> Privata: {target.noteCoach}<br /></>}Si cambiano nella pagina Professionista.</p>
          </div>
        )}
        {autos.length > 0 && (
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
  return (
    <div className="notes">
      <div className="nfield">
        <label>Nota per il paziente <span className="sub">(in tutte le {W.all})</span></label>
        <TextCommit value={target.noteClient} rows={2} placeholder="Es. indicazioni tecniche, regole generali…" onCommit={(t) => dispatch({ type: 'block.set', id: block.id, itemId, patch: { noteClient: t } })} />
      </div>
      <div className="nfield coach">
        <label><Icon n="lock" s={12} /> Appunto tecnico <span className="sub">(privato: non compare nella scheda del paziente)</span></label>
        <TextCommit value={target.noteCoach} rows={2} placeholder="Es. regressione se dolore alla spalla, carico dell'ultimo ciclo…" onCommit={(t) => dispatch({ type: 'block.set', id: block.id, itemId, patch: { noteCoach: t } })} />
      </div>
    </div>
  );
}

// riga di un esercizio. mode 'base' = pagina Professionista (valori per tutte le schede); 'week' = una scheda (modifiche solo di quella scheda)
// esercizio della libreria dal nome incollato: uguale (senza maiuscole e accenti), poi il più simile se è abbastanza sicuro
const exMatchers = new WeakMap();
function findExByName(lib, name) {
  const t = String(name || '').trim();
  if (!t || !lib) return null;
  let m = exMatchers.get(lib);
  if (!m) { m = makeMatcher([...lib.values()], (e) => [e.name]); exMatchers.set(lib, m); }
  const c = m.match(t, 3);
  return matchStatus(c) === 'none' ? null : c[0].item;
}

function ExRow({ mode, row, block, itemId, w, plan, lib, dispatch, openPicker, hi, dragProps, inGroup, groupMenu, idxMenu, sessionId, planned, gr }) {
  const isBase = mode === 'base';
  const [openNote, setOpenNote] = useState(false);
  const [openLog, setOpenLog] = useState(false);
  const lifts = useLifts();
  const target = itemId ? block.items.find((i) => i.id === itemId) : block;
  const logKey = (itemId ? `${block.id}:${itemId}` : block.id) + (row.exId ? `@${row.exId}` : ''); // con l'esercizio: se in seguito lo cambi, quanto scritto resta all'esercizio svolto
  const lw = React.useContext(LogWeekCtx); // settimana dei carichi scelta nella scheda aperta
  const logW = lw ? lw.key : w;
  const logged = !isBase && lifts && sessionId ? getEntry(plan.log, logW, sessionId, logKey) : null;
  const scale = plan.params.scale;
  const info = weekInfo(plan.params, w);
  const weekLabel = phaseOf(plan, w).label;
  const W = words(plan);
  const ids = { id: block.id, itemId };
  const blockLen = plan.params.blockLen || 3;
  const canV2 = isBase && plan.params.weeks > blockLen;
  const v2 = target.exId2 && target.exId2 !== target.exId ? target.exId2 : '';
  const v2Name = v2 ? ((lib.get(v2) || {}).name || '(non in libreria)') : '';
  const range2 = weekRangeText(plan.params, 1);

  // modifica di un valore: nella pagina Professionista vale per tutte le schede, in «Schede» solo per quella scheda
  const putA = (field, val) => {
    if (isBase) return { type: 'block.fixed', ...ids, field, value: val };
    const gen = row.gen[field];
    const eq = field === 'sets' ? gen === val : sameRange(gen, val);
    return { type: 'block.over', ...ids, w, field, value: eq ? null : val };
  };
  const put = (field, val) => dispatch(putA(field, val));
  // griglia della seduta (grid.jsx): coordinate delle celle di questa riga; colonna 0 = esercizio (incollando un nome si cerca in libreria)
  const G = (c) => (gr != null && sessionId ? { s: sessionId, r: gr, c } : null);
  const exchA = (exId) => (isBase ? { type: 'block.exchange', ...ids, exId, w: '1', scope: 'block' } : { type: 'block.exchange', ...ids, exId, w, scope: 'week' });
  const nameCell = useGridCell(G(0), () => row.name || '', (v) => { const ex = findExByName(lib, v); return ex && ex.id !== row.exId ? exchA(ex.id) : null; });
  const reset = (field) => dispatch(isBase ? { type: 'block.fixed', ...ids, field, value: null } : { type: 'block.over', ...ids, w, field, value: null });
  const putSetsA = (v) => (isBase ? { type: 'block.sets', id: block.id, sets: v - (row.gen.sets - block.sets) } : putA('sets', v));
  const putSets = (v) => dispatch(putSetsA(v));
  const ovOf = (f) => !isBase && !!row.ov[f];
  const fxOf = (f) => isBase && !!(row.fx && row.fx[f]);
  const tip = (f, gen, what) => (ovOf(f) ? `Modificato solo in ${weekLabel} (progressione: ${gen})` : fxOf(f) ? `Scritto da te: vale per tutte le ${W.all}` : what);

  const hl = hi && (row.p.includes(hi) || row.s.includes(hi));
  const dim = hi && !hl;
  const noteOn = isBase ? !!(target.noteClient || target.noteCoach) : !!(target.weekNote && target.weekNote[w]);
  const coachOnly = isBase && !!target.noteCoach && !target.noteClient;
  const pickEx = () => openPicker(isBase
    ? { title: inGroup ? 'Scegli esercizio' : 'Sostituisci esercizio', current: row.exId, onPick: (exId) => dispatch({ type: 'block.exchange', ...ids, exId, w: '1', scope: 'block' }) }
    : { title: inGroup ? 'Scegli esercizio' : 'Sostituisci esercizio', current: row.exId, scopeInfo: { label: weekLabel, all: W.all, variant: info.variant, deload: info.deload, range: weekRangeText(plan.params, info.variant) }, onPick: (exId, scope) => dispatch({ type: 'block.exchange', ...ids, exId, w, scope }) });
  const pickV2 = () => openPicker({ title: `Esercizio delle ${W.all} ${range2}`, current: v2 || row.exId, onPick: (exId) => dispatch({ type: 'block.variant', ...ids, exId }) });
  const cons = useCons();
  const flags = cons && row.name ? cons.flagsOf(row) : [];
  const typeName = (profilesOf(plan).find((p) => p.id === row.role) || {}).name || '';
  const exw = isBase && !inGroup ? overrideWeeks(block) : [];
  const variantBadge = !isBase && !row.exOv && target.exId2 ? (info.variant === 1 ? 'B' : 'A') : null;
  return (
    <div className={cx('row', inGroup && 'in-group', hl && 'hl', dim && 'dim', openNote && 'open', !isBase && 'wkmode')}>
      <div className="row-main">
        {isBase && <div className="c-grip">{dragProps ? <span className="grip" {...dragProps} title="Trascina per riordinare o spostare in un'altra seduta" aria-label="Trascina"><Icon n="grip" s={16} /></span> : null}</div>}
        <div className="c-lab">{row.label}</div>
        <div className={cx('c-name', nameCell.selected && 'gsel')} {...nameCell.props}>
          <div className="nm-wrap">
            <Thumb id={row.exId} size={30} ph zoom name={row.name} />
            <div className="nm-body">
              <button type="button" className={cx('nm', !row.name && 'empty')} onClick={pickEx} title="Clic per sostituire l'esercizio">{row.name || 'Scegli esercizio…'}</button>
              <div className="meta">
                <FlagChip flags={flags} onClick={pickEx} />
                {isBase
                  ? <TypeSelect plan={plan} value={row.role} onChange={(v) => dispatch({ type: 'block.set', ...ids, patch: { role: v } })} />
                  : typeName && <Chip tone="type" title="Tipo di esercizio: si cambia nella pagina Professionista">{typeName}</Chip>}
                {row.p.map((m) => <Chip key={m} tone="muscle">{MUSCLE_LABEL[m]}</Chip>)}
                {row.cardio && !inGroup && (isBase
                  ? <TextCommit multiline={false} className="int-in" data-intensity value={block.intensity || ''} placeholder="Intensità: es. pendenza 10%, 5,5 km/h" aria-label="Intensità del cardio" title={`Come la legge il paziente, sotto il nome dell'esercizio (vale per tutte le ${W.all})`} onCommit={(v) => dispatch({ type: 'block.set', id: block.id, patch: { intensity: v.trim() || undefined } })} />
                  : row.intensity && <Chip tone="type" title="Intensità: si cambia nella pagina Professionista">{row.intensity}</Chip>)}
                {isBase && v2 && <Chip tone="var" onClick={pickV2} title={`Nelle ${W.all} ${range2} l'esercizio cambia: clic per sceglierne un altro`}>{W.abbr} {range2}: {v2Name}</Chip>}
                {variantBadge && <Chip tone="var" title={variantBadge === 'B' ? `Esercizio previsto per le ${W.all} ${weekRangeText(plan.params, 1)}` : `Esercizio previsto per le ${W.all} ${weekRangeText(plan.params, 0)} (e per lo scarico)`}>{W.abbr} {weekRangeText(plan.params, variantBadge === 'B' ? 1 : 0)}</Chip>}
                {!isBase && row.exOv && <Chip tone="ovc" title={`Esercizio diverso solo in questa ${W.one}`}>solo {weekLabel}</Chip>}
                {row.uni && <Chip tone="uni">monolaterale</Chip>}
                {exw.length > 0 && <Chip tone="ovc" title={`Ci sono modifiche fatte solo in alcune ${W.all} (${exw.map((x) => weekTag(x.w)).join(', ')}): le trovi nella pagina «${W.page}»`}>modificato in {exw.map((x) => weekTag(x.w)).join(', ')}</Chip>}
                {lifts && sessionId && row.name && !isBase && !row.cardio && <Chip tone="logchip" on={!!logged || openLog} onClick={() => setOpenLog((o) => !o)} title="Registra i kg e le ripetizioni svolti, serie per serie"><span data-log-btn style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Icon n="dumbbell" s={11} /> {logged ? logSummary(logged) : 'Carichi'}</span></Chip>}
                {!isBase && row.spec && row.noteParts.some((p) => p.k === 'spec') && <Chip tone="spec">specializzazione</Chip>}
              </div>
            </div>
          </div>
        </div>
        <div className="c-sets" data-l="Serie">
          {inGroup ? <span className="dash">—</span> : (
            <Cell w={48} label="Serie" text={String(row.sets)} ov={ovOf('sets')} parse={(s) => { const n = parseInt(s, 10); return n >= 1 && n <= 30 ? n : null; }} onCommit={putSets} onReset={() => reset('sets')} inputMode="numeric" grid={G(1)} act={putSetsA}
              title={ovOf('sets') ? `Modificato solo in ${weekLabel} (progressione: ${row.gen.sets})` : isBase ? `Serie di partenza: nelle altre ${W.all} la progressione le aumenta o le riduce` : 'Numero di serie'} />
          )}
        </div>
        {row.cardio && !inGroup ? <>
        <div className="c-reps" data-l="Durata"><Cell grid={G(2)} act={(v) => putA('reps', v)} w={76} label="Durata in minuti" text={fmtDur(row.reps)} ov={ovOf('reps')} fx={fxOf('reps')} parse={parseRange} onCommit={(v) => put('reps', v)} onReset={() => reset('reps')} title={tip('reps', fmtDur(row.gen.reps), isBase ? `Durata in minuti: segue il tipo «Cardio»; se la scrivi tu vale per tutte le ${W.all}` : 'Durata in minuti')} /></div>
        <div className="c-rest" data-l="Recupero"><span className="dash" title="Il cardio non ha recupero">—</span></div>
        <div className="c-rir" data-l={scale}><span className="dash" title="Per il cardio l'intensità si scrive sotto il nome">—</span></div>
        </> : <>
        <div className="c-reps" data-l="Reps"><Cell grid={G(2)} act={(v) => putA('reps', v)} w={76} label="Ripetizioni" text={fmtRange(row.reps)} ov={ovOf('reps')} fx={fxOf('reps')} parse={parseRange} onCommit={(v) => put('reps', v)} onReset={() => reset('reps')} title={tip('reps', fmtRange(row.gen.reps), isBase ? `Segue il tipo di esercizio; se lo scrivi tu vale per tutte le ${W.all}` : 'Range di ripetizioni')} /></div>
        <div className="c-rest" data-l="Recupero">
          {inGroup ? <span className="dash">—</span> : <Cell grid={G(3)} act={(v) => putA('rest', v)} w={84} label="Recupero" text={fmtRest(row.rest)} ov={ovOf('rest')} fx={fxOf('rest')} parse={parseRest} onCommit={(v) => put('rest', v)} onReset={() => reset('rest')} title={tip('rest', fmtRest(row.gen.rest), isBase ? `Segue il tipo di esercizio; se lo scrivi tu vale per tutte le ${W.all}` : 'Recupero tra le serie')} />}
        </div>
        <div className="c-rir" data-l={scale}><Cell grid={G(4)} act={(v) => putA('rir', v)} w={64} label={scale} text={fmtRir(row.rir, scale)} ov={ovOf('rir')} fx={fxOf('rir')} parse={(s) => parseRir(s, scale)} onCommit={(v) => put('rir', v)} onReset={() => reset('rir')} title={tip('rir', fmtRir(row.gen.rir, scale), isBase ? `Segue il tipo di esercizio; se lo scrivi tu vale per tutte le ${W.all}` : scale === 'RIR' ? 'Ripetizioni in riserva' : 'Sforzo percepito (RPE)')} /></div>
        </>}
        <div className="c-act">
          {(isBase || !itemId) && (
            <button type="button" className={cx('iconbtn', noteOn && 'has')} onClick={() => setOpenNote((o) => !o)} aria-expanded={openNote} aria-label="Note" title={isBase ? 'Note per il paziente e appunti privati' : `Nota per il paziente solo di questa ${W.one}`}>
              <Icon n={coachOnly ? 'lock' : 'note'} s={15} />{noteOn && <i className={cx('dot', coachOnly && 'coach')} />}
            </button>
          )}
          <Menu trigger={<button type="button" className="iconbtn" aria-label="Altre azioni"><Icon n="more" s={16} /></button>}>
            {isBase && !inGroup && <>
              <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>Duplica</MenuItem>
              <MenuItem icon="edit" onClick={() => dispatch({ type: 'block.set', id: block.id, patch: { red: row.chg ? (row.chg === 'manual' ? undefined : false) : block.red === false ? undefined : true } })}>{row.chg ? 'Togli il rosso' : 'Segna in rosso'}</MenuItem>
              <MenuItem icon="arrowUp" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: -1 })}>Sposta su</MenuItem>
              <MenuItem icon="arrowDown" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: 1 })}>Sposta giù</MenuItem>
              {idxMenu}
              <MenuItem icon="merge" onClick={() => dispatch({ type: 'group.make', id: block.id })}>Superserie con l'esercizio successivo</MenuItem>
              <MenuSep />
            </>}
            <MenuItem icon="search" onClick={pickEx}>Sostituisci esercizio…</MenuItem>
            {canV2 && <MenuItem icon="edit" onClick={pickV2}>{v2 ? `Cambia l'esercizio delle ${W.all} ${range2}…` : `Esercizio diverso nelle ${W.all} ${range2}…`}</MenuItem>}
            {canV2 && v2 && <MenuItem icon="reset" onClick={() => dispatch({ type: 'block.variant', ...ids, exId: '' })}>{`Stesso esercizio in tutte le ${W.all}`}</MenuItem>}
            {isBase && inGroup && groupMenu}
            {isBase && !inGroup && <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>Elimina</MenuItem>}
          </Menu>
        </div>
      </div>
      {openNote && <NotesEditor mode={mode} row={row} block={block} itemId={itemId} w={w} dispatch={dispatch} weekLabel={weekLabel} W={W} />}
      {openLog && sessionId && <LogPanel plan={plan} w={logW} sid={sessionId} k={logKey} row={row} planned={planned !== undefined ? planned : row.sets} dispatch={dispatch} weekLabel={lw ? lw.label : weekLabel} />}
    </div>
  );
}

function GroupBlock({ mode, row, block, w, plan, lib, dispatch, openPicker, hi, dragProps, sessionId, gr }) {
  const isBase = mode === 'base';
  const setSets = (v) => (isBase
    ? dispatch({ type: 'block.sets', id: block.id, sets: v - (row.gen.sets - block.sets) })
    : dispatch({ type: 'block.over', id: block.id, w, field: 'sets', value: row.gen.sets === v ? null : v }));
  const setRest = (v) => (isBase
    ? dispatch({ type: 'block.fixed', id: block.id, field: 'rest', value: v })
    : dispatch({ type: 'block.over', id: block.id, w, field: 'rest', value: sameRange(row.gen.rest, v) ? null : v }));
  const resetRest = () => dispatch(isBase ? { type: 'block.fixed', id: block.id, field: 'rest', value: null } : { type: 'block.over', id: block.id, w, field: 'rest', value: null });
  const defRole = (plan.profiles.find((p) => p.id === 'iso1015') || plan.profiles.find((p) => p.tier === 'Isolamento') || plan.profiles[0]).id;
  const addItem = () => openPicker({ title: 'Aggiungi esercizio al gruppo', onPick: (exId) => dispatch({ type: 'group.item.add', id: block.id, exId, role: defRole }) });
  const typeName = (profilesOf(plan).find((p) => p.id === row.role) || {}).name || '';
  const exw = isBase ? overrideWeeks(block) : [];
  return (
    <div className="group">
      <div className="group-h">
        {isBase && <span className="grip" {...dragProps} title="Trascina per riordinare" aria-label="Trascina"><Icon n="grip" s={16} /></span>}
        <b className="gk">{row.kindLabel} {row.letter}</b>
        <label className="inl">giri <Cell w={44} label="Giri" text={String(row.sets)} ov={!isBase && !!row.ov.sets} parse={(s) => { const n = parseInt(s, 10); return n >= 1 && n <= 20 ? n : null; }} onCommit={setSets} onReset={() => dispatch({ type: 'block.over', id: block.id, w, field: 'sets', value: null })} inputMode="numeric" /></label>
        <label className="inl">rec. a fine giro <Cell w={84} label="Recupero a fine giro" text={fmtRest(row.rest)} ov={!isBase && !!row.ov.rest} fx={isBase && !!(row.fx && row.fx.rest)} parse={parseRest} onCommit={setRest} onReset={resetRest} /></label>
        {isBase
          ? <TypeSelect plan={plan} value={row.role} onChange={(v) => dispatch({ type: 'block.set', id: block.id, patch: { role: v } })} />
          : typeName && <Chip tone="type" title="Tipo di esercizio: si cambia nella pagina Professionista">{typeName}</Chip>}
        {exw.length > 0 && <Chip tone="ovc" title={`Ci sono modifiche fatte solo in alcune ${words(plan).all}: le trovi nella pagina «${words(plan).page}»`}>modificato in {exw.map((x) => weekTag(x.w)).join(', ')}</Chip>}
        <span className="sp" />
        {isBase && (
          <Menu trigger={<button type="button" className="iconbtn" aria-label="Azioni gruppo"><Icon n="more" s={16} /></button>}>
            <MenuItem icon="plus" onClick={addItem}>Aggiungi esercizio</MenuItem>
            <MenuItem icon="split" onClick={() => dispatch({ type: 'group.ungroup', id: block.id })}>Separa in esercizi singoli</MenuItem>
            <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>Duplica gruppo</MenuItem>
            <MenuItem icon="edit" onClick={() => dispatch({ type: 'block.set', id: block.id, patch: { red: row.chg ? (row.chg === 'manual' ? undefined : false) : block.red === false ? undefined : true } })}>{row.chg ? 'Togli il rosso' : 'Segna in rosso'}</MenuItem>
            <MenuItem icon="arrowUp" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: -1 })}>Sposta su</MenuItem>
            <MenuItem icon="arrowDown" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: 1 })}>Sposta giù</MenuItem>
            <MenuSep />
            <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>Elimina gruppo</MenuItem>
          </Menu>
        )}
      </div>
      {row.items.map((it, k) => (
        <ExRow key={it.id} mode={mode} row={it} block={block} itemId={it.id} w={w} plan={plan} lib={lib} dispatch={dispatch} openPicker={openPicker} hi={hi} inGroup sessionId={sessionId} planned={row.sets} gr={gr != null ? gr + k : null}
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
        <button type="button" className={cx('chip', 'toggle', row.vis === 'client' ? 'on' : '')} aria-pressed={row.vis === 'client'} onClick={() => dispatch({ type: 'block.set', id: block.id, patch: { vis: row.vis === 'client' ? 'coach' : 'client' } })} title="Decide se il blocco compare nella scheda del paziente">
          <Icon n={row.vis === 'client' ? 'eye' : 'lock'} s={12} /> {row.vis === 'client' ? 'Visibile al paziente' : 'Solo professionista'}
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

function SessionCard({ mode, rs, raw, plan, w, dispatch, openPicker, confirm, hi, dragId, setDragId, lib, idx, count, bySession, collapsed, toggle, otherSessions }) {
  const isBase = mode === 'base';
  const [openNote, setOpenNote] = useState(false);
  const chips = Object.entries(bySession || {}).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const addEx = () => openPicker({
    title: `Aggiungi esercizio a ${rs.name}`,
    onPick: (exId, scope, ex) => {
      const e = ex || lib.get(exId);
      const role = (e && e.role && plan.profiles.some((p) => p.id === e.role)) ? e.role : e && e.cat === 'cardio' ? 'cardio' : (plan.profiles.find((p) => p.id === 'sec812') || plan.profiles[0]).id;
      dispatch({ type: 'block.add', sessionId: raw.id, block: newExBlock(exId, lib, role, defaultSetsFor(role)) });
    },
  });
  const dragFor = (id) => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setTimeout(() => setDragId(id), 0); },
    onDragEnd: () => setDragId(null),
  });
  const min = Math.round(rs.minutes + plan.params.warmupMin);
  let grN = 0; // righe della griglia (esercizi e esercizi dei gruppi), per copia e incolla
  const hasSN = !!(raw.note || raw.noteCoach);
  return (
    <section className="sess" id={(isBase ? 'sess-' : 'wsess-') + raw.id} aria-label={rs.name}>
      <header className="sess-h">
        <button type="button" className="iconbtn" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Espandi seduta' : 'Comprimi seduta'}><Icon n={collapsed ? 'right' : 'down'} s={16} /></button>
        {isBase
          ? <TextCommit multiline={false} className="sess-name" value={raw.name} onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { name: t.toUpperCase() } })} aria-label="Nome seduta" />
          : <b className="sess-title">{rs.name}</b>}
        <span className="stat" title={`Stima: ${plan.params.secPerRep}s a ripetizione + recuperi + ${plan.params.setupSec}s di cambio attrezzo, più ${plan.params.warmupMin} min di riscaldamento`}><Icon n="clock" s={13} /> {rs.sets} serie · ≈{min} min</span>
        <span className="chips">{chips.map(([m, n]) => <Chip key={m} tone="muscle" title={`${n} serie dirette di ${MUSCLE_LABEL[m].toLowerCase()} in questa seduta`}>{MUSCLE_LABEL[m]} {Math.round(n * 10) / 10}</Chip>)}</span>
        <span className="sp" />
        {isBase && <>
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
            <MenuItem icon="trash" danger onClick={() => confirm({ title: 'Eliminare la seduta?', body: `«${raw.name}» e tutti i suoi esercizi saranno rimossi dalla scheda.`, yes: 'Elimina', onYes: () => dispatch({ type: 'session.del', id: raw.id }) })}>Elimina seduta</MenuItem>
          </Menu>
        </>}
      </header>
      {isBase && openNote && (
        <div className="notes sess-notes">
          <div className="nfield"><label>Nota per il paziente <span className="sub">(sotto il titolo della seduta)</span></label><TextCommit value={raw.note} onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { note: t } })} placeholder="Es. Inizia sempre dal riscaldamento specifico." /></div>
          <div className="nfield coach"><label><Icon n="lock" s={12} /> Appunto tecnico <span className="sub">(privato)</span></label><TextCommit value={raw.noteCoach} onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { noteCoach: t } })} /></div>
        </div>
      )}
      {!collapsed && (
        <div className="sess-b" data-tour={idx === 0 ? (isBase ? 'e-ex' : 'w-ex') : undefined} data-grid-sess={raw.id}>
          <div className={cx('thead', !isBase && 'wkmode')} aria-hidden="true">
            {isBase && <span className="c-grip" />}<span className="c-lab">#</span><span className="c-name">Esercizio</span><span className="c-sets">Serie</span><span className="c-reps">Reps</span><span className="c-rest">Recupero</span><span className="c-rir">{plan.params.scale}</span><span className="c-act" />
          </div>
          {rs.rows.length === 0 && <div className="empty">{isBase ? 'Seduta vuota: aggiungi un esercizio, un gruppo o un blocco di testo.' : 'Seduta vuota: aggiungi gli esercizi dalla pagina Professionista.'}</div>}
          {rs.rows.map((row, i) => {
            const block = raw.blocks[i];
            const gr0 = grN;
            if (row.kind === 'ex') grN += 1;
            else if (row.kind === 'group') grN += row.items.length;
            const moveItems = isBase && otherSessions.length ? <>
              <MenuSep />
              {otherSessions.map((o) => <MenuItem key={o.id} icon="right" onClick={() => dispatch({ type: 'block.move', id: block.id, toSession: o.id, toIndex: 9999 })}>Sposta in {o.name}</MenuItem>)}
            </> : null;
            return (
              <React.Fragment key={block.id}>
                {isBase && <DropZone sessionId={raw.id} index={i} dragId={dragId} dispatch={dispatch} />}
                <div className={cx('chgw', row.chg && 'chg')} data-chg={row.chg || undefined} data-block-id={block.id} title={row.chg === 'manual' ? 'Segnato in rosso a mano' : row.chg === 'new' ? 'Nuovo rispetto alla scheda di partenza' : row.chg ? 'Cambiato rispetto alla scheda di partenza' : undefined}>
                {row.kind === 'ex' && <ExRow mode={mode} row={row} block={block} w={w} plan={plan} lib={lib} dispatch={dispatch} openPicker={openPicker} hi={hi} dragProps={isBase ? dragFor(block.id) : undefined} idxMenu={moveItems} sessionId={raw.id} gr={gr0} />}
                {row.kind === 'group' && <GroupBlock mode={mode} row={row} block={block} w={w} plan={plan} lib={lib} dispatch={dispatch} openPicker={openPicker} hi={hi} dragProps={isBase ? dragFor(block.id) : undefined} sessionId={raw.id} gr={gr0} />}
                {row.kind === 'text' && (isBase
                  ? <TextRow row={row} block={block} dispatch={dispatch} dragProps={dragFor(block.id)} />
                  : <div className="textblock ro"><b>{row.title || 'Testo libero'}</b>{row.vis !== 'client' && <Chip tone="muscle">solo professionista</Chip>}<span className="sub">{row.body}</span></div>)}
                </div>
              </React.Fragment>
            );
          })}
          {isBase && <DropZone sessionId={raw.id} index={rs.rows.length} dragId={dragId} dispatch={dispatch} />}
        </div>
      )}
    </section>
  );
}

// ---------- panoramica: tutte le schede di tutti gli esercizi ----------
function MatrixView({ plan, allWeeks, weeks, setWeek }) {
  const W = words(plan);
  return (
    <div className="matrix" data-tour="w-map">
      <p className="hint">Serie × ripetizioni · {plan.params.scale} di ogni esercizio, {W.one} per {W.one}. Il puntino arancione indica una modifica fatta solo in quella {W.one}; il nome in corsivo un esercizio diverso da quello della {W.one} 1. Clic su una cella per aprire la {W.one} e modificarla.</p>
      {plan.sessions.map((s, si) => (
        <section className="sess" key={s.id}>
          <header className="sess-h"><b className="sess-title">{s.name}</b></header>
          <div className="mx-scroll">
            <table className="mx">
              <thead><tr><th>Esercizio</th>{weeks.map((w) => <th key={w}><button type="button" className="linkbtn" onClick={() => setWeek(w)} title={phaseOf(plan, w).label}>{w === 'D' ? 'Scarico' : 'S' + w}</button></th>)}</tr></thead>
              <tbody>
                {allWeeks[0].sessions[si].rows.map((r0, ri) => {
                  if (r0.kind === 'text') return null;
                  const name0 = r0.kind === 'ex' ? r0.name : `${r0.kindLabel} ${r0.letter}: ${r0.items.map((i) => i.name).join(' + ')}`;
                  return (
                    <tr key={r0.blockId}>
                      <td className="mx-n">{name0}</td>
                      {allWeeks.map((aw, wi) => {
                        const r = aw.sessions[si].rows[ri];
                        const ov = Object.keys(r.ov).length > 0 || (r.kind === 'group' && r.items.some((i) => Object.keys(i.ov).length > 0 || i.exOv));
                        const diff = r.kind === 'ex' && r.name !== r0.name;
                        const txt = r.kind === 'ex' ? (r.cardio ? `${r.sets > 1 ? r.sets + '× ' : ''}${fmtDur(r.reps)}` : `${r.sets}×${fmtRange(r.reps)} · ${fmtRir(r.rir, plan.params.scale)}`) : `${r.sets}× ${r.items.map((i) => fmtRange(i.reps)).join(' / ')}`;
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

// riga sopra la scheda: quante righe sono in rosso rispetto alla scheda di partenza, con l'interruttore per mostrarle o nasconderle
function ChangesBar({ plan, rows, dispatch }) {
  const n = rows.filter((r) => r.chg).length;
  const off = plan.showChanges === false;
  const marks = plan.sessions.some((s) => s.blocks.some((b) => b.red === true));
  if (!plan.base && !marks) return null;
  return (
    <div className="chg-legend" data-changes-card>
      {off
        ? <span>Il rosso delle modifiche è nascosto (anche nel PDF).</span>
        : <span><b>{n} {n === 1 ? 'riga in rosso' : 'righe in rosso'}</b>{plan.base && plan.base.at ? ` rispetto alla scheda del ${fmtDate(plan.base.at)}` : ''}: si vedono anche nella vista Paziente e nel PDF. Dal menu ⋯ di una riga puoi togliere o aggiungere il rosso.</span>}
      <button type="button" className="link small" onClick={() => dispatch({ type: 'plan', patch: { showChanges: off ? undefined : false } })} data-changes-toggle>{off ? 'Mostra il rosso' : 'Nascondi il rosso'}</button>
    </div>
  );
}

export default function Editor({ plan, lib, dispatch, mode, week, setWeek, goTo, toProgram, progSig, passNext, allWeeks, baseWeek, openPicker, confirm, hi, setHi, protoEdit }) {
  const isBase = mode === 'base';
  const W = words(plan);
  const weekly = isWeekly(plan.params);
  // registro carichi: in una scheda di più settimane si sceglie la settimana (la 1 usa la chiave della scheda)
  const [logWk, setLogWk] = useState(1);
  const curW = !isBase && week !== 'MAP' ? week : '1';
  const nLogWk = logWeeks(plan, curW);
  const phStart = (phaseList(plan).find((x) => x.w === curW) || {}).start || '';
  const logDates = Array.from({ length: nLogWk }, (_, i) => (phStart ? fmtSpan(addD(phStart, i * 7), addD(phStart, i * 7 + 6)) : ''));
  const lk = Math.min(logWk, nLogWk);
  const logCtx = useMemo(() => (nLogWk > 1 ? { key: phaseLogKey(curW, lk), label: `${phaseOf(plan, curW).label} · settimana ${lk}` } : null), [nLogWk, curW, lk, plan]);
  const weeks = weekList(plan.params);
  const isMap = !isBase && week === 'MAP';
  const wIdx = Math.max(0, weeks.indexOf(week));
  const cur = isBase ? baseWeek : allWeeks[wIdx];
  const w = isBase ? '1' : (isMap ? '1' : week);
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
  const info = weekInfo(plan.params, w);
  const jump = (id) => { const el = document.getElementById((isBase ? 'sess-' : 'wsess-') + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const anyCollapsed = Object.values(collapsed).some(Boolean);
  const toggleAll = () => setCollapsed(Object.fromEntries(plan.sessions.map((s) => [s.id, !anyCollapsed])));
  const pill = (s) => <button type="button" key={s.id} className="pill" onClick={() => jump(s.id)}>{s.name}</button>;
  const sessions = (cur ? cur.sessions : []).map((rs, si) => (
    <SessionCard
      key={rs.id} mode={mode} rs={rs} raw={plan.sessions[si]} plan={plan} w={w} dispatch={dispatch} openPicker={openPicker} confirm={confirm}
      hi={hi} dragId={dragId} setDragId={setDragId} lib={lib} idx={si} count={plan.sessions.length} bySession={vol.bySession[si]}
      collapsed={!!collapsed[rs.id]} toggle={() => setCollapsed((c) => ({ ...c, [rs.id]: !c[rs.id] }))}
      otherSessions={plan.sessions.filter((x) => x.id !== rs.id)}
    />
  ));
  const hibar = hi && <div className="hibar">Evidenzio gli esercizi che lavorano <b>{MUSCLE_LABEL[hi].toLowerCase()}</b> <button type="button" className="link" onClick={() => setHi(null)}>Rimuovi evidenziazione</button></div>;

  if (!isBase) {
    return (
      <div className="editor-main" data-view="weeks">
        <ConsBar plan={plan} lib={lib} />
        <nav className="weekbar" data-tour="w-weeks" aria-label={`${W.page} del programma`}>
          <button type="button" className={cx('wk', 'map', isMap && 'on')} onClick={() => setWeek('MAP')} data-wk-map><b><Icon n="grid" s={14} /> Panoramica</b><small>tutte le {W.all}</small></button>
          {weeks.map((x, i) => (
            <button type="button" key={x} className={cx('wk', week === x && 'on', x === 'D' && 'dl')} onClick={() => setWeek(x)} aria-current={week === x ? 'true' : undefined} data-wk={x}>
              <b>{allWeeks[i].label}</b><small>{weekly ? '' : durShort(allWeeks[i].dur) + ' · '}{allWeeks[i].sessions.reduce((a, s) => a + s.sets, 0)} serie</small>
            </button>
          ))}
          <button type="button" className="wk add" onClick={() => { dispatch({ type: 'phase.add' }); setWeek(String(Math.min(24, (Number(plan.params.weeks) || 1) + 1))); }} disabled={(Number(plan.params.weeks) || 1) >= 24} title={weekly ? 'Aggiungi una settimana in fondo (prima dello scarico)' : 'Aggiungi una scheda in fondo (prima dello scarico), con la stessa durata dell’ultima'} data-wk-add>
            <b><Icon n="plus" s={13} /> {weekly ? 'Settimana' : 'Scheda'}</b><small>aggiungi</small>
          </button>
        </nav>
        {isMap ? <MatrixView plan={plan} allWeeks={allWeeks} weeks={weeks} setWeek={setWeek} /> : (
          <>
            <PhaseHead plan={plan} w={week} dispatch={dispatch} confirm={confirm} protoEdit={protoEdit} toProgram={toProgram} passNext={passNext} />
            <p className="wkhint" data-tour="w-hint">Qui cambi <b>solo {phaseInText(phaseOf(plan, week))}</b>: i valori modificati hanno il puntino arancione e un clic sul puntino li riporta a quelli della progressione. Per cambiare tutte le {W.all} usa «Professionista».</p>
            <div className="weeknote">
              <label><b>{phaseOf(plan, week).label}</b> · nota per il paziente <span className="sub">(compare sotto il titolo della {W.one} nel PDF)</span></label>
              <TextCommit rows={2} value={(plan.weekNotes && plan.weekNotes[week]) || ''} placeholder={info.deload ? 'Es. Scarico: stessi carichi, meno serie, lontano dal cedimento.' : 'Es. In questa scheda lavora con 3 ripetizioni in riserva e avvicinati a 1 nelle ultime settimane…'} onCommit={(t) => dispatch({ type: 'weekNote', w: week, text: t })} />
            </div>
            <div className="sessnav" data-tour="w-sess" aria-label="Vai alla seduta">
              {plan.sessions.map(pill)}
              <span className="sp" />
              {!protoEdit && nLogWk > 1 && (
                <label className="logwk" title="I carichi si registrano settimana per settimana: scegli quale stai scrivendo" data-log-week>
                  <Icon n="dumbbell" s={13} /> Carichi della
                  <select className="sel mini" value={Math.min(logWk, nLogWk)} onChange={(e) => setLogWk(Number(e.target.value))} aria-label="Settimana dei carichi">
                    {Array.from({ length: nLogWk }, (_, i) => <option key={i} value={i + 1}>settimana {i + 1}{logDates[i] ? ` (${logDates[i]})` : ''}</option>)}
                  </select>
                </label>
              )}
              <button type="button" className="link" onClick={toggleAll}>{anyCollapsed ? 'Espandi tutte' : 'Comprimi tutte'}</button>
            </div>
            {hibar}
            <LogWeekCtx.Provider value={logCtx}>{sessions}</LogWeekCtx.Provider>
            {plan.sessions.length === 0 && <div className="empty big">Nessuna seduta: aggiungila dalla pagina Professionista.</div>}
          </>
        )}
      </div>
    );
  }

  const fullName = `${plan.client.surname} ${plan.client.name}`.trim();
  return (
    <div className="editor-main doc-page" data-view="pro">
      <ConsBar plan={plan} lib={lib} />
      {!protoEdit && <ChangesBar plan={plan} rows={cur ? cur.sessions.flatMap((s) => s.rows) : []} dispatch={dispatch} />}
      <div className="docmeta" data-tour="e-meta">
        {!protoEdit && plan.protocolName && <span className="from">Protocollo di partenza: {plan.protocolName}{plan.variant && plan.variant !== 'Base' ? ` · ${plan.variant}` : ''} · visibile solo a te</span>}
        <h1 className="doc-title">Programma di allenamento</h1>
        {!protoEdit && (
          <div className="pat">
            <label>
              <span>Paziente</span>
              {EMBED
                ? <input className="ro" readOnly value={fullName} placeholder="Cognome Nome" title="Il nome si cambia nella cartella del paziente" aria-label="Paziente" />
                : <span className="pat2">
                  <TextCommit multiline={false} value={plan.client.surname} placeholder="Cognome" aria-label="Cognome" onCommit={(v) => dispatch({ type: 'client', patch: { surname: v } })} />
                  <TextCommit multiline={false} value={plan.client.name} placeholder="Nome" aria-label="Nome" onCommit={(v) => dispatch({ type: 'client', patch: { name: v } })} />
                </span>}
            </label>
            <label>
              <span>Data</span>
              <input type="date" value={plan.date || ''} aria-label="Data del programma" onChange={(e) => e.target.value && dispatch({ type: 'plan', patch: { date: e.target.value } })} />
            </label>
          </div>
        )}
      </div>
      <ProgramCard plan={plan} dispatch={dispatch} confirm={confirm} protoEdit={protoEdit} progSig={progSig} goTo={goTo} passNext={passNext} />
      <GeneralPart plan={plan} dispatch={dispatch} protoEdit={protoEdit} />
      <section className="section" data-tour="e-sessions">
        <div className="sec-head">
          <div>
            <h2>Sedute</h2>
            <p>Esercizi, serie, ripetizioni, recuperi e {plan.params.scale}. Vedi i valori di {phaseInText(phaseOf(plan, '1'))}; le altre {W.all} si calcolano dal tipo di ogni esercizio (le trovi in «{W.page}»). Ciò che scrivi tu in ripetizioni, recupero e {plan.params.scale} vale per tutte le {W.all} (puntino verde).</p>
          </div>
          <div className="sec-right">
            <button type="button" className="btn tiny" onClick={toggleAll}>{anyCollapsed ? 'Espandi tutte' : 'Comprimi tutte'}</button>
          </div>
        </div>
        <div className="sessnav" data-tour="e-sess" aria-label="Vai alla seduta">
          {plan.sessions.map(pill)}
          <button type="button" className="pill add" onClick={() => dispatch({ type: 'session.add' })} data-sess-add><Icon n="plus" s={12} /> Seduta</button>
          <button type="button" className="pill add" onClick={addAuto} data-sess-auto title="Aggiunge una seduta compilata in automatico sui muscoli meno lavorati della scheda, tenendo conto dei limiti del paziente"><Icon n="sliders" s={12} /> Seduta in automatico</button>
        </div>
        {hibar}
        {sessions}
        {plan.sessions.length === 0 && <div className="empty big">Nessuna seduta: aggiungine una per iniziare.<br /><button type="button" className="btn primary" onClick={() => dispatch({ type: 'session.add' })}><Icon n="plus" /> Aggiungi seduta</button></div>}
      </section>
    </div>
  );
}
