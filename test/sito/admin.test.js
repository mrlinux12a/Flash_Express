// L'area admin dei titolari (docs/piano-admin.md, fase 1): le due porte (l'indirizzo admin serve solo le sue pagine, il sito non serve /admin), l'accesso solo
// per il ruolo `admin`, il cambio della password obbligatorio al primo accesso, il Profilo (email e password), il recupero della password e l'uscita.
// Il server vero con un DB finto in memoria (test/sito/_aiuti/server_finto.js, `adminProva`). fetch non lascia scegliere l'intestazione Host: per l'indirizzo
// admin si usa http.request, con un suo «browser» (biscotti a parte, come in un browser vero dove i cookie sono legati all'indirizzo).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const aiuti = require('./_aiuti/server_finto');

aiuti.avvia(38492);
const { chiedi, form, biscotti, adminProva, accountProva } = aiuti;
const { hashCodice } = require('../../src/logica/account/recupero_password');

const HOST_ADMIN = 'admin.prova.test';
process.env.ADMIN_HOST = HOST_ADMIN; // si rilegge a ogni richiesta (src/config/ambiente.js, hostAdmin)

// Il browser dell'indirizzo admin: tiene il suo cookie di sessione.
const browserAdmin = { cookie: '' };

// Una richiesta all'indirizzo admin: { status, headers, text }.
function chiediAdmin(percorso, { method = 'GET', body = null, headers = {} } = {}) {
  return new Promise((risolvi, rifiuta) => {
    const r = http.request(
      {
        host: '127.0.0.1', port: aiuti.PORTA, path: percorso, method,
        headers: { host: `${HOST_ADMIN}:${aiuti.PORTA}`, ...(browserAdmin.cookie ? { cookie: browserAdmin.cookie } : {}), ...(body ? { 'content-type': 'application/x-www-form-urlencoded', 'content-length': Buffer.byteLength(body) } : {}), ...headers },
      },
      (risposta) => {
        let dati = '';
        risposta.setEncoding('utf8');
        risposta.on('data', (d) => { dati += d; });
        risposta.on('end', () => {
          const nuovi = risposta.headers['set-cookie'] || [];
          if (nuovi.length) browserAdmin.cookie = nuovi.map((c) => c.split(';')[0]).join('; ');
          risolvi({ status: risposta.statusCode, headers: risposta.headers, text: dati });
        });
      }
    );
    r.on('error', rifiuta);
    if (body) r.write(body);
    r.end();
  });
}
// Un modulo inviato all'indirizzo admin.
const inviaAdmin = (percorso, campi) => chiediAdmin(percorso, { method: 'POST', body: new URLSearchParams(campi).toString() });
const accediAdmin = (username, password) => inviaAdmin('/login', { username, password });

test('sul sito degli installatori /admin non esiste (404), nemmeno le sue sotto-pagine', async () => {
  biscotti.cookie = '';
  assert.equal((await chiedi('/admin')).status, 404);
  assert.equal((await chiedi('/admin/profilo')).status, 404);
  assert.equal((await chiedi('/admin/idraulici')).status, 404);
});

test('sull\'indirizzo admin si apre solo l\'area admin: il resto porta a /admin (pagine) o risponde 404 (moduli e API)', async () => {
  browserAdmin.cookie = '';
  const casa = await chiediAdmin('/');
  assert.equal(casa.status, 302);
  assert.equal(casa.headers.location, '/admin');
  assert.equal((await chiediAdmin('/home')).headers.location, '/admin');
  assert.equal((await chiediAdmin('/corriere')).headers.location, '/admin');
  assert.equal((await inviaAdmin('/registrati', { username: 'x' })).status, 404);
  assert.equal((await inviaAdmin('/api/v1/login', { username: 'prova', password: 'password-di-prova' })).status, 404);
  // senza accesso /admin porta al login dell'area admin
  assert.equal((await chiediAdmin('/admin')).headers.location, '/login');
  // i file statici ci sono (servono alle pagine)
  assert.equal((await chiediAdmin('/admin.css')).status, 200);
});

test('la pagina di accesso dell\'indirizzo admin è la sua: niente scelta «Installatore | Corriere», niente registrazione', async () => {
  browserAdmin.cookie = '';
  const r = await chiediAdmin('/login');
  assert.equal(r.status, 200);
  assert.match(r.text, /<b>Flash Delivery<\/b><small>Area direzione<\/small>/);
  assert.match(r.text, /<script src="\/admin\.js(\?v=\d+)?" defer><\/script>/, 'lo script del tema e della password');
  assert.match(r.text, /<form method="POST" action="\/login">/);
  assert.match(r.text, /href="\/password-dimenticata"/);
  assert.doesNotMatch(r.text, /data-profilo-scelta|\/registrati/);
  assert.match(r.text, /<meta name="robots" content="noindex, nofollow">/);
  assert.equal(r.headers['cache-control'], 'no-store');
});

