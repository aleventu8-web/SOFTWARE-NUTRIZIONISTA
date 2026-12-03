// Guida a finestrelle del programma principale (stessa logica delle guide delle due parti).
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { K } from './data.js';
import { lsRaw, lsRawSet } from './util.js';

export const TOURS = {
  home: [
    {
      title: 'Benvenuto in Software Coach',
      body: 'Un unico programma per diete e allenamento: ogni paziente ha una sola cartella con tutto dentro. Una breve guida in 6 passi; puoi saltarla e rivederla quando vuoi dal pulsante «Guida».',
    },
    {
      sel: '[data-tour="search"]',
      title: 'Cerca o crea un paziente',
      body: 'Scrivi cognome o nome (anche solo le prime lettere). Se la persona non c’è, ti propongo di crearla. Da qualsiasi schermata, Ctrl+K (o Cmd+K su Mac) porta qui.',
    },
    {
      sel: '[data-tour="plist"]',
      title: 'Una cartella per paziente',
      body: 'Clicca un paziente per aprire la sua cartella con piani alimentari e programmi di allenamento. I pulsanti «Dieta» e «Allenamento» a destra creano subito un nuovo piano. «Da ricontrollare» segnala chi non ha un piano da più di 6 settimane; «Senza visita da 2 mesi» chi ha l’ultima misurazione di più di 2 mesi fa.',
    },
    {
      sel: '[data-tour="nav-menu"]',
      title: 'Il menu',
      body: 'Clicca il nome del programma per aprire il menu: Profilo (i tuoi dati e i tuoi studi), Pazienti, Agenda (appuntamenti, anche con Google Calendar), Libreria (protocolli, alimenti, esercizi), Marketing (da dove arrivano i pazienti) e Fatturato (incassi, tasse e netto).',
    },
    {
      sel: '[data-tour="nav-data"]',
      title: 'Dati e copie di sicurezza',
      body: 'I pazienti restano sul tuo dispositivo, non nel programma: da qui salvi una copia in un file e ripristini. Ti avviso quando ci sono modifiche non ancora salvate.',
    },
    {
      sel: '[data-tour="nav-me"]',
      title: 'Il tuo profilo',
      body: 'Nome, qualifica, albo e contatti compaiono in tutti i PDF; nel Profilo scrivi anche gli studi in cui lavori, che poi scegli nell’anamnesi di ogni paziente.',
    },
  ],
  folder: [
    {
      title: 'La cartella del paziente',
      body: 'Qui trovi tutto di una persona: dati, anamnesi, piani alimentari e programmi di allenamento. Una guida in 5 passi.',
    },
    {
      sel: '[data-tour="f-new"]',
      title: 'Nuovo piano',
      body: '«Nuova dieta» e «Nuovo programma» aprono la scelta del protocollo per questo paziente, senza riscrivere il nome. Per i controlli usa «Riparti dall’ultimo piano»: copia l’ultimo e lo aggiorni.',
    },
    {
      sel: '[data-tour="f-anam"]',
      title: 'Anamnesi e andamento',
      body: 'Nell’anamnesi scrivi una volta sola intolleranze, allergie, scelte alimentari, condizioni e zone con dolore: dieta e schede le rispettano da sole (ogni nuova dieta parte già «senza lattosio» se serve, gli esercizi a rischio sono segnalati). Il quadro d’insieme a destra mostra indici, composizione corporea, fabbisogno e macro con i grafici, e «Scarica il foglio Excel» crea un file con tutti i dati, le percentuali, le formule e i grafici. Dall’anamnesi puoi anche scaricare l’anamnesi compilata in PDF, da consegnare al paziente. In «Andamento» registri a ogni controllo peso, misure, pliche, esami del sangue, test fisici e il colloquio di controllo e vedi i grafici nel tempo; sotto trovi un punto di partenza per i carboidrati nei giorni di allenamento (propone il programma, decidi tu). Sono dati sanitari: restano su questo dispositivo e non finiscono nei PDF di dieta e schede.',
    },
    {
      sel: '[data-tour="f-lists"]',
      title: 'Piani e programmi salvati',
      body: 'Si salvano da soli. Clicca una riga per riaprirla e continuare a lavorarci; dal menu a tre puntini si elimina.',
    },
    {
      sel: '[data-tour="f-notes"]',
      title: 'Note private',
      body: 'Appunti solo per te (non finiscono mai nei PDF). Dal pulsante «Modifica dati» cambi nome, cognome e contatto in un solo punto: si aggiorna ovunque.',
    },
  ],
  profile: [
    { title: 'Il tuo profilo', body: 'I tuoi dati e gli studi in cui lavori. Si salva da solo mentre scrivi.' },
    {
      sel: '[data-prof="pdf"]',
      title: 'Intestazione dei PDF',
      body: 'Nome, qualifica, studio, contatti e iscrizione all’albo: a destra vedi come compaiono nei PDF di diete, schede e anamnesi.',
    },
    {
      sel: '[data-prof="studi"]',
      title: 'I tuoi studi',
      body: 'Scrivi gli studi in cui ricevi, con giorni e orari: li scegli nell’anamnesi di ogni paziente, l’agenda propone le visite in quegli orari e nel Marketing vedi quanti pazienti segui in ognuno. Se rinomini uno studio, si aggiorna anche nelle cartelle.',
    },
  ],
  agenda: [
    {
      title: 'Agenda',
      body: 'Gli appuntamenti come in Google Calendar, con gli orari dei tuoi studi in trasparenza. Clicca un orario libero per fissare una visita; trascina un appuntamento per spostarlo.',
    },
    {
      sel: '[data-tour="ag-new"]',
      title: 'Nuovo appuntamento',
      body: 'Scegli il paziente: ti propongo il tipo di visita, lo studio scritto nell’anamnesi e i primi orari liberi. Dopo il salvataggio la conferma è pronta per WhatsApp.',
    },
    {
      sel: '[data-tour="ag-side"]',
      title: 'Promemoria e controlli',
      body: '«Domani»: promemoria su WhatsApp con un clic. «Da fissare»: chi è da richiamare per il controllo. «Da collegare»: prenotazioni arrivate in Google Calendar da abbinare a una cartella.',
    },
    {
      sel: '[data-gpill]',
      title: 'Google Calendar',
      body: 'Collegalo per avere le visite anche sul telefono e ricevere le prenotazioni online. Dentro Claude basta un clic; la guida (i) spiega come fare anche sul tuo sito.',
    },
  ],
  mkt: [
    {
      title: 'Marketing',
      body: 'Da dove arrivano i tuoi pazienti, in quali studi li segui e quanti tornano. I dati vengono dall’anamnesi e restano sul tuo dispositivo.',
    },
    {
      sel: '.filters',
      title: 'Periodo e studio',
      body: 'Scegli un anno o gli ultimi 12 mesi (conta la prima visita del paziente) e, se vuoi, uno studio: tutti i numeri sotto si aggiornano.',
    },
    {
      sel: '[data-mk="table"]',
      title: 'Classifica i pazienti',
      body: 'Studio, canale, chi l’ha consigliato e consenso alle promozioni, paziente per paziente: si salvano nell’anamnesi senza segnarla come compilata. «Da classificare» mostra chi non ha ancora studio o canale.',
    },
  ],
  fatt: [
    {
      title: 'Fatturato',
      body: 'Incassi del mese, tasse e contributi stimati e quanto ti resta. Sono dati personali: restano sul dispositivo e nelle copie protette da password.',
    },
    {
      sel: '[data-fatt="table"]',
      title: 'Confronto fatturato',
      body: 'Scrivi l’incasso di ogni mese, anno per anno: Invio passa al mese dopo. Sotto, il grafico mese per mese.',
    },
    {
      sel: '[data-fatt="tax"]',
      title: 'Tasse e contributi',
      body: 'Il conto dell’anno: forfettario, cassa di previdenza, guadagni extra non tassati e spese extra, fino al netto al mese. Le aliquote si cambiano in «Impostazioni fiscali».',
    },
  ],
  lib: [
    {
      title: 'La tua libreria',
      body: 'Qui tieni tutto ciò che riusi: protocolli di dieta e di allenamento, database degli alimenti ed esercizi. Si salva nel programma, separata dai dati dei pazienti.',
    },
    {
      sel: '[data-tour="lib-tiles"]',
      title: 'Scegli cosa modificare',
      body: 'Apri una voce per aggiungere, correggere, nascondere o importare elementi. Le modifiche valgono per tutti i pazienti e per i piani futuri; i piani già fatti non cambiano.',
    },
  ],
};

