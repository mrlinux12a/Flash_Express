// La ricerca del catalogo originale (progetto "db_serio_finale", web/server.py): misure in tutte le grafie, sinonimi,
// refusi, ordine per pertinenza. Si usa così com'è, chiamando il suo servizio.
// Attivo solo con MOTORE_RICERCA_URL (es. http://127.0.0.1:8001). Se non risponde, ogni funzione dà null e il catalogo
// usa la ricerca di sempre.

const PER_AVVISO_MS = 60000;
let ultimoAvviso = 0;

const attivo = () => !!process.env.MOTORE_RICERCA_URL;

// L'indirizzo del motore e, se MOTORE_RICERCA_URL ha nome e password (http://utente:password@127.0.0.1:8001, come sulla VPS,
// dove il motore chiede WEB_UTENTE/WEB_PASSWORD), l'intestazione per entrare. fetch non accetta la password dentro l'indirizzo:
// la si toglie e la si manda come autenticazione Basic.
function indirizzoMotore(percorso) {
  const url = new URL(percorso, process.env.MOTORE_RICERCA_URL);
  const intestazioni = {};
  if (url.username || url.password) {
    const credenziali = decodeURIComponent(url.username) + ':' + decodeURIComponent(url.password);
    intestazioni.Authorization = 'Basic ' + Buffer.from(credenziali, 'utf8').toString('base64');
    url.username = '';
    url.password = '';
  }
  return { url, intestazioni };
}

// Le risposte del motore in memoria (velocità, 17/12/2026): il motore dà sempre la stessa risposta alla stessa domanda finché il catalogo non
// cambia, e ogni risposta dell'idraulico al banconista ripeteva chiamate già fatte (la ricerca di sempre, il controllo del codice), più le risposte
// preparate in anticipo dal telefono (assets/js/26_banconista.js). Si tiene la PROMESSA: due richieste uguali che arrivano insieme (quella in anticipo
// e il tocco vero) aspettano la stessa risposta. Una risposta mancata (null) non resta. Le risposte sono condivise: chi le usa non le modifica.
// /api/famiglie ha già la sua memoria in banconista.js.
const MEMORIA_MS = 10 * 60 * 1000;
const MEMORIA_MAX = 400;
const memoria = new Map(); // indirizzo completo -> { valore: Promise, scade }

// Chiede al motore un indirizzo (`percorso` con i `parametri`) e dà il suo JSON; null se è spento, lento (oltre `attesaMs`) o risponde male.
// Le risposte buone restano in memoria MEMORIA_MS (vedi sopra).
function chiedi(percorso, parametri, { attesaMs = 4000 } = {}) {
  if (!attivo()) return Promise.resolve(null);
  const chiave = process.env.MOTORE_RICERCA_URL + ' ' + percorso + '?' + new URLSearchParams(parametri).toString();
  const adesso = Date.now();
  const voce = memoria.get(chiave);
  if (voce && voce.scade > adesso) {
    // in testa: la voce usata adesso è l'ultima a uscire quando la memoria è piena
    memoria.delete(chiave);
    memoria.set(chiave, voce);
    return voce.valore;
  }
  const valore = chiediAlMotore(percorso, parametri, attesaMs);
  memoria.set(chiave, { valore, scade: adesso + MEMORIA_MS });
  valore.then((d) => {
    if (d == null && memoria.get(chiave) && memoria.get(chiave).valore === valore) memoria.delete(chiave);
  });
  while (memoria.size > MEMORIA_MAX) memoria.delete(memoria.keys().next().value);
  return valore;
}

// La chiamata vera al motore (senza memoria).
async function chiediAlMotore(percorso, parametri, attesaMs) {
  try {
    const { url, intestazioni } = indirizzoMotore(percorso);
    url.search = new URLSearchParams(parametri).toString();
    const risposta = await fetch(url, { headers: intestazioni, signal: AbortSignal.timeout(attesaMs) });
    if (!risposta.ok) throw new Error('risposta ' + risposta.status);
    return await risposta.json();
  } catch (e) {
    if (Date.now() - ultimoAvviso > PER_AVVISO_MS) {
      ultimoAvviso = Date.now();
      console.warn('[motore] ricerca del catalogo non raggiungibile, uso quella interna:', e.message);
    }
    return null;
  }
}

// Solo per le prove: svuota la memoria delle risposte.
function _svuotaMemoria() {
  memoria.clear();
}

// I codici degli articoli trovati, nell'ordine del motore.
async function cerca(q, { pagine = 2 } = {}) {
  const base = [['q', q], ['ordine', 'rilevanza'], ['unisci', '1']];
  const leggi = (p) => chiedi('/api/articoli', [...base, ['pagina', p]]);
  const prima = await leggi(1);
  if (!prima) return null;
  const altre = [];
  for (let p = 2; p <= Math.min(pagine, prima.pagine); p++) altre.push(leggi(p));
  const risposte = [prima, ...(await Promise.all(altre)).filter(Boolean)];
  return {
    codici: risposte.flatMap((r) => r.righe.map((x) => x.codice)),
    altri: prima.pagine > pagine,
  };
}

module.exports = { attivo, cerca, chiedi, indirizzoMotore, _svuotaMemoria };
