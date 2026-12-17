// La scheda del prodotto (docs/piano-ricerca-catalogo.md, «Fase 2»): il prodotto con le sue varianti e i dati tecnici di ognuna (tabella product_attributi,
// copiata dal catalogo di db_serio da scripts/db/importa_catalogo_nuovo.js). Non chiede niente al motore: funziona anche a motore spento.
const db = require('../../../db');
const catalogo = require('./catalogo');

let avvisatoTabellaMancante = false;

// I dati tecnici di questi prodotti: Map id -> [{ etichetta, valore }] nell'ordine della scheda. Senza la tabella (schema non applicato) nessun dato,
// con una riga nel log.
async function attributiDi(ids) {
  const per = new Map(ids.map((id) => [id, []]));
  try {
    const righe = await db
      .prepare('SELECT product_id, etichetta, valore FROM product_attributi WHERE product_id = ANY(?::int[]) ORDER BY product_id, ordine, chiave')
      .all(ids);
    for (const r of righe) per.get(r.product_id)?.push({ etichetta: r.etichetta, valore: r.valore });
  } catch (err) {
    if (!err || err.code !== '42P01') throw err;
    if (!avvisatoTabellaMancante) {
      avvisatoTabellaMancante = true;
      console.warn('[scheda] la tabella product_attributi non esiste: applica il blocco "-- Attributi del prodotto" di db/schema.sql. Intanto la scheda è senza dati tecnici.');
    }
  }
  return per;
}

// La scheda del prodotto attivo `id` (anche se è una variante: allora la scheda è quella del suo gruppo, aperta su di lei), o null.
// Dà { scheda (come le righe della ricerca, con le varianti riunite), attributi: Map id -> dati tecnici, scelta: id }.
async function schedaProdotto(id) {
  const riga = await db
    .prepare(
      `SELECT p.*, m.nome AS macro_nome, b.nome AS brand_nome, b.colore AS brand_colore
         FROM products p
         LEFT JOIN macro_categorie m ON m.slug = p.macro_slug
         LEFT JOIN brands b ON b.slug = p.brand_slug
        WHERE p.id = ? AND p.attivo = 1`
    )
    .get(id);
  if (!riga) return null;
  const [scheda] = await catalogo.raggruppaVarianti([riga]);
  const ids = scheda.varianti ? scheda.varianti.map((v) => v.id) : [scheda.id];
  return { scheda, attributi: await attributiDi(ids), scelta: Number(id) };
}

// La scheda in JSON: il prodotto come nella ricerca (`comeJson` = prodottoJson), più `attributi` del prodotto scelto, `attributi` di ogni variante
// e `scelta` = l'id della variante da mostrare per prima.
function jsonScheda({ scheda, attributi, scelta }, comeJson) {
  const p = comeJson(scheda);
  return {
    ...p,
    scelta,
    attributi: attributi.get(scelta) || attributi.get(scheda.id) || [],
    varianti: p.varianti ? p.varianti.map((v) => ({ ...v, attributi: attributi.get(v.id) || [] })) : null,
  };
}

module.exports = { schedaProdotto, jsonScheda, attributiDi };
