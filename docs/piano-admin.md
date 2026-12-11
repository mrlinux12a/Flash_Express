# Area admin (`admin.consegneincantiere.it`): piano a fasi

Richiesta dell'11/12/2026: un'interfaccia per i capi dell'azienda per analizzare in tempo reale ordini e dati, divisa in quattro zone (Generale, Idraulici, Banco, Corrieri), con login e tre profili. Decisioni prese lo stesso giorno:

| Domanda | Decisione |
|---|---|
| Dove | sottodominio **`admin.consegneincantiere.it`**, servito dallo **stesso server e dallo stesso codice** del sito (nginx → stesso processo pm2 `minuteria`) |
| Quali dati | solo il **sito vero** (il database del reale); l'ambiente `app.` resta fuori |
| Ditte degli idraulici | **per partita IVA**: gli account `cliente` con la stessa P.IVA formano una ditta. Nessuna tabella nuova |
| Profili | tre: **`jordy`**, **`francesco`**, **`federico`**, con una password iniziale; ognuno poi aggiunge la sua email e cambia la password dalla sua zona utente |
| Aspetto | lo disegna **Claude Design** (vedi «Aspetto grafico»); qui si fanno struttura, dati e il trasporto del disegno nelle pagine |

**Stato (11/12/2026):** **fasi 1 e 2 fatte sul PC** (vedi «Fase 1: cosa c'è e come si prova» e «Fase 2: cosa c'è e come si prova»). Niente toccato sul database vero né sulla VPS: il blocco di schema e i tre account esistono solo nella copia locale `prova_reale`. Prossimo passo: il disegno di Claude Design (fase 3), con `docs/admin-dati-esempio.json`.

## Accesso e profili

- **Ruolo nuovo `admin`**, non il vecchio `agente`: il seed demo crea un `agente` con password `agente123` scritta nel README, e con un ruolo separato quell'account non entra mai nell'area admin, anche se restasse attivo. Serve un piccolo blocco di schema: il vincolo `users_ruolo_check` con `admin` in più e la colonna `users.deve_cambiare_password` (0/1). Si applica al database vero **solo col via**, come gli altri blocchi (`applica_blocco_schema.js`, a secco e poi `--applica`, dopo una copia).
- **Due porte separate, nei due sensi:**
  - su `admin.…` rispondono solo `/login`, `/logout`, `/admin/…` e i file statici; ogni altro indirizzo porta a `/admin`. Il login di quell'indirizzo accetta solo utenti `admin` (agli altri «utente non registrato»);
  - sul sito normale `/admin/…` risponde 404 e un utente `admin` non può entrare.
  - Il cookie di sessione è legato all'indirizzo esatto: la sessione admin e quella del sito non si mescolano.
- **L'indirizzo admin si legge dal `.env`** (`ADMIN_HOST=admin.consegneincantiere.it`). Sul PC: `ADMIN_HOST=admin.localhost:3000` (`*.localhost` porta già a 127.0.0.1 nel browser), così si prova senza DNS.
- **I tre profili** li crea uno script (`scripts/setup/crea_admin.js jordy francesco federico`, a secco di default, `--applica` per scrivere). Lo script genera una **password casuale** per ciascuno, la stampa **una volta sola nel terminale** (non la salva in nessun file né in git) e imposta `deve_cambiare_password = 1`: al primo accesso si apre subito «Cambia password».
- **Zona utente** (`/admin/profilo`): email (facoltativa, serve per «Password dimenticata») e cambio password. Riusa `src/logica/account/password_account.js` (`cambiaPassword` chiude anche le altre sessioni) e `recupero_password.js`, che accetta già il ruolo.
- Valgono i limiti di accesso che il sito ha già (`limiti.accesso` e `limite_login.js`). Se si vuole una barriera in più: in nginx, l'area admin solo da certi indirizzi IP (facoltativo, da decidere).

## Cosa mostra (le quattro zone)

Tutte le pagine hanno un **filtro del periodo** (oggi, 7 giorni, 30 giorni, intervallo a scelta) e l'interruttore **«escludi ordini di prova»** (pagamenti in sandbox di Stripe, `stripe_pagamenti.modo = 'test'`): finché il reale è in test quasi tutto è di prova, quindi l'interruttore parte spento.

