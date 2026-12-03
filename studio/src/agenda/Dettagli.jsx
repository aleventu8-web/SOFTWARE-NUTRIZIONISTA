// Pezzi dell'agenda (studio/src/Agenda.jsx): stato del collegamento con Google Calendar in alto e finestrella con i dettagli
// di un appuntamento (stato, Google, promemoria, «Fissa il prossimo») o di un evento di Google da collegare a un paziente.
import React, { useEffect, useRef, useState } from 'react';
import { Ic, Avatar, cx } from '../ui.jsx';
import { initials } from '../util.js';
import { searchPatients } from '../data.js';
import { fmtDayLong, fmtRange, matchPatient, nameFromTitle, waLink, STATUS_LABEL } from '../agenda.js';
import { connect, signIn, calName } from './sync.js';
import { reminderText } from './Appuntamento.jsx';

// ---------------- stato del collegamento con Google ----------------
export function GooglePill({ g, onOpen, onRefresh }) {
  const st = g.status;
  if (st === 'ready')
    return (
      <span className="gpill ok" data-gpill="ready">
        <i className="gdot" />
        <span className="hide-s">Google Calendar</span>
        <button
          type="button"
          className="iconbtn sm"
          onClick={onRefresh}
          title="Aggiorna da Google Calendar"
          aria-label="Aggiorna da Google Calendar"
          data-ag-refresh
        >
          <span className={cx(g.loading > 0 && 'spin')}>
            <Ic n="refresh" s={14} />
          </span>
        </button>
      </span>
    );
  if (st === 'checking' || st === 'idle')
    return (
      <span className="gpill" data-gpill="checking">
        <span className="spin">
          <Ic n="refresh" s={13} />
        </span>{' '}
        <span className="hide-s">Google Calendar…</span>
      </span>
    );
  if (st === 'signin')
    return (
      <span className="gpill" data-gpill="signin">
        {/* signIn va chiamato dentro il clic: apre la finestra di accesso di Google */}
        <button type="button" className="btn sm" onClick={() => signIn()} data-ag-signin>
          <Ic n="calendar" s={13} /> Accedi con Google
        </button>
      </span>
    );
  const label =
    st === 'needs_reauth'
      ? 'Ricollega Google Calendar'
      : st === 'not_connected'
        ? 'Collega Google Calendar'
        : st === 'error'
          ? 'Google Calendar: problema'
          : st === 'unavailable'
            ? 'Google Calendar non disponibile qui'
            : 'Collega Google Calendar';
  const go = () => {
    if (st === 'off' || st === 'denied' || st === 'error' || st === 'needs_reauth' || st === 'not_connected') {
      connect({ interactive: true }).then((s) => {
        if (s.status !== 'ready' && s.status !== 'signin')
          onOpen(s.mode === 'claude' ? 'claude' : s.mode === 'none' ? 'settings' : 'google');
      });
    } else onOpen(st === 'none' ? 'settings' : 'claude');
  };
  return (
    <span className={cx('gpill', st === 'error' && 'bad')} title={g.err || ''} data-gpill={st}>
      <button type="button" className="btn sm" onClick={go} data-ag-connect>
        <Ic n="calendar" s={13} /> {label}
      </button>
    </span>
  );
}

