// Gli «invii» del periodo: ogni richiesta mandata da un installatore, con quello che le è successo dopo (banco che accetta, corriere, ordine, consegna). È la
// lettura di base dell'area admin (docs/piano-admin.md): le zone Generale, Idraulici, Banco e Corrieri fanno i loro conti su queste righe, così un ordine
// conta allo stesso modo dappertutto. SOLO letture.
//
// Il filtro del periodo sta qui e solo qui: la query prende le richieste nate fra le 00:00 del primo giorno e le 24:00 dell'ultimo, in ora italiana; le altre
// letture (righe degli ordini, risposte dei banchi) partono dagli id trovati qui. «Escludi ordini di prova» toglie le richieste pagate con il pagamento
// simulato o in sandbox di Stripe (`stripe_pagamenti.modo = 'test'`).
//
// Le colonne senza fuso (TIMESTAMP) sono in UTC, le altre (TIMESTAMPTZ) sono istanti veri: nelle query le prime passano da `AT TIME ZONE 'UTC'` prima di ogni
// confronto con le seconde, e gli istanti escono come testo ISO già in UTC (il driver leggerebbe una TIMESTAMP come ora del computer).
const db = require('../../../db');
const { conCache } = require('../../comune/memo');
const pricing = require('../pagamenti/pricing');
const { uno, numero, euro } = require('./numeri');

// Per quanto un risultato resta in memoria: più titolari con la pagina aperta (che si rilegge ogni 30 s) fanno una lettura sola.
const MEMORIA_MS = 30 * 1000;
// Un ordine nato da più di tante ore e mai segnato consegnato non è più «in corso»: è rimasto aperto (la stessa soglia di «Stato ordini», flusso_cliente.js).
const ORE_ORDINE_APERTO = 24;

// Gli esiti di un invio, nell'ordine in cui si mostrano. Ogni richiesta ne ha uno solo.
const ESITI = [
  ['consegnato', 'Consegnati'],
  ['in_corso', 'In corso'],
  ['mai_chiuso', 'Mai segnati consegnati'],
  ['nessun_banco', 'Nessun banco ha accettato'],
  ['scaduto', 'Scaduti senza corriere'],
  ['annullato', 'Annullati'],
  ['rimborsato', 'Annullati dal banco e rimborsati'],
];
// I pagamenti con Stripe che non sono mai diventati una richiesta: si contano accanto agli invii.
const ESITI_PAGAMENTO = [
  ['pagamento_rifiutato', 'Pagamento rifiutato'],
  ['pagamento_abbandonato', 'Pagamento non completato'],
];

// Le fasi di un ordine consegnato (docs/piano-admin.md, «Come si calcolano i tempi»): chiave, etichetta.
const FASI = [
  ['banco', 'Banco accetta'],
  ['corriere', 'Corriere accetta'],
  ['ritiro', 'Ritiro'],
  ['consegna', 'Consegna'],
];

