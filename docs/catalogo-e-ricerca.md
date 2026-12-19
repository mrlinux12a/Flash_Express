# Catalogo e ricerca

Estratto da [`CLAUDE.md`](../CLAUDE.md) nel riordino della documentazione (31/10/2026): il testo delle sezioni è quello di prima. Indice di tutti i file in `CLAUDE.md`.

## Catalogo nuovo (12/12/2026)

«Quello nuovo è quello giusto»: il catalogo dell'app viene dal progetto `Documents\Database` (database locale `db_serio_finale`), con le sue categorie, suddivisioni, varianti e foto.
Si importa con `node scripts/db/importa_catalogo_nuovo.js "C:\Users\hp\Documents\Database" [--applica]` (a secco senza il flag; **solo sul database del PC**; la parte Python usa `web/categorie.py`, `web/prodotti.py` e Pillow).

- 44.372 articoli attivi; i 16.399 che c'erano solo nel vecchio catalogo sono **spenti** (`attivo = 0`), non cancellati. Copia di prima: `backup/prova_reale_prima_catalogo_nuovo.dump`.
- Tre livelli: macro categoria → categoria → tipo. Il tipo è una riga di `sottocategorie` con slug `categoria--tipo` (nessuna colonna nuova). Sul sito la categoria con più tipi mostra le schede dei tipi come nel catalogo (foto, prodotti e articoli, pillole da `sottocategorie.keywords`, marche) e in fondo «Tutti gli articoli» (`?tutti=1`); l'app mobile si ferma a categoria.
- Una famiglia può stare in più macro categorie: con una sottocategoria scelta il filtro usa `product_sottocategorie`, non `products.macro_slug`.
- Foto ritagliate dal bianco e inquadrate sul riquadro (prodotti quadrate, categorie 6:5, sottocategorie 4:3), al massimo 600 px, in `public/img/prodotti/nuovo/`, copertine `.webp` in `public/img/categorie` e `sottocategorie`. **Non sono in git: vanno decise prima del deploy**, insieme all'importazione sul database vero (mai senza il via).
- I numeri del catalogo vecchio qui sotto (27.676 prodotti, codice interno) non valgono più per il conteggio.

## Ricerca del database (13/12/2026)

«Integra il database integralmente, logiche di ricerca»: la ricerca è quella del progetto del catalogo, **usata così com'è** (non riscritta) chiamando il suo sito (`web/server.py`, porta 8001).
`src/logica/catalogo/motore.js` è il collegamento, attivo solo con `MOTORE_RICERCA_URL` (sul PC in `.claude/launch.json`). Spento o irraggiungibile: vale la ricerca interna descritta sotto.

- Misure in tutte le grafie, sinonimi, alias delle famiglie, refusi e ordine per pertinenza sono del motore; le schede restano quelle dell'app (solo articoli attivi).
- **Niente riquadro «Affina»** (provato il 13/12/2026 e tolto su richiesta: «elimina affina»), non riproporlo.
- Il motore legge il database `db_serio_finale`: dopo un aggiornamento del catalogo va rifatta anche l'importazione nell'app.
- **Sul server vero** serve anche il motore (Python 3.15, quel database, il suo servizio acceso): da decidere prima del deploy.
- **Banconista e scheda del prodotto (17/12/2026, [piano-ricerca-catalogo.md](piano-ricerca-catalogo.md) «Fase 2»)**: `GET /api/ricerca` (domande di `src/logica/catalogo/banconista.js`, che legge la logica delle schede da `MOTORE_CARTELLA/web/index.html`) e `GET /api/prodotto/:id` (dati tecnici da `product_attributi`, `src/logica/catalogo/scheda.js`). Senza `MOTORE_CARTELLA` o col motore spento/lento niente domande: `/api/ricerca` dà i risultati di sempre.
- **Il banconista nel sito (17/12/2026, «Fase 4»; disegno approvato in [design-ricerca/](design-ricerca/README.md))**: nella home e in `/cerca` senza filtri (`#risultati[data-banconista]`) la ricerca live chiede `/api/ricerca` invece di `/api/cerca`, e `assets/js/26_banconista.js` + `assets/css/29_banconista.css` disegnano domanda, risposte con le foto, «Altre…», «Non so / tutti», i pezzi (righe compatte, 20 alla volta con «Mostra altri»), «Vedi tutti i risultati» e la scheda del prodotto in un foglio dal basso. Lo stato sta nell'indirizzo (`?q=…&r=dim:valore;…&v=altre|tutti&p=<id scheda>`): ogni risposta e la scheda sono un passo della cronologia (il tasto indietro toglie l'ultima risposta o chiude la scheda), scrivendo si sostituisce il passo; ricaricando o tornando da un'altra pagina la ricerca riparte dall'indirizzo. Senza domande (motore spento, un codice) si disegna l'elenco di sempre con `disegnaRisultati` di `02_catalogo_e_carrello.js`, che passa al banconista le righe (`window.RigheCompatte`) e la ricerca live (`window.RicercaLive`). Invio nel campo non apre più `/cerca`: chiude la tastiera. Le pagine con un ambito (categoria, marchio, `/cerca` con diametro/materiale) restano con `/api/cerca`.

## Catalogo

- **27.676 prodotti attivi** (non 51.182 — conteggi più vecchi altrove sono stale).
- `products.misura` è **0% popolata**: la misura va estratta dal testo di `nome`.
- `products.codice` è un ID interno, non il codice produttore; `products.codice_fornitore` è
  quello vero.
