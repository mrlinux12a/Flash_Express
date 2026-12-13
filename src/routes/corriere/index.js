// Le pagine del corriere sul sito (docs/piano-corrieri-web.md, «Fase 2»): le quattro schede dell'app (Richieste, In corso, Storico, Profilo), il dettaglio di
// una richiesta (che si apre dentro la sua scheda, nell'elenco), il riepilogo di una consegna completata e, sotto /corriere/api/…, le piccole rotte JSON delle azioni (disponibilità, accetta, ritirato,
// consegnato). La logica è la stessa dell'API dell'app (src/logica/corrieri/consegne.js): qui c'è solo HTTP. Si entra con la sessione del sito, ruolo corriere.
//
// La posizione del corriere (docs/piano-corrieri-web.md, D2) arriva come nell'app: `lat` e `lng` nell'indirizzo per le letture, nel corpo per le scritture. Non si
// salva: serve a calcolare minuti e km fino al banco. Le pagine si disegnano anche senza (tempi «—»); lo script le rilegge con la posizione appena il browser la dà.
const { creaRouter } = require('../base');
const { requireRole } = require('../../middleware/auth');
const { rispondiErrore } = require('../../middleware/errori');
const corrieri = require('../../logica/account/corrieri');
const consegne = require('../../logica/corrieri/consegne');
const guadagni = require('../../logica/corrieri/guadagni');
const passwordAccount = require('../../logica/account/password_account');
const format = require('../../comune/format');
const { accessoBloccato, registraAccessoFallito, accessoRiuscito } = require('../../logica/account/limite_login');

const router = creaRouter();
const soloCorriere = requireRole(corrieri.RUOLO_CORRIERE);

// Lo stesso controllo per le rotte JSON: risponde sempre in JSON (401 senza sessione, 403 con un altro ruolo), anche se chi chiama non ha scritto «Accept».
function soloCorriereJson(req, res, next) {
  const u = req.session.user;
  if (!u) return res.status(401).json({ ok: false, errore: 'Sessione scaduta: accedi di nuovo.', codice: 'non_collegato' });
  if (u.ruolo !== corrieri.RUOLO_CORRIERE) return res.status(403).json({ ok: false, errore: 'Questa azione è solo per i corrieri.', codice: 'non_corriere' });
  next();
}

// La posizione mandata dal browser: dall'indirizzo (?lat=..&lng=..) per le letture, dal corpo per le scritture. null se manca o non è valida.
function posizioneDellaRichiesta(req) {
  const fonte = req.method === 'GET' ? req.query : req.body && typeof req.body === 'object' ? req.body : {};
  return consegne.leggiPosizione(fonte.lat, fonte.lng);
}

// Trasforma un errore previsto della logica dei corrieri nella risposta JSON giusta ({ errore, codice }, come l'API dell'app); gli altri vanno al gestore generale.
function azione(gestore) {
  return async (req, res, next) => {
    try {
      await gestore(req, res);
    } catch (err) {
      if (err instanceof consegne.ErroreCorriere) return res.status(err.stato).json({ ...err.dati, ok: false, errore: err.message, codice: err.codice });
      next(err);
    }
  };
}

// Il corriere come serve alla logica (nome e cognome per «Il corriere Marco Bianchi…»). La sessione ha id, nome utente e «Nome Cognome» in ragione_sociale.
const corriereDellaSessione = (req) => req.session.user;

// «25 min», «1 h 05», o «—» se il tempo non si sa (manca la posizione): come minutiTesto dell'app.
function durata(min) {
  if (min === null || min === undefined || !Number.isFinite(Number(min))) return '—';
  return format.durataMinuti(Math.max(0, Math.round(Number(min))));
}

// «12,3 km», o «—» se non si sa.
function kmTesto(km) {
  if (km === null || km === undefined || !Number.isFinite(Number(km))) return '—';
  return String(Math.round(Number(km) * 10) / 10).replace('.', ',') + ' km';
}

