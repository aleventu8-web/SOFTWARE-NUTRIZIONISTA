import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { store } from './store.js';
import { EMBED } from './embed.js';

// Guida a finestrelle: ogni passo può puntare a un elemento (selettore CSS) oppure essere centrato.
export const TOURS = {
  home: [
    {
      title: 'Benvenuto nei programmi di allenamento',
      body: 'Una breve guida in 5 passi (30 secondi). Puoi saltarla e rivederla quando vuoi dal pulsante «Guida».',
    },
    {
      sel: '[data-tour="h-cliente"]',
      title: '1 · Paziente e data',
      body: 'Scrivi cognome, nome e data. Il file si chiamerà «ALLENAMENTO - COGNOME NOME - AAAA MM». I dati restano solo in questo browser: esporta il file del programma per conservarlo.',
    },
    {
      sel: '[data-tour="h-setup"]',
      title: 'Impostazioni iniziali',
      body: 'Tutti i parametri del programma: obiettivo, livello, allenamenti a settimana, struttura, volume, durata delle sedute, attrezzatura, muscoli da privilegiare, quante schede e quanto dura ognuna, scarico e scala. «Crea il programma» lo costruisce; poi lo modifichi e, se ti piace, «Salva come protocollo».',
    },
    {
      sel: '[data-tour="h-proto"]',
      title: '2 · Protocollo',
      body: '«Usa questo protocollo» crea il programma. «Modifica» apre il protocollo per cambiarne sedute ed esercizi (le modifiche valgono solo se le salvi). Clicca sul nome per rinominarlo, trascina un riquadro per riordinarlo, aggiungine di tuoi con «Aggiungi protocollo».',
    },
    {
      sel: '[data-tour="h-recenti"]',
      title: 'Cartelle pazienti e salvataggio',
      body: "I programmi salvati compaiono qui, divisi per paziente. «Nuovo programma da questo» crea il successivo dall'ultimo. Il salvataggio è automatico; con «Esporta tutto» ne fai una copia in un file (ti avviso quando ci sono modifiche non esportate).",
    },
    {
      sel: '[data-tour="h-exlib"]',
      title: 'Database esercizi',
      body: 'Qui trovi tutta la libreria: puoi cercare, correggere muscoli e tipi, aggiungere i tuoi esercizi, nasconderne alcuni ed esportare o importare la tabella.',
    },
  ],
  // dentro il programma unico: il paziente è già scelto, qui si sceglie solo da dove partire
  homeE: [
    {
      title: 'Nuovo programma di allenamento',
      body: 'Il paziente è già scelto: qui decidi da dove partire. Una breve guida in 3 passi; puoi saltarla e rivederla dal pulsante «Guida» in alto.',
    },
    {
      sel: '[data-tour="h-cliente"]',
      title: 'Paziente e data',
      body: "Controlla la data. Se il paziente ha già un programma, «Nuovo programma dall'ultimo» lo copia e lo aggiorni: è il modo più rapido per i controlli.",
    },
    {
      sel: '[data-tour="h-setup"]',
      title: 'Impostazioni iniziali',
      body: "Tutti i parametri del programma, compresi quante schede e quanto dura ognuna. «Crea il programma» lo costruisce sul paziente (con i limiti dell'anamnesi); poi lo modifichi e, se ti piace, «Salva come protocollo».",
    },
    {
      sel: '[data-tour="h-proto"]',
      title: 'Scegli il protocollo',
      body: '«Usa questo protocollo» crea il programma. «Modifica» cambia il protocollo stesso (sedute, esercizi, testi); con «Aggiungi protocollo» ne copi uno e lo personalizzi.',
    },
  ],
  libE: [
    {
      title: 'Protocolli di allenamento',
      body: 'È la tua libreria di protocolli: quello che modifichi o aggiungi qui resta nel programma e lo ritrovi per ogni paziente.',
    },
    {
      sel: '[data-tour="h-proto"]',
      title: 'Modifica, rinomina, aggiungi',
      body: "«Modifica» apre il protocollo come un programma, ma senza paziente: cambi sedute, esercizi, serie e testi e poi premi «Salva protocollo». Il nome si cambia con un clic, l'ordine trascinando i riquadri. «Aggiungi protocollo» ne copia uno esistente e lo apre per personalizzarlo.",
    },
  ],
  editor: [
    {
      title: 'Ecco il tuo programma',
      body: 'Il programma si costruisce in quattro passi, sempre nello stesso ordine: chi e quanto dura, le sedute, la progressione scheda per scheda e la consegna al paziente. Un giro veloce (30 secondi).',
    },
    {
      sel: '[data-tour="e-view"]',
      title: 'I quattro passi',
      body: '1 Programma: paziente, schede e durata, impostazioni e testi iniziali. 2 Sedute: esercizi con serie, ripetizioni, recupero, RIR e carico (tempo, tecnica e note nei dettagli di ogni riga). 3 Progressione: come cambia ogni esercizio da una scheda all’altra. 4 Consegna: PDF e messaggio per il paziente.',
    },
    {
      sel: '[data-tour="e-side"]',
      title: 'Note importanti e volume',
      body: 'Le note importanti sono solo tue (non vanno nel PDF). Sotto vedi le serie a settimana per muscolo rispetto alle fasce del livello: solo avvisi, mai blocchi. Clic su un muscolo per evidenziare i suoi esercizi.',
    },
    {
      sel: '[data-tour="e-pdf"]',
      title: 'PDF per il paziente',
      body: 'Scarica il programma in PDF, senza appunti privati. Con la freccia accanto scarichi una scheda sola (si segna come inviata). Il programma si salva da solo nella cartella del paziente.',
    },
    {
      sel: '[data-tour="e-undo"]',
      title: 'Annulla e ripeti',
      body: 'Ogni modifica si può annullare (Ctrl+Z) e ripetere (Ctrl+Maiusc+Z). Se sbagli, niente paura.',
    },
  ],
  weeks: [
    {
      title: 'La progressione',
      body: 'Qui vedi come cambia ogni esercizio da una scheda all’altra. I valori arrivano dal tipo di esercizio (Principale, Secondario, Isolamento…) e si calcolano da soli: tu correggi solo dove serve.',
    },
    {
      sel: '[data-tour="w-map"]',
      title: 'Tabella di tutte le schede',
      body: 'Una riga per esercizio, una colonna per scheda. In arancione i valori scritti solo in quella scheda, in grassetto quelli che cambiano rispetto alla scheda prima. Clic su una cella per cambiarla: serie, ripetizioni, recupero, RIR, carico, tempo, tecnica o l’esercizio stesso. Nella prima colonna scegli il tipo di progressione.',
    },
    {
      sel: '[data-tour="w-weeks"]',
      title: 'Una scheda alla volta',
      body: 'Apri una scheda per vederla intera come la riceve il paziente: nome e durata, nota della scheda, valori modificabili solo lì e il registro dei carichi svolti («Carichi» sotto il nome di ogni esercizio).',
    },
  ],
};

