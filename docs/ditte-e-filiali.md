# Ditte, filiali, dipendenti

Estratto da [`CLAUDE.md`](../CLAUDE.md) nel riordino della documentazione (31/10/2026): il testo delle sezioni è quello di prima. Indice di tutti i file in `CLAUDE.md`.

## Ditte, filiali, dipendenti (solo Borea, dal 30/09/2026)

`ditte` → filiali → dipendenti. Niente tabelle nuove per le ultime due: **una filiale è una riga di
`distributors`** (`ditta_id`; `nome` = nome della ditta e si ripete, unica è la coppia `nome` +
`filiale`) e **un dipendente è una riga di `users`** ruolo `distributore` con `distributor_id` = la
sua filiale (una sola) e `nome`/`cognome`. Login, token app, sessioni e notifiche restano su `users`.
- **Oggi l'unico banco attivo è Borea** (filiali Fegino e Staglieno, utenti `fegino`, `staglieno` e
  il vecchio `borea`). AFIS, Cambielli e Fidra sono **disattivati** (`attivo = 0`, non cancellati:
  lo storico li referenzia). Credenziali in README. `scripts/una_tantum/imposta_borea_filiali.js` è la
  migrazione una tantum: prova a secco di default (transazione + ROLLBACK), `--applica` conferma.
- L'installatore vede **solo la ditta** ("Borea"): mai la filiale (`flusso_cliente.senzaFiliale`,
  `raggruppaRisposteDitta`, `anagrafiche.legamiDelCliente`; l'app nasconde `filiale` se vuota). La
  filiale la vedono banchi e agente (pannello banco). Il blanking sta nei punti **solo cliente**:
  `/ordini/:id` è condivisa fra ruoli, per questo lì si fa per ruolo e non in `dettaglioOrdine`.
  `legamiDelCliente` (anagrafica del cliente, "Distributori di riferimento") esclude i banchi disattivati: i
  legami con AFIS, Cambielli e Fidra restano in `client_distributors` (lo storico li referenzia) ma non si vedono.
- **Dal 15/12/2026 parte solo verso la filiale più vicina al cantiere** (sezione «Banco più vicino al cantiere» qui sotto); quando le posizioni non
  bastano a scegliere, vale quello che segue. Una richiesta parte verso **ogni filiale** attiva (`attivo = 1`; la pausa della ricezione non esiste più dal
  09/10/2026: la colonna `distributors.ricezione_attiva` è rimasta nel DB ma nessuno la legge) (una riga di
  `request_responses` ciascuna) e la notifica arriva a tutti i dipendenti. **Vince la prima filiale
  che conferma**: `rispondi()` blocca la richiesta (`FOR UPDATE`), chiude le altre filiali della
  stessa ditta (`scaduto`) e registra chi ha risposto (`risposto_da`). Un rifiuto di una filiale non
  chiude la ditta finché un'altra deve ancora rispondere. L'ordine nasce con `orders.distributor_id`
  = la filiale che ha accettato: da lì parte il pacco e solo i suoi dipendenti lo vedono.
- Prezzi uguali: listino (`distributor_products`, 27.676 righe) e legami cliente
  (`client_distributors`) di Staglieno sono **copie** di Fegino. Un nuovo import di listino va
  scritto su tutte le filiali della ditta. Gli sconti (`client_discount_rules`)
  sono per filiale, non per ditta.
- Un `distributors` senza `ditta_id` (per esempio creato dal seed) funziona: ogni riga è una ditta a
  sé. Il seed (`db/seed.js`) non crea ditte.
