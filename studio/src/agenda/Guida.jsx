// Guida dell'agenda, dentro il programma (la stessa, più estesa, è in docs/GUIDA-AGENDA.md): come funziona, come collegare
// Google Calendar dentro Claude (nessuna chiave) e fuori da Claude (ID client di Google, passo passo), come far prenotare i
// pazienti da soli e cosa succede ai dati. Pensata per chi usa il programma, non solo per chi l'ha scritto.
import React, { useState } from 'react';
import { Ic, Modal, cx } from '../ui.jsx';
import { inClaude } from './gcal.js';

const SECS = [
  ['start', 'Come funziona'],
  ['claude', 'Google Calendar dentro Claude'],
  ['google', 'Google Calendar sul tuo sito (ID client)'],
  ['booking', 'Prenotazioni dei pazienti'],
  ['privacy', 'Privacy'],
];

export function GuidaAgenda({ section, g, onClose, onSettings }) {
  const [sec, setSec] = useState(SECS.some((s) => s[0] === section) ? section : 'start');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return (
    <Modal
      title="Guida dell’agenda"
      wide
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onSettings}>
            <Ic n="gear" s={14} /> Impostazioni dell’agenda
          </button>
          <span className="sp" />
          <button type="button" className="btn primary" onClick={onClose}>
            Chiudi
          </button>
        </>
      }
    >
      <div className="gd" data-guide-agenda>
        <nav className="gd-nav" aria-label="Argomenti">
          {SECS.map(([k, l]) => (
            <button
              type="button"
              key={k}
              className={cx('gd-n', sec === k && 'on')}
              onClick={() => setSec(k)}
              data-gd={k}
            >
              {l}
            </button>
          ))}
        </nav>
        <article className="gd-b">
          {sec === 'start' && (
            <>
              <h3>L’agenda in breve</h3>
              <ul>
                <li>
                  La <b>settimana</b> è come in Google Calendar: gli orari di ogni studio si vedono in trasparenza, con
                  il loro colore. <b>Clicca un orario libero</b> per fissare una visita; <b>trascina</b> un appuntamento
                  per spostarlo (il bordo in basso cambia la durata). Ci sono anche le viste Giorno, Mese ed Elenco.
                </li>
                <li>
                  <b>Nuovo appuntamento</b>: scegli il paziente e il programma propone da solo il tipo (prima visita o
                  controllo), lo studio scritto nell’anamnesi e i <b>primi orari liberi</b> negli orari di quello
                  studio, senza sovrapporsi agli altri appuntamenti. Per un controllo parte dalle settimane scelte dopo
                  l’ultima visita. Dopo il salvataggio trovi la conferma pronta da mandare su WhatsApp.
                </li>
                <li>
                  A sinistra: <b>Domani</b> (promemoria su WhatsApp con un clic), <b>Da fissare</b> (pazienti in corso
                  senza appuntamenti e con l’ultima visita lontana), <b>Da collegare</b> (prenotazioni arrivate in
                  Google Calendar che non riconosco).
                </li>
                <li>
                  Nella <b>cartella del paziente</b> vedi il prossimo appuntamento e «Fissa appuntamento»; nell’elenco
                  dei pazienti la data del prossimo.
                </li>
                <li>
                  Clic su un appuntamento: stato (fatto, non presentato, annullato), modifica, promemoria, «Fissa il
                  prossimo».
                </li>
                <li>
                  Tasti: <kbd>T</kbd> oggi · <kbd>G</kbd> giorno · <kbd>S</kbd> settimana · <kbd>M</kbd> mese ·{' '}
                  <kbd>E</kbd> elenco · <kbd>←</kbd> <kbd>→</kbd> avanti e indietro · <kbd>N</kbd> nuovo appuntamento.
                </li>
              </ul>
              <h3>Prima di iniziare</h3>
              <ol>
                <li>
                  Nel <b>Profilo</b> scrivi i tuoi studi con i <b>giorni e gli orari</b> in cui ricevi (se avevi scritto
                  un promemoria tipo «martedì 9-18, giovedì 8-21», il programma lo legge e te lo propone).
                </li>
                <li>
                  Nelle <b>Impostazioni dell’agenda</b> (rotella in alto) controlla i tipi di visita e la loro durata.
                </li>
                <li>
                  Collega <b>Google Calendar</b> (facoltativo): dentro Claude basta un clic, sul tuo sito serve un ID
                  client gratuito (vedi le guide qui a sinistra).
                </li>
              </ol>
              <p className="hint">
                Senza Google l’agenda funziona lo stesso, sul dispositivo, e puoi esportare un periodo in un file .ics
                per qualsiasi calendario.
              </p>
            </>
          )}

          {sec === 'claude' && (
            <>
              <h3>Collegare Google Calendar quando usi il programma dentro Claude</h3>
              <p>
                Non servono chiavi né configurazioni: il programma usa il <b>connettore Google Calendar</b> del tuo
                account claude.ai. Ogni persona che lo apre dal proprio account usa il proprio calendario.
              </p>
              <ol>
                <li>
                  In <b>claude.ai</b> apri <b>Impostazioni → Connettori</b>, cerca <b>Google Calendar</b> e collegalo
                  con l’account Google in cui tieni le visite.
                </li>
                <li>
                  Torna nell’<b>Agenda</b> e premi <b>«Collega Google Calendar»</b> in alto. La prima volta Claude ti
                  chiede il permesso di usare Google Calendar in questo programma: consenti.
                </li>
                <li>
                  Il programma abbina da solo i calendari agli studi quando i nomi si somigliano (es. studio «Centro» ↔
                  calendario «Visite - Centro»). Controlla in <b>Impostazioni → Google Calendar</b>: per ogni studio
                  scegli il suo calendario; gli altri appuntamenti vanno nel calendario principale.
                </li>
              </ol>
              <h4>Cosa succede dopo</h4>
              <ul>
                <li>
                  Le visite fissate nel programma vanno nel <b>calendario dello studio</b> (se lasci la spunta «Aggiungi
                  a Google Calendar»).
                </li>
                <li>
                  Gli eventi di quei calendari con <b>cognome e nome di un paziente</b> nel titolo (in qualunque ordine)
                  o con la sua <b>email</b> fra gli invitati diventano suoi appuntamenti: così arrivano anche le
                  prenotazioni online o quelle della segreteria.
                </li>
                <li>
                  Se sposti un appuntamento in Google Calendar (anche dal telefono), si sposta anche qui; se lo cancelli
                  lì, qui te lo segnalo.
                </li>
                <li>
                  Se Google non risponde, la modifica resta «da sincronizzare»: la mandi con «Sincronizza ora», a
                  sinistra.
                </li>
                <li>
                  Un calendario che puoi solo leggere (es. quello di un centro dove lavori) si legge ma non si modifica.
                </li>
              </ul>
              {g && g.status === 'not_connected' && (
                <p className="callout warn">
                  Adesso il connettore Google Calendar non risulta collegato al tuo account claude.ai.
                </p>
              )}
            </>
          )}

          {sec === 'google' && (
            <>
              <h3>Collegare Google Calendar quando il programma è sul tuo sito</h3>
              <p>
                Fuori da Claude il programma chiede a Google il permesso direttamente dal browser. Per questo serve un{' '}
                <b>«ID client»</b> di Google: è gratuito, si crea una volta sola e non è una password (identifica il
                programma, non te). Il <b>sito deve essere in https</b> (per le prove va bene http://localhost).
              </p>
              <ol>
                <li>
                  Vai su <b>console.cloud.google.com</b> con il tuo account Google e crea un progetto (es. «Agenda
                  studio»).
                </li>
                <li>
                  In <b>API e servizi → Libreria</b> cerca <b>Google Calendar API</b> e premi <b>Abilita</b>.
                </li>
                <li>
                  Apri <b>Google Auth Platform</b> (la vecchia «Schermata consenso OAuth») e premi <b>Inizia</b>: nome
                  dell’app (es. «Agenda studio») e la tua email di assistenza.
                  <br />
                  <b>Pubblico (Audience)</b>:
                  <ul>
                    <li>
                      <b>Personale</b>, se la console lo propone: vale solo per il tuo account, senza verifica né
                      avvisi. È la scelta più semplice se il programma lo usi solo tu. Attenzione: non si cambia più.
                    </li>
                    <li>
                      Altrimenti <b>Esterno</b>, lasciato in <b>Test</b>, e aggiungi il tuo indirizzo fra gli{' '}
                      <b>utenti di prova</b> (fino a 100). Google mostra l’avviso «app non verificata» (è normale:
                      Avanzate → continua) e ti richiede il permesso ogni 7 giorni.
                    </li>
                  </ul>
                </li>
                <li>
                  In <b>Accesso ai dati (Data Access)</b> aggiungi questi due ambiti:
                  <code className="gd-code">https://www.googleapis.com/auth/calendar.events</code>
                  <code className="gd-code">https://www.googleapis.com/auth/calendar.calendarlist.readonly</code>
                  Il primo serve a leggere e scrivere gli appuntamenti, il secondo a vedere l’elenco dei tuoi calendari.
                </li>
                <li>
                  In <b>Client</b> premi <b>Crea client</b>, tipo <b>Applicazione web</b>. In{' '}
                  <b>Origini JavaScript autorizzate</b> aggiungi l’indirizzo del sito del programma, senza nulla dopo il
                  dominio:
                  <code className="gd-code" data-gd-origin>
                    {origin}
                  </code>
                  Premi <b>Crea</b> e copia l’<b>ID client</b> (finisce con <i>.apps.googleusercontent.com</i>). Il
                  «client secret» non serve.
                </li>
                <li>
                  Nel programma: <b>Agenda → Impostazioni → Google Calendar</b>, incolla l’ID client, premi{' '}
                  <b>«Prepara l’accesso con Google»</b> e poi <b>«Accedi con Google»</b>.
                </li>
              </ol>
              <p className="hint">
                L’accesso dura circa un’ora; quando scade il programma ti chiede di premere di nuovo «Accedi con
                Google». Il permesso resta solo nella memoria della pagina, mai salvato. Le modifiche nella console
                possono metterci qualche minuto a valere. I nomi delle voci nella console possono cambiare un po’ se è
                in italiano.
              </p>
              <h4>Se dai il programma ad altri professionisti</h4>
              <ul>
                <li>
                  <b>Ognuno il suo ID client</b> (pubblico «Personale»), con l’indirizzo del sito fra le origini: lo
                  incolla nelle impostazioni. Nessuna verifica di Google.
                </li>
                <li>
                  <b>Un solo ID client per tutti</b> (pubblico «Esterno», pubblicato «In produzione»): Google chiede la
                  verifica dell’app per gli ambiti del calendario (di solito alcuni giorni lavorativi). Poi puoi
                  preimpostarlo compilando la versione da dare con{' '}
                  <code>GCAL_CLIENT_ID=…apps.googleusercontent.com npm run build:vendita</code>.
                </li>
              </ul>
              {inClaude() && (
                <p className="hint">
                  Adesso stai usando il programma dentro Claude: qui non serve, vale la guida «Google Calendar dentro
                  Claude».
                </p>
              )}
            </>
          )}

          {sec === 'booking' && (
            <>
              <h3>Far prenotare i pazienti da soli</h3>
              <p>
                Il programma lavora nel tuo browser, quindi la pagina dove prenotano i pazienti è fuori: basta che le
                prenotazioni arrivino nel tuo <b>Google Calendar</b>, e l’agenda le collega alle cartelle.
              </p>
              <h4>Con Google Calendar (gratis)</h4>
              <ol>
                <li>
                  In Google Calendar premi <b>Crea → Pianificazione appuntamenti</b> (Appointment schedule): durata (es.
                  30 minuti per i controlli), giorni e orari di disponibilità (gli orari dello studio), luogo o
                  videochiamata, i dati da chiedere (nome, email, telefono).
                </li>
                <li>
                  Salva, apri la <b>pagina di prenotazione</b> e copia il suo link.
                </li>
                <li>
                  Incollalo in <b>Agenda → Impostazioni → Messaggi → «Link della tua pagina di prenotazione»</b>.
                </li>
              </ol>
              <p className="hint">
                Con un account Google personale è gratis una pagina di prenotazione, con prenotazioni illimitate, nel
                calendario principale (che l’agenda legge già). Più pagine (una per studio o per tipo di visita),
                promemoria via email e verifica dell’email sono funzioni a pagamento (Google Workspace o Google One
                Premium).
              </p>
              <h4>Con la tua pagina o un altro servizio</h4>
              <p>
                Va bene qualsiasi pagina (il tuo sito, uno script, un servizio di prenotazione) che scriva nel tuo
                Google Calendar. Perché l’agenda riconosca il paziente, l’evento deve avere nel titolo cognome e nome
                (in qualunque ordine) oppure la sua email fra gli invitati.
              </p>
              <h4>Nell’agenda</h4>
              <ul>
                <li>
                  Le prenotazioni riconosciute diventano appuntamenti del paziente, con il suo studio e il tipo di
                  visita (dal titolo: «prima visita», «controllo»).
                </li>
                <li>
                  Quelle che non riconosco finiscono in <b>«Da collegare»</b>: scegli il paziente oppure crea la
                  cartella con un clic, oppure «Non è un paziente».
                </li>
                <li>
                  Nella lista <b>«Da fissare»</b> l’icona del link prepara su WhatsApp il messaggio con il link per
                  prenotare.
                </li>
                <li>
                  Promemoria: dalla lista <b>«Domani»</b> su WhatsApp, oppure con la spunta «Manda l’invito al
                  paziente», così Google gli manda l’invito via email e lo avvisa se sposti.
                </li>
              </ul>
            </>
          )}

          {sec === 'privacy' && (
            <>
              <h3>Dove vanno i dati</h3>
              <ul>
                <li>
                  Gli appuntamenti (paziente, giorno, ora, note) stanno <b>sul tuo dispositivo</b> e nelle{' '}
                  <b>copie protette da password</b>, come le cartelle. Mai nello spazio del programma.
                </li>
                <li>
                  A Google Calendar vanno solo <b>titolo, giorno, ora e luogo</b>. Nel titolo puoi scegliere nome e
                  cognome, le sole iniziali o il solo tipo di visita (Impostazioni → Google Calendar).{' '}
                  <b>Note, misure, anamnesi e piani non vanno mai</b> a Google.
                </li>
                <li>Gli eventi letti da Google restano solo nella memoria della pagina finché è aperta.</li>
                <li>
                  Dentro Claude il calendario si usa con il connettore del tuo account claude.ai; sul tuo sito,
                  direttamente fra il browser e Google.
                </li>
                <li>WhatsApp: il programma prepara il testo, lo mandi tu. Niente dati sulla salute nel messaggio.</li>
                <li>
                  L’invito via email parte solo se lo scegli e se nell’anamnesi c’è l’email del paziente (con il suo
                  consenso).
                </li>
              </ul>
              <p className="hint">
                Il titolare del trattamento sei tu. Un account Google Workspace ha l’accordo sul trattamento dei dati;
                con un Gmail personale verifica con il tuo consulente privacy (e valuta le sole iniziali nel titolo).
                Promemoria, non un parere legale.
              </p>
            </>
          )}
        </article>
      </div>
    </Modal>
  );
}
