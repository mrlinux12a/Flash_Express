// "La mia anagrafica" dell'installatore: i suoi dati, il cambio della password e l'eliminazione dell'account.
const { creaRouter } = require('../base');
const { requireRole } = require('../../middleware/auth');
const { rispondiErrore } = require('../../middleware/errori');
const { passwordValida } = require('../../logica/account/password');
const format = require('../../comune/format');
const utenti = require('../../logica/account/utenti');
const anagrafiche =require('../../logica/account/anagrafiche');
const passwordAccount = require('../../logica/account/password_account');
const modifica = require('../../logica/account/modifica_profilo');
const codiceTelefono = require('../../logica/account/codice_telefono');
const { erroriNuovaPassword } = require('../../logica/account/password');
const { eLocale } = require('../../comune/url_sito');

const account = require('../../logica/account/account');
const ditte = require('../../logica/account/ditte');
const tokenApp = require('../../logica/account/token_app');
const { accessoBloccato, registraAccessoFallito, accessoRiuscito } = require('../../logica/account/limite_login');

const stripePagamenti = require('../../logica/pagamenti/stripe_pagamenti');
const { urlBase } = require('../../comune/url_sito');
const router = creaRouter();

// ---------- Profilo del cliente ----------

// Disegna la pagina "La mia anagrafica": dati dell'impresa, distributore di riferimento, contatti e scheda "Accesso". `extra`: stato (400/429 dopo un
// cambio password andato male) e erroriPassword (aprono la scheda "Accesso").
async function paginaProfilo(req, res, extra = {}) {
  const cliente = await utenti.utentePerId(req.session.user.id);
  const legami = await anagrafiche.legamiDelCliente(cliente.id);
  // Le carte aziendali: null se i pagamenti veri sono spenti (la scheda non compare), 'errore' se Stripe non risponde.
  let carte = null;
  if (stripePagamenti.pagaConStripe()) {
    carte = await stripePagamenti.carteSalvate(cliente.id).catch((e) => {
      console.warn('[stripe] carte non lette: ' + e.message);
      return 'errore';
    });
  }
  res.status(extra.stato || 200).render('cliente/profilo', {
    carte,
    titolo: 'La mia anagrafica',
    cliente,
    legami,
    distributore: anagrafiche.distributoreDiRiferimento(legami),
    tipi: anagrafiche.TIPI_SOGGETTO,
    indirizzoCliente: format.indirizzoCompleto(cliente),
    // Scheda "Accesso": errori del cambio password (aprono il modulo) e messaggio dopo averla cambiata (?ok=password).
    erroriPassword: extra.erroriPassword || {},
    passwordCambiata: !extra.erroriPassword && req.query.ok === 'password',
    // Password iniziale da cambiare (anagrafiche importate, 11/12/2026): la scheda «Accesso» è aperta e lo dice.
    primoAccesso: !!req.session.user.deve_cambiare_password,
    // Modifiche dei dati (12/12/2026): quale scheda è andata male (resta aperta, con l'errore e quello che si era scritto) o è stata salvata.
    modifica: extra.modifica || null,
    salvato: extra.modifica ? '' : String(req.query.ok || ''),
    codice: extra.codice || null,
  });
}

// Mostra la scheda «Account» della barra in basso (11/12/2026, richiesta esplicita): il saluto e, a righe, dove si va da qui (anagrafica, storico,
// password, avvisi, privacy, orari, esci, elimina account). Nessuna lettura in più: nome, referente e ditta di riferimento li prepara già il middleware delle
// viste (res.locals.profiloCliente).
router.get('/account', requireRole('cliente'), (req, res) => {
  res.render('cliente/account', { titolo: 'Account' });
});

// Mostra «Notifiche» (11/12/2026): l'interruttore degli avvisi sul telefono e lo stato della localizzazione. Tutto lo fa lo script della pagina (assets/js): qui
// non si legge niente dal database.
router.get('/account/notifiche', requireRole('cliente'), (req, res) => {
  res.render('cliente/account_notifiche', { titolo: 'Notifiche' });
});

