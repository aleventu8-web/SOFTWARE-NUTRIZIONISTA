// Impostazioni dell'agenda, in quattro schede: Google Calendar (collegamento, calendario di ogni studio, privacy del titolo),
// Studi e orari (colore e orari, gli stessi del Profilo), Visite (tipi e durata, controllo dopo N settimane, ore mostrate),
// Messaggi (link per prenotare, testi di conferma, promemoria e invito a prenotare). Tutto sta nel profilo (`studio.prac.v1`,
// campo `agenda` e campi degli studi): niente dati dei pazienti. Si salva da solo.
import React, { useEffect, useRef, useState } from 'react';
import { Ic, Modal, cx } from '../ui.jsx';
import { uid } from '../util.js';
import { readPrac } from '../data.js';
import { OrariStudio, ColorPick } from './Orari.jsx';
import { normAgendaSet, placesOf, DEFAULT_MSG, MSG_KINDS, ONLINE_COLOR, colorOf } from '../agenda.js';
import { connect, disconnect, signIn, roleOf } from './sync.js';
import { inClaude, PRESET_CLIENT_ID } from './gcal.js';

const TABS = [
  ['google', 'Google Calendar'],
  ['hours', 'Studi e orari'],
  ['types', 'Visite'],
  ['msg', 'Messaggi'],
];
const RO = ['reader', 'freeBusyReader'];

