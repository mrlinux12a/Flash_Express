# Aspetto grafico del sito

Estratto da [`CLAUDE.md`](../CLAUDE.md) nel riordino della documentazione (31/10/2026): il testo delle sezioni è quello di prima. Indice di tutti i file in `CLAUDE.md`.

## Aspetto grafico (sito web)

**Solo tema chiaro** (richiesta esplicita del 02/10/2026: tolta la modalità scura "Cantiere Notte",
l'interruttore e lo script `data-tema`; non rimetterli). Icone SVG in `src/comune/icone.js` (13 icone categoria
provvisorie). Variabili CSS in cima a `assets/css`.
- Verde/arancio/rosso sono scuriti per portare i badge a 4.5:1 (stessi valori in
  `mobile/src/tema.tsx`).
- I `<button>` non ereditano il font (`button { font-family: inherit }`); campi input ≥16px, sotto
  Safari iPhone ingrandisce la pagina al tocco.
- Quirk mobile da non reintrodurre: `autocomplete/autocorrect/autocapitalize="off"` sui campi
  ricerca; ripristino focus dopo il redraw risultati (altrimenti la tastiera si chiude); tutte le
  barre di ricerca usano lo stesso `[data-ricerca]`, mai una navigazione mentre si scrive.
- **Carrello web** (richieste esplicite del 04/10/2026, non rimetterli): niente frasi di spiegazione
  (pezzi nel carrello, minimo raggiunto, "paghi ora / pagamento di
  prova"), niente codice/categoria sotto l'articolo, **niente scritta "N articoli · M pezzi"** (in cima c'è
  solo "+ Aggiungi pezzi"), niente riga "Imponibile" e niente "2 × € … → €…": la scheda articolo ha prezzo
  `cad. · IVA esclusa`, cestino, stepper e totale riga. Ordine pagina: articoli → "Consegna in cantiere"
  (campo `destinazione` che si apre con "Cambia"; Invio nel campo vale "Fatto", non paga) → nota facoltativa
  (`<details>`, campo `note`) → riepilogo (dal 17/10/2026 la card "Cosa paghi e a chi": vedi "Pagamento") → (il "Svuota" non è più in fondo: dal 22/10/2026 è la pillola col cestino in alto a destra, sulla stessa riga di "+ Aggiungi pezzi", `.btn-svuota`, con conferma; la scritta "N articoli · M pezzi" resta tolta). L'importo
  "Paghi ora" e **"Paga e invia richiesta"** stanno nella barra fissa `.barra-paga` sopra la navbar (il pulsante
  invia `#form-invia` con l'attributo `form=`); `--altezza-barra-paga` in `style.css` è lo spazio da
  lasciare in fondo alla pagina: se la barra cambia altezza, aggiornarlo. Dal 05/11/2026 l'app mobile
  segue queste modifiche (vedi «Allineamento dell'app al sito» in docs/app-nativa.md).
- **Righe compatte ovunque (richiesta esplicita del 16/10/2026)**: ricerca (`/cerca` e ricerca live della home), "Elementi con foto" (`/con-foto`), marchio (elenco di una famiglia) e
  categoria usano **tutte** `partials/cliente/prodotto_riga.ejs` (foto 56×56 a sinistra, stepper `− N +` che salva a ogni tocco, niente "Aggiungi", barra `.barra-vai` in basso);
  `.app-categoria` dà lo spazio in fondo. Ogni pagina ha `#risultati[data-righe-compatte]` con `data-carrello`, `data-pezzi`, `data-icona-vuota` (la home li ha sull'elenco
  delle categorie: la ricerca live ci disegna le righe con `rigaCompattaHtml`, e `/home` passa `carrello`). **La card classica `partials/prodotto.ejs` non è più usata da nessuna pagina (il file è stato eliminato il 24/10/2026)**, e con lei
  il blocco "scelte" qui sotto (`[data-passo]`, "Aggiungi (N)", sessionStorage) è codice rimasto in `app.js` ma senza pagine che lo usino: non reintrodurre card diverse, e se
  si pulisce `app.js` si può togliere. Prova: test "ricerca, "Elementi con foto" e home: righe compatte..." in `test/sito/catalogo_e_carrello.test.js`.
- **Banconista nella ricerca (17/12/2026, disegno approvato in [design-ricerca/](design-ricerca/README.md))**: nella home e in `/cerca` sopra i pezzi c'è una domanda alla volta in una scheda bianca (risposte a tutta larghezza alte 52px con il numero dei prodotti a destra e la fila di foto da 64px sotto; «Altre…» e «Non so / tutti» grigi in fondo); le risposte date sono **una riga di testo** «‹ Acqua · A pressare  Ricomincia», **niente chip** e niente riquadro «Affina»; ✕ nel campo per svuotarlo. Le righe sono le righe compatte (stepper, niente «Aggiungi»), con foto 72px e nome su 2 righe solo lì; foto e nome aprono la **scheda del prodotto** in un foglio dal basso (foto ≤ 280px, variante nella tendina, dati tecnici a due colonne, stepper + «Aggiungi» alto 52px). Dettagli in [catalogo-e-ricerca.md](catalogo-e-ricerca.md) «Ricerca del database».
- **Quantità scelte e non ancora aggiunte** (card classica: ricerca, marchio, con-foto e ricerca live della home; richiesta esplicita del
  15/10/2026): il + scrive solo nel campo, "Aggiungi (N)" manda al carrello. Prima, cambiando pagina, i campi tornavano a 0. Ora stanno in
  `scelte` (`{ id: quantità }`, in `app.js`) e in **sessionStorage** (`minuteria.scelte.<id utente>`, dal `<meta name="utente">` di
  `partials/comune/app_head.ejs`; scadono dopo 12 h), e si rimettono nei campi a ogni pagina, ricerca live (`disegnaRisultati`, ripristino
  dell'elenco), scroll infinito e ritorno da "indietro" (`applicaScelte`). Il conto "N selezionati" e "Aggiungi (N)" si fanno su `scelte`, non
  sui campi in vista, e "Aggiungi" manda **tutte** le scelte (anche di card non in pagina; un articolo non più attivo lo salta il server).
  Cambiare misura su una card scarta la scelta della misura di prima (com'era). La pagina categoria (righe compatte, salvataggio a ogni
  tocco) non usa niente di tutto questo.
- **Elenco prodotti della categoria** (richieste esplicite del 04/10/2026, non rimetterli; solo
  `views/cliente/categoria.ejs`, le altre pagine — home, cerca, marchio, con-foto — hanno ancora la card classica
  `partials/prodotto.ejs` e lo stepper `[data-passo]` + "Aggiungi"): righe compatte `partials/cliente/prodotto_riga.ejs`
  (foto 56×56 o segnaposto con la scatola, nome, prezzo `+ IVA`), **niente** riga "Caldaie — 314 articoli",
  famiglia ripetuta, badge "Disponibile" (si mostra solo uno stato diverso) né "Nel carrello: N pz". Lo stepper
  `− N +` mostra la quantità **già nel carrello** e salva a ogni tocco su `/api/carrello/imposta` (nessun
  "Aggiungi"): stato, coda a una richiesta alla volta e ripristino in caso di errore in `assets/js`, blocco
  "Righe compatte della categoria". Un secondo costruttore JS (`rigaCompattaHtml`) disegna le stesse righe per
  ricerca live e scroll infinito, scelto da `#risultati[data-righe-compatte]`: i due markup devono restare
  uguali. In basso `.barra-vai` ("N pezzi" + "Vai al carrello →"), visibile solo con pezzi > 0;
  `--altezza-barra-vai` è lo spazio da lasciare in fondo alla pagina. Del vecchio blocco info restano solo le
  misure (blocco "Misura", sotto) e il RAEE: EAN, refrigerante e F-GAS non si vedono più nell'elenco.
- **Scelta della misura/variante** (richiesta esplicita del 06/10/2026; classi `misura-*`; vale per la riga
  compatta e per la card classica): blocco `partials/cliente/misura.ejs`, disegnato anche da `misuraHtml` in `app.js`
  (i due devono restare uguali: la ricerca live e lo scroll infinito ridisegnano da lì). **Niente più `<select>`**
  né `.chip-variante`. Occhiello "Misura · H × L × P" (12px, maiuscolo); con 2 varianti chip affiancati
  (`role="radio"`, selezionato = bordo blu + `--blu-chiaro`, **non** blu pieno); da 3 in su pulsante con ▾ che apre
  il **pannello dal basso** ("Scegli la misura", una riga per variante con pallino e prezzo, "Conferma"). Il
  pannello è uno solo, creato da `app.js` al primo tocco (nessun markup in pagina) e riempito dai `data-varianti`
  della riga: toccare una riga **applica subito** la misura (prezzo, stepper e carrello come con i chip), Conferma, velo
  ed Esc chiudono soltanto e il fuoco torna sul pulsante. Etichette e occhiello li scrive il server, **non** il
  browser: `catalogo.etichettaVariante` ("H108xl60xp44cm" → "108 × 60 × 44 cm") e `infoVarianti` (`p.varianti_info`,
  passato da `prodotto_json.js`). Solo se **tutte** le varianti di un prodotto sono dimensioni con le lettere nello
  stesso ordine (può essere anche "L × H × P") si riscrivono; altrimenti restano com'erano e l'occhiello è
  "Variante" (e il pannello "Scegli la variante"): sono la grande maggioranza (Ø, Dn, gradi...). Riga con varianti:
  `.riga-prod[data-varianti]` è una griglia (foto | nome, misura, prezzo + stepper in fondo sulla stessa riga) con
  `.riga-info { display: contents }`: l'HTML è lo stesso delle righe senza varianti, cambia solo il CSS.
  `data-varianti` ha le stesse chiavi nel partial e nell'API (`sconto_base_pct`, non più `sconto`). Prova:
  `test/catalogo/varianti.test.js` per le etichette; per il resto serve un browser (nel pannello nascosto clic e animazioni non
  girano: `tabs_select` e uno screenshot prima).
- **Sottocategorie di una categoria** (`views/cliente/categoria.ejs`, ramo senza elenco prodotti, richiesta esplicita
  del 05/10/2026): griglia a 2 colonne di schede `.sotto-scheda` (foto 4:3 sopra, nome Sora 600 su max 2 righe
  sotto), **senza** numero di articoli, icona cartella né freccia; ricerca `.ricerca-fissa-sotto` sticky sotto
  l'appbar (funziona perché è figlia diretta di `.app`: non annidarla in un contenitore basso). **Foto**: nessuna
  colonna nel DB, vale `public/img/sottocategorie/<slug>.webp` (4:3, ~600×450); "varie" esiste in ogni categoria,
  quindi lì è `<macro>-varie.webp`. `sottocategorieDi` (`src/logica/catalogo/catalogo.js`) mette `foto` solo se il file esiste
  (riletto ogni 60 s con la cache): un `<img>` verso un file mancante non è gratis, `/img` cade nella sessione e
  nelle query delle viste prima del 404. Senza foto, o se non si carica (`onerror`), resta il riquadro grigio con
  l'icona della categoria madre.
- **La mia anagrafica** (`views/cliente/profilo.ejs`, richiesta esplicita del 05/10/2026; classi `an-*`): sola lettura,
  schede in quest'ordine: nome (cerchio con le iniziali) → **un solo** distributore → dati di fatturazione →
  contatti → nota. Il distributore è il **primo approvato** (le ditte arrivano da `legamiDelCliente` già in
  ordine di nome); se nessuno ha approvato, il primo della lista e senza codice. La regola sta in
  `anagrafiche.distributoreDiRiferimento`, usata anche dal menu del profilo: l'invio delle richieste
  (`distributoriCandidati`) non cambia. **Niente etichette di stato** ("Approvato"...) né riga
  "Consegna abituale" (l'indirizzo di consegna sta nel carrello). Un dato vuoto nasconde la sua voce, e una
  scheda senza voci sparisce. Il referente si chiama "referente" (è il campo della registrazione: non è detto
  che sia il titolare). Fondo pagina 96px da `.app-anagrafica`, non dai ~150px di `.app`.
- **Scheda «Account» al posto del menu del profilo (11/12/2026, richiesta esplicita)**: il cerchio con le iniziali in alto a destra e il suo pannello
  **non ci sono più** per il cliente (lontani dal pollice, poco visibili); la barra in basso ha quattro schede, **Catalogo · Carrello · Stato ordini · Account**,
  e `/account` (`views/cliente/account.ejs`, route in `src/routes/cliente/profilo.js`) raccoglie: saluto «Ciao, <nome del referente>!» con ditta e
  «cliente di …» e le iniziali da 56px; «Il tuo account» (La mia anagrafica, Storico ordini, Password → `/profilo#accesso`); «Impostazioni» (Avvisi sul
  telefono → `/profilo#telefono`); «Informazioni» (Orari del banco, Privacy); Esci; Elimina account (in rosso, a parte). Righe da 52px, classi `ac-*`
  (riusano `.pp-icona`/`.pp-freccia`). **Resta valido: niente «Notifiche»** per il cliente. Il testo qui sotto descrive il menu com'era: lo script
  «Menu del profilo» di `app.js` resta (non trova il pulsante e non fa niente). **L'app nativa ha ancora il menu** (`mobile/src/componenti/PulsanteAccount.tsx`):
  va allineata quando si lavora sull'app.
  **Confronto con un'app di consegne di riferimento (11/12/2026, schermate dell'utente)**: aggiunto la scheda Account e «Vedi tutto» (allo Storico) accanto a
  «Il tuo ultimo ordine» in home. C'erano già: «Riordina» su ogni ordine dello Storico e nella pagina dell'ordine consegnato, le ricevute PDF, l'elimina
  account. **Da decidere** (non aggiunti): «Serve aiuto?» (manca un contatto del servizio), indirizzi di consegna salvati e «Consegna a: …» in cima alla home
  (serve una tabella nuova), «Diventa corriere» dall'account (`/registrati-corriere` rimanda alla home chi è già collegato), una scheda «Ordini» che metta
  insieme quelli in corso e lo storico. **Volutamente fuori**: premi, offerte, sconti, lingua/paese (non sono del servizio).
- **(Storico) Pulsante e menu del profilo** (`views/partials/comune/appbar.ejs`, richiesta esplicita del 05/10/2026; classi
  `profilo-*`, `pp-*`, `avatar-*`): solo per il **cliente**; l'agente ha ancora campanella e tendina
  `.menu-account`, il banco la sua intestazione (`partials/banco/banco_testa.ejs`, vedi "Home del banco"). Pulsante da 44px col cerchio da 36px con le iniziali (partial unico `partials/comune/iniziali.ejs`,
  usato anche in cima al menu, 48px, e in anagrafica, 56px). Velo e pannello stanno **fuori dall'`<header>`**: l'appbar
  ha z-index 20 e dentro non si potrebbe stare sopra la navbar (25), che il velo deve coprire (velo 30, pannello
  31). Voci: La mia anagrafica, Storico ordini (`/storico`), Esci. **Niente "Notifiche"** (tolta su richiesta
  esplicita del 05/10/2026, non rimetterla): `/notifiche` esiste ancora ma il cliente non ha più un link per
  arrivarci (aprirla segna tutte lette, anche quelle del badge di "Stato ordini"); banco e agente hanno ancora
  la campanella (il banco nella sua barra, l'agente nell'appbar). Il sottotitolo "referente · cliente di DISTRIBUTORE" viene da `res.locals.profiloCliente`
  (`anagrafiche.intestazioneCliente`, in cache 60 s per cliente: un'approvazione appena fatta compare entro un
  minuto). Script in `app.js` ("Menu del profilo"): Esc e tocco sul velo chiudono e riportano il focus sul
  pulsante, frecce/Home/End scorrono le voci, Tab fuori dal pannello lo chiude. L'app ha lo stesso menu (`mobile/src/componenti/PulsanteAccount.tsx`, vedi «Menu del profilo» in docs/app-nativa.md): se le voci cambiano sul sito, vanno cambiate anche lì.
- **Accedi, Registrati, Benvenuto** (`views/auth/login.ejs`, `auth/registrati.ejs`, `cliente/benvenuto.ejs`, richiesta esplicita del
  05/10/2026; classi `acc-*`, `reg-*`, `ben-*`; campi dal partial `partials/comune/acc_campo.ejs`, che disegna anche
  l'occhio della password). Non rimettere: la nota "i distributori che indichi dovranno confermare…", gli asterischi
  `*` (i facoltativi hanno l'hint "Facoltativo"), la sezione "I tuoi distributori di riferimento", la nota "Per ora
  tutte le consegne vanno in…" né un link di recupero password **dentro la registrazione** (il "Password dimenticata?" sta solo sul login, vedi "Account dell'installatore"). **Un solo `<form>`** con tre
  `fieldset` `[data-reg-passo]`: senza JS si vedono tutti, con JS ("Registrazione a passi" in `app.js`) uno alla
  volta; lo script mette `form.noValidate` perché un campo non valido in un fieldset nascosto bloccherebbe l'invio
  senza messaggio, e controlla i passi da sé (`checkValidity`/`reportValidity`), tutti prima dell'invio. La
  validazione vera è sul server: `anagrafiche.validaIscrizione(dati)` ritorna `[{ testo, campi }]` e
  `primoPassoConErrori` dice il passo da riaprire (`data-passo-iniziale`); i campi sbagliati hanno `aria-invalid`.
  I nomi dei campi per passo stanno in `CAMPI_PER_PASSO` (`anagrafiche.js`): un campo nuovo va aggiunto lì e in
  vista. **Il distributore non si sceglie più**: `POST /registrati` ignora `req.body.distributori` e collega il
  cliente a `anagrafiche.distributoriPredefiniti()` (env `DISTRIBUTORE_PREDEFINITO`, id o nome della ditta, default
  `BOREA SRL`, tutte le filiali; se non esiste scrive un errore nel log e iscrive senza legami). Poi redirect a
  `/benvenuto` (senza stato: riaprirla mostra la stessa cosa; la riga "confermerà a breve" c'è finché il legame non
  è `approvato`). **Dal 14/10/2026 l'approvazione è automatica** (richiesta esplicita, "per adesso"):
  `anagrafiche.iscriviCliente` crea i legami già `approvato` (con `deciso_il`) su tutte le filiali, mette
  `users.stato_anagrafica = 'attivo'` e **non manda nessuna notifica** (né "Nuova anagrafica da approvare" al banco né
  "Iscrizione inviata" al cliente); quindi in `/benvenuto` la riga "confermerà a breve" non compare mai. Con
  `APPROVAZIONE_AUTOMATICA=0` nel `.env` (letta a ogni iscrizione) tutto torna com'era (legame `in_attesa`, notifiche);
  senza nessun banco collegato resta `in_attesa` comunque. I clienti già `in_attesa` prima del cambio non si toccano:
  li approva il banco, o uno script una tantum. **L'approvazione non blocca niente**: un cliente `in_attesa` ordina
  comunque, e la richiesta va a tutti i banchi attivi (vedi README); il banner di `/profilo` ("non inviare richieste")
  è quindi inesatto.
  `/profilo?benvenuto=1` non esiste più.
- **Storico ordini = materiale e quanto si deve a BOREA** (`views/cliente/storico.ejs`, `partials/cliente/storico_riquadro.ejs`, `partials/cliente/storico_ordine.ejs`; richiesta
  esplicita del 16/10/2026, sostituisce lo storico a schede del 05/10; classi `sm-*`, `st-stato`, `st-riordina`). **Dati e calcolo in `src/logica/ordini/materiale.js`**
  (`materialeOrdini`), lo stesso calcolo su cui sta la scheda "Materiale ordinato" della pagina del cliente lato banco (`materialeCliente`, vedi "Clienti del banco"):
  banco e installatore non possono vedere cifre diverse (test "banco e installatore vedono le STESSE cifre": confronta i numeri, il markup e il CSV del banco sono suoi). Regole: prezzo cad. IVA inclusa
  = `(prezzo_netto_unitario + raee_unitario) × (1 + iva)`, totale riga = `(subtotale + raee_riga) × (1 + iva)`, totale ordine = somma delle righe; **mai**
  `prezzo_unitario_cliente`/`subtotale_cliente` nei totali del materiale (sono il prezzo col servizio, che si paga in app); tutto dai valori **salvati**
  nell'ordine, IVA compresa (`iva / imponibile` dell'ordine, ripiego la config). **"Servizio pagato in app"** per ordine = l'importo realmente addebitato
  (`requests.pagamento_importo`, con Stripe già aggiornato all'incassato) **se coerente** col calcolo `(Σ(subtotale_cliente − subtotale) + costo_consegna) × (1 + iva)`
  (tolleranza 1 centesimo); altrimenti il calcolo (gli ordini di prima, pagati interi in app, e quelli senza importo salvato). È servizio **+ consegna** e non
  entra mai nel totale del materiale. Filtri: `?mese=AAAA-MM|tutto` (default il mese corrente se ha attività, altrimenti il più recente; valori sbagliati tornano lì),
  `?vista=ordine|articolo`; mesi in **ora italiana** (`format.meseRoma`). Compaiono **tutti** gli ordini (anche in preparazione: **solo due etichette**, richiesta esplicita del
  18/10/2026, non rimettere "In consegna": Consegnato = `consegnato_il`, In preparazione = tutto il resto, anche `evaso`, perché dopo il "preso" del corriere su WhatsApp nel DB non c'è
  nessun evento di ritiro o partenza; il banco dal suo lato dice "In consegna", vedi "Stati dell'ordine per il banco"), niente più "In corso" (le richieste in attesa stanno in Stato ordini), le richieste chiuse senza ordine
  (nessuna risposta, annullate) **nello stesso elenco degli ordini, dal più recente per data di creazione, SENZA una sezione "Senza ordine" e con la STESSA scheda dell'ordine** (richieste esplicite del
  19/10/2026: `materialeOrdini` ritorna `elenco` = ordini e richieste fusi, a parità di istante prima l'ordine; `gruppi`/`senzaOrdine` restano per riquadri, vista per articolo e test; scheda in
  `partials/cliente/storico_richiesta.ejs`: "Richiesta #N" + data compatta, "Nessun costo" al posto dell'importo, stato + primo articolo + "+altri"; le righe vengono da `request_items` con UNA lettura per tutte, insieme
  alle altre, e hanno solo quantità e nome perché le richieste non salvano prezzi). Un riquadro blu per **ditta** (oggi una, BOREA; mai la filiale; con più ditte i chip del mese stanno
  nel primo). Per ordine: `<details>` **tutti chiusi all'arrivo** (richiesta esplicita del 18/10/2026: non riaprire il primo); "Riordina" (solo consegnati) è un form `POST /storico/:id/riordina` fuori dal `<summary>`,
  "Dettagli ›" va a `/ordini/:id`. Per articolo: righe sommate per (codice, nome, prezzo cad.), dal totale più alto. **CSV** `GET /storico/materiale.csv?mese=`: `;`, BOM UTF-8, una riga per articolo, servizio sulla prima riga di ogni
  ordine, totali in fondo, celle che cominciano per `= + - @` con un apice (nomi come "- Materiale di montaggio" esistono nel catalogo). Il banco ha un suo CSV, senza servizio
  (vedi "Clienti del banco"). Prove: `test/ordini/materiale.test.js` e i test "storico: ..." di `test/sito/*.test.js`. Il fondo pagina è 96px (`.app-storico`).
- **Verifica disponibilità** (`views/cliente/richiesta_attesa.ejs`, richiesta esplicita del 04/10/2026, non rimettere
  paragrafi di spiegazione, "Hai pagato…", pulsante notifiche): timer con anello da 148px che si **svuota**,
  tre passaggi (`<ol>`), una scheda per banco, scheda "Materiale richiesto" (`partials/cliente/richiesta_materiale.ejs`: righe a prezzo del banco con "Cod. … · € cad.", "Merce · IVA
  esclusa · prezzi del banco"), scheda **"Pagamenti"** (`partials/cliente/pagamenti.ejs`, stato `attesa` = 'bloccato': consegna AZZURRA col lucchetto "Bloccati sulla carta · addebitati solo se BOREA conferma" (la carta è solo autorizzata), materiale
  IN SOSPESO, bordo tratteggiato e importo grigio, "Lo paghi a BOREA solo se conferma"; vedi "Importi della richiesta" nel Pagamento e "Pagamenti lato installatore" sotto), "Annulla" come link **solo finché nessun banco ha accettato** (sparisce da sé, anche dal polling). Anello e
  numero sono `[data-arco]`/`[data-countdown]` come l'icona della navbar: li muove **lo stesso timer** di
  `partials/cliente/nav_ordini.ejs` (stessa durata `scade_il − creato_il`, stessa formula), per questo il numero non ha più
  `id="countdown"` e il vecchio `mostraTempo` di `app.js` non scrive più niente. Il polling di `app.js` riscrive
  testo e classe di `[data-distributore]` (`stato-badge stato-<esito>`): il puntino davanti all'etichetta è un
  `::before` di `#stato-distributori .stato-badge`, così resta; "In attesa" lì si chiama "Sta verificando" (anche
  nel polling). **Niente più "Elimina definitivamente"** (richiesta esplicita del 17/10/2026, non rimetterlo): in attesa si può solo annullare; la rotta di
  eliminazione c'è ancora e si usa dalla pagina della richiesta chiusa. Non rimettere nemmeno la riga "Pagato" né "Richiesta del … · prezzi IVA esclusa".
- **Richiesta scaduta** (`views/cliente/richiesta_chiusa.ejs`, richiesta esplicita del 05/10/2026; classi `att-*`,
  modificatore `.att-rosso`): il layout nuovo vale solo per `nessuna_offerta`; la richiesta **annullata** dall'installatore ha ancora il markup
  vecchio, ma con le stesse schede "Materiale richiesto" e "Pagamenti" (stato `chiusa`, `motivoChiusura: 'annullata'`, senza nota di rinvio). Niente animazioni. Anello vuoto, "00:00" grigio, pallino "!" a 45° sul bordo, titolo
  "Nessun banco ha confermato" (**"Nessun corriere ha confermato"** se un banco aveva accettato e nessun corriere ha preso la consegna in
  tempo, richiesta esplicita del 15/10/2026: `raggruppaRisposteDitta` porta `bancoConfermato` e la vista lo legge con `esito === 'scaduto'`;
  in quel caso il banco ha il chip verde "Disponibile", e la notifica di chiusura dice lo stesso, scelta da `esito.corrieriScaduti` in
  `chiudiFinestraRisposte`), pillola verde "Nessun addebito sulla carta" (dal 18/10/2026, al posto di "€ X rimborsati" / "Rimborso in corso": la carta era solo bloccata, non c'è nessun rimborso; senza pagamento niente pillola), un banco per ditta con il suo stato reale. Sotto il titolo
  "Il tempo per rispondere è scaduto." (non più "di N minuti": non dipende dalla finestra). Dopo il materiale la scheda **"Pagamenti"** (stato `chiusa`, dal 18/10/2026 UNA sola riga grigia "Nessun addebito · € 0,00" con la carta di credito, niente furgone né verde né
  materiale né dettaglio né ricevuta: "Il blocco di € X sulla carta è stato annullato. Nessuna consegna, niente da pagare a BOREA." o, se annullata da lui, "Hai annullato la richiesta: il blocco
  di € X è stato tolto dalla carta."); al posto del dettaglio la nota "Se rinvii la richiesta blocchiamo di nuovo € X sulla carta, addebitati solo se BOREA conferma. Il materiale (€ Y) lo paghi a BOREA."
  con X e Y ricalcolati OGGI (`dettaglioRichiesta` → `rinvio`). Niente più "Richiesta del …" in fondo al materiale.
  Il pulsante è "Rinvia richiesta" (una sola "i", niente "paghi di nuovo €"): l'azione e il pagamento sono
  quelli di prima. La data è `fmt.dataOraRoma(creato_il, ', ')`, in ora italiana. "Eliminare" è un link con la
  stessa conferma.
- **Ordine in consegna** (`views/cliente/ordine_dettaglio.ejs`, richiesta esplicita del 04/10/2026; stesse classi
  `att-*` della verifica disponibilità, modificatore `.att-verde`): vale per il cliente con ordine **non
  consegnato** e non "ritiro"; consegnato, ritiro, banco e agente hanno ancora il markup vecchio. L'anello
  parte pieno alla nascita dell'ordine e si svuota fino all'arrivo (`corriere_arrivo_il`, o `creato_il` +
  `consegna_ore`); la barra "In consegna" si riempie all'inverso. Li muove il blocco "Consegna in arrivo" di
  `app.js` (vedi "Conti alla rovescia della consegna" sotto), **ogni secondo e in modo lineare** (prima ogni 30 s,
  a scatti). **Non
  rinominarlo `[data-consegna]`**: è la scheda "Consegna in cantiere" del carrello e il suo blocco in `app.js`
  va in errore, fermando tutto lo script, se non trova i suoi pulsanti. `creato_il`, `pagato_il` e le altre
  colonne `TIMESTAMP` sono ora UTC senza fuso e pg le legge come ora locale (2 h di scarto a Roma, nessuna su
  una VPS in UTC): per confrontarle con `Date.now()` o `corriere_arrivo_il` si usa `fmt.istanteUtc`, per
  mostrarle in ora italiana `fmt.dataOraRoma` (`fmt.dataOra` stampa l'ora UTC così com'è). Titolo = tempo
  stimato reale ("Arriva entro 6 ore", o "Arriva entro le HH:MM" col corriere) **finché mancano più di 3 minuti**:
  da lì, o a orario passato, solo **"In arrivo"** (richiesta esplicita del 16/10/2026; vedi sotto); "Te lo porta" =
  `corriere_nome`, se vuoto il nome del banco.
- **Orario sotto ogni fase e pillola "Arrivato in … dall'invio" (23/10/2026, richiesta esplicita)** nella scheda `.att-consegnato`: sotto Inviata · Confermata · Consegnata una riga `.att-ora` (13px bold #1C1917, cifre tabellari): "19:23", oppure "14 ott · 19:23" se il passo cade in un giorno
  italiano diverso dalla consegna (`format.oraFaseRoma(naive, consegnato_il)`); sotto la data la pillola verde `.att-arrivato` ("Arrivato in 47 min dall'invio", `format.durataArrivo`: oltre l'ora "1 h 12 min", che `durataMinuti` da sola non scrive). **Un orario mancante non si scrive** (né "—") e senza orario d'invio non c'è la pillola
  (il sottotitolo allora tiene il suo margine). Dati da `flusso.fasiOrdine(ordine, richiesta)`, in `dettaglioOrdine` → `fasi { inviata, confermata, consegnata, durataMin }` (la query della richiesta, già fatta per il pagamento, ora legge anche `creato_il`: nessuna query in più). Inviata = `requests.creato_il`, **ma con "Rinvia richiesta" vale `pagato_il`**
  se è più recente: il rinvio riapre la STESSA riga senza toccare `creato_il` e riscrive `pagato_il` (alla nascita sono lo stesso `NOW()`), quindi l'ultimo invio, quello che ha fatto nascere l'ordine, è il più recente dei due (la specifica diceva solo `creato_il`, che con un rinvio sarebbe il primo invio). Confermata = `orders.creato_il`,
  Consegnata = `consegnato_il`. Durata = minuti dall'ultimo invio alla consegna (arrotondati, almeno 1; null se non si sa o se i dati non tornano). **API** `GET /api/v1/ordini/:id`: `fasi` (ISO), `durataMin`, e in più `fasi_testo` (gli stessi orari già scritti in ora italiana, per non far fare conti sui fusi all'app) e `durata_testo` (testo della pillola);
  l'app Expo (`VistaOrdine.tsx`, ordine consegnato) mostra pillola e tre passi con gli orari (solo `tsc` provato). Prove: `test/comune/format.test.js`, `test/ordini/stato_ordini.test.js` (`fasiOrdine`), tre test "ordine consegnato…" in `test/sito/home_e_ordine_cliente.test.js`, `test/sito/stato_ordini_e_richieste.test.js`; provato anche su un Postgres locale usa-e-getta (320 e 360 px, nessuno scroll orizzontale, tre colonne da 81px uguali).
- **Ordine consegnato** (`views/cliente/ordine_dettaglio.ejs`, ramo `consegnato` = cliente + `consegnato_il`, richiesta esplicita
  del 14/10/2026; stesse classi `att-*`, in verde, **senza animazioni**; chiude `.app-consegnato` con 96px in fondo): scheda
  di stato (cerchio 120px con spunta in cerchio pieno 76px, "Consegnato", `fmt.dataEstesaRoma(consegnato_il)` = "Mercoledì 14
  ottobre alle 20:10", tre passaggi tutti `att-fatto`), pulsante blu "Riordina gli stessi pezzi" (stesso `POST /storico/:id/riordina`
  dello storico), **una sola scheda** banco + materiale ("Materiale consegnato", "Ordine #N", righe a prezzo del banco) e la scheda "Pagamenti"
  (consegna pagata in app / materiale da pagare a BOREA, mai un totale unico; dal 17/10/2026, vedi "Importi dell'ordine" nel Pagamento); pulsante
  "Ho ricevuto il materiale". Non rimettere "Dettagli consegna e documenti" né la nota sul prezzo definitivo (tolti su richiesta esplicita). Non rimettere: il riquadro verde con l'etichetta "Consegnato" e il nome del banco, il titolo
  "Prodotti", "Costo di consegna" (ora "Consegna in cantiere") né il link "Annulla ordine". Banco, agente e il ritiro **non**
  consegnato hanno ancora il markup vecchio. **Annullamento**: dal 18/10/2026 il cliente **non annulla mai un ordine** (`flusso.ordineAnnullabileDalCliente` è sempre `false`: nessun pulsante né sul sito né
  nell'API, e `/ordini/:id/elimina` rifiuta). Il rifiuto è `OrdineInLavorazione` (con `messaggioCliente` = "Il banco ha già confermato: l'ordine non si può più annullare. Per problemi contatta
  l'assistenza."), nessuna scrittura. Vedi "Pagamenti lato installatore".
- **Icona "Stato ordini"** (`views/partials/cliente/nav_ordini.ejs`; con più attività in corso segue la **prima inviata**, vedi
  "Più ordini insieme in Stato ordini"): fase calcolata da
  `flusso.statoIconaOrdini` (sola lettura, non segna le notifiche come lette) nel `Promise.all` del
  middleware di `server.js`, per ogni pagina del cliente. Un errore non rompe la pagina ma si scrive nel
  log come `[nav] ...` (ingoiarlo in silenzio lasciava l'icona sempre uguale: così si è scoperto che
  `format.toDate` non era esportata). `/nav/stato-ordini` rende solo il link (con `?scheda=1`, dalla home,
  anche la scheda di `partials/cliente/stato_home.ejs`), per il polling dello script inline (15 s in attesa, 60 s
  in consegna). **Un solo timer** per icona e scheda: muove ogni `[data-countdown]` e `[data-arco]`
  (con `data-circ`) della pagina. La barra "in consegna" della scheda della home **avanza col tempo** (dalla
  nascita dell'ordine all'arrivo previsto, `progresso` della voce) e arriverà davvero a "Consegnato" solo con
  l'evento di consegna, **ancora da collegare**; senza orario del corriere resta **ferma a metà**
  (`PROGRESSO_IN_VIAGGIO` in `flusso_cliente.js`).
  Nel frattempo c'è un pulsante **provvisorio** "Ordine consegnato" (`POST /ordini/:id/consegnato-prova` →
  `flusso.segnaConsegnatoProva`, scrive `consegnato_il` per qualunque stato dell'ordine, quindi la scheda
  sparisce): sta **solo nella pagina dell'ordine** (`cliente/ordine_dettaglio.ejs`, "Stato ordini"; con l'ordine
  `evaso` vale invece la rotta vera `/consegnato`), **non** nella scheda della home, dove "Consegnato" è
  un'etichetta non cliccabile (richiesta esplicita del 05/10/2026, non rimetterlo). **Dopo il clic si va SEMPRE in `/ordini`**
  ("Stato ordini": l'altro ordine in corso, se c'è, altrimenti la pagina "nessun ordine in corso"), anche con la rotta vera `/consegnato`;
  richiesta esplicita del 15/10/2026, che ho prima letto al contrario: **non** riportare sulla pagina "Consegnato" dell'ordine né in
  catalogo/home (il vecchio campo `ritorno`, che senza valore finiva in home, non c'è più). La pagina "Consegnato" si raggiunge dallo
  Storico. Da togliere insieme alla rotta quando c'è l'evento vero.
- **Immagini delle categorie (22/10/2026, richiesta esplicita)**: nella griglia della home le 11 categorie con immagine mostrano `public/img/categorie/<slug>.svg` (72×60, su bianco, raggio 12, `object-fit: contain`, `alt` vuoto, `width/height` fissi; 96×80 da 720px) al posto dell'icona su azzurro; "Riscaldamento e Caldaie" ed "Elementi con foto" restano con la loro icona (`.cat-ico`, ora su BIANCO come tutte le tessere: niente più `--blu-chiaro`). `catalogo.immagineCategoria(slug)` dà l'url solo se il file esiste (stessa logica di `fotoSottocategoria`) e il controllo sta dentro `macroCategorie`/`macroCategoria` (cache 60 s): `m.immagine` url o null; un file tolto torna all'icona entro un minuto, senza errori.
  Pagina categoria: il segnaposto delle sottocategorie senza foto usa l'immagine (su bianco, ~55% del riquadro, `.sotto-segnaposto-img`), la foto vera vince. **I 5 svg arrivati (bagno, condizionamento, elettrico, ricambi, trattamento) erano XML rotto** (`stop-opacity=0.9` senza virgolette: il browser li mostrava come immagine rotta): riparati nella copia in `public/img/categorie/` (non negli originali di `docs/mockup/immagini-categorie/`), un test controlla che siano ben formati. API: `GET /catalogo` e `GET /categorie/:slug` danno `immagine` (url assoluto da `APP_URL`, o null); l'app Expo la mostra con `SvgUri` (`react-native-svg`) in un riquadro bianco 96×80, con l'icona di ripiego se manca o non si carica (solo `tsc` provato). **Ordine delle categorie**: "Riscaldamento e Caldaie" è SEMPRE l'ultima categoria (`catalogo.categorieHome`, costante `CATEGORIA_IN_FONDO`, valida per sito e app); "Elementi con foto" resta l'ultima tessera. **Foto delle sottocategorie di "Raccorderia e Valvole"** (7 webp 1200×900 in `public/img/sottocategorie/`, nome = slug, la "varie" = `raccorderia-e-valvole-varie.webp`): le prende `fotoSottocategoria` da sola; `GET /categorie/:slug` dell'API dà `foto` (url assoluto o null) e il tipo `Sottocategoria` dell'app lo ha (la lista dell'app non le mostra ancora). `/img` ha `maxAge` 7 giorni: se una foto viene SOSTITUITA con lo stesso nome serve una versione nell'url. **Niente tema scuro**: non esiste dal 02/10/2026, le regole per lo scuro del testo ricevuto non si applicano. A 360px "Tubazioni e Sistemi di Distribuzione" va su tre righe (nessun taglio, `line-clamp` 3). Prove: `test/catalogo/categorie_immagini.test.js`.
- **Home installatore** (`views/cliente/home.ejs`): ricerca fissa (`.ricerca-fissa`, `top` = `--altezza-appbar`,
  52px), un'unica griglia compatta di categorie senza conteggi, pulsante "foto/codice a barre" **volutamente
  disabilitato** (funzione non ancora esistente). I nomi delle categorie sono quelli del DB, più lunghi di
  quelli del mockup. Le tessere (ingrandite il 05/10/2026, richiesta esplicita) sono **in colonna**: icona
  52px sopra, nome sotto a 15px, alte almeno 128px. Con il nome accanto all'icona, a questa grandezza
  restavano ~85px di testo e "Condizionamento" non ci stava. Il nome può andare su **tre righe**, così
  nessuno finisce in ellissi; `Condizionamento…` ha il corpo ridotto (14px; 13px sotto i 360px di schermo,
  12px sotto i 330px: la parola misura 139px a 15px e il testo ne ha 143 a 375px, 117 a 320px).
- **Home dell'installatore: il ragionamento (11/12/2026, richiesta esplicita)**. Si ragiona **sempre dal telefono** (una mano, in cantiere, di fretta) e sul core
  business: «mi manca un pezzo, lo ordino in pochi tocchi, arriva in cantiere». Catalogo e ricerca (barra «Cosa ti serve?», griglia delle categorie) si stanno
  rifacendo a parte e qui **non si toccano**. La home è la casa del servizio, non del catalogo. Dall'alto:
  1. **Striscia del servizio** (`partials/cliente/servizio_home.ejs`): prima di scegliere i pezzi l'installatore deve sapere se può ordinare adesso. Aperto:
     «Ordini aperti» e la promessa **«Il materiale sarà in cantiere entro 59 minuti»** (dall'11/12/2026, sera; prima «In massimo 1 ora la merce arriva in cantiere»; nel carattere Sora, `.servizio-promessa`) (testo dell'utente, costante `orari.PROMESSA_CONSEGNA`: una frase nuova che
     la ripete la prende da lì); nell'ultima mezz'ora (`orari.IN_CHIUSURA_MIN`) la riga sotto diventa «Ancora N min per ordinare · chiude alle HH:MM». Chiuso:
     gli stessi testi del carrello (`orari.testiChiuso`: «Ordini chiusi per oggi · BOREA riapre domani alle 07:30») e la striscia intera porta a `/orari`.
     È la zona `data-orari-sync="servizio"`: si aggiorna da sola come il carrello (blocco «Orari del banco in tempo reale» di `assets/js`). **Cambia la regola del
     22/10/2026** («l'avviso c'è SOLO nel carrello, mai nel catalogo»): ora lo stato del servizio sta anche in cima alla home; nelle pagine di catalogo resta fuori.
  2. **Schede di stato** di quello che è in corso (`partials/cliente/stato_home.ejs`): com'erano.
  3. Ricerca (fuori perimetro).
  4. **«Il tuo ultimo ordine»** con «Rimetti nel carrello» (`partials/cliente/ultimo_ordine.ejs`, lo stesso del carrello vuoto): compare **solo dopo il primo
     ordine consegnato**, mai dal primo accesso (`flusso.ultimoOrdineConsegnato` è null finché non ce n'è uno). Sta dentro `#risultati`: durante una ricerca
     sparisce con le categorie e torna quando si svuota il campo.
  5. Categorie (fuori perimetro).
  In cima c'è il **nome del servizio, «Flash Delivery»**, non più «Catalogo». La nota in fondo su IVA, pagamento e rimborso è stata **tolta**: dopo 15 tessere
  nessuno la leggeva, e le stesse cose le dicono il carrello («IVA esclusa», «Se nessun banco accetta, ti rimborsiamo») e il pagamento. Proposto e **non**
  scelto per ora: «Consegna a: [cantiere]» in cima alla home. Provato a 390 px sulla copia `prova_reale` (chiuso, con l'ultimo ordine; aperto e in chiusura
  disegnati con dati finti).
- **Pagine vuote dell'installatore** (richiesta esplicita del 14/10/2026; `views/cliente/ordini_cliente.ejs` = "Stato ordini" senza
  attività, il ramo `!righe.length` di `views/cliente/carrello.ejs`; blocco "Pagine vuote" in fondo a `style.css`, classi
  `vuoto-*`, `cf-*`, `riga-storico`, `uo-*`, `btn-vuoto-*`): figura da 112px (cerchio `--blu-chiaro`, icona 46px a tratto
  sottile, cerchio tratteggiato `.vuoto-fig-tratt`), titolo Sora 22/800 e sottotitolo, poi in colonna con gap 22px; fondo
  pagina 96px da `.app-vuoto` (non i ~150px di `.app`). Stato ordini: furgone, scheda "Come funziona" (tre passaggi, la
  durata è `pricing.getFinestraMinuti`, non un "10" scritto a mano), "Vai al catalogo", riga "Storico ordini" (la vecchia
  frase "è nel menu account" non c'è più). Carrello: la ricerca è la stessa della home (`.barra-home`, qui `.barra-vuoto`
  alta 52px, **senza** il pulsante foto; `GET /cerca`), "Sfoglia il catalogo" e, solo se c'è un ordine consegnato,
  "Il tuo ultimo ordine" (`flusso.ultimoOrdineConsegnato`: una sola query, e solo a carrello vuoto; al massimo 3 righe,
  data `format.dataCortaRoma` = "12 set"). "Rimetti nel carrello" è il form di "Riordina" dello storico
  (`POST /storico/:id/riordina`), quindi salta gli articoli non più disponibili e torna a `/carrello` con l'avviso. Le pagine
  col carrello pieno o con un'attività in corso non cambiano. `iconaInvio` (aeroplanino) è nuova in `src/comune/icone.js`.
- **Barra in basso** (`.navbar`, richiesta del 05/10/2026, vale anche per quella del banco): pillola tonda
  (raggio 31px, ombra) sollevata di `--nav-stacco` (10px) dal fondo, con 12px di margine ai lati. Il
  contenitore `.navbar` non intercetta i tocchi, solo `.interno`. `--nav-alt` (62px) è l'altezza della pillola,
  **da aggiornare se cambia**; `--barra-bassa` = `--nav-alt` + `--nav-stacco` è lo spazio che occupa: ogni barra
  fissa che sta sopra (`.barra-vai`, `.barra-paga`, `.barra-carrello`) e il riempimento in fondo alle pagine
  (`.app`, `.app-carrello`, `.app-categoria`) partono da lì: non scrivere più un `60px` a mano.
  **iOS (21/10/2026)**: su iPhone/web app installata la barra restava a metà schermo (screenshot dell'utente, catalogo dopo l'uso della ricerca): è il viewport del layout (a cui si agganciano i `fixed`) che non coincide con quello visibile dopo la tastiera o la barra di Safari. Fix in fondo a `app.js`
  ("iPhone / web app installata"): solo su iOS misura `visualViewport.offsetTop + height − documentElement.clientHeight` e, se lo scarto è ≥ 2px (senza pinch), lo scrive in `--vv-sposta` (px), che `.navbar`, `.barra-vai` e `.barra-paga` applicano come `translateY`. Provato solo il meccanismo (variabile → spostamento esatto) nel browser incorporato; **non su un iPhone vero**.
  **Corretto il 12/12/2026** (scorrendo in fretta la barra si muoveva e spariva): lo scarto ora si misura solo dopo la tastiera (e si azzera al primo tocco o scorrimento) sulla posizione vera di un elemento fisso in fondo, non più su `clientHeight` a ogni scroll. Da provare su un iPhone vero.
  **Provato e tolto il 12/12/2026**: far scorrere solo il contenuto (`body > .app`) invece del documento per tenere ferma la barra. Sul telefono bloccava la pagina e nascondeva «Vai al carrello» sotto la barra: non rimetterlo senza provarlo su un telefono vero.
  **[Superato il 12/12/2026: vedi «Barra in basso: Home, Catalogo e percorsi delle schede» in fondo a questo file]** **"Catalogo" torna dov'eri (21/10/2026, richiesta esplicita)**: l'ultima pagina di catalogo vista (`/categoria/*`, `/marchi/*`, `/con-foto`, `/cerca`, con la query) sta in `sessionStorage` `minuteria.catalogo.<id utente>`; dalle altre pagine (carrello, Stato ordini, Storico, profilo) il tasto "Catalogo" della barra e "+ Aggiungi pezzi" del carrello (`data-torna-catalogo`) puntano lì. Aprendo `/home` la memoria si azzera, e sulle pagine di catalogo il tasto va alla home (così se ne esce). Provato nel browser (categoria → carrello → Catalogo → categoria; da lì Catalogo → home → carrello → Catalogo → home).

## Account, Storico e Notifiche: le correzioni dell'11/12/2026 (richieste esplicite)

- **Account**: sotto il nome solo la ragione sociale (via «cliente di BOREA»); via la voce «Password» (il cambio password sta dentro «La mia anagrafica»); «Installa l'app» sta qui (`partials/comune/installa`, variante `account`).
- **Profilo**: tolte «Distributore di riferimento» e «Sul telefono».
- **Notifiche** (`GET /account/notifiche`, `views/cliente/account_notifiche.ejs`): «Avvisi sul telefono» (interruttore, stesso script di prima) e «Localizzazione» (stato del permesso della posizione, si chiede con un tocco). Permesso negato: passi per iPhone, Android o browser, perché una pagina non può riattivarlo. Paese, lingua e cookie del riferimento non ci sono (solo Italia, italiano, nessun cookie di tracciamento).
- **Home**: la prima volta compare il foglio «Attiva le notifiche» (`data-avvisi-popup`): «Consenti» chiede il permesso e, se concesso, gli avvisi restano accesi; «Non ora» lo rinvia di 7 giorni.
- **Storico**: «Tutto» è sempre il primo chip (fermo a sinistra); solo la vista «per ordine» (`?vista` ignorato); ogni ordine ha il **logo del distributore** (`src/comune/logo_ditta.js`: file `public/img/ditte/<nome commerciale in minuscolo>.png`, es. `borea.png`; senza file, icona del negozio).
- **Pagamenti**: «Lo paghi a BOREA seguendo le tue condizioni di pagamento». Il nome viene dal DB («BOREA», senza «SRL» via `nomeCommerciale`).
- **Totali (punti 5 e 9)**: non ancora modificati, in attesa di decisione: 68,15 (materiale, a BOREA) e 11,82 (consegna, in app) sono due pagamenti distinti.
- **Posizione sempre (11/12/2026, richiesta esplicita, sostituisce «la posizione si legge solo al clic» di [posizione-e-consegna.md](posizione-e-consegna.md))**: al primo accesso la home chiede il consenso con il foglio «Attiva la posizione» (`data-posizione-popup`, dopo quello delle notifiche; «Non ora» = 7 giorni). Nel carrello, con i campi vuoti e il permesso non negato, la posizione si legge da sola all'apertura (`cercaPosizione()`): via, CAP e città si compilano, civico e interno restano a mano.
- **Rimborso**: tolte «Se nessun banco accetta, ti rimborsiamo» (barra del carrello) e «, o ti rimborsiamo» (Stato ordini vuoto); la scheda della home in attesa dice «Il banco risponde entro N min.». L'app nativa (`mobile/`) ha ancora le frasi vecchie.
- **Invito «Hai un ordine in corso»**: non compare in «Stato ordini» (richiesta in attesa, ordine in consegna).
- **«I pezzi che ordini di più» (home, 11/12/2026, richiesta esplicita, al posto di «Il tuo ultimo ordine»)**: fila di schede che scorre di lato, dal pezzo più ordinato in giù, coi pezzi sommati su tutti gli ordini del cliente (`flusso.piuOrdinati`: solo articoli con più di 3 pezzi in tutto e ancora nel catalogo, massimo 5; schede basse: foto alta 56px, nome su 2 righe). Vista `partials/cliente/piu_ordinati.ejs`, stili `.po-*` in `07_stato_ordini_e_home.css`; «Aggiungi» mette 1 pezzo con `/api/carrello/aggiungi` senza lasciare la pagina (senza script, POST `/carrello`). «Il tuo ultimo ordine» resta solo nel carrello vuoto. Fuori dall'ordine la scheda «Carrello» della barra resta nascosta anche quando lo script aggiorna i pezzi (c'è l'invito).
- **11/12/2026, sera (richieste esplicite)**: la scheda della barra torna «Catalogo» (era «Materiale»); nella fila «I pezzi che ordini di più» ogni scheda mostra la foto del prodotto quando c'è (`products.foto_url`, `.po-foto`); nell'Account, sotto Impostazioni, «Localizzazione» è una voce a sé (`/account/localizzazione`, la scheda è stata tolta da Notifiche) e c'è «Lingua» (`/account/lingua`): per ora solo italiano, senza scelta salvata né traduzioni.
- **Barra in basso blu (11/12/2026, richiesta esplicita)**: in tutte le pagine dell'installatore la pillola della barra è blu vetrato (blu al 38% e sfocata, con icone e scritte nere; azzurro pieno dove il telefono non ha l'effetto; `navbar-blu` in `partials/cliente/nav.ejs`, stili in fondo a `07_stato_ordini_e_home.css`): icone e scritte bianche, scheda attiva su fondo più chiaro, i colori di «Stato ordini» nelle versioni chiare. Il banco ha la sua barra e non cambia. In Account › Localizzazione, sotto il riquadro della posizione bloccata, c'è «Ho sbloccato, riprova»: una pagina non può aprire le impostazioni del telefono, il tasto richiede la posizione e rilegge il permesso.

## Striscia «entro 59 minuti» e conferme dentro la pagina (11/12/2026, sera)

> **TOLTA il 19/12/2026 (richiesta esplicita: «elimina banner nei primi 5 m che dice merce in arrivo in 59m»)**: la promessa «Il materiale sarà in cantiere entro 59 minuti» non compare più, nemmeno nei primi 5 minuti dall'apertura dell'app. Via anche lo script con `minuteria.apertura.app` e la classe `promessa-scaduta`. Restano «Ordini chiusi…» e «Ancora N min per ordinare» (`partials/cliente/servizio_home.ejs`). La costante `orari.PROMESSA_CONSEGNA` e il testo `servizio.promessa` restano (usati altrove e nelle prove), ma la home non li scrive. Il paragrafo qui sotto descrive com'era.

- La striscia in cima alla home («Il materiale sarà in cantiere entro 59 minuti») **non c'è quando un ordine è partito** (richiesta in attesa o in consegna), anche col carrello pieno. Senza ordini in corso resta **solo nei primi 5 minuti dall'apertura dell'app**: l'istante sta in `sessionStorage` (`minuteria.apertura.app`, si azzera chiudendo l'app), lo script è in `partials/cliente/servizio_home.ejs`, la classe `promessa-scaduta` su `<html>` la nasconde. «Ordini chiusi» e «Ancora N min per ordinare» restano sempre.
- Le conferme «Svuotare il carrello?», «Abbandonare l'ordine?» ed «Eliminare definitivamente questa richiesta?» non usano più `confirm()` del browser (su alcuni browser e nel pannello dell'app di sviluppo veniva annullata da sola): i form hanno `data-conferma` e `data-conferma-si`, il foglio in basso è in `assets/js/18_conferma.js` e `assets/css/24_conferma.css`.
- Nella fila «I pezzi che ordini di più» un pezzo già nel carrello mostra il contatore **«− quantità +»** (non più «Nel carrello: N»); i tasti usano `/api/carrello/imposta`, a 0 torna «Aggiungi». Vista `partials/cliente/piu_ordinati.ejs`, script in `assets/js/02_catalogo_e_carrello.js`, CSS `.po-qta`.
- Carrello (11/12/2026, sera): «+ Aggiungi pezzi» sta sotto i pezzi scelti; la nota per il banco è una riga sola («Nota per il banco · facoltativa»); **«Cosa paghi e a chi» non è più nel carrello ma nella pagina di pagamento**, sotto il pulsante «Paga» (`partials/cliente/cosa_paghi.ejs`, conti dal carrello di sessione in `routes/cliente/pagamenti.js`; nel reinvio di una richiesta non c'è). Con `PAGAMENTO_SIMULATO=1` la pagina di pagamento non c'è, quindi il riquadro non si vede.
- Popup «Ispeziona» del banco: mostra la **«Nota del cliente»** sotto i dati del cliente (`scheda.nota` in `src/logica/banco/ispeziona.js`, entra nella firma).
- «Cosa paghi e a chi» resta **anche nel carrello**, in forma compatta sul modello della foto dell'utente (11/12/2026): Subtotale materiale (IVA incl.), Commissione di servizio (22% IVA incl.), Costo di consegna, Totale, «Da pagare ora in app» in una pillola; la ⓘ è un `<details>` con la spiegazione. Classi `.cs-*` in `08_carrello_e_categoria.css`. Il riquadro completo resta nella pagina di pagamento.
- «+ Aggiungi pezzi» del carrello apre **il catalogo dentro l'ordine** (`/catalogo`, 11/12/2026), non la home: stessa vista della home (`dentroOrdine`) con ricerca, «I pezzi che ordini di più» e categorie, ma senza striscia del servizio, schede degli ordini in corso e invito a installare; titolo «Catalogo», freccia che torna al carrello, barra in basso con la scheda «Carrello» e il riepilogo «N pezzi · Vai al carrello».

## Ritocchi di carrello e «Riepilogo ordine» (11/12/2026 sera, richieste esplicite)

- Carrello: titolo **«Ordine»**; **niente più «Nota per il banco»** (si scrive solo in «Note ordine» della pagina di pagamento; col pagamento simulato, che non ha quella pagina, la richiesta parte senza nota); «Commissione di servizio (IVA incl.)» senza la percentuale; «Da pagare ora in app» in risalto (riga su fondo azzurro, importo bianco su blu).
- Pagamento: titolo **«Riepilogo ordine»**; tolte le righe «Orario consegna» e «Note di consegna» (il campo `note_consegna` resta nel codice e nel database locale, ma la pagina non lo manda più); commissione senza percentuale.
- Indirizzo già confermato: dopo un salvataggio riuscito `public/pagamento.js` ricorda nel telefono l'indirizzo completo con le coordinate (`minuteria.indirizzo.confermato.<utente>`); la volta dopo, se la posizione letta all'apertura è entro 150 m, la scheda «Consegna in cantiere» parte **chiusa e leggibile** (via, civico, interno, CAP e città) con «Cambia» per aprirla. Altrimenti via, CAP e città dalla posizione e i campi aperti per civico e interno.

## Barra in basso: Home, Catalogo e percorsi delle schede

12/12/2026, richieste esplicite.
- **Schede**: Home (`/home`, com'era, con ricerca e categorie: «mantieni comunque la visuale che c'era prima», anche se ripetuta) · Catalogo (`/catalogo`: ricerca, «I pezzi che ordini di più», categorie) · Carrello (solo con pezzi, dentro l'ordine) · Stato ordini · Account. I pulsanti «Vai al catalogo» / «Sfoglia il catalogo» portano a `/catalogo`.
- **Ogni scheda ha il suo percorso e lo ricorda** (`assets/js/23_schede.js`, sessionStorage `fd.scheda.*`): una pagina aperta da una scheda resta di quella scheda (lo Storico aperto da Account è di Account, una categoria aperta dalla Home è della Home), la barra accende quella scheda e la freccia «indietro» che portava a `/home` porta all'inizio della scheda. Toccando un'altra scheda si torna dove la si era lasciata (pagina, altezza, `<details>` aperti); toccando di nuovo la scheda in cui sei si torna al suo inizio. Stato ordini per richieste e ordini va sempre a quello del momento.
- Tolto il vecchio ritorno di «Catalogo» del 21/10/2026 (`14_barra_in_basso.js`): riscriveva il link `/home` della barra all'ultima categoria vista («home non ti deve portare a catalogo»).
- **Account › Localizzazione, «Dove ti trovi»** (`assets/js/24_dove_sono.js`): sotto la scheda del permesso, l'ultima posizione rilevata (indirizzo, precisione, ora, piccola mappa Leaflet) e «Aggiorna la posizione».
- **Foto degli articoli** in carrello, riepilogo del pagamento, righe di richieste e ordini, storico e ultimo ordine (`assets/css/27_foto_articoli.css`), solo se `products.foto_url` c'è.
- **Home, articoli attorno al titolo (12/12/2026, richiesta esplicita)**: al posto dell'appbar, solo in `/home`, `public/img/home/hero_articoli.webp` (1440×1300, trasparente, decorativa) con «Flash Delivery» come testo vero sotto. Poi ridotta a una fascia di 92px con l'immagine piccola ripetuta in larghezza (richiesta esplicita: «non deve occupare, ma riempire»). Ricerca, ordini e catalogo invariati.

- **Popup in home se nessuno conferma (12/12/2026, richiesta esplicita)**: «Nessuno ha confermato la richiesta», con «Vedi e rinvia» e «Chiudi». Compare anche senza ricaricare, una volta per richiesta, finché la richiesta scaduta è in «Stato ordini» (10 minuti).

## All'accesso solo il riquadro della posizione (13/12/2026)

«Dammi solo il pop up della posizione»: in home niente «Attiva le notifiche» né «Installa l'app» (restano in Account). Il riquadro della posizione compare finché il telefono non ha deciso e non si è già acconsentito; «Consenti» legge subito la posizione (`assets/js/19_posizione.js`), «Non ora» la rinvia di 7 giorni.

«I pezzi che ordini di più» (13/12/2026, «Sì, mostrali»): compaiono anche gli articoli non più nel catalogo (`disponibile: false`), con «Non più nel catalogo» al posto di «+ Aggiungi».

## Niente scheda «Catalogo» (13/12/2026)

«Leva la sezione catalogo integrandola e lasciando solo quella in home»: nella barra in basso restano Home, Carrello (dentro l'ordine), Stato ordini e Account. Categorie, ricerca e marchi accendono «Home»; i pulsanti «Vai al catalogo» e la freccia del carrello portano a `/home`. `/catalogo` resta solo come contenuto del foglio «+ Aggiungi pezzi» del carrello.

## Home e ricerca in rilievo (17/12/2026)

Richiesta: «migliorare lo stile grafico, deve essere semplice, ma più tridimensionale e dove ha senso qualche animazione», prima la home. Tre proposte in un canvas (artefatto «home 3D»: «Oggi», A «Rilievo morbido», B «Cassettiera»); scelta la **A**, poi la ricerca con le domande disegnata nello stesso stile; «porta nel sito ma elimina l'animazione in alto del materiale». Solo il sito, l'app Expo non cambia.

- **Dove**: solo le pagine con `<body class="rilievo">`: la home (`views/cliente/home.ejs`, anche come catalogo dentro l'ordine) e `/cerca` (`views/cliente/cerca.ejs`). Categorie, carrello, Stato ordini e le altre pagine restano come prima. Stile in `assets/css/30_rilievo.css` (ultimo pezzo, tutto sotto `.rilievo`).
- **Materiali**: schede bianche con un gradino sotto (4 px, `--rl-l`) e un'ombra morbida; campi e contatori scavati («pozzetti» `#ebe7de`); tasti blu (`Cerca`, «+», «Aggiungi», la barra «N pezzi · Vai al carrello») e tasti chiari («−», «Attiva», «‹», «Non so / tutti», ✕) col loro gradino, che si abbassano al tocco. Le foto (categorie, «I pezzi che ordini di più», righe dei pezzi, foto sotto le risposte, scheda) stanno su un piccolo palco chiaro con l'ombra a terra (`mix-blend-mode: multiply` dentro un gruppo `isolation: isolate`: senza, nel foglio della scheda Chrome non disegnava la foto) e si sollevano al tocco.
- **Home**: «Flash Delivery» in Sora 27 px; striscia del servizio e schede degli ordini in rilievo (consegna verde, richiesta arancio), barra della consegna scavata con una luce che passa, pallino del corriere che «respira»; «Cosa ti serve?» 28 px e il campo a pozzetto con «Cerca» blu; categorie con la figura su un palco da 88 px. ~~All'apertura le parti salgono una dopo l'altra~~ (tolto la sera del 17/12/2026, vedi sotto).
- ~~La fascia degli articoli sopra «Flash Delivery» resta ferma~~: **tolta del tutto** la sera del 17/12/2026, vedi «Home più sobria e passo Continua del carrello».
- **Scelte di prima tenute** (la proposta non le toccava apposta): nella fila «I pezzi che ordini di più» la foto resta piccola (56 px, ora su un palco da 64) e «+ Aggiungi» resta giallo mezzo trasparente, con un gradino ocra; la barra in basso resta blu com'è.
- **Ricerca con le domande** (`assets/js/26_banconista.js`): la domanda in una scheda alta (titolo 21 px), ogni risposta è un tasto bianco col suo gradino e il numero dei pezzi in un pozzetto; «Pezzi adatti» col conto in un pozzetto e le righe in una scheda; la scheda del pezzo sale con un piccolo rimbalzo, la foto «sorge» sul palco (una volta, quando arrivano i dati), le varianti scendono sotto la tendina. Una risposta in più fa entrare la domanda da destra, una in meno da sinistra (classi `bc-verso-avanti` / `-indietro`, `bc-verso-nuova` per una frase nuova); la risposta appena data si accende un attimo (`.bc-ultima`).
- **Script**: `assets/js/27_rilievo.js` mette ogni foto delle righe su `<span class="riga-palco">` (un osservatore su `#risultati`, perché le righe le disegnano più script) e fa fare un saltino a «N pezzi» quando cambia. L'HTML delle righe (`rigaCompattaHtml`, `prodotto_riga.ejs`) non cambia. In `partials/cliente/piu_ordinati.ejs` la foto sta dentro `.po-palco`.
- **Corretto insieme**: nella ricerca con le domande toccare la foto di una riga apriva la scheda **e** la foto ingrandita (`assets/js/07_foto_e_consegna.js` ora ignora le foto dentro `.bc`).
- **Riduci movimento**: con `prefers-reduced-motion: reduce` niente animazioni né passaggi dentro `.rilievo`.
- **Provato** (17/12/2026): `npm test` 768 superati, 0 falliti; nel browser a 375 px sulla copia locale del database, col motore acceso: home con una consegna in corso, `tee 16` → «Per che impianto?» → «Acqua» (la domanda entra da destra, la risposta si accende), righe sul palco, «+» (contatore azzurro, saltino del numero), scheda del pezzo con la foto e la tendina, `/cerca?q=valvola 3/4`. Nessun errore in console. Non provato su un telefono vero.

## Ricerca: gettoni «Ho capito» e domande con le icone (19/12/2026, scelta dall'utente)

Scelte nel canvas https://claude.ai/artifact/7Nwve8zEQ9y39s7tF5wECb la Misura A «Gettoni sotto la barra» e le Domande B «Righe con icona e
spiegazione». Sopra la domanda i gettoni bianchi col gradino (Ø in un cerchio blu per la misura, l'icona dell'impianto) con la ✕; le risposte sono
righe bianche col gradino, icona in un riquadro colorato da 52 px, foto da 40 px dentro la riga, «N pezzi» a destra; le risposte date sono un percorso
a passi con le icone. Prima (fino al 18/12) le risposte erano tasti col numero in un pozzetto e la fila di foto da 64 px sotto: quelle regole di
`assets/css/30_rilievo.css` sono state tolte. Dettagli: [piano-ricerca-catalogo.md](piano-ricerca-catalogo.md), «Gettoni della misura e domande con le icone».

## Home più sobria e passo Continua del carrello (17/12/2026, sera, richieste esplicite)

- **Home**: tolta l'immagine degli articoli sopra «Flash Delivery» (resta solo il titolo; `.hero-articoli` e il suo CSS non ci sono più), tolta l'animazione d'ingresso (le parti che salivano una dopo l'altra, in `30_rilievo.css`; `rl-sali` resta solo per le domande della ricerca) e tolta la scheda «La tua posizione» (`partials/cliente/posizione_home.ejs` eliminato; `19_posizione.js` continua a leggere la posizione in silenzio se il permesso c'è, per precompilare l'indirizzo). Il riquadro «Attiva la posizione» (Consenti / Non ora) resta. Non rimetterli.
- **Carrello**: niente indirizzo né dati di pagamento. Il pulsante in basso si chiama **«Continua»**. Con Stripe porta alla pagina «Riepilogo ordine» (indirizzo + carta), il cui pulsante ora si chiama **«Paga e invia richiesta»** (era «Paga»). Col pagamento simulato «Continua» apre un foglio dal basso, **«Consegna e pagamento»** (dentro `form-invia`, stile `.pc-*` in `25_catalogo_foglio.css`), con l'indirizzo di consegna e «Paga e invia richiesta», che invia davvero. La posizione si cerca da sola alla prima apertura del foglio, non più all'apertura del carrello. `form-invia` ha `novalidate`: i campi obbligatori stanno nel foglio nascosto e il browser altrimenti bloccava «Continua» senza dire niente (i controlli li fanno lo script e il server).
- **Interno facoltativo** ovunque: `src/comune/indirizzo.js` (`campiMancanti`), carrello, pagina di pagamento (`public/pagamento.js`), segnaposto «Interno (facoltativo)».
- **Provato** (17/12/2026): `npm test` 773 superati, 0 falliti; nel browser a 375 px sulla copia locale: home senza immagine, animazione e scheda posizione; carrello con «Continua» → foglio; senza indirizzo «Paga e invia richiesta» spento, con via, civico, CAP e città (senza interno) acceso e l'invio non viene fermato. La richiesta non è stata inviata davvero; la pagina di Stripe provata solo coi test.

## Carrello in home, carrello uguale su ogni dispositivo, consegna e note (18/12/2026, richieste esplicite)

- **Home come le categorie**: aggiungendo un pezzo dalla home (ricerca del banconista, «I pezzi che ordini di più») compare la scheda «Carrello» nella barra in basso, col numero dei pezzi, e sopra la barra «N pezzi · Vai al carrello». L'invito «Hai un ordine in corso» non c'è più nella home (`views/cliente/home.ejs` passa `navOrdine: true` a `partials/cliente/nav.ejs`); resta nelle altre pagine (Account…), col pulsante che ora dice «Vai al carrello» (era «Continua con l'ordine»). `aggiornaBadgeCarrello` (assets/js/02) aggiorna anche la barra `[data-barra-vai]`.
- **Tolto il link «Storico»** in alto a destra di «I pezzi che ordini di più» (`partials/cliente/piu_ordinati.ejs`); lo storico resta in Stato ordini e Account.
- **Carrello uguale su ogni dispositivo** («le modifiche fatte sul web devono comparire sul telefono e viceversa»): il carrello del sito si salva nella tabella `carrelli` (blocco di schema «Carrello salvato per utente», una riga per persona: account + dipendente della squadra, 0 = titolare). `src/logica/ordini/carrello_sessione.js`: `caricaCarrello` (in `contesto_viste`, a ogni richiesta del cliente, insieme alle altre letture), `salvaCarrello`/`svuotaCarrello` in ogni rotta che cambia il carrello (aggiungi, imposta, form, svuota, riordina, invio della richiesta, esito del pagamento). Il salvataggio manda l'evento `carrello` su `/api/eventi` alle pagine aperte della persona; ogni pagina ha `<meta name="carrello-sincronia">` (versione e segno della sessione) e, all'evento o quando torna visibile, rilegge `/api/carrello`: se il cambio è di un'altra sessione il riepilogo `/carrello` si ricarica, le altre pagine aggiornano numero, barra e contatori (blocco «Carrello uguale ovunque» di assets/js/02). Senza la tabella il carrello resta nella sessione come prima (una riga nel log). **Vale per il sito (computer e telefono); l'app Expo tiene ancora il carrello sul telefono.** La tabella c'è solo su `database_unito` del PC; sulla VPS la aggiunge `scripts/db/aggiorna_database_vps.js` (solo col via). Prove: `test/ordini/carrello_sincronia.test.js`, e a mano con due sessioni (il browser si è aggiornato da 1 a 3 pezzi senza ricaricare).
- **Dati di consegna mancanti**: sotto l'indirizzo (`partials/cliente/consegna_indirizzo.ejs`, `[data-consegna-mancano]`) un riquadro giallo «Dati di consegna incompleti. Per continuare scrivi …» elenca i dati obbligatori che mancano (indirizzo, civico, CAP a 5 cifre, città; l'interno è facoltativo) e sparisce appena ci sono tutti.
- **Campo «Note»** subito sotto i dati di consegna, sempre aperto (`partials/cliente/nota_consegna.ejs`, `name="note"`): nella pagina di pagamento sotto la mappa (al posto della tendina «Note ordine»), col pagamento simulato nel foglio «Consegna e pagamento».
- **Pulsante sbiadito, prezzo che resta**: con carta o indirizzo incompleti l'importo resta visibile in pillola gialla e «Paga e invia richiesta» resta nero ma sbiadito (opacità 0,4), come nel carrello. Pagina di pagamento: classe `ro-paga-incompleto` da `public/pagamento.js` (il pulsante si può toccare e porta al dato che manca); foglio del pagamento simulato: regole `.pc-barra` in `assets/css/25_catalogo_foglio.css` (prima importo nascosto e pulsante grigio vuoto).

## Animazione d'apertura (18/12/2026, richiesta esplicita)

Richiesta: «un animazione per la nostra app, per quando entri qualcosa di veloce», fatta col logo nuovo (quadrato blu col furgone, «FLASH EXPRESS — CONSEGNE URGENTI»). Tre proposte in un canvas (artefatto «Animazione d'apertura — proposte»: A «Sfreccia», B «Consegna», C «Pop»); scelta la **A**, «portala in web app». Prende il posto del video di lancio tolto lo stesso giorno (docs/landing.md, «Video di lancio»: quello non va rimesso).

- **Cosa fa**: su blu notte (`#0c2544`) il logo arriva veloce da sinistra, inclinato, con tre strisce di velocità (arancio, bianca, arancio), supera di poco il centro e torna indietro come un furgone che frena; un riflesso lo attraversa, poi il velo sfuma sulla pagina mentre il logo si ingrandisce un poco. 1,3 s in tutto: corsa 0,56 s, riflesso da 0,56 a 1,04 s, dissolvenza da 1 s (0,3 s).
- **Dove**: `public/apertura.js` nella `<head>` di `partials/comune/app_head.ejs` (per chi non è collegato, l'installatore e il corriere; non per banco, agente e admin, come era il video) e di `auth/landing.ejs`. È un file a sé con il suo CSS dentro, come era `lancio.js`, perché la landing non usa `style.css` né `app.js`; versionato con `asset()` e tenuto un anno dal browser (`ASSET_VERSIONATI` in `src/middleware/file_statici.js`).
- **Quando**: una volta per sessione del browser (`sessionStorage`, chiave `fd.apertura.vista`): aprendo la web app installata o una scheda nuova si rivede, navigando fra le pagine no. Non parte dentro il foglio del catalogo (iframe) né con «riduci movimento».
- **Come**: lo script mette `fd-apertura` su `<html>` (pagina nascosta sotto il blu notte, senza scorrere), colora di blu notte `theme-color` (la barra di stato del telefono) e comincia a scaricare il logo; mette il velo appena c'è il `<body>`, senza aspettare `app.js`, e fa partire la corsa quando il logo è pronto. Alla fine toglie la classe, rimette `theme-color` com'era e toglie il velo. Se il logo non è pronto entro 1,5 s l'animazione si salta, un tocco la chiude subito e dopo 4 s la pagina torna comunque.
- **Il logo**: `public/img/apertura/icona.webp` (610×610, angoli trasparenti), generato dall'originale da `scripts/genera/genera_icone_pwa.js`. Il browser lo tiene 7 giorni (`/img`): se si cambia l'immagine va cambiato anche `?v=` in `apertura.js` (ora 2).
- **Il nome**: il logo dice «Flash Express», il resto del sito «Flash Delivery» (docs/landing.md, «Il nome»). Nessuna decisione ancora.
- **Non c'è** nell'app nativa (`mobile/`, che ha la schermata d'avvio di Expo).
- **Provato** (18/12/2026): `test/sito/apertura.test.js` (script nella `<head>` di accesso, registrazione e landing, dopo `theme-color`; installatore e corriere sì, banco no; niente `lancio.js`; script con la cache lunga e logo servito); nel browser a 375 px sul server locale: landing e accesso, fotogrammi a 120, 300, 450 e 780 ms, dissolvenza sulla pagina, `theme-color` rimesso com'era, navigando fra le pagine non riparte, nessun errore in console. Non provato su un telefono vero.

## Niente quadrato blu al tocco (19/12/2026, richiesta esplicita)
Non deve comparire da nessuna parte il quadrato blu dove si tocca o si clicca. In `assets/css/01_base.css`, `public/landing.css` e `public/admin.css`: `-webkit-tap-highlight-color: transparent` su tutto e `:focus:not(:focus-visible) { outline: none }`. Il bordo di focus resta solo per chi usa la tastiera (`:focus-visible`). Non rimetterlo.

## Il logo nelle icone (19/12/2026, richiesta esplicita)

Richiesta: «aggiorna dove è presente il logo dell'app con quello nuovo, anche nell'icona dell'app». Il logo nuovo è quello col furgone di «Animazione d'apertura».

- **Dove**: icone della PWA e delle notifiche (`public/icons/`, indirizzi con `?v=2`), immagini dell'app in `mobile/assets/`, accesso e registrazione del corriere (`.acc-logo`; le pagine della password tengono il lucchetto), landing (barra, fondo, telefono della simulazione), area direzione, accesso dell'app.
- **Senza scritta nelle icone**: in piccolo «FLASH EXPRESS — CONSEGNE URGENTI» non si legge e il nome sotto l'icona è «Flash Delivery». Il logo intero resta nell'animazione d'apertura e nella schermata d'avvio dell'app.
- **Come si rifanno**: `node scripts/genera/genera_icone_pwa.js` e `genera_icone_android.js` (il ritaglio sta in `scripts/genera/logo.js`). L'originale è `scripts/genera/logo_originale.jpg` (1024 px, mandato dall'utente il 19/12/2026); con un altro file vanno ricontrollate le misure in `logo.js` e alzato il `?v=`.
- Sui telefoni dove la web app è già installata l'icona vecchia può restare finché non la si toglie e rimette.
