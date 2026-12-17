# Piano: i corrieri sulla web app

Richiesta del 10/12/2026: portare sulla web app quello che l'app mobile fa per i corrieri. In sintesi:
- login e registrazione come corriere;
- un'area del corriere;
- su `consegneincantiere.it` le richieste vanno ai corrieri della web app e non più su WhatsApp;
- notifiche e posizione.

## Decisioni (10/12/2026)

| # | Decisione |
|---|---|
| D1 | **I corrieri lavorano sul sito reale, `consegneincantiere.it`.** L'interruttore `CORRIERI_APP` non ha più effetto: i corrieri dell'app e del web sono sempre attivi, in ogni installazione. **WhatsApp non riceve più le richieste.** L'ambiente `app.consegneincantiere.it` resta quello che si prepara per la pubblicazione dell'app mobile |
| D2 | **Posizione (a)**, come nel mobile: il browser la legge solo quando serve (elenco, accetta) e la usa per calcolare minuti e km fino al banco. Il server salva minuti e km, **non le coordinate**. Niente mappa in tempo reale e niente «ultima posizione nota» |
| D3 | **Registrazione aperta e accesso immediato, per i test.** Un'approvazione si decide a breve |

**Regole scritte in precedenza che cambiano** (vanno corrette anche in [app-corrieri.md](app-corrieri.md), [ambienti.md](ambienti.md) e `CLAUDE.md`):
- «Le schermate del corriere esistono solo nell'app, il sito rifiuta i corrieri»: ora il sito li accetta. Resta escluso solo il supervisore, che non ha ancora un'area sua.
- «Il reale usa WhatsApp, l'app usa `CORRIERI_APP=1`»: ora il reale usa i corrieri.
- «Il `.env` del PC non deve mai avere `CORRIERI_APP=1`»: la regola non serve più, e dal 10/12/2026 il `.env` del PC punta alla copia locale `prova_reale` ([ambienti.md](ambienti.md), «Copia del reale in locale»). Le prove dei corrieri si fanno solo su un database `prova_…`.

**Attenzione a D3 sul sito reale:** con la registrazione aperta, chiunque trovi `consegneincantiere.it` può creare un account corriere. Vedrebbe gli indirizzi dei banchi e dei cantieri e potrebbe accettare consegne vere. L'approvazione va decisa **prima** che il sito vada in uso con clienti veri.

## Come si costruisce (vale per tutte le fasi)

- **La logica non si riscrive**: le pagine web usano `src/logica/corrieri/consegne.js` e `avvisi.js`, le stesse funzioni dell'API `/api/v1/corrieri`.
- **Si accede con la sessione del sito (cookie), non con il token dell'app.** Le rotte nuove stanno in `src/routes/corriere/` e sono protette da `requireRole('corriere')`. Ci sono le pagine EJS e, sotto `/corriere/api/…`, piccole rotte JSON per le azioni.
- **I file seguono le convenzioni del progetto**: viste in `views/corriere/`, script in `assets/js/16_corriere.js`, stile in `assets/css/20_corriere.css`, colore giallo `#FFCC00` come nel mobile (**superato il 12/12/2026**: verde acqua, vedi «Restyling Rilievo»).
- **Le prove si fanno solo su un database locale `prova_…`**, con un server avviato da una cartella esterna con il suo `.env` ([ambienti.md](ambienti.md), «Prove in locale»). Il `.env` del PC punta alla copia `prova_reale`: per i giri che svuotano il database (`app_corrieri_postgres.test.js`) si usa un altro `prova_…`.

---

## Fase 0: corrieri sempre attivi, WhatsApp spento

**Stato (10/12/2026): fatta sul PC, tranne il punto 4** (lo schema sul database reale aspetta il tuo via). Provato: `npm test` 663 verdi e 1 saltato; il giro completo `app_corrieri_postgres.test.js` 18/18 su `prova_fase0` (Postgres locale) con l'ambiente del reale (senza `CORRIERI_APP`, con `WHATSAPP_ATTIVO=1`): la conferma del banco arriva ai corrieri liberi e nessuna riga va in `whatsapp_messaggi`; il server avviato da una cartella esterna con `WHATSAPP_ATTIVO=1` parte e scrive `[whatsapp] ignorato`. Niente commit né deploy.

**Obiettivo:** in ogni installazione, quando il banco conferma, la consegna aspetta un corriere dell'app o del web, mai il gruppo WhatsApp.

