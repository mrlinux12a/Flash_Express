// Il registro delle ricerche degli installatori (src/logica/catalogo/ricerche.js, docs/piano-admin.md «Ricerche degli idraulici») con un database finto: cosa si
// salva (testo pulito, numero di risultati, ambito, origine), cosa no (troppo corto, utente o origine sbagliati), che i valori viaggino SEMPRE come parametri e che
// un guasto o la tabella mancante non arrivino mai a chi cerca. L'unione delle battute («valv» → «valvola») si prova su Postgres vero in
// test/admin/admin_postgres.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');

const chiamate = [];
let errore = null; // l'errore che la prossima query deve dare
const percorsoDb = require.resolve('../../db');
require.cache[percorsoDb] = {
  id: percorsoDb, filename: percorsoDb, loaded: true,
  exports: {
    prepare: (sql) => ({
      run: async (...valori) => {
        chiamate.push({ sql: sql.replace(/\s+/g, ' ').trim(), valori });
        if (errore) { const e = errore; errore = null; throw e; }
        return { changes: 1 };
      },
    }),
  },
};

const ricerche = require('../../src/logica/catalogo/ricerche');

// Silenzia la console durante `fn` e ritorna quello che ci è stato scritto.
async function conConsole(fn) {
  const scritto = [];
  const [w, e] = [console.warn, console.error];
  console.warn = (...a) => scritto.push(a.join(' '));
  console.error = (...a) => scritto.push(a.join(' '));
  try { await fn(); } finally { [console.warn, console.error] = [w, e]; }
  return scritto;
}

test('il testo si salva pulito: spazi ripetuti ridotti, al massimo 100 caratteri, niente sotto i 2', () => {
  assert.equal(ricerche.testoPulito('  valvola   a  sfera '), 'valvola a sfera');
  assert.equal(ricerche.testoPulito('a'), '');
  assert.equal(ricerche.testoPulito('   '), '');
  assert.equal(ricerche.testoPulito(null), '');
  assert.equal(ricerche.testoPulito('x'.repeat(300)).length, 100);
});

test('una ricerca: una sola istruzione, valori tutti come parametri, risultati contati come schede, ambito e origine', async () => {
  chiamate.length = 0;
  const elenco = Object.assign([{ id: 1 }, { id: 2 }], { troncato: true });
  const q = "valvola'; DROP TABLE users; --";
  assert.equal(await ricerche.registra({ utenteId: 7, q, risultati: elenco, ambito: { categoria: 'idraulica', sottocategoria: 'valvole' } }), true);
  assert.equal(chiamate.length, 1);
  const { sql, valori } = chiamate[0];
  assert.match(sql, /^WITH ultima AS/);
  assert.match(sql, /INSERT INTO ricerche/);
  assert.ok(!sql.includes('valvola'), 'il testo cercato non entra mai nella query');
  assert.equal((sql.match(/\?/g) || []).length, valori.length, 'un valore per ogni segnaposto');
  assert.deepEqual(valori, [
    7,
    q, 2, 1,
    'sito', 'idraulica', 'valvole', null, ricerche.FINESTRA_UNIONE_SEC,
    q, q, q,
    7, q, 2, 1, 'idraulica', 'valvole', null, 'sito',
  ]);

  chiamate.length = 0;
  await ricerche.registra({ utenteId: '9', q: 'raccordo', risultati: 0, origine: 'app' });
  assert.deepEqual(chiamate[0].valori.slice(-8), [9, 'raccordo', 0, 0, null, null, null, 'app']);
});

test('non si salva niente con un testo troppo corto, senza utente o con un\'origine sconosciuta', async () => {
  chiamate.length = 0;
  assert.equal(await ricerche.registra({ utenteId: 7, q: 'v', risultati: [] }), false);
  assert.equal(await ricerche.registra({ utenteId: null, q: 'valvola', risultati: [] }), false);
  assert.equal(await ricerche.registra({ utenteId: 'abc', q: 'valvola', risultati: [] }), false);
  assert.equal(await ricerche.registra({ utenteId: 7, q: 'valvola', risultati: [], origine: 'banco' }), false);
  assert.equal(chiamate.length, 0);
});

test('un guasto non arriva a chi cerca: tabella mancante scritta una volta sola nel log, altri errori una riga ciascuno', async () => {
  const mancante = Object.assign(new Error('relation "ricerche" does not exist'), { code: '42P01' });
  const scritto = await conConsole(async () => {
    errore = mancante;
    assert.equal(await ricerche.registra({ utenteId: 7, q: 'valvola', risultati: [] }), false);
    errore = mancante;
    assert.equal(await ricerche.registra({ utenteId: 7, q: 'valvola', risultati: [] }), false);
    errore = new Error('connessione caduta');
    assert.equal(await ricerche.registra({ utenteId: 7, q: 'valvola', risultati: [] }), false);
  });
  assert.equal(scritto.filter((s) => s.includes('non esiste')).length, 1);
  assert.equal(scritto.filter((s) => s.includes('connessione caduta')).length, 1);
});

test('eliminazione dell\'account: si cancellano le sue ricerche, e senza la tabella non succede niente', async () => {
  chiamate.length = 0;
  await ricerche.cancellaDiUtente(7);
  assert.deepEqual(chiamate[0], { sql: 'DELETE FROM ricerche WHERE utente_id = ?', valori: [7] });
  errore = Object.assign(new Error('relation "ricerche" does not exist'), { code: '42P01' });
  const scritto = await conConsole(() => ricerche.cancellaDiUtente(7));
  assert.deepEqual(scritto, []);
});
