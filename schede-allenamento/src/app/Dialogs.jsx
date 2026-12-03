// Finestre di dialogo dell'app: nome del nuovo protocollo, conferma di un'azione, testo da copiare a mano.
import React from 'react';
import { Icon, Modal } from '../ui.jsx';
import { copyText } from '../store.js';

// «Salva come protocollo»: chiede il nome con cui la scheda attuale diventa un protocollo riusabile
export function SaveProtocolDialog({ name, setName, onClose, onSubmit }) {
  return (
    <Modal
      title="Salva come protocollo"
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button type="button" className="btn primary" disabled={!name.trim()} onClick={onSubmit}>
            Salva
          </button>
        </>
      }
    >
      <p className="hint">
        La scheda attuale (sedute, esercizi, serie, tipi di esercizio, parametri e testi) diventa un nuovo protocollo da
        riusare per altri pazienti. Il nome del paziente e i carichi registrati non vengono copiati; controlla solo che
        le note scritte a mano non contengano dati personali.
      </p>
      <label className="fld">
        <span>Nome del protocollo</span>
        <input
          className="inp"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSubmit();
          }}
        />
      </label>
    </Modal>
  );
}

// conferma di un'azione che non si annulla: dlg = { title, body, yes, onYes }
export function ConfirmDialog({ dlg, onClose }) {
  return (
    <Modal
      title={dlg.title}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              const f = dlg.onYes;
              onClose();
              f();
            }}
          >
            {dlg.yes || 'Conferma'}
          </button>
        </>
      }
    >
      <p>{dlg.body}</p>
    </Modal>
  );
}

// quando salvare o copiare un file non è possibile: mostra il testo da copiare a mano; dlg = { title, hint, text }
export function CopyTextDialog({ dlg, onClose, flash }) {
  return (
    <Modal
      title={dlg.title}
      onClose={onClose}
      wide
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Chiudi
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={async () => {
              flash(
                (await copyText(dlg.text))
                  ? 'Copiato negli appunti'
                  : 'Copia non disponibile: seleziona il testo e usa Ctrl+C',
              );
            }}
          >
            <Icon n="copy" s={14} /> Copia
          </button>
        </>
      }
    >
      <p className="hint">{dlg.hint}</p>
      <textarea
        className="inp mono"
        readOnly
        rows={14}
        value={dlg.text}
        onFocus={(e) => e.target.select()}
        aria-label="Contenuto da copiare"
      />
    </Modal>
  );
}
