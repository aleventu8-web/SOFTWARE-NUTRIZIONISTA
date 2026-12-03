// Passo 3 · Progressione: tutti gli esercizi in tutte le schede, in una tabella. Ogni cella mostra cosa fa il paziente in quella
// scheda (serie × ripetizioni, recupero, RIR/RPE, carico, tempo, tecnica, cardio); i valori arrivano dal tipo di ogni esercizio
// (progressione automatica) e quelli scritti solo in una scheda sono arancioni. Un clic su una cella apre una finestrella per
// cambiare quella scheda (CellEditor); il tipo di esercizio si sceglie nella prima colonna.
import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import { Icon, Cell, TextCommit, cx } from './ui.jsx';
import { phaseOf } from '../../src/phases.js';
import { fmtRange, fmtRest, fmtRir, fmtDur, parseRange, parseRest, parseRir, sameRange } from './engine.js';
import { fmtLoad, techTiny, cardioLine } from './vars.js';
import { TypeSelect, words, weekRangeText } from './editor/common.jsx';
import { varWriter, Field, LoadField, TempoField, TechField, WarmField, CardioFields } from './editor/varFields.jsx';

const SHOW = [
  ['rest', 'Recupero'],
  ['rir', 'RIR / RPE'],
  ['load', 'Carico'],
  ['more', 'Tempo e tecnica'],
];
const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

// valori di una riga d'esercizio in una scheda, uno per riga della cella: [campo, testo]
function exLines(r, scale, show) {
  if (r.cardio) {
    return [
      ['reps', `${r.sets > 1 ? r.sets + ' × ' : ''}${fmtDur(r.reps)}`],
      ...(show.more ? [['zone', cardioLine(r, false)]] : []),
    ].filter((x) => x[1]);
  }
  return [
    ['sr', `${r.sets} × ${fmtRange(r.reps)}`],
    show.rest ? ['rest', fmtRest(r.rest)] : null,
    show.rir ? ['rir', `${scale} ${fmtRir(r.rir, scale)}`] : null,
    show.load && r.load ? ['load', fmtLoad(r.load)] : null,
    show.more && r.tempo ? ['tempo', r.tempo] : null,
    show.more && r.tech ? ['tech', techTiny(r.tech)] : null,
    show.more && r.warm ? ['warm', `+${r.warm} risc.`] : null,
  ].filter(Boolean);
}
// quali campi guardare per il «cambiato rispetto alla scheda prima» e per l'arancione
const FIELDS = {
  sr: ['sets', 'reps'],
  reps: ['sets', 'reps'],
  rest: ['rest'],
  rir: ['rir'],
  load: ['load'],
  tempo: ['tempo'],
  tech: ['tech'],
  warm: ['warm'],
  zone: ['zone', 'hr', 'speed', 'incline', 'hiit', 'intensity'],
};
const lineCls = (r, prev, k) =>
  cx(FIELDS[k].some((f) => r.ov && r.ov[f]) && 'o', prev && FIELDS[k].some((f) => !same(r[f], prev[f])) && 'd');

function ExCell({ r, prev, r0, scale, show }) {
  const diffEx = r.name !== r0.name;
  return (
    <>
      {(diffEx || r.exOv) && <em className={cx('pt-ex', r.exOv && 'o')}>{r.name}</em>}
      {exLines(r, scale, show).map(([k, t]) => (
        <span key={k} className={lineCls(r, prev, k)}>
          {t}
        </span>
      ))}
    </>
  );
}
function GroupCell({ r, prev, scale, show }) {
  return (
    <>
      <span className={cx(r.ov.sets && 'o', prev && prev.sets !== r.sets && 'd')}>
        {r.sets} giri{show.rest ? ` · ${fmtRest(r.rest)}` : ''}
      </span>
      {r.items.map((it, i) => {
        const p = prev && prev.items[i];
        return (
          <span
            key={it.id}
            className={cx(
              'pt-it',
              Object.keys(it.ov).length > 0 && 'o',
              p && (!same(it.reps, p.reps) || !same(it.load, p.load)) && 'd',
            )}
          >
            {it.label} {fmtRange(it.reps)}
            {show.rir ? ` · ${fmtRir(it.rir, scale)}` : ''}
            {show.load && it.load ? ` · ${fmtLoad(it.load)}` : ''}
            {it.exOv ? ' *' : ''}
          </span>
        );
      })}
    </>
  );
}

