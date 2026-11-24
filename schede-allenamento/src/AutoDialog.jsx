// Finestra «Scheda automatica»: si scelgono i parametri e il programma costruisce la scheda (o salva i parametri come protocollo).
import React, { useState, useMemo } from 'react';
import { Modal, Seg, cx } from './ui.jsx';
import { MUSCLES, LEVELS } from './engine.js';
import { GOALS, SPLITS, VOLUMES, EQUIP, EQUIP_PRESETS, DURATIONS, normAuto, structureOf, weeklySets, autoSplit } from './autoplan.js';

const MUSCLE_LABEL = Object.fromEntries(MUSCLES.map((m) => [m.id, m.label]));
const MAIN = ['petto', 'dorso', 'spalle', 'quadricipiti', 'ischiocrurali', 'glutei', 'bicipiti', 'tricipiti', 'polpacci', 'addome'];

// valori di partenza dai dati del paziente (anamnesi), se ci sono
export function autoFromCons(cons) {
  const a = {};
  if (!cons) return a;
  if (['principiante', 'intermedio', 'avanzato'].includes(cons.level)) a.level = cons.level;
  if (cons.days >= 1 && cons.days <= 7) a.days = Math.min(6, cons.days);
  if (cons.place === 'casa') a.equip = EQUIP_PRESETS.casa;
  else if (cons.place === 'outdoor') a.equip = EQUIP_PRESETS.minimo;
  const g = (cons.goals || [])[0];
  const map = { dimagrimento: 'dimagrimento', massa: 'ipertrofia', ricomposizione: 'ricomposizione', salute: 'salute', performance: 'forza' };
  if (g && map[g]) a.goal = map[g];
  return a;
}

