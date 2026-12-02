# Mappa per argomento

Per ogni argomento: **File**, **Dati salvati**, **Test** e **Regole** (privacy comprese). Il quadro d'insieme (cartelle, comandi, pubblicazione, elenco completo delle chiavi) è in [CLAUDE.md](../CLAUDE.md). I percorsi partono dalla radice del repository.

1. [Anamnesi](#1-anamnesi) · 2. [Dieta](#2-dieta) · 3. [Alimenti](#3-alimenti) · 4. [Allenamento](#4-allenamento) · 5. [Cartelle paziente](#5-cartelle-paziente) · 6. [PDF e file](#6-pdf-e-file) · 7. [Libreria e copie di sicurezza](#7-libreria-e-copie-di-sicurezza) · 8. [Menu, Profilo, Marketing e Fatturato](#8-menu-profilo-marketing-e-fatturato-dal-29112026)

## 1. Anamnesi

La scheda del paziente: si compila nella cartella, si salva da sola, guida dieta e allenamento (vincoli) e produce il PDF e l'Excel da consegnare. Sezioni, nell'ordine: Anagrafica, Obiettivi, Alimentazione, Salute, Stile di vita, Esami del sangue, Consensi e note riservate, Allenamento (facoltativa). Colonna a destra: Note importanti, Dispendio energetico, Quadro d'insieme, «Cosa cambia nei piani». Aprendo un paziente la prima scheda della cartella è l'anamnesi (`Folder` in `studio/src/Pages.jsx`).

Aspetto (dal 27/11/2026, seconda versione): stesso stile e stessa larghezza delle altre schede (come il Controllo). In cima una sola barra (`.an-top`/`.an-bar`: stato, indice delle sezioni, «Allenamento» sì/no, PDF, scudo con la nota sulla privacy); poi ogni sezione è una scheda bianca sempre aperta (`Sec` in `fields.jsx`, `.an-sec.card`) con il titolo in grassetto, etichetta sopra il campo e nessun riquadro intorno ai campi. La spiegazione di una sezione sta nella «i» accanto al titolo. Stile in fondo a `studio/src/style.css` («anamnesi … stesso stile del Controllo»).

**File**

- Pagina e salvataggio automatico: `studio/src/Anamnesi.jsx`. Compone le sezioni e passa a ciascuna l'oggetto `f` (`a` dati, `set`, `tog`, `togLink`, `addX`, `dropX`, `one`, `text`, `setZone`, `flush`).
- Sezioni e schede: `studio/src/anamnesi/` con `Sez*.jsx` (una per sezione), `DispendioEnergetico.jsx`, `QuadroInsieme.jsx` (da qui si scarica l'Excel), `CosaCambia.jsx`, `ConsChips.jsx` (chip dei vincoli nell'intestazione della cartella), `fields.jsx` (caselle, pillole, sezione a riga `Sec`), `helpers.js` (elenchi di scelte, età, BMI). Grafici piccoli: `studio/src/Charts.jsx`.
- Calcoli puri in `src/`: `body.js` (composizione corporea), `energy.js` (fabbisogno e macro), `checkup.js` (colloquio di controllo), `num.js` (numeri scritti a mano), `constraints.js` (vincoli: diete e intolleranze, 14 allergeni, scelte alimentari, condizioni, zone con dolore).
- Uscite: `src/anamSheet.js` (Excel: `snapshot`, `buildAnamSheet`, `sheetFileName`) con `src/xlsx.js` e `src/zip.js`; `src/anamPdf.js` (PDF).
- Dove i vincoli arrivano: dieta `src/ui/consbanner.jsx` e `src/embed.js` (`usePatientCons`, `usePatientLabs`); allenamento `schede-allenamento/src/cons.jsx` e `schede-allenamento/src/embed.js`.

**Dati salvati**

- `studio.patients.v1` → paziente → `anam`: `{ v, updated, … }` con campi di testo, elenchi di scelte (`diets`, `allergies`, `choices`, `conds`, `goals`, `source`…) e voci aggiunte a mano con suffisso `X` (`dietsX`…), `limits` (zona → livello), `parq`, `day` (giornata tipo), `en` (dispendio energetico), `note` (riservate), `important`.
- Gli **esami del sangue non stanno in `anam`**: sono righe delle misurazioni (`meas.rows`), nello stesso giorno del controllo. Anche peso e altezza arrivano dalle Misurazioni.
- Preferenze di interfaccia, fuori dalle copie: `anam.train` (sezione Allenamento mostrata), `anam.custom.v1` (voci aggiunte agli elenchi estendibili).

**Test**

- `anamnesi-stampa.test` (PDF) · `anamsheet.test` (Excel, ricalcolato da LibreOffice) · `body.test` · `energy.test` · `constraints.test` · `xlsx.test` · `ui.studio` (compilazione, salvataggio da solo, ricarica, PDF, Excel).

**Regole**

- Il PDF contiene solo i campi compilati con l'intestazione dello studio e **mai «Note riservate» né «Note importanti»**. L'Excel è il file completo e le contiene. Sono dati sanitari: si consegnano solo al paziente.
- L'anamnesi non entra mai in libreria, `db`, protocolli, PDF di dieta e schede, vista Paziente, elenco pazienti.
- I controlli partono dai **nomi** di alimenti ed esercizi: aiuto alla decisione, non garanzia.
- Se cambia un campo che pilota i piani (allergie, intolleranze, scelte, zone con dolore), «Cosa cambia nei piani» propone di aggiornare quelli già salvati.

## 2. Dieta

Il piano alimentare del paziente: parte da un protocollo (o da un piano già fatto), si compone con pasti, alternative, gruppi di scambio, elenchi di alimenti, testi e tabelle; totali nutrizionali; varianti (senza lattosio, senza glutine, reflusso, FODMAP, chetogenica); viste Professionista, Paziente e Settimana.

**File**

- Avvio e composizione: `src/app.jsx` (scarica `data/foods.json` e `data/protocols.json` in `REG`, compone stato e schermate, espone i comandi per lo Studio).
- Stato, un hook per argomento, in `src/app/`: `docstate.js` (documento aperto, annulla/ripeti, salvataggio automatico) · `patients.js` (cartelle) · `protocols.js` (libreria dei protocolli) · `weekplan.js` · `exports.js` (PDF e `.json`) · `plans.js` (funzioni pure su piani e protocolli) · `toast.js`.
- Schermate in `src/ui/`: `topbar`, `home`, `proview` e `summary` (Professionista), `patientview` e `patientdoc` (Paziente), `portions` (scelta «Porzioni per il paziente»), `general` (parte generale scritta come un documento), `blocks`, `rows`, `foodsearch`, `notes`, `readyalts`, `importantcard`, `consbanner`, `gridtable`, `dialogs`, `librarymodal`, `tour`. La vista Settimana è in `src/ui/week/`.
- Calcoli puri in `src/`: `engine.js` (totali sui grammi esatti), `store.js` (operazioni sul documento e reducer annulla/ripeti), `doc.js` (da protocollo a documento), `changes.js` (modifiche in rosso), `occhio.js` (porzioni a occhio), `notes.js`, `readyalts.js`, `gridtext.js` (tabelle da e per Excel).
- Piano settimanale, puro, in `src/week/`: `generate.js` (ricottura simulata, riproducibile con lo stesso `seed`), `cost.js`, `model.js`, `portions.js` (porzioni miste), `stats.js`, `ops.js`, `shopping.js` (lista della spesa).
- Dati di serie: `data/protocols.json` (9 protocolli).
- **Importa da PDF** (Home della dieta, accanto alla ricerca dei protocolli): `src/pdftext.js` legge il testo del PDF nel browser (`pdfRows`: righe con posizione, grandezza, grassetto; flussi Flate, ASCII85, ASCIIHex; `src/inflate.js`), `src/importpdf.js` lo legge a blocchi (`readDietPdf`: colazione e spuntini con «scegli tra» → opzioni, pasti → `meal`, «… (scegli una delle seguenti opzioni):» → gruppo di scambio con i grammi del PDF e `auto: false`, «Condimento:» → elenco, «Verdure: …» → elenco Verdure con nota, nomi lunghi andati a capo riuniti, conteggi come «1 Porzione di frutta»), salta la parte generale (prima del primo titolo di pasto) e le «Note» in fondo; abbina gli alimenti con `src/fuzzy.js` (`ok`/`check`/`none`). `src/ui/importpdf.jsx` mostra la bozza tutta modificabile (titoli, tipo di blocco, alimento, grammi, unità, sposta e togli) e la parte generale si prende dal protocollo scelto (proposto quello con più alimenti in comune). Il piano nasce in sospeso (`startFromImport` in `src/app/patients.js`, `doc.importedFrom`). Prove: `importpdf.test` e `ui.importa-pdf` sul PDF inventato `test/fixtures/dieta-blocchi.pdf` (`dieta-blocchi.py` lo rigenera). L'importazione generica da Word/Excel/PDF del 27–28 novembre resta solo sul ramo `importa-file`.

**Dati salvati**

- `sd.doc.v1` piano aperto · `sd.pat.v1` cartelle dei pazienti e relativi piani (`draft: true` per quelli «in sospeso») · `sd.prot.v1` `sd.prot.order.v1` `sd.prot.hidden.v1` protocolli propri, ordine e protocolli di serie nascosti · `sd.notes.v1` note precompilate · `sd.alts.v1` alternative pronte · `sd.wdb.v1` alimenti del piano settimanale · `sd.pat.exported.v1` firma dell'ultima esportazione.
- Il piano è un oggetto `doc` (`docFromProtocol` in `src/doc.js`): `{ id, title, protocolId, variant, patient, patientId, general[], plan[], notes, protoNotes[], nutriMeals, nutriTotal, portions, week, important, showImportant, cond, base }`. I blocchi (`meal`, `alts`, `foods`, `exchange`, `text`, `table`, `pagebreak`) e i campi sono spiegati nel [README](../README.md).

**Test**

- Senza browser: `engine.test` (totali contro i valori dell'Excel in `test/xl.json`), `occhio.test`, `pdf.all`, `week.all`, `week.mix`, `week.pdf`, `shopping.test`, `gridtext.test`.
- Con browser (`ui.*`): `pasti`, `gruppi-scambio`, `quantita-annulla`, `home-protocolli`, `protocolli-totali`, `menu-file`, `note`, `alternative-pronte`, `alternative-simili`, `modifiche-rosso`, `tabella-celle`, `settimana`, `settimana-proporzioni-db`, `cartelle-pazienti`, `sospeso-copie`, `calorie-paziente`, `porzioni-occhio`, `pdf-aspetto`, `offline`.

**Regole**

- Un piano nuovo nasce «in sospeso»: si salva comunque da solo, ma diventa «Salvato» solo con «Salva piano». Un piano salvato che cambia torna «in sospeso» sullo stesso file finché non si salva di nuovo (riaprirlo senza cambiare niente non conta). Un piano nuovo dello stesso protocollo riapre la bozza invece di duplicarla (`putPlan`, `settlePlan` in `src/app/plans.js`).
- «Nuovo piano dall'ultimo» (`continueFrom` in `src/app/patients.js`): file nuovo copiato dall'ultimo piano **salvato** (`lastPlanOf`), con `copyOfLast` e `copyOf` (id del piano di partenza); la base del rosso (`doc.base`) è quel piano e i segni di rosso messi a mano non si portano dietro (`clearRedMarks`). Se esiste già una copia in sospeso dallo stesso piano, si riapre quella. Riaprire un piano dalla cartella non cambia la sua base.
- Totali: alternative e gruppi di scambio contano nel totale del giorno sempre come **media delle opzioni** (`calcDoc` in `src/engine.js`; un vecchio `b.count` salvato non conta più). «Rendi simili» (`equalizeAlts`) sta accanto ai totali del blocco e avvicina le altre opzioni alla **prima**.
- Alternative pronte: in Libreria «Modifica» apre gli alimenti di una voce nello stesso editor del piano, su un piccolo documento a parte (`EditReadyAlt` in `src/ui/readyalts.jsx`); il piano aperto non cambia.
- Vista e PDF del paziente: **niente calorie né valori nutrizionali** se il professionista non attiva l'interruttore (`nutriMeals`, `nutriTotal`).
- Porzioni a occhio (dal 27/11/2026), per chi non pesa: `doc.portions` = assente (solo grammi), `'both'` («80 g ≈ 1 pugno») o `'eye'` («1 pugno»), scelta in «Porzioni per il paziente» nel riepilogo e nella vista Paziente (`src/ui/portions.jsx`). Vale per vista Paziente, PDF del piano e piano settimanale (griglia e PDF); in fondo una legenda spiega solo le misure usate (`eyeSummary`). `src/occhio.js` sceglie per ogni alimento la misura più vicina ai grammi (`eyePortion`): prima la misura scelta a mano in «Alimenti» (`food.eye`, oppure `false` = nessuna), poi le unità dell'alimento (non «porzione» né le rese), poi le regole sul nome e sulla categoria (`BY_NAME`, `BY_CAT`: cucchiai, fette, frutto medio, vasetto, palmo per carne e pesce, pugno per la pasta…; valori da LARN/IEO SmartFood). Arrotonda a ½ fino a 2 e ½, poi a numeri interi; «scarso/abbondante» se lo scarto supera il 12%; le cose che non si dividono (uova, biscotti, frutti) sono intere. Le righe già scritte in unità («2 uova») restano come sono; «1 porzione» si traduce. Gli alimenti senza misura restano in grammi e il riquadro li elenca. Nell'editor la colonna «a occhio» mostra cosa leggerà il paziente. I totali restano sempre sui grammi.
- In un piano nato da «Nuovo piano dall'ultimo», ciò che è cambiato rispetto al piano di partenza è in rosso (editor, anteprima, PDF; `doc.base`). Dal menu ⋯ della riga: «Togli il rosso» (`row.red = false`) e «Segna in rosso» anche su una riga non cambiata (`row.red = true`, `kind: 'manual'`); vale anche senza base (`changesOf` in `src/changes.js`). `snapshotOf` toglie dal piano ripreso ciò che non va portato avanti (`cond`, `copyOfLast`).
- Condizioni e intolleranze del piano (`doc.cond`) si sommano a quelle dell'anamnesi. Il controllo dei testi segnala frase per frase: «grave» per glutine, lattosio, allergie e scelte alimentari; «da valutare» per le condizioni.
- Ogni modifica passa da `edit(ops.…)`: le funzioni di `store.js` cambiano una copia del documento, così annulla e ripeti funzionano.
- Gli id di blocchi e righe (`b…`, `r…`, `o…`) vengono da `uid()` e non hanno significato.

## 3. Alimenti

Il database degli alimenti (valori per 100 g, misure casalinghe, nome per variante) alimenta ricerca, totali del piano e piano settimanale.

**File**

- Dati di serie: `data/foods.json` (383 alimenti, revisione 3). Ogni voce: `id`, `name`, `cat`, `per100` (`pro`, `fat`, `cho`, `fib`, `chol`, `kcal`), `labels` (nome per variante: `sl` senza lattosio, `sg` senza glutine, `rf` reflusso, `fm` FODMAP, `ck` chetogenica), `units` (misure casalinghe), `src` (fonte dei valori, per gli alimenti aggiunti dalla revisione 3: si legge nella scheda dell'alimento) e, per le revisioni, `since`, `rev`, `was`, `was100`. `data/load.mjs` li legge da Node (test e strumenti).
- Caricamento: `src/registry.js` (`REG`, riempito da `app.jsx` prima del primo disegno).
- Aggiornamento delle tabelle già salvate: `src/foodsync.js` (`syncFoods`, `foodsRev`, `syncNote`).
- Interfaccia: `src/ui/foodsmanager.jsx` (cerca, correggi, aggiungi, nascondi; esporta e importa; «Porzione a occhio»: automatica, scelta a mano in `food.eye` o nessuna), `src/ui/foodsearch.jsx` (ricerca nelle righe e nelle celle del piano settimanale), `src/ui/week/dbeditor.jsx`.
- Piano settimanale: `src/week/db.js` (alimenti singoli raccolti per gruppo di scambio).

**Dati salvati**

- `sd.foods.v1` tabella modificata dall'utente · `sd.foods.seen.v1` ultima revisione di serie già applicata · `sd.wdb.v1` alimenti del piano settimanale: tutte e tre sono **libreria** (`LIB_KEYS`). `sd.foods.exported.v1` è la firma dell'ultima esportazione e resta fuori dalle copie.

**Test**

- `foods.audit.test` (coerenza dei valori ed etichette delle varianti nei dati di serie e nei protocolli) · `engine.test` (gli scostamenti noti dall'Excel sono in `KNOWN_DIFF`) · `ui.alimenti-aggiornamento` · `ui.tabella-alimenti` · `ui.quantita-annulla`.

**Regole**

- **Nuova revisione della tabella**: nei dati di serie si aggiunge `since` (alimento nuovo dalla revisione N) oppure `rev` con `was` (etichette corrette alla revisione N; `was` contiene le etichette di prima, `false` se prima non c'era) e/o `was100` (valori per 100 g corretti: `was100` contiene tutti i valori di prima). La revisione corrente è la più alta (`foodsRev`). Un'etichetta già corretta in una revisione non si corregge di nuovo nella successiva (`was` ne tiene un solo valore di prima).
- La tabella salvata dall'utente riceve novità e correzioni **una volta sola** (`sd.foods.seen.v1`) e solo se l'etichetta, o l'insieme dei valori per 100 g, è ancora quello di prima: le modifiche dell'utente non si toccano, gli alimenti cancellati non tornano, un alimento con lo stesso nome non si duplica. Lo stesso aggiornamento vale su ripristino da copia, apertura di un piano `.json` con la tabella dentro e importazione della tabella; i file esportati portano `rev` e `foodsRev`.
- `data/foods.json` e `data/protocols.json` si pubblicano insieme all'app (`diet/data/`).
- **Carboidrati = carboidrati disponibili** (senza la fibra, come nelle etichette europee) e kcal = 4·proteine + 9·grassi + 4·carboidrati (la fibra e l'alcol non contano: per questo non ci sono vino e birra). La scheda dell'alimento lo ricorda sopra i valori. Revisione 3: chia, lino, tahina, girasole ed edamame avevano i carboidrati totali (fibra compresa); semi di zucca allineati alle banche dati di riferimento.
- **Fonti** degli alimenti aggiunti alla revisione 3 (154): Banca dati svizzera dei valori nutritivi 5.3 (USAV, naehrwertdaten.ch; uso anche commerciale consentito **citando la fonte**: la citazione è in `src` e si vede nella scheda dell'alimento) e, per quelli che lì mancano, USDA FoodData Central SR Legacy (dominio pubblico; carboidrati disponibili = totali − fibra). Le tabelle CREA e BDA-IEO **non** si copiano (diritti riservati). Gli alimenti delle revisioni 1-2 vengono dall'Excel del proprietario; quelli della revisione 2 (muesli, marmellata senza zuccheri) sono medie di mercato da confrontare con l'etichetta. Niente vitamine e minerali.
- Categorie: sono a blocchi contigui nel file (un alimento nuovo va in fondo al blocco della sua categoria, così l'aggiornamento lo mette vicino ai suoi); revisione 3 aggiunge «Salse e condimenti» e «Dolci e snack». Ogni categoria ha il suo reparto nella lista della spesa (`BY_CAT` in `src/week/shopping.js`).
- Le allergie, le scelte (vegetariano, vegano, senza maiale) e i controlli «senza glutine» / «senza lattosio» partono dal **nome** (`RULES` e `LOW_LACTOSE` in `src/constraints.js`): un alimento nuovo con un nome che le regole non riconoscono (es. «Bastoncini di pesce» per il glutine) richiede di aggiornarle. `foods.audit.test` controlla gli alimenti della revisione 3.
- `tools/legacy-excel-import/` è l'archivio di come furono ricavati i dati dall'Excel: non rieseguire.

## 4. Allenamento

I programmi di allenamento: da un protocollo (PPL, Upper/Lower, Full Body…) si genera un programma diviso in schede (Scheda 1, 2… e lo scarico, ognuna con la sua durata) da profili di progressione e regole, si modifica tutto a mano con le eccezioni sempre visibili, si controllano volumi, frequenza e durata e si consegna il programma intero o una scheda alla volta. Tre pagine dalla barra: «Professionista», «Paziente», «Schede» («Settimane» per i programmi settimana per settimana).

**File** (cartella `schede-allenamento/`)

- Nucleo puro: `src/engine.js` (modello del piano, progressione, volumi, azioni, `scrubProtocols`, `DEFAULT_CLIENT_VIEW`), `src/autoplan.js` (scheda automatica da parametri) con `AutoDialog.jsx`, `src/exlib.js` (libreria esercizi personale). Condivisi con il resto del programma, in `../src/`: `phases.js` (schede del programma: nomi, durate, date, aggiungere e togliere schede; lo usa anche il guscio), `lifts.js` (registro carichi), `variants.js` (catene di progressione), `constraints.js` (vincoli).
- Schermate: `src/App.jsx` (stato, salvataggio automatico, sceglie fra Home, editor e vista Paziente) · `Home.jsx` (scelta del protocollo e cartelle) · `Editor.jsx` (pagine «Professionista» e «Settimane») · `Sidebar.jsx` (volume, progressione, avanzate) · `General.jsx` (parte generale) · `Program.jsx` (riquadro «Schede e durata» e intestazione della scheda aperta) · `Picker.jsx` (scelta dell'esercizio) · `Client.jsx` (vista Paziente, pagina stampabile, testo per WhatsApp) · `Exercises.jsx` (database esercizi) · `Lifts.jsx` (registro carichi) · `cons.jsx` (segnalazioni dall'anamnesi) · `Tour.jsx` · `ui.jsx` · `style.js`.
- Parti dell'app in `src/app/`: `history.js` (annulla/ripeti, 100 passi; le azioni `log.*` non ci entrano) · `importers.js` (lettura di scheda, cartelle e protocolli importati) · `embedApi.js` (comandi dallo Studio) · `useTour.js` · `useStorageSync.js` · `TopBar.jsx` · `Dialogs.jsx` · `Boundary.jsx`.
- Immagini degli esercizi: `src/eximg.js`, `ExImg.jsx`, `exalias.js`. Persistenza: `src/store.js` (`store.get/set` con prefisso `schede.v1.`, `saveFile`). Modalità incorporata: `src/embed.js`.
- Dati di serie in `data/`: `protocols.json` (protocolli del proprietario), `esempio.json` (protocollo di esempio), `library.json` (384 esercizi), `progressions.json` (catene di progressione), `cover.json` (testi di partenza della parte generale, a blocchi), `plans_source.json` (fonti dell'importazione dai fogli Excel).
- Esercizio in `library.json`: `id` (non cambia mai: lo usano schede e protocolli), `name`, `alias` (altri nomi per la ricerca), `cat`, `p`/`s` (muscoli primari/secondari), `spec`, `uni` (`false`/`'gamba'`/`'braccio'`), `role` (profilo di progressione di partenza), `blk`, `lv` (1-3), `z` (zone di carico scritte: `{zona: 'H'|'M'}`; se c'è, le zone non elencate sono a basso carico e la tabella `X` per nome non si usa), `eq` (facoltativo: attrezzatura quando il nome non la dice), `auto: false` (facoltativo: esercizio di recupero o di preparazione — cuffia dei rotatori, isometrie per i tendini, scapular pull-up — che la scheda automatica non propone; a mano si sceglie come gli altri). Gli esercizi aggiunti hanno sempre `z` e i nomi inglesi in `exalias.js`.
- `blk` = **famiglia di movimento** (dal 2/12/2026; prima era il blocco del foglio di origine): 0 cardio · 1 core flessione · 2 core stabilità · 3 core rotazione e laterale · 4 squat · 5 pressa · 6 affondi e una gamba · 7 estensione del ginocchio · 8 cerniera d'anca e stacchi · 9 flessione del ginocchio · 10 ponte e hip thrust · 11 estensione d'anca e della schiena · 12 abduzione · 13 adduzione · 14 polpacci e caviglia · 15 spinta orizzontale · 16 dip · 17 croci · 18 spinta verticale · 19 alzate laterali e frontali · 20 deltoide posteriore e cuffia · 21 trazione verticale · 22 rematori · 23 braccia tese e pullover · 24 scrollate · 25 curl · 26 estensioni tricipiti · 27 spinte a presa stretta · 28 avambracci e presa · 29 trasporti · 30 condizionamento e salti · 31 mobilità ed equilibrio. La scheda automatica (`buildSessions`) evita due esercizi della stessa famiglia per lo stesso muscolo.
- Attrezzatura (`equipOf` in `autoplan.js`): dal nome, oppure da `eq`. «press» da solo non vuol dire macchina; pushdown, pulldown, face pull e pallof sono ai cavi salvo la versione con l'elastico; calf raise e leg curl sono a macchina solo quando il nome lo dice.
- `tools/`: `import_protocols.mjs` (importa i 5 fogli Excel), `verify_fidelity.mjs`, `prova-apertura|editor|guida.mjs`, `_percorsi.mjs` (percorsi comuni; screenshot in `$SHOTS` o nella cartella temporanea).

**Dati salvati** (`localStorage`, prefisso `schede.v1.`)

- `plans` schede e cartelle dei pazienti (**dato personale**, `DATA_KEYS`) · `protocols` e `exercises` (esercizi propri e modifiche: **libreria**) · `plans.exported`, `exercises.exported` (firme) · `imgs.on` (interruttore immagini) · `tour.*` (guide viste).
- Immagini degli esercizi: IndexedDB `schede-img`, miniature WebP di circa 280 px e al massimo ~14 KB, **solo sul dispositivo** (né copie né programma).

**Test**

- `train-app.test` (storico annulla/ripeti, importazioni) · `train-log.test` (azioni del piano, registro carichi) · `train-structure.test` (valori «per tutte le settimane», modifica di un protocollo) · `train-general.test` (parte generale a blocchi) · `train-schede.test` (schede, durate, date, nomi dei file, settimane del registro carichi) · `autoplan.test` · `exlib.test` · `lifts.test` · `ui.train-struttura` (versione autonoma) · `ui.studio` (allenamento dentro lo Studio).
- Strumenti: `node schede-allenamento/tools/verify_fidelity.mjs` (**0 differenze** su 70 fogli) e le `prova-*.mjs` (servono `schede-allenamento/dist/` compilato).

**Regole**

- La pagina Professionista mostra il programma «come progettato» (scheda 1). Ciò che scrive il professionista vale per tutte le schede (puntino verde); le eccezioni di una sola scheda stanno in «Schede» (puntino arancione). Nei dati: `block.fixed`, `block.sets`, `block.over[w]`. La fedeltà ai fogli originali deve restare a zero differenze.
- Scelta della scheda (`schede-allenamento/src/Home.jsx`): «Impostazioni iniziali» è un modulo con tutti i parametri (`AutoForm` in `AutoDialog.jsx`: obiettivo, livello, allenamenti a settimana, struttura, volume, durata, attrezzatura, muscoli da privilegiare, addominali, settimane, deload, scala), che partono dall'anamnesi; «Crea la scheda» costruisce la scheda (`planFromAuto`, «Scheda dalle impostazioni»; ricrearla per lo stesso paziente sostituisce la bozza in sospeso). Sotto, «Oppure parti da un protocollo salvato». Non ci sono più le carte «Scheda automatica» e «Protocollo da parametri»; `AutoDialog` resta solo per modificare i protocolli da parametri già salvati. «Salva come protocollo» è un pulsante nella barra della scheda. Test: `ui.train-impostazioni`.
- Una scheda nuova nasce «in sospeso» finché non si preme «Salva scheda» (`draft: true`, `persistPlan(p, forceDraft)`); una salvata che cambia torna in sospeso sullo stesso file. «Nuova scheda dall'ultima» (`nextCycle` in `schede-allenamento/src/App.jsx`, comando `next` dello Studio) copia l'ultima scheda salvata in un file nuovo (`copyOfLast`, `copyOf`); una seconda pressione riapre la copia in sospeso. Rosso delle modifiche (dal 27/11/2026): «Nuova scheda dall'ultima» salva in `plan.base` la fotografia della scheda di partenza (`changeBase` in `schede-allenamento/src/engine.js`: per ogni settimana e per la pagina Professionista, chiave `P`, blocco → firma di ciò che legge il paziente); `resolveSession` mette `r.chg` (`new`, `changed`, `manual`) su ogni riga. `b.red` true/false dal menu ⋯ della riga («Segna in rosso» / «Togli il rosso»); `plan.showChanges = false` lo nasconde (riga sopra la scheda, `ChangesBar` in `Editor.jsx`). Rosso nell'editor (`.chgw.chg`), nella vista Paziente e nella pagina stampabile (`tr.chg`, legenda) e nel PDF (`redden` in `pdf.js`). Il rosso vecchio non passa alla scheda successiva né ai protocolli (`reId` toglie `red`). Test: `ui.train-rosso`.
- Il registro carichi (`plan.log`) non si copia in un'altra scheda e un protocollo creato da una scheda non porta il nome del cliente.
- «Note importanti» (`plan.important`): solo per il professionista, non vanno nel PDF né nei protocolli e non compaiono in modifica protocollo.
- Con `?embed=1` (dentro lo Studio) cliente, intestazione dei PDF e salvataggio dei file arrivano dal guscio.

- Tipo di esercizio «Cardio» (dal 28/11/2026, `CARDIO` e `profilesOf` in `schede-allenamento/src/engine.js`): le «ripetizioni» del tipo sono i **minuti** (20/25/30, deload 15), niente recupero né RIR; l'intensità («pendenza 10%, 5,5 km/h») è `b.intensity`, scritta sotto il nome nell'editor e mostrata al paziente (vista, PDF, testo). Gli esercizi della categoria `cardio` nascono con questo tipo e 1 serie. Non conta nelle serie della seduta né nel volume per muscolo; conta nei minuti. Le schede e i protocolli di prima non hanno il tipo salvato: c'è comunque (`profilesOf`) e si salva nella scheda solo quando lo si modifica in «Tipi di esercizio». Colonne pronte da `rowCells`. Test: `train-cardio.test`, `ui.train-struttura`.
- «Parte generale» (scheda e dieta, dal 28/11/2026): in entrambe un riquadro che si apre e si chiude (chiuso di default, a destra di cosa è fatto), sotto il piano o le sedute; nella dieta `GeneralCard` in `src/ui/proview.jsx` contiene `GeneralDoc` (`src/ui/general.jsx`, dal 30/11/2026): gli stessi blocchi di sempre (`text` con `kind` h2/h3/p/ul/note, `table`, `pagebreak`, `hidden`) scritti come un documento, con lo stesso sistema della scheda (titoli comprimibili, «Comprimi / Espandi tutto», strumenti al passaggio del mouse: tipo, aggiungi sotto, su/giù, duplica, «solo professionista», elimina; per le tabelle «prima riga come intestazione»; in fondo «+ Titolo … Nuova pagina» e «Da un altro protocollo…»). Le regole di compressione sono in `src/docfold.js`, condiviso con l'allenamento. Test `ui.dieta-generale`. Nella scheda (dal 30/11/2026) i testi iniziali sono **blocchi liberi** come nella dieta, senza struttura fissa: `plan.text.blocks = [{ id, kind: 'h2'|'h3'|'p'|'ul'|'note', text, hidden? }]` (titolo, sottotitolo, paragrafo, elenco con una voce per riga, nota in evidenza, `pb` = nuova pagina nel PDF); `hidden` = «solo professionista», non va nel PDF né nella vista Paziente. Ogni titolo si comprime (un titolo fino al titolo seguente, un sottotitolo fino al sottotitolo seguente), con «Comprimi / Espandi tutto». Nel PDF ogni titolo o sottotitolo resta sulla stessa pagina dei testi che lo seguono (`genGroups`: gruppi `unbreakable` fino a circa una pagina, oltre almeno titolo e primo testo); «Nuova pagina» manda il gruppo seguente a pagina nuova (anche nella pagina stampabile). Calcoli in `schede-allenamento/src/general.js` (`normText`, `genBlocks`, `genForClient`, `genGroups`; `hiddenByFold` da `src/docfold.js`), editor in `General.jsx`. Le schede e i protocolli di prima (`principi`, `riscaldamento`, `progressione`, `legenda`) si leggono a blocchi con lo stesso contenuto (`legacyToBlocks`: una parte spenta nella vista Paziente diventa «solo professionista», la riga RIR della legenda diventa RPE con quella scala) e passano ai blocchi alla prima modifica. Nella vista Paziente l'opzione è una sola: `clientView.general`. `data/cover.json` (testi di partenza) è già a blocchi; `fitScale` adatta la legenda alla scala RPE nelle schede nuove. Test: `train-general.test`, `ui.train-struttura`.
- Programma e schede (dal 30/11/2026, `src/phases.js`, `schede-allenamento/src/Program.jsx`): il file del paziente è un **programma** diviso in **schede** (Scheda 1, 2… e lo scarico finale). Nei dati le schede restano le «settimane» di prima (chiavi '1'…'N' e 'D' in `block.over`, `block.weekNote`, `plan.weekNotes`, `plan.base`, `plan.log`): niente di salvato cambia. In più `plan.phases = { [chiave]: { name?, dur?: { n, u: 'w'|'m' } } }` (nome e durata di una scheda), `plan.params.dur` (durata di partenza delle schede, di serie 4 settimane), `plan.params.deloadDur` (scarico, 1 settimana), `plan.start` (inizio; se manca vale `plan.date`), `plan.params.split = 'settimane'` (programma settimana per settimana: «Settimana 1, 2…», 1 settimana l'una) e `clientView.showPhaseDur` (durata e date sotto il titolo di ogni scheda nel PDF e nella vista Paziente; spento di serie). Riquadro «Schede e durata» nella pagina Professionista (inizio, durata di ogni scheda, nome e durata scheda per scheda con le date, «Aggiungi scheda», togli l'ultima o lo scarico con conferma se ha modifiche/note/carichi, «Mostra durata e date al paziente»); nella pagina «Schede» l'intestazione della scheda aperta (`PhaseHead`) e «+ Scheda». Le schede seguono ancora la progressione dei profili (colonna `(n-1) % 6`, scarico = ultima colonna, cambio esercizi ogni `blockLen` schede). Registro carichi: in una scheda di più settimane si sceglie la settimana («Carichi della settimana…»); la settimana 1 usa la chiave della scheda, le altre `'3.2'`, `'3.3'`… (`logKey`, ordine in `src/lifts.js`). Nella cartella del guscio ogni programma dice quante schede ha e quale è in corso (`trainExtra` in `studio/src/Pages.jsx`). I testi dell'interfaccia parlano di «programma» per il file e di «scheda» per le sue parti (`words` in `Editor.jsx`, `phaseWord`). Test: `train-schede.test`, `ui.train-struttura` (PR1–PR10, AE…).
- Schede consegnate e «Passa alla prossima scheda» (dal 30/11/2026): `plan.sent = { [chiave]: 'AAAA-MM-GG' }` si scrive da solo quando si esporta il PDF di una scheda sola o si copia il testo per WhatsApp di una scheda (azione `phase.sent`), e a mano con «inviata / segna inviata» nel riquadro «Schede e durata» e in testa alla scheda aperta. `progressOf`/`nextPhaseOf` (`src/phases.js`) dicono l'ultima inviata e da quale ripartire (senza segni: la scheda in corso secondo le date, poi la prima). «Passa alla prossima scheda» (cartella dello Studio, Home dell'allenamento, riquadro del programma, menu ⋯) riapre l'ultimo programma sulla scheda da consegnare e la sceglie per il PDF (`clientView.weeks`, il pulsante diventa «PDF paziente · Scheda 4»); a programma finito il pulsante torna «Nuovo programma dall'ultimo». La copia con il rosso resta nel menu ⋯ («Nuovo programma da questo (con il rosso)»): la copia non porta `sent` né `start`. Nomi e durate delle schede (`phases`) passano ai protocolli. Navigazione: «Indietro» nella barra (e Alt+←) torna alla pagina e alla scheda di prima (`go`/`goBack` in `App.jsx`); «‹ Programma» in testa a una scheda riapre «Schede e durata»; «Apri ›» su ogni riga del riquadro apre la scheda. Test `train-schede.test` (G1–G7), `ui.train-struttura` (AO2–AP9).
- PDF di una scheda sola (dal 30/11/2026): freccia accanto a «PDF paziente» (`TopBar.jsx`, `exportPdf(week)` in `App.jsx`) o «Schede incluse» nella vista Paziente; il file si chiama «ALLENAMENTO - COGNOME NOME - AAAA MM» e con una scheda sola finisce con « - SCHEDA 2», « - SCARICO» o il nome dato alla scheda (`planFileName(plan, week)` in `engine.js`, `phaseFileSuffix`). La scelta dalla freccia non cambia quella salvata nel programma. La copertina dice «Programma di allenamento» o, con una scheda sola, «Scheda di allenamento».

## 5. Cartelle paziente

Il guscio («Studio»): elenco pazienti con ricerca (Ctrl/Cmd+K) e, per ciascuno, una cartella con sette schede: **Anamnesi**, **Controllo**, **Misurazioni**, **Dieta**, **Allenamento**, **Andamento** (con le foto) e **PDF** (i PDF esportati).

**File** (`studio/src/`)

- Struttura: `App.jsx` (pagine, riquadri delle due parti, copie di sicurezza, salvataggio dei file), `Pages.jsx` (elenco pazienti, `Folder` con le schede, libreria), `Setup.jsx` («Il mio studio»), `Data.jsx` (finestra «Dati»), `Tour.jsx`, `ui.jsx`, `util.js`, `host.js`, `main.jsx`.
- Schede: `Anamnesi.jsx` (con `anamnesi/`) · `Controllo.jsx` (il colloquio di ogni visita; aprire un controllo scrive la data di oggi e aggiunge la colonna nelle Misurazioni) · `Misure.jsx` (tabella come nel foglio: righe = misure, colonne = date; con `misure/`: `celle.jsx` le celle della tabella, `incolla.jsx` la finestra «Incolla da Excel», `copia.jsx` la copia negli appunti, `Confronto.jsx` il riquadro «Da una visita all’altra») · `Andamento.jsx`, `Grafici.jsx`, `Fuel.jsx` (grafici, relazione da consegnare, carboidrati nei giorni di allenamento).
- Calcoli puri in `src/`: `misure.js` (righe, variazioni fra visite, tendenza del peso, incolla e copia da Excel) · `track.js` (misure, esami e test fisici nel tempo; unione di file) · `fuel.js` · `measCharts.js` (grafici SVG) · `measPdf.js` (relazione).
- Archivio: `studio/src/data.js` (`createPatient`, `renamePatient`, `deletePatient`, `readAll`, `reconcile`, `deriveList`, `searchPatients`, `exportPatientFile`).

**Dati salvati**

- `studio.patients.v1`: elenco di `{ id, surname, first, contact, notes, createdAt, updatedAt, anam, meas }`. `meas = { v, u, rows[{ id, d, v, n, q, u }], goals, refs, custom, fuel }`: ogni riga è una visita con i valori per voce.
- Piani dieta in `sd.pat.v1` (cartella per nome), schede in `schede.v1.plans` (campo `client`).
- Il legame fra anagrafica e piani è **il nome** (`keyOf`, `normName`): `reconcile` riallinea; rinominare un paziente aggiorna dieta e schede; **eliminarlo toglie anagrafica (con anamnesi e misure), cartella dieta e schede**.
- Un piano compare fra i «Da ricontrollare» dopo 42 giorni.
- «Senza visita da 2 mesi» (elenco pazienti): chi ha l’ultima misurazione con dati di più di 2 mesi fa (`lastVisitOf` in `src/track.js`; controlli vuoti e date future non contano), in ordine da chi manca da più tempo. Prova: `test/ui.studio-visite.mjs`.

**Test**

- `ui.studio` · `misure.test` · `track.test` · `fuel.test`; nella dieta da sola `ui.cartelle-pazienti` e `ui.sospeso-copie`.

**Regole**

- Tutto ciò che sta nella cartella è dato personale (`DATA_KEYS`): solo dispositivo e file di copia, mai nel `db` (vedi la sezione Privacy di [CLAUDE.md](../CLAUDE.md)).
- Nome, qualifica, studio e contatti dello studio (`studio.prac.v1`) li scrive l'utente al primo avvio; nel codice non c'è nessun nome.
- La cartella di un singolo paziente si esporta e si reimporta (`kind: patient`).

## 6. PDF e file

Chi costruisce cosa e chi lo salva. pdfmake si carica solo alla prima esportazione (`ensurePdfMake`, in `src/pdf.js` e in `schede-allenamento/src/pdf.js`): da `vendor/` nella compilazione locale, da cdnjs (versione 0.2.7, la stessa provata nei test) in quella da pubblicare (`__PDFMAKE_BASE__`). I font Poppins si scaricano da `data/poppins-vfs.json`. Palette comune ai PDF: `src/pdftheme.js`.

| File prodotto                                    | Costruito da                                                                                                                | Test                                                                                                  | Da sapere                                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| PDF del piano dieta (paziente)                   | `src/pdf.js` (`buildPdfDef`, `makePdfBlob`), `src/app/exports.js`                                                           | `pdf.all`, `ui.pdf-aspetto`, `ui.calorie-paziente`                                                    | Senza calorie salvo interruttore; modifiche in rosso con legenda; note importanti solo se spuntate       |
| PDF del piano settimanale                        | `src/week/pdf.js`                                                                                                           | `week.pdf`                                                                                            | Una pagina A4 orizzontale, 7 giorni × pasti, senza note né calorie                                       |
| PDF della lista della spesa                      | `src/week/shoppingpdf.js`                                                                                                   | `shopping.test`                                                                                       | A4 verticale, reparti su due colonne, quadratino da spuntare                                             |
| PDF dell'anamnesi                                | `src/anamPdf.js` (`buildAnamPdfDef`, `makeAnamPdfBlob`) tramite il comando `anamPdf` della dieta                            | `anamnesi-stampa.test`, `ui.studio`                                                                   | Solo campi compilati; **mai** note riservate né importanti. Nome: `Anamnesi_<Cognome>_<Nome>_<data>.pdf` |
| PDF della relazione sull'andamento               | `src/measPdf.js` (`makeMeasReportBlob`) tramite `measReport`; grafici `src/measCharts.js` → PNG con `studio/src/measImg.js` | `misure.test`                                                                                         | Per il paziente: riepilogo, grafici scelti, peso visita per visita                                       |
| PDF della scheda di allenamento                  | `schede-allenamento/src/pdf.js` (`buildPlanPdfDef`, `makePlanPdfBlob`, `preparePdfImages`)                                  | `ui.train-struttura`                                                                                  | Niente appunti privati; immagini JPEG da ~200 px, una volta per esercizio                                |
| Pagina stampabile e testo per WhatsApp           | `schede-allenamento/src/Client.jsx` (`clientDocHtml`, `clientText`)                                                         | `ui.train-struttura`                                                                                  | Stesso contenuto della vista Paziente                                                                    |
| Excel dell'anamnesi                              | `src/anamSheet.js` (`buildAnamSheet`) con `src/xlsx.js` e `src/zip.js`, dal guscio (`QuadroInsieme.jsx`)                    | `anamsheet.test`, `xlsx.test`, `ui.studio`                                                            | File completo, con note riservate e importanti; formule vive e grafici veri                              |
| `.json` di piani, cartelle, protocolli, alimenti | `src/app/exports.js`, `src/app/patients.js`, `src/app/protocols.js`; lettura nell'allenamento in `src/app/importers.js`     | `ui.cartelle-pazienti`, `ui.menu-file`, `ui.home-protocolli`, `ui.tabella-alimenti`, `train-app.test` | I file esportati portano un tipo (`kind`) che permette di riconoscerli all'importazione                  |
| Copie di sicurezza                               | `studio/src/data.js` (`buildBackup`)                                                                                        | `ui.studio`                                                                                           | Vedi la sezione 7                                                                                        |

**Salvataggio.** Dentro lo Studio ogni parte chiama `window.__studioHost.saveFile`, che copia i dati nel mondo JavaScript della pagina principale (il permesso di Claude controlla il tipo dei dati) e usa `window.claude.use('downloads')`. Fuori da Claude il guscio usa un normale download (`<a download>`). Le due parti da sole hanno un proprio `saveFile` (`src/pdf.js`, `schede-allenamento/src/store.js`) con lo stesso criterio.

**Regole**

- pdfmake 0.2.7 perde i blocchi `unbreakable` annidati: il codice tiene solo quello più esterno (`flat` in `src/pdf.js`). I test `pdf.all` e `week.pdf` verificano che nessun contenuto vada perso e che non ci siano pagine vuote.
- Per vedere un PDF in un test si usa `pdftotext -layout` (poppler-utils); per un Excel, LibreOffice (`soffice`) ricalcola le formule e confronta con i valori scritti.
- I PDF che escono dalla cartella di un paziente hanno solo ciò che serve a lui: vedi le regole di privacy in [CLAUDE.md](../CLAUDE.md).
- **Vista Paziente = PDF (dal 2/12/2026).** Nella dieta e nell'allenamento la vista Paziente è divisa in fogli A4 con margini, piè di pagina («professionista · titolo», paziente, «Pagina x di n») e interruzioni di pagina uguali al PDF, così il file finito si vede da lì (non c'è un lettore di PDF: niente librerie in più). `src/paginate.js` (puro DOM, usato da tutte e due) sposta i blocchi segnati `data-pu` (non si spezza), `data-kn` (titolo: resta con il blocco dopo), `data-pb` (pagina nuova) con le stesse regole di `pdf.js`: pasto fino a 18 righe intero, altrimenti titolo con il primo blocco (i primi due se il primo è un testo); alternativa con titolo, introduzione e prima opzione insieme, opzioni fino a 14 righe intere; tabelle fino a 12 righe intere; nell'allenamento ogni scheda su una pagina nuova, sedute fino a 16 righe (9 con le immagini) intere, gruppi della parte generale come `genGroups`. Misure in punti come pdfmake: interlinea moltiplicata per quella di Poppins (1,4) e margini che si sommano (contenitori flex). `makePaged(React)` disegna i fogli e rimpicciolisce tutto alla larghezza disponibile. Dieta: `PatientDoc` con `paged` (`src/ui/patientdoc.jsx`, stili `.pdfish` in fondo a `src/styles.css`); allenamento: `schede-allenamento/src/clientpaged.js` (`pagedSheetHtml`, `endHtml`, stili `PG_CSS` in `style.js`). Chi cambia `pdf.js` deve cambiare anche la vista. Test: `ui.paziente-pagine` (stesse pagine e stessi pasti per pagina del PDF, interruzione di pagina, finestra stretta), `ui.train-struttura` AE7–AE9.
- **PDF salvati nella cartella (dal 2/12/2026).** Ogni PDF esportato dallo Studio (dieta, scheda, anamnesi, relazione, qualunque altro) si archivia nella cartella del paziente aperto, o di quello il cui nome è nel nome del file (`keepPdf` in `studio/src/App.jsx`), nella scheda «PDF» della cartella (`studio/src/Documenti.jsx`): elenco per tipo, «Salva sul computer», «Togli» e «Anteprima (vista Paziente)» che apre il piano nella vista a pagine. I file stanno in IndexedDB `studio-media` (`studio/src/media.js`), solo sul dispositivo.
- **Invio dei PDF per email (dal 2/12/2026).** Nella scheda «PDF» della cartella, «Invia per email» (in alto o nella finestra di un PDF) apre `studio/src/Invio.jsx`; la logica senza interfaccia è in `studio/src/mail.js`, la cifratura in `src/pdfcrypt.js`.
  - Regole del Garante (linee guida sui referti on-line): non si invia senza indirizzo valido, **verifica dell'indirizzo** e **consenso** del paziente; il contenuto sta solo negli allegati, **cifrati con password** (PDF standard AES-256, V5 R6, scritto in casa sopra i PDF di pdfmake); la password si manda **per un altro canale**; parole sulla salute in oggetto o testo sono segnalate (`healthWords`); allegati con nome neutro («Piano alimentare 2026-12-02.pdf», senza il nome del paziente); **registro degli invii** in fondo alla scheda.
  - Dati: email, data del consenso (`mailOk`) e della verifica (`mailCheck`) stanno nell'anamnesi (sezione Consensi, anche nell'Excel), scritti con `setMail` di `studio/src/data.js` senza segnare l'anamnesi come compilata; password del paziente (sempre la stessa) e registro in `mail` del record in `studio.patients.v1` (dato personale). Nel Profilo («Email ai pazienti», `studio.prac.v1`): la **tua email** di mittente (`mailFrom`, obbligatoria per inviare: `From` del .eml; con Gmail parte dall'account collegato), la **copia nascosta a te** (`mailCopy`, Ccn) e tre **bozze** (`mailTpl.diet`, `.train`, `.altro`, con `{nome}` e `{professionista}`; vuote = quelle di serie di `DEFAULT_TPL` in `mail.js`). Nella finestra la bozza segue i PDF scelti (`tplKind`) finché non cambi il testo; si può cambiare a mano. Gli errori mostrano anche un «Dettaglio tecnico» (codice del connettore).
  - Modi: **Gmail** (invio o bozza) solo dentro Claude, con il connettore Gmail di chi usa il programma (capability `mcp`, manifest `Gmail`: `send_message`, `create_draft`); **bozza .eml** con `X-Unsent: 1` (Outlook classico e Thunderbird la aprono pronta da inviare; altri programmi come messaggio ricevuto); **solo PDF protetti** da allegare a mano. Fuori da Claude restano gli ultimi due.
  - Test: `pdfcrypt.test` (qpdf e pdftotext: senza password non si apre, con la password testo e pagina identici) e `ui.studio-email` (blocchi, .eml, PDF cifrati, Gmail simulato con errore, invio e bozza, registro).

## 7. Libreria e copie di sicurezza

Cosa resta nel browser, cosa va nel programma e come si salva e si ripristina tutto.

**File**

- `studio/src/data.js`: `LIB_KEYS`, `DATA_KEYS`, `SYNC_KEYS`, `K` (chiavi del guscio), `buildBackup`, `parseAnyFile`, `applyBackup`, `applyPatientFile`, `saveUndo`, `undoRestore`, `markBackup`.
- `studio/src/Data.jsx`: la finestra «Dati» (cosa sta nel programma, cosa resta sul dispositivo, salva e ripristina).
- `studio/src/cloud.js`: la libreria nel programma, nello spazio privato dell'utente (capability `db`, percorso `data/users/<id>/lib~…`, blocchi da 80000 caratteri più un documento `meta` con la firma). Confronto a tre vie con conflitto da risolvere a mano.

**Dati salvati**

- `studio.settings.v1` (`cloud`: sincronizzazione sì/no) · `studio.backup.v1` (firme e date delle ultime copie) · `studio.cloud.v1` (ultimo stato sincronizzato) · `studio.undo.v1` (dati sostituiti dall'ultimo ripristino).

**Test**

- `ui.studio`: la copia della libreria non contiene pazienti, anamnesi, piani né note personali; la copia dei pazienti ha l'anamnesi e non la libreria.

**Regole**

- Tipi di copia (`kind`): `data` (pazienti e dati personali), `library`, `full`, `patient` (la cartella di un paziente). Il ripristino può «unire» o «sostituire»; «Annulla» è possibile per 48 ore.
- Il `db` riceve solo `SYNC_KEYS` (libreria e profilo dello studio): **i dati dei pazienti non passano mai dal programma**. Senza `db` o senza accesso (`user`) tutto funziona lo stesso e la finestra «Dati» lo dice.
- Una chiave nuova va subito in `LIB_KEYS` o in `DATA_KEYS`; nel dubbio è un dato personale.

## Copie protette da password (dal 27/11/2026)

- `studio/src/crypt.js`: `encryptText`, `decryptText`, `isProtected` (WebCrypto, AES-GCM 256, PBKDF2-SHA256 310 000 passaggi, sale e IV casuali a ogni salvataggio). File: `{ studio: 1, protected: 1, kind, alg, kdf, iter, salt, iv, data }`, nome con `-protetta.json`.
- `studio/src/App.jsx`: `saveHealthFile` (copie «pazienti» e «completa», cartella di un paziente) chiede la password la prima volta (`PasswordSaveDialog` in `studio/src/Data.jsx`) e la tiene in memoria (`pwdRef`) finché la pagina resta aperta; `readFile` riconosce i file protetti e chiede la password (`PasswordOpenDialog`), poi segue il ripristino normale.
- Test: `test/crypt.test.mjs`, `test/ui.studio.mjs` (E3–E5).

## 8. Menu, Profilo, Marketing e Fatturato (dal 29/11/2026)

Il menu si apre cliccando il nome «Software Coach» in alto a sinistra (`studio/src/AppMenu.jsx`, `SECTIONS`): Profilo, Pazienti, Libreria, Marketing, Fatturato, poi Dati e Guida. Sotto il nome si legge la sezione in cui sei. Le pagine sono `page.name` = `profile`, `home`, `lib`, `mkt`, `fatt` in `studio/src/App.jsx`.

**Profilo** (`studio/src/Profilo.jsx`)

- Dati in `studio.prac.v1` (`readPrac`, `writePrac`, `normStudios` in `studio/src/data.js`): `name`, `title`, `studio`, `contact` (intestazione dei PDF, come prima), `albo` + `pdfAlbo` (iscrizione all'albo nei PDF: la aggiungono `studioPrac` in `src/embed.js` e `studioPro` in `schede-allenamento/src/embed.js`), `piva`, `pec` (solo per il professionista), `studios` (`[{ id, name, addr, city, note }]`), `online` («Online» tra gli studi).
- Si salva da sola mentre scrivi. Rinominare uno studio aggiorna le anamnesi che lo usavano (`renameStudio`). Gli studi già scritti nelle anamnesi (prima del Profilo, o in `anam.custom.v1`) vengono proposti con un clic.
- Nel codice non c'è più nessun nome di studio: `STUDIOS` in `src/constraints.js` è diventato `ONLINE`. L'elenco degli studi dell'anamnesi viene da `studiosOf` (`studio/src/marketing.js`): Profilo, «Online», studi già usati. Uno studio nuovo scritto nell'anamnesi entra nel Profilo (`addStudio` in `App.jsx`).

**Marketing** (`studio/src/Marketing.jsx`, calcoli in `studio/src/marketing.js`)

- Dati dell'anamnesi: `studio`, `source`/`sourceX` («come ci ha trovato»; di serie anche MioDottore, Sito web, Palestra o centro sportivo), `ref` («Consigliato da»: solo nell'Excel, mai nel PDF), `promo` (data del consenso alle comunicazioni promozionali, sezione Consensi). Visite = giorni distinti di misurazioni/controlli, piani e schede (`mktRow`).
- `mktStats`: pazienti del periodo (prima visita), attivi (ultimi 90 giorni), tornati (≥ 2 visite), consenso, da classificare, canali, studi, incrocio studio × canale, nuovi per mese, chi consiglia. Se nel Fatturato c'è la spesa «Pubblicità e marketing» dell'anno: costo per nuovo paziente.
- Tabella «Classifica i pazienti»: `setMkt` in `studio/src/data.js` scrive nell'anamnesi con `anam.mktAt` e **senza** toccare `anam.updated` (l'anamnesi resta «da compilare» se non lo era). Nelle copie unite vince l'anamnesi con la data più recente fra `updated` e `mktAt` (`newerAnam`). «Copia i contatti con consenso» copia «Cognome Nome: telefono» solo di chi ha `promo` e un telefono.

**Fatturato** (`studio/src/Fatturato.jsx`, calcoli in `studio/src/fatturato.js`)

- Dati in `studio.fatt.v1` (**dato personale**: `DATA_KEYS`, mai `SYNC_KEYS` né libreria): `{ v: 1, years: { AAAA: { m: [12 importi | null], extra: [{ id, d, t, v, k }], spese: [...] } }, tax }`. `normFatt` accetta file vecchi o rovinati.
- `calcYear`: incassi → integrativo (4%, compreso negli incassi se `incl4`; minimo `integrMin`) → reddito forfettario (`coeff` 78%) → soggettivo (15%, minimo `soggMin`) e maternità (`mat`) → se `deduct` si sottraggono dal reddito → imposta sostitutiva (`rate`, 5% che con `start` passa da solo al 15% dal sesto anno, `rateFor`) → netto = incassi − tasse e contributi + extra − spese; al mese ÷ 12; quota da accantonare. `projectYear` per l'anno in corso. Valori di serie: ENPAB 2026 (15%, minimo 1.309 €; 4%, minimo 106 €; maternità 103,29 €). Con `incl4: false, deduct: false, soggMin: 0, integrMin: 0` il conto è quello di un foglio fatto a mano (provato in `test/fatturato.test.mjs`).
- Soglie: forfettario 85.000 € (misuratore, con la proiezione), compensi sportivi esenti fino a 15.000 € (contributi INPS sopra 5.000 €, non calcolati).
- Grafici in `studio/src/minicharts.jsx` (linee per anno con mirino, colonne, barre, misuratore, riquadri): colori delle serie in ordine fisso (`SERIES`), testi sempre nei colori del testo, ogni valore leggibile anche nella tabella.

**Test**: `fatturato.test`, `marketing.test` (senza browser), `ui.menu-profilo` (menu, profilo, anamnesi, marketing, fatturato, privacy: fatturato fuori dalla copia della libreria, «Consigliato da» fuori dal PDF).

## Cestino dei piani eliminati

Eliminare una dieta o un programma di allenamento (dalla cartella dello Studio, dalla Home della dieta o dell'allenamento) non lo cancella: va nel cestino `studio.trash.v1` (`src/trash.js`, dato personale in `DATA_KEYS`) con data e paziente. Pagina «Cestino» dal menu dello Studio (`studio/src/Cestino.jsx`): «Ripristina» lo rimette nella cartella (per id, per nome o ricreandola), «Elimina definitivamente», «Svuota il cestino». Le voci più vecchie di 15 giorni si tolgono da sole ogni volta che il cestino si legge. La cartella del paziente dice quanti suoi piani sono nel cestino. Prove: `trash.test`, `ui.studio-cestino`.

## Stato delle cartelle

Ogni paziente può avere uno stato (`status` nel record di `studio.patients.v1`: `''` in corso, `standby`, `recall` da ricontattare, `done` percorso finito), con `statusNote` (nota a fianco) e `statusAt` (giorno in cui è stato scelto). Si sceglie nell'intestazione della cartella (`StatusBar` in `studio/src/Pages.jsx`); nell'elenco pazienti compaiono stato e nota sulla riga e i filtri per stato (solo se almeno una cartella ne ha uno). Stand by e percorso finito non contano fra «Da ricontrollare»; «Senza visita da 2 mesi» mostra solo le cartelle in corso (niente stand by, da ricontattare o percorso finito). Prova: `ui.studio-stato`.

## Sedute dell'allenamento come una tabella

Le righe degli esercizi sono compatte (una riga per esercizio, celle accostate). Le celle Esercizio, Serie, Reps, Recupero e RIR/RPE di una seduta formano una griglia (`schede-allenamento/src/grid.jsx`, `GridProvider` attorno all'editor in `App.jsx`): trascinando o con Maiusc+clic si selezionano più celle, Ctrl+C le copia con le tabulazioni (si incollano in Excel), Ctrl+V incolla un blocco copiato da Excel o Fogli Google dalla cella in alto a sinistra, e un valore solo riempie tutte le celle scelte. Incollando un nome nella colonna Esercizio si cerca l'esercizio in libreria (`src/fuzzy.js`). Tutto l'incolla è una sola modifica (`{type:'batch'}` nel riduttore), quindi si annulla in un passo. Frecce su/giù e Invio passano alla cella sotto. Prova: `ui.train-griglia`.

## Foto del paziente nell'Andamento

Nella pagina Andamento, prima dei grafici, il riquadro «Foto» (`studio/src/Foto.jsx`): si caricano più foto alla volta con data, posa (fronte, lato, retro, altro) e nota; si rimpiccioliscono a 1280 px JPEG (più una miniatura da 320 px) per occupare poco; righe per data (le ultime 3, poi «Mostra tutte»), clic per vedere grande, cambiare o togliere; «Confronta» mette fianco a fianco due date nella stessa posa. Le foto sono in IndexedDB `studio-media` (`studio/src/media.js`, archivi `photos` e `files` con indice `pid`), **solo sul dispositivo**: né copie né `db`; si cancellano con il paziente (`deleteAllOf` in `deletePatient`). Prova: `ui.studio-foto`.

## Primo grafico dell'Andamento: massa grassa e massa muscolare in kg

Nella pagina Andamento il grafico grande parte da «Massa grassa (kg)» in rosso (peso × % di grasso misurata o stimata, `fatKg` di `src/misure.js`) e «Massa muscolare (kg)» in blu: quella misurata (nuova voce `muscolo`, «Massa muscolare misurata» nelle Misurazioni, in kg) oppure, se manca, la massa magra (`leanKg`, peso − massa grassa), detto sotto le voci. Asse X il tempo, asse Y i kg. Senza la % di grasso il grafico parte dal peso come prima. Prova: `ui.studio-andamento`.

## Uscita da un piano in sospeso e piani in lavorazione (dal 2/12/2026)
- La freccia col nome del paziente sopra dieta o allenamento torna alla cartella sulla scheda **Dieta** o **Allenamento** (non più all'anamnesi).
- Uscendo da un piano «in sospeso» (nuovo o cambiato e non salvato) con qualunque comando del guscio (freccia, Anamnesi/Dieta/Allenamento in alto, menu, ricerca) si apre `studio/src/Uscita.jsx`: **Salva** (comando `settle` delle parti, come il pulsante «Salva»), **Lascia in lavorazione** (resta in sospeso), **Esci senza salvare** (piano nuovo: si toglie, con la cartella dieta nata solo per lui; piano già esistente: torna com'era entrando), **Resta nel piano**. Logica: `openPlanStatus` e `leaveGuard` in `studio/src/App.jsx` (il guscio tiene la chiave dei piani com'era entrando, `enterRef`), `planRecord` e `restorePlanFrom` in `studio/src/data.js`. Prima di riscrivere i piani il guscio chiude il piano nella parte e aspetta che `where` lo dia chiuso, così il salvataggio automatico non lo rimette.
- Elenco pazienti: etichetta «In lavorazione: dieta / allenamento» sulla riga, filtro «In lavorazione» e questi pazienti sempre in cima (`pinWip`, tranne mentre si cerca) (`wipOf` in `studio/src/Pages.jsx`). Test `ui.studio-uscita`.

## Protocolli di Alessio e protocolli di esempio (dal 2/12/2026)
- I protocolli di serie attuali (dieta: 9 in `data/protocols.json`; allenamento: 5 in `schede-allenamento/data/protocols.json`) sono di Alessio e restano solo nella sua versione.
- Esempi per tutti: «Esempio · Mediterranea» (`data/protocols-esempio.json`: colazione a scelta, spuntino, pranzo e cena con scambi di carboidrati e proteine) e «Esempio · Full Body 2 volte a settimana» (`schede-allenamento/data/esempio.json`: sedute A e B da 5 esercizi, 4 settimane). Nella versione di Alessio compaiono in fondo, dopo i suoi.
- `npm run build:vendita` → `dist-studio-vendita/` senza i protocolli di Alessio. Test `ui.vendita`.
