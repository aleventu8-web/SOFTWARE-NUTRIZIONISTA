// Scheda «Dispendio energetico»: cammino, obiettivo di peso, proteine e grassi, sport; calcola il fabbisogno in kcal e i macronutrienti.
// Il calcolo (en) viene da snapshot() in src/anamSheet.js; qui si inseriscono solo i dati.
import React, { useState } from 'react';
import { Ic, cx } from '../ui.jsx';
import { SPORTS, EXTRA_SPORTS, K } from '../../../src/energy.js';
import { fmtDay } from '../util.js';
import { Drop } from './fields.jsx';
import { num, fmt0, fmt1 } from './helpers.js';

// sotto ogni sport, su una riga: kcal a seduta, kcal della settimana e la loro media su tutti i giorni della settimana
function SportKcal({ row, id }) {
  return (
    <div className="sport-k" data-sport-kcal={id}>
      <span title="kcal di una seduta">
        <b data-sport-session>{fmt0(row.f > 0 ? row.week / row.f : 0)}</b> kcal/seduta
      </span>
      <span title="kcal totali della settimana (tutte le sedute)">
        <b data-sport-week>{fmt0(row.week)}</b> kcal/sett.
      </span>
      <span title="kcal della settimana spalmate su 7 giorni: è questo valore che entra nel fabbisogno">
        <b data-sport-day>{fmt0(row.day)}</b> kcal/giorno
      </span>
    </div>
  );
}

// elenco unico degli sport: quelli con MET pronto e le altre attività
const ALL_SPORTS = [...SPORTS, ...EXTRA_SPORTS];

