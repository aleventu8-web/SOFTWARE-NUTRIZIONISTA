// Schermate del programma principale: elenco pazienti con ricerca, cartella del paziente, libreria.
import {
  programSummary,
  phaseAt,
  phaseInText,
  phaseOf,
  progressOf,
  nextPhaseOf,
  addMonths,
  fmtDay as fmtShortDay,
} from '../../src/phases.js';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Ic, Avatar, Menu, MenuItem, MenuSep, Modal, cx } from './ui.jsx';
import { searchPatients, splitName, keyOf } from './data.js';
import { Anamnesi } from './Anamnesi.jsx';
import { ConsChips } from './anamnesi/ConsChips.jsx';
import { Andamento } from './Andamento.jsx';
import { Documenti, usePdfCount } from './Documenti.jsx';
import { Controllo } from './Controllo.jsx';
import { Misure } from './Misure.jsx';
import { readTrash, TRASH_DAYS } from '../../src/trash.js';
import { hasMeas, labAlerts, normMeas, lastVisitOf } from '../../src/track.js';
import { constraintsOf, docDrift, hasAnam } from '../../src/constraints.js';
import { fmtDay, agoText, daysAgo, initials, clean, smartCase } from './util.js';
import { fmtDayShort, fmtWhen } from './agenda.js';

const DUE_DAYS = 42; // «da ricontrollare»: nessun piano da più di 6 settimane

const dietWhen = (p) => (p.dPlans[0] ? fmtDay(p.dPlans[0].date || p.dPlans[0].savedAt) : '');
// riga di un programma di allenamento nella cartella: variante, quante schede e quale è in corso oggi (src/phases.js)
function trainExtra(pl) {
  const variant = pl.variant && pl.variant !== 'Base' ? pl.variant : '';
  if (!pl.params) return variant;
  const sum = programSummary(pl);
  const today = new Date().toISOString().slice(0, 10);
  const pr = progressOf(pl, today);
  const now = phaseAt(pl, today);
  const ph = now ? sum.list.find((x) => x.w === now) : null;
  const when = pr.last
    ? `${phaseInText(phaseOf(pl, pr.last))} inviata il ${fmtShort(pr.sent[pr.last])}${pr.next ? `, prossima ${phaseInText(phaseOf(pl, pr.next))}` : ', completato'}`
    : ph
      ? `ora ${phaseInText(ph)}, fino al ${fmtShort(ph.end)}`
      : sum.end && today > sum.end
        ? 'concluso'
        : '';
  return [variant, sum.text.split(' · ')[0], when].filter(Boolean).join(' · ');
}
const fmtShort = (d) => fmtShortDay(d, false);
const trainWhen = (p) => (p.tPlans[0] ? fmtDay(p.tPlans[0].date) : '');
// stato della cartella (1/12/2026): «In corso» se non scelto; con una nota a fianco («finito a marzo, obiettivo raggiunto»).
// Stand by e percorso finito non compaiono fra «Da ricontrollare» e «Senza visita da 2 mesi».
export const STATUS = [
  { id: '', label: 'In corso', icon: 'trend', cls: 'run' },
  { id: 'standby', label: 'Stand by', icon: 'clock', cls: 'sb' },
  { id: 'recall', label: 'Da ricontattare', icon: 'phone', cls: 'rc' },
  { id: 'done', label: 'Percorso finito', icon: 'check', cls: 'dn' },
];
const statusOf = (p) => STATUS.find((x) => x.id === (p.status || '')) || STATUS[0];
const quiet = (p) => p.status === 'done' || p.status === 'standby';
const isDue = (p) => !quiet(p) && p.last > 0 && daysAgo(p.last) >= DUE_DAYS;
// «senza visita da 2 mesi»: l'ultima misurazione è di più di due mesi fa (chi non ha ancora misurazioni non c'è)
const LATE_MONTHS = 2;
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const lateLimit = () => addMonths(todayIso(), -LATE_MONTHS);
const lastVisit = (p) => lastVisitOf(p.meas, todayIso());
// «Senza visita da 2 mesi» mostra solo le cartelle in corso: niente stand by, da ricontattare o percorso finito
const isLate = (p, limit = lateLimit()) => {
  if (p.status) return false;
  const d = lastVisit(p);
  return !!d && d < limit;
};

