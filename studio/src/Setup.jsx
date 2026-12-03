// Primo avvio: nome, qualifica, studio e contatti che compaiono in tutti i PDF (dieta e allenamento); anteprima dell'intestazione.
// Dopo il primo avvio gli stessi dati (e gli studi in cui lavori) si cambiano nella pagina «Profilo».
import React, { useState } from 'react';
import { Ic, Switch } from './ui.jsx';
import { clean } from './util.js';
import { LOGO_VIEWBOX, LOGO_PATH, LOGO_GREEN, LOGO_SHADOW, LOGO_OFFSET } from '../../src/brand.js';

// Logo del programma (src/brand.js): freccia verde con ombra, senza riquadro intorno
export const Brand = ({ s = 30 }) => (
  <span className="logo" style={{ width: s, height: s }} aria-hidden="true">
    <svg width={s} height={s} viewBox={LOGO_VIEWBOX}>
      <path fill={LOGO_SHADOW} transform={`translate(${LOGO_OFFSET} ${LOGO_OFFSET})`} d={LOGO_PATH} />
      <path fill={LOGO_GREEN} d={LOGO_PATH} />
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
        {prac.pdfAlbo !== false && clean(prac.albo) && (
          <div className="pp-studio" data-pp-albo>
            {clean(prac.albo)}
          </div>
        )}
        <div className="pp-rule" />
        <div className="pp-doc">Piano alimentare · Rossi Mario</div>
        <div className="pp-lines">
          <i />
          <i />
          <i style={{ width: '70%' }} />
        </div>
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
        <span>
          Nome e cognome <b className="req">*</b>
        </span>
        <input
          className="inp"
          autoFocus={autoFocus}
          value={value.name}
          onChange={S('name')}
          placeholder="es. Dott.ssa Anna Bianchi"
          autoComplete="name"
          data-f="name"
        />
      </label>
      <label className="fld">
        <span>
          Qualifica <small>(sotto il nome)</small>
        </span>
        <input
          className="inp"
          value={value.title}
          onChange={S('title')}
          placeholder="es. Biologa Nutrizionista · Personal Trainer"
          data-f="title"
        />
      </label>
      <label className="fld">
        <span>
          Nome dello studio <small>(facoltativo)</small>
        </span>
        <input
          className="inp"
          value={value.studio}
          onChange={S('studio')}
          placeholder="es. Studio Bianchi"
          data-f="studio"
        />
      </label>
      <label className="fld">
        <span>
          Contatti <small>(telefono, email o sito)</small>
        </span>
        <input
          className="inp"
          value={value.contact}
          onChange={S('contact')}
          placeholder="es. 333 1234567 · www.studiobianchi.it"
          data-f="contact"
        />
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
      <form
        className="setup"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <div className="setup-main">
          <Brand s={44} />
          <h1>Benvenuto in Software Coach</h1>
          <p className="lead">
            Prima di iniziare scrivi il tuo nome e quello dello studio: compariranno sui PDF di diete e schede di
            allenamento, scritti una volta sola. Il programma non contiene nessun nome: se lo usa un’altra persona, vede
            i propri dati.
          </p>
          <ProfileForm value={prac} onChange={setPrac} autoFocus />
          {cloudPossible && (
            <div className="setup-cloud">
              <Switch on={cloud} onChange={setCloud} label="Salva la libreria nel programma" id="setup-cloud" />
              <label htmlFor="setup-cloud">
                <b>Tieni la mia libreria nel programma</b>
                <span>
                  Protocolli, alimenti ed esercizi che aggiungi o modifichi restano nel programma, insieme
                  all’intestazione dei PDF (nome e studio), e li ritrovi da qualsiasi dispositivo. I pazienti no:
                  restano sul tuo dispositivo e nei file di copia.
                </span>
              </label>
            </div>
          )}
          <div className="setup-act">
            <button type="submit" className="btn primary big" disabled={!ok}>
              Inizia <Ic n="right" s={15} />
            </button>
            <button type="button" className="link" onClick={onSkip}>
              Salta per ora
            </button>
          </div>
        </div>
        <div className="setup-side">
          <PdfPreview prac={prac} />
        </div>
      </form>
    </div>
  );
}
