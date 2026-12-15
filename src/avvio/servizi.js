// I servizi che girano accanto al sito e partono con il server: il controllo periodico delle scadenze e il resoconto di Stripe, delle notifiche e dei corrieri
// nel log. Il processo in sé (errori, porta, chiusura) sta in processo.js.
const richieste = require('../logica/ordini/richieste');
const stripePagamenti = require('../logica/pagamenti/stripe_pagamenti');
const webPush = require('../logica/notifiche/web_push');
const modalita = require('../logica/ordini/modalita_corrieri');
const whatsapp = require('../logica/whatsapp/whatsapp');
const { descriviIndirizzoDatabase } = require('../comune/indirizzo_database');

// Un solo giro alla volta: se il DB è lento e uno dura più di 30 s, il successivo aspetta invece di sovrapporsi (le scritture sono atomiche, ma due giri
// insieme raddoppiano inutilmente il carico).
let controlloScadenzeInCorso = false;

// Controlla le scadenze anche se nessuno sta guardando una pagina: chiude le finestre di risposta scadute (e fa tornare i pagamenti), riprova gli ordini
// rimasti a metà e fa eseguire a Stripe incassi, rilasci e rimborsi in sospeso. Così la notifica "nessuna conferma" arriva comunque allo scadere dei 10 minuti.
async function controllaScadenze() {
  if (controlloScadenzeInCorso) return;
  controlloScadenzeInCorso = true;
  try {
    // Chiude le finestre scadute (rimborso) e riprova gli ordini rimasti a metà (vedi assegnaOrdine).
    await richieste.aggiornaScadenzeAperte();
    // Dopo 5 minuti senza risposta, il banco riceve di nuovo l'avviso.
    await richieste.ricordaBanco();
    // Incassi, rilasci e rimborsi su Stripe rimasti da fare (vedi src/logica/pagamenti/stripe_pagamenti.js): senza chiave non fa niente.
    await stripePagamenti.elabora();
  } catch (err) {
    console.error('Errore nel controllo scadenze:', err.message);
  } finally {
    controlloScadenzeInCorso = false;
  }
}

// Fa partire il controllo delle scadenze subito e poi ogni 30 secondi.
function avviaControlloScadenze() {
  controllaScadenze();
  setInterval(controllaScadenze, 30 * 1000).unref();
}

// Scrive nel log come sono configurati il database, Stripe, le notifiche e i corrieri: meglio accorgersi di un .env sbagliato o incompleto all'avvio che al
// primo cliente. Il database si scrive senza utente né password: con due ambienti sulla stessa macchina (docs/ambienti.md) è la prima riga da controllare.
function descriviServizi() {
  console.log('[db] database: ' + (descriviIndirizzoDatabase(process.env.DATABASE_URL) || 'DATABASE_URL non scritta nel .env: si prova il Postgres di default sul computer'));
  if (stripePagamenti.attivo()) console.log('[stripe] ' + stripePagamenti.descrizioneModo());
  for (const avviso of stripePagamenti.controllaConfigurazione()) console.warn('[stripe] ' + avviso);
  console.log(webPush.descriviConfigurazione());
  console.log('[corrieri] le consegne vanno ai corrieri dell\'app e del sito');
}

// Il gruppo WhatsApp dei corrieri non si collega più (docs/piano-corrieri-web.md, «Fase 0»): anche con WHATSAPP_ATTIVO=1 nel .env il server parte e lo
// scrive solo nel log. Il codice di src/logica/whatsapp/ resta, spento: whatsapp.avvia() non si chiama.
function avviaWhatsapp() {
  // MODALITÀ DI PROVA (WHATSAPP_PROVA_NUMERO nel .env, solo per provare): WhatsApp si collega davvero e scrive al numero indicato invece che al gruppo.
  if (whatsapp.provaAttiva()) {
    whatsapp.impostaAzioni({
      corriereHaPreso: richieste.corriereHaPreso,
      segnaConsegnatoDalCorriere: (ordine) => require('../logica/ordini/flusso_cliente').segnaConsegnatoDalCorriere(ordine),
    });
    console.warn('[whatsapp] MODALITÀ DI PROVA: le consegne arrivano anche su WhatsApp al numero indicato (togli WHATSAPP_PROVA_NUMERO dal .env per spegnerla)');
    whatsapp.avvia();
    return;
  }
  if (modalita.whatsappIgnorato()) {
    console.warn('[whatsapp] ignorato: le consegne vanno ai corrieri dell\'app e del web');
  }
  // Il telefono dedicato ai codici «Password dimenticata?» (WHATSAPP_CODICI=1): solo invio, nessun gruppo.
  if (String(process.env.WHATSAPP_CODICI || '').trim() === '1') {
    console.log('[whatsapp] telefono dei codici password: si collega solo per mandarli');
    whatsapp.avvia();
  }
}

module.exports = {
  avviaControlloScadenze,
  descriviServizi,
  avviaWhatsapp,
};
