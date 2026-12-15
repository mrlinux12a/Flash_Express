const test = require('node:test');
const assert = require('node:assert');
const db = require('../../db');
const whatsapp = require('../../src/logica/whatsapp/whatsapp');

test('telefono dedicato (WHATSAPP_CODICI=1): manda il codice al numero dell\'account, niente coda dei corrieri', async (t) => {
  const prima = { ...process.env };
  t.after(() => { process.env = prima; whatsapp._prova.impostaSocket(null); });
  delete process.env.WHATSAPP_ATTIVO;
  delete process.env.WHATSAPP_PROVA_NUMERO;
  process.env.WHATSAPP_CODICI = '1';
  const mandati = [];
  whatsapp._prova.impostaSocket({
    onWhatsApp: async (n) => [{ exists: n !== '390100000000' }],
    sendMessage: async (a, m) => { mandati.push([a, m.text]); return { key: { id: 'x' + mandati.length } }; },
  });
  t.mock.method(db, 'prepare', () => { throw new Error('la coda non si legge'); });
  await whatsapp.svuotaCoda();
  assert.equal(await whatsapp.inviaDiretto('340 1234567', 'codice 1'), true);
  assert.deepStrictEqual(mandati, [['393401234567@s.whatsapp.net', 'codice 1']]);
  assert.equal(await whatsapp.inviaDiretto('010 0000000', 'codice 2'), false, 'numero senza WhatsApp');
  delete process.env.WHATSAPP_CODICI;
  assert.equal(await whatsapp.inviaDiretto('340 1234567', 'codice 3'), false, 'spento');
});
