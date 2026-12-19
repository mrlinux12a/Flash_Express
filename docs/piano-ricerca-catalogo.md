# Piano: la ricerca e il catalogo di db_serio nell'app (17/12/2026)

Richiesta dell'utente (17/12/2026): il motore di ricerca della pagina di `db_serio` e i suoi elementi (articoli, foto, miniature)
vanno nell'app. «La ricerca deve adattarsi al cellulare, e deve essere fatta bene anche a livello di design, non dico figa ma
almeno le misure e leggermente carina, con anche le domande che fa ora».

## Come riprendere dopo un clear

1. Leggi questo file tutto. Poi leggi la sezione «Fatto» della fase in corso, se c'è.
2. Parti dalla **prima fase non spuntata** in «Stato». Non rifare le fasi spuntate.
3. A fine fase: spunta la fase, scrivi sotto la fase una sezione «Fatto (data)» con cosa è cambiato, i file toccati, come è
   stato provato e cosa resta aperto. Solo dopo si fa clear.
4. Le regole di sempre restano: niente commit, push, deploy o scritture sul database della VPS senza il via esplicito.

## Stato

- [x] Fase 0: decisioni e punto di partenza
- [x] Fase 1: dati riallineati e motore acceso sul PC
- [x] Fase 2: il ponte nel server dell'app (ricerca + domande + scheda del prodotto, in JSON)
- [x] Fase 3: bozza grafica per il telefono, approvata dall'utente
- [x] Fase 4: il sito sul telefono (PWA)
- [ ] ~~Fase 5: l'app mobile (Expo)~~ (saltata: decisione della fase 0, solo il sito)
- [ ] Fase 6: online sulla VPS (solo col via)

## Cosa c'è già (verificato il 17/12/2026)

**Progetto del catalogo**: `C:\Users\SAMSUNG\lavoro\flash_express\db_serio` (git suo, README e CLAUDE.md suoi).
- Database locale `db_serio_finale`: 44.372 articoli in 29 cataloghi, 1.059 famiglie/tipi, 205.596 attributi del catalogo +
  46.168 ricavati (`attributo_tutti`). Dump del 15/12: `db_serio_finale_2026-12-15.dump`.
- Sito `web/server.py` (Python 3.15, porta 8001; in `db_serio/.claude/launch.json` si chiama `db-serio-web`). Il motore
  (`web/motore.py`) costruisce l'indice in memoria all'avvio (10-20 s).
- Le **domande** sono il «banconista»: `web/banco.py` + `/api/banco` (una domanda alla volta: impianto, giunzione, tubo, misura,
  forma, marca…, «Non so / tutti», «Altre…», fino a 8 pezzi con foto sotto ogni risposta). **Metà della logica sta nel browser**:
  in `web/index.html` il blocco puro da `/* ================= FAMIGLIE` a `// == fine della logica delle schede` (più la riga
  `const norm = …`) decide su quali tipi chiedere (`schedePerFrase`, `tipiBanco`, `riscrivi`, `serveCorrezione`,
  `fraseCorretta`); fuori dal blocco ci sono `tipiBancoRiserva` (righe ~1349-1375) e `bancoCerca`/`avviaBanco` (~1376-1500,
  ~1959). `prova_categorie.py` esegue già quel blocco con **node** + `vm` leggendolo da `index.html`.
- Foto: `foto/<Catalogo>/<codice>.jpg` + `foto/<Catalogo>/_file/` collegate da `mappa.json`; circa 17.500 file, 2 GB.

**App** (`APP.2`, branch `test/v3-unione`, merge ancora non committato):
- `scripts/db/importa_catalogo_nuovo.js` (+ `.py`) porta il catalogo nell'app: articoli (upsert per `codice`, gli id restano),
  macro → categoria → tipo in `sottocategorie`, varianti, foto ritagliate ≤600 px `.webp` in `public/img/prodotti/nuovo/`
  (11.442 file, 128 MB, **media 11 KB**: le miniature a parte non servono finché non si misura una lentezza), copertine in
  `public/img/categorie` e `sottocategorie`. Fatto dall'amico il 12/12 da `C:\Users\hp\Documents\Database`.
- In `database_unito` (il `DATABASE_URL` del PC): 44.372 articoli attivi, **tutti con lo stesso `codice` di `materiale`**;
  37.061 con foto, 7.311 senza.
- `src/logica/catalogo/motore.js` chiama `/api/articoli` del motore e `catalogo.cercaProdotti` lo usa (sito `/cerca`, `/api/cerca`
  e app `/api/v1/cerca`). È acceso solo con `MOTORE_RICERCA_URL`, che **oggi non c'è** né nel `.env` né in `launch.json`:
  l'app usa ancora la ricerca interna.
- **Non c'è**: il banconista nell'app, gli attributi del prodotto nell'app (l'import li usa solo per varianti ed etichette dei
  tipi), una scheda del prodotto, il motore sulla VPS, le foto sulla VPS.

**Strumenti sul PC (verificati)**: `py -3.15` con psycopg2, Pillow 13, openpyxl, requests; Node 22.14; Postgres locale con
`database_unito` e `db_serio_finale`; browser pane per le prove a misura di telefono; `mobile/` con le sue dipendenze installate.

## Scelte del piano (proposte: si confermano nella fase 0)

1. **Il motore resta quello di db_serio, in Python, usato così com'è** (come dice già «Ricerca del database» in
   [catalogo-e-ricerca.md](catalogo-e-ricerca.md)). Riscriverlo in JS (circa 3.000 righe tra `motore.py` e `banco.py`) vorrebbe
   dire due motori da tenere uguali.
