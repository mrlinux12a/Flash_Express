// Porta il database della VPS (il vero) al passo col codice di oggi, aggiungendo e modificando solo ciò che serve: utenti, ordini, richieste e catalogo
// restano com'erano. Non ricopia mai la copia del PC sulla VPS (i dati vanno solo dalla VPS al PC, vedi CLAUDE.md e docs/ambienti.md).
//
// Cosa fa, in UNA sola transazione (se un pezzo fallisce non cambia niente):
//   1. schema: i blocchi di db/schema.sql da «Notifiche push dell'app Android (19/10/2026)» fino in fondo, cioè tabelle, colonne e vincoli che il codice
//      nuovo usa (app dei corrieri, area admin, ricerche degli idraulici, ditte e collaboratori...). I blocchi si possono rilanciare: quello che c'è già
//      resta com'è. Lo script elenca cosa aggiunge davvero;
//   2. banchi Borea: indirizzo e posizione veri di Fegino e Staglieno (fine del ritiro provvisorio all'Enoteca Squillari del 23/10/2026; posizioni
//      confermate dall'utente il 16/12/2026). Servono anche alla scelta del banco più vicino al cantiere (src/logica/ordini/banco_vicino.js);
//   3. utente demo `agente`: disattivato e tolto dalle sessioni (la sua password è scritta nel README; una sessione resta valida anche dopo attivo = 0).
//
// Senza --applica è una PROVA A SECCO: fa tutto, stampa cosa cambierebbe e annulla. Con --applica prima salva una copia intera del database (pg_dump,
// in backup/copie_reale/, fuori da git) e le righe toccate (backup/aggiorna_vps_….json), poi conferma. Rilanciato dopo, non trova più niente da fare.
//
// Uso:
//   dal PC, attraverso il tunnel SSH (REALE_DATABASE_URL del .env):  node scripts/db/aggiorna_database_vps.js --vero [--applica]
//   sulla VPS, nella cartella del sito (DATABASE_URL del suo .env):    node scripts/db/aggiorna_database_vps.js [--applica]
//   senza --vero, sul PC, lavora sulla copia locale (DATABASE_URL = prova_reale): serve per provarlo.
// Opzioni:
//   --senza-copia   con --applica non fa il pg_dump (solo se una copia fatta poco prima c'è già)
//
// Prove: docs/ambienti.md, «Aggiornare il database della VPS».
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { Client } = require('pg');

const radice = path.join(__dirname, '..', '..');
const APPLICA = process.argv.includes('--applica');
const VERO = process.argv.includes('--vero');
const SENZA_COPIA = process.argv.includes('--senza-copia');
const URL_DB = VERO ? process.env.REALE_DATABASE_URL : process.env.DATABASE_URL;

const INIZIO_SCHEMA = "-- Notifiche push dell'app Android (19/10/2026)";

const DITTA = 'BOREA SRL';
const BANCHI = [
  {
    filiale: 'Banco Genova Fegino',
    indirizzo: 'Via Castel Morrone, 1',
    cap: '16161',
    citta: 'Genova',
    provincia: 'GE',
    lat: 44.4470549,
    lng: 8.8890734,
    geocodifica: "Nominatim/OSM: civico 1/7 rosso di Via Castel Morrone (l'attività Borea è a ~115 m, Via dei Molinussi); confermato il 16/12/2026",
  },
  {
    filiale: 'Banco Genova Staglieno',
    indirizzo: 'Lungobisagno Istria, 11R',
    cap: '16139',
    citta: 'Genova',
    provincia: 'GE',
    lat: 44.4245244,
    lng: 8.9484645,
    geocodifica: "Nominatim/OSM: l'11R non è in OpenStreetMap, si usa il civico 9 della stessa via (approssimato); confermato il 16/12/2026",
  },
];

// Ferma lo script con un messaggio, senza la pila dell'errore.
function ferma(messaggio) {
  console.error('\nERRORE: ' + messaggio);
  process.exit(1);
}

