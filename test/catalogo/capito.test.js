// Prove dei gettoni «Ho capito» (src/logica/catalogo/capito.js): le letture vere del motore di db_serio del 19/12/2026 diventano un gettone per parola,
// con la frase senza quella parola per la ✕.
const test = require('node:test');
const assert = require('node:assert/strict');
const { gettoni, eMisura, mostraMisura, fraseSenza } = require('../../src/logica/catalogo/capito');

const TOLTI = (n) => "solo i pezzi con questa misura (" + n + " con un'altra misura o un'equivalenza tolti)";

test('«tee 16»: un gettone misura con i pezzi nascosti, la ✕ cerca «tee»', () => {
  assert.deepEqual(gettoni('tee 16', [{ da: '16', a: TOLTI(62) }], ['misura']), [
    { tipo: 'misura', da: '16', testo: '16', sotto: 'misura', tolti: 62, q_senza: 'tee' },
  ]);
});

test('«raccordo gas 3/4 f»: impianto e misura filettata, ognuno con la sua frase senza', () => {
  const g = gettoni('raccordo gas 3/4 f', [{ da: 'gas', a: 'impianto: Gas' }, { da: '3/4"', a: 'filettato' }], ['impianto', 'misura']);
  assert.deepEqual(g.map((x) => [x.tipo, x.testo, x.sotto, x.q_senza]), [
    ['impianto', 'Gas', 'impianto', 'raccordo 3/4 f'],
    ['misura', '3/4″', 'misura · filettato', 'raccordo gas f'],
  ]);
});

test('la stessa parola letta due volte è un gettone solo; DN50 scritto «dn 50»', () => {
  const g = gettoni('curva dn 50', [{ da: 'DN50', a: 'pezzo uguale (una misura sola)' }, { da: 'DN50', a: TOLTI(4) }], ['forma', 'misura']);
  assert.deepEqual(g, [{ tipo: 'misura', da: 'DN50', testo: 'DN 50', sotto: 'misura · uguale', tolti: 4, q_senza: 'curva' }]);
});

test('«misura» detta senza lettura: la misura si prende dalla frase; un 90 con l\'angolo detto resta fuori', () => {
  assert.deepEqual(gettoni('tubo multistrato 16x2', [], ['misura']).map((x) => [x.testo, x.q_senza]), [['16×2', 'tubo multistrato']]);
  assert.deepEqual(gettoni('curva 90 32', [], ['angolo', 'misura']).map((x) => x.testo), ['32']);
  assert.deepEqual(gettoni('curva 90 32', [], ['angolo']), []);
});

test('l\'impianto lungo si accorcia; una frase fatta solo della misura non ha la ✕', () => {
  assert.equal(gettoni('tee acqua 16', [{ da: 'acqua', a: 'impianto: Acqua (sanitario, riscaldamento)' }], [])[0].testo, 'Acqua');
  assert.equal(gettoni('16', [{ da: '16', a: TOLTI(3) }], ['misura'])[0].q_senza, null);
});

test('eMisura, mostraMisura, fraseSenza', () => {
  for (const m of ['16', '20x2', '1/2"', "3/4''", '1 1/4"', 'DN50', 'Ø16', '16 mm', '20 16']) assert.equal(eMisura(m), true, m);
  for (const m of ['gas', 'tee', '3/4 f', '']) assert.equal(eMisura(m), false, m);
  assert.equal(mostraMisura('1/2"'), '1/2″');
  assert.equal(mostraMisura('ø 20 x 2'), '20×2');
  assert.equal(fraseSenza('gomito 1/2" mf', '1/2"'), 'gomito mf');
  assert.equal(fraseSenza('gomito 1/2 mf', '1/2"'), 'gomito mf');
  assert.equal(fraseSenza('manicotto 20 x 2', '20x2'), 'manicotto');
  assert.equal(fraseSenza('tee 160', '16'), null); // 16 dentro 160 non è la parola
});
