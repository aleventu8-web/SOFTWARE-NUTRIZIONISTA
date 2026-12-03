# Come si rigenerano le immagini di serie

1. Scaricare le fonti: `git clone https://github.com/bryllim/workout-guide` e `git clone https://github.com/everkinetic/data` (percorsi in cima a `pack.mjs`).
2. `map.py` contiene l'abbinamento esercizio → disegno (`M` per Workout Guide, `EK` per Everkinetic, `DROP`/`DROP2` gli esercizi lasciati senza immagine perché il disegno mostrava un'altra cosa, `THUMB` il fotogramma della miniatura quando non è il primo).
3. `pack.mjs` (serve `npm i svgo@3 svg-path-bbox`): `P=0 node pack.mjs chiavi.json uscita.json` estrae i tratti, li semplifica con svgo (coordinate intere) e ritaglia un riquadro quadrato comune a tutti i fotogrammi.
4. Si tolgono i fotogrammi quasi vuoti (inchiostro sotto la metà degli altri) e si scrive `data/eximg-lib.json` con `ex`, `img`, `sources`, `license`; `data/eximg-map.json` è la versione leggibile.
5. Ogni abbinamento va controllato guardando i disegni (fogli di prova con nome e fotogrammi), non solo dal nome.
