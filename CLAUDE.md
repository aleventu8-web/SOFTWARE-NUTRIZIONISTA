# Software Coach — istruzioni per il progetto

Punto di partenza per chiunque lavori sul codice, persone o assistenti. Qui c'è quello che serve per non sbagliare: dove sta cosa, come si compila, si prova e si pubblica, dove finiscono i dati e quali regole di privacy non si rompono. Il dettaglio per argomento (anamnesi, dieta, alimenti, allenamento, cartelle paziente, PDF) è in [docs/MAPPA.md](docs/MAPPA.md). La dieta è spiegata a fondo nel [README](README.md), l'allenamento in [schede-allenamento/README.md](schede-allenamento/README.md), il modo di proporre modifiche in [CONTRIBUTING.md](CONTRIBUTING.md).

## Cos'è

Un programma per chi fa nutrizione e allenamento: un solo archivio pazienti e, per ogni paziente, una cartella con anamnesi, controlli, misurazioni, piani alimentari e schede di allenamento. Nasce per uso del suo autore, Alessio Venturelli (biologo nutrizionista e personal trainer), e poi per essere offerto ad altri professionisti. Per questo **nel codice non c'è nessun nome, indirizzo o logo di chi lo usa**: nome, qualifica, studio e contatti li scrive chi usa il programma al primo avvio e compaiono nell'intestazione dei PDF. L'unico logo è quello del programma (freccia verde che sale): disegno vettoriale in `src/brand.js`, originali e SVG in `docs/logo/`; compare nel menu, al primo avvio e come icona delle pagine, mai nei PDF.

Funziona tutto nel browser, senza server proprio. I dati restano nel browser di chi lo usa (`localStorage`) e si salvano in file `.json`. Testi dell'interfaccia e commenti sono in italiano; ogni file di codice inizia con un commento che dice a cosa serve.

## Le tre applicazioni

Tre programmi a file singolo (HTML con stile e codice dentro, compilati con esbuild). Si usano da soli o insieme.

| Cartella              | Cos'è                                                                                                                                                                                        | Si compila con                        | Esce in                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------ |
| `src/` e `data/`      | **Dieta**: protocolli, piano alimentare, piano settimanale, lista della spesa, alimenti. Costruisce anche i PDF di anamnesi e relazione sull'andamento                                       | `npm run build` · `npm run build:cdn` | `dist/` · `dist-cdn/`                            |
| `schede-allenamento/` | **Allenamento**: protocolli, programmi divisi in schede con la loro durata, costruiti in quattro passi (Programma, Sedute, Progressione, Consegna), esercizi con carico, tempo, tecnica e cardio, volumi, registro carichi, immagini degli esercizi, PDF della scheda. Ha un suo `package.json`, ma dalla radice usa le dipendenze della radice | `node schede-allenamento/build.mjs`   | `schede-allenamento/dist/`                       |
| `studio/src/`         | **Guscio («Studio»)**: menu dal nome del programma, Profilo (dati e studi), elenco pazienti, cartella paziente, libreria, Marketing, Fatturato, copie di sicurezza. Contiene le altre due in riquadri | `npm run build:studio`                | `dist-studio/` (`index.html`, `diet/`, `train/`) |

`npm run build:studio` ricompila anche le altre due.

**Protocolli di serie: quelli di Alessio restano solo suoi.** `data/protocols.json` (dieta) e `schede-allenamento/data/protocols.json` (allenamento) sono i protocolli di Alessio: entrano solo nella sua versione (`build`, `build:cdn`, `build:studio`). I protocolli di esempio per tutti sono `data/protocols-esempio.json` e `schede-allenamento/data/esempio.json`. **La versione da dare o vendere ad altri si compila con `npm run build:vendita`** → `dist-studio-vendita/`: dieta con il solo esempio, allenamento con esempio e «Scheda vuota» (dal file dei protocolli restano solo i profili di progressione: plugin `senzaProtocolliPersonali` di `schede-allenamento/build.mjs`). Mai pubblicare `dist-studio/` per altri. Test `ui.vendita` (nessun protocollo di Alessio nei file della versione da vendere). Il resto: `test/` (test automatici), `tools/` (compilazione e controlli), `docs/` (mappa per argomento), `tools/desktop/` e `tools/build-desktop.mjs` (programma per Windows con Electron, facoltativo: vedi README). Le cartelle `dist*/` (anche `dist-studio-vendita/`, `dist-cdn-vendita/`, `schede-allenamento/dist-vendita/`) e `test/out/` sono generate e non vanno nel repository.

