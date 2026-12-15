// Zone delle filiali (11/12/2026): dal CAP della consegna la richiesta va solo a Staglieno o solo a Fegino; un CAP fuori zona la manda a tutte.
const test = require('node:test');
const assert = require('node:assert');
const { capDaDestinazione, filialePerCap, filtraPerZona } = require('../../src/logica/ordini/zone_filiali');
const { ZONE_FILIALI } = require('../../src/config/zone_filiali');

const fegino = { id: 2, nome: 'BOREA SRL', filiale: 'Banco Genova Fegino', ditta_id: 1 };
const staglieno = { id: 181, nome: 'BOREA SRL', filiale: 'Banco Genova Staglieno', ditta_id: 1 };
const altra = { id: 9, nome: 'ALTRA SPA', filiale: 'Banco Genova', ditta_id: 2 };

test('il CAP si legge dalla riga dell\'indirizzo composta dal carrello, non dal civico', () => {
  assert.strictEqual(capDaDestinazione('Via Puggia 22 int. 3, 16131 Genova (GE)'), '16131');
  assert.strictEqual(capDaDestinazione('Via Lunga 16126 int. 1, 16151 Genova'), '16151');
  assert.strictEqual(capDaDestinazione('Via senza cap'), '');
  assert.strictEqual(capDaDestinazione(null), '');
});

test('ogni CAP degli elenchi ha una filiale sola', () => {
  const visti = new Set();
  for (const capi of Object.values(ZONE_FILIALI)) for (const c of capi) { assert.ok(!visti.has(c), 'CAP doppio ' + c); visti.add(c); }
  assert.strictEqual(visti.size, 27 + 16);
  assert.strictEqual(filialePerCap('16131'), 'Staglieno');
  assert.strictEqual(filialePerCap('16167'), 'Staglieno');
  assert.strictEqual(filialePerCap('16149'), 'Fegino');
  assert.strictEqual(filialePerCap('16164'), 'Fegino');
  assert.strictEqual(filialePerCap('16100'), null);
});

test('CAP di Staglieno: la richiesta va solo a Staglieno (le altre ditte restano)', () => {
  const r = filtraPerZona([fegino, staglieno, altra], 'Via Puggia 22, 16131 Genova');
  assert.deepStrictEqual(r.candidati.map((d) => d.id), [181, 9]);
  assert.strictEqual(r.filiale, 'Staglieno');
});

test('CAP di Fegino: solo Fegino', () => {
  const r = filtraPerZona([fegino, staglieno], 'Via Cantore 266r, 16149 Genova');
  assert.deepStrictEqual(r.candidati.map((d) => d.id), [2]);
});

test('CAP fuori zona: tutte le filiali, come prima', () => {
  const r = filtraPerZona([fegino, staglieno], 'Via Roma 1, 16035 Rapallo');
  assert.deepStrictEqual(r.candidati.map((d) => d.id), [2, 181]);
  assert.strictEqual(r.filiale, null);
});

test('filiale della zona chiusa: la sorella non la sostituisce', () => {
  const r = filtraPerZona([fegino], 'Via Puggia 22, 16131 Genova', { tutti: [fegino, staglieno] });
  assert.deepStrictEqual(r.candidati, []);
});
