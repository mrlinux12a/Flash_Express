// Primo accesso con una password generata (ditta registrata dal pannello admin, collaboratore creato dal suo capo): finché l'installatore non ha scelto la sua
// password non si apre nient'altro. Sta subito dopo la sessione, prima degli eventi e delle pagine, così nessuna rotta può essere dimenticata.
const { vuoleJson } = require('../comune/http');

// Quello che resta aperto: la pagina della scelta, l'uscita e le pagine pubbliche obbligatorie.
const APERTI = new Set(['/primo-accesso', '/logout', '/privacy', '/elimina-account']);

// Porta alla scelta della password chi deve ancora farla; le chiamate che aspettano dati ricevono un 403 in JSON.
function primoAccesso(req, res, next) {
  const utente = req.session && req.session.user;
  if (!utente || utente.ruolo !== 'cliente' || !utente.deve_cambiare_password || APERTI.has(req.path)) return next();
  if (vuoleJson(req)) return res.status(403).json({ ok: false, errore: 'Scegli prima la tua password.', codice: 'primo_accesso' });
  return res.redirect('/primo-accesso');
}

module.exports = { primoAccesso };
