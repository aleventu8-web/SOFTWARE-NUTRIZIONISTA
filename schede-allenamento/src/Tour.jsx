import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { store } from './store.js';
import { EMBED } from './embed.js';

// Guida a finestrelle: ogni passo può puntare a un elemento (selettore CSS) oppure essere centrato.
export const TOURS = {
  home: [
    { title: 'Benvenuto nelle schede di allenamento', body: 'Una breve guida in 5 passi (30 secondi). Puoi saltarla e rivederla quando vuoi dal pulsante «Guida».' },
    { sel: '[data-tour="h-cliente"]', title: '1 · Paziente e data', body: 'Scrivi cognome, nome e data. Il file si chiamerà «SCHEDA - COGNOME NOME - AAAA MM». Usa nomi di fantasia: in questo prototipo i dati restano solo nel tuo browser.' },
    { sel: '[data-tour="h-setup"]', title: 'Impostazioni iniziali', body: 'Tutti i parametri della scheda: obiettivo, livello, allenamenti a settimana, struttura, volume, durata, attrezzatura, muscoli da privilegiare, settimane, deload e scala. «Crea la scheda» la costruisce; poi la modifichi e, se ti piace, «Salva come protocollo».' },
    { sel: '[data-tour="h-proto"]', title: '2 · Protocollo', body: '«Usa questo protocollo» crea la scheda. «Modifica» apre il protocollo per cambiarne sedute ed esercizi (le modifiche valgono solo se le salvi). Clicca sul nome per rinominarlo, trascina una scheda per riordinarla, aggiungine di tuoi con «Aggiungi protocollo».' },
    { sel: '[data-tour="h-recenti"]', title: 'Cartelle pazienti e salvataggio', body: 'Le schede salvate compaiono qui, divise per paziente. «Nuova scheda da questa» crea la scheda successiva dall\'ultima. Il salvataggio è automatico; con «Esporta tutto» ne fai una copia in un file (ti avviso quando ci sono modifiche non esportate).' },
    { sel: '[data-tour="h-exlib"]', title: 'Database esercizi', body: 'Qui trovi tutta la libreria: puoi cercare, correggere muscoli e tipi, aggiungere i tuoi esercizi, nasconderne alcuni ed esportare o importare la tabella.' },
  ],
  // dentro il programma unico: il paziente è già scelto, qui si sceglie solo da dove partire
  homeE: [
    { title: 'Nuova scheda di allenamento', body: 'Il paziente è già scelto: qui decidi da dove partire. Una breve guida in 3 passi; puoi saltarla e rivederla dal pulsante «Guida» in alto.' },
    { sel: '[data-tour="h-cliente"]', title: 'Paziente e data', body: 'Controlla la data della scheda. Se il paziente ha già una scheda, «Nuova scheda dall\'ultima scheda» la copia e la aggiorni: è il modo più rapido per i controlli.' },
    { sel: '[data-tour="h-setup"]', title: 'Impostazioni iniziali', body: 'Tutti i parametri della scheda. «Crea la scheda» la costruisce sul paziente (con i limiti dell\'anamnesi); poi la modifichi e, se ti piace, «Salva come protocollo».' },
    { sel: '[data-tour="h-proto"]', title: 'Scegli il protocollo', body: '«Usa questo protocollo» crea la scheda. «Modifica» cambia il protocollo stesso (sedute, esercizi, testi); con «Aggiungi protocollo» ne copi uno e lo personalizzi.' },
  ],
  libE: [
    { title: 'Protocolli di allenamento', body: 'È la tua libreria di protocolli: quello che modifichi o aggiungi qui resta nel programma e lo ritrovi per ogni paziente.' },
    { sel: '[data-tour="h-proto"]', title: 'Modifica, rinomina, aggiungi', body: '«Modifica» apre il protocollo come una scheda, ma senza paziente: cambi sedute, esercizi, serie e testi e poi premi «Salva protocollo». Il nome si cambia con un clic, l\'ordine trascinando le schede. «Aggiungi protocollo» ne copia uno esistente e lo apre per personalizzarlo.' },
  ],
  editor: [
    { title: 'Ecco la tua scheda', body: 'Sulla pagina «Professionista» progetti la scheda, come nella dieta: sedute, esercizi, serie, ripetizioni. Le settimane si calcolano da sole. Facciamo un giro veloce.' },
    { sel: '[data-tour="e-view"]', title: 'Tre viste', body: 'Professionista: dove lavori. Paziente: la scheda pulita, come la riceve la persona. Settimane: tutte le settimane affiancate, per vederle e correggerne una sola.' },
    { sel: '[data-tour="e-gen"]', title: 'Parte generale', body: 'Testi liberi all\'inizio del PDF, scritti come in un documento: titoli, sottotitoli, paragrafi, elenchi e note. Ogni titolo si comprime con un clic.' },
    { sel: '[data-tour="e-ex"]', title: 'Esercizi e serie', body: 'Qui vedi i valori della settimana 1. Serie, ripetizioni, recupero e RIR che scrivi tu valgono per tutte le settimane (puntino verde: un clic e tornano a seguire il tipo di esercizio). Con il menu di ogni riga sostituisci, duplichi, sposti, fai una superserie o scegli un esercizio diverso per le ultime settimane.' },
    { sel: '[data-tour="e-add"]', title: 'Aggiungere esercizi', body: 'Da qui inserisci un esercizio, una superserie, triserie o circuito, oppure un blocco di testo libero (riscaldamento, mobilità, regole). Puoi anche trascinare le righe per riordinarle.' },
    { sel: '[data-tour="e-side"]', title: 'Volume, progressione, avanzate', body: 'Volume: serie per muscolo, solo avvisi mai blocchi. Progressione: settimane, deload, scala RIR/RPE e livello. Avanzate (chiuso di solito): tipi di esercizio, specializzazioni, fasce, durata.' },
    { sel: '[data-tour="e-pdf"]', title: 'PDF per il paziente', body: 'Scarica la scheda in PDF, senza appunti privati. Il file si chiama «SCHEDA - COGNOME NOME - AAAA MM». Con la freccia accanto scarichi una settimana sola: il nome finisce con «- SETTIMANA 1». La scheda si salva da sola nella cartella del paziente.' },
    { sel: '[data-tour="e-undo"]', title: 'Annulla e ripeti', body: 'Ogni modifica si può annullare (Ctrl+Z) e ripetere (Ctrl+Maiusc+Z). Se sbagli, niente paura.' },
  ],
  weeks: [
    { title: 'Le settimane', body: 'Qui vedi cosa ha generato la progressione, settimana per settimana. Serve per controllare e per correggere una sola settimana, senza toccare le altre.' },
    { sel: '[data-tour="w-weeks"]', title: 'Panoramica e settimane', body: '«Panoramica» mostra tutte le settimane affiancate; con un clic su una cella o su un\'etichetta apri quella settimana.' },
    { sel: '[data-tour="w-hint"]', title: 'Modifiche di una sola settimana', body: 'Quello che cambi qui vale solo per la settimana aperta e prende il puntino arancione: un clic sul puntino torna al valore della progressione. Per cambiare tutte le settimane usa «Professionista».' },
    { sel: '[data-tour="w-ex"]', title: 'Carichi e note', body: 'Il pulsante «Carichi» sotto il nome serve per scrivere i kg e le ripetizioni fatti davvero. Nella nota si può scrivere un\'indicazione solo per quella settimana.' },
  ],
};