// Le richieste nate fra le 00:00 di `da` e le 24:00 di `a` (giorni in ora italiana), una riga per richiesta, con l'ordine (se è nato), la risposta del banco che
// ha accettato (quella dell'ordine; senza ordine la prima), il cliente, il banco, il corriere e i tempi già in minuti.
const leggiRighe = conCache(MEMORIA_MS, (da, a) =>
  db
    .prepare(
      `WITH periodo AS (
         SELECT (((?::date)::timestamp AT TIME ZONE 'Europe/Rome') AT TIME ZONE 'UTC') AS da,
                ((((?::date) + 1)::timestamp AT TIME ZONE 'Europe/Rome') AT TIME ZONE 'UTC') AS a
       )
       SELECT r.id AS richiesta_id, r.cliente_id, r.stato AS richiesta_stato,
              r.pagamento_stato, r.pagamento_metodo, r.pagamento_importo,
              to_char(r.creato_il, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS creata_il,
              to_char((r.creato_il AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS giorno,
              EXTRACT(HOUR FROM (r.creato_il AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome')::int AS ora,
              EXTRACT(ISODOW FROM (r.creato_il AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome')::int AS giorno_settimana,
              (COALESCE(r.pagamento_metodo, '') = 'simulato'
                OR EXISTS (SELECT 1 FROM stripe_pagamenti sp WHERE sp.request_id = r.id AND sp.modo = 'test')) AS di_prova,
              u.ragione_sociale AS cliente_nome, u.username AS cliente_username, u.partita_iva AS cliente_piva,
              o.id AS ordine_id,
              to_char(o.consegnato_il, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS consegnato_il,
              EXTRACT(EPOCH FROM (NOW() - (o.creato_il AT TIME ZONE 'UTC'))) / 3600 AS ore_da_ordine,
              o.totale_netto, o.totale_finale, o.contributo_raee, o.costo_consegna, o.iva, o.servizio,
              o.imponibile_app, o.iva_app, o.da_pagare_app, o.imponibile_banco, o.iva_banco, o.materiale_banco,
              to_char(o.corriere_arrivo_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS arrivo_promesso_il,
              c.id AS conferma_id, c.risposto_da, c.corriere_stato, c.corriere_minuti, c.corriere_km, c.consegna_km,
              d.id AS banco_id, d.filiale AS banco_filiale, d.nome AS banco_nome, dt.id AS ditta_id, dt.nome AS ditta_nome,
              COALESCE(o.corriere_id, c.corriere_id) AS corriere_id,
              NULLIF(TRIM(CONCAT(cu.nome, ' ', cu.cognome)), '') AS corriere_account_nome,
              NULLIF(TRIM(COALESCE(NULLIF(o.corriere_nome, ''), c.corriere_nome, '')), '') AS corriere_nome_scritto,
              EXTRACT(EPOCH FROM (c.risposto_il - r.creato_il)) / 60 AS min_banco,
              EXTRACT(EPOCH FROM (c.corriere_preso_il - (c.risposto_il AT TIME ZONE 'UTC'))) / 60 AS min_corriere,
              EXTRACT(EPOCH FROM (o.ritirato_il - c.corriere_preso_il)) / 60 AS min_ritiro,
              EXTRACT(EPOCH FROM ((o.consegnato_il AT TIME ZONE 'UTC') - o.ritirato_il)) / 60 AS min_consegna,
              EXTRACT(EPOCH FROM (o.consegnato_il - r.creato_il)) / 60 AS min_totale,
              EXTRACT(EPOCH FROM ((o.consegnato_il AT TIME ZONE 'UTC') - o.corriere_arrivo_il)) / 60 AS min_scarto_arrivo
         FROM requests r
         CROSS JOIN periodo p
         JOIN users u ON u.id = r.cliente_id
         LEFT JOIN orders o ON o.request_id = r.id
         LEFT JOIN LATERAL (
           SELECT rr.id, rr.distributor_id, rr.risposto_il, rr.risposto_da, rr.corriere_stato, rr.corriere_preso_il, rr.corriere_minuti,
                  rr.corriere_km, rr.consegna_km, rr.corriere_id, rr.corriere_nome
             FROM request_responses rr
            WHERE rr.request_id = r.id AND rr.esito = 'confermato'
            ORDER BY (rr.distributor_id = o.distributor_id) DESC NULLS LAST, rr.risposto_il, rr.id
            LIMIT 1
         ) c ON TRUE
         LEFT JOIN distributors d ON d.id = COALESCE(o.distributor_id, c.distributor_id)
         LEFT JOIN ditte dt ON dt.id = d.ditta_id
         LEFT JOIN users cu ON cu.id = COALESCE(o.corriere_id, c.corriere_id)
        WHERE r.creato_il >= p.da AND r.creato_il < p.a
        ORDER BY r.creato_il, r.id`
    )
    .all(da, a)
);