### Generale · Ordini
- **Ordini inviati**, compresi quelli non andati a buon fine, divisi per esito: consegnati, in corso, nessun banco ha risposto, scaduti, annullati, rimborsati, pagamento rifiutato.
- Ordini totali degli idraulici, **per ditta** (P.IVA) e **per account**.
- **Tempo di consegna di ogni ordine** e **tempo medio**. Quelli non accettati non contano nella media. Grafico per giorno e per ora, più una mappa giorno × ora.
- In più:
  - **tempo spezzato in fasi** (banco accetta → corriere accetta → ritiro → consegna), per vedere dove si perde tempo;
  - percentuale di richieste che diventano ordini;
  - fatturato e incasso del servizio;
  - scontrino medio;
  - riquadro **«adesso»** con gli ordini in corso.

### Generale · Articoli
- Più venduti per **quantità** e per **fatturato**, per marchio e per categoria, con l'andamento nel tempo.
- In più: articoli richiesti che il banco non aveva (consegne parziali) e articoli comprati spesso insieme.
- Da decidere più avanti: le **ricerche senza risultato** oggi non si salvano. Per vederle serve una tabella nuova.

### Idraulici
- **Elenco delle ditte** (per P.IVA) con ordini, spesa, ultimo ordine, data d'iscrizione e numero di account. Gli account senza P.IVA (privati) stanno in una voce a parte.
- **Pagina della ditta:** i suoi account, ognuno con gli stessi dati; gli **articoli più ordinati** dalla ditta e da ogni account.
- In più: nuovi iscritti per settimana, clienti che riordinano, clienti fermi da X giorni.
- La P.IVA si confronta pulita (senza spazi, senza «IT» davanti). Il nome della ditta è la ragione sociale dell'account più recente.

### Banco
- **Tempo medio di accettazione** (dalla richiesta alla conferma), per ditta, per filiale e per dipendente (`risposto_da`).
- In più:
  - richieste rifiutate o lasciate scadere;
  - tempo di preparazione (dalla conferma al ritiro del corriere);
  - fatturato per filiale;
  - tempi per fascia oraria.

### Corrieri
- Disponibili adesso, consegne in corso.
- Per ogni corriere:
  - consegne fatte;
  - tempo per accettare;
  - tempo per arrivare al ritiro;
  - tempo dal ritiro alla consegna;
  - km;
  - compenso.
- **Stima contro realtà:** i minuti promessi (`corriere_minuti`) confrontati con quelli effettivi.
- Consegne rimaste senza corriere o lasciate scadere.

### Come si calcolano i tempi (confermato nella fase 2 sui dati della copia)

| Fase | Da | A |
|---|---|---|
| Banco accetta | `requests.creato_il` | `request_responses.risposto_il` (esito `confermato`) |
| Corriere accetta | `request_responses.risposto_il` | `request_responses.corriere_preso_il` |
| Ritiro | `corriere_preso_il` | `orders.ritirato_il` |
| Consegna | `orders.ritirato_il` | `orders.consegnato_il` |
| **Totale** | `requests.creato_il` | `orders.consegnato_il` |

Le date senza fuso (`TIMESTAMP`) sono UTC, le altre sono `TIMESTAMPTZ`: ore e giorni dei grafici si calcolano **in ora italiana** (`AT TIME ZONE 'Europe/Rome'`), mai con un `Date` locale di JS.

Cosa si è visto sulla copia (fase 2): il ritiro (`orders.ritirato_il`) c'è solo per le consegne dell'app e del sito dei corrieri (1 ordine su 99 consegnati), quindi le fasi «Ritiro» e «Consegna» oggi hanno pochissimi dati; «Corriere accetta» c'è per tutte le consegne prese (anche su WhatsApp). Gli ordini del flusso di prima hanno `consegnato_il` scritto quando l'installatore ha premuto «Ho ricevuto il materiale», a volte giorni dopo: la media del totale (130 min) è molto più alta della mediana (5,8 min). Per questo ogni tempo ha **media e mediana**.

## Struttura nel codice

