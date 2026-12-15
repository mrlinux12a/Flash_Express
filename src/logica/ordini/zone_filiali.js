// A quale filiale va una richiesta, dal CAP dell'indirizzo di consegna (elenchi in src/config/zone_filiali.js). Senza database: la usa richieste.creaRichiesta.
const { ZONE_FILIALI } = require('../../config/zone_filiali');

// Il CAP dalla riga dell'indirizzo come la compone il carrello ("Via Puggia 22 int. 3, 16131 Genova (GE)"): le 5 cifre subito dopo una virgola. Senza: ''.
function capDaDestinazione(destinazione) {
  const trovati = String(destinazione || '').match(/,\s*(\d{5})\b/g);
  return trovati ? trovati[trovati.length - 1].replace(/\D/g, '') : '';
}

// Il nome della filiale (una chiave di ZONE_FILIALI) che serve quel CAP, o null se il CAP non è in nessuna zona.
function filialePerCap(cap, zone = ZONE_FILIALI) {
  const c = String(cap || '').trim();
  for (const [filiale, capi] of Object.entries(zone)) if (capi.includes(c)) return filiale;
  return null;
}

// Vero se la riga di `distributors` è quella filiale (il nome della zona è contenuto nella sua `filiale`, maiuscole e minuscole non contano).
function eFiliale(distributore, filiale) {
  return String((distributore && distributore.filiale) || '').toLowerCase().includes(String(filiale).toLowerCase());
}

// Toglie dai banchi candidati le altre filiali della stessa ditta quando il CAP della consegna ha una filiale: la richiesta arriva solo a lei. Se quella
// filiale non è fra i candidati (chiusa o disattivata) la sua ditta non riceve niente: le altre filiali non la sostituiscono. Le altre ditte restano.
// Ritorna { candidati, filiale, cap } (filiale null = nessuna zona: candidati invariati).
function filtraPerZona(candidati, destinazione, { zone = ZONE_FILIALI, tutti = candidati } = {}) {
  const cap = capDaDestinazione(destinazione);
  const filiale = filialePerCap(cap, zone);
  if (!filiale) return { candidati, filiale: null, cap };
  // La ditta di quella filiale si cerca fra tutti i banchi attivi: anche se la filiale è chiusa, le sue sorelle non devono ricevere.
  const scelta = (tutti || []).find((d) => eFiliale(d, filiale)) || candidati.find((d) => eFiliale(d, filiale));
  if (!scelta) return { candidati, filiale: null, cap };
  const stessaDitta = (d) => (scelta.ditta_id ? d.ditta_id === scelta.ditta_id : d.nome === scelta.nome);
  return { candidati: candidati.filter((d) => !stessaDitta(d) || eFiliale(d, filiale)), filiale, cap };
}

module.exports = { capDaDestinazione, filialePerCap, filtraPerZona };
