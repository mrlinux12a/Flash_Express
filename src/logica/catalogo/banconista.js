// Il banconista nell'app (docs/piano-ricerca-catalogo.md, «Fase 2»): le domande che fa la pagina di db_serio («Per che impianto?», «Come si collega?»…)
// per arrivare al pezzo giusto, con i prodotti, i prezzi e le foto dell'app.
//
// Come la pagina di db_serio, il lavoro è in due passi:
//  1. su quali tipi chiedere: la logica pura delle schede, che sta in db_serio/web/index.html (dal commento «FAMIGLIE» a «fine della logica delle
//     schede», più la riga `const norm = …`). Non si copia: si legge da lì all'avvio e si esegue con `vm`, come fa db_serio/prova_categorie.py.
//     Serve MOTORE_CARTELLA (la cartella di db_serio). Il file si rilegge da solo se cambia;
//  2. la prossima domanda e i pezzi: /api/banco del motore (MOTORE_RICERCA_URL, src/logica/catalogo/motore.js).
// I codici che dà il motore diventano prodotti dell'app (catalogo.prodottiPerCodici): le foto sono sempre quelle dell'app, mai /foto/ del motore.
//
// Il banconista non deve mai rompere la ricerca: motore spento, lento o strano, blocco non trovato = `domande()` dà null e la ricerca resta quella di
// sempre (catalogo.cercaProdotti). Ogni guasto scrive al massimo una riga di log al minuto.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const capito = require('./capito');
const motore = require('./motore');
const catalogo = require('./catalogo');

const INIZIO_BLOCCO = '/* ================= FAMIGLIE';
const FINE_BLOCCO = '// == fine della logica delle schede';
// Le famiglie (tipi) e i sinonimi del motore cambiano solo con un nuovo catalogo: si rileggono ogni 10 minuti.
const FAMIGLIE_MS = 10 * 60 * 1000;
// Tempo massimo per tutta la catena di domande (più chiamate al motore): oltre, la ricerca va avanti senza domande.
const ATTESA_TOTALE_MS = 6000;
// Quanti tipi al massimo si mandano al motore (come la pagina) e quante foto sotto ogni risposta.
const MAX_TIPI = 120;
const MAX_ANTEPRIMA = 8;
// Le risposte nell'indirizzo: «dim:valore;dim:valore» (come db_serio). Più lunghe di così il motore le taglia.
const MAX_RISPOSTE = 600;

const PER_AVVISO_MS = 60000;
const ultimiAvvisi = new Map();

// Scrive una riga di log, ma la stessa al massimo una volta al minuto (un motore spento non deve riempire il log).
function avvisa(chiave, ...testo) {
  if (Date.now() - (ultimiAvvisi.get(chiave) || 0) < PER_AVVISO_MS) return;
  ultimiAvvisi.set(chiave, Date.now());
  console.warn('[banconista]', ...testo);
}

// ---------- 1. la logica delle schede, letta da db_serio/web/index.html ----------

let logica = { file: null, mtime: 0, funzioni: null };

// Le funzioni pure della pagina di db_serio (riscrivi, serveCorrezione, fraseCorretta, schedePerFrase, tipiBanco, testiForse, tokRic), o null
// se la cartella non c'è o il blocco non si trova. Si rilegge solo se il file è cambiato.
function logicaSchede() {
  const cartella = process.env.MOTORE_CARTELLA;
  if (!cartella) return null;
  const file = path.join(cartella, 'web', 'index.html');
  let mtime;
  try {
    mtime = fs.statSync(file).mtimeMs;
  } catch (e) {
    avvisa('file', 'non trovo', file, '- niente domande:', e.message);
    return null;
  }
  if (logica.file === file && logica.mtime === mtime) return logica.funzioni;
  logica = { file, mtime, funzioni: caricaLogica(fs.readFileSync(file, 'utf8'), file) };
  return logica.funzioni;
}

