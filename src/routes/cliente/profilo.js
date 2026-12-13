// "La mia anagrafica" dell'installatore: i suoi dati, il cambio della password e l'eliminazione dell'account.
const { creaRouter } = require('../base');
const { requireRole } = require('../../middleware/auth');
const { rispondiErrore } = require('../../middleware/errori');
const { passwordValida } = require('../../logica/account/password');
const format = require('../../comune/format');
const utenti = require('../../logica/account/utenti');
const anagrafiche =require('../../logica/account/anagrafiche');
const passwordAccount = require('../../logica/account/password_account');
const account = require('../../logica/account/account');
const ditte = require('../../logica/account/ditte');
const tokenApp = require('../../logica/account/token_app');
const { accessoBloccato, registraAccessoFallito, accessoRiuscito } = require('../../logica/account/limite_login');

const router = creaRouter();

// ---------- Profilo del cliente ----------

// Disegna la pagina "La mia anagrafica": dati dell'impresa, distributore di riferimento, contatti e scheda "Accesso". `extra`: stato (400/429 dopo un
// cambio password andato male) e erroriPassword (aprono la scheda "Accesso").
async function paginaProfilo(req, res, extra = {}) {
  const cliente = await utenti.utentePerId(req.session.user.id);
  const legami = await anagrafiche.legamiDelCliente(cliente.id);
  res.status(extra.stato || 200).render('cliente/profilo', {
    titolo: 'La mia anagrafica',
    cliente,
    legami,
    distributore: anagrafiche.distributoreDiRiferimento(legami),
    tipi: anagrafiche.TIPI_SOGGETTO,
    indirizzoCliente: format.indirizzoCompleto(cliente),
    // Scheda "Accesso": errori del cambio password (aprono il modulo) e messaggio dopo averla cambiata (?ok=password).
    erroriPassword: extra.erroriPassword || {},
    passwordCambiata: !extra.erroriPassword && req.query.ok === 'password',
  });
}

// Mostra "La mia anagrafica" (solo lettura).
router.get('/profilo', requireRole('cliente'), (req, res) => paginaProfilo(req, res));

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
