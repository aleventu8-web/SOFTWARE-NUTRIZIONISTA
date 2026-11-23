import { EMBED } from './embed.js';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Icon, Cell, Chip, Seg, TextCommit, Modal, fmtNum, cx } from './ui.jsx';
import {
  MUSCLES, MUSCLE_LABEL, SPEC_GROUPS, SPEC_LABEL, LEVELS, weekList, weekInfo, weekVolume, volumeStatus, volOf,
  fmtRange, fmtRest, fmtRir, parseRange, parseRest, parseRir, countOverrides,
} from './engine.js';

const STATUS_LABEL = { ok: 'in range', low: 'sotto', zero: 'assente', high: 'sopra', none: '' };

export function VolumePanel({ plan, lib, allWeeks, week, hi, setHi, dispatch }) {
  const weeks = weekList(plan.params);
  const w = week === 'MAP' ? '1' : week;
  const idx = Math.max(0, weeks.indexOf(w));
  const cur = allWeeks[idx];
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
    <div className="panel">
      <div className="ph">
        <h4>Volume settimanale <small>{info.label}</small></h4>
        <Seg small label="Conteggio" value={plan.params.countMode} onChange={(v) => dispatch({ type: 'param', key: 'countMode', value: v })} options={[{ v: 'diretto', l: 'Dirette' }, { v: 'frazionato', l: 'Frazionato' }]} />
      </div>
      <p className="hint small">
        {plan.params.countMode === 'diretto' ? 'Conta solo le serie in cui il muscolo è motore principale.' : `Conta 1 serie per i motori principali e ×${fmtNum(plan.params.secW)} per i sinergisti (es. tricipiti nella panca).`}
        {' '}Le fasce sono indicative e non bloccano nulla.
      </p>
      <div className="kpis">
        <div><b>{total}</b><span>serie totali</span></div>
        <div><b>{cur.sessions.length}</b><span>sedute</span></div>
        <div><b>≈{Math.round(avgMin)}′</b><span>per seduta</span></div>
      </div>
      {info.deload ? <div className="callout info"><Icon n="info" s={14} /> Deload: il volume cala di proposito, quindi le fasce non vengono segnalate.</div> : (low + high > 0 && <div className="callout warn"><Icon n="alert" s={14} /> {low > 0 && `${low} muscol${low === 1 ? 'o' : 'i'} sotto fascia`}{low > 0 && high > 0 && ' · '}{high > 0 && `${high} sopra fascia`}</div>)}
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
      <h5>Serie totali per settimana</h5>
      <div className="spark" role="img" aria-label="Serie totali per settimana">
        {weeks.map((wk, i) => (
          <div key={wk} className={cx('sb', wk === w && 'on', wk === 'D' && 'dl')} title={`${wk === 'D' ? 'Deload' : 'Sett. ' + wk}: ${totals[i]} serie`}>
            <div className="sbar"><i style={{ height: (totals[i] / maxT) * 100 + '%' }} /></div><span>{wk === 'D' ? 'D' : wk}</span><em>{totals[i]}</em>
          </div>
        ))}
      </div>
    </div>
  );
}

const Field = ({ label, hint, children }) => (
  <div className="field"><div className="fl"><label>{label}</label>{hint && <span className="sub">{hint}</span>}</div><div className="fc">{children}</div></div>
);

