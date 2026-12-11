// Come la richiesta arriva ai corrieri (docs/piano-corrieri-web.md, «Fase 0», decisione del 10/12/2026).
//
// In ogni installazione la conferma del banco aspetta un corriere dell'app o del sito, mai il gruppo WhatsApp. L'interruttore CORRIERI_APP di prima
// non ha più effetto (le rotte dei corrieri esistono sempre) e WHATSAPP_ATTIVO=1 nel .env non accende più il gruppo: il server parte lo stesso e scrive
// nel log che lo ignora (src/avvio/servizi.js). Il codice di src/logica/whatsapp/ resta, spento.
const whatsapp = require('../whatsapp/whatsapp');

// I corrieri dell'app e del sito sono accesi? Sempre: non dipende più dal .env. Resta una funzione perché la chiamano rotte, richieste.js e l'avvio.
function appAttiva() {
  return true;
}

// La conferma del banco deve aspettare un corriere prima di arrivare all'installatore? Sempre.
function conCorriere() {
  return true;
}

// Nel .env c'è ancora WHATSAPP_ATTIVO=1? Serve solo a scrivere nel log che non vale più: il gruppo non si collega comunque.
function whatsappIgnorato() {
  return whatsapp.attivo();
}

module.exports = { appAttiva, conCorriere, whatsappIgnorato };
