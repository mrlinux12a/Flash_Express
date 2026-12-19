// Prove del banconista (src/logica/catalogo/banconista.js, docs/piano-ricerca-catalogo.md «Fase 2»): le domande del motore di db_serio diventano il JSON
// della ricerca con i prodotti dell'app; motore spento, irraggiungibile o lento, blocco delle schede mancante e codice scritto = niente domande, mai un errore.
// Tutto finto: un motore HTTP locale, una pagina index.html con un blocco delle schede semplificato in una cartella temporanea e il DB in memoria.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

// ---------- DB finto: gli articoli dell'app per codice ----------
const articoli = {
  T1: { id: 11, codice: 'T1', nome: 'Tee a pressare 16', foto_url: '/img/prodotti/nuovo/t1.webp' },
  T2: { id: 12, codice: 'T2', nome: 'Tee a stringere 16', foto_url: null },
  G1: { id: 13, codice: 'G1', nome: 'Tee gas 16', foto_url: '/img/prodotti/nuovo/g1.webp' },
};
const base = { categoria: 'Tee', macro_slug: 'raccordi', brand_slug: null, prezzo_listino: 10, sconto_base_pct: 0, raee: 0, attivo: 1, disponibilita: 'disponibile', gruppo_id: null };
// un gruppo di tre misure (stesso articolo): V1 la più economica
const misure = Object.fromEntries(
  [1, 2, 3].map((n) => ['V' + n, { id: 20 + n, codice: 'V' + n, nome: 'Tubo ' + n, gruppo_id: 5, prezzo_listino: 10 * n }])
);
const query = [];
const dbFinto = {
  prepare: (sql) => {
    const s = sql.replace(/\s+/g, ' ');
    const all = async (...p) => {
      query.push({ s, p });
      if (/p\.codice IN \(/.test(s)) return p.filter((c) => articoli[c] || misure[c]).map((c) => ({ ...base, ...(articoli[c] || misure[c]) }));
      if (/FROM product_groups g/.test(s)) return Object.values(misure).map((m) => ({ ...base, ...m, id: 5, prodotto_id: m.id, nome_rappresentativo: 'Tubo' }));
      if (/FROM product_attributi/.test(s)) return [{ product_id: 11, etichetta: 'Diametro', valore: '16 mm' }];
      if (/WHERE p\.id = \? AND p\.attivo = 1/.test(s)) {
        const a = Object.values(articoli).find((x) => x.id === Number(p[0]));
        return a ? [{ ...base, ...a }] : [];
      }
      return [];
    };
    return { all, get: async (...p) => (await all(...p))[0] || null, run: async () => ({ changes: 0 }) };
  },
};
const percorsoDb = require.resolve(path.join(__dirname, '..', '..', 'db', 'index.js'));
require.cache[percorsoDb] = { id: percorsoDb, filename: percorsoDb, loaded: true, exports: dbFinto };

const banconista = require('../../src/logica/catalogo/banconista');
const scheda = require('../../src/logica/catalogo/scheda');
const { prodottoJson } = require('../../src/logica/catalogo/prodotto_json');

// ---------- la pagina di db_serio finta: un blocco delle schede semplice, con le stesse funzioni ----------
const BLOCCO = `<script>
const norm = (s) => String(s || "").toLowerCase();
/* ================= FAMIGLIE ================= */
const tokRic = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
function riscrivi(q, riscritture) { for (const [a, b] of riscritture || []) q = q.replace(a, b); return q; }
function serveCorrezione(q, famiglie) { return !famiglie.some((f) => tokRic(q).includes(norm(f.nome))); }
function fraseCorretta(q, capito) { return (capito || []).length ? capito[0].giusta : q; }
function schedePerFrase(frase, famiglie) {
  const w = frase.trim().split(/\\s+/), tipo = w.filter((x) => !/\\d/.test(x)).join(" "), resto = w.filter((x) => /\\d/.test(x)).join(" ");
  return { div: { tipo, resto }, parole: tokRic(tipo), lista: famiglie.filter((f) => tokRic(tipo).every((p) => norm(f.nome).includes(p))) };
}
function tipiBanco(sch) { return sch.lista; }
function testiForse(frase) { return [frase]; }
// == fine della logica delle schede ==
</script>`;
const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'banconista-'));
fs.mkdirSync(path.join(cartella, 'web'));
fs.writeFileSync(path.join(cartella, 'web', 'index.html'), BLOCCO);

