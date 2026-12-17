// Ditte e collaboratori (src/logica/account/ditte.js, docs/account-installatore.md «Ditte e collaboratori»), dall'inizio alla fine sul server vero e su un
// Postgres VERO: il titolare registra la ditta dal pannello admin, il capo entra e sceglie la password, (i collaboratori non si creano più: c'è «La mia squadra») lo stesso.
//
// Parte SOLO se TEST_DATABASE_URL punta a un database sul computer stesso il cui nome comincia per «prova_» (con lo schema applicato). Non svuota niente: crea
// righe sue, con un suffisso casuale, e alla fine le cancella per id.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

const URL_PROVA = process.env.TEST_DATABASE_URL || '';
let locale = false;
try {
  const u = new URL(URL_PROVA);
  locale = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && /^\/prova_[a-z0-9_]+$/.test(u.pathname);
} catch { /* non è un indirizzo: si salta */ }

if (!locale) test('ditte e collaboratori su Postgres vero', { skip: 'serve TEST_DATABASE_URL verso un database «prova_...» sul computer stesso' }, () => {});
else eseguiProve();

function eseguiProve() {
  Object.assign(process.env, { DATABASE_URL: URL_PROVA, ADMIN_HOST: 'admin.localhost', LIMITE_RICHIESTE_DISATTIVATO: '1', SESSION_SECRET: 'prova' });
  const bcrypt = require('bcryptjs');
  const db = require('../../db');
  const { creaApp } = require('../../src/app');

  const s = crypto.randomInt(1e6, 1e7).toString(); // 7 cifre
  const PIVA = '9' + s + '123';
  let server, porta, banco;

  // Un browser: tiene il suo cookie. `host` sceglie il sito o l'area admin.
  function browser(host) {
    let cookie = '';
    return (metodo, percorso, campi) =>
      new Promise((ok, ko) => {
        const corpo = campi ? new URLSearchParams(campi).toString() : '';
        const headers = { Host: host, Accept: 'text/html', ...(cookie ? { Cookie: cookie } : {}) };
        if (metodo === 'POST') Object.assign(headers, { Origin: 'http://' + host, 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(corpo) });
        const r = http.request({ host: '127.0.0.1', port: porta, method: metodo, path: percorso, headers }, (res) => {
          let testo = '';
          res.on('data', (d) => (testo += d));
          res.on('end', () => {
            for (const c of res.headers['set-cookie'] || []) cookie = c.split(';')[0];
            ok({ stato: res.statusCode, vai: res.headers.location || '', testo, cache: res.headers['cache-control'] || '' });
          });
        });
        r.on('error', ko);
        r.end(corpo);
      });
  }
  const api = (percorso, corpo) => fetch(`http://127.0.0.1:${porta}/api/v1${percorso}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  // Nome utente e password dalla scheda «Accesso di …», sul sito o nell'area admin.
  const accesso = (testo) => {
    const dd = [...testo.matchAll(/<dd[^>]*>([^<]+)<\/dd>/g)].map((m) => m[1]);
    return { username: dd[0], password: dd[1] };
  };
  const utente = (username) => db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  const DITTA = {
    tipo_soggetto: 'impresa', ragione_sociale: 'Prova Impianti ' + s, referente: 'Carla Capo', email: `capo${s}@esempio.it`, telefono: '010 123', partita_iva: 'IT ' + PIVA,
    codice_fiscale: '', indirizzo: 'Via Roma 1', cap: '16100', citta: 'Genova', provincia: 'ge', sdi_pec: '', username: 'capo' + s,
  };

  const admin = browser('admin.localhost');
  const capo = browser('localhost');
  let accessoCapo;

  test.before(async () => {
    banco = (await db.prepare(`INSERT INTO distributors (nome, filiale, zona) VALUES (?, 'Prova', 'Genova')`).run('Banco prova ' + s)).lastInsertRowid;
    process.env.DISTRIBUTORE_PREDEFINITO = String(banco);
    await db.prepare(`INSERT INTO users (ruolo, username, password_hash, ragione_sociale) VALUES ('admin', ?, ?, 'Titolare')`).run('tit' + s, bcrypt.hashSync('titolare-1', 4));
    server = creaApp().listen(0, '127.0.0.1');
    await new Promise((ok) => server.once('listening', ok));
    porta = server.address().port;
  });
  test.after(async () => {
    server.closeAllConnections();
    server.close();
    const ids = (await db.prepare('SELECT id FROM users WHERE username = ? OR ragione_sociale = ? ORDER BY id DESC').all('tit' + s, DITTA.ragione_sociale)).map((r) => r.id);
    await db.prepare('DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE cliente_id = ANY(?::int[]))').run(ids);
    await db.prepare('DELETE FROM orders WHERE cliente_id = ANY(?::int[])').run(ids);
    await db.prepare('DELETE FROM requests WHERE cliente_id = ANY(?::int[])').run(ids);
    for (const id of ids) {
      await db.prepare('DELETE FROM session WHERE (sess::jsonb #>> \'{user,id}\') = ?').run(String(id));
      await db.prepare('DELETE FROM membri_squadra WHERE impresa_id = ?').run(id);
      for (const t of ['app_tokens', 'notifications', 'recupero_password']) await db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(id);
      await db.prepare('DELETE FROM client_distributors WHERE cliente_id = ?').run(id);
      await db.prepare('DELETE FROM users WHERE id = ?').run(id);
    }
    await db.prepare('DELETE FROM distributors WHERE id = ?').run(banco);
  });

  test('solo un titolare collegato registra una ditta; sul sito la pagina non esiste', async () => {
    assert.equal((await capo('GET', '/admin/nuova-ditta')).stato, 404);
    assert.equal((await capo('POST', '/admin/nuova-ditta', DITTA)).stato, 404);
    assert.equal((await admin('POST', '/admin/nuova-ditta', DITTA)).vai, '/login');
    assert.equal(await utente(DITTA.username), null);
    assert.equal((await admin('POST', '/login', { username: 'tit' + s, password: 'titolare-1' })).vai, '/admin');
    assert.match((await admin('GET', '/admin/nuova-ditta')).testo, /Registra la ditta/);
  });

  test('il titolare registra la ditta: gli stessi controlli del sito, password generata e mostrata una volta sola', async () => {
    const storta = await admin('POST', '/admin/nuova-ditta', { ...DITTA, partita_iva: '123', ragione_sociale: '<b>x</b>' });
    assert.equal(storta.stato, 400);
    assert.match(storta.testo, /La partita IVA deve avere 11 cifre/);
    assert.ok(!storta.testo.includes('<b>x</b>'));
    assert.equal((await admin('POST', '/admin/nuova-ditta', { ...DITTA, partita_iva: '00000000000' })).stato, 400);

    const r = await admin('POST', '/admin/nuova-ditta', DITTA);
    assert.equal(r.stato, 200);
    assert.match(r.cache, /no-store/);
    accessoCapo = accesso(r.testo);
    assert.equal(accessoCapo.username, DITTA.username);
    assert.match(accessoCapo.password, /^[A-Za-z2-9]{12}$/);
    const u = await utente(DITTA.username);
    assert.equal(u.deve_cambiare_password, 1);
    assert.equal(u.account_principale_id, null);
    assert.ok(!JSON.stringify(u).includes(accessoCapo.password));
    assert.equal((await db.prepare('SELECT stato FROM client_distributors WHERE cliente_id = ?').get(u.id)).stato, 'approvato');

    const doppia = await admin('POST', '/admin/nuova-ditta', { ...DITTA, username: 'altro' + s, partita_iva: PIVA });
    assert.equal(doppia.stato, 400);
    assert.match(doppia.testo, /già registrata/);
  });

  test('primo accesso del capo: non si apre nient\'altro finché non sceglie la password', async () => {
    const app = await api('/login', accessoCapo);
    assert.equal(app.status, 403);
    assert.equal((await app.json()).codice, 'primo_accesso');

    assert.equal((await capo('POST', '/login', accessoCapo)).vai, '/');
    for (const p of ['/', '/home', '/profilo', '/carrello']) assert.equal((await capo('GET', p)).vai, '/primo-accesso', p);
    assert.equal((await capo('GET', '/api/cerca?q=valvola')).stato, 403);
    assert.match((await capo('GET', '/primo-accesso')).testo, /Scegli la tua password/);

    const uguale = await capo('POST', '/primo-accesso', { username: DITTA.username, nuova: accessoCapo.password, ripeti: accessoCapo.password });
    assert.equal(uguale.stato, 400);
    assert.match(uguale.testo, /diversa da quella che ti è stata data/);
    assert.match((await capo('POST', '/primo-accesso', { username: 'tit' + s, nuova: 'password-capo', ripeti: 'password-capo' })).testo, /già in uso/);

    assert.equal((await capo('POST', '/primo-accesso', { username: DITTA.username, nuova: 'password-capo', ripeti: 'password-capo' })).vai, '/');
    assert.equal((await capo('GET', '/')).vai, '/home');
    assert.equal((await utente(DITTA.username)).deve_cambiare_password, 0);
    assert.equal((await api('/login', { username: DITTA.username, password: 'password-capo' })).status, 200);
  });

  test('i profili della squadra si vedono nella pagina della ditta, e gli ordini che mandano contano nella ditta e nei totali (le letture dell\'admin stanno in cache: l\'ordine va scritto prima)', async () => {
    const squadra = require('../../src/logica/account/squadra');
    const capoId = (await utente(DITTA.username)).id;
    assert.deepEqual((await squadra.crea(capoId, { nome: 'Marco', cognome: 'Prova', username: 'marco' + s, password: 'password-marco', ripeti: 'password-marco' })), { ok: true });
    const membro = await db.prepare('SELECT id FROM membri_squadra WHERE impresa_id = ?').get(capoId);
    const richiesta = (await db.prepare(
      `INSERT INTO requests (cliente_id, zona, stato, creato_il, scade_il, ordinato_da, ordinato_da_id)
       VALUES (?, 'Genova', 'ordinata', NOW() AT TIME ZONE 'UTC', (NOW() AT TIME ZONE 'UTC') + INTERVAL '10 minutes', 'Marco Prova', ?)`
    ).run(capoId, membro.id)).lastInsertRowid;
    await db.prepare(
      `INSERT INTO orders (cliente_id, modalita, totale_netto, totale_finale, creato_il, request_id, distributor_id) VALUES (?, 'consegna_esterna', 40, 44, NOW() AT TIME ZONE 'UTC', ?, ?)`
    ).run(capoId, richiesta, banco);
    const dati = JSON.parse((await admin('GET', '/admin/api/idraulici/' + PIVA)).testo);
    const sua = dati.account.find((x) => x.username === DITTA.username);
    assert.deepEqual(sua.squadra.map((m) => [m.nome, m.username]), [['Marco Prova', 'marco' + s]]);
    assert.deepEqual(dati.collaboratori.map((m) => [m.tipo, m.nome, m.username, m.ordini]), [['squadra', 'Marco Prova', 'marco' + s, 1]]);
    assert.equal(dati.ditta.collaboratori, 1);
    assert.equal(dati.ditta.ordini, 1, "l'ordine di Marco è nei totali della ditta");
    assert.equal(dati.account.find((x) => x.username === DITTA.username).ordini, 1);
    assert.deepEqual(dati.collaboratori.map((m) => [m.nome, m.ordini, m.invii]), [['Marco Prova', 1, 1]]);
    const tutti = JSON.parse((await admin('GET', '/admin/api/idraulici')).testo);
    const riga = tutti.ditte.find((x) => x.chiave === PIVA);
    assert.deepEqual([riga.ordini, riga.collaboratori], [1, 1]);
    assert.ok(tutti.totale.collaboratori >= 1);
  });

  test('il titolare dà una password nuova al capo e vede chi è il principale; altri ruoli no', async () => {
    const c = await utente(DITTA.username);
    const titolare = await utente('tit' + s);
    assert.equal((await admin('GET', `/admin/account/${titolare.id}/password`)).stato, 404);
    assert.match((await admin('GET', `/admin/account/${c.id}/password`)).testo, /Genera una password nuova/);
    assert.equal((await utente(DITTA.username)).deve_cambiare_password, 0, 'la sola conferma non cambia niente');
    const nuovo = accesso((await admin('POST', `/admin/account/${c.id}/password`, {})).testo);
    assert.equal((await capo('GET', '/home')).vai, '/login');
    await capo('POST', '/login', nuovo);
    assert.equal((await capo('GET', '/home')).vai, '/primo-accesso');
    const dati = JSON.parse((await admin('GET', '/admin/api/idraulici/' + PIVA)).testo);
    assert.equal(dati.account.length, 1);
  });
}
