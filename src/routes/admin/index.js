// L'area admin dei titolari (docs/piano-admin.md): accesso, uscita, recupero della password e le pagine /admin/… (Generale, Idraulici, Banco, Corrieri,
// Profilo). Risponde SOLO sull'indirizzo admin (ADMIN_HOST): altrove questo gruppo di rotte non c'è e la richiesta passa al sito (che per /admin risponde 404,
// vedi src/middleware/admin_host.js). Montato per primo, così sull'indirizzo admin il suo /login vince su quello del sito.
// Fase 1 (11/12/2026): accesso con il ruolo `admin`, cambio della password obbligatorio al primo accesso, zona utente, scheletro delle pagine.
// Fase 2 (11/12/2026): i numeri delle quattro zone in JSON su /admin/api/… (src/logica/admin/). Le pagine che li disegnano arrivano con la fase 3.
const { creaRouter } = require('../base');
const { requireRole } = require('../../middleware/auth');
const { eHostAdmin } = require('../../middleware/admin_host');
const limiti = require('../../middleware/limiti');
const { passwordValida } = require('../../logica/account/password');
const utenti = require('../../logica/account/utenti');
const passwordAccount = require('../../logica/account/password_account');
const recuperoPassword = require('../../logica/account/recupero_password');
const { avviaSessione } = require('../../logica/account/sessione_utente');
const { accessoBloccato, registraAccessoFallito, accessoRiuscito, recuperoBloccato, registraRecupero } = require('../../logica/account/limite_login');
const accountAdmin = require('../../logica/admin/account');
const periodoAdmin = require('../../logica/admin/periodo');
const ordiniAdmin = require('../../logica/admin/ordini');
const articoliAdmin = require('../../logica/admin/articoli');
const idrauliciAdmin = require('../../logica/admin/idraulici');
const bancoAdmin = require('../../logica/admin/banco');
const corrieriAdmin = require('../../logica/admin/corrieri');

const router = creaRouter();
const RUOLI_ADMIN = [accountAdmin.RUOLO_ADMIN];

// Le quattro zone del menu, nell'ordine. `blocchi`: cosa ci sarà, per ora solo il titolo e una riga di spiegazione (i numeri sono già su /admin/api/…, le pagine
// che li disegnano arrivano con la fase 3).
const ZONE = {
  generale: {
    href: '/admin', titolo: 'Generale', sottotitolo: 'Ordini e articoli di tutto il servizio',
    blocchi: [
      ['Ordini inviati', 'Tutti, anche quelli non andati a buon fine, divisi per esito.'],
      ['Tempo di consegna', 'Per ogni ordine e in media, per giorno e per ora (gli ordini non accettati non contano).'],
      ['Dove si perde tempo', 'Banco accetta → corriere accetta → ritiro → consegna.'],
      ['Adesso', 'Gli ordini in corso in questo momento.'],
      ['Articoli più venduti', 'Per quantità e per fatturato, per marchio e per categoria.'],
    ],
  },
  idraulici: {
    href: '/admin/idraulici', titolo: 'Idraulici', sottotitolo: 'Le ditte iscritte e i loro account',
    blocchi: [
      ['Ditte', 'Raggruppate per partita IVA: ordini, spesa, ultimo ordine, account.'],
      ['Account', 'Ogni account della ditta con i suoi numeri.'],
      ['Articoli più ordinati', 'Per ditta e per account.'],
    ],
  },
  banco: {
    href: '/admin/banco', titolo: 'Banco', sottotitolo: 'Le filiali e chi risponde',
    blocchi: [
      ['Tempo medio di accettazione', 'Per ditta, filiale e dipendente.'],
      ['Rifiuti e scadute', 'Le richieste che il banco non ha preso.'],
      ['Tempo di preparazione', 'Dalla conferma al ritiro del corriere.'],
    ],
  },
  corrieri: {
    href: '/admin/corrieri', titolo: 'Corrieri', sottotitolo: 'Chi consegna e quanto ci mette',
    blocchi: [
      ['Adesso', 'Corrieri disponibili e consegne in corso.'],
      ['Per corriere', 'Consegne, tempi di ogni fase, km, compenso.'],
      ['Stima contro realtà', 'I minuti promessi e quelli effettivi.'],
    ],
  },
};

// Questo gruppo vale solo sull'indirizzo admin: altrove si salta tutto (next('router')).
router.use((req, res, next) => (eHostAdmin(req) ? next() : next('router')));

