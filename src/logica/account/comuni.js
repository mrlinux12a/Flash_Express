// La ricerca dei comuni italiani per il campo «Città» della registrazione (11/12/2026, richiesta esplicita: «ricerca intelligente per le città italiane e
// comuni»). L'elenco sta in db/dati/comuni.json (dati ISTAT, nel formato di comuni-json: [{ nome, sigla, cap: [...] , provincia: { nome } }, ...]) e si
// legge una volta sola, alla prima ricerca. Se il file manca la ricerca risponde un elenco vuoto e il campo resta un campo di testo normale.
// Non c'entra con la ricerca del catalogo (src/logica/catalogo/), che resta com'è.
const fs = require('fs');
const path = require('path');

const FILE_COMUNI = path.join(__dirname, '..', '..', '..', 'db', 'dati', 'comuni.json');
const MASSIMO_RISULTATI = 8;

let elenco = null;

// Il testo «di confronto»: minuscolo, senza accenti, apostrofi e trattini come spazi, spazi singoli («Sant'Olcese» → «sant olcese»).
function chiave(testo) {
  return String(testo || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[''`´\-./]/g, ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Legge l'elenco (una volta) e prepara per ogni comune la chiave di confronto. Tollera i due formati più comuni: comuni-json (`sigla`, `cap` elenco)
// e un elenco semplice { nome, provincia: 'GE', cap: '16100' }.
function carica(file = FILE_COMUNI) {
  if (elenco && file === FILE_COMUNI) return elenco;
  let grezzo = [];
  try {
    grezzo = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    grezzo = [];
  }
  const pronto = (Array.isArray(grezzo) ? grezzo : [])
    .map((c) => {
      const nome = String((c && c.nome) || '').trim();
      const sigla = String((c && (c.sigla || (typeof c.provincia === 'string' ? c.provincia : ''))) || '').trim().toUpperCase().slice(0, 2);
      const capGrezzi = Array.isArray(c && c.cap) ? c.cap : c && c.cap ? [c.cap] : [];
      const cap = capGrezzi.map((x) => String(x).trim()).filter((x) => /^\d{5}$/.test(x));
      const nomeProvincia = String((c && c.provincia && c.provincia.nome) || '').trim();
      // Capoluogo di provincia: il nome del comune è quello della provincia (Genova, La Spezia...). A parità di somiglianza viene prima.
      const capoluogo = !!nomeProvincia && chiave(nomeProvincia).startsWith(chiave(nome));
      return nome ? { nome, sigla, cap, nomeProvincia, capoluogo, k: chiave(nome) } : null;
    })
    .filter(Boolean);
  if (file === FILE_COMUNI && pronto.length) elenco = pronto; // un elenco vuoto (file mancante) non si tiene: si riprova alla ricerca dopo
  return pronto;
}

// Distanza di modifica (Levenshtein) con un tetto: oltre `tetto` si ferma e risponde tetto + 1. Serve a perdonare un refuso («genva» → Genova).
function distanza(a, b, tetto) {
  if (Math.abs(a.length - b.length) > tetto) return tetto + 1;
  let prima = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const riga = [i];
    let minimo = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prima[j] + 1, riga[j - 1] + 1, prima[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      riga.push(v);
      if (v < minimo) minimo = v;
    }
    if (minimo > tetto) return tetto + 1;
    prima = riga;
  }
  return prima[b.length];
}

// Cerca i comuni che somigliano a `testo`. L'ordine: nome uguale, poi nome che comincia così, poi una parola del nome che comincia così («marina» →
// «Santa Marina»), poi nome che lo contiene, infine un refuso (1 lettera fino a 5 lettere scritte, 2 oltre) sull'inizio del nome. A parità vince il nome
// capoluogo di provincia, poi il più corto, poi l'ordine alfabetico. Con due lettere o meno non cerca. Il CAP (5 cifre) cerca i comuni con quel CAP.
function cerca(testo, { lista = null, massimo = MASSIMO_RISULTATI } = {}) {
  const comuni = lista || carica();
  const q = chiave(testo);
  if (!comuni.length) return [];
  if (/^\d{5}$/.test(q)) {
    return comuni.filter((c) => c.cap.includes(q)).slice(0, massimo).map(perRisposta);
  }
  if (q.length < 2) return [];
  const tetto = q.length <= 5 ? 1 : 2;
  const trovati = [];
  for (const c of comuni) {
    let punti = null;
    if (c.k === q) punti = 0;
    else if (c.k.startsWith(q)) punti = 1;
    else if (c.k.split(' ').some((p) => p.startsWith(q))) punti = 2;
    else if (c.k.includes(q)) punti = 3;
    else if (q.length >= 4) {
      // Il refuso si misura sull'inizio del nome lungo quanto il testo, una lettera in meno o in più (lettera saltata o doppia): vince il più vicino.
      const d = Math.min(...[-1, 0, 1].map((x) => distanza(q, c.k.slice(0, q.length + x), tetto)));
      if (d <= tetto) punti = 4 + d / 10;
    }
    if (punti !== null) trovati.push({ c, punti });
  }
  trovati.sort((a, b) => a.punti - b.punti || Number(b.c.capoluogo) - Number(a.c.capoluogo) || a.c.nome.length - b.c.nome.length || a.c.nome.localeCompare(b.c.nome, 'it'));
  return trovati.slice(0, massimo).map((t) => perRisposta(t.c));
}

// La forma che va al browser: nome, sigla della provincia e i CAP (il primo si scrive da solo nel campo, se è vuoto).
function perRisposta(c) {
  return { nome: c.nome, provincia: c.sigla, cap: c.cap.slice(0, 50), nomeProvincia: c.nomeProvincia };
}

module.exports = { cerca, carica, chiave, distanza, FILE_COMUNI };
