// L'account dei titolari nell'area admin (docs/piano-admin.md, «Accesso e profili»): chi sono, l'email (serve per «Password dimenticata») e il segno
// «deve cambiare la password» che lo script di creazione mette con la password iniziale. Il cambio della password vero e proprio è quello di tutti
// (src/logica/account/password_account.js).
const db = require('../../../db');
const { normalizzaEmail, emailValida } = require('../account/corrieri');

const RUOLO_ADMIN = 'admin';

// Il titolare con questo id (solo se è ancora un admin attivo): { id, username, email, ragione_sociale, deve_cambiare_password } o null.
async function profilo(id) {
  const riga = await db
    .prepare(`SELECT id, username, email, ragione_sociale, deve_cambiare_password FROM users WHERE id = ? AND ruolo = 'admin' AND attivo = 1`)
    .get(id);
  return riga || null;
}

// Salva (o toglie, se il campo è vuoto) l'email del titolare. Un'email già usata da un altro account attivo, come nome utente o come email, non va: il
// lato «Corriere» dell'accesso e il recupero della password cercano anche per email, e due account con la stessa si confonderebbero.
// Ritorna { ok: true, email } o { ok: false, errore }.
async function salvaEmail(id, valore) {
  const email = normalizzaEmail(typeof valore === 'string' ? valore : '');
  if (email && !emailValida(email)) return { ok: false, errore: 'L’email non sembra valida.' };
  if (email) {
    const altro = await db
      .prepare(`SELECT id FROM users WHERE id <> ? AND attivo = 1 AND (lower(username) = ? OR (email <> '' AND lower(email) = ?)) LIMIT 1`)
      .get(id, email, email);
    if (altro) return { ok: false, errore: 'Questa email è già usata da un altro account.' };
  }
  await db.prepare(`UPDATE users SET email = ? WHERE id = ? AND ruolo = 'admin'`).run(email, id);
  return { ok: true, email };
}

// Toglie il segno «deve cambiare la password»: il titolare ne ha scelta una sua (dal profilo o dal link dell'email).
async function passwordScelta(id) {
  await db.prepare(`UPDATE users SET deve_cambiare_password = 0 WHERE id = ? AND ruolo = 'admin'`).run(id);
}

module.exports = { RUOLO_ADMIN, profilo, salvaEmail, passwordScelta };
