# Velocità

Estratto da [`CLAUDE.md`](../CLAUDE.md) nel riordino della documentazione (31/10/2026): il testo delle sezioni è quello di prima. Indice di tutti i file in `CLAUDE.md`.

## Velocità

Il DB sta su un altro server: ogni query costa un giro di rete (~50 ms), quindi conta il **numero
di query in sequenza**, non la loro complessità. Mai query dentro un ciclo (N+1).
- **Cache a scadenza 60 s** (`src/comune/memo.js`, `conCache`): config (`pricing`), struttura del catalogo
  (`catalogo.js`), token dell'app (`token_app.js`). Sono letture che il server non scrive mai: una
  modifica fatta da script compare entro un minuto. Gli oggetti restituiti sono condivisi fra le
  richieste: non modificarli.
- **Connessioni** (`db/index.js`): tenute aperte 5 min e 3 svegliate ogni minuto
  (`mantieniCalde`, chiamata da `server.js`). Il default di pg le chiude dopo 10 s e la richiesta
  dopo ogni pausa pagava ~330-420 ms di connessione nuova (una query calda: ~45).
- **Ricerca**: due modi con gli stessi risultati. *Veloce* (~45 ms nel DB): funzioni SQL
  `ricerca_esatti`/`ricerca_simili` e indice `idx_products_ricerca_trgm` (in `schema.sql`); le
  parole da 3+ caratteri diventano insiemi di id intersecati sull'indice, misure e parole da 1-2
  caratteri filtrano le righe rimaste (`OFFSET 0` forza quest'ordine). *Lenta* (~220 ms): la
  query originale, usata da sola se le funzioni non esistono (errore 42883). La soglia 0.45 sta
  nella clausola SET di `ricerca_simili`: una SET di sessione non è affidabile col pooler in
  modalità transazione. `ricerca_testo` è nell'indice: se cambia, l'indice va ricreato. Per
  confrontare una versione nuova con la vecchia: `git show HEAD:src/logica/catalogo/catalogo.js` in un file
  temporaneo, insiemi e chiave (categoria+nome) d'ordine, non gli id.
- **Elenchi** (`paginato`): conteggio (in cache) e pagina partono insieme. **Dal 16/10/2026 si pagina per schede**: una riga per gruppo prima di `LIMIT/OFFSET`, totale = `COUNT(DISTINCT COALESCE(gruppo_id, -id))`
  (prima 40 prodotti per pagina che si riunivano in da 2 a 34 schede, e la stessa famiglia sparsa su più pagine ricompariva in ognuna: "Raccorderia e valvole" 6079 prodotti → 2517
  schede, 63 pagine da 40, nessuna ripetuta). Le varianti dei gruppi
  viaggiano nella stessa query, **una volta per gruppo** (`conMembriDelGruppo`, colonna `_gruppo`):
  ripetute su ogni riga costavano più della seconda query che sostituivano. Ordine dei pareggi
  `nome, prezzo_listino, id`: prima era arbitrario (con OFFSET le righe potevano ripetersi o
  saltare); la variante "di default" di un gruppo è la più economica fra quelle con lo stesso nome.
- **Ricerca con le domande del banconista (17/12/2026, richiesta dell'utente: «quando clicco su una risposta, filettato per esempio, ci mette
  troppo»)**. Misurato prima: un tocco su una risposta 0,5-1 s (su «curva 90 3/4» → Filettato ~0,85 s), la prima domanda fino a 3-4 s; il tempo era
  quasi tutto in `/api/banco` del motore di db_serio, il resto nella risposta (400-680 KB, ~100 ms solo per formattare i prezzi). Cosa è cambiato:
  - **nel browser** (`assets/js/26_banconista.js`): appena compare una domanda si preparano in anticipo, una alla volta, le prime 3 risposte (con il
    cursore nel campo dopo 600 ms, per non chiedere mentre si scrive; niente col risparmio dati), e quella toccata dal primo contatto del dito
    (`pointerdown`). Una richiesta in corso si condivide. Toccando una risposta preparata la schermata compare in 30-40 ms. I risultati di sempre di una
    frase si chiedono una volta: dopo si manda `senza_tutti=1` e il server non li rimanda (`tutti_omessi`), il telefono rimette i suoi;
  - **`GET /api/ricerca`**: `anticipo=1` = preparata in anticipo, non si salva in `ricerche` (erano comunque la stessa frase, che `ricerche.registra`
    fonde nella stessa riga entro 60 s);
  - **`motore.chiedi`** tiene in memoria le risposte del motore 10 minuti (400 voci, la promessa: due richieste uguali insieme = una chiamata; una
    risposta mancata non resta). `banconista.catena` non aspetta più `/api/articoli` (il controllo del codice) prima di `/api/banco`: partono insieme;
    i risultati di sempre di una frase (`tuttiPerFrase`) restano 60 s, come le altre letture in memoria;
  - **`pricing.euro`** usa un solo `Intl.NumberFormat` (prima `toLocaleString` con le opzioni ne creava uno a ogni prezzo): stesso testo (provato su
    40.000 valori), `prodottoJson` di una risposta da ~100 ms a ~5 ms; vale per tutto il sito;
  - **nel motore di db_serio** (`web/motore.py`: `normalizza` e `misure` in memoria; `web/server.py`: gettoni, uscite e nomi letti di `filtri_tipo`
    tenuti fra una richiesta e l'altra, `_MEMO_*`). Solo velocità: 220 chiamate vere a `banco_api` (20 frasi e le loro risposte) danno risposte
    identiche prima e dopo; tempo totale da 68 a 29 s (19 s con la memoria piena), un tocco su Filettato da ~0,67 a ~0,3 s nel motore. La prima
    richiesta dopo l'avvio del motore resta lenta (~3 s: riempie la memoria).
- **Stato ordini** (`attivitaCliente`): "segna lette" e lettura delle richieste recenti partono
  insieme; le scadenze si aggiornano dopo, così le notifiche che creano restano da leggere. La query delle
  richieste recenti porta con sé `secondi_rimasti` (dal DB): `aggiornaScadenza` si chiama solo per le richieste con
  la finestra finita o del vecchio flusso (prima una per ogni richiesta aperta, due letture ciascuna), in parallelo.
- **Sessioni web**: `touch` al massimo ogni 10 min per sessione (`src/logica/account/sessioni.js`); con
  `rolling: true` express-session aspetta quell'UPDATE prima di chiudere ogni risposta.
- `compression` in `server.js`; `/img` e `/vendor` con `maxAge` 7 giorni, CSS/JS solo ETag.
- Carrello web: +/− raggruppano i tocchi (un salvataggio, un ricaricamento), con le quantità
  mandate una alla volta: richieste parallele sulla stessa sessione si sovrascrivono.

## Indici delle letture frequenti

18/12/2026, controllo della codebase per bug e lentezze. Cosa è cambiato:
- **Indici** (blocco «Indici per le letture piu' frequenti» in fondo a `db/schema.sql`): `order_items(order_id)`, `request_items(request_id)`,
  `orders(cliente_id, id)`, `requests(cliente_id, id)`, `requests(ordinato_da_id)`, le richieste aperte (`requests(scade_il)` solo per `in_attesa` e
  `con_offerte`, la cerca il controllo delle scadenze ogni 30 s) e `notifications(request_id)` (il promemoria al banco). Prima si scorreva tutta la
  tabella. Solo indici, nessun dato cambia. **Applicato solo sulla copia locale `database_unito`**; sulla VPS va applicato col via
  (`node scripts/db/applica_blocco_schema.js "-- Indici per le letture piu' frequenti" [--applica]`).
- **`contesto_viste`**: le tre letture delle notifiche non lette (campanella e badge di «Stato ordini») sono una sola (`notifiche.contatoriNonLette`,
  stessi numeri: provato su tutti gli utenti della copia locale); le richieste dei dipendenti partono insieme alle altre letture invece che dopo; sulle
  chiamate `/api/…` non si leggono più notifiche non lette e posizione, che servono solo alle pagine (carrello e contatori del banco sì).
- **Storico** (`richiesteClienteConStato`): le scadenze delle richieste aperte si aggiornano in parallelo, non una dopo l'altra.
- **Pagina di attesa della richiesta** (`assets/js/02_catalogo_e_carrello.js`): il controllo ogni 3 s parte solo a scheda visibile e uno alla volta
  (prima anche a scheda nascosta, e con la rete lenta i giri si accavallavano); tornando sulla scheda si controlla subito.
