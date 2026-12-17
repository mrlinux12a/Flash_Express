// La ricerca del catalogo originale (progetto "db_serio_finale", web/server.py): misure in tutte le grafie, sinonimi,
// refusi, ordine per pertinenza. Si usa così com'è, chiamando il suo servizio.
// Attivo solo con MOTORE_RICERCA_URL (es. http://127.0.0.1:8001). Se non risponde, ogni funzione dà null e il catalogo
// usa la ricerca di sempre.

const PER_AVVISO_MS = 60000;
let ultimoAvviso = 0;

const attivo = () => !!process.env.MOTORE_RICERCA_URL;

// Chiede al motore un indirizzo (`percorso` con i `parametri`) e dà il suo JSON; null se è spento, lento (oltre `attesaMs`) o risponde male.
async function chiedi(percorso, parametri, { attesaMs = 4000 } = {}) {
  if (!attivo()) return null;
  try {
    const url = new URL(percorso, process.env.MOTORE_RICERCA_URL);
    url.search = new URLSearchParams(parametri).toString();
    const risposta = await fetch(url, { signal: AbortSignal.timeout(attesaMs) });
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

module.exports = { attivo, cerca, chiedi };
