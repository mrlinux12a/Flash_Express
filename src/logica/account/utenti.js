// Letture degli utenti usate da più pagine: l'accesso (sito e app), l'anagrafica dell'installatore e la scheda cliente del banco.
const db = require('../../../db');

// L'utente attivo con questo nome di accesso, o undefined. È la prima cosa che fanno l'accesso del sito e quello dell'app.
async function utenteAttivoPerUsername(username) {
  const esatto = await db.prepare('SELECT * FROM users WHERE username = ? AND attivo = 1').get(username);
  if (esatto) return esatto;
  // Il nome utente «uguale alla ragione sociale» (11/12/2026, anagrafiche importate da Excel): è salvato compatto («artikimpiantisrl») ma si può scrivere
  // com'è sul biglietto da visita («ARTIK IMPIANTI S.R.L.»). Si prova la forma compatta solo se quella scritta non esiste.
  const compatto = nomeUtenteCompatto(username);
  if (!compatto || compatto === username) return undefined;
  return db.prepare('SELECT * FROM users WHERE username = ? AND attivo = 1').get(compatto);
}

// Il nome utente compatto: minuscolo, senza accenti, solo lettere e cifre («PARIGI & C. S.R.L.S.» → «parigicsrls»).
function nomeUtenteCompatto(testo) {
  return String(testo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// L'utente con questo id (di qualunque ruolo), o undefined.
async function utentePerId(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

// Il cliente (l'installatore) con questo id; un utente di un altro ruolo non conta. Undefined se non c'è.
async function clientePerId(id) {
  return db.prepare(`SELECT * FROM users WHERE id = ? AND ruolo = 'cliente'`).get(id);
}

// Toglie l'obbligo di cambiare la password iniziale (dopo che l'installatore l'ha cambiata). Solo per i clienti.
async function togliObbligoPassword(id) {
  await db.prepare(`UPDATE users SET deve_cambiare_password = 0 WHERE id = ? AND ruolo = 'cliente'`).run(id);
}

module.exports = { togliObbligoPassword, nomeUtenteCompatto, utenteAttivoPerUsername, utentePerId, clientePerId };
