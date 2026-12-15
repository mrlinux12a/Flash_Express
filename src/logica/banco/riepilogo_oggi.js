// La riga «Oggi» in cima alla home del banco (12/12/2026, richiesta esplicita): ordini di oggi (ora italiana), quanti usciti e consegnati, e il valore
// del materiale (da incassare, IVA inclusa: gli stessi numeri dello Storico). Se la lettura non riesce la riga non si mostra: la bacheca conta di più.
const db = require('../../../db');
const pricing = require('../pagamenti/pricing');
const storico = require('./storico');

async function riepilogoOggi(distributorId) {
  try {
    const [ordini, ivaConfig] = await Promise.all([
      db
        .prepare(
          `SELECT * FROM orders WHERE distributor_id = ?
              AND (creato_il AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Rome')::date = (NOW() AT TIME ZONE 'Europe/Rome')::date`
        )
        .all(distributorId),
      pricing.getIvaPct(),
    ]);
    const validi = (ordini || []).filter((o) => o.stato !== 'annullato');
    const fasi = validi.map((o) => storico.statoStorico(o).chiave);
    const valore = validi.reduce((s, o) => s + Number(pricing.importi({ ordine: o, pagamento: null, ivaPct: pricing.ivaPctOrdine(o, ivaConfig) }).banco.totale || 0), 0);
    return {
      ordini: validi.length,
      usciti: fasi.filter((f) => f === 'in_consegna' || f === 'consegnato').length,
      consegnati: fasi.filter((f) => f === 'consegnato').length,
      valore: Math.round(valore * 100) / 100,
    };
  } catch (err) {
    console.error('[banco] riepilogo di oggi non letto:', err.message);
    return null;
  }
}

module.exports = { riepilogoOggi };
