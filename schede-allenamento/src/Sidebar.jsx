// Colonna a destra dei passi 1–3: note importanti (private) e volume per muscolo. Qui anche le regole della progressione
// sopra la tabella del passo 3 (tipi di progressione, specializzazioni, valori scritti a mano: ProgressRules) e la finestra
// dei tipi di progressione (ProfilesModal). Le impostazioni del programma (livello, scala, scarico, fasce, durata) sono nel passo 1.
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { phaseOf, phaseInText, programSummary, isWeekly } from '../../src/phases.js';
import { Icon, Cell, Chip, TextCommit, Modal, fmtNum, cx } from './ui.jsx';
import {
  MUSCLES,
  SPEC_GROUPS,
  SPEC_LABEL,
  weekList,
  weekInfo,
  weekVolume,
  volumeStatus,
  volOf,
  fmtRange,
  fmtRest,
  fmtRir,
  profilesOf,
  parseRange,
  parseRest,
  parseRir,
  countOverrides,
  countFixed,
} from './engine.js';

const STATUS_LABEL = { ok: 'in range', low: 'sotto', zero: 'assente', high: 'sopra', none: '' };

// ---------- colonna a destra ----------
// view: 'program' | 'pro' | 'weeks'; in una scheda del passo 3 il volume è quello della scheda aperta
export function SidePanel({ plan, lib, allWeeks, baseWeek, week, hi, setHi, dispatch, view, protoEdit }) {
  const mode = view === 'weeks' && week !== 'MAP' ? 'week' : 'base';
  return (
    <aside className="side" data-tour="e-side" aria-label="Pannello laterale">
      {!protoEdit && <ImportantSection plan={plan} dispatch={dispatch} />}
      <VolumeSection
        plan={plan}
        lib={lib}
        allWeeks={allWeeks}
        baseWeek={baseWeek}
        week={week}
        hi={hi}
        setHi={setHi}
        mode={mode}
      />
    </aside>
  );
}

function ImportantSection({ plan, dispatch }) {
  const filled = !!(plan.important || '').trim();
  return (
    <section className={cx('side-sec imp-sec', filled && 'filled')} data-sec="important" data-important>
      <h4>
        <Icon n="lock" s={13} /> Note importanti
      </h4>
      <TextCommit
        rows={2}
        value={plan.important}
        placeholder="es. infortunio da non caricare, da rivedere dopo 4 settimane…"
        onCommit={(v) => dispatch({ type: 'plan', patch: { important: v } })}
        data-important-text
      />
      <p className="hint small">
        Solo per te: restano nel programma e non compaiono nel PDF. Per una nota che il paziente deve leggere usa «Nota
        per il paziente».
      </p>
    </section>
  );
}

