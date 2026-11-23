// Banner dell'anamnesi sopra il piano: dice se il piano segue le intolleranze, le allergie e le scelte alimentari del paziente.
// I vincoli arrivano dalla cartella del paziente (programma unico); fuori dal programma unico non si mostra nulla.
import { React, useContext } from '../react-shim.js';
import { Ctx, Ic } from './common.jsx';
import { describeDiet, labelOf } from '../constraints.js';
import { host } from '../embed.js';

export function ConsBanner() {
  const { doc, calc, cons, drift, applyCons } = useContext(Ctx);
  if (!cons) return null;
  const name = doc.patient.name;
  const first = name.split(' ').slice(1).join(' ') || name;
  const open = () => {
    const h = host();
    if (h && h.openAnamnesi) h.openAnamnesi(name);
  };
  const nHard = calc.warnings.filter((w) => w.type === 'avoid').length;
  const nSoft = calc.warnings.filter((w) => w.type === 'avoid-soft').length;
  const what = describeDiet(cons);
  let kind = 'ok';
  let body;
  if (!cons.checked) {
    kind = 'none';
    body = (
      <>
        <b>Anamnesi non compilata.</b> Intolleranze, allergie e scelte alimentari di {first} non sono state verificate.
      </>
    );
  } else if (drift) {
    kind = 'drift';
    body = (
      <>
        <b>L'anamnesi di {first} prevede: {what || 'nessun vincolo'}.</b> Questo piano non la rispetta ancora.
      </>
    );
  } else if (!cons.diet) {
    kind = 'clear';
    body = <>Anamnesi compilata: nessun vincolo alimentare registrato.</>;
  } else if (nHard) {
    kind = 'bad';
    body = (
      <>
        <b>
          {nHard} {nHard === 1 ? 'alimento in conflitto' : 'alimenti in conflitto'} con l'anamnesi
        </b>{' '}
        ({what}): sono segnati in rosso e nel riquadro «Da controllare».
      </>
    );
  } else {
    body = (
      <>
        <b>Il piano segue l'anamnesi:</b> {what}. Nessun conflitto rilevato dai nomi degli alimenti.
        {nSoft ? ` ${nSoft} da verificare in etichetta.` : ''}
      </>
    );
  }
  return (
    <div className={'cons-banner ' + kind} role="status" data-cons={kind}>
      <span className="cb-ic">
        <Ic n={kind === 'ok' || kind === 'clear' ? 'check' : 'warn'} s={16} />
      </span>
      <div className="cb-t">
        <span>{body}</span>
        {cons.items.some((i) => i.kind === 'cond' && i.id !== 'dca') && (
          <small data-cons-conds>
            Condizioni segnalate: {cons.items.filter((i) => i.kind === 'cond' && i.id !== 'dca').map((i) => labelOf('cond', i.id).toLowerCase()).join(', ')}. Il programma non dà indicazioni cliniche: la
            valutazione resta tua.
          </small>
        )}
        {cons.dca && (
          <small>
            Nell'anamnesi sono segnalati disturbi alimentari: valuta con cautela restrizioni e conteggi, e coinvolgi lo
            specialista.
          </small>
        )}
      </div>
      <div className="cb-act">
        {drift && (
          <button className="btn primary tiny" onClick={applyCons} data-apply-cons>
            Applica al piano
          </button>
        )}
        <button className="btn tiny" onClick={open} data-open-anam>
          {cons.checked ? 'Apri anamnesi' : "Compila l'anamnesi"}
        </button>
      </div>
    </div>
  );
}
