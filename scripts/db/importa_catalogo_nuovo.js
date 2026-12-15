// Porta nel database dell'app il catalogo del progetto "db_serio_finale" (categorie, suddivisioni, varianti, foto).
// Il catalogo nuovo è quello giusto: gli articoli che non ci sono vengono SPENTI (attivo = 0), mai cancellati.
//
//   node scripts/db/importa_catalogo_nuovo.js "C:\Users\hp\Documents\Database" [--applica]
//
// Senza --applica fa tutto e poi annulla (ROLLBACK); le foto ridotte vengono comunque preparate.
// Lavora solo su un database del PC (127.0.0.1 / localhost). Il catalogo si legge dal database locale db_serio_finale.
//
// Suddivisioni (tre livelli come il catalogo): macro_categorie -> sottocategorie "categoria" -> sottocategorie "categoria--tipo".
// Nel tipo, `keywords` tiene le etichette delle pillole della sua scheda ("Ø|Gamma|..."). Le foto sono ritagliate sulla forma del riquadro.
require('dotenv').config({ quiet: true });
const path = require('path');
const { spawnSync } = require('child_process');
const { Client } = require('pg');

const radice = path.join(__dirname, '..', '..');
const progetto = process.argv[2];
const applica = process.argv.includes('--applica');
if (!progetto) throw new Error('manca la cartella del progetto del catalogo');

const url = new URL(process.env.DATABASE_URL);
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.port === '5433') {
  throw new Error('questo script lavora solo sul database del PC: ' + url.host);
}
const urlCatalogo = new URL(url);
urlCatalogo.pathname = '/db_serio_finale';

const slug = (s) =>
  String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const primaParola = (s) => s.split(/[\s/,]+/)[0];
const maiuscola = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

// Nome corto del tipo dentro la sua categoria (come web/index.html del catalogo).
function nomeCorto(f) {
  const a = f.nome.split(' ');
  const b = (f.madre || primaParola(f.nome)).toLowerCase().split(' ');
  let i = 0;
  while (i < a.length - 1 && i < b.length && a[i].toLowerCase() === b[i]) i++;
  const n = i ? a.slice(i).join(' ') : f.madre ? f.nome : f.nome.replace(/^\S+\s*/, '') || f.nome;
  return n.charAt(0).toUpperCase() + n.slice(1);
}

async function inserisci(c, tabella, colonne, righe, coda = '') {
  const passo = Math.floor(60000 / colonne.length);
  const esito = [];
  for (let i = 0; i < righe.length; i += passo) {
    const blocco = righe.slice(i, i + passo);
    let n = 0;
    const valori = blocco.map(() => `(${colonne.map(() => '$' + ++n).join(',')})`).join(',');
    const r = await c.query(`INSERT INTO ${tabella} (${colonne.join(',')}) VALUES ${valori} ${coda}`, blocco.flat());
    esito.push(...r.rows);
  }
  return esito;
}

async function leggiCatalogo() {
  const c = new Client({ connectionString: urlCatalogo.toString() });
  await c.connect();
  const q = async (sql) => (await c.query(sql)).rows;
  const dati = {
    articoli: await q('SELECT codice, cod_fornitore, marca, catalogo, descrizione, nomev1, nomev2, um, listino, famiglia_id FROM materiale ORDER BY codice'),
    famiglie: await q('SELECT id, nome, madre FROM famiglia ORDER BY id'),
    attributi: await q('SELECT codice, chiave, valore FROM attributo_tutti'),
    ordine: await q('SELECT chiave, ordine FROM attributo'),
    // le etichette delle schede dei tipi (web/index.html): gli attributi che cambiano dentro la famiglia, i più diffusi prima
    distintivi: await q(`SELECT m.famiglia_id, COALESCE(NULLIF(a.breve, ''), a.etichetta) etichetta
                           FROM materiale m JOIN attributo_tutti x ON x.codice = m.codice JOIN attributo a ON a.chiave = x.chiave
                          WHERE m.famiglia_id IS NOT NULL AND x.chiave NOT IN ('ean', 'materiale_gruppo')
                          GROUP BY 1, a.chiave, a.breve, a.etichetta HAVING COUNT(DISTINCT x.valore) > 1 ORDER BY 1, COUNT(*) DESC, a.chiave`),
  };
  await c.end();
  return dati;
}

