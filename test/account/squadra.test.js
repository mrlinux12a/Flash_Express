const test = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const db = require('../../db');
const squadra = require('../../src/logica/account/squadra');
const { requireRole } = require('../../src/middleware/auth');

test('squadra: nome utente già usato rifiutato, accesso solo con password giusta e impresa attiva', async (t) => {
  const hash = bcrypt.hashSync('parola-lunga', 4);
  let attiva = true;
  t.mock.method(db, 'prepare', (sql) => ({
    all: async () => [],
    get: async () => {
      if (/FROM users WHERE LOWER/.test(sql)) return { id: 1 };
      if (/FROM membri_squadra WHERE username/.test(sql)) return { id: 3, impresa_id: 1, nome: 'Ugo', cognome: 'Neri', username: 'ugo', password_hash: hash };
      return attiva ? { id: 1, ragione_sociale: 'Rossi' } : undefined;
    },
    run: async () => ({ changes: 1 }),
  }));
  const esito = await squadra.crea(1, { nome: 'Ugo', cognome: 'Neri', username: 'ugo', password: 'parola-lunga', ripeti: 'parola-lunga' });
  assert.match(esito.errore, /già usato/);
  assert.equal((await squadra.accesso('UGO', 'parola-lunga')).membro.nome, 'Ugo Neri');
  assert.equal(await squadra.accesso('ugo', 'sbagliata'), null);
  attiva = false;
  assert.equal(await squadra.accesso('ugo', 'parola-lunga'), null);
});

test('squadra: il dipendente non entra nel profilo e non tocca l’account', () => {
  const prova = (method, path) => {
    const fatto = {};
    const req = { app: { locals: {} }, method, path, session: { user: { ruolo: 'cliente', membro: { id: 3 } } }, get: () => '', headers: {}, originalUrl: path };
    const res = {
      locals: {}, app: { locals: {} },
      redirect: (a) => { fatto.va = a; }, status(s) { fatto.stato = s; return this; }, render: () => {}, json: () => {}, type() { return this; }, send: () => {},
    };
    requireRole('cliente')(req, res, () => { fatto.passa = true; });
    return fatto;
  };
  assert.equal(prova('GET', '/profilo').va, '/account/squadra');
  assert.equal(prova('POST', '/profilo/elimina').stato, 403);
  assert.equal(prova('POST', '/account/squadra').stato, 403);
  assert.equal(prova('GET', '/storico').passa, true);
});

test('squadra: il dipendente vede solo i suoi ordini, il titolare tutti', async (t) => {
  const ambito = require('../../src/logica/account/ambito');
  t.mock.method(db, 'prepare', () => ({ all: async () => [{ id: 5, order_id: 50 }] }));
  const righe = [{ id: 50 }, { id: 51 }];
  assert.deepEqual(await ambito.soloMiei(righe, 'ordini'), righe);
  await ambito.per(3, async () => {
    assert.deepEqual(await ambito.soloMiei(righe, 'ordini'), [{ id: 50 }]);
    const m = await ambito.miei();
    assert.equal(ambito.notificaMia({ link: '/ordini/51' }, m), false);
    assert.equal(ambito.notificaMia({ request_id: 5 }, m), true);
    assert.equal(ambito.notificaMia({ link: '/account' }, m), true);
  });
});

test('squadra: il titolare modifica un profilo; nome utente altrui rifiutato', async (t) => {
  let preso = true;
  const scritte = [];
  t.mock.method(db, 'prepare', (sql) => ({
    all: async () => [],
    get: async () => {
      if (/SELECT nome, cognome, username/.test(sql)) return { nome: 'Ugo', cognome: 'Neri', username: 'ugo' };
      return preso && /FROM users/.test(sql) ? { id: 9 } : undefined;
    },
    run: async (...valori) => { scritte.push([sql, valori]); return { changes: 1 }; },
  }));
  const dati = { nome: 'Ugo', cognome: 'Bianchi', username: 'ugo.b' };
  assert.match((await squadra.modifica(1, 3, dati)).errore, /già usato/);
  assert.equal(scritte.length, 0);
  preso = false;
  assert.equal((await squadra.modifica(1, 3, dati)).ok, true);
  assert.deepEqual(scritte[0][1], ['Ugo', 'Bianchi', 'ugo.b', 3, 1]);
});
