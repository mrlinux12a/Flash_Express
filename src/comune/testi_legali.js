// Le due pagine pubbliche che Google Play (e Apple) vogliono per un'app con registrazione: l'informativa sulla privacy e come eliminare
// l'account. Sono raggiungibili senza accedere: /privacy e /elimina-account (views/comune/legale.ejs). Il titolare dei dati viene dal .env
// (src/logica/pagamenti/azienda.js: AZIENDA_RAGIONE_SOCIALE, AZIENDA_INDIRIZZO, AZIENDA_PIVA, AZIENDA_EMAIL), mai scritto qui.
//
// ATTENZIONE: è un testo di partenza scritto sulla base di quello che il programma fa davvero (quali dati raccoglie, a chi li manda, per
// quanto li tiene). Va riletto e approvato da chi risponde del trattamento dei dati prima di pubblicare l'app.
const { azienda } = require('../logica/pagamenti/azienda');

// I dati di chi gestisce il servizio (nome, indirizzo, partita IVA), presi dal .env, da scrivere nei testi legali.
function titolare() {
  const az = azienda();
  const nome = az.ragioneSociale || az.nome;
  const dettagli = [az.indirizzo, az.partitaIva ? 'P. IVA ' + az.partitaIva : ''].filter(Boolean).join(' · ');
  return { az, nome, dettagli };
}

// La frase su come contattare il titolare: l'email se c'è, altrimenti un rimando generico.
function contatto(az) {
  return az.email ? `all’indirizzo ${az.email}` : 'ai recapiti indicati dal servizio';
}