- **RITIRO PROVVISORIO (23/10/2026, richiesta esplicita "momentaneamente")**: le due filiali ritirano la merce da **"Enoteca Squillari 1, Via Antonio Cantore, 266r, 16149 Genova GE"**: il corriere va lì ("PRELIEVO MERCI" del messaggio WhatsApp, con CAP e provincia dal 23/10), il tempo
  scritto su WhatsApp è il tempo per arrivare lì (già era "tempo per arrivare dal venditore, tappa 1": `corriere_risposto_il` + `corriere_minuti` = ritiro), e il tragitto verso l'installatore (`consegna.minutiStimati`) parte da lì. Si fa con `node scripts/una_tantum/imposta_ritiro_provvisorio.js` (prova a secco; `--applica` scrive
  `distributors.indirizzo/cap/citta/provincia/geo_*` e `store_locations` di Fegino e Staglieno, e ne crea uno se manca; copia degli indirizzi veri in `backup/_tmp_backup_ritiro_provvisorio.json`, fuori da git e MAI riscritta da un secondo `--applica`). **Per tornare agli indirizzi veri: `--ripristina` (a secco) e `--ripristina --applica`.**
  La posizione (44.4127894, 8.8890556) è il punto "Squillari" di OpenStreetMap (nodo 10095412676, negozio in Via Antonio Cantore, Sampierdarena), **non il civico 266r** (OSM non ha il numero): se serve più preciso si cambiano `lat`/`lng` nello script. In OSM il CAP di quel punto è 16151, nella richiesta 16149 (vale quello scritto). **Provato su un Postgres locale usa-e-getta (apply, secondo apply, ripristina) e APPLICATO al DB condiviso il 23/10/2026** (filiali id 2 e 181, punti vendita id 1 e 2; copia degli indirizzi veri in `backup/_tmp_backup_ritiro_provvisorio.json`: Fegino 44.4470549/8.8890734, Staglieno 44.4245244/8.9484645).
  **16/12/2026: l'utente ha confermato le posizioni dei due banchi** ("Lungobisagno Istria, 11R, 16139 Genova GE" Staglieno, "Via Castel Morrone, 1, 16161 Genova GE" Fegino: sono quelle della copia). **Sulla copia locale `prova_reale` il ritiro provvisorio è stato tolto** (`--ripristina --applica`, 4 righe). **Sul database vero è ancora attivo**: si toglie solo col via esplicito, con `scripts/db/aggiorna_database_vps.js` (docs/ambienti.md, «Aggiornare il database della VPS»: insieme ai blocchi di schema mancanti; prova a secco sul vero fatta il 16/12/2026); da lì il corriere ritira di nuovo dai due banchi veri e la scelta del banco più vicino si accende.
