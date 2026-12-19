// "La mia anagrafica": l'installatore corregge da sé i dati di fatturazione, i contatti e il nome utente (12/12/2026, richiesta esplicita).
// I controlli sono quelli della registrazione (anagrafiche.validaIscrizione). Contatti e nome utente chiedono la password (lo fa la route):
// con il telefono o l'email si recupera l'accesso, non deve poterli cambiare chi trova il telefono aperto.
const db = require('../../../db');
const { TIPI_SOGGETTO, intestazioneCliente } = require('./anagrafiche');
const modifiche = require('./modifiche_anagrafica');
const tokenApp = require('./token_app');

const LUNGHEZZA_MASSIMA = 200;
const pulisci = (v) => (typeof v === 'string' ? v.trim() : '');
const senzaSpazi = (v) => pulisci(v).replace(/\s/g, '').toUpperCase();

// Dopo ogni modifica dei dati dell'account: il sito (intestazione del profilo, memorizzata per un minuto) e l'app (l'utente del suo accesso, ricordato per un
// minuto: `/me` e `/profilo` lo leggono da lì) devono rileggerli subito, altrimenti un altro dispositivo vede ancora i dati vecchi (19/12/2026).
function datiCambiati(utenteId) {
  intestazioneCliente.dimentica(utenteId);
  tokenApp.dimenticaUtente(utenteId);
}

// Dati di fatturazione e sede legale. Ritorna { ok: true } o { ok: false, errore }.
async function salvaDati(utenteId, corpo = {}) {
  const d = {};
  for (const c of ['ragione_sociale', 'referente', 'indirizzo', 'cap', 'citta', 'provincia', 'sdi_pec', 'tipo_soggetto']) d[c] = pulisci(corpo[c]);
  d.partita_iva = senzaSpazi(corpo.partita_iva);
  d.codice_fiscale = senzaSpazi(corpo.codice_fiscale) || d.partita_iva.replace(/^IT/, '');
  d.provincia = d.provincia.toUpperCase().slice(0, 2);
  const obbligatori = [d.ragione_sociale, d.partita_iva, d.indirizzo, d.cap, d.citta, d.provincia];
  let errore = '';
  if (obbligatori.some((v) => !v)) errore = 'Compila ragione sociale, partita IVA e la sede (via, CAP, città, provincia).';
  else if (Object.values(d).some((v) => v.length > LUNGHEZZA_MASSIMA)) errore = `Nessun campo può superare i ${LUNGHEZZA_MASSIMA} caratteri.`;
  else if (!Object.hasOwn(TIPI_SOGGETTO, d.tipo_soggetto)) errore = 'Scegli se sei un’impresa o una ditta individuale.';
  else if (!/^(IT)?\d{11}$/.test(d.partita_iva)) errore = 'La partita IVA deve avere 11 cifre.';
  else if (!/^([A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]|\d{11})$/.test(d.codice_fiscale)) errore = 'Il codice fiscale non sembra valido.';
  else if (!/^\d{5}$/.test(d.cap)) errore = 'Il CAP deve avere 5 cifre.';
  if (errore) return { ok: false, errore };
  const prima = await modifiche.leggiPrima(utenteId);
  await db
    .prepare(
      `UPDATE users SET ragione_sociale = ?, referente = ?, tipo_soggetto = ?, partita_iva = ?, codice_fiscale = ?, sdi_pec = ?,
              indirizzo = ?, cap = ?, citta = ?, provincia = ? WHERE id = ? AND ruolo = 'cliente'`
    )
    .run(d.ragione_sociale, d.referente, d.tipo_soggetto, d.partita_iva, d.codice_fiscale, d.sdi_pec, d.indirizzo, d.cap, d.citta, d.provincia, utenteId);
  await modifiche.registra(utenteId, prima, d);
  datiCambiati(utenteId);
  return { ok: true, ragione_sociale: d.ragione_sociale };
}

// Telefono ed email.
async function salvaContatti(utenteId, corpo = {}) {
  const telefono = pulisci(corpo.telefono);
  const email = pulisci(corpo.email);
  if (!/^\+?[\d\s./-]{6,20}$/.test(telefono)) return { ok: false, errore: 'Il telefono non sembra valido.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > LUNGHEZZA_MASSIMA) return { ok: false, errore: "L'email non sembra valida." };
  const prima = await modifiche.leggiPrima(utenteId);
  await db.prepare(`UPDATE users SET telefono = ?, email = ? WHERE id = ? AND ruolo = 'cliente'`).run(telefono, email, utenteId);
  await modifiche.registra(utenteId, prima, { telefono, email });
  datiCambiati(utenteId);
  return { ok: true };
}

// Nome utente: stesse regole della registrazione (minuscolo, senza spazi, 3-30 caratteri, non già preso).
async function salvaUtente(utenteId, corpo = {}) {
  const scritto = pulisci(corpo.username);
  const utente = scritto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!/^[a-z0-9._-]{3,30}$/.test(utente)) {
    return { ok: false, errore: 'Il nome utente va tutto attaccato, da 3 a 30 caratteri: lettere, numeri, punto, trattino o trattino basso.' };
  }
  const altro = await db.prepare('SELECT id FROM users WHERE username = ? AND id <> ?').get(utente, utenteId);
  if (altro) return { ok: false, errore: 'Questo nome utente è già in uso.' };
  await db.prepare(`UPDATE users SET username = ? WHERE id = ? AND ruolo = 'cliente'`).run(utente, utenteId);
  datiCambiati(utenteId);
  return { ok: true, username: utente };
}

module.exports = { salvaDati, salvaContatti, salvaUtente };