// L'indirizzo del database senza la password, da stampare.
function senzaPassword(url) {
  const u = new URL(url);
  return `${u.hostname}:${u.port || '5432'}/${u.pathname.slice(1)} (utente ${decodeURIComponent(u.username)})`;
}

// pg_dump: dal PATH o, su Windows, dalla cartella di installazione di Postgres (la versione più alta).
function pgDump() {
  const exe = process.platform === 'win32' ? 'pg_dump.exe' : 'pg_dump';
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
  ferma('Non trovo pg_dump: installa gli strumenti di Postgres, oppure fai la copia a mano e rilancia con --senza-copia.');
}

// Copia intera del database prima di cambiarlo (formato di pg_restore), leggibile solo dall'utente che la fa. La password passa nell'ambiente, mai
// sulla riga di comando. Ritorna il percorso del file.
function copiaDatabase(url, quando) {
  const u = new URL(url);
  const cartella = path.join(radice, 'backup', 'copie_reale');
  fs.mkdirSync(cartella, { recursive: true });
  const file = path.join(cartella, `prima_aggiornamento_${u.pathname.slice(1)}_${quando}.dump`);
  const argomenti = ['-h', u.hostname, '-p', u.port || '5432', '-U', decodeURIComponent(u.username), '-d', u.pathname.slice(1), '-Fc', '-f', file];
  const r = spawnSync(pgDump(), argomenti, { encoding: 'utf8', env: { ...process.env, PGPASSWORD: decodeURIComponent(u.password) } });
  if (r.error || r.status !== 0) ferma('pg_dump non è riuscito: ' + ((r.error && r.error.message) || r.stderr || '').trim());
  fs.chmodSync(file, 0o600);
  return file;
}

// Cosa c'è nello schema: tabelle, colonne (col tipo), indici e vincoli (con la definizione, così un vincolo cambiato risulta tolto e rimesso; senza i
// NOT NULL, che Postgres 18 elenca come vincoli a sé e che ripeterebbero le colonne).
async function fotografiaSchema(c) {
  const { rows } = await c.query(`
    SELECT 'tabella ' || c.relname AS voce FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    UNION ALL
    SELECT 'colonna ' || table_name || '.' || column_name || ' (' || data_type || ')' FROM information_schema.columns WHERE table_schema = 'public'
    UNION ALL
    SELECT 'indice ' || indexname FROM pg_indexes WHERE schemaname = 'public'
    UNION ALL
    SELECT 'vincolo ' || conrelid::regclass || '.' || conname || ': ' || pg_get_constraintdef(oid) FROM pg_constraint
     WHERE connamespace = 'public'::regnamespace AND contype <> 'n'`);
  return new Set(rows.map((r) => r.voce));
}

// Quante righe hanno le tabelle principali: si stampano prima e dopo, per vedere che i dati restano quelli.
async function conteggi(c) {
  const { rows } = await c.query(`
    SELECT (SELECT COUNT(*) FROM users)::int AS utenti, (SELECT COUNT(*) FROM orders)::int AS ordini,
           (SELECT COUNT(*) FROM requests)::int AS richieste, (SELECT COUNT(*) FROM products)::int AS prodotti,
           (SELECT COUNT(*) FROM distributors)::int AS banchi`);
  return rows[0];
}

