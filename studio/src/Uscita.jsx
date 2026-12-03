// Uscita da un piano «in sospeso» (dieta o programma di allenamento non ancora salvato): prima di cambiare schermata il
// programma chiede cosa fare. Salva = come il pulsante «Salva»; Lascia in lavorazione = resta in sospeso nella cartella
// (e si vede nell'elenco dei pazienti); Esci senza salvare = torna com'era quando l'hai aperto, o si toglie se è nuovo.
// La logica sta in App.jsx (`leaveGuard`) e in data.js (`planRecord`, `restorePlanFrom`).
import React from 'react';
import { Ic, Modal } from './ui.jsx';

export function UscitaDialog({ st, onChoose }) {
  const what = st.app === 'diet' ? 'Il piano alimentare' : 'Il programma di allenamento';
  const discard = st.isNew
    ? 'È un piano nuovo: si cancella.'
    : st.wasDraft
      ? 'Si perdono le modifiche fatte adesso; resta in lavorazione com’era prima.'
      : 'Torna all’ultima versione salvata.';
  return (
    <Modal title="Uscire dal piano?" onClose={() => onChoose('stay')}>
      <div className="leave" data-leave={st.app}>
        <p>
          {what} <b>«{st.label}»</b>
          {st.who ? (
            <>
              {' '}
              di <b>{st.who}</b>
            </>
          ) : null}{' '}
          non è salvato.
        </p>
        <div className="leave-opts">
          <button type="button" className="leave-o primary" onClick={() => onChoose('save')} data-leave-do="save">
            <Ic n="check" s={18} />
            <span>
              <b>Salva</b>
              <small>Come premere «Salva»: è la versione definitiva.</small>
            </span>
          </button>
          <button type="button" className="leave-o" onClick={() => onChoose('keep')} data-leave-do="keep">
            <Ic n="clock" s={18} />
            <span>
              <b>Lascia in lavorazione</b>
              <small>Resta nella cartella «in sospeso» e lo vedi anche nell’elenco dei pazienti.</small>
            </span>
          </button>
          {st.canDiscard && (
            <button
              type="button"
              className="leave-o danger"
              onClick={() => onChoose('discard')}
              data-leave-do="discard"
            >
              <Ic n="x" s={18} />
              <span>
                <b>Esci senza salvare</b>
                <small>{discard}</small>
              </span>
            </button>
          )}
        </div>
        <button type="button" className="btn ghost leave-stay" onClick={() => onChoose('stay')} data-leave-do="stay">
          <Ic n="left" s={14} /> Resta nel piano
        </button>
      </div>
    </Modal>
  );
}