## Come si parlano il guscio e le due parti

- Il guscio apre dieta e allenamento in riquadri (`<iframe>`) con `diet/index.html?embed=1` e `train/index.html?embed=1`. In quella modalità (`EMBED`) le parti nascondono la propria barra e prendono paziente e intestazione dei PDF dal guscio.
- Stessa origine, stesso `localStorage`: i dati comuni li leggono e li scrivono tutti, e le parti seguono le modifiche fatte da fuori con l'evento `storage` (`schede-allenamento/src/app/useStorageSync.js`).
- Il guscio comanda le parti con `window.__studioApp.call(nome, …)`. Dieta: `flush chooser open next foods notes alts visible guide where settle anamPdf measReport`. Allenamento: `flush chooser open next exercises visible guide where settle`. `settle` è «Salva» chiesto dal guscio quando esci da un piano in sospeso (`studio/src/Uscita.jsx`). Le parti chiamano il guscio con `window.__studioHost` (`saveFile`, `ready`, `openSettings`, `focusSearch`, `event`). Codice: `studio/src/host.js`, `src/embed.js`, `src/app.jsx` (api della dieta), `schede-allenamento/src/embed.js`, `schede-allenamento/src/app/embedApi.js`.
- Il paziente è riconosciuto **dal nome** (cognome e nome, senza maiuscole né accenti). Rinominare nel guscio aggiorna cartella dieta e schede.
- **Solo il guscio ha `window.claude`** (permessi `downloads`, `db`, `user` quando gira come artifact di Claude). Tutti i file (PDF, Excel, copie) si salvano da `saveFile` del guscio; fuori da Claude è un normale download del browser.
- I PDF di dieta, anamnesi e relazione li costruisce la **dieta** (pdfmake) e li restituisce al guscio come file. L'Excel dell'anamnesi lo costruisce il guscio con `src/anamSheet.js`.
- **Moduli condivisi**: alcuni file di `src/` sono usati anche dagli altri due programmi con percorsi relativi (`../../src/…`). Il guscio importa `constraints`, `track`, `misure`, `anamSheet`, `energy`, `checkup`, `body`, `fuel`, `measCharts`, `zip`, `phases`, `trash`, `pdfcrypt`, `brand`; l'allenamento importa `constraints`, `lifts`, `variants`, `docfold`, `phases`, `trash`, `paginate` (vista Paziente a pagine A4 come il PDF, usata anche dalla dieta). Sono moduli puri: cambiarne uno cambia tutti i programmi che lo usano, quindi dopo averli toccati si rilancia l'intera suite. La dieta non importa mai da `studio/` né da `schede-allenamento/`.

## Comandi

Servono Node 20 o più recente e `npm install` la prima volta. Per aprire un risultato serve un piccolo server web sulla cartella (i dati si caricano con `fetch`, non funziona da `file://`): `python3 -m http.server --directory dist-studio`. Nelle versioni `dist-cdn/` e `dist-studio/` pdfmake si scarica da cdnjs, quindi l'esportazione dei PDF richiede la rete; `dist/` lo ha incluso e funziona anche senza.

