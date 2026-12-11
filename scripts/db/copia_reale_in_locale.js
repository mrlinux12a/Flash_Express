// Copia il database VERO (quello della VPS, raggiunto con il tunnel SSH) in un database del PC, per provare in locale con i dati veri senza toccarli.
// Vedi docs/ambienti.md, «Copia del reale in locale».
//
// I dati vanno solo in un verso: dalla VPS al PC. Il database vero si LEGGE soltanto (pg_dump); niente di quello che si fa sulla copia torna indietro.
// Le modifiche allo schema vanno sulla VPS con applica_blocco_schema.js, mai ricopiando la copia.
//
// Cosa fa:
//   1. controlla che il database vero risponda (tunnel aperto) e che la destinazione sia sul PC e si chiami prova_…;
//   2. pg_dump del database vero in backup/copie_reale/ (fuori da git: ci sono dati di persone vere);
//   3. cancella e ricrea la destinazione (fuso UTC, come il vero) e ci carica la copia con pg_restore;
//   4. applica tutto db/schema.sql alla copia (sul PC si è amministratori, quindi passa anche la parte che sulla VPS non passa): la copia ha
//      sempre le colonne e le tabelle del codice di oggi, anche quelle che sulla VPS non sono ancora applicate;
//   5. rende la copia innocua: email finte (niente posta ai clienti veri), niente iscrizioni alle notifiche, token dell'app, sessioni e link di
//      recupero; i pagamenti Stripe non puntano più ai PaymentIntent veri. Con --password <testo> mette a TUTTI gli utenti quella password, per
//      entrare come qualunque cliente, banco o corriere.
//
// Uso:
//   node scripts/db/copia_reale_in_locale.js                       (dal REALE_DATABASE_URL del .env verso prova_reale)
//   node scripts/db/copia_reale_in_locale.js --password prova1234  (in più, una password uguale per tutti)
// Opzioni:
//   --da <url>        il database da copiare (di solito non serve: vale REALE_DATABASE_URL del .env, cioè il vero attraverso il tunnel. Dal
//                     10/12/2026 DATABASE_URL del .env punta alla copia stessa, quindi non si usa come origine)
//   --a <nome>        il database del PC da (ri)creare; deve cominciare per prova_ (default prova_reale)
//   --admin <url>     come collegarsi al Postgres del PC (default postgres://postgres:postgres@127.0.0.1:5432/postgres, o LOCALE_ADMIN_URL)
//   --password <t>    password uguale per tutti gli utenti della copia (almeno 8 caratteri)
//   --senza-dump      non tiene il file della copia in backup/copie_reale (lo cancella alla fine)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const radice = path.join(__dirname, '..', '..');

// ---------- argomenti ----------
function opzione(nome) {
  const i = process.argv.indexOf(nome);
  return i === -1 ? undefined : process.argv[i + 1];
}
const DA = opzione('--da') || process.env.REALE_DATABASE_URL || '';
const A = opzione('--a') || 'prova_reale';
const ADMIN = opzione('--admin') || process.env.LOCALE_ADMIN_URL || 'postgres://postgres:postgres@127.0.0.1:5432/postgres';
const PASSWORD = opzione('--password');
const SENZA_DUMP = process.argv.includes('--senza-dump');

function ferma(testo) {
  console.error('\n' + testo);
  process.exit(1);
}