export function DispendioEnergetico({ f, snap, onOpenMeas }) {
  const { a, aRef, set, flush } = f;
  const { en, kg: kgNow, pRow } = snap;
  const setEn = (patch) => set({ en: { ...aRef.current.en, ...patch } });
  const setSport = (id, patch) => {
    const cur = aRef.current.en.sport;
    setEn({ sport: { ...cur, [id]: { ...(cur[id] || { h: '', f: '', met: '' }), ...patch } } });
  };
  const togSport = (id) => {
    const cur = { ...aRef.current.en.sport };
    if (cur[id]) delete cur[id];
    else cur[id] = { h: '', f: '' };
    setEn({ sport: cur });
  };
  const setExtra = (i, patch) =>
    setEn({ extra: aRef.current.en.extra.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  // un solo elenco «Sport»: gli sport con il MET già pronto, tutte le altre attività del Compendium e quelle scritte a mano (voci in `extra`)
  const MAX_EXTRA = 12;
  const pickSport = (id) => {
    if (SPORTS.some((sp) => sp.id === id)) return togSport(id);
    const d = EXTRA_SPORTS.find((z) => z.id === id);
    if (!d) return undefined;
    const cur = aRef.current.en.extra;
    const i = cur.findIndex((x) => x.n === d.label);
    return setEn({
      extra:
        i >= 0
          ? cur.filter((_, k) => k !== i)
          : [...cur, { n: d.label, met: String(d.met).replace('.', ','), h: '', f: '' }].slice(0, MAX_EXTRA),
    });
  };
  const addCustomSport = (t) => {
    const cur = aRef.current.en.extra;
    if (cur.some((x) => x.n.toLowerCase() === t.toLowerCase())) return;
    setEn({ extra: [...cur, { n: t.slice(0, 40), met: '', h: '', f: '' }].slice(0, MAX_EXTRA) });
  };
  const dropCustomSport = (t) => setEn({ extra: aRef.current.en.extra.filter((x) => x.n !== t) });
  // cammino (passi, km o minuti: tre modi di dire la stessa cosa, ne vale uno) e obiettivo di peso (perdere o aumentare)
  const hasN = (x) => num(x) > 0;
  const [walkSel, setWalkSel] = useState(() =>
    hasN(a.en.steps) ? 'steps' : hasN(a.en.km) ? 'km' : hasN(a.en.walk) ? 'min' : 'steps',
  );
  const [goalSel, setGoalSel] = useState(() => (hasN(a.en.gain) && !hasN(a.en.loss) ? 'gain' : 'loss'));
  const WALK_F = { steps: 'steps', km: 'km', min: 'walk' };
  const setWalkVal = (v) => setEn({ steps: '', km: '', walk: '', [WALK_F[walkSel]]: v });
  const setWalkUnit = (u) => {
    if (u === walkSel) return;
    const e = aRef.current.en;
    const kcal = (num(e.steps) || 0) * K.stepKcal + (num(e.km) || 0) * K.kmKcal + (num(e.walk) || 0) * K.minKcal; // stesse kcal, altra unità
    const val = u === 'steps' ? kcal / K.stepKcal : u === 'km' ? kcal / K.kmKcal : kcal / K.minKcal;
    const txt = kcal > 0 ? String(u === 'km' ? Math.round(val * 10) / 10 : Math.round(val)).replace('.', ',') : '';
    setWalkSel(u);
    setEn({ steps: '', km: '', walk: '', [WALK_F[u]]: txt });
  };
  const setGoalMode = (m) => {
    if (m === goalSel) return;
    const e = aRef.current.en;
    const v = m === 'gain' ? e.loss || e.gain : e.gain || e.loss;
    setGoalSel(m);
    setEn(m === 'gain' ? { gain: v, loss: '' } : { loss: v, gain: '' });
  };
  return (
    <div className="card an-energy" data-anam-energy>
      <h2>
        <Ic n="trend" s={16} /> Dispendio energetico
      </h2>
      <p className="en-w" data-anam-meas-sum>
        <span>
          {kgNow ? (
            <>
              Peso di riferimento <b>{fmt1(kgNow)} kg</b>
            </>
          ) : (
            <>Nessun peso inserito</>
          )}
        </span>
        {onOpenMeas && (
          <button
            type="button"
            className="link small"
            onClick={() => {
              flush();
              onOpenMeas();
            }}
            data-anam-meas-open
          >
            Misurazioni
          </button>
        )}
        {pRow && <span className="en-s">dall’ultima misurazione, {fmtDay(pRow.d)}</span>}
      </p>
      <div className="en-r" data-en-walk>
        <div className="en-h">
          <span className="en-l">Cammino al giorno</span>
          {en.walk.total > 0 && (
            <small className="en-k" data-en-walk-kcal title="kcal spese camminando, in media al giorno">
              ≈ <b>{fmt0(en.walk.total)}</b> kcal/giorno
            </small>
          )}
        </div>
        <div className="en-in eq">
          <div className="seg sm" role="radiogroup" aria-label="Unità del cammino">
            {[
              ['steps', 'Passi'],
              ['km', 'Km'],
              ['min', 'Minuti'],
            ].map(([u, l]) => (
              <button
                type="button"
                key={u}
                role="radio"
                aria-checked={walkSel === u}
                className={cx('seg-b', walkSel === u && 'on')}
                onClick={() => setWalkUnit(u)}
                data-walk-unit={u}
              >
                {l}
              </button>
            ))}
          </div>
          <input
            className="inp"
            inputMode="decimal"
            maxLength={6}
            value={a.en[WALK_F[walkSel]]}
            onChange={(e) => setWalkVal(e.target.value)}
            placeholder={walkSel === 'steps' ? 'es. 8000' : walkSel === 'km' ? 'es. 5' : 'es. 60'}
            aria-label={
              walkSel === 'steps'
                ? 'Passi al giorno'
                : walkSel === 'km'
                  ? 'Km a piedi al giorno'
                  : 'Minuti di cammino al giorno'
            }
            data-f={'en-' + WALK_F[walkSel]}
          />
        </div>
      </div>
      <div className="en-r" data-en-goal>
        <div className="en-h">
          <span className="en-l">Obiettivo di peso</span>
          {en.goal !== 0 && (
            <small className="en-k" data-en-goal-kcal title="kcal al giorno rispetto al mantenimento">
              {en.goal > 0 ? '+' : '−'}
              <b>{fmt0(Math.abs(en.goal))}</b> kcal/giorno
            </small>
          )}
        </div>
        <div className="en-in eq">
          <div className="seg sm" role="radiogroup" aria-label="Perdere o aumentare di peso">
            {[
              ['loss', 'Perdere'],
              ['gain', 'Aumentare'],
            ].map(([m, l]) => (
              <button
                type="button"
                key={m}
                role="radio"
                aria-checked={goalSel === m}
                className={cx('seg-b', goalSel === m && 'on')}
                onClick={() => setGoalMode(m)}
                data-goal-mode={m}
              >
                {l}
              </button>
            ))}
          </div>
          <input
            className="inp"
            inputMode="decimal"
            maxLength={5}
            value={goalSel === 'gain' ? a.en.gain : a.en.loss}
            onChange={(e) =>
              setEn(goalSel === 'gain' ? { gain: e.target.value, loss: '' } : { loss: e.target.value, gain: '' })
            }
            placeholder="kg al mese"
            aria-label={goalSel === 'gain' ? 'Peso da prendere, kg al mese' : 'Peso da perdere, kg al mese'}
            data-f={goalSel === 'gain' ? 'en-gain' : 'en-loss'}
          />
        </div>
      </div>
      <div className="en-r two">
        <label>
          <span className="en-l">Proteine</span>
          <span className="en-in">
            <input
              className="inp"
              inputMode="decimal"
              maxLength={5}
              value={a.en.prot}
              onChange={(e) => setEn({ prot: e.target.value })}
              placeholder="es. 1,6"
              data-f="en-prot"
            />
            <span className="en-u">g per kg</span>
          </span>
        </label>
        <label>
          <span className="en-l">Grassi</span>
          <span className="en-in">
            <input
              className="inp"
              inputMode="decimal"
              maxLength={4}
              value={a.en.fat}
              onChange={(e) => setEn({ fat: e.target.value })}
              placeholder="30"
              data-f="en-fat"
            />
            <span className="en-u">% delle kcal</span>
          </span>
        </label>
        {hasN(a.en.prot) && (
          <small className="en-k wide" data-en-prot-g>
            {kgNow ? (
              <>
                {fmt1(num(a.en.prot))} g × {fmt1(kgNow)} kg (peso dell’ultima misurazione) ={' '}
                <b>{fmt0(num(a.en.prot) * kgNow)}</b> g di proteine al giorno
              </>
            ) : (
              <>Per i grammi serve il peso: inseriscilo nelle Misurazioni.</>
            )}
          </small>
        )}
      </div>
      <div className="en-r" data-en-sport>
        <span className="en-l">Sport</span>
        <Drop
          multi
          items={ALL_SPORTS}
          value={[
            ...SPORTS.filter((sp) => a.en.sport[sp.id]).map((sp) => sp.id),
            ...EXTRA_SPORTS.filter((d) => a.en.extra.some((x) => x.n === d.label)).map((d) => d.id),
          ]}
          onPick={pickSport}
          dk="sport"
          label="Sport"
          empty="Aggiungi uno sport: cerca o scrivilo…"
          others={a.en.extra.map((x) => x.n).filter((n) => n && !EXTRA_SPORTS.some((d) => d.label === n))}
          onAddOther={addCustomSport}
          onDropOther={dropCustomSport}
        />
      </div>
      {SPORTS.filter((sp) => a.en.sport[sp.id]).map((sp) => {
        const row = en.rows.find((r) => r.id === sp.id);
        const cur = a.en.sport[sp.id];
        return (
          <div className="sport-r" key={sp.id} data-sport-row={sp.id}>
            <b>{sp.label}</b>
            <label>
              <span>MET</span>
              <input
                className="inp"
                inputMode="decimal"
                maxLength={5}
                value={cur.met !== undefined && cur.met !== '' ? cur.met : ''}
                placeholder={String(sp.met).replace('.', ',')}
                onChange={(e) => setSport(sp.id, { met: e.target.value })}
                data-f={'sp-met-' + sp.id}
                title="Equivalente metabolico: lo puoi cambiare"
              />
            </label>
            <label>
              <span>ore a seduta</span>
              <input
                className="inp"
                inputMode="decimal"
                maxLength={4}
                value={cur.h}
                onChange={(e) => setSport(sp.id, { h: e.target.value })}
                data-f={'sp-h-' + sp.id}
              />
            </label>
            <label>
              <span>sedute/sett.</span>
              <input
                className="inp"
                inputMode="numeric"
                maxLength={2}
                value={cur.f}
                onChange={(e) => setSport(sp.id, { f: e.target.value })}
                data-f={'sp-f-' + sp.id}
              />
            </label>
            {row && row.week > 0 && <SportKcal row={row} id={sp.id} />}
          </div>
        );
      })}
      {a.en.extra.map((x, i) => {
        const row = en.rows.find((r) => r.id === 'x' + i);
        return (
          <div className="sport-r" key={i} data-sport-row={'x' + i}>
            <b>{x.n || 'Altra attività'}</b>
            <label>
              <span>MET</span>
              <input
                className="inp"
                inputMode="decimal"
                maxLength={5}
                value={x.met}
                placeholder="es. 6"
                onChange={(e) => setExtra(i, { met: e.target.value })}
                data-f={'xs-met-' + i}
                title="Equivalente metabolico: per le attività scritte a mano va indicato"
              />
            </label>
            <label>
              <span>ore a seduta</span>
              <input
                className="inp"
                inputMode="decimal"
                maxLength={4}
                value={x.h}
                onChange={(e) => setExtra(i, { h: e.target.value })}
                data-f={'xs-h-' + i}
              />
            </label>
            <label>
              <span>sedute/sett.</span>
              <input
                className="inp"
                inputMode="numeric"
                maxLength={2}
                value={x.f}
                onChange={(e) => setExtra(i, { f: e.target.value })}
                data-f={'xs-f-' + i}
              />
            </label>
            {row && row.week > 0 && <SportKcal row={row} id={'x' + i} />}
          </div>
        );
      })}
      {en.ok ? (
        <div className="en-res" data-en-result>
          <div className="er-main">
            <small>Fabbisogno</small>
            <b>{fmt0(en.target)}</b>
            <em>kcal al giorno</em>
          </div>
          <div className="er-sub">
            Basale {fmt0(en.bmr.avg)} · TEF/NEAT {fmt0(en.tef)} · cammino {fmt0(en.walk.total)} · sport{' '}
            {fmt0(en.sportDay)}
            {en.goal !== 0 && (
              <>
                {' '}
                · obiettivo {en.goal > 0 ? '+' : '−'}
                {fmt0(Math.abs(en.goal))}
              </>
            )}
          </div>
          {en.prot && en.prot.g != null && (
            <div className="er-mac">
              <span>
                P <b>{fmt0(en.prot.g)}</b> g
              </span>
              <span>
                C <b>{fmt0(Math.max(0, en.carb.g))}</b> g
              </span>
              <span>
                G <b>{fmt0(en.fat.g)}</b> g
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="hint" data-en-missing>
          Per calcolare il fabbisogno mancano: {en.missing.join(', ')}. Sesso e data di nascita sono in Anagrafica, peso
          e altezza nelle Misurazioni.
        </p>
      )}
      {en.warn.map((w) => (
        <p className="callout warn" key={w.id} data-en-warn={w.id}>
          <Ic n="alert" s={14} />
          <span>{w.text}</span>
        </p>
      ))}
    </div>
  );
}