// Il testo dell'informativa sulla privacy (quello del PDF dell'utente del 12/12/2026), diviso in sezioni, per la pagina pubblica.
// I segnaposto del PDF (ragione sociale, sede, P. IVA, email) vengono dal .env: quello che manca non si scrive.
function privacy() {
  const { az, nome } = titolare();
  const sede = az.indirizzo ? `, con sede in ${az.indirizzo}` : '';
  const piva = az.partitaIva ? `, P. IVA ${az.partitaIva}` : '';
  const posta = az.indirizzo ? ` oppure per posta a ${nome}, ${az.indirizzo}` : '';
  return {
    titolo: 'Informativa sul trattamento dei dati personali',
    aggiornata: '12 dicembre 2026',
    sezioni: [
      {
        titolo: '1. Chi è il titolare del trattamento',
        paragrafi: [
          `Il titolare del trattamento è ${nome}${sede}${piva}. Il titolare gestisce ${az.nome} (sito e app), il servizio con cui le imprese di installazione chiedono materiale ai distributori aderenti e lo ricevono in cantiere.`,
          `Per qualsiasi domanda o richiesta sui tuoi dati puoi scrivere ${contatto(az)}${posta}.`,
          'Il titolare non ha nominato un responsabile della protezione dei dati (RPD/DPO), perché per questo servizio la nomina non è obbligatoria (art. 37 GDPR).',
          'Questa informativa è resa ai sensi degli articoli 13 e 14 del Regolamento (UE) 2016/679 («GDPR») e del D.lgs. 196/2003 («Codice privacy»).',
        ],
      },
      {
        titolo: '2. A chi si rivolge questa informativa',
        paragrafi: [
          'Il servizio è riservato a imprese e professionisti. Questa informativa riguarda le persone fisiche di cui trattiamo i dati: titolari di ditte individuali e professionisti registrati come clienti, referenti e incaricati delle imprese clienti, dipendenti dei distributori che usano il servizio e corrieri che effettuano le consegne.',
          'Non trattiamo dati di minori né categorie particolari di dati, come quelli sulla salute: ti chiediamo di non scriverli nelle note.',
        ],
      },
      {
        titolo: '3. Quali dati trattiamo',
        elenco: [
          'Dati di registrazione del cliente: tipo di soggetto, ragione sociale, partita IVA, codice fiscale, indirizzo della sede, nome del referente, email, telefono, PEC o codice destinatario SDI.',
          'Credenziali di accesso: nome utente e password. La password è conservata solo in forma cifrata (hash) e nessuno può leggerla, nemmeno noi.',
          'Dati dei dipendenti dei distributori: nome, cognome, nome utente, email e operazioni svolte nel servizio (per esempio chi ha risposto a una richiesta o preparato un ordine).',
          'Dati di richieste e ordini: materiale, quantità, prezzi, indirizzo e note di consegna, date e orari, stato, ricevute.',
          'Dati di pagamento: importo, data, esito, marca e ultime quattro cifre della carta. Numero completo, scadenza e codice di sicurezza li inserisci direttamente nel modulo di Stripe e non passano mai dai nostri server. La carta usata dal titolare resta salvata presso Stripe per i pagamenti successivi e può essere usata anche dai dipendenti dell’impresa. Puoi eliminarla in qualsiasi momento dal tuo account.',
          'Posizione: la leggiamo solo se la consenti al browser. Dopo il primo consenso, il sito può rileggerla quando lo apri, per aggiornare l’indirizzo di consegna. Puoi revocare il permesso dalle impostazioni del telefono o del browser. Le coordinate dell’indirizzo di consegna servono anche a calcolare distanza e tempi di arrivo.',
          'Dati per le notifiche: l’identificativo del telefono o del browser a cui mandare le notifiche push e il tipo di dispositivo o di browser.',
          'Dati tecnici e di sicurezza: indirizzo IP, data e ora degli accessi e dei tentativi di accesso, registri tecnici degli errori del server.',
          'Dati dei dipendenti delle imprese clienti: nome, cognome, nome utente e password cifrata dell’accesso creato dal titolare, ordini fatti e richieste di modifica inviate al titolare. Il titolare dell’impresa vede questi dati.',
          'Dati dei corrieri: nome, cognome, email e password (conservata solo in forma cifrata), disponibilità, consegne prese e orari di ritiro e consegna, identificativo per le notifiche. La posizione del corriere serve a calcolare distanze e tempi di arrivo e non viene conservata.',
        ],
        paragrafi: ['Per le imprese clienti, l’app per telefono non accede a posizione, fotocamera, microfono, contatti o foto. Ai corrieri chiede la posizione, necessaria per lavorare. L’app non mostra pubblicità e non contiene strumenti di profilazione o di tracciamento.'],
      },
      {
        titolo: '4. Da dove provengono i dati',
        paragrafi: ['Quasi tutti i dati ce li dai tu, registrandoti e usando il servizio. Altri ci arrivano da terzi: il distributore ci comunica le condizioni commerciali che ti riserva (per esempio gli sconti), la risposta alle tue richieste e i dati dei propri dipendenti a cui crea un accesso. Il corriere ci comunica quando prende in carico e consegna l’ordine. Stripe ci comunica l’esito del pagamento.'],
      },
      {
        titolo: '5. Perché trattiamo i dati e su quale base giuridica',
        tabella: {
          colonne: ['Finalità', 'Base giuridica'],
          righe: [
            ['Darti il servizio: creare e gestire l’account, inoltrare le richieste ai distributori, organizzare la consegna, gestire pagamenti, rimborsi, ricevute e assistenza', 'Esecuzione del contratto e delle misure precontrattuali che chiedi (art. 6, par. 1, lett. b GDPR)'],
            ['Adempiere agli obblighi di legge, in particolare fiscali e contabili, e alle richieste delle autorità', 'Obbligo di legge (art. 6, par. 1, lett. c)'],
            ['Gestire il rapporto con le imprese clienti e con i distributori attraverso i loro referenti e dipendenti, che non sono parte del contratto', 'Legittimo interesse a far funzionare il servizio (art. 6, par. 1, lett. f)'],
            ['Proteggere il servizio da accessi non autorizzati, abusi e frodi (per esempio bloccando per qualche minuto i tentativi di accesso ripetuti) e difendere i nostri diritti in caso di contestazioni', 'Legittimo interesse (art. 6, par. 1, lett. f)'],
            ['Leggere la posizione del dispositivo per precompilare l’indirizzo di consegna', 'Consenso (art. 6, par. 1, lett. a), dato al browser e revocabile in qualsiasi momento dalle sue impostazioni; la revoca non rende illecito il trattamento fatto prima'],
            ['Mandarti notifiche push sullo stato di richieste e ordini', 'Esecuzione del contratto; arrivano solo se le autorizzi sul telefono o nel browser e puoi disattivarle quando vuoi'],
          ],
        },
        paragrafi: [
          'Non usiamo i tuoi dati per pubblicità, marketing o profilazione e non li vendiamo. Se un giorno volessimo mandarti comunicazioni commerciali, ti chiederemo prima un consenso specifico e separato.',
          'Non prendiamo decisioni basate unicamente su trattamenti automatizzati che producono effetti giuridici su di te o che ti riguardano in modo significativo (art. 22 GDPR).',
        ],
      },
      {
        titolo: '6. Sei obbligato a darci i dati?',
        paragrafi: ['I dati segnati come obbligatori nei moduli servono a registrarti, a emettere i documenti fiscali e a consegnare il materiale: senza, non possiamo darti il servizio. Posizione del dispositivo e notifiche sono facoltative. Senza, il servizio funziona lo stesso: l’indirizzo lo scrivi a mano e gli aggiornamenti li vedi aprendo l’app.'],
      },
      {
        titolo: '7. A chi comunichiamo i dati',
        paragrafi: ['Comunichiamo i dati solo a chi ne ha bisogno per il servizio, e solo quelli necessari:'],
        elenco: [
          'Distributori aderenti. Ricevono i dati dell’impresa e della richiesta per verificare la disponibilità, preparare il materiale, emettere la fattura e gestire il rapporto commerciale con te. Li trattano come titolari autonomi, con una propria informativa.',
          'Corrieri incaricati della consegna. Prima di accettare vedono il punto di ritiro, la zona di consegna, tempi e distanze. Dopo l’accettazione ricevono la ragione sociale dell’impresa, l’indirizzo e il telefono per la consegna, le note e il numero dell’ordine. Agiscono per nostro conto come responsabili del trattamento.',
          'Stripe Payments Europe Ltd. (Irlanda), che gestisce i pagamenti con carta. Per alcuni trattamenti (prevenzione delle frodi, obblighi antiriciclaggio e altri obblighi di legge) Stripe agisce come titolare autonomo: la sua informativa è su stripe.com/it/privacy.',
          'Fornitori tecnici che trattano i dati per nostro conto come responsabili del trattamento (art. 28 GDPR): hosting e database (server nell’Unione europea, in Finlandia), servizio di invio delle email, Expo (650 Industries Inc., Stati Uniti) e Google Firebase Cloud Messaging per le notifiche dell’app.',
          'Servizi di mappe: OpenStreetMap Foundation (Regno Unito), per le mappe e per ricavare l’indirizzo dalle coordinate; FOSSGIS e.V. (Germania) e, quando è attivo, Google Maps Platform (Google), per calcolare il tragitto. A questi servizi il server manda solo coordinate o indirizzi, mai nomi o dati dell’impresa.',
          'Fornitori a cui si collega il browser. Quando apri il sito, il browser carica i caratteri tipografici da Google Fonts e le mappe dai server di OpenStreetMap; nella pagina di pagamento carica il modulo di Stripe. Questi fornitori ricevono l’indirizzo IP e i dati tecnici del browser. Le notifiche del browser passano dal servizio push del suo produttore (Google, Apple, Mozilla o Microsoft).',
          'Consulenti e professionisti, come commercialista e consulenti legali e informatici, vincolati alla riservatezza. Autorità pubbliche, quando la legge lo impone.',
        ],
        dopo: ['Puoi chiederci l’elenco aggiornato dei responsabili del trattamento ai recapiti indicati al punto 1. I dati non vengono diffusi.'],
      },
      {
        titolo: '8. Trasferimenti fuori dall’Unione europea',
        paragrafi: [
          'I dati del servizio sono conservati su server nell’Unione europea. Alcuni fornitori possono trattarli negli Stati Uniti (Google LLC, 650 Industries Inc. per Expo, Stripe Inc.) o nel Regno Unito (OpenStreetMap Foundation).',
          'Per il Regno Unito i trasferimenti si basano sulla decisione di adeguatezza della Commissione europea. Per gli Stati Uniti si basano sul Data Privacy Framework UE-USA, se il fornitore vi aderisce, o altrimenti sulle clausole contrattuali standard approvate dalla Commissione (artt. 45 e 46 GDPR). Puoi chiederci copia delle garanzie adottate.',
        ],
      },
      {
        titolo: '9. Per quanto tempo conserviamo i dati',
        tabella: {
          colonne: ['Dati', 'Per quanto tempo'],
          righe: [
            ['Dati dell’account', 'Finché l’account è attivo. Quando lo elimini cancelliamo subito referente, email, telefono, PEC o codice SDI, credenziali, notifiche e identificativi dei dispositivi'],
            ['Ordini, ricevute, pagamenti e dati dell’impresa che vi compaiono', '10 anni dalla data del documento, come prevede la legge (art. 2220 c.c.). Oltre, solo se servono in un contenzioso, fino alla sua conclusione'],
            ['Posizione', 'Le coordinate dell’ultimo indirizzo di consegna restano legate all’account finché non ne indichi un altro o non lo elimini; quelle di ogni consegna restano con l’ordine, per lo stesso tempo'],
            ['Cookie di sessione', '30 giorni dall’ultimo utilizzo'],
            ['Accesso dall’app', 'Scade dopo 60 giorni senza utilizzo'],
            ['Link per reimpostare la password', 'Un’ora'],
            ['Indirizzi IP usati per bloccare i tentativi di accesso ripetuti', 'Solo nella memoria del server, al massimo un’ora'],
            ['Registri tecnici del server', 'Il tempo strettamente necessario alla sicurezza e alla soluzione dei problemi tecnici'],
            ['Dati dei dipendenti dei distributori', 'Finché il loro accesso è attivo; dopo restano solo collegati alle operazioni già svolte, per gli stessi tempi degli ordini'],
            ['Accessi dei dipendenti delle imprese clienti', 'Finché il titolare non li elimina; gli ordini restano per i tempi di legge'],
          ],
        },
      },
      {
        titolo: '10. Come proteggiamo i dati',
        paragrafi: [
          'Adottiamo misure tecniche e organizzative adeguate al rischio (art. 32 GDPR). La connessione è cifrata (HTTPS). Le password sono conservate solo come hash e, degli accessi dall’app, conserviamo solo l’impronta. I tentativi di accesso ripetuti vengono bloccati e l’accesso ai dati è limitato alle persone che ne hanno bisogno.',
          'In caso di violazione dei dati che possa mettere a rischio i tuoi diritti, avvisiamo il Garante entro 72 ore e, quando la legge lo richiede, anche te (artt. 33 e 34 GDPR).',
        ],
      },
      {
        titolo: '11. Cookie e tecnologie simili',
        paragrafi: ['Il sito usa solo strumenti tecnici necessari al suo funzionamento, per i quali la legge non richiede il consenso (art. 122 Codice privacy e Linee guida del Garante sui cookie del 10 giugno 2021):'],
        elenco: [
          'il cookie di sessione, che ti tiene collegato: dura 30 giorni dall’ultimo utilizzo e si cancella quando esci;',
          'la memoria locale del browser, che ricorda il materiale scelto mentre ordini, la tua scelta sulle notifiche e quella sull’installazione dell’app;',
          'nella pagina di pagamento, i cookie tecnici di Stripe per la sicurezza del pagamento e la prevenzione delle frodi.',
        ],
        dopo: ['Non usiamo cookie di profilazione, di statistica o pubblicitari, nostri o di terze parti. Puoi cancellare cookie e memoria locale dalle impostazioni del browser; dopo dovrai rientrare con le tue credenziali.'],
      },
      {
        titolo: '12. I tuoi diritti',
        paragrafi: ['In qualsiasi momento, gratuitamente, puoi esercitare i diritti previsti dagli articoli 15-22 del GDPR:'],
        elenco: [
          'accesso: sapere se trattiamo tuoi dati e riceverne copia;',
          'rettifica: correggere o completare i dati;',
          'cancellazione: puoi anche farla da solo, eliminando l’account (vedi la pagina «Eliminazione dell’account»), salvo i dati che la legge ci obbliga a conservare;',
          'limitazione del trattamento;',
          'portabilità: ricevere in un formato strutturato e di uso comune i dati che ci hai fornito, o farli trasmettere a un altro titolare;',
          'revoca del consenso, per la posizione del dispositivo, senza conseguenze sul trattamento fatto prima.',
        ],
        dopo: [`Per esercitarli scrivi ${contatto(az)}. Rispondiamo entro un mese; nei casi complessi il termine si può prorogare di altri due mesi e in quel caso ti avvisiamo. Potremmo chiederti di confermare la tua identità.`],
      },
      {
        titolo: '13. Diritto di opposizione',
        paragrafi: ['Puoi opporti in qualsiasi momento, per motivi legati alla tua situazione particolare, ai trattamenti basati sul legittimo interesse (art. 21 GDPR). In quel caso smettiamo di trattare i tuoi dati, a meno che ci siano motivi legittimi cogenti che prevalgono sui tuoi interessi o che i dati servano per difendere un diritto in giudizio.'],
      },
      {
        titolo: '14. Reclamo',
        paragrafi: ['Se ritieni che il trattamento dei tuoi dati violi il GDPR, puoi proporre reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it, Piazza Venezia 11, 00187 Roma) o all’autorità di controllo dello Stato UE in cui vivi o lavori, oppure rivolgerti al giudice.'],
      },
      {
        titolo: '15. Modifiche a questa informativa',
        paragrafi: ['Possiamo aggiornare questa informativa quando cambiano il servizio o la legge. La data in alto indica l’ultima versione. Le modifiche importanti le comunichiamo nell’app o via email.'],
      },
    ],
  };
}