| Comando                                                                              | Cosa fa                                                                                                                     |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `npm run build` · `build:cdn` · `build:studio`                                       | compila come nella tabella sopra                                                                                            |
| `npm run build:vendita`                                                              | versione per altri professionisti in `dist-studio-vendita/`, con i soli protocolli di esempio                               |
| `npm run check`                                                                      | nomi inutilizzati o mancanti in `src/`, `studio/src/` e `schede-allenamento/src/` (TypeScript usato solo come analizzatore) |
| `npm test`                                                                           | compila (`pretest`: `dist`, `dist-cdn`, `dist-studio`, `dist-studio-vendita`) e lancia tutti i test, circa 7 minuti         |
| `npm test -- anamnesi ui.studio`                                                     | solo i test il cui nome contiene una di queste parole                                                                       |
| `DIST=dist-cdn npm test`                                                             | i test dell'interfaccia della dieta sul pacchetto da pubblicare                                                             |
| `node test/ui.studio.mjs`                                                            | un singolo test (ogni file di `test/` è autonomo e dice in prima riga cosa verifica)                                        |
| `node schede-allenamento/tools/verify_fidelity.mjs`                                  | rigenera i 70 fogli dell'allenamento dai protocolli e li confronta con gli originali: **0 differenze** attese               |
| `node schede-allenamento/tools/prova-apertura.mjs` (e `prova-editor`, `prova-guida`) | prove rapide dell'allenamento da solo; servono `schede-allenamento/dist/` compilato                                         |

## Come si testa

1. **`npm run check`** dopo ogni modifica di codice: trova nomi mancanti (tipico dopo aver spostato codice) e inutilizzati.
2. **`npm test`** prima di ogni invio. Prima girano i test senza browser (calcoli, PDF, Excel, piano settimanale), poi quelli `ui.*` in Chrome headless (Playwright). Ogni test stampa `OK`/`FAIL` per controllo; `test/harness.mjs` avvia la dieta con un piano «Rossi Mario», `test/ui.studio.mjs` avvia lo Studio con un paziente di prova. I file generati (PDF, Excel) finiscono in `test/out/`.
3. **Dell'allenamento** oltre ai test `train-*.test`, `autoplan.test`, `exlib.test`, `lifts.test`: `verify_fidelity.mjs` (0 differenze) e le `prova-*.mjs`.
4. **Strumenti di sistema** che i test cercano nel computer: Chrome o Chromium (`CHROME_PATH` se non è in `/usr/bin/google-chrome`), `pdftotext` (poppler-utils) per leggere i PDF, `soffice` (LibreOffice) con `python3` e `openpyxl` per ricalcolare i fogli Excel, `unzip`. Se manca uno di questi il test relativo fallisce.
5. **GitHub Actions** (`.github/workflows/test.yml`) lancia `check` e `test` a ogni Pull Request e a ogni invio su `main`. Nel flusso devono essere installati gli strumenti del punto 4.
6. **Quando si sposta o si spezza codice senza cambiare il comportamento** non basta che i test passino: salvare (con uno script Playwright di prova) l'HTML e il `localStorage` di una sequenza di azioni prima e dopo, e confrontarli; per il codice spostato, confrontare le righe prima e dopo. Così è stata fatta la pulizia del 27 novembre 2026.

## Come si pubblica

