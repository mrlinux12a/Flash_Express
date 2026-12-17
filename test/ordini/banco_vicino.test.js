// Prove del banco più vicino al cantiere (docs/ditte-e-filiali.md, «Banco più vicino al cantiere»): fra le filiali aperte di una ditta la richiesta parte
// solo verso la più vicina alla posizione mandata con l'invio; quando le posizioni non bastano parte verso tutte, come prima. DB finto che tiene le
// query: nessun accesso al database vero. Si lancia con `npm test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const SEMPRE_APERTO = Object.fromEntries(['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].map((g) => [g, [['00:00', '23:59']]]));
const config = { servizio_pct: '10', iva_pct: '22', spedizione_fissa: '5', ordine_minimo: '33', finestra_conferma_min: '10' };

// Le posizioni vere dei due banchi Borea (quelle salvate prima del ritiro provvisorio) e due cantieri.
const FEGINO = { lat: 44.4470549, lng: 8.8890734 };
const STAGLIENO = { lat: 44.4245244, lng: 8.9484645 };
const ENOTECA = { lat: 44.4127894, lng: 8.8890556 };
const SESTRI = { lat: 44.4262, lng: 8.8486 }; // Via Sestri, Sestri Ponente
const MARASSI = { lat: 44.4176, lng: 8.9467 }; // Via Bobbio, Marassi

const chiamate = [];
let banchiAttivi = [];
let posizioniDb = []; // le righe di posizioniFiliali: { id, lat, lng }
let posizioniRotte = false;
const dbFinto = {
  prepare: (sql) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    const esegui = async (modo, p) => {
      chiamate.push({ s, p, modo });
      if (/FROM config WHERE chiave/.test(s)) return config[p[0]] !== undefined ? [{ valore: config[p[0]] }] : [];
      if (/^SELECT \* FROM distributors WHERE attivo = 1/.test(s)) return banchiAttivi;
      if (/LEFT JOIN LATERAL/.test(s)) {
        if (posizioniRotte) throw new Error('connessione caduta');
        return posizioniDb.filter((r) => p[0].includes(r.id));
      }
      if (/^SELECT id FROM users WHERE distributor_id = \?/.test(s)) return [{ id: 1000 + p[0] }];
      if (modo === 'run') return { changes: 1, lastInsertRowid: 321 };
      return [];
    };
    return {
      all: (...p) => esegui('all', p),
      get: async (...p) => (await esegui('get', p))[0] || null,
      run: (...p) => esegui('run', p),
    };
  },
  transaction: (fn) => (...a) => fn(...a),
};
const percorsoDb = require.resolve(path.join(__dirname, '..', '..', 'db', 'index.js'));
require.cache[percorsoDb] = { id: percorsoDb, filename: percorsoDb, loaded: true, exports: dbFinto };

const bancoVicino = require('../../src/logica/ordini/banco_vicino');
const richieste = require('../../src/logica/ordini/richieste');

const borea = (id, filiale) => ({ id, nome: 'BOREA SRL', filiale, ditta_id: 7, orari: SEMPRE_APERTO });
const posizioni = (voci) => new Map(voci);
const ids = (lista) => lista.map((d) => d.id);
const cliente = (pos, extra = {}) => ({ id: 1, zona: 'Genova', ragione_sociale: 'Rossi', geo_consenso: 1, geo_lat: pos.lat, geo_lng: pos.lng, ...extra });

test('scegliPiuVicini: Sestri Ponente va a Fegino, Marassi a Staglieno', () => {
  const banchi = [borea(2, 'Banco Genova Fegino'), borea(181, 'Banco Genova Staglieno')];
  const pos = posizioni([[2, FEGINO], [181, STAGLIENO]]);
  const sestri = bancoVicino.scegliPiuVicini(banchi, pos, SESTRI);
  assert.deepEqual(ids(sestri.candidati), [2]);
  assert.equal(sestri.scelte.length, 1, 'una ditta con una filiale lasciata fuori');
  assert.deepEqual(sestri.scelte[0].map((x) => [x.banco.id, x.scelto]), [[2, true], [181, false]]);
  assert.ok(sestri.scelte[0][0].km < sestri.scelte[0][1].km);
  assert.deepEqual(ids(bancoVicino.scegliPiuVicini(banchi, pos, MARASSI).candidati), [181]);
});

