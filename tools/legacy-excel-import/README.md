# Importazione dall'Excel — archivio (una tantum, non rieseguire)

Questi script hanno creato i dati iniziali dell'app a partire dall'Excel «DIETA_modello»
(foglio `TAB` → alimenti, fogli protocollo → protocolli) e poi applicato le correzioni di revisione
(audit degli alimenti del 21/11/2026, medie, linee guida generali).

**Non vanno rilanciati.** Oggi la fonte dei dati è `data/foods.json` e `data/protocols.json`
(modificati a mano o dall'app). Rifare la catena ricreerebbe i dati dall'Excel e cancellerebbe tutte
le correzioni fatte dopo. Gli script, inoltre, non funzionano più così come sono: leggono un dump testuale
dell'Excel che non fa parte del progetto e scrivevano il vecchio `src/data.js`, ora eliminato.
Restano qui solo come documentazione di come i dati sono stati ottenuti.

Ordine originale (`build_all.sh`):
`tab_extract.py` → `proto_parse.py` → `build_data.py` → `fix_avg.mjs` → `fix_general.mjs` → compilazione.
`fix_foods.mjs` e `fix_foods2.mjs` sono le correzioni della revisione alimenti.

File intermedi: `foods_raw.json`, `protocols_raw.json`, `outline.txt`.
`test/xl.json` (valori calcolati dall'Excel, usati dal test del motore) è stato prodotto da `build_data.py` ed è rimasto nel progetto.