// Mostra «Localizzazione» (11/12/2026, una voce dell'Account a sé): stato e interruttore del permesso della posizione, tutto nello script della pagina.
router.get('/account/localizzazione', requireRole('cliente'), (req, res) => {
  res.render('cliente/account_localizzazione', { titolo: 'Localizzazione' });
});

// Mostra «Lingua» (11/12/2026): per ora solo l'italiano.
router.get('/account/lingua', requireRole('cliente'), (req, res) => {
  res.render('cliente/account_lingua', { titolo: 'Lingua' });
});

// Mostra "La mia anagrafica" (solo lettura).
router.get('/profilo', requireRole('cliente'), (req, res) => paginaProfilo(req, res));

// Manda il titolare alla pagina di Stripe per aggiungere una carta aziendale (un dipendente non arriva qui: src/middleware/auth.js).
router.get('/profilo/carte/nuova', requireRole('cliente'), async (req, res) => {
  try {
    res.redirect(303, await stripePagamenti.paginaNuovaCarta(req.session.user.id, urlBase(req)));
  } catch (e) {
    console.error('[stripe] aggiunta carta non riuscita: ' + e.message);
    res.redirect('/profilo?ok=carta-errore#pagamenti');
  }
});

// Toglie una carta aziendale.
router.post('/profilo/carte/:carta/elimina', requireRole('cliente'), async (req, res) => {
  const esito = await stripePagamenti.togliCarta(req.session.user.id, req.params.carta).then(
    () => 'carta-tolta',
    (e) => {
      console.error('[stripe] carta non tolta: ' + e.message);
      return 'carta-errore';
    }
  );
  res.redirect(303, '/profilo?ok=' + esito + '#pagamenti');
});

// Cambia la password dall'interno (scheda "Accesso"). Stesse regole del banco (src/logica/account/password_account.js): attuale giusta, nuova di 8-72 caratteri e diversa,
// altre sessioni chiuse e accessi dell'app revocati. La password attuale sbagliata conta nel limite dei tentativi del login.
router.post('/profilo/password', requireRole('cliente'), async (req, res) => {
  const chiaveLimite = 'cambio-password:' + String(req.session.user.username || req.session.user.id);
  if (accessoBloccato(req, chiaveLimite)) {
    return paginaProfilo(req, res, { stato: 429, erroriPassword: { attuale: 'Troppi tentativi non riusciti. Riprova tra qualche minuto.' } });
  }
  const esito = await passwordAccount.cambiaPassword(req.session.user.id, req.sessionID, req.body);
  if (!esito.ok) {
    if (esito.passwordSbagliata) registraAccessoFallito(req, chiaveLimite);
    return paginaProfilo(req, res, { stato: 400, erroriPassword: esito.errori });
  }
  accessoRiuscito(req, chiaveLimite);
  // Cambiata la password iniziale: si toglie l'obbligo (la colonna c'è di sicuro, se il segno era acceso) e si entra nel sito.
  if (req.session.user.deve_cambiare_password) {
    await utenti.togliObbligoPassword(req.session.user.id);
    req.session.user = { ...req.session.user, deve_cambiare_password: false };
    return res.redirect('/');
  }
  res.redirect('/profilo?ok=password#accesso');
});

// ---------- Modificare i propri dati ----------