test('scegliPiuVicini: quando non si può scegliere partono tutte, come prima', () => {
  const banchi = [borea(2, 'Fegino'), borea(181, 'Staglieno')];
  // Ritiro provvisorio: le due filiali hanno la stessa posizione (l'enoteca).
  const stessa = bancoVicino.scegliPiuVicini(banchi, posizioni([[2, ENOTECA], [181, ENOTECA]]), SESTRI);
  assert.deepEqual(ids(stessa.candidati), [2, 181]);
  assert.deepEqual(stessa.scelte, [], 'nessuna scelta da scrivere nel log');
  // Cantiere senza posizione.
  assert.deepEqual(ids(bancoVicino.scegliPiuVicini(banchi, posizioni([[2, FEGINO], [181, STAGLIENO]]), null).candidati), [2, 181]);
  // Una filiale senza posizione.
  assert.deepEqual(ids(bancoVicino.scegliPiuVicini(banchi, posizioni([[2, FEGINO]]), SESTRI).candidati), [2, 181]);
  // Cantiere quasi alla stessa distanza dalle due (entro PARI_KM): tutte e due.
  const mezzo = { lat: (FEGINO.lat + STAGLIENO.lat) / 2, lng: (FEGINO.lng + STAGLIENO.lng) / 2 };
  assert.deepEqual(ids(bancoVicino.scegliPiuVicini(banchi, posizioni([[2, FEGINO], [181, STAGLIENO]]), mezzo).candidati), [2, 181]);
});

test('scegliPiuVicini: si sceglie solo fra filiali della stessa ditta, e l’ordine non cambia', () => {
  const altra = { id: 4, nome: 'ALTRA SRL', filiale: '', ditta_id: 9 };
  const senzaDitta = { id: 5, nome: 'SOLA', filiale: '', ditta_id: null };
  const banchi = [altra, borea(181, 'Staglieno'), senzaDitta, borea(2, 'Fegino')];
  const pos = posizioni([[2, FEGINO], [181, STAGLIENO], [4, MARASSI], [5, MARASSI]]);
  assert.deepEqual(ids(bancoVicino.scegliPiuVicini(banchi, pos, SESTRI).candidati), [4, 5, 2], 'le altre ditte restano, di Borea solo Fegino');
});

test('posizioneCantiere: solo la posizione mandata dall’installatore', () => {
  assert.deepEqual(bancoVicino.posizioneCantiere(cliente(SESTRI)), SESTRI);
  assert.equal(bancoVicino.posizioneCantiere(cliente(SESTRI, { geo_consenso: 0 })), null, 'senza consenso');
  assert.equal(bancoVicino.posizioneCantiere(cliente({ lat: null, lng: null })), null, 'senza coordinate (Number(null) sarebbe 0)');
  assert.equal(bancoVicino.posizioneCantiere({ id: 1, zona: 'Genova' }), null, 'riga senza le colonne geo_*');
  const sede = require('../../src/logica/account/sede_installatori');
  assert.equal(bancoVicino.posizioneCantiere(cliente({ lat: sede.lat, lng: sede.lng })), null, 'la sede provvisoria di Via Puggia non è un cantiere');
  assert.deepEqual(bancoVicino.posizioneCantiere(cliente({ lat: 44.4007, lng: 8.9663 })), { lat: 44.4007, lng: 8.9663 }, 'un cantiere vero in Albaro sì');
  assert.equal(bancoVicino.posizioneCantiere(null), null);
});