export function ParamsPanel({ plan, dispatch, openProfiles, confirm }) {
  const p = plan.params;
  const ov = countOverrides(plan);
  const loadWeeks = Array.from({ length: p.weeks }, (_, i) => i + 1);
  const specFor = (wn) => p.spec.find((r) => r.week === wn) || { week: wn, groups: [], extra: 1 };
  const setSpec = (wn, patch) => {
    const next = { ...specFor(wn), ...patch };
    const list = [...p.spec.filter((r) => r.week !== wn), ...(next.groups.length ? [next] : [])].sort((a, b) => a.week - b.week);
    dispatch({ type: 'spec', spec: list });
  };
  const setT = (m, i, v) => { const t = p.targets[m] || LEVELS[p.level].range; const n = [...t]; n[i] = v; if (n[0] > n[1]) n[1 - i] = v; dispatch({ type: 'target', muscle: m, value: n }); };
  return (
    <div className="panel">
      <div className="ph"><h4>Parametri del piano</h4></div>
      <p className="hint small">Impostazioni modificabili in qualsiasi momento: il motore ricalcola le settimane senza toccare le tue eccezioni manuali.</p>

      <section className="psec">
        <h5>Struttura</h5>
        <Field label="Frequenza" hint="sedute a settimana"><b>{plan.sessions.length}</b> <button type="button" className="btn sm" onClick={() => dispatch({ type: 'session.add' })}><Icon n="plus" s={12} /> Seduta</button></Field>
      </section>

      <section className="psec">
        <h5>Mesociclo</h5>
        <Field label="Settimane di carico"><Seg small label="Settimane" value={p.weeks} onChange={(v) => dispatch({ type: 'param', key: 'weeks', value: v })} options={[3, 4, 5, 6, 7, 8].map((n) => ({ v: n, l: String(n) }))} /></Field>
        <Field label="Deload finale"><label className="chk"><input type="checkbox" checked={p.deload} onChange={(e) => dispatch({ type: 'param', key: 'deload', value: e.target.checked })} /> includi settimana di scarico</label></Field>
        {p.deload && <Field label="Serie nel deload" hint="rispetto alla sett. 1"><Seg small label="Deload" value={p.deloadFactor} onChange={(v) => dispatch({ type: 'param', key: 'deloadFactor', value: v })} options={[{ v: 0.5, l: '50%' }, { v: 0.67, l: '67%' }, { v: 0.75, l: '75%' }]} /></Field>}
        <Field label="Cambio varianti" hint="esercizi del blocco 2 ogni…"><Seg small label="Blocco" value={p.blockLen} onChange={(v) => dispatch({ type: 'param', key: 'blockLen', value: v })} options={[2, 3, 4].map((n) => ({ v: n, l: n + ' sett.' }))} /></Field>
      </section>

      <section className="psec">
        <h5>Intensità</h5>
        <Field label="Scala di sforzo"><Seg small label="Scala" value={p.scale} onChange={(v) => dispatch({ type: 'param', key: 'scale', value: v })} options={[{ v: 'RIR', l: 'RIR' }, { v: 'RPE', l: 'RPE' }]} /></Field>
        <p className="hint small">{p.scale === 'RPE' ? 'RPE = 10 − RIR: RPE 8 equivale a 2 ripetizioni in riserva.' : 'RIR = ripetizioni in riserva prima del cedimento.'} Cambiare scala non modifica i dati, solo come sono mostrati.</p>
      </section>

      <section className="psec">
        <h5>Volume di riferimento</h5>
        <Field label="Livello del cliente" hint="punto di partenza"><select className="sel" value={p.level} onChange={(e) => dispatch({ type: 'level', level: e.target.value })}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label} · {v.range[0]}–{v.range[1]} serie/sett.</option>)}</select></Field>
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
      </section>

      <section className="psec">
        <h5>Specializzazioni</h5>
        <p className="hint small">Nelle settimane scelte, il primo esercizio del gruppo in ogni seduta riceve serie in più e gli esercizi del gruppo ricevono la nota «Specializzazione…». Per una priorità fissa spunta tutte le settimane.</p>
        <div className="spec">
          {loadWeeks.map((wn) => {
            const r = specFor(wn);
            return (
              <div key={wn} className="specrow">
                <b>S{wn}</b>
                <div className="chips">{SPEC_GROUPS.map((g) => <Chip key={g} tone="sel" on={r.groups.includes(g)} onClick={() => setSpec(wn, { groups: r.groups.includes(g) ? r.groups.filter((x) => x !== g) : [...r.groups, g] })}>{SPEC_LABEL[g]}</Chip>)}</div>
                {r.groups.length > 0 && <select className="sel mini" value={r.extra} onChange={(e) => setSpec(wn, { extra: Number(e.target.value) })} aria-label={`Serie in più nella settimana ${wn}`}>{[1, 2, 3].map((n) => <option key={n} value={n}>+{n}</option>)}</select>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="psec">
        <h5>Stima della durata</h5>
        <Field label="Secondi per ripetizione"><Cell w={56} label="Secondi per ripetizione" text={String(p.secPerRep)} parse={(s) => { const n = parseFloat(s.replace(',', '.')); return n >= 1 && n <= 12 ? n : null; }} onCommit={(v) => dispatch({ type: 'param', key: 'secPerRep', value: v })} /></Field>
        <Field label="Cambio attrezzo" hint="secondi"><Cell w={56} label="Cambio attrezzo" text={String(p.setupSec)} parse={(s) => { const n = parseInt(s, 10); return n >= 0 && n <= 300 ? n : null; }} onCommit={(v) => dispatch({ type: 'param', key: 'setupSec', value: v })} /></Field>
        <Field label="Riscaldamento" hint="minuti"><Cell w={56} label="Riscaldamento" text={String(p.warmupMin)} parse={(s) => { const n = parseInt(s, 10); return n >= 0 && n <= 60 ? n : null; }} onCommit={(v) => dispatch({ type: 'param', key: 'warmupMin', value: v })} /></Field>
      </section>

      <section className="psec">
        <h5>Profili di progressione</h5>
        <p className="hint small">Ogni esercizio ha un «ruolo» che decide come cambiano reps, recuperi e {p.scale} da una settimana all'altra (le tue «onde»).</p>
        <button type="button" className="btn" onClick={openProfiles}><Icon n="sliders" s={14} /> Modifica i profili ({plan.profiles.length})</button>
        <p className="hint small" style={{ marginTop: 10 }}>
          <b>{ov}</b> eccezioni manuali in questo piano: sono le celle con il punto arancione, cioè i valori che si discostano dalla regola del profilo (nei protocolli importati dai tuoi fogli sono le variazioni fatte a mano).{' '}
          {ov > 0 && <button type="button" className="link" onClick={() => confirm({ title: 'Ripristinare i valori del profilo?', body: `Le ${ov} eccezioni numeriche (serie, reps, recuperi, ${p.scale}) saranno rimosse e le settimane tornano a essere generate dai profili.`, yes: 'Ripristina', onYes: () => dispatch({ type: 'regen' }) })}>Ripristina tutte</button>}
        </p>
      </section>
    </div>
  );
}

export function ProfilesModal({ plan, dispatch, onClose }) {
  const [sel, setSel] = useState(plan.profiles[0].id);
  const prof = plan.profiles.find((x) => x.id === sel) || plan.profiles[0];
  const used = JSON.stringify(plan.sessions).includes(`"role":"${prof.id}"`);
  const prevLen = useRef(plan.profiles.length);
  useEffect(() => {
    if (plan.profiles.length > prevLen.current) setSel(plan.profiles[plan.profiles.length - 1].id);
    prevLen.current = plan.profiles.length;
  }, [plan.profiles.length]);
  const scale = plan.params.scale;
  const heads = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'Deload'];
  const wave = (i, field, value) => dispatch({ type: 'profile.wave', id: prof.id, week: i, field, value });
  return (
    <Modal title="Profili di progressione" onClose={onClose} wide>
      <p className="hint">Ogni colonna è una settimana del mesociclo. Se il piano ha più di 6 settimane di carico il ciclo ricomincia da S1; il deload usa l'ultima colonna. I valori modificati si applicano a tutti gli esercizi con questo ruolo, tranne alle celle con eccezione manuale.</p>
      <div className="prof-top">
        <select className="sel" value={prof.id} onChange={(e) => setSel(e.target.value)} aria-label="Profilo">{plan.profiles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <TextCommit multiline={false} className="prof-name" value={prof.name} onCommit={(t) => t.trim() && dispatch({ type: 'profile.rename', id: prof.id, name: t.trim() })} aria-label="Nome del profilo" />
        <button type="button" className="btn sm" onClick={() => dispatch({ type: 'profile.add', from: prof.id })}><Icon n="copy" s={13} /> Duplica</button>
        <button type="button" className="btn sm danger" disabled={used || plan.profiles.length <= 1} title={used ? 'Il profilo è usato da almeno un esercizio' : 'Elimina profilo'} onClick={() => { const next = plan.profiles.find((x) => x.id !== prof.id).id; dispatch({ type: 'profile.del', id: prof.id }); setSel(next); }}><Icon n="trash" s={13} /> Elimina</button>
      </div>
      <div className="mx-scroll">
        <table className="mx prof">
          <thead><tr><th /> {heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            <tr><th>Ripetizioni</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`Reps ${heads[i]}`} text={fmtRange(wv.reps)} parse={parseRange} onCommit={(v) => wave(i, 'reps', v)} /></td>)}</tr>
            <tr><th>Recupero</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`Recupero ${heads[i]}`} text={fmtRest(wv.rest)} parse={parseRest} onCommit={(v) => wave(i, 'rest', v)} /></td>)}</tr>
            <tr><th>{scale}</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`${scale} ${heads[i]}`} text={fmtRir(wv.rir, scale)} parse={(s) => parseRir(s, scale)} onCommit={(v) => wave(i, 'rir', v)} /></td>)}</tr>
            <tr><th>Δ serie</th>{prof.waves.map((wv, i) => <td key={i}><Cell w={74} label={`Delta serie ${heads[i]}`} text={String(wv.sets || 0)} parse={(s) => { const n = parseInt(s, 10); return n >= -5 && n <= 5 ? n : null; }} onCommit={(v) => wave(i, 'sets', v)} /></td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="hint small">Δ serie si somma alle serie di base dell'esercizio (nel deload le serie sono invece ridotte in percentuale, vedi Parametri).</p>
    </Modal>
  );
}

