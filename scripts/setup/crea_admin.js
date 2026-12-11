// Crea gli account dei titolari per l'area admin (ruolo 'admin', docs/piano-admin.md «Accesso e profili»), oppure ne reimposta la password.
//
// - Ogni account nuovo riceve una password CASUALE, che si stampa UNA VOLTA SOLA qui nel terminale (non si salva in nessun file, né in git né nei log del
//   server): va copiata e consegnata a mano. Al primo accesso l'area admin chiede subito di cambiarla (`deve_cambiare_password = 1`).
// - Si può rilanciare: un admin che c'è già non cambia. Un nome utente che esiste con un altro ruolo ferma tutto (un installatore non diventa admin per sbaglio).
// - Con --reimposta gli account (che devono già essere admin) ricevono una password casuale nuova, tornano a «deve cambiare la password» e tutte le loro
//   sessioni si chiudono: serve a chi l'ha dimenticata e non ha l'email nel profilo.
// - Il database è quello del .env (sul PC la copia prova_reale; sulla VPS quello vero), e lo script lo scrive in cima. Di default è una PROVA: lavora in una
//   transazione e la annulla, senza password. Solo con --applica salva.
// - Serve il blocco «Area admin dei titolari» di db/schema.sql (ruolo 'admin' e colonna deve_cambiare_password): senza, lo script si ferma e lo dice.
//
// Uso:  node scripts/setup/crea_admin.js jordy francesco federico [--applica]
//       node scripts/setup/crea_admin.js --reimposta jordy [--applica]
require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const { descriviIndirizzoDatabase } = require('../../src/comune/indirizzo_database');

// Una password casuale e leggibile (senza caratteri che si confondono: niente 0/O, 1/l/I), 16 caratteri.
function passwordCasuale() {
  const lettere = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(16), (b) => lettere[b % lettere.length]).join('');
}

// «jordy» → «Jordy»: il nome che le pagine mostrano (ragione_sociale e nome).
const nomeDa = (username) => username.charAt(0).toUpperCase() + username.slice(1);

(async () => {
  const argomenti = process.argv.slice(2);
  const applica = argomenti.includes('--applica');
  const reimposta = argomenti.includes('--reimposta');
  const nomi = [...new Set(argomenti.filter((a) => !a.startsWith('--')).map((a) => a.trim().toLowerCase()))];
  if (!nomi.length) throw new Error('Scrivi i nomi utente: node scripts/setup/crea_admin.js jordy francesco federico [--applica]');
  for (const n of nomi) {
    if (!/^[a-z0-9._-]{3,30}$/.test(n)) throw new Error(`Nome utente non valido: "${n}" (da 3 a 30 caratteri: lettere minuscole, numeri, punto, trattino, trattino basso).`);
  }

  console.log(`Database: ${descriviIndirizzoDatabase(process.env.DATABASE_URL) || '(DATABASE_URL non impostato)'}`);
  console.log(applica ? 'Modo: APPLICA (le modifiche si salvano)' : 'Modo: PROVA (nessuna modifica salvata, nessuna password generata)');

  // Come db/index.js: nessuna opzione SSL (con un database che la richiede si scrive ?sslmode=require nell'indirizzo).
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const c = await pool.connect();
  const consegnare = []; // { username, password }: si stampano solo dopo il COMMIT
  try {
    const colonna = await c.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'deve_cambiare_password'`);
    if (!colonna.rowCount) throw new Error('Manca il blocco «Area admin dei titolari» di db/schema.sql: applicalo prima (node scripts/db/applica_blocco_schema.js "-- Area admin dei titolari", a secco e poi --applica).');

    await c.query('BEGIN');
    for (const username of nomi) {
      const esistente = (await c.query('SELECT id, ruolo, attivo FROM users WHERE username = $1', [username])).rows[0];
      if (reimposta) {
        if (!esistente || esistente.ruolo !== 'admin') throw new Error(`"${username}" non è un account admin: niente da reimpostare.`);
        const password = applica ? passwordCasuale() : 'prova-senza-password';
        await c.query('UPDATE users SET password_hash = $1, deve_cambiare_password = 1 WHERE id = $2', [bcrypt.hashSync(password, 10), esistente.id]);
        // Chi era dentro con la vecchia password esce (come dopo un cambio di password: src/logica/account/password_account.js).
        const uscite = await c.query(`DELETE FROM session WHERE (sess::jsonb #>> '{user,id}') = $1`, [String(esistente.id)]);
        console.log(`#${esistente.id} ${username}: password da reimpostare${esistente.attivo ? '' : ' (account DISATTIVATO)'}, ${uscite.rowCount} sessioni chiuse.`);
        consegnare.push({ username, password });
        continue;
      }
      if (esistente) {
        if (esistente.ruolo !== 'admin') throw new Error(`Il nome utente "${username}" esiste già con il ruolo "${esistente.ruolo}": scegline un altro.`);
        console.log(`#${esistente.id} ${username}: esiste già, non cambio niente${esistente.attivo ? '' : ' (account DISATTIVATO)'}.`);
        continue;
      }
      const password = applica ? passwordCasuale() : 'prova-senza-password';
      const nome = nomeDa(username);
      const r = await c.query(
        `INSERT INTO users (ruolo, username, password_hash, ragione_sociale, nome, zona, deve_cambiare_password)
         VALUES ('admin', $1, $2, $3, $4, '', 1)
         RETURNING id`,
        [username, bcrypt.hashSync(password, 10), nome, nome]
      );
      console.log(`#${r.rows[0].id} ${username}: da creare (admin, cambio della password al primo accesso).`);
      consegnare.push({ username, password });
    }

    if (!applica) {
      await c.query('ROLLBACK');
      console.log('\nPROVA: nessuna modifica salvata. Rilancia con --applica per confermare.');
      return;
    }
    await c.query('COMMIT');
    if (!consegnare.length) {
      console.log('\nNiente da fare.');
      return;
    }
    console.log('\nFatto. Password iniziali (copiale ADESSO: non si salvano da nessuna parte; al primo accesso andranno cambiate):');
    for (const x of consegnare) console.log(`  ${x.username.padEnd(12)} ${x.password}`);
  } catch (err) {
    await c.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    c.release();
    await pool.end();
  }
})().catch((err) => {
  console.error('ERRORE:', err.message);
  process.exit(1);
});
