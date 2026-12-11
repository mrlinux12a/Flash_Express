// Zona «Banco» dell'area admin (docs/piano-admin.md, «Cosa mostra»): quanto ci mettono i banchi ad accettare una richiesta (per ditta, per filiale e per
// dipendente, `risposto_da`), le richieste rifiutate o lasciate scadere, il tempo di preparazione, il fatturato per filiale e i tempi per fascia oraria. Contano
// le risposte dei banchi alle richieste del periodo (src/logica/admin/invii.js). SOLO letture.
//
// Ogni risposta di un banco a una richiesta finisce in uno di questi modi:
//  · accettata: il banco ha confermato (il tempo di accettazione va dalla richiesta alla conferma);
//  · rifiutata: il banco ha detto che non ha il materiale;
//  · scaduta: il banco non ha risposto in tempo e nessun altro aveva accettato (la richiesta è rimasta senza banco anche per colpa sua);
//  · chiusa: non ha risposto, ma intanto un altro banco aveva accettato o l'installatore aveva annullato (non è un'occasione persa);
//  · in_attesa: la richiesta è ancora aperta.
const db = require('../../../db');
const { conCache } = require('../../comune/memo');
const { invii, MEMORIA_MS } = require('./invii');
const { periodoJson } = require('./periodo');
const { riassunto, percentuale, euro, numero, raggruppa } = require('./numeri');

const ESITI_RISPOSTA = [
  ['accettata', 'Accettate'],
  ['rifiutata', 'Rifiutate'],
  ['scaduta', 'Lasciate scadere'],
  ['chiusa', 'Chiuse da un altro banco o annullate'],
  ['in_attesa', 'In attesa'],
];

// Le risposte dei banchi alle richieste indicate, con filiale, ditta, dipendente e tempi in minuti.
function leggiRisposte(richiesteIds) {
  if (!richiesteIds.length) return [];
  return db
    .prepare(
      `SELECT rr.id, rr.request_id, rr.distributor_id, rr.esito, rr.risposto_da, r.stato AS richiesta_stato,
              d.nome AS banco_nome, d.filiale, dt.id AS ditta_id, dt.nome AS ditta_nome,
              NULLIF(TRIM(CONCAT(ru.nome, ' ', ru.cognome)), '') AS dipendente_nome, ru.username AS dipendente_username,
              EXTRACT(HOUR FROM (r.creato_il AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome')::int AS ora,
              EXISTS (SELECT 1 FROM request_responses a WHERE a.request_id = rr.request_id AND a.esito = 'confermato' AND a.id <> rr.id) AS altro_ha_accettato,
              o.id AS ordine_id,
              CASE WHEN rr.esito = 'confermato' THEN EXTRACT(EPOCH FROM (rr.risposto_il - r.creato_il)) / 60 END AS min_accettazione,
              EXTRACT(EPOCH FROM (COALESCE(o.in_evasione_il, o.evaso_il) - rr.risposto_il)) / 60 AS min_preparato,
              EXTRACT(EPOCH FROM (o.ritirato_il - (rr.risposto_il AT TIME ZONE 'UTC'))) / 60 AS min_ritiro
         FROM request_responses rr
         JOIN requests r ON r.id = rr.request_id
         JOIN distributors d ON d.id = rr.distributor_id
         LEFT JOIN ditte dt ON dt.id = d.ditta_id
         LEFT JOIN users ru ON ru.id = rr.risposto_da
         LEFT JOIN orders o ON o.request_id = rr.request_id AND o.distributor_id = rr.distributor_id
        WHERE rr.request_id = ANY(?::int[])
        ORDER BY rr.id`
    )
    .all(richiesteIds);
}

// Come è finita una risposta (una chiave di ESITI_RISPOSTA).
function esitoRisposta(r) {
  if (r.esito === 'confermato') return 'accettata';
  if (r.esito === 'non_disponibile') return 'rifiutata';
  // Una risposta rimasta «in attesa» su una richiesta già chiusa (succedeva nel flusso di prima) conta come se fosse scaduta.
  if (r.esito === 'in_attesa' && (r.richiesta_stato === 'in_attesa' || r.richiesta_stato === 'con_offerte')) return 'in_attesa';
  return r.altro_ha_accettato || r.richiesta_stato === 'annullata' ? 'chiusa' : 'scaduta';
}