// Passo 1: i blocchi di schema, dal commento d'inizio fino in fondo a db/schema.sql (lo stesso testo che userebbe applica_blocco_schema.js).
async function aggiornaSchema(c) {
  const schema = fs.readFileSync(path.join(radice, 'db', 'schema.sql'), 'utf8').replace(/\r\n/g, '\n');
  const i = schema.indexOf(INIZIO_SCHEMA);
  if (i === -1 || schema.indexOf(INIZIO_SCHEMA, i + 1) !== -1) ferma(`Il commento «${INIZIO_SCHEMA}» non c'è (o c'è due volte) in db/schema.sql.`);
  const prima = await fotografiaSchema(c);
  await c.query(schema.slice(i));
  const dopo = await fotografiaSchema(c);
  const aggiunte = [...dopo].filter((v) => !prima.has(v)).sort();
  const tolte = [...prima].filter((v) => !dopo.has(v)).sort();
  console.log(`\n1. Schema (db/schema.sql da «${INIZIO_SCHEMA}» in fondo)`);
  if (!aggiunte.length && !tolte.length) console.log('   già a posto: niente da aggiungere');
  aggiunte.forEach((v) => console.log('   + ' + v));
  tolte.forEach((v) => console.log('   - ' + v));
}

// Passo 2: indirizzo e posizione veri dei due banchi Borea, sulla riga del banco e sui suoi punti vendita (quello che legge il ritiro del corriere).
// Un banco senza punto vendita ne riceve uno. Ritorna le righe com'erano (per la copia di sicurezza) e quante ne ha cambiate.
async function aggiornaBanchi(c) {
  console.log('\n2. Banchi Borea: indirizzo e posizione veri');
  const copia = [];
  let cambiati = 0;
  for (const b of BANCHI) {
    const d = (await c.query('SELECT * FROM distributors WHERE nome = $1 AND filiale = $2', [DITTA, b.filiale])).rows;
    if (d.length !== 1) ferma(`Mi aspettavo un banco «${b.filiale}» di ${DITTA}, ne trovo ${d.length}.`);
    const banco = d[0];
    const punti = (await c.query('SELECT * FROM store_locations WHERE distributor_id = $1 ORDER BY id', [banco.id])).rows;
    copia.push({ distributore: banco, punti });

    const uguale = (r) => r.indirizzo === b.indirizzo && r.cap === b.cap && r.citta === b.citta && r.provincia === b.provincia &&
      Number(r.geo_lat) === b.lat && Number(r.geo_lng) === b.lng;
    const descrivi = (r) => `${r.indirizzo}, ${r.cap} ${r.citta} · ${r.geo_lat}, ${r.geo_lng}`;

    if (uguale(banco)) console.log(`   ${b.filiale} (id ${banco.id}): già a posto`);
    else {
      await c.query(
        'UPDATE distributors SET indirizzo = $2, cap = $3, citta = $4, provincia = $5, geo_lat = $6, geo_lng = $7 WHERE id = $1',
        [banco.id, b.indirizzo, b.cap, b.citta, b.provincia, b.lat, b.lng]
      );
      cambiati++;
      console.log(`   ${b.filiale} (id ${banco.id}): ${descrivi(banco)}  →  ${descrivi({ ...b, geo_lat: b.lat, geo_lng: b.lng })}`);
    }
    for (const p of punti) {
      if (uguale(p)) {
        console.log(`     punto vendita ${p.id}: già a posto`);
        continue;
      }
      await c.query(
        'UPDATE store_locations SET indirizzo = $2, cap = $3, citta = $4, provincia = $5, geo_lat = $6, geo_lng = $7, geocodifica = $8 WHERE id = $1',
        [p.id, b.indirizzo, b.cap, b.citta, b.provincia, b.lat, b.lng, b.geocodifica]
      );
      cambiati++;
      console.log(`     punto vendita ${p.id}: ${descrivi(p)}  →  indirizzo vero`);
    }
    if (!punti.length) {
      const r = await c.query(
        `INSERT INTO store_locations (distributor_id, nome, indirizzo, cap, citta, provincia, geo_lat, geo_lng, geocodifica, attivo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1) RETURNING id`,
        [banco.id, b.filiale, b.indirizzo, b.cap, b.citta, b.provincia, b.lat, b.lng, b.geocodifica]
      );
      console.log(`     punto vendita nuovo: ${r.rows[0].id}`);
      cambiati++;
    }
  }
  return { copia, cambiati };
}