function VolumeSection({ plan, lib, allWeeks, baseWeek, week, hi, setHi, mode }) {
  const weeks = weekList(plan.params);
  const w = week === 'MAP' || mode === 'base' ? '1' : week;
  const idx = Math.max(0, weeks.indexOf(w));
  const cur = mode === 'base' && baseWeek ? baseWeek : allWeeks[idx]; // nei passi 1 e 2 il volume è quello della scheda come l'hai progettata
  const info = weekInfo(plan.params, w);
  const { vol } = useMemo(() => weekVolume(cur, lib, plan.params), [cur, lib, plan.params]);
  const rows = MUSCLES.filter((m) => plan.params.targets[m.id] || volOf(vol[m.id], plan.params) > 0);
  const maxV =
    Math.max(
      12,
      ...rows.map((m) => Math.max(volOf(vol[m.id], plan.params), (plan.params.targets[m.id] || [0, 0])[1])),
    ) * 1.08;
  const total = cur.sessions.reduce((a, s) => a + s.sets, 0);
  const avgMin = cur.sessions.length
    ? cur.sessions.reduce((a, s) => a + s.minutes + plan.params.warmupMin, 0) / cur.sessions.length
    : 0;
  const totals = allWeeks.map((aw) => aw.sessions.reduce((a, s) => a + s.sets, 0));
  const maxT = Math.max(1, ...totals);
  const low = rows.filter(
    (m) =>
      !info.deload && ['low', 'zero'].includes(volumeStatus(volOf(vol[m.id], plan.params), plan.params.targets[m.id])),
  ).length;
  const high = rows.filter(
    (m) => !info.deload && volumeStatus(volOf(vol[m.id], plan.params), plan.params.targets[m.id]) === 'high',
  ).length;
  return (
    <section className="side-sec" data-sec="volume">
      <div className="ph">
        <h4>
          Volume per muscolo <small>{phaseInText(phaseOf(plan, mode === 'base' || week === 'MAP' ? '1' : w))}</small>
        </h4>
      </div>
      <div className="kpis">
        <div>
          <b>{total}</b>
          <span>serie a settimana</span>
        </div>
        <div>
          <b>{cur.sessions.length}</b>
          <span>sedute</span>
        </div>
        <div>
          <b>≈{Math.round(avgMin)}′</b>
          <span>per seduta</span>
        </div>
      </div>
      {info.deload ? (
        <div className="callout info">
          <Icon n="info" s={14} /> Scarico: il volume cala di proposito, quindi le fasce non vengono segnalate.
        </div>
      ) : (
        low + high > 0 && (
          <div className="callout warn">
            <Icon n="alert" s={14} /> {low > 0 && `${low} muscol${low === 1 ? 'o' : 'i'} sotto fascia`}
            {low > 0 && high > 0 && ' · '}
            {high > 0 && `${high} sopra fascia`}
          </div>
        )
      )}
      <ul className="vlist">
        {rows.map((m) => {
          const t = plan.params.targets[m.id];
          const v = volOf(vol[m.id], plan.params);
          const st = info.deload ? 'none' : volumeStatus(v, t);
          return (
            <li key={m.id}>
              <button
                type="button"
                className={cx('vrow', hi === m.id && 'sel')}
                onClick={() => setHi(hi === m.id ? null : m.id)}
                aria-pressed={hi === m.id}
                title={`Clic per evidenziare gli esercizi di ${m.label.toLowerCase()}`}
              >
                <span className="vl">{m.label}</span>
                <span className="vbar" aria-hidden="true">
                  {t && (
                    <i
                      className="band"
                      style={{ left: (t[0] / maxV) * 100 + '%', width: ((t[1] - t[0]) / maxV) * 100 + '%' }}
                    />
                  )}
                  <i className={cx('fill', st)} style={{ width: Math.min(100, (v / maxV) * 100) + '%' }} />
                </span>
                <span className="vn">{fmtNum(v)}</span>
                <span className="vf" title="Sedute in cui il muscolo è allenato direttamente">
                  {vol[m.id].freq}×
                </span>
                <span className={cx('vs', st)}>{STATUS_LABEL[st]}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint small">
        La fascia chiara è l’intervallo indicativo per il livello scelto: sono solo avvisi, non bloccano nulla.
      </p>
      <h5>Serie a settimana, {isWeekly(plan.params) ? 'settimana per settimana' : 'scheda per scheda'}</h5>
      <div className="spark" role="img" aria-label="Serie a settimana in ogni scheda">
        {weeks.map((wk, i) => (
          <div
            key={wk}
            className={cx('sb', wk === w && mode !== 'base' && 'on', wk === 'D' && 'dl')}
            title={`${phaseOf(plan, wk).label}: ${totals[i]} serie a settimana`}
          >
            <div className="sbar">
              <i style={{ height: (totals[i] / maxT) * 100 + '%' }} />
            </div>
            <span>{wk === 'D' ? 'Sc' : wk}</span>
            <em>{totals[i]}</em>
          </div>
        ))}
      </div>
    </section>
  );
}

// passo 3, sopra la tabella: tipi di progressione, specializzazioni e valori scritti a mano
export function ProgressRules({ plan, dispatch, openProfiles, confirm }) {
  const p = plan.params;
  const wk = isWeekly(p);
  const one = wk ? 'settimana' : 'scheda';
  const all = wk ? 'settimane' : 'schede';
  const ov = countOverrides(plan);
  const fx = countFixed(plan);
  const loadWeeks = Array.from({ length: p.weeks }, (_, i) => i + 1);
  const specFor = (wn) => p.spec.find((r) => r.week === wn) || { week: wn, groups: [], extra: 1 };
  const setSpec = (wn, patch) => {
    const next = { ...specFor(wn), ...patch };
    const list = [...p.spec.filter((r) => r.week !== wn), ...(next.groups.length ? [next] : [])].sort(
      (a, b) => a.week - b.week,
    );
    dispatch({ type: 'spec', spec: list });
  };
  const [openSpec, setOpenSpec] = useState(false);
  const specText = p.spec.length
    ? p.spec
        .map((r) => `S${r.week}: ${r.groups.map((g) => SPEC_LABEL[g].toLowerCase()).join(', ')} +${r.extra}`)
        .join(' · ')
    : 'nessuna';
  return (
    <section className="card pr-card" data-sec="prog">
      <div className="pr-row">
        <div className="pr-box">
          <h5>Tipi di esercizio</h5>
          <p className="hint small" data-prog-hint>
            {programSummary(plan).text}. Il tipo decide come cambiano ripetizioni, recuperi, {p.scale} e serie da una{' '}
            {one} all’altra.
          </p>
          <button type="button" className="btn sm" onClick={openProfiles} data-open-profiles>
            <Icon n="sliders" s={13} /> Modifica i tipi ({plan.profiles.length})
          </button>
        </div>
        <div className="pr-box">
          <h5>Specializzazioni</h5>
          <p className="hint small">{specText}</p>
          <button
            type="button"
            className="btn sm"
            onClick={() => setOpenSpec((o) => !o)}
            aria-expanded={openSpec}
            data-spec-toggle
          >
            {openSpec ? 'Chiudi' : 'Scegli'}
          </button>
        </div>
        <div className="pr-box">
          <h5>Valori scritti a mano</h5>
          <p className="hint small">
            <b>{ov}</b> solo in una {one} (arancioni) · <b>{fx}</b> per tutte le {all} (puntino verde nel passo 2)
          </p>
          <div className="pr-btns">
            {ov > 0 && (
              <button
                type="button"
                className="btn sm"
                onClick={() =>
                  confirm({
                    title: `Togliere i valori di una sola ${one}?`,
                    body: `I ${ov} valori scritti in una sola ${one} (serie, ripetizioni, recuperi, ${p.scale}, carichi, tempi, tecniche, cardio) saranno rimossi e le ${all} tornano a seguire la progressione.`,
                    yes: 'Togli i valori',
                    onYes: () => dispatch({ type: 'regen' }),
                  })
                }
              >
                Togli i {ov} valori di una {one}
              </button>
            )}
            {fx > 0 && (
              <button
                type="button"
                className="btn sm"
                onClick={() =>
                  confirm({
                    title: 'Tornare ai valori dei tipi di esercizio?',
                    body: `I ${fx} valori scritti a mano «per tutte le ${all}» (ripetizioni, recuperi, ${p.scale}) saranno rimossi: tornano quelli del tipo di ogni esercizio. Carichi e tempi restano.`,
                    yes: 'Ripristina',
                    onYes: () => dispatch({ type: 'regen', fixed: true }),
                  })
                }
              >
                Ripristina i {fx} valori per tutte
              </button>
            )}
          </div>
        </div>
      </div>
      {openSpec && (
        <div className="pr-spec">
          <p className="hint small">
            Nelle {all} scelte il primo esercizio del gruppo in ogni seduta riceve serie in più e gli esercizi del
            gruppo ricevono la nota «Specializzazione…». Per una priorità fissa spuntale tutte.
          </p>
          <div className="spec">
            {loadWeeks.map((wn) => {
              const r = specFor(wn);
              return (
                <div key={wn} className="specrow">
                  <b>S{wn}</b>
                  <div className="chips">
                    {SPEC_GROUPS.map((g) => (
                      <Chip
                        key={g}
                        tone="sel"
                        on={r.groups.includes(g)}
                        onClick={() =>
                          setSpec(wn, {
                            groups: r.groups.includes(g) ? r.groups.filter((x) => x !== g) : [...r.groups, g],
                          })
                        }
                      >
                        {SPEC_LABEL[g]}
                      </Chip>
                    ))}
                  </div>
                  {r.groups.length > 0 && (
                    <select
                      className="sel mini"
                      value={r.extra}
                      onChange={(e) => setSpec(wn, { extra: Number(e.target.value) })}
                      aria-label={`Serie in più in ${phaseOf(plan, String(wn)).label}`}
                    >
                      {[1, 2, 3].map((n) => (
                        <option key={n} value={n}>
                          +{n}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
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
      <p className="hint">
        Ogni colonna è una {ww} del programma (1 = {ww} 1). Con più di 6 {ww === 'scheda' ? 'schede' : 'settimane'} il
        ciclo ricomincia dalla colonna 1; lo scarico usa l’ultima colonna. I valori modificati si applicano a tutti gli
        esercizi di questo tipo, tranne a quelli che hai scritto a mano.
      </p>
      <div className="prof-top">
        <select className="sel" value={prof.id} onChange={(e) => setSel(e.target.value)} aria-label="Tipo">
          {profiles.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <TextCommit
          multiline={false}
          className="prof-name"
          value={prof.name}
          onCommit={(t) => t.trim() && dispatch({ type: 'profile.rename', id: prof.id, name: t.trim() })}
          aria-label="Nome del tipo"
        />
        <button type="button" className="btn sm" onClick={() => dispatch({ type: 'profile.add', from: prof.id })}>
          <Icon n="copy" s={13} /> Duplica
        </button>
        <button
          type="button"
          className="btn sm danger"
          disabled={used || plan.profiles.length <= 1}
          title={used ? 'Il tipo è usato da almeno un esercizio' : 'Elimina tipo'}
          onClick={() => {
            const next = plan.profiles.find((x) => x.id !== prof.id).id;
            dispatch({ type: 'profile.del', id: prof.id });
            setSel(next);
          }}
        >
          <Icon n="trash" s={13} /> Elimina
        </button>
      </div>
      <div className="mx-scroll">
        <table className="mx prof">
          <thead>
            <tr>
              <th />{' '}
              {heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>{cardio ? 'Minuti' : 'Ripetizioni'}</th>
              {prof.waves.map((wv, i) => (
                <td key={i}>
                  <Cell
                    w={74}
                    label={`${cardio ? 'Minuti' : 'Reps'} ${heads[i]}`}
                    text={fmtRange(wv.reps)}
                    parse={parseRange}
                    onCommit={(v) => wave(i, 'reps', v)}
                  />
                </td>
              ))}
            </tr>
            {!cardio && (
              <>
                <tr>
                  <th>Recupero</th>
                  {prof.waves.map((wv, i) => (
                    <td key={i}>
                      <Cell
                        w={74}
                        label={`Recupero ${heads[i]}`}
                        text={fmtRest(wv.rest)}
                        parse={parseRest}
                        onCommit={(v) => wave(i, 'rest', v)}
                      />
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>{scale}</th>
                  {prof.waves.map((wv, i) => (
                    <td key={i}>
                      <Cell
                        w={74}
                        label={`${scale} ${heads[i]}`}
                        text={fmtRir(wv.rir, scale)}
                        parse={(s) => parseRir(s, scale)}
                        onCommit={(v) => wave(i, 'rir', v)}
                      />
                    </td>
                  ))}
                </tr>
              </>
            )}
            <tr>
              <th>Δ serie</th>
              {prof.waves.map((wv, i) => (
                <td key={i}>
                  <Cell
                    w={74}
                    label={`Delta serie ${heads[i]}`}
                    text={String(wv.sets || 0)}
                    parse={(s) => {
                      const n = parseInt(s, 10);
                      return n >= -5 && n <= 5 ? n : null;
                    }}
                    onCommit={(v) => wave(i, 'sets', v)}
                  />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="hint small">
        Δ serie si somma alle serie di base dell’esercizio (nello scarico le serie sono invece ridotte in percentuale,
        vedi Avanzate).
      </p>
    </Modal>
  );
}
