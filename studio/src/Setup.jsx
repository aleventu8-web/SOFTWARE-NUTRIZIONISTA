// Primo avvio e «Il mio studio»: nome, qualifica, studio e contatti che compaiono in tutti i PDF (dieta e allenamento).
import React, { useState } from 'react';
import { Ic, Switch, Modal } from './ui.jsx';
import { clean } from './util.js';

export const Brand = ({ s = 30 }) => (
  <span className="logo" style={{ width: s, height: s }} aria-hidden="true">
    <svg width={s * 0.62} height={s * 0.62} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.3 2 8 0 5.5-4.8 10-10 10Z" />
      <path d="M2 21c0-3 1.9-5.5 6-7" />
    </svg>
  </span>
);

export function PdfPreview({ prac }) {
  const name = clean(prac.name);
  const sub = [clean(prac.title), clean(prac.contact)].filter(Boolean).join('  ·  ');
  const foot = [name, [clean(prac.title), clean(prac.studio)].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
  return (
    <div className="pdfprev" aria-label="Anteprima dell’intestazione dei PDF">
      <div className="pp-cap">Così appare nei tuoi PDF</div>
      <div className="pp-page">
        <div className="pp-name">{name ? name.toUpperCase() : 'IL TUO NOME'}</div>
        <div className="pp-sub">{sub || 'qualifica · contatti'}</div>
        {clean(prac.studio) && <div className="pp-studio">{clean(prac.studio)}</div>}
        <div className="pp-rule" />
        <div className="pp-doc">Piano alimentare · Rossi Mario</div>
        <div className="pp-lines"><i /><i /><i style={{ width: '70%' }} /></div>
        <div className="pp-foot">{foot || 'Il tuo nome · qualifica'}</div>
      </div>
    </div>
  );
}

export function ProfileForm({ value, onChange, autoFocus }) {
  const S = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="pform">
      <label className="fld">
        <span>Nome e cognome <b className="req">*</b></span>
        <input className="inp" autoFocus={autoFocus} value={value.name} onChange={S('name')} placeholder="es. Dott.ssa Anna Bianchi" autoComplete="name" data-f="name" />
      </label>
      <label className="fld">
        <span>Qualifica <small>(sotto il nome)</small></span>
        <input className="inp" value={value.title} onChange={S('title')} placeholder="es. Biologa Nutrizionista · Personal Trainer" data-f="title" />
      </label>
      <label className="fld">
        <span>Nome dello studio <small>(facoltativo)</small></span>
        <input className="inp" value={value.studio} onChange={S('studio')} placeholder="es. Studio Bianchi" data-f="studio" />
      </label>
      <label className="fld">
        <span>Contatti <small>(telefono, email o sito)</small></span>
        <input className="inp" value={value.contact} onChange={S('contact')} placeholder="es. 333 1234567 · www.studiobianchi.it" data-f="contact" />
      </label>
    </div>
  );
}

// schermata di benvenuto, mostrata una sola volta
export function Setup({ initial, cloudPossible, onDone, onSkip }) {
  const [prac, setPrac] = useState(initial);
  const [cloud, setCloud] = useState(true);
  const ok = clean(prac.name).length > 0;
  const go = () => ok && onDone(prac, cloud);
  return (
    <div className="setup-wrap">
      <form className="setup" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <div className="setup-main">
          <Brand s={44} />
          <h1>Benvenuto in Software Coach</h1>
          <p className="lead">Prima di iniziare scrivi il tuo nome e quello dello studio: compariranno sui PDF di diete e schede di allenamento, scritti una volta sola. Il programma non contiene nessun nome: se lo usa un’altra persona, vede i propri dati.</p>
          <ProfileForm value={prac} onChange={setPrac} autoFocus />
          {cloudPossible && (
            <div className="setup-cloud">
              <Switch on={cloud} onChange={setCloud} label="Salva la libreria nel programma" id="setup-cloud" />
              <label htmlFor="setup-cloud">
                <b>Tieni la mia libreria nel programma</b>
                <span>Protocolli, alimenti ed esercizi che aggiungi o modifichi restano nel programma, insieme all’intestazione dei PDF (nome e studio), e li ritrovi da qualsiasi dispositivo. I pazienti no: restano sul tuo dispositivo e nei file di copia.</span>
              </label>
            </div>
          )}
          <div className="setup-act">
            <button type="submit" className="btn primary big" disabled={!ok}>Inizia <Ic n="right" s={15} /></button>
            <button type="button" className="link" onClick={onSkip}>Salta per ora</button>
          </div>
        </div>
        <div className="setup-side"><PdfPreview prac={prac} /></div>
      </form>
    </div>
  );
}

// «Il mio studio» dal menu
export function PracDialog({ prac, onSave, onClose }) {
  const [v, setV] = useState(prac);
  return (
    <Modal
      title="Il mio studio"
      onClose={onClose}
      wide
      foot={<><button type="button" className="btn" onClick={onClose}>Annulla</button><button type="button" className="btn primary" onClick={() => { onSave(v); onClose(); }}>Salva</button></>}
    >
      <div className="pdlg">
        <div>
          <p className="para">Questi dati compaiono nell’intestazione e nel piè di pagina di tutti i PDF. Valgono sia per le diete sia per le schede e si aggiornano subito anche nei documenti ancora da scaricare.</p>
          <ProfileForm value={v} onChange={setV} autoFocus />
        </div>
        <PdfPreview prac={v} />
      </div>
    </Modal>
  );
}
