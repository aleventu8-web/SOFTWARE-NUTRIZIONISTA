// Colonna a destra dell'editor: note importanti, volume per muscolo, progressione e impostazioni avanzate. Qui anche i profili di progressione (ProfilesModal); la parte generale è in General.jsx.
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { phaseOf, phaseInText, programSummary, isWeekly } from '../../src/phases.js';
import { Icon, Cell, Chip, Seg, TextCommit, Modal, fmtNum, cx } from './ui.jsx';
import {
  MUSCLES, SPEC_GROUPS, SPEC_LABEL, LEVELS, weekList, weekInfo, weekVolume, volumeStatus, volOf,
  fmtRange, fmtRest, fmtRir, profilesOf, parseRange, parseRest, parseRir, countOverrides, countFixed,
} from './engine.js';

const STATUS_LABEL = { ok: 'in range', low: 'sotto', zero: 'assente', high: 'sopra', none: '' };

// ---------- colonna a destra: sempre la stessa, senza schede: riepilogo e volume, progressione, avanzate ----------
export function SidePanel({ plan, lib, allWeeks, baseWeek, week, hi, setHi, dispatch, openProfiles, confirm, mode, protoEdit }) {
  return (
    <aside className="side" data-tour="e-side" aria-label="Pannello laterale">
      {!protoEdit && <ImportantSection plan={plan} dispatch={dispatch} />}
      <VolumeSection plan={plan} lib={lib} allWeeks={allWeeks} baseWeek={baseWeek} week={week} hi={hi} setHi={setHi} mode={mode} />
      <ProgressionSection plan={plan} dispatch={dispatch} />
      <AdvancedSection plan={plan} dispatch={dispatch} openProfiles={openProfiles} confirm={confirm} />
    </aside>
  );
}

// cella in alto a destra per ciò che non va dimenticato di questa scheda: resta nella scheda del paziente, non va nei protocolli né nel PDF
function ImportantSection({ plan, dispatch }) {
  const filled = !!(plan.important || '').trim();
  return (
    <section className={cx('side-sec imp-sec', filled && 'filled')} data-sec="important" data-important>
      <h4><Icon n="lock" s={13} /> Note importanti</h4>
      <TextCommit rows={2} value={plan.important} placeholder="es. infortunio da non caricare, da rivedere dopo 4 settimane…" onCommit={(v) => dispatch({ type: 'plan', patch: { important: v } })} data-important-text />
      <p className="hint small">Solo per te: restano nel programma e non compaiono nel PDF. Per una nota che il paziente deve leggere usa «Nota per il paziente».</p>
    </section>
  );
}