// Salva una scheda dell'anagrafica. `conPassword`: contatti e nome utente la chiedono (con quelli si rientra nell'account).
function rottaModifica(scheda, salva, conPassword) {
  return async (req, res) => {
    const corpo = req.body || {};
    const sbagliata = (stato, errore) => paginaProfilo(req, res, { stato, modifica: { scheda, errore, valori: corpo } });
    if (conPassword) {
      const chiave = 'cambio-password:' + String(req.session.user.username || req.session.user.id);
      if (accessoBloccato(req, chiave)) return sbagliata(429, 'Troppi tentativi non riusciti. Riprova tra qualche minuto.');
      const utente = await utenti.utentePerId(req.session.user.id);
      if (!(await passwordValida(corpo.password, utente))) {
        registraAccessoFallito(req, chiave);
        return sbagliata(400, 'Password non corretta.');
      }
      accessoRiuscito(req, chiave);
    }
    const esito = await salva(req.session.user.id, corpo);
    if (!esito.ok) return sbagliata(400, esito.errore);
    if (scheda !== 'utente') await require('../../logica/account/squadra').risolvi(req.session.user.id, 'impresa'); // il pallino rosso sparisce
    for (const campo of ['username', 'ragione_sociale']) if (esito[campo]) req.session.user = { ...req.session.user, [campo]: esito[campo] };
    res.redirect('/profilo?ok=' + scheda + '#' + scheda);
  };
}

router.post('/profilo/dati', requireRole('cliente'), rottaModifica('dati', modifica.salvaDati, false));
router.post('/profilo/contatti', requireRole('cliente'), rottaModifica('contatti', modifica.salvaContatti, true));
router.post('/profilo/utente', requireRole('cliente'), rottaModifica('utente', modifica.salvaUtente, true));

// "Password dimenticata?": manda il codice al telefono dell'account (src/logica/account/codice_telefono.js).
router.post('/profilo/password/codice', requireRole('cliente'), async (req, res) => {
  const utente = await utenti.utentePerId(req.session.user.id);
  const esito = await codiceTelefono.richiedi(req.session, utente, { locale: eLocale(req) });
  paginaProfilo(req, res, { stato: esito.ok ? 200 : 429, codice: esito });
});

// Con il codice giusto si sceglie la password nuova, senza quella attuale.
router.post('/profilo/password/nuova', requireRole('cliente'), async (req, res) => {
  const corpo = req.body || {};
  const errori = erroriNuovaPassword(corpo.nuova, corpo.ripeti);
  const errore = errori.nuova || errori.ripeti;
  if (errore) return paginaProfilo(req, res, { stato: 400, codice: { ok: true, errore } });
  if (!codiceTelefono.verifica(req.session, req.session.user.id, corpo.codice)) {
    return paginaProfilo(req, res, { stato: 400, codice: { ok: true, errore: 'Codice sbagliato o scaduto. Se serve, chiedine un altro.' } });
  }
  await passwordAccount.scriviNuovaPassword(req.session.user.id, corpo.nuova, req.sessionID);
  if (req.session.user.deve_cambiare_password) {
    await utenti.togliObbligoPassword(req.session.user.id);
    req.session.user = { ...req.session.user, deve_cambiare_password: false };
  }
  res.redirect('/profilo?ok=password#accesso');
});

// ---------- Collaboratori della ditta ----------
// Solo l'account principale (src/logica/account/ditte.js): un collaboratore non ne crea altri.

const AVVISI_COLLABORATORI = { disattivato: 'Account disattivato: non può più entrare.', riattivato: 'Account riattivato.' };

// Lascia passare solo l'account principale della ditta, riletto dal database (req.capo); per gli altri la pagina non esiste.
async function soloPrincipale(req, res, next) {
  const capo = await ditte.principale(req.session.user.id);
  if (!capo) return rispondiErrore(req, res, 404);
  req.capo = capo;
  next();
}
router.use('/profilo/collaboratori', requireRole('cliente'), soloPrincipale);

// Disegna la pagina dei collaboratori. `credenziali`: nome utente e password appena generati, che si vedono solo in questa risposta (mai in cache).
async function paginaCollaboratori(req, res, { stato = 200, errori = {}, valori = {}, credenziali = null } = {}) {
  const elenco = await ditte.collaboratori(req.capo.id);
  res.set('Cache-Control', 'no-store');
  res.status(stato).render('cliente/collaboratori', {
    titolo: 'Collaboratori', ditta: req.capo.ragione_sociale, elenco, errori, valori, credenziali,
    avviso: (req.method === 'GET' && Object.hasOwn(AVVISI_COLLABORATORI, req.query.ok || '') && AVVISI_COLLABORATORI[req.query.ok]) || '',
  });
}

