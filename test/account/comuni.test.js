// La ricerca dei comuni per il campo «Città» della registrazione (src/logica/account/comuni.js): con un elenco piccolo, senza il file vero.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const comuni = require('../../src/logica/account/comuni');

const file = path.join(os.tmpdir(), 'comuni_prova_' + process.pid + '.json');
fs.writeFileSync(file, JSON.stringify([
  { nome: 'Genova', sigla: 'GE', cap: ['16121', '16138'], provincia: { nome: 'Genova' } },
  { nome: 'Sant\'Olcese', sigla: 'GE', cap: ['16010'], provincia: { nome: 'Genova' } },
  { nome: 'Genzano di Roma', sigla: 'RM', cap: ['00045'], provincia: { nome: 'Roma' } },
  { nome: 'Santa Margherita Ligure', sigla: 'GE', cap: ['16038'], provincia: { nome: 'Genova' } },
  { nome: 'Forlì', sigla: 'FC', cap: ['47121'], provincia: { nome: 'Forlì-Cesena' } },
]));
const lista = comuni.carica(file);
test.after(() => fs.unlinkSync(file));

test('comuni: inizio del nome, accenti, apostrofi, parole interne, refusi e CAP', () => {
  assert.deepEqual(comuni.cerca('gen', { lista }).map((c) => c.nome), ['Genova', 'Genzano di Roma']);
  assert.equal(comuni.cerca('genova', { lista })[0].provincia, 'GE');
  assert.equal(comuni.cerca('forli', { lista })[0].nome, 'Forlì');
  assert.equal(comuni.cerca('sant olc', { lista })[0].nome, 'Sant\'Olcese');
  assert.equal(comuni.cerca('margherita', { lista })[0].nome, 'Santa Margherita Ligure');
  assert.equal(comuni.cerca('genva', { lista })[0].nome, 'Genova');
  assert.deepEqual(comuni.cerca('16138', { lista }).map((c) => c.nome), ['Genova']);
  assert.deepEqual(comuni.cerca('g', { lista }), []);
});
