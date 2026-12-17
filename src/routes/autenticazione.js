// Entrare, uscire, registrarsi e recuperare la password: le pagine che si vedono prima di essere "dentro" il sito (e le due pagine pubbliche richieste da
// Google Play).
const { creaRouter } = require('./base');
const { requireRole } = require('../middleware/auth');
const { passwordValida } = require('../logica/account/password');
const utenti = require('../logica/account/utenti');
const squadra = require('../logica/account/squadra');
const corrieri = require('../logica/account/corrieri');
const consegneCorrieri = require('../logica/corrieri/consegne');
const anagrafiche = require('../logica/account/anagrafiche');
const ditte = require('../logica/account/ditte');
const recuperoPassword = require('../logica/account/recupero_password');
const webPush = require('../logica/notifiche/web_push');
const testiLegali = require('../comune/testi_legali');
const { accessoBloccato, registraAccessoFallito, accessoRiuscito, iscrizioneBloccata, registraIscrizione, recuperoBloccato, registraRecupero } = require('../logica/account/limite_login');
const { avviaSessione } = require('../logica/account/sessione_utente');
const { eLocale, urlPerEmail } = require('../comune/url_sito');
const limiti = require('../middleware/limiti');
const comuni = require('../logica/account/comuni');
const vie = require('../logica/ordini/vie');

const router = creaRouter();

// ---------- Home / Login ----------

// L'indirizzo "/": manda ognuno alla sua pagina di partenza (l'installatore al catalogo, il banco alla sua bacheca, l'agente all'elenco ordini, il corriere alla
// sua area). Chi non è
// collegato trova la pagina pubblica del servizio (views/auth/landing.ejs, spiegata in docs/landing.md), con i pulsanti per accedere e registrarsi.
router.get('/', async (req, res) => {
  if (!req.session.user) return res.render('auth/landing');
  if (req.session.user.ruolo === 'agente') return res.redirect('/agente/ordini');
  if (req.session.user.ruolo === 'distributore') return res.redirect('/distributore');
  if (req.session.user.ruolo === corrieri.RUOLO_CORRIERE) return res.redirect('/corriere');
  return res.redirect('/home');
});

// Le frasi che il login può mostrare dopo un passaggio altrove (?avviso=...): solo queste, scelte da noi (mai testo preso dall'indirizzo).
const AVVISI_LOGIN = {
  password: 'Password cambiata. Accedi con quella nuova.',
  eliminato: 'Account eliminato. Grazie per aver usato Flash Delivery.',
};

// Il profilo con cui si entra o si recupera la password: 'corriere' solo se lo dice il modulo (campo `profilo`) o l'indirizzo (?profilo=corriere), altrimenti
// 'installatore' (che vale anche per banco e agente: entrano tutti con il nome utente).
function profiloDa(valore) {
  return valore === 'corriere' || valore === 'distributore' ? valore : 'installatore';
}

// Disegna la pagina di accesso con lo stato giusto. `profilo` decide quale dei due moduli è aperto (l'altro c'è ma è nascosto, e lo script li scambia senza
// ricaricare); `email` riempie di nuovo il campo del corriere dopo un errore.
function mostraLogin(res, { stato = 200, profilo = 'installatore', errore = null, avviso = '', email = '', username = '' } = {}) {
  return res.status(stato).render('auth/login', { titolo: 'Accedi', errore, avviso, scheda: 'accedi', profilo, email, username });
}

// Mostra la pagina di accesso, con il selettore «Installatore | Corriere» in cima. Chi è già collegato va alla sua pagina.
router.get('/login', async (req, res) => {
  if (req.session.user) return res.redirect('/');
  mostraLogin(res, { profilo: profiloDa(req.query.profilo), avviso: AVVISI_LOGIN[req.query.avviso] || '' });
});

