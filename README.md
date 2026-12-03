# Software Dieta

Versione web del file Excel «DIETA_modello»: si parte da un protocollo (o da un piano già fatto), si compone il piano alimentare del paziente (pasti, alternative, grammature, note), si vedono i totali nutrizionali e si esporta il PDF da consegnare. Funziona tutto nel browser: i dati restano nel browser di chi la usa e si possono esportare in file `.json`.

Stato: in uso nel lavoro quotidiano del suo autore; la versione da offrire ad altri professionisti si compila con `npm run build:vendita`.

Per chi sviluppa: [CLAUDE.md](CLAUDE.md) (cartelle, comandi, test, pubblicazione, dati e regole di privacy) e [docs/MAPPA.md](docs/MAPPA.md) (mappa per argomento: file, dati salvati, test).

## Cosa fa

- **Home («Nuova visita»)**: i protocolli di serie (9) e quelli propri (duplica, modifica, rinomina, elimina, riordina, esporta e importa) e le cartelle dei pazienti con i loro piani (un nuovo controllo parte dall'ultimo piano).
- **Vista Professionista**: parte generale, piano alimentare a blocchi (pasti, alternative, gruppi di scambio, elenchi di alimenti, testi, tabelle, interruzioni di pagina), note finali, riepilogo nutrizionale, varianti alimentari (senza lattosio, senza glutine, reflusso, FODMAP, chetogenica), annulla e ripeti.
- **Vista Paziente**: anteprima ed esportazione del PDF. Calorie e valori nutrizionali non compaiono, a meno che il professionista li attivi.
- **Vista Settimana**: piano settimanale (7 giorni × pasti) con alimenti specifici al posto dei gruppi di scambio, generato rispettando frequenze e grammature del protocollo, modificabile cella per cella, con PDF di una sola pagina.
- **Alimenti**: database (valori per 100 g, misure casalinghe, nome per ogni variante), modificabile, con esportazione e importazione.

## Software Coach: il programma unico

Dieta (questa cartella) e [schede di allenamento](schede-allenamento/README.md) si usano insieme dentro un solo programma, `studio/`, con una sola barra, un solo elenco di pazienti e una cartella per paziente che contiene piani alimentari e schede. `npm run build:studio` crea `dist-studio/`: `index.html` (il programma principale) più `diet/` e `train/` (le due parti, che il programma apre in riquadri; da sole funzionano esattamente come prima).

- **Primo avvio**: si scrivono nome, qualifica, studio e contatti; compaiono nei PDF di dieta e allenamento e sono scritti una volta sola. Nel codice non c'è nessun nome: chi usa il file vede solo i propri dati.
- **Pazienti**: anagrafica unica (`studio.patients.v1`); le due parti riconoscono la persona dal nome (cognome + nome, senza maiuscole né accenti). Rinominare un paziente aggiorna cartella dieta e schede. Ricerca con Ctrl/Cmd+K da ogni schermata; «Invio» su un nome nuovo propone di crearlo.
- **Libreria e dati separati** (`studio/src/data.js`): _libreria_ = protocolli, alimenti, esercizi (`LIB_KEYS`); _dati_ = profilo, anagrafica, cartelle dieta e schede, note precompilate e alternative pronte (`DATA_KEYS`). La libreria (con l'intestazione dei PDF) si salva anche nel programma, nello spazio privato dell'utente (`db`, `data/users/<id>/lib~…`, blocchi da 80000 caratteri, confronto a tre vie con conflitto da risolvere a mano: `studio/src/cloud.js`). I dati dei pazienti **non passano mai** dal programma: restano nel browser e nelle copie di sicurezza su file (`kind`: `data`, `library`, `full`, `patient`), con ripristino «unisci» o «sostituisci» e annullamento entro 48 ore.
- **Salvataggio dei file** (`downloads`): solo la pagina principale ha i permessi di Claude, quindi PDF e copie passano da `window.__studioHost.saveFile`.
- **Collegamento con le due parti**: il programma espone `window.__studioHost` (`saveFile`, `ready`, `openSettings`, `focusSearch`, `event`); ogni parte, aperta con `?embed=1`, espone `window.__studioApp.call(nome, …)` (dieta: `flush`, `chooser`, `open`, `next`, `foods`, `notes`, `alts`, `visible`, `guide`, `where`, `anamPdf`, `measReport`; allenamento: `flush`, `chooser`, `open`, `next`, `exercises`, `visible`, `guide`, `where`). I dati comuni sono nell'archivio del browser (`src/kv.js`: IndexedDB, stessa origine) e le parti seguono le modifiche fatte da fuori con `kv.onChange`.
- **Pubblicare come artifact**: `dist-studio/` (file `index.html`, `diet/…`, `train/…`) con i permessi `downloads`, `db` e `user`. Senza `db` o `user` tutto funziona lo stesso: la libreria resta nel browser e il programma lo dice nella finestra «Dati».
- **Immagini degli esercizi** (solo allenamento, `schede-allenamento/src/eximg.js`, `ExImg.jsx`): l'utente le aggiunge dal «Database esercizi» (file o cartella); il programma le abbina ai nomi (`matchFiles`, con i nomi inglesi di `exalias.js`), le riduce a miniature WebP da circa 280 px e al massimo ~14 KB e le tiene **solo sul dispositivo** in IndexedDB (`schede-img`). Non fanno parte di `LIB_KEYS`, `DATA_KEYS`, copie di sicurezza né sincronizzazione nel programma. Compaiono nell'elenco esercizi, nel selettore, nelle righe delle schede e, se `plan.clientView.showImages` non è `false` e l'interruttore generale (`schede.v1.imgs.on`) è acceso, nella vista cliente, nel PDF (JPEG da ~200 px, una volta sola per esercizio) e nella pagina stampabile. Senza immagini l'output è identico a prima. Il programma non include nessuna immagine: se l'ambiente non permette di mostrarle (`probeImages`), la funzione si spegne da sola.
- `npm run check` controlla anche `studio/src/` e `schede-allenamento/src/`.

## Comandi

Servono Node 20 o più recente e `npm install` la prima volta.

| Comando                    | Cosa fa                                                                                         |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm run build`            | compila in `dist/` (pdfmake incluso in `dist/vendor/`)                                          |
| `npm run build:cdn`        | compila in `dist-cdn/` (pdfmake da cdnjs: è la versione da pubblicare)                          |
| `npm run build:studio`     | compila il programma unico «Software Coach» in `dist-studio/` (vedi sotto)                      |
| `npm test`                 | compila (dieta, pacchetto da pubblicare, programma unico) e lancia tutti i test, circa 5 minuti |
| `npm test -- week ui.note` | solo i test il cui nome contiene una di queste parole                                           |
| `DIST=dist-cdn npm test`   | gli stessi test sul pacchetto da pubblicare                                                     |
| `npm run check`            | cerca nomi inutilizzati o mancanti in `src/`, `studio/src/` e `schede-allenamento/src/`         |
| `npm run format`           | riformatta tutto con Prettier (`npm run format:check` controlla soltanto)                       |

Per aprire l'app serve un piccolo server web sulla cartella compilata (i dati si caricano con `fetch`, quindi non funziona da `file://`), ad esempio `python3 -m http.server --directory dist`.
I test dell'interfaccia usano Chrome: se non è in `/usr/bin/google-chrome` indicare il percorso con `CHROME_PATH`.

## Com'è fatto

```
data/            le fonti dei dati (file leggibili, da modificare a mano)
  foods.json     alimenti: valori per 100 g, misure casalinghe, nome per variante
  protocols.json i 9 protocolli di serie: parte generale, piano a blocchi, note finali
  load.mjs       legge i due file da Node (test e strumenti)
src/
  app.jsx        avvio (boot) e composizione di stato e schermate
  app/           stato dell'applicazione, un file per argomento (hook React)
                 docstate (documento aperto, annulla/ripeti, salvataggio automatico) · protocols (libreria dei protocolli)
                 patients (cartelle dei pazienti) · weekplan (piano settimanale) · exports (PDF e file .json)
                 plans (funzioni pure su piani e protocolli) · toast (avvisi)
  ui/            componenti React: barra superiore, viste (proview, patientview, patientdoc, summary), blocchi, righe, home, finestre
    week/        la vista «Settimana»
  week/          il piano settimanale: funzioni pure, niente browser (generazione, statistiche, porzioni, database, PDF)
  engine.js      motore di calcolo del piano (funzioni pure)
  store.js       modifiche al documento (ops) e reducer con annulla/ripeti
  doc.js         da protocollo a documento · notes.js note precompilate
  pdf.js         PDF per il paziente · pdftheme.js colori comuni ai due PDF
  storage.js     chiavi e lettura/scrittura che non falliscono · kv.js archivio del browser (IndexedDB, o localStorage se manca) · dates.js e text.js piccoli aiuti
  registry.js    dati caricati all'avvio · styles.css stile
studio/src/      il programma unico «Studio» (guscio): pazienti, cartelle, anamnesi (anamnesi/), libreria, copie
schede-allenamento/  la parte allenamento: un programma in quattro passi (Programma, Sedute, Progressione, Consegna; vedi il suo README)
docs/MAPPA.md    mappa per argomento: file, dati salvati, test, privacy
tools/
  build.mjs      compilazione (esbuild) · build-studio.mjs programma unico · check.mjs controllo dei nomi · esplora-settimane.mjs prove a mano
test/            test automatici (vedi sotto)
```

### Flusso dei dati

All'avvio `boot()` (in `app.jsx`) scarica `data/foods.json` e `data/protocols.json`, li mette in `REG` (`registry.js`) e disegna l'app. pdfmake (da `vendor/` o da cdnjs) e i font (`data/poppins-vfs.json`) si scaricano solo quando si esporta un PDF. Dentro un artifact di Claude il salvataggio dei file passa dall'ambiente (`window.claude`), altrove è il normale download del browser.

### Il documento

Il piano aperto è un oggetto `doc` (creato da `docFromProtocol` in `doc.js`), con questi campi principali:
`{ id, title, protocolId, variant, patient: { name, date }, patientId, general[], plan[], notes: { blocks[] }, protoNotes[], nutriMeals, nutriTotal, portions, week }`.
`portions` dice come il paziente legge le quantità in grammi: assente = grammi, `'both'` = «80 g ≈ 1 pugno», `'eye'` = «1 pugno» (porzioni a occhio, `occhio.js`).
`general`, `plan` e `notes.blocks` sono elenchi di blocchi di tipo `meal` (pasto), `alts` (alternative con opzioni), `foods` (righe di alimenti), `exchange` (gruppo di scambio), `text`, `table`, `pagebreak`. Una riga di alimenti è `{ id, foodId, qty, unit }`.
Ogni modifica passa da `edit(ops.…)` (funzioni di `store.js` che cambiano una copia del documento); il motore (`engine.js`) calcola totali e valori nutrizionali sui grammi esatti.

### Dati nel browser

Tutto ciò che l'utente crea sta nell'archivio del browser (`src/kv.js`: IndexedDB, spostato da `localStorage` al primo avvio; resta sul dispositivo). Le chiavi sono elencate in `src/storage.js` e **non vanno rinominate**: i dati già salvati non verrebbero più ritrovati.

| Chiave                                                      | Contenuto                                                                                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `sd.doc.v1`                                                 | piano aperto                                                                                                                   |
| `sd.pat.v1` · `sd.pat.exported.v1`                          | cartelle dei pazienti · firma all'ultima esportazione                                                                          |
| `sd.prot.v1` · `sd.prot.order.v1` · `sd.prot.hidden.v1`     | protocolli propri · ordine · protocolli di serie nascosti                                                                      |
| `sd.foods.v1` · `sd.foods.seen.v1` · `sd.foods.exported.v1` | database alimenti modificato · ultima revisione di serie applicata · firma all'ultima esportazione                             |
| `sd.wdb.v1`                                                 | alimenti del piano settimanale                                                                                                 |
| `sd.notes.v1` · `sd.alts.v1`                                | note precompilate e alternative pronte create dall'utente                                                                      |
| `sd.prac.v1`                                                | intestazione del documento (nome, qualifica, contatti) quando la dieta gira da sola; nel programma unico vale `studio.prac.v1` |
| `sd.tip.v1` · `sd.tour.*`                                   | suggerimento «Come si usa» e guide a finestrelle già viste                                                                     |

La «firma» è un riassunto breve del contenuto: serve a segnalare che dall'ultima esportazione ci sono modifiche non ancora salvate in un file.

### Piano settimanale

`doc.week = { v: 1, seed, legend, meals, cells, schema, sig }`: `cells[idPasto][giorno]` è `{ o: opzione, lines: [...], edited }`. La generazione (`week/generate.js`) è una ricerca per ricottura simulata, riproducibile con lo stesso `seed`, che minimizza un costo (`week/cost.js`: frequenze, varietà, equilibrio) rispettando pasti e grammature del protocollo. `sig` serve a capire se il piano sottostante è cambiato dopo la generazione.

Ogni riga di una cella (`week/lines.js`):

| Campo | Significato                                                             |
| ----- | ----------------------------------------------------------------------- |
| `f`   | id dell'alimento nel database (serve per le calorie)                    |
| `n`   | nome mostrato                                                           |
| `q`   | quantità                                                                |
| `u`   | unità mostrata (`g`, `ml`, `porzione`…)                                 |
| `pu`  | grammi per unità                                                        |
| `t`   | testo libero (se `q` è vuoto)                                           |
| `gx`  | grammi usati per il calcolo se `q` è vuoto                              |
| `bx`  | id del gruppo di scambio d'origine                                      |
| `mx`  | id della porzione mista (es. metà pasta e metà pane)                    |
| `rf`  | quantità della porzione intera di quell'alimento, per le porzioni miste |

In una porzione mista la quota di una riga è `q / rf` e la somma delle quote è sempre 1; le quantità si arrotondano a 5 g (g e ml) o a 0,5 (altre unità).

## Test

I test sono in `test/` e si lanciano con `npm test`. `run_all.mjs` trova da solo ogni `*.mjs` (prima quelli senza browser, poi quelli `ui.*`) e stampa per ciascuno la riga di commento iniziale, che dice cosa verifica. Ogni test si può lanciare anche da solo: `node test/ui.note.mjs`.

- `engine.test`: totali e valori nutrizionali di ogni protocollo contro i valori calcolati dall'Excel (`xl.json`). Le differenze note sono elencate nel file stesso.
- `pdf.all`, `week.*`: PDF e piano settimanale per tutti i protocolli e le varianti, senza browser.
- `ui.*`: l'interfaccia in Chrome headless (Playwright). `harness.mjs` serve `dist/`, apre l'app con un piano «Rossi Mario» e dà gli strumenti per controllare (`ok`, `errors`, `close`). `ui.studio` prova il programma unico (serve `dist-studio/`): anamnesi, PDF ed Excel scaricati, copie di sicurezza, allenamento dentro lo Studio.
- `train-*`, `autoplan`, `exlib`, `lifts`: la parte allenamento (vedi `schede-allenamento/README.md`).
- I test leggono PDF ed Excel con strumenti del computer: `pdftotext` (poppler-utils), `soffice` (LibreOffice) con `python3` e `openpyxl`, `unzip`.

Prima di cambiare il codice senza cambiarne il comportamento, conviene lanciare `npm run check` (nomi inutilizzati o mancanti) e `npm test`.

## Installazione e uso senza connessione

La versione `dist/` è un'app installabile (PWA): ha un manifesto (`src/pwa/manifest.webmanifest`), le icone e un service worker (`src/pwa/sw.js`) che tiene in cache tutti i file, libreria dei PDF compresa. `tools/build.mjs` genera l'elenco dei file e cambia nome alla cache a ogni compilazione, così gli aggiornamenti arrivano da soli.

Per installarla serve servirla da `https://` oppure da `localhost`; poi nel browser si usa «Installa app» (icona nella barra dell'indirizzo, o menu → «Installa Software Dieta»). Una volta installata si apre dal desktop anche senza server e senza rete. L'indirizzo (e la porta, se è `localhost`) deve restare lo stesso: i dati sono legati a quell'indirizzo.
La versione `dist-cdn/` (pubblicata come artifact di Claude) non è installabile.

Salvataggio: ogni modifica si salva da sola nel browser dopo mezzo secondo e subito alla chiusura o al cambio di scheda; all'avvio si chiede al browser di non cancellare i dati (`navigator.storage.persist`) e, se il salvataggio non riesce, compare un avviso. Il browser resta comunque l'unico posto dei dati: per una copia di sicurezza si usano «Salva piano» e le esportazioni di pazienti e protocolli dalla home.

## Programma per Windows

`npm run build`, poi `npm i --no-save --platform=win32 --arch=x64 electron@33` e `node tools/build-desktop.mjs`: crea `dist-desktop/Software Dieta/` con `Software Dieta.exe` (Electron, codice in `tools/desktop/`). L'app gira in una finestra con tutti i file inclusi, senza rete né server; i dati restano nel profilo dell'utente.

## Pubblicazione

Per il programma unico la cartella è `dist-studio/` (vedi «Software Coach»). Per la sola dieta la cartella da pubblicare è `dist-cdn/` (`index.html` con stile e codice incorporati, più `data/`): va servita da un server web statico. `dist/` è la stessa cosa con pdfmake incluso in `vendor/`, per usarla senza connessione.

## Convenzioni

- Testi dell'interfaccia e commenti in italiano; ogni file inizia con un commento che dice a cosa serve.
- Il codice di calcolo (`engine.js`, `week/`, `app/plans.js`) è fatto di funzioni pure, senza browser: si prova in Node.
- Gli id dei blocchi e delle righe (`b…`, `r…`, `o…`) sono generati da `uid()` e non hanno significato.
- La formattazione di riferimento è Prettier (`.prettierrc.json`), ma oggi molti file non la rispettano (`npm run format:check`): non riformattare interi file dentro una modifica di funzionalità.