- Raggruppamento varianti (`raggruppaVarianti()`): un numero nudo a inizio nome NON è una
  misura di default, serve un simbolo attaccato (Ø, Dn, mm, ", °).

## Ricerca (`src/logica/catalogo/catalogo.js`, `cercaProdotti`)

Niente colonna "materiale", `misura` vuota: tutto estratto da `nome`.
- Sinonimi pollici↔mm solo per taglie gas/pressione (1/8–2.1/2), mai per scarichi/pluviali.
- Frazioni a parole ("un mezzo", "tre quarti"...) tradotte in cifra prima di cercare.
- Parole generiche di misura ("diametro", "pollici"...) tradotte in un pattern sul nome, mai
  cercate alla lettera (il catalogo non le scrive mai per esteso).
- **Refusi (rifatti il 16/10/2026)**: la ricerca è **prima esatta** (parte di parola, indice trigram); i refusi si tentano **solo se le schede esatte
  sono meno di 10** (`MINIMO_RISULTATI_SENZA_REFUSI`), in un secondo passo: candidati dal DB con `word_similarity >= 0.55` (`SOGLIA_REFUSI`) e poi filtro in JS
  (`corrispondeConRefusi`: per ogni parola, una parola del nome a distanza di Levenshtein ≤ 1, ≤ 2 dalle 8 lettere, anche se il nome è più lungo perché si sta
  ancora scrivendo). Prima si cercava sempre per somiglianza 0.45 e le parole lunghe attiravano nomi senza rapporto: "adattatore" trovava "contatore",
  "alimentatore", "scambiatore" (336 risultati su 551 sbagliati, più di "adatt": 248), "caldaia" trovava "turbina", "termostato" 452 nomi di troppo. Il DB **non ha
  `fuzzystrmatch`** (niente `levenshtein` in SQL, e non si installa estensioni sul DB condiviso): per questo il controllo è in JS. Il ripiego costa ~0,7 s (solo
  quando scatta); legge righe intere solo dei risultati tenuti. Numeri e sigle (`dn50`, `3/4`) non hanno refusi.
- **Singolare/plurale** (`radiceParola`): da 5 lettere senza la vocale finale ("valvole" trova le "valvola", "raccordi"/"raccordo", "adattatori"/"adattatore",
  "doccia"/"docce"). Il termine intero si cerca ovunque come prima, la **radice solo nel nome**: su tutto il testo "rubinetto" pescava l'intera categoria
  "Rubinetteria" (744 in più). A 4 lettere niente radice ("tub" prenderebbe quasi tutto). Prima lo faceva per caso la somiglianza.
- **Il limite conta le schede, non le righe** (`LIMITE_RISULTATI` = 100, uguale per ricerca live, `/cerca`, categoria, marchio): il `LIMIT` stava sulle righe e le varianti si
  raggruppavano DOPO, quindi con 60 si vedevano da 23 a 54 schede a seconda della parola ("adatt" 23, "adattatore" 50) e il resto spariva senza avviso. Ora una riga per gruppo
  (`ROW_NUMBER() OVER (PARTITION BY COALESCE(gruppo_id, -id))`) **prima** del `LIMIT` (si chiede limite+1: l'elenco porta `troncato` non enumerabile → `elenco.troncato`, JSON
  `troncato`, nota "Mostrati i primi risultati" in pagina e nella ricerca live, "Oltre N risultati"). Finestra e ricerca lavorano su poche colonne e rileggono le righe intere solo
  dei risultati (sulle righe intere +80 ms a pagina). Provato: "ada" 260 ≥ "adat" 236 ≥ "adatt" 211 ≥ "adattatore" 191, e ogni risultato di una parola lunga c'è anche in quella corta.
- **Parole di ricerca** (`dividiTermini`): `%` e `_` valgono per sé (`escapeLike`; "%%" leggeva tutto il catalogo in 3 s), la sola punteggiatura non è una parola (niente query),
  "dn 50"/"ø 20" si uniscono e `ø20`/`dn50`/`ø20mm` cercano la misura intera con confine (`ø\s?20(?!\d)`: prima "ø20" trovava "Ø200"). Prove: `test/catalogo/ricerca.test.js`.
- **Ancora lente** (non toccate, stesso costo di prima): ricerche in pollici (`3/4"`) con l'equivalenza in mm, che fanno una regex su tutti i nomi; e "diametro N" / "N mm"
  come due parole separate (non una misura).
- Marchio e categoria si cercano dallo **slug**, non dalla tabella `brands` (vuota).
- **Ogni ricerca dell'installatore si salva** (dall'11/12/2026, sito e app) per l'area admin dei titolari: `src/logica/catalogo/ricerche.js`, tabella `ricerche`, una riga per ricerca anche mentre si scrive. Il salvataggio non si aspetta e non può far fallire la ricerca. Vedi «Ricerche degli idraulici» in [piano-admin.md](piano-admin.md).
- **Niente chip di filtro cliccabili** (rimossi da /cerca e /categoria su richiesta esplicita,
  non riproporli): solo ricerca testuale libera.
  Unica eccezione, scelta dall'utente il 19/12/2026: i gettoni «Ho capito» del banconista (home e `/cerca`), che mostrano le parole
  della frase lette dal motore (la misura con la Ø, l'impianto) e hanno solo la ✕ per toglierle; non sono filtri da aggiungere.
  Vedi «Gettoni della misura e domande con le icone» in [piano-ricerca-catalogo.md](piano-ricerca-catalogo.md).