// ---------- finestrella per cambiare un esercizio in una scheda ----------
function Popover({ rect, onClose, children, label }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [pos, setPos] = useState({ left: -9999, top: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !rect) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.max(8, Math.min(rect.left, vw - w - 8));
    const barsH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bars-h')) || 0;
    const minTop = Math.min(barsH + 8, vh - h - 8);
    const below = rect.bottom + 6;
    const top = below + h <= vh - 8 ? below : Math.max(minTop, rect.top - h - 6);
    setPos({ left, top });
  }, [rect, children]);
  useEffect(() => {
    // si chiude con un clic fuori (non dentro le finestre che apre, come la scelta dell'esercizio) o con Esc fuori dalle caselle
    const down = (e) => {
      if (
        ref.current &&
        !ref.current.contains(e.target) &&
        !(e.target.closest && e.target.closest('.modal-back, .modal, .menu'))
      )
        closeRef.current();
    };
    const key = (e) => {
      if (e.key === 'Escape' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || ''))
        closeRef.current();
    };
    document.addEventListener('mousedown', down);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      window.removeEventListener('keydown', key);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="pt-pop"
      style={{ left: pos.left, top: pos.top }}
      role="dialog"
      aria-label={label}
      data-pt-pop
    >
      {children}
    </div>
  );
}

function MainValues({ row, block, itemId, w, dispatch, scale, inGroup }) {
  const ids = { id: block.id, itemId };
  const put = (field, val) => {
    const gen = row.gen[field];
    const eq = field === 'sets' ? gen === val : sameRange(gen, val);
    dispatch({ type: 'block.over', ...ids, w, field, value: eq ? null : val });
  };
  const reset = (field) => dispatch({ type: 'block.over', ...ids, w, field, value: null });
  const F = Field;
  const prog = (f, t) => (row.ov[f] ? `progressione: ${t}` : '');
  if (row.cardio && !inGroup) {
    return (
      <>
        <F label="Serie" hint={prog('sets', row.gen.sets)}>
          <Cell
            w={56}
            label="Serie"
            text={String(row.sets)}
            ov={!!row.ov.sets}
            parse={(s) => {
              const n = parseInt(s, 10);
              return n >= 1 && n <= 30 ? n : null;
            }}
            onCommit={(v) => put('sets', v)}
            onReset={() => reset('sets')}
            inputMode="numeric"
            className="xv-in"
          />
        </F>
        <F label="Durata" hint={prog('reps', fmtDur(row.gen.reps))}>
          <Cell
            w={84}
            label="Durata in minuti"
            text={fmtDur(row.reps)}
            ov={!!row.ov.reps}
            parse={parseRange}
            onCommit={(v) => put('reps', v)}
            onReset={() => reset('reps')}
            className="xv-in"
          />
        </F>
      </>
    );
  }
  return (
    <>
      {!inGroup && (
        <F label="Serie" hint={prog('sets', row.gen.sets)}>
          <Cell
            w={56}
            label="Serie"
            text={String(row.sets)}
            ov={!!row.ov.sets}
            parse={(s) => {
              const n = parseInt(s, 10);
              return n >= 1 && n <= 30 ? n : null;
            }}
            onCommit={(v) => put('sets', v)}
            onReset={() => reset('sets')}
            inputMode="numeric"
            className="xv-in"
          />
        </F>
      )}
      <F label="Ripetizioni" hint={prog('reps', fmtRange(row.gen.reps))}>
        <Cell
          w={76}
          label="Ripetizioni"
          text={fmtRange(row.reps)}
          ov={!!row.ov.reps}
          parse={parseRange}
          onCommit={(v) => put('reps', v)}
          onReset={() => reset('reps')}
          className="xv-in"
        />
      </F>
      {!inGroup && (
        <F label="Recupero" hint={prog('rest', fmtRest(row.gen.rest))}>
          <Cell
            w={76}
            label="Recupero"
            text={fmtRest(row.rest)}
            ov={!!row.ov.rest}
            parse={parseRest}
            onCommit={(v) => put('rest', v)}
            onReset={() => reset('rest')}
            className="xv-in"
          />
        </F>
      )}
      <F label={scale} hint={prog('rir', fmtRir(row.gen.rir, scale))}>
        <Cell
          w={60}
          label={scale}
          text={fmtRir(row.rir, scale)}
          ov={!!row.ov.rir}
          parse={(s) => parseRir(s, scale)}
          onCommit={(v) => put('rir', v)}
          onReset={() => reset('rir')}
          className="xv-in"
        />
      </F>
    </>
  );
}