// Controlla le credenziali e, se sono giuste, apre la sessione. L'installatore (e il banco, e l'agente) entra con il nome utente, il corriere con l'email
// (campo `profilo=corriere`). Con credenziali sbagliate risponde 401 e conta il tentativo (dopo troppi tentativi risponde 429 per qualche minuto). Se la
// password è giusta ma l'account è dell'altro tipo lo dice: solo dopo aver controllato la password, altrimenti la risposta direbbe a chiunque chi è iscritto.
router.post('/login', limiti.accesso, async (req, res) => {
  if (profiloDa(req.body.profilo) === 'corriere') return accessoCorriere(req, res);

  // Uno spazio digitato per sbaglio (specie a fine nome, su telefono con autocorrezione) non deve far fallire l'accesso: il nome utente si confronta
  // sempre già "ripulito". Un nome utente reale è corto: il taglio evita chiavi enormi nel contatore dei tentativi.
  const username = String(req.body.username || '').trim().slice(0, 100);

  if (accessoBloccato(req, username)) {
    return mostraLogin(res, { stato: 429, profilo: profiloDa(req.body.profilo), username, errore: 'Troppi tentativi non riusciti. Riprova tra qualche minuto.' });
  }

  const user = await utenti.utenteAttivoPerUsername(username);
  if (!(await passwordValida(req.body.password, user))) {
    // Non è un account dell'impresa: può essere quello di un suo dipendente.
    const dip = profiloDa(req.body.profilo) === 'installatore' ? await squadra.accesso(username, req.body.password) : null;
    if (dip) {
      accessoRiuscito(req, username);
      const i = dip.impresa;
      await avviaSessione(req, {
        id: i.id, ruolo: 'cliente', username: dip.membro.username, ragione_sociale: i.ragione_sociale, zona: i.zona, distributor_id: i.distributor_id,
        deve_cambiare_password: false, membro: dip.membro,
      });
      return res.redirect('/');
    }
    registraAccessoFallito(req, username);
    return mostraLogin(res, { stato: 401, profilo: profiloDa(req.body.profilo), username, errore: 'Credenziali non valide.' });
  }
  accessoRiuscito(req, username);
  // Il supervisore dei corrieri usa solo l'app; il corriere ha il suo lato della pagina (con l'email).
  if (corrieri.eSoloApp(user.ruolo)) return mostraLogin(res, { stato: 403, errore: 'Gli account del supervisore si usano dall’app.' });
  if (user.ruolo === corrieri.RUOLO_CORRIERE) return mostraLogin(res, { stato: 403, errore: 'Questo account non è un account installatore.' });
  // I titolari entrano solo dall'indirizzo dell'area admin (docs/piano-admin.md): qui sono un account come un altro che non è un installatore.
  if (user.ruolo === 'admin') return mostraLogin(res, { stato: 403, errore: 'Questo account non è un account installatore.' });
  await avviaSessione(req, {
    id: user.id,
    ruolo: user.ruolo,
    username: user.username,
    ragione_sociale: user.ragione_sociale,
    zona: user.zona,
    distributor_id: user.distributor_id,
    // Solo per gli installatori: src/middleware/primo_accesso.js li porta a scegliere la password.
    ...(user.ruolo === 'cliente' && ditte.deveScegliere(user) ? { deve_cambiare_password: true } : {}),
  });
  // Con la password iniziale data da noi (anagrafiche importate, ditte registrate dal pannello admin, collaboratori) da qui src/middleware/primo_accesso.js
  // porta a /primo-accesso.
  res.redirect('/');
});

// Il lato «Corriere» dell'accesso: email e password, gli stessi contatori di tentativi e gli stessi messaggi dell'API dell'app (src/routes/api_v1/corrieri.js).
async function accessoCorriere(req, res) {
  const email = corrieri.normalizzaEmail(req.body.email).slice(0, 200);
  const errore = (stato, testo) => mostraLogin(res, { stato, profilo: 'corriere', errore: testo, email });

  if (accessoBloccato(req, email)) return errore(429, 'Troppi tentativi non riusciti. Riprova tra qualche minuto.');
  const utente = await corrieri.utenteDaEmail(email);
  if (!(await passwordValida(req.body.password, utente))) {
    registraAccessoFallito(req, email);
    return errore(401, 'Credenziali non valide.');
  }
  accessoRiuscito(req, email);
  if (corrieri.eSoloApp(utente.ruolo)) return errore(403, 'Gli account del supervisore si usano dall’app.');
  if (utente.ruolo !== corrieri.RUOLO_CORRIERE) return errore(403, 'Questo account non è un account corriere.');
  await avviaSessioneCorriere(req, utente);
  res.redirect('/corriere');
}