export const tourSeen = (k) => lsRaw(K.tour + k) === '1';
export const tourMark = (k) => lsRawSet(K.tour + k, '1');

export default function Tour({ name, onClose }) {
  const steps = TOURS[name];
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const popRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, w: 340 });
  const step = steps[i];
  const find = () => (step.sel ? document.querySelector(step.sel) : null);

  useLayoutEffect(() => {
    const el = find();
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'auto' });
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    } else setRect(null);
  }, [i]);
  useEffect(() => {
    const on = () => {
      const el = find();
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      }
    };
    window.addEventListener('resize', on);
    window.addEventListener('scroll', on, true);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('scroll', on, true);
    };
  }, [i]);
  useLayoutEffect(() => {
    const vw = window.innerWidth,
      vh = window.innerHeight;
    const w = Math.min(340, vw - 24);
    const h = popRef.current ? popRef.current.offsetHeight : 200;
    if (!rect) {
      setPos({ top: Math.max(12, (vh - h) / 2), left: (vw - w) / 2, w });
      return;
    }
    let top = rect.top + rect.height + 12;
    if (top + h > vh - 12) top = rect.top - h - 12;
    if (top < 12) top = Math.min(vh - h - 12, Math.max(12, rect.top + 12));
    let left = rect.left + rect.width / 2 - w / 2;
    left = Math.max(12, Math.min(left, vw - w - 12));
    setPos({ top, left, w });
  }, [rect, i]);

  const close = () => {
    tourMark(name);
    onClose();
  };
  const last = i === steps.length - 1;
  const kRef = useRef(null);
  kRef.current = (e) => {
    const stop = () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    if (e.key === 'Escape') {
      stop();
      close();
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      stop();
      if (last) close();
      else setI(i + 1);
    } else if (e.key === 'ArrowLeft' && i > 0) {
      stop();
      setI(i - 1);
    }
  };
  useEffect(() => {
    const f = (e) => kRef.current(e);
    window.addEventListener('keydown', f, true);
    return () => window.removeEventListener('keydown', f, true);
  }, []);

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Guida">
      <div className="tour-shade" style={rect ? undefined : { background: 'rgba(15,23,32,.55)' }} onClick={close} />
      {rect && (
        <div
          className="tour-hole"
          style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }}
        />
      )}
      <div className="tour-pop" ref={popRef} style={{ top: pos.top, left: pos.left, width: pos.w }}>
        <div className="tour-step">
          Passo {i + 1} di {steps.length}
        </div>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-foot">
          <button type="button" className="link" onClick={close}>
            Salta la guida
          </button>
          <span className="sp" />
          {i > 0 && (
            <button type="button" className="btn" onClick={() => setI(i - 1)}>
              Indietro
            </button>
          )}
          <button type="button" className="btn primary" autoFocus onClick={() => (last ? close() : setI(i + 1))}>
            {last ? 'Inizia' : 'Avanti'}
          </button>
        </div>
      </div>
    </div>
  );
}