test('entrano solo gli admin: un installatore con la password giusta e un admin con quella sbagliata ricevono «Credenziali non valide»', async () => {
  browserAdmin.cookie = '';
  const installatore = await accediAdmin('prova', 'password-di-prova');
  assert.equal(installatore.status, 401);
  assert.match(installatore.text, /Credenziali non valide\./);
  const sbagliata = await accediAdmin('francesco', 'sbagliata');
  assert.equal(sbagliata.status, 401);
  assert.match(sbagliata.text, /Credenziali non valide\./);
  assert.match(sbagliata.text, /value="francesco"/, 'il nome utente resta nel campo');
});

test('sul sito degli installatori un admin non entra, anche con la password giusta', async () => {
  biscotti.cookie = '';
  const r = await chiedi('/login', form({ username: 'francesco', password: 'password-francesco' }));
  assert.equal(r.status, 403);
  assert.match(await r.text(), /Questo account non è un account installatore\./);
});

test('primo accesso: con la password iniziale si apre solo il Profilo, finché non se ne sceglie una nuova; poi Generale', async () => {
  browserAdmin.cookie = '';
  const r = await accediAdmin('jordy', 'password-iniziale-1');
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/admin/profilo');
  assert.equal((await chiediAdmin('/admin')).headers.location, '/admin/profilo');
  assert.equal((await chiediAdmin('/admin/corrieri')).headers.location, '/admin/profilo');
  const profilo = await chiediAdmin('/admin/profilo');
  assert.equal(profilo.status, 200);
  assert.match(profilo.text, /Primo accesso:/);
  assert.match(profilo.text, /Password iniziale \(quella che ti è stata data\)/);

  // la password iniziale sbagliata non va, e la nuova deve essere lunga abbastanza
  const sbagliata = await inviaAdmin('/admin/profilo/password', { attuale: 'no', nuova: 'nuova-password-1', ripeti: 'nuova-password-1' });
  assert.equal(sbagliata.status, 400);
  assert.match(sbagliata.text, /La password attuale non è corretta\./);
  const corta = await inviaAdmin('/admin/profilo/password', { attuale: 'password-iniziale-1', nuova: 'corta', ripeti: 'corta' });
  assert.equal(corta.status, 400);
  assert.equal(adminProva.utenti[0].deve_cambiare_password, 1);

  const giusta = await inviaAdmin('/admin/profilo/password', { attuale: 'password-iniziale-1', nuova: 'nuova-password-1', ripeti: 'nuova-password-1' });
  assert.equal(giusta.status, 302);
  assert.equal(giusta.headers.location, '/admin');
  assert.equal(adminProva.utenti[0].deve_cambiare_password, 0, 'il segno è tolto nel database');
  const generale = await chiediAdmin('/admin');
  assert.equal(generale.status, 200);
  assert.match(generale.text, /<h1 id="tt">Ordini<\/h1>/);

  // rientrando con la password nuova si va dritti a Generale
  await inviaAdmin('/logout', {});
  const di_nuovo = await accediAdmin('jordy', 'nuova-password-1');
  assert.equal(di_nuovo.headers.location, '/admin');
});