// ---------------- dettagli di un appuntamento (finestrella vicino al clic) ----------------
export function Details({
  pop,
  set,
  prac,
  pl,
  list,
  byId,
  today,
  onClose,
  onEdit,
  onNext,
  onStatus,
  onRem,
  onOpenFolder,
  onAdopt,
  onNewPatient,
  onIgnore,
  onResync,
}) {
  const { it, r } = pop;
  const box = useRef(null);
  const [pos, setPos] = useState({ left: -9999, top: 0 });
  const [q, setQ] = useState('');
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.right + 10;
    if (left + w > vw - 10) left = r.left - w - 10;
    if (left < 10) left = Math.max(10, Math.min(vw - w - 10, r.left));
    let top = Math.max(10, Math.min(vh - h - 10, r.top - 20));
    setPos({ left, top });
  }, [it.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const out = (e) => box.current && !box.current.contains(e.target) && !e.target.closest('[data-ev]') && onClose();
    const esc = (e) => e.key === 'Escape' && onClose();
    setTimeout(() => document.addEventListener('mousedown', out), 0);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', out);
      window.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  const a = it.a;
  const p = a && a.pid ? byId.get(a.pid) : null;
  const P = it.place;
  const phone = p ? (p.anam && p.anam.phone) || p.contact : '';
  let body;
  if (it.kind === 'appt') {
    body = (
      <>
        <div className="dp-h">
          <i className="dot big" style={{ background: it.color }} />
          <div>
            <h3>
              {p ? (
                <button type="button" className="link" onClick={() => onOpenFolder(p.id)} data-dp-folder>
                  {p.full}
                </button>
              ) : (
                it.title
              )}
            </h3>
            <p>
              {it.sub ? `${it.sub} · ` : ''}
              {fmtDayLong(a.start, today)}, {fmtRange(a.start, a.end)}
            </p>
            {P && (
              <p className="muted">
                {P.name}
                {P.addr ? ` · ${P.addr}` : ''}
              </p>
            )}
          </div>
        </div>
        {a.note && <p className="dp-note">{a.note}</p>}
        <div className="dp-st" role="group" aria-label="Stato">
          {['', 'done', 'noshow', 'cancelled'].map((s) => (
            <button
              type="button"
              key={s || 'p'}
              className={cx('chipb', a.status === s && 'on', s && 'st-' + s)}
              onClick={() => a.status !== s && onStatus(a, s)}
              data-dp-status={s || 'prog'}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <p className="hint dp-g">
          {a.g && a.g.gone ? (
            <span className="warn-t" data-dp-gone>
              Non è più in Google Calendar (cancellato lì?).{' '}
              <button type="button" className="link" onClick={() => onResync(a)}>
                Rimettilo
              </button>{' '}
              oppure segnalo «Annullato».
            </span>
          ) : a.g && a.g.pend ? (
            <span className="warn-t">
              Da sincronizzare con Google Calendar (pulsante «Sincronizza ora» a sinistra).
            </span>
          ) : a.g && a.g.id ? (
            <>
              <Ic n="check" s={12} /> In Google Calendar{a.g.src === 'google' ? ' (preso da lì)' : ''}
              {a.inv ? ', con invito al paziente' : ''}.{' '}
              {a.g.link && (
                <a className="link" href={a.g.link} target="_blank" rel="noopener noreferrer">
                  Apri
                </a>
              )}
            </>
          ) : (
            'Solo nell’agenda del programma.'
          )}
          {a.g && a.g.meet && (
            <>
              {' '}
              ·{' '}
              <a className="link" href={a.g.meet} target="_blank" rel="noopener noreferrer">
                Videochiamata
              </a>
            </>
          )}
        </p>
        <div className="dp-act">
          <button type="button" className="btn sm" onClick={() => onEdit(a)} data-dp-edit>
            <Ic n="edit" s={13} /> Modifica
          </button>
          {p && !a.status && a.start >= today && (
            <a
              className={cx('btn sm wa', a.rem && 'done')}
              href={waLink(phone, reminderText(a, { p, prac, set, pl }), set.cc)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onRem(a.id)}
              data-dp-rem
            >
              <Ic n={a.rem ? 'check' : 'chat'} s={13} /> Promemoria
            </a>
          )}
          {p && (
            <button type="button" className="btn sm" onClick={() => onNext(a)} data-dp-next>
              <Ic n="plus" s={13} /> Fissa il prossimo
            </button>
          )}
        </div>
      </>
    );
  } else {
    const ev = it.ev;
    const m =
      it.kind === 'tolink'
        ? matchPatient(
            ev,
            list.map((x) => ({ id: x.id, surname: x.surname, first: x.first, email: (x.anam && x.anam.email) || '' })),
          )
        : null;
    const amb = m && m.ambiguous ? m.ambiguous.map((id) => byId.get(id)).filter(Boolean) : [];
    const res = q.trim() ? searchPatients(list, q).slice(0, 5) : [];
    body = (
      <>
        <div className="dp-h">
          <i className="dot big" style={{ background: it.color }} />
          <div>
            <h3>{ev.title || '(senza titolo)'}</h3>
            <p>
              {fmtDayLong(ev.start, today)}, {fmtRange(ev.start, ev.end)}
            </p>
            <p className="muted">Da Google Calendar · {calName(ev.cal) || 'calendario'}</p>
          </div>
        </div>
        {it.kind === 'tolink' && (
          <div className="dp-link" data-dp-tolink>
            <p className="hint">
              {amb.length ? 'Nel titolo ci sono più pazienti: di chi è?' : 'Non lo riconosco: di quale paziente è?'}
            </p>
            {amb.map((x) => (
              <button type="button" key={x.id} className="btn sm" onClick={() => onAdopt(ev, x.id, x.full)}>
                <Avatar text={initials(x.full)} size={18} /> {x.full}
              </button>
            ))}
            <input
              className="inp"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cerca il paziente…"
              data-dp-q
            />
            {res.map((x) => (
              <button
                type="button"
                key={x.id}
                className="dp-opt"
                onClick={() => onAdopt(ev, x.id, x.full)}
                data-dp-pick={x.id}
              >
                {x.full}
              </button>
            ))}
            <div className="dp-act">
              {nameFromTitle(ev.title, set.types) && (
                <button type="button" className="btn sm" onClick={() => onNewPatient(ev)} data-dp-newp>
                  <Ic n="plus" s={13} /> Nuovo paziente «{nameFromTitle(ev.title, set.types)}»
                </button>
              )}
              <button type="button" className="btn sm ghost" onClick={() => onIgnore(ev)} data-dp-ignore>
                Non è un paziente
              </button>
            </div>
          </div>
        )}
        {ev.link && (
          <p className="hint">
            <a className="link" href={ev.link} target="_blank" rel="noopener noreferrer">
              Apri in Google Calendar
            </a>
          </p>
        )}
      </>
    );
  }
  return (
    <div className="dp" ref={box} style={pos} role="dialog" aria-label="Appuntamento" data-dp={it.kind}>
      <button type="button" className="iconbtn dp-x" onClick={onClose} aria-label="Chiudi">
        <Ic n="x" s={15} />
      </button>
      {body}
    </div>
  );
}
