// Una seduta del programma: intestazione (nome, serie, durata stimata, muscoli), righe degli esercizi, superserie/triserie/circuiti
// e blocchi di testo libero. mode 'base' = pagina «Sedute» (si aggiunge, si trascina, si cambia per tutte le schede);
// 'week' = una scheda sola (si cambiano solo i valori di quella scheda e si registrano i carichi).
import React, { useState } from 'react';
import { Icon, Menu, MenuItem, MenuSep, Cell, TextCommit, Chip, cx } from '../ui.jsx';
import {
  fmtRest,
  parseRest,
  sameRange,
  profilesOf,
  overrideWeeks,
  MUSCLE_LABEL,
  newExBlock,
  newGroup,
  newTextBlock,
} from '../engine.js';
import { TypeSelect, words, weekTag, defaultSetsFor } from './common.jsx';
import ExRow from './ExRow.jsx';

function GroupBlock({
  mode,
  row,
  block,
  w,
  plan,
  lib,
  dispatch,
  openPicker,
  hi,
  dragProps,
  sessionId,
  gr,
  onShowProgress,
}) {
  const isBase = mode === 'base';
  const W = words(plan);
  const setSets = (v) =>
    isBase
      ? dispatch({ type: 'block.sets', id: block.id, sets: v - (row.gen.sets - block.sets) })
      : dispatch({ type: 'block.over', id: block.id, w, field: 'sets', value: row.gen.sets === v ? null : v });
  const setRest = (v) =>
    isBase
      ? dispatch({ type: 'block.fixed', id: block.id, field: 'rest', value: v })
      : dispatch({ type: 'block.over', id: block.id, w, field: 'rest', value: sameRange(row.gen.rest, v) ? null : v });
  const resetRest = () =>
    dispatch(
      isBase
        ? { type: 'block.fixed', id: block.id, field: 'rest', value: null }
        : { type: 'block.over', id: block.id, w, field: 'rest', value: null },
    );
  const defRole = (
    plan.profiles.find((p) => p.id === 'iso1015') ||
    plan.profiles.find((p) => p.tier === 'Isolamento') ||
    plan.profiles[0]
  ).id;
  const addItem = () =>
    openPicker({
      title: 'Aggiungi esercizio al gruppo',
      onPick: (exId) => dispatch({ type: 'group.item.add', id: block.id, exId, role: defRole }),
    });
  const typeName = (profilesOf(plan).find((p) => p.id === row.role) || {}).name || '';
  const exw = isBase ? overrideWeeks(block) : [];
  return (
    <div className="group">
      <div className="group-h">
        {isBase && (
          <span className="grip" {...dragProps} title="Trascina per riordinare" aria-label="Trascina">
            <Icon n="grip" s={16} />
          </span>
        )}
        <b className="gk">
          {row.kindLabel} {row.letter}
        </b>
        <label className="inl">
          giri{' '}
          <Cell
            w={44}
            label="Giri"
            text={String(row.sets)}
            ov={!isBase && !!row.ov.sets}
            parse={(s) => {
              const n = parseInt(s, 10);
              return n >= 1 && n <= 20 ? n : null;
            }}
            onCommit={setSets}
            onReset={() => dispatch({ type: 'block.over', id: block.id, w, field: 'sets', value: null })}
            inputMode="numeric"
          />
        </label>
        <label className="inl">
          rec. a fine giro{' '}
          <Cell
            w={84}
            label="Recupero a fine giro"
            text={fmtRest(row.rest)}
            ov={!isBase && !!row.ov.rest}
            fx={isBase && !!(row.fx && row.fx.rest)}
            parse={parseRest}
            onCommit={setRest}
            onReset={resetRest}
          />
        </label>
        {isBase ? (
          <TypeSelect
            plan={plan}
            value={row.role}
            onChange={(v) => dispatch({ type: 'block.set', id: block.id, patch: { role: v } })}
          />
        ) : (
          typeName && (
            <Chip tone="type" title="Tipo di esercizio: si cambia nella pagina «Sedute»">
              {typeName}
            </Chip>
          )
        )}
        {exw.length > 0 && (
          <Chip
            tone="ovc"
            title={`Valori scritti solo in ${exw.map((x) => weekTag(x.w)).join(', ')}: li vedi e li cambi nel passo 3 · Progressione`}
          >
            a mano in {exw.length === 1 ? weekTag(exw[0].w) : `${exw.length} ${W.all}`}
          </Chip>
        )}
        <span className="sp" />
        {isBase && (
          <Menu
            trigger={
              <button type="button" className="iconbtn" aria-label="Azioni gruppo">
                <Icon n="more" s={16} />
              </button>
            }
          >
            <MenuItem icon="plus" onClick={addItem}>
              Aggiungi esercizio
            </MenuItem>
            <MenuItem icon="split" onClick={() => dispatch({ type: 'group.ungroup', id: block.id })}>
              Separa in esercizi singoli
            </MenuItem>
            <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>
              Duplica gruppo
            </MenuItem>
            <MenuItem
              icon="edit"
              onClick={() =>
                dispatch({
                  type: 'block.set',
                  id: block.id,
                  patch: {
                    red: row.chg ? (row.chg === 'manual' ? undefined : false) : block.red === false ? undefined : true,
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
            <MenuSep />
            <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>
              Elimina gruppo
            </MenuItem>
          </Menu>
        )}
      </div>
      {row.items.map((it, k) => (
        <ExRow
          key={it.id}
          mode={mode}
          row={it}
          block={block}
          itemId={it.id}
          w={w}
          plan={plan}
          lib={lib}
          dispatch={dispatch}
          openPicker={openPicker}
          hi={hi}
          inGroup
          sessionId={sessionId}
          planned={row.sets}
          gr={gr != null ? gr + k : null}
          onShowProgress={onShowProgress}
          groupMenu={
            block.items.length > 2 ? (
              <MenuItem
                icon="trash"
                danger
                onClick={() => dispatch({ type: 'group.item.del', id: block.id, itemId: it.id })}
              >
                Rimuovi dal gruppo
              </MenuItem>
            ) : null
          }
        />
      ))}
    </div>
  );
}

function TextRow({ row, block, dispatch, dragProps }) {
  return (
    <div className="textblock">
      <div className="tb-h">
        <span className="grip" {...dragProps} aria-label="Trascina">
          <Icon n="grip" s={16} />
        </span>
        <TextCommit
          multiline={false}
          className="tb-title"
          value={row.title}
          placeholder="Titolo (es. Riscaldamento, Regole del periodo)"
          onCommit={(t) => dispatch({ type: 'block.set', id: block.id, patch: { title: t } })}
        />
        <button
          type="button"
          className={cx('chip', 'toggle', row.vis === 'client' ? 'on' : '')}
          aria-pressed={row.vis === 'client'}
          onClick={() =>
            dispatch({ type: 'block.set', id: block.id, patch: { vis: row.vis === 'client' ? 'coach' : 'client' } })
          }
          title="Decide se il blocco compare nella scheda del paziente"
        >
          <Icon n={row.vis === 'client' ? 'eye' : 'lock'} s={12} />{' '}
          {row.vis === 'client' ? 'Visibile al paziente' : 'Solo professionista'}
        </button>
        <Menu
          trigger={
            <button type="button" className="iconbtn" aria-label="Azioni">
              <Icon n="more" s={16} />
            </button>
          }
        >
          <MenuItem icon="copy" onClick={() => dispatch({ type: 'block.dup', id: block.id })}>
            Duplica
          </MenuItem>
          <MenuItem icon="arrowUp" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: -1 })}>
            Sposta su
          </MenuItem>
          <MenuItem icon="arrowDown" onClick={() => dispatch({ type: 'block.step', id: block.id, dir: 1 })}>
            Sposta giù
          </MenuItem>
          <MenuSep />
          <MenuItem icon="trash" danger onClick={() => dispatch({ type: 'block.del', id: block.id })}>
            Elimina
          </MenuItem>
        </Menu>
      </div>
      <TextCommit
        rows={3}
        value={row.body}
        placeholder="Testo libero: riscaldamento, mobilità, indicazioni tecniche, regole del periodo…"
        onCommit={(t) => dispatch({ type: 'block.set', id: block.id, patch: { body: t } })}
      />
    </div>
  );
}

function DropZone({ sessionId, index, dragId, dispatch }) {
  const [over, setOver] = useState(false);
  if (!dragId) return <div className="dz-idle" />;
  return (
    <div
      className={cx('dz', over && 'over')}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!over) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData('text/plain') || dragId;
        dispatch({ type: 'block.move', id, toSession: sessionId, toIndex: index });
      }}
    >
      <span>Rilascia qui</span>
    </div>
  );
}

