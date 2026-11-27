# Come lavorare sul progetto

1. Non modificare `main` direttamente: crea un ramo (`git switch -c nome-modifica`).
2. Prima di proporre la modifica esegui `npm run check` e `npm test`.
3. Apri una Pull Request su GitHub: i test partono da soli (scheda Actions).
4. Si unisce a `main` solo se i test sono verdi e un altro collaboratore ha guardato la modifica.
5. Non rinominare mai le chiavi di localStorage (`sd.*`): i dati degli utenti andrebbero persi.

Struttura del codice, comandi, test e regole di privacy: vedi `CLAUDE.md`. Mappa per argomento: `docs/MAPPA.md`. Dettagli della dieta: `README.md`.
