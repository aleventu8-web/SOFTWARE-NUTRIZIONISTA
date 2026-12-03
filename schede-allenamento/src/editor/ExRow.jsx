// Riga di un esercizio (da solo o dentro superserie, triserie e circuiti): nome, una riga di riepilogo e le celle
// Serie · Ripetizioni · Recupero · RIR/RPE · Carico. I dettagli (tipo di esercizio, tempo, tecnica, riscaldamento, cardio, note)
// si aprono sotto la riga. mode 'base' = pagina «Sedute» (valori per tutte le schede); 'week' = una scheda sola.
import React, { useState } from 'react';
import { useGridCell } from '../grid.jsx';
import { Icon, Menu, MenuItem, MenuSep, Cell, Chip, cx } from '../ui.jsx';
import { Thumb } from '../ExImg.jsx';
import { useCons, FlagChip } from '../cons.jsx';
import { useLifts, LogPanel, logSummary } from '../Lifts.jsx';
import { getEntry } from '../../../src/lifts.js';
import { phaseOf } from '../../../src/phases.js';
import {
  fmtRange,
  fmtRest,
  fmtRir,
  fmtDur,
  profilesOf,
  parseRange,
  parseRest,
  parseRir,
  sameRange,
  weekInfo,
  overrideWeeks,
  MUSCLE_LABEL,
} from '../engine.js';
import { parseLoad, fmtLoad, fmtStep, cardioLine, strengthLine, isClear } from '../vars.js';
import { words, weekRangeText, weekTag, LogWeekCtx, findExByName, sameVal } from './common.jsx';
import ExDetails from './ExDetails.jsx';