- `src/middleware/admin_host.js`: riconosce l'indirizzo admin e chiude le due porte (vedi «Accesso e profili»).
- `src/routes/admin/`: pagine (`/admin`, `/admin/idraulici`, `/admin/idraulici/:piva`, `/admin/banco`, `/admin/corrieri`, `/admin/profilo`) e dati in JSON (`/admin/api/…`). Solo HTTP, come il resto.
- `src/logica/admin/`: un file per zona (`ordini`, `articoli`, `idraulici`, `banco`, `corrieri`) più `periodo.js` (filtro e fuso orario), `invii.js` (la lettura di base, vedi «Fase 2») e `numeri.js` (medie, mediane, percentuali). **Solo letture**, segnaposto `?` come sempre, risultati tenuti in memoria per 30 s (`src/comune/memo.js`) così più capi aperti insieme non pesano sul database.
- `views/admin/` e `views/partials/admin/`, CSS e JS dell'area in pezzi propri.
- **Tempo reale:** le pagine rileggono i JSON ogni 30 s; il riquadro «adesso» può usare gli eventi live di `/api/eventi`.
- **Grafici:** una libreria copiata in `public/vendor/` (niente CDN, niente build), per esempio Chart.js, oppure SVG fatto a mano se il disegno lo chiede.
- **Test**: le due porte, il cambio password obbligatorio e le rotte dei dati sul server con il DB finto (`test/sito/admin.test.js`); i calcoli su dati finti con risultati noti (`test/admin/calcoli.test.js`, `test/admin/periodo.test.js`); le query vere su un Postgres `prova_…` (`test/admin/admin_postgres.test.js`); nessuna scrittura dalle pagine admin (in tutti e tre).

## Aspetto grafico (Claude Design)

**Chi fa cosa:**
- **Claude Design** disegna l'aspetto: login, Generale, Idraulici (elenco e pagina della ditta), Banco, Corrieri, Profilo.
- **Claude Code** (qui) fa tutto il resto: accesso, dati, JSON, poi porta il disegno nelle pagine EJS e lo collega ai dati veri.

**Ordine:**
1. Le fasi 1 e 2 qui sotto partono subito; intanto si disegna in Claude Design.
2. Alla fine della fase 2 c'è un **esempio dei JSON veri** (`docs/admin-dati-esempio.json`, numeri della copia): si dà a Claude Design così disegna su dati veri, non inventati.
3. Il disegno finito si esporta in HTML/CSS e si porta qui (fase 3).