// Passo 3: l'utente demo `agente` non entra più (disattivato e senza sessioni aperte). Ritorna gli id disattivati.
async function spegniAgenteDemo(c) {
  console.log("\n3. Utente demo 'agente'");
  const spenti = (await c.query("UPDATE users SET attivo = 0 WHERE username = 'agente' AND ruolo = 'agente' AND attivo = 1 RETURNING id")).rows;
  const sessioni = (await c.query("DELETE FROM session WHERE (sess::jsonb #>> '{user,ruolo}') = 'agente'")).rowCount;
  console.log(spenti.length ? `   disattivato (id ${spenti.map((r) => r.id).join(', ')})` : '   già disattivato, o non esiste');
  if (sessioni) console.log(`   sessioni chiuse: ${sessioni}`);
  return spenti.map((r) => r.id);
}

// Fa i tre passi in una transazione: a secco la annulla, con --applica (dopo la copia del database) la conferma.
async function main() {
  if (!URL_DB) ferma(VERO ? 'Manca REALE_DATABASE_URL nel .env (l\'indirizzo del vero attraverso il tunnel).' : 'Manca DATABASE_URL nel .env.');
  console.log(`Database: ${senzaPassword(URL_DB)}${VERO ? '  ← il VERO, attraverso il tunnel' : ''}`);
  console.log(APPLICA ? 'Modo: APPLICA (salva le modifiche)' : 'Modo: prova a secco (alla fine annulla tutto)');

  const c = new Client({ connectionString: URL_DB, connectionTimeoutMillis: 8000 });
  try {
    await c.connect();
  } catch (e) {
    ferma(`non riesco a collegarmi (${e.code || e.message}). Dal PC con --vero: il tunnel SSH su 127.0.0.1:5433 deve essere aperto.`);
  }

  const quando = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
  if (APPLICA && !SENZA_COPIA) {
    console.log('\nCopia del database prima di cambiarlo (pg_dump)…');
    console.log('   ' + copiaDatabase(URL_DB, quando));
  }

  try {
    await c.query('BEGIN');
    // Se il sito tiene occupata una tabella, meglio fermarsi dopo 10 s che restare appesi bloccando il sito.
    await c.query("SET LOCAL lock_timeout = '10s'");
    const prima = await conteggi(c);
    await aggiornaSchema(c);
    const banchi = await aggiornaBanchi(c);
    const agenti = await spegniAgenteDemo(c);
    const dopo = await conteggi(c);
    console.log('\nRighe (prima → dopo): ' + Object.keys(prima).map((k) => `${k} ${prima[k]} → ${dopo[k]}`).join(', '));

    if (APPLICA) {
      // La copia delle righe com'erano si scrive solo se qualcosa è cambiato: un rilancio non deve coprirla con le righe già aggiornate.
      let file = null;
      if (banchi.cambiati || agenti.length) {
        file = path.join(radice, 'backup', `aggiorna_vps_${quando}.json`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify({ fatta_il: new Date().toISOString(), database: senzaPassword(URL_DB), banchi: banchi.copia, agenti_disattivati: agenti }, null, 2), { mode: 0o600 });
      }
      await c.query('COMMIT');
      console.log('\nAPPLICATO.' + (file ? ` Righe dei banchi e dell'agente com'erano: ${file}` : ''));
      console.log('Poi: riavvio del sito (pm2 restart minuteria) se il codice è nuovo; gli account admin a parte con scripts/setup/crea_admin.js.');
    } else {
      await c.query('ROLLBACK');
      console.log(`\nPROVA A SECCO: niente è stato salvato. Per applicare: node scripts/db/aggiorna_database_vps.js ${VERO ? '--vero ' : ''}--applica`);
    }
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    ferma(e.message + '\nNiente è stato cambiato (transazione annullata).');
  } finally {
    await c.end().catch(() => {});
  }
}

main();
