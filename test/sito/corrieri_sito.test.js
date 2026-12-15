// I corrieri sul sito (docs/piano-corrieri-web.md, «Fase 1»): il lato «Corriere» della pagina di accesso (email e password), la registrazione del corriere,
// la pagina d'arrivo /corriere, la password dimenticata e l'uscita. Il server vero con un DB finto in memoria: vedi test/sito/_aiuti/server_finto.js.
// L'API dell'app per i corrieri si prova a parte (test/account/api_corrieri.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const aiuti = require('./_aiuti/server_finto');

aiuti.avvia(38488);
const { biscotti, chiedi, form, utenteCorriere, utenteSupervisore, corrieriProva } = aiuti;

// Un accesso dal lato corriere: il modulo manda anche `profilo=corriere`.
const accediCorriere = (email, password) => chiedi('/login', form({ profilo: 'corriere', email, password }));

test('pagina di accesso: c\'è il selettore «Installatore | Corriere»; con ?profilo=corriere si apre il modulo con l\'email', async () => {
  biscotti.cookie = '';
  const installatore = await (await chiedi('/login')).text();
  assert.match(installatore, /data-profilo="installatore"/);
  assert.match(installatore, /href="\/login\?profilo=corriere"[^>]*data-profilo-scelta="corriere"/);
  // il modulo del corriere c'è ma è nascosto; quello dell'installatore no
  // Lo stesso modulo (nome utente e password) vale per installatore e distributore (11/12/2026: terzo profilo «Distributore»).
  assert.match(installatore, /<form method="POST" action="\/login" data-solo-profilo="installatore distributore">/);
  assert.match(installatore, /href="\/login\?profilo=distributore"[^>]*data-profilo-scelta="distributore"/);
  assert.doesNotMatch(installatore, /Elimina il tuo account/);
  assert.match(installatore, /<form method="POST" action="\/login\?profilo=corriere" data-solo-profilo="corriere" hidden>/);

  const corriere = await (await chiedi('/login?profilo=corriere')).text();
  assert.match(corriere, /data-profilo="corriere"/);
  assert.match(corriere, /<form method="POST" action="\/login\?profilo=corriere" data-solo-profilo="corriere">/);
  assert.match(corriere, /<input type="hidden" name="profilo" value="corriere">/);
  assert.match(corriere, /type="email" id="email" name="email"/);
  assert.match(corriere, /href="\/registrati-corriere"/);
  assert.match(corriere, /href="\/password-dimenticata\?profilo=corriere"/);
});

test('il corriere entra con email e password e arriva su /corriere; "/" lo riporta lì', async () => {
  biscotti.cookie = '';
  const r = await accediCorriere('  Corriere@Example.com ', 'password-corriere'); // maiuscole e spazi non contano
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/corriere');
  const area = await chiedi('/corriere');
  assert.equal(area.status, 200);
  const t = await area.text();
  assert.match(t, /Ciao Marco Bianchi/);
  // «Esci» sta nella scheda Profilo dell'area del corriere («Fase 2»)
  assert.match(await (await chiedi('/corriere/profilo')).text(), /action="\/logout"/);
  const casa = await chiedi('/');
  assert.equal(casa.headers.get('location'), '/corriere');
  // le pagine dell'installatore non sono sue
  assert.equal((await chiedi('/home')).status, 403);
});

test('lato corriere con la password sbagliata: "Credenziali non valide" (non dice chi è iscritto) e l\'email resta nel campo', async () => {
  biscotti.cookie = '';
  const r = await accediCorriere(utenteCorriere.email, 'sbagliata');
  assert.equal(r.status, 401);
  const t = await r.text();
  assert.match(t, /Credenziali non valide\./);
  assert.match(t, /value="corriere@example\.com"/);
  assert.match(t, /data-profilo="corriere"/);
  const inesistente = await accediCorriere('nessuno@example.com', 'qualunque');
  assert.equal(inesistente.status, 401);
  assert.match(await inesistente.text(), /Credenziali non valide\./);
});

test('il corriere dal lato installatore: "Questo account non è un account installatore" e nessuna sessione', async () => {
  biscotti.cookie = '';
  const r = await chiedi('/login', form({ username: utenteCorriere.username, password: 'password-corriere' }));
  assert.equal(r.status, 403);
  assert.match(await r.text(), /Questo account non è un account installatore\./);
  const area = await chiedi('/corriere');
  assert.equal(area.status, 302);
  assert.equal(area.headers.get('location'), '/login');
});

test('l\'installatore dal lato corriere: "Questo account non è un account corriere"; dal suo lato entra come sempre', async () => {
  // L'installatore di prova non ha un'email nel profilo: lo si trova dal nome utente, come farebbe utenteDaEmail con il nome scritto nel campo.
  biscotti.cookie = '';
  const r = await accediCorriere('prova', 'password-di-prova');
  assert.equal(r.status, 403);
  assert.match(await r.text(), /Questo account non è un account corriere\./);
  assert.equal((await chiedi('/home')).status, 302);

  const ok = await chiedi('/login', form({ username: 'prova', password: 'password-di-prova' }));
  assert.equal(ok.status, 302);
  assert.equal(ok.headers.get('location'), '/');
  assert.equal((await chiedi('/corriere')).status, 403); // e l'area del corriere non è sua
});

