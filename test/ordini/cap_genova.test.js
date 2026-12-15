// Il CAP delle vie di Genova dalla tabella (src/logica/ordini/cap_genova.js, db/dati/cap_vie_genova.json).
const test = require('node:test');
const assert = require('node:assert');
const cap = require('../../src/logica/ordini/cap_genova');

test('cap Genova: ordine delle parole e articoli non contano, civici pari/dispari e «restanti», via sconosciuta', () => {
  assert.equal(cap.capPerVia('Salita Preli'), '16138');
  assert.equal(cap.capPerVia('Via Giuseppe Cesare Abba'), '16151');
  assert.equal(cap.capPerVia('via delle acacie'), '16138');
  assert.equal(cap.capPerVia('Salita Acquamarsa', '12'), '16162');
  assert.equal(cap.capPerVia('Salita Acquamarsa', '7'), '16162');
  assert.equal(cap.capPerVia('Salita Acquamarsa', '40'), '16159');
  assert.equal(cap.capPerVia('Salita Acquamarsa', ''), '');
  assert.equal(cap.capPerVia('Via Che Non Esiste Da Nessuna Parte'), '');
  assert.equal(cap.eGenova('Genova (GE)'), true);
  assert.equal(cap.eGenova('Sori'), false);
});
