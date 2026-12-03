# Guida dell’agenda e di Google Calendar

Per chi usa Software Coach (e per chi lo installa per altri professionisti). La stessa guida, più breve, è dentro il programma: **Agenda → (i) Guida**.

1. [L’agenda in breve](#1-lagenda-in-breve)
2. [Collegare Google Calendar dentro Claude](#2-collegare-google-calendar-dentro-claude)
3. [Collegare Google Calendar quando il programma è sul tuo sito (ID client)](#3-collegare-google-calendar-quando-il-programma-è-sul-tuo-sito-id-client)
4. [Far prenotare i pazienti da soli](#4-far-prenotare-i-pazienti-da-soli)
5. [Privacy](#5-privacy)
6. [Per chi sviluppa](#6-per-chi-sviluppa)

## 1. L’agenda in breve

- **Settimana come in Google Calendar** (anche Giorno, Mese, Elenco). Gli orari in cui ricevi in ogni studio si vedono in trasparenza, con il colore dello studio. Clicca un orario libero per fissare una visita; trascina un appuntamento per spostarlo (il bordo in basso cambia la durata); «Annulla» nell’avviso lo rimette com’era.
- **Nuovo appuntamento**: scegli il paziente e il programma propone da solo:
  - il tipo di visita: «Prima visita» per chi non ha ancora visite o piani, altrimenti «Visita di controllo» (tipi e durate si cambiano nelle impostazioni);
  - lo studio scritto nell’anamnesi del paziente;
  - i **primi orari liberi** negli orari di quello studio, senza sovrapporsi agli altri appuntamenti (anche quelli letti da Google); per un controllo parte dalle settimane scelte dopo l’ultima visita (di serie 4);
  - dopo il salvataggio, la **conferma** pronta da mandare su WhatsApp (o da copiare).
- A sinistra: **Domani** (promemoria su WhatsApp con un clic), **Da fissare** (pazienti in corso senza appuntamenti e con l’ultima visita lontana: «Fissa» apre la finestra con tutto già scelto), **Da collegare** (prenotazioni arrivate in Google che il programma non riconosce), **Da sincronizzare** (modifiche non ancora arrivate a Google).
- Nella **cartella del paziente**: il prossimo appuntamento e «Fissa appuntamento»; nell’elenco dei pazienti, la data del prossimo.
- Clic su un appuntamento: stato (in programma, fatto, non presentato, annullato), modifica, promemoria, «Fissa il prossimo».
- Tasti: `T` oggi · `G` giorno · `S` settimana · `M` mese · `E` elenco · `←` `→` avanti e indietro · `N` nuovo appuntamento.

**Prima di iniziare**

1. Nel **Profilo**, per ogni studio, scrivi **giorni e orari** in cui ricevi. Se avevi già scritto un promemoria («martedì 9-18, giovedì 8-21»), il programma lo legge e lo usa; con «Usa questi orari» lo trasformi in orari veri e propri. Dal pallino colorato scegli il colore dello studio.
2. Nelle **Impostazioni dell’agenda** (rotella in alto) controlla tipi di visita e durate, i testi dei messaggi e, se ce l’hai, il link della tua pagina di prenotazione.
3. Collega **Google Calendar** (facoltativo): capitolo 2 o 3.

Senza Google l’agenda funziona lo stesso sul tuo dispositivo, e «Esporta questo periodo in un file .ics» porta gli appuntamenti in qualsiasi calendario.

## 2. Collegare Google Calendar dentro Claude

Non servono chiavi: il programma usa il **connettore Google Calendar** dell’account claude.ai di chi lo apre. Ogni professionista usa il proprio calendario.

1. In **claude.ai** apri **Impostazioni → Connettori**, cerca **Google Calendar** e collegalo con l’account Google in cui tieni le visite.
2. Nel programma apri **Agenda** e premi **«Collega Google Calendar»**. La prima volta Claude chiede il permesso di usare Google Calendar in questo programma: consenti.
3. Il programma abbina da solo i calendari agli studi quando i nomi si somigliano (studio «Centro» ↔ calendario «Visite - Centro»; vale anche una parola dell’indirizzo o della nota). Controlla in **Impostazioni → Google Calendar**: per ogni studio scegli il suo calendario; gli altri appuntamenti vanno nel calendario principale. Lì scegli anche quali altri calendari mostrare in grigio come «altri impegni».

Cosa succede dopo:

- le visite fissate nel programma vanno nel calendario dello studio (spunta «Aggiungi a Google Calendar»);
- gli eventi dei calendari degli studi con **cognome e nome di un paziente** nel titolo (in qualunque ordine) o con la sua **email** fra gli invitati diventano suoi appuntamenti: così arrivano anche le prenotazioni online o quelle della segreteria;
- se sposti un appuntamento in Google Calendar (anche dal telefono) si sposta anche qui; se lo cancelli lì, il programma lo segnala;
- se Google non risponde, la modifica resta «da sincronizzare» e la mandi con **«Sincronizza ora»** (mai da sola: un secondo tentativo automatico potrebbe creare un doppione);
- un calendario che puoi solo leggere (es. quello di un centro dove lavori) si legge ma non si modifica.

## 3. Collegare Google Calendar quando il programma è sul tuo sito (ID client)

Fuori da Claude il programma chiede il permesso a Google direttamente dal browser (Google Identity Services). Serve un **ID client** di Google: è gratuito, si crea una volta e non è una password (identifica il programma, non la persona). Il **sito deve essere in https** (per le prove va bene `http://localhost`).

1. Vai su **console.cloud.google.com** con il tuo account Google e crea un progetto (es. «Agenda studio»).
2. In **API e servizi → Libreria** cerca **Google Calendar API** e premi **Abilita**.
3. Apri **Google Auth Platform** (la vecchia «Schermata consenso OAuth») e premi **Inizia**: nome dell’app (es. «Agenda studio») ed email di assistenza. Poi il **pubblico (Audience)**:
   - **Personale**, se la console lo propone: vale solo per l’account che crea l’app, senza verifica, senza limite di utenti e senza avviso «app non verificata». È la scelta più semplice per un solo professionista. Non si può cambiare dopo.
   - Altrimenti **Esterno** lasciato **in Test**, con il tuo indirizzo fra gli **utenti di prova** (fino a 100). Google mostra un avviso prima del permesso (l’app non è verificata: Avanzate → continua) e il permesso scade dopo 7 giorni, quindi ogni tanto te lo richiede.
4. In **Accesso ai dati (Data Access)** aggiungi gli ambiti:
   - `https://www.googleapis.com/auth/calendar.events` (leggere e modificare gli eventi dei tuoi calendari);
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly` (vedere l’elenco dei tuoi calendari).
5. In **Client** premi **Crea client**, tipo **Applicazione web**. In **Origini JavaScript autorizzate** aggiungi l’indirizzo del sito del programma, solo `https://dominio` senza percorso (il programma lo mostra in Impostazioni → Google Calendar). Premi **Crea** e copia l’**ID client** (finisce con `.apps.googleusercontent.com`). Il «client secret» non serve.
6. Nel programma: **Agenda → Impostazioni → Google Calendar**, incolla l’ID client, premi **«Prepara l’accesso con Google»** e poi **«Accedi con Google»**.

Il permesso di Google dura circa un’ora e resta solo nella memoria della pagina (mai salvato); quando scade il programma chiede di premere di nuovo «Accedi con Google». Le modifiche fatte nella console possono metterci da qualche minuto a qualche ora a valere. Se la console è in italiano, i nomi delle voci possono essere un po’ diversi.

**Se distribuisci il programma ad altri professionisti**

- **Ognuno il suo ID client** (pubblico «Personale») con l’indirizzo del sito fra le origini, incollato nelle impostazioni: nessuna verifica di Google.
- **Un solo ID client per tutti** (pubblico «Esterno», pubblicato «In produzione»): gli ambiti del calendario sono «sensibili», quindi Google chiede la verifica dell’app (di solito alcuni giorni lavorativi); fino ad allora vale il limite di 100 utenti. Una volta pronto, si preimposta compilando la versione da dare con `GCAL_CLIENT_ID=…apps.googleusercontent.com npm run build:vendita` (nessuno dovrà incollarlo).

## 4. Far prenotare i pazienti da soli

Il programma lavora nel browser, quindi la pagina dove prenotano i pazienti è fuori: basta che le prenotazioni finiscano nel tuo Google Calendar, e l’agenda le collega alle cartelle.

**Con Google Calendar (gratis)**

1. In Google Calendar premi **Crea → Pianificazione appuntamenti** (Appointment schedule): durata (es. 30 minuti per i controlli), giorni e orari di disponibilità, luogo o videochiamata, dati da chiedere (nome, email, telefono).
2. Salva, apri la **pagina di prenotazione** e copia il link.
3. Incollalo in **Agenda → Impostazioni → Messaggi → «Link della tua pagina di prenotazione»**.

Con un account personale si crea gratis una pagina di prenotazione, con prenotazioni illimitate, nel calendario principale (che l’agenda legge già). Più pagine (una per studio o per tipo di visita), promemoria via email e verifica dell’email sono funzioni a pagamento (Google Workspace o Google One Premium).

**Con la tua pagina o un altro servizio**: va bene qualsiasi pagina (sito, script, servizio di prenotazione) che scriva nel tuo Google Calendar. Perché l’agenda riconosca il paziente, l’evento deve avere nel titolo cognome e nome (in qualunque ordine) oppure la sua email fra gli invitati.

**Nell’agenda**

- le prenotazioni riconosciute diventano appuntamenti del paziente, con studio (dal calendario) e tipo di visita (dal titolo: «prima visita», «controllo» o un tipo scritto da te);
- quelle che il programma non riconosce vanno in **«Da collegare»**: scegli il paziente, crea la cartella con un clic oppure «Non è un paziente» (resta come impegno in grigio). Nel calendario principale finiscono in «Da collegare» solo gli eventi che sembrano visite (tipo di visita nel titolo, oppure un invitato): gli impegni personali restano in grigio;
- nella lista **«Da fissare»** l’icona del link prepara su WhatsApp il messaggio con il link per prenotare;
- promemoria: dalla lista **«Domani»** su WhatsApp, oppure con la spunta «Manda l’invito al paziente»: Google gli manda l’invito via email e lo avvisa se sposti o annulli.

## 5. Privacy

- Gli appuntamenti (paziente, giorno, ora, note) stanno **sul dispositivo** (`studio.agenda.v1`) e nelle **copie protette da password**, come le cartelle; mai nello spazio del programma né nella copia della libreria.
- A Google Calendar vanno solo **titolo, giorno, ora e luogo** (e l’email del paziente se scegli di invitarlo). Nel titolo puoi scegliere cognome e nome, le sole iniziali o il solo tipo di visita (Impostazioni → Google Calendar). Note, misure, anamnesi e piani non vanno mai a Google.
- Gli eventi letti da Google restano solo nella memoria della pagina, finché è aperta.
- Dentro Claude il calendario si usa con il connettore dell’account claude.ai di chi usa il programma; sul tuo sito, direttamente fra il browser e Google. Il permesso di Google non viene salvato.
- WhatsApp: il programma prepara il testo, lo manda la persona. Nei testi niente dati sulla salute.
- Il titolare del trattamento è il professionista. Google Workspace ha l’accordo sul trattamento dei dati; con un Gmail personale va valutato con il consulente privacy (e si può scegliere di mettere le sole iniziali nel titolo). Promemoria, non un parere legale.

## 6. Per chi sviluppa

- Codice: `studio/src/Agenda.jsx` (pagina), `studio/src/agenda/Appuntamento.jsx` (finestra del nuovo appuntamento, aperta dal guscio), `studio/src/agenda/Impostazioni.jsx`, `studio/src/agenda/Guida.jsx`, `studio/src/agenda/Orari.jsx` (orari e colore degli studi, usati anche nel Profilo), `studio/src/agenda/sync.js` (collegamento, letture, abbinamenti, scritture), `studio/src/agenda/gcal.js` (connettore di Claude e API di Google con Google Identity Services), `studio/src/agenda.js` (calcoli puri).
- Manifest dell’artifact: capability `mcp` con `Google Calendar` (`list_calendars`, `list_events`, `get_event`, `create_event`, `update_event`, `delete_event`) oltre a Gmail.
- Prove: `test/agenda.test.mjs` (calcoli), `test/ui.studio-agenda.mjs` (pagina, finestra, Google simulato dentro e fuori da Claude).
