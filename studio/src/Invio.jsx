// Finestra «Invia per email» della scheda PDF della cartella: manda al paziente i PDF esportati, protetti da password.
// Regole del Garante privacy per i documenti sanitari via email (linee guida sui referti on-line, richiamate nei provvedimenti recenti):
// consenso del paziente, indirizzo verificato, contenuto solo in allegato e file protetto da una password che il paziente riceve
// per un altro canale. Il programma non lascia inviare finché mancano consenso, verifica dell'indirizzo o la password,
// cifra i PDF (src/pdfcrypt.js) e tiene il registro degli invii nella cartella.
// Tre modi: Gmail (invio o bozza, dentro Claude con il connettore Gmail di chi usa il programma), bozza .eml per qualsiasi
// programma di posta, oppure solo i PDF protetti da allegare a mano. Logica senza interfaccia in studio/src/mail.js.
import React, { useEffect, useMemo, useState } from 'react';
import { Ic, Modal, cx, toast } from './ui.jsx';
import { fmtDay, todayStamp, clean, uid } from './util.js';
import { readMail, readPrac, writePrac } from './data.js';
import { saveFile, saveMessage } from './host.js';
import { protectPdf, newDocPassword } from '../../src/pdfcrypt.js';
import {
  fillTemplate,
  isEmail,
  healthWords,
  attachNames,
  buildEml,
  mailConnector,
  resetConnector,
  gmailSend,
  gmailError,
  errDetail,
  tplKind,
  draftsOf,
  toTemplate,
} from './mail.js';

const HOW = {
  gmail: 'Inviata con Gmail',
  'gmail-bozza': 'Bozza in Gmail',
  eml: 'Bozza per il programma di posta',
  pdf: 'PDF protetti salvati',
};
export const howLabel = (h) => HOW[h] || h;

const copy = async (txt, what) => {
  try {
    await navigator.clipboard.writeText(txt);
    toast(`${what} copiata`);
  } catch (e) {
    toast('Copia non riuscita: selezionala e copiala a mano', { tone: 'bad' });
  }
};

