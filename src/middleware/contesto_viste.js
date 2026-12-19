// Prepara, a ogni richiesta, tutto quello che le pagine (EJS) trovano già pronto: chi è collegato, le funzioni per scrivere importi e date, le icone, il
// numero di pezzi nel carrello, le notifiche non lette e, per banco e installatore, i dati della barra in basso.
const pricing = require('../logica/pagamenti/pricing');
const format = require('../comune/format');
const icone = require('../comune/icone');
const notifiche = require('../logica/notifiche/notifiche');
const geo = require('../logica/ordini/geo');
const anagrafiche = require('../logica/account/anagrafiche');
const flusso = require('../logica/ordini/flusso_cliente');
const webPush = require('../logica/notifiche/web_push');
const { TESTO_DISPONIBILITA } = require('../logica/catalogo/prodotto_json');
const { contaCarrello, caricaCarrello, statoSincronia } = require('../logica/ordini/carrello_sessione');
const { letturaBanco, intestazioneBanco } = require('../logica/banco/banco');
const { temaDaCookie } = require('../comune/tema_banco');
const { logoDitta } = require('../comune/logo_ditta');

// Il logo della ditta (public/img/ditte/<nome>.png, src/comune/logo_ditta.js) al posto dell'icona del negozio, ovunque si nomina un distributore
// (11/12/2026, richiesta esplicita: «ovunque vedi Borea aggiungi il loro logo»). `classe` è quella dell'icona che sostituisce (una costante della vista);
// senza file resta l'icona del negozio, con la stessa classe.
function logoOIcona(nomeDitta, classe) {
  const url = logoDitta(nomeDitta || '');
  const cl = String(classe || '').replace(/[^a-z0-9 _-]/gi, '');
  if (url) return '<img class="' + cl + ' logo-ditta" src="' + url + '" alt="" width="40" height="40" loading="lazy" decoding="async">';
  return '<span class="' + cl + '" aria-hidden="true">' + icone.iconaNegozio + '</span>';
}

