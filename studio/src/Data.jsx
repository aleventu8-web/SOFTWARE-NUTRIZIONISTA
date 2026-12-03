// Dati e copie di sicurezza: cosa sta nel programma (libreria), cosa resta sul dispositivo (pazienti), salvataggio e ripristino da file.
import React, { useState } from 'react';
import { Ic, Modal, Switch, cx } from './ui.jsx';
import { KIND_LABEL, LIB_KEYS, DATA_KEYS } from './data.js';
import { fmtDay, fmtTime, agoText, plural } from './util.js';

const cloudLine = (c, on) => {
  if (!on)
    return { tone: 'mut', t: 'Salvataggio nel programma disattivato: la libreria resta solo in questo browser.' };
  switch (c.status) {
    case 'ok':
      return {
        tone: 'ok',
        t: c.at
          ? `Salvata nel programma · ${fmtDay(c.at)} ${fmtTime(c.at)}`
          : 'Salvataggio nel programma attivo: parte alla prima modifica.',
      };
    case 'saving':
    case 'connecting':
      return { tone: 'mut', t: 'Salvataggio in corso…' };
    case 'conflict':
      return {
        tone: 'warn',
        t: 'La libreria di questo dispositivo e quella nel programma sono diverse: scegli quale tenere.',
      };
    case 'error':
      return {
        tone: 'bad',
        t:
          (c.message || 'Salvataggio nel programma non riuscito.') +
          ' La libreria resta in questo browser: fai una copia in un file.',
      };
    case 'unavailable':
      return {
        tone: 'warn',
        t:
          (c.message || 'Il salvataggio nel programma non è disponibile in questa vista.') +
          ' La libreria resta in questo browser: fai una copia in un file.',
      };
    default:
      return { tone: 'mut', t: 'Controllo del salvataggio nel programma…' };
  }
};

export function DataDialog({
  cloud,
  cloudOn,
  onCloud,
  onRetry,
  info,
  dirtyData,
  dirtyLib,
  usage,
  undo,
  onUndo,
  onSave,
  onOpenFile,
  onClose,
}) {
  const cl = cloudLine(cloud, cloudOn);
  const dataAt = info.data && info.data.at;
  const libAt = info.lib && info.lib.at;
  return (
    <Modal title="Dati e copie di sicurezza" onClose={onClose} wide>
      <div className="data-grid">
        <section className="dcard" data-card="lib">
          <h3>
            <Ic n="cloud" s={17} /> Libreria
          </h3>
          <p className="d-what">
            Protocolli, alimenti ed esercizi che aggiungi o modifichi, più l’intestazione dei PDF (nome, qualifica,
            studio). Nessun dato dei pazienti.
          </p>
          <p className={cx('d-status', cl.tone)}>{cl.t}</p>
          <div className="d-row">
            <Switch on={cloudOn} onChange={onCloud} label="Salva la libreria nel programma" id="sw-cloud" />
            <label htmlFor="sw-cloud">Salva nel programma (consigliato)</label>
            {cloudOn && (cloud.status === 'error' || cloud.status === 'unavailable') && (
              <button type="button" className="link small" onClick={onRetry}>
                Riprova
              </button>
            )}
          </div>
          <p className={cx('d-sub', dirtyLib ? 'warn' : '')}>
            {libAt
              ? dirtyLib
                ? `Ci sono modifiche dopo l’ultima copia su file (${fmtDay(libAt)}).`
                : `Ultima copia su file: ${fmtDay(libAt)}.`
              : 'Nessuna copia su file ancora.'}
          </p>
          <div className="d-btns">
            <button type="button" className="btn" onClick={() => onSave('library')} data-save="library">
              <Ic n="download" s={14} /> Salva copia (file)
            </button>
          </div>
        </section>

        <section className="dcard" data-card="data">
          <h3>
            <Ic n="shield" s={17} /> Pazienti e dati personali
          </h3>
          <p className="d-what">
            Cartelle, anamnesi, controlli (misure, esami, test), piani, schede e note dei pazienti, più le tue note
            precompilate e alternative pronte. Restano <b>su questo dispositivo</b>: non vengono mai salvati nel
            programma.
          </p>
          <p className={cx('d-status', dirtyData ? 'warn' : dataAt ? 'ok' : 'mut')}>
            {dataAt
              ? dirtyData
                ? `Modifiche non ancora salvate in un file · ultima copia ${agoText(dataAt)}`
                : `Tutto salvato in un file · ${fmtDay(dataAt)}`
              : 'Nessuna copia su file ancora: salvane una.'}
          </p>
          <p className="d-sub">
            Fai una copia almeno a fine giornata e prima di cambiare browser o computer: è l’unico modo per non perdere
            i pazienti se i dati del browser vengono cancellati. La copia è <b>protetta da password</b> (cifrata).
            Spostala dalla cartella Download in una cartella tua sul computer, con il disco cifrato (FileVault su Mac,
            BitLocker su Windows).
          </p>
          <div className="d-btns">
            <button type="button" className="btn primary" onClick={() => onSave('data')} data-save="data">
              <Ic n="download" s={14} /> Salva copia (file)
            </button>
          </div>
        </section>
      </div>

      <div className="data-more">
        <button type="button" className="btn" onClick={() => onSave('full')} data-save="full">
          <Ic n="download" s={14} /> Copia completa (libreria + pazienti)
        </button>
        <button type="button" className="btn" onClick={onOpenFile} data-open>
          <Ic n="upload" s={14} /> Apri un file di copia…
        </button>
        {undo && (
          <button type="button" className="btn" onClick={onUndo} data-undo>
            <Ic n="reset" s={14} /> Annulla l’ultimo ripristino ({fmtTime(undo.at)})
          </button>
        )}
      </div>
      <p className="hint usage">
        Dati salvati in questo browser: {fmtMB(usage.bytes)}
        {usage.mode === 'idb'
          ? usage.pct >= 1
            ? ` (circa ${usage.pct}% dello spazio disponibile)`
            : ' (meno dell’1% dello spazio disponibile)'
          : ` (circa ${usage.pct}% dello spazio disponibile)`}
        {usage.pct >= 70 ? ' — sta per finire: salva una copia e togli i pazienti che non segui più.' : '.'}
      </p>
    </Modal>
  );
}