test('le pagine (Ordini, Articoli, Idraulici, Banco, Corrieri) e il Profilo: menu con la voce giusta accesa, pagine non in cache', async () => {
  browserAdmin.cookie = '';
  assert.equal((await accediAdmin('francesco', 'password-francesco')).headers.location, '/admin');
  const pagine = [['/admin', 'Ordini', 'ordini'], ['/admin/articoli', 'Articoli', 'articoli'], ['/admin/idraulici', 'Idraulici', 'idraulici'], ['/admin/banco', 'Banco', 'banco'], ['/admin/corrieri', 'Corrieri', 'corrieri']];
  for (const [percorso, titolo, chiave] of pagine) {
    const r = await chiediAdmin(percorso);
    assert.equal(r.status, 200, percorso);
    assert.match(r.text, new RegExp(`<h1 id="tt">${titolo}</h1>`));
    assert.match(r.text, new RegExp(`class="nv on" href="${percorso}" data-p="${chiave}" data-tasto="\\d" aria-current="page"`));
    assert.match(r.text, new RegExp(`<div id="view" data-pagina="${chiave}"`), 'i numeri li carica public/admin.js');
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow');
    for (const voce of [...pagine.map((p) => p[0]), '/admin/profilo']) assert.match(r.text, new RegExp(`href="${voce}"`));
  }
  // il periodo scelto nell'indirizzo è quello acceso nella testata; uno sbagliato torna ai 30 giorni
  const sette = await chiediAdmin('/admin/banco?periodo=7g&escludi_prova=1');
  assert.match(sette.text, /aria-pressed="true" data-v="7g">7 giorni</);
  assert.match(sette.text, /id="prova" checked/);
  assert.match((await chiediAdmin('/admin/banco?periodo=%3Cscript%3E')).text, /aria-pressed="true" data-v="30g">30 giorni</);
  // la pagina di una ditta: P.IVA o «privati»; qualcosa che non può essere una ditta dà 404
  const ditta = await chiediAdmin('/admin/idraulici/02345678911?periodo=oggi');
  assert.equal(ditta.status, 200);
  assert.match(ditta.text, /data-pagina="ditta" data-ditta="02345678911"/);
  assert.match(ditta.text, /class="nv on" href="\/admin\/idraulici"/, 'nel menu resta acceso Idraulici');
  assert.match((await chiediAdmin('/admin/idraulici/privati')).text, /data-ditta="privati"/);
  assert.equal((await chiediAdmin('/admin/idraulici/%3Cb%3Eciao')).status, 404);
  const profilo = await chiediAdmin('/admin/profilo');
  assert.match(profilo.text, /<b>francesco<\/b><div class="sub">Titolare/);
  assert.match(profilo.text, /value="francesco@example\.com"/);
  assert.doesNotMatch(profilo.text, /Primo accesso/);
});

test('Profilo: l\'email si salva (in minuscolo), si toglie lasciandola vuota; una non valida o già di un altro account no', async () => {
  browserAdmin.cookie = '';
  await accediAdmin('francesco', 'password-francesco');
  const nonValida = await inviaAdmin('/admin/profilo/email', { email: 'non-una-email' });
  assert.equal(nonValida.status, 400);
  assert.match(nonValida.text, /L’email non sembra valida\./);
  const giaUsata = await inviaAdmin('/admin/profilo/email', { email: 'Corriere@Example.com' });
  assert.equal(giaUsata.status, 400);
  assert.match(giaUsata.text, /Questa email è già usata da un altro account\./);
  assert.match(giaUsata.text, /value="Corriere@Example\.com"/, 'quello che si è scritto resta nel campo');

  const ok = await inviaAdmin('/admin/profilo/email', { email: '  Francesco.Nuova@Example.com ' });
  assert.equal(ok.status, 302);
  assert.equal(ok.headers.location, '/admin/profilo?ok=email');
  assert.equal(adminProva.utenti[1].email, 'francesco.nuova@example.com');
  assert.match((await chiediAdmin('/admin/profilo?ok=email')).text, /Email salvata\./);

  await inviaAdmin('/admin/profilo/email', { email: '' });
  assert.equal(adminProva.utenti[1].email, '');
  await inviaAdmin('/admin/profilo/email', { email: 'francesco@example.com' }); // com'era, per le prove dopo
});

test('Profilo: cambio della password quando non è obbligatorio (resta sul Profilo con la conferma)', async () => {
  browserAdmin.cookie = '';
  await accediAdmin('francesco', 'password-francesco');
  const r = await inviaAdmin('/admin/profilo/password', { attuale: 'password-francesco', nuova: 'password-francesco-2', ripeti: 'password-francesco-2' });
  assert.equal(r.headers.location, '/admin/profilo?ok=password');
  assert.match((await chiediAdmin('/admin/profilo?ok=password')).text, /Password cambiata\./);
  await inviaAdmin('/admin/profilo/password', { attuale: 'password-francesco-2', nuova: 'password-francesco', ripeti: 'password-francesco' }); // com'era
});

test('Esci: la sessione si chiude e /admin torna al login', async () => {
  browserAdmin.cookie = '';
  await accediAdmin('francesco', 'password-francesco');
  assert.equal((await chiediAdmin('/admin')).status, 200);
  const esci = await inviaAdmin('/logout', {});
  assert.equal(esci.status, 302);
  assert.equal(esci.headers.location, '/login');
  assert.equal((await chiediAdmin('/admin')).headers.location, '/login');
});