2. **La logica delle schede (JS) non si copia**: il server dell'app la legge da `db_serio/web/index.html` con `vm`, come fa
   `prova_categorie.py`. Serve la variabile `MOTORE_CARTELLA` (la cartella di db_serio). Se l'utente preferisce, la si sposta in
   `db_serio/web/schede.js` usato sia dalla pagina sia dall'app (tocca il progetto db_serio).
3. **Il telefono non parla col motore**: parla solo col server dell'app, che chiama il motore e risponde con i prodotti
   dell'app (prezzi, varianti, disponibilità, foto dell'app). Le foto vengono sempre da `public/img/prodotti/nuovo/`, mai da
   `/foto/` del motore.
4. **Un solo JSON per sito e app** (fase 2), così le fasi 4 e 5 sono solo disegno.
5. **Design fatto qui**, non in Claude Design: bozza HTML con dati veri, vista nel browser pane a 375 px e 390 px, approvata
   dall'utente prima di toccare le pagine (fase 3). Claude Design resta un'alternativa per la sola bozza, se l'utente la vuole:
   gli si passa il JSON di esempio della fase 2, come per l'area admin (`docs/design-admin/`).
6. **Motore spento o lento** (timeout 4 s): niente domande, vale la ricerca interna di adesso. La ricerca non deve mai
   fallire per colpa del motore.

## Fase 0: decisioni e punto di partenza