// Estrae il blocco puro dal testo della pagina e lo esegue in un contesto a parte (vm): dà le funzioni che servono, o null con una riga di log.
function caricaLogica(testo, file = 'index.html') {
  const riga = testo.match(/^const norm = .*$/m);
  const i = testo.indexOf(INIZIO_BLOCCO);
  const j = testo.indexOf(FINE_BLOCCO);
  if (!riga || i < 0 || j < i) {
    console.warn('[banconista] blocco delle schede non trovato in', file, '- niente domande');
    return null;
  }
  try {
    const ctx = vm.createContext({});
    vm.runInContext(
      riga[0] + '\n' + testo.slice(i, j) +
        '\n;this.__f = { riscrivi, serveCorrezione, fraseCorretta, schedePerFrase, tipiBanco, testiForse, tokRic };',
      ctx,
      { filename: file, timeout: 2000 }
    );
    return ctx.__f;
  } catch (e) {
    console.warn('[banconista] il blocco delle schede di', file, 'non gira - niente domande:', e.message);
    return null;
  }
}

// ---------- le famiglie del motore, in memoria ----------

let famiglieCache = { dati: null, quando: 0 };

// { famiglie, riscritture } di /api/famiglie, rilette ogni FAMIGLIE_MS; se il motore non risponde si tengono le ultime lette.
async function famiglie() {
  if (famiglieCache.dati && Date.now() - famiglieCache.quando < FAMIGLIE_MS) return famiglieCache.dati;
  const d = await motore.chiedi('/api/famiglie', {});
  if (d && Array.isArray(d.famiglie)) {
    famiglieCache = { dati: { famiglie: d.famiglie, riscritture: d.riscritture || [] }, quando: Date.now() };
  }
  return famiglieCache.dati;
}

// ---------- le risposte date (nell'indirizzo) ----------

// «impianto:Acqua;giunzione:*» -> [['impianto', 'Acqua'], ['giunzione', '*']] (come leggiRisposte della pagina di db_serio).
function leggiRisposte(r) {
  return String(r || '')
    .slice(0, MAX_RISPOSTE)
    .split(';')
    .filter((x) => x.includes(':'))
    .map((x) => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 1)]);
}

// Il contrario di leggiRisposte; un «;» dentro un valore diventa «,» (come scriviRisposte della pagina).
function scriviRisposte(a) {
  return a.map(([d, v]) => d + ':' + String(v).replace(/;/g, ',')).join(';');
}

// ---------- 2. su quali tipi chiedere ----------

// I tipi su cui fare le domande (tipiBanco) e, se non ce n'è nessuno, la riserva della pagina (tipiBancoRiserva di db_serio/web/index.html):
// una parola del nome del tipo che il motore non capisce si toglie («non ho capito …»), oppure il tipo si legge come il più vicino di
// /api/suggerisci. Dà { ids: [famiglie], resto, nota }.
async function tipiConRiserva(L, sch, frase, elenco) {
  const ids = L.tipiBanco(sch).slice(0, MAX_TIPI);
  if (ids.length || !sch.div.tipo) return { ids, resto: sch.div.resto, nota: '' };
  const t = await motore.chiedi('/api/articoli', { q: frase, per: '1' });
  if (t) {
    const capito = t.capito || [];
    const nelTipo = L.tokRic(sch.div.tipo);
    const tolte = capito.filter((c) => c.tolta && c.tipo === 'parola' && nelTipo.includes(L.tokRic(c.testo)[0]));
    if (tolte.length && !(t.non_abbiamo || []).length && capito.some((c) => !c.tolta && c.tipo !== 'misura' && c.tipo !== 'numero')) {
      const per = new Map(elenco.map((f) => [f.id, f]));
      const tipi = (t.famiglie_trovate || []).map((f) => per.get(f.id)).filter(Boolean);
      const resto = L.testiForse(frase, capito)[0];
      if (tipi.length) {
        return { ids: tipi, resto, nota: 'non ho capito «' + tolte.map((c) => c.testo).join('», «') + '»: cerco «' + resto + '»' };
      }
    }
  }
  const s = await motore.chiedi('/api/suggerisci', { q: sch.div.tipo });
  const fam = ((s && s.famiglie) || []).filter((f) => f.n !== 0);
  if (!fam.length) return { ids, resto: sch.div.resto, nota: '' };
  const w = L.tokRic(fam[0].nome)[0];
  const scelti = new Set(fam.filter((f) => L.tokRic(f.nome)[0] === w).map((f) => f.id));
  const tipi = elenco.filter((f) => scelti.has(f.id));
  return {
    ids: tipi,
    resto: sch.div.resto,
    nota: tipi.length ? '«' + sch.div.tipo + '» letto come «' + fam[0].nome.split(/\s+/)[0] + '»' : '',
  };
}

