// Il filtro del periodo dell'area admin (src/logica/admin/periodo.js, docs/piano-admin.md «Cosa mostra»): giorni interi in ora italiana, valori sbagliati che
// tornano al periodo predefinito, intervalli raddrizzati e accorciati, «escludi ordini di prova». Niente database.
const test = require('node:test');
const assert = require('node:assert/strict');
const periodo = require('../../src/logica/admin/periodo');

// Le 10:00 del 15 luglio 2026, ora italiana (08:00 UTC).
const ADESSO = new Date('2026-07-15T08:00:00Z');

test('oggi, 7 giorni, 30 giorni: giorni interi fino a oggi compreso; senza periodo valgono gli ultimi 30 giorni', () => {
  assert.deepEqual(periodo.leggiPeriodo({ periodo: 'oggi' }, ADESSO), { chiave: 'oggi', etichetta: 'Oggi', da: '2026-07-15', a: '2026-07-15', giorni: 1, escludiProva: false });
  const sette = periodo.leggiPeriodo({ periodo: '7g' }, ADESSO);
  assert.equal(sette.da, '2026-07-09');
  assert.equal(sette.a, '2026-07-15');
  assert.equal(sette.giorni, 7);
  const trenta = periodo.leggiPeriodo({}, ADESSO);
  assert.equal(trenta.chiave, '30g');
  assert.equal(trenta.da, '2026-06-16');
  assert.equal(trenta.giorni, 30);
  assert.equal(periodo.leggiPeriodo({ periodo: 'boh' }, ADESSO).chiave, '30g');
  assert.equal(periodo.leggiPeriodo({ periodo: '__proto__' }, ADESSO).chiave, '30g');
});

test('«oggi» è il giorno italiano: a mezzanotte e mezza di Roma in UTC è ancora ieri, ma qui è già oggi', () => {
  // 31 dicembre 23:30 UTC = 1 gennaio 00:30 a Roma (ora solare)
  assert.equal(periodo.leggiPeriodo({ periodo: 'oggi' }, new Date('2026-12-31T23:30:00Z')).da, '2027-01-01');
  // 14 luglio 22:30 UTC = 15 luglio 00:30 a Roma (ora legale)
  assert.equal(periodo.giornoRoma(new Date('2026-07-14T22:30:00Z')), '2026-07-15');
  // il cambio dell'ora (29 marzo 2026) non sposta i giorni di calendario
  assert.equal(periodo.leggiPeriodo({ periodo: '7g' }, new Date('2026-04-01T10:00:00Z')).da, '2026-03-26');
  assert.deepEqual(periodo.elencoGiorni('2026-03-28', '2026-03-30'), ['2026-03-28', '2026-03-29', '2026-03-30']);
});

test('intervallo a scelta: date valide, invertite si raddrizzano, troppo lungo si accorcia, sbagliate tornano ai 30 giorni', () => {
  const p = periodo.leggiPeriodo({ periodo: 'intervallo', da: '2026-02-01', a: '2026-02-28' }, ADESSO);
  assert.deepEqual([p.chiave, p.da, p.a, p.giorni], ['intervallo', '2026-02-01', '2026-02-28', 28]);
  const invertito = periodo.leggiPeriodo({ periodo: 'intervallo', da: '2026-03-10', a: '2026-03-01' }, ADESSO);
  assert.deepEqual([invertito.da, invertito.a], ['2026-03-01', '2026-03-10']);
  const lungo = periodo.leggiPeriodo({ periodo: 'intervallo', da: '2020-01-01', a: '2026-07-01' }, ADESSO);
  assert.equal(lungo.a, '2026-07-01');
  assert.equal(lungo.giorni, periodo.GIORNI_MASSIMI);
  for (const sbagliato of [{ da: '2026-02-30', a: '2026-03-01' }, { da: '2026-1-1', a: '2026-01-02' }, { da: "2026-01-01'; DROP TABLE users;--", a: '2026-01-02' }, { da: '', a: '' }]) {
    assert.equal(periodo.leggiPeriodo({ periodo: 'intervallo', ...sbagliato }, ADESSO).chiave, '30g', JSON.stringify(sbagliato));
  }
});

test('«escludi ordini di prova» si accende solo con escludi_prova=1 (o sì/true) e torna nel JSON del periodo', () => {
  assert.equal(periodo.leggiPeriodo({ escludi_prova: '1' }, ADESSO).escludiProva, true);
  assert.equal(periodo.leggiPeriodo({ escludi_prova: 'si' }, ADESSO).escludiProva, true);
  assert.equal(periodo.leggiPeriodo({ escludi_prova: '0' }, ADESSO).escludiProva, false);
  assert.equal(periodo.leggiPeriodo({}, ADESSO).escludiProva, false);
  assert.deepEqual(periodo.periodoJson(periodo.leggiPeriodo({ periodo: 'oggi', escludi_prova: '1' }, ADESSO)), {
    chiave: 'oggi', etichetta: 'Oggi', da: '2026-07-15', a: '2026-07-15', giorni: 1, escludi_prova: true,
  });
});