// Apre la sessione di un corriere (dopo l'accesso o la registrazione). Non ha zona né banco: il nome che mostrano le pagine è «Nome Cognome».
function avviaSessioneCorriere(req, utente) {
  return avviaSessione(req, {
    id: utente.id,
    ruolo: corrieri.RUOLO_CORRIERE,
    username: utente.username,
    ragione_sociale: utente.ragione_sociale,
    zona: null,
    distributor_id: null,
  });
}

// ---------- Primo accesso con una password generata ----------
// Ditte registrate dal pannello admin e collaboratori creati dal loro capo (src/logica/account/ditte.js): la password va scelta, il nome utente si può cambiare.

// Disegna la pagina della scelta, vuota o con gli errori (le password non si ripropongono).
function mostraPrimoAccesso(req, res, { stato = 200, errori = {}, username = req.session.user.username } = {}) {
  res.set('Cache-Control', 'no-store');
  return res.status(stato).render('auth/primo_accesso', { errori, username });
}

// Mostra la scelta della password; chi l'ha già fatta va alla sua pagina.
router.get('/primo-accesso', requireRole('cliente'), (req, res) => {
  if (!req.session.user.deve_cambiare_password) return res.redirect('/');
  mostraPrimoAccesso(req, res);
});

// Salva la password scelta (e il nome utente, se cambiato) e apre il sito. Se la scelta è già stata fatta altrove si rifà l'accesso.
router.post('/primo-accesso', requireRole('cliente'), limiti.accesso, async (req, res) => {
  if (!req.session.user.deve_cambiare_password) return res.redirect('/');
  const esito = await ditte.primoAccesso(req.session.user.id, req.sessionID, req.body);
  if (esito.scaduto) return req.session.destroy(() => res.redirect('/login'));
  if (!esito.ok) {
    const scritto = typeof req.body.username === 'string' ? req.body.username.slice(0, 100) : undefined;
    return mostraPrimoAccesso(req, res, { stato: 400, errori: esito.errori, username: scritto });
  }
  const { deve_cambiare_password: _fatto, ...utente } = req.session.user;
  req.session.user = { ...utente, username: esito.username };
  res.redirect('/');
});

// Esce: toglie la sessione e riporta al login.
router.post('/logout', async (req, res) => {
  // Chi esce non deve più ricevere le notifiche di questo account su questo telefono o computer (se poi entra qualcun altro, l'iscrizione passa a lui).
  const utenteUscente = req.session.user;
  if (utenteUscente && req.session.pushEndpoint) await webPush.rimuovi(req.session.pushEndpoint, utenteUscente.id).catch(() => {});
  // Un corriere che esce non è più raggiungibile: «Sei disponibile» si spegne da solo, come nell'app (rientrando lo riaccende lui). Non lancia mai.
  if (utenteUscente && utenteUscente.ruolo === corrieri.RUOLO_CORRIERE) await consegneCorrieri.esciDalServizio(utenteUscente.id);
  // Come nell'app, chi esce ritrova il suo lato dell'accesso: il corriere quello con l'email.
  const eraCorriere = !!utenteUscente && utenteUscente.ruolo === corrieri.RUOLO_CORRIERE;
  req.session.destroy(() => res.redirect(eraCorriere ? '/login?profilo=corriere' : '/login'));
});

// ---------- Recupero della password (installatore e corriere) ----------
// "Password dimenticata?": nome utente o email -> email con un link valido un'ora (src/logica/account/recupero_password.js). La risposta è sempre la stessa, che l'account
// esista o no, e l'invio non si aspetta. Il link usa APP_URL (mai l'intestazione Host, che la scrive chi chiama: un link verso un sito altrui farebbe
// rubare il codice); senza APP_URL vale solo in locale.

