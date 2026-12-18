// Animazione d'apertura col logo (public/apertura.js, 18/12/2026, proposta A «Sfreccia»): dove si carica e dove no.
// Spiegata in docs/aspetto-grafico.md, «Animazione d'apertura». Il server vero con un DB finto in memoria: vedi test/sito/_aiuti/server_finto.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const aiuti = require('./_aiuti/server_finto');

aiuti.avvia(38493);
const {
  banco, biscotti, chiedi, erroriServer, form,
} = aiuti;

const SCRIPT = /<script src="\/apertura\.js\?v=\d+"><\/script>/;

test('chi non è collegato: l\'animazione si carica nella <head> di accesso, registrazione e landing; il video di lancio resta fuori', async () => {
  biscotti.cookie = '';
  for (const indirizzo of ['/login', '/registrati', '/']) {
    const t = await (await chiedi(indirizzo)).text();
    assert.match(t, SCRIPT, indirizzo);
    assert.ok(t.search(SCRIPT) < t.indexOf('<body'), `${indirizzo}: lo script sta nella <head>, così la pagina non si vede prima del logo`);
    // dopo theme-color, che lo script colora di blu notte finché dura
    assert.ok(t.indexOf('name="theme-color"') < t.search(SCRIPT), `${indirizzo}: theme-color prima dello script`);
    assert.doesNotMatch(t, /lancio\.js/, `${indirizzo}: il video di lancio è stato tolto il 18/12/2026`);
  }
});

test('lo script: una volta per sessione, non nel foglio del catalogo né con «riduci movimento»; cache lunga con ?v= e logo servito', async () => {
  biscotti.cookie = '';
  const t = await (await chiedi('/login')).text();
  const indirizzo = t.match(SCRIPT)[0].match(/src="([^"]+)"/)[1];
  let r = await chiedi(indirizzo);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /javascript/);
  assert.match(r.headers.get('cache-control'), /max-age=31536000, immutable/);
  const js = await r.text();
  assert.match(js, /sessionStorage\.getItem\(CHIAVE\)/);
  assert.match(js, /window\.top !== window\.self/);
  assert.match(js, /prefers-reduced-motion: reduce/);
  // il logo che usa esiste ed è un'immagine webp
  const logo = js.match(/'(\/img\/apertura\/icona\.webp)\?v=\d+'/);
  assert.ok(logo, 'indirizzo del logo nello script');
  r = await chiedi(logo[1]);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /image\/webp/);
});

test('collegati: c\'è per l\'installatore e il corriere, non per il banco', async () => {
  biscotti.cookie = '';
  assert.equal((await chiedi('/login', form({ username: 'prova', password: 'password-di-prova' }))).status, 302);
  assert.match(await (await chiedi('/home')).text(), SCRIPT, 'home dell\'installatore');

  biscotti.cookie = '';
  assert.equal((await chiedi('/login', form({ profilo: 'corriere', email: 'corriere@example.com', password: 'password-corriere' }))).status, 302);
  assert.match(await (await chiedi('/corriere')).text(), SCRIPT, 'area del corriere');

  biscotti.cookie = '';
  const attivoPrima = banco.attivo;
  banco.attivo = true;
  try {
    assert.equal((await chiedi('/login', form({ username: 'banco', password: 'password-di-prova' }))).status, 302);
    const r = await chiedi('/distributore');
    assert.equal(r.status, 200);
    assert.doesNotMatch(await r.text(), /apertura\.js/, 'home del banco');
  } finally {
    banco.attivo = attivoPrima;
    biscotti.cookie = '';
  }
});

test('nessun errore inatteso nel log del server durante le prove', () => {
  assert.deepEqual(erroriServer, []);
});