**Vincoli da dare a Claude Design**, così il disegno si porta senza riscriverlo:
- HTML e CSS semplici, **senza framework né build** (niente React o Tailwind compilato);
- grafici che si possono fare con Chart.js o in SVG;
- computer prima di tutto, ma leggibile anche dal telefono;
- tema libero (l'area admin non deve per forza seguire il tema solo chiaro del sito);
- nome del servizio: **Flash Delivery**.

**Brief da incollare in Claude Design** (bozza):

> Dashboard di direzione per "Flash Delivery", un servizio di consegna di materiale idraulico in cantiere a Genova (idraulici ordinano → banco del grossista conferma → corriere ritira e consegna). Utenti: 3 titolari, uso da computer e qualche volta da telefono. Schermate: login; Generale (KPI in alto: ordini inviati, consegnati, falliti per motivo, tempo medio di consegna, fatturato; grafico del tempo medio per giorno e per ora; mappa calda giorno × ora; tempo spezzato in fasi banco → corriere → ritiro → consegna; riquadro "adesso" con gli ordini in corso; articoli più venduti per quantità e fatturato); Idraulici (tabella delle ditte con ordini, spesa, ultimo ordine; pagina della ditta con i suoi account e gli articoli più ordinati); Banco (tempo medio di accettazione per filiale e dipendente, rifiuti, scadute); Corrieri (disponibili ora, consegne per corriere, tempi, km, stima contro realtà); Profilo (email, cambio password). Filtro del periodo in ogni pagina. Stile moderno, pulito, dati in primo piano. Output in HTML + CSS semplice, senza framework, grafici compatibili con Chart.js.

## Fasi

1. **Base.**
   - Ruolo `admin` e blocco di schema (solo sul PC e sulla copia `prova_reale`);
   - `ADMIN_HOST` e le due porte;
   - login, cambio password obbligatorio, zona utente;
   - script `crea_admin.js`;
   - scheletro delle pagine con il menu delle quattro zone;
   - test.
2. **Calcoli.** `src/logica/admin/` e i JSON, provati con test su dati finti e controllati a mano sulla copia `prova_reale`. Alla fine, `docs/admin-dati-esempio.json` per Claude Design.
3. **Pagine.** Il disegno di Claude Design portato nelle viste e collegato ai dati; aggiornamento ogni 30 s.
4. **Online, solo col via.** Ognuno di questi passi si fa solo quando lo dici tu:
   - copia del database vero;
   - blocco di schema sul vero, a secco e poi `--applica`;
   - `crea_admin.js` sul vero (le tre password si leggono una volta dal terminale e si consegnano a mano);
   - disattivare l'utente demo `agente` se esiste sul vero;
   - record DNS `A` per `admin.consegneincantiere.it` con l'IP della VPS;
   - blocco nginx (copia di quello del sito con `server_name` nuovo e **stessa porta**);
   - `certbot`;
   - `ADMIN_HOST` nel `.env` della VPS;
   - commit e push (li decidi tu), poi `git pull`, `npm ci` e riavvio pm2.

## Fase 1: cosa c'è e come si prova

Fatta l'11/12/2026, solo sul PC.

- **Schema:** blocco «Area admin dei titolari» in fondo a `db/schema.sql`: ruolo `admin` nel vincolo `users_ruolo_check` e colonna `users.deve_cambiare_password`. Applicato **solo alla copia** `prova_reale` (a secco, poi `--applica` due volte: si rilancia senza errori).
- **Le due porte:** `src/middleware/admin_host.js` (`dividiHostAdmin`, montato in `src/app.js` subito dopo il limite generale, prima delle API dell'app). `ADMIN_HOST` si legge da `src/config/ambiente.js` (`hostAdmin()`, riletto a ogni richiesta). L'indirizzo si confronta con l'intestazione `Host`, mai con `X-Forwarded-Host`.
- **Rotte:** `src/routes/admin/index.js`, primo gruppo in `src/routes/index.js`. Fuori dall'indirizzo admin si salta tutto con `next('router')`. Valgono le stesse regole di accesso del sito: `limiti.accesso`, i contatori di `limite_login.js` e la stessa risposta «Credenziali non valide» per chi non è `admin`. Tutte le risposte hanno `Cache-Control: no-store` e `X-Robots-Tag: noindex, nofollow`.
- **Sul sito normale** il login di un `admin` risponde 403, «Questo account non è un account installatore» (`src/routes/autenticazione.js`). L'API dell'app lo rifiutava già: accetta solo `cliente`.
- **Recupero della password:** `recupero_password.accountDaCodice` e `reimposta` hanno un parametro `ruoli`, che di default vale `RUOLI_SITO` = cliente e corriere. L'area admin passa `['admin']`: il link di un titolare vale solo sul suo indirizzo e quello di un installatore non vale là. Il link usa l'indirizzo admin della richiesta (`Host`, già confrontato con `ADMIN_HOST`). Senza email nel profilo resta `crea_admin.js --reimposta`.
- **Logica:** `src/logica/admin/account.js`, con `profilo`, `salvaEmail` (rifiuta un'email già usata come nome utente o email da un altro account attivo) e `passwordScelta`. Il cambio della password è quello di tutti (`password_account.cambiaPassword`).
- **Pagine:** `views/admin/` (login, zona, profilo, password_dimenticata, password_reimposta), `views/partials/admin/` (testa, inizio, fine, campo) e `public/admin.css`. Niente `style.css`, `app.js` o manifest del sito. L'aspetto è **provvisorio**: le zone mostrano solo riquadri «In arrivo».
- **Script:** `scripts/setup/crea_admin.js`. Crea gli admin che mancano; uno che c'è già non cambia, un nome di un altro ruolo ferma tutto. `--reimposta` dà una password nuova, rimette il cambio obbligatorio e chiude le sessioni. È a secco senza `--applica`. Stampa le password una volta sola nel terminale.
- **Test:** `test/sito/admin.test.js` (11 casi; per l'indirizzo admin usa `http.request`, perché `fetch` non lascia scegliere l'intestazione `Host`) e due casi nuovi in `test/account/recupero_password.test.js`. Il DB finto ha `adminProva` (`test/sito/_aiuti/server_finto.js`), che svuota `ADMIN_HOST`. `npm test`: 697 prove, 696 passate, 1 saltata (quella che vuole `TEST_DATABASE_URL`).
- **Prova nel browser** (11/12/2026, sulla copia `prova_reale`):
  - `http://admin.localhost:3001/` porta al login;
  - `jordy` con la password iniziale arriva al Profilo e le altre pagine rimandano lì;
  - cambiata la password, si arriva a Generale; nel database `deve_cambiare_password` torna a 0;
  - tutte le zone si aprono, anche col telefono (menu in alto);
  - `http://localhost:3001/admin` risponde 404.

**Per provarla sul PC:**
1. Nel `.env` del PC c'è `ADMIN_HOST=admin.localhost`. Avvia il server (`npm start`) e apri `http://admin.localhost:3000` (`*.localhost` porta da solo al computer).
2. Sulla copia `prova_reale` i tre account esistono già. Per avere password che conosci:
   ```powershell
   node scripts/setup/crea_admin.js --reimposta jordy francesco federico --applica
   ```
   La copia si rifà da capo con `copia_reale_in_locale.js`: dopo, blocco di schema e account vanno ricreati.

**Da sapere per la fase 4 (online):**
- nella copia del vero c'è **un utente `agente`**: va controllato e disattivato sul vero;
- la colonna `deve_cambiare_password` **deve esserci prima** del codice nuovo. Senza, il login admin funziona ma il cambio obbligatorio non si legge, e `crea_admin.js` si ferma.

## Fase 2: cosa c'è e come si prova

Fatta l'11/12/2026, solo sul PC (nessuna modifica allo schema).

**Le rotte dei dati** (`src/routes/admin/index.js`, sezione «I dati in JSON»), solo `GET`, solo sull'indirizzo admin, solo per un titolare collegato con la password già cambiata. Senza sessione 401, con un altro ruolo o con la password iniziale 403, indirizzo sconosciuto 404: **sempre in JSON**, mai la pagina di accesso. Stesse intestazioni delle pagine (`no-store`, `noindex`).

| Rotta | Cosa | File |
|---|---|---|
| `/admin/api/ordini` | invii per esito, pagamenti mai diventati richiesta, conversione, tempi (totale e fasi), per giorno, per ora, mappa giorno × ora, soldi, elenco degli ordini (gli ultimi 500) | `ordini.js` |
| `/admin/api/adesso` | richieste che aspettano un banco o un corriere, ordini delle ultime 24 ore non consegnati, con la fase | `ordini.js` |
| `/admin/api/articoli` | più venduti per quantità e fatturato, per marchio, per categoria, andamento (totale e primi 5), mancanti, comprati insieme | `articoli.js` |
| `/admin/api/idraulici` | ditte per P.IVA, privati, nuovi iscritti per settimana, chi riordina, chi è fermo (`&fermi_giorni=`, default 30) | `idraulici.js` |
| `/admin/api/idraulici/:piva` | una ditta (o `privati`): i suoi account con i loro articoli, gli articoli della ditta | `idraulici.js` |
| `/admin/api/banco` | esiti delle risposte, accettazione, preparazione, fatturato: per ditta, filiale, dipendente e ora | `banco.js` |
| `/admin/api/corrieri` | adesso (disponibili, liberi, in consegna), per corriere, stima contro realtà, senza corriere | `corrieri.js` |

**Il filtro** (`periodo.js`): `?periodo=oggi|7g|30g|intervallo&da=AAAA-MM-GG&a=AAAA-MM-GG&escludi_prova=1`. Giorni interi in ora italiana; senza periodo, o con valori sbagliati, **gli ultimi 30 giorni**; un intervallo invertito si raddrizza, uno più lungo di 366 giorni si accorcia. Ogni risposta ripete il periodo usato (`periodo`).

**La lettura di base** (`invii.js`): una query sola prende le richieste del periodo (dalle 00:00 del primo giorno alle 24:00 dell'ultimo, ora italiana) con ordine, risposta del banco che ha accettato, cliente, banco, corriere e tempi già in minuti; tutte le zone contano su quelle righe, e le altre letture (righe degli ordini, risposte dei banchi) partono dai loro id con `= ANY(?::int[])`. Così il filtro del periodo e quello delle prove stanno in un posto solo. Gli istanti escono come testo ISO già in UTC (il driver leggerebbe una `TIMESTAMP` come ora del computer).

**Scelte fatte qui** (dimmi se qualcuna va cambiata):
- **Esiti degli invii**, uno per richiesta: *consegnato*; *in corso* (aspetta un banco o un corriere, o ordine nato da meno di 24 ore); *mai segnato consegnato* (ordine nato da più di 24 ore e ancora aperto: sulla copia sono 11 ordini vecchi); *nessun banco ha accettato*; *scaduto* (un banco aveva accettato, nessun corriere in tempo); *annullato*; *rimborsato* = annullato dopo che un banco aveva accettato **e** con il pagamento restituito (l'ordine eliminato dal banco). Le 27 annullate del flusso di prima, senza pagamento, sono «annullate», non «rimborsate». Accanto, i **pagamenti Stripe mai diventati richiesta**: rifiutati (con un motivo) e non completati (scaduti).
- **«Di prova»** = pagata con il **pagamento simulato** *oppure* in sandbox di Stripe (`modo = 'test'`). Il piano diceva solo la sandbox; ho aggiunto il simulato perché anche lì non passa denaro.
- **Ditte**: una P.IVA di **soli zeri** (quella messa per prova, due account sulla copia) non è una ditta: va con i privati.
- **Soldi**: `materiale` = quanto vale la merce per i banchi (IVA compresa, `pricing.importiOrdine`, la stessa funzione di tutto il sito); per la consegna due numeri, `consegna_incassata` (l'addebitato vero: con i pagamenti di prova anche 0,50 €) e `consegna_calcolata` (corriere + servizio + IVA, come previsto dall'ordine). Lo scontrino medio è sul materiale.
- **Compenso del corriere**: nel database non esiste. Per ora è la **quota del corriere** negli ordini consegnati (`orders.costo_consegna`, la voce «Corriere» della consegna: 5 €). Corrieri dell'app/sito per account, quelli di WhatsApp per il nome scritto.
- **Banco**: ogni risposta è *accettata*, *rifiutata*, *lasciata scadere* (nessun altro aveva accettato), *chiusa* (intanto un altro banco aveva accettato o l'installatore aveva annullato: non è un'occasione persa) o *in attesa*. Preparazione = dalla conferma al «Preparato» (`in_evasione_il`, o `evaso_il` per i vecchi); in più dalla conferma al ritiro del corriere.
- **Stima contro realtà**: minuti promessi per arrivare al banco (`corriere_minuti`) contro quelli veri (presa → ritiro), e scarto fra l'arrivo promesso all'installatore (`corriere_arrivo_il`) e la consegna.

**Esempio per Claude Design**: `docs/admin-dati-esempio.json` (tutte le rotte, periodo dal 29/08 all'11/12/2026 della copia `prova_reale`). Si rifà con:
```powershell
node scripts/verifica/admin_dati_esempio.js
```
(solo letture; `--da`, `--a` per un altro periodo). Contiene i nomi degli account di prova e dei corrieri come sono nella copia.

**Prove:**
- `test/admin/periodo.test.js` e `test/admin/calcoli.test.js` (in `npm test`): il filtro, e ogni zona su righe finte con risultati noti; in più nessun file dei calcoli contiene una scrittura.
- `test/admin/admin_postgres.test.js` (6 casi), su un Postgres `prova_…` del PC: orari a cavallo della mezzanotte italiana (22:30 UTC del 13 luglio = 00:30 del 14), colonne con e senza fuso mescolate nei tempi, «escludi ordini di prova», tutte le zone, le rotte (401/403/404, JSON uguale ai calcoli) e il registro delle query (solo `SELECT`/`WITH`). Si lancia così (il database `prova_admin` esiste già sul PC, con lo schema):
  ```powershell
  $env:TEST_DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:5432/prova_admin'; node --test test/admin/admin_postgres.test.js
  ```
- `test/sito/admin.test.js`: un caso in più per le rotte dei dati sul server vero con il DB finto.
- `npm test`: 712 prove, 710 passate, 2 saltate (le due su Postgres vero senza `TEST_DATABASE_URL`). Il giro su `prova_admin`: 6 su 6.
- **A mano sulla copia `prova_reale`**: esiti contro i conteggi diretti delle tabelle (annullate 73 = 66 + 7, nessuna offerta 73 = 66 + 7, ordinate 110 = 99 consegnate + 11 aperte), tempo medio di accettazione 2,4 min, compenso 575 €, articoli 300 pezzi / 27.678,38 € su 108 ordini, ordine #201: 3,4 + 0,6 + 1,7 + 0,7 = 6,4 min. Tutto torna.

## Punti aperti

- Barriera per indirizzo IP su nginx: sì o no.
- Ricerche senza risultato: salvarle (tabella nuova) o no.
- Se in futuro l'ambiente `app.` avrà ordini veri, l'area admin dovrà leggere anche quel database: oggi no, per decisione.
- (Fase 2) Il **compenso del corriere** non esiste nel database: oggi è la quota «Corriere» degli ordini consegnati. Se i corrieri hanno un compenso diverso (a consegna, a km, a ora) va deciso e salvato.
- (Fase 2) Gli **11 ordini vecchi mai segnati consegnati** della copia: restano nella voce «Mai segnati consegnati»; si possono chiudere a mano, se servono numeri puliti.