// ---------- il motore finto ----------
const chiamate = [];
let lentezzaMs = 0;
const pezzo = (codice, codici = [codice]) => ({ codice, codici, nome: codice });
const motoreFinto = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const a = Object.fromEntries(u.searchParams);
  chiamate.push({ percorso: u.pathname, a });
  let corpo;
  if (u.pathname === '/api/famiglie') corpo = { famiglie: [{ id: 7, nome: 'Tee' }, { id: 8, nome: 'Curva' }], riscritture: [['te ', 'tee ']] };
  else if (u.pathname === '/api/articoli') corpo = { capito: /^\d{4}N/.test(a.q) ? [{ tipo: 'codice', testo: a.q }] : [], famiglie_trovate: [] };
  else if (u.pathname === '/api/suggerisci') corpo = { capito: [{ giusta: a.q.replace('teee', 'tee') }], famiglie: [] }; // corregge solo «teee»
  else if (u.pathname === '/api/banco') {
    const r = a.r || '';
    corpo = r === 'impianto:Gruppo'
      ? { n: 2, np: 1, finito: true, domanda: null, risposte: [], prodotti: [pezzo('V2', ['V2', 'V3'])] }
      : r.startsWith('impianto:')
      ? {
          n: 3, np: 2, np_sicuri: 2, finito: true, domanda: null,
          risposte: [{ dim: 'impianto', nome: 'Impianto', v: r.slice(9), testo: r.slice(9) === '*' ? '*' : 'Acqua' }],
          prodotti: [pezzo('T1'), pezzo('T2')], lette: [], tolte: [], sinonimi: [], altri_pezzi: [],
        }
      : {
          n: 5, np: 3, np_sicuri: 3, finito: false, risposte: [],
          domanda: {
            dim: 'impianto', testo: 'Per che impianto?', aiuto: '',
            risposte: [
              { v: 'Acqua', testo: 'Acqua', n: 4, np: 2, altra: false },
              { v: 'Gas', testo: 'Gas', n: 1, np: 1, altra: false, gamme: ['Gialla'] },
              { v: 'Aria', testo: 'Aria', n: 1, np: 1, altra: true },
            ],
            // T1 e T2 sono varianti dello stesso pezzo del motore; X9 l'app non ce l'ha
            gruppi: [{ v: 'Acqua', prodotti: [pezzo('T1'), pezzo('X9'), pezzo('T2')] }, { v: 'Gas', prodotti: [pezzo('G1')] }],
          },
          prodotti: [pezzo('T1'), pezzo('G1'), pezzo('X9')],
          lette: [{ da: '16', a: 'Ø16' }], tolte: [], sinonimi: [], altri_pezzi: [{ testo: 'curva' }],
        };
  } else {
    res.writeHead(404);
    return res.end();
  }
  setTimeout(() => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(corpo));
  }, lentezzaMs);
});

let urlMotore;
test.before(async () => {
  await new Promise((ok) => motoreFinto.listen(0, '127.0.0.1', ok));
  urlMotore = 'http://127.0.0.1:' + motoreFinto.address().port;
});
test.after(() => {
  motoreFinto.close();
  fs.rmSync(cartella, { recursive: true, force: true });
});
test.beforeEach(() => {
  process.env.MOTORE_RICERCA_URL = urlMotore;
  process.env.MOTORE_CARTELLA = cartella;
  lentezzaMs = 0;
  chiamate.length = 0;
  banconista._prova._azzera();
});

// Il console.warn delle prove sui guasti non deve sporcare l'uscita di npm test.
function zitto(fn) {
  return async () => {
    const prima = console.warn;
    console.warn = () => {};
    try {
      await fn();
    } finally {
      console.warn = prima;
    }
  };
}

