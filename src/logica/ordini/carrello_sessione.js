// Il carrello dell'installatore sul sito. Le pagine lo usano dalla sessione (req.session.carrello = { idProdotto: quantità }), ma dal 18/12/2026 (richiesta
// esplicita: «le modifiche fatte sul web devono comparire sul telefono e viceversa») la copia che vale è quella nella tabella `carrelli`, una riga per persona:
// a ogni richiesta del cliente il middleware contesto_viste la rilegge (caricaCarrello) e ogni rotta che cambia il carrello la riscrive (salvaCarrello), che
// avvisa anche le altre pagine aperte della stessa persona (evento 'carrello' su /api/eventi). Senza la tabella resta tutto nella sessione, come prima.
const crypto = require('crypto');
const db = require('../../../db');
const eventi = require('../notifiche/eventi');
const { QUANTITA_MASSIMA, leggiId, leggiQuantita } = require('../../comune/input');

// Il carrello di sessione (lo crea vuoto se non c'è ancora).
function getCarrello(req) {
  if (!req.session.carrello) req.session.carrello = {};
  return req.session.carrello;
}

// Quanti pezzi ci sono nel carrello in totale (il numero sul pallino del carrello).
function contaCarrello(req) {
  const c = req.session && req.session.carrello ? req.session.carrello : {};
  return Object.values(c).reduce((acc, q) => acc + q, 0);
}

// Trasforma il carrello di sessione in righe [{prodotto, quantita}] con i dati aggiornati. Gli articoli non più in catalogo (tolti o disattivati dopo
// essere finiti nel carrello) escono anche dal carrello di sessione: altrimenti il pallino del carrello li contava ancora, senza che la pagina li mostrasse.
async function righeCarrello(req) {
  const carrello = getCarrello(req);
  const ids = Object.keys(carrello).map(Number).filter((id) => carrello[id] > 0);
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  const prodotti = await db.prepare(
      `SELECT * FROM products WHERE attivo = 1 AND id IN (${placeholders}) ORDER BY macro_slug, categoria, nome`
    )
    .all(...ids);
  const presenti = new Set(prodotti.map((p) => p.id));
  let tolti = false;
  for (const id of Object.keys(carrello)) {
    if (!presenti.has(Number(id))) { delete carrello[id]; tolti = true; }
  }
  if (tolti) await salvaCarrello(req, { avvisa: false });
  return prodotti.map((prodotto) => ({ prodotto, quantita: carrello[prodotto.id] }));
}

// Legge i campi quantita_<id> di un form e aggiorna il carrello di sessione.
// modo 'aggiungi' (cataloghi e ricerca): le quantità si sommano, lo zero non tocca nulla.
// modo 'imposta' (pagina carrello): le quantità sostituiscono, lo zero rimuove la riga.
// Le quantità hanno un tetto (QUANTITA_MASSIMA, src/comune/input.js): un numero enorme o scritto male non deve arrivare al DB come quantità di una riga.
function aggiornaCarrelloDaForm(req, modo = 'aggiungi') {
  const carrello = getCarrello(req);
  for (const [chiave, valore] of Object.entries(req.body || {})) {
    if (!chiave.startsWith('quantita_')) continue;
    const id = leggiId(chiave.slice('quantita_'.length));
    if (!id) continue;
    const q = leggiQuantita(valore);
    if (modo === 'imposta') {
      if (q > 0) carrello[id] = q;
      else delete carrello[id];
    } else if (q > 0) {
      carrello[id] = Math.min(QUANTITA_MASSIMA, (carrello[id] || 0) + q);
    }
  }
}

// ---------- Carrello salvato nel database (tabella `carrelli`, db/schema.sql «Carrello salvato per utente») ----------

let tabellaAssente = false; // la tabella non c'è (database non aggiornato): si lavora solo con la sessione, e il log lo dice una volta

// Di chi è il carrello: l'account e, per un dipendente della squadra, il suo numero (0 = il titolare). null per chi non è un installatore.
function proprietario(req) {
  const u = req.session && req.session.user;
  if (!u || u.ruolo !== 'cliente' || !u.id) return null;
  return { utenteId: u.id, membroId: u.membro && Number(u.membro.id) ? Number(u.membro.id) : 0 };
}

