# CLAUDE.md — contesto di lavoro per Claude

Orientamento rapido dopo un reset di contesto. Qui c'è solo ciò che serve **sempre**: dove trovare cosa, la struttura delle cartelle, lo stack e l'ambiente.
Tutto il resto è diviso per argomento in **`docs/`**: prima di toccare una parte del sistema, leggi il suo file (tabella sotto). Come si avvia e si mette in produzione il progetto: **README.md**.

## Dove trovare cosa

Leggi il file **prima** di modificare quella parte: ogni file porta le scelte esplicite dell'utente ("non rimetterlo"), i motivi e come è stato provato.

| Argomento | File | Cosa contiene |
|---|---|---|
| Ditte, filiali, ritiro provvisorio | [docs/ditte-e-filiali.md](docs/ditte-e-filiali.md) | Borea e le sue filiali, chi vede cosa, prezzi uguali, ritiro provvisorio a Enoteca Squillari; **dal 15/12/2026 la richiesta parte solo dal banco più vicino al cantiere** (`src/logica/ordini/banco_vicino.js`; finché le due filiali hanno la stessa posizione, quella dell'enoteca, parte verso tutte e due come prima; le posizioni vere sono sulla copia locale dal 16/12/2026, sul vero solo col via) |
| Catalogo e ricerca | [docs/catalogo-e-ricerca.md](docs/catalogo-e-ricerca.md) | prodotti, `misura`, ricerca parziale con refusi, singolare/plurale, limite risultati |
| Velocità | [docs/velocita.md](docs/velocita.md) | cache, connessioni, query in parallelo, ricerca veloce/lenta, elenchi paginati |
| Aspetto grafico del sito | [docs/aspetto-grafico.md](docs/aspetto-grafico.md) | solo tema chiaro, carrello, righe compatte, varianti, profilo, accedi/registrati, storico, ordine in consegna, home; **home e ricerca «in rilievo» (17/12/2026, proposta A scelta dall'utente)**: solo con `<body class="rilievo">` (home e `/cerca`), `assets/css/30_rilievo.css` e `assets/js/27_rilievo.js`, la fascia degli articoli sopra «Flash Delivery» resta ferma (sezione «Home e ricerca in rilievo»); **animazione d'apertura col logo (18/12/2026, proposta A «Sfreccia»)**: `public/apertura.js` nella `<head>` della landing e di `app_head` (non per banco, agente e admin), una volta per sessione del browser, al posto del video di lancio tolto (sezione «Animazione d'apertura») |
| Richieste, ordini, Stato ordini | [docs/richieste-e-ordini.md](docs/richieste-e-ordini.md) | ciclo richiesta → ordine, pagamento alla richiesta, più ordini insieme, icona e striscia di "Stato ordini" |
| Pagamenti | [docs/pagamenti.md](docs/pagamenti.md) | Stripe (reale e sandbox), importo di prova, stati, ricevute, email, annullamento |
| Posizione, tragitto, orari del corriere | [docs/posizione-e-consegna.md](docs/posizione-e-consegna.md) | indirizzo di consegna, sede provvisoria Via Puggia, tragitto sulla mappa, ritiro del corriere |
| Landing pubblica (`/` senza accesso) | [docs/landing.md](docs/landing.md) | pagina di presentazione con la simulazione dell'ordine, Accedi/Registrati, adattamento al telefono, `start_url` della PWA; **il nome del servizio è "Flash Delivery"** (ex "Ordini Minuteria") e cosa NON va rinominato (sezione «Il nome») |
| Account dell'installatore | [docs/account-installatore.md](docs/account-installatore.md) | password dimenticata, cambio password, elimina account; **ditte e collaboratori (12/12/2026, fatto sul PC)**: ditta registrata dall'area admin, sub account creati dal capo, primo accesso con password obbligatoria (`src/logica/account/ditte.js`) |
| Notifiche | [docs/notifiche.md](docs/notifiche.md) | notifiche in-app e Web Push ad app chiusa |
| Gruppo WhatsApp dei corrieri | [docs/whatsapp.md](docs/whatsapp.md) | `src/logica/whatsapp/whatsapp.js`, sondaggi, "preso", istanza proprietaria; **spento dal 10/12/2026** (`WHATSAPP_ATTIVO=1` viene ignorato) |
| Corrieri sulla web app (piano a fasi) | [docs/piano-corrieri-web.md](docs/piano-corrieri-web.md) | decisioni del 10/12/2026, fasi 0-5; fase 0 fatta (corrieri sempre attivi, WhatsApp spento); fase 1 fatta (accesso e registrazione del corriere sul sito); fase 2 fatta (area del corriere: Richieste, In corso, Storico, Profilo su `/corriere/…`, azioni JSON su `/corriere/api/…`, posizione dal browser già in buona parte); fase 3 fatta (tempo reale: `/api/eventi` anche per il corriere, eventi `nuova_richiesta`, `richiesta_presa`, `consegna_annullata`, elenco riletto ogni 8 s / 20 s); fase 4 fatta sul PC (Web Push al corriere insieme alla push Expo, interruttore «Avvisi sul telefono» nel Profilo; `iscrizioni_push` sul reale da controllare col via); fase 5 fatta sul PC (posizione: era già quasi tutta nella fase 2, aggiunto il test della rotta del sito senza posizione su Postgres e il controllo che non si salvino coordinate del corriere); restano le prove su un telefono vero; **restyling «Rilievo» verde acqua fatto sul PC il 12/12/2026**, solo web: si accetta dalla scheda, «Ispeziona» si apre lì, Storico più ricco, guadagni a 2,50 € a consegna nel Profilo (`src/logica/corrieri/guadagni.js`) |
| Area admin dei titolari (piano a fasi) | [docs/piano-admin.md](docs/piano-admin.md) | decisioni dell'11/12/2026: `admin.consegneincantiere.it` sullo stesso server, ruolo nuovo `admin` (non `agente`), profili `jordy`, `francesco`, `federico`, ditte degli idraulici per partita IVA, solo il sito vero, le quattro zone (Generale, Idraulici, Banco, Corrieri), aspetto da Claude Design; **fase 1 fatta sul PC** (ruolo e blocco di schema, `ADMIN_HOST` e le due porte in `src/middleware/admin_host.js`, accesso, cambio password obbligatorio, Profilo, `scripts/setup/crea_admin.js`; schema e account solo sulla copia `prova_reale`); **fase 2 fatta sul PC** (i calcoli in `src/logica/admin/`: `invii.js` è la lettura di base col filtro del periodo in ora italiana, una zona per file; JSON su `/admin/api/…`; esempio per Claude Design in `docs/admin-dati-esempio.json`, rifatto da `scripts/verifica/admin_dati_esempio.js`; prove in `test/admin/`, quella su Postgres vero col database `prova_admin`); **ricerche degli idraulici fatte sul PC** (ogni ricerca nel catalogo del sito e dell'app si salva in `ricerche` da `src/logica/catalogo/ricerche.js`, una riga per ricerca anche mentre si scrive; i titolari le vedono in `/admin/api/idraulici…` e `/admin/api/ricerche`; tabella solo sulle copie locali); **fase 3 fatta sul PC** (disegno «Sobrio 3D» di [docs/design-admin/](docs/design-admin/README.md), tema chiaro predefinito con interruttore per lo scuro: le pagine Ordini, Articoli, Idraulici con la pagina della ditta e le ricerche, Banco, Corrieri disegnano i JSON con `public/admin.js` e li rileggono ogni 30 s; stile in `public/admin.css`); **fase 4 (online) preparata il 12/12/2026, non ancora eseguita**: passi e blocchi di schema mancanti sul vero in «Fase 4: passi per andare online» |
| Ricerca e catalogo di db_serio nell'app (piano a fasi) | [docs/piano-ricerca-catalogo.md](docs/piano-ricerca-catalogo.md) | 17/12/2026: motore di db_serio, domande del banconista, foto, scheda del prodotto, sul telefono (solo il sito, l'app Expo resta com'è) con le misure del design; **dopo un clear si riparte dalla prima fase non spuntata**; fase 0 fatta (decisioni); fase 1 fatta sul PC (import applicato, motore `motore-ricerca` su 8001 e `MOTORE_RICERCA_URL` nel `.env` del PC); fase 2 fatta sul PC (`src/logica/catalogo/banconista.js` con `MOTORE_CARTELLA`, `GET /api/ricerca` e `GET /api/prodotto/:id`, tabella `product_attributi` solo su `database_unito`, esempio in `docs/ricerca-dati-esempio.json`), fase 3 fatta (bozza approvata in [docs/design-ricerca/](docs/design-ricerca/README.md), si guarda con la voce `bozza-ricerca`, porta 8090), fase 4 fatta sul PC (banconista nella home e in `/cerca`: `assets/js/26_banconista.js`, `assets/css/29_banconista.css`, stato nell'indirizzo `?q=&r=`), la fase 5 è saltata: resta la fase 6 (VPS, solo col via); **gettoni «Ho capito» (misura con la Ø, ✕ per toglierla: `src/logica/catalogo/capito.js`) e domande con le icone (`assets/js/28_banconista_parole.js`), 19/12/2026, proposte A e B scelte dall'utente**; **icone «che fanno capire» (pezzo sul tubo + attrezzo) e passi del percorso che rifanno la scelta, 19/12/2026; icone anche per i pezzi (`PEZZI`, l'ordine conta) e le altre domande, con la categoria come riserva**, sezione «Gettoni della misura e domande con le icone» |
| App nativa e Android | [docs/app-nativa.md](docs/app-nativa.md) | `mobile/`, API `/api/v1`, pagamento nell'app, test di sicurezza |
| App dei corrieri | [docs/app-corrieri.md](docs/app-corrieri.md) | ruoli `corriere` e `supervisore_corrieri`, `corriere_id`, utente di prova, script per crearne, accesso e registrazione del corriere (con l'email, nell'app e, dalla fase 1 di [docs/piano-corrieri-web.md](docs/piano-corrieri-web.md), sul sito; il supervisore resta solo nell'app), le schermate di lavoro (richieste, accetta, ritiro, consegna), l'API `/api/v1/corrieri`, le notifiche, punti aperti; **dal 10/12/2026 acceso in ogni installazione** |
| Due ambienti: «reale» e «app» | [docs/ambienti.md](docs/ambienti.md) | i due `.env` (dal 10/12/2026 `CORRIERI_APP` non ha più effetto, vedi il piano dei corrieri sul web), il database nuovo e la copia del catalogo (`scripts/ambiente_app/prepara_database.js`), il controllo `scripts/verifica/ambiente.js`, i passi sulla VPS, le prove in locale con database `prova_…`, la copia del database vero sul PC (`scripts/db/copia_reale_in_locale.js`, sezione «Copia del reale in locale»), **l'aggiornamento del database della VPS sul posto, senza toccare i dati** (`scripts/db/aggiorna_database_vps.js`, sezione «Aggiornare il database della VPS», 16/12/2026: provato a secco sul vero, non applicato), come passare il reale all'app |
| Convenzioni web e audit | [docs/convenzioni-web-e-audit.md](docs/convenzioni-web-e-audit.md) | `src/comune/http.js`, `src/middleware/errori.js`, input, accesso, fusi orari, cache degli asset, PWA, CSS, come si provano le cose |
| Banco: home | [docs/banco/home-e-aggiornamento.md](docs/banco/home-e-aggiornamento.md) | **richieste da accettare in risalto (18/12/2026, proposta D «Allarme»)**: scheda che lampeggia, sulla scheda solo «Ispeziona», Accetta/Non disponibile solo nel popup (grandi e uguali), tocco sulla scheda = popup; **due aspetti di tutto il banco, «Sobrio» (predefinito) e «Deciso», scelti dalla tendina del cerchio (10/12/2026)**, restyling del 10/11/2026 (barra, schede, popup «Ispeziona» che segue la fase), bacheca a 3 colonne, aggiornamento automatico |
| Banco: richiesta e ordine | [docs/banco/richiesta-e-ordine.md](docs/banco/richiesta-e-ordine.md) | dettaglio richiesta, pagina dell'ordine (da preparare / in consegna / consegnato) |
| Banco: storico e clienti | [docs/banco/storico-e-clienti.md](docs/banco/storico-e-clienti.md) | Storico ordini, elenco clienti, pagina del cliente approvato |
| Banco: anagrafica e orari | [docs/banco/anagrafica-e-orari.md](docs/banco/anagrafica-e-orari.md) | Anagrafica del banco, orari, carrello fuori orario |
| Banco: avvisi, suono, tempo reale | [docs/banco/avvisi.md](docs/banco/avvisi.md) | avvisi fuori dalla home, suono, notifiche del computer |
| Cosa c'è dentro e fuori | [docs/SCOPE.md](docs/SCOPE.md) | perimetro del progetto |
| Punti aperti lato banco | [docs/AUDIT_DISTRIBUTORE.md](docs/AUDIT_DISTRIBUTORE.md) | audit del banco, solo ciò che è ancora vero |
| Messa in funzione di Stripe e WhatsApp | [docs/guide/stripe-setup.md](docs/guide/stripe-setup.md), [docs/guide/whatsapp-setup.md](docs/guide/whatsapp-setup.md) | chiavi, webhook, variabili del `.env`, prova |
| Mockup e prompt | `docs/mockup/`, [docs/PROMPT_RIPRISTINO_PAGAMENTO_PROVA.md](docs/PROMPT_RIPRISTINO_PAGAMENTO_PROVA.md), [docs/PROMPT_ARTEFATTO_CORRIERI.md](docs/PROMPT_ARTEFATTO_CORRIERI.md) | immagini di riferimento; come togliere l'importo di prova; il prompt (15/12/2026) per l'artefatto con le proposte per l'area dei corrieri, solo anteprima |

Le sezioni si richiamano per **nome** ("vedi «Posizione»", "vedi «Pagamento»"): il nome è il titolo `##` dentro il file indicato qui sopra. Dove un testo dice "qui sopra" o "qui sotto" parla delle sezioni vicine, che ora possono stare nello stesso file o in uno accanto.

## Struttura delle cartelle

```
server.js        avvio: ambiente, database, app, cicli di vita (l'app Express si compone in src/app.js)
src/config/      ambiente, viste, soglie dei limiti e della bacheca
src/middleware/  un file per ogni passo dell'app (sicurezza, limiti, sessione, corpo, origine, auth, errori, percorso...)
src/routes/      solo HTTP (nessuna query SQL: stanno tutte in logica/): una cartella per interfaccia, routes/cliente/ (pagine e API dell'installatore) e routes/banco/ (pagine del banco), più routes/api_v1/ (API dell'app); fuori dalle cartelle i file usati da più ruoli (autenticazione, notifiche, eventi, webhook_stripe) e agente
src/logica/      la logica di business, una cartella per area: account/ · banco/ · catalogo/ · corrieri/ (i corrieri dell'app e, dalla fase 1, del sito) · notifiche/ · ordini/ (flusso_cliente, richieste, consegna, modalita_corrieri, tappe...) · pagamenti/ (pricing, Stripe...) · whatsapp/
src/comune/      pezzi senza database usati ovunque (format, http, input, memo, icone, testi_legali, url_sito)
src/avvio/       ciò che parte con il server: processo (errori, porta, chiusura), servizi (scadenze, Stripe, WhatsApp ignorato), database
db/              index.js (unico accesso a Postgres), resilienza.js, schema.sql, seed.js
scripts/         db/ (schema, config, listini, sottocategorie) · ambiente_app/ (copia del catalogo nel database dell'ambiente «app») · una_tantum/ (migrazioni sul DB condiviso) · genera/ (icone, suono) · setup/ (chiavi VAPID, file Apple Pay) · verifica/ (prove e controlli: `verifica_stripe`, `stato_orari`, `prova_tragitto`, `ambiente` solo leggono; `prova_push` e `prova_whatsapp` mandano messaggi veri)
views/           pagine EJS per area: auth/ · cliente/ · banco/ · agente/ · comune/ · partials/<area>/ (gli `include` sono relativi al file che li chiama, es. `../partials/comune/app_head`)
assets/          js/ e css/: i pezzi (numerati, uno per argomento) di app.js e style.css, che il server riunisce in un solo file (src/comune/asset_composti.js)
public/          sw.js, manifest, icone, mappa.js, pagamento.js, landing.css e landing.js (la landing, vedi docs/landing.md), img/, vendor/: file serviti così come sono
test/            node:test (`npm test`): una cartella per area (come src/logica, più middleware/, db/, comune/, ambiente_app/); sito/ ha un file per argomento che avvia il vero server con un DB finto (preparato in sito/_aiuti/server_finto.js)
mobile/          app React Native / Expo (ha il suo CLAUDE.md)
docs/            questa documentazione, divisa per argomento
backup/          copie di sicurezza degli script una tantum (fuori da git)
```

## Stack e ambiente

- Node/Express + EJS, niente build, JS vanilla in `assets/js` (`/app.js` e `/style.css` sono composti dai pezzi di `assets/js` e `assets/css`: vedi «Cache degli asset» in docs/convenzioni-web-e-audit.md).
- DB: **solo Postgres**, tutto in `db/` (`index.js` = accesso, `resilienza.js`, `schema.sql`, `seed.js`; l'importazione dei listini sta in `scripts/db/importa_listino.js`; la cartella `db/postgres/` e i due file passacarte `db/index.js`/`db/seed.js` di prima non esistono più, spostati il 24/10/2026). SQLite e tutti i suoi file (`db/sqlite/`, `db/minuteria.db`) sono stati eliminati lo stesso giorno.
  Nei testi SQL i valori sono SEMPRE segnaposto `?` (i parametri nominati `@nome` non esistono più), che `db.prepare` traduce in `$1, $2…`: nessun valore entra mai nel testo della query. Le uniche interpolazioni `${}` ammesse sono quelle
  strutturali (nomi di colonne/tabelle fissi, elenchi di segnaposto, costanti numeriche) e stanno tutte in una lista controllata da `test/db/sql_parametri.test.js`: una nuova va aggiunta lì dopo averla verificata.
- **Struttura del server (24/10/2026, refactoring)**: `server.js` è solo l'avvio (config, database, app, cicli di vita). L'app Express si compone in `src/app.js` (`creaApp`) da:
  `src/config/` (ambiente, viste, soglie `limiti`, `bacheca`), `src/middleware/` (sicurezza con **helmet**, **express-rate-limit**, origine, sessione, corpo, compressione, file statici, contesto delle viste),
  `src/routes/` (autenticazione, cliente/ [profilo, catalogo, carrello, richieste, pagamenti, ordini], notifiche, banco/, agente, eventi, webhook_stripe; `index.js`
  li monta nell'ordine giusto; `banco/` ha un file per argomento: avvisi, home, storico, richieste, ordini, anagrafica, clienti; l'API dell'app sta in `routes/api_v1/`, montata da `src/app.js` prima della sessione),
  `src/logica/<area>/` (la logica di business: flusso_cliente, richieste, pricing, catalogo... divise in account, banco, catalogo, notifiche, ordini, pagamenti, whatsapp), `src/comune/` (pezzi senza database: format, http, input, memo, icone...)
  e `src/avvio/` (processo, servizi che partono con il server e preparazione del database). Una route non contiene logica: chiama `src/logica/`. **Nel resto di questo file "`server.js`" indica la route o la funzione che prima stava in quel file: oggi sta in `src/routes/` o `src/logica/` (si trova con `grep`).** Le sezioni «Struttura» di README.md e di questo file sono la mappa aggiornata; i percorsi dei file citati altrove nei `docs/` seguono la stessa mappa.
  Ordine dei middleware da non cambiare: rifiuto di `%00` → sicurezza → compressione → webhook Stripe (corpo grezzo, PRIMA dei parser) → file statici → limite generale → le due porte dell'area admin (`dividiHostAdmin`, docs/piano-admin.md) → corpo → `/api/v1` (token, senza cookie) →
  controllo origine → sessione → `/api/eventi` → contesto viste → route → 404 → errori. Il router di ogni modulo ripete `router.param('id', idNumerico)` (`app.param` non si eredita).
  Sopra ogni funzione e ogni route c'è un commento in italiano che spiega in parole semplici cosa fa: i nuovi vanno scritti allo stesso modo.
- **Limiti di richieste (express-rate-limit, in memoria per processo)** in `src/config/limiti.js`: generale 1000/min per indirizzo (`LIMITE_RICHIESTE_AL_MINUTO`), accessi falliti (login, registrazione e recupero password, anche dell'app)
  60 ogni 15 min, conta solo i tentativi andati male (`LIMITE_ACCESSI_FALLITI`), ricerche nel catalogo 300/min (`LIMITE_RICERCHE_AL_MINUTO`), indirizzo dalla posizione 30/min (`LIMITE_INDIRIZZI_AL_MINUTO`); variabili tutte facoltative.
  Le soglie sono larghe di proposito (un proxy mal configurato fa condividere l'indirizzo a tutti) e si sommano a `src/logica/account/limite_login.js` (tentativi per utente). Superato il limite: 429 + `Retry-After`, in JSON per `/api`.
  `LIMITE_RICHIESTE_DISATTIVATO=1` spegne tutto **solo per le prove** (`test/sito/_aiuti/server_finto.js` lo imposta); mai sul server vero. Helmet: CSP **senza** `script-src` (le pagine hanno script in linea), niente COOP/CORP/COEP,
  HSTS solo se la richiesta è HTTPS, `Permissions-Policy` con `geolocation=(self)`. Sulla VPS servono `npm ci` (helmet, express-rate-limit) e il riavvio di pm2. Prove: `test/middleware/limiti_richieste.test.js`.
- **Produzione: una VPS** sotto pm2 (processo `minuteria`, vedi README), stesso database del PC (Postgres sul server, **niente Supabase**). `.env` non è in
  git: sulla VPS va creato a mano (`DATABASE_URL`, `SESSION_SECRET`, `PORT` facoltativa, default 3000, più
  le variabili WhatsApp). Dopo un `git pull` serve `npm ci` e il riavvio: due processi pm2 sullo stesso
  `server.js` si contendono la porta e, con WhatsApp acceso, la stessa sessione. `npm run seed` è manuale,
  **riscrive le password demo** e riattiva i banchi disattivati.
- **Corrieri sempre attivi, WhatsApp spento (10/12/2026, [docs/piano-corrieri-web.md](docs/piano-corrieri-web.md) «Fase 0»)**: in ogni installazione la conferma del banco aspetta un corriere dell'app o del sito, mai il gruppo WhatsApp. `src/logica/ordini/modalita_corrieri.js`: `appAttiva()`/`conCorriere()` rispondono sempre sì, `CORRIERI_APP` non ha più effetto (resta solo come segno della cartella «app» per `scripts/verifica/ambiente.js --atteso`). `WHATSAPP_ATTIVO=1` viene ignorato: il server parte e scrive `[whatsapp] ignorato: …`. Restano due installazioni ([docs/ambienti.md](docs/ambienti.md)): il **reale** `consegneincantiere.it` e l'ambiente **«app»** `app.consegneincantiere.it`, che si prepara per la pubblicazione dell'app mobile. **Dal 10/12/2026 il `.env` del PC punta alla copia locale `prova_reale`** (vedi il punto qui sotto): le prove dei corrieri si fanno sempre su un database locale `prova_…` (`TEST_DATABASE_URL`, server avviato da una cartella esterna col suo `.env`). All'avvio il log scrive `[db] database: host:porta/nome` e `[corrieri] …`: sono le righe da guardare. Il blocco di schema «App dei corrieri: disponibilità, tragitto e ritiro» **non è ancora applicato al database condiviso**: va applicato (copia del database, poi `applica_blocco_schema.js` a secco e con `--applica`) **solo col via esplicito**, prima del deploy del codice nuovo, altrimenti la conferma del banco fallisce sulle colonne mancanti.
- **`.env` locale (dal 10/12/2026, richiesta esplicita): `DATABASE_URL` punta a `prova_reale`, la COPIA del database vero sul Postgres del PC** (`127.0.0.1:5432`), fatta con
  `node scripts/db/copia_reale_in_locale.js` ([docs/ambienti.md](docs/ambienti.md), «Copia del reale in locale»): server, `npm start` e script del PC lavorano sulla copia. Finché
  la copia non è stata fatta (serve il tunnel aperto) `prova_reale` non esiste e il server locale non parte. Il database VERO (il Postgres sulla VPS, raggiunto con un **tunnel SSH**
  su `127.0.0.1:5433` che apre l'utente) sta in `REALE_DATABASE_URL`, che legge solo lo script di copia. **I dati vanno solo dalla VPS al PC**: la copia non si ricopia mai
  sulla VPS; sul vero si lavora solo apposta e col via esplicito (per esempio un blocco di schema: `$env:DATABASE_URL = '<REALE_DATABASE_URL>'; node scripts/db/applica_blocco_schema.js …`,
  oppure dalla VPS). Gli script una tantum (`scripts/una_tantum/`) e quelli di verifica, lanciati così, lavorano sulla copia. Il server locale esegue anche il timer delle scadenze (30 s):
  sulla copia non fa danni. Il `.env` di prima è in `backup/.env.prima_di_prova_reale`. Le righe qui sotto che parlano di «DB condiviso» dal PC descrivono come si lavorava prima.
- **Rete che blocca il database (eduroam, 16/10/2026)**: dalla Wi-Fi dell'università il TCP verso il database remoto (allora un pooler Supabase, oggi non più usato) si apre (in 50 ms: risponde un
  firewall di mezzo) ma la richiesta SSL di Postgres non riceve mai risposta, su tutti gli IP e su 5432 e 6543 (provato: 0 connessioni su 10).
  **Non si risolve dal codice**: serve l'hotspot del telefono, una VPN o un tunnel SSH. `node scripts/db/diagnosi_rete_db.js` dice a che fase si
  ferma. Il codice però non deve appendersi né riempire il log: `db/resilienza.js` (provato in `test/db/resilienza.test.js`, pool finto)
  riprova la **connessione** (nessuna query è partita: sicuro anche per le scritture) e le **letture** + le istruzioni su `session` se la
  connessione cade a metà, ma **mai una scrittura persa a metà** (potrebbe essere arrivata: si duplicherebbe un ordine o un pagamento) né
  dentro una transazione; dopo 3 fallimenti di rete di fila un interruttore risponde subito per 5 s. A chi chiama arriva
  `ErroreDbNonRaggiungibile` (status 503, `dbNonRaggiungibile`), che `src/middleware/errori.js` mostra come "Servizio non raggiungibile" (pagina o JSON) con
  una riga di log. `connectionTimeoutMillis` è 5 s (era 15): una connessione sana si apre in <1 s. Il timeout di attesa nel pool pieno
  ("timeout exceeded when trying to connect") non conta per l'interruttore. `mantieniCalde` scrive una riga quando il DB smette di
  rispondere e una quando torna. Una query nuova con una scrittura "furba" dentro un `SELECT` sarebbe riprovata: `eLettura` guarda le parole
  INSERT/UPDATE/DELETE/... nel testo, quindi niente scritture dentro un `WITH ... SELECT` che non le dichiari.
- **Dal telefono sulla stessa rete Wi-Fi** (15/10/2026): il server ascolta di default solo su `127.0.0.1` (così sulla VPS,
  dietro il proxy); col `HOST=0.0.0.0` nel `.env` **locale** (non in git) ascolta su tutte le schede e all'avvio stampa gli
  indirizzi (`http://192.168.x.x:3000`). Il firewall di Windows ha già le regole per `node.exe` (Public e Private). Se non si
  collega lo stesso, la rete può isolare i dispositivi ("AP isolation", rete ospiti). Dal telefono, in HTTP semplice, **non**
  funziona la pagina di pagamento Stripe (Stripe.js vuole HTTPS fuori da localhost) e `APP_URL=http://localhost:3000` farebbe
  tornare dal pagamento su un indirizzo sbagliato: per provare i pagamenti da telefono serve un tunnel HTTPS.
- Server locale **senza auto-reload**: dopo modifiche a `server.js`/file `require`-ati serve
  riavvio manuale (`.ejs`/`public/*` no).
- Modifiche schema in `db/schema.sql` (l'unico file di schema: la copia `db/schema.pg.sql` è stata eliminata il 24/10/2026; il file ha fine riga CRLF), poi `node scripts/db/apply_schema_pg.js` (transazione unica:
  un pezzo fallito annulla tutto). **Col ruolo attuale l'intero file non si applica**: `CREATE OR
  REPLACE FUNCTION ricerca_simili` dà "permission denied to set parameter
  pg_trgm.word_similarity_threshold". Per un blocco nuovo: leggere `schema.sql` dal suo commento
  fino in fondo e lanciarlo da solo (è così che si è applicato "Ditte e filiali"): lo fa
  `node scripts/db/applica_blocco_schema.js "<commento d'inizio>" [--applica]` (a secco senza il flag).
- Mai `pool.on('connect', async ...)`: causa query concorrenti sullo stesso client.
- **Finestra di conferma delle richieste: la riga `FINESTRA_CONFERMA_SEC=30` è stata TOLTA dal `.env` del PC il 21/10/2026** (richiesta esplicita: il testo "I banchi rispondono entro N min" in pagamento diceva "1 min", cioè i 30 s arrotondati). Ora vale il DB (10 min) anche sul PC. Quanto segue descrive come si rimette (era: 30 s sul PC, "per adesso", richiesta del 16/10/2026): `FINESTRA_CONFERMA_SEC=30` nel `.env`
  **locale** (non in git) fa leggere a `pricing.getFinestraMinuti` 0,5 minuti invece di `config.finestra_conferma_min` (DB condiviso con la VPS: 10 min,
  **non toccato**, i banchi veri di Borea hanno sempre i loro 10 minuti). Vale solo per l'istanza che ha la riga; all'avvio scrive `[config] FINESTRA_CONFERMA_SEC=...`.
  Per toglierla: via la riga e riavvio. `test/sito/_aiuti/server_finto.js` la svuota prima di caricare `server.js`. **I testi non seguono il timer (21/10/2026, richiesta esplicita: "deve esserci 10, ovunque, anche se per ora il timer è di 1m")**:
  ogni frase che dice quanto tempo hanno i banchi ("entro 10 min" nella scheda della home e in pagamento, "Entro 10 minuti, o ti rimborsiamo" in Stato ordini vuoto, "Nessun distributore ha confermato… entro i 10 minuti", notifiche e errori del banco "Hai 10 minuti per
  confermare", `minuti_risposta` dell'API dell'app) legge `pricing.getFinestraMinutiTesto()` = `finestra_conferma_min` della configurazione (10), **mai** `getFinestraMinuti()`, che resta per timer, anelli, `scade_il` e `finestraSecondi`. Nelle viste il local si chiama `minutiTesto` (non
  `minutiRisposta`); la voce `richiesta` di `statoIconaOrdini` porta `minutiTesto` per la scheda della home. Una frase nuova che nomina la finestra va scritta con quello. Un corriere su WhatsApp avrebbe 30 s per rispondere (la finestra è la stessa): togliere la riga quando si accende WhatsApp in locale.

## Script e file temporanei

- Script usa-e-getta: nello scratchpad di sessione o con prefisso `_tmp_` (il `.gitignore` copre solo `backup/` e `_tmp_backup_*.json`, **non** gli altri `_tmp_*`: un `git add -A`
  li prenderebbe), da cancellare dopo l'uso. Gli script che restano nel progetto stanno in `scripts/` per tipo (`db/`, `una_tantum/`, `genera/`, `setup/`, `verifica/`).
  Le copie di sicurezza degli script che toccano il DB condiviso vanno in `backup/` (fuori da git; lo script la crea se manca).
- Per parlare col DB da uno script: `require('dotenv').config()` e `pg` con `ssl: {
  rejectUnauthorized: false }`, oppure `require('./db')` per usare i moduli del progetto. Cambi di
  dati sul DB condiviso: prova a secco in transazione con ROLLBACK, poi conferma; copia delle righe
  toccate fuori dal repo.
- Pulire dopo una prova **per id o per link**, non per data: `creato_il` è un `timestamp` UTC senza
  fuso e un `Date` locale di JS lo confronta con 2 ore di scarto (le notifiche ai banchi restavano).
- Una sessione web **resta valida anche dopo `attivo = 0`** (il login controlla `attivo`, la
  sessione no): chi si disattiva va tolto anche dalla tabella `session` (lo fa
  `scripts/una_tantum/imposta_borea_filiali.js`). I token dell'app invece si controllano a ogni richiesta.