// I numeri di un gruppo di risposte (una ditta, una filiale, un dipendente, una fascia oraria). `fatturato` = materiale degli ordini nati da quelle risposte.
function numeriRisposte(risposte, materialeDi) {
  const perEsito = raggruppa(risposte, (r) => r.esito_admin);
  const n = (k) => (perEsito.get(k) || []).length;
  const accettate = perEsito.get('accettata') || [];
  const ordini = risposte.filter((r) => r.ordine_id);
  const decise = n('accettata') + n('rifiutata') + n('scaduta');
  return {
    ricevute: risposte.length,
    accettate: n('accettata'),
    rifiutate: n('rifiutata'),
    scadute: n('scaduta'),
    chiuse: n('chiusa'),
    in_attesa: n('in_attesa'),
    percentuale_accettate: percentuale(n('accettata'), decise),
    accettazione: riassunto(accettate.map((r) => r.min_accettazione)),
    ordini: ordini.length,
    preparazione: riassunto(ordini.map((r) => r.min_preparato)),
    fino_al_ritiro: riassunto(ordini.map((r) => r.min_ritiro)),
    fatturato: euro(ordini.reduce((s, r) => s + (materialeDi.get(r.ordine_id) || 0), 0)),
  };
}

// Tutti i conti della zona. `elenco` = invii del periodo, `righe` = risposte lette. Pura: niente database.
function calcola(elenco, righe, periodo) {
  const materialeDi = new Map(elenco.filter((i) => i.ordine_id).map((i) => [i.ordine_id, i.importi.materiale]));
  const risposte = righe.map((r) => ({
    ...r,
    esito_admin: esitoRisposta(r),
    min_accettazione: numero(r.min_accettazione),
    min_preparato: numero(r.min_preparato),
    min_ritiro: numero(r.min_ritiro),
  }));
  const ordinaPerRicevute = (a, b) => b.ricevute - a.ricevute || a.nome.localeCompare(b.nome, 'it');

  const perDitta = [...raggruppa(risposte, (r) => r.ditta_id || 'banco:' + r.distributor_id).values()]
    .map((g) => ({ ditta_id: g[0].ditta_id || null, nome: g[0].ditta_nome || g[0].banco_nome, filiali: new Set(g.map((r) => r.distributor_id)).size, ...numeriRisposte(g, materialeDi) }))
    .sort(ordinaPerRicevute);
  const perFiliale = [...raggruppa(risposte, (r) => r.distributor_id).values()]
    .map((g) => ({ banco_id: g[0].distributor_id, ditta_id: g[0].ditta_id || null, ditta: g[0].ditta_nome || g[0].banco_nome, nome: g[0].filiale || g[0].banco_nome, ...numeriRisposte(g, materialeDi) }))
    .sort(ordinaPerRicevute);
  // Per dipendente: solo le risposte date da una persona (accettate o rifiutate); quelle scadute non hanno un autore.
  const perDipendente = [...raggruppa(risposte.filter((r) => r.risposto_da), (r) => r.risposto_da).values()]
    .map((g) => ({
      utente_id: g[0].risposto_da,
      nome: g[0].dipendente_nome || g[0].dipendente_username || 'Utente #' + g[0].risposto_da,
      banco_id: g[0].distributor_id,
      filiale: g[0].filiale || '',
      ditta: g[0].ditta_nome || g[0].banco_nome,
      ...numeriRisposte(g, materialeDi),
    }))
    .sort(ordinaPerRicevute);
  const perOra = raggruppa(risposte, (r) => Number(r.ora));

  return {
    periodo: periodoJson(periodo),
    totale: numeriRisposte(risposte, materialeDi),
    esiti: ESITI_RISPOSTA.map(([chiave, etichetta]) => ({ chiave, etichetta, numero: risposte.filter((r) => r.esito_admin === chiave).length })),
    per_ditta: perDitta,
    per_filiale: perFiliale,
    per_dipendente: perDipendente,
    per_ora: Array.from({ length: 24 }, (_, ora) => {
      const g = perOra.get(ora) || [];
      const x = numeriRisposte(g, materialeDi);
      return { ora, ricevute: x.ricevute, accettate: x.accettate, rifiutate: x.rifiutate, scadute: x.scadute, accettazione: x.accettazione };
    }),
  };
}

// La zona «Banco» per un periodo.
const riepilogo = conCache(MEMORIA_MS, async (periodo) => {
  const elenco = await invii(periodo);
  const righe = await leggiRisposte(elenco.map((i) => i.richiesta_id));
  return calcola(elenco, righe, periodo);
});

module.exports = { ESITI_RISPOSTA, esitoRisposta, calcola, riepilogo };
