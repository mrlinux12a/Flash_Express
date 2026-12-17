// Rifà docs/ricerca-dati-esempio.json: risposte vere di GET /api/ricerca e GET /api/prodotto/:id (docs/piano-ricerca-catalogo.md, «Fase 2»), per la bozza
// grafica della fase 3 (o per Claude Design). Solo letture: database del .env, motore acceso (MOTORE_RICERCA_URL) e MOTORE_CARTELLA.
// Gli elenchi lunghi si accorciano (prodotti a 12, tutti a 8, varianti a 3) per tenere il file leggibile: `n`, `altri` e `varianti_info` restano veri.
//
//   node scripts/verifica/ricerca_dati_esempio.js
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const banconista = require('../../src/logica/catalogo/banconista');
const scheda = require('../../src/logica/catalogo/scheda');
const { prodottoJson } = require('../../src/logica/catalogo/prodotto_json');

// Le schermate della bozza: [titolo, frase, risposte date].
const CASI = [
  ['prima domanda', 'tee 16', ''],
  ['dopo una risposta', 'tee 16', 'impianto:Acqua (sanitario, riscaldamento)'],
  ['dopo due risposte', 'tee 16', 'impianto:Acqua (sanitario, riscaldamento);giunzione:A pressare'],
  ['domanda con «Altre…»', 'pompa', ''],
  ['risposta «Non so» alla prima domanda', 'squadretta', '*'], // '*' = «Non so» alla prima domanda, qualunque sia
  ['pochi pezzi, nessuna domanda', 'raccordo gas 3/4 f', ''],
  ['codice scritto: niente domande', '0802N404', ''],
  ['nessun risultato', 'canapa', ''],
];

// Un elenco accorciato.
const corto = (a, n) => (Array.isArray(a) ? a.slice(0, n) : a);
// Un prodotto con al massimo 3 varianti; un elenco di prodotti accorciato a n.
const pezzo = (p) => ({ ...p, varianti: corto(p.varianti, 3) });
const pezzi = (a, n = Infinity) => (Array.isArray(a) ? a.slice(0, n).map(pezzo) : a);
const risposte = (rr) => rr.map((x) => ({ ...x, anteprima: pezzi(x.anteprima) }));

(async () => {
  if (!process.env.MOTORE_RICERCA_URL || !process.env.MOTORE_CARTELLA) throw new Error('servono MOTORE_RICERCA_URL e MOTORE_CARTELLA nel .env');
  const ricerche = [];
  for (const [titolo, q, rr] of CASI) {
    let r = rr;
    if (r === '*') r = (await banconista.domande(q)).domanda.dim + ':*';
    const j = banconista.jsonRicerca(await banconista.ricerca(q, r), (p) => prodottoJson(p));
    const domanda = j.domanda && { ...j.domanda, risposte: risposte(j.domanda.risposte), altre: risposte(j.domanda.altre) };
    ricerche.push({ titolo, richiesta: `/api/ricerca?q=${encodeURIComponent(q)}${r ? '&r=' + encodeURIComponent(r) : ''}`, risposta: { ...j, domanda, prodotti: pezzi(j.prodotti, 12), tutti: pezzi(j.tutti, 8) } });
    console.log(titolo, '-', q, r ? '[' + r + ']' : '', '->', j.domanda ? j.domanda.testo : '(nessuna domanda)', '·', j.prodotti.length, 'pezzi');
  }
  const trovata = await scheda.schedaProdotto(35830);
  const prodotto = scheda.jsonScheda(trovata, (p) => prodottoJson(p));
  const file = path.join(__dirname, '..', '..', 'docs', 'ricerca-dati-esempio.json');
  fs.writeFileSync(
    file,
    JSON.stringify({ fatto_il: new Date().toISOString().slice(0, 10), ricerche, scheda: { richiesta: '/api/prodotto/35830', risposta: { prodotto: { ...prodotto, varianti: corto(prodotto.varianti, 6) } } } }, null, 1) + '\n'
  );
  console.log('scritto', file);
  process.exit(0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
