const test = require('node:test');
const assert = require('node:assert');
const { componi } = require('../../src/logica/banco/esporta_storico');

const ordine = (id, extra = {}) => ({
  id, cliente_id: 5, cliente_nome: 'Rossi; Impianti', partita_iva: '02345678911', cliente_citta: 'Genova', creato_il: '2026-12-12 10:00:00',
  stato: 'inviato', consegnato_il: null, importi: { imponibile: 10, iva: 2.2, totale: 12.2 },
  righe: [{ codice_snapshot: 'C1', nome_snapshot: '=formula', quantita: 2, cad: 6.1, totale: 12.2 }], ...extra,
});

test('file dello Storico: ordini, articoli e clienti, per Excel italiano', () => {
  const righe = (tipo) => componi(tipo, [ordine(1), ordine(2)]).slice(1).trim().split('\r\n');
  assert.equal(componi('ordini', []).charCodeAt(0), 0xfeff);
  assert.equal(righe('ordini').length, 3);
  assert.match(righe('ordini')[1], /#1;"Rossi; Impianti";02345678911;Genova;Da preparare;1;2;10,00;2,20;12,20$/);
  assert.match(righe('articoli')[1], /;C1;'=formula;2;6,10;12,20$/);
  assert.equal(righe('clienti')[1], '"Rossi; Impianti";02345678911;Genova;2;20,00;4,40;24,40');
});