const righeCarrello = [{ prodotto: { id: 1, codice: 'C1', nome: 'P1', prezzo_listino: 54.5, sconto_base_pct: 0, raee: 0 }, quantita: 1 }];
const prepara = (banchi, pos) => {
  chiamate.length = 0;
  banchiAttivi = banchi;
  posizioniDb = pos;
  posizioniRotte = false;
};
const risposteCreate = () => chiamate.filter((c) => /^INSERT INTO request_responses/.test(c.s)).map((c) => c.p[1]);
const notificati = () => chiamate.filter((c) => /^INSERT INTO notifications/.test(c.s)).map((c) => c.p[0]);

test('creaRichiesta: la richiesta e la notifica arrivano solo alla filiale più vicina al cantiere', async () => {
  prepara([borea(2, 'Banco Genova Fegino'), borea(181, 'Banco Genova Staglieno')], [{ id: 2, ...FEGINO }, { id: 181, ...STAGLIENO }]);
  const { candidati } = await richieste.creaRichiesta(cliente(MARASSI), righeCarrello, { destinazione: 'Via Bobbio 112, 16137 Genova (GE)', importo: 12.87 });
  assert.deepEqual(ids(candidati), [181]);
  assert.deepEqual(risposteCreate(), [181], 'una sola riga di request_responses');
  assert.deepEqual([...new Set(notificati())], [1181], 'notifica solo ai dipendenti di Staglieno');
  const listino = chiamate.find((c) => /^INSERT INTO distributor_products/.test(c.s));
  assert.deepEqual(listino.p[0], [181], 'il listino si assicura solo per la filiale scelta');
});

test('creaRichiesta: se la più vicina è chiusa la richiesta va all’altra', async () => {
  const chiusa = { ...borea(181, 'Banco Genova Staglieno'), orari: { lun: [], mar: [], mer: [], gio: [], ven: [], sab: [], dom: [] } };
  prepara([borea(2, 'Banco Genova Fegino'), chiusa], [{ id: 2, ...FEGINO }, { id: 181, ...STAGLIENO }]);
  await richieste.creaRichiesta(cliente(MARASSI), righeCarrello, { importo: 12.87 });
  assert.deepEqual(risposteCreate(), [2]);
});

test('creaRichiesta: senza posizioni che bastano, o se la lettura fallisce, partono tutte le filiali aperte', async () => {
  const banchi = [borea(2, 'Banco Genova Fegino'), borea(181, 'Banco Genova Staglieno')];
  prepara(banchi, [{ id: 2, ...ENOTECA }, { id: 181, ...ENOTECA }]);
  await richieste.creaRichiesta(cliente(SESTRI), righeCarrello, { importo: 12.87 });
  assert.deepEqual(risposteCreate(), [2, 181], 'ritiro provvisorio: stessa posizione');

  prepara(banchi, [{ id: 2, ...FEGINO }, { id: 181, ...STAGLIENO }]);
  await richieste.creaRichiesta(cliente(SESTRI, { geo_consenso: 0 }), righeCarrello, { importo: 12.87 });
  assert.deepEqual(risposteCreate(), [2, 181], 'installatore senza posizione');
  assert.equal(chiamate.some((c) => /LEFT JOIN LATERAL/.test(c.s)), false, 'senza cantiere non si leggono nemmeno le posizioni');

  prepara(banchi, [{ id: 2, ...FEGINO }, { id: 181, ...STAGLIENO }]);
  const sede = require('../../src/logica/account/sede_installatori');
  await richieste.creaRichiesta(cliente({ lat: sede.lat, lng: sede.lng }), righeCarrello, { importo: 12.87 });
  assert.deepEqual(risposteCreate(), [2, 181], 'installatore con la sede provvisoria di Via Puggia (non ha mai mandato una posizione)');

  prepara(banchi, [{ id: 2, ...FEGINO }, { id: 181, ...STAGLIENO }]);
  posizioniRotte = true;
  await richieste.creaRichiesta(cliente(SESTRI), righeCarrello, { importo: 12.87 });
  assert.deepEqual(risposteCreate(), [2, 181], 'lettura delle posizioni fallita');
});
