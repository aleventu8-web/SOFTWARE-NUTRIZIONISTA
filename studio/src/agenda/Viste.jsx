// Viste dell'agenda (studio/src/Agenda.jsx): calendario del mese a sinistra, settimana e giorno a griglia oraria (orari degli
// studi in trasparenza, uno accanto all'altro se aperti insieme; appuntamenti accavallati affiancati; trascinare sposta, il
// bordo in basso cambia la durata), mese, elenco con promemoria e «Fatto».
import React, { useEffect, useRef, useState } from 'react';
import { Ic, cx } from '../ui.jsx';
import {
  addDays,
  addMin,
  at,
  dayOf,
  diffMin,
  dowOf,
  fmtDayLong,
  fmtRange,
  hoursText,
  intervalsOn,
  layoutDay,
  minOfDay,
  monthGrid,
  nowStr,
  weekStart,
  waLink,
  GG,
  MESI,
  STATUS_LABEL,
} from '../agenda.js';
import { reminderText } from './Appuntamento.jsx';

export const HOUR = 48; // altezza di un'ora (px)
const SNAP = 15; // minuti

// ---------------- calendario del mese (a sinistra) ----------------
export function MiniMonth({ cursor, today, appts, onPick }) {
  const [m, setM] = useState(cursor.slice(0, 7) + '-01');
  useEffect(() => setM(cursor.slice(0, 7) + '-01'), [cursor.slice(0, 7)]); // eslint-disable-line react-hooks/exhaustive-deps
  const weeks = monthGrid(m);
  const busy = new Set(appts.filter((a) => a.status !== 'cancelled').map((a) => dayOf(a.start)));
  const shift = (n) => {
    const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1, 12);
    setM(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
  };
  const ws = weekStart(cursor);
  return (
    <div className="mm" data-ag-mini>
      <div className="mm-h">
        <b>
          {MESI[Number(m.slice(5, 7)) - 1]} {m.slice(0, 4)}
        </b>
        <span>
          <button type="button" className="iconbtn sm" onClick={() => shift(-1)} aria-label="Mese prima">
            <Ic n="left" s={14} />
          </button>
          <button type="button" className="iconbtn sm" onClick={() => shift(1)} aria-label="Mese dopo">
            <Ic n="right" s={14} />
          </button>
        </span>
      </div>
      <div className="mm-g">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <span key={d} className="mm-dw">
            {GG[d].charAt(0).toUpperCase()}
          </span>
        ))}
        {weeks.flat().map((d) => (
          <button
            type="button"
            key={d}
            className={cx(
              'mm-d',
              d.slice(0, 7) !== m.slice(0, 7) && 'out',
              d === today && 'today',
              d === cursor && 'sel',
              weekStart(d) === ws && 'wk',
              busy.has(d) && 'has',
            )}
            onClick={() => onPick(d)}
            aria-label={fmtDayLong(d)}
          >
            {Number(d.slice(8))}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------- settimana e giorno (griglia oraria) ----------------
export function TimeGrid({
  view,
  from,
  to,
  today,
  items,
  allDay,
  places,
  set,
  nowTick,
  onSlot,
  onOpen,
  onMove,
  onDay,
}) {
  // giorni: sabato e domenica solo se ci sono orari o appuntamenti (salvo scelta diversa nelle impostazioni)
  const days = [];
  for (let d = from; d < to; d = addDays(d, 1)) days.push(d);
  const shown =
    view === 'day'
      ? days
      : days.filter((d) => {
          const w = dowOf(d);
          if (w !== 0 && w !== 6) return true;
          if (set.weekend === 'show') return true;
          const has = items.some((it) => dayOf(it.start) === d) || allDay.some((ev) => dayOf(ev.start) === d);
          if (set.weekend === 'hide') return has;
          return has || places.some((p) => intervalsOn(p.hours, w).length);
        });
  // ore mostrate: dagli orari degli studi e dagli appuntamenti (o come scelto nelle impostazioni)
  let h0 = 24;
  let h1 = 0;
  for (const d of shown) {
    for (const p of places)
      for (const [f, t] of intervalsOn(p.hours, dowOf(d))) {
        h0 = Math.min(h0, Math.floor(f / 60));
        h1 = Math.max(h1, Math.ceil(t / 60));
      }
    for (const it of items)
      if (dayOf(it.start) === d) {
        h0 = Math.min(h0, Math.floor(minOfDay(it.start) / 60));
        h1 = Math.max(h1, dayOf(it.end) > d ? 24 : Math.ceil(minOfDay(it.end) / 60));
      }
  }
  if (h0 >= h1) {
    h0 = 8;
    h1 = 20;
  } else {
    h0 = Math.max(0, h0 - 1);
    h1 = Math.min(24, h1 + 1);
  }
  if (set.from != null) h0 = set.from;
  if (set.to != null && set.to > h0) h1 = set.to;
  const hours = [];
  for (let h = h0; h < h1; h++) hours.push(h);
  const height = (h1 - h0) * HOUR;
  const y = (min) => ((min - h0 * 60) / 60) * HOUR;
  const scroller = useRef(null);
  const cols = useRef(null);
  const [drag, setDrag] = useState(null);
  const noClick = useRef(false);
  // all'apertura: si vede dall'ora prima di adesso (o dall'inizio della giornata)
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const nowMin = new Date().getHours() * 60;
    el.scrollTop = Math.max(0, y(Math.max(h0 * 60, nowMin - 90)) - 10);
  }, [view, from]); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e, it) => {
    if (it.kind !== 'appt' || e.button !== 0 || e.pointerType === 'touch') return;
    const resize = !!(e.target && e.target.closest && e.target.closest('[data-rs]'));
    const x0 = e.clientX;
    const y0 = e.clientY;
    const rects = [...(cols.current ? cols.current.querySelectorAll('[data-day]') : [])].map((el) => ({
      day: el.getAttribute('data-day'),
      r: el.getBoundingClientRect(),
    }));
    const dur = diffMin(it.start, it.end);
    let moved = false;
    let cur = { start: it.start, end: it.end };
    const mv = (ev) => {
      const dx = ev.clientX - x0;
      const dy = ev.clientY - y0;
      if (!moved && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
      moved = true;
      const dm = Math.round(((dy / HOUR) * 60) / SNAP) * SNAP;
      if (resize) {
        const endM = Math.min(24 * 60 - 1, Math.max(minOfDay(it.start) + SNAP, minOfDay(it.end) + dm));
        cur = { start: it.start, end: at(dayOf(it.start), endM) };
      } else {
        const c = rects.find((r) => ev.clientX >= r.r.left && ev.clientX < r.r.right);
        const day = c ? c.day : dayOf(it.start);
        const s = Math.max(0, Math.min(24 * 60 - dur, minOfDay(it.start) + dm));
        cur = { start: at(day, s), end: addMin(at(day, s), dur) };
      }
      setDrag({ id: it.id, ...cur });
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      if (moved) {
        noClick.current = true;
        setTimeout(() => {
          noClick.current = false;
        }, 50);
        onMove(it.id, cur.start, cur.end);
      }
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const colClick = (e, d) => {
    if (e.target !== e.currentTarget && !e.target.classList.contains('wk-open')) return;
    const r = e.currentTarget.getBoundingClientRect();
    const min = h0 * 60 + Math.floor((((e.clientY - r.top) / HOUR) * 60) / SNAP) * SNAP;
    onSlot(d, min);
  };
  const nowD = new Date();
  const nowMin = nowD.getHours() * 60 + nowD.getMinutes();
  void nowTick;
  return (
    <div className={cx('wk', view === 'day' && 'one')} data-wk={view}>
      <div className="wk-scroll" ref={scroller}>
        <div className="wk-head" style={{ gridTemplateColumns: `56px repeat(${shown.length}, minmax(110px, 1fr))` }}>
          <span className="wk-corner" />
          {shown.map((d) => (
            <button
              type="button"
              key={d}
              className={cx('wk-dh', d === today && 'today', d < today && 'past')}
              onClick={() => onDay(d)}
              data-wk-day={d}
            >
              <small>{GG[dowOf(d)]}</small>
              <b>{Number(d.slice(8))}</b>
            </button>
          ))}
          {allDay.length > 0 && (
            <>
              <span className="wk-ad-l">tutto il giorno</span>
              {shown.map((d) => (
                <span key={d} className="wk-ad">
                  {allDay
                    .filter((ev) => dayOf(ev.start) <= d && dayOf(addMin(ev.end, -1)) >= d)
                    .map((ev) => (
                      <span key={ev.key} className="wk-ad-ev" title={ev.title}>
                        {ev.title}
                      </span>
                    ))}
                </span>
              ))}
            </>
          )}
        </div>
        <div
          className="wk-body"
          style={{ gridTemplateColumns: `56px repeat(${shown.length}, minmax(110px, 1fr))` }}
          ref={cols}
        >
          <div className="wk-times" style={{ height }}>
            {hours.map((h) => (
              <span key={h} style={{ top: (h - h0) * HOUR }}>
                {String(h).padStart(2, '0')}:00
              </span>
            ))}
          </div>
          {shown.map((d) => {
            const dayItems = items
              .filter((it) => dayOf(it.start) === d)
              .map((it) => (drag && drag.id === it.id ? { ...it, start: drag.start, end: drag.end } : it));
            if (drag && !dayItems.some((x) => x.id === drag.id)) {
              const it = items.find((x) => x.id === drag.id);
              if (it && dayOf(drag.start) === d) dayItems.push({ ...it, start: drag.start, end: drag.end });
            }
            const visible = dayItems.filter((it) => !(drag && drag.id === it.id && dayOf(drag.start) !== d));
            const lay = layoutDay(
              visible.map((it) => ({
                id: it.id,
                s: minOfDay(it.start),
                e: Math.max(minOfDay(it.start) + SNAP, dayOf(it.end) > d ? 1440 : minOfDay(it.end)),
              })),
            );
            const w = dowOf(d);
            return (
              <div
                key={d}
                className={cx('wk-col', d === today && 'today', d < today && 'past')}
                style={{ height, backgroundSize: `100% ${HOUR}px` }}
                data-day={d}
                onClick={(e) => colClick(e, d)}
              >
                {(() => {
                  // orari degli studi: più studi aperti nello stesso momento stanno uno accanto all'altro
                  const open = places.flatMap((p) =>
                    intervalsOn(p.hours, w).map(([f, t]) => ({ id: p.id + ':' + f, p, s: f, e: t })),
                  );
                  const lo = layoutDay(open);
                  return open.map((o) => {
                    const L = lo[o.id] || { col: 0, cols: 1 };
                    return (
                      <div
                        key={o.id}
                        className="wk-open"
                        style={{
                          top: y(o.s),
                          height: ((o.e - o.s) / 60) * HOUR,
                          '--c': o.p.color,
                          left: `${(L.col / L.cols) * 100}%`,
                          width: `${100 / L.cols}%`,
                        }}
                        title={`${o.p.name}: ${hoursText(o.p.hours)}`}
                      >
                        <span>{o.p.name}</span>
                      </div>
                    );
                  });
                })()}
                {d === today && nowMin >= h0 * 60 && nowMin < h1 * 60 && (
                  <div className="wk-now" style={{ top: y(nowMin) }} aria-hidden="true" />
                )}
                {visible.map((it) => {
                  const L = lay[it.id] || { col: 0, cols: 1 };
                  const s = minOfDay(it.start);
                  const e = Math.max(s + SNAP, dayOf(it.end) > d ? 1440 : minOfDay(it.end));
                  const st = it.a ? it.a.status : '';
                  const short = e - s <= 30;
                  return (
                    <button
                      type="button"
                      key={it.id}
                      className={cx(
                        'wk-ev',
                        it.kind,
                        st && 'st-' + st,
                        short && 'short',
                        drag && drag.id === it.id && 'drag',
                        it.end <= nowStr() && 'over',
                      )}
                      style={{
                        top: y(s) + 1,
                        height: Math.max(18, ((e - s) / 60) * HOUR - 2),
                        left: `calc(${(L.col / L.cols) * 100}% + 2px)`,
                        width: `calc(${100 / L.cols}% - 4px)`,
                        '--c': it.color,
                      }}
                      onPointerDown={(ev) => down(ev, it)}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        if (noClick.current) return;
                        onOpen(it, ev.currentTarget);
                      }}
                      title={`${fmtRange(it.start, it.end)} · ${it.title}${it.sub ? ' · ' + it.sub : ''}`}
                      data-ev={it.id}
                      data-ev-kind={it.kind}
                    >
                      <span className="wk-ev-t">
                        {short ? (
                          <>
                            <b>{it.title}</b> {it.start.slice(11, 16)}
                          </>
                        ) : (
                          <>
                            <b>{it.title}</b>
                            <small>
                              {fmtRange(it.start, it.end)}
                              {it.sub ? ` · ${it.sub}` : ''}
                            </small>
                          </>
                        )}
                      </span>
                      {it.a && it.a.g && (it.a.g.pend || it.a.g.gone) && (
                        <i className="wk-ev-flag" title="Da sincronizzare con Google Calendar" />
                      )}
                      {it.a && st === 'done' && <i className="wk-ev-ok" aria-label="Fatto" />}
                      {it.kind === 'appt' && <span className="wk-rs" data-rs aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------- mese ----------------
export function MonthView({ cursor, today, items, onOpen, onDay }) {
  const weeks = monthGrid(cursor);
  const m = cursor.slice(0, 7);
  return (
    <div className="mo" data-mo>
      <div className="mo-h">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <span key={d}>{GG[d]}</span>
        ))}
      </div>
      <div className="mo-g" style={{ gridTemplateRows: `repeat(${weeks.length}, 1fr)` }}>
        {weeks.flat().map((d) => {
          const its = items.filter((it) => dayOf(it.start) === d);
          return (
            <div key={d} className={cx('mo-d', d.slice(0, 7) !== m && 'out', d === today && 'today')} data-mo-day={d}>
              <button type="button" className="mo-n" onClick={() => onDay(d)} aria-label={fmtDayLong(d)}>
                {Number(d.slice(8))}
              </button>
              {its.slice(0, 4).map((it) => (
                <button
                  type="button"
                  key={it.id}
                  className={cx('mo-ev', it.kind, it.a && it.a.status && 'st-' + it.a.status)}
                  style={{ '--c': it.color }}
                  onClick={(e) => onOpen(it, e.currentTarget)}
                  title={`${fmtRange(it.start, it.end)} · ${it.title}`}
                >
                  <i /> {it.start.slice(11, 16)} {it.title}
                </button>
              ))}
              {its.length > 4 && (
                <button type="button" className="mo-more" onClick={() => onDay(d)}>
                  altri {its.length - 4}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- elenco ----------------
export function ListView({ from, to, today, items, byId, prac, set, pl, onOpen, onRem, onStatus }) {
  const days = [];
  for (let d = from; d < to; d = addDays(d, 1)) {
    const its = items.filter((it) => dayOf(it.start) === d && it.kind !== 'busy');
    if (its.length) days.push([d, its]);
  }
  return (
    <div className="al" data-al>
      {!days.length && <p className="empty">Nessun appuntamento nelle prossime 4 settimane.</p>}
      {days.map(([d, its]) => (
        <section key={d} className={cx('al-day', d === today && 'today')}>
          <h3>{fmtDayLong(d, today).replace(/^./, (c) => c.toUpperCase())}</h3>
          {its.map((it) => {
            const a = it.a;
            const p = a && a.pid ? byId.get(a.pid) : null;
            const phone = p ? (p.anam && p.anam.phone) || p.contact : '';
            return (
              <div
                key={it.id}
                className={cx('al-row', it.kind, a && a.status && 'st-' + a.status)}
                style={{ '--c': it.color }}
                data-al-row={it.id}
              >
                <span className="al-t">{fmtRange(it.start, it.end)}</span>
                <i className="dot" style={{ background: it.color }} />
                <button type="button" className="al-n" onClick={(e) => onOpen(it, e.currentTarget)}>
                  <b>{it.title}</b>
                  <small>
                    {[it.sub, it.place && it.place.name, a && a.status && STATUS_LABEL[a.status]]
                      .filter(Boolean)
                      .join(' · ')}
                    {it.kind === 'tolink' ? ' · da collegare' : ''}
                  </small>
                </button>
                {a && a.pid && !a.status && d >= today && (
                  <a
                    className={cx('btn sm wa', a.rem && 'done')}
                    href={waLink(phone, reminderText(a, { p, prac, set, pl }), set.cc)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onRem(a.id)}
                    title="Promemoria su WhatsApp"
                  >
                    <Ic n={a.rem ? 'check' : 'chat'} s={12} /> {a.rem ? 'Mandato' : 'Promemoria'}
                  </a>
                )}
                {a && !a.status && d <= today && (
                  <button type="button" className="btn sm" onClick={() => onStatus(a, 'done')} title="Segna come fatto">
                    <Ic n="check" s={12} /> Fatto
                  </button>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
