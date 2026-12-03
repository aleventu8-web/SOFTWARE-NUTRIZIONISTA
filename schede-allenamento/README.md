# Programmi di allenamento

Versione web del modo di costruire le schede di allenamento (file Excel «SCHEDA»): si sceglie un protocollo (PPL, Upper/Lower, Full Body…) o si parte dalle impostazioni iniziali, si ottiene un programma diviso in schede (Scheda 1, 2… e scarico, ognuna con la sua durata in settimane o mesi; oppure settimana per settimana) e lo si consegna al paziente intero o una scheda alla volta (PDF, pagina stampabile, testo per WhatsApp).

I dati restano nel browser (salvataggio automatico) e si esportano in `.json`. Funziona da solo e dentro «Software Coach» (vedi il README nella cartella principale): in quel caso (`?embed=1`) il paziente, l'intestazione dei PDF e il salvataggio dei file arrivano dal programma unico.

## I quattro passi di un programma

Un programma aperto si costruisce sempre nello stesso ordine; i passi sono sotto la barra in alto (`src/app/Steps.jsx`).

| Passo              | File                                     | Cosa c'è                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------ | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 Programma**    | `ProgramPage.jsx`, `Program.jsx`         | paziente e data, schede e durata (nome, durata, date, «inviata»), impostazioni (livello, scala RIR/RPE, scarico, cambio degli esercizi e, a scomparsa, conteggio del volume, fasce per muscolo, stima della durata), testi iniziali del PDF (`General.jsx`)                                                                                                                                                       |
| **2 Sedute**       | `SessionsPage.jsx`, `editor/`            | sedute ed esercizi con Serie · Reps · Carico · Recupero · RIR/RPE, come una tabella (copia e incolla da Excel: `grid.jsx`); i valori scritti valgono per tutte le schede. Sotto ogni riga i dettagli (`editor/ExDetails.jsx`): tipo di progressione, carico con aumento a scheda, tempo esecutivo, tecnica di intensità, serie di riscaldamento, dettagli del cardio, esercizio diverso nelle ultime schede, note |
| **3 Progressione** | `ProgressPage.jsx`, `ProgressTable.jsx`  | tabella di tutti gli esercizi in tutte le schede (valori della progressione; arancione = scritto solo in quella scheda; clic su una cella per cambiarla), regole (tipi di progressione, specializzazioni, valori scritti a mano) e ogni scheda aperta per intero con la sua nota e il registro dei carichi                                                                                                        |
| **4 Consegna**     | `Client.jsx`, `clientpaged.js`, `pdf.js` | cosa consegnare (tutto o una scheda), cosa mostrare, anteprima a pagine A4 identica al PDF, PDF, pagina stampabile e testo per WhatsApp                                                                                                                                                                                                                                                                           |

Le variabili oltre a serie, ripetizioni, recupero e RIR/RPE sono in `src/vars.js` (lettura di quanto scritto, testo per il professionista e per il paziente): **carico** in kg o in % di 1RM con aumento a scheda, **tempo esecutivo** (es. 3-1-1-0), **tecniche di intensità** (drop set, rest-pause, piramidale crescente e decrescente, cluster, myo-reps, tenuta isometrica, ripetizioni parziali), **serie di riscaldamento** e, per il cardio, **zona, frequenza cardiaca, velocità, pendenza e intervalli**. Valgono per tutte le schede (proprietà dell'esercizio) o per una scheda sola (`over` della scheda). I programmi fatti prima non le hanno e restano identici (stessi PDF, stesse durate, stesso rosso delle modifiche).

## Comandi

Serve Node 20 o più recente e `npm install` la prima volta. Dalla radice del repository la compilazione usa le dipendenze della radice (`npm run build:studio` compila anche questa parte).

| Comando                                                                  | Cosa fa                                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `node build.mjs`                                                         | compila `src/` in `dist/index.html` (un solo file autonomo); con `--cdn` pdfmake viene da cdnjs              |
| `node tools/verify_fidelity.mjs`                                         | rigenera i 70 fogli dai protocolli e li confronta con gli originali (0 differenze attese)                    |
| `node tools/prova-apertura.mjs` · `prova-editor.mjs` · `prova-guida.mjs` | prove rapide in Chrome del programma compilato; gli screenshot vanno in `$SHOTS` o nella cartella temporanea |

## Com'è fatto

- `src/engine.js`: nucleo puro (modello del piano, progressione, volumi, azioni); `src/vars.js`: le variabili dell'esercizio oltre a serie, ripetizioni, recupero e RIR.
- `src/App.jsx`: stato, salvataggio e scelta tra Home e i quattro passi; le pagine dei passi sono nella tabella sopra.
- `src/editor/`: pezzi delle sedute (`SessionCard.jsx`, `ExRow.jsx`, `ExDetails.jsx`, `varFields.jsx` con i campi delle variabili, `common.jsx` con le parti comuni).
- `src/app/`: ciò che in `App.jsx` non è una schermata: storico annulla/ripeti (`history.js`), lettura dei file importati (`importers.js`), comandi dallo Studio (`embedApi.js`), guida alla prima apertura (`useTour.js`), aggiornamento dalle modifiche fatte fuori (`useStorageSync.js`), barra in alto, passi, finestre di dialogo e rete di sicurezza.
- Altre schermate: `Home.jsx` (protocolli e cartelle dei pazienti), `Sidebar.jsx` (colonna a destra e tipi di progressione), `Picker.jsx` (scelta dell'esercizio), `Exercises.jsx` (database esercizi), `Lifts.jsx` (registro carichi), `Tour.jsx` (guida).
- `data/`: protocolli, libreria di 384 esercizi, catene di progressione, copertina, fogli originali per la verifica di fedeltà (`plans_source.json`).
- `src/eximg.js`, `src/ExImg.jsx`, `src/exalias.js`: immagini degli esercizi. **Di serie** (dal 3/12/2026): 300 esercizi della libreria hanno un disegno vettoriale incluso nel programma (`data/eximg-lib.json`, scaricato a parte solo quando servono le immagini), con 2-3 fasi del movimento che si vedono in grande; fonti Workout Guide (Bryl Lim) ed Everkinetic, licenza CC BY-SA 4.0, crediti in [docs/CREDITI-IMMAGINI.md](../docs/CREDITI-IMMAGINI.md) e in fondo alle schede che le usano. **Proprie**: miniature leggere caricate da chi usa il programma, solo sul dispositivo (IndexedDB), abbinamento automatico ai nomi; vincono su quelle di serie. Interruttore generale, «Togli» e «Rimetti» per l'immagine di serie di un esercizio, «Togli tutte le immagini tue».
- `tools/`: `verify_fidelity.mjs` (verifica di fedeltà), `prova-*.mjs` (prove in Chrome con Playwright; i percorsi comuni sono in `_percorsi.mjs`).
- `dist/index.html`: la parte allenamento da sola (pubblicata come artifact a sé); nel programma unico è `train/index.html`.

Mappa completa (file, dati salvati, test, regole): [docs/MAPPA.md](../docs/MAPPA.md), sezione «Allenamento».
