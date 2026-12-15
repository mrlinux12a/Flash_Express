// La ricerca delle vie mentre si scrive un indirizzo (12/12/2026, richiesta esplicita: «mettila sempre in cui ci sia da inserire un indirizzo»): sede legale
// della registrazione e indirizzo di consegna (carrello e pagamento). Chiede a Photon (photon.komoot.io, gratuito, dati OpenStreetMap, fatto apposta per
// la ricerca mentre si scrive), solo in Italia e vicino al punto dato (la posizione del telefono o, senza, Genova). Il browser parla solo con la nostra
// rotta (/api/vie). Con Photon lento o giù (oltre 3 s) risponde un elenco vuoto: il campo resta da scrivere a mano. Le risposte si tengono 10 minuti.
const comuni = require('../account/comuni');
const capGenova = require('./cap_genova');

const URL_PHOTON = 'https://photon.komoot.io/api/';
const ATTESA_MS = 3000;
const MASSIMO = 6;
const GENOVA = { lat: 44.4056, lng: 8.9463 };
const BBOX_ITALIA = '6.6,35.4,18.6,47.1';
const VITA_CACHE_MS = 10 * 60 * 1000;
const cache = new Map();

// La sigla della provincia dal suo nome («Genova» → «GE»), presa dall'elenco dei comuni (db/dati/comuni.json).
let sigle = null;
function siglaProvincia(nome) {
  if (!sigle) {
    sigle = new Map();
    for (const c of comuni.carica()) if (c.nomeProvincia && c.sigla) sigle.set(comuni.chiave(c.nomeProvincia), c.sigla);
  }
  return sigle.get(comuni.chiave(nome)) || '';
}

// Una voce di Photon nella nostra forma: via, civico, CAP, città, provincia, coordinate. Solo vie e numeri civici italiani.
function voce(f) {
  const p = (f && f.properties) || {};
  if (p.countrycode !== 'IT') return null;
  const via = p.type === 'house' ? p.street : p.type === 'street' ? p.name : p.street || '';
  if (!via) return null;
  const coord = (f.geometry && f.geometry.coordinates) || [];
  const civico = p.type === 'house' ? String(p.housenumber || '') : '';
  const citta = p.city || p.town || p.village || p.locality || '';
  const capOsm = /^\d{5}$/.test(String(p.postcode || '')) ? String(p.postcode) : '';
  // A Genova il CAP viene dalla tabella delle vie (cap_genova.js), più giusta di OpenStreetMap; fuori tabella resta quello di OpenStreetMap.
  const cap = (citta.toLowerCase() === 'genova' && capGenova.capPerVia(via, civico)) || capOsm;
  return {
    via,
    civico,
    cap,
    citta,
    provincia: siglaProvincia(p.county || p.state || ''),
    zona: p.district || p.locality || '',
    lat: Number(coord[1]) || null,
    lng: Number(coord[0]) || null,
  };
}

// Il civico scritto in fondo («salita preli 5», «via roma 10r», «corso torino 3/a») separato dalla via: { via, civico }.
function separaCivico(testo) {
  const m = String(testo || '').match(/^(.*?\D)[\s,]+(\d+\s*(?:[a-z]|r|rosso)?(?:\s*\/\s*[a-z0-9]+)?)\s*$/i);
  return m ? { via: m[1].trim(), civico: m[2].replace(/\s+/g, '') } : { via: String(testo || '').trim(), civico: '' };
}

// Distanza approssimata in km fra due punti (basta per ordinare).
function km(a, b) {
  const dx = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  const dy = (a.lat - b.lat) * 111;
  return Math.sqrt(dx * dx + dy * dy);
}