export default function ExRow({
  mode,
  row,
  block,
  itemId,
  w,
  plan,
  lib,
  dispatch,
  openPicker,
  hi,
  dragProps,
  inGroup,
  groupMenu,
  idxMenu,
  sessionId,
  planned,
  gr,
  onShowProgress,
}) {
  const isBase = mode === 'base';
  const [open, setOpen] = useState(false);
  const [openLog, setOpenLog] = useState(false);
  const lifts = useLifts();
  const cons = useCons();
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
  const v2 = target.exId2 && target.exId2 !== target.exId ? target.exId2 : '';
  const range2 = weekRangeText(plan.params, 1);

  // modifica di un valore: nella pagina «Sedute» vale per tutte le schede, in una scheda solo per quella scheda
  const putA = (field, val) => {
    if (isBase) return { type: 'block.fixed', ...ids, field, value: val };
    const gen = row.gen[field];
    const eq = field === 'sets' ? gen === val : sameRange(gen, val);
    return { type: 'block.over', ...ids, w, field, value: eq ? null : val };
  };
  const put = (field, val) => dispatch(putA(field, val));
  const reset = (field) =>
    dispatch(
      isBase
        ? { type: 'block.fixed', ...ids, field, value: null }
        : { type: 'block.over', ...ids, w, field, value: null },
    );
  const putSetsA = (v) =>
    isBase ? { type: 'block.sets', id: block.id, sets: v - (row.gen.sets - block.sets) } : putA('sets', v);
  // carico: nella pagina «Sedute» è del blocco (l'aumento a scheda resta), in una scheda è un valore solo di quella scheda
  const loadA = (v) =>
    isBase
      ? {
          type: 'block.set',
          ...ids,
          patch: {
            load: isClear(v)
              ? undefined
              : target.load && target.load.step && target.load.u === v.u
                ? { ...v, step: target.load.step }
                : v,
          },
        }
      : { type: 'block.over', ...ids, w, field: 'load', value: isClear(v) || sameVal(row.gen.load, v) ? null : v };
  const loadUnit = (row.load || row.gen.load || {}).u;
  // griglia della seduta (grid.jsx): coordinate delle celle di questa riga; colonna 0 = esercizio (incollando un nome si cerca in libreria)
  const G = (c) => (gr != null && sessionId ? { s: sessionId, r: gr, c } : null);
  const exchA = (exId) =>
    isBase
      ? { type: 'block.exchange', ...ids, exId, w: '1', scope: 'block' }
      : { type: 'block.exchange', ...ids, exId, w, scope: 'week' };
  const nameCell = useGridCell(
    G(0),
    () => row.name || '',
    (v) => {
      const ex = findExByName(lib, v);
      return ex && ex.id !== row.exId ? exchA(ex.id) : null;
    },
  );
  const ovOf = (f) => !isBase && !!row.ov[f];
  const fxOf = (f) => isBase && !!(row.fx && row.fx[f]);
  const tip = (f, gen, what) =>
    ovOf(f)
      ? `Modificato solo in ${weekLabel} (progressione: ${gen})`
      : fxOf(f)
        ? `Scritto da te: vale per tutte le ${W.all}`
        : what;
  const follow = isBase ? `Segue il tipo di esercizio; se lo scrivi tu vale per tutte le ${W.all}` : '';

  const hl = hi && (row.p.includes(hi) || row.s.includes(hi));
  const dim = hi && !hl;
  const noteOn = isBase
    ? !!(target.noteClient || target.noteCoach)
    : !!(!itemId && target.weekNote && target.weekNote[w]);
  const pickEx = () =>
    openPicker(
      isBase
        ? {
            title: inGroup ? 'Scegli esercizio' : 'Sostituisci esercizio',
            current: row.exId,
            onPick: (exId) => dispatch({ type: 'block.exchange', ...ids, exId, w: '1', scope: 'block' }),
          }
        : {
            title: inGroup ? 'Scegli esercizio' : 'Sostituisci esercizio',
            current: row.exId,
            scopeInfo: {
              label: weekLabel,
              all: W.all,
              variant: info.variant,
              deload: info.deload,
              range: weekRangeText(plan.params, info.variant),
            },
            onPick: (exId, scope) => dispatch({ type: 'block.exchange', ...ids, exId, w, scope }),
          },
    );
  const flags = cons && row.name ? cons.flagsOf(row) : [];
  const typeName = (profilesOf(plan).find((p) => p.id === row.role) || {}).name || '';
  const exw = isBase && !inGroup ? overrideWeeks(block) : [];
  const variantBadge = !isBase && !row.exOv && target.exId2 ? (info.variant === 1 ? 'B' : 'A') : null;
  const extra = row.cardio && !inGroup ? cardioLine(row, false) : strengthLine(row, false);
  const step = isBase && target.load && target.load.step ? fmtStep(target.load) : '';
  const hasMore = !!(noteOn || extra);
  const toggle = () => setOpen((o) => !o);
  const cardio = row.cardio && !inGroup;
  return (
    <div
      className={cx('row', inGroup && 'in-group', hl && 'hl', dim && 'dim', open && 'open', !isBase && 'wkmode')}
      data-ex-row
    >
      <div className="row-main">
        {isBase && (
          <div className="c-grip">
            {dragProps ? (
              <span
                className="grip"
                {...dragProps}
                title="Trascina per riordinare o spostare in un'altra seduta"
                aria-label="Trascina"
              >
                <Icon n="grip" s={16} />
              </span>
            ) : null}
          </div>
        )}
        <div className="c-lab">{row.label}</div>
        <div className={cx('c-name', nameCell.selected && 'gsel')} {...nameCell.props}>
          <div className="nm-wrap">
            <Thumb id={row.exId} size={36} ph zoom name={row.name} />
            <div className="nm-body">
              <button
                type="button"
                className={cx('nm', !row.name && 'empty')}
                onClick={pickEx}
                title="Clic per sostituire l'esercizio"
              >
                {row.name || 'Scegli esercizio…'}
              </button>
              <FlagChip flags={flags} onClick={pickEx} />
              {isBase && v2 && (
                <Chip
                  tone="var"
                  title={`Nelle ${W.all} ${range2}: ${(lib.get(v2) || {}).name || '(non in libreria)'} (si cambia nei dettagli)`}
                >
                  ⇄ {W.abbr} {range2}
                </Chip>
              )}
              {variantBadge && (
                <Chip
                  tone="var"
                  title={
                    variantBadge === 'B'
                      ? `Esercizio previsto per le ${W.all} ${weekRangeText(plan.params, 1)}`
                      : `Esercizio previsto per le ${W.all} ${weekRangeText(plan.params, 0)} (e per lo scarico)`
                  }
                >
                  {W.abbr} {weekRangeText(plan.params, variantBadge === 'B' ? 1 : 0)}
                </Chip>
              )}
              {!isBase && row.exOv && (
                <Chip tone="ovc" title={`Esercizio diverso solo in questa ${W.one}`}>
                  solo {weekLabel}
                </Chip>
              )}
              {exw.length > 0 && (
                <Chip
                  tone="ovc"
                  title={`Valori scritti solo in ${exw.map((x) => weekTag(x.w)).join(', ')}: li vedi e li cambi nel passo 3 · Progressione`}
                >
                  a mano in {exw.length === 1 ? weekTag(exw[0].w) : `${exw.length} ${W.all}`}
                </Chip>
              )}
              {!isBase && row.spec && row.noteParts.some((p) => p.k === 'spec') && (
                <Chip tone="spec">specializzazione</Chip>
              )}
              {lifts && sessionId && row.name && !isBase && !row.cardio && (
                <Chip
                  tone="logchip"
                  on={!!logged || openLog}
                  onClick={() => setOpenLog((o) => !o)}
                  title="Registra i kg e le ripetizioni svolti, serie per serie"
                >
                  <span data-log-btn style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <Icon n="dumbbell" s={11} /> {logged ? logSummary(logged) : 'Carichi'}
                  </span>
                </Chip>
              )}
              <button
                type="button"
                className="nm-sum"
                onClick={toggle}
                title={open ? 'Chiudi i dettagli' : 'Apri i dettagli: tipo di esercizio, carico, tempo, tecnica, note'}
                data-ex-sum
              >
                {noteOn && <Icon n="note" s={11} />}
                <span>
                  {[row.p.map((m) => MUSCLE_LABEL[m]).join(', '), typeName, row.uni ? 'monolaterale' : '', step, extra]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
            </div>
          </div>
        </div>
        <div className="c-sets" data-l="Serie">
          {inGroup ? (
            <span className="dash">—</span>
          ) : (
            <Cell
              w={48}
              label="Serie"
              text={String(row.sets)}
              ov={ovOf('sets')}
              parse={(s) => {
                const n = parseInt(s, 10);
                return n >= 1 && n <= 30 ? n : null;
              }}
              onCommit={(v) => dispatch(putSetsA(v))}
              onReset={() => reset('sets')}
              inputMode="numeric"
              grid={G(1)}
              act={putSetsA}
              title={
                ovOf('sets')
                  ? `Modificato solo in ${weekLabel} (progressione: ${row.gen.sets})`
                  : isBase
                    ? `Serie di partenza: nelle altre ${W.all} la progressione le aumenta o le riduce`
                    : 'Numero di serie'
              }
            />
          )}
        </div>
        {cardio ? (
          <>
            <div className="c-reps" data-l="Durata">
              <Cell
                grid={G(2)}
                act={(v) => putA('reps', v)}
                w={76}
                label="Durata in minuti"
                text={fmtDur(row.reps)}
                ov={ovOf('reps')}
                fx={fxOf('reps')}
                parse={parseRange}
                onCommit={(v) => put('reps', v)}
                onReset={() => reset('reps')}
                title={tip(
                  'reps',
                  fmtDur(row.gen.reps),
                  isBase
                    ? `Durata in minuti: segue il tipo «Cardio»; se la scrivi tu vale per tutte le ${W.all}`
                    : 'Durata in minuti',
                )}
              />
            </div>
            <div className="c-load" data-l="Carico">
              <span className="dash" title="Per il cardio zona, velocità e pendenza sono nei dettagli">
                —
              </span>
            </div>
            <div className="c-rest" data-l="Recupero">
              <span className="dash" title="Il cardio non ha recupero">
                —
              </span>
            </div>
            <div className="c-rir" data-l={scale}>
              <span className="dash" title="Per il cardio zona, velocità e pendenza sono nei dettagli">
                —
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="c-reps" data-l="Reps">
              <Cell
                grid={G(2)}
                act={(v) => putA('reps', v)}
                w={76}
                label="Ripetizioni"
                text={fmtRange(row.reps)}
                ov={ovOf('reps')}
                fx={fxOf('reps')}
                parse={parseRange}
                onCommit={(v) => put('reps', v)}
                onReset={() => reset('reps')}
                title={tip('reps', fmtRange(row.gen.reps), follow || 'Range di ripetizioni')}
              />
            </div>
            <div className="c-load" data-l="Carico">
              <Cell
                grid={G(3)}
                act={loadA}
                w={92}
                label="Carico"
                text={fmtLoad(row.load)}
                ov={ovOf('load')}
                parse={(s) => parseLoad(s, loadUnit)}
                onCommit={(v) => dispatch(loadA(v))}
                onReset={() => reset('load')}
                title={
                  ovOf('load')
                    ? `Carico scritto solo in ${weekLabel} (nelle altre: ${fmtLoad(row.gen.load) || 'nessuno'})`
                    : `Carico in kg o in % di 1RM (es. 60 oppure 70%)${isBase ? `: vale per tutte le ${W.all}; l'aumento a ${W.one} è nei dettagli` : ''}`
                }
              />
            </div>
            <div className="c-rest" data-l="Recupero">
              {inGroup ? (
                <span className="dash">—</span>
              ) : (
                <Cell
                  grid={G(4)}
                  act={(v) => putA('rest', v)}
                  w={84}
                  label="Recupero"
                  text={fmtRest(row.rest)}
                  ov={ovOf('rest')}
                  fx={fxOf('rest')}
                  parse={parseRest}
                  onCommit={(v) => put('rest', v)}
                  onReset={() => reset('rest')}
                  title={tip('rest', fmtRest(row.gen.rest), follow || 'Recupero tra le serie')}
                />
              )}
            </div>
            <div className="c-rir" data-l={scale}>
              <Cell
                grid={G(5)}
                act={(v) => putA('rir', v)}
                w={64}
                label={scale}
                text={fmtRir(row.rir, scale)}
                ov={ovOf('rir')}
                fx={fxOf('rir')}
                parse={(s) => parseRir(s, scale)}
                onCommit={(v) => put('rir', v)}
                onReset={() => reset('rir')}
                title={tip(
                  'rir',
                  fmtRir(row.gen.rir, scale),
                  follow || (scale === 'RIR' ? 'Ripetizioni in riserva' : 'Sforzo percepito (RPE)'),
                )}
              />
            </div>
          </>
        )}
        <div className="c-act">
          <button
            type="button"
            className={cx('iconbtn', hasMore && 'has')}
            onClick={toggle}
            aria-expanded={open}
            aria-label="Dettagli"
            title="Dettagli: tipo di esercizio, carico, tempo, tecnica, note"
            data-ex-more
          >
            <Icon n="sliders" s={15} />
            {hasMore && (
              <i className={cx('dot', isBase && !!target.noteCoach && !target.noteClient && !extra && 'coach')} />
            )}
          </button>
          <Menu
            trigger={
              <button type="button" className="iconbtn" aria-label="Altre azioni">
                <Icon n="more" s={16} />
              </button>
            }
          >
            {isBase && !inGroup && (
              <>
                <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>
                  Duplica
                </MenuItem>
                <MenuItem
                  icon="edit"
                  onClick={() =>
                    dispatch({
                      type: 'block.set',
                      id: block.id,
                      patch: {
                        red: row.chg
                          ? row.chg === 'manual'
                            ? undefined
                            : false
                          : block.red === false
                            ? undefined
                            : true,
                      },
                    })
                  }
                >
                  {row.chg ? 'Togli il rosso' : 'Segna in rosso'}
                </MenuItem>
                <MenuItem icon="arrowUp" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: -1 })}>
                  Sposta su
                </MenuItem>
                <MenuItem icon="arrowDown" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: 1 })}>
                  Sposta giù
                </MenuItem>
                {idxMenu}
                <MenuItem icon="merge" onClick={() => dispatch({ type: 'group.make', id: block.id })}>
                  Superserie con l'esercizio successivo
                </MenuItem>
                <MenuSep />
              </>
            )}
            <MenuItem icon="search" onClick={pickEx}>
              Sostituisci esercizio…
            </MenuItem>
            <MenuItem icon="sliders" onClick={() => setOpen(true)}>
              Dettagli: carico, tempo, tecnica, note
            </MenuItem>
            {isBase && inGroup && groupMenu}
            {isBase && !inGroup && (
              <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>
                Elimina
              </MenuItem>
            )}
          </Menu>
        </div>
      </div>
      {open && (
        <ExDetails
          mode={mode}
          row={row}
          block={block}
          itemId={itemId}
          w={w}
          plan={plan}
          lib={lib}
          dispatch={dispatch}
          openPicker={openPicker}
          inGroup={inGroup}
          onShowProgress={onShowProgress}
        />
      )}
      {openLog && sessionId && (
        <LogPanel
          plan={plan}
          w={logW}
          sid={sessionId}
          k={logKey}
          row={row}
          planned={planned !== undefined ? planned : row.sets}
          dispatch={dispatch}
          weekLabel={lw ? lw.label : weekLabel}
        />
      )}
    </div>
  );
}