function VolumeSection({ plan, lib, allWeeks, baseWeek, week, hi, setHi, mode }) {
  const weeks = weekList(plan.params);
  const w = week === 'MAP' || mode === 'base' ? '1' : week;
  const idx = Math.max(0, weeks.indexOf(w));
  const cur = mode === 'base' && baseWeek ? baseWeek : allWeeks[idx]; // in «Professionista» il volume è quello della scheda come l'hai progettata
  const info = weekInfo(plan.params, w);
  const { vol } = useMemo(() => weekVolume(cur, lib, plan.params), [cur, lib, plan.params]);
  const rows = MUSCLES.filter((m) => plan.params.targets[m.id] || volOf(vol[m.id], plan.params) > 0);
  const maxV = Math.max(12, ...rows.map((m) => Math.max(volOf(vol[m.id], plan.params), (plan.params.targets[m.id] || [0, 0])[1]))) * 1.08;
  const total = cur.sessions.reduce((a, s) => a + s.sets, 0);
  const avgMin = cur.sessions.length ? cur.sessions.reduce((a, s) => a + s.minutes + plan.params.warmupMin, 0) / cur.sessions.length : 0;
  const totals = allWeeks.map((aw) => aw.sessions.reduce((a, s) => a + s.sets, 0));
  const maxT = Math.max(1, ...totals);
  const low = rows.filter((m) => !info.deload && ['low', 'zero'].includes(volumeStatus(volOf(vol[m.id], plan.params), plan.params.targets[m.id]))).length;
  const high = rows.filter((m) => !info.deload && volumeStatus(volOf(vol[m.id], plan.params), plan.params.targets[m.id]) === 'high').length;
  return (
    <section className="side-sec" data-sec="volume">
      <div className="ph">
        <h4>Volume per muscolo <small>{phaseInText(phaseOf(plan, mode === 'base' || week === 'MAP' ? '1' : w))}</small></h4>
      </div>
      <div className="kpis">
        <div><b>{total}</b><span>serie a settimana</span></div>
        <div><b>{cur.sessions.length}</b><span>sedute</span></div>
        <div><b>≈{Math.round(avgMin)}′</b><span>per seduta</span></div>
      </div>
      {info.deload ? <div className="callout info"><Icon n="info" s={14} /> Scarico: il volume cala di proposito, quindi le fasce non vengono segnalate.</div> : (low + high > 0 && <div className="callout warn"><Icon n="alert" s={14} /> {low > 0 && `${low} muscol${low === 1 ? 'o' : 'i'} sotto fascia`}{low > 0 && high > 0 && ' · '}{high > 0 && `${high} sopra fascia`}</div>)}
      <ul className="vlist">
        {rows.map((m) => {
          const t = plan.params.targets[m.id];
          const v = volOf(vol[m.id], plan.params);
          const st = info.deload ? 'none' : volumeStatus(v, t);
          return (
            <li key={m.id}>
              <button type="button" className={cx('vrow', hi === m.id && 'sel')} onClick={() => setHi(hi === m.id ? null : m.id)} aria-pressed={hi === m.id} title={`Clic per evidenziare gli esercizi di ${m.label.toLowerCase()}`}>
                <span className="vl">{m.label}</span>
                <span className="vbar" aria-hidden="true">
                  {t && <i className="band" style={{ left: (t[0] / maxV) * 100 + '%', width: ((t[1] - t[0]) / maxV) * 100 + '%' }} />}
                  <i className={cx('fill', st)} style={{ width: Math.min(100, (v / maxV) * 100) + '%' }} />
                </span>
                <span className="vn">{fmtNum(v)}</span>
                <span className="vf" title="Sedute in cui il muscolo è allenato direttamente">{vol[m.id].freq}×</span>
                <span className={cx('vs', st)}>{STATUS_LABEL[st]}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint small">La fascia chiara è l’intervallo indicativo per il livello scelto: sono solo avvisi, non bloccano nulla.</p>
      <h5>Serie a settimana, {isWeekly(plan.params) ? 'settimana per settimana' : 'scheda per scheda'}</h5>
      <div className="spark" role="img" aria-label="Serie a settimana in ogni scheda">
        {weeks.map((wk, i) => (
          <div key={wk} className={cx('sb', wk === w && mode !== 'base' && 'on', wk === 'D' && 'dl')} title={`${phaseOf(plan, wk).label}: ${totals[i]} serie a settimana`}>
            <div className="sbar"><i style={{ height: (totals[i] / maxT) * 100 + '%' }} /></div><span>{wk === 'D' ? 'Sc' : wk}</span><em>{totals[i]}</em>
          </div>
        ))}
      </div>
    </section>
  );
}

const Field = ({ label, hint, className, children }) => (
  <div className={'field' + (className ? ' ' + className : '')}><div className="fl"><label>{label}</label>{hint && <span className="sub">{hint}</span>}</div><div className="fc">{children}</div></div>
);

function ProgressionSection({ plan, dispatch }) {
  const p = plan.params;
  return (
    <section className="side-sec" data-sec="prog">
      <h4>Progressione</h4>
      <p className="hint small" data-prog-hint>{programSummary(plan).text}. Numero di {isWeekly(p) ? 'settimane' : 'schede'}, durate e scarico si cambiano nel riquadro «{isWeekly(p) ? 'Settimane del programma' : 'Schede e durata'}» della pagina Professionista; i valori di ogni {isWeekly(p) ? 'settimana' : 'scheda'} li vedi in «{isWeekly(p) ? 'Settimane' : 'Schede'}».</p>
      <Field label="Scala di sforzo"><Seg small label="Scala" value={p.scale} onChange={(v) => dispatch({ type: 'param', key: 'scale', value: v })} options={[{ v: 'RIR', l: 'RIR' }, { v: 'RPE', l: 'RPE' }]} /></Field>
      <p className="hint small">{p.scale === 'RPE' ? 'RPE = 10 − RIR: RPE 8 equivale a 2 ripetizioni in riserva.' : 'RIR = ripetizioni in riserva prima del cedimento.'} Cambiare scala non modifica i dati, solo come sono mostrati.</p>
      <Field className="stack" label="Livello del paziente" hint="Serve per le fasce di volume consigliate."><select className="sel" value={p.level} onChange={(e) => dispatch({ type: 'level', level: e.target.value })}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label} · {v.range[0]}–{v.range[1]} serie/sett.</option>)}</select></Field>
    </section>
  );
}

function AdvancedSection({ plan, dispatch, openProfiles, confirm }) {
  const p = plan.params;
  const ov = countOverrides(plan);
  const fx = countFixed(plan);
  const loadWeeks = Array.from({ length: p.weeks }, (_, i) => i + 1);
  const specFor = (wn) => p.spec.find((r) => r.week === wn) || { week: wn, groups: [], extra: 1 };
  const setSpec = (wn, patch) => {
    const next = { ...specFor(wn), ...patch };
    const list = [...p.spec.filter((r) => r.week !== wn), ...(next.groups.length ? [next] : [])].sort((a, b) => a.week - b.week);
    dispatch({ type: 'spec', spec: list });
  };
  const setT = (m, i, v) => { const t = p.targets[m] || LEVELS[p.level].range; const n = [...t]; n[i] = v; if (n[0] > n[1]) n[1 - i] = v; dispatch({ type: 'target', muscle: m, value: n }); };
  const [open, setOpen] = useState(false);
  return (
    <section className="side-sec adv" data-sec="adv">
      <button type="button" className="adv-h" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-adv>
        <h4>Avanzate</h4>
        <span className="sub">tipi di progressione, specializzazioni, fasce, durata</span>
        <Icon n={open ? 'down' : 'right'} s={15} />
      </button>
      {open && (
        <div className="adv-b">
          <div className="psec">
            <h5>Tipi di esercizio</h5>
            <p className="hint small">Ogni esercizio ha un «tipo» (Principale, Secondario, Isolamento, Core) che decide come cambiano ripetizioni, recuperi e {p.scale} da una {isWeekly(p) ? 'settimana' : 'scheda'} all’altra. Qui li modifichi.</p>
            <button type="button" className="btn" onClick={openProfiles}><Icon n="sliders" s={14} /> Modifica i tipi ({plan.profiles.length})</button>
          </div>

          <div className="psec">
            <h5>Valori scritti a mano</h5>
            <p className="hint small">
              <b>{fx}</b> valori «per tutte le {isWeekly(p) ? 'settimane' : 'schede'}» (celle con il puntino verde nella pagina Professionista) · <b>{ov}</b> modifiche di una sola {isWeekly(p) ? 'settimana' : 'scheda'} (puntino arancione in «{isWeekly(p) ? 'Settimane' : 'Schede'}»).
            </p>
            <div className="btn-col">
              {ov > 0 && <button type="button" className="btn sm" onClick={() => confirm({ title: `Annullare le modifiche di una sola ${isWeekly(p) ? 'settimana' : 'scheda'}?`, body: `Le ${ov} modifiche (serie, ripetizioni, recuperi, ${p.scale}) saranno rimosse e le ${isWeekly(p) ? 'settimane' : 'schede'} tornano a essere calcolate dalla progressione.`, yes: 'Annulla le modifiche', onYes: () => dispatch({ type: 'regen' }) })}>Annulla le {ov} modifiche di una sola {isWeekly(p) ? 'settimana' : 'scheda'}</button>}
              {fx > 0 && <button type="button" className="btn sm" onClick={() => confirm({ title: 'Tornare ai valori dei tipi di esercizio?', body: `I ${fx} valori scritti a mano «per tutte le ${isWeekly(p) ? 'settimane' : 'schede'}» (ripetizioni, recuperi, ${p.scale}) saranno rimossi: tornano quelli del tipo di ogni esercizio.`, yes: 'Ripristina', onYes: () => dispatch({ type: 'regen', fixed: true }) })}>Ripristina i {fx} valori scritti a mano</button>}
            </div>
          </div>

          <div className="psec">
            <h5>Scarico e cambio esercizi</h5>
            {p.deload && <Field label="Serie nello scarico" hint={`rispetto a ${phaseInText(phaseOf(plan, '1'))}`}><Seg small label="Scarico" value={p.deloadFactor} onChange={(v) => dispatch({ type: 'param', key: 'deloadFactor', value: v })} options={[{ v: 0.5, l: '50%' }, { v: 0.67, l: '67%' }, { v: 0.75, l: '75%' }]} /></Field>}
            <Field label="Cambio esercizi" hint={`varianti del gruppo 2 ogni… (${isWeekly(p) ? 'settimane' : 'schede'})`}><Seg small label="Blocco" value={p.blockLen} onChange={(v) => dispatch({ type: 'param', key: 'blockLen', value: v })} options={[2, 3, 4].map((n) => ({ v: n, l: String(n) }))} /></Field>
          </div>

          <div className="psec">
            <h5>Conteggio del volume</h5>
            <Field label="Serie contate"><Seg small label="Conteggio" value={p.countMode} onChange={(v) => dispatch({ type: 'param', key: 'countMode', value: v })} options={[{ v: 'diretto', l: 'Dirette' }, { v: 'frazionato', l: 'Frazionato' }]} /></Field>
            <p className="hint small">{p.countMode === 'diretto' ? 'Conta solo le serie in cui il muscolo è motore principale.' : `Conta 1 serie per i motori principali e ×${fmtNum(p.secW)} per i sinergisti (es. tricipiti nella panca).`}</p>
            <Field label="Sinergisti" hint="peso nel conteggio frazionato"><Seg small label="Sinergisti" value={p.secW} onChange={(v) => dispatch({ type: 'param', key: 'secW', value: v })} options={[{ v: 0, l: '0' }, { v: 0.33, l: '⅓' }, { v: 0.5, l: '½' }]} /></Field>
            <details className="det">
              <summary>Fasce per muscolo (serie/settimana)</summary>
              <ul className="tlist">
                {MUSCLES.map((m) => {
                  const t = p.targets[m.id];
                  return (
                    <li key={m.id}>
                      <label className="chk"><input type="checkbox" checked={!!t} onChange={(e) => dispatch({ type: 'target', muscle: m.id, value: e.target.checked ? [...LEVELS[p.level].range] : null })} /> {m.label}</label>
                      {t ? <span className="tin"><Cell w={46} label={`${m.label} minimo`} text={String(t[0])} parse={(s) => { const n = parseInt(s, 10); return n >= 0 && n <= 60 ? n : null; }} onCommit={(v) => setT(m.id, 0, v)} /> – <Cell w={46} label={`${m.label} massimo`} text={String(t[1])} parse={(s) => { const n = parseInt(s, 10); return n >= 0 && n <= 60 ? n : null; }} onCommit={(v) => setT(m.id, 1, v)} /></span> : <span className="sub">non monitorato</span>}
                    </li>
                  );
                })}
              </ul>
            </details>
          </div>

          <div className="psec">
            <h5>Specializzazioni</h5>
            <p className="hint small">Nelle {isWeekly(p) ? 'settimane scelte' : 'schede scelte'}, il primo esercizio del gruppo in ogni seduta riceve serie in più e gli esercizi del gruppo ricevono la nota «Specializzazione…». Per una priorità fissa spuntale tutte.</p>
            <div className="spec">
              {loadWeeks.map((wn) => {
                const r = specFor(wn);
                return (
                  <div key={wn} className="specrow">
                    <b>S{wn}</b>
                    <div className="chips">{SPEC_GROUPS.map((g) => <Chip key={g} tone="sel" on={r.groups.includes(g)} onClick={() => setSpec(wn, { groups: r.groups.includes(g) ? r.groups.filter((x) => x !== g) : [...r.groups, g] })}>{SPEC_LABEL[g]}</Chip>)}</div>
                    {r.groups.length > 0 && <select className="sel mini" value={r.extra} onChange={(e) => setSpec(wn, { extra: Number(e.target.value) })} aria-label={`Serie in più in ${phaseOf(plan, String(wn)).label}`}>{[1, 2, 3].map((n) => <option key={n} value={n}>+{n}</option>)}</select>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="psec">
            <h5>Stima della durata</h5>
            <Field label="Secondi per ripetizione"><Cell w={56} label="Secondi per ripetizione" text={String(p.secPerRep)} parse={(s) => { const n = parseFloat(s.replace(',', '.')); return n >= 1 && n <= 12 ? n : null; }} onCommit={(v) => dispatch({ type: 'param', key: 'secPerRep', value: v })} /></Field>
            <Field label="Cambio attrezzo" hint="secondi"><Cell w={56} label="Cambio attrezzo" text={String(p.setupSec)} parse={(s) => { const n = parseInt(s, 10); return n >= 0 && n <= 300 ? n : null; }} onCommit={(v) => dispatch({ type: 'param', key: 'setupSec', value: v })} /></Field>
            <Field label="Riscaldamento" hint="minuti"><Cell w={56} label="Riscaldamento" text={String(p.warmupMin)} parse={(s) => { const n = parseInt(s, 10); return n >= 0 && n <= 60 ? n : null; }} onCommit={(v) => dispatch({ type: 'param', key: 'warmupMin', value: v })} /></Field>
          </div>
        </div>
      )}
    </section>
  );
}

export function ProfilesModal({ plan, dispatch, onClose }) {
  const profiles = profilesOf(plan); // con il tipo «Cardio» anche nelle schede fatte prima che esistesse
  const [sel, setSel] = useState(plan.profiles[0].id);
  const prof = profiles.find((x) => x.id === sel) || plan.profiles[0];
  const cardio = prof.tier === 'Cardio';
  const used = JSON.stringify(plan.sessions).includes(`"role":"${prof.id}"`);
  const prevLen = useRef(plan.profiles.length);
  useEffect(() => {
    if (plan.profiles.length > prevLen.current) setSel(plan.profiles[plan.profiles.length - 1].id);
    prevLen.current = plan.profiles.length;
  }, [plan.profiles.length]);
  const scale = plan.params.scale;
  const heads = ['1', '2', '3', '4', '5', '6', 'Scarico'];
  const ww = isWeekly(plan.params) ? 'settimana' : 'scheda';
  const wave = (i, field, value) => dispatch({ type: 'profile.wave', id: prof.id, week: i, field, value });
  return (
    <Modal title="Tipi di esercizio e progressione" onClose={onClose} wide>
      <p className="hint">Ogni colonna è una {ww} del programma (1 = {ww} 1). Con più di 6 {ww === 'scheda' ? 'schede' : 'settimane'} il ciclo ricomincia dalla colonna 1; lo scarico usa l’ultima colonna. I valori modificati si applicano a tutti gli esercizi di questo tipo, tranne a quelli che hai scritto a mano.</p>
      <div className="prof-top">
        <select className="sel" value={prof.id} onChange={(e) => setSel(e.target.value)} aria-label="Tipo">{profiles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <TextCommit multiline={false} className="prof-name" value={prof.name} onCommit={(t) => t.trim() && dispatch({ type: 'profile.rename', id: prof.id, name: t.trim() })} aria-label="Nome del tipo" />
        <button type="button" className="btn sm" onClick={() => dispatch({ type: 'profile.add', from: prof.id })}><Icon n="copy" s={13} /> Duplica</button>
        <button type="button" className="btn sm danger" disabled={used || plan.profiles.length <= 1} title={used ? 'Il tipo è usato da almeno un esercizio' : 'Elimina tipo'} onClick={() => { const next = plan.profiles.find((x) => x.id !== prof.id).id; dispatch({ type: 'profile.del', id: prof.id }); setSel(next); }}><Icon n="trash" s={13} /> Elimina</button>
      </div>
      <div className="mx-scroll">
        <table className="mx prof">
          <thead><tr><th /> {heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            <tr><th>{cardio ? 'Minuti' : 'Ripetizioni'}</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`${cardio ? 'Minuti' : 'Reps'} ${heads[i]}`} text={fmtRange(wv.reps)} parse={parseRange} onCommit={(v) => wave(i, 'reps', v)} /></td>)}</tr>
            {!cardio && <><tr><th>Recupero</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`Recupero ${heads[i]}`} text={fmtRest(wv.rest)} parse={parseRest} onCommit={(v) => wave(i, 'rest', v)} /></td>)}</tr>
            <tr><th>{scale}</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`${scale} ${heads[i]}`} text={fmtRir(wv.rir, scale)} parse={(s) => parseRir(s, scale)} onCommit={(v) => wave(i, 'rir', v)} /></td>)}</tr></>}
            <tr><th>Δ serie</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`Delta serie ${heads[i]}`} text={String(wv.sets || 0)} parse={(s) => { const n = parseInt(s, 10); return n >= -5 && n <= 5 ? n : null; }} onCommit={(v) => wave(i, 'sets', v)} /></td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="hint small">Δ serie si somma alle serie di base dell’esercizio (nello scarico le serie sono invece ridotte in percentuale, vedi Avanzate).</p>
    </Modal>
  );
}