export function AgendaSettings({ prac, g, onSavePrac, onClose, onGuide, onOpenProfile, tab0 }) {
  const [tab, setTab] = useState(tab0 || 'google');
  const [p, setP] = useState(prac);
  const timer = useRef(null);
  const pending = useRef(null);
  const saveRef = useRef(onSavePrac);
  saveRef.current = onSavePrac;
  const flush = () => {
    clearTimeout(timer.current);
    if (pending.current) {
      saveRef.current(pending.current);
      pending.current = null;
    }
  };
  useEffect(() => () => flush(), []);
  // collegando Google il programma abbina i calendari agli studi: si riparte dal profilo salvato (dopo aver salvato le modifiche)
  const firstV = useRef(g.dataV);
  useEffect(() => {
    if (g.dataV === firstV.current) return;
    firstV.current = g.dataV;
    flush();
    const fresh = readPrac();
    if (fresh) setP(fresh);
  }, [g.dataV]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (next) => {
    setP(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 350);
  };
  const raw = p.agenda && typeof p.agenda === 'object' ? p.agenda : {};
  const set = normAgendaSet(raw);
  const setSet = (patch) => change({ ...p, agenda: { ...raw, ...patch } });
  const setStudio = (id, patch) =>
    change({ ...p, studios: (p.studios || []).map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const rawOnline = raw.online && typeof raw.online === 'object' ? raw.online : {};
  const setOnline = (patch) => setSet({ online: { ...rawOnline, ...patch } });
  const places = placesOf(p, set);
  const close = () => {
    flush();
    onClose();
  };
  return (
    <Modal
      title="Impostazioni dell’agenda"
      wide
      onClose={close}
      foot={
        <>
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              onGuide(tab === 'msg' ? 'booking' : tab === 'google' ? (inClaude() ? 'claude' : 'google') : 'start')
            }
          >
            <Ic n="info" s={14} /> Guida
          </button>
          <span className="sp" />
          <button type="button" className="btn primary" onClick={close} data-as-close>
            Fatto
          </button>
        </>
      }
    >
      <div className="as" data-as>
        <nav className="as-tabs" role="tablist">
          {TABS.map(([k, l]) => (
            <button
              type="button"
              role="tab"
              key={k}
              aria-selected={tab === k}
              className={cx('as-tab', tab === k && 'on')}
              onClick={() => setTab(k)}
              data-as-tab={k}
            >
              {l}
            </button>
          ))}
        </nav>

        {tab === 'google' && (
          <div className="as-b" data-as-google>
            <GoogleBox g={g} set={set} setSet={setSet} onGuide={onGuide} flush={flush} />
            {g.status === 'ready' && g.calendars.length > 0 && (
              <>
                <h4>Calendario di ogni studio</h4>
                <p className="hint">
                  Gli appuntamenti fissati qui vanno nel calendario dello studio; da lì l’agenda legge anche quelli
                  presi da altri (prenotazioni online, segreteria) e li collega ai pazienti.
                </p>
                <div className="as-map">
                  {places.map((x) => (
                    <label key={x.id} className="as-map-row" data-as-map={x.id}>
                      <span>
                        <i className="dot" style={{ background: x.color }} /> {x.name}
                      </span>
                      <select
                        className="sel"
                        value={x.cal || ''}
                        onChange={(e) =>
                          x.online ? setOnline({ cal: e.target.value }) : setStudio(x.id, { cal: e.target.value })
                        }
                        data-as-cal={x.id}
                      >
                        <option value="">— calendario «per gli altri appuntamenti» —</option>
                        {g.calendars.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {RO.includes(roleOf(c.id)) ? ' (solo lettura)' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <label className="as-map-row">
                    <span>Altri appuntamenti</span>
                    <select
                      className="sel"
                      value={set.defCal}
                      onChange={(e) => setSet({ defCal: e.target.value })}
                      data-as-defcal
                    >
                      <option value="">— calendario principale —</option>
                      {g.calendars.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <h4>Mostra anche come «altri impegni»</h4>
                <p className="hint">
                  In grigio nella settimana: l’agenda non li propone come orari liberi, ma non li collega ai pazienti.
                </p>
                <div className="as-extra">
                  {g.calendars
                    .filter((c) => !places.some((x) => x.cal === c.id) && c.id !== set.defCal)
                    .map((c) => (
                      <label key={c.id} className="chk">
                        <input
                          type="checkbox"
                          checked={set.extra.includes(c.id)}
                          onChange={(e) =>
                            setSet({
                              extra: e.target.checked ? [...set.extra, c.id] : set.extra.filter((x) => x !== c.id),
                            })
                          }
                          data-as-extra={c.id}
                        />
                        <span>{c.name}</span>
                      </label>
                    ))}
                </div>
              </>
            )}
            <h4>Titolo degli eventi in Google Calendar</h4>
            <div className="as-radio" role="radiogroup">
              {[
                ['full', 'Cognome Nome – Visita di controllo'],
                ['initials', 'Iniziali – Visita di controllo (R. M.)'],
                ['type', 'Solo il tipo di visita'],
              ].map(([k, l]) => (
                <label key={k} className="chk">
                  <input
                    type="radio"
                    name="as-priv"
                    checked={set.privacy === k}
                    onChange={() => setSet({ privacy: k })}
                    data-as-privacy={k}
                  />
                  <span>{l}</span>
                </label>
              ))}
            </div>
            <p className="hint">
              In Google vanno solo titolo, giorno, ora e luogo: mai note, misure o dati clinici. Con le iniziali o il
              solo tipo, il collegamento con le cartelle resta comunque per gli appuntamenti fissati da qui.
            </p>
            <label className="chk">
              <input
                type="checkbox"
                checked={set.invite}
                onChange={(e) => setSet({ invite: e.target.checked })}
                data-as-invite
              />
              <span>
                Proponi di mandare l’invito di Google al paziente{' '}
                <small>
                  (se nell’anamnesi c’è la sua email: Google gli scrive con giorno, ora e luogo e lo avvisa se cambi)
                </small>
              </span>
            </label>
          </div>
        )}

        {tab === 'hours' && (
          <div className="as-b" data-as-hours>
            <p className="hint">
              Gli orari in cui ricevi in ogni studio: nella settimana si vedono in trasparenza e l’agenda propone le
              visite solo lì. Sono gli stessi del Profilo, dove aggiungi o rinomini gli studi (
              <button type="button" className="link" onClick={onOpenProfile}>
                apri il Profilo
              </button>
              ).
            </p>
            {!places.length && <p className="empty">Nessuno studio: aggiungili nel Profilo.</p>}
            {(p.studios || []).map((s, i) => (
              <div key={s.id} className="as-place" data-as-place={s.id}>
                <h4>
                  <ColorPick value={colorOf(s, i)} onChange={(c) => setStudio(s.id, { color: c })} /> {s.name}
                </h4>
                <OrariStudio hours={s.hours || []} note={s.note} onChange={(hours) => setStudio(s.id, { hours })} />
              </div>
            ))}
            {p.online !== false && (
              <div className="as-place" data-as-place="online">
                <h4>
                  <ColorPick value={set.online.color || ONLINE_COLOR} onChange={(c) => setOnline({ color: c })} />{' '}
                  Online
                </h4>
                <p className="hint">Facoltativi: senza orari, per le visite online propongo gli orari degli studi.</p>
                <OrariStudio
                  hours={rawOnline.hours || []}
                  onChange={(hours) => setOnline({ hours })}
                  label="tipo di visita"
                />
              </div>
            )}
          </div>
        )}

        {tab === 'types' && (
          <div className="as-b" data-as-types>
            <h4>Tipi di visita e durata</h4>
            <div className="as-types">
              {(Array.isArray(raw.types) && raw.types.length ? raw.types : set.types).map((t, i, arr) => (
                <div key={t.id || i} className="as-type" data-as-type={t.id}>
                  <input
                    className="inp"
                    value={t.name}
                    onChange={(e) =>
                      setSet({ types: arr.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })
                    }
                    placeholder="es. Prima visita"
                    maxLength={60}
                    aria-label="Nome del tipo di visita"
                    data-f="t-name"
                  />
                  <input
                    className="inp num"
                    type="number"
                    min="5"
                    max="480"
                    step="5"
                    value={t.min}
                    onChange={(e) =>
                      setSet({ types: arr.map((x, j) => (j === i ? { ...x, min: e.target.value } : x)) })
                    }
                    aria-label="Minuti"
                    data-f="t-min"
                  />
                  <span className="hint">minuti</span>
                  {['first', 'ctrl'].includes(t.id) ? (
                    <span className="hint as-fixed">{t.id === 'first' ? 'pazienti nuovi' : 'controlli'}</span>
                  ) : (
                    <button
                      type="button"
                      className="iconbtn"
                      onClick={() => setSet({ types: arr.filter((_, j) => j !== i) })}
                      aria-label="Togli questo tipo"
                    >
                      <Ic n="trash" s={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn sm"
              onClick={() =>
                setSet({
                  types: [
                    ...(Array.isArray(raw.types) && raw.types.length ? raw.types : set.types),
                    { id: uid('ty'), name: '', min: 45 },
                  ],
                })
              }
              data-as-addtype
            >
              <Ic n="plus" s={13} /> Aggiungi un tipo (es. Pacchetto 3 mesi, Consulenza online)
            </button>
            <h4>Controlli</h4>
            <label className="as-inline">
              Proponi il controllo{' '}
              <input
                className="inp num"
                type="number"
                min="1"
                max="26"
                value={raw.ctrlWeeks ?? set.ctrlWeeks}
                onChange={(e) => setSet({ ctrlWeeks: e.target.value })}
                data-as-weeks
              />{' '}
              settimane dopo l’ultima visita{' '}
              <small className="hint">(serve per «Da fissare» e per la data proposta)</small>
            </label>
            <h4>Ore e giorni mostrati</h4>
            <div className="as-inline">
              dalle{' '}
              <select
                className="sel"
                value={set.from == null ? '' : set.from}
                onChange={(e) => setSet({ from: e.target.value === '' ? null : Number(e.target.value) })}
                data-as-from
              >
                <option value="">automatico</option>
                {Array.from({ length: 23 }, (_, h) => (
                  <option key={h} value={h}>
                    {h}:00
                  </option>
                ))}
              </select>{' '}
              alle{' '}
              <select
                className="sel"
                value={set.to == null ? '' : set.to}
                onChange={(e) => setSet({ to: e.target.value === '' ? null : Number(e.target.value) })}
                data-as-to
              >
                <option value="">automatico</option>
                {Array.from({ length: 23 }, (_, h) => h + 2).map((h) => (
                  <option key={h} value={h}>
                    {h}:00
                  </option>
                ))}
              </select>
              <span className="hint"> · automatico = dagli orari degli studi e dagli appuntamenti</span>
            </div>
            <div className="as-inline">
              Sabato e domenica:{' '}
              <select
                className="sel"
                value={set.weekend}
                onChange={(e) => setSet({ weekend: e.target.value })}
                data-as-weekend
              >
                <option value="auto">solo se ci sono orari o appuntamenti</option>
                <option value="show">sempre</option>
                <option value="hide">solo se ci sono appuntamenti</option>
              </select>
            </div>
          </div>
        )}

        {tab === 'msg' && (
          <div className="as-b" data-as-msg>
            <h4>Prenotazioni online dei pazienti</h4>
            <label className="fld">
              <span>
                Link della tua pagina di prenotazione <small>(Google Calendar, il tuo sito o un altro servizio)</small>
              </span>
              <input
                className="inp"
                value={raw.book != null ? raw.book : set.book}
                onChange={(e) => setSet({ book: e.target.value.trim() })}
                placeholder="https://calendar.app.google/…"
                data-as-book
              />
            </label>
            {raw.book && !set.book && <p className="hint warn-t">Scrivi un indirizzo che inizi con https://</p>}
            <p className="hint">
              Lo mandi con un clic ai pazienti «da fissare» (WhatsApp). Le prenotazioni arrivano nel tuo Google Calendar
              e l’agenda le collega alle cartelle.{' '}
              <button type="button" className="link" onClick={() => onGuide('booking')} data-as-bookguide>
                Come creare la pagina di prenotazione
              </button>
            </p>
            <h4>Testi per WhatsApp</h4>
            <p className="hint">
              {'{nome}'} nome del paziente · {'{tipo}'} tipo di visita · {'{quando}'} giorno e ora · {'{giorno}'} ·{' '}
              {'{ora}'} · {'{dove}'} studio e indirizzo · {'{meet}'} link della videochiamata · {'{link}'} link per
              prenotare · {'{professionista}'} il tuo nome. Niente dati sulla salute: WhatsApp non è un canale protetto.
            </p>
            {MSG_KINDS.map(([k, l]) => (
              <label key={k} className="fld as-msg">
                <span>
                  {l}{' '}
                  {raw.msg && raw.msg[k] ? (
                    <button
                      type="button"
                      className="link small"
                      onClick={() => setSet({ msg: { ...(raw.msg || {}), [k]: '' } })}
                    >
                      testo di serie
                    </button>
                  ) : null}
                </span>
                <textarea
                  className="inp"
                  rows={4}
                  value={(raw.msg && raw.msg[k]) || DEFAULT_MSG[k]}
                  onChange={(e) =>
                    setSet({
                      msg: { ...(raw.msg || {}), [k]: e.target.value === DEFAULT_MSG[k] ? '' : e.target.value },
                    })
                  }
                  data-as-msg={k}
                />
              </label>
            ))}
            <label className="as-inline">
              Prefisso del paese per i numeri senza prefisso: +
              <input
                className="inp num"
                value={raw.cc != null ? raw.cc : set.cc}
                onChange={(e) => setSet({ cc: e.target.value.replace(/\D/g, '') })}
                maxLength={4}
                data-as-cc
              />
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
}

// stato e collegamento con Google Calendar
function GoogleBox({ g, set, setSet, onGuide, flush }) {
  const claude = inClaude();
  const [cid, setCid] = useState(set.clientId || '');
  const okCid = /^[\w.-]+\.apps\.googleusercontent\.com$/.test(cid.trim());
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const st = g.status;
  return (
    <div className={cx('gbox', st === 'ready' && 'ok')} data-gbox={st}>
      {st === 'ready' ? (
        <>
          <p>
            <Ic n="check" s={15} /> <b>Google Calendar collegato</b>{' '}
            {g.mode === 'claude'
              ? '(con il tuo connettore Google Calendar di claude.ai)'
              : '(accesso con Google in questo browser)'}
            .
          </p>
          <p className="hint">
            {g.calendars.length} calendari visibili. Gli appuntamenti fissati qui vanno nel calendario dello studio; gli
            spostamenti fatti in Google arrivano qui.
          </p>
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => {
              flush();
              disconnect();
            }}
            data-as-disconnect
          >
            Scollega
          </button>
        </>
      ) : claude ? (
        <>
          <p>
            <b>Dentro Claude non servono chiavi:</b> il programma usa il connettore Google Calendar del tuo account
            claude.ai.
          </p>
          <ol className="as-steps">
            <li>In claude.ai apri Impostazioni → Connettori e collega Google Calendar (se non c’è già).</li>
            <li>Premi «Collega» qui sotto: la prima volta Claude ti chiede il permesso per questo programma.</li>
          </ol>
          {g.err && <p className="callout warn">{g.err}</p>}
          <button
            type="button"
            className="btn primary sm"
            onClick={() => {
              flush();
              connect({ interactive: true });
            }}
            data-as-connect
          >
            <Ic n="calendar" s={13} /> {st === 'checking' ? 'Collego…' : 'Collega Google Calendar'}
          </button>{' '}
          <button type="button" className="link small" onClick={() => onGuide('claude')}>
            Guida passo passo
          </button>
        </>
      ) : (
        <>
          <p>
            <b>Fuori da Claude</b> (il programma sul tuo sito) serve un «ID client» di Google, gratuito: si crea una
            volta nella Google Cloud Console.{' '}
            <button type="button" className="link" onClick={() => onGuide('google')} data-as-guide-google>
              Guida passo passo
            </button>
          </p>
          {PRESET_CLIENT_ID ? (
            <p className="hint">L’ID client è già impostato da chi ti ha dato il programma.</p>
          ) : (
            <label className="fld">
              <span>ID client di Google</span>
              <input
                className="inp"
                value={cid}
                onChange={(e) => {
                  setCid(e.target.value);
                  const v = e.target.value.trim();
                  if (/^[\w.-]+\.apps\.googleusercontent\.com$/.test(v) || !v) setSet({ clientId: v });
                }}
                placeholder="123456789012-abc…apps.googleusercontent.com"
                spellCheck={false}
                data-as-clientid
              />
            </label>
          )}
          {cid && !okCid && <p className="hint warn-t">L’ID client finisce con «.apps.googleusercontent.com».</p>}
          <p className="hint">
            Indirizzo da autorizzare nella Google Cloud Console («Origini JavaScript autorizzate»):{' '}
            <code data-as-origin>{origin}</code>
          </p>
          {g.err && <p className="callout warn">{g.err}</p>}
          {(okCid || PRESET_CLIENT_ID) &&
            (st === 'signin' ? (
              <button type="button" className="btn primary sm" onClick={() => signIn()} data-as-signin>
                <Ic n="calendar" s={13} /> Accedi con Google
              </button>
            ) : (
              <button
                type="button"
                className="btn primary sm"
                onClick={() => {
                  flush();
                  connect({ interactive: true });
                }}
                data-as-connect
              >
                Prepara l’accesso con Google
              </button>
            ))}
        </>
      )}
      {st !== 'ready' && (
        <p className="hint">
          Senza Google l’agenda funziona lo stesso, sul tuo dispositivo, e puoi esportarla in un file .ics.
        </p>
      )}
    </div>
  );
}
