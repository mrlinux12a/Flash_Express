// I file pronti dello Storico ordini del banco (12/12/2026, richiesta esplicita): tre CSV per Excel italiano (";" e BOM) con gli stessi filtri che si vedono
// nella pagina. Prezzi del banco (merce + RAEE, IVA compresa): mai il servizio né la consegna, che il banco non incassa.
const format = require('../../comune/format');
const { cella, numeroCsv } = require('../ordini/materiale');
const { condizioni, CONDIZIONE_STATO, COLONNE_IMPORTI, statoStorico } = require('./storico');
const pricing = require('../pagamenti/pricing');

const TIPI = [
  { valore: 'ordini', etichetta: 'Ordini', spiega: 'una riga per ordine' },
  { valore: 'articoli', etichetta: 'Articoli', spiega: 'una riga per articolo di ogni ordine' },
  { valore: 'clienti', etichetta: 'Clienti', spiega: 'una riga per cliente, con i totali' },
];

const tondo = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Il testo del file: intestazione, righe, a capo come vuole Excel.
function csv(colonne, righe) {
  return '﻿' + [colonne, ...righe].map((r) => r.map(cella).join(';')).join('\r\n') + '\r\n';
}

// Dagli ordini (con `importi` e `righe`) al CSV del tipo scelto. Senza database, si prova da sola.
function componi(tipo, ordini) {
  const giorno = (o) => format.dataSolaRoma(o.creato_il);
  if (tipo === 'articoli') {
    return csv(
      ['Data', 'Ora', 'Ordine', 'Cliente', 'Stato', 'Codice', 'Articolo', 'Quantità', 'Prezzo cad. IVA incl.', 'Totale IVA incl.'],
      ordini.flatMap((o) => o.righe.map((r) => [giorno(o), format.oraSolaRoma(o.creato_il), '#' + o.id, o.cliente_nome, statoStorico(o).etichetta,
        r.codice_snapshot, r.nome_snapshot, r.quantita, numeroCsv(r.cad), numeroCsv(r.totale)]))
    );
  }
  if (tipo === 'clienti') {
    const per = new Map();
    for (const o of ordini) {
      const c = per.get(o.cliente_id) || { nome: o.cliente_nome, iva: o.partita_iva, citta: o.cliente_citta, n: 0, imponibile: 0, imposta: 0, totale: 0 };
      c.n += 1;
      c.imponibile = tondo(c.imponibile + o.importi.imponibile);
      c.imposta = tondo(c.imposta + o.importi.iva);
      c.totale = tondo(c.totale + o.importi.totale);
      per.set(o.cliente_id, c);
    }
    return csv(
      ['Cliente', 'Partita IVA', 'Città', 'Ordini', 'Imponibile', 'IVA', 'Totale'],
      [...per.values()].sort((a, b) => b.totale - a.totale).map((c) => [c.nome, c.iva, c.citta, c.n, numeroCsv(c.imponibile), numeroCsv(c.imposta), numeroCsv(c.totale)])
    );
  }
  return csv(
    ['Data', 'Ora', 'Ordine', 'Cliente', 'Partita IVA', 'Città', 'Stato', 'Articoli', 'Pezzi', 'Imponibile', 'IVA', 'Da incassare'],
    ordini.map((o) => [giorno(o), format.oraSolaRoma(o.creato_il), '#' + o.id, o.cliente_nome, o.partita_iva, o.cliente_citta, statoStorico(o).etichetta,
      o.righe.length, o.righe.reduce((s, r) => s + Number(r.quantita), 0), numeroCsv(o.importi.imponibile), numeroCsv(o.importi.iva), numeroCsv(o.importi.totale)])
  );
}

// Legge gli ordini del banco con i filtri della pagina (dal più vecchio) e compone il file.
async function esporta(distributorId, filtri, tipo) {
  const db = require('../../../db');
  const { dove, parametri } = condizioni(distributorId, filtri);
  if (CONDIZIONE_STATO[filtri.stato]) dove.push('(' + CONDIZIONE_STATO[filtri.stato] + ')');
  const [righeOrdini, ivaConfig] = await Promise.all([
    db
      .prepare(
        `SELECT o.id, o.cliente_id, o.creato_il, o.stato, o.consegnato_il, ${COLONNE_IMPORTI},
                u.ragione_sociale AS cliente_nome, u.citta AS cliente_citta, u.partita_iva
           FROM orders o
           JOIN users u ON u.id = o.cliente_id
          WHERE ${dove.join(' AND ')}
          ORDER BY o.id DESC
          LIMIT 5000`
      )
      .all(...parametri),
    pricing.getIvaPct(),
  ]);
  const ordini = [...righeOrdini].reverse();
  const righe = ordini.length
    ? await db
        .prepare(
          `SELECT order_id, codice_snapshot, nome_snapshot, quantita, prezzo_netto_unitario, raee_unitario, subtotale, raee_riga
             FROM order_items WHERE order_id = ANY(?::int[]) ORDER BY order_id, id`
        )
        .all(ordini.map((o) => o.id))
    : [];
  return componi(tipo, ordini.map((o) => {
    const ivaPct = pricing.ivaPctOrdine(o, ivaConfig);
    const k = 1 + ivaPct / 100;
    return {
      ...o,
      importi: pricing.importi({ ordine: o, pagamento: null, ivaPct }).banco,
      righe: righe.filter((r) => Number(r.order_id) === Number(o.id)).map((r) => ({
        ...r,
        cad: tondo((Number(r.prezzo_netto_unitario) + Number(r.raee_unitario || 0)) * k),
        totale: tondo((Number(r.subtotale) + Number(r.raee_riga || 0)) * k),
      })),
    };
  }));
}

module.exports = { TIPI, componi, esporta };