// Disegna una pagina dell'area del corriere: `scheda` accende la voce giusta della barra delle schede; `durata` e `kmTesto` scrivono tempi e distanze.
function disegna(res, vista, scheda, dati) {
  res.render('corriere/' + vista, { scheda, durata, kmTesto, ...dati });
}

// ---------- Le pagine ----------

// Scheda «Richieste»: l'interruttore «Sei disponibile» e l'elenco delle richieste da prendere, dalla più vicina se c'è la posizione. Con una consegna in corso
// l'elenco è vuoto e la pagina porta a quella.
router.get('/corriere', soloCorriere, async (req, res) => {
  const pos = posizioneDellaRichiesta(req);
  const elenco = await consegne.elencoRichieste(req.session.user.id, pos);
  disegna(res, 'richieste', 'richieste', { titolo: 'Richieste', elenco, conPosizione: !!pos });
});

// Il link di una richiesta (quello degli avvisi sul telefono). Il dettaglio non è più una pagina (12/12/2026, richiesta esplicita: «Ispeziona» apre la scheda dove
// si trova): porta all'elenco con quella scheda già aperta (?apri=<id>, lo legge lo script). Se è già sua porta alla consegna in corso; se un altro l'ha presa o è
// scaduta la pagina lo dice (410) e torna alle richieste.
router.get('/corriere/richieste/:id', soloCorriere, async (req, res) => {
  try {
    const richiesta = await consegne.dettaglioRichiesta(req.session.user.id, Number(req.params.id), null);
    res.redirect('/corriere?apri=' + Number(richiesta.id));
  } catch (err) {
    if (!(err instanceof consegne.ErroreCorriere)) throw err;
    if (err.codice === 'tua') return res.redirect('/corriere/in-corso');
    if (err.stato === 404) return rispondiErrore(req, res, 404, { messaggio: err.message, link: '/corriere', linkTesto: 'Torna alle richieste' });
    res.status(err.stato);
    disegna(res, 'richiesta_persa', 'richieste', {
      titolo: err.codice === 'gia_accettata' ? 'Richiesta già presa' : 'Richiesta non più disponibile',
      messaggio: err.message,
    });
  }
});

// Scheda «In corso»: la consegna presa, fase 1 «Vai al ritiro» o fase 2 «Vai al cantiere». Senza consegna, un invito a tornare alle richieste; nell'istante fra
// l'accettazione e la nascita dell'ordine, «Sto preparando la consegna…» (la pagina si ricarica da sola).
router.get('/corriere/in-corso', soloCorriere, async (req, res) => {
  const stato = await consegne.inCorso(req.session.user.id);
  disegna(res, 'in_corso', 'in-corso', { titolo: 'In corso', consegna: stato.consegna, inPreparazione: !!stato.in_preparazione, sparita: req.query.sparita === '1' });
});

// «Consegna completata»: il riepilogo con gli orari, il tempo e i km. Una consegna non ancora completata riporta alla scheda «In corso».
router.get('/corriere/completata/:id', soloCorriere, async (req, res) => {
  try {
    const riepilogo = await consegne.riepilogo(req.session.user.id, Number(req.params.id));
    disegna(res, 'completata', 'in-corso', { titolo: 'Consegna completata', riepilogo, guadagno: guadagni.COMPENSO_CONSEGNA });
  } catch (err) {
    if (!(err instanceof consegne.ErroreCorriere)) throw err;
    if (err.codice === 'non_consegnata') return res.redirect('/corriere/in-corso');
    return rispondiErrore(req, res, 404, { messaggio: err.message, link: '/corriere/storico', linkTesto: 'Vai allo storico' });
  }
});

// Scheda «Storico»: le consegne completate, dalla più recente, a pagine (?pagina=2).
router.get('/corriere/storico', soloCorriere, async (req, res) => {
  const elenco = await consegne.storico(req.session.user.id, req.query.pagina);
  disegna(res, 'storico', 'storico', { titolo: 'Storico', elenco });
});

