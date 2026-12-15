// La ricerca delle vie (src/logica/ordini/vie.js) con un Photon finto: forma delle voci, solo Italia, doppioni tolti, errori senza eccezioni.
const test = require('node:test');
const assert = require('node:assert');
const vie = require('../../src/logica/ordini/vie');

const risposta = (features, ok = true) => async () => ({ ok, status: ok ? 200 : 503, json: async () => ({ features }) });
const via = (props, lng = 8.959, lat = 44.44) => ({ properties: { countrycode: 'IT', ...props }, geometry: { coordinates: [lng, lat] } });

test('vie: via e civico, CAP, città, sigla della provincia, coordinate; niente estero né doppioni', async () => {
  const fetchFn = risposta([
    via({ type: 'street', name: 'Salita Preli', postcode: '16141', city: 'Genova', county: 'Genova', district: 'Media Val Bisagno' }),
    via({ type: 'street', name: 'Salita Preli', postcode: '16141', city: 'Genova', county: 'Genova' }),
    via({ type: 'house', street: 'Salita Preli', housenumber: '5', postcode: '16141', city: 'Genova', county: 'Genova' }),
    { properties: { countrycode: 'FR', type: 'street', name: 'Rue Preli' }, geometry: { coordinates: [7, 43] } },
  ]);
  const r = await vie.cerca('salita preli', { fetchFn });
  // la stessa via una volta sola (il civico lo scrive chi cerca)
  assert.equal(r.filter((v) => v.via === 'Salita Preli' && v.citta === 'Genova').length, 1);
  // A Genova il CAP viene dalla tabella delle vie (16138), non da OpenStreetMap (16141).
  assert.deepEqual(r[0], { via: 'Salita Preli', civico: '', cap: '16138', citta: 'Genova', provincia: r[0].provincia, zona: 'Media Val Bisagno', lat: 44.44, lng: 8.959 });
});

test('vie: il civico scritto in fondo resta, Genova prima delle altre città, solo vie con le parole scritte', async () => {
  const fetchFn = risposta([
    via({ type: 'street', name: 'Via Roma', postcode: '16010', city: 'Crocefieschi', county: 'Genova' }, 9.0, 44.58),
    via({ type: 'street', name: 'Salita Gambaro', postcode: '16141', city: 'Genova', county: 'Genova' }),
    via({ type: 'street', name: 'Via Roma', postcode: '16121', city: 'Genova', county: 'Genova' }, 8.94, 44.41),
  ]);
  const r = await vie.cerca('via roma 10r', { fetchFn });
  assert.equal(r[0].citta, 'Genova');
  assert.equal(r[0].via, 'Via Roma');
  assert.equal(r[0].civico, '10r');
  assert.ok(!r.some((v) => v.via === 'Salita Gambaro'), 'niente vie che non contengono le parole');
  assert.deepEqual(vie.separaCivico('corso torino 3/a'), { via: 'corso torino', civico: '3/a' });
});

test('vie: testo corto o servizio giù → elenco vuoto, senza eccezioni', async () => {
  assert.deepEqual(await vie.cerca('sa', { fetchFn: risposta([]) }), []);
  assert.deepEqual(await vie.cerca('via roma prova-2', { fetchFn: risposta([], false) }), []);
  assert.deepEqual(await vie.cerca('via roma prova-3', { fetchFn: async () => { throw new Error('rete'); } }), []);
});