export function AutoDialog({ mode, initial, name, who, onClose, onSubmit }) {
  // mode: 'plan' (crea la scheda del paziente) · 'protocol' (nuovo protocollo da parametri) · 'edit' (modifica un protocollo da parametri)
  const [a, setA] = useState(() => normAuto(initial));
  const [pname, setPname] = useState(name || '');
  const set = (k, v) => setA((x) => normAuto({ ...x, [k]: v }));
  const tog = (k, id) => setA((x) => normAuto({ ...x, [k]: x[k].includes(id) ? x[k].filter((y) => y !== id) : [...x[k], id] }));
  const st = useMemo(() => structureOf(a), [a]);
  const eq = EQUIP_PRESETS;
  const preset = Object.entries(eq).find(([, v]) => v.length === a.equip.length && v.every((q) => a.equip.includes(q)));
  const muscles = [...new Set(st.sessions.flatMap((s) => s.muscles))];
  const okName = mode === 'plan' || pname.trim().length > 0;
  const title = mode === 'plan' ? 'Scheda automatica' : mode === 'edit' ? 'Parametri del protocollo' : 'Nuovo protocollo da parametri';
  const go = () => onSubmit(a, pname.trim());
  return (
    <Modal
      title={title}
      onClose={onClose}
      wide
      foot={<><button type="button" className="btn" onClick={onClose}>Annulla</button><button type="button" className="btn primary" disabled={!okName} onClick={go} data-auto-go>{mode === 'plan' ? 'Crea la scheda' : mode === 'edit' ? 'Salva i parametri' : 'Salva il protocollo'}</button></>}
    >
      <div className="auto" data-auto>
        <p className="hint">
          {mode === 'plan'
            ? `Il programma costruisce le sedute dai parametri${who ? ` per ${who}` : ''} e tiene conto dei limiti dell’anamnesi. È una proposta: la scheda resta tutta modificabile.`
            : 'Imposti tu la logica (struttura, frequenza, volume…): ogni volta che usi il protocollo la scheda viene costruita sul paziente, con i suoi limiti.'}
        </p>
        {mode !== 'plan' && (
          <label className="fld"><span>Nome del protocollo</span><input className="inp" value={pname} onChange={(e) => setPname(e.target.value)} placeholder="es. Massa 4 giorni upper/lower" data-auto-name /></label>
        )}
        <div className="grid2">
          <label className="fld"><span>Obiettivo</span>
            <select className="sel" value={a.goal} onChange={(e) => set('goal', e.target.value)} data-auto-f="goal">
              {GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
            <small className="hint small">{(GOALS.find((g) => g.id === a.goal) || {}).hint}</small>
          </label>
          <label className="fld"><span>Livello</span>
            <select className="sel" value={a.level} onChange={(e) => set('level', e.target.value)} data-auto-f="level">
              {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label} ({v.range[0]}–{v.range[1]} serie/muscolo)</option>)}
            </select>
          </label>
        </div>
        <div className="grid2">
          <div className="fld"><span>Allenamenti a settimana</span>
            <Seg label="Giorni a settimana" value={a.days} onChange={(v) => set('days', v)} options={[1, 2, 3, 4, 5, 6].map((n) => ({ v: n, l: String(n) }))} />
          </div>
          <label className="fld"><span>Struttura delle sedute</span>
            <select className="sel" value={a.split} onChange={(e) => set('split', e.target.value)} data-auto-f="split">
              {SPLITS.map((s) => <option key={s.id} value={s.id}>{s.label}{s.hint ? ` — ${s.hint}` : ''}</option>)}
            </select>
            {a.split === 'auto' && <small className="hint small">Con {a.days} {a.days === 1 ? 'giorno' : 'giorni'}: {(SPLITS.find((s) => s.id === autoSplit(a.days)) || {}).label}.</small>}
          </label>
        </div>
        <div className="grid2">
          <div className="fld"><span>Volume</span>
            <Seg label="Volume" value={a.volume} onChange={(v) => set('volume', v)} options={VOLUMES.map((v) => ({ v: v.id, l: v.label }))} />
            <small className="hint small">Serie dirette per muscolo a settimana, dentro la fascia del livello.</small>
          </div>
          <div className="fld"><span>Durata massima di una seduta</span>
            <Seg label="Durata" value={a.minutes} onChange={(v) => set('minutes', v)} options={DURATIONS.map((n) => ({ v: n, l: `${n} min` }))} />
          </div>
        </div>
        <div className="fld"><span>Attrezzatura disponibile</span>
          <div className="auto-chips">
            {EQUIP.map((q) => (
              <button type="button" key={q.id} className={cx('achip', a.equip.includes(q.id) && 'on')} aria-pressed={a.equip.includes(q.id)} onClick={() => tog('equip', q.id)} data-auto-eq={q.id}>{q.label}</button>
            ))}
          </div>
          <div className="auto-pre">
            {[['palestra', 'Palestra completa'], ['casa', 'Casa'], ['minimo', 'Solo elastici e corpo libero']].map(([k, l]) => (
              <button type="button" key={k} className={cx('link small', preset && preset[0] === k && 'cur')} onClick={() => set('equip', eq[k])}>{l}</button>
            ))}
          </div>
          <small className="hint small">L’attrezzatura è dedotta dal nome dell’esercizio: controlla la scheda finale.</small>
        </div>
        <div className="fld"><span>Muscoli da privilegiare <small>(fino a 3: più serie)</small></span>
          <div className="auto-chips">
            {MAIN.map((m) => (
              <button type="button" key={m} className={cx('achip', a.priority.includes(m) && 'on')} aria-pressed={a.priority.includes(m)} onClick={() => tog('priority', m)} data-auto-pr={m}>{MUSCLE_LABEL[m]}</button>
            ))}
          </div>
        </div>
        <div className="grid4">
          <label className="fld"><span>Addominali</span>
            <select className="sel" value={a.core ? 'si' : 'no'} onChange={(e) => set('core', e.target.value === 'si')}><option value="si">Sì, in coda alla seduta</option><option value="no">No</option></select>
          </label>
          <label className="fld"><span>Settimane di carico</span>
            <select className="sel" value={a.weeks} onChange={(e) => set('weeks', Number(e.target.value))}>{[3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} settimane</option>)}</select>
          </label>
          <label className="fld"><span>Deload</span>
            <select className="sel" value={a.deload ? 'si' : 'no'} onChange={(e) => set('deload', e.target.value === 'si')}><option value="si">Sì, in coda</option><option value="no">No</option></select>
          </label>
          <label className="fld"><span>Scala di intensità</span>
            <select className="sel" value={a.scale} onChange={(e) => set('scale', e.target.value)}><option value="RIR">RIR</option><option value="RPE">RPE</option></select>
          </label>
        </div>
        <div className="auto-prev" data-auto-prev>
          <b>Anteprima</b>
          <div className="auto-sess">{st.sessions.map((s, i) => <span key={i} className="achip static">{s.name}</span>)}</div>
          <small className="hint small">
            Serie a settimana per muscolo (punto di partenza): {muscles.filter((m) => MAIN.includes(m)).map((m) => `${MUSCLE_LABEL[m].toLowerCase()} ${weeklySets(a, m)}`).join(' · ')}.
          </small>
        </div>
      </div>
    </Modal>
  );
}
