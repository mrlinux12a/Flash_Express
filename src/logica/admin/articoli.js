// Zona «Generale · Articoli» dell'area admin (docs/piano-admin.md, «Cosa mostra»): gli articoli più venduti per quantità e per fatturato, per marchio e per
// categoria, con l'andamento nel tempo; in più gli articoli che il banco non aveva (consegne parziali) e quelli comprati spesso insieme. Contano le righe degli
// ordini nati dalle richieste del periodo (src/logica/admin/invii.js). Il fatturato di un articolo è la merce a prezzo del banco, IVA esclusa (order_items.subtotale):
// il servizio e la consegna si pagano in app e stanno nella zona Ordini. SOLO letture.
const db = require('../../../db');
const { conCache } = require('../../comune/memo');
const { invii, MEMORIA_MS } = require('./invii');
const { elencoGiorni, periodoJson } = require('./periodo');
const { euro, raggruppa } = require('./numeri');

// Quanti articoli, marchi, categorie e coppie si elencano.
const QUANTI_IN_CLASSIFICA = 20;
const QUANTI_NELL_ANDAMENTO = 5;
const QUANTE_COPPIE = 15;
// Due articoli sono «comprati spesso insieme» se stanno nello stesso ordine almeno tante volte.
const MINIMO_COPPIA = 2;

// Le righe degli ordini indicati, con marchio e categoria del prodotto.
function leggiRighe(ordiniIds) {
  if (!ordiniIds.length) return [];
  return db
    .prepare(
      `SELECT oi.order_id, oi.product_id, oi.codice_snapshot AS codice, oi.nome_snapshot AS nome, oi.quantita, oi.subtotale,
              COALESCE(b.nome, NULLIF(p.marca, ''), '') AS marchio, COALESCE(m.nome, p.macro_slug, '') AS categoria
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         LEFT JOIN brands b ON b.slug = p.brand_slug
         LEFT JOIN macro_categorie m ON m.slug = p.macro_slug
        WHERE oi.order_id = ANY(?::int[])
        ORDER BY oi.order_id, oi.id`
    )
    .all(ordiniIds);
}

// Gli articoli che i banchi che hanno accettato non avevano tutti (consegna parziale), per le richieste indicate.
function leggiMancanti(richiesteIds) {
  if (!richiesteIds.length) return [];
  return db
    .prepare(
      `SELECT rri.product_id, p.codice, p.nome, rri.quantita_richiesta, rri.quantita_disponibile
         FROM request_response_items rri
         JOIN request_responses rr ON rr.id = rri.response_id AND rr.esito = 'confermato'
         JOIN products p ON p.id = rri.product_id
        WHERE rr.request_id = ANY(?::int[]) AND rri.quantita_disponibile < rri.quantita_richiesta`
    )
    .all(richiesteIds);
}

// La chiave di un articolo: il prodotto del catalogo, o il codice scritto nell'ordine se il prodotto non c'è più.
const chiaveArticolo = (r) => (r.product_id ? 'p:' + r.product_id : 'c:' + r.codice);

// Somma quantità e fatturato di un gruppo di righe.
function totali(righe) {
  return {
    quantita: righe.reduce((s, r) => s + (Number(r.quantita) || 0), 0),
    fatturato: euro(righe.reduce((s, r) => s + (Number(r.subtotale) || 0), 0)),
    ordini: new Set(righe.map((r) => r.order_id)).size,
  };
}

// La classifica degli articoli: [{ prodotto_id, codice, nome, marchio, categoria, quantita, fatturato, ordini }], tutti.
function classificaArticoli(righe) {
  return [...raggruppa(righe, chiaveArticolo).values()].map((gruppo) => {
    const r = gruppo[0];
    return { prodotto_id: r.product_id || null, codice: r.codice, nome: r.nome, marchio: r.marchio || '', categoria: r.categoria || '', ...totali(gruppo) };
  });
}

// Per marchio o per categoria (`campo`): [{ nome, quantita, fatturato, ordini, articoli }], dal fatturato più alto.
function perCampo(righe, campo) {
  return [...raggruppa(righe, (r) => r[campo] || '').entries()]
    .map(([nome, gruppo]) => ({ nome: nome || 'Senza ' + campo, ...totali(gruppo), articoli: new Set(gruppo.map(chiaveArticolo)).size }))
    .sort((a, b) => b.fatturato - a.fatturato || b.quantita - a.quantita);
}

