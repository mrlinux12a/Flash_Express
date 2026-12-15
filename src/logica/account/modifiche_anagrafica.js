// Cosa ha cambiato l'installatore nella sua anagrafica (12/12/2026, richiesta esplicita): il distributore lo legge nella scheda del cliente, non in un
// pop-up. Tabella modifiche_anagrafica (db/schema.sql). Se la tabella manca o la lettura non riesce, il salvataggio e la pagina vanno avanti lo stesso.
const db = require('../../../db');
const format = require('../../comune/format');

const NOMI = {
  ragione_sociale: 'ragione sociale', referente: 'referente', tipo_soggetto: 'tipo', partita_iva: 'partita IVA', codice_fiscale: 'codice fiscale',
  sdi_pec: 'codice SDI / PEC', indirizzo: 'sede legale', cap: 'CAP', citta: 'città', provincia: 'provincia', telefono: 'telefono', email: 'email',
};

// I dati prima del salvataggio, per sapere poi cosa è cambiato.
async function leggiPrima(utenteId) {
  try {
    return (await db.prepare('SELECT * FROM users WHERE id = ?').get(utenteId)) || null;
  } catch (err) {
    return null;
  }
}

// Scrive i campi davvero cambiati (niente riga se non è cambiato niente).
async function registra(utenteId, prima, nuovi) {
  const campi = Object.keys(nuovi).filter((c) => NOMI[c] && prima && String(prima[c] || '') !== String(nuovi[c] || ''));
  if (!campi.length) return;
  try {
    await db.prepare('INSERT INTO modifiche_anagrafica (utente_id, campi) VALUES (?, ?)').run(utenteId, campi.map((c) => NOMI[c]).join(', '));
  } catch (err) {
    console.error('[anagrafica] modifica non segnata:', err.message);
  }
}

// Le modifiche degli ultimi 30 giorni: { quando, campi } oppure null.
async function ultimaModifica(utenteId) {
  try {
    const righe = await db
      .prepare(`SELECT campi, creato_il FROM modifiche_anagrafica WHERE utente_id = ? AND creato_il > NOW() - INTERVAL '30 days' ORDER BY id DESC LIMIT 20`)
      .all(utenteId);
    if (!righe || !righe.length) return null;
    const campi = [...new Set(righe.flatMap((r) => String(r.campi).split(', ')))].join(', ');
    return { quando: format.dataOraRoma(righe[0].creato_il), campi };
  } catch (err) {
    return null;
  }
}

module.exports = { leggiPrima, registra, ultimaModifica };
