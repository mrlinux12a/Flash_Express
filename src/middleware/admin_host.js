// Le due porte dell'area admin dei titolari (docs/piano-admin.md, «Accesso e profili»). Lo stesso server risponde a due indirizzi:
//  - sull'indirizzo admin (ADMIN_HOST) si aprono solo l'accesso, l'uscita, il recupero della password e le pagine /admin/…: ogni altra pagina porta a /admin,
//    ogni altra chiamata (API dell'app, eventi, moduli del sito) risponde 404;
//  - sul sito normale /admin/… non esiste (404).
// Il cookie di sessione è legato all'indirizzo esatto, quindi le due sessioni non si mescolano. L'indirizzo si legge dall'intestazione Host così come la
// passa nginx (`proxy_set_header Host $host`), mai da X-Forwarded-Host: quella la scrive chi chiama e nginx la lascerebbe passare.
const { hostAdmin } = require('../config/ambiente');
const { gestoreNonTrovato } = require('./errori');

// I percorsi che l'indirizzo admin serve (i file statici passano prima di questo controllo).
const PERCORSI_ADMIN = /^\/(admin(\/.*)?|login|logout|password-dimenticata|reimposta-password\/[^/]+)$/;
const PERCORSO_ADMIN = /^\/admin(\/|$)/;

// Il nome con cui la richiesta ha chiamato il server, senza porta e in minuscolo («admin.localhost:3000» → «admin.localhost»).
function nomeChiamato(req) {
  return String(req.headers.host || '').trim().toLowerCase().replace(/:\d+$/, '');
}

// Dice se la richiesta è arrivata dall'indirizzo dell'area admin (sempre no se l'area è spenta).
function eHostAdmin(req) {
  const atteso = hostAdmin();
  return !!atteso && nomeChiamato(req) === atteso;
}

// Tiene separate le due porte: va montato dopo i file statici e prima di tutto il resto (API dell'app comprese).
function dividiHostAdmin(req, res, next) {
  if (eHostAdmin(req)) {
    if (PERCORSI_ADMIN.test(req.path)) return next();
    if (req.method === 'GET' || req.method === 'HEAD') return res.redirect('/admin');
    return gestoreNonTrovato(req, res);
  }
  if (PERCORSO_ADMIN.test(req.path)) return gestoreNonTrovato(req, res);
  next();
}

module.exports = { dividiHostAdmin, eHostAdmin };