Da chiedere all'utente prima di scrivere codice:
- Il merge `test/v3-unione` non è committato: si committa prima, o si lavora sopra così? (Decide l'utente.)
- Sito sul telefono **e** app Expo, tutti e due? (Proposta: sì, prima il sito, poi l'app.)
- Scelte 1, 2 e 5 qui sopra.
- Le risposte già date al banconista: «niente chip di filtro cliccabili» è una regola presa ([catalogo-e-ricerca.md](catalogo-e-ricerca.md)).
  Proposta: una riga di testo «Acqua · A pressare · Multistrato» con il pulsante «Indietro» (toglie l'ultima) e «Ricomincia»,
  niente chip. Confermare.
- Nessun riquadro «Affina» (regola del 13/12/2026): resta così.

Fine fase: decisioni scritte qui sotto in «Fatto».

### Fatto (17/12/2026)

Decisioni dell'utente:
- **Merge committato prima**: commit `1cc092ac` «Merge branch 'main' into test/v3-unione» (niente push). Questo piano e la
  riga in `CLAUDE.md` sono rimasti fuori dal commit: vanno con il lavoro della ricerca.
- **Solo il sito** (PWA sul telefono). L'app Expo resta com'è: la fase 5 si salta. Il JSON della fase 2 resta comunque uno
  solo (`/api/ricerca`); `/api/v1/ricerca` per l'app non si fa finché non serve.
- **Scelta 1 confermata**: il motore resta quello Python di db_serio, usato così com'è.
- **Scelta 2 confermata**: il server dell'app legge il blocco puro da `db_serio/web/index.html` con `vm` (come
  `prova_categorie.py`), db_serio non si tocca. Se il blocco non si trova: domande spente e una riga di log.
- **Scelta 5 confermata**: bozza grafica fatta qui, HTML con dati veri, vista nel browser pane a 375 e 390 px.
- **Risposte date**: una riga di testo «Acqua · A pressare · Multistrato» sopra la domanda, con «Indietro» (toglie
  l'ultima) e «Ricomincia»; il tasto indietro del telefono toglie l'ultima. Niente chip, niente riquadro «Affina».

Spiegato all'utente da dove nascono le domande, con il motore acceso sul PC (porta 8001) e il blocco di `index.html` fatto
girare con node: «tee 16» → 16 tipi di Tee, 49 pezzi → «Per che impianto?» Acqua 43 · Gas 6 · Scarico condensa 2 → Acqua →
«Come si collega?» A pressare 30 · A stringere (compressione) 13 · A innesto rapido 2 · A saldare / brasare 2. Il passo 1
(sinonimi, `dividiFrase`, `tipiBanco`) è nel JS della pagina; il passo 2 (pezzi e prossima domanda, `banco.prossima`) è nel
motore. Nota per la fase 2: `/api/famiglie` risponde `{famiglie, riscritture, copertine_categorie, …}`; `/api/banco` vuole
`famiglie` (id separati da virgola), `testo` (= `div.resto`), `r`, `frase`.

Resta aperto: niente di nuovo (le sovrapposizioni Squadra/Collaboratori del merge restano da decidere, fuori da questo piano).

## Fase 1: dati riallineati e motore acceso sul PC

1. Copia di sicurezza di `database_unito` (`pg_dump -Fc` in `backup/`).
2. `node scripts/db/importa_catalogo_nuovo.js "C:\Users\SAMSUNG\lavoro\flash_express\db_serio"` a secco: leggere i numeri
   (articoli, spenti, foto). Poi con `--applica`. Lo script lavora solo su database del PC.
3. Aggiungere a `.claude/launch.json` di APP.2 la voce del motore (`py -3.15 web/server.py` con la cartella di db_serio) e
   `MOTORE_RICERCA_URL=http://127.0.0.1:8001` al `.env` del PC (riga commentata in `.env.example` se c'è).
4. Prova: 10 frasi da idraulico (`curva 90 3/4`, `valvla sfera 1/2`, `tee 16`, `te 16 pressare`, `raccordo gas 3/4 f`,
   `0802N404`, `canapa`, `tubo multistrato 20`, `squadretta`, `pompa`) sul sito dell'app e sulla pagina di db_serio: stessi
   articoli in testa. Spegnere il motore: il sito risponde lo stesso con la ricerca interna.

Fatto quando: import applicato, motore acceso, le 10 frasi danno gli stessi primi risultati nei due posti.

### Fatto (17/12/2026)

- **Copia di sicurezza**: `backup/database_unito_prima_import_20261217_121631.dump` (`pg_dump -Fc`, 5 MB).
- **Import** da `C:\Users\SAMSUNG\lavoro\flash_express\db_serio`, a secco e poi con `--applica` (solo `database_unito` del PC):
  attivi 44.372 e spenti 16.399 come prima; **con foto da 37.061 a 40.363** (+3.302); 19 macro, 1.400 sottocategorie, 4.102
  gruppi. `public/img/prodotti/nuovo/` ora ha 12.275 file, 136 MB. Due foto illeggibili (Tece `tcb_8760002_tif.png`,
  `tcb_77920041_tif.png`: «Decompressed data too large»), saltate.
  **Attenzione**: lo script chiama `python`, che sul PC è il 3.12 **senza Pillow**. Si lancia mettendo il 3.15 prima nel PATH:
  `PATH="/c/Users/SAMSUNG/AppData/Local/Python/pythoncore-3.15-64:$PATH" node scripts/db/importa_catalogo_nuovo.js "<db_serio>" [--applica]`
  (in Git Bash). Lo script non è stato cambiato.
- **Motore acceso**: voce `motore-ricerca` (porta 8001, `cmd /c cd /d …\db_serio && py -3.15 web/server.py`) in
  `APP.2/.claude/launch.json` **e** in `app2/.claude/launch.json` (il browser pane di una sessione aperta da `app2` legge quello).
  `.env` del PC: `MOTORE_RICERCA_URL=http://127.0.0.1:8001` (copia di prima in `backup/.env.prima_di_motore`). `.env.example`
  non esiste: niente riga commentata.
- **Prova**: script nello scratchpad che confronta `/api/articoli?q=…&ordine=rilevanza&unisci=1` del motore (come la pagina di
  db_serio) con `catalogo.cercaProdotti`. Il confronto va fatto **per prodotto** (`prodotti[i].righe` del motore = le varianti
  di un prodotto dell'app), non per articolo. Risultato: **10/10 uguali nei primi 5 prodotti**, stesso numero di prodotti
  (es. `tee 16` 48, `curva 90 3/4` 37, `te 16 pressare` 28, `0802N404` 1). Lo stesso dal sito vero (server su 3002, utente demo
  `rossi`, `GET /api/cerca`) e `/cerca?q=tee+16` visto a 375 px. Motore spento (`MOTORE_RICERCA_URL` tolta) e motore
  irraggiungibile (porta 8099): la ricerca interna risponde lo stesso, una riga `[motore] … uso quella interna: fetch failed`.
- Le ricerche della prova sono finite nella tabella `ricerche` del database del PC (utente `rossi`).

Resta aperto:
- `canapa` dà 0 risultati sia nel motore sia nell'app: sinonimo o articolo mancante, lavoro di db_serio.
- La porta 3000 era occupata da un altro processo: il server dell'app è partito su 3002 (`minuteria-locale`).

## Fase 2: il ponte nel server dell'app

Nuovo `src/logica/catalogo/banconista.js` (commenti in italiano sopra ogni funzione, come il resto):
- all'avvio legge il blocco puro da `MOTORE_CARTELLA/web/index.html` con `vm` (come `prova_categorie.py`); se non lo trova,
  banconista spento con una riga di log;
- `famiglie` e `riscritture` da `/api/famiglie` del motore, in cache (si rileggono ogni 10 minuti);
- `ricerca(q, risposte)`: `riscrivi` → `serveCorrezione`/`fraseCorretta` (con `/api/suggerisci`) → `schedePerFrase` →
  `tipiBanco` (con la riserva di `tipiBancoRiserva`) → `/api/banco` → codici del motore trasformati in prodotti dell'app
  (`prodottiPerCodici`), foto dell'app;
- un codice scritto (`capito` con tipo `codice`) = niente domande.

JSON unico (sito `GET /api/ricerca`, app `GET /api/v1/ricerca`, con `limiti.ricerca` e il salvataggio in `ricerche` come oggi):
```
{ q, capito: [...], nota, risposte_date: [[dim, valore, testo]],
  domanda: { dim, testo, risposte: [{ v, testo, spiega, n, anteprima: [prodotto…≤8] }], altre: [...] } | null,
  prodotti: [prodotto…], n, altri }
```
`prodotto` = quello di `src/logica/catalogo/prodotto_json.js` (con `foto_url`, varianti, prezzo).

Scheda del prodotto: gli attributi. Proposta: l'import li copia in una tabella nuova `product_attributi (product_id, chiave,
etichetta, valore, ordine)` (blocco nuovo in `db/schema.sql`, applicato con `applica_blocco_schema.js` solo sul PC), così la
scheda funziona anche a motore spento. `GET /api/prodotto/:id` e `/api/v1/prodotti/:id`.

Prove (`test/catalogo/`): motore finto (server HTTP locale) per domande, «Non so», risposte, motore spento, motore lento
(timeout), codice scritto; `test/db/sql_parametri.test.js` deve restare verde. Esempio di risposta salvato in
`docs/ricerca-dati-esempio.json` (per la fase 3 e per Claude Design).

Fatto quando: `npm test` verde, le 10 frasi della fase 1 danno domande sensate dal JSON (stesse domande della pagina di db_serio).

### Fatto (17/12/2026)

- **`src/logica/catalogo/banconista.js`**: legge il blocco puro da `MOTORE_CARTELLA/web/index.html` con `vm` (si rilegge da solo se il file
  cambia; blocco non trovato = niente domande e una riga di log), `/api/famiglie` in memoria per 10 minuti (se il motore non risponde tiene le
  ultime), poi i passi della pagina: `/api/articoli` (codice scritto = niente domande) → `riscrivi` → `serveCorrezione`/`fraseCorretta` con
  `/api/suggerisci` → `schedePerFrase` → `tipiBanco` con la riserva (`tipiBancoRiserva` della pagina riscritta in JS: sono 25 righe fuori dal
  blocco puro) → `/api/banco`. I codici del motore diventano schede dell'app con **una sola lettura** (`catalogo.prodottiPerCodici`, ora
  esportata): pezzi e foto sotto le risposte, senza doppioni, saltando i codici che l'app non ha. Tutta la catena ha **6 s** al massimo (ogni
  chiamata 4 s, `motore.chiedi` ora esportata con `attesaMs`): oltre, niente domande. Ogni guasto scrive al massimo una riga al minuto.
- **`GET /api/ricerca?q=…&r=dim:valore;…`** (sito, `limiti.ricerca`, salvata in `ricerche` come `/api/cerca`). Il JSON è un po' diverso da quello
  scritto sopra, deciso facendolo:
  ```
  { q, banconista: true|false, r, nota, risposte_date: [{ dim, nome, v, testo }],
    domanda: { dim, testo, aiuto, risposte: [R], altre: [R] } | null,       R = { v, testo, spiega, n (prodotti), articoli, anteprima: [prodotto ≤ 8] }
    prodotti: [prodotto], n, altri, altri_pezzi: [testo], tutti: [prodotto] | null, troncato }
  ```
  `prodotti` = i pezzi del banconista; senza domande (`banconista: false`) sono i risultati di sempre e `tutti` è null. Con le domande `tutti` =
  i risultati di sempre (per «Vedi tutti i risultati»), calcolati in parallelo. `n` delle risposte = **prodotti**, `articoli` = quello che
  scrive la pagina di db_serio (es. «Filettato 17»). `testo` di una risposta data «*» è «Non so». Prodotto = `prodotto_json.js`.
- **Scheda del prodotto**: tabella nuova `product_attributi (product_id, chiave, etichetta, valore, ordine)`, blocco «Attributi del prodotto» in
  fondo a `db/schema.sql`, **applicato solo a `database_unito` del PC**. `importa_catalogo_nuovo.js` la riempie (anche da solo:
  `--solo-attributi [--applica]`, senza toccare articoli e foto): etichette e capitoli della scheda di db_serio (`SCHEDA_VOCI`/`DATI_CAPITOLI`),
  `materiale_gruppo` nascosto, «misure» solo se le uscite sono diverse. Applicato: **216.435 dati, 43.343 prodotti su 44.372**.
  `src/logica/catalogo/scheda.js` + **`GET /api/prodotto/:id`** → `{ prodotto: { …prodottoJson, scelta, attributi: [{etichetta, valore}],
  varianti: [{ …, attributi }] } }`, 404 se non c'è o è spento. Non chiede niente al motore.
- `.env` del PC: `MOTORE_CARTELLA=C:\Users\SAMSUNG\lavoro\flash_express\db_serio` (copia di prima in `backup/.env.prima_di_motore_cartella`).
- **Prove**: `test/catalogo/banconista.test.js` (11 prove: motore HTTP finto, blocco finto in una cartella temporanea, DB finto: domande, «Altre…»,
  anteprime, risposte e «Non so», correzione con `/api/suggerisci`, codice scritto, frase senza tipi, motore spento, irraggiungibile, lento,
  blocco mancante, `jsonRicerca`, scheda). `npm test`: 767 passate, 0 fallite (`sql_parametri` verde: nessuna interpolazione nuova).
  Dal sito vero (server su 3002, utente `rossi`): le 10 frasi danno **la stessa domanda con le stesse risposte e gli stessi numeri** della
  pagina di db_serio (es. `curva 90 3/4` «Come si collega?» Filettato 17 · A saldare 7; `pompa` «Che pezzo?» con 7 «Altre…»;
  `raccordo gas 3/4 f` «Ecco i pezzi», 3; `0802N404` e `canapa` niente domande in tutti e due). Tempi 0,2-2,2 s (la prima chiamata scalda le
  famiglie). `/api/prodotto/35830` dà gli 8 dati del Raccordo a T TECEflex e le 29 varianti con i loro.
- **Esempio per la fase 3**: `docs/ricerca-dati-esempio.json` (287 KB: prima domanda, dopo una e due risposte, «Altre…», «Non so», pochi pezzi,
  codice, nessun risultato, scheda), rifatto da `node scripts/verifica/ricerca_dati_esempio.js`.

Resta aperto:
- `/api/v1/ricerca` e `/api/v1/prodotti/:id` per l'app Expo non fatti (decisione della fase 0: solo il sito).
- Sulla VPS: blocco «Attributi del prodotto» e `--solo-attributi` da fare nella fase 6 (col via).
- La nota ««16» letto come «solo i pezzi con questa misura (62 …)»» è il testo di `lette` del motore, uguale alla pagina: si vede strana, da
  decidere nella bozza se mostrarla.
- «Pompa in linea» dà 14 prodotti ma 434 articoli: nella bozza va scelto quale numero mostrare (proposta: i prodotti, sono quelli che si vedono).

## Fase 3: bozza grafica per il telefono

Una pagina HTML statica (in `docs/design-ricerca/`) con i dati veri di `docs/ricerca-dati-esempio.json`, stile dell'app (solo
tema chiaro, colori e caratteri di `assets/css`), vista nel browser pane a 375×812 e 390×844, più una occhiata a 768 px.
Schermate: ricerca vuota, mentre si scrive, prima domanda, domanda con «Altre…», dopo due risposte, pochi pezzi trovati,
nessun risultato, motore spento, scheda del prodotto.

**Misure (obbligatorie, non solo «carino»):**
- Larghezza di riferimento 360-390 px, margini laterali 16 px, nessuno scorrimento orizzontale della pagina.
- Campo di ricerca fisso in alto: alto 48 px, testo **16 px** (sotto, iPhone ingrandisce la pagina), pulsante ✕ per svuotare;
  la tastiera non si chiude scrivendo (come `.ricerca-fissa` di adesso).
- Domanda: titolo 18 px seminero; risposte come pulsanti a tutta larghezza (o 2 colonne se il testo è corto), alti almeno
  48 px, testo 15-16 px, numero dei pezzi a destra in grigio; «spiega»/gamme sotto in 13 px; «Altre…» e «Non so / tutti»
  sempre in fondo, stile secondario; spazio tra pulsanti 8 px.
- Anteprima sotto la risposta: fila orizzontale scorrevole di massimo 8 foto da 64 px.
- Risposte date: una riga di testo sopra la domanda con «Indietro» e «Ricomincia» (vedi fase 0); il tasto indietro del telefono
  toglie l'ultima risposta (le risposte stanno nell'indirizzo, `r=dim:valore;…`, come in db_serio).
- Riga del prodotto: foto quadrata 72 px su bianco (`object-fit: contain`), nome 15 px al massimo su 2 righe, gamma e codice
  12-13 px, «+ Aggiungi» almeno 44×44 px. Foto mancante: riquadro grigio chiaro con icona, stessa misura.
- Scheda del prodotto: foglio dal basso; foto larga quanto lo schermo (alta al massimo 280 px), nome, varianti nelle tendine,
  attributi in tabella a due colonne (etichetta grigia, valore nero), «Aggiungi al carrello» fisso in basso, alto 52 px.
- Caricamento: righe segnaposto grigie, niente schermo bianco; «Cerco…» solo dopo 300 ms.
- Contrasto almeno 4,5:1 per il testo; tutto raggiungibile col pollice nella metà bassa per domande e Aggiungi.

Fatto quando: l'utente approva la bozza (o la sua versione da Claude Design). Le correzioni chieste si scrivono in «Fatto».

### Fatto (17/12/2026): bozza approvata dall'utente così com'è

- `docs/design-ricerca/bozza.html` + `dati.js` (rifatto da `fai_dati.js`) + [README](design-ricerca/README.md) con le scelte da
  approvare. Si guarda con la voce `bozza-ricerca` di `launch.json` (server statico su 8090, solo `127.0.0.1`), aggiunta sia in
  `APP.2/.claude/launch.json` sia in `app2/.claude/launch.json`: il browser pane non carica `dati.js` e le foto da file://.
- Provata nel browser pane a 375×812, 390×844 e 768×1024: tutte le schermate, risposta → domanda dopo, indietro che toglie
  l'ultima, scheda col foglio e la tendina delle varianti, stepper e «Vai al carrello», scrittura nel campo con la tastiera che
  resta aperta, nessuno scorrimento di lato.
- Differenza dal piano: nelle righe lo stepper `− N +` del sito invece di «+ Aggiungi» (regola delle righe compatte del
  16/10/2026). Il resto delle misure è quello scritto qui sopra.
- **Approvata dall'utente il 17/12/2026 senza correzioni** (comprese le tre scelte: stepper nelle righe, nota del motore accorciata,
  numero dei prodotti accanto alle risposte). Resta aperto: niente.

## Fase 4: il sito sul telefono (PWA)

- Home e `/cerca` (`views/cliente/cerca.ejs`, la ricerca live di `assets/js/02_catalogo_e_carrello.js`): sopra i risultati il
  riquadro del banconista; sotto, come oggi, tutti i risultati («Vedi tutti i risultati»).
- Pezzi nuovi: `assets/js/2X_banconista.js`, `assets/css/2X_banconista.css` (numerati come gli altri, composti da
  `src/comune/asset_composti.js`); foglio della scheda del prodotto.
- Le regole di [aspetto-grafico.md](aspetto-grafico.md) restano (barra in basso, schede con il loro percorso, niente scheda
  «Catalogo»).
- Prova nel browser pane: 375 px e 390 px, le 10 frasi, indietro del telefono, motore spento; poi uno schermo da computer per
  vedere che non si è rotto niente. Screenshot all'utente.
- Aggiornare [catalogo-e-ricerca.md](catalogo-e-ricerca.md) e [aspetto-grafico.md](aspetto-grafico.md).

### Fatto (17/12/2026)

- **Pezzi nuovi**: `assets/js/26_banconista.js` (il numero è 26 e non 29: i pezzi JS devono essere in fila senza buchi, lo controlla
  `test/comune/asset_composti.test.js`) e `assets/css/29_banconista.css`, classi `bc-*`. Disegno della bozza approvata; le righe dei pezzi sono
  le righe compatte del sito (`rigaCompattaHtml`), con foto 72 px e nome su 2 righe solo dentro il banconista; foto e nome aprono la scheda. La
  scelta della variante nella riga resta quella del sito (chip o pannello «Scegli la misura»), non la tendina della bozza.
- **`02_catalogo_e_carrello.js`**: la ricerca live passa al banconista dove `#risultati` ha `data-banconista` e il campo non ha un ambito; dà
  `window.RigheCompatte` (riga, ridisegno, `aggiungi(id, n)` per la scheda: stessa coda di salvataggio dello stepper) e `window.RicercaLive`
  (`tornaAllElenco`, `cercata`, `disegnaRisultati`). Il nome non comincia con `window.Minuteria`: un test lo vieta.
- **Viste**: `data-banconista` su `#risultati` in `views/cliente/home.ejs` e in `views/cliente/cerca.ejs` (solo senza diametro/materiale).
- **Prove** nel browser pane, server `minuteria-locale` su 3002 con `database_unito`, utente `rossi`, a 375×812 e 390×844 e da computer:
  `tee 16` → «Per che impianto?» → Acqua → «Come si collega?» → A pressare → «Uguale o ridotto?», tasto indietro e «‹» che tolgono l'ultima,
  «Ricomincia»; `pompa` ricaricando la pagina con `?q=pompa` (la ricerca riparte dall'indirizzo), «Altre…» (13 risposte), «Vedi tutti» (100,
  «Mostra altri» porta a 40), indietro; `raccordo gas 3/4 f` «Ecco i pezzi» 3 in `/cerca`; `0802N404` elenco di sempre (1); `canapa` «Nessun pezzo»
  con «Nuova ricerca»; ✕ che riporta le categorie; scheda del Tee Irrifit (6 dati tecnici) con «Aggiungi» 2 pezzi → carrello a 2 (poi rimesso a 0 con
  `/api/carrello/imposta`); tastiera che resta aperta scrivendo; nessuno scorrimento di lato. **Motore spento** (servizio fermato): in 0,6 s l'elenco
  di sempre, 69 righe, nessuna domanda; poi motore riacceso. `npm test`: 767 passate, 0 fallite (aggiornato il test della home in
  `test/sito/catalogo_e_carrello.test.js`: `data-banconista` in home e `/cerca`, non con un filtro né in «Elementi con foto»).

Resta aperto:
- La logica del banconista nel browser non ha prove automatiche (solo il browser pane): se cresce, conviene una prova con un DOM finto.
- Il catalogo nel foglio del carrello (`/catalogo`, stessa vista della home) ha anche lui il banconista: provato solo da `/home`.
- Prova su un telefono vero (iPhone e Android): la fa l'utente.

**Stile «Rilievo» (17/12/2026, dopo la fase 4)**: il banconista ha preso l'aspetto in rilievo della home scelto dall'utente (proposta A del canvas
«home 3D»): domanda e risposte con il gradino, conti nei pozzetti, foto sul palco, la domanda che entra da destra o da sinistra, la scheda che sale
con un rimbalzo. Stile in `assets/css/30_rilievo.css` (sopra `29_banconista.css`, solo in home e `/cerca`), palco delle foto delle righe in
`assets/js/27_rilievo.js`; in `26_banconista.js` solo le classi `bc-verso-*`, `.bc-ultima` e la foto che sorge. Racconto e prove in
[aspetto-grafico.md](aspetto-grafico.md), «Home e ricerca in rilievo».

## Fase 5: l'app mobile (Expo)

- `mobile/src/app/(schede)/(catalogo)/index.tsx` (ricerca della home): stesso riquadro, con `useRicerca` che chiama
  `/api/v1/ricerca`; componenti nuovi in `mobile/src/componenti/` (`Banconista.tsx`, `SchedaProdotto.tsx`), riuso di
  `RigaProdotto.tsx` e `BarraRicerca.tsx`. Leggere prima `mobile/CLAUDE.md` e [app-nativa.md](app-nativa.md).
- Indietro di Android toglie l'ultima risposta prima di uscire dalla ricerca.
- Prova: `app-web` / `app-web-prova` di `launch.json` a misura di telefono; su un telefono vero lo fa l'utente.

## Fase 6: online sulla VPS (solo col via esplicito)

Da controllare prima: RAM libera della VPS (il motore tiene l'indice in memoria), Python 3.15 disponibile, spazio disco.
1. db_serio sulla VPS (git o copia), venv con `requirements.txt`, database `db_serio_finale` da `pg_dump`/`pg_restore`, utente
   Postgres di sola lettura (README di db_serio, «Pagina web su una VPS»).
2. Servizio `deploy/db-serio-web.service`, **in ascolto solo su 127.0.0.1**, niente nginx pubblico: lo chiama solo l'app.
3. Foto: `public/img/prodotti/nuovo`, `categorie`, `sottocategorie` (circa 140 MB) con `rsync`/`scp`, non git.
4. Import del catalogo nell'app sul database della VPS (oggi lo script lavora solo sul PC: va deciso come, per esempio
   lanciandolo sulla VPS stessa) e blocco di schema `product_attributi`.
5. `.env` della VPS: `MOTORE_RICERCA_URL`, `MOTORE_CARTELLA`; riavvio pm2; prova delle 10 frasi dal telefono.

Stato al 17/12/2026 (col via dell'utente):
- Il sito sulla VPS è `/var/www/APP.2` (pm2 `minuteria`, database **`app_2`**), che ora è una copia di `database_unito` del PC
  (prima: `backup/copie_reale/prima_sostituzione_app_2_20261217.dump`).
- Il motore c'era già: `/var/www/Database` (pm2 `Database`, `avvia_web.sh`, porta 8001 su 0.0.0.0 **con WEB_UTENTE/WEB_PASSWORD**).
  Portato al branch `fede2` (39ee378) e al `db_serio_finale` del PC (il vecchio resta come `db_serio_finale_prima_20261217`,
  copia anche in `/root/db_serio_finale_prima_20261217.dump`). L'utente `web` ha solo SELECT.
- Le foto dell'app erano già sulla VPS (`public/img/prodotti/nuovo`, 12.275 file).
- `.env` della VPS: `MOTORE_RICERCA_URL=http://<utente>:<password>@127.0.0.1:8001` (gli stessi di `/var/www/Database/.env`) e
  `MOTORE_CARTELLA=/var/www/Database`; copia di prima in `/root/APP.2.env.prima_motore_20261217`. `motore.js` toglie nome e
  password dall'indirizzo e li manda come autenticazione Basic (`test/catalogo/motore_password.test.js`).

## Gettoni della misura e domande con le icone (19/12/2026, fatto sul PC)

Richiesta: «se scrivo 1/2 pollice o altre misure il motore le capisce: si deve vedere, come una piccola card col simbolo del diametro e la
misura»; e «le domande sono bruttine e poco comprensibili». Proposte nel canvas https://claude.ai/artifact/7Nwve8zEQ9y39s7tF5wECb
(tre per la misura, tre per le domande). **Scelte dall'utente: Misura A «Gettoni sotto la barra» e Domande B «Righe con icona e spiegazione».**

- **Server**: `src/logica/catalogo/capito.js` (`gettoni(q, lette, detti)`, niente database né rete) trasforma le letture del motore
  (`lette`: «16» → «solo i pezzi con questa misura (62 … tolti)», «gas» → «impianto: Gas», «3/4"» → «filettato») in un gettone per parola:
  `{ tipo: 'misura' | 'impianto' | 'altro', da, testo, sotto, tolti, q_senza }`. Quando il motore dice «misura» fra i `detti` ma non scrive
  quale (succede se non ha tolto pezzi, es. «tubo multistrato 16x2»), la misura si prende dalla frase (un 90/45 con l'angolo detto resta
  fuori). `q_senza` = la frase senza quella parola, ritrovata anche scritta un po' diversa («3/4» per «3/4"», «dn 50» per «DN50»); null se
  non si ritrova o se non resterebbe niente. `/api/ricerca` ha due campi nuovi: `capito` e `nota_altre` (la nota senza le letture); `nota`
  resta com'era. Il motore di db_serio **non** è cambiato.
- **Pagina** (`assets/js/26_banconista.js`, stile in `assets/css/29_banconista.css`): sotto la barra «HO CAPITO» e i gettoni (la misura con
  la Ø in un cerchio blu, l'impianto con la sua icona), poi «Solo pezzi da 16: 62 di altre misure nascosti. Tocca la ✕ se ho capito male.».
  La ✕ cerca `q_senza` come passo nuovo della cronologia (indietro rimette la parola) e le risposte date ripartono da zero. Senza gettoni
  resta la nota accorciata di prima.
- **Domande**: le parole e le icone stanno in `assets/js/28_banconista_parole.js` (`window.BanconistaParole`), solo per come si mostrano:
  il valore che torna al motore resta il suo. Domande con parole da cantiere («Cosa ci passa dentro?», «Come lo attacchi al tubo?», «Le uscite
  sono tutte uguali?», «Filetto fuori o dentro?», «Quale di questi pezzi?»…); le altre restano quelle del motore. Ogni risposta è una riga
  con l'icona in un riquadro colorato, il nome senza la parte fra parentesi, una riga che spiega (quella del motore se c'è, poi la nostra, poi
  la parte fra parentesi), fino a 4 foto piccole (40 px) e a destra «N pezzi»; tutta la riga, foto comprese, sceglie la risposta.
  «Non so / tutti» ora si chiama «Non so, mostra tutto».
- **Risposte date**: non più la riga di testo «Acqua · A pressare» ma un percorso a passi (icona + nome, linee fra i passi, «?» tratteggiato
  = «adesso»), con «‹» e «Ricomincia» come prima; scorre di lato e si apre sull'ultimo passo. «Non so» è il passo «Tutti» (icona a quadretti).
- **Icone «che fanno capire» (19/12/2026, proposta 1 scelta dall'utente; canvas https://claude.ai/artifact/SbMfxuTQy7LHxackKKSYAT con oggi,
  proposta 1 e proposta 2 «immagini realistiche» a confronto)**: le icone astratte (frecce, linee) sono state ridisegnate in
  `assets/js/28_banconista_parole.js` come disegni su 32×32 che mostrano il pezzo sul tubo e l'attrezzo: ganasce della pressatrice, chiave sul
  dado, cannello, anello da spingere, tubo svasato a cartella, flange, polifusore, manicotto a elettrofusione, bicchiere con guarnizione, eurocono;
  rubinetto con goccia, fiamma sul fornello, split del clima, lavandino e sifone, caldaia con la goccia, comignolo, griglia VMC, vapore, pannello
  solare; tee uguale / ridotto / con uscita filettata; tubo in sezione (parete sottile, tre strati, parete spessa); filetto maschio, femmina,
  M/F, F/F; curve a 45°, 90°, 180°; collettori a 4, 6, 8 uscite. Colore e finitura mostrano il riquadro del colore vero (campione, senza
  icona). Le icone che non hanno un disegno nuovo (pezzo, misura, marca, materiale…) restano le vecchie, ingrandite allo stesso riquadro da
  `svg()`. Riquadro dell'icona nelle righe da 52 a 56 px, icona da 28 a 38 px; nel percorso 24 px, nei gettoni 20 px. **Non rimettere le frecce.**
  Provato nel browser a 375 px («raccordo», «tee» → Acqua → «Come lo attacchi al tubo?») e con tutte le risposte del motore disegnate in una
  griglia; `test/catalogo` e `test/sito` 275 passate.
- **Un'icona anche per i pezzi e le altre domande (19/12/2026, richiesta dell'utente: «ci sono domande senza icona, tipo valvola»)**: «Quale di
  questi pezzi?» e «Di che tipo?» mostravano per ogni risposta lo stesso cubetto. In `28_banconista_parole.js` ci sono ora circa 60 disegni di
  pezzi (valvola a sfera, a farfalla, a volantino, di sicurezza con la molla, di ritegno, termostatica, a tre vie, riduttore, sfiato,
  elettrovalvola, rubinetto, vitone; manicotto, riduzione, raccordo, nipplo, tappo, croce, braga, portagomma, prolunga, dado; flessibile,
  isolante, canalina; collare, vite, staffa, guarnizione, sigillante, nastro, flacone; WC, cassetta, placca, sifone, piletta, doccia,
  miscelatore, lavabo; pompa, pompa sommersa, manometro, termometro, termostato, vaso di espansione, filtro, radiatore, contatore, fulmine;
  griglia dell'aria, unità esterna, chiave) e l'elenco `PEZZI` (regola sul nome → icona e colore, vale la prima: **l'ordine conta**, prima
  i nomi che dicono a cosa serve il pezzo: «Griglia per canalina doccia» è della doccia, «Pompa scarico condensa» è una pompa, «Bocchettone»
  non è una bocchetta dell'aria). Un pezzo che nessuna regola riconosce prende l'icona della sua categoria del catalogo (`MACRO`, dalla
  `macro_nome` della prima foto della risposta; il percorso se la ricorda da quando ha disegnato la riga). Controllato sui 758 tipi del
  motore (`famiglia` di `db_serio_finale`): il 98% degli articoli prende un'icona dalle regole, il resto dalla categoria, nessuno il cubetto.
  Hanno un'icona anche le domande che usavano il puntino: pressione (PN) e fondo scala col manometro, tensione e potenza col fulmine, comando
  (leva, farfalla, volantino, cappuccio, elettrico), installazione (parete, soffitto, incasso, pavimento, canale), corpo (diritta, a squadra),
  vie (1, 2, 3, 4+); più colori e finiture col campione (rosso, giallo, blu, verde, avorio, marrone, rame, zincato, nichelato, alluminio).
  Provato nel browser a 375 px («valvola» e il passo dopo, galleria di tutte le icone nuove); `test/catalogo` e `test/sito` 275 passate.
- **Rifare una scelta dal percorso (19/12/2026, richiesta dell'utente)**: ogni passo del percorso è un pulsante (`data-bc-rifai`); toccarlo torna
  alla sua domanda con le sole risposte date prima di lei (quelle dopo si tolgono) e aggiunge un passo alla cronologia, così indietro rimette
  tutto com'era. Provato nel browser con «raccordo»: Raccordo diritto → Acqua → toccando «Raccordo diritto» torna «Quale di questi pezzi?»,
  toccando «Acqua» torna «Cosa ci passa dentro?»; indietro riporta a «Come lo attacchi al tubo?».
- **Prove**: `test/catalogo/capito.test.js` (le letture vere del motore di oggi per «tee 16», «raccordo gas 3/4 f», «curva dn 50», «tubo
  multistrato 16x2»…) e una riga in `test/catalogo/banconista.test.js`; `npm test` 793 passate, 0 fallite. Nel browser pane a 390×844 (server
  `server-prova` su 3001, `database_unito`, utente `rossi`): «tee 16» → gettone «Ø 16 misura» e «62 … nascosti», Acqua → A pressare → percorso
  a tre passi con «adesso»; la ✕ porta a «tee» (131 pezzi, nessun gettone); «raccordo gas 3/4 f» → gettoni «Gas» e «3/4″ misura · filettato»;
  «pompa» → «Quale di questi pezzi?»; «Non so» → passo «Tutti». Nessun errore nella console. Su un telefono vero lo prova l'utente.
- Sulla VPS: niente di nuovo oltre al deploy del codice (nessuno schema, nessun cambio nel motore).

## Solo le varianti adatte (19/12/2026, fatto sul PC)

Richiesta dell'utente: dopo le domande «non voglio che vengano mostrate le varianti non pertinenti nella selezione». **Non rimettere il gruppo intero.**

- Il gruppo dell'app ha tutte le misure dell'articolo; ora nei «Pezzi adatti» restano solo quelle che il motore dà come buone (`codici` di ogni
  prodotto di `/api/banco`): `schedePertinenti` in `src/logica/catalogo/banconista.js`. La variante scelta, il prezzo e la disponibilità sono di una di quelle.
- La scheda del pezzo aperta dalla ricerca mostra le stesse (`variantiMostrate` in `assets/js/26_banconista.js`; `/api/prodotto/:id` resta col gruppo intero);
  con una sola misura adatta si legge e basta, senza tendina.
- Restano col gruppo intero «Vedi tutti i risultati della ricerca» e la ricerca a motore spento: lì non ci sono domande.

## Punti aperti

- **Velocità della ricerca (17/12/2026, fatto sul PC, non committato)**: risposte preparate in anticipo nel telefono, memoria delle risposte del motore,
  prezzi formattati più in fretta e cache nel motore di db_serio (`web/motore.py`, `web/server.py`, branch `fede2`, non committate). Dettagli e misure in
  [velocita.md](velocita.md), «Ricerca con le domande del banconista». Sulla VPS servono, col via: commit e `git pull` in `/var/www/Database` + riavvio
  pm2 `Database`, poi il deploy di APP.2.

- 7.311 articoli attivi senza foto: si vedono col riquadro grigio; cercarne le foto è un lavoro di db_serio.
- Aggiornamenti del catalogo: ogni volta db_serio → import nell'app → (sulla VPS) dump e restore. Da rendere uno script unico
  quando il resto funziona.
- `log/ricerche.jsonl` di db_serio e la tabella `ricerche` dell'app registrano cose diverse: per ora si tiene solo quella dell'app.