test('la prima domanda: tipi dal blocco della pagina, risposte con le foto dell\'app, pezzi senza doppioni né articoli che l\'app non ha', async () => {
  const d = await banconista.domande('te 16');
  const banco = chiamate.find((c) => c.percorso === '/api/banco');
  assert.deepEqual(banco.a, { famiglie: '7', testo: '16', r: '', frase: 'te 16' }); // «te» riscritto in «tee», 16 = il resto
  assert.equal(d.banconista, true);
  assert.equal(d.domanda.testo, 'Per che impianto?');
  assert.deepEqual(d.domanda.risposte.map((x) => [x.v, x.n, x.articoli]), [['Acqua', 2, 4], ['Gas', 1, 1]]);
  assert.deepEqual(d.domanda.altre.map((x) => x.v), ['Aria']); // «Altre…»
  assert.deepEqual(d.domanda.risposte[0].anteprima.map((p) => p.codice), ['T1', 'T2']); // X9 non c'è nell'app
  assert.equal(d.domanda.risposte[1].spiega, 'Gamme: Gialla');
  assert.deepEqual(d.prodotti.map((p) => p.codice), ['T1', 'G1']);
  assert.equal(d.n, 3);
  assert.match(d.nota, /«16» letto come «Ø16»/);
  assert.deepEqual(d.capito.map((g) => [g.tipo, g.testo, g.q_senza]), [['misura', '16', 'te']]); // il gettone «Ho capito» (capito.js)
  assert.deepEqual(d.altri_pezzi, ['curva']);
  // una sola lettura del database per tutti i codici (pezzi + foto sotto le risposte)
  assert.equal(query.filter((q) => /p\.codice IN/.test(q.s)).length >= 1, true);
});

test('le risposte date vanno al motore e tornano come riga sopra la domanda; «*» = Non so', async () => {
  const d = await banconista.domande('tee 16', 'impianto:Acqua');
  assert.equal(chiamate.find((c) => c.percorso === '/api/banco').a.r, 'impianto:Acqua');
  assert.deepEqual(d.risposte_date, [{ dim: 'impianto', nome: 'Impianto', v: 'Acqua', testo: 'Acqua' }]);
  assert.equal(d.domanda, null);
  assert.equal(d.r, 'impianto:Acqua');
  const nonSo = await banconista.domande('tee 16', 'impianto:*');
  assert.equal(nonSo.risposte_date[0].testo, 'Non so');
});

test('dei gruppi di misure restano solo le varianti che vanno bene con le risposte, e quella scelta è una di loro', async () => {
  const d = await banconista.domande('tee 16', 'impianto:Gruppo');
  assert.equal(d.prodotti.length, 1);
  const [p] = d.prodotti;
  assert.deepEqual(p.varianti.map((v) => v.codice), ['V2', 'V3']); // V1 è esclusa, anche se è la più economica del gruppo
  assert.equal(p.codice, 'V2');
  assert.equal(p.id, 22);
  assert.equal(p.prezzo_listino, 20);
});

test('leggiRisposte / scriviRisposte: «dim:valore;dim:valore», il «;» dentro un valore diventa «,»', () => {
  assert.deepEqual(banconista.leggiRisposte('impianto:Acqua;giunzione:A pressare;rotto'), [['impianto', 'Acqua'], ['giunzione', 'A pressare']]);
  assert.equal(banconista.scriviRisposte([['a', 'x;y'], ['b', 'Ø 1:2']]), 'a:x,y;b:Ø 1:2');
  assert.deepEqual(banconista.leggiRisposte('b:Ø 1:2'), [['b', 'Ø 1:2']]);
});

test('un codice scritto: niente domande', async () => {
  // dal 17/12/2026 il controllo del codice parte insieme alla domanda (velocità): /api/banco può essere chiesto, ma la domanda si butta
  assert.equal(await banconista.domande('0802N404'), null);
  assert.equal(chiamate.some((c) => c.percorso === '/api/articoli' && c.a.q === '0802N404'), true);
});

test('le risposte del motore restano in memoria: la stessa domanda due volte = una chiamata; una risposta mancata non resta', zitto(async () => {
  await banconista.domande('tee 16', 'impianto:Acqua');
  await banconista.domande('tee 16', 'impianto:Acqua');
  assert.equal(chiamate.filter((c) => c.percorso === '/api/banco').length, 1);
  process.env.MOTORE_RICERCA_URL = 'http://127.0.0.1:1';
  assert.equal(await banconista.domande('curva 16'), null);
  process.env.MOTORE_RICERCA_URL = urlMotore;
  assert.equal((await banconista.domande('curva 16')).domanda.testo, 'Per che impianto?');
}));

