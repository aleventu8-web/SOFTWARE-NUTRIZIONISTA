import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { store } from './store.js';

// Guida a finestrelle: ogni passo può puntare a un elemento (selettore CSS) oppure essere centrato.
export const TOURS = {
  home: [
    { title: 'Benvenuto nelle schede di allenamento', body: 'Una breve guida in 5 passi (30 secondi). Puoi saltarla e rivederla quando vuoi dal pulsante «Guida».' },
    { sel: '[data-tour="h-cliente"]', title: '1 · Cliente e data', body: 'Scrivi cognome, nome e data. Il file si chiamerà «SCHEDA - COGNOME NOME - AAAA MM». Usa nomi di fantasia: in questo prototipo i dati restano solo nel tuo browser.' },
    { sel: '[data-tour="h-setup"]', title: '2 · Impostazioni iniziali', body: 'Livello, numero di settimane, deload e scala RIR o RPE. Sono facoltative: si cambiano in ogni momento dentro la scheda, senza bloccare nulla.' },
    { sel: '[data-tour="h-proto"]', title: '3 · Protocollo', body: 'Scegli un protocollo (Uomo/Donna). Puoi rinominarli, duplicarli, riordinarli e aggiungerne di tuoi con l\'ultima casella «Aggiungi protocollo».' },
    { sel: '[data-tour="h-recenti"]', title: 'Clienti recenti', body: 'Le schede salvate compaiono qui, divise per cliente. «Ciclo successivo» riparte dall\'ultima scheda. Il salvataggio è automatico.' },
  ],
  editor: [
    { title: 'Ecco la tua scheda', body: 'Le settimane non sono scritte a mano: si generano dal protocollo, e ogni cella che modifichi tu resta segnata con un puntino arancione. Facciamo un giro veloce.' },
    { sel: '[data-tour="e-weeks"]', title: 'Settimane del mesociclo', body: 'Passa da una settimana all\'altra (anche il deload). «Mappa» mostra tutte le settimane affiancate per confrontarle.' },
    { sel: '[data-tour="e-sess"]', title: 'Sedute', body: 'Salta a una seduta o aggiungine una. Ogni seduta si può rinominare, duplicare, spostare ed eliminare dal suo menu.' },
    { sel: '[data-tour="e-ex"]', title: 'Esercizi e serie', body: 'Clicca su serie, ripetizioni, recupero e RIR per modificarli. Trascina la maniglia per riordinare o spostare in un\'altra seduta. Dal menu di ogni riga: sostituisci, note, superserie, elimina.' },
    { sel: '[data-tour="e-add"]', title: 'Aggiungere blocchi', body: 'Da qui inserisci un esercizio, una superserie, triserie o circuito, oppure un blocco di testo libero (riscaldamento, mobilità, regole).' },
    { sel: '[data-tour="e-side"]', title: 'Volume, parametri e testi', body: 'Volume: serie per muscolo con fasce modificabili (solo avvisi, mai blocchi). Parametri: struttura, profili di progressione, specializzazioni. Testi: prima pagina e note generali.' },
    { sel: '[data-tour="e-view"]', title: 'Vista Coach e Cliente', body: 'Coach mostra tutto, anche gli appunti privati. Cliente mostra la scheda pulita, pronta da scaricare per il PDF o da copiare per WhatsApp.' },
    { sel: '[data-tour="e-undo"]', title: 'Annulla e ripeti', body: 'Ogni modifica si può annullare (Ctrl+Z) e ripetere (Ctrl+Maiusc+Z). Se sbagli, niente paura.' },
  ],
};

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
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { last ? close() : setI(i + 1); }
      else if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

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

