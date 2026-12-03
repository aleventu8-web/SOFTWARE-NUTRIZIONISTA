// Guida a finestrelle del programma principale (stessa logica delle guide delle due parti).
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { K } from './data.js';
import { lsRaw, lsRawSet } from './util.js';

export const TOURS = {
  home: [
    {
      title: 'Benvenuto in Software Coach',
      body: 'Un solo programma per nutrizione e allenamento: ogni paziente ha una cartella con anamnesi, misure, diete, schede, andamento e PDF consegnati. In pochi passi ti mostro dove sta tutto. Puoi saltare la guida e riaprirla quando vuoi da «Guida» in alto: ogni pagina ha la sua.',
    },
    {
      sel: '[data-tour="nav-me"]',
      title: 'Per prima cosa: il tuo profilo',
      body: 'Nome, qualifica, iscrizione all’albo e contatti compaiono in tutti i PDF. Qui scrivi anche gli studi in cui ricevi, con giorni e orari (servono all’anamnesi, all’agenda e al Marketing), e la tua email per mandare i PDF ai pazienti.',
    },
    {
      sel: '[data-tour="search"]',
      title: 'Cerca un paziente',
      body: 'Scrivi cognome o nome, anche solo le prime lettere. Se la persona non c’è, premi Invio e la crei. Da qualsiasi pagina Ctrl+K (Cmd+K su Mac) ti riporta alla ricerca.',
    },
    {
      sel: '[data-new]',
      title: 'Nuovo paziente o file salvato',
      body: '«Nuovo paziente» apre una cartella vuota. «Apri un file…» riapre una copia di sicurezza o la cartella di un paziente salvata da un altro computer.',
    },
    {
      sel: '[data-tour="chips"]',
      title: 'Chi richiamare',
      body: '«Da ricontrollare»: nessun piano da più di 6 settimane. «Senza visita da 2 mesi»: ultima misurazione oltre i 2 mesi, solo per le cartelle in corso. «In lavorazione»: diete o schede aperte e non ancora salvate. Poi i filtri per stato (stand by, da ricontattare, percorso finito).',
    },
    {
      sel: '[data-tour="plist"]',
      title: 'Una cartella per paziente',
      body: 'Clicca un nome per aprire la cartella. Le icone dicono se ci sono diete, programmi e anamnesi; «+ Dieta» e «+ Allenamento» creano subito un piano nuovo. Chi ha piani in lavorazione resta in cima all’elenco.',
    },
    {
      sel: '[data-nav="agenda"]',
      title: 'Agenda',
      body: 'Visite e controlli della settimana, con gli orari dei tuoi studi. Fissi un appuntamento in un clic, mandi conferme e promemoria su WhatsApp e, se vuoi, lo colleghi a Google Calendar per averlo anche sul telefono e ricevere le prenotazioni online.',
    },
    {
      sel: '[data-tour="nav-menu"]',
      title: 'Il menu',
      body: 'Clicca il nome del programma: Profilo, Pazienti, Agenda, Libreria (i tuoi protocolli di dieta e allenamento, alimenti, esercizi con le immagini), Marketing (da dove arrivano i pazienti), Fatturato (incassi, tasse e netto) e Cestino (i piani eliminati si recuperano per 15 giorni).',
    },
    {
      sel: '[data-tour="nav-data"]',
      title: 'I dati restano sul tuo computer',
      body: 'Pazienti, piani e appuntamenti stanno solo su questo dispositivo. Da «Dati» salvi una copia di sicurezza in un file, protetta da password, e la ripristini; il pallino arancione ti avvisa quando ci sono modifiche non ancora salvate. Foto e PDF archiviati non entrano nelle copie.',
    },
    {
      title: 'Come si lavora con un paziente',
      body: '1. Crea il paziente e compila l’anamnesi: allergie, intolleranze, condizioni e dolori vengono poi segnalati da soli in diete e schede. 2. Registra le misure. 3. Prepara dieta o programma di allenamento partendo da un protocollo. 4. Consegna il PDF o mandalo per email, protetto da password. 5. Fissa il controllo in agenda. Dentro la cartella trovi una guida apposta.',
    },
  ],
  folder: [
    {
      title: 'La cartella del paziente',
      body: 'Tutto di una persona in un posto solo, diviso in schede: anamnesi, controllo, misurazioni, dieta, allenamento, andamento e PDF. Una guida veloce, scheda per scheda.',
    },
    {
      sel: '[data-status-bar]',
      title: 'Stato della cartella',
      body: 'In corso, stand by, da ricontattare o percorso finito, con una nota. Serve a tenere pulito l’elenco: chi è in stand by o ha finito non compare fra i pazienti da richiamare.',
    },
    {
      sel: '.fh-act',
      title: 'Appuntamento e dati',
      body: '«Fissa appuntamento» apre l’agenda già sul paziente. «Modifica dati» cambia nome e contatti ovunque in un colpo. Dai tre puntini salvi la cartella in un file (per spostarla su un altro computer) o elimini il paziente.',
    },
    {
      sel: '[data-tab="anam"]',
      title: 'Anamnesi',
      body: 'Si compila una volta sola: intolleranze, allergie, scelte alimentari, condizioni, zone con dolore, sport e obiettivi. Dieta e schede le rispettano da sole. A destra il fabbisogno energetico e le «Note importanti», solo per te. Da qui scarichi l’anamnesi in PDF da consegnare e il foglio Excel completo. Il pallino arancione vuol dire «da compilare».',
    },
    {
      sel: '[data-tab="check"]',
      title: 'Controllo',
      body: 'Il colloquio di ogni visita: come è andata, benessere, alimentazione, allenamento. Ogni controllo ha la sua data e lo rileggi quando vuoi.',
    },
    {
      sel: '[data-tab="meas"]',
      title: 'Misurazioni',
      body: 'Una colonna per ogni visita: peso, circonferenze, pliche, dinamometro. Puoi incollare da Excel; composizione corporea e indici si stimano da soli (servono sesso, data di nascita e altezza nell’anamnesi).',
    },
    {
      sel: '[data-tab="diet"]',
      title: 'Dieta',
      body: '«Nuova dieta» parte da un protocollo, dall’ultimo piano (comodo ai controlli) o da un tuo PDF con «Importa da PDF». Ogni piano si riapre con un clic; dai tre puntini lo copi in un’altra cartella o lo elimini. Qui ci sono anche le note private, che non finiscono mai nei PDF.',
    },
    {
      sel: '[data-tab="train"]',
      title: 'Allenamento',
      body: 'Un programma si costruisce in quattro passi: programma, sedute, progressione, consegna. È diviso in schede di qualche settimana: «Passa alla prossima scheda» riapre il programma su quella da consegnare.',
    },
    {
      sel: '[data-tab="track"]',
      title: 'Andamento',
      body: 'Qui aggiungi esami del sangue e test fisici e vedi tutto nel tempo: grafici di peso, massa grassa e muscolare, misure ed esami. Sotto, le foto del paziente per data e posa, da confrontare fianco a fianco.',
    },
    {
      sel: '[data-tab="docs"]',
      title: 'PDF',
      body: 'Ogni PDF che esporti per questo paziente si salva qui da solo. Lo riapri, lo scarichi o lo mandi per email: parte protetto da password, che dai al paziente per un altro canale.',
    },
    {
      sel: '.pjump',
      title: 'Salta fra le parti',
      body: 'Da qui passi in un clic fra anamnesi, dieta e allenamento dello stesso paziente. Se esci da un piano non salvato ti chiedo se salvarlo, lasciarlo in lavorazione o uscire senza salvare. Tutto è solo su questo dispositivo: sono dati sanitari.',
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

// passi della guida che si possono mostrare adesso: si salta un passo legato a una parte che in questa pagina non c'è (es. l'elenco quando non ci sono pazienti)
const visibleSteps = (name) => (TOURS[name] || []).filter((s) => !s.sel || document.querySelector(s.sel));

export default function Tour({ name, onClose }) {
  const [steps] = useState(() => visibleSteps(name));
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