test('il supervisore dei corrieri non entra dal sito, da nessuno dei due lati', async () => {
  biscotti.cookie = '';
  const daCorriere = await accediCorriere(utenteSupervisore.email, 'password-capo');
  assert.equal(daCorriere.status, 403);
  assert.match(await daCorriere.text(), /Gli account del supervisore si usano dall’app\./);
  const daInstallatore = await chiedi('/login', form({ username: utenteSupervisore.username, password: 'password-capo' }));
  assert.equal(daInstallatore.status, 403);
  assert.match(await daInstallatore.text(), /Gli account del supervisore si usano dall’app\./);
  assert.equal((await chiedi('/corriere')).status, 302);
});

test('registrazione del corriere: il modulo, poi si entra subito nella sua area', async () => {
  biscotti.cookie = '';
  const modulo = await (await chiedi('/registrati-corriere')).text();
  for (const campo of ['nome', 'cognome', 'email', 'password']) assert.match(modulo, new RegExp('name="' + campo + '"'), campo);
  assert.match(modulo, /action="\/registrati-corriere"/);

  const r = await chiedi('/registrati-corriere', form({ nome: 'Luca', cognome: 'Neri', email: 'Luca.Neri@Example.com', password: 'password-lunga' }));
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/corriere');
  const nuovo = corrieriProva.nuovi.find((u) => u.email === 'luca.neri@example.com');
  assert.ok(nuovo, 'il corriere è stato creato con l\'email in minuscolo');
  assert.equal(nuovo.ruolo, 'corriere');
  assert.notEqual(nuovo.password_hash, 'password-lunga');
  assert.match(await (await chiedi('/corriere')).text(), /Ciao Luca Neri/);

  // esce e rientra con la stessa email
  await chiedi('/logout', { method: 'POST' });
  const rientro = await accediCorriere('luca.neri@example.com', 'password-lunga');
  assert.equal(rientro.headers.get('location'), '/corriere');
});

test('registrazione del corriere: email già usata, campi mancanti e password corta vengono rifiutati e il modulo resta compilato', async () => {
  biscotti.cookie = '';
  const doppia = await chiedi('/registrati-corriere', form({ nome: 'Marco', cognome: 'Bianchi', email: 'CORRIERE@example.com', password: 'password-lunga' }));
  assert.equal(doppia.status, 400);
  const t = await doppia.text();
  assert.match(t, /Questa email è già registrata\./);
  assert.match(t, /value="Marco"/);
  assert.doesNotMatch(t, /password-lunga/); // la password non torna nella pagina

  const vuota = await chiedi('/registrati-corriere', form({ nome: '', cognome: '', email: 'non-una-email', password: 'corta' }));
  assert.equal(vuota.status, 400);
  const v = await vuota.text();
  assert.match(v, /Scrivi il tuo nome\./);
  assert.match(v, /Scrivi il tuo cognome\./);
  assert.match(v, /L&#39;email non sembra valida\./);
  assert.match(v, /aria-invalid="true"/);
  // nessuna sessione aperta
  assert.equal((await chiedi('/corriere')).status, 302);
});

test('uscendo, il corriere smette di essere disponibile (come nell\'app)', async () => {
  biscotti.cookie = '';
  await accediCorriere(utenteCorriere.email, 'password-corriere');
  const prima = corrieriProva.disponibilita.length;
  const r = await chiedi('/logout', { method: 'POST' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/login?profilo=corriere'); // ritrova il suo lato dell'accesso
  const scritte = corrieriProva.disponibilita.slice(prima);
  assert.deepEqual(scritte, [{ id: utenteCorriere.id, disponibile: 0 }]);
  assert.equal((await chiedi('/corriere')).status, 302);
});

test('password dimenticata del corriere: si chiede l\'email e si torna al suo lato dell\'accesso', async () => {
  biscotti.cookie = '';
  const modulo = await (await chiedi('/password-dimenticata?profilo=corriere')).text();
  assert.match(modulo, /<input type="hidden" name="profilo" value="corriere">/);
  assert.match(modulo, /href="\/login\?profilo=corriere"/);
  const inviata = await chiedi('/password-dimenticata', form({ profilo: 'corriere', identificativo: utenteCorriere.email }));
  assert.equal(inviata.status, 200);
  assert.match(await inviata.text(), /Controlla la posta\./);
  // il lato installatore resta com'era
  const installatore = await (await chiedi('/password-dimenticata')).text();
  assert.match(installatore, /Nome utente o email/);
  assert.doesNotMatch(installatore, /name="profilo"/);
});
