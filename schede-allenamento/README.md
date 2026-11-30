# Schede di allenamento (prototipo)

Versione web del modo di costruire le schede di allenamento (file Excel «SCHEDA»): si sceglie un protocollo (PPL, Upper/Lower, Full Body…), si genera un programma diviso in schede (Scheda 1, 2… e scarico, ognuna con la sua durata in settimane o mesi; oppure settimana per settimana) da profili di progressione e regole, si modifica tutto a mano con le eccezioni sempre visibili, si controllano volumi per muscolo, frequenza e durata e si consegna al cliente il programma intero o una scheda alla volta (vista cliente, PDF, file stampabile, testo per WhatsApp).

Stato: prototipo per uso personale. I dati restano nel browser (salvataggio automatico) e si esportano in `.json`. Funziona da solo, e si usa anche insieme al software dieta dentro «Software Coach» (vedi il README nella cartella principale): in quel caso (`?embed=1`) il cliente, l'intestazione dei PDF e il salvataggio dei file arrivano dal programma unico.

## Comandi

Serve Node 20 o più recente e `npm install` la prima volta. Dalla radice del repository la compilazione usa le dipendenze della radice (`npm run build:studio` compila anche questa parte).

| Comando                                                                  | Cosa fa                                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `node build.mjs`                                                         | compila `src/` in `dist/index.html` (un solo file autonomo); con `--cdn` pdfmake viene da cdnjs              |
| `node tools/verify_fidelity.mjs`                                         | rigenera i 70 fogli dai protocolli e li confronta con gli originali (0 differenze attese)                    |
| `node tools/prova-apertura.mjs` · `prova-editor.mjs` · `prova-guida.mjs` | prove rapide in Chrome del programma compilato; gli screenshot vanno in `$SHOTS` o nella cartella temporanea |

## Com'è fatto

- `src/engine.js`: nucleo puro (modello del piano, progressione, volumi, azioni).
- `src/*.jsx`: interfaccia (Home, Editor, Sidebar, Picker, Client, Exercises, Lifts, App).
- `src/app/`: ciò che in `App.jsx` non è una schermata: storico annulla/ripeti (`history.js`), lettura dei file importati (`importers.js`), comandi dallo Studio (`embedApi.js`), guida alla prima apertura (`useTour.js`), aggiornamento dalle modifiche fatte fuori (`useStorageSync.js`), barra in alto, finestre di dialogo e rete di sicurezza.
- `data/`: protocolli, libreria di 265 esercizi, copertina, fonti dell'import.
- `src/eximg.js`, `src/ExImg.jsx`, `src/exalias.js`: immagini facoltative degli esercizi (miniature leggere, solo sul dispositivo, in IndexedDB; abbinamento automatico ai nomi; interruttore generale e «Togli tutte»). Nessuna immagine è inclusa nel programma.
- `tools/`: `import_protocols.mjs` (importatore dai fogli Excel), `verify_fidelity.mjs` (verifica di fedeltà), `prova-*.mjs` (prove in Chrome con Playwright; i percorsi comuni sono in `_percorsi.mjs`).
- `dist/index.html`: la parte allenamento da sola (pubblicata come artifact a sé); nel programma unico è `train/index.html`.

Mappa completa (file, dati salvati, test, regole): [docs/MAPPA.md](../docs/MAPPA.md), sezione «Allenamento».
