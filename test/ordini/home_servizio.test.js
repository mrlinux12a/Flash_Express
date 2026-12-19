// Home dell'installatore (richiesta esplicita dell'11/12/2026, docs/aspetto-grafico.md «Home dell'installatore»): la striscia del servizio (aperto senza banner, in chiusura, chiuso) e «Il tuo ultimo ordine» solo dopo il primo ordine consegnato. Le viste sono quelle vere, rese con ejs. Si lancia con `npm test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const ejs = require('ejs');
const icone = require('../../src/comune/icone');
const orari = require('../../src/logica/ordini/orari');

const radice = path.join(__dirname, '..', '..');
const resa = (vista, dati) => ejs.renderFile(path.join(radice, 'views', vista), { ...icone, ...dati });
const servizio = (extra) => ({ aperto: true, promessa: orari.PROMESSA_CONSEGNA, testiChiuso: null, avvisoChiusura: null, cambiaSec: null, ...extra });

test('la promessa del servizio è «Il materiale sarà in cantiere entro 59 minuti»', () => {
  assert.equal(orari.PROMESSA_CONSEGNA, 'Il materiale sarà in cantiere entro 59 minuti');
});

test('striscia aperta: nessun banner (19/12/2026 via «entro 59 minuti», anche nei primi 5 minuti), zona data-orari-sync con i secondi al cambio', async () => {
  const html = await resa('partials/cliente/servizio_home.ejs', { servizio: servizio({ cambiaSec: 900 }) });
  assert.match(html, /data-orari-sync="servizio"/);
  assert.match(html, /data-cambia-sec="900"/);
  assert.doesNotMatch(html, /Ordini aperti/);
  assert.doesNotMatch(html, /entro 59 minuti|class="servizio |minuteria\.apertura\.app|promessa-scaduta/);
  assert.doesNotMatch(html, /href="\/orari"/);
});

test('striscia in chiusura: «Ancora N min per ordinare · chiude alle HH:MM» al posto della promessa, con i minuti che scendono', async () => {
  const html = await resa('partials/cliente/servizio_home.ejs', {
    servizio: servizio({ avvisoChiusura: { ora: '18:30', mancanoMin: 22, secondi: 1300 } }),
  });
  assert.match(html, /data-chiusura-sec="1300"/);
  assert.match(html, /<strong data-chiusura-min>22 min<\/strong> per ordinare · chiude alle 18:30/);
  assert.doesNotMatch(html, /entro 59 minuti/);
});

test('striscia chiusa: gli stessi testi del carrello e il link agli orari', async () => {
  const stato = { aperto: false, riapre: { giorno: 'lun', giorniDa: 1, ora: '07:30', attesaMin: 600, testo: 'domani alle 07:30' } };
  const html = await resa('partials/cliente/servizio_home.ejs', {
    servizio: servizio({ aperto: false, testiChiuso: orari.testiChiuso(stato, 'BOREA') }),
  });
  assert.match(html, /href="\/orari"/);
  assert.match(html, /Ordini chiusi per oggi/);
  assert.match(html, /BOREA riapre <strong>domani alle 07:30<\/strong>/);
  assert.doesNotMatch(html, /Ordini aperti/);
});

test('senza dati la striscia non c\'è (resta solo il contenitore vuoto)', async () => {
  const html = await resa('partials/cliente/servizio_home.ejs', {});
  assert.match(html, /data-orari-sync="servizio"/);
  assert.doesNotMatch(html, /class="servizio /);
});

test('«Il tuo ultimo ordine»: niente prima del primo ordine consegnato; dopo, righe e «Rimetti nel carrello»', async () => {
  assert.doesNotMatch(await resa('partials/cliente/ultimo_ordine.ejs', { ultimoOrdine: null }), /uo-scheda/);
  assert.doesNotMatch(await resa('partials/cliente/ultimo_ordine.ejs', {}), /uo-scheda/);
  const html = await resa('partials/cliente/ultimo_ordine.ejs', {
    ultimoOrdine: { id: 42, data: '11 dic', righe: [{ quantita: 3, nome: 'Valvola 3/4' }], altri: 2 },
    classe: 'uo-home',
  });
  assert.match(html, /class="uo-scheda uo-home"/);
  assert.match(html, /3×/);
  assert.match(html, /Valvola 3\/4/);
  assert.match(html, /\+ 2 altri/);
  assert.match(html, /action="\/storico\/42\/riordina"/);
});

test('ordine già partito: niente striscia, anche col carrello pieno', async () => {
  const consegna = { statoOrdini: { voci: [{ fase: 'consegna' }] } };
  let html = await resa('partials/cliente/servizio_home.ejs', { servizio: servizio(), ...consegna, carrelloPezzi: 0 });
  assert.doesNotMatch(html, /servizio-aperto/);
  assert.match(html, /data-orari-sync="servizio"/, 'il contenitore resta');
  html = await resa('partials/cliente/servizio_home.ejs', { servizio: servizio(), statoOrdini: { voci: [{ fase: 'richiesta' }] }, carrelloPezzi: 0 });
  assert.doesNotMatch(html, /servizio-aperto/);
  html = await resa('partials/cliente/servizio_home.ejs', { servizio: servizio(), ...consegna, carrelloPezzi: 3 });
  assert.doesNotMatch(html, /servizio-aperto/);
  const chiusura = { avvisoChiusura: { ora: '18:30', mancanoMin: 22, secondi: 1300 } };
  html = await resa('partials/cliente/servizio_home.ejs', { servizio: servizio(chiusura), ...consegna, carrelloPezzi: 0 });
  assert.doesNotMatch(html, /servizio-aperto/, 'anche «Ancora N min» sparisce con un ordine in corso');
  html = await resa('partials/cliente/servizio_home.ejs', { servizio: servizio(chiusura), statoOrdini: { voci: [] }, carrelloPezzi: 0 });
  assert.match(html, /servizio-aperto/, 'senza ordini in corso «Ancora N min» c\'è');
});

test('«I pezzi che ordini di più»: un pezzo non più nel catalogo si vede senza «Aggiungi»', async () => {
  const html = await resa('partials/cliente/piu_ordinati.ejs', { piuOrdinati: [{ id: 7, nome: 'Vecchio', pezzi: 9, disponibile: false }] });
  assert.match(html, /Vecchio/);
  assert.match(html, /Non più nel catalogo/);
  assert.doesNotMatch(html, /po-btn|po-qta/);
});

test('«I pezzi che ordini di più»: fila scorrevole con i pezzi sommati e «Aggiungi»; senza articoli non c\'è', async () => {
  assert.doesNotMatch(await resa('partials/cliente/piu_ordinati.ejs', { piuOrdinati: [] }), /po-scheda/);
  assert.doesNotMatch(await resa('partials/cliente/piu_ordinati.ejs', {}), /po-scheda/);
  const html = await resa('partials/cliente/piu_ordinati.ejs', { piuOrdinati: [{ id: 7, nome: 'Adattatore Ø16x1/2"', pezzi: 128 }, { id: 9, nome: 'Valvola', pezzi: 4 }] });
  assert.match(html, /I pezzi che ordini di più/);
  assert.match(html, /Ordinati <strong>128<\/strong> pz/);
  assert.match(html, /data-po-aggiungi="7"/);
  assert.match(html, /name="quantita_7" value="1"/);
  assert.ok(html.indexOf('128') < html.indexOf('Valvola'), 'dal più ordinato in giù');
});