// I pagamenti con Stripe del periodo che non sono mai diventati una richiesta e sono chiusi: respinti (con un motivo) o lasciati a metà (scaduti, rilasciati).
const leggiPagamentiSenzaRichiesta = conCache(MEMORIA_MS, (da, a) =>
  db
    .prepare(
      `WITH periodo AS (
         SELECT (((?::date)::timestamp AT TIME ZONE 'Europe/Rome') AT TIME ZONE 'UTC') AS da,
                ((((?::date) + 1)::timestamp AT TIME ZONE 'Europe/Rome') AT TIME ZONE 'UTC') AS a
       )
       SELECT sp.id, sp.modo, sp.stato, (sp.motivo IS NOT NULL) AS rifiutato
         FROM stripe_pagamenti sp
         CROSS JOIN periodo p
        WHERE sp.request_id IS NULL
          AND sp.stato IN ('scaduto', 'fallito', 'da_rilasciare', 'rilasciato', 'da_rimborsare', 'rimborsato', 'da_verificare')
          AND sp.creato_il >= p.da AND sp.creato_il < p.a`
    )
    .all(da, a)
);

// L'esito di un invio (una delle chiavi di ESITI), dalla riga letta sopra.
//  · consegnato: l'ordine c'è ed è segnato consegnato;
//  · in_corso: l'ordine c'è e non è ancora consegnato (nato da meno di ORE_ORDINE_APERTO ore), oppure la richiesta aspetta ancora un banco o un corriere;
//  · mai_chiuso: l'ordine c'è ma è nato da più di ORE_ORDINE_APERTO ore e nessuno l'ha segnato consegnato;
//  · rimborsato: annullata dopo che un banco aveva accettato e con il pagamento restituito: è l'ordine eliminato dal banco;
//  · annullato: ogni altra annullata: dall'installatore prima che un banco accettasse (l'unico annullo che gli è permesso), o del flusso di prima
//    (senza pagamento, quando l'installatore poteva ancora annullare l'ordine);
//  · scaduto: un banco aveva accettato ma nessun corriere l'ha presa in tempo (o, nel flusso di prima, l'installatore non l'ha scelta);
//  · nessun_banco: chiusa senza che nessun banco accettasse (tutti hanno rifiutato o lasciato scadere).
function esitoInvio(r) {
  if (r.ordine_id) {
    if (r.consegnato_il) return 'consegnato';
    return numero(r.ore_da_ordine) > ORE_ORDINE_APERTO ? 'mai_chiuso' : 'in_corso';
  }
  if (r.richiesta_stato === 'in_attesa' || r.richiesta_stato === 'con_offerte') return 'in_corso';
  if (r.richiesta_stato === 'annullata') return r.conferma_id && r.pagamento_stato === 'rimborsato' ? 'rimborsato' : 'annullato';
  if (r.conferma_id) return 'scaduto';
  return 'nessun_banco';
}

// Il corriere di un invio: { chiave, nome, account } o null. Con l'app o il sito dei corrieri c'è l'account (chiave «id:<n>»); sul gruppo WhatsApp di prima
// c'è solo il nome scritto (chiave «nome:<nome>», così le consegne dello stesso nome stanno insieme).
function corriereDi(r) {
  if (r.corriere_id) return { chiave: 'id:' + r.corriere_id, nome: r.corriere_account_nome || r.corriere_nome_scritto || 'Corriere #' + r.corriere_id, account: true };
  if (r.corriere_nome_scritto) return { chiave: 'nome:' + r.corriere_nome_scritto.toLowerCase(), nome: r.corriere_nome_scritto, account: false };
  return null;
}