// Un segno corto e non reversibile della sessione: le pagine lo confrontano con quello dell'evento 'carrello' per capire se il cambio l'hanno fatto loro.
function segnoSessione(req) {
  return req.sessionID ? crypto.createHash('sha256').update(String(req.sessionID)).digest('hex').slice(0, 12) : '';
}

// Tiene solo righe valide (id numerico, quantità intera fra 1 e il tetto): il contenuto viene dal database ma una riga rovinata non deve rompere il carrello.
function normalizza(contenuto) {
  const pulito = {};
  if (!contenuto || typeof contenuto !== 'object') return pulito;
  for (const [k, v] of Object.entries(contenuto)) {
    const id = leggiId(k);
    const q = Math.min(QUANTITA_MASSIMA, Math.floor(Number(v)) || 0);
    if (id && q > 0) pulito[id] = q;
  }
  return pulito;
}

function erroreTabella(err) {
  if (err && err.code === '42P01') {
    if (!tabellaAssente) console.error('[carrello] tabella "carrelli" assente: il carrello resta nella sessione (applica il blocco «Carrello salvato per utente»)');
    tabellaAssente = true;
    return true;
  }
  return false;
}

// Rilegge il carrello dal database e lo mette nella sessione. Il primo giro di una persona che ha già un carrello di sessione (fatto prima di questa
// modifica) lo salva. Un errore non rompe mai la pagina: resta il carrello di sessione e si scrive nel log.
async function caricaCarrello(req) {
  const chi = proprietario(req);
  if (!chi || tabellaAssente) return;
  try {
    const riga = await db.prepare('SELECT contenuto, aggiornato_il, sessione FROM carrelli WHERE utente_id = ? AND membro_id = ?').get(chi.utenteId, chi.membroId);
    if (riga) {
      req.session.carrello = normalizza(riga.contenuto);
      req.session.carrelloVersione = new Date(riga.aggiornato_il).getTime() || 0;
      req.carrelloScrittoDa = riga.sessione || '';
    } else if (contaCarrello(req) > 0) {
      await salvaCarrello(req, { avvisa: false });
    } else {
      req.session.carrelloVersione = 0;
    }
  } catch (err) {
    if (!erroreTabella(err)) console.error('[carrello] lettura dal database non riuscita:', err.message);
  }
}

// Scrive nel database il carrello di sessione (vuoto compreso) e avvisa le altre pagine aperte della stessa persona, sul computer e sul telefono.
async function salvaCarrello(req, { avvisa = true } = {}) {
  const chi = proprietario(req);
  if (!chi || tabellaAssente) return;
  const contenuto = normalizza(req.session.carrello);
  req.session.carrello = contenuto;
  const sessione = segnoSessione(req);
  try {
    const riga = await db.prepare(
      `INSERT INTO carrelli (utente_id, membro_id, contenuto, aggiornato_il, sessione) VALUES (?, ?, ?::jsonb, NOW(), ?)
       ON CONFLICT (utente_id, membro_id) DO UPDATE SET contenuto = EXCLUDED.contenuto, aggiornato_il = EXCLUDED.aggiornato_il, sessione = EXCLUDED.sessione
       RETURNING aggiornato_il`
    ).get(chi.utenteId, chi.membroId, JSON.stringify(contenuto), sessione);
    req.session.carrelloVersione = riga ? new Date(riga.aggiornato_il).getTime() || 0 : 0;
    req.carrelloScrittoDa = sessione;
    if (avvisa) {
      eventi.emetti(chi.utenteId, 'carrello', { membro: chi.membroId, sessione, versione: req.session.carrelloVersione });
    }
  } catch (err) {
    if (!erroreTabella(err)) console.error('[carrello] salvataggio nel database non riuscito:', err.message);
  }
}

// Svuota il carrello (sessione e database).
async function svuotaCarrello(req) {
  req.session.carrello = {};
  await salvaCarrello(req);
}

// Versione e autore dell'ultimo cambio, per le pagine (GET /api/carrello e il <meta> di app_head): servono a capire se il carrello è cambiato altrove.
function statoSincronia(req) {
  return { versione: (req.session && req.session.carrelloVersione) || 0, scrittoDa: req.carrelloScrittoDa || '', sessione: segnoSessione(req) };
}

module.exports = { getCarrello, contaCarrello, righeCarrello, aggiornaCarrelloDaForm, caricaCarrello, salvaCarrello, svuotaCarrello, statoSincronia, segnoSessione };