TOURS.exercises = [
  {
    title: 'Database esercizi',
    body: 'È la libreria da cui scegli gli esercizi nelle schede. Funziona come la tabella degli alimenti della parte dieta. Facciamo un giro di 7 passi.',
  },
  {
    sel: '[data-tour="x-search"]',
    title: 'Cerca e filtra',
    body: 'Scrivi il nome di un esercizio o di un muscolo (es. «panca», «glutei») e, se vuoi, scegli una categoria.',
  },
  {
    sel: '[data-tour="x-new"]',
    title: 'Nuovo esercizio',
    body: 'Aggiungi un esercizio tuo: compare subito nel selettore delle schede, anche per quelle già fatte.',
  },
  {
    sel: '[data-tour="x-edit"]',
    title: "Scheda dell'esercizio",
    body: "Clicca un esercizio nell'elenco: qui cambi nome, categoria, tipo (serie e ripetizioni di partenza), muscoli principali e sinergisti, specializzazioni, monolaterale e link al video. Le modifiche sono automatiche.",
  },
  {
    sel: '[data-tour="x-io"]',
    title: 'Esporta e importa',
    body: 'Salva la libreria in un file .json e ricaricala su un altro computer. Se ci sono modifiche non ancora esportate, ti avviso qui sotto.',
  },
  {
    sel: '[data-tour="x-img"]',
    title: 'Immagini degli esercizi',
    body: "Aggiungi le immagini che hai, anche una cartella intera: il programma le abbina ai nomi, le riduce a pochi KB e le mostra nella tabella, nelle schede e nel PDF del paziente. Restano solo su questo dispositivo. Con l'interruttore le nascondi, con «Togli tutte» torni a come era prima.",
  },
  {
    title: 'Eliminare o nascondere',
    body: "Un esercizio tuo si elimina; uno di base si nasconde (e si può rimostrare con la casella in fondo all'elenco). Le schede già fatte non cambiano mai.",
  },
];
TOURS.client = [
  { title: 'Consegna', body: 'Qui prepari ciò che riceve la persona: pulita, senza appunti privati.' },
  {
    sel: '.client-opts',
    title: 'Cosa consegni e cosa mostrare',
    body: "Scegli la scheda da consegnare (o tutto il programma), la parte generale, le colonne della tabella (recuperi, RIR, carico) e se mostrare tempo, tecnica e dettagli del cardio. L'anteprima a destra si aggiorna subito.",
  },
  {
    sel: '[data-tour="c-pdf"]',
    title: 'Scarica il PDF',
    body: 'Crea il PDF pronto da consegnare. Con «Copia testo» ottieni invece una scheda formattata per WhatsApp.',
  },
];
// nel programma unico le modifiche alla libreria restano da sole nel programma: il testo cambia
if (EMBED) {
  const io = TOURS.exercises.find((x) => x.sel === '[data-tour="x-io"]');
  if (io)
    io.body =
      'Salva la libreria in un file .json per passarla a un collega o tenerne una copia. Le modifiche che fai restano già nel programma.';
}

export const tourSeen = (k) => !!store.get('tour.' + k, false);
export const tourMark = (k) => store.set('tour.' + k, true);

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
  // Scorciatoie: si ascoltano in fase di cattura e si fermano qui, così Esc chiude solo la guida (non la finestra sotto)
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
