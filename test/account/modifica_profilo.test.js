const test = require('node:test');
const assert = require('node:assert');
const db = require('../../db');
const codiceTelefono = require('../../src/logica/account/codice_telefono');
const modifica = require('../../src/logica/account/modifica_profilo');
const modifiche = require('../../src/logica/account/modifiche_anagrafica');
const anagrafiche = require('../../src/logica/account/anagrafiche');
const tokenApp = require('../../src/logica/account/token_app');
const { conCache } = require('../../src/comune/memo');

test('codice per la password: giusto vale una volta, dopo 5 sbagli non vale più, scade, al massimo 3 invii', async (t) => {
  const log = [];
  t.mock.method(console, 'log', (x) => log.push(x));
  const sessione = {};
  const utente = { id: 901, username: 'prova', telefono: '333 0000001', email: '' };
  const chiedi = async (ora) => {
    const e = await codiceTelefono.richiedi(sessione, utente, { locale: true, ora });
    return { e, codice: log.length ? log[log.length - 1].slice(-6) : '' };
  };
  const uno = await chiedi(1000);
  assert.deepStrictEqual(uno.e, { ok: true, canale: 'log', cifre: '001' });
  assert.equal(codiceTelefono.verifica(sessione, 901, uno.codice, 2000), true);
  assert.equal(codiceTelefono.verifica(sessione, 901, uno.codice, 2000), false, 'si consuma');
  const due = await chiedi(3000);
  for (let i = 0; i < 5; i++) assert.equal(codiceTelefono.verifica(sessione, 901, 'x', 4000), false);
  assert.equal(codiceTelefono.verifica(sessione, 901, due.codice, 4000), false);
  const tre = await chiedi(5000);
  assert.equal(codiceTelefono.verifica(sessione, 901, tre.codice, 5000 + 11 * 60 * 1000), false, 'scaduto');
  assert.equal((await chiedi(6000)).e.ok, false, 'quarto invio');
});

test('modifica del profilo: i valori sbagliati non arrivano al database', async (t) => {
  t.mock.method(db, 'prepare', () => { throw new Error('non doveva scrivere'); });
  assert.equal((await modifica.salvaContatti(1, { telefono: 'abc', email: 'a@b.it' })).ok, false);
  assert.equal((await modifica.salvaContatti(1, { telefono: '333 0000001', email: 'no' })).ok, false);
  assert.equal((await modifica.salvaDati(1, { ragione_sociale: 'X' })).ok, false);
  assert.equal((await modifica.salvaUtente(1, { username: 'due parole' })).ok, false);
});

test('sincronia fra dispositivi: ogni modifica riuscita fa rileggere subito intestazione del sito e utente dell\'app', async (t) => {
  t.mock.method(db, 'prepare', () => ({ get: async () => undefined, run: async () => ({}) }));
  t.mock.method(modifiche, 'leggiPrima', async () => ({}));
  t.mock.method(modifiche, 'registra', async () => {});
  const intestazioneDimenticata = t.mock.method(anagrafiche.intestazioneCliente, 'dimentica', () => {});
  const tokenDimenticati = t.mock.method(tokenApp, 'dimenticaUtente', () => {});
  assert.equal((await modifica.salvaContatti(7, { telefono: '333 0000001', email: 'a@b.it' })).ok, true);
  assert.equal((await modifica.salvaUtente(7, { username: 'nuovo.nome' })).ok, true);
  assert.equal(
    (await modifica.salvaDati(7, { ragione_sociale: 'Rossi Impianti', partita_iva: '12345678901', indirizzo: 'Via Roma 1', cap: '16100', citta: 'Genova', provincia: 'ge', tipo_soggetto: Object.keys(anagrafiche.TIPI_SOGGETTO)[0] })).ok,
    true
  );
  assert.deepStrictEqual(intestazioneDimenticata.mock.calls.map((c) => c.arguments), [[7], [7], [7]]);
  assert.deepStrictEqual(tokenDimenticati.mock.calls.map((c) => c.arguments), [[7], [7], [7]]);
});

test('sincronia fra dispositivi: una modifica rifiutata non svuota nessuna memoria', async (t) => {
  const intestazioneDimenticata = t.mock.method(anagrafiche.intestazioneCliente, 'dimentica', () => {});
  const tokenDimenticati = t.mock.method(tokenApp, 'dimenticaUtente', () => {});
  assert.equal((await modifica.salvaContatti(7, { telefono: 'abc', email: 'a@b.it' })).ok, false);
  assert.equal(intestazioneDimenticata.mock.callCount(), 0);
  assert.equal(tokenDimenticati.mock.callCount(), 0);
});

test('conCache: dimentica(...) fa rileggere solo quella voce', async () => {
  let letture = 0;
  const leggi = conCache(60000, async (id) => ({ id, n: ++letture }));
  const a1 = await leggi(1);
  await leggi(2);
  assert.equal(await leggi(1), a1, 'in memoria');
  leggi.dimentica(1);
  const a2 = await leggi(1);
  assert.notEqual(a2, a1);
  assert.equal(letture, 3, 'l\'altra voce non è stata toccata');
});