// byte in MB leggibili: «0,4 MB», «12 MB»
const fmtMB = (b) => {
  const mb = (b || 0) / 1048576;
  return (mb < 10 ? mb.toFixed(1) : String(Math.round(mb))).replace('.', ',') + ' MB';
};

// conferma di ripristino/apertura di un file
export function RestoreDialog({ parsed, name, current, onApply, onClose }) {
  const [scope, setScope] = useState(
    parsed.type === 'backup'
      ? parsed.kind === 'library'
        ? 'library'
        : parsed.kind === 'data'
          ? 'data'
          : 'both'
      : 'data',
  );
  const [mode, setMode] = useState('merge');
  const t = parsed.type;
  const when = parsed.type === 'backup' && parsed.savedAt ? ` salvata il ${fmtDay(parsed.savedAt)}` : '';
  let body = null;
  let canApply = true;
  if (t === 'backup') {
    const d = parsed.data;
    const nLib = LIB_KEYS.filter((k) => k in d).length;
    const nData = DATA_KEYS.filter((k) => k in d).length;
    let nPat = 0;
    try {
      nPat = JSON.parse(d['studio.patients.v1'] || '[]').length;
    } catch (e) {
      nPat = 0;
    }
    const hasLib = nLib > 0,
      hasData = nData > 0;
    body = (
      <>
        <p className="para">
          Il file «{name}» è una <b>{KIND_LABEL[parsed.kind] || 'copia di sicurezza'}</b>
          {when}
          {hasData && nPat ? <>, con {plural(nPat, 'paziente', 'pazienti')}</> : ''}.
        </p>
        {hasLib && hasData && (
          <div className="radios" role="radiogroup" aria-label="Cosa ripristinare">
            {[
              ['both', 'Libreria e pazienti'],
              ['data', 'Solo pazienti e dati personali'],
              ['library', 'Solo libreria'],
            ].map(([v, l]) => (
              <label key={v} className="radio">
                <input type="radio" name="scope" checked={scope === v} onChange={() => setScope(v)} /> {l}
              </label>
            ))}
          </div>
        )}
        {scope !== 'library' && hasData && (
          <div className="radios" role="radiogroup" aria-label="Come ripristinare i pazienti">
            <label className="radio">
              <input type="radio" name="mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />{' '}
              <span>
                <b>Unisci</b> a quello che c’è già (consigliato): non si perde niente
              </span>
            </label>
            <label className="radio">
              <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />{' '}
              <span>
                <b>Sostituisci</b> i pazienti attuali con quelli del file
              </span>
            </label>
          </div>
        )}
        {scope !== 'data' && hasLib && (
          <p className="callout warn">
            <Ic n="alert" s={14} />
            <span>
              La libreria (protocolli, alimenti, esercizi) di questo dispositivo sarà <b>sostituita</b> da quella del
              file.
            </span>
          </p>
        )}
        {mode === 'replace' && scope !== 'library' && hasData && (
          <p className="callout warn">
            <Ic n="alert" s={14} />
            <span>I pazienti attuali saranno sostituiti. Subito dopo potrai annullare.</span>
          </p>
        )}
        {!hasLib && !hasData && <p className="callout warn">Il file non contiene dati utilizzabili.</p>}
      </>
    );
    canApply = hasLib || hasData;
  } else if (t === 'patient') {
    const f = parsed.file;
    const nMeas = (f.patient.meas && f.patient.meas.rows && f.patient.meas.rows.length) || 0;
    body = (
      <p className="para">
        Cartella di <b>{[f.patient.surname, f.patient.first].filter(Boolean).join(' ')}</b>:{' '}
        {plural((f.diet && f.diet.plans && f.diet.plans.length) || 0, 'piano alimentare', 'piani alimentari')} e{' '}
        {plural((f.train || []).length, 'scheda', 'schede')}
        {f.patient.anam ? ', più l’anamnesi' : ''}
        {nMeas ? `${f.patient.anam ? ' e' : ', più'} ${plural(nMeas, 'controllo', 'controlli')} di andamento` : ''}.
        Verrà aggiunta ai pazienti: quello che c’è già non viene toccato
        {f.patient.anam ? ', tranne l’anamnesi se quella del file è più recente' : ''}
        {nMeas ? '; i controlli si sommano a quelli già registrati' : ''}.
      </p>
    );
  } else if (t === 'diet-folders') {
    body = (
      <p className="para">
        Il file «{name}» contiene {plural(parsed.patients.length, 'cartella', 'cartelle')} di piani alimentari del
        vecchio programma. Verranno aggiunte ai pazienti: quello che c’è già non viene toccato.
      </p>
    );
  } else if (t === 'train-folders') {
    body = (
      <p className="para">
        Il file «{name}» contiene {plural(parsed.plans.length, 'programma', 'programmi')} di allenamento del vecchio
        programma. Verranno aggiunti ai pazienti: quello che c’è già non viene toccato.
      </p>
    );
  } else if (t === 'single-plan') {
    body = (
      <p className="para">
        Questo file è un <b>singolo programma di allenamento</b>. Per importarlo apri la cartella del paziente, premi
        «Nuovo programma» e usa «Importa programma (.json)».
      </p>
    );
    canApply = false;
  } else {
    body = (
      <p className="para">
        Questo file non è riconosciuto. Servono una copia di sicurezza o una cartella salvate da questo programma (file
        .json).
      </p>
    );
    canApply = false;
  }
  return (
    <Modal
      title="Apri un file"
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {canApply ? 'Annulla' : 'Chiudi'}
          </button>
          {canApply && (
            <button type="button" className="btn primary" onClick={() => onApply({ scope, mode })} data-apply>
              {t === 'backup' ? 'Ripristina' : 'Aggiungi'}
            </button>
          )}
        </>
      }
    >
      {body}
    </Modal>
  );
}