TOURS.exercises = [
  { title: 'Database esercizi', body: 'È la libreria da cui scegli gli esercizi nelle schede. Funziona come la tabella degli alimenti della parte dieta. Facciamo un giro di 7 passi.' },
  { sel: '[data-tour="x-search"]', title: 'Cerca e filtra', body: 'Scrivi il nome di un esercizio o di un muscolo (es. «panca», «glutei») e, se vuoi, scegli una categoria.' },
  { sel: '[data-tour="x-new"]', title: 'Nuovo esercizio', body: 'Aggiungi un esercizio tuo: compare subito nel selettore delle schede, anche per quelle già fatte.' },
  { sel: '[data-tour="x-edit"]', title: 'Scheda dell\'esercizio', body: 'Clicca un esercizio nell\'elenco: qui cambi nome, categoria, tipo (serie e ripetizioni di partenza), muscoli principali e sinergisti, specializzazioni, monolaterale e link al video. Le modifiche sono automatiche.' },
  { sel: '[data-tour="x-io"]', title: 'Esporta e importa', body: 'Salva la libreria in un file .json e ricaricala su un altro computer. Se ci sono modifiche non ancora esportate, ti avviso qui sotto.' },
  { sel: '[data-tour="x-img"]', title: 'Immagini degli esercizi', body: 'Aggiungi le immagini che hai, anche una cartella intera: il programma le abbina ai nomi, le riduce a pochi KB e le mostra nella tabella, nelle schede e nel PDF del paziente. Restano solo su questo dispositivo. Con l\'interruttore le nascondi, con «Togli tutte» torni a come era prima.' },
  { title: 'Eliminare o nascondere', body: 'Un esercizio tuo si elimina; uno di base si nasconde (e si può rimostrare con la casella in fondo all\'elenco). Le schede già fatte non cambiano mai.' },
];
TOURS.client = [
  { title: 'Vista paziente', body: 'Qui prepari ciò che riceve la persona: pulita, senza appunti privati.' },
  { sel: '.client-opts', title: 'Cosa mostrare', body: 'Scegli se includere la parte generale, le colonne della tabella (anche le immagini degli esercizi, se le hai aggiunte) e le settimane da includere. L\'anteprima a destra si aggiorna subito.' },
  { sel: '[data-tour="c-pdf"]', title: 'Scarica il PDF', body: 'Crea il PDF pronto da consegnare. Con «Copia testo» ottieni invece la scheda formattata per WhatsApp.' },
];
// nel programma unico le modifiche alla libreria restano da sole nel programma: il testo cambia
if (EMBED) {
  const io = TOURS.exercises.find((x) => x.sel === '[data-tour="x-io"]');
  if (io) io.body = 'Salva la libreria in un file .json per passarla a un collega o tenerne una copia. Le modifiche che fai restano già nel programma.';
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
      if (el) { const r = el.getBoundingClientRect(); setRect({ top: r.top, left: r.left, width: r.width, height: r.height }); }
    };
    window.addEventListener('resize', on); window.addEventListener('scroll', on, true);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('scroll', on, true); };
  }, [i]);

  useLayoutEffect(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const w = Math.min(340, vw - 24);
    const h = popRef.current ? popRef.current.offsetHeight : 200;
    if (!rect) { setPos({ top: Math.max(12, (vh - h) / 2), left: (vw - w) / 2, w }); return; }
    let top = rect.top + rect.height + 12;
    if (top + h > vh - 12) top = rect.top - h - 12;
    if (top < 12) top = Math.min(vh - h - 12, Math.max(12, rect.top + 12));
    let left = rect.left + rect.width / 2 - w / 2;
    left = Math.max(12, Math.min(left, vw - w - 12));
    setPos({ top, left, w });
  }, [rect, i]);

  const close = () => { tourMark(name); onClose(); };
  const last = i === steps.length - 1;
  // Scorciatoie: si ascoltano in fase di cattura e si fermano qui, così Esc chiude solo la guida (non la finestra sotto)
  const kRef = useRef(null);
  kRef.current = (e) => {
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { stop(); close(); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { stop(); if (last) close(); else setI(i + 1); }
    else if (e.key === 'ArrowLeft' && i > 0) { stop(); setI(i - 1); }
  };
  useEffect(() => {
    const f = (e) => kRef.current(e);
    window.addEventListener('keydown', f, true);
    return () => window.removeEventListener('keydown', f, true);
  }, []);

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Guida">
      <div className="tour-shade" style={rect ? undefined : { background: 'rgba(15,23,32,.55)' }} onClick={close} />
      {rect && <div className="tour-hole" style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }} />}
      <div className="tour-pop" ref={popRef} style={{ top: pos.top, left: pos.left, width: pos.w }}>
        <div className="tour-step">Passo {i + 1} di {steps.length}</div>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-foot">
          <button type="button" className="link" onClick={close}>Salta la guida</button>
          <span className="sp" />
          {i > 0 && <button type="button" className="btn" onClick={() => setI(i - 1)}>Indietro</button>}
          <button type="button" className="btn primary" autoFocus onClick={() => (last ? close() : setI(i + 1))}>{last ? 'Inizia' : 'Avanti'}</button>
        </div>
      </div>
    </div>
  );
}

