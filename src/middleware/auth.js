const { rispondiErrore } = require('./errori');
const { vuoleJson } = require('../comune/http');

// Sessione scaduta: una pagina porta al login, mentre una chiamata a /api/... riceve un 401 in JSON
// (un redirect finirebbe nella pagina HTML di login e il `.json()` di chi chiama andrebbe in errore).
function nonCollegato(req, res) {
  if (vuoleJson(req)) return rispondiErrore(req, res, 401);
  return res.redirect('/login');
}

// Lascia passare solo chi è collegato; gli altri vanno al login (o ricevono un errore 401 se chiedono dati).
function requireLogin(req, res, next) {
  if (!req.session.user) return nonCollegato(req, res);
  next();
}

// Crea il controllo "solo questo ruolo": chi non è collegato va al login, chi ha un ruolo diverso riceve un errore 403.
function requireRole(ruolo) {
  return (req, res, next) => {
    if (!req.session.user) return nonCollegato(req, res);
    if (req.session.user.ruolo !== ruolo) return rispondiErrore(req, res, 403, { link: '/', linkTesto: 'Torna all’inizio' });
    // Un dipendente della squadra (12/12/2026) lavora come l'impresa ma non tocca l'account: niente profilo, password, eliminazione né gestione squadra.
    if (req.session.user.membro) {
      if (req.method === 'GET' && /^\/profilo(\/|$)/.test(req.path)) return res.redirect('/account/squadra');
      if (req.method !== 'GET' && /^\/(profilo|account\/squadra)(\/|$)/.test(req.path)) {
        return rispondiErrore(req, res, 403, { link: '/account', linkTesto: 'Torna all’account' });
      }
    }
    // L'installatore con la password iniziale (11/12/2026): finché non la cambia, ogni pagina porta al «Profilo», scheda «Accesso». Le chiamate
    // degli script (POST, /api) passano: la pagina del profilo deve poter funzionare.
    if (ruolo === 'cliente' && req.session.user.deve_cambiare_password && req.method === 'GET' && !req.path.startsWith('/api') && !/^\/profilo(\/|$)/.test(req.path)) {
      return res.redirect('/profilo?primo=1#accesso');
    }
    next();
  };
}

module.exports = { requireLogin, requireRole };