async function main() {
  const { articoli, famiglie, attributi, ordine, distintivi } = await leggiCatalogo();

  const attr = new Map();
  for (const a of attributi) {
    if (!attr.has(a.codice)) attr.set(a.codice, {});
    attr.get(a.codice)[a.chiave] = a.valore;
  }
  // Un prodotto = stesso catalogo e stesso nomeV2 (web/prodotti.py): le varianti sono i suoi articoli.
  const perNome = new Map();
  for (const a of articoli) {
    const n = (a.nomev2 || '').toLowerCase();
    if (!n) continue;
    const k = a.catalogo + '|' + n;
    if (!perNome.has(k)) perNome.set(k, []);
    perNome.get(k).push(a);
  }
  const gruppi = [...perNome.values()].filter((g) => g.length > 1);
  const famigliaDi = new Map(famiglie.map((f) => [f.id, f]));

  // Primo giro: le macro di ogni famiglia, per calcolare categorie e tipi (e quindi le copertine).
  const aiuto = (ingresso) => {
    const r = spawnSync(
      'python',
      [path.join(__dirname, 'importa_catalogo_nuovo.py'), progetto, ...['prodotti/nuovo', 'categorie', 'sottocategorie'].map((d) => path.join(radice, 'public', 'img', d))],
      { input: JSON.stringify(ingresso), encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['pipe', 'pipe', 'inherit'] }
    );
    if (r.status !== 0) throw new Error('la parte Python è fallita');
    return JSON.parse(r.stdout);
  };
  const elencoFamiglie = famiglie.map((f) => [f.id, f.nome, f.madre]);
  const vuoto = { articoli: [], copertineMacro: [], copertineSotto: [], gruppi: [], ordineAttributi: {} };
  const primo = aiuto({ ...vuoto, famiglie: elencoFamiglie });

  const slugMacro = new Map(primo.macro.map((n) => [n, slug(n)]));
  const quanti = new Map();
  for (const a of articoli) if (a.famiglia_id) quanti.set(a.famiglia_id, (quanti.get(a.famiglia_id) || 0) + 1);
  const piuGrande = (lista) => [...lista].sort((x, y) => (quanti.get(y.id) || 0) - (quanti.get(x.id) || 0));

  const etichette = new Map();
  for (const d of distintivi) {
    if (!etichette.has(d.famiglia_id)) etichette.set(d.famiglia_id, []);
    etichette.get(d.famiglia_id).push(d.etichetta);
  }
  const sotto = new Map(); // "macro slug" -> riga di sottocategorie
  const posti = new Map(); // famiglia -> [[macro, slug sottocategoria]]
  const copertineSotto = [];
  const aggiungiSotto = (macro, s, nome, copertine, keywords = '') => {
    const k = macro + ' ' + s;
    if (sotto.has(k)) return;
    sotto.set(k, { macro, slug: s, nome, keywords });
    copertineSotto.push(...copertine.map(([gruppo, nomi]) => [s, gruppo, nomi]));
  };
  for (const macro of primo.macro) {
    const m = slugMacro.get(macro);
    const dentro = famiglie.filter((f) => quanti.has(f.id) && primo.famiglie[f.id].includes(macro));
    const perCat = new Map();
    for (const f of dentro) {
      const k = (f.madre || primaParola(f.nome)).toLowerCase();
      if (!perCat.has(k)) perCat.set(k, []);
      perCat.get(k).push(f);
    }
    for (const lista of perCat.values()) {
      const madre = lista.find((f) => f.madre)?.madre;
      const raccolta = madre || lista.length >= 3;
      const nomeCat = madre || (raccolta ? maiuscola(primaParola(lista[0].nome)) : null);
      if (raccolta) {
        const sc = slug(nomeCat);
        aggiungiSotto(m, sc, nomeCat, [['categorie', [nomeCat]], ['famiglie', piuGrande(lista).map((f) => f.nome)]]);
        for (const f of lista) {
          const st = sc + '--' + slug(nomeCorto(f));
          aggiungiSotto(m, st, nomeCorto(f), [['famiglie', [f.nome]]], (etichette.get(f.id) || []).join('|'));
          if (!posti.has(f.id)) posti.set(f.id, []);
          posti.get(f.id).push([m, sc], [m, st]);
        }
      } else {
        for (const f of lista) {
          const s = slug(f.nome);
          aggiungiSotto(m, s, f.nome, [['famiglie', [f.nome]]]);
          if (!posti.has(f.id)) posti.set(f.id, []);
          posti.get(f.id).push([m, s]);
        }
      }
    }
  }

  const secondo = aiuto({
    famiglie: [],
    articoli: articoli.map((a) => [a.codice, a.cod_fornitore, a.catalogo]),
    copertineMacro: primo.macro.map((n) => [slugMacro.get(n), 'macro', [n]]),
    copertineSotto,
    gruppi: gruppi.map((g) => g.map((a) => [a.codice, a.cod_fornitore, attr.get(a.codice) || {}])),
    ordineAttributi: Object.fromEntries(ordine.map((o) => [o.chiave, o.ordine])),
  });

  const app = new Client({ connectionString: url.toString() });
  await app.connect();
  await app.query('BEGIN');
  const q = async (sql, p) => (await app.query(sql, p)).rows;

  await app.query('UPDATE products SET attivo = 0, gruppo_id = NULL, variante_valori = NULL');
  await app.query('DELETE FROM product_sottocategorie');
  await app.query('DELETE FROM sottocategorie');
  await app.query('DELETE FROM macro_categorie');
  await app.query('DELETE FROM product_groups');

  await inserisci(app, 'macro_categorie', ['slug', 'nome', 'ordine', 'priorita'], primo.macro.map((n, i) => [slugMacro.get(n), n, i, i]));
  await inserisci(app, 'sottocategorie', ['macro_slug', 'slug', 'nome', 'keywords', 'ordine'],
    [...sotto.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'it')).map((s, i) => [s.macro, s.slug, s.nome, s.keywords, i]));

  const idGruppi = await inserisci(app, 'product_groups', ['marca', 'categoria', 'nome_rappresentativo'],
    gruppi.map((g) => [g[0].marca || g[0].catalogo, famigliaDi.get(g[0].famiglia_id)?.nome || null, g[0].nomev2]), 'RETURNING id');
  const variante = new Map(); // codice -> [gruppo_id, valori]
  gruppi.forEach((g, i) => {
    for (const a of g) {
      const at = attr.get(a.codice) || {};
      const valori = secondo.assi[i]
        .map((k) => (k === '__codice' ? a.cod_fornitore || a.codice : at[k] && k === 'diametro' && !at[k].startsWith('Ø') ? 'Ø' + at[k] : at[k]))
        .filter(Boolean);
      variante.set(a.codice, [idGruppi[i].id, JSON.stringify(valori.length ? valori : [a.cod_fornitore || a.codice])]);
    }
  });

  const macroDi = (a) => slugMacro.get(primo.famiglie[a.famiglia_id]?.[0] || 'Altro');
  const righe = articoli.map((a) => {
    const [gid, valori] = variante.get(a.codice) || [null, null];
    return [a.codice, a.nomev1 || a.descrizione, famigliaDi.get(a.famiglia_id)?.nome || null, macroDi(a), Number(a.listino) || 0,
      a.marca || a.catalogo, a.cod_fornitore, a.um || 'PZ', gid, valori, secondo.foto[a.codice] || null, 1];
  });
  const colonne = ['codice', 'nome', 'categoria', 'macro_slug', 'prezzo_listino', 'marca', 'codice_fornitore', 'unita_misura', 'gruppo_id', 'variante_valori', 'foto_url', 'attivo'];
  const ids = await inserisci(app, 'products', colonne, righe,
    `ON CONFLICT (codice) DO UPDATE SET ${colonne.slice(1).map((k) => `${k} = EXCLUDED.${k}`).join(', ')}, aggiornato_il = NOW() RETURNING id, codice`);
  const idDi = new Map(ids.map((r) => [r.codice, r.id]));

  const legami = new Map();
  for (const a of articoli) {
    for (const [m, s] of posti.get(a.famiglia_id) || []) legami.set(a.codice + ' ' + m + ' ' + s, [idDi.get(a.codice), m, s]);
  }
  await inserisci(app, 'product_sottocategorie', ['product_id', 'macro_slug', 'sottocategoria_slug'], [...legami.values()], 'ON CONFLICT DO NOTHING');

  console.log((await q(`SELECT (SELECT COUNT(*) FROM products WHERE attivo = 1) attivi, (SELECT COUNT(*) FROM products WHERE attivo = 0) spenti,
    (SELECT COUNT(*) FROM products WHERE attivo = 1 AND foto_url IS NOT NULL) con_foto, (SELECT COUNT(*) FROM macro_categorie) macro,
    (SELECT COUNT(*) FROM sottocategorie) sottocategorie, (SELECT COUNT(*) FROM product_groups) gruppi`))[0]);

  await app.query(applica ? 'COMMIT' : 'ROLLBACK');
  console.log(applica ? 'SALVATO' : 'prova a secco: niente salvato (aggiungi --applica)');
  await app.end();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