// Le pagine dell'area admin non restano nella cache del browser (sono dati dell'azienda) e i motori di ricerca non le indicizzano.
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// L'indirizzo dell'area admin da scrivere nell'email di recupero. L'intestazione Host qui è già stata confrontata con ADMIN_HOST (src/middleware/admin_host.js):
// può cambiare solo la porta, e un link con una porta sbagliata non porta da nessun'altra parte.
const urlAdmin = (req) => req.protocol + '://' + req.get('host');
// In locale (admin.localhost) il link di recupero si scrive nel log se l'email non parte: come il sito con localhost.
const eLocaleAdmin = (req) => req.hostname === 'localhost' || /\.localhost$/.test(req.hostname || '');

// La prima pagina dopo l'accesso: il cambio della password se quella iniziale è ancora da cambiare, altrimenti Generale.
const paginaIniziale = (utente) => (utente && utente.deve_cambiare_password ? '/admin/profilo' : '/admin');

// ---------- Accesso, uscita, recupero della password ----------

// Disegna la pagina di accesso dell'area admin.
function mostraLogin(res, { stato = 200, errore = null, avviso = '', username = '' } = {}) {
  return res.status(stato).render('admin/login', { titolo: 'Accedi · Admin', errore, avviso, username });
}

// Le frasi che il login mostra dopo un passaggio altrove (?avviso=...): solo queste, mai testo preso dall'indirizzo.
const AVVISI_LOGIN = { password: 'Password cambiata. Accedi con quella nuova.' };

// Mostra la pagina di accesso; chi è già dentro va alla sua prima pagina.
router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect(paginaIniziale(req.session.user));
  mostraLogin(res, { avviso: AVVISI_LOGIN[req.query.avviso] || '' });
});

// Controlla nome utente e password. Entrano solo gli utenti `admin`: per tutti gli altri (anche con la password giusta) è «Credenziali non valide», e il
// tentativo conta, come una password sbagliata. Stessi contatori di tentativi del sito.
router.post('/login', limiti.accesso, async (req, res) => {
  const username = String(req.body.username || '').trim().slice(0, 100);
  if (accessoBloccato(req, username)) return mostraLogin(res, { stato: 429, errore: 'Troppi tentativi non riusciti. Riprova tra qualche minuto.', username });

  const user = await utenti.utenteAttivoPerUsername(username);
  const valida = await passwordValida(req.body.password, user);
  if (!valida || user.ruolo !== accountAdmin.RUOLO_ADMIN) {
    registraAccessoFallito(req, username);
    return mostraLogin(res, { stato: 401, errore: 'Credenziali non valide.', username });
  }
  accessoRiuscito(req, username);
  const utente = {
    id: user.id,
    ruolo: user.ruolo,
    username: user.username,
    ragione_sociale: user.ragione_sociale,
    zona: null,
    distributor_id: null,
    deve_cambiare_password: Number(user.deve_cambiare_password) === 1,
  };
  await avviaSessione(req, utente);
  res.redirect(paginaIniziale(utente));
});

// Esce e torna all'accesso dell'area admin.
router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

// Mostra il modulo «Password dimenticata?».
router.get('/password-dimenticata', (req, res) => {
  if (req.session.user) return res.redirect('/admin');
  res.render('admin/password_dimenticata', { titolo: 'Password dimenticata · Admin', stato: 'modulo', errore: null });
});

// Manda il link per scegliere una nuova password all'email salvata nel profilo del titolare. Risponde sempre allo stesso modo, che l'account esista o no.
// Senza email nel profilo non parte niente: la password si reimposta allora con scripts/setup/crea_admin.js --reimposta.
router.post('/password-dimenticata', limiti.accesso, async (req, res) => {
  if (req.session.user) return res.redirect('/admin');
  const identificativo = typeof req.body.identificativo === 'string' ? req.body.identificativo.trim().slice(0, 200) : '';
  if (!identificativo) {
    return res.status(400).render('admin/password_dimenticata', { titolo: 'Password dimenticata · Admin', stato: 'modulo', errore: 'Scrivi il tuo nome utente o la tua email.' });
  }
  if (recuperoBloccato(req, identificativo)) {
    return res.status(429).render('admin/password_dimenticata', { titolo: 'Password dimenticata · Admin', stato: 'modulo', errore: 'Troppe richieste. Riprova più tardi.' });
  }
  registraRecupero(req, identificativo);
  const esito = await recuperoPassword.richiedi(identificativo, { baseUrl: urlAdmin(req), ruolo: accountAdmin.RUOLO_ADMIN });
  esito.consegne.then((consegne) => {
    if (!eLocaleAdmin(req)) return;
    for (const c of consegne) if (!c.inviata && c.link) console.log('[recupero password admin] (solo in locale) link per ' + c.username + ': ' + c.link);
  });
  res.render('admin/password_dimenticata', { titolo: 'Password dimenticata · Admin', stato: 'inviata', minutiValidita: recuperoPassword.VALIDITA_MIN, errore: null });
});