// Il testo della pagina "Eliminazione dell'account" (richiesta da Google Play), diviso in sezioni.
function eliminazione() {
  const { az } = titolare();
  return {
    titolo: 'Eliminazione dell’account',
    aggiornata: '20 ottobre 2026',
    sezioni: [
      {
        titolo: 'Dal sito',
        elenco: [
          'Entra nel sito con il tuo account.',
          'Tocca il cerchio con le tue iniziali in alto a destra e scegli “La mia anagrafica”.',
          'In fondo alla pagina scegli “Elimina account” e conferma con la tua password.',
        ],
        paragrafi: ['Lo stesso account vale per il sito e per l’app: eliminarlo da una parte lo elimina ovunque.'],
      },
      {
        titolo: 'Dall’app',
        elenco: [
          'Apri l’app ed entra con il tuo account.',
          'Tocca l’icona del profilo in alto a destra.',
          'Scegli “Elimina account” e conferma con la tua password.',
        ],
        paragrafi: ['L’account si elimina subito. Se hai una richiesta o un ordine ancora in corso, prima devi aspettare che finisca (o che arrivi la consegna).'],
      },
      {
        titolo: 'Non riesci a entrare nell’app?',
        paragrafi: [
          `Scrivi ${contatto(az)} dall’indirizzo email con cui ti sei registrato, indicando il nome utente e la ragione sociale. Eliminiamo l’account e ti rispondiamo appena fatto.`,
        ],
      },
      {
        titolo: 'Cosa viene cancellato e cosa resta',
        elenco: [
          'Vengono cancellati: referente, email, telefono, PEC o codice SDI, nome utente, password, notifiche e i telefoni collegati alle notifiche. Dopo l’eliminazione non è più possibile entrare.',
          'Restano, per obbligo di legge: ragione sociale, partita IVA, codice fiscale e indirizzo dell’impresa, insieme a ordini, ricevute e pagamenti già emessi, perché fanno parte della contabilità tua e del distributore.',
        ],
      },
    ],
  };
}

module.exports = { privacy, eliminazione };