// ---------------- nuovo paziente / modifica dati ----------------
export function PatientDialog({ title, initial, yes, onSave, onClose, onDuplicate }) {
  const init = initial || {};
  // «Cognome Nome» in una sola cella; con la virgola («De Luca, Mario») si separano anche i cognomi composti
  const [name, setName] = useState(() =>
    smartCase([init.surname, init.first].filter(Boolean).join(init.surname && /\s/.test(init.surname) ? ', ' : ' ')),
  );
  const parts = () => {
    const t = clean(name);
    const i = t.indexOf(',');
    const r = i >= 0 ? { surname: clean(t.slice(0, i)), first: clean(t.slice(i + 1)) } : splitName(t);
    return { surname: smartCase(r.surname), first: smartCase(r.first) };
  };
  const ok = !!clean(name);
  const submit = (e) => {
    e && e.preventDefault();
    if (ok) onSave({ ...parts(), contact: clean(init.contact) });
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button type="button" className="btn primary" disabled={!ok} onClick={submit}>
            {yes}
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="pform">
        <label className="fld">
          <span>Cognome e nome</span>
          <input
            className="inp"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setName((n) => smartCase(n))}
            placeholder="es. Rossi Mario"
            autoComplete="off"
            autoFocus
            data-f="name"
          />
        </label>
        <p className="hint">
          Si scrive una sola volta: la prima parola è il cognome, il resto il nome (per un cognome composto usa la
          virgola: De Luca, Mario). Le maiuscole si sistemano da sole. Vale per la dieta e per l’allenamento, e se lo
          cambi si aggiorna in tutti i piani e le schede.
        </p>
        {onDuplicate && onDuplicate(parts()) && (
          <p className="callout warn">
            <Ic n="alert" s={14} />
            <span>Esiste già un paziente con questo nome: aprirò la sua cartella.</span>
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

// ---------------- elenco pazienti ----------------
// piani «in sospeso» (in lavorazione, non ancora salvati) di un paziente, per l'elenco
const wipOf = (p) =>
  [
    p.dPlans.some((x) => x.draft) && ['diet', 'dieta'],
    p.tPlans.some((x) => x.draft) && ['train', 'allenamento'],
  ].filter(Boolean);
// i pazienti con piani in lavorazione vanno in cima (ordine stabile: dentro i due gruppi resta l'ordine di prima)
const pinWip = (arr, searching) =>
  searching ? arr : [...arr.filter((p) => wipOf(p).length), ...arr.filter((p) => !wipOf(p).length)];
function Row({ p, sel, onOpen, onNew, late, next }) {
  const due = isDue(p);
  const empty = !p.dPlans.length && !p.tPlans.length;
  const wip = wipOf(p);
  return (
    <div
      className={cx('prow', sel && 'sel', p.status === 'done' && 'finished')}
      role="button"
      tabIndex={0}
      data-pid={p.id}
      onClick={() => onOpen(p.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(p.id);
      }}
    >
      <Avatar text={initials(p.full)} />
      <div className="pr-main">
        <b>{p.full}</b>
        <span className="pr-sub">
          {empty ? 'Nessun piano ancora' : <>Ultimo piano {agoText(p.last)}</>}
          {due && (
            <span className="badge warn">
              <Ic n="clock" s={11} /> Da ricontrollare
            </span>
          )}
          {p.status && (
            <span className={cx('badge', 'st-' + statusOf(p).cls)} data-status-badge={p.status}>
              <Ic n={statusOf(p).icon} s={11} /> {statusOf(p).label}
            </span>
          )}
          {p.status && p.statusNote && (
            <span className="st-note" data-status-note title={p.statusNote}>
              {p.statusNote}
            </span>
          )}
          {wip.length > 0 && (
            <span
              className="badge draft"
              data-wip-badge={wip.map((w) => w[0]).join(' ')}
              title="Piani non ancora salvati: aprili, finiscili e premi «Salva»"
            >
              <Ic n="edit" s={11} /> In lavorazione: {wip.map((w) => w[1]).join(' e ')}
            </span>
          )}
          {late && (
            <span className="badge warn" data-late-badge title={'Ultima misurazione: ' + fmtDay(lastVisit(p))}>
              <Ic n="ruler" s={11} /> Ultima visita {fmtDay(lastVisit(p))}
            </span>
          )}
          {next && (
            <span className="badge appt" data-next-badge title={'Prossimo appuntamento: ' + fmtWhen(next.start)}>
              <Ic n="calendar" s={11} /> {fmtDayShort(next.start)} {next.start.slice(11, 16)}
            </span>
          )}
        </span>
      </div>
      <div className="pr-chips">
        <span className={cx('pchip', !p.dPlans.length && 'off')} title="Piani alimentari">
          <Ic n="leaf" s={13} />{' '}
          {p.dPlans.length ? (
            <>
              {p.dPlans.length} · {dietWhen(p)}
            </>
          ) : (
            '—'
          )}
        </span>
        <span className={cx('pchip', !p.tPlans.length && 'off')} title="Programmi di allenamento">
          <Ic n="dumbbell" s={13} />{' '}
          {p.tPlans.length ? (
            <>
              {p.tPlans.length} · {trainWhen(p)}
            </>
          ) : (
            '—'
          )}
        </span>
        <span
          className={cx('pchip', !hasAnam(p.anam) && 'off')}
          title={hasAnam(p.anam) ? 'Anamnesi compilata' : 'Anamnesi da compilare'}
          data-anam-chip={hasAnam(p.anam) ? 'ok' : 'todo'}
        >
          <Ic n="clipboard" s={13} /> {hasAnam(p.anam) ? 'Anamnesi' : '—'}
        </span>
      </div>
      <div className="pr-act" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="btn sm"
          onClick={() => onNew(p.id, 'diet')}
          title="Nuovo piano alimentare per questo paziente"
        >
          <Ic n="plus" s={13} /> Dieta
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => onNew(p.id, 'train')}
          title="Nuovo programma di allenamento per questo paziente"
        >
          <Ic n="plus" s={13} /> Allenamento
        </button>
      </div>
    </div>
  );
}

export function Home({ list, q, setQ, inputRef, onOpen, onNew, onCreate, onOpenFile, nextBy }) {
  const [filter, setFilter] = useState('all');
  const [sel, setSel] = useState(0);
  const [limit, setLimit] = useState(40);
  const found = useMemo(() => searchPatients(list, q), [list, q]);
  const limitDay = lateLimit();
  const late = (p) => isLate(p, limitDay);
  // senza visita: prima chi manca da più tempo. In ogni elenco (non mentre cerchi) chi ha piani in lavorazione resta in alto
  const shown = useMemo(
    () =>
      pinWip(
        filter === 'due'
          ? found.filter(isDue)
          : filter === 'wip'
            ? found.filter((p) => wipOf(p).length)
            : filter === 'late'
              ? found
                  .filter(late)
                  .sort((a, b) => (lastVisit(a) < lastVisit(b) ? -1 : lastVisit(a) > lastVisit(b) ? 1 : 0))
              : filter.startsWith('st:')
                ? found.filter((p) => (p.status || '') === filter.slice(3))
                : found,
        !!clean(q),
      ),
    [found, filter, limitDay, q], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const dueCount = useMemo(() => list.filter(isDue).length, [list]);
  const wipCount = useMemo(() => list.filter((p) => wipOf(p).length).length, [list]);
  const stCount = useMemo(
    () => Object.fromEntries(STATUS.map((st) => [st.id, list.filter((p) => (p.status || '') === st.id).length])),
    [list],
  );
  const anyStatus = STATUS.some((st) => st.id && stCount[st.id]);
  const lateCount = useMemo(() => list.filter(late).length, [list, limitDay]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setSel(0);
    setLimit(40);
  }, [q, filter]);
  const key = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(shown.length - 1, s + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[sel]) onOpen(shown[sel].id);
      else if (clean(q)) onCreate(splitName(q));
    } else if (e.key === 'Escape' && q) {
      setQ('');
    }
  };
  useEffect(() => {
    const el = document.querySelector('.prow.sel');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [sel]);
  const noMatch = clean(q) && !found.length;
  return (
    <main className="page home" data-page="home">
      <header className="ph">
        <div>
          <h1>Pazienti</h1>
          <p>Cerca per cognome o nome. Ogni paziente ha una sola cartella con dieta e allenamento.</p>
        </div>
        <div className="ph-act">
          <button
            type="button"
            className="btn"
            onClick={onOpenFile}
            title="Apri una copia di sicurezza o una cartella salvata"
          >
            <Ic n="upload" s={14} /> Apri un file…
          </button>
          <button type="button" className="btn primary" onClick={() => onCreate(splitName(q), true)} data-new>
            <Ic n="plus" s={14} /> Nuovo paziente
          </button>
        </div>
      </header>

      <div className="searchbox" data-tour="search">
        <Ic n="search" s={18} />
        <input
          ref={inputRef}
          className="sb-in"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={key}
          placeholder={list.length ? 'Cerca cognome o nome…' : 'Scrivi il nome del primo paziente…'}
          aria-label="Cerca paziente"
          autoComplete="off"
          spellCheck={false}
          autoFocus={!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)}
          data-search
        />
        {q ? (
          <button
            type="button"
            className="iconbtn"
            onClick={() => {
              setQ('');
              inputRef.current && inputRef.current.focus();
            }}
            aria-label="Cancella la ricerca"
          >
            <Ic n="x" s={15} />
          </button>
        ) : (
          <kbd>Ctrl K</kbd>
        )}
      </div>

      {list.length > 0 && (
        <div className="chips" data-tour="chips">
          <button type="button" className={cx('chipb', filter === 'all' && 'on')} onClick={() => setFilter('all')}>
            Tutti <b>{found.length}</b>
          </button>
          <button
            type="button"
            className={cx('chipb', filter === 'due' && 'on')}
            onClick={() => setFilter('due')}
            disabled={!dueCount}
            title="Pazienti senza piani da più di 6 settimane"
          >
            <Ic n="clock" s={13} /> Da ricontrollare <b>{dueCount}</b>
          </button>
          <button
            type="button"
            className={cx('chipb', filter === 'late' && 'on')}
            onClick={() => setFilter(filter === 'late' ? 'all' : 'late')}
            disabled={!lateCount}
            title="Pazienti con l’ultima misurazione di più di 2 mesi fa (prima chi manca da più tempo)"
            data-filter-late
          >
            <Ic n="ruler" s={13} /> Senza visita da 2 mesi <b>{lateCount}</b>
          </button>
          {wipCount > 0 && (
            <button
              type="button"
              className={cx('chipb', 'wip', filter === 'wip' && 'on')}
              onClick={() => setFilter(filter === 'wip' ? 'all' : 'wip')}
              title="Pazienti con una dieta o un allenamento non ancora salvati"
              data-filter-wip
            >
              <Ic n="edit" s={13} /> In lavorazione <b>{wipCount}</b>
            </button>
          )}
          {anyStatus && <span className="chips-sep" />}
          {anyStatus &&
            STATUS.filter((st) => !st.id || stCount[st.id]).map((st) => (
              <button
                key={st.id || 'run'}
                type="button"
                className={cx('chipb', 'st-' + st.cls, filter === 'st:' + st.id && 'on')}
                onClick={() => setFilter(filter === 'st:' + st.id ? 'all' : 'st:' + st.id)}
                data-filter-status={st.id || 'run'}
              >
                <Ic n={st.icon} s={13} /> {st.label} <b>{stCount[st.id]}</b>
              </button>
            ))}
        </div>
      )}

      <section className="plist" data-tour="plist" aria-label="Elenco pazienti">
        {shown.slice(0, limit).map((p, i) => (
          <Row
            key={p.id}
            p={p}
            sel={i === sel && !!clean(q)}
            onOpen={onOpen}
            onNew={onNew}
            late={filter === 'late'}
            next={nextBy ? nextBy.get(p.id) : null}
          />
        ))}
        {shown.length > limit && (
          <button
            type="button"
            className="btn"
            style={{ margin: '10px auto', display: 'flex' }}
            onClick={() => setLimit(limit + 60)}
          >
            Mostra altri {Math.min(60, shown.length - limit)}
          </button>
        )}
        {!shown.length && !noMatch && list.length > 0 && filter === 'due' && (
          <p className="empty">Nessun paziente da ricontrollare: tutti hanno un piano recente.</p>
        )}
        {!shown.length && !noMatch && list.length > 0 && filter === 'late' && (
          <p className="empty">Nessun paziente senza visita da più di 2 mesi.</p>
        )}
        {!shown.length && !noMatch && list.length > 0 && filter.startsWith('st:') && (
          <p className="empty">Nessun paziente con questo stato.</p>
        )}
        {noMatch && (
          <div className="card nomatch">
            <p>
              <b>Nessun paziente trovato per «{clean(q)}».</b>
            </p>
            <button type="button" className="btn primary" onClick={() => onCreate(splitName(q), true)}>
              <Ic n="plus" s={14} /> Crea «{clean(q)}»
            </button>
            <span className="hint">Premi Invio per creare la cartella.</span>
          </div>
        )}
        {!list.length && !clean(q) && (
          <div className="card welcome">
            <h2>Nessun paziente ancora</h2>
            <p>
              Scrivi un nome qui sopra e premi Invio, oppure usa «Nuovo paziente». Se hai una copia di sicurezza, aprila
              con «Apri un file…».
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

// ---------------- cartella del paziente ----------------
function CopyToDialog({ patients, selfId, onPick, onClose }) {
  const [q, setQ] = useState('');
  const list = patients.filter(
    (x) => x.id !== selfId && (!q.trim() || x.full.toLowerCase().includes(q.trim().toLowerCase())),
  );
  return (
    <Modal title="Copia in un’altra cartella" onClose={onClose}>
      <p className="muted">
        Scegli la persona: la copia nasce «in sospeso» nella sua cartella. Non porta con sé i vincoli dell’anamnesi né
        le note importanti di chi la ha originata.
      </p>
      <input
        className="inp"
        placeholder="Cerca un paziente…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Cerca un paziente"
        autoFocus
      />
      <ul className="pl-list" data-copy-list>
        {list.slice(0, 30).map((x) => (
          <li key={x.id}>
            <button type="button" className="pl-open" data-copy-to={x.full} onClick={() => onPick(x.id)}>
              <b>{x.full}</b>
            </button>
          </li>
        ))}
        {!list.length && <li className="empty">Nessun altro paziente.</li>}
      </ul>
    </Modal>
  );
}
function PlanList({
  icon,
  title,
  count,
  empty,
  rows,
  onNew,
  newLabel,
  onNext,
  nextLabel,
  nextTitle,
  onOpen,
  onDelete,
  onCopy,
  tourId,
}) {
  const [all, setAll] = useState(false);
  const vis = all ? rows : rows.slice(0, 6);
  return (
    <section className="card plans" data-plans={tourId}>
      <div className="pl-h">
        <h2>
          <Ic n={icon} s={17} /> {title} {count ? <small>{count}</small> : null}
        </h2>
        <div className="pl-act">
          {onNext && (
            <button
              type="button"
              className="btn sm"
              onClick={onNext}
              title={nextTitle || 'Copia l’ultimo salvato in un file nuovo e lo aggiorni'}
              data-plan-next
            >
              <Ic n="reset" s={13} /> {nextLabel}
            </button>
          )}
          <button type="button" className="btn sm" onClick={onNew}>
            <Ic n="plus" s={13} /> {newLabel}
          </button>
        </div>
      </div>
      {!rows.length && <p className="empty">{empty}</p>}
      <ul className="pl-list">
        {vis.map((r) => (
          <li key={r.id}>
            <button type="button" className="pl-open" onClick={() => onOpen(r.id)} title="Apri e continua a lavorarci">
              <b>{r.when}</b>
              <span>{r.label}</span>
              {r.draft && (
                <i className="badge draft" title="In lavorazione: aprilo, finiscilo e premi «Salva»" data-draft>
                  <Ic n="clock" s={11} /> In sospeso
                  {r.copy ? (r.app === 'train' ? " · nuova dall'ultima" : " · nuovo dall'ultimo") : ''}
                </i>
              )}
              {r.flag && (
                <i className="badge warn" title={r.flag} data-stale>
                  <Ic n="alert" s={11} /> Non segue l’anamnesi
                </i>
              )}
              {r.extra && <em>{r.extra}</em>}
            </button>
            <Menu
              trigger={
                <button type="button" className="iconbtn" aria-label="Azioni">
                  <Ic n="more" s={16} />
                </button>
              }
            >
              {onCopy && (
                <MenuItem icon="copy" onClick={() => onCopy(r.id)}>
                  Copia in un’altra cartella…
                </MenuItem>
              )}
              <MenuItem icon="trash" danger onClick={() => onDelete(r.id)}>
                Elimina
              </MenuItem>
            </Menu>
          </li>
        ))}
      </ul>
      {rows.length > 6 && (
        <button type="button" className="link small" onClick={() => setAll(!all)}>
          {all ? 'Mostra meno' : `Mostra tutti (${rows.length})`}
        </button>
      )}
    </section>
  );
}

// stato della cartella con la sua nota, nell'intestazione: la nota si salva mentre si scrive (mezzo secondo dopo) e uscendo
function StatusBar({ p, onStatus }) {
  const st = statusOf(p);
  const [note, setNote] = useState(p.statusNote || '');
  const timer = useRef(null);
  const pending = useRef(null);
  const save = useRef(onStatus);
  save.current = onStatus;
  useEffect(() => {
    setNote(p.statusNote || '');
  }, [p.id]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (pending.current != null) save.current({ statusNote: pending.current });
    },
    [],
  );
  const typed = (v) => {
    setNote(v);
    pending.current = v;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      pending.current = null;
      onStatus({ statusNote: v });
    }, 500);
  };
  return (
    <div className="st-bar" data-status-bar>
      <Menu
        align="left"
        trigger={
          <button type="button" className={cx('st-pill', 'st-' + st.cls)} data-status-pick title="Stato della cartella">
            <Ic n={st.icon} s={13} /> {st.label} <Ic n="chevron" s={12} />
          </button>
        }
      >
        {STATUS.map((x) => (
          <MenuItem
            key={x.id || 'run'}
            icon={x.icon}
            onClick={() => onStatus({ status: x.id, statusAt: x.id ? new Date().toISOString().slice(0, 10) : '' })}
          >
            {x.label}
          </MenuItem>
        ))}
      </Menu>
      {p.status && (
        <input
          className="st-in"
          value={note}
          onChange={(e) => typed(e.target.value)}
          placeholder={
            p.status === 'done' ? 'Nota: obiettivo raggiunto, si è trasferito…' : 'Nota: fino a quando, perché…'
          }
          aria-label="Nota sullo stato"
          data-status-in
        />
      )}
      {p.status && p.statusAt && <span className="st-at">dal {fmtDay(p.statusAt)}</span>}
    </div>
  );
}

export function Folder({
  patients = [],
  onMail,
  onCopyPlan,
  onOpenTrash,
  onStatus,
  p,
  prac,
  tab0,
  onBack,
  onNew,
  onNext,
  onOpenPlan,
  onDeletePlan,
  onEdit,
  onDelete,
  onExport,
  onNotes,
  onAnam,
  onMeas,
  onMeasReport,
  onAnamPdf,
  onExportSheet,
  studios,
  onAddStudio,
  nextAppt,
  onSchedule,
  onEditAppt,
}) {
  // aprendo un paziente si parte dall'anamnesi (27/11/2026); le altre schede si aprono se richieste
  const [copy, setCopy] = useState(null);
  const inTrash = readTrash().filter((e) =>
    e.app === 'diet'
      ? (e.pz && p.pz && e.pz.id === p.pz.id) || keyOf(e.who) === keyOf(p.full)
      : keyOf(e.who) === keyOf(p.full),
  ).length;
  const [tab, setTab] = useState(
    tab0 === 'diet' || tab0 === 'check' || tab0 === 'track' || tab0 === 'meas' || tab0 === 'train' || tab0 === 'docs'
      ? tab0
      : 'anam',
  );
  const nPdf = usePdfCount(p.id);
  const [notes, setNotes] = useState(p.notes || '');
  const timer = useRef(null);
  const pending = useRef(null); // note scritte ma non ancora salvate: uscendo dalla cartella si salvano subito
  const notesRef = useRef(onNotes);
  notesRef.current = onNotes;
  useEffect(() => {
    setNotes(p.notes || '');
  }, [p.id]);
  const change = (v) => {
    setNotes(v);
    pending.current = v;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      pending.current = null;
      onNotes(v);
    }, 500);
  };
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (pending.current != null) notesRef.current(pending.current);
    },
    [],
  );
  const cons = useMemo(() => constraintsOf(p.anam), [p.anam]);
  const labs = useMemo(() => labAlerts(normMeas(p.meas), p.anam && p.anam.sex), [p.meas, p.anam]); // esami del sangue fuori intervallo
  const dRows = p.dPlans.map((pl) => ({
    app: 'diet',
    id: pl.id,
    when: fmtDay(pl.date || pl.savedAt),
    label: pl.label || 'Piano alimentare',
    draft: !!pl.draft,
    copy: !!(pl.doc && pl.doc.copyOfLast),
    extra: pl.kcal ? `${pl.kcal} kcal` : '',
    flag:
      cons.checked && pl.doc && docDrift(pl.doc, cons)
        ? 'Aprilo e premi «Applica al piano» per adeguarlo all’anamnesi'
        : '',
  }));
  // l'ultimo programma salvato: se ha ancora schede da consegnare il pulsante riapre la prossima (src/phases.js)
  const tLast =
    p.tPlans
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .find((x) => !x.draft) || null;
  const tNextW = tLast && tLast.params ? nextPhaseOf(tLast, new Date().toISOString().slice(0, 10)) : '';
  const trainNext = tNextW ? phaseInText(phaseOf(tLast, tNextW)) : '';
  const tRows = p.tPlans.map((pl) => ({
    app: 'train',
    id: pl.id,
    when: fmtDay(pl.date),
    label: pl.protocolName || 'Programma',
    draft: !!pl.draft,
    copy: !!pl.copyOfLast,
    extra: trainExtra(pl),
  }));
  return (
    <main className="page folder" data-page="folder">
      <button type="button" className="back" onClick={onBack}>
        <Ic n="left" s={15} /> Pazienti
      </button>
      <header className="fh">
        <Avatar text={initials(p.full)} size={56} />
        <div className="fh-main">
          <h1>{p.full}</h1>
          <p className="fh-sub">
            <span>{p.dPlans.length || p.tPlans.length ? `Ultimo piano ${agoText(p.last)}` : 'Cartella nuova'}</span>
            {nextAppt && (
              <button
                type="button"
                className="fh-appt"
                onClick={() => onEditAppt && onEditAppt(nextAppt.id)}
                title="Apri l’appuntamento"
                data-folder-next
              >
                <Ic n="calendar" s={13} /> Prossimo appuntamento: {fmtWhen(nextAppt.start)}
              </button>
            )}
          </p>
          {onStatus && <StatusBar p={p} onStatus={onStatus} />}
          <ConsChips cons={cons} labs={labs} onClick={() => setTab('anam')} />
        </div>
        <div className="fh-act">
          {onSchedule && (
            <button type="button" className="btn" onClick={onSchedule} data-schedule>
              <Ic n="calendar" s={14} /> Fissa appuntamento
            </button>
          )}
          <button type="button" className="btn" onClick={onEdit} data-edit>
            <Ic n="edit" s={14} /> Modifica dati
          </button>
          <Menu
            trigger={
              <button type="button" className="iconbtn" aria-label="Altre azioni">
                <Ic n="more" s={18} />
              </button>
            }
          >
            <MenuItem icon="download" onClick={onExport}>
              Salva la cartella in un file
            </MenuItem>
            <MenuSep />
            <MenuItem icon="trash" danger onClick={onDelete}>
              Elimina paziente…
            </MenuItem>
          </Menu>
        </div>
      </header>

      <nav className="ftabs" role="tablist" aria-label="Sezioni della cartella" data-tour="f-anam">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'anam'}
          className={cx('ftab', tab === 'anam' && 'on')}
          onClick={() => setTab('anam')}
          data-tab="anam"
        >
          <Ic n="clipboard" s={15} /> Anamnesi{!cons.checked && <i className="ftab-dot" title="Da compilare" />}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'check'}
          className={cx('ftab', tab === 'check' && 'on')}
          onClick={() => setTab('check')}
          data-tab="check"
        >
          <Ic n="edit" s={15} /> Controllo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'meas'}
          className={cx('ftab', tab === 'meas' && 'on')}
          onClick={() => setTab('meas')}
          data-tab="meas"
        >
          <Ic n="ruler" s={15} /> Misurazioni
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'diet'}
          className={cx('ftab', tab === 'diet' && 'on')}
          onClick={() => setTab('diet')}
          data-tab="diet"
        >
          <Ic n="leaf" s={15} /> Dieta
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'train'}
          className={cx('ftab', tab === 'train' && 'on')}
          onClick={() => setTab('train')}
          data-tab="train"
        >
          <Ic n="dumbbell" s={15} /> Allenamento
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'track'}
          className={cx('ftab', tab === 'track' && 'on')}
          onClick={() => setTab('track')}
          data-tab="track"
        >
          <Ic n="trend" s={15} /> Andamento
          {hasMeas(p.meas) ? <small className="ftab-n">{p.meas.rows.length}</small> : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'docs'}
          className={cx('ftab', tab === 'docs' && 'on')}
          onClick={() => setTab('docs')}
          data-tab="docs"
        >
          <Ic n="folder" s={15} /> PDF{nPdf ? <small className="ftab-n">{nPdf}</small> : null}
        </button>
      </nav>

      {tab === 'anam' ? (
        <Anamnesi
          key={p.id}
          p={p}
          onSave={onAnam}
          onNew={onNew}
          onOpenPlan={onOpenPlan}
          onAnamPdf={onAnamPdf}
          onMeas={onMeas}
          onExport={onExportSheet}
          onOpenMeas={() => setTab('meas')}
          studios={studios}
          onAddStudio={onAddStudio}
        />
      ) : tab === 'check' ? (
        <Controllo key={p.id} p={p} onSave={onMeas} />
      ) : tab === 'meas' ? (
        <Misure
          key={p.id}
          p={p}
          onSave={onMeas}
          onBack={() => setTab('anam')}
          onCharts={() => {
            setTab('track');
            setTimeout(() => {
              const el = document.getElementById('trk-ch');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }, 150);
          }}
        />
      ) : tab === 'track' ? (
        <Andamento
          key={p.id}
          p={p}
          prac={prac}
          onSave={onMeas}
          onReport={onMeasReport}
          onTalk={() => setTab('check')}
        />
      ) : tab === 'docs' ? (
        <Documenti key={p.id} p={p} onOpenPlan={onOpenPlan} onMail={onMail} />
      ) : (
        <>
          {!cons.checked && (
            <div className="card nudge" data-anam-nudge>
              <Ic n="clipboard" s={20} />
              <div>
                <b>Anamnesi non compilata</b>
                <p>
                  Intolleranze, allergie e infortuni non sono stati verificati: dieta e schede non possono segnalarli.
                  Bastano pochi minuti.
                </p>
              </div>
              <button type="button" className="btn primary" onClick={() => setTab('anam')} data-anam-open>
                Compila l’anamnesi
              </button>
            </div>
          )}
          <div className="quick" data-tour="f-new">
            {tab === 'diet' ? (
              <button type="button" className="btn primary big" onClick={() => onNew('diet')} data-new-diet>
                <Ic n="leaf" s={16} /> Nuova dieta
              </button>
            ) : (
              <button type="button" className="btn primary big" onClick={() => onNew('train')} data-new-train>
                <Ic n="dumbbell" s={16} /> Nuovo programma di allenamento
              </button>
            )}
          </div>

          {copy && (
            <CopyToDialog
              patients={patients}
              selfId={p.id}
              onClose={() => setCopy(null)}
              onPick={(dest) => {
                const c = copy;
                setCopy(null);
                onCopyPlan(c.app, c.id, dest);
              }}
            />
          )}
          <div className="plans-grid" data-tour="f-lists">
            {tab === 'diet' ? (
              <PlanList
                icon="leaf"
                title="Alimentazione"
                count={dRows.length}
                empty="Nessun piano alimentare ancora."
                rows={dRows}
                onNew={() => onNew('diet')}
                newLabel="Nuovo piano"
                onNext={dRows.length ? () => onNext('diet') : null}
                nextLabel="Nuovo piano dall’ultimo"
                onOpen={(id) => onOpenPlan('diet', id)}
                onDelete={(id) => onDeletePlan('diet', id)}
                onCopy={(id) => setCopy({ app: 'diet', id })}
                tourId="diet"
              />
            ) : (
              <PlanList
                icon="dumbbell"
                title="Allenamento"
                count={tRows.length}
                empty="Nessun programma di allenamento ancora."
                rows={tRows}
                onNew={() => onNew('train')}
                newLabel="Nuovo programma"
                onNext={tRows.length ? () => onNext('train') : null}
                nextLabel={trainNext ? 'Passa alla prossima scheda' : 'Nuovo programma dall’ultimo'}
                nextTitle={trainNext ? `Apre l’ultimo programma su ${trainNext}, la scheda da consegnare` : undefined}
                onOpen={(id) => onOpenPlan('train', id)}
                onDelete={(id) => onDeletePlan('train', id)}
                onCopy={(id) => setCopy({ app: 'train', id })}
                tourId="train"
              />
            )}
          </div>
          {inTrash > 0 && onOpenTrash && (
            <p className="f-trash" data-folder-trash>
              <Ic n="trash" s={14} /> {inTrash === 1 ? '1 piano eliminato' : `${inTrash} piani eliminati`} di recente:
              restano nel cestino {TRASH_DAYS} giorni.
              <button type="button" className="link" onClick={onOpenTrash}>
                Apri il cestino
              </button>
            </p>
          )}

          <section className="card notes" data-tour="f-notes">
            <h2>
              <Ic n="edit" s={16} /> Note private
            </h2>
            <textarea
              className="inp"
              rows={4}
              value={notes}
              onChange={(e) => change(e.target.value)}
              placeholder="Appunti solo per te: cose da ricordare al prossimo controllo. Intolleranze, allergie e infortuni vanno nell’anamnesi, così dieta e schede li rispettano. Non compaiono mai nei PDF."
              data-notes
            />
            <p className="hint">Si salvano da sole, su questo dispositivo insieme al resto dei dati del paziente.</p>
          </section>
        </>
      )}
    </main>
  );
}

