# Disegno dell'area admin: «Sobrio 3D» (scelto l'11/12/2026)

Il disegno concordato con l'utente per l'area admin dei titolari ([docs/piano-admin.md](../piano-admin.md), fase 3 «Pagine»).
`prototipo-sobrio-3d.html` è un prototipo **funzionante e autonomo**: si apre con un doppio clic nel browser (serve internet solo per il carattere Inter).
Ci sono tutte le pagine, i dati veri della copia e tutte le interazioni concordate.
Lo stesso prototipo è pubblicato come artefatto: https://claude.ai/artifact/BRiAwaZ8JnWaC4wxx5eXWg

**Portato nelle viste vere l'11/12/2026** (`views/admin/`, `public/admin.css`, `public/admin.js`) e collegato ai JSON di `/admin/api/…`: cosa c'è e come si è provato in [docs/piano-admin.md](../piano-admin.md) «Fase 3: cosa c'è e come si prova».
Il prototipo è la fonte per l'aspetto e i comportamenti; i dati e le rotte vengono dal codice.

## Scelte dell'utente (non cambiarle senza chiedere)

- **Stile «sobrio», più bello e in rilievo («3D»)**:
  - schede bianche con ombre morbide su più livelli e bordo chiaro in alto;
  - menu laterale staccato dal bordo;
  - i riquadri dei numeri si inclinano un poco sotto il mouse, con un riflesso;
  - controlli a rilievo;
  - carattere Inter; accento blu `#1f4e8c` e `#4579bd`.
- **Tema chiaro predefinito**, sempre, anche se il sistema è in scuro.
- **Interruttore per il tema scuro**:
  - «Tema scuro» in fondo al menu, un pulsante in alto a destra nell'accesso e la voce «Cambia tema» in Ctrl K;
  - il cambio si allarga a cerchio dal pulsante (View Transitions; senza supporto, o con `prefers-reduced-motion`, cambia di colpo);
  - la scelta si ricorda nel browser (`localStorage`, chiave `admin-tema`).
  - Il tema solo chiaro del sito ([docs/aspetto-grafico.md](../aspetto-grafico.md)) **non vale qui**: piano-admin lo dice già («tema libero»).
  - Nel codice vero la classe `scuro` sta su `<html>`. Non usare `data-tema`: un test (`test/catalogo/categorie_immagini.test.js`) lo vieta nel CSS del sito (`/style.css`, composto da `assets/css`); `public/admin.css` è fuori, ma è meglio non confondere le due cose.
- **Parti dinamiche** da tenere:
  - cambio pagina con un'animazione d'ingresso e il segno della voce attiva che scivola nel menu;
  - tasti 1–5 per le zone;
  - Ctrl K «Cerca e vai» (pagine, ditte, ultimi ordini, tema, esci);
  - selettore del periodo col «pollice» che scivola;
  - numeri che contano fino al valore e barre e anelli che crescono;
  - suggerimenti al passaggio del mouse su barre, mappa giorno × ora e anello;
  - legenda degli esiti che evidenzia la sua parte della barra;
  - tabelle ordinabili cliccando le intestazioni;
  - ricerca delle ditte mentre si scrive;
  - pannello laterale col dettaglio di un ordine e i suoi passaggi;
  - classifiche che si riordinano scorrendo (articoli per pezzi o fatturato, corrieri per consegne o compenso);
  - raggruppamento del Banco per ditta, filiale o dipendente;
  - riquadro «Adesso» che conta i secondi e si aggiorna ogni 30 s;
  - nel Profilo: occhio sulla password, misura della forza, messaggi.
- Tutte le animazioni si spengono con `prefers-reduced-motion`.

## Cosa nel prototipo è finto (da sostituire)

- **I numeri**: sono costanti scritte nel file, presi da `docs/admin-dati-esempio.json`, cioè il periodo 29/08 – 11/12/2026 della copia. Nel codice vero arrivano dai JSON.
- **I periodi «Oggi / 7 giorni / 30 giorni» e «Escludi ordini di prova»**: nel prototipo moltiplicano i numeri per un fattore (`F` e `fat()`). Nel codice vero:
  - cambiano l'indirizzo dei JSON (`?periodo=oggi|7g|30g|intervallo&da=…&a=…&escludi_prova=1`, vedi `src/logica/admin/periodo.js`);
  - **il predefinito del server è «30 giorni»**;
  - «Intervallo» deve aprire la scelta delle due date, che nel prototipo manca.