export function TextsPanel({ plan, dispatch }) {
  const t = plan.text;
  const setArr = (key, i, patch) => dispatch({ type: 'text', patch: { [key]: t[key].map((x, j) => (j === i ? { ...x, ...patch } : x)) } });
  const addArr = (key, item) => dispatch({ type: 'text', patch: { [key]: [...t[key], item] } });
  const delArr = (key, i) => dispatch({ type: 'text', patch: { [key]: t[key].filter((_, j) => j !== i) } });
  return (
    <div className="panel">
      <div className="ph"><h4>Testi della scheda</h4></div>
      <p className="hint small">Sono i blocchi di testo generali che compaiono nella prima pagina della scheda cliente (come il tuo foglio «SCHEDA»). Ogni piano parte da una copia dei testi standard.</p>

      <section className="psec">
        <h5>Note del piano</h5>
        <div className="nfield"><label>Nota per il cliente <span className="sub">(prima pagina)</span></label><TextCommit rows={2} value={plan.planNote} placeholder="Es. Obiettivo del ciclo, regole del periodo…" onCommit={(v) => dispatch({ type: 'plan', patch: { planNote: v } })} /></div>
        <div className="nfield coach"><label><Icon n="lock" s={12} /> Appunto tecnico <span className="sub">(privato)</span></label><TextCommit rows={3} value={plan.planNoteCoach} placeholder="Es. anamnesi, limitazioni, obiettivi concordati…" onCommit={(v) => dispatch({ type: 'plan', patch: { planNoteCoach: v } })} /></div>
      </section>

      <section className="psec">
        <h5>Principi dell'allenamento</h5>
        {t.principi.map((x, i) => (
          <div className="tcard" key={i}>
            <div className="trow"><TextCommit multiline={false} className="ico" value={x.icon} onCommit={(v) => setArr('principi', i, { icon: v })} aria-label="Icona" /><TextCommit multiline={false} value={x.title} onCommit={(v) => setArr('principi', i, { title: v })} aria-label="Titolo" /><button type="button" className="iconbtn" onClick={() => delArr('principi', i)} aria-label="Rimuovi"><Icon n="trash" s={14} /></button></div>
            <TextCommit rows={2} value={x.body} onCommit={(v) => setArr('principi', i, { body: v })} />
          </div>
        ))}
        <button type="button" className="btn sm" onClick={() => addArr('principi', { icon: '•', title: 'Nuovo principio', body: '' })}><Icon n="plus" s={12} /> Aggiungi</button>
      </section>

      <section className="psec">
        <h5>Riscaldamento</h5>
        {t.riscaldamento.map((x, i) => (
          <div className="tcard" key={i}>
            <div className="trow"><TextCommit multiline={false} className="tm" value={x.time} onCommit={(v) => setArr('riscaldamento', i, { time: v })} aria-label="Durata" /><TextCommit multiline={false} value={x.title} onCommit={(v) => setArr('riscaldamento', i, { title: v })} aria-label="Titolo" /><button type="button" className="iconbtn" onClick={() => delArr('riscaldamento', i)} aria-label="Rimuovi"><Icon n="trash" s={14} /></button></div>
            <TextCommit rows={2} value={x.body} onCommit={(v) => setArr('riscaldamento', i, { body: v })} />
          </div>
        ))}
        <button type="button" className="btn sm" onClick={() => addArr('riscaldamento', { time: '5 min', title: 'Nuova fase', body: '' })}><Icon n="plus" s={12} /> Aggiungi</button>
      </section>

      <section className="psec">
        <h5>Come progredire</h5>
        <TextCommit rows={8} value={t.progressione} onCommit={(v) => dispatch({ type: 'text', patch: { progressione: v } })} />
      </section>

      <section className="psec">
        <h5>Legenda</h5>
        {t.legenda.map((x, i) => (
          <div className="tcard" key={i}>
            <div className="trow"><TextCommit multiline={false} className="tm" value={x.k} onCommit={(v) => setArr('legenda', i, { k: v })} aria-label="Sigla" /><span className="sp" /><button type="button" className="iconbtn" onClick={() => delArr('legenda', i)} aria-label="Rimuovi"><Icon n="trash" s={14} /></button></div>
            <TextCommit rows={2} value={x.v} onCommit={(v) => setArr('legenda', i, { v })} />
          </div>
        ))}
        <button type="button" className="btn sm" onClick={() => addArr('legenda', { k: 'SIGLA', v: '' })}><Icon n="plus" s={12} /> Aggiungi</button>
      </section>

      <section className="psec">
        <h5>Piè di pagina e professionista</h5>
        <div className="nfield"><label>Consiglio finale</label><TextCommit multiline={false} value={t.footerTip} onCommit={(v) => dispatch({ type: 'text', patch: { footerTip: v } })} /></div>
        <div className="nfield"><label>Riferimento</label><TextCommit multiline={false} value={t.footerRef} onCommit={(v) => dispatch({ type: 'text', patch: { footerRef: v } })} /></div>
        {EMBED
          ? <p className="hint small">Nome, qualifica e contatti del professionista si scrivono una volta sola in «Il mio studio» (menu in alto a destra) e valgono per tutte le schede e le diete.</p>
          : <>
        <div className="nfield"><label>Professionista</label><TextCommit multiline={false} value={t.pro.name} onCommit={(v) => dispatch({ type: 'text', patch: { pro: { ...t.pro, name: v } } })} /></div>
        <div className="nfield"><label>Qualifica</label><TextCommit multiline={false} value={t.pro.role} onCommit={(v) => dispatch({ type: 'text', patch: { pro: { ...t.pro, role: v } } })} /></div>
        <div className="nfield"><label>Sito</label><TextCommit multiline={false} value={t.pro.web} onCommit={(v) => dispatch({ type: 'text', patch: { pro: { ...t.pro, web: v } } })} /></div>
          </>}
      </section>
    </div>
  );
}