// ---------------- libreria ----------------
const TILES = [
  {
    id: 'diet-prot',
    icon: 'leaf',
    t: 'Protocolli di dieta',
    d: 'I punti di partenza dei piani alimentari: modifica, duplica, riordina o aggiungi i tuoi.',
  },
  {
    id: 'train-prot',
    icon: 'dumbbell',
    t: 'Protocolli di allenamento',
    d: 'I programmi di base (schede, sedute, esercizi, serie, ripetizioni): modifica, rinomina, riordina o aggiungi i tuoi.',
  },
  {
    id: 'foods',
    icon: 'book',
    t: 'Alimenti',
    d: 'Il database con valori per 100 g e misure casalinghe: cerca, correggi, aggiungi alimenti.',
  },
  {
    id: 'notes',
    icon: 'clipboard',
    t: 'Note precompilate',
    d: 'Le note sotto le diete (consigli, indicazioni): le tue, personali, da inserire nei piani. Restano sul tuo dispositivo e nelle copie dei dati.',
  },
  {
    id: 'alts',
    icon: 'copy',
    t: 'Alternative pronte',
    d: 'Colazioni, spuntini… da inserire nel piano con un clic. Personali: restano sul tuo dispositivo e nelle copie dei dati.',
  },
  {
    id: 'exercises',
    icon: 'grid',
    t: 'Esercizi',
    d: 'L’archivio degli esercizi: muscoli, tipi, specializzazioni e link ai video.',
  },
];
export function Library({ onOpen }) {
  return (
    <main className="page lib" data-page="lib">
      <header className="ph">
        <div>
          <h1>Libreria</h1>
          <p>
            Tutto ciò che riusi per ogni paziente. Quello che modifichi qui resta nel programma; i piani già fatti non
            cambiano.
          </p>
        </div>
      </header>
      <div className="tiles" data-tour="lib-tiles">
        {TILES.map((t) => (
          <button key={t.id} type="button" className="tile" onClick={() => onOpen(t.id)} data-tile={t.id}>
            <span className="tile-ic">
              <Ic n={t.icon} s={22} />
            </span>
            <b>{t.t}</b>
            <span>{t.d}</span>
            <em>
              Apri <Ic n="right" s={13} />
            </em>
          </button>
        ))}
      </div>
    </main>
  );
}