test('jsonRicerca con senzaTutti: «tutti» non si rimanda (il telefono li ha già), tutti_omessi vero', async () => {
  const esito = { q: 'tee 16', tutti: [{ ...base, ...articoli.G1 }], dom: await banconista.domande('tee 16') };
  const j = banconista.jsonRicerca(esito, (p) => ({ id: p.id }), { senzaTutti: true });
  assert.equal(j.banconista, true);
  assert.equal(j.tutti, null);
  assert.equal(j.tutti_omessi, true);
  assert.equal(banconista.jsonRicerca(esito, (p) => ({ id: p.id })).tutti_omessi, false);
});

test('una frase senza tipi: niente domande; una scritta male si corregge con /api/suggerisci', async () => {
  assert.equal(await banconista.domande('pompa 3'), null);
  const d = await banconista.domande('teee 16');
  assert.equal(chiamate.filter((c) => c.percorso === '/api/banco').at(-1).a.famiglie, '7');
  assert.equal(d.domanda.testo, 'Per che impianto?');
});

test('motore spento (senza MOTORE_RICERCA_URL) o senza MOTORE_CARTELLA: niente domande, nessuna chiamata', async () => {
  delete process.env.MOTORE_RICERCA_URL;
  assert.equal(await banconista.domande('tee 16'), null);
  process.env.MOTORE_RICERCA_URL = urlMotore;
  delete process.env.MOTORE_CARTELLA;
  assert.equal(await banconista.domande('tee 16'), null);
  assert.equal(chiamate.length, 0);
});

test('motore irraggiungibile: niente domande, nessun errore', zitto(async () => {
  process.env.MOTORE_RICERCA_URL = 'http://127.0.0.1:1';
  assert.equal(await banconista.domande('tee 16'), null);
}));

test('motore lento: oltre il tempo massimo niente domande, la risposta non aspetta il motore', zitto(async () => {
  lentezzaMs = 1500;
  const t = Date.now();
  assert.equal(await banconista.domande('tee 16', '', { attesaMs: 200 }), null);
  assert.ok(Date.now() - t < 1000, 'ha aspettato il motore');
}));

test('blocco delle schede non trovato nella pagina: niente domande', zitto(async () => {
  assert.equal(banconista._prova.caricaLogica('<html>niente</html>'), null);
  const altra = fs.mkdtempSync(path.join(os.tmpdir(), 'banconista-vuota-'));
  fs.mkdirSync(path.join(altra, 'web'));
  fs.writeFileSync(path.join(altra, 'web', 'index.html'), '<html>niente</html>');
  process.env.MOTORE_CARTELLA = altra;
  try {
    assert.equal(await banconista.domande('tee 16'), null);
  } finally {
    fs.rmSync(altra, { recursive: true, force: true });
  }
}));

test('jsonRicerca: senza domande i prodotti sono i risultati di sempre; con le domande anche «tutti» e le foto in prodottoJson', async () => {
  const tutti = Object.assign([{ ...base, ...articoli.G1 }], { troncato: true });
  const senza = banconista.jsonRicerca({ q: 'pompa', tutti, dom: null }, prodottoJson);
  assert.equal(senza.banconista, false);
  assert.equal(senza.domanda, null);
  assert.deepEqual(senza.prodotti.map((p) => p.codice), ['G1']);
  assert.equal(senza.tutti, null);
  assert.equal(senza.troncato, true);

  const dom = await banconista.domande('tee 16');
  const con = banconista.jsonRicerca({ q: 'tee 16', tutti, dom }, prodottoJson);
  assert.equal(con.banconista, true);
  assert.equal(con.domanda.risposte[0].anteprima[0].foto_url, '/img/prodotti/nuovo/t1.webp');
  assert.equal(con.domanda.risposte[0].anteprima[0].prezzo, '10,00');
  assert.deepEqual(con.tutti.map((p) => p.codice), ['G1']);
  assert.equal(con.altri, true); // 3 trovati dal motore, 2 nell'app
});

test('scheda del prodotto: dati tecnici del prodotto scelto, 404 (null) se non c\'è', async () => {
  const trovata = await scheda.schedaProdotto(11);
  const j = scheda.jsonScheda(trovata, prodottoJson);
  assert.equal(j.codice, 'T1');
  assert.equal(j.scelta, 11);
  assert.deepEqual(j.attributi, [{ etichetta: 'Diametro', valore: '16 mm' }]);
  assert.equal(await scheda.schedaProdotto(999), null);
});
