// Banner dell'anamnesi sopra il piano: dice se il piano segue le intolleranze, le allergie e le scelte alimentari del paziente.
// I vincoli arrivano dalla cartella del paziente (programma unico); fuori dal programma unico non si mostra nulla.
import { React, useContext } from '../react-shim.js';
import { Ctx, Ic } from './common.jsx';
import { describeDiet, labelOf, DIETS, ALLERGENS, CHOICES, CONDITIONS, normCond } from '../constraints.js';
import { host } from '../embed.js';
import { fmtVal } from '../track.js';

const EMBED_HOST = () => !!host();
const labelsOf = (c) => c.items.map((i) => i.label.toLowerCase()).join(', ');

export function ConsBanner() {
  const { doc, calc, cons, drift, applyCons, textFind, labs } = useContext(Ctx);
  if (!cons) return null;
  const name = doc.patient.name;
  const first = name.split(' ').slice(1).join(' ') || name;
  const open = () => {
    const h = host();
    if (h && h.openAnamnesi) h.openAnamnesi(name);
  };
  const nHard = calc.warnings.filter((w) => w.type === 'avoid').length;
  const nSoft = calc.warnings.filter((w) => w.type === 'avoid-soft').length;
  const nTxtHard = (textFind || []).filter((f) => f.level === 'hard').length;
  const nTxt = (textFind || []).length;
  const what = describeDiet(cons);
  let kind = 'ok';
  let body;
  if (!cons.checked && !cons.fromPlan) {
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
        <b>
          L'anamnesi di {first} prevede: {what || 'nessun vincolo'}.
        </b>{' '}
        Questo piano non la rispetta ancora.
      </>
    );
  } else if (!cons.diet && !cons.fromPlan) {
    kind = 'clear';
    body = <>Anamnesi compilata: nessun vincolo alimentare registrato.</>;
  } else if (nHard || nTxtHard) {
    kind = 'bad';
    body = (
      <>
        <b>
          {nHard ? `${nHard} ${nHard === 1 ? 'alimento in conflitto' : 'alimenti in conflitto'}` : ''}
          {nHard && nTxtHard ? ' e ' : ''}
          {nTxtHard ? `${nTxt} ${nTxt === 1 ? 'frase' : 'frasi'} dei testi da rivedere` : ''}
        </b>{' '}
        ({what}): gli alimenti sono segnati in rosso e nel riquadro «Da controllare», i testi (linee guida, note,
        tabelle) hanno un avviso sotto la frase.
      </>
    );
  } else {
    body = (
      <>
        <b>{cons.fromPlan ? 'Il piano segue le condizioni scelte' : "Il piano segue l'anamnesi"}:</b>{' '}
        {what || labelsOf(cons)}. Nessun conflitto rilevato dai nomi degli alimenti.
        {nSoft ? ` ${nSoft} da verificare in etichetta.` : ''}
        {nTxt
          ? ` ${nTxt} ${nTxt === 1 ? 'frase dei testi' : 'frasi dei testi'} da valutare (avviso sotto la frase).`
          : ''}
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
        {!cons.checked && cons.fromPlan && (
          <small>Anamnesi non compilata: i controlli usano solo le condizioni scelte qui.</small>
        )}
        {cons.items.some((i) => i.kind === 'cond' && i.id !== 'dca') && (
          <small data-cons-conds>
            Condizioni segnalate:{' '}
            {cons.items
              .filter((i) => i.kind === 'cond' && i.id !== 'dca')
              .map((i) => labelOf('cond', i.id).toLowerCase())
              .join(', ')}
            . Il programma non dà indicazioni cliniche: la valutazione resta tua.
          </small>
        )}
        {labs && labs.length > 0 && (
          <small data-cons-labs>
            Esami del sangue fuori intervallo:{' '}
            {labs.map((l, i) => (
              <span key={l.id} className={'cb-lab ' + l.dir}>
                {i ? ', ' : ''}
                {l.label.toLowerCase()} {fmtVal(l.v, l.dec)} {l.unit} ({l.dir})
              </span>
            ))}
            . Intervalli indicativi: la valutazione resta tua.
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
        {EMBED_HOST() && (
          <button className="btn tiny" onClick={open} data-open-anam>
            {cons.checked ? 'Apri anamnesi' : "Compila l'anamnesi"}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- scelta delle condizioni nel piano (si sommano a quelle dell'anamnesi)
const GROUPS = [
  ['diets', 'Intolleranze e diete', DIETS, 'diets'],
  ['allergies', 'Allergie', ALLERGENS, 'allergies'],
  ['choices', 'Scelte alimentari', CHOICES, 'choices'],
  ['conds', 'Patologie e condizioni', CONDITIONS, 'conds'],
];
export function CondPanel() {
  const { doc, consBase, setCond, textFind } = useContext(Ctx);
  const [open, setOpen] = React.useState(false);
  const mine = normCond(doc.cond);
  const fromAnam = (consBase && consBase.src) || { diets: [], allergies: [], choices: [], conds: [] };
  const on = (key, id) => mine[key].includes(id) || (fromAnam[key] || []).includes(id);
  const toggle = (key, id) => {
    if ((fromAnam[key] || []).includes(id)) return; // arriva dall'anamnesi: si cambia da lì
    const next = normCond(mine);
    next[key] = next[key].includes(id) ? next[key].filter((x) => x !== id) : [...next[key], id];
    setCond(next);
  };
  const chosen = GROUPS.flatMap(([key, , list]) =>
    list.filter((it) => on(key, it.id)).map((it) => ({ key, it, lock: (fromAnam[key] || []).includes(it.id) })),
  );
  const nTxt = (textFind || []).length;
  return (
    <div className="cond-panel" data-cond>
      <div className="cp-head">
        <b>Condizioni e intolleranze di questo piano</b>
        <button className="btn tiny" onClick={() => setOpen(!open)} aria-expanded={open} data-cond-toggle>
          {open ? 'Chiudi' : chosen.length ? 'Cambia…' : 'Scegli…'}
        </button>
      </div>
      {chosen.length > 0 ? (
        <div className="cp-chips" data-cond-chips>
          {chosen.map(({ key, it, lock }) => (
            <span
              className={'cp-chip' + (lock ? ' lock' : '')}
              key={key + it.id}
              data-cond-on={it.id}
              title={lock ? "Arriva dall'anamnesi: si cambia da lì" : 'Clic per togliere'}
            >
              {it.label}
              {lock ? (
                <small> · anamnesi</small>
              ) : (
                <button aria-label={'Togli ' + it.label} onClick={() => toggle(key, it.id)}>
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      ) : (
        <small className="cp-none">
          Nessuna scelta. Puoi sceglierne più di una (per esempio senza glutine + senza lattosio): alimenti, note, linee
          guida e tabelle vengono controllati di conseguenza.
        </small>
      )}
      {open && (
        <div className="cp-list" data-cond-list>
          {GROUPS.map(([key, title, list]) => (
            <fieldset key={key}>
              <legend>{title}</legend>
              <div className="cp-opts">
                {list
                  .filter((it) => !(key === 'conds' && it.id === 'dca'))
                  .map((it) => {
                    const lock = (fromAnam[key] || []).includes(it.id);
                    return (
                      <label key={it.id} className={'cp-opt' + (on(key, it.id) ? ' on' : '')} title={it.hint || ''}>
                        <input
                          type="checkbox"
                          checked={on(key, it.id)}
                          disabled={lock}
                          onChange={() => toggle(key, it.id)}
                          data-cond-opt={it.id}
                        />
                        {it.label}
                      </label>
                    );
                  })}
              </div>
            </fieldset>
          ))}
          <small>
            Il programma segnala alimenti e frasi che contrastano con la scelta; non dà indicazioni cliniche e la
            decisione resta tua.
          </small>
        </div>
      )}
      {nTxt > 0 && (
        <small className="cp-txt" data-cond-txt>
          {nTxt} {nTxt === 1 ? 'frase' : 'frasi'} dei testi da rivedere: cerca l'avviso sotto la frase nella parte
          generale, nelle note e nelle tabelle.
        </small>
      )}
    </div>
  );
}
