// Zona «Generale · Ordini» dell'area admin (docs/piano-admin.md, «Cosa mostra»): gli invii del periodo divisi per esito, la percentuale che diventa ordine, il
// tempo di consegna di ogni ordine e la media (anche spezzato in fasi, per giorno, per ora e sulla mappa giorno × ora), fatturato e incasso del servizio, e il
// riquadro «adesso» con quello che è in corso in questo momento. SOLO letture: i conti stanno in `calcola`, che non tocca il database e si prova da sola.
const db = require('../../../db');
const { conCache } = require('../../comune/memo');
const { invii, pagamentiNonCompletati, ESITI, ESITI_PAGAMENTO, FASI, MEMORIA_MS, ORE_ORDINE_APERTO } = require('./invii');
const { elencoGiorni, periodoJson } = require('./periodo');
const { riassunto, percentuale, euro, uno, numero, raggruppa } = require('./numeri');

// Quanti ordini si elencano uno per uno (i più recenti): le medie contano sempre tutti quelli del periodo.
const MASSIMO_ORDINI_ELENCATI = 500;

// Somma un campo degli importi (euro) sugli invii che hanno un ordine.
const somma = (elenco, campo) => euro(elenco.reduce((s, i) => s + (i.importi ? i.importi[campo] : 0), 0));

// Conteggi e tempo medio di consegna di un gruppo di invii (una colonna dei grafici).
function colonna(gruppo) {
  const consegnati = gruppo.filter((i) => i.esito === 'consegnato');
  const t = riassunto(consegnati.map((i) => i.tempi.totale));
  return { invii: gruppo.length, ordini: gruppo.filter((i) => i.ordine_id).length, consegnati: consegnati.length, minuti_medi: t.media, minuti_mediana: t.mediana };
}

// Un invio con un ordine, come riga dell'elenco «tempo di consegna di ogni ordine».
function rigaOrdine(i) {
  return {
    ordine_id: i.ordine_id,
    richiesta_id: i.richiesta_id,
    creata_il: i.creata_il,
    consegnato_il: i.consegnato_il,
    esito: i.esito,
    di_prova: i.di_prova,
    cliente: i.cliente.nome,
    banco: i.banco ? [i.banco.ditta, i.banco.filiale].filter(Boolean).join(' · ') : '',
    corriere: i.corriere ? i.corriere.nome : '',
    tempi: i.tempi,
    materiale: i.importi ? i.importi.materiale : 0,
    consegna_incassata: i.importi ? i.importi.consegna_incassata : 0,
  };
}

// Tutti i conti della zona dagli invii del periodo (src/logica/admin/invii.js) e dai pagamenti mai diventati richiesta. Pura: niente database.
function calcola(elenco, pagamenti, periodo) {
  const perEsito = raggruppa(elenco, (i) => i.esito);
  const ordini = elenco.filter((i) => i.ordine_id);
  const consegnati = perEsito.get('consegnato') || [];
  const pagamentiNon = { pagamento_rifiutato: pagamenti.rifiutati, pagamento_abbandonato: pagamenti.abbandonati };

  const perGiorno = raggruppa(elenco, (i) => i.giorno);
  const perOra = raggruppa(elenco, (i) => i.ora);
  const perCella = raggruppa(elenco, (i) => i.giorno_settimana + ':' + i.ora);

  const materiale = somma(ordini, 'materiale');
  const incasso = somma(ordini, 'consegna_incassata');

  return {
    periodo: periodoJson(periodo),
    invii: {
      richieste: elenco.length,
      totale: elenco.length + pagamenti.rifiutati + pagamenti.abbandonati,
      per_esito: ESITI.map(([chiave, etichetta]) => {
        const n = (perEsito.get(chiave) || []).length;
        return { chiave, etichetta, numero: n, percentuale: percentuale(n, elenco.length) };
      }),
      pagamenti_non_completati: ESITI_PAGAMENTO.map(([chiave, etichetta]) => ({ chiave, etichetta, numero: pagamentiNon[chiave] })),
    },
    conversione: { richieste: elenco.length, ordini: ordini.length, percentuale: percentuale(ordini.length, elenco.length) },
    tempi: {
      consegna: riassunto(consegnati.map((i) => i.tempi.totale)),
      fasi: FASI.map(([chiave, etichetta]) => ({ chiave, etichetta, ...riassunto(consegnati.map((i) => i.tempi[chiave])) })),
    },
    per_giorno: elencoGiorni(periodo.da, periodo.a).map((giorno) => ({ giorno, ...colonna(perGiorno.get(giorno) || []) })),
    per_ora: Array.from({ length: 24 }, (_, ora) => ({ ora, ...colonna(perOra.get(ora) || []) })),
    mappa: [1, 2, 3, 4, 5, 6, 7].flatMap((giorno_settimana) =>
      Array.from({ length: 24 }, (_, ora) => {
        const c = colonna(perCella.get(giorno_settimana + ':' + ora) || []);
        return { giorno_settimana, ora, invii: c.invii, consegnati: c.consegnati, minuti_medi: c.minuti_medi };
      })
    ),
    soldi: {
      ordini: ordini.length,
      materiale,
      materiale_imponibile: somma(ordini, 'materiale_imponibile'),
      consegna_incassata: incasso,
      consegna_calcolata: somma(ordini, 'consegna_calcolata'),
      consegna_imponibile: somma(ordini, 'consegna_imponibile'),
      servizio: somma(ordini, 'servizio'),
      scontrino_medio: ordini.length ? euro(materiale / ordini.length) : null,
      consegna_media: ordini.length ? euro(incasso / ordini.length) : null,
    },
    ordini: {
      totale: ordini.length,
      troncato: ordini.length > MASSIMO_ORDINI_ELENCATI,
      elenco: ordini.slice(-MASSIMO_ORDINI_ELENCATI).reverse().map(rigaOrdine),
    },
  };
}

