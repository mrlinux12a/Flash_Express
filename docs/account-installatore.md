# Account dell'installatore

Estratto da [`CLAUDE.md`](../CLAUDE.md) nel riordino della documentazione (31/10/2026): il testo delle sezioni è quello di prima. Indice di tutti i file in `CLAUDE.md`.

## Account dell'installatore: password dimenticata, cambio password, elimina account (20/10/2026)

Richiesta esplicita ("fai 1 e 2" dopo l'elenco di cosa mancava). Solo **clienti** (installatori); il banco ha il suo cambio password nell'Anagrafica del banco, l'agente nessuno.
- **Password dimenticata** (`src/logica/account/recupero_password.js`, `views/auth/password_dimenticata.ejs`, `views/auth/password_reimposta.ejs`; link "Password dimenticata?" sul login): `GET/POST /password-dimenticata`
  (nome utente **o** email, anche maiuscolo) → per ogni cliente attivo che corrisponde (al massimo 3) UNA email **all'indirizzo salvato nell'account**, mai a uno scritto da chi chiede, con un link
  `/reimposta-password/<codice>`. Il codice (32 byte, 43 caratteri base64url) **non sta nel DB**: tabella `recupero_password` con l'hash SHA-256, `scade_il` = un'ora, `usato_il`; un link nuovo annulla i
  precedenti dello stesso account; `accountDaCodice` non cerca nemmeno nel DB un codice mal formato. **La risposta è sempre la stessa** (account che c'è o no, senza email, eliminato: stessa pagina, stesso stato) e
  l'**invio non si aspetta** (nemmeno il tempo dice se l'account esiste; provato: `test` "risposta uguale per account che c'è e che non c'è"). Limiti (`limite_login`): 3 richieste/ora per coppia indirizzo+identificativo
  e 10/ora per indirizzo (429, conta anche per account inesistenti). Reimpostare (`reimposta`): link consumato nella STESSA transazione che cambia la password (due invii insieme non la cambiano due volte); con
  campi che non vanno il link NON si consuma; poi **si chiudono TUTTE le sessioni** dell'account (`session`, nessuna da tenere) e **si revocano gli accessi dell'app** (`app_tokens`), e si va a `/login?avviso=password`.
  **Il link nell'email usa `APP_URL`**, MAI l'intestazione Host (la scrive chi chiama: un link verso un sito altrui farebbe rubare il codice); senza `APP_URL` l'email non parte (riga nel log) tranne in locale
  (host `localhost`/`127.0.0.1`/`::1`), dove, **senza SMTP**, il link si scrive nel log del server (`[recupero password] (solo in locale) link per …`) per poter provare senza posta; mai su un indirizzo pubblico.
  **Serve l'SMTP configurato** (`SMTP_*` nel `.env`, vedi `src/logica/notifiche/email.js`): oggi non c'è sulla VPS, quindi in produzione **non parte nessuna email e il recupero non funziona finché non lo si configura**. `src/logica/notifiche/email.js`:
  `inviaRecuperoPassword` (HTML + testo, non lancia mai). Solo il cliente ha il recupero: banco/agente/account senza email o disattivati non ricevono niente.
- **Cambio password dal profilo** (`POST /profilo/password`, scheda "Accesso" di `views/cliente/profilo.ejs`, `<details>` che con errori resta aperto): stessa logica del banco, **estratta in `src/logica/account/password_account.js`** (`cambiaPassword`,
  `controllaCambioPassword`, `chiudiAltreSessioni`, `revocaAccessiApp`, `scriviNuovaPassword`; `anagrafica_banco.js` la importa): attuale giusta (`passwordValida`), nuova 8–72 caratteri e DIVERSA, chiude le ALTRE
  sessioni e **da ora revoca anche gli accessi dell'app** (anche per il banco: `UPDATE app_tokens … revocato_il`), limite tentativi del login (chiave `cambio-password:<utente>`, 8 in 10 minuti → 429).
- **Elimina account dal sito** (`GET/POST /profilo/elimina`, `views/cliente/profilo_elimina.ejs`, scheda "Elimina account" nel profilo): usa lo STESSO `src/logica/account/account.js` dell'app (anonimizza e disattiva, non cancella: ordini,
  ricevute e pagamenti restano; dall'11/12/2026 si cancellano anche le ricerche nel catalogo salvate per l'area admin, vedi «Ricerche degli idraulici» in [piano-admin.md](piano-admin.md)). La pagina spiega cosa si cancella e cosa resta e chiede la password; **se c'è qualcosa in corso** (richiesta in attesa, ordine non consegnato nelle ultime 24 h, pagamento a metà) lo dice
  subito e il modulo non c'è (anche un POST a mano riceve 409); a buon fine `tokenApp.dimenticaUtente`, sessione distrutta, `/login?avviso=eliminato`. Le frasi del login (`?avviso=`) sono solo `AVVISI_LOGIN` in `server.js`.
  `/elimina-account` (pagina pubblica per Google Play, `src/comune/testi_legali.js`) ora ha anche la sezione "Dal sito".
