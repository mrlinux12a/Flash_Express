// Quanto guadagna il corriere (12/12/2026, richiesta esplicita: «2 euro e 50 a consegna»): un compenso fisso per ogni consegna completata. Nel database non c'è un
// compenso salvato per consegna: il totale è sempre «consegne completate × COMPENSO_CONSEGNA». Se un giorno la cifra cambia, cambierebbe anche il passato: allora va
// salvata sull'ordine. SOLO letture. Da non confondere con la quota «Corriere» pagata dall'installatore (orders.costo_consegna), che l'area admin chiama compenso.
const db = require('../../../db');

const COMPENSO_CONSEGNA = 2.5;

// Il compenso di un numero di consegne, in euro.
const compenso = (quante) => Math.round((Number(quante) || 0) * COMPENSO_CONSEGNA * 100) / 100;

// I guadagni del corriere in tutto, oggi, questa settimana (dal lunedì) e questo mese, in ora italiana:
// { a_consegna, totale: { consegne, euro }, oggi: {…}, settimana: {…}, mese: {…} }. `consegnato_il` è un orario UTC senza fuso.
async function guadagni(corriereId) {
  const r = await db
    .prepare(
      `SELECT COUNT(*) AS totale,
              COUNT(*) FILTER (WHERE c.quando >= date_trunc('day', c.adesso)) AS oggi,
              COUNT(*) FILTER (WHERE c.quando >= date_trunc('week', c.adesso)) AS settimana,
              COUNT(*) FILTER (WHERE c.quando >= date_trunc('month', c.adesso)) AS mese
         FROM (SELECT (o.consegnato_il AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome' AS quando, NOW() AT TIME ZONE 'Europe/Rome' AS adesso
                 FROM orders o
                WHERE o.corriere_id = ? AND o.consegnato_il IS NOT NULL) c`
    )
    .get(corriereId);
  const voce = (n) => ({ consegne: Number(n) || 0, euro: compenso(n) });
  const v = r || {};
  return { a_consegna: COMPENSO_CONSEGNA, totale: voce(v.totale), oggi: voce(v.oggi), settimana: voce(v.settimana), mese: voce(v.mese) };
}

module.exports = { COMPENSO_CONSEGNA, compenso, guadagni };