export function InvioEmail({ p, files, pre, onClose, onSave }) {
  const a = p.anam || {};
  const mail = readMail(p);
  const prac = readPrac() || {};
  const first = String(p.first || '').trim();
  const [to, setTo] = useState(a.email || '');
  const [checked, setChecked] = useState(!!a.mailCheck);
  const [consent, setConsent] = useState(!!a.mailOk);
  const [sel, setSel] = useState(() => new Set(pre && pre.length ? pre : files.slice(-1).map((f) => f.id)));
  const [pass, setPass] = useState(mail.pass || newDocPassword());
  // mittente: l'email scritta nel Profilo (se manca si chiede qui e si salva nel Profilo)
  const [from, setFrom] = useState(prac.mailFrom || '');
  const [copyMe, setCopyMe] = useState(prac.mailCopy !== false);
  const names0 = { nome: first, professionista: prac.name };
  const fill = (t) => fillTemplate(t, names0);
  // bozze: le tre di serie (diete, schede, altri documenti) e quelle salvate da te; si scelgono, si scrivono e si salvano qui
  const [drafts, setDrafts] = useState(() => draftsOf(prac));
  const draftOf = (id) => drafts.find((d) => d.id === id) || null;
  const kind0 = tplKind(
    files.filter((f) => (pre && pre.length ? pre : files.slice(-1).map((x) => x.id)).includes(f.id)),
  );
  const [kind, setKind] = useState(kind0); // bozza scelta (id) oppure 'new' = messaggio nuovo
  const [subj, setSubj] = useState(fill((draftOf(kind0) || {}).subj));
  const [body, setBody] = useState(fill((draftOf(kind0) || {}).body));
  const [edited, setEdited] = useState(false);
  const [naming, setNaming] = useState(null); // nome della bozza nuova mentre la scrivi
  const [detail, setDetail] = useState('');
  const [conn, setConn] = useState(undefined); // undefined: sto controllando; null: Gmail non disponibile
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  useEffect(() => {
    let on = true;
    mailConnector().then((c) => on && setConn(c));
    return () => {
      on = false;
    };
  }, []);

  const chosen = files.filter((f) => sel.has(f.id));
  // la bozza segue i PDF scelti (diete, schede o altro) finché non cambi tu il testo
  const applyTpl = (k, list = drafts) => {
    setKind(k);
    setNaming(null);
    if (k === 'new') {
      setSubj('');
      setBody(fill('Gentile {nome},\n\n\nUn saluto,\n{professionista}'));
    } else {
      const d = list.find((x) => x.id === k) || {};
      setSubj(fill(d.subj));
      setBody(fill(d.body));
    }
    setEdited(false);
  };
  // salvataggio delle bozze nel profilo (solo testo: il nome del paziente torna {nome})
  const savePracDrafts = (fn, msg) => {
    const pr = readPrac();
    if (!pr) return;
    writePrac(fn(pr));
    const list = draftsOf(readPrac());
    setDrafts(list);
    setEdited(false);
    if (msg) toast(msg);
    return list;
  };
  const asTpl = () => ({ subj: toTemplate(subj, names0), body: toTemplate(body, names0) });
  const cur = kind === 'new' ? null : draftOf(kind);
  const updateDraft = () => {
    if (!cur) return;
    savePracDrafts(
      (pr) =>
        cur.builtIn
          ? { ...pr, mailTpl: { ...(pr.mailTpl || {}), [cur.id]: asTpl() } }
          : { ...pr, mailDrafts: (pr.mailDrafts || []).map((d) => (d.id === cur.id ? { ...d, ...asTpl() } : d)) },
      `Bozza «${cur.name}» salvata`,
    );
  };
  const saveNewDraft = () => {
    const name = clean(naming);
    if (!name) return;
    const id = uid('dr');
    const list = savePracDrafts(
      (pr) => ({ ...pr, mailDrafts: [...(pr.mailDrafts || []), { id, name, ...asTpl() }] }),
      `Bozza «${name}» salvata: la trovi qui le prossime volte`,
    );
    setNaming(null);
    if (list && list.some((d) => d.id === id)) setKind(id);
  };
  const dropDraft = () => {
    if (!cur || cur.builtIn) return;
    const list = savePracDrafts(
      (pr) => ({ ...pr, mailDrafts: (pr.mailDrafts || []).filter((d) => d.id !== cur.id) }),
      `Bozza «${cur.name}» eliminata`,
    );
    if (list) applyTpl(tplKind(chosen), list);
  };
  const resetDraft = () => {
    if (!cur || !cur.builtIn) return;
    const list = savePracDrafts(
      (pr) => ({ ...pr, mailTpl: { ...(pr.mailTpl || {}), [cur.id]: { subj: '', body: '' } } }),
      'Tornata al testo di serie',
    );
    if (list) applyTpl(cur.id, list);
  };
  const autoKind = tplKind(chosen);
  useEffect(() => {
    if (!edited && kind !== 'new' && chosen.length && autoKind !== kind) applyTpl(autoKind);
  }, [autoKind]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => attachNames(chosen), [chosen.map((f) => f.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const warn = healthWords(subj + ' ' + body);
  const missing = [
    !isEmail(from) && 'la tua email (mittente)',
    !isEmail(to) && 'l’email del paziente',
    !checked && 'la verifica dell’indirizzo',
    !consent && 'il consenso del paziente',
    !chosen.length && 'almeno un PDF',
    String(pass).length < 6 && 'una password di almeno 6 caratteri',
  ].filter(Boolean);
  const ready = !missing.length && !busy;

  // salva subito consenso, verifica e password (anche se poi l'invio non parte): sono dati della cartella
  const persist = (logEntry) => {
    const today = todayStamp();
    const pr = readPrac();
    if (pr && (pr.mailFrom !== from.trim() || pr.mailCopy !== copyMe))
      writePrac({ ...pr, mailFrom: from.trim(), mailCopy: copyMe });
    const anamPatch = {
      email: to.trim(),
      mailOk: consent ? a.mailOk || today : '',
      mailCheck: checked ? (a.mailCheck && to.trim() === (a.email || '') ? a.mailCheck : today) : '',
    };
    onSave(anamPatch, { pass, log: logEntry ? [...mail.log, logEntry] : mail.log });
  };
  const protect = async () =>
    Promise.all(
      chosen.map(async (f, i) => ({
        name: names[i],
        id: f.id,
        bytes: await protectPdf(new Uint8Array(await f.blob.arrayBuffer()), pass),
      })),
    );
  const entry = (how, list) => ({
    at: Date.now(),
    to: to.trim(),
    how,
    files: list.map((x) => ({ id: x.id, name: x.name })),
  });

  const run = async (how) => {
    if (!ready) return;
    setErr('');
    setDetail('');
    setBusy(how);
    let list;
    try {
      list = await protect();
    } catch (e) {
      setBusy('');
      setErr('Non riesco a proteggere il PDF: ' + e.message + '. Esportalo di nuovo dal piano e riprova.');
      setDetail(errDetail(e));
      return;
    }
    try {
      if (how === 'gmail' || how === 'gmail-bozza') {
        const r = await gmailSend(conn, how === 'gmail' ? 'send' : 'draft', {
          to: to.trim(),
          bcc: copyMe ? from.trim() : '',
          subject: subj,
          text: body,
          files: list,
        });
        persist(entry(how, list));
        setDone({ how, url: r.url });
      } else if (how === 'eml') {
        const eml = buildEml({
          to: to.trim(),
          from: from.trim(),
          bcc: copyMe ? from.trim() : '',
          subject: subj,
          text: body,
          files: list,
        });
        await saveFile(`Email documenti ${todayStamp()}.eml`, eml);
        persist(entry(how, list));
        setDone({ how });
      } else {
        for (const f of list) await saveFile(f.name, f.bytes);
        persist(entry(how, list));
        setDone({ how });
      }
    } catch (e) {
      if (how.startsWith('gmail')) {
        if (e && (e.code === 'server_not_connected' || e.code === 'needs_reauth')) resetConnector();
        setErr(gmailError(e));
      } else setErr(saveMessage(e));
      setDetail(errDetail(e));
      persist(null);
    } finally {
      setBusy('');
    }
  };

  if (done) {
    return (
      <Modal
        title="Fatto"
        onClose={onClose}
        foot={
          <button type="button" className="btn primary" onClick={onClose} data-mail-close>
            Chiudi
          </button>
        }
      >
        <div className="mail-done" data-mail-done={done.how}>
          <p className="mail-ok">
            <Ic n="check" s={18} />{' '}
            {done.how === 'gmail' ? (
              <>
                Email inviata a <b>{to}</b>.
              </>
            ) : done.how === 'gmail-bozza' ? (
              <>
                Bozza pronta in Gmail per <b>{to}</b>: controllala e premi Invia.
              </>
            ) : done.how === 'eml' ? (
              <>
                Bozza salvata. Aprila: Outlook (classico) e Thunderbird la mostrano pronta da inviare con i PDF
                allegati. Con altri programmi, se si apre come messaggio ricevuto, usa «Inoltra» oppure allega a mano i
                PDF protetti.
              </>
            ) : (
              <>PDF protetti salvati: allegali all’email dal tuo programma di posta.</>
            )}
          </p>
          {done.url && (
            <p>
              <a className="link" href={done.url} target="_blank" rel="noopener noreferrer">
                Apri in Gmail
              </a>
            </p>
          )}
          <div className="mail-pass big">
            <span>
              Ora manda la password a {first || 'il paziente'} <b>per un altro canale</b> (SMS, WhatsApp o a voce), mai
              nella stessa email:
            </span>
            <code data-mail-pass>{pass}</code>
            <button type="button" className="btn" onClick={() => copy(pass, 'Password')}>
              <Ic n="copy" s={14} /> Copia password
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  const step = (ok) => <span className={cx('mail-st', ok && 'ok')}>{ok ? <Ic n="check" s={13} /> : null}</span>;
  return (
    <Modal
      title="Invia per email"
      wide
      onClose={onClose}
      foot={
        <div className="mail-f">
          {missing.length > 0 && (
            <p className="mail-miss" data-mail-miss>
              Manca {missing.join(', ')}.
            </p>
          )}
          <div className="mail-btns">
            <button
              type="button"
              className="btn ghost"
              disabled={!ready}
              onClick={() => run('pdf')}
              data-mail-how="pdf"
            >
              <Ic n="download" s={14} /> Solo PDF protetti
            </button>
            <button type="button" className="btn" disabled={!ready} onClick={() => run('eml')} data-mail-how="eml">
              <Ic n="edit" s={14} /> Bozza per il programma di posta
            </button>
            {conn && (
              <button
                type="button"
                className="btn"
                disabled={!ready}
                onClick={() => run('gmail-bozza')}
                data-mail-how="gmail-bozza"
              >
                <Ic n="edit" s={14} /> Bozza in Gmail
              </button>
            )}
            {conn && (
              <button
                type="button"
                className="btn primary"
                disabled={!ready}
                onClick={() => run('gmail')}
                data-mail-how="gmail"
              >
                <Ic n="external" s={14} /> {busy === 'gmail' ? 'Invio…' : 'Invia con Gmail'}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="mail" data-mail>
        {err && (
          <div className="callout bad" role="alert" data-mail-err>
            <Ic n="alert" s={14} />
            <span>
              {err}
              {detail ? (
                <small className="mail-det" data-mail-det>
                  Dettaglio tecnico: {detail}
                </small>
              ) : null}
            </span>
          </div>
        )}
        {busy && (
          <p className="hint" aria-live="polite">
            Proteggo i PDF con la password…
          </p>
        )}

        <section className="mail-sec">
          <h3>{step(isEmail(from))} Da</h3>
          <label className="fld">
            <span>
              La tua email <small>(mittente: si salva nel Profilo e la usi sempre)</small>
            </span>
            <input
              className="inp"
              type="email"
              inputMode="email"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              placeholder="es. tuonome@gmail.com"
              autoComplete="email"
              data-mail-from
            />
          </label>
          <label className="chk">
            <input type="checkbox" checked={copyMe} onChange={(e) => setCopyMe(e.target.checked)} data-mail-copy />
            <span>
              Mandami una copia nascosta (Ccn) di ogni invio <small>(resta come ricevuta nella tua casella)</small>
            </span>
          </label>
          {conn && (
            <p className="hint">
              Con Gmail l’email parte dall’account Gmail collegato a Claude: deve essere questo indirizzo.
            </p>
          )}
        </section>

        <section className="mail-sec">
          <h3>{step(isEmail(to) && checked)} A chi</h3>
          <label className="fld">
            <span>
              Email del paziente <small>(destinatario)</small>
            </span>
            <input
              className="inp"
              type="email"
              inputMode="email"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                if (e.target.value.trim() !== (a.email || '')) setChecked(false);
              }}
              placeholder="es. nome@email.it"
              autoComplete="off"
              data-mail-to
            />
          </label>
          <label className="chk">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-mail-check />
            <span>
              Ho verificato con il paziente che l’indirizzo è giusto{' '}
              {a.mailCheck && to.trim() === (a.email || '') ? (
                <small>(il {fmtDay(a.mailCheck)})</small>
              ) : (
                <small>(es. te l’ha scritto lui o ha risposto a una tua email)</small>
              )}
            </span>
          </label>
        </section>

        <section className="mail-sec">
          <h3>{step(consent)} Consenso</h3>
          <label className="chk">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-mail-consent />
            <span>
              Il paziente ha dato il consenso, per iscritto, a ricevere i documenti via email{' '}
              {a.mailOk ? (
                <small>(registrato il {fmtDay(a.mailOk)})</small>
              ) : (
                <small>(la data si salva nell’anamnesi, sezione Consensi)</small>
              )}
            </span>
          </label>
        </section>

        <section className="mail-sec">
          <h3>{step(chosen.length > 0)} PDF da mandare</h3>
          <ul className="mail-files">
            {files
              .slice()
              .reverse()
              .map((f) => {
                const i = chosen.findIndex((x) => x.id === f.id);
                return (
                  <li key={f.id}>
                    <label className="chk">
                      <input
                        type="checkbox"
                        checked={sel.has(f.id)}
                        onChange={(e) => {
                          const s = new Set(sel);
                          e.target.checked ? s.add(f.id) : s.delete(f.id);
                          setSel(s);
                        }}
                        data-mail-file={f.id}
                      />
                      <span>
                        {f.name}{' '}
                        <small>
                          {fmtDay(f.d)}
                          {i >= 0 ? ` · arriva come «${names[i]}»` : ''}
                        </small>
                      </span>
                    </label>
                  </li>
                );
              })}
          </ul>
        </section>

        <section className="mail-sec">
          <h3>{step(String(pass).length >= 6)} Password dei PDF</h3>
          <div className="mail-pass">
            <code data-mail-pass>{pass}</code>
            <button type="button" className="btn" onClick={() => copy(pass, 'Password')}>
              <Ic n="copy" s={14} /> Copia
            </button>
            <button type="button" className="btn ghost" onClick={() => setPass(newDocPassword())} data-mail-newpass>
              <Ic n="reset" s={14} /> Nuova
            </button>
          </div>
          <p className="hint">
            È sempre la stessa per questo paziente, così la riceve una volta sola. Dagliela{' '}
            <b>a voce, per SMS o WhatsApp</b>: mai nella stessa email.{' '}
            {mail.pass && pass !== mail.pass ? (
              <b>Hai creato una password nuova: il paziente dovrà riceverla di nuovo.</b>
            ) : null}
          </p>
        </section>

        <section className="mail-sec">
          <h3>{step(!warn.length)} Messaggio</h3>
          <p className="hint">
            Scegli una bozza oppure scrivi un messaggio nuovo: puoi salvarlo come bozza per le prossime volte.
          </p>
          <div className="mail-drafts" role="group" aria-label="Bozze dell’email" data-mail-drafts>
            {drafts.map((d) => (
              <button
                type="button"
                key={d.id}
                className={cx('chipb', kind === d.id && 'on')}
                onClick={() => applyTpl(d.id)}
                data-mail-tpl={d.id}
                title={
                  d.builtIn ? (d.changed ? 'Bozza di serie con il tuo testo' : 'Bozza di serie') : 'Bozza salvata da te'
                }
              >
                {!d.builtIn && <Ic n="edit" s={12} />} {d.name}
              </button>
            ))}
            <button
              type="button"
              className={cx('chipb', 'mail-new', kind === 'new' && 'on')}
              onClick={() => applyTpl('new')}
              data-mail-tpl="new"
            >
              <Ic n="plus" s={12} /> Scrivi un messaggio nuovo
            </button>
          </div>
          <label className="fld">
            <span>Oggetto</span>
            <input
              className="inp"
              value={subj}
              onChange={(e) => {
                setSubj(e.target.value);
                setEdited(true);
              }}
              maxLength={160}
              data-mail-subj
            />
          </label>
          <label className="fld">
            <span>Testo</span>
            <textarea
              className="inp"
              rows={7}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setEdited(true);
              }}
              maxLength={2000}
              data-mail-body
            />
          </label>
          {warn.length > 0 ? (
            <div className="callout warn" data-mail-warn>
              <Ic n="alert" s={14} />
              <span>
                Nell’oggetto o nel testo ci sono parole che riguardano la salute ({warn.join(', ')}): l’email non è
                protetta, solo gli allegati lo sono. Meglio toglierle.
              </span>
            </div>
          ) : (
            <p className="hint">
              Oggetto e testo non sono protetti: niente dati sulla salute, quelli stanno solo nei PDF.
            </p>
          )}
          <div className="mail-draft-act" data-mail-draft-act>
            {edited && cur && (
              <button type="button" className="btn sm" onClick={updateDraft} data-mail-draft-update>
                <Ic n="check" s={13} /> Salva nella bozza «{cur.name}»
              </button>
            )}
            {(edited || kind === 'new') && naming === null && (
              <button type="button" className="btn sm" onClick={() => setNaming('')} data-mail-draft-new>
                <Ic n="plus" s={13} /> Salva come nuova bozza…
              </button>
            )}
            {naming !== null && (
              <span className="mail-draft-name">
                <input
                  className="inp"
                  value={naming}
                  onChange={(e) => setNaming(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      saveNewDraft();
                    }
                  }}
                  placeholder="Nome della bozza (es. Controllo del mese)"
                  maxLength={60}
                  autoFocus
                  data-mail-draft-name
                />
                <button
                  type="button"
                  className="btn sm primary"
                  disabled={!clean(naming)}
                  onClick={saveNewDraft}
                  data-mail-draft-save
                >
                  Salva
                </button>
                <button type="button" className="btn sm ghost" onClick={() => setNaming(null)}>
                  Annulla
                </button>
              </span>
            )}
            {cur && !cur.builtIn && !edited && naming === null && (
              <button type="button" className="link small mail-draft-del" onClick={dropDraft} data-mail-draft-del>
                Elimina la bozza «{cur.name}»
              </button>
            )}
            {cur && cur.builtIn && cur.changed && !edited && naming === null && (
              <button type="button" className="link small" onClick={resetDraft} data-mail-draft-reset>
                Torna al testo di serie
              </button>
            )}
          </div>
        </section>

        <details className="mail-why">
          <summary>Come funziona e perché (privacy)</summary>
          <ul>
            <li>
              I PDF partono <b>protetti con password</b> (cifratura AES-256): senza password non si aprono. Il contenuto
              sanitario sta solo negli allegati, non nel testo.
            </li>
            <li>
              Il programma chiede <b>consenso</b> e <b>indirizzo verificato</b> prima di ogni invio e tiene il{' '}
              <b>registro</b> degli invii nella cartella.
            </li>
            <li>
              <b>Gmail</b> compare solo dentro Claude, con il Gmail di chi usa il programma (Impostazioni → Connettori).
              Gmail e Claude vedono l’indirizzo, il testo e il PDF già cifrato. Se usi un Gmail personale e non Google
              Workspace, verifica con il tuo consulente privacy.
            </li>
            <li>
              <b>Bozza per il programma di posta</b>: un file .eml con i PDF protetti già allegati, per Outlook,
              Thunderbird o il programma che usi. Non passa da nessun servizio esterno.
            </li>
            <li>
              Sei tu il titolare del trattamento: informativa, consenso scritto e scelta del servizio di posta restano a
              te. Promemoria, non un parere legale.
            </li>
          </ul>
        </details>

        {conn === undefined && <p className="hint">Controllo se Gmail è collegato…</p>}
        {conn === null && (
          <p className="hint" data-mail-nogmail>
            Invio diretto con Gmail: disponibile quando il programma è aperto in claude.ai con il connettore Gmail. Qui
            puoi preparare la bozza per il tuo programma di posta.
          </p>
        )}
      </div>
    </Modal>
  );
}

// registro degli invii della cartella (più recenti prima)
export function MailLog({ log }) {
  if (!log.length) return null;
  return (
    <details className="mail-log" data-mail-log>
      <summary>
        <Ic n="clock" s={14} /> Registro degli invii <small>{log.length}</small>
      </summary>
      <ul>
        {log
          .slice()
          .reverse()
          .map((x, i) => (
            <li key={i}>
              <b>{fmtDay(x.at)}</b> · {howLabel(x.how)} · {x.to} · {(x.files || []).map((f) => f.name).join(', ')}
            </li>
          ))}
      </ul>
    </details>
  );
}
