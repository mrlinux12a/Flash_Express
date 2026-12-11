// Gli avvisi ai corrieri (app e sito, docs/piano-corrieri-web.md): quando un banco accetta e la consegna aspetta un corriere, a quelli disponibili e liberi
// arriva una notifica sul telefono, sia nell'app (push Expo) sia nel browser (Web Push, «Fase 4»). Non servono righe in `notifications` (sono dell'installatore e
// del banco): il corriere vede le richieste nella sua app o nella sua area del sito, la notifica serve solo a dirgli di aprirla.
const db = require('../../../db');
const push = require('../notifiche/push');
const webPush = require('../notifiche/web_push');
const eventi = require('../notifiche/eventi');
const format = require('../../comune/format');

// I corrieri che possono ricevere una richiesta adesso: attivi, con «Sei disponibile» acceso e senza una consegna già in corso (né presa, né ancora senza ordine).
async function corrieriLiberi() {
  return db
    .prepare(
      `SELECT u.id
         FROM users u
        WHERE u.ruolo = 'corriere' AND u.attivo = 1 AND u.corriere_disponibile = 1
          AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.corriere_id = u.id AND o.consegnato_il IS NULL)
          AND NOT EXISTS (SELECT 1 FROM request_responses rr JOIN requests rq ON rq.id = rr.request_id
                           WHERE rr.corriere_id = u.id AND rr.corriere_stato = 'preso' AND rq.stato = 'in_attesa')`
    )
    .all();
}

// Avvisa i corrieri liberi che c'è una nuova consegna da prendere (la risposta `responseId` del banco). NON lancia mai: un guasto qui non deve toccare la
// conferma del banco che l'ha generato.
async function avvisaNuovaRichiesta(responseId) {
  try {
    const r = await db
      .prepare(
        `SELECT d.nome, d.filiale
           FROM request_responses rr JOIN distributors d ON d.id = rr.distributor_id
          WHERE rr.id = ?`
      )
      .get(responseId);
    if (!r) return 0;
    const banco = [format.nomeCommerciale(r.nome), r.filiale].filter(Boolean).join(' · ');
    const liberi = await corrieriLiberi();
    // Le pagine del corriere già aperte sul sito la mostrano subito (GET /api/eventi, docs/piano-corrieri-web.md «Fase 3»): prima della notifica sul telefono,
    // che passa dalla rete.
    for (const c of liberi) eventi.emetti(c.id, 'nuova_richiesta', { risposta: responseId });
    // Due canali per ogni corriere libero (docs/piano-corrieri-web.md «Fase 4»): la push Expo arriva all'app, la Web Push ai browser iscritti dal Profilo del
    // sito («Avvisi sul telefono»). Il tocco porta al dettaglio della richiesta (/corriere/richieste/<id>, public/sw.js). Il `tag` uguale per la stessa richiesta
    // fa sì che due avvisi per la stessa consegna non si sommino nella tendina. Nessuno dei due lancia.
    const esiti = await Promise.all(
      liberi.flatMap((c) => [
        push.inviaAUtente(c.id, {
          titolo: 'Nuova richiesta di consegna',
          testo: `Ritiro da ${banco}. Apri l'app per ispezionarla e accettarla.`,
          link: '/corriere/richieste/' + responseId,
        }),
        webPush.inviaAUtente(c.id, {
          titolo: 'Nuova richiesta di consegna',
          testo: `Ritiro da ${banco}. Tocca per vederla e accettarla.`,
          link: '/corriere/richieste/' + responseId,
          tipo: 'nuova_consegna',
          tag: 'consegna-' + responseId,
        }),
      ])
    );
    return esiti.reduce((tot, n) => tot + (n || 0), 0);
  } catch (err) {
    console.error('[corrieri] avviso della nuova richiesta non inviato:', err.message);
    return 0;
  }
}

// Una richiesta non è più da prendere (`motivo`: 'presa' da un corriere, 'scaduta', 'eliminata' dal banco): a TUTTE le pagine aperte dei corrieri arriva
// 'richiesta_presa' e la sua scheda sparisce senza ricaricare (assets/js/16_corriere.js). A tutti e non solo ai liberi: costa poco e una pagina vecchia non resta
// indietro. Solo dentro questo processo, NON lancia mai (eventi.emettiARuolo non lancia).
function richiestaTolta(responseId, motivo) {
  return eventi.emettiARuolo('corriere', 'richiesta_presa', { risposta: responseId, motivo: motivo || 'presa' });
}

// Il banco ha eliminato l'ordine (o la risposta) della consegna che questo corriere aveva preso: la sua pagina «In corso» aperta si rilegge e mostra «Questa
// consegna non c'è più». NON lancia mai.
function consegnaAnnullata(corriereId, ordineId) {
  if (!corriereId) return 0;
  return eventi.emetti(corriereId, 'consegna_annullata', { ordine: ordineId || null });
}

module.exports = { avvisaNuovaRichiesta, corrieriLiberi, richiestaTolta, consegnaAnnullata };