// Gli importi di un ordine con la funzione unica del sito (pricing.importiOrdine): materiale pagato al banco e consegna pagata in app, IVA compresa e no.
// `consegna_incassata` è quello che si è addebitato davvero (con i pagamenti di prova può essere un importo simbolico); `consegna_calcolata` è quello che
// l'ordine prevede (corriere + servizio + IVA).
function importiDi(r, ivaConfig, servizioPct) {
  if (!r.ordine_id) return null;
  const pagamento = Number(r.pagamento_importo) > 0
    ? { stato: r.pagamento_stato || 'pagato', metodo: r.pagamento_metodo || null, importo: r.pagamento_importo }
    : null;
  const i = pricing.importiOrdine(r, pagamento, pricing.ivaPctOrdine(r, ivaConfig), servizioPct);
  return {
    materiale: euro(i.banco.totale),
    materiale_imponibile: euro(i.banco.imponibile),
    merce: euro(i.banco.merce),
    consegna_incassata: euro(i.app.totale),
    consegna_calcolata: euro(i.app.imponibile + i.app.iva),
    consegna_imponibile: euro(i.app.imponibile),
    servizio: euro(i.app.servizio),
    corriere: euro(i.app.corriere),
  };
}

// Una riga letta → l'invio come lo usano le zone. I tempi sono in minuti (un decimale); quelli di un ordine non consegnato restano null, così non entrano
// nelle medie (docs/piano-admin.md: «quelli non accettati non contano»).
function invioDa(r, ivaConfig, servizioPct) {
  const esito = esitoInvio(r);
  const consegnato = esito === 'consegnato';
  const km = (numero(r.corriere_km) || 0) + (numero(r.consegna_km) || 0);
  return {
    richiesta_id: r.richiesta_id,
    ordine_id: r.ordine_id || null,
    creata_il: r.creata_il,
    consegnato_il: r.consegnato_il || null,
    giorno: r.giorno,
    ora: Number(r.ora),
    giorno_settimana: Number(r.giorno_settimana),
    di_prova: !!r.di_prova,
    esito,
    cliente: { id: r.cliente_id, nome: r.cliente_nome || '', username: r.cliente_username || '', piva: r.cliente_piva || '' },
    banco: r.banco_id ? { id: r.banco_id, filiale: r.banco_filiale || '', nome: r.banco_nome || '', ditta_id: r.ditta_id || null, ditta: r.ditta_nome || r.banco_nome || '' } : null,
    banco_accettato: !!r.conferma_id,
    risposto_da: r.risposto_da || null,
    corriere: corriereDi(r),
    corriere_stato: r.corriere_stato || null,
    tempi: {
      banco: uno(numero(r.min_banco)),
      corriere: uno(numero(r.min_corriere)),
      ritiro: uno(numero(r.min_ritiro)),
      consegna: consegnato ? uno(numero(r.min_consegna)) : null,
      totale: consegnato ? uno(numero(r.min_totale)) : null,
    },
    stima: {
      al_banco_promessi: numero(r.corriere_minuti),
      arrivo_promesso_il: r.arrivo_promesso_il || null,
      scarto_arrivo: consegnato ? uno(numero(r.min_scarto_arrivo)) : null,
    },
    km: km > 0 ? uno(km) : null,
    importi: importiDi(r, ivaConfig, servizioPct),
  };
}

// Gli invii del periodo (src/logica/admin/periodo.js), senza quelli di prova se il periodo lo chiede. Gli oggetti sono condivisi con la memoria: chi li usa non
// li modifica.
async function invii(periodo) {
  const [righe, ivaConfig, servizioPct] = await Promise.all([leggiRighe(periodo.da, periodo.a), pricing.getIvaPct(), pricing.getServizioPct()]);
  return righe.filter((r) => !(periodo.escludiProva && r.di_prova)).map((r) => invioDa(r, ivaConfig, servizioPct));
}

// I pagamenti mai diventati richiesta nel periodo: { rifiutati, abbandonati }.
async function pagamentiNonCompletati(periodo) {
  const righe = (await leggiPagamentiSenzaRichiesta(periodo.da, periodo.a)).filter((p) => !(periodo.escludiProva && p.modo === 'test'));
  const rifiutati = righe.filter((p) => p.rifiutato).length;
  return { rifiutati, abbandonati: righe.length - rifiutati };
}

module.exports = { MEMORIA_MS, ORE_ORDINE_APERTO, ESITI, ESITI_PAGAMENTO, FASI, esitoInvio, corriereDi, invioDa, invii, pagamentiNonCompletati };