// Un indirizzo di Postgres senza la password, da scrivere nel log.
function senzaPassword(url) {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || 5432}/${u.pathname.slice(1)}`;
  } catch (e) {
    return '(indirizzo non leggibile)';
  }
}

// Vero se l'host è questo computer.
function eLocale(url) {
  try {
    return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(new URL(url).hostname);
  } catch (e) {
    return false;
  }
}

// L'indirizzo dell'amministratore locale con un altro database.
function urlLocale(nomeDb) {
  const u = new URL(ADMIN);
  u.pathname = '/' + nomeDb;
  return u.toString();
}

// pg_dump e pg_restore: dal PATH o dalla cartella di installazione di Postgres (la versione più alta).
function programma(nome) {
  const exe = process.platform === 'win32' ? nome + '.exe' : nome;
  const prova = spawnSync(exe, ['--version'], { encoding: 'utf8' });
  if (!prova.error && prova.status === 0) return exe;
  const base = 'C:\\Program Files\\PostgreSQL';
  if (fs.existsSync(base)) {
    const versioni = fs.readdirSync(base).filter((v) => /^\d+$/.test(v)).sort((x, y) => Number(y) - Number(x));
    for (const v of versioni) {
      const p = path.join(base, v, 'bin', exe);
      if (fs.existsSync(p)) return p;
    }
  }
  ferma(`Non trovo ${nome}: installa gli strumenti di Postgres o mettili nel PATH.`);
}

// Lancia un programma passando la password nell'ambiente (mai sulla riga di comando, dove la vedrebbe chiunque guardi i processi).
function lancia(exe, argomenti, url) {
  const u = new URL(url);
  const env = { ...process.env, PGPASSWORD: decodeURIComponent(u.password) };
  const r = spawnSync(exe, argomenti, { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) ferma(`${path.basename(exe)} non è partito: ${r.error.message}`);
  return r;
}

// Gli argomenti di collegamento di pg_dump/pg_restore presi da un indirizzo (senza la password).
function argomentiCollegamento(url) {
  const u = new URL(url);
  return ['-h', u.hostname, '-p', u.port || '5432', '-U', decodeURIComponent(u.username), '-d', u.pathname.slice(1)];
}

// ---------- controlli ----------
async function controlli() {
  if (!DA) ferma('Manca il database da copiare: REALE_DATABASE_URL nel .env (l\'indirizzo del vero, attraverso il tunnel), o --da <url>.');
  if (!/^prova_[a-z0-9_]+$/.test(A)) ferma(`La destinazione deve chiamarsi prova_… (lettere minuscole, cifre, _): «${A}» no. Così non si cancella mai un database vero per sbaglio.`);
  if (!eLocale(ADMIN)) ferma('Il Postgres di destinazione deve essere su questo computer (--admin con 127.0.0.1 o localhost).');
  const daNome = new URL(DA).pathname.slice(1);
  if (eLocale(DA) && new URL(DA).port === new URL(ADMIN).port && daNome === A) ferma('Origine e destinazione sono lo stesso database.');

  console.log(`Origine:      ${senzaPassword(DA)}  (solo lettura)`);
  console.log(`Destinazione: ${senzaPassword(urlLocale(A))}  (viene cancellata e ricreata)`);

  const origine = new Client({ connectionString: DA, connectionTimeoutMillis: 8000, ssl: eLocale(DA) && new URL(DA).port !== '5433' ? false : { rejectUnauthorized: false } });
  try {
    await origine.connect();
  } catch (e) {
    // Senza SSL (un Postgres locale lo rifiuta) si riprova in chiaro.
    if (/SSL/i.test(e.message)) {
      const inChiaro = new Client({ connectionString: DA, connectionTimeoutMillis: 8000, ssl: false });
      try {
        await inChiaro.connect();
        await riassunto(inChiaro, 'Origine');
        await inChiaro.end();
        return;
      } catch (e2) {
        ferma(`Il database da copiare non risponde: ${e2.message}`);
      }
    }
    if (e.code === 'ECONNREFUSED' && new URL(DA).port === '5433') ferma('Il database vero non risponde (ECONNREFUSED su 5433): apri prima il tunnel SSH verso la VPS.');
    ferma(`Il database da copiare non risponde: ${e.message}`);
  }
  await riassunto(origine, 'Origine');
  await origine.end();
}

// Due righe su un database: versione e quanti utenti per ruolo.
async function riassunto(client, etichetta) {
  const v = await client.query("SELECT current_setting('server_version') AS v");
  let ruoli = '';
  try {
    const r = await client.query('SELECT ruolo, COUNT(*)::int AS n FROM users GROUP BY ruolo ORDER BY ruolo');
    ruoli = r.rows.map((x) => `${x.ruolo} ${x.n}`).join(', ');
  } catch (e) {
    ruoli = '(nessuna tabella users)';
  }
  console.log(`${etichetta}: Postgres ${v.rows[0].v}; utenti: ${ruoli}`);
}

// ---------- copia ----------
function scaricaCopia() {
  const cartella = path.join(radice, 'backup', 'copie_reale');
  fs.mkdirSync(cartella, { recursive: true });
  const ora = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const file = path.join(cartella, `reale_${ora}.dump`);
  console.log('\n1/4 Copia del database (pg_dump)…');
  const r = lancia(programma('pg_dump'), [...argomentiCollegamento(DA), '-Fc', '--no-owner', '--no-privileges', '-f', file], DA);
  if (r.status !== 0) {
    try { fs.unlinkSync(file); } catch (e) { /* niente da togliere */ }
    ferma('pg_dump non è riuscito:\n' + (r.stderr || '').trim());
  }
  console.log(`    ${file} (${(fs.statSync(file).size / 1048576).toFixed(1)} MB)`);
  return file;
}

async function ricreaDestinazione() {
  console.log(`\n2/4 Ricreo ${A} sul PC…`);
  const admin = new Client({ connectionString: ADMIN });
  await admin.connect();
  // WITH (FORCE) chiude le connessioni ancora aperte (un server di prova acceso su quel database).
  await admin.query(`DROP DATABASE IF EXISTS "${A}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${A}"`);
  await admin.query(`ALTER DATABASE "${A}" SET timezone TO 'UTC'`);
  await admin.end();
}

function caricaCopia(file) {
  console.log('\n3/4 Carico la copia (pg_restore)…');
  const dest = urlLocale(A);
  const r = lancia(programma('pg_restore'), [...argomentiCollegamento(dest), '--no-owner', '--no-privileges', file], dest);
  // pg_restore esce con 1 anche per semplici avvisi: si guarda il testo degli errori.
  const errori = (r.stderr || '').split('\n').filter((riga) => /error|errore/i.test(riga));
  if (r.status !== 0 && errori.length) console.log('    Avvisi di pg_restore:\n    ' + errori.slice(0, 10).join('\n    '));
}

// ---------- sistemazione della copia ----------
async function sistemaCopia() {
  console.log('\n4/4 Schema di oggi e copia resa innocua…');
  const c = new Client({ connectionString: urlLocale(A) });
  await c.connect();
  try {
    // Lo schema intero: i blocchi sono tutti rilanciabili (IF NOT EXISTS / OR REPLACE).
    const schema = fs.readFileSync(path.join(radice, 'db', 'schema.sql'), 'utf8');
    await c.query(schema);
    console.log('    db/schema.sql applicato: la copia ha le colonne e le tabelle del codice di oggi');

    const esiste = async (tabella) => (await c.query('SELECT to_regclass($1) AS t', ['public.' + tabella])).rows[0].t !== null;
    const colonna = async (tabella, nome) =>
      (await c.query('SELECT 1 FROM information_schema.columns WHERE table_schema = \'public\' AND table_name = $1 AND column_name = $2', [tabella, nome])).rowCount > 0;

    await c.query('BEGIN');
    // Email finte: il server di prova non deve scrivere ai clienti veri (recupero password, avvisi ai banchi). Il dominio .invalid non esiste per
    // definizione. Il corriere entra con l'email, che è anche il suo nome utente: cambia tutte e due, nello stesso modo.
    const finta = (prefisso) => `'${prefisso}' || id || '@esempio.invalid'`;
    let n = await c.query(`UPDATE users SET email = ${finta('utente')} WHERE email IS NOT NULL AND email <> ''`);
    const corrieri = await c.query(`UPDATE users SET username = ${finta('corriere')}, email = ${finta('corriere')} WHERE ruolo IN ('corriere', 'supervisore_corrieri')`);
    console.log(`    email finte: ${n.rowCount} utenti (di cui ${corrieri.rowCount} corrieri, che ora entrano con corriere<id>@esempio.invalid)`);
    for (const [tabella, prefisso] of [['distributors', 'banco'], ['ditte', 'ditta'], ['store_locations', 'sede']]) {
      if ((await esiste(tabella)) && (await colonna(tabella, 'email'))) {
        n = await c.query(`UPDATE ${tabella} SET email = ${finta(prefisso)} WHERE email IS NOT NULL AND email <> ''`);
        if (n.rowCount) console.log(`    email finte: ${n.rowCount} in ${tabella}`);
      }
    }
    if (await colonna('distributors', 'email_nuove_richieste')) await c.query('UPDATE distributors SET email_nuove_richieste = 0');

    // Ciò che porta a telefoni, browser e sessioni veri: via.
    for (const tabella of ['iscrizioni_push', 'dispositivi_push', 'app_tokens', 'session', 'recupero_password']) {
      if (await esiste(tabella)) {
        n = await c.query(`DELETE FROM ${tabella}`);
        console.log(`    svuotata ${tabella} (${n.rowCount} righe)`);
      }
    }

    // I pagamenti restano (servono a storico e ricevute) ma non puntano più ai PaymentIntent veri: un server di prova con chiavi Stripe non
    // potrà mai incassare, rilasciare o rimborsare un pagamento vero.
    if ((await esiste('stripe_pagamenti')) && (await colonna('stripe_pagamenti', 'payment_intent_id'))) {
      n = await c.query("UPDATE stripe_pagamenti SET payment_intent_id = 'copia_' || payment_intent_id WHERE payment_intent_id IS NOT NULL AND payment_intent_id NOT LIKE 'copia\\_%'");
      console.log(`    pagamenti Stripe scollegati: ${n.rowCount}`);
    }

    if (PASSWORD !== undefined) {
      if (PASSWORD.length < 8) throw new Error('--password: almeno 8 caratteri.');
      const hash = await bcrypt.hash(PASSWORD, 10);
      n = await c.query('UPDATE users SET password_hash = $1', [hash]);
      console.log(`    password uguale per tutti: ${n.rowCount} utenti`);
    }
    await c.query('COMMIT');
    await riassunto(c, 'Copia');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

(async () => {
  await controlli();
  const file = scaricaCopia();
  await ricreaDestinazione();
  caricaCopia(file);
  await sistemaCopia();
  if (SENZA_DUMP) fs.unlinkSync(file);
  console.log(`\nFatto. ${A} è una copia del vero, sul PC. Per avviarci il server:`);
  console.log(`  una cartella FUORI dal progetto con un .env: DATABASE_URL=${urlLocale(A).replace(/:[^:@/]+@/, ':***@')}, PORT=3100, SESSION_SECRET=…`);
  console.log('  e da lì: node <percorso>\\APP.2\\server.js  (il log deve dire [db] database: …/' + A + ')');
  if (!SENZA_DUMP) console.log(`La copia scaricata resta in backup/copie_reale (fuori da git, dati di persone vere: non condividerla).`);
})().catch((e) => {
  console.error('\nErrore:', e.message);
  process.exit(1);
});