// Le vie che somigliano a `testo` (almeno 3 lettere). Ordine (12/12/2026, richiesta esplicita: «deve darmi Genova come prioritario»): prima le vie di
// Genova, poi le altre dalla più vicina al punto. Il civico scritto in fondo si tiene da parte e si rimette in ogni voce (non si cercano altre vie con
// quel numero); restano solo le vie che contengono le parole scritte. Le vie di Genova della tabella dei CAP che OpenStreetMap non trova si aggiungono.
// Mai un'eccezione: in caso di problemi [] (o le sole vie della tabella).
async function cerca(testo, { lat, lng, fetchFn = fetch } = {}) {
  const intero = String(testo || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const { via: q, civico: civicoScritto } = separaCivico(intero);
  if (q.length < 3) return [];
  const centro = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : GENOVA;
  // La chiave della cache arrotonda il punto (~1 km): due persone vicine che scrivono la stessa via usano la stessa risposta.
  const chiaveCache = q.toLowerCase() + '|' + civicoScritto.toLowerCase() + '|' + centro.lat.toFixed(2) + '|' + centro.lng.toFixed(2);
  const inCache = cache.get(chiaveCache);
  if (inCache && Date.now() - inCache.quando < VITA_CACHE_MS) return inCache.voci;
  const daTabella = () =>
    capGenova.cercaVie(q, civicoScritto).map((t) => ({ via: t.via, civico: civicoScritto, cap: t.cap, citta: 'Genova', provincia: 'GE', zona: '', lat: null, lng: null }));

  // Solo le vie (non i numeri civici): il civico lo mette chi scrive. Con 20 risultati c'è più spazio per quelli di Genova dopo il filtro.
  const url = `${URL_PHOTON}?q=${encodeURIComponent(q)}&limit=20&lat=${centro.lat}&lon=${centro.lng}&bbox=${BBOX_ITALIA}&layer=street`;
  let dati;
  try {
    const r = await fetchFn(url, { headers: { 'User-Agent': 'FlashDelivery/1.0 (suggerimenti indirizzo)' }, signal: AbortSignal.timeout(ATTESA_MS) });
    if (!r.ok) {
      console.warn('[vie] Photon ha risposto ' + r.status);
      return daTabella().slice(0, MASSIMO);
    }
    dati = await r.json();
  } catch (err) {
    console.warn('[vie] Photon non raggiungibile: ' + (err && err.name === 'TimeoutError' ? 'tempo scaduto' : err && err.message));
    return daTabella().slice(0, MASSIMO);
  }
  // Le parole scritte devono esserci tutte nella via (anche solo l'inizio): niente vie che c'entrano solo per un pezzo.
  const parole = capGenova.chiave(q).split(' ').filter(Boolean);
  const contiene = (via) => {
    const pezzi = capGenova.chiave(via).split(' ');
    return parole.every((p) => pezzi.some((x) => x.startsWith(p)));
  };
  const viste = new Set();
  let tutte = [];
  for (const f of (dati && dati.features) || []) {
    const v = voce(f);
    if (!v) continue;
    v.civico = civicoScritto;
    if (civicoScritto && v.citta.toLowerCase() === 'genova') v.cap = capGenova.capPerVia(v.via, civicoScritto) || v.cap;
    const k = [v.via, v.cap, v.citta].join('|').toLowerCase();
    if (viste.has(k)) continue;
    viste.add(k);
    tutte.push(v);
  }
  const filtrate = tutte.filter((v) => contiene(v.via));
  if (filtrate.length) tutte = filtrate;
  // Le vie di Genova della tabella che mancano (stessa via = stesse parole).
  const giaGenova = new Set(tutte.filter((v) => v.citta.toLowerCase() === 'genova').map((v) => capGenova.chiave(v.via)));
  for (const t of daTabella()) if (!giaGenova.has(capGenova.chiave(t.via))) tutte.push(t);
  // Genova prima; poi dalla più vicina (le voci senza coordinate, della tabella, restano in fondo al gruppo di Genova).
  const distanza = (v) => (v.lat && v.lng ? km(centro, v) : 9999);
  tutte.sort((a, b) => Number(b.citta.toLowerCase() === 'genova') - Number(a.citta.toLowerCase() === 'genova') || distanza(a) - distanza(b));
  const voci = tutte.slice(0, MASSIMO);
  if (cache.size > 500) cache.clear();
  cache.set(chiaveCache, { quando: Date.now(), voci });
  return voci;
}

module.exports = { cerca, voce, siglaProvincia, separaCivico };