// Con ?profilo=corriere (o il campo `profilo` del modulo) si recuperano solo gli account corriere, con l'email: come nell'app.

// Mostra il modulo "Password dimenticata?".
router.get('/password-dimenticata', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('auth/password_dimenticata', { stato: 'modulo', identificativo: '', profilo: profiloDa(req.query.profilo) });
});

// Riceve il nome utente (o l'email) e manda il link per scegliere una nuova password. Risponde sempre allo stesso modo, anche se l'account non esiste.
router.post('/password-dimenticata', limiti.accesso, async (req, res) => {
  if (req.session.user) return res.redirect('/');
  const profilo = profiloDa(req.body.profilo);
  const identificativo = typeof req.body.identificativo === 'string' ? req.body.identificativo.trim().slice(0, 200) : '';
  if (!identificativo) {
    const errore = profilo === 'corriere' ? 'Scrivi la tua email.' : 'Scrivi il tuo nome utente o la tua email.';
    return res.status(400).render('auth/password_dimenticata', { stato: 'modulo', errore, identificativo: '', profilo });
  }
  if (recuperoBloccato(req, identificativo)) return res.status(429).render('auth/password_dimenticata', { stato: 'troppe', profilo });
  registraRecupero(req, identificativo);
  // Dal 12/12/2026 anche il distributore (il banco) recupera la password da qui.
  const ruolo = profilo === 'corriere' ? corrieri.RUOLO_CORRIERE : profilo === 'distributore' ? 'distributore' : 'cliente';
  const esito = await recuperoPassword.richiedi(identificativo, { baseUrl: urlPerEmail(req), ruolo });
  // Non si aspetta l'invio (nemmeno il tempo di risposta deve dire se l'account c'è). In locale, se l'email non è partita (niente SMTP), il link si scrive
  // nel log del server: serve a provare senza posta. Mai su un indirizzo pubblico: nel log finirebbe un link che apre un account.
  esito.consegne.then((consegne) => {
    if (!eLocale(req)) return;
    for (const c of consegne) if (!c.inviata && c.link) console.log('[recupero password] (solo in locale) link per ' + c.username + ': ' + c.link);
  });
  res.render('auth/password_dimenticata', { stato: 'inviata', minutiValidita: recuperoPassword.VALIDITA_MIN, profilo });
});

// Il link dell'email: se è ancora buono mostra il modulo per scegliere la nuova password, altrimenti propone di chiederne uno nuovo (410).
router.get('/reimposta-password/:codice', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const accountLink = await recuperoPassword.accountDaCodice(req.params.codice);
  if (!accountLink) return res.status(410).render('auth/password_reimposta', { stato: 'nonvalido' });
  res.render('auth/password_reimposta', { stato: 'modulo', username: accountLink.username, codice: req.params.codice, errori: {} });
});

// Salva la nuova password scelta dal link dell'email. Se i campi non vanno ripropone il modulo senza bruciare il link; a buon fine porta al login.
router.post('/reimposta-password/:codice', limiti.accesso, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const esito = await recuperoPassword.reimposta(req.params.codice, req.body);
  if (esito.nonValido) return res.status(410).render('auth/password_reimposta', { stato: 'nonvalido' });
  if (!esito.ok) {
    const accountLink = await recuperoPassword.accountDaCodice(req.params.codice);
    if (!accountLink) return res.status(410).render('auth/password_reimposta', { stato: 'nonvalido' });
    return res.status(400).render('auth/password_reimposta', { stato: 'modulo', username: accountLink.username, codice: req.params.codice, errori: esito.errori });
  }
  await ditte.passwordScelta(esito.id);
  // Il nome utente di un corriere è la sua email (un installatore non ha mai la chiocciola): torna al suo lato dell'accesso.
  res.redirect('/login?avviso=password' + (String(esito.username || '').includes('@') ? '&profilo=corriere' : ''));
});

