// Completamento dell'indirizzo di consegna con Google Maps (Places API «New»), richiesta esplicita dell'11/12/2026: mentre l'installatore scrive la via nel
// carrello compaiono i suggerimenti, solo della città del suo profilo (users.citta); toccandone uno si riempiono via, civico (se c'è), CAP e città.
// La chiave (GOOGLE_MAPS_CHIAVE nel .env) resta sul server: il browser parla solo con le nostre rotte (/api/indirizzo/suggerimenti e /api/indirizzo/scelto).
// Senza chiave tutto è spento e il campo resta da scrivere a mano, come prima. Spiegazione e prove in docs/posizione-e-consegna.md, «Suggerimenti dell'indirizzo».
const crypto = require('crypto');
const db = require('../../../db');

const URL_SUGGERIMENTI = 'https://places.googleapis.com/v1/places:autocomplete';
const URL_LUOGO = 'https://places.googleapis.com/v1/places/';
const ATTESA_MS = 4000; // oltre, niente suggerimenti: si scrive a mano
const MASSIMO_VOCI = 5;
const ID_LUOGO = /^[A-Za-z0-9_-]{10,400}$/;

// La chiave di Google, o '' se non c'è.
function chiave() {
  return String(process.env.GOOGLE_MAPS_CHIAVE || '').trim();
}

// I suggerimenti sono accesi solo con la chiave nel .env.
function attivo() {
  return chiave() !== '';
}

// Il testo per i confronti: minuscolo, senza accenti e spazi doppi ("Genova " = "genova", "Forlì" = "forli").
function pulito(testo) {
  return String(testo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// La città del profilo dell'installatore ('' se non l'ha scritta: allora i suggerimenti non partono, perché valgono solo per la sua città).
async function cittaCliente(clienteId) {
  const u = await db.prepare('SELECT citta FROM users WHERE id = ?').get(clienteId);
  return String((u && u.citta) || '').trim();
}

// Il "gettone" di una ricerca: lo stesso per i suggerimenti e per la scelta finale, così Google conta una sola sessione (costa meno). Sta nella sessione
// web e si rinnova dopo ogni scelta.
function gettone(sessione) {
  if (!sessione) return undefined;
  if (!sessione.gettoneIndirizzo) sessione.gettoneIndirizzo = crypto.randomUUID();
  return sessione.gettoneIndirizzo;
}

// Chiama Google con un tempo massimo; un errore o una risposta non 200 diventa null (e una riga di log), mai un'eccezione verso chi chiama.
async function chiamaGoogle(url, opzioni, fetchFn) {
  try {
    const r = await fetchFn(url, { ...opzioni, signal: AbortSignal.timeout(ATTESA_MS) });
    if (!r.ok) {
      console.warn('[indirizzo] Google ha risposto ' + r.status);
      return null;
    }
    return await r.json();
  } catch (err) {
    console.warn('[indirizzo] Google non raggiungibile: ' + (err && err.name === 'TimeoutError' ? 'tempo scaduto' : err && err.message));
    return null;
  }
}

// I suggerimenti per quello che l'installatore sta scrivendo: al massimo 5, solo quelli della sua città. [{ id, testo, sotto }] (testo = la via,
// sotto = città e provincia). Con meno di 3 caratteri, senza città o senza chiave: [].
async function suggerimenti(testo, { citta, sessione, fetchFn = fetch } = {}) {
  const scritto = String(testo || '').trim().slice(0, 120);
  if (!attivo() || scritto.length < 3 || !citta) return [];
  const dati = await chiamaGoogle(URL_SUGGERIMENTI, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': chiave() },
    body: JSON.stringify({
      // La città dentro il testo guida Google verso le vie giuste; il filtro qui sotto toglie comunque quelle di altri comuni.
      input: scritto + ', ' + citta,
      languageCode: 'it',
      regionCode: 'it',
      includedRegionCodes: ['it'],
      includedPrimaryTypes: ['route', 'street_address', 'premise', 'subpremise'],
      sessionToken: gettone(sessione),
    }),
  }, fetchFn);
  const voci = (dati && Array.isArray(dati.suggestions)) ? dati.suggestions : [];
  const cittaPulita = pulito(citta);
  return voci
    .map((v) => v && v.placePrediction)
    .filter((p) => p && ID_LUOGO.test(String(p.placeId || '')))
    .map((p) => {
      const f = p.structuredFormat || {};
      return {
        id: p.placeId,
        testo: String((f.mainText && f.mainText.text) || (p.text && p.text.text) || ''),
        sotto: String((f.secondaryText && f.secondaryText.text) || ''),
      };
    })
    .filter((v) => v.testo && pulito(v.sotto).split(/[,\s]+/).join(' ').includes(cittaPulita))
    .slice(0, MASSIMO_VOCI);
}

// I campi di un suggerimento scelto: { indirizzo, civico, cap, citta }, o null (id sbagliato, Google non risponde, oppure il luogo non è nella città
// dell'installatore). La sessione di Google finisce qui: il prossimo suggerimento ne apre una nuova.
async function scelto(id, { citta, sessione, fetchFn = fetch } = {}) {
  if (!attivo() || !ID_LUOGO.test(String(id || '')) || !citta) return null;
  const token = gettone(sessione);
  const url = URL_LUOGO + encodeURIComponent(id) + '?languageCode=it' + (token ? '&sessionToken=' + encodeURIComponent(token) : '');
  const dati = await chiamaGoogle(url, { headers: { 'X-Goog-Api-Key': chiave(), 'X-Goog-FieldMask': 'addressComponents' } }, fetchFn);
  if (sessione) delete sessione.gettoneIndirizzo;
  const parti = (dati && Array.isArray(dati.addressComponents)) ? dati.addressComponents : [];
  const di = (tipo) => {
    const p = parti.find((c) => Array.isArray(c.types) && c.types.includes(tipo));
    return p ? String(p.longText || p.shortText || '') : '';
  };
  const campi = {
    indirizzo: di('route'),
    civico: di('street_number'),
    cap: di('postal_code'),
    citta: di('locality') || di('administrative_area_level_3'),
  };
  if (!campi.indirizzo || pulito(campi.citta) !== pulito(citta)) return null;
  if (!/^\d{5}$/.test(campi.cap)) campi.cap = '';
  return campi;
}

module.exports = { attivo, suggerimenti, scelto, cittaCliente, pulito };