// Il link dell'email: se è ancora buono (e di un titolare) mostra il modulo della nuova password, altrimenti lo dice (410).
router.get('/reimposta-password/:codice', async (req, res) => {
  const account = await recuperoPassword.accountDaCodice(req.params.codice, RUOLI_ADMIN);
  if (!account) return res.status(410).render('admin/password_reimposta', { titolo: 'Nuova password · Admin', stato: 'nonvalido' });
  res.render('admin/password_reimposta', { titolo: 'Nuova password · Admin', stato: 'modulo', username: account.username, codice: req.params.codice, errori: {} });
});

// Salva la nuova password scelta dal link: chiude tutte le sessioni del titolare e toglie il segno «deve cambiare la password».
router.post('/reimposta-password/:codice', limiti.accesso, async (req, res) => {
  const esito = await recuperoPassword.reimposta(req.params.codice, req.body, RUOLI_ADMIN);
  if (esito.nonValido) return res.status(410).render('admin/password_reimposta', { titolo: 'Nuova password · Admin', stato: 'nonvalido' });
  if (!esito.ok) {
    const account = await recuperoPassword.accountDaCodice(req.params.codice, RUOLI_ADMIN);
    if (!account) return res.status(410).render('admin/password_reimposta', { titolo: 'Nuova password · Admin', stato: 'nonvalido' });
    return res.status(400).render('admin/password_reimposta', { titolo: 'Nuova password · Admin', stato: 'modulo', username: account.username, codice: req.params.codice, errori: esito.errori });
  }
  await accountAdmin.passwordScelta(esito.id);
  res.redirect('/login?avviso=password');
});

// ---------- I dati in JSON (solo titolari, fase 2) ----------
// Le quattro zone leggono qui i loro numeri (src/logica/admin/), che le pagine rileggono ogni 30 s. Solo GET, solo letture. Il periodo e «escludi ordini di prova»
// stanno nell'indirizzo: ?periodo=oggi|7g|30g|intervallo&da=AAAA-MM-GG&a=AAAA-MM-GG&escludi_prova=1 (src/logica/admin/periodo.js).

// Chi chiede i dati senza essere un titolare collegato riceve un errore in JSON, mai la pagina di accesso; con la password iniziale ancora da cambiare, 403.
router.use('/admin/api', (req, res, next) => {
  const utente = req.session.user;
  if (!utente) return res.status(401).json({ ok: false, errore: 'Sessione scaduta: accedi di nuovo.' });
  if (utente.ruolo !== accountAdmin.RUOLO_ADMIN) return res.status(403).json({ ok: false, errore: 'Accesso non consentito.' });
  if (utente.deve_cambiare_password) return res.status(403).json({ ok: false, errore: 'Cambia prima la password iniziale.' });
  next();
});

// Una rotta di dati: legge il periodo dall'indirizzo e risponde con il JSON della zona.
function datiZona(leggi) {
  return async (req, res) => {
    const periodo = periodoAdmin.leggiPeriodo(req.query);
    res.json(await leggi(periodo, req));
  };
}