export default function SessionCard({
  mode,
  rs,
  raw,
  plan,
  w,
  dispatch,
  openPicker,
  confirm,
  hi,
  dragId,
  setDragId,
  lib,
  idx,
  count,
  bySession,
  collapsed,
  toggle,
  otherSessions,
  onShowProgress,
}) {
  const isBase = mode === 'base';
  const [openNote, setOpenNote] = useState(false);
  const chips = Object.entries(bySession || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const addEx = () =>
    openPicker({
      title: `Aggiungi esercizio a ${rs.name}`,
      onPick: (exId, scope, ex) => {
        const e = ex || lib.get(exId);
        const role =
          e && e.role && plan.profiles.some((p) => p.id === e.role)
            ? e.role
            : e && e.cat === 'cardio'
              ? 'cardio'
              : (plan.profiles.find((p) => p.id === 'sec812') || plan.profiles[0]).id;
        dispatch({ type: 'block.add', sessionId: raw.id, block: newExBlock(exId, lib, role, defaultSetsFor(role)) });
      },
    });
  const dragFor = (id) => ({
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData('text/plain', id);
      e.dataTransfer.effectAllowed = 'move';
      setTimeout(() => setDragId(id), 0);
    },
    onDragEnd: () => setDragId(null),
  });
  const min = Math.round(rs.minutes + plan.params.warmupMin);
  let grN = 0; // righe della griglia (esercizi e esercizi dei gruppi), per copia e incolla
  const hasSN = !!(raw.note || raw.noteCoach);
  return (
    <section className="sess" id={(isBase ? 'sess-' : 'wsess-') + raw.id} aria-label={rs.name}>
      <header className="sess-h">
        <button
          type="button"
          className="iconbtn"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Espandi seduta' : 'Comprimi seduta'}
        >
          <Icon n={collapsed ? 'right' : 'down'} s={16} />
        </button>
        {isBase ? (
          <TextCommit
            multiline={false}
            className="sess-name"
            value={raw.name}
            onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { name: t.toUpperCase() } })}
            aria-label="Nome seduta"
          />
        ) : (
          <b className="sess-title">{rs.name}</b>
        )}
        <span
          className="stat"
          title={`Stima: ${plan.params.secPerRep}s a ripetizione (o il tempo esecutivo) + recuperi + ${plan.params.setupSec}s di cambio attrezzo, più ${plan.params.warmupMin} min di riscaldamento`}
        >
          <Icon n="clock" s={13} /> {rs.sets} serie · ≈{min} min
        </span>
        <span className="chips">
          {chips.map(([m, n]) => (
            <Chip
              key={m}
              tone="muscle"
              title={`${n} serie dirette di ${MUSCLE_LABEL[m].toLowerCase()} in questa seduta`}
            >
              {MUSCLE_LABEL[m]} {Math.round(n * 10) / 10}
            </Chip>
          ))}
        </span>
        <span className="sp" />
        {isBase && (
          <>
            <button
              type="button"
              className={cx('iconbtn', hasSN && 'has')}
              onClick={() => setOpenNote((o) => !o)}
              aria-label="Note della seduta"
              title="Note della seduta"
            >
              <Icon n="note" s={15} />
              {hasSN && <i className="dot" />}
            </button>
            <Menu
              trigger={
                <button type="button" className="btn sm" data-tour={idx === 0 ? 'e-add' : undefined}>
                  <Icon n="plus" s={14} /> Aggiungi
                </button>
              }
            >
              <MenuItem icon="plus" onClick={addEx}>
                Esercizio…
              </MenuItem>
              <MenuItem
                icon="merge"
                onClick={() => dispatch({ type: 'block.add', sessionId: raw.id, block: newGroup('superset', lib) })}
              >
                Superserie
              </MenuItem>
              <MenuItem
                icon="merge"
                onClick={() => dispatch({ type: 'block.add', sessionId: raw.id, block: newGroup('triset', lib) })}
              >
                Triserie
              </MenuItem>
              <MenuItem
                icon="reset"
                onClick={() => dispatch({ type: 'block.add', sessionId: raw.id, block: newGroup('circuit', lib) })}
              >
                Circuito
              </MenuItem>
              <MenuItem
                icon="note"
                onClick={() =>
                  dispatch({ type: 'block.add', sessionId: raw.id, block: newTextBlock('Riscaldamento', '') })
                }
              >
                Blocco di testo libero
              </MenuItem>
            </Menu>
            <Menu
              trigger={
                <button type="button" className="iconbtn" aria-label="Azioni seduta">
                  <Icon n="more" s={16} />
                </button>
              }
            >
              <MenuItem icon="copy" onClick={() => dispatch({ type: 'session.dup', id: raw.id })}>
                Duplica seduta
              </MenuItem>
              <MenuItem
                icon="arrowUp"
                disabled={idx === 0}
                onClick={() => dispatch({ type: 'session.move', id: raw.id, dir: -1 })}
              >
                Sposta su
              </MenuItem>
              <MenuItem
                icon="arrowDown"
                disabled={idx === count - 1}
                onClick={() => dispatch({ type: 'session.move', id: raw.id, dir: 1 })}
              >
                Sposta giù
              </MenuItem>
              <MenuSep />
              <MenuItem
                icon="trash"
                danger
                onClick={() =>
                  confirm({
                    title: 'Eliminare la seduta?',
                    body: `«${raw.name}» e tutti i suoi esercizi saranno rimossi dal programma.`,
                    yes: 'Elimina',
                    onYes: () => dispatch({ type: 'session.del', id: raw.id }),
                  })
                }
              >
                Elimina seduta
              </MenuItem>
            </Menu>
          </>
        )}
      </header>
      {isBase && openNote && (
        <div className="notes sess-notes">
          <div className="nfield">
            <label>
              Nota per il paziente <span className="sub">(sotto il titolo della seduta)</span>
            </label>
            <TextCommit
              value={raw.note}
              onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { note: t } })}
              placeholder="Es. Inizia sempre dal riscaldamento specifico."
            />
          </div>
          <div className="nfield coach">
            <label>
              <Icon n="lock" s={12} /> Appunto tecnico <span className="sub">(privato)</span>
            </label>
            <TextCommit
              value={raw.noteCoach}
              onCommit={(t) => dispatch({ type: 'session.set', id: raw.id, patch: { noteCoach: t } })}
            />
          </div>
        </div>
      )}
      {!collapsed && (
        <div className="sess-b" data-tour={idx === 0 ? (isBase ? 'e-ex' : 'w-ex') : undefined} data-grid-sess={raw.id}>
          <div className={cx('thead', !isBase && 'wkmode')} aria-hidden="true">
            {isBase && <span className="c-grip" />}
            <span className="c-lab">#</span>
            <span className="c-name">Esercizio</span>
            <span className="c-sets">Serie</span>
            <span className="c-reps">Reps</span>
            <span className="c-load">Carico</span>
            <span className="c-rest">Recupero</span>
            <span className="c-rir">{plan.params.scale}</span>
            <span className="c-act" />
          </div>
          {rs.rows.length === 0 && (
            <div className="empty">
              {isBase
                ? 'Seduta vuota: aggiungi un esercizio, un gruppo o un blocco di testo.'
                : 'Seduta vuota: aggiungi gli esercizi nella pagina «Sedute».'}
            </div>
          )}
          {rs.rows.map((row, i) => {
            const block = raw.blocks[i];
            const gr0 = grN;
            if (row.kind === 'ex') grN += 1;
            else if (row.kind === 'group') grN += row.items.length;
            const moveItems =
              isBase && otherSessions.length ? (
                <>
                  <MenuSep />
                  {otherSessions.map((o) => (
                    <MenuItem
                      key={o.id}
                      icon="right"
                      onClick={() => dispatch({ type: 'block.move', id: block.id, toSession: o.id, toIndex: 9999 })}
                    >
                      Sposta in {o.name}
                    </MenuItem>
                  ))}
                </>
              ) : null;
            return (
              <React.Fragment key={block.id}>
                {isBase && <DropZone sessionId={raw.id} index={i} dragId={dragId} dispatch={dispatch} />}
                <div
                  className={cx('chgw', row.chg && 'chg')}
                  data-chg={row.chg || undefined}
                  data-block-id={block.id}
                  title={
                    row.chg === 'manual'
                      ? 'Segnato in rosso a mano'
                      : row.chg === 'new'
                        ? 'Nuovo rispetto al programma di partenza'
                        : row.chg
                          ? 'Cambiato rispetto al programma di partenza'
                          : undefined
                  }
                >
                  {row.kind === 'ex' && (
                    <ExRow
                      mode={mode}
                      row={row}
                      block={block}
                      w={w}
                      plan={plan}
                      lib={lib}
                      dispatch={dispatch}
                      openPicker={openPicker}
                      hi={hi}
                      dragProps={isBase ? dragFor(block.id) : undefined}
                      idxMenu={moveItems}
                      sessionId={raw.id}
                      gr={gr0}
                      onShowProgress={onShowProgress}
                    />
                  )}
                  {row.kind === 'group' && (
                    <GroupBlock
                      mode={mode}
                      row={row}
                      block={block}
                      w={w}
                      plan={plan}
                      lib={lib}
                      dispatch={dispatch}
                      openPicker={openPicker}
                      hi={hi}
                      dragProps={isBase ? dragFor(block.id) : undefined}
                      sessionId={raw.id}
                      gr={gr0}
                      onShowProgress={onShowProgress}
                    />
                  )}
                  {row.kind === 'text' &&
                    (isBase ? (
                      <TextRow row={row} block={block} dispatch={dispatch} dragProps={dragFor(block.id)} />
                    ) : (
                      <div className="textblock ro">
                        <b>{row.title || 'Testo libero'}</b>
                        {row.vis !== 'client' && <Chip tone="muscle">solo professionista</Chip>}
                        <span className="sub">{row.body}</span>
                      </div>
                    ))}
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