- **Accesso, password dimenticata, email e cambio password**: nel prototipo sono solo messaggi. Le rotte vere esistono già:
  - `/login` e `/logout`;
  - `/password-dimenticata` e `/reimposta-password/:codice`;
  - `POST /admin/profilo/email` e `/admin/profilo/password`;
  - il cambio password obbligatorio.
  - Il prototipo dice «va bene qualsiasi password»: è solo per la prova, nel codice vero non va.
- **I passaggi nel dettaglio di un ordine** sono d'esempio. Vanno presi dall'elenco degli ordini del JSON `ordini`, se ci sono i tempi; altrimenti il pannello mostra solo ciò che c'è.
- **I nomi dei corrieri** sono nascosti (Corriere A–F): nel codice vero si mostrano i nomi veri.
- **La nota in fondo alla pagina** («Prototipo. Con «Intervallo» …») va tolta.

## Dove va ogni pagina

| Pagina del prototipo (`#…`) | Pagina vera | Dati |
|---|---|---|
| Accesso | `/login` (`views/admin/login.ejs`) | form vero |
| `#ordini` | `/admin` (Generale · Ordini) | `/admin/api/ordini`, `/admin/api/adesso` |
| `#articoli` | Generale · Articoli (oggi dentro `/admin`, sotto-scheda) | `/admin/api/articoli` |
| `#idraulici` | `/admin/idraulici` | `/admin/api/idraulici` (e `/admin/api/ricerche`, **da aggiungere**: nel prototipo manca la sezione «Ricerche degli idraulici», vedi piano-admin) |
| `#ditta-…` | pagina della ditta | `/admin/api/idraulici/:ditta` |
| `#banco` | `/admin/banco` | `/admin/api/banco` |
| `#corrieri` | `/admin/corrieri` | `/admin/api/corrieri` |
| `#profilo` | `/admin/profilo` | form veri |

Le pagine possono restare pagine EJS separate, come oggi: l'animazione d'ingresso parte a ogni caricamento.
Oppure si può fare come nel prototipo, che cambia pagina senza ricaricare.
Scegliere la via più semplice che tenga gli effetti, senza rompere gli indirizzi diretti né il tasto «indietro».

## Come è fatto il prototipo (per ritrovare i pezzi)

- **CSS** tutto in testa al file. Variabili in `:root` con `light-dark()` (chiaro, scuro); `:root.scuro` passa allo scuro.
  - Ombre: `--shc` (riposo) e `--shu` (sollevata).
  - Classi principali:
    - `.card`, `.kpi`, `.k` (griglia dei riquadri), `.row`, `.w2`;
    - `.seg` con `.th` (selettore col pollice), `.sw` (interruttore);
    - `.stk` (barra a pile), `.hb` (barre per ora), `.hm` (mappa giorno × ora), `.pr` (barra di avanzamento), `.donut`, `.flow`/`.st` (fasi);
    - `.it` (righe della classifica), `.cc` (schede dei corrieri), `.mod`/`.pan` (pannello laterale), `.box` (Ctrl K), `#tip`, `#toast`.
- **Script** in fondo al file, in un blocco `{ … }`.
  - Una funzione per pagina in `PG.*`, che restituisce l'HTML.
  - `anima()` fa contare i numeri e crescere barre e anelli: legge `data-v`, `data-w`, `data-h`, `data-da`.
  - `pollice()` e `indicatore()` muovono il pollice del selettore e il segno del menu.
  - `flip()` fa scorrere gli elementi quando si riordinano.
  - `ordina()` ordina le tabelle: legge `data-v` delle celle.
  - `cambiaTema()` cambia il tema; `apriOrdine()` apre il dettaglio di un ordine.
  - Ctrl K: `VOCI`, `filtra`, `scegli`.
- **Telefono**: sotto i 900 px il menu diventa una barra in alto che scorre; le tabelle larghe stanno in `.scroll`. Provato a 375 px: nessuna pagina va fuori schermo.

## Regole del progetto da rispettare nel portarlo

- Niente framework né build (come dice piano-admin): CSS in `public/admin.css`, JS semplice in un file di `public/`. Le pagine EJS danno solo struttura e dati iniziali.
- I valori che arrivano dal server entrano nella pagina come **testo**, mai come HTML: `textContent`, oppure escape se si costruiscono stringhe.
- Commento in italiano sopra ogni funzione, come nel resto del progetto.
- Le pagine admin **non scrivono** nulla, salvo i form del profilo e dell'accesso: i test della fase 2 lo controllano.
- Provare con il server finto (`test/sito/admin.test.js`) e sulla copia `prova_reale`; mai sul database vero.