// Generale · Ordini: invii per esito, tempi, grafici, soldi, elenco degli ordini.
router.get('/admin/api/ordini', datiZona((periodo) => ordiniAdmin.riepilogo(periodo)));
// Generale · «Adesso»: quello che è in corso in questo momento (non dipende dal periodo, solo da «escludi ordini di prova»).
router.get('/admin/api/adesso', datiZona((periodo) => ordiniAdmin.adesso({ escludiProva: periodo.escludiProva })));
// Generale · Articoli: più venduti, per marchio e categoria, andamento, mancanti, comprati insieme.
router.get('/admin/api/articoli', datiZona((periodo) => articoliAdmin.riepilogo(periodo)));
// Idraulici: le ditte per partita IVA, i nuovi iscritti, chi riordina, chi è fermo (?fermi_giorni=, default 30).
router.get('/admin/api/idraulici', datiZona((periodo, req) => idrauliciAdmin.riepilogo(periodo, idrauliciAdmin.leggiGiorniFermi(req.query.fermi_giorni))));
// Idraulici · una ditta (P.IVA pulita, o «privati» per gli account senza): i suoi account e gli articoli più ordinati. 404 se non c'è.
router.get('/admin/api/idraulici/:ditta', async (req, res) => {
  const chiave = req.params.ditta === idrauliciAdmin.CHIAVE_PRIVATI ? idrauliciAdmin.CHIAVE_PRIVATI : idrauliciAdmin.pivaPulita(req.params.ditta);
  const dati = chiave ? await idrauliciAdmin.ditta(chiave, periodoAdmin.leggiPeriodo(req.query)) : null;
  if (!dati) return res.status(404).json({ ok: false, errore: 'Ditta non trovata.' });
  res.json(dati);
});
// Banco: tempi di accettazione e preparazione, rifiuti e scadute, per ditta, filiale, dipendente e fascia oraria.
router.get('/admin/api/banco', datiZona((periodo) => bancoAdmin.riepilogo(periodo)));
// Corrieri: adesso, per corriere, stima contro realtà, consegne rimaste senza corriere.
router.get('/admin/api/corrieri', datiZona((periodo) => corrieriAdmin.riepilogo(periodo)));
// Un indirizzo di dati che non esiste: 404 in JSON.
router.use('/admin/api', (req, res) => res.status(404).json({ ok: false, errore: 'Dati non trovati.' }));

// ---------- Le pagine (solo titolari) ----------

router.use('/admin', requireRole(accountAdmin.RUOLO_ADMIN));

// Con la password iniziale ancora da cambiare si apre solo il Profilo: ogni altra pagina porta lì.
router.use('/admin', (req, res, next) => {
  if (req.session.user.deve_cambiare_password && !/^\/profilo(\/|$)/.test(req.path)) return res.redirect('/admin/profilo');
  next();
});

// Disegna una delle quattro zone (per ora lo scheletro: titolo e riquadri di quello che arriverà con la fase 3).
function paginaZona(chiave) {
  return (req, res) => res.render('admin/zona', { titolo: ZONE[chiave].titolo + ' · Admin', zone: ZONE, attiva: chiave, zona: ZONE[chiave] });
}

// Zona «Generale»: ordini e articoli.
router.get('/admin', paginaZona('generale'));
// Zona «Idraulici»: le ditte iscritte (per partita IVA) e i loro account.
router.get('/admin/idraulici', paginaZona('idraulici'));
// Zona «Banco»: tempi di accettazione e preparazione delle filiali.
router.get('/admin/banco', paginaZona('banco'));
// Zona «Corrieri»: chi consegna e i suoi tempi.
router.get('/admin/corrieri', paginaZona('corrieri'));

// Disegna il Profilo del titolare: nome utente, email, cambio della password (aperto e obbligatorio se la password è ancora quella iniziale).
async function paginaProfilo(req, res, extra = {}) {
  const dati = await accountAdmin.profilo(req.session.user.id);
  res.status(extra.stato || 200).render('admin/profilo', {
    titolo: 'Profilo · Admin',
    zone: ZONE,
    attiva: 'profilo',
    profilo: dati || { username: req.session.user.username, email: '' },
    obbligatoria: !!req.session.user.deve_cambiare_password,
    erroriPassword: extra.erroriPassword || {},
    erroreEmail: extra.erroreEmail || null,
    emailScritta: extra.emailScritta,
    ok: extra.erroriPassword || extra.erroreEmail ? '' : String(req.query.ok || ''),
  });
}

// Il Profilo.
router.get('/admin/profilo', (req, res) => paginaProfilo(req, res));

// Salva l'email del titolare (vuota = la toglie).
router.post('/admin/profilo/email', async (req, res) => {
  const esito = await accountAdmin.salvaEmail(req.session.user.id, req.body.email);
  if (!esito.ok) return paginaProfilo(req, res, { stato: 400, erroreEmail: esito.errore, emailScritta: String(req.body.email || '').slice(0, 200) });
  res.redirect('/admin/profilo?ok=email');
});

// Cambia la password: le regole e il limite di tentativi di tutti (src/logica/account/password_account.js), le altre sessioni si chiudono. La prima volta
// toglie anche il segno «deve cambiare la password» e porta a Generale.
router.post('/admin/profilo/password', async (req, res) => {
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
  const eraObbligatoria = !!req.session.user.deve_cambiare_password;
  await accountAdmin.passwordScelta(req.session.user.id);
  req.session.user = { ...req.session.user, deve_cambiare_password: false };
  res.redirect(eraObbligatoria ? '/admin' : '/admin/profilo?ok=password');
});

module.exports = router;