// Disegna la scheda «Profilo»: i guadagni (totale, oggi, settimana, mese), nome, email, avvisi sul telefono, cambio password, «Esci».
async function paginaProfilo(req, res, extra = {}) {
  const conti = await guadagni.guadagni(req.session.user.id);
  res.status(extra.stato || 200);
  disegna(res, 'profilo', 'profilo', {
    titolo: 'Profilo',
    guadagni: conti,
    erroriPassword: extra.erroriPassword || {},
    passwordCambiata: !extra.erroriPassword && req.query.ok === 'password',
  });
}

// Scheda «Profilo».
router.get('/corriere/profilo', soloCorriere, (req, res) => paginaProfilo(req, res));

// Cambia la password dal profilo: stesse regole e stesso limite di tentativi dell'installatore (src/logica/account/password_account.js); le altre sessioni si
// chiudono e gli accessi dell'app sono revocati.
router.post('/corriere/profilo/password', soloCorriere, async (req, res) => {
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
  res.redirect('/corriere/profilo?ok=password');
});

// ---------- Le azioni (JSON) ----------

// L'elenco delle richieste in JSON (per lo script della pagina e, dalla «Fase 3», per il controllo periodico): come GET /api/v1/corrieri/richieste.
router.get('/corriere/api/richieste', soloCorriereJson, azione(async (req, res) => {
  res.json(await consegne.elencoRichieste(req.session.user.id, posizioneDellaRichiesta(req)));
}));

// Il dettaglio di una richiesta da mettere dentro la sua scheda («Ispeziona»): un pezzo di pagina già pronto, coi tempi dalla posizione se c'è (?lat=..&lng=..). Gli
// errori in JSON come le altre azioni (410 'gia_accettata' o 'scaduta', 404 'non_trovata').
router.get('/corriere/api/richieste/:id/dettaglio', soloCorriereJson, azione(async (req, res) => {
  const richiesta = await consegne.dettaglioRichiesta(req.session.user.id, Number(req.params.id), posizioneDellaRichiesta(req));
  res.set('Cache-Control', 'no-store');
  res.render('partials/corriere/dettaglio_richiesta', { richiesta, durata, kmTesto });
}));

// Accende o spegne «Sei disponibile». Corpo: { disponibile: true | false }.
router.put('/corriere/api/disponibilita', soloCorriereJson, azione(async (req, res) => {
  const valore = req.body && req.body.disponibile;
  if (typeof valore !== 'boolean') return res.status(400).json({ ok: false, errore: 'Indica se sei disponibile (true o false).', codice: 'dato_non_valido' });
  res.json({ ok: true, disponibile: await consegne.impostaDisponibilita(req.session.user.id, valore) });
}));

// «Accetta richiesta». Corpo: { lat, lng } (senza: 400 'posizione_mancante'). Il primo che accetta vince (410 'gia_accettata'); una consegna sola alla volta
// (409 'gia_in_consegna'). Risposta: { ok, ordine_id }.
router.post('/corriere/api/richieste/:id/accetta', soloCorriereJson, azione(async (req, res) => {
  res.json(await consegne.accetta(corriereDellaSessione(req), Number(req.params.id), posizioneDellaRichiesta(req)));
}));

// «Ho ritirato il materiale»: fase 2 e ordine del banco «In consegna». Risposta: { consegna }.
router.post('/corriere/api/consegne/:id/ritirato', soloCorriereJson, azione(async (req, res) => {
  res.json(await consegne.segnaRitirato(corriereDellaSessione(req), Number(req.params.id)));
}));

// «Consegna completata»: solo dopo il ritiro (409 'non_ritirato'). Risposta: { ok, riepilogo }.
router.post('/corriere/api/consegne/:id/consegnato', soloCorriereJson, azione(async (req, res) => {
  res.json(await consegne.segnaConsegnato(corriereDellaSessione(req), Number(req.params.id)));
}));

module.exports = router;