// Le coppie di articoli che stanno insieme nello stesso ordine almeno MINIMO_COPPIA volte: [{ a, b, ordini }], dalle più frequenti.
function coppie(righe, nomi) {
  const conteggio = new Map();
  for (const gruppo of raggruppa(righe, (r) => r.order_id).values()) {
    const chiavi = [...new Set(gruppo.map(chiaveArticolo))].sort();
    for (let i = 0; i < chiavi.length; i++) {
      for (let j = i + 1; j < chiavi.length; j++) {
        const k = chiavi[i] + '|' + chiavi[j];
        conteggio.set(k, (conteggio.get(k) || 0) + 1);
      }
    }
  }
  return [...conteggio.entries()]
    .filter(([, n]) => n >= MINIMO_COPPIA)
    .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
    .slice(0, QUANTE_COPPIE)
    .map(([k, n]) => {
      const [a, b] = k.split('|');
      return { a: nomi.get(a), b: nomi.get(b), ordini: n };
    });
}

// Tutti i conti della zona. `elenco` = invii del periodo, `righe` = righe dei loro ordini, `mancanti` = righe parziali dei banchi. Pura: niente database.
function calcola(elenco, righe, mancanti, periodo) {
  const giornoDi = new Map(elenco.filter((i) => i.ordine_id).map((i) => [i.ordine_id, i.giorno]));
  const articoli = classificaArticoli(righe);
  const nomi = new Map(articoli.map((a) => [a.prodotto_id ? 'p:' + a.prodotto_id : 'c:' + a.codice, { prodotto_id: a.prodotto_id, codice: a.codice, nome: a.nome }]));
  const perQuantita = [...articoli].sort((a, b) => b.quantita - a.quantita || b.fatturato - a.fatturato);
  const perFatturato = [...articoli].sort((a, b) => b.fatturato - a.fatturato || b.quantita - a.quantita);

  // L'andamento: per ogni giorno del periodo quantità e fatturato di tutto e dei primi articoli per quantità.
  const primi = perQuantita.slice(0, QUANTI_NELL_ANDAMENTO);
  const perGiorno = raggruppa(righe, (r) => giornoDi.get(r.order_id));
  const andamento = elencoGiorni(periodo.da, periodo.a).map((giorno) => {
    const delGiorno = perGiorno.get(giorno) || [];
    const t = totali(delGiorno);
    const perArticolo = raggruppa(delGiorno, chiaveArticolo);
    return {
      giorno,
      quantita: t.quantita,
      fatturato: t.fatturato,
      articoli: primi.map((a) => {
        const k = a.prodotto_id ? 'p:' + a.prodotto_id : 'c:' + a.codice;
        return { prodotto_id: a.prodotto_id, codice: a.codice, quantita: totali(perArticolo.get(k) || []).quantita };
      }),
    };
  });

  const mancantiPerArticolo = [...raggruppa(mancanti, (r) => r.product_id).values()]
    .map((g) => ({
      prodotto_id: g[0].product_id,
      codice: g[0].codice,
      nome: g[0].nome,
      volte: g.length,
      quantita_mancante: g.reduce((s, r) => s + (Number(r.quantita_richiesta) - Number(r.quantita_disponibile)), 0),
    }))
    .sort((a, b) => b.volte - a.volte || b.quantita_mancante - a.quantita_mancante);

  return {
    periodo: periodoJson(periodo),
    totale: { ...totali(righe), articoli: articoli.length },
    per_quantita: perQuantita.slice(0, QUANTI_IN_CLASSIFICA),
    per_fatturato: perFatturato.slice(0, QUANTI_IN_CLASSIFICA),
    per_marchio: perCampo(righe, 'marchio').slice(0, QUANTI_IN_CLASSIFICA),
    per_categoria: perCampo(righe, 'categoria').slice(0, QUANTI_IN_CLASSIFICA),
    andamento: { articoli: primi.map((a) => ({ prodotto_id: a.prodotto_id, codice: a.codice, nome: a.nome })), giorni: andamento },
    mancanti: mancantiPerArticolo.slice(0, QUANTI_IN_CLASSIFICA),
    comprati_insieme: coppie(righe, nomi),
  };
}

// La zona «Generale · Articoli» per un periodo.
const riepilogo = conCache(MEMORIA_MS, async (periodo) => {
  const elenco = await invii(periodo);
  const [righe, mancanti] = await Promise.all([
    leggiRighe(elenco.filter((i) => i.ordine_id).map((i) => i.ordine_id)),
    leggiMancanti(elenco.filter((i) => i.banco_accettato).map((i) => i.richiesta_id)),
  ]);
  return calcola(elenco, righe, mancanti, periodo);
});

module.exports = { QUANTI_IN_CLASSIFICA, MINIMO_COPPIA, leggiRighe, classificaArticoli, calcola, riepilogo };