- Coordinate (Nominatim/OSM): Fegino = civico 1/7 rosso di Via Castel Morrone; Staglieno
  **approssimata** sul civico 9 (l'11R non è in OSM). Stanno in `distributors.geo_*` e in
  `store_locations` (una riga per filiale: la leggono `/punti-vendita`, `src/logica/ordini/consegna.js` e il
  messaggio ai corrieri). La posizione del dispositivo non si raccoglie più: se `distributors.geo_*`
  non coincide con `store_locations`, riallinearlo da lì.
- **Da decidere**: la pagina mappa mostra "Borea · Fegino" e "Borea · Staglieno" mentre l'installatore
  vede solo la ditta; manca un ruolo di responsabile che veda gli ordini di tutte le filiali.
- **Zone delle filiali (11/12/2026, richiesta esplicita)**: dal CAP dell'indirizzo di consegna (scritto o ricavato dalla posizione) la richiesta va **solo** alla filiale di quella zona: Staglieno per 16121-16125, 16128, 16129, 16131-16139, 16141-16148, 16165-16167; Fegino per 16126, 16127, 16149, 16151-16159, 16161-16164. Gli elenchi stanno in `src/config/zone_filiali.js` (chiave = parte del nome in `distributors.filiale`), la logica in `src/logica/ordini/zone_filiali.js` (`filtraPerZona`, chiamata da `richieste.creaRichiesta`; il CAP si legge dalla riga `destinazione`, «…, 16131 Genova»). Un CAP fuori dagli elenchi manda la richiesta a tutte le filiali, come prima. Se la filiale della zona è chiusa o disattivata, l'altra **non** la sostituisce: la richiesta nasce senza banchi e la carta si rilascia. Il carrello però guarda gli orari di tutte le filiali: con orari diversi fra Fegino e Staglieno potrebbe lasciar pagare quando la filiale della zona è chiusa (oggi gli orari locali sono 24 ore). Prove: `test/ordini/zone_filiali.test.js`. Il server va riavviato.

## Indirizzi veri delle filiali Borea (12/12/2026)

Dati dati dall'utente, scritti **solo sulla copia `prova_reale`** (copia delle righe di prima in `backup/filiali_borea_prima_12-12-2026.json`): Fegino, Via Castel Morrone 1, 16161, tel. 010 716871 (cellulare banco vendita 349 7340454); Staglieno, Via Lungo Bisagno Istria 11R, 16139, tel. 010 2921898 (cellulare 349 7340527). I cellulari non hanno ancora un campo. Il ritiro provvisorio a Enoteca Squillari per Staglieno è superato. Coordinate dalla via (approssimate, non dal civico).

Il 12/12/2026 sulla copia sono stati corretti anche i punti di ritiro (`store_locations`, quelli che legge il messaggio ai corrieri), rimasti su Enoteca Squillari; righe di prima in `backup/ritiro_borea_prima_12-12-2026.json`. Sul DB vero vanno corretti insieme agli indirizzi, solo col via.

## Banco più vicino al cantiere (15/12/2026)

Decisione dell'utente del 15/12/2026: il ritiro non è sempre lo stesso, ci sono due banchi (Fegino e Staglieno), e la richiesta parte dal **banco più vicino al cantiere**. Si guarda la posizione del cantiere, non quella del corriere: il corriere vede la richiesta solo dopo che il banco l'ha confermata.

- **Dove**: `src/logica/ordini/banco_vicino.js`, chiamato da `richieste.creaRichiesta` dopo `distributoriCandidati` (le filiali aperte adesso). Per ogni ditta resta la filiale più vicina; le altre non ricevono né la riga di `request_responses` né la notifica. Ogni scelta scrive una riga nel log: `[richieste] banco più vicino al cantiere per il cliente N: Banco Genova Staglieno (0.8 km); non riceve: Banco Genova Fegino (5.6 km)`.
- **Il cantiere** è la posizione mandata con l'invio (`users.geo_*` con `geo_consenso = 1`, salvata da `POST /richieste` prima di creare la richiesta, vedi docs/posizione-e-consegna.md). La sede provvisoria degli installatori non vale: chi non ha mai mandato una posizione ha in `users.geo_*` le coordinate di Via Puggia (`sede_installatori.js`) con `geo_consenso = 1`, e `posizioneCantiere` le riconosce e le scarta, altrimenti ogni sua richiesta andrebbe al banco più vicino a Via Puggia (Staglieno). **Limite noto**: se l'indirizzo scritto non si trova sulla mappa, `users.geo_*` resta l'ultima posizione mandata, magari di un altro cantiere (lo stesso limite del tragitto). L'app Android non manda la posizione: lì vale l'ultima mandata dal sito, o nessuna.
- **La filiale** sta nel suo punto vendita attivo (`store_locations`, come `tappe.datiRitiro`), altrimenti in `distributors.geo_*`. Distanza in linea d'aria (`geo.distanzaKm`): basta per scegliere fra due banchi e non chiama la mappa a ogni invio.
- **Si manda a tutte, come prima**, quando non si può scegliere: cantiere senza posizione, una filiale senza posizione, oppure filiali alla stessa distanza entro `PARI_KM` (0,3 km). Questo copre il **ritiro provvisorio**: finché Fegino e Staglieno hanno tutte e due la posizione dell'Enoteca Squillari (44.4127894, 8.8890556) la regola non sceglie niente. È così **sul database vero**; sulla copia locale le posizioni vere ci sono dal 16/12/2026 (sezione qui sopra) e la regola sceglie.
- **Più vicina chiusa**: non è fra le candidate (orari), quindi la richiesta va all'altra filiale aperta.
- **Insieme alle zone delle filiali (unione del 17/12/2026)**: in `creaRichiesta` prima si applicano le zone dal CAP (qui sopra, «Zone delle filiali»); se il CAP è in una zona resta già una sola filiale Borea e il banco più vicino non cambia niente. Il banco più vicino decide solo per i CAP fuori dalle zone.
- **Da decidere**: se la più vicina rifiuta, o non conferma entro la finestra, oggi la richiesta si chiude come prima (nessuna offerta, rimborso, "Rinvia richiesta" riparte verso la stessa filiale). Passarla all'altra filiale non è fatto.
- Prove: `test/ordini/banco_vicino.test.js` (scelta senza DB e `creaRichiesta` su DB finto: Sestri va a Fegino, Marassi a Staglieno, più vicina chiusa, stessa posizione, senza posizione, lettura fallita). Prova a mano sulla copia locale, solo letture, dopo il ripristino del 16/12/2026: Sestri Ponente (4 km contro 7,9), Bolzaneto (1,8 contro 5,5) e Sampierdarena (4,1 contro 4,5: il caso più vicino alla pari, in linea d'aria) vanno a Fegino; Marassi, Albaro, Via Puggia, il centro e Nervi a Staglieno. Con gli installatori della copia: i 3 che hanno ancora la sede di Via Puggia mandano a tutte e due, i 4 con una posizione vera (tutti in zona Albaro) solo a Staglieno. **Non provato**: una richiesta vera mandata dal sito sulla copia, a banchi aperti (la scelta è provata con le righe vere della copia, solo in lettura, e con i test). Sulla copia i dipendenti Borea e gli installatori non hanno iscrizioni push né dispositivi (controllato il 16/12/2026): una prova così non avviserebbe nessun telefono.
