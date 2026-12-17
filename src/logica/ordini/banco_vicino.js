// Il banco più vicino al cantiere (decisione del 15/12/2026, docs/ditte-e-filiali.md «Banco più vicino al cantiere»): fra le filiali aperte di una stessa
// ditta la richiesta parte solo verso quella più vicina al cantiere, cioè alla posizione che l'installatore ha mandato con l'invio (users.geo_*, salvata
// da POST /richieste prima di creare la richiesta, vedi docs/posizione-e-consegna.md). Prima partiva verso tutte e vinceva la prima che confermava.
// La distanza è in linea d'aria: per scegliere fra due banchi basta, e non costa una chiamata alla mappa per ogni invio.
const db = require('../../../db');
const geo = require('./geo');
const sede = require('../account/sede_installatori');

// Due filiali la cui distanza dal cantiere differisce meno di così sono "alla pari" e ricevono tutte e due la richiesta, come prima. Copre anche le
// filiali con la stessa posizione: col ritiro provvisorio all'Enoteca Squillari (23/10/2026) Fegino e Staglieno hanno la stessa, e finché non tornano
// le posizioni vere non si sceglie niente.
const PARI_KM = 0.3;

// La posizione del cantiere dalla riga dell'installatore (users): solo se c'è il consenso (geo_consenso = 1) e le coordinate ci sono. Senza, null.
// Null anche quando le coordinate sono quelle della sede provvisoria di Via Puggia (sede_installatori.js): chi non ha mai mandato una posizione ha
// quella, salvata col consenso a 1 come se l'avesse mandata lui. Va bene per stimare un tragitto, ma sceglierebbe sempre il banco più vicino a Via Puggia.
function posizioneCantiere(cliente) {
  if (!cliente || Number(cliente.geo_consenso) !== 1) return null;
  if (cliente.geo_lat === null || cliente.geo_lat === undefined || cliente.geo_lng === null || cliente.geo_lng === undefined) return null;
  const lat = Number(cliente.geo_lat);
  const lng = Number(cliente.geo_lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat - sede.lat) < 1e-6 && Math.abs(lng - sede.lng) < 1e-6) return null;
  return { lat, lng };
}

// Fra le filiali candidate tiene, per ogni ditta, solo la più vicina al cantiere (o quelle alla pari, entro PARI_KM). `posizioni`: Map id → { lat, lng }.
// Restano tutte, come prima, quando non si può scegliere: cantiere senza posizione, o una filiale della ditta senza posizione. Un banco senza ditta
// (ditta_id vuoto) è una ditta a sé. L'ordine dei candidati non cambia. Ritorna { candidati, scelte }: `scelte` elenca le ditte dove qualche filiale
// è rimasta fuori, con le distanze, per la riga di log. Senza database (prove in test/ordini/banco_vicino.test.js).
function scegliPiuVicini(candidati, posizioni, cantiere) {
  const gruppi = new Map();
  for (const d of candidati) {
    const chiave = d.ditta_id ? 'ditta ' + d.ditta_id : 'banco ' + d.id;
    if (!gruppi.has(chiave)) gruppi.set(chiave, []);
    gruppi.get(chiave).push(d);
  }
  const tenuti = new Set();
  const scelte = [];
  for (const gruppo of gruppi.values()) {
    const km = cantiere ? gruppo.map((d) => geo.distanzaKm(cantiere, posizioni.get(d.id))) : [];
    if (gruppo.length < 2 || !cantiere || km.some((k) => k === null)) {
      gruppo.forEach((d) => tenuti.add(d.id));
      continue;
    }
    const minimo = Math.min(...km);
    const distanze = gruppo.map((d, i) => ({ banco: d, km: km[i], scelto: km[i] <= minimo + PARI_KM }));
    distanze.filter((x) => x.scelto).forEach((x) => tenuti.add(x.banco.id));
    if (distanze.some((x) => !x.scelto)) scelte.push(distanze);
  }
  return { candidati: candidati.filter((d) => tenuti.has(d.id)), scelte };
}

// Dove sta ogni filiale: il suo punto vendita attivo (store_locations, l'indirizzo vero, come in tappe.datiRitiro), altrimenti la riga del banco.
// Map id → { lat, lng } (senza le filiali che non hanno posizione).
async function posizioniFiliali(ids) {
  if (!ids.length) return new Map();
  const righe = await db
    .prepare(
      `SELECT d.id, COALESCE(s.geo_lat, d.geo_lat) AS lat, COALESCE(s.geo_lng, d.geo_lng) AS lng
         FROM distributors d
         LEFT JOIN LATERAL (
           SELECT geo_lat, geo_lng FROM store_locations
            WHERE distributor_id = d.id AND attivo = 1 AND geo_lat IS NOT NULL AND geo_lng IS NOT NULL
            ORDER BY id LIMIT 1
         ) s ON TRUE
        WHERE d.id = ANY(?::int[])`
    )
    .all(ids);
  const mappa = new Map();
  for (const r of righe) {
    if (r.lat === null || r.lng === null) continue;
    const punto = { lat: Number(r.lat), lng: Number(r.lng) };
    if (Number.isFinite(punto.lat) && Number.isFinite(punto.lng)) mappa.set(Number(r.id), punto);
  }
  return mappa;
}

// Le filiali che devono ricevere la richiesta di `cliente` (la sua riga di users): fra le candidate (già aperte adesso, vedi
// richieste.distributoriCandidati) la più vicina al cantiere per ogni ditta. Se la più vicina è chiusa non è fra le candidate, quindi la richiesta va
// all'altra. Scrive una riga di log per ogni scelta. Non lancia mai: se la lettura delle posizioni fallisce, partono tutte le candidate, come prima.
async function piuViciniAlCantiere(candidati, cliente) {
  const cantiere = posizioneCantiere(cliente);
  if (!cantiere || candidati.length < 2) return candidati;
  try {
    const posizioni = await posizioniFiliali(candidati.map((d) => d.id));
    const { candidati: scelti, scelte } = scegliPiuVicini(candidati, posizioni, cantiere);
    for (const distanze of scelte) {
      const nome = (x) => `${x.banco.filiale || x.banco.nome} (${x.km} km)`;
      console.log(
        `[richieste] banco più vicino al cantiere per il cliente ${cliente.id}: ${distanze.filter((x) => x.scelto).map(nome).join(', ')}; ` +
          `non riceve: ${distanze.filter((x) => !x.scelto).map(nome).join(', ')}`
      );
    }
    return scelti;
  } catch (e) {
    console.error('[richieste] banco più vicino: posizioni non lette, la richiesta va a tutte le filiali aperte', e.message);
    return candidati;
  }
}

module.exports = { PARI_KM, posizioneCantiere, scegliPiuVicini, posizioniFiliali, piuViciniAlCantiere };
