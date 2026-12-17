// Il registro delle ricerche degli installatori (docs/piano-admin.md, «Ricerche degli idraulici»): ogni ricerca nel catalogo (sito e app) si salva nella tabella
// `ricerche`, perché i titolari vedano nell'area admin cosa ha cercato ognuno e cosa non si trova (src/logica/admin/ricerche.js le legge).
//
// Mentre si scrive il sito chiede i risultati a ogni pausa ("valv", "valvol", "valvola"): una ricerca che ALLUNGA o ACCORCIA l'ultima dello stesso utente (stessa
// origine e stesso ambito, entro FINESTRA_UNIONE_SEC) aggiorna quella riga invece di aggiungerne una, così resta una riga per ricerca con l'ultima cosa scritta.
// Il salvataggio non deve mai rallentare né rompere la ricerca: le rotte lo chiamano SENZA aspettarlo e un errore finisce solo nel log.
const db = require('../../../db');

// Più corta di così la ricerca non parte (come /api/cerca), più lunga si taglia.
const LUNGHEZZA_MINIMA = 2;
const LUNGHEZZA_MASSIMA = 100;
// Entro quanti secondi dall'ultima ricerca una che la allunga o la accorcia la sostituisce.
const FINESTRA_UNIONE_SEC = 60;
const ORIGINI = ['sito', 'app'];

let avvisatoTabellaMancante = false;

// Il testo da salvare: spazi ripetuti ridotti a uno, al massimo LUNGHEZZA_MASSIMA caratteri; '' se è troppo corto.
function testoPulito(q) {
  const t = String(q || '').replace(/\s+/g, ' ').trim().slice(0, LUNGHEZZA_MASSIMA).trim();
  return t.length >= LUNGHEZZA_MINIMA ? t : '';
}

// Uno slug dell'ambito (categoria, sottocategoria, marchio) come arriva dall'indirizzo: testo corto o null.
function slugAmbito(valore) {
  const s = String(valore || '').trim().slice(0, 80);
  return s || null;
}

// Una sola istruzione: aggiorna l'ultima ricerca dell'utente se quella nuova la allunga o la accorcia (stessa origine, stesso ambito, entro la finestra),
// altrimenti ne aggiunge una. `left(a, length(b)) = b` vuol dire «a comincia con b», senza maiuscole.
const SQL_REGISTRA = `
  WITH ultima AS (
    SELECT id, lower(testo) AS testo FROM ricerche WHERE utente_id = ? ORDER BY id DESC LIMIT 1
  ), aggiornata AS (
    UPDATE ricerche r
       SET testo = ?, risultati = ?, troncato = ?, aggiornato_il = NOW()
      FROM ultima u
     WHERE r.id = u.id
       AND r.origine = ?
       AND r.categoria IS NOT DISTINCT FROM ?::text
       AND r.sottocategoria IS NOT DISTINCT FROM ?::text
       AND r.marchio IS NOT DISTINCT FROM ?::text
       AND r.aggiornato_il > NOW() - make_interval(secs => ?)
       AND (left(lower(?::text), length(u.testo)) = u.testo OR left(u.testo, length(?::text)) = lower(?::text))
    RETURNING r.id
  )
  INSERT INTO ricerche (utente_id, testo, risultati, troncato, categoria, sottocategoria, marchio, origine)
  SELECT ?::int, ?::text, ?::int, ?::int, ?::text, ?::text, ?::text, ?::text
   WHERE NOT EXISTS (SELECT 1 FROM aggiornata)`;

// Salva una ricerca. { utenteId, q, risultati (l'elenco restituito, o un numero), ambito: { categoria, sottocategoria, marchio }, origine: 'sito' | 'app' }.
// Non lancia mai: ritorna true se ha scritto, false se non c'era niente da salvare o qualcosa è andato storto (scritto nel log).
async function registra({ utenteId, q, risultati, ambito = {}, origine = 'sito' }) {
  const testo = testoPulito(q);
  const id = Number(utenteId);
  if (!testo || !Number.isInteger(id) || id <= 0 || !ORIGINI.includes(origine)) return false;
  const quanti = Array.isArray(risultati) ? risultati.length : Math.max(0, Math.trunc(Number(risultati) || 0));
  const troncato = Array.isArray(risultati) && risultati.troncato ? 1 : 0;
  const categoria = slugAmbito(ambito.categoria);
  const sottocategoria = slugAmbito(ambito.sottocategoria);
  const marchio = slugAmbito(ambito.marchio);
  try {
    await db
      .prepare(SQL_REGISTRA)
      .run(
        id,
        testo, quanti, troncato,
        origine, categoria, sottocategoria, marchio, FINESTRA_UNIONE_SEC,
        testo, testo, testo,
        id, testo, quanti, troncato, categoria, sottocategoria, marchio, origine
      );
    return true;
  } catch (err) {
    // 42P01 = la tabella non esiste (schema non aggiornato): una riga nel log, la ricerca resta com'era.
    if (err && err.code === '42P01') {
      if (!avvisatoTabellaMancante) {
        avvisatoTabellaMancante = true;
        console.warn('[ricerche] la tabella ricerche non esiste: applica il blocco "Ricerche degli idraulici" di db/schema.sql (node scripts/db/applica_blocco_schema.js "-- Ricerche degli idraulici" --applica). Intanto le ricerche non si salvano.');
      }
    } else {
      console.error('[ricerche] ricerca non salvata:', err && err.message);
    }
    return false;
  }
}

// Cancella tutte le ricerche di un utente (eliminazione dell'account). Non lancia: senza la tabella non c'è niente da cancellare.
async function cancellaDiUtente(utenteId) {
  try {
    await db.prepare('DELETE FROM ricerche WHERE utente_id = ?').run(utenteId);
  } catch (err) {
    if (!err || err.code !== '42P01') console.error('[ricerche] ricerche non cancellate:', err && err.message);
  }
}

module.exports = { LUNGHEZZA_MINIMA, LUNGHEZZA_MASSIMA, FINESTRA_UNIONE_SEC, testoPulito, registra, cancellaDiUtente };