// ---------- i codici del motore -> prodotti dell'app ----------

// Un indice codice -> scheda dell'app (anche per i codici delle varianti), per tutti i codici chiesti, con una sola lettura del database.
async function schedePerCodice(codici) {
  const unici = [...new Set(codici)].filter(Boolean);
  const schede = unici.length ? await catalogo.prodottiPerCodici(unici, { limite: unici.length }) : [];
  const indice = new Map();
  for (const s of schede) {
    indice.set(s.codice, s);
    for (const v of s.varianti || []) if (!indice.has(v.codice)) indice.set(v.codice, s);
  }
  return indice;
}

// I prodotti del motore (ognuno con i suoi `codici`) come schede dell'app, nello stesso ordine, senza doppioni; quelli che l'app non ha si saltano.
function inSchede(prodotti, indice, limite = Infinity) {
  const fuori = [];
  const viste = new Set();
  for (const p of prodotti || []) {
    const s = [p.codice, ...(p.codici || [])].map((c) => indice.get(c)).find(Boolean);
    if (!s || viste.has(s.id)) continue;
    viste.add(s.id);
    fuori.push(s);
    if (fuori.length >= limite) break;
  }
  return fuori;
}

// La scheda con le sole varianti che hanno uno di questi codici; la variante scelta, il prezzo e la disponibilità sono di una di quelle. Se non
// c'è niente da togliere (o non ne resterebbe nessuna) la scheda resta com'è. Non modifica la scheda ricevuta.
function soloVarianti(s, codici) {
  if (!s.varianti) return s;
  const varianti = s.varianti.filter((v) => codici.has(v.codice));
  if (!varianti.length || varianti.length === s.varianti.length) return s;
  const scelta = varianti.find((v) => v.id === s.id) || varianti[0];
  const { id, codice, prezzo_listino, sconto_base_pct, disponibilita, raee } = scelta;
  return { ...s, id, codice, prezzo_listino, sconto_base_pct, disponibilita, raee, varianti };
}

// I pezzi da mostrare: come inSchede, ma di ogni scheda restano solo le varianti che vanno bene con la frase e le risposte date (i `codici` che dà
// il motore). Il gruppo dell'app ha tutte le misure dell'articolo: quelle escluse dalle risposte non si mostrano.
function schedePertinenti(prodotti, indice) {
  const codici = new Set((prodotti || []).flatMap((p) => [p.codice, ...(p.codici || [])]));
  return inSchede(prodotti, indice).map((s) => soloVarianti(s, codici));
}

// ---------- la ricerca con le domande ----------