1. **`src/logica/ordini/modalita_corrieri.js`**: `appAttiva()` risponde sempre sì e non legge più `CORRIERI_APP`. È l'unico punto da cui dipendono:
   - le rotte `/api/v1/corrieri/*`;
   - `richieste.js`;
   - l'avvio (`src/avvio/database.js`, `servizi.js`).
2. **WhatsApp**: anche con `WHATSAPP_ATTIVO=1` nel `.env` il collegamento al gruppo non parte. Il server non si ferma: scrive nel log `[whatsapp] ignorato: le consegne vanno ai corrieri dell'app e del web`. Il codice di `src/logica/whatsapp/` resta, spento, finché non decidi di toglierlo.
3. **Seed automatico** su database vuoto: torna com'era prima. Oggi è legato allo stesso interruttore, quindi va staccato da lì.
4. **Database reale**: serve il blocco di schema «App dei corrieri: disponibilità, tragitto e ritiro». Sono 4 colonne nullabili e non cambiano i dati esistenti.
   - Si applica con `applica_blocco_schema.js`: prima a secco, poi con `--applica`.
   - Prima si fa una copia del database.
   - **Lo faccio solo con il tuo via esplicito, al momento di andare online.**
5. **`scripts/verifica/ambiente.js`**: non controlla più `CORRIERI_APP`; segnala invece come errore la mancanza delle colonne dei corrieri.
6. **Test**: i test «senza `CORRIERI_APP` le rotte danno 404» si rovesciano (le rotte ci sono sempre). Si aggiunge un test: «con `WHATSAPP_ATTIVO=1` non parte niente verso il gruppo».

**Ordine per andare online (dopo le fasi 1-3):**
1. copia del database;
2. blocco di schema;
3. deploy del codice;
4. i corrieri si registrano;
5. si toglie `WHATSAPP_ATTIVO` dal `.env` della VPS.

Fra il deploy e la registrazione del primo corriere, le richieste confermate non le prende nessuno e scadono con il rimborso, come succede oggi quando nessun corriere risponde.

**Fatto quando:** su un database `prova_…`, con il `.env` del reale (senza `CORRIERI_APP`, con `WHATSAPP_ATTIVO=1`), la conferma del banco arriva ai corrieri liberi e niente parte verso WhatsApp.

---

## Fase 1: login e registrazione come corriere

**Obiettivo:** dalla pagina di accesso del sito si può entrare o registrarsi come corriere.

