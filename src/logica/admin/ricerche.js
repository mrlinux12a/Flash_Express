// Le ricerche degli idraulici nell'area admin (docs/piano-admin.md, «Ricerche degli idraulici»): cosa ha cercato ogni account nel catalogo, le parole più
// cercate e quelle che non hanno trovato niente. Le scrive src/logica/catalogo/ricerche.js (una riga per ricerca: mentre si scrive, la stessa riga si aggiorna
// fino all'ultima cosa scritta); qui SOLO letture. «Escludi ordini di prova» qui non conta: una ricerca non ha un pagamento.
//
// Il periodo è quello di tutte le zone (src/logica/admin/periodo.js): dalle 00:00 del primo giorno alle 24:00 dell'ultimo, in ora italiana. `creato_il` è un
// TIMESTAMPTZ (un istante vero), quindi il confine si calcola con `AT TIME ZONE 'Europe/Rome'` e basta. Senza la tabella (blocco di schema non applicato) la zona
// risponde `disponibile: false` invece di fallire.
const db = require('../../../db');
const { conCache } = require('../../comune/memo');
const { MEMORIA_MS } = require('./invii');
const { percentuale, raggruppa } = require('./numeri');

// Al massimo quante ricerche si leggono per periodo (le più recenti): un anno intero di ricerche non serve tutto in una pagina.
const MASSIMO_RIGHE = 20000;
// Quante voci nelle classifiche e nell'elenco delle ultime ricerche.
const QUANTE_CLASSIFICA = 30;
const QUANTE_ELENCO = 500;

// Le ricerche del periodo, dalla più recente, con i nomi della categoria e della sottocategoria in cui si cercava. null se la tabella non esiste.
const leggiRighe = conCache(MEMORIA_MS, async (da, a) => {
  try {
    return await db
      .prepare(
        `WITH periodo AS (
           SELECT ((?::date)::timestamp AT TIME ZONE 'Europe/Rome') AS da,
                  (((?::date) + 1)::timestamp AT TIME ZONE 'Europe/Rome') AS a
         )
         SELECT r.id, r.utente_id, r.testo, r.risultati, r.troncato, r.categoria, r.sottocategoria, r.marchio, r.origine,
                m.nome AS categoria_nome, s.nome AS sottocategoria_nome, b.nome AS marchio_nome,
                to_char(r.creato_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS creato_il
           FROM ricerche r
          CROSS JOIN periodo p
           LEFT JOIN macro_categorie m ON m.slug = r.categoria
           LEFT JOIN sottocategorie s ON s.macro_slug = r.categoria AND s.slug = r.sottocategoria
           LEFT JOIN brands b ON b.slug = r.marchio
          WHERE r.creato_il >= p.da AND r.creato_il < p.a
          ORDER BY r.id DESC
          LIMIT ${MASSIMO_RIGHE}`
      )
      .all(da, a);
  } catch (err) {
    // 42P01 = la tabella non esiste (blocco «Ricerche degli idraulici» non ancora applicato).
    if (err && err.code === '42P01') return null;
    throw err;
  }
});

// La chiave con cui si contano le parole uguali: minuscole, spazi ripetuti ridotti.
const chiaveTesto = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();

// Dove si cercava, da mostrare: «Idraulica › Valvole», «Marchio Caleffi», o null (tutto il catalogo).
function ambitoDi(r) {
  if (r.marchio) return 'Marchio ' + (r.marchio_nome || r.marchio);
  if (!r.categoria) return null;
  const categoria = r.categoria_nome || r.categoria;
  return r.sottocategoria ? categoria + ' › ' + (r.sottocategoria_nome || r.sottocategoria) : categoria;
}

// Una ricerca come la vede l'elenco. `account`: { id, nome, username, ditta } dell'utente, se lo si conosce.
function voce(r, account) {
  return {
    id: r.id,
    il: r.creato_il,
    testo: r.testo,
    risultati: Number(r.risultati) || 0,
    troncato: Number(r.troncato) === 1,
    ambito: ambitoDi(r),
    origine: r.origine,
    account: account ? { id: account.id, nome: account.nome, username: account.username, ditta: account.ditta } : { id: r.utente_id, nome: null, username: null, ditta: null },
  };
}

// La classifica delle parole cercate (righe già dalla più recente): per ogni testo quante volte, da quanti account, quante volte senza risultati, l'ultima volta
// e quanti risultati ha dato l'ultima volta. Il testo mostrato è quello dell'ultima ricerca.
function classifica(righe, quante = QUANTE_CLASSIFICA) {
  return [...raggruppa(righe, (r) => chiaveTesto(r.testo)).values()]
    .map((gruppo) => ({
      testo: gruppo[0].testo,
      volte: gruppo.length,
      account: new Set(gruppo.map((r) => r.utente_id)).size,
      senza_risultato: gruppo.filter((r) => Number(r.risultati) === 0).length,
      risultati: Number(gruppo[0].risultati) || 0,
      ultima_il: gruppo[0].creato_il,
    }))
    .sort((a, b) => b.volte - a.volte || b.account - a.account || (a.ultima_il < b.ultima_il ? 1 : a.ultima_il > b.ultima_il ? -1 : 0))
    .slice(0, quante);
}

// Tutti i conti delle ricerche. Pura: niente database. `righe`: le ricerche del periodo dalla più recente (null = tabella assente); `accountPerId`: Map id →
// { id, nome, username, ditta } degli installatori; `quanteElenco`: quante ricerche nell'elenco delle ultime.
function calcola(righe, accountPerId = new Map(), quanteElenco = QUANTE_ELENCO) {
  if (!righe) return { disponibile: false, totale: null, piu_cercate: [], senza_risultato: [], per_account: [], elenco: [] };
  const senza = righe.filter((r) => Number(r.risultati) === 0);
  const perUtente = raggruppa(righe, (r) => r.utente_id);
  return {
    disponibile: true,
    totale: {
      ricerche: righe.length,
      account: perUtente.size,
      senza_risultato: senza.length,
      percentuale_senza_risultato: percentuale(senza.length, righe.length),
      dal_sito: righe.filter((r) => r.origine === 'sito').length,
      dall_app: righe.filter((r) => r.origine === 'app').length,
      troppe: righe.length >= MASSIMO_RIGHE, // true = il periodo ne ha di più e si contano solo le più recenti
    },
    piu_cercate: classifica(righe),
    senza_risultato: classifica(senza),
    per_account: [...perUtente.entries()]
      .map(([id, suoi]) => {
        const a = accountPerId.get(id);
        return {
          id,
          nome: a ? a.nome : null,
          username: a ? a.username : null,
          ditta: a ? a.ditta : null,
          ricerche: suoi.length,
          senza_risultato: suoi.filter((r) => Number(r.risultati) === 0).length,
          ultima_il: suoi[0].creato_il,
        };
      })
      .sort((x, y) => y.ricerche - x.ricerche || (x.ultima_il < y.ultima_il ? 1 : -1)),
    elenco: righe.slice(0, quanteElenco).map((r) => voce(r, accountPerId.get(r.utente_id))),
  };
}

// Le ricerche del periodo (righe dal database, o null senza la tabella).
const leggi = (periodo) => leggiRighe(periodo.da, periodo.a);

module.exports = { MASSIMO_RIGHE, QUANTE_CLASSIFICA, QUANTE_ELENCO, chiaveTesto, ambitoDi, classifica, calcola, leggi };
