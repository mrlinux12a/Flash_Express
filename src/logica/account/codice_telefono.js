// "Password dimenticata?" da dentro il profilo (12/12/2026, richiesta esplicita): un codice di 6 cifre al telefono salvato nell'account, poi si
// sceglie la password nuova. Il codice vale 10 minuti e 5 tentativi; nella sessione resta solo la sua impronta; al massimo 3 invii in 15 minuti.
//
// DOVE ARRIVA il codice: non c'è un fornitore di SMS. Parte su WhatsApp se è collegato (oggi solo in prova, al numero di prova); altrimenti
// all'email dell'account; in locale, se non parte niente, si legge nel log. Con un fornitore di SMS si aggiunge solo un canale in `invia`.
const crypto = require('crypto');
const whatsapp = require('../whatsapp/whatsapp');
const email = require('../notifiche/email');

const VALIDITA_MS = 10 * 60 * 1000;
const TENTATIVI = 5;
const INVII = 3;
const FINESTRA_INVII_MS = 15 * 60 * 1000;
const invii = new Map(); // id utente -> orari degli ultimi invii (in memoria, come gli altri limiti)

const impronta = (codice) => crypto.createHash('sha256').update(String(codice)).digest('hex');
const ultimeCifre = (telefono) => String(telefono || '').replace(/\D/g, '').slice(-3);

// Manda il codice sul primo canale disponibile e dice quale ('whatsapp', 'email', 'log') o '' se non ce n'è.
async function invia(utente, codice, locale) {
  const testo = `Flash Delivery: il codice per cambiare la password è ${codice}. Vale 10 minuti. Se non l'hai chiesto tu, ignora il messaggio.`;
  try {
    if (utente.telefono && (await whatsapp.inviaDiretto(utente.telefono, testo))) return 'whatsapp';
  } catch (err) {
    console.error('[codice password] WhatsApp:', err.message);
  }
  if (!locale && utente.email) {
    const r = await email.invia({ a: utente.email, oggetto: 'Il tuo codice Flash Delivery', testo, html: `<p>${testo}</p>` });
    if (r && r.inviata) return 'email';
  }
  if (locale) {
    console.log(`[codice password] (solo in locale) codice per ${utente.username}: ${codice}`);
    return 'log';
  }
  return '';
}

// Prepara e manda un codice nuovo (quello di prima non vale più). Ritorna { ok, canale, cifre } o { ok: false, errore }.
async function richiedi(sessione, utente, { locale = false, ora = Date.now() } = {}) {
  const recenti = (invii.get(utente.id) || []).filter((t) => ora - t < FINESTRA_INVII_MS);
  if (recenti.length >= INVII) return { ok: false, errore: 'Hai già chiesto troppi codici. Riprova tra qualche minuto.' };
  const codice = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const canale = await invia(utente, codice, locale);
  if (!canale) return { ok: false, errore: 'Non riusciamo a mandare il codice adesso. Riprova più tardi.' };
  invii.set(utente.id, [...recenti, ora]);
  sessione.codicePassword = { utente: utente.id, hash: impronta(codice), scade: ora + VALIDITA_MS, tentativi: 0 };
  return { ok: true, canale, cifre: ultimeCifre(utente.telefono) };
}

// Il codice scritto è giusto? Giusto si consuma; dopo 5 sbagli non vale più.
function verifica(sessione, utenteId, codice, ora = Date.now()) {
  const s = sessione.codicePassword;
  if (!s || s.utente !== utenteId || ora > s.scade || s.tentativi >= TENTATIVI) return false;
  if (impronta(String(codice || '').trim()) !== s.hash) {
    s.tentativi += 1;
    return false;
  }
  delete sessione.codicePassword;
  return true;
}

module.exports = { richiedi, verifica };
