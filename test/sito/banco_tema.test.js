// Banco: le due versioni dell'aspetto («Sobrio» predefinito, «Deciso»), scelte dalla tendina del cerchio e tenute in un cookie (src/comune/tema_banco.js).
// Il server vero con un DB finto in memoria: vedi test/sito/_aiuti/server_finto.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const aiuti = require('./_aiuti/server_finto');
const { temaDaCookie } = require('../../src/comune/tema_banco');

aiuti.avvia(38490);
const { banco, biscotti, chiedi, form } = aiuti;

test('tema dal cookie: solo i due valori ammessi, altrimenti sobrio', () => {
  assert.equal(temaDaCookie(''), 'sobrio');
  assert.equal(temaDaCookie('a=1; tema_banco=vivace'), 'vivace');
  assert.equal(temaDaCookie('tema_banco=sobrio; b=2'), 'sobrio');
  assert.equal(temaDaCookie('tema_banco=rosa'), 'sobrio');
  assert.equal(temaDaCookie('altro_tema_banco=vivace'), 'sobrio');
});

test('aspetto del banco: sobrio di partenza, «Deciso» dalla tendina, solo per il banco', async () => {
  biscotti.cookie = '';
  banco.attivo = true;
  try {
    let r = await chiedi('/login', form({ username: 'banco', password: 'password-di-prova' }));
    assert.equal(r.status, 302);
    r = await chiedi('/distributore');
    let t = await r.text();
    assert.match(t, /<html lang="it" data-aspetto-banco="sobrio">/);
    // la scelta nella tendina, con la versione attiva segnata
    assert.match(t, /<form class="tendina-tema" method="POST" action="\/distributore\/tema">/);
    assert.match(t, /value="sobrio" class="attiva" aria-pressed="true">Sobrio</);
    assert.match(t, /value="vivace" class="" aria-pressed="false">Deciso</);

    // si sceglie «Deciso» dallo Storico: si torna lì e il cookie resta
    r = await chiedi('/distributore/tema', form({ tema: 'vivace', torna: '/distributore/storico' }));
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), '/distributore/storico');
    const cookie = (r.headers.getSetCookie() || []).find((c) => c.startsWith('tema_banco='));
    assert.match(cookie, /^tema_banco=vivace;/);
    assert.match(cookie, /HttpOnly/);
    // chiedi() sostituisce i cookie con quelli dell'ultima risposta che ne manda: il tema si rimette ogni volta, come farebbe il browser
    const conTema = () => { if (!/tema_banco=vivace/.test(biscotti.cookie)) biscotti.cookie = biscotti.cookie.replace(/(^|; )tema_banco=[a-z]+/, '') + '; tema_banco=vivace'; };
    for (const pagina of ['/distributore', '/distributore/storico', '/distributore/clienti', '/distributore/anagrafica']) {
      conTema();
      t = await (await chiedi(pagina)).text();
      assert.match(t, /<html lang="it" data-aspetto-banco="vivace">/, pagina);
    }
    assert.match(t, /value="vivace" class="attiva" aria-pressed="true">Deciso</);

    // un ritorno fuori dal banco o un tema sconosciuto non passano
    r = await chiedi('/distributore/tema', form({ tema: 'rosa', torna: '//esempio.com/x' }));
    assert.equal(r.headers.get('location'), '/distributore');
    assert.match((r.headers.getSetCookie() || []).join(), /tema_banco=sobrio;/);
    r = await chiedi('/distributore/tema', form({ tema: 'sobrio', torna: 'https://esempio.com/distributore' }));
    assert.equal(r.headers.get('location'), '/distributore');
  } finally {
    banco.attivo = false;
  }
});

test('il sito dell\'installatore non ha il tema del banco', async () => {
  biscotti.cookie = 'tema_banco=vivace';
  let r = await chiedi('/login', form({ username: 'prova', password: 'password-di-prova' }));
  assert.equal(r.status, 302);
  biscotti.cookie += '; tema_banco=vivace';
  r = await chiedi('/distributore/tema', form({ tema: 'vivace' }));
  assert.notEqual(r.status, 303, 'la rotta è solo del banco');
  r = await chiedi('/carrello');
  const t = await r.text();
  assert.doesNotMatch(t, /data-aspetto-banco/);
});