**Stato (10/12/2026): fatta sul PC e provata** con i test (`test/sito/corrieri_sito.test.js` 10/10, `test/account/api_corrieri.test.js` verde) e a mano su `prova_fase0` (server avviato da una cartella esterna, porta 3100; browser del computer e vista telefono 375 px): selettore, registrazione → `/corriere`, «Esci» che spegne la disponibilità e torna a `/login?profilo=corriere`, accesso con l'email in maiuscolo, i tre messaggi di lato sbagliato (corriere da installatore, installatore e banco da corriere), email doppia, password dimenticata fino alla nuova password e al nuovo accesso. **Non provato su un telefono vero** né sul database reale (il tunnel era chiuso; e le prove dei corrieri non si fanno lì). Niente commit né deploy. Cosa c'è:
- `GET /login` ha il selettore «Installatore | Corriere» (`.acc-profili`, icone casco e furgone) e tutti e due i moduli; si vede quello di `?profilo=corriere` o dell'installatore. Lo script «Selettore del profilo» in `08_accesso_e_registrazione.js` li scambia senza ricaricare (attributi `data-solo-profilo`, `data-href-corriere`; l'indirizzo diventa `/login?profilo=corriere` con `history.replaceState`). Con il profilo corriere `.acc[data-profilo="corriere"]` porta l'accento al giallo dell'app (`#ffcc00`, testo e link `#7a5c00`), in `11_accesso_e_registrazione.css`. Come nell'app, il lato corriere non ha la riga «Non hai un account?»: si registra dalla scheda «Registrati», che punta a `/registrati-corriere`.
- `POST /login` con `profilo=corriere` (`accessoCorriere` in `autenticazione.js`): `corrieri.utenteDaEmail`, stessi contatori e messaggi dell'API; «Questo account non è un account corriere» / «…installatore» dopo la password giusta; il supervisore riceve «Gli account del supervisore si usano dall'app» da tutti e due i lati. `eSoloApp` vale solo per `supervisore_corrieri`; l'API dell'app usa il nuovo `eDeiCorrieri` (corriere o supervisore) per rifiutarli dall'accesso degli installatori.
- `GET/POST /registrati-corriere` (`views/auth/registrati_corriere.ejs`): Nome, Cognome, Email, Password; `validaRegistrazione` / `registra`, `iscrizioneBloccata`, 23505 → «Questa email è già registrata»; poi la sessione e `/corriere`.
- `GET /corriere` (`src/routes/corriere/index.js`, `views/corriere/home.ejs`): per ora una pagina d'arrivo («Ciao Nome Cognome», «Esci»), `requireRole('corriere')`. Le schede vere sono la fase 2. `GET /` porta il corriere lì.
- Password dimenticata con `?profilo=corriere` (campo nascosto `profilo`): chiede l'email e usa `richiedi(…, {ruolo: 'corriere'})`; dopo la nuova password si torna a `/login?avviso=password&profilo=corriere` (il nome utente del corriere ha la chiocciola).
- `POST /logout` spegne «Sei disponibile» al corriere (`consegne.esciDalServizio`).
- `acc_campo.ejs` accetta `nomeCampo` (il `name` quando è diverso dall'`id`: la password del corriere ha `id="password-corriere"`).

1. **`views/auth/login.ejs`**: in cima un selettore «Installatore | Corriere», come `SelettoreProfilo` del mobile. Il corriere entra con **email** e password, l'installatore resta com'è (nome utente). Dove c'è JavaScript il cambio avviene senza ricaricare la pagina; senza JavaScript si usa `?profilo=corriere`.
2. **Registrazione del corriere**: una pagina nuova, `views/auth/registrati_corriere.ejs`, con Nome e Cognome, Email e Password (almeno 8 caratteri). Sul server usa `corrieri.validaRegistrazione` e `corrieri.registra` con gli stessi limiti di tentativi (`iscrizioneBloccata`), e porta subito nell'area del corriere.
3. **`POST /login`**:
   - il corriere entra con una sessione di ruolo `corriere`;
   - il messaggio «non è un account corriere / installatore» compare dopo il controllo della password, come nell'API;
   - `eSoloApp` resta vero solo per `supervisore_corrieri`.
4. **`GET /`**: chi ha il ruolo `corriere` va a `/corriere`.
5. **Password dimenticata**: si riusa `recupero_password.richiedi(email, {ruolo: 'corriere'})`. Il link dell'email apre già la pagina web.
6. **Uscita**: `POST /logout` spegne anche «Sei disponibile», come fa l'app.
7. **Stile**: `11_accesso_e_registrazione.css` e `08_accesso_e_registrazione.js`, con i colori del corriere quando è scelto il suo profilo.

**Prove:**
- riscrivere `test/sito/corrieri_sito.test.js`: il corriere si registra ed entra, l'installatore non entra dal lato corriere e viceversa, l'email doppia viene rifiutata, i limiti funzionano, il supervisore viene rifiutato;
- `test/account/api_corrieri.test.js` resta verde.

**Fatto quando:** un corriere si registra ed entra dal browser del computer e da quello del telefono, e arriva su `/corriere`. *(Provato sul computer; manca il telefono vero.)*

---

## Fase 2: l'area del corriere

**Obiettivo:** le stesse quattro schede dell'app: **Richieste · In corso · Storico · Profilo**. Sul telefono stanno in una barra in basso, sul computer in alto.

**Stato (10/12/2026): fatta sul PC e provata.** `npm test` 681 verdi e 1 saltato (il giro su Postgres, che lanciato a parte su `prova_fase0` dà 19/19, storico compreso); `test/sito/corriere_area.test.js` 9/9. Prova a mano su `prova_fase0` (server avviato da una cartella esterna, porta 3100, browser del computer e vista telefono 390 px): registrazione di un corriere nuovo dal sito → «Sei disponibile» → elenco con tempi e km dalla posizione → dettaglio → «Accetta» → ordine nato, fase 1 → «Ho ritirato il materiale» → fase 2 → «Consegna completata» → riepilogo → Storico. Nel database l'ordine ha ritiro e consegna e banco e installatore hanno ricevuto i tre avvisi ciascuno. La conferma del banco nella prova l'ha fatta uno script con la stessa logica del banco (`richieste.rispondi`), non la pagina del banco. **La posizione era simulata** (il pannello del browser la nega: l'avviso «La posizione è bloccata» compare giusto). **Non provato su un telefono vero.** Niente commit né deploy. Cosa c'è:
- `src/routes/corriere/index.js`: le pagine `GET /corriere` (Richieste), `/corriere/richieste/:id`, `/corriere/in-corso`, `/corriere/completata/:id`, `/corriere/storico`, `/corriere/profilo` (+ `POST /corriere/profilo/password`) e le azioni JSON `GET /corriere/api/richieste`, `PUT /corriere/api/disponibilita`, `POST /corriere/api/richieste/:id/accetta`, `POST /corriere/api/consegne/:id/ritirato` e `…/consegnato`. Le pagine usano `requireRole('corriere')`; le azioni `soloCorriereJson` (401/403 sempre in JSON, anche senza `Accept`). Errori previsti come `{ ok: false, errore, codice }`. Dettaglio già suo → `/corriere/in-corso`; già preso o scaduto → pagina `richiesta_persa` con 410; riepilogo di una consegna non finita → `/corriere/in-corso`.
- Viste in `views/corriere/` (`richieste`, `richiesta`, `richiesta_persa`, `in_corso`, `completata`, `storico`, `profilo`) con `partials/corriere/inizio.ejs` e `fine.ejs` (testa, barra delle schede, `<main>`, toast degli errori). La pagina d'arrivo provvisoria `home.ejs` della fase 1 non c'è più; «Esci» sta nel Profilo.
- Script `assets/js/16_corriere.js`, stile `assets/css/23_corriere.css` (il numero 20 era già preso dal banco).
- **La posizione c'è già, in buona parte (anticipo della fase 5)**: senza «Accetta» la consegna non si fa dal browser. Lo script la chiede quando si apre l'elenco (con «Sei disponibile» acceso) o il dettaglio, ne accetta una vecchia al massimo 3 minuti, e rilegge solo la parte `data-cor-ricarica` della pagina con `?lat=..&lng=..` in una richiesta a parte (la barra dell'indirizzo resta pulita; le coordinate restano solo in memoria nella pagina). Senza posizione: «Serve la tua posizione» / «La posizione è bloccata» (con come riattivarla) / «Non trovo la tua posizione», e «Accetta» non parte. Restano alla fase 5 la prova su un telefono vero e il test della rotta senza posizione su Postgres.
- Nuova `consegne.storico(corriereId, pagina)` (20 per pagina, `COUNT(*) OVER ()`), anche nell'API dell'app: `GET /api/v1/corrieri/storico?pagina=` (la scheda dell'app resta un segnaposto: va collegata nel mobile).
- «Ho ritirato» e «Consegna completata» chiedono conferma con il dialogo del browser (`confirm`), come i due avvisi dell'app.

| Pagina | Rotta | Contenuto (come nel mobile) | Logica |
|---|---|---|---|
| Richieste | `GET /corriere` | interruttore «Sei disponibile», elenco dalla più vicina (ditta e zona del ritiro, zona della consegna, minuti e km), avviso «Serve la tua posizione» | `elencoRichieste`, `impostaDisponibilita` |
| Dettaglio richiesta | `GET /corriere/richieste/:id` | le due tappe e «Accetta richiesta»; «Richiesta già presa» / «non più disponibile» | `dettaglioRichiesta`, `accetta` |
| In corso | `GET /corriere/in-corso` | fase 1 «Vai al ritiro» (indirizzo, orari, telefono `tel:`, link a Maps, «Ho ritirato il materiale»), fase 2 «Vai al cantiere» («Consegna completata»), «Questa consegna non c'è più» | `inCorso`, `segnaRitirato`, `segnaConsegnato` |
| Consegna completata | `GET /corriere/completata/:id` | riepilogo con orari e tempi | `riepilogo` |
| Storico | `GET /corriere/storico` | elenco delle consegne fatte, paginato (nel mobile è un segnaposto: la funzione nuova serve anche all'app) | nuova `consegne.storico` |
| Profilo | `GET /corriere/profilo` | nome, email, interruttore degli avvisi (fase 4), cambio password (`password_account.js`), «Esci» | esistente |

- Azioni: `PUT /corriere/api/disponibilita`, `POST /corriere/api/richieste/:id/accetta`, `POST /corriere/api/consegne/:id/ritirato` e `…/consegnato`. Gli errori previsti (`ErroreCorriere`) arrivano come `{errore, codice}`, come nell'API.
- Tutto passa dal controllo di origine e dalla sessione già presenti. `router.param('id', idNumerico)` va ripetuto nel router nuovo.
- Il manifest della PWA non cambia: `start_url` resta `/`, che porta il corriere alla sua area.

**Prove:**
- `test/sito/corriere_area.test.js` sul server finto: accesso per ruolo (installatore e banco ricevono 403), ogni pagina viene disegnata, le azioni danno i codici d'errore giusti;
- il giro completo `test/corrieri/app_corrieri_postgres.test.js` resta verde;
- prova a mano nel browser su `prova_…`: banco conferma → corriere accetta → ritira → consegna.

**Fatto quando:** un corriere fa tutta la consegna dal browser.

---

## Fase 3: le richieste arrivano nella pagina aperta del corriere

**Obiettivo:** quando il banco conferma, la richiesta compare da sola nella pagina aperta del corriere.

**Stato (10/12/2026): fatta sul PC e provata.** `npm test` 682 verdi e 1 saltato; il giro su Postgres (`app_corrieri_postgres.test.js`) 19/19 su `prova_fase0`, ora con i controlli degli eventi. Prova a mano su `prova_fase0` (server avviato da una cartella esterna, porta 3100, browser del computer): corriere registrato dal sito con «Sei disponibile» acceso e la scheda «Richieste» aperta; il banco conferma **dal server** (`POST /distributore/richieste/:id/rispondi`) → la scheda compare **227 ms** dopo l'invio della conferma; un secondo corriere accetta dall'API dell'app → la scheda sparisce **7 ms** dopo, col conteggio aggiornato; il corriere del sito accetta, apre «In corso», il banco elimina l'ordine dal sito → la pagina passa da sola a «Questa consegna non c'è più». Nessun errore nel log né nella console. **Non provato** con due corrieri in due browser veri (il secondo corriere era l'app, via API, sullo stesso server), né su un telefono vero. Niente commit né deploy. Cosa c'è:
- `GET /api/eventi` (`src/routes/eventi.js`) accetta i ruoli `cliente`, `distributore` e `corriere` (il supervisore no).
- `src/logica/corrieri/avvisi.js`: `avvisaNuovaRichiesta` scrive `nuova_richiesta` `{ risposta }` alle pagine dei corrieri liberi (prima della push); `richiestaTolta(id, motivo)` scrive `richiesta_presa` `{ risposta, motivo }` a **tutte** le pagine dei corrieri (`emettiARuolo`), con `motivo` `presa` (da `consegne.accetta`, sito e app), `scaduta` (da `richieste.aggiornaScadenza`, che ora fa `RETURNING id, distributor_id`) o `eliminata` (da `banco.eliminaRichiestaDalBanco`); `consegnaAnnullata(corriereId, ordineId)` scrive `consegna_annullata` al solo corriere della consegna (da `banco.eliminaOrdineDalBanco` e, se la risposta era già presa, da `eliminaRichiestaDalBanco`).
- `assets/js/16_corriere.js`, blocco «Tempo reale»: sulla scheda «Richieste» (disponibile e senza consegna in corso) la parte `data-cor-ricarica` si rilegge con la posizione, se c'è, a ogni `nuova_richiesta` / `richiesta_presa` e comunque ogni 8 s (20 s a scheda nascosta, subito tornando in vista o alla riapertura del canale). Con `richiesta_presa` la scheda (`data-cor-richiesta="<id>"` in `views/corriere/richieste.ejs`) sparisce subito; sul dettaglio di quella richiesta la pagina si ricarica (410 «Richiesta già presa»), tranne se è lui che sta accettando. `consegna_annullata` su «In corso» porta a `/corriere/in-corso?sparita=1`. Un evento non interrompe un'azione in corso (pulsante `.in-corso`).
- Il controllo lento resta necessario: gli eventi valgono dentro un solo processo (una conferma fatta da un altro server sullo stesso database arriva solo col giro da 8 s).

- Dopo la fase 0 la conferma del banco va già ai corrieri liberi (`avvisi.avvisaNuovaRichiesta`). Qui si fa arrivare anche alla pagina web.
- **Tempo reale**:
  - `GET /api/eventi` (SSE) accetta anche il ruolo `corriere`;
  - `avvisaNuovaRichiesta` emette `nuova_richiesta` a ogni corriere libero;
  - quando qualcuno accetta, a tutti gli altri arriva `richiesta_presa` e la scheda sparisce senza ricaricare la pagina;
  - quando il banco elimina la richiesta o l'ordine, arriva `consegna_annullata`.
- **Rete di sicurezza**: con la pagina aperta, l'elenco si rilegge ogni 8 s (20 s con la scheda nascosta), come nel mobile. Gli eventi SSE valgono dentro un solo processo, quindi il controllo lento serve comunque.
- **Nell'area del banco e dell'installatore non cambia niente**: «corriere trovato», «in consegna» e «consegnato» arrivano già, perché le funzioni sono le stesse.

**Prove:** si allarga `test/sito/eventi_tempo_reale.test.js` (il corriere riceve `nuova_richiesta`, l'installatore no). Poi una prova a mano con due corrieri in due browser: il primo accetta e la scheda sparisce all'altro.

**Fatto quando:** con la pagina aperta la richiesta compare entro 1-2 secondi dalla conferma del banco.

---

## Fase 4: notifiche

**Obiettivo:** il corriere riceve «Nuova richiesta di consegna» anche con la scheda chiusa o il telefono bloccato.

**Stato (10/12/2026): fatta sul PC e provata fino al servizio push.** `npm test` 684 verdi e 1 saltato (nuovi: «avvisi del corriere» in `test/sito/notifiche_e_apple_pay.test.js`, la nuova consegna in `test/sito/sw.test.js`). Prova su `prova_fase0` (server avviato da una cartella esterna con una coppia VAPID **di prova**, porta 3100): il Profilo del corriere ha la chiave del sito e l'interruttore; il pannello del browser **nega le notifiche**, quindi si è visto lo stato «Bloccate dal telefono» col riquadro dei passi (computer e vista telefono 375 px). Un'iscrizione finta fatta dalla pagina (`POST /api/push/iscrivi`, endpoint FCM inventato) e `avvisaNuovaRichiesta` lanciata con la stessa logica del banco: il messaggio è partito cifrato e firmato fino a Google, che ha risposto 404/410, e la riga è stata tolta. **Non provato:** lo stato «Accese» con un permesso vero, la consegna su un telefono vero (Android e iPhone dalla schermata Home), il tocco che apre il dettaglio su un telefono. **La tabella `iscrizioni_push` sul database reale non è stata controllata né applicata** (serve il tuo via). Niente commit né deploy. Cosa c'è:
- `src/logica/corrieri/avvisi.js`: `avvisaNuovaRichiesta` manda a ogni corriere libero la push Expo (app, come prima) **e** la Web Push (`webPush.inviaAUtente`): titolo «Nuova richiesta di consegna», testo «Ritiro da {banco}. Tocca per vederla e accettarla.», link `/corriere/richieste/<id>`, `tipo: 'nuova_consegna'`, `tag: 'consegna-<id>'` (due avvisi della stessa richiesta non si sommano). Ritorna il numero di avvisi accettati dai due canali; un guasto di un canale non tocca l'altro.
- `public/sw.js`: `nuova_consegna` ha `requireInteraction` (sul computer resta finché la si tocca), come le notifiche importanti del banco. Primo piano silenzioso e tocco → link: le regole di sempre.
- `views/corriere/profilo.ejs`: riquadro «Avvisi sul telefono» con l'interruttore **dell'installatore** (`data-abilita-notifiche`, stessa preferenza `minuteria.avvisi.telefono`, permesso chiesto una volta, riquadro giallo se negato); il testo del corriere arriva da `data-avvisi-cosa` («quando c'è una nuova consegna da prendere», letto da `assets/js/02_catalogo_e_carrello.js`). Sotto, i limiti: solo con «Sei disponibile» e nessuna consegna in corso; iPhone dalla schermata Home (iOS 16.4+); Android basta Chrome. Stile in `assets/css/23_corriere.css` (`.cor-avvisi`).
- `assets/js/16_corriere.js`, blocco «Avvisi sul telefono»: sulle altre pagine del corriere, con permesso concesso e avvisi non spenti, `Minuteria.iscriviPush()` al `load` (nessuna chiamata se il `<meta name="push-endpoint">` coincide).
- `assets/js/11_orari_e_notifiche.js`: «Entrando nell'app la tendina si svuota» vale anche per le pagine del corriere (`data-corriere`; hanno `data-loggato="0"`).

- Si riusano le **Web Push già presenti** ([notifiche.md](notifiche.md)): `web_push.js`, tabella `iscrizioni_push`, `public/sw.js`.
- `POST /api/push/iscrivi` e `/disiscrivi` chiedono solo di essere collegati: il corriere può già iscriversi. Le pagine del corriere devono avere `<meta name="push-chiave">` e la sincronizzazione al caricamento.
- Va controllato che la tabella `iscrizioni_push` ci sia sul database reale. Secondo [notifiche.md](notifiche.md) non c'era: va applicata come nella fase 0, a secco e con il tuo via.
- `avvisaNuovaRichiesta` manda a ogni corriere libero **sia** la push Expo (app) **sia** la Web Push (browser), con link `/corriere/richieste/<id>`. Non si usa `push.destinazioneApp`, che conosce solo i link degli installatori.
- Il tocco sulla notifica apre il dettaglio: `sw.js` gestisce già qualsiasi link dello stesso sito.
- Nel Profilo c'è l'interruttore «Avvisi sul telefono», lo stesso dell'installatore: il permesso si chiede una volta.
- Valgono le regole già decise: nessuna notifica né suono con la pagina in primo piano, e il service worker mostra sempre qualcosa (Safari).
- Limiti da spiegare al corriere nella pagina:
  - su **iPhone** le notifiche arrivano solo se la web app è **aggiunta alla schermata Home** (iOS 16.4 o più recente);
  - su Android basta Chrome.

**Prove:** si allarga `test/sito/notifiche_e_apple_pay.test.js` (il corriere si iscrive) e un test su `avvisi.js` controlla che partano tutti e due i canali. **La consegna vera va provata su un telefono dopo il deploy.**

**Fatto quando:** con il browser chiuso, la conferma del banco fa arrivare la notifica al corriere disponibile, e il tocco apre la richiesta.

---

## Fase 5: posizione del corriere (D2 = a)

**Stato (10/12/2026): fatta sul PC e provata, tranne su un telefono vero.** Quasi tutto era già arrivato con la fase 2 (vedi «Fase 2», punto «La posizione c'è già»); controllato punto per punto qui sotto: lettura con `maximumAge` 3 min (`MAX_ETA_POSIZIONE` in `assets/js/16_corriere.js`), «Serve la tua posizione» / «La posizione è bloccata» / «Attiva la posizione» con «Accetta» bloccato, `Permissions-Policy: geolocation=(self)` (`src/middleware/sicurezza.js`), minuti e km salvati all'accettazione e «Il corriere {nome} ritira alle HH:MM» al banco. Aggiunto in questo giro, nel giro su Postgres (`test/corrieri/app_corrieri_postgres.test.js`, 19/19 su `prova_fase0`): la rotta del **sito** `POST /corriere/api/richieste/:id/accetta` montata con una sessione finta, che senza posizione, con (0, 0), con valori non numerici o fuori scala risponde 400 `posizione_mancante` («Attiva la posizione per accettare le richieste.») e lascia la richiesta com'era; senza sessione 401; e un controllo che le sole colonne di coordinate in `request_responses`, `orders` e `users` siano quelle degli indirizzi (`orders.geo_lat/lng_consegna`, `users.geo_lat/lng`): una colonna nuova fa fallire il test. `npm test` 684 verdi e 1 saltato. **Non provato su un telefono vero** (permesso del browser, posizione reale, HTTPS dal telefono con un tunnel). Niente commit né deploy.

- `navigator.geolocation.getCurrentPosition` quando si apre l'elenco, il dettaglio e al momento di «Accetta», accettando una posizione vecchia al massimo 3 minuti (`maximumAge: 180000`). Latitudine e longitudine vanno alle rotte come già fa l'app.
- Il primo permesso lo chiede il browser quando il corriere apre «Richieste» con «Sei disponibile» acceso. Senza permesso: «Serve la tua posizione» con il pulsante «Attiva la posizione», e «Accetta» resta bloccato. Se il permesso è stato negato, il testo spiega come riattivarlo dalle impostazioni del browser.
- All'accettazione si salvano solo i dati che ne derivano: `corriere_minuti`, `corriere_km` e `corriere_risposto_il`. Da questi banco e installatore leggono «Il corriere {nome} ritira alle HH:MM».
- Serve **HTTPS** (in locale va bene `localhost`; dal telefono serve un tunnel HTTPS). `Permissions-Policy: geolocation=(self)` è già impostato.

**Prove:** prova a mano con una posizione simulata nel browser, e un test della rotta di accettazione senza posizione (400 `posizione_mancante`).

**Fatto quando:** senza posizione non si accetta; con la posizione, minuti e km sono giusti e il banco vede l'orario di ritiro.

---

## Restyling Rilievo (12/12/2026)

**Stato: fatto sul PC, solo web app (richiesta esplicita: «fai solo web app, non app mobile»).** L'utente ha scelto fra quattro anteprime lo stile A «Rilievo» in **verde acqua `#17b897`**: schede e pulsanti con spessore, movimento quando succede qualcosa, niente effetti vistosi. Dove le fasi qui sopra dicono altro, vale questa sezione.

- **Si accetta dalla scheda** (`data-cor-accetta`), senza ispezionare (richiesta esplicita).
- **«Ispeziona» apre i dettagli dentro la scheda, senza cambiare pagina** (richiesta esplicita): il pezzo di HTML arriva da `GET /corriere/api/richieste/:id/dettaglio` (`partials/corriere/dettaglio_richiesta.ejs`). Una scheda aperta alla volta; resta aperta quando l'elenco si rilegge ogni 8 s; si chiude con «Chiudi» o Esc. Se la richiesta sparisce mentre è aperta, un avviso lo dice. La vista `richiesta.ejs` non esiste più: `GET /corriere/richieste/:id` (il link delle notifiche) porta a `/corriere?apri=<id>`, che apre quella scheda; le richieste già prese o scadute danno ancora la pagina 410.
- **In corso**: la strada col furgone (`partials/corriere/strada.ejs`, solo decorativa) e il cursore «Scorri: materiale ritirato» / «Scorri: consegna fatta». Lo scorrimento completo conferma da solo; a metà torna indietro; col tocco semplice o la tastiera si chiede conferma (`confirm`).
- **Storico** (richiesta esplicita: più informazioni): consegne raggruppate per giorno con il totale del giorno; toccandone una si vedono orari di accettazione, ritiro e consegna, i due indirizzi, la nota, tempo e stima, km, pezzi, numero dell'ordine e guadagno.
- **Guadagni** (richiesta esplicita: 2,50 € a consegna): riquadro «Totale guadagnato» nel Profilo con oggi, settimana e mese in ora italiana. Calcolo in `src/logica/corrieri/guadagni.js`, costante `COMPENSO_CONSEGNA`; contano solo le consegne completate. **L'importo non è salvato sull'ordine**: cambiando la costante cambiano anche i totali passati. L'area admin mostra ancora come «compenso» la quota di 5 € (`orders.costo_consegna`): **resta così, scelta esplicita dell'utente del 12/12/2026**, non allinearlo.
- L'accesso e la registrazione del corriere sul sito usano lo stesso verde acqua (`11_accesso_e_registrazione.css`).
- **«+1 / +n» sulla voce «Richieste» del menu** (richiesta esplicita, 12/12/2026; la mini card fluttuante fatta prima è stata tolta: «deve comparire semplicemente un +1 sulla card richieste del menu», non rimetterla): un segno rosso (`data-cor-nuove` in `partials/corriere/inizio.ejs`, blocco «Il «+n»» in `16_corriere.js`) su tutte le pagine del corriere tranne l'elenco. Conta le richieste da prendere **non ancora viste nell'elenco**; se un altro ne prende una il numero scende, a zero sparisce, e aprendo «Richieste» si azzera. Si aggiorna con gli eventi (`nuova_richiesta`, `richiesta_presa`) e ogni 8 s da `GET /corriere/api/richieste`; offline o con una consegna in corso il server non dà richieste, quindi non compare. Le richieste già viste stanno in `sessionStorage` (`minuteria.corriere.richieste`). Provato nel browser a 390 e 1200 px col server finto; non su un telefono vero.
- Movimento spento con `prefers-reduced-motion`.
- **Prove**: `test/sito/corriere_area.test.js`, `test/corrieri/app_corrieri_postgres.test.js` (storico e guadagni) su `prova_fase0`, e a mano nel browser a 360, 390 e 1200 px col giro completo, posizione simulata. Da provare su un telefono vero.

---

## Dopo ogni fase

- `npm test` tutto verde.
- Aggiornare [app-corrieri.md](app-corrieri.md), [ambienti.md](ambienti.md), [whatsapp.md](whatsapp.md) e la tabella in `CLAUDE.md` con le regole nuove.
- Niente commit, deploy o modifiche al database condiviso senza il tuo via.