// ---------- Pagine pubbliche (Google Play) ----------

// Pagine pubbliche richieste da Google Play per l'app (src/comune/testi_legali.js). Senza accesso.

// Mostra l'informativa sulla privacy. Aperta dalla pagina di pagamento (?da=/pagamento/12), il link in alto torna lì («← Ordine», 12/12/2026), non
// alla home. `da` vale solo se è proprio una pagina di pagamento: nessun altro indirizzo entra nel link.
router.get('/privacy', (req, res) => {
  const da = /^\/pagamento\/\d+$/.test(String(req.query.da || '')) ? String(req.query.da) : '';
  res.render('comune/legale', { pagina: testiLegali.privacy(), tornaOrdine: da });
});

// Mostra come eliminare il proprio account.
router.get('/elimina-account', (req, res) => res.render('comune/legale', { pagina: testiLegali.eliminazione() }));

// ---------- Registrazione cliente ----------

// I comuni italiani che somigliano a ?q= (campo «Città» della registrazione, 11/12/2026): al massimo 8, con provincia e CAP. Pubblica (chi si registra
// non è collegato), con lo stesso limite delle ricerche del catalogo.
router.get('/api/comuni', limiti.ricerca, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : '';
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ comuni: comuni.cerca(q) });
});

// Le vie che somigliano a ?q= (12/12/2026): per ogni campo dove si scrive un indirizzo (sede legale, consegna). ?lat=&lng= (facoltativi) mettono
// prima le vie vicine. Pubblica come /api/comuni (chi si registra non è collegato), con lo stesso limite delle ricerche.
router.get('/api/vie', limiti.ricerca, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  res.set('Cache-Control', 'private, max-age=600');
  res.json({ vie: await vie.cerca(q, { lat: Number(req.query.lat), lng: Number(req.query.lng) }) });
});

// Il CAP di una via di Genova con il civico (12/12/2026): ?via=&civico=&citta=. Risponde { cap } ('' se la via non è in tabella, la città non è
// Genova o il CAP dipende da un civico che manca). Lo chiede lo script dei campi indirizzo quando si scrive o si cambia il civico.
router.get('/api/cap-via', limiti.ricerca, (req, res) => {
  const testo = (v) => (typeof v === 'string' ? v.slice(0, 160) : '');
  const capGenova = require('../logica/ordini/cap_genova');
  const cap = capGenova.eGenova(testo(req.query.citta)) ? capGenova.capPerVia(testo(req.query.via), testo(req.query.civico)) : '';
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ cap });
});

// Mostra il modulo di registrazione. La pagina ha tre passi (uno script li mostra uno alla volta) ma è un unico modulo. Il distributore non si sceglie:
// ogni nuovo cliente è collegato a quello predefinito (anagrafiche.distributoriPredefiniti).
router.get('/registrati', async (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('auth/registrati', {
    titolo: 'Registra la tua impresa',
    tipi: anagrafiche.TIPI_SOGGETTO,
    dati: {},
    errori: [],
    campiErrore: [],
    passo: 1,
  });
});

