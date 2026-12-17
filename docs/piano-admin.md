# Area admin (`admin.consegneincantiere.it`): piano a fasi

Richiesta dell'11/12/2026: un'interfaccia per i capi dell'azienda per analizzare in tempo reale ordini e dati, divisa in quattro zone (Generale, Idraulici, Banco, Corrieri), con login e tre profili. Decisioni prese lo stesso giorno:

| Domanda | Decisione |
|---|---|
| Dove | sottodominio **`admin.consegneincantiere.it`**, servito dallo **stesso server e dallo stesso codice** del sito (nginx → stesso processo pm2 `minuteria`) |
| Quali dati | solo il **sito vero** (il database del reale); l'ambiente `app.` resta fuori |
| Ditte degli idraulici | **per partita IVA**: gli account `cliente` con la stessa P.IVA formano una ditta. Nessuna tabella nuova |
| Profili | tre: **`jordy`**, **`francesco`**, **`federico`**, con una password iniziale; ognuno poi aggiunge la sua email e cambia la password dalla sua zona utente |
| Aspetto | lo disegna **Claude Design** (vedi «Aspetto grafico»); qui si fanno struttura, dati e il trasporto del disegno nelle pagine |

**Stato (11/12/2026):** **fasi 1, 2 e 3 fatte sul PC** (vedi «Fase 1: cosa c'è e come si prova», «Fase 2: cosa c'è e come si prova» e «Fase 3: cosa c'è e come si prova»). Niente toccato sul database vero né sulla VPS: il blocco di schema e i tre account esistono solo nella copia locale `prova_reale`. Prossimo passo: la fase 4 (online), solo col via: preparata il 12/12/2026, passi in «Fase 4: passi per andare online». **In più, fatte sul PC l'11/12/2026 mentre si disegna:** le **ricerche degli idraulici** (vedi «Ricerche degli idraulici»): ogni ricerca nel catalogo si salva e i titolari la vedono nella zona Idraulici; tabella nuova solo sulle copie `prova_reale` e `prova_admin`.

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
- Le **ricerche senza risultato** si vedono dall'11/12/2026 nella zona Idraulici (vedi «Ricerche degli idraulici»).

### Idraulici
- **Elenco delle ditte** (per P.IVA) con ordini, spesa, ultimo ordine, data d'iscrizione e numero di **collaboratori** (17/12/2026: ogni ditta ha un solo account principale, quindi non c'è più la colonna «Account»; i collaboratori sono i profili di «La mia squadra» più gli eventuali account figli di prima). Gli account senza P.IVA (privati) stanno in una voce a parte.
- **Pagina della ditta:** l'account principale (con «Nuova password») e l'elenco dei **collaboratori** con nome e nome utente, ordini e spesa di ciascuno; gli **articoli più ordinati** dalla ditta e da ogni collaboratore (scelta «Di chi» in «Cosa compra»). Gli ordini mandati da un collaboratore sono già nei totali della ditta e in quelli generali: lavora come l'impresa, l'ordine sta sul suo account (`cliente_id`) e `requests.ordinato_da_id` dice chi l'ha mandato.
- In più: nuovi iscritti per settimana, clienti che riordinano, clienti fermi da X giorni.
- **Ricerche** (richiesta dell'11/12/2026: «ogni volta che un idraulico fa una ricerca, noi abbiamo una sezione dove possiamo vedere cosa lui ha cercato»): per ogni account e per ogni ditta cosa ha cercato nel catalogo, quando, dove (tutto il catalogo o dentro una categoria) e quanti risultati ha avuto; in tutta la zona le parole più cercate e quelle che non trovano niente. Vedi «Ricerche degli idraulici».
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
- `src/routes/admin/`: pagine (`/admin` = Ordini, `/admin/articoli`, `/admin/idraulici`, `/admin/idraulici/:piva` (o `privati`), `/admin/banco`, `/admin/corrieri`, `/admin/profilo`) e dati in JSON (`/admin/api/…`). Solo HTTP, come il resto.
- `src/logica/admin/`: un file per zona (`ordini`, `articoli`, `idraulici`, `banco`, `corrieri`) più `periodo.js` (filtro e fuso orario), `invii.js` (la lettura di base, vedi «Fase 2») e `numeri.js` (medie, mediane, percentuali). **Solo letture**, segnaposto `?` come sempre, risultati tenuti in memoria per 30 s (`src/comune/memo.js`) così più capi aperti insieme non pesano sul database.
- `views/admin/` e `views/partials/admin/`; `public/admin.css` e `public/admin.js` (file a sé, come la landing: le pagine admin non caricano `style.css` né `app.js` del sito).
- **Tempo reale:** le pagine rileggono i JSON ogni 30 s (solo con la scheda in vista). Gli eventi live di `/api/eventi` non servono: bastano i 30 s.
- **Grafici:** SVG e HTML fatti a mano come nel prototipo, nessuna libreria.
- **Test**: le due porte, il cambio password obbligatorio e le rotte dei dati sul server con il DB finto (`test/sito/admin.test.js`); i calcoli su dati finti con risultati noti (`test/admin/calcoli.test.js`, `test/admin/periodo.test.js`); le query vere su un Postgres `prova_…` (`test/admin/admin_postgres.test.js`); nessuna scrittura dalle pagine admin (in tutti e tre).

## Aspetto grafico (Claude Design)

**Disegno scelto (11/12/2026): «Sobrio 3D», tema chiaro predefinito con interruttore per lo scuro.** Prototipo funzionante e note per portarlo nel codice in [docs/design-admin/](design-admin/README.md) (`prototipo-sobrio-3d.html` + `README.md`). È la fonte della fase 3: il resto di questa sezione racconta come ci si è arrivati.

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
3. **Pagine.** Il disegno di Claude Design portato nelle viste e collegato ai dati; aggiornamento ogni 30 s. **Fatta sul PC** (vedi «Fase 3: cosa c'è e come si prova»).
4. **Online, solo col via.** Preparata e provata su un clone locale il 12/12/2026: comandi esatti, e correzioni a questo elenco, in «Fase 4: passi per andare online». Ognuno di questi passi si fa solo quando lo dici tu:
   - copia del database vero;
   - blocco di schema sul vero, a secco e poi `--applica` (i blocchi «Area admin dei titolari» e «Ricerche degli idraulici»);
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
| `/admin/api/ricerche` | le ricerche nel catalogo (aggiunta dopo, vedi «Ricerche degli idraulici») | `idraulici.js`, `ricerche.js` |
| `/admin/api/banco` | esiti delle risposte, accettazione, preparazione, fatturato: per ditta, filiale, dipendente e ora | `banco.js` |
| `/admin/api/corrieri` | adesso (disponibili, liberi, in consegna), per corriere, stima contro realtà, senza corriere | `corrieri.js` |

**Il filtro** (`periodo.js`): `?periodo=oggi|7g|30g|intervallo&da=AAAA-MM-GG&a=AAAA-MM-GG&escludi_prova=1`. Giorni interi in ora italiana; senza periodo, o con valori sbagliati, **gli ultimi 30 giorni**; un intervallo invertito si raddrizza, uno più lungo di 366 giorni si accorcia. Ogni risposta ripete il periodo usato (`periodo`).

**La lettura di base** (`invii.js`): una query sola prende le richieste del periodo (dalle 00:00 del primo giorno alle 24:00 dell'ultimo, ora italiana) con ordine, risposta del banco che ha accettato, cliente, banco, corriere e tempi già in minuti; tutte le zone contano su quelle righe, e le altre letture (righe degli ordini, risposte dei banchi) partono dai loro id con `= ANY(?::int[])`. Così il filtro del periodo e quello delle prove stanno in un posto solo. Gli istanti escono come testo ISO già in UTC (il driver leggerebbe una `TIMESTAMP` come ora del computer).

**Scelte fatte qui** (dimmi se qualcuna va cambiata):
- **Esiti degli invii**, uno per richiesta: *consegnato*; *in corso* (aspetta un banco o un corriere, o ordine nato da meno di 24 ore); *mai segnato consegnato* (ordine nato da più di 24 ore e ancora aperto: sulla copia sono 11 ordini vecchi); *nessun banco ha accettato*; *scaduto* (un banco aveva accettato, nessun corriere in tempo); *annullato*; *rimborsato* = annullato dopo che un banco aveva accettato **e** con il pagamento restituito (l'ordine eliminato dal banco). Le 27 annullate del flusso di prima, senza pagamento, sono «annullate», non «rimborsate». Accanto, i **pagamenti Stripe mai diventati richiesta**: rifiutati (con un motivo) e non completati (scaduti).
- **«Di prova»** = pagata con il **pagamento simulato** *oppure* in sandbox di Stripe (`modo = 'test'`). Il piano diceva solo la sandbox; ho aggiunto il simulato perché anche lì non passa denaro.
- **Ditte**: una P.IVA di **soli zeri** (quella messa per prova, due account sulla copia) non è una ditta: va con i privati.
- **Soldi**: `materiale` = quanto vale la merce per i banchi (IVA compresa, `pricing.importiOrdine`, la stessa funzione di tutto il sito); per la consegna due numeri, `consegna_incassata` (l'addebitato vero: con i pagamenti di prova anche 0,50 €) e `consegna_calcolata` (corriere + servizio + IVA, come previsto dall'ordine). Lo scontrino medio è sul materiale.
- **Compenso del corriere**: nel database non esiste. (Dal 12/12/2026 il corriere vede nel suo Profilo 2,50 € a consegna, `src/logica/corrieri/guadagni.js`: qui restano i 5 € per scelta esplicita dell'utente, non allinearlo.) Per ora è la **quota del corriere** negli ordini consegnati (`orders.costo_consegna`, la voce «Corriere» della consegna: 5 €). Corrieri dell'app/sito per account, quelli di WhatsApp per il nome scritto.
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

## Fase 3: cosa c'è e come si prova

Fatta sul PC l'11/12/2026 dal prototipo «Sobrio 3D» ([docs/design-admin/](design-admin/README.md)). Le scelte di quel README valgono ancora: per cambiarle, chiedere.

- **Pagine.** Menu: Ordini (`/admin`, tasto 1), Articoli (`/admin/articoli`, 2), Idraulici (3), Banco (4), Corrieri (5), poi Profilo ed Esci; la zona «Generale» è divisa in Ordini e Articoli come nel disegno. La pagina di una ditta è `/admin/idraulici/<P.IVA>` (o `privati`): una chiave che non può essere una P.IVA dà 404 subito, una P.IVA che non c'è lo dice la pagina («Ditta non trovata»). L'elenco delle pagine sta in `PAGINE` di `src/routes/admin/index.js`.
- **Come funziona.** Il server disegna solo la struttura (`views/admin/zona.ejs`: menu, titolo, periodo); `public/admin.js` legge i JSON di `/admin/api/…` con lo stesso periodo dell'indirizzo e disegna i riquadri in `#view`. Ogni testo che arriva dal server passa da `e()` (caratteri speciali resi innocui): un nome o una ricerca con `<b>` si vede così com'è scritto (provato). Le pagine admin non scrivono niente: solo i moduli di accesso e Profilo, che restano moduli veri (POST) come nella fase 1.
- **Periodo.** Sta nell'indirizzo (`?periodo=…&da=…&a=…&escludi_prova=1`): la scelta a segmenti e l'interruttore cambiano l'indirizzo (si torna indietro col browser) e rileggono i numeri senza ricaricare; le voci del menu e «Cerca e vai» lo portano da una pagina all'altra (non al Profilo). «Intervallo» apre due campi data. Di base 30 giorni, come il server.
- **Aggiornamento.** Ogni 30 s, senza animazione d'entrata, con lo scorrimento, le colonne ordinate, la ricerca scritta e le scelte (pezzi/fatturato, ditta/filiale/dipendente…) che restano; «aggiornato N s fa» nei riquadri «Adesso». Con la scheda nascosta si ferma e riparte appena torna in vista. Sessione scaduta → accesso; password iniziale da cambiare → Profilo.
- **Cosa c'è in più rispetto al prototipo** (dati che il JSON ha già): richieste per giorno, pezzi venduti per giorno, «Rimaste senza corriere», «Fermi da 30 giorni», la sezione **Ricerche** (in Idraulici: più cercate, senza risultato, chi cerca di più, ultime ricerche con filtro; nella pagina della ditta le stesse, filtrate dall'account scelto in «Cosa compra»). Il pannello di un ordine mostra i passaggi veri (banco, corriere, ritiro, consegna con i minuti del JSON); `/admin#ordine-201` lo apre direttamente.
- **Tolto dal prototipo:** numeri finti e moltiplicatore del periodo, nota a piè di pagina, moduli finti di accesso e profilo. I corrieri hanno il loro nome vero.
- **Liste (17/12/2026, richiesta esplicita):** ogni lista dell'area (tutte le tabelle con un `id` e i riquadri con `data-lista`: ditte, ordini, collaboratori, più cercate, fermi, più venduti, squadra dei corrieri…) mostra le **prime 4 righe**; se ce ne sono di più, sotto c'è «Mostra tutte (N)» e poi «Mostra meno». Lo fa `limite()` in `public/admin.js` (sezione «liste»): le righe oltre le prime prendono la classe `oltre` (`display:none`), la scelta resta nei 30 s di aggiornamento e dopo un riordino della tabella; mentre si cerca una ditta o una ricerca si vedono tutte quelle che corrispondono. Una lista nuova: mettere `data-lista="nome"` sul contenitore delle righe (o un `id` sulla tabella).
- **Tema.** Chiaro di base; interruttore nel menu (e pulsante in alto nelle pagine di accesso), classe `scuro` su `<html>`, ricordato in `localStorage` «admin-tema»; lo script in `views/partials/admin/testa.ejs` lo mette prima del disegno, così la pagina non lampeggia. Carattere Inter da Google Fonts (la CSP lo permette), con `system-ui` se non arriva.
- **Telefono.** Sotto 900 px il menu diventa una barra in alto che scorre (la voce attiva si mette in vista).

**Come si è provato (11/12/2026):**
- `test/sito/admin.test.js`: le cinque pagine col titolo e la voce del menu accesa, `#view` con la pagina giusta, il periodo dell'indirizzo acceso nella testata (uno sbagliato torna a 30 giorni), la pagina della ditta (P.IVA, `privati`, chiave impossibile → 404), lo script nelle pagine di accesso. `npm test`: 718 prove, 716 passate, 2 saltate; il giro su `prova_admin`: 8 su 8.
- **Nel browser su `prova_reale`** (server sulla porta 3001, `http://admin.localhost:3001`), con un admin di prova creato apposta e poi cancellato (utente e sessione, per id): tutte le pagine si disegnano senza errori nella console; Intervallo 29 ago – 11 dic dà gli stessi numeri della fase 2 (256 richieste, 99 consegnati, 35.802,46 € di materiale, ordine #201 in 6,4 min con i quattro passaggi); cambio di periodo, «indietro» del browser, ordinamento, Ctrl K con ditte e ordini, tema scuro, aggiornamento dopo 30 s (tre ricerche di prova comparse da sole, poi cancellate per id); telefono a 375 px.

## Fase 4: passi per andare online

Preparata il 12/12/2026. **Sulla VPS e sul database vero non è stato fatto ancora niente.** I comandi si lanciano sulla VPS, nella cartella del sito vero, uno alla volta: se uno non torna, fermarsi.

**Cosa si è scoperto preparandola:**
- **I blocchi di schema da applicare sono più dei due previsti.** Nella copia del vero del 10/12/2026 mancano anche la tabella `dispositivi_push` e le colonne `users.corriere_disponibile`, `request_responses.consegna_km`, `request_responses.corriere_km`, `orders.ritirato_il`. Il codice nuovo le usa (senza, la conferma del banco fallisce). `iscrizioni_push` invece c'è già. Basta un comando solo: si parte dal blocco «Notifiche push dell'app Android» e `applica_blocco_schema.js` arriva in fondo al file, compresi «Area admin dei titolari», «Ricerche degli idraulici» e «Ditte e collaboratori».
- **Con l'area admin vanno online anche i corrieri sul sito**: il 12/12/2026 il sito vero gira ancora con codice di prima (`/corriere/richieste` dà 404). Dopo il riavvio ogni conferma del banco aspetta un corriere dell'app o del sito, mai WhatsApp.
- **Il DNS c'è già**: `admin.consegneincantiere.it` porta allo stesso IP del sito. Mancano il blocco nginx e il certificato.
- **Prima del push:** rendere privato il repository GitHub (il 12/12/2026 si apre senza accesso) e cambiare le password degli account demo sul database vero, non solo disattivare `agente`.

**Prova generale (12/12/2026)** su un clone locale della copia del 10/12/2026, poi cancellato: schema a secco, `--applica` due volte senza errori, utenti, ordini, risposte, banchi, messaggi e iscrizioni identici a prima; i tre account creati; server avviato sul clone: `/admin` 404 sul sito normale, accesso di `jordy` con cambio password obbligatorio, cinque pagine e sette JSON a 200. Non provati: nginx, certbot, pm2 e i permessi del ruolo `admin_app` sulla VPS (li dice la prova a secco del passo 3).

**0. Sul PC:** repository privato, poi commit e push. `*.dump` è nel `.gitignore`: il file `prova_reale_….dump` nella cartella non deve mai finire su GitHub.

**1. Copia del database** (fuori dalla cartella del sito):
```bash
git rev-parse HEAD     # da segnare: serve per tornare indietro
DB="$(grep '^DATABASE_URL=' .env | cut -d= -f2- | tr -d '"\r')"
(umask 077; pg_dump "$DB" -Fc -f ~/prima_fase4_$(date +%Y%m%d_%H%M).dump) && ls -lh ~/prima_fase4_*.dump
```

**2. Codice nuovo** (pm2 continua col vecchio fino al riavvio, ma viste e file statici si leggono dal disco: fare i passi 2-5 di seguito):
```bash
git pull
npm ci
```

**3. Schema** (dal 16/12/2026 c'è un modo solo per schema, banchi veri e utente `agente` insieme: `scripts/db/aggiorna_database_vps.js`, che fa anche la copia del database. Vedi docs/ambienti.md, «Aggiornare il database della VPS». I passi 3 e 6 qui sotto restano come erano stati preparati), a secco e, solo se dice «gira senza errori», davvero:
```bash
node scripts/db/applica_blocco_schema.js "-- Notifiche push dell'app Android (19/10/2026)"
node scripts/db/applica_blocco_schema.js "-- Notifiche push dell'app Android (19/10/2026)" --applica
node scripts/verifica/ambiente.js --atteso reale
```

**4. I tre account.** Le password compaiono una volta sola: copiarle e consegnarle a mano.
```bash
node scripts/setup/crea_admin.js jordy francesco federico
node scripts/setup/crea_admin.js jordy francesco federico --applica
```

**5. Accendere l'area:** nel `.env` aggiungere `ADMIN_HOST=admin.consegneincantiere.it`, poi:
```bash
pm2 restart minuteria
pm2 logs minuteria --lines 30
```

**6. Utente demo `agente`** (la sessione resta valida anche dopo `attivo = 0`, quindi si cancella):
```bash
psql "$DB" -c "UPDATE users SET attivo = 0 WHERE username = 'agente' AND ruolo = 'agente'" -c "DELETE FROM session WHERE (sess::jsonb #>> '{user,ruolo}') = 'agente'"
```
Per gli altri account demo va deciso quali tenere e con che password.

**7. nginx e HTTPS.** File nuovo `/etc/nginx/sites-available/admin.consegneincantiere.it`, con la **stessa porta** del sito vero (`PORT` nel suo `.env`, 3000 se manca):
```nginx
server {
    listen 80;
    server_name admin.consegneincantiere.it;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/admin.consegneincantiere.it /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d admin.consegneincantiere.it
```

**8. Controllo:** `https://admin.consegneincantiere.it` porta all'accesso, `https://consegneincantiere.it/admin` dà 404, un ordine di prova arriva dal banco al corriere.

**Tornare indietro:** per spegnere solo l'area admin, togliere `ADMIN_HOST` dal `.env` e riavviare. Per tornare al codice di prima, `git checkout <commit segnato al passo 1>`, `npm ci`, riavvio: lo schema nuovo aggiunge soltanto e può restare.

## Ricerche degli idraulici

Fatte l'11/12/2026, solo sul PC (richiesta dell'utente mentre Claude Design disegna le pagine). Erano un punto aperto («ricerche senza risultato: salvarle o no»): ora si salvano **tutte**, non solo quelle senza risultato.

**Cosa si salva** (tabella `ricerche`, blocco «Ricerche degli idraulici» in fondo a `db/schema.sql`): l'account, il testo scritto (al massimo 100 caratteri), quante schede ha trovato (0 = niente) e se erano più di quelle mostrate, la pagina in cui si cercava (categoria, sottocategoria o marchio; vuoto = tutto il catalogo), `sito` o `app`, quando.

**Da dove** (`src/logica/catalogo/ricerche.js`, `registra`), solo per gli installatori:
- sito: ricerca mentre si scrive (`/api/cerca`), pagina `/cerca`, ricerca dentro una categoria o un marchio (`src/routes/cliente/catalogo.js`);
- app: `/api/v1/cerca` (`src/routes/api_v1/catalogo.js`).

**Una riga per ricerca, non per lettera.** Mentre si scrive il sito chiede i risultati a ogni pausa («valv», «valvol», «valvola sfera»). Una ricerca che **allunga o accorcia l'ultima** dello stesso account (stessa origine, stesso ambito, entro **60 secondi** dall'ultimo aggiornamento) aggiorna quella riga invece di aggiungerne una: resta l'ultima cosa scritta. Una parola diversa, un'altra pagina, l'app o una pausa più lunga fanno una riga nuova. È una sola istruzione SQL (aggiorna, altrimenti inserisce); il confronto «comincia con» è sulle lettere (`left(...)`), non un `LIKE`, così `%` e `_` non uniscono per sbaglio.

**Mai a spese della ricerca:** le rotte chiamano `registra` **senza aspettarlo** e un errore finisce solo nel log (`[ricerche] …`); senza la tabella il log lo dice una volta e la ricerca va come prima. Con l'eliminazione dell'account (`src/logica/account/account.js`) le sue ricerche si cancellano.

**Cosa vedono i titolari** (`src/logica/admin/ricerche.js`, solo letture, con il filtro del periodo come le altre zone; «escludi ordini di prova» qui non conta):
- `/admin/api/idraulici`: per ogni ditta `ricerche` e `ricerche_senza_risultato`; in fondo `ricerche` con il totale, le 10 parole più cercate, le 10 senza risultato, chi cerca di più;
- `/admin/api/idraulici/:piva`: per ogni account le sue ultime 20 ricerche (`ultime_ricerche`), per la ditta il riassunto con le ultime 100;
- `/admin/api/ricerche` (anche `&ditta=<piva>|privati` o `&account=<id>`; 404 se non esiste): totale, più cercate e senza risultato (30), per account, le ultime 500 (`elenco`: quando, testo, risultati, dove, sito/app, account e ditta).
- Le parole uguali si contano senza maiuscole e senza spazi doppi («Valvola  sfera» = «valvola sfera»). Senza la tabella le risposte hanno `disponibile: false` invece di un errore.
- `docs/admin-dati-esempio.json` ha ora anche la chiave `ricerche` e i campi nuovi nelle zone. **Le due ricerche che contiene (`valvola sfera`, `zxqwerty`, account `rossi`) le ho fatte io per provare** e poi cancellate dalla copia: servono solo a mostrare la forma dei dati a Claude Design.

**Prove:**
- `test/catalogo/ricerche_registro.test.js`: testo pulito, valori tutti come parametri (anche un testo con `'; DROP TABLE`), cosa non si salva, guasti e tabella mancante senza errori a chi cerca, cancellazione con l'account.
- `test/admin/calcoli.test.js`: i conti (parole senza maiuscole, senza risultato, per account, ambito, «non disponibile») e i numeri nella zona Idraulici.
- `test/sito/catalogo_e_carrello.test.js`: la ricerca live e `/cerca` salvano con l'utente della sessione, l'ambito e `sito`; sotto le 2 lettere niente. `test/sito/admin.test.js`: la rotta nuova (404 sul sito, 401 senza accesso).
- `test/admin/admin_postgres.test.js` (8 casi, su `prova_admin`): confini del periodo in ora italiana, nomi di categoria e sottocategoria, filtri per ditta e account, rotte, e l'unione delle battute sul Postgres vero (battute, altra parola, altro ambito, app, pausa lunga, `%%`).
- `npm test`: 718 prove, 716 passate, 2 saltate (quelle su Postgres vero).
- **Dal vero sulla copia `prova_reale`** (server sulla porta 3001, account demo `rossi`): «valv», pausa, «ola sfera», invio → **una riga** `valvola sfera` (100 risultati, troncato); `/cerca?q=zxqwerty` → riga con 0 risultati, che compare fra le «senza risultato» della ditta Rossi. Righe di prova cancellate per id.

**Per metterlo online** (fase 4, solo col via): il blocco «Ricerche degli idraulici» sul database vero (a secco, poi `--applica`) **prima o insieme** al codice nuovo. Se il codice arriva prima, non si rompe niente: le ricerche non si salvano finché la tabella non c'è.

## Registrare le ditte (12/12/2026)

Dall'area admin si registra una ditta (`/admin/nuova-ditta`) e si dà una password nuova a un account installatore (`/admin/account/:id/password`): sono le sole pagine admin che scrivono dati degli installatori. Regole e prove: [account-installatore.md](account-installatore.md), «Ditte e collaboratori».

## Punti aperti

- Barriera per indirizzo IP su nginx: sì o no.
- (Ricerche) **Informativa privacy**: `src/comune/testi_legali.js`, «Quali dati raccogliamo», non nomina le ricerche nel catalogo. Proposta: aggiungere a «Dati d'uso del servizio» le «ricerche fatte nel catalogo». E per l'app sugli store le schede dei dati (Google Play «Sicurezza dei dati», Apple «Privacy») vanno aggiornate con la **cronologia delle ricerche nell'app**, prima di pubblicare una versione che le salva (il server le salva già oggi per l'app che c'è). Da decidere col titolare: è un testo legale.
- (Ricerche) **Per quanto tempo** tenerle: oggi per sempre (tranne quando si elimina l'account). Si può aggiungere una cancellazione automatica dopo N mesi.
- Se in futuro l'ambiente `app.` avrà ordini veri, l'area admin dovrà leggere anche quel database: oggi no, per decisione.
- (Fase 2) Il **compenso del corriere** non esiste nel database: oggi è la quota «Corriere» degli ordini consegnati. Se i corrieri hanno un compenso diverso (a consegna, a km, a ora) va deciso e salvato.
- (Fase 2) Gli **11 ordini vecchi mai segnati consegnati** della copia: restano nella voce «Mai segnati consegnati»; si possono chiudere a mano, se servono numeri puliti.
