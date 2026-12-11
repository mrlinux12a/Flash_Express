// Zona «Corrieri» dell'area admin (docs/piano-admin.md, «Cosa mostra»): chi è disponibile adesso e le consegne in corso; per ogni corriere, nel periodo, le
// consegne fatte, il tempo per accettare, per arrivare al ritiro e dal ritiro alla consegna, i km e il compenso; la stima contro la realtà; le consegne rimaste
// senza corriere. Contano gli invii del periodo (src/logica/admin/invii.js). SOLO letture.
//
// Un corriere dell'app o del sito è il suo account; sul gruppo WhatsApp di prima c'era solo il nome scritto nel messaggio, e le consegne con lo stesso nome stanno
// insieme. Il «compenso» è la quota del corriere negli ordini consegnati (la voce «Corriere» della consegna pagata in app, orders.costo_consegna): nel database
// non c'è un compenso a parte.
const db = require('../../../db');
const { conCache } = require('../../comune/memo');
const { invii, MEMORIA_MS } = require('./invii');
const { periodoJson } = require('./periodo');
const { riassunto, media, euro, uno, raggruppa } = require('./numeri');

// I corrieri attivi adesso, con la consegna che hanno aperta (se ce l'hanno). Non dipende dal periodo.
const leggiCorrieriAdesso = conCache(MEMORIA_MS, () =>
  db
    .prepare(
      `SELECT u.id, u.username, NULLIF(TRIM(CONCAT(u.nome, ' ', u.cognome)), '') AS nome, u.corriere_disponibile,
              o.id AS ordine_id, (o.ritirato_il IS NOT NULL) AS ritirato,
              to_char(o.corriere_arrivo_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS arrivo_promesso_il
         FROM users u
         LEFT JOIN LATERAL (
           SELECT x.id, x.ritirato_il, x.corriere_arrivo_il FROM orders x
            WHERE x.corriere_id = u.id AND x.consegnato_il IS NULL
            ORDER BY x.id DESC LIMIT 1
         ) o ON TRUE
        WHERE u.ruolo = 'corriere' AND u.attivo = 1
        ORDER BY u.id`
    )
    .all()
);

// Lo stato di un corriere adesso: in consegna (ha un ordine aperto), libero (disponibile e senza ordine), non disponibile.
function statoCorriere(r) {
  if (r.ordine_id) return r.ritirato ? 'verso_cantiere' : 'verso_banco';
  return Number(r.corriere_disponibile) === 1 ? 'libero' : 'non_disponibile';
}
const STATI_CORRIERE = {
  libero: 'Disponibile, libero',
  verso_banco: 'In consegna: verso il banco',
  verso_cantiere: 'In consegna: verso il cantiere',
  non_disponibile: 'Non disponibile',
};

// Il riquadro «adesso» dei corrieri: { disponibili, liberi, in_consegna, corrieri: [...] }.
async function adesso() {
  const corrieri = (await leggiCorrieriAdesso()).map((r) => {
    const stato = statoCorriere(r);
    return { id: r.id, nome: r.nome || r.username, stato, etichetta: STATI_CORRIERE[stato], ordine_id: r.ordine_id || null, arrivo_promesso_il: r.arrivo_promesso_il || null };
  });
  const quanti = (pred) => corrieri.filter(pred).length;
  return {
    aggiornato_il: new Date().toISOString(),
    disponibili: quanti((c) => c.stato !== 'non_disponibile'),
    liberi: quanti((c) => c.stato === 'libero'),
    in_consegna: quanti((c) => c.stato === 'verso_banco' || c.stato === 'verso_cantiere'),
    corrieri,
  };
}

// Stima contro realtà di un gruppo di consegne: minuti promessi per arrivare al banco e minuti reali, e quanto in ritardo (+) o in anticipo (−) è arrivata la
// merce rispetto all'orario promesso all'installatore.
function stima(consegne) {
  const coppie = consegne.filter((i) => i.stima.al_banco_promessi !== null && i.tempi.ritiro !== null && i.tempi.ritiro >= 0);
  return {
    al_banco: {
      quanti: coppie.length,
      promessi_medi: media(coppie.map((i) => i.stima.al_banco_promessi)),
      reali_medi: media(coppie.map((i) => i.tempi.ritiro)),
      scarto_medio: coppie.length ? uno(coppie.reduce((s, i) => s + (i.tempi.ritiro - i.stima.al_banco_promessi), 0) / coppie.length) : null,
    },
    arrivo: (() => {
      const scarti = consegne.map((i) => i.stima.scarto_arrivo).filter((n) => n !== null);
      return {
        quanti: scarti.length,
        scarto_medio: scarti.length ? uno(scarti.reduce((s, n) => s + n, 0) / scarti.length) : null,
        in_orario: scarti.filter((n) => n <= 0).length,
        in_ritardo: scarti.filter((n) => n > 0).length,
      };
    })(),
  };
}

// I numeri di un corriere (o di tutti) nel periodo.
function numeriCorriere(conCorriere) {
  const consegnate = conCorriere.filter((i) => i.esito === 'consegnato');
  return {
    prese: conCorriere.length,
    consegnate: consegnate.length,
    in_corso: conCorriere.filter((i) => i.esito === 'in_corso').length,
    accettazione: riassunto(conCorriere.map((i) => i.tempi.corriere)),
    al_ritiro: riassunto(conCorriere.map((i) => i.tempi.ritiro)),
    ritiro_consegna: riassunto(consegnate.map((i) => i.tempi.consegna)),
    km: uno(consegnate.reduce((s, i) => s + (i.km || 0), 0)),
    compenso: euro(consegnate.reduce((s, i) => s + (i.importi ? i.importi.corriere : 0), 0)),
    stima: stima(consegnate),
  };
}

// Tutti i conti della zona sul periodo (senza il riquadro «adesso»). Pura: niente database.
function calcola(elenco, periodo) {
  const conCorriere = elenco.filter((i) => i.corriere && i.ordine_id);
  const perCorriere = [...raggruppa(conCorriere, (i) => i.corriere.chiave).values()]
    .map((g) => ({ chiave: g[0].corriere.chiave, nome: g[0].corriere.nome, account: g[0].corriere.account, ...numeriCorriere(g) }))
    .sort((a, b) => b.consegnate - a.consegnate || a.nome.localeCompare(b.nome, 'it'));
  const senza = elenco.filter((i) => i.esito === 'scaduto' && i.corriere_stato === 'scaduto');
  return {
    periodo: periodoJson(periodo),
    totale: numeriCorriere(conCorriere),
    per_corriere: perCorriere,
    senza_corriere: {
      numero: senza.length,
      elenco: senza
        .slice()
        .reverse()
        .map((i) => ({ richiesta_id: i.richiesta_id, creata_il: i.creata_il, cliente: i.cliente.nome, banco: i.banco ? [i.banco.ditta, i.banco.filiale].filter(Boolean).join(' · ') : '', di_prova: i.di_prova })),
    },
  };
}

// La zona «Corrieri» per un periodo, con il riquadro «adesso».
async function riepilogo(periodo) {
  const [elenco, ora] = await Promise.all([invii(periodo), adesso()]);
  return { ...calcola(elenco, periodo), adesso: ora };
}

module.exports = { STATI_CORRIERE, statoCorriere, stima, calcola, adesso, riepilogo };