- **App Expo**: nel login c'è "Password dimenticata?" che apre `SERVER + '/password-dimenticata'` nel browser (come Privacy ed Elimina account); **dal 05/11/2026 il cambio password c'è anche dentro l'app** (Profilo → Sicurezza → "Cambia password", `mobile/src/componenti/CambioPassword.tsx`). Usa `POST /api/v1/password` (`src/routes/api_v1/profilo.js`), che chiama la stessa `password_account.cambiaPassword` del sito (stessi controlli e stessi messaggi, per campo `attuale`/`nuova`/`ripeti`) e ha lo stesso limite dei tentativi sbagliati (`limite_login`, chiave `cambio-password:<utente>`, 429). Poiché `cambiaPassword` chiude le sessioni del sito e **revoca tutti i token dell'app, compreso quello di chi la sta cambiando**, la rotta ne emette uno nuovo e lo restituisce (`{ ok, token }`): l'app lo salva al posto del vecchio e chi cambia password **resta dentro**, mentre gli altri telefoni e il sito devono rifare l'accesso. Provato in `test/account/api_cambio_password.test.js` (5 test: successo con vecchio token respinto, password attuale sbagliata, campi sbagliati, nessun token, limite dei tentativi); l'interfaccia solo con `tsc`/bundle, non su un telefono.
- **Schema** (blocco "Recupero della password dell'installatore (20/10/2026)" in fondo a `schema.sql`, DOPO quello dell'anagrafica del banco): tabella `recupero_password` + indice. **Applicato solo al DB locale
  di prova, NON al condiviso** (`node scripts/db/applica_blocco_schema.js "-- Recupero della password dell'installatore"`). Senza la tabella il recupero dà errore 500; il resto (cambio password, elimina) funziona.
  Nota: `scripts/db/applica_blocco_schema.js` applica **dal commento indicato fino in fondo**, quindi lanciarlo con "-- Anagrafica del banco: orari" applica entrambi i blocchi.
- **Prove**: `test/account/recupero_password.test.js` (modulo e email, DB e posta finti), `test/banco/anagrafica_banco.test.js` (la revoca degli accessi dell'app), e in `test/sito/account.test.js` "login: link …", "recupero password: …", "profilo: scheda
  Accesso…", "elimina account dal sito…". Provato su Postgres locale con il server vero (link con scadenza reale, hash nel DB, sessioni vecchie fuori, account anonimizzato, nuovo recupero per un account eliminato: niente) e a 430px.
  **Non provato**: l'invio con un SMTP vero, l'app Expo su un telefono.

## Anagrafiche importate e primo accesso (11/12/2026)

- `scripts/una_tantum/importa_anagrafiche_excel.js <file.xlsx> [--applica]` crea gli installatori da un Excel (P.IVA, TELEFONO, NOME SOCIETA, NOME RESPONSABILE, SEDE LEGALE, MAIL) con la stessa iscrizione del sito. Lavora **solo su un database locale**; le credenziali vanno in `backup/credenziali_anagrafiche_<data>.json` (fuori da git).
- Nome utente = ragione sociale compatta (`artikimpiantisrl`); all'accesso si può scrivere anche com'è («ARTIK IMPIANTI S.R.L.»): `utenti.utenteAttivoPerUsername` prova la forma compatta se quella scritta non esiste.
- Password iniziale «flash» + ultime 4 cifre della P. IVA, con `deve_cambiare_password = 1` (colonna del blocco admin): dopo l'accesso ogni pagina dell'installatore porta a `/primo-accesso` finché non la cambia (`src/middleware/primo_accesso.js`; dall'unione col ramo main del 17/12/2026 è la stessa pagina delle ditte registrate dal pannello admin e dei collaboratori, vedi «Ditte e collaboratori»: prima portava a `/profilo?primo=1#accesso`, e le due regole insieme facevano un giro di rinvii senza fine). Il blocco di schema admin va applicato al database vero prima di usarlo lì.
- 11/12/2026: 11 aziende di Genova (`anagrafiche_aziende_genova_v3.xlsx`) create **solo sulla copia `prova_reale`** (id 430-440).

## Registrazione: modifiche dell'11/12/2026

- Codice fiscale facoltativo se uguale alla P. IVA (vuoto = P. IVA); sede legale divisa in via / civico (obbligatorio) / interno (facoltativo), salvata in una riga; tolto «Codice SDI o PEC».
- «Città» con la ricerca dei comuni (`GET /api/comuni?q=`, `src/logica/account/comuni.js`, `assets/js/21_comuni.js`): legge `db/dati/comuni.json` (formato comuni-json). **Il file non c'è ancora**: senza, la ricerca risponde vuoto e il campo resta di testo.
- Accesso: tolto «Elimina il tuo account» in fondo (la pagina `/elimina-account` resta); terzo profilo «Distributore» (`/login?profilo=distributore`), stesso modulo con nome utente dell'installatore, senza «Registrati».

## Modificare i dati e password dimenticata dal profilo (12/12/2026)

Richiesta esplicita. In «La mia anagrafica» l'installatore modifica da sé **dati di fatturazione**, **contatti** e **nome utente** (`src/logica/account/modifica_profilo.js`, controlli come in registrazione). Contatti e nome utente chiedono la password.
- **Password dimenticata?** (scheda Accesso): codice di 6 cifre, 10 minuti, 5 tentativi, 3 invii ogni 15 minuti (`codice_telefono.js`), poi la nuova password senza quella vecchia.
- **Manca un fornitore di SMS**: il codice parte su WhatsApp solo se collegato (oggi solo in prova, al numero di prova); altrimenti all'email dell'account; in locale finisce nel log. Sul reale oggi arriva quindi **via email**.
- «Elimina account» è solo in «La mia anagrafica», come scritta piccola con conferma; non sta più nella scheda Account.

### Telefono dedicato ai codici (12/12/2026)

Si collega un telefono dedicato che manda solo il codice «Password dimenticata?». Nel `.env` del server: `WHATSAPP_CODICI=1`, `WHATSAPP_NUMERO=39…` (il numero del telefono dedicato), `WHATSAPP_AUTH_DIR=whatsapp_auth_codici`. Riavvio con pm2, poi nel log compare il codice di collegamento: sul telefono WhatsApp → Dispositivi collegati → Collega un dispositivo → Collega con numero di telefono. La cartella `whatsapp_auth_codici` è la sessione: non va in git, non si copia su un secondo server. Il gruppo dei corrieri resta spento (non serve `WHATSAPP_ATTIVO`). Se il telefono non è collegato o il numero dell'account non ha WhatsApp, il codice parte per email. Il codice usa WhatsApp non ufficiale (baileys): il numero può essere bloccato, per questo è un telefono a parte.

## La mia squadra

`/account/squadra` (12/12/2026): l'impresa crea gli accessi dei dipendenti (tabella `membri_squadra`, `src/logica/account/squadra.js`; nessuno è creato in automatico).
Il dipendente entra da «Installatore» e nella sessione è l'impresa (`session.user.membro` dice chi è): vede dati e ordini, può ordinare; non entra in `/profilo`,
non gestisce la squadra, paga con le carte aziendali (non può toglierle, e una carta nuova scritta da lui non si salva;
per lui il codice della banca (3D Secure) è `automatic`, per il titolare resta sempre richiesto).
Le carte aziendali si aggiungono e si tolgono in «La mia anagrafica» › «Metodi di pagamento» (pagina di Stripe in modalità `setup`).
Gli ordini mandati da un dipendente mostrano «Ordinato da …» (richiesta, ordine e Storico; `requests.ordinato_da`). Il banco non lo vede.
Il titolare vede tutti gli ordini; il dipendente solo i suoi (elenchi, pagine, ricevute, home, notifiche e push): `src/logica/account/ambito.js` e
`src/middleware/ambito_squadra.js`, sul numero `requests.ordinato_da_id`. Una pagina nuova con ordini dell'installatore deve passare da `ambito.soloMiei`. Niente recupero password (la cambia il titolare) e per ora niente accesso dall'app (`/api/v1`).
Il titolare può cambiare nome, cognome e nome utente di un profilo (`POST /account/squadra/:id/modifica`): se cambia qualcosa il dipendente deve rientrare.
- **Richiesta di modifica del dipendente (12/12/2026)**: in «Dati dell’impresa» il dipendente vede i dati dell’impresa **senza codice SDI / PEC** (richiesta esplicita) e il suo accesso (la password non è leggibile), non cambia niente e manda una richiesta al titolare (`POST /account/richiesta-titolare`): è una notifica `richiesta_dati` che il titolare trova in «La mia squadra» e toglie con «Fatto».
- **Nome del dipendente (12/12/2026, richiesta esplicita)**: il dipendente si cambia nome e cognome nella sua app (`membri_squadra.nome_mio`); il titolare e gli ordini continuano a mostrare quello scritto dal titolare.
- **Pallino rosso per il titolare (12/12/2026, richiesta esplicita)**: il dipendente sceglie cosa cambiare (password, nome utente, dato dell'impresa, altro); il titolare riceve la notifica, vede l'avviso in home e un pallino rosso su «Account», sulla riga giusta e sul punto da modificare. Sparisce con «Fatto», con «Ignora modifiche» (si toglie senza cambiare niente) o facendo la modifica.

## Ditte e collaboratori (12/12/2026)

Richiesta: i titolari registrano le ditte di idraulici dal pannello admin; l'account principale della ditta crea gli account dei suoi collaboratori; nome utente e password li genera il programma, il capo li consegna, e al primo accesso la password si cambia per forza (il nome utente solo se si vuole). **Per i corrieri servirà qualcosa di simile: se ne parla dopo, non è fatto.**

- **Schema:** `users.account_principale_id` (NULL = account principale, cioè tutti quelli esistenti), blocco «Ditte e collaboratori» in fondo a `db/schema.sql`. Va applicato **prima** del codice nuovo (come `deve_cambiare_password`, del blocco «Area admin dei titolari»). Per ora solo sulle copie locali `prova_reale` e `prova_admin`.
- **Codice:** tutto in `src/logica/account/ditte.js`; il blocco del primo accesso in `src/middleware/primo_accesso.js`.
- **Registrare una ditta:** area admin, Idraulici, «Registra ditta» (`/admin/nuova-ditta`). Stessi campi e controlli di `/registrati` (`validaIscrizione`), senza password; in più rifiuta una partita IVA di soli zeri o che ha già un account attivo. La registrazione pubblica `/registrati` resta aperta com'era.
- **Collaboratori:** Profilo, «Gestisci i collaboratori» (`/profilo/collaboratori`), solo per l'account principale (404 per gli altri). Nome utente `nome.cognome` (con un numero se è occupato). Dati fiscali, indirizzo e banchi si copiano dalla ditta **al momento della creazione**; `referente` è il nome della persona. Al massimo 50 attivi; due attivi con lo stesso nome sono rifiutati (ferma anche il modulo inviato due volte).
- **Ordini (12/12/2026, richiesta esplicita):** il capo vede quelli dei collaboratori, **in sola lettura**: nello Storico ci sono le voci «Tutta la ditta» (predefinita), «I miei» e una per persona (`?chi=tutti|miei|<id>`), che valgono anche per il totale da pagare, il CSV (colonna «Ordinato da») e le ricevute del mese; può aprire pagina e ricevute di un loro ordine, non riordinare. Un collaboratore vede solo i suoi. Controllo in un punto solo: `vedeOrdiniDi`. «Stato ordini», avvisi e richieste non andate a buon fine restano personali; nell'app lo Storico mostra ancora solo i propri. I titolari li vedono insieme nella pagina della ditta (stessa partita IVA), con scritto chi è il principale.
- **Password generata:** si vede una volta sola, nella risposta al modulo (`no-store`); non sta in sessione, nei log né nel database (solo l'hash). Se si perde: il capo ne genera una nuova per un collaboratore, i titolari per chiunque dalla pagina della ditta (`/admin/account/:id/password`). Si chiudono sessioni e accessi dell'app.
- **Primo accesso:** finché `deve_cambiare_password` = 1 ogni pagina porta a `/primo-accesso` (403 `primo_accesso` per le chiamate JSON). La password nuova deve essere diversa da quella ricevuta. Anche «Password dimenticata?» toglie il segno. **Nell'app** il login risponde 403 e dice di fare il primo accesso dal sito: la schermata nell'app non c'è ancora.
- **Disattivare** un collaboratore chiude subito sessioni, accessi dell'app e avvisi; gli ordini restano e si può riattivare. Il capo non può eliminare il suo account finché ha collaboratori attivi.
- **Prove:** `test/account/ditte_postgres.test.js`, tutto il percorso sul server vero e su Postgres (serve `TEST_DATABASE_URL` verso un database locale `prova_…`; cancella da solo le sue righe).