function CellEditor({ plan, lib, dispatch, openPicker, block, row, w, rect, onClose, openWeek }) {
  const W = words(plan);
  const ph = phaseOf(plan, w);
  const scale = plan.params.scale;
  const isGroup = row.kind === 'group';
  const hasOver = !!(block.over && block.over[w]) || (isGroup && block.items.some((it) => it.over && it.over[w]));
  const clearAll = () => {
    const acts = [];
    const strip = (t, itemId) => {
      if (t.over && t.over[w])
        for (const field of Object.keys(t.over[w]))
          acts.push({ type: 'block.over', id: block.id, itemId, w, field, value: null });
    };
    strip(block);
    if (isGroup) block.items.forEach((it) => strip(it, it.id));
    if (acts.length) dispatch({ type: 'batch', actions: acts });
  };
  const pickFor = (r, itemId) =>
    openPicker({
      title: `Esercizio di ${ph.label}`,
      current: r.exId,
      scopeInfo: {
        label: ph.label,
        all: W.all,
        variant: r.variant !== undefined ? r.variant : 0,
        deload: w === 'D',
        range: weekRangeText(plan.params, r.variant || 0),
      },
      onPick: (exId, scope) => dispatch({ type: 'block.exchange', id: block.id, itemId, exId, w, scope }),
    });
  const exLine = (r, itemId) => (
    <div className="pt-exl">
      <button type="button" className="link" onClick={() => pickFor(r, itemId)} data-pt-exchange>
        {r.name || 'Scegli esercizio…'}
      </button>
      {r.exOv ? (
        <>
          <span className="chip ovc">solo {ph.label}</span>
          <button
            type="button"
            className="link small"
            onClick={() => dispatch({ type: 'block.over', id: block.id, itemId, w, field: 'exId', value: null })}
          >
            torna a «{r.genName || 'quello di prima'}»
          </button>
        </>
      ) : (
        <span className="sub">clic per cambiarlo in questa {W.one} (o da qui in poi)</span>
      )}
    </div>
  );
  const wn = (block.weekNote && block.weekNote[w]) || '';
  return (
    <Popover
      rect={rect}
      onClose={onClose}
      label={`${isGroup ? `${row.kindLabel} ${row.letter}` : row.name} · ${ph.label}`}
    >
      <div className="pt-pop-h">
        <b>{isGroup ? `${row.kindLabel} ${row.letter}` : `${row.label} · ${row.name || 'Esercizio'}`}</b>
        <span className={cx('chip', w === 'D' ? 'dl' : 'type')}>{ph.label}</span>
        <span className="sp" />
        <button type="button" className="iconbtn" onClick={onClose} aria-label="Chiudi">
          <Icon n="x" s={15} />
        </button>
      </div>
      {isGroup ? (
        <div className="pt-pop-b">
          <div className="xv-grid">
            <div className="xv">
              <span className="xv-l">Giri</span>
              <div className="xv-c">
                <Cell
                  w={56}
                  label="Giri"
                  text={String(row.sets)}
                  ov={!!row.ov.sets}
                  parse={(s) => {
                    const n = parseInt(s, 10);
                    return n >= 1 && n <= 20 ? n : null;
                  }}
                  onCommit={(v) =>
                    dispatch({
                      type: 'block.over',
                      id: block.id,
                      w,
                      field: 'sets',
                      value: row.gen.sets === v ? null : v,
                    })
                  }
                  onReset={() => dispatch({ type: 'block.over', id: block.id, w, field: 'sets', value: null })}
                  className="xv-in"
                />
              </div>
            </div>
            <div className="xv">
              <span className="xv-l">Recupero a fine giro</span>
              <div className="xv-c">
                <Cell
                  w={76}
                  label="Recupero a fine giro"
                  text={fmtRest(row.rest)}
                  ov={!!row.ov.rest}
                  parse={parseRest}
                  onCommit={(v) =>
                    dispatch({
                      type: 'block.over',
                      id: block.id,
                      w,
                      field: 'rest',
                      value: sameRange(row.gen.rest, v) ? null : v,
                    })
                  }
                  onReset={() => dispatch({ type: 'block.over', id: block.id, w, field: 'rest', value: null })}
                  className="xv-in"
                />
              </div>
            </div>
          </div>
          {row.items.map((it) => {
            const item = block.items.find((x) => x.id === it.id);
            const wr = varWriter({ dispatch, block, itemId: it.id, row: it, w, isBase: false });
            return (
              <div key={it.id} className="pt-item">
                <b className="pt-il">{it.label}</b>
                {exLine(it, it.id)}
                <div className="xv-grid">
                  <MainValues row={it} block={block} itemId={item.id} w={w} dispatch={dispatch} scale={scale} inGroup />
                  <LoadField wr={wr} row={it} />
                  <TempoField wr={wr} row={it} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="pt-pop-b">
          {exLine(row)}
          <div className="xv-grid">
            <MainValues row={row} block={block} w={w} dispatch={dispatch} scale={scale} />
            {row.cardio ? (
              <CardioFields wr={varWriter({ dispatch, block, row, w, isBase: false })} row={row} />
            ) : (
              <>
                <LoadField wr={varWriter({ dispatch, block, row, w, isBase: false })} row={row} />
                <TempoField wr={varWriter({ dispatch, block, row, w, isBase: false })} row={row} />
                <TechField wr={varWriter({ dispatch, block, row, w, isBase: false })} row={row} />
                <WarmField wr={varWriter({ dispatch, block, row, w, isBase: false })} row={row} />
              </>
            )}
          </div>
          <div className="nfield">
            <label>
              Nota per il paziente <span className="sub">solo {ph.label}</span>
            </label>
            <TextCommit
              value={wn}
              rows={2}
              placeholder="Es. in questa scheda aumenta il carico quando arrivi al massimo delle ripetizioni"
              onCommit={(t) => dispatch({ type: 'block.weekNote', id: block.id, w, text: t })}
            />
          </div>
        </div>
      )}
      <div className="pt-pop-f">
        <button
          type="button"
          className="btn sm"
          disabled={!hasOver}
          onClick={clearAll}
          data-pt-clear
          title={`Toglie i valori scritti solo in ${ph.label}: tornano quelli della progressione`}
        >
          <Icon n="reset" s={13} /> Come la progressione
        </button>
        <span className="sp" />
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            onClose();
            openWeek(w);
          }}
        >
          Apri {ph.label} <Icon n="right" s={13} />
        </button>
      </div>
    </Popover>
  );
}

export default function ProgressTable({ plan, lib, allWeeks, weeks, dispatch, openPicker, openWeek }) {
  const W = words(plan);
  const scale = plan.params.scale;
  const any = (pred) =>
    allWeeks.some((aw) =>
      aw.sessions.some((s) =>
        s.rows.some((r) => (r.kind === 'ex' ? pred(r) : r.kind === 'group' ? r.items.some(pred) : false)),
      ),
    );
  const [show, setShow] = useState(() => ({ rest: true, rir: true, load: true, more: true }));
  const hasLoad = any((r) => !!r.load);
  const hasMore = any((r) => !!(r.tempo || r.tech || r.warm || (r.cardio && cardioLine(r, false))));
  const [ed, setEd] = useState(null); // { bid, w, rect }
  const open = (e, bid, w) => setEd({ bid, w, rect: e.currentTarget.getBoundingClientRect() });
  const close = () => setEd(null);
  const typeOf = (block) => (v) => dispatch({ type: 'block.set', id: block.id, patch: { role: v } });
  let edBlock = null;
  let edRow = null;
  if (ed) {
    const wi = weeks.indexOf(ed.w);
    plan.sessions.forEach((s, si) =>
      s.blocks.forEach((b, bi) => {
        if (b.id === ed.bid && wi >= 0) {
          edBlock = b;
          edRow = allWeeks[wi].sessions[si].rows[bi];
        }
      }),
    );
  }
  return (
    <div className="ptable" data-tour="w-map" data-ptable>
      <div className="pt-top">
        <p className="hint">
          Ogni colonna è una {W.one}: i valori arrivano dal <b>tipo</b> di ogni esercizio (prima colonna) e cambiano da
          soli. <span className="lg o">Arancione</span> = scritto solo in quella {W.one};{' '}
          <span className="lg d">grassetto</span> = cambia rispetto alla {W.one} prima. Clic su una cella per cambiarla.
        </p>
        <div className="pt-tools">
          <span className="sub">Mostra:</span>
          {SHOW.filter(([k]) => (k === 'load' ? hasLoad : k === 'more' ? hasMore : true)).map(([k, l]) => (
            <label key={k} className="chk small">
              <input
                type="checkbox"
                checked={show[k]}
                onChange={(e) => setShow((x) => ({ ...x, [k]: e.target.checked }))}
              />{' '}
              {l}
            </label>
          ))}
        </div>
      </div>
      {plan.sessions.map((s, si) => (
        <section className="sess" key={s.id}>
          <header className="sess-h">
            <b className="sess-title">{s.name}</b>
          </header>
          <div className="mx-scroll">
            <table className="pt">
              <thead>
                <tr>
                  <th className="pt-h0">Esercizio e tipo</th>
                  {weeks.map((w, wi) => (
                    <th key={w} className={cx(w === 'D' && 'dl')}>
                      <button
                        type="button"
                        className="linkbtn"
                        onClick={() => openWeek(w)}
                        title={`Apri ${phaseOf(plan, w).label}`}
                        data-pt-week={w}
                      >
                        {allWeeks[wi].label}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allWeeks[0].sessions[si].rows.map((r0, ri) => {
                  if (r0.kind === 'text') return null;
                  const block = s.blocks[ri];
                  return (
                    <tr key={r0.blockId} data-pt-row={r0.blockId}>
                      <th className="pt-n">
                        <span className="pt-name">
                          {r0.kind === 'ex' ? (
                            <>
                              <b>{r0.label}</b> {r0.name}
                            </>
                          ) : (
                            <>
                              <b>{r0.letter}</b> {r0.kindLabel}: {r0.items.map((i) => i.name).join(' + ')}
                            </>
                          )}
                        </span>
                        <TypeSelect plan={plan} value={block.role} onChange={typeOf(block)} className="rolesel" />
                      </th>
                      {allWeeks.map((aw, wi) => {
                        const r = aw.sessions[si].rows[ri];
                        const w = weeks[wi];
                        const prevIdx = wi > 0 ? wi - 1 : -1;
                        const prev = prevIdx >= 0 ? allWeeks[prevIdx].sessions[si].rows[ri] : null;
                        const isOpen = ed && ed.bid === r0.blockId && ed.w === w;
                        const ov =
                          Object.keys(r.ov).length > 0 ||
                          (r.kind === 'group' && r.items.some((i) => Object.keys(i.ov).length > 0 || i.exOv)) ||
                          (r.kind === 'ex' && r.exOv);
                        return (
                          <td key={w} className={cx('pt-c', ov && 'ov', w === 'D' && 'dl', isOpen && 'on')}>
                            <button
                              type="button"
                              className="pt-btn"
                              onClick={(e) => open(e, r0.blockId, w)}
                              aria-label={`${r0.kind === 'ex' ? r0.name : r0.kindLabel + ' ' + r0.letter}, ${phaseOf(plan, w).label}`}
                              data-pt-cell={`${r0.blockId}:${w}`}
                            >
                              {r.kind === 'ex' ? (
                                <ExCell
                                  r={r}
                                  prev={prev}
                                  r0={r0}
                                  scale={scale}
                                  show={{ ...show, load: show.load && hasLoad, more: show.more && hasMore }}
                                />
                              ) : (
                                <GroupCell r={r} prev={prev} scale={scale} show={show} />
                              )}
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
      {plan.sessions.length === 0 && <div className="empty big">Nessuna seduta: aggiungile nella pagina «Sedute».</div>}
      {ed && edBlock && edRow && (
        <CellEditor
          plan={plan}
          lib={lib}
          dispatch={dispatch}
          openPicker={openPicker}
          block={edBlock}
          row={edRow}
          w={ed.w}
          rect={ed.rect}
          onClose={close}
          openWeek={openWeek}
        />
      )}
    </div>
  );
}