// conflitto fra libreria locale e libreria nel programma
export function ConflictDialog({ at, onChoose }) {
  return (
    <Modal
      title="Due librerie diverse"
      wide
      foot={
        <>
          <button type="button" className="btn" onClick={() => onChoose('local')} data-conflict="local">
            Tieni quella di questo dispositivo
          </button>
          <button type="button" className="btn primary" onClick={() => onChoose('cloud')} data-conflict="cloud">
            Usa quella nel programma
          </button>
        </>
      }
    >
      <p className="para">
        La libreria di questo dispositivo (protocolli, alimenti, esercizi) è diversa da quella salvata nel programma
        {at ? (
          <>
            {' '}
            il {fmtDay(at)} alle {fmtTime(at)}
          </>
        ) : (
          ''
        )}
        . Probabilmente l’hai modificata da un altro dispositivo.
      </p>
      <p className="para">
        Scegli quale tenere: l’altra verrà sostituita. Se hai dubbi, prima salva una copia di questa in un file dal menu
        «Dati e copie».
      </p>
    </Modal>
  );
}

// password per le copie con i dati dei pazienti: si chiede una volta per sessione e non si salva da nessuna parte
export function PasswordSaveDialog({ onSave, onClose }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [show, setShow] = useState(false);
  const short = p1.length > 0 && p1.length < 8;
  const diff = p2.length > 0 && p1 !== p2;
  const ok = p1.length >= 8 && p1 === p2;
  return (
    <Modal
      title="Proteggi la copia con una password"
      onClose={onClose}
      foot={
        <>
          <button type="button" className="link small pw-plain" onClick={() => onSave(null)} data-pw-plain>
            Salva senza password (sconsigliato)
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button type="button" className="btn primary" disabled={!ok} onClick={() => onSave(p1)} data-pw-save>
            <Ic n="shield" s={14} /> Salva protetta
          </button>
        </>
      }
    >
      <p className="para">
        Il file contiene dati sanitari dei pazienti. Con la password il file è cifrato (AES-256): chi lo trova sul
        computer, in una chiavetta o in un servizio cloud non può leggerlo.
      </p>
      <div className="pw-grid">
        <label className="fld">
          <span>Password (almeno 8 caratteri)</span>
          <input
            className="inp"
            type={show ? 'text' : 'password'}
            autoFocus
            autoComplete="new-password"
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            data-pw1
          />
        </label>
        <label className="fld">
          <span>Ripeti la password</span>
          <input
            className="inp"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && ok) onSave(p1);
            }}
            data-pw2
          />
        </label>
      </div>
      <label className="chk small">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostra la password
      </label>
      {(short || diff) && (
        <p className="callout warn">
          <Ic n="alert" s={14} />
          <span>{short ? 'La password è troppo corta.' : 'Le due password non coincidono.'}</span>
        </p>
      )}
      <p className="callout warn">
        <Ic n="alert" s={14} />
        <span>
          <b>Scrivila in un posto sicuro</b> (per esempio un gestore di password). Se la dimentichi il file non si apre
          più: nessuno può recuperarla. Il programma la ricorda solo finché non chiudi la pagina.
        </span>
      </p>
    </Modal>
  );
}

// apertura di una copia protetta: chiede la password
export function PasswordOpenDialog({ name, error, busy, onOpen, onClose }) {
  const [p, setP] = useState('');
  return (
    <Modal
      title="Copia protetta da password"
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button type="button" className="btn primary" disabled={!p || busy} onClick={() => onOpen(p)} data-pw-open>
            {busy ? 'Apro…' : 'Apri'}
          </button>
        </>
      }
    >
      <p className="para">Il file «{name}» è protetto. Scrivi la password usata quando l’hai salvato.</p>
      <label className="fld">
        <span>Password</span>
        <input
          className="inp"
          type="password"
          autoFocus
          value={p}
          onChange={(e) => setP(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && p) onOpen(p);
          }}
          data-pw-in
        />
      </label>
      {error && (
        <p className="callout warn" data-pw-err>
          <Ic n="alert" s={14} />
          <span>{error}</span>
        </p>
      )}
    </Modal>
  );
}