// La zona «Generale · Ordini» per un periodo.
async function riepilogo(periodo) {
  const [elenco, pagamenti] = await Promise.all([invii(periodo), pagamentiNonCompletati(periodo)]);
  return calcola(elenco, pagamenti, periodo);
}

// ---------- Adesso ----------

// Le fasi di quello che è in corso, nell'ordine del giro.
const FASI_ADESSO = {
  attesa_banco: 'Aspetta un banco',
  attesa_corriere: 'Aspetta un corriere',
  in_preparazione: 'Ordine nato, in preparazione',
  al_ritiro: 'Corriere verso il banco',
  in_consegna: 'Corriere verso il cantiere',
};

// Le richieste che aspettano ancora un banco o un corriere e gli ordini nati nelle ultime ORE_ORDINE_APERTO ore e non ancora consegnati. Non dipende dal periodo.
const leggiAdesso = conCache(MEMORIA_MS, () =>
  db
    .prepare(
      `SELECT r.id AS richiesta_id, r.stato AS richiesta_stato, o.id AS ordine_id, (o.ritirato_il IS NOT NULL) AS ritirato,
              to_char(r.creato_il, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS creata_il,
              EXTRACT(EPOCH FROM (NOW() - (r.creato_il AT TIME ZONE 'UTC'))) / 60 AS minuti,
              (COALESCE(r.pagamento_metodo, '') = 'simulato'
                OR EXISTS (SELECT 1 FROM stripe_pagamenti sp WHERE sp.request_id = r.id AND sp.modo = 'test')) AS di_prova,
              u.ragione_sociale AS cliente_nome,
              (c.id IS NOT NULL) AS banco_accettato, c.corriere_stato,
              d.nome AS banco_nome, d.filiale AS banco_filiale,
              COALESCE(o.corriere_id, c.corriere_id) AS corriere_id,
              NULLIF(TRIM(CONCAT(cu.nome, ' ', cu.cognome)), '') AS corriere_account_nome,
              NULLIF(TRIM(COALESCE(NULLIF(o.corriere_nome, ''), c.corriere_nome, '')), '') AS corriere_nome_scritto,
              to_char(o.corriere_arrivo_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS arrivo_promesso_il
         FROM requests r
         JOIN users u ON u.id = r.cliente_id
         LEFT JOIN orders o ON o.request_id = r.id
         LEFT JOIN LATERAL (
           SELECT rr.id, rr.distributor_id, rr.corriere_stato, rr.corriere_id, rr.corriere_nome
             FROM request_responses rr
            WHERE rr.request_id = r.id AND rr.esito = 'confermato'
            ORDER BY (rr.distributor_id = o.distributor_id) DESC NULLS LAST, rr.risposto_il, rr.id
            LIMIT 1
         ) c ON TRUE
         LEFT JOIN distributors d ON d.id = COALESCE(o.distributor_id, c.distributor_id)
         LEFT JOIN users cu ON cu.id = COALESCE(o.corriere_id, c.corriere_id)
        WHERE (o.id IS NULL AND r.stato IN ('in_attesa', 'con_offerte'))
           OR (o.id IS NOT NULL AND o.consegnato_il IS NULL AND o.creato_il >= (NOW() AT TIME ZONE 'UTC') - ?::int * INTERVAL '1 hour')
        ORDER BY r.creato_il, r.id`
    )
    .all(ORE_ORDINE_APERTO)
);

// La fase di una riga di «adesso» (una chiave di FASI_ADESSO).
function faseAdesso(r) {
  if (!r.ordine_id) return r.banco_accettato ? 'attesa_corriere' : 'attesa_banco';
  if (r.ritirato) return 'in_consegna';
  return r.corriere_id || r.corriere_nome_scritto ? 'al_ritiro' : 'in_preparazione';
}

// Il riquadro «adesso»: { aggiornato_il, conteggi: [{ chiave, etichetta, numero }], elenco: [...] }. `escludiProva` come nel filtro del periodo.
async function adesso({ escludiProva = false } = {}) {
  const righe = (await leggiAdesso()).filter((r) => !(escludiProva && r.di_prova));
  const elenco = righe.map((r) => {
    const fase = faseAdesso(r);
    return {
      richiesta_id: r.richiesta_id,
      ordine_id: r.ordine_id || null,
      fase,
      etichetta: FASI_ADESSO[fase],
      creata_il: r.creata_il,
      da_minuti: uno(numero(r.minuti)),
      di_prova: !!r.di_prova,
      cliente: r.cliente_nome || '',
      banco: [r.banco_nome, r.banco_filiale].filter(Boolean).join(' · '),
      corriere: r.corriere_account_nome || r.corriere_nome_scritto || '',
      arrivo_promesso_il: r.arrivo_promesso_il || null,
    };
  });
  const perFase = raggruppa(elenco, (x) => x.fase);
  return {
    aggiornato_il: new Date().toISOString(),
    conteggi: Object.entries(FASI_ADESSO).map(([chiave, etichetta]) => ({ chiave, etichetta, numero: (perFase.get(chiave) || []).length })),
    elenco,
  };
}

module.exports = { MASSIMO_ORDINI_ELENCATI, FASI_ADESSO, calcola, riepilogo, faseAdesso, adesso };