test('password dimenticata: risposta sempre uguale; il link di un titolare vale sull\'indirizzo admin, quello di un installatore no', async () => {
  browserAdmin.cookie = '';
  const modulo = await chiediAdmin('/password-dimenticata');
  assert.equal(modulo.status, 200);
  assert.match(modulo.text, /Nome utente o email/);
  const vuoto = await inviaAdmin('/password-dimenticata', { identificativo: '' });
  assert.equal(vuoto.status, 400);
  const linkPrima = accountProva.link.length;
  const inviata = await inviaAdmin('/password-dimenticata', { identificativo: 'francesco' });
  assert.equal(inviata.status, 200);
  assert.match(inviata.text, /è partito un link/);
  assert.equal(accountProva.link.length, linkPrima + 1, 'un link nuovo per francesco');
  assert.equal(accountProva.link[accountProva.link.length - 1].user_id, 902);
  // un nome che non esiste: la stessa risposta, nessun link
  const nessuno = await inviaAdmin('/password-dimenticata', { identificativo: 'nessuno' });
  assert.match(nessuno.text, /è partito un link/);
  assert.equal(accountProva.link.length, linkPrima + 1);

  // un link di francesco con un codice noto: si sceglie la nuova password e si torna all'accesso
  const codice = 'k'.repeat(43);
  accountProva.link.push({ id: 700, user_id: 902, token_hash: hashCodice(codice), usato: false });
  const pagina = await chiediAdmin('/reimposta-password/' + codice);
  assert.equal(pagina.status, 200);
  assert.match(pagina.text, /<strong>francesco<\/strong>/);
  const salva = await inviaAdmin('/reimposta-password/' + codice, { nuova: 'password-dal-link', ripeti: 'password-dal-link' });
  assert.equal(salva.status, 302);
  assert.equal(salva.headers.location, '/login?avviso=password');
  assert.equal((await accediAdmin('francesco', 'password-dal-link')).headers.location, '/admin');
  await inviaAdmin('/admin/profilo/password', { attuale: 'password-dal-link', nuova: 'password-francesco', ripeti: 'password-francesco' }); // com'era
  await inviaAdmin('/logout', {});
  assert.equal((await chiediAdmin('/reimposta-password/' + codice)).status, 410, 'il link vale una volta sola');

  // il link di un installatore (cliente 1) non vale sull'indirizzo admin
  const codiceCliente = 'q'.repeat(43);
  accountProva.link.push({ id: 701, user_id: 1, token_hash: hashCodice(codiceCliente), usato: false });
  assert.equal((await chiediAdmin('/reimposta-password/' + codiceCliente)).status, 410);
});

test('i dati in JSON (fase 2): sul sito non esistono; sull\'indirizzo admin solo per un titolare collegato, sempre in JSON e senza scritture', async () => {
  biscotti.cookie = '';
  assert.equal((await chiedi('/admin/api/ordini')).status, 404);
  browserAdmin.cookie = '';
  const fuori = await chiediAdmin('/admin/api/ordini');
  assert.equal(fuori.status, 401);
  assert.match(fuori.headers['content-type'], /application\/json/);
  assert.equal(JSON.parse(fuori.text).ok, false);
  assert.equal((await chiedi('/admin/api/ricerche')).status, 404);
  assert.equal((await chiediAdmin('/admin/api/ricerche')).status, 401);

  await accediAdmin('francesco', 'password-francesco');
  const scrittePrima = adminProva.scritture.length;
  for (const zona of ['ordini', 'adesso', 'articoli', 'idraulici', 'banco', 'corrieri', 'ricerche']) {
    const r = await chiediAdmin('/admin/api/' + zona + '?periodo=7g&escludi_prova=1');
    assert.equal(r.status, 200, zona);
    assert.equal(r.headers['cache-control'], 'no-store');
    const dati = JSON.parse(r.text);
    if (zona !== 'adesso') assert.deepEqual([dati.periodo.chiave, dati.periodo.giorni, dati.periodo.escludi_prova], ['7g', 7, true], zona);
  }
  // DB finto vuoto: tutto a zero, nessun errore
  const ordini = JSON.parse((await chiediAdmin('/admin/api/ordini')).text);
  assert.equal(ordini.invii.richieste, 0);
  assert.equal(ordini.per_giorno.length, 30);
  assert.equal((await chiediAdmin('/admin/api/idraulici/privati')).status, 404, 'nessun account senza P.IVA nel DB finto');
  assert.equal((await chiediAdmin('/admin/api/boh')).status, 404);
  assert.equal((await chiediAdmin('/admin/api/ricerche?account=1')).status, 404, 'nessun installatore nel DB finto');
  assert.equal(adminProva.scritture.length, scrittePrima, 'le rotte dei dati non scrivono');
  await inviaAdmin('/logout', {});
});