// Mostra i collaboratori e il modulo per aggiungerne uno.
router.get('/profilo/collaboratori', (req, res) => paginaCollaboratori(req, res));

// Crea un collaboratore e ne mostra l'accesso, una volta sola.
router.post('/profilo/collaboratori', async (req, res) => {
  const esito = await ditte.creaCollaboratore(req.capo, req.body);
  if (esito.errori) return paginaCollaboratori(req, res, { stato: 400, errori: esito.errori, valori: esito.valori });
  return paginaCollaboratori(req, res, { credenziali: esito });
});

// Genera una password nuova per un collaboratore che l'ha persa.
router.post('/profilo/collaboratori/:id/password', async (req, res) => {
  const credenziali = await ditte.nuovaPasswordCollaboratore(req.capo.id, req.params.id);
  if (!credenziali) return rispondiErrore(req, res, 404);
  return paginaCollaboratori(req, res, { credenziali });
});

// Spegne o riaccende l'account di un collaboratore.
for (const [azione, attivo, avviso] of [['disattiva', false, 'disattivato'], ['riattiva', true, 'riattivato']]) {
  router.post('/profilo/collaboratori/:id/' + azione, async (req, res) => {
    if (!(await ditte.impostaAttivo(req.capo.id, req.params.id, attivo))) return rispondiErrore(req, res, 404);
    res.redirect('/profilo/collaboratori?ok=' + avviso);
  });
}

// ---------- Eliminare l'account ----------

// Disegna la pagina "Elimina account" (src/logica/account/account.js, lo stesso dell'app): spiega cosa succede e chiede la password. Si anonimizza e si disattiva, non si
// cancella (ordini e ricevute restano). Se c'è qualcosa in corso la pagina lo dice subito e il pulsante non c'è.
async function paginaEliminaAccount(req, res, extra = {}) {
  const corso = await account.attivitaInCorso(req.session.user.id);
  res.status(extra.stato || 200).render('cliente/profilo_elimina', {
    titolo: 'Elimina account',
    corso,
    inCorso: !!(corso.richieste || corso.ordini || corso.pagamenti),
    errore: extra.errore || '',
  });
}

// Mostra la pagina "Elimina account".
router.get('/profilo/elimina', requireRole('cliente'), (req, res) => paginaEliminaAccount(req, res));

// Elimina l'account (dopo aver controllato la password): lo anonimizza e lo disattiva, chiude la sessione e porta al login. Se c'è una richiesta in attesa,
// un ordine in consegna o un pagamento a metà risponde 409 e non fa niente.
router.post('/profilo/elimina', requireRole('cliente'), async (req, res) => {
  const username = String(req.session.user.username || '');
  if (accessoBloccato(req, username)) {
    return paginaEliminaAccount(req, res, { stato: 429, errore: 'Troppi tentativi non riusciti. Riprova tra qualche minuto.' });
  }
  const utente = await utenti.utentePerId(req.session.user.id);
  if (!(await passwordValida(req.body.password, utente))) {
    registraAccessoFallito(req, username);
    return paginaEliminaAccount(req, res, { stato: 400, errore: 'Password non corretta.' });
  }
  accessoRiuscito(req, username);
  try {
    await account.eliminaAccount(utente);
  } catch (e) {
    if (!(e instanceof account.AccountNonEliminabile)) throw e;
    return paginaEliminaAccount(req, res, { stato: 409, errore: e.messaggioCliente });
  }
  tokenApp.dimenticaUtente(utente.id);
  // L'account non esiste più: anche la sessione di questa scheda (le altre le ha già tolte eliminaAccount).
  req.session.destroy(() => res.redirect('/login?avviso=eliminato'));
});

module.exports = router;
