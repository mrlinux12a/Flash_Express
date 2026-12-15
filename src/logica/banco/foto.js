// La foto degli articoli nelle pagine del banco (12/12/2026, richiesta esplicita). Le righe hanno il codice (unico nel catalogo): si aggiunge `foto`
// a quelle che ce l'hanno. Se la lettura non riesce le righe restano come sono: la foto non deve mai rompere una pagina.
const db = require('../../../db');

async function conFoto(...elenchi) {
  const righe = elenchi.flat().filter((r) => r && r.codice);
  if (!righe.length) return;
  try {
    const trovate = await db
      .prepare('SELECT codice, foto_url FROM products WHERE codice = ANY(?::text[]) AND foto_url IS NOT NULL')
      .all([...new Set(righe.map((r) => String(r.codice)))]);
    const foto = new Map((trovate || []).map((p) => [String(p.codice), p.foto_url]));
    for (const r of righe) if (foto.get(String(r.codice))) r.foto = foto.get(String(r.codice));
  } catch (err) {
    console.error('[banco] foto degli articoli non lette:', err.message);
  }
}

module.exports = { conFoto };