**Artifact di Claude** (serve il tool `mcp__claude-artifacts__*`; l'artifact si chiama «Software Coach», slug `137cd3de-638a-44df-990f-63404eb2e88b`, se non risponde cercarlo per titolo con `list_artifacts`):

1. `npm run check` e `npm test` verdi, poi `npm run build:studio`.
2. `publish_files` in modalità `patch` con i soli file cambiati fra `dist-studio/index.html`, `dist-studio/diet/index.html`, `dist-studio/train/index.html` (percorsi pubblicati: `index.html`, `diet/index.html`, `train/index.html`) e, se sono cambiati alimenti o protocolli, `diet/data/foods.json` e `diet/data/protocols.json`. `base_version` = versione attuale (da `get_artifact`); non passare `shared_live`.
3. Capability dichiarate: `downloads`, `db`, `user` e `mcp` (solo il connettore `Gmail` con `send_message` e `create_draft`, per «Invia per email»). Senza `db` o `user` tutto funziona lo stesso: la libreria resta nel browser; senza `mcp` l'invio si fa con la bozza .eml.
4. **Regola del proprietario: ogni volta che si pubblica l'artifact si invia il codice anche a GitHub** (repository `aleventu8-web/SOFTWARE-NUTRIZIONISTA`), su un ramo e non su `main`.

**Senza Claude**: `dist-cdn/` (solo dieta) o `dist-studio/` (programma unico) su qualunque server web statico. `dist/` è la dieta con pdfmake incluso e service worker: si installa come app (PWA) da `https://` o `localhost`.

## Git

- Ramo di lavoro del programma unico: **`software-coach-unico`** (ha tutto: dieta, allenamento e `studio/`). `main` è rimasto indietro (23 novembre 2026, senza `studio/`); `feature/dev-workflow` è `main` più un commit «Aggiunge "serve" per lo sviluppo locale».
- Regole di [CONTRIBUTING.md](CONTRIBUTING.md): non si modifica `main` direttamente; ramo, `npm run check`, `npm test`, Pull Request; si unisce solo con test verdi e la revisione di un altro collaboratore.
- **Pull Request e unioni solo con il via libera esplicito del proprietario.**
- L'invio dei tag a GitHub dalla sandbox di Claude è rifiutato (HTTP 403): su GitHub ci sono i rami, non i tag.
- I messaggi di commit sono in italiano, brevi, e dicono cosa cambia per chi usa il programma (vedi `git log`).

## Dove stanno i dati

Tutto in `localStorage` (stessa origine per guscio, dieta e allenamento), tranne le immagini degli esercizi (IndexedDB `schede-img`) e le foto dei pazienti con i PDF archiviati nelle cartelle (IndexedDB `studio-media`), solo sul dispositivo. Le chiavi sono in `studio/src/data.js` (`LIB_KEYS`, `DATA_KEYS`, `SYNC_KEYS`, `K`), `src/storage.js` (`LS`) e `schede-allenamento/src/store.js` (prefisso `schede.v1.`). **Non vanno mai rinominate**: i dati già salvati dagli utenti non verrebbero più ritrovati.

| Gruppo                                             | Chiavi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Dove vanno                                                                                                                                 |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Libreria** (`LIB_KEYS`)                          | `sd.prot.v1` `sd.prot.order.v1` `sd.prot.hidden.v1` (protocolli dieta), `sd.foods.v1` `sd.foods.seen.v1` (alimenti), `sd.wdb.v1` (alimenti del piano settimanale), `schede.v1.protocols` `schede.v1.exercises` (allenamento)                                                                                                                                                                                                                                                                                      | browser, file di copia «libreria» e spazio privato dell'utente nel programma (`db`)                                                        |
| **Dati personali** (`DATA_KEYS`)                   | `studio.patients.v1` (anagrafica, `anam`, `meas`), `sd.pat.v1` (cartelle e piani dieta), `schede.v1.plans` (schede), `sd.notes.v1` (note precompilate), `sd.alts.v1` (alternative pronte), `studio.prac.v1` (profilo: intestazione, albo, P.IVA, PEC, studi), `studio.fatt.v1` (fatturato: incassi, extra, spese, impostazioni fiscali), `studio.trash.v1` (cestino dei piani eliminati: si ripristinano per 15 giorni, poi si cancellano da soli; `src/trash.js`)                                                                                                                                                                                                                                                                                | **solo dispositivo e file di copia**; mai nel `db`. Il profilo `studio.prac.v1` è anche in `SYNC_KEYS` (va nel `db` insieme alla libreria) |
| Stato di lavoro e di interfaccia (non nelle copie) | `sd.doc.v1` (piano aperto), `sd.pat.exported.v1` `sd.foods.exported.v1` `schede.v1.plans.exported` `schede.v1.exercises.exported` (firme dell'ultima esportazione), `sd.prac.v1` (intestazione della dieta usata da sola; il guscio la propone al primo avvio), `studio.setup.v1` `studio.settings.v1` `studio.backup.v1` `studio.cloud.v1` `studio.undo.v1`, `anam.train` `anam.custom.v1` (`anam.open` non è più usato), `schede.v1.imgs.on`, guide a finestrelle (`sd.tour.*`, `schede.v1.tour.*`, `studio.tour.*`, `sd.tip.v1`) | solo browser                                                                                                                               |
| Foto dei pazienti e PDF archiviati nelle cartelle  | IndexedDB `studio-media` (`studio/src/media.js`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | solo dispositivo: né copie né programma; si cancellano con il paziente                                                                     |
| Immagini degli esercizi                            | IndexedDB `schede-img`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | solo dispositivo: né copie né programma                                                                                                    |

Nuova chiave: decidere subito se è libreria o dato personale e metterla nell'elenco giusto di `studio/src/data.js`; se è personale, aggiungerla ai controlli di privacy di `test/ui.studio.mjs`.

## Privacy: regole che non si rompono

Anamnesi, controlli, esami, colloquio, test fisici, misure, carichi e note riservate sono dati sanitari (art. 9 GDPR).

1. Stanno solo nel record del paziente (`studio.patients.v1`) o nel suo piano (`sd.pat.v1`, `schede.v1.plans`): **solo dispositivo e file di copia**.
2. **Mai** in `LIB_KEYS`/`SYNC_KEYS`, nel `db` del programma, nei protocolli, nei PDF di dieta e di scheda, nella vista Paziente, nell'elenco pazienti. Anche note precompilate e alternative pronte sono personali, non di libreria.
3. Unica eccezione voluta: il PDF e l'Excel dell'anamnesi che il professionista scarica per consegnarli al paziente. Il **PDF non contiene «Note riservate» né «Note importanti»**; l'Excel (file completo per il professionista) le contiene.
4. Calorie e valori nutrizionali non compaiono nei PDF e nella vista del paziente se il professionista non li attiva. Le «Note importanti» sono private: quelle dell'anamnesi e della scheda di allenamento non vanno mai in un PDF; quelle del piano dieta solo se il professionista spunta «Mostra nel PDF del paziente» (spenta di default).
5. Un protocollo creato da un piano non porta il nome del paziente («Creato dal piano di …» viene ripulito: `scrubProtocols` in `schede-allenamento/src/engine.js`).
6. Il programma non dà indicazioni cliniche: segnala (allergie, intolleranze, zone con dolore, esami fuori intervallo) partendo dai nomi di alimenti ed esercizi. È un aiuto alla decisione del professionista, non una garanzia.
7. Nei test e negli esempi niente persone vere: «Rossi Mario», «Dott. Prova».

8. Le copie con dati dei pazienti (copia «pazienti», copia completa, cartella di un paziente) si salvano **cifrate con una password** (AES-GCM 256, chiave da PBKDF2-SHA256, `studio/src/crypt.js`), che il programma chiede una volta per sessione e tiene solo in memoria; si possono salvare in chiaro solo scegliendolo esplicitamente. Le copie della sola libreria restano in chiaro (non hanno dati personali). Aprendo un file protetto si chiede la password.

9. **PDF per email** (`studio/src/Invio.jsx`): mai senza consenso e indirizzo verificato; gli allegati partono **sempre cifrati con password** (`src/pdfcrypt.js`), la password non va mai nel testo dell'email (il programma la mostra per mandarla per un altro canale); oggetto e testo senza dati sulla salute; ogni invio va nel registro della cartella. Test: `pdfcrypt.test`, `ui.studio-email`.

I test che le difendono: `crypt.test` e `ui.studio` (copia dei pazienti cifrata, password sbagliata rifiutata) difendono la regola 8. `anamnesi-stampa.test`, `constraints.test`, `ui.studio` (PDF senza note; copia della libreria senza pazienti). Chi tocca PDF, copie o sincronizzazione li rilancia.

## Regole per scrivere codice

- **Funzioni pure per i calcoli** (`src/engine.js`, `src/week/`, `src/app/plans.js`, `schede-allenamento/src/engine.js`, `schede-allenamento/src/app/{history,importers}.js`, `src/body.js`, `src/energy.js`…): niente DOM, si provano in Node.
- **Nessuna libreria in più** oltre a React e pdfmake: Excel (`src/xlsx.js`, `src/zip.js`), grafici (`src/measCharts.js`) e il resto sono scritti in casa.
- **JSX**: la dieta importa React solo da `src/react-shim.js`; guscio e allenamento usano `import React from 'react'` in **ogni** file con JSX (esbuild con fabbrica classica).
- **Formattazione**: il riferimento è Prettier (`.prettierrc.json`), ma oggi `npm run format:check` segnala 140 file. Non riformattare interi file dentro una modifica di funzionalità (diff illeggibile): si segue lo stile del file e, se serve, si formatta in una modifica a parte.
- **Modifiche strutturali** (spostare, spezzare, rinominare) non cambiano il comportamento: sposta il codice identico, poi `npm run check` e test (punto 6 di «Come si testa»).
- Dopo una modifica che cambia ciò che vede o ottiene l'utente, aggiornare le note del progetto nel Project di claude.ai e, se cambia struttura o dati, `docs/MAPPA.md` e questo file.
- **Dati di serie (alimenti ed esercizi)**: valori degli alimenti solo da fonti che ne permettono l'uso anche commerciale, con la fonte scritta nel campo `src` (oggi: Banca dati svizzera dei valori nutritivi, da citare; USDA FoodData Central, dominio pubblico); **mai** copiare le tabelle CREA o BDA-IEO. Carboidrati = disponibili (senza la fibra). Un alimento corretto va con `rev` e `was`/`was100` (`src/foodsync.js`), uno nuovo con `since`, così arriva anche nelle tabelle già salvate. Gli `id` di alimenti ed esercizi non cambiano mai: li usano piani, schede e protocolli. Un esercizio nuovo ha muscoli, ruolo, famiglia (`blk`), livello, zone di carico (`z`) e nomi inglesi (`exalias.js`); se il nome non dice l'attrezzo, `eq`.

## Dove mettere le cose nuove

- **Dieta**: schermata o finestra in `src/ui/<nome>.jsx`; stato e azioni in `src/app/<argomento>.js`; calcoli in `src/<nome>.js` o `src/week/`; dati di serie in `data/*.json`.
- **Misurazioni**: la pagina è `studio/src/Misure.jsx`; finestre e riquadri a sé in `studio/src/misure/`.
- **Anamnesi**: nuova sezione in `studio/src/anamnesi/Sez<Nome>.jsx`, che riceve l'oggetto `f` del modulo (`a`, `set`, `tog`, `addX`, …) e si aggiunge in `studio/src/Anamnesi.jsx`; costanti in `studio/src/anamnesi/helpers.js`.
- **Allenamento**: le pagine dei quattro passi in `schede-allenamento/src/` (`ProgramPage.jsx`, `SessionsPage.jsx`, `ProgressPage.jsx` con `ProgressTable.jsx`, `Client.jsx`); i pezzi delle sedute (riga, dettagli, campi) in `schede-allenamento/src/editor/`; una variabile nuova dell'esercizio in `schede-allenamento/src/vars.js` (lettura, testi per il professionista e per il paziente, firma del rosso) e, se si cambia scheda per scheda, in `VAR_KEYS`; ciò che riguarda l'app nel suo insieme (storico annulla/ripeti, importazioni, comandi dallo Studio, barra, passi, finestre, guida) in `schede-allenamento/src/app/`.
- **Guscio**: pagine in `studio/src/Pages.jsx` (Profilo, Marketing e Fatturato in file propri: `Profilo.jsx`, `Marketing.jsx`, `Fatturato.jsx`, con i calcoli puri in `marketing.js` e `fatturato.js`), voci del menu in `studio/src/AppMenu.jsx`, grafici in `studio/src/minicharts.jsx`, dati e copie in `studio/src/data.js`, libreria nel programma in `studio/src/cloud.js`.
- **Un test per ogni comportamento nuovo**, nel file che già copre l'argomento o in uno nuovo (`test/<argomento>.test.mjs` senza browser, `test/ui.<argomento>.mjs` con browser).

## File ancora lunghi

Candidati per una prossima pulizia, sempre spezzando senza cambiare il comportamento: `src/constraints.js` (835 righe), `src/ui/blocks.jsx` (722), `studio/src/App.jsx` (708), `src/misure.js` (668), `src/anamSheet.js` (584), `schede-allenamento/src/engine.js` (578), `studio/src/Misure.jsx` (554, già alleggerito: le parti staccate sono in `studio/src/misure/`), `src/engine.js` (552). `schede-allenamento/src/style.js` (960) contiene solo stili. L'editor dell'allenamento (`Editor.jsx`) è stato diviso il 3/12/2026 nelle pagine dei passi e in `schede-allenamento/src/editor/`.
