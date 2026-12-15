const test = require('node:test');
const assert = require('node:assert');
const db = require('../../db');
const pricing = require('../../src/logica/pagamenti/pricing');
const notifiche = require('../../src/logica/notifiche/notifiche');

test('promemoria al banco: parte dopo 5 minuti senza risposta, mai con una finestra di 5 minuti o meno', async (t) => {
  let minuti = 10;
  t.mock.method(pricing, 'getFinestraMinuti', async () => minuti);
  const richieste = require('../../src/logica/ordini/richieste');
  const lette = [];
  t.mock.method(db, 'prepare', (sql) => ({
    all: async (...p) => { lette.push([sql, p]); return [{ request_id: 7, distributor_id: 2, cliente: 'Rossi', secondi: 290 }]; },
  }));
  const mandate = [];
  t.mock.method(notifiche, 'notificaDistributore', async (id, n) => { mandate.push([id, n]); });
  assert.equal(await richieste.ricordaBanco(), 1);
  assert.deepStrictEqual(lette[0][1], [300, 'Richiesta ancora da confermare', 600], 'al massimo 5 minuti dalla scadenza');
  assert.equal(mandate[0][0], 2);
  assert.equal(mandate[0][1].testo, 'Rossi — restano 5 min per confermare.');
  assert.equal(mandate[0][1].tipo, 'nuova_richiesta');
  minuti = 5;
  assert.equal(await richieste.ricordaBanco(), 0);
  assert.equal(lette.length, 1);
});