// Rende disponibili utente, funzioni di aiuto e contatori a tutte le viste (res.locals). Una pagina non deve mai rompersi perché una di queste letture
// è fallita: gli errori si scrivono nel log e la parte relativa resta vuota.
async function contestoViste(req, res, next) {
  res.locals.currentUser = req.session.user || null;
  res.locals.euro = pricing.euro;
  res.locals.fmt = format;
  res.locals.logoOIcona = logoOIcona;
  Object.assign(res.locals, icone);
  res.locals.testoDisponibilita = TESTO_DISPONIBILITA;

  const utente = req.session.user;
  // Le chiamate /api/… rispondono in JSON e non disegnano la barra: contatori delle notifiche e posizione servono solo alle pagine (velocità,
  // 18/12/2026: le pagine aperte chiamano /api/… ogni pochi secondi, e ogni chiamata rifaceva anche queste letture). Carrello e contatori del banco
  // restano: li usano /api/carrello… e /api/distributore/novita.
  const perPagina = !req.path.startsWith('/api/');
  // Nessuna di queste dipende dal risultato di un'altra: prima giravano una dopo l'altra (fino a una decina di query in sequenza, anche per un cliente
  // senza nulla da mostrare), sommando la latenza di ognuna invece di pagare solo quella della più lenta.
  const [, contiNonLette, geoStato, letturaContatori, statoOrdini, profiloCliente, bancoTesta, richiesteDipendenti] =
    await Promise.all([
      // Il carrello dal database (src/logica/ordini/carrello_sessione.js): quello che si è messo da un altro dispositivo si ritrova qui. Non lancia mai.
      caricaCarrello(req),
      // Campanella e badge di "Stato ordini" con una lettura sola (prima tre).
      utente && perPagina ? notifiche.contatoriNonLette(utente.id) : Promise.resolve({ tutte: 0, ordini: 0, richieste: 0 }),
      utente && perPagina ? geo.statoUtente(utente.id) : Promise.resolve({ consenso: false }),
      utente && utente.ruolo === 'distributore' && utente.distributor_id
        ? letturaBanco(utente.distributor_id)
        : Promise.resolve(null),
      // Icona dinamica "Stato ordini" (partials/cliente/nav_ordini.ejs): solo per il cliente e solo per le pagine, non per le API dell'app. Un errore qui non
      // deve mai rompere la pagina, ma va scritto nel log: se lo si ingoia in silenzio l'icona resta quella di prima e nessuno capisce perché.
      utente && utente.ruolo === 'cliente' && !req.path.startsWith('/api/')
        ? flusso.statoIconaOrdini(utente.id).catch((err) => {
            console.error('[nav] icona Stato ordini non calcolata:', err.message);
            return null;
          })
        : Promise.resolve(null),
      // Menu del profilo nell'appbar del cliente (partials/comune/appbar.ejs): referente e distributore di riferimento. Come sopra, un errore non rompe la
      // pagina: il menu mostra solo la ragione sociale.
      utente && utente.ruolo === 'cliente' && !req.path.startsWith('/api/')
        ? anagrafiche.intestazioneCliente(utente.id).catch((err) => {
            console.error('[appbar] intestazione del profilo non letta:', err.message);
            return null;
          })
        : Promise.resolve(null),
      // Intestazione del banco, uguale su tutte le sue pagine. Come sopra: un errore non rompe la pagina (la barra mostra allora il nome dell'utente
      // al posto di ditta e filiale).
      utente && utente.ruolo === 'distributore' && utente.distributor_id && !req.path.startsWith('/api/')
        ? intestazioneBanco(utente.distributor_id).catch((err) => {
            console.error('[banco] intestazione non letta:', err.message);
            return null;
          })
        : Promise.resolve(null),
      // Richieste di modifica dei dipendenti ancora aperte (solo per il titolare): accendono il pallino rosso (barra, Account, La mia squadra, anagrafica,
      // home). Prima si leggevano dopo tutte le altre, un giro in più a ogni pagina.
      utente && utente.ruolo === 'cliente' && !utente.membro && perPagina
        ? require('../logica/account/squadra').richieste(utente.id).catch(() => [])
        : Promise.resolve([]),
    ]);

  // Sincronia fra dispositivi (19/12/2026): ragione sociale e nome utente stanno nella sessione di ognuno dal giorno dell'accesso, e una modifica fatta da
  // un altro dispositivo (o dall'amministrazione) aggiornava solo la sessione di quello. L'intestazione appena letta ha i dati veri: se sono cambiati si
  // riscrivono nella sessione (che si salva da sola a fine richiesta). Il nome utente di un dipendente è il suo, non quello dell'impresa: resta com'è.
  if (utente && utente.ruolo === 'cliente' && profiloCliente) {
    const aggiornato = {};
    if (profiloCliente.ragione_sociale && profiloCliente.ragione_sociale !== utente.ragione_sociale) aggiornato.ragione_sociale = profiloCliente.ragione_sociale;
    if (!utente.membro && profiloCliente.username && profiloCliente.username !== utente.username) aggiornato.username = profiloCliente.username;
    if (Object.keys(aggiornato).length) {
      req.session.user = { ...utente, ...aggiornato };
      res.locals.currentUser = req.session.user;
    }
  }

  // Il prezzo di un articolo che vede l'installatore (catalogo, categoria, ricerca, varianti, carrello) è il PREZZO DEL BANCO: listino meno lo sconto
  // del banco, senza il 10% di servizio, che sta solo nella voce "Servizio" del riepilogo (vedi pricing.dividiTotale). Funzione pura (niente DB): i
  // template EJS non possono fare "await". `totaleRigaBanco` è prezzo × quantità arrotondato come `subtotale` dell'ordine.
  res.locals.prezzoBanco = (riga) => pricing.prezzoNetto(riga);
  res.locals.totaleRigaBanco = (riga, quantita) => pricing.round2(pricing.prezzoNetto(riga) * quantita);
  // Gli ordini creati prima delle offerte per distributore non hanno l'IVA calcolata.
  res.locals.totaleOrdine = (o) => (o.totale_ivato > 0 ? o.totale_ivato : o.totale_finale);
  res.locals.carrelloPezzi = contaCarrello(req);
  // Per il <meta name="carrello-sincronia"> di partials/comune/app_head.ejs: la pagina capisce da sé se il carrello cambia su un altro dispositivo.
  res.locals.carrelloSincronia = utente && utente.ruolo === 'cliente' ? statoSincronia(req) : null;
  res.locals.notificheNonLette = contiNonLette.tutte;
  // Il tab "Stato ordini" segue tutta la pipeline del cliente (richiesta -> offerte -> ordine), non solo gli ordini veri e propri: il badge conta le
  // notifiche non lette di entrambe le categorie, altrimenti una conferma disponibilità (categoria "richieste") non farebbe comparire nulla.
  // Solo per il cliente, come prima.
  res.locals.ordiniNonLetti = utente && utente.ruolo === 'cliente' ? contiNonLette.ordini + contiNonLette.richieste : 0;
  res.locals.statoOrdini = statoOrdini;
  res.locals.profiloCliente = profiloCliente;
  res.locals.richiesteDipendenti = richiesteDipendenti;
  res.locals.bancoTesta = bancoTesta;
  res.locals.percorso = req.path; // la voce attiva dell'intestazione del banco si sceglie da qui
  // Aspetto delle pagine del banco (src/comune/tema_banco.js): «sobrio» o «vivace», dal cookie del browser. Le viste lo scrivono sul tag <html>
  // (`data-aspetto-banco`, già pronto in attrTemaBanco) e i pezzi 20-22 di assets/css ci si appoggiano. Per gli altri ruoli resta vuoto.
  res.locals.temaBanco = utente && utente.ruolo === 'distributore' ? temaDaCookie(req.headers.cookie) : '';
  res.locals.attrTemaBanco = res.locals.temaBanco ? ' data-aspetto-banco="' + res.locals.temaBanco + '"' : '';
  // Notifiche ad app chiusa (src/logica/notifiche/web_push.js): la chiave pubblica con cui il browser si iscrive (vuota = le push sono spente) e l'iscrizione che il
  // server già ha per QUESTA sessione. Le legge assets/js dai <meta> di partials/comune/app_head.ejs: se l'iscrizione del browser è un'altra (primo
  // accesso, nuovo login, uscita e rientro) la manda di nuovo; senza questo confronto servirebbe una chiamata a ogni pagina.
  res.locals.pushChiave = utente ? webPush.chiavePubblica() : '';
  res.locals.pushEndpoint = (req.session && req.session.pushEndpoint) || '';
  res.locals.geo = geoStato;
  // I contatori del banco servono alla barra di navigazione di tutte le pagine distributore.
  res.locals.contatori = letturaContatori ? letturaContatori.contatori : null;
  // Quanto manca alla prima richiesta da confermare (null se non ce n'è): la striscia sotto l'intestazione del banco.
  res.locals.primaScadeSec = letturaContatori ? letturaContatori.primaScadeSec : null;
  // Pagine e risposte dell'app sono dati di chi è collegato: il browser (o un proxy davanti alla VPS) non deve riproporre una copia vecchia, altrimenti
  // richieste e ordini nuovi non si vedono finché non si forza il refresh. Con ETag il ricontrollo costa poco.
  // `no-store` in più: dopo il logout il tasto «indietro» di Android (cache avanti/indietro) non deve riaprire la copia della pagina da collegato, nemmeno per un attimo.
  res.set('Cache-Control', 'private, no-cache, no-store');
  next();
}

module.exports = { contestoViste };