// Registra una nuova impresa: controlla i dati, crea l'account, lo collega al distributore predefinito e lo fa entrare. Con dati sbagliati ripropone il
// modulo com'è stato compilato (le password no), aperto sul primo passo che ha un campo sbagliato.
router.post('/registrati', limiti.accesso, async (req, res) => {
  const mostraErrori = (errori) =>
    res.status(400).render('auth/registrati', {
      titolo: 'Registra la tua impresa',
      tipi: anagrafiche.TIPI_SOGGETTO,
      dati: req.body,
      errori: errori.map((e) => e.testo),
      campiErrore: errori.flatMap((e) => e.campi),
      passo: anagrafiche.primoPassoConErrori(errori),
    });

  // La registrazione è aperta a tutti e ogni iscrizione costa un hash bcrypt e una riga di anagrafica approvata da sola: senza un limite per indirizzo
  // un ciclo di richieste riempiva il database di clienti finti.
  if (iscrizioneBloccata(req)) {
    return res.status(429).render('comune/errore', {
      titolo: 'Troppe registrazioni',
      messaggio: 'Da questo indirizzo sono state fatte troppe registrazioni. Riprova più tardi, o contattaci se sei un nuovo cliente.',
      link: '/login',
      linkTesto: 'Vai all’accesso',
    });
  }

  const errori = await anagrafiche.validaIscrizione(req.body);
  if (errori.length) return mostraErrori(errori);

  let cliente;
  try {
    cliente = await anagrafiche.iscriviCliente(req.body, await anagrafiche.distributoriPredefiniti());
  } catch (e) {
    // 23505 = nome utente (unico) preso da qualcun altro fra il controllo di validaIscrizione e l'inserimento.
    if (e && e.code === '23505') return mostraErrori([{ testo: 'Questo nome utente è già in uso.', campi: ['username'] }]);
    throw e;
  }
  registraIscrizione(req);
  await avviaSessione(req, {
    id: cliente.id,
    ruolo: cliente.ruolo,
    username: cliente.username,
    ragione_sociale: cliente.ragione_sociale,
    zona: cliente.zona,
    distributor_id: null,
  });
  res.redirect('/benvenuto');
});

// Schermata dopo la registrazione: l'anagrafica è pronta e c'è il distributore di riferimento. Senza stato: se la si riapre, mostra la stessa cosa. Se il
// distributore non ha ancora approvato, lo dice.
router.get('/benvenuto', requireRole('cliente'), async (req, res) => {
  const legami = await anagrafiche.legamiDelCliente(req.session.user.id);
  res.render('cliente/benvenuto', {
    titolo: 'Benvenuto',
    distributore: anagrafiche.distributoreDiRiferimento(legami),
  });
});

// ---------- Registrazione corriere ----------
// Nome, cognome, email e password, come nell'app (corrieri.validaRegistrazione / registra). Per ora la registrazione è aperta e si entra subito
// (docs/piano-corrieri-web.md, D3): un'approvazione si decide prima che il sito vada in uso con clienti veri.

// Disegna il modulo di registrazione del corriere, vuoto o con gli errori del server (le password non si ripropongono).
function mostraRegistrazioneCorriere(res, { stato = 200, dati = {}, errori = [] } = {}) {
  return res.status(stato).render('auth/registrati_corriere', {
    titolo: 'Diventa corriere',
    dati,
    errori: errori.map((e) => e.testo),
    campiErrore: errori.flatMap((e) => e.campi),
  });
}

// Mostra il modulo di registrazione del corriere. Chi è già collegato va alla sua pagina.
router.get('/registrati-corriere', (req, res) => {
  if (req.session.user) return res.redirect('/');
  mostraRegistrazioneCorriere(res);
});

// Registra un corriere e lo fa entrare subito nella sua area. Stesso limite per indirizzo della registrazione degli installatori.
router.post('/registrati-corriere', limiti.accesso, async (req, res) => {
  if (iscrizioneBloccata(req)) {
    return res.status(429).render('comune/errore', {
      titolo: 'Troppe registrazioni',
      messaggio: 'Da questo indirizzo sono state fatte troppe registrazioni. Riprova più tardi.',
      link: '/login?profilo=corriere',
      linkTesto: 'Vai all’accesso',
    });
  }
  const dati = req.body || {};
  const errori = await corrieri.validaRegistrazione(dati);
  if (errori.length) return mostraRegistrazioneCorriere(res, { stato: 400, dati, errori });

  let corriere;
  try {
    corriere = await corrieri.registra(dati);
  } catch (e) {
    // 23505 = email (unica) presa da qualcun altro fra il controllo e l'inserimento.
    if (e && e.code === '23505') return mostraRegistrazioneCorriere(res, { stato: 400, dati, errori: [{ testo: 'Questa email è già registrata.', campi: ['email'] }] });
    throw e;
  }
  registraIscrizione(req);
  await avviaSessioneCorriere(req, corriere);
  res.redirect('/corriere');
});

module.exports = router;
