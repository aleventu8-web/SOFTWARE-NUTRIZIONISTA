# Schede di allenamento (prototipo)

Versione web del modo di costruire le schede di allenamento (file Excel «SCHEDA»): si sceglie un protocollo (PPL, Upper/Lower, Full Body…), si generano le settimane da profili di progressione e regole, si modifica tutto a mano con le eccezioni sempre visibili, si controllano volumi per muscolo, frequenza e durata e si consegna la scheda al cliente (vista cliente, file stampabile per il PDF, testo per WhatsApp).

Stato: prototipo per uso personale. I dati restano nel browser (salvataggio automatico) e si esportano in `.json`. Funziona da solo, e si usa anche insieme al software dieta dentro «Software Coach» (vedi il README nella cartella principale): in quel caso (`?embed=1`) il cliente, l'intestazione dei PDF e il salvataggio dei file arrivano dal programma unico.

## Comandi

Serve Node 20 o più recente e `npm install` la prima volta.

| Comando                         | Cosa fa                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| `node build.mjs`                | compila `src/` in `dist/index.html` (un solo file autonomo)     |
| `node tools/verify_fidelity.mjs`| rigenera i 70 fogli dai protocolli e li confronta con gli originali |

## Com'è fatto

- `src/engine.js`: nucleo puro (modello del piano, progressione, volumi, azioni).
- `src/*.jsx`: interfaccia (Home, Editor, Sidebar, Picker, Client, App).
- `data/`: protocolli, libreria di 213 esercizi, copertina, fonti dell'import.
- `src/eximg.js`, `src/ExImg.jsx`, `src/exalias.js`: immagini facoltative degli esercizi (miniature leggere, solo sul dispositivo, in IndexedDB; abbinamento automatico ai nomi; interruttore generale e «Togli tutte»). Nessuna immagine è inclusa nel programma.
- `tools/`: importatore dai fogli Excel, test dell'interfaccia (Playwright) e verifica di fedeltà.
- `dist/index.html`: il file pubblicato come Artifact.
