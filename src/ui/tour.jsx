// Guida a finestrelle: ogni passo può puntare a un elemento (selettore CSS) oppure essere centrato.
// Compare da sola la prima volta che si apre una schermata (il «già visto» è nel browser) e si rivede dal pulsante «Guida».
import { React, useState, useEffect, useLayoutEffect, useRef } from '../react-shim.js';
import { lsRaw, lsRawSet } from '../storage.js';
import { EMBED } from '../embed.js';

export const TOURS = {
  home: [
    {
      title: 'Benvenuto in Software Dieta',
      body: 'Costruisci il piano alimentare partendo da un protocollo, lo personalizzi e consegni il PDF. Una breve guida in 5 passi: puoi saltarla e rivederla quando vuoi dal pulsante «Guida».',
    },
    {
      sel: '[data-tour="h-visit"]',
      title: '1 · Paziente e data',
      body: "Scrivi Cognome Nome e la data della visita. Se il paziente è già in archivio (anche dalla parte allenamento) te lo propongo, e puoi ripartire dall'ultimo piano.",
    },
    {
      sel: '[data-tour="h-proto"]',
      title: '2 · Protocollo',
      body: '«Usa per questo paziente» crea il piano. I protocolli si modificano, rinominano, riordinano trascinandoli ed eliminano; con «Aggiungi protocollo» ne copi uno e lo personalizzi.',
    },
    {
      sel: '[data-tour="h-pat"]',
      title: 'Cartelle pazienti e salvataggio',
      body: "Ogni piano si salva da solo nella cartella del paziente: ai controlli usa «Nuovo piano dall'ultimo». «Esporta tutto» fa una copia di sicurezza in un file: ti avviso quando ci sono modifiche non esportate.",
    },
    {
      sel: '[data-tour="tb-foods"]',
      title: 'Database alimenti',
      body: 'Qui cerchi e modifichi gli alimenti, i valori per 100 g e le misure casalinghe. Si può esportare e importare.',
    },
  ],
  // dentro il programma unico: il paziente è già scelto, qui si sceglie solo da dove partire
  homeE: [
    {
      title: 'Nuovo piano alimentare',
      body: 'Il paziente è già scelto: qui decidi da dove partire. Una breve guida in 3 passi; puoi saltarla e rivederla dal pulsante «Guida» in alto.',
    },
    {
      sel: '[data-tour="h-visit"]',
      title: 'Paziente e data',
      body: "Controlla la data della visita. Se il paziente ha già dei piani, «Nuovo piano dall'ultimo» copia l'ultimo piano salvato in un file nuovo e lo aggiorni (ciò che cambi è in rosso): è il modo più rapido per un controllo.",
    },
    {
      sel: '[data-tour="h-proto"]',
      title: 'Scegli il protocollo',
      body: '«Usa questo protocollo» crea il piano. I protocolli si modificano, rinominano, riordinano trascinandoli ed eliminano; con «Aggiungi protocollo» ne copi uno e lo personalizzi.',
    },
  ],
  libE: [
    {
      title: 'Protocolli alimentari',
      body: 'È la tua libreria di protocolli: quello che modifichi o aggiungi qui resta nel programma e lo ritrovi per ogni paziente.',
    },
    {
      sel: '[data-tour="h-proto"]',
      title: 'Modifica, duplica, aggiungi',
      body: '«Modifica» apre il protocollo come un piano: cambi pasti e alimenti e poi lo salvi. «Aggiungi protocollo» ne copia uno esistente. Puoi anche riordinarli trascinandoli, rinominarli ed eliminarli (si possono ripristinare).',
    },
    {
      sel: '[data-proto-export]',
      title: 'Esporta e importa',
      body: 'Salva i protocolli in un file per passarli a un collega o tenerne una copia, e importali dove ti serve.',
    },
  ],
  work: [
    {
      title: 'Ecco il piano',
      body: 'Scrivi nelle celle come in Excel: Invio passa alla riga successiva e nella quantità puoi scrivere 150, 2 cucchiai, 1/2 tazza. Trascina i blocchi dalla maniglia e usa il + tra i blocchi per aggiungerne. Facciamo un giro veloce.',
    },
    {
      sel: '[data-tour="w-meta"]',
      title: 'Titolo, paziente e data',
      body: 'Il titolo e il nome del paziente compaiono nel PDF. Il piano si salva da solo nella cartella del paziente («Salvato» in alto).',
    },
    {
      sel: '[data-tour="w-plan"]',
      title: 'Piano alimentare',
      body: 'Pasti, alternative e testi liberi, in qualsiasi ordine. In alto trovi il piano settimanale sui 7 giorni, «Alternative simili» (rende comparabili calorie e proteine delle opzioni) e Comprimi/Espandi tutto.',
    },
    {
      sel: '.summary',
      title: 'Totali nutrizionali',
      body: 'Calorie e macronutrienti del giorno e di ogni pasto, sempre aggiornati. Li vedi solo tu: nel PDF compaiono solo se li attivi.',
    },
    {
      sel: '[data-tour="tb-var"]',
      title: 'Variante alimentare',
      body: "Senza lattosio, senza glutine, reflusso, FODMAP, chetogenica: cambia i nomi degli alimenti e segnala quelli non previsti. Sotto, nel riquadro «Condizioni e intolleranze», puoi sceglierne più d'una (anche patologie): alimenti, linee guida, note e tabelle vengono controllati e le frasi che contrastano hanno un avviso.",
    },
    {
      sel: '[data-tour="tb-view"]',
      title: 'Professionista, Paziente, Settimana',
      body: "Paziente è l'anteprima del PDF così come la riceve la persona. Settimana mostra il piano distribuito sui 7 giorni.",
    },
    {
      sel: '[data-topbar-pdf]',
      title: 'PDF e salvataggio',
      body: "Scarica il PDF da consegnare: si chiama «DIETA - COGNOME NOME - AAAA MM». Dal menu «File» (i tre puntini) salvi o apri il piano in un file .json e cambi l'intestazione dei PDF.",
    },
  ],
  patient: [
    {
      title: 'Vista Paziente',
      body: "È l'anteprima del PDF: contiene solo ciò che vedrà il paziente, senza calorie né valori nutrizionali, a meno che tu li attivi.",
    },
    {
      sel: '[data-tour="p-opts"]',
      title: 'Cosa mostrare',
      body: "Grammi accanto alle misure casalinghe, calorie accanto ai pasti, totale giornaliero. L'anteprima si aggiorna subito.",
    },
    { sel: '[data-tour="p-pdf"]', title: 'Scarica il PDF', body: 'Crea il PDF pronto da consegnare.' },
  ],
  week: [
    {
      title: 'Piano settimanale',
      body: 'Distribuisce il piano sui 7 giorni con alimenti specifici al posto dei gruppi di scambio, rispettando pasti, grammature e frequenze del protocollo. Il PDF sta in una pagina.',
    },
    {
      sel: '[data-week-grid]',
      title: 'Griglia dei 7 giorni',
      body: 'Clicca una cella per cambiare alimento o grammatura; il pulsante con le frecce rigenera un giorno. Se il piano cambia, ti avviso e puoi aggiornare le grammature.',
    },
    { sel: '[data-week-pdf]', title: 'PDF settimanale', body: 'Scarica la settimana in una sola pagina, senza note.' },
    {
      sel: '[data-shop-open]',
      title: 'Lista della spesa',
      body: 'Somma gli alimenti della settimana e li divide per reparto. Scegli i giorni che vuoi coprire, spunta le voci mentre fai la spesa, copia l’elenco in un messaggio o scaricalo in PDF per il paziente.',
    },
  ],
  foods: [
    {
      title: 'Database alimenti',
      body: 'Tutti gli alimenti usati nei piani, con valori per 100 g e misure casalinghe. Le modifiche valgono subito nel piano aperto.',
    },
    {
      sel: '[data-tour="f-search"]',
      title: 'Cerca e filtra',
      body: 'Scrivi il nome di un alimento e, se vuoi, scegli una categoria.',
    },
    {
      sel: '[data-tour="f-new"]',
      title: 'Nuovo alimento',
      body: 'Aggiungi un alimento tuo con valori, unità di misura e nomi per le varianti.',
    },
    {
      sel: '[data-tour="f-edit"]',
      title: "Scheda dell'alimento",
      body: "Clicca un alimento nell'elenco: modifichi nome, categoria, valori per 100 g (con controllo delle kcal) e unità di misura.",
    },
    {
      sel: '[data-tour="f-io"]',
      title: 'Esporta e importa',
      body: 'Salva la tabella in un file .json. Se ci sono modifiche non ancora esportate, ti avviso qui sotto.',
    },
  ],
};

// nel programma unico le modifiche alla libreria restano da sole nel programma: il testo cambia
if (EMBED) {
  const io = TOURS.foods.find((x) => x.sel === '[data-tour="f-io"]');
  if (io)
    io.body =
      'Salva la tabella in un file .json per passarla a un collega o tenerne una copia. Le modifiche che fai restano già nel programma.';
}

const KEY = 'sd.tour.';
export const tourSeen = (k) => !!lsRaw(KEY + k);
export const tourMark = (k) => lsRawSet(KEY + k, '1');

const rectOf = (el) => {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

export function Tour({ name, onClose }) {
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
      setRect(rectOf(el));
    } else setRect(null);
  }, [i]);
  useEffect(() => {
    const on = () => {
      const el = find();
      if (el) setRect(rectOf(el));
    };
    window.addEventListener('resize', on);
    window.addEventListener('scroll', on, true);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('scroll', on, true);
    };
  }, [i]);
  useLayoutEffect(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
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
  // scorciatoie in fase di cattura: Esc chiude solo la guida, non la finestra che c'è sotto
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
          <span className="grow" />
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