// Le domande del banconista per una frase `q` e le risposte già date `r` («dim:valore;…»). Dà null se non c'è niente da chiedere (motore spento
// o lento, blocco non trovato, un codice scritto, nessun tipo, nessun pezzo): allora vale la ricerca di sempre. Altrimenti:
//   { banconista: true, r, nota, nota_altre (la nota senza le letture), capito: [gettoni, src/logica/catalogo/capito.js], risposte_date: [{ dim, nome, v, testo }], domanda: { dim, testo, aiuto, risposte, altre } | null,
//     prodotti: [schede dell'app], n (prodotti trovati dal motore), articoli, sicuri, altri_pezzi: [testo] }
// Ogni risposta della domanda: { v, testo, spiega, n (prodotti), articoli, anteprima: [schede ≤ 8] }. `prodottoJson` lo applica la rotta.
async function domande(q, r = '', { attesaMs = ATTESA_TOTALE_MS } = {}) {
  if (!motore.attivo() || !String(q || '').trim()) return null;
  const L = logicaSchede();
  if (!L) return null;
  let timer;
  const scaduto = new Promise((ok) => {
    timer = setTimeout(() => {
      avvisa('lento', 'il motore ci mette più di', attesaMs, 'ms: ricerca senza domande');
      ok(null);
    }, attesaMs);
  });
  try {
    return await Promise.race([catena(L, String(q).trim(), scriviRisposte(leggiRisposte(r))), scaduto]);
  } catch (e) {
    avvisa('errore', 'domande non riuscite, ricerca senza domande:', e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// I passi delle domande, nell'ordine della pagina di db_serio (bancoCerca + avviaBanco).
// Velocità (17/12/2026): il controllo del codice (/api/articoli) non ferma più gli altri passi: parte insieme e si guarda prima di rispondere
// (con un codice la domanda chiesta intanto si butta). Prima ogni risposta aspettava ~150 ms in più.
async function catena(L, q, r) {
  // un codice scritto («0802N404»): l'articolo è già trovato, niente domande
  const articoli = motore.chiedi('/api/articoli', { q, per: '1' });
  const eUnCodice = articoli.then((art) => !art || (art.capito || []).some((c) => c.tipo === 'codice'));
  const d = await famiglie();
  if (!d) return null;

  let frase = L.riscrivi(q, d.riscritture);
  if (L.serveCorrezione(frase, d.famiglie)) {
    const s = await motore.chiedi('/api/suggerisci', { q: frase });
    if (s) frase = L.fraseCorretta(frase, s.capito);
  }
  const sch = L.schedePerFrase(frase, d.famiglie, '', false);
  const tipi = await tipiConRiserva(L, sch, frase, d.famiglie);
  if (!tipi.ids.length) return null;

  const [b, codice] = await Promise.all([
    motore.chiedi('/api/banco', {
      famiglie: tipi.ids.map((f) => f.id).join(','),
      testo: tipi.resto || '',
      r,
      frase: q,
    }),
    eUnCodice,
  ]);
  if (codice || !b || !b.n) return null;

  const dom = b.domanda || null;
  const gruppi = new Map(((dom && dom.gruppi) || []).map((g) => [g.v, g.prodotti || []]));
  const tuttiICodici = [
    ...(b.prodotti || []).flatMap((p) => [p.codice, ...(p.codici || [])]),
    ...[...gruppi.values()].flat().flatMap((p) => [p.codice, ...(p.codici || [])]),
  ];
  const indice = await schedePerCodice(tuttiICodici);

  const risposta = (x) => ({
    v: x.v,
    testo: x.mostra || x.testo,
    spiega: x.spiega || ((x.gamme || []).length ? 'Gamme: ' + x.gamme.join(', ') : ''),
    n: x.np != null ? x.np : x.n,
    articoli: x.n,
    anteprima: inSchede(gruppi.get(x.v), indice, MAX_ANTEPRIMA),
  });
  // le note che non diventano gettoni («non ho capito…», «ho tolto…», i sinonimi): restano una riga di testo sotto i gettoni
  const altre = [
    ...(tipi.nota ? [tipi.nota] : []),
    ...(b.tolte || []).map((x) => 'ho tolto «' + x + '» (nessun pezzo lo scrive)'),
    ...((b.sinonimi || []).length
      ? ['cerco anche con le parole che si usano al posto di «' + q.split(/\s+/)[0] + '» (' +
          b.sinonimi.slice(0, 3).map((x) => x.nome).join(', ') + (b.sinonimi.length > 3 ? '…' : '') + ')']
      : []),
  ];
  const lette = (b.lette || []).map((x) => '«' + x.da + '» letto come «' + x.a + '»');
  return {
    banconista: true,
    r,
    nota: [...altre.slice(0, tipi.nota ? 1 : 0), ...lette, ...altre.slice(tipi.nota ? 1 : 0)].join(' · '),
    nota_altre: altre.join(' · '),
    capito: capito.gettoni(q, b.lette, b.detti),
    risposte_date: (b.risposte || []).map((x) => ({ dim: x.dim, nome: x.nome, v: x.v, testo: x.v === '*' ? 'Non so' : x.testo })),
    domanda: dom
      ? {
          dim: dom.dim,
          testo: dom.testo,
          aiuto: dom.aiuto || '',
          risposte: dom.risposte.filter((x) => !x.altra).map(risposta),
          altre: dom.risposte.filter((x) => x.altra).map(risposta),
        }
      : null,
    prodotti: schedePertinenti(b.prodotti, indice),
    n: b.np,
    articoli: b.n,
    sicuri: b.np_sicuri != null ? b.np_sicuri : b.np,
    altri_pezzi: (b.altri_pezzi || []).map((x) => x.testo).filter(Boolean),
  };
}

// La ricerca intera per il sito (GET /api/ricerca): i risultati di sempre (catalogo.cercaProdotti) e, insieme, le domande. I due lavori partono
// insieme; se le domande non ci sono, la risposta è la ricerca di sempre. Dà l'esito con le schede dell'app, che `jsonRicerca` mette in JSON.
async function ricerca(q, r = '', opzioni = {}) {
  const [tutti, dom] = await Promise.all([tuttiPerFrase(q), domande(q, r, opzioni)]);
  return { q, tutti, dom };
}

// I risultati di sempre di una frase restano in memoria TUTTI_MS (velocità, 17/12/2026): non dipendono dalle risposte, e ogni risposta al banconista li
// rifaceva da capo. Come per le altre letture in memoria (src/comune/memo.js) si tiene la promessa e non si modificano.
const TUTTI_MS = 60 * 1000;
const tuttiInMemoria = new Map(); // frase -> { valore: Promise, scade }

function tuttiPerFrase(q) {
  const adesso = Date.now();
  const voce = tuttiInMemoria.get(q);
  if (voce && voce.scade > adesso) return voce.valore;
  const valore = catalogo.cercaProdotti(q);
  tuttiInMemoria.set(q, { valore, scade: adesso + TUTTI_MS });
  valore.catch(() => tuttiInMemoria.delete(q));
  if (tuttiInMemoria.size > 200) {
    for (const [k, v] of tuttiInMemoria) if (v.scade <= adesso) tuttiInMemoria.delete(k);
    while (tuttiInMemoria.size > 200) tuttiInMemoria.delete(tuttiInMemoria.keys().next().value);
  }
  return valore;
}

// L'esito di `ricerca` nel JSON unico della ricerca (docs/piano-ricerca-catalogo.md, «Fase 2»); `comeJson` trasforma una scheda (prodottoJson).
// `prodotti`: i pezzi del banconista se ci sono le domande, altrimenti i risultati di sempre; `tutti`: i risultati di sempre, solo con le domande
// (per «Vedi tutti i risultati»), altrimenti null perché sono già in `prodotti`.
// `senzaTutti` (velocità, 17/12/2026): il telefono ha già «tutti» di questa frase (non cambiano con le risposte), quindi non si rimandano: metà del
// peso della risposta. Allora `tutti` è null e `tutti_omessi` è vero.
function jsonRicerca({ q, tutti, dom }, comeJson, { senzaTutti = false } = {}) {
  const tuttiJson = dom && senzaTutti ? null : tutti.map(comeJson);
  if (!dom) {
    return {
      q, banconista: false, r: '', nota: '', nota_altre: '', capito: [], risposte_date: [], domanda: null,
      prodotti: tuttiJson, n: tutti.length, altri: !!tutti.troncato, altri_pezzi: [], tutti: null, troncato: !!tutti.troncato,
    };
  }
  const risposta = (x) => ({ ...x, anteprima: x.anteprima.map(comeJson) });
  return {
    q,
    banconista: true,
    r: dom.r,
    nota: dom.nota,
    nota_altre: dom.nota_altre,
    capito: dom.capito,
    risposte_date: dom.risposte_date,
    domanda: dom.domanda ? { ...dom.domanda, risposte: dom.domanda.risposte.map(risposta), altre: dom.domanda.altre.map(risposta) } : null,
    prodotti: dom.prodotti.map(comeJson),
    n: dom.n,
    altri: dom.n > dom.prodotti.length,
    altri_pezzi: dom.altri_pezzi,
    tutti: tuttiJson,
    tutti_omessi: tuttiJson === null,
    troncato: !!tutti.troncato,
  };
}

// Solo per le prove: svuota la logica, le famiglie, i risultati e le risposte del motore in memoria.
function _azzera() {
  logica = { file: null, mtime: 0, funzioni: null };
  famiglieCache = { dati: null, quando: 0 };
  ultimiAvvisi.clear();
  tuttiInMemoria.clear();
  motore._svuotaMemoria();
}

module.exports = { domande, ricerca, jsonRicerca, leggiRisposte, scriviRisposte, _prova: { caricaLogica, _azzera } };
