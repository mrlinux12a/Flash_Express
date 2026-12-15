// Il CAP giusto di una via di Genova (12/12/2026, richiesta esplicita): dalla tabella db/dati/cap_vie_genova.json, estratta da codiciavviamentopostale.it
// con scripts/genera/cap_vie_genova.js. OpenStreetMap a volte dà il CAP di una zona vicina (Salita Preli: 16141 invece di 16138); qui si usa la tabella.
// Alcune vie hanno più CAP secondo il civico (pari/dispari, intervalli, numeri neri o rossi, «numeri restanti»): senza civico, in quei casi, non si sceglie.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', '..', 'db', 'dati', 'cap_vie_genova.json');
// Parole che non distinguono una via: articoli e preposizioni («Via delle Acacie» = «Acacie (Via)»). L'ordine delle parole non conta
// («Via Giuseppe Cesare Abba» = «Abba Giuseppe Cesare (Via)»).
const VUOTE = new Set(['di', 'del', 'della', 'dello', 'dei', 'degli', 'delle', 'dell', 'd', 'l', 'lo', 'la', 'il', 'i', 'gli', 'le', 'al', 'alla', 'allo', 'ai', 'agli', 'alle', 'all', 'e', 'a', 'da', 'in']);

let indice = null;

// La chiave di confronto di una via: parole minuscole, senza accenti né articoli, in ordine alfabetico.
function chiave(testo) {
  return String(testo || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((p) => p && !VUOTE.has(p))
    .sort()
    .join(' ');
}

// Legge la tabella una volta: chiave della via → le sue righe (una o più, se il CAP cambia col civico). Senza file: indice vuoto.
function carica() {
  if (indice) return indice;
  indice = new Map();
  let dati = { vie: [] };
  try {
    dati = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (e) {
    return indice;
  }
  for (const v of dati.vie || []) {
    const k = chiave(v.tipo + ' ' + v.nome);
    if (!indice.has(k)) indice.set(k, []);
    indice.get(k).push(v);
  }
  return indice;
}

// La città è Genova? (vuota conta come Genova: è la zona del servizio). «Genova (GE)» va bene.
function eGenova(citta) {
  const c = String(citta || '').toLowerCase().replace(/\(.*\)/, '').trim();
  return c === '' || c === 'genova';
}

// Il civico in numero e colore: «12» → { n: 12, rosso: false }, «12r» / «12 R» / «12 rosso» → rosso. Senza numero: null.
function leggiCivico(civico) {
  const m = String(civico || '').trim().match(/^(\d+)\s*([a-z]*)/i);
  if (!m) return null;
  return { n: Number(m[1]), rosso: /^r/i.test(m[2]) };
}

// Una regola della tabella vale per questo civico?
function vale(regola, civ) {
  if (regola.parita === 'pari' && civ.n % 2 !== 0) return false;
  if (regola.parita === 'dispari' && civ.n % 2 !== 1) return false;
  if (regola.colore === 'rosso' && !civ.rosso) return false;
  if (regola.colore === 'nero' && civ.rosso) return false;
  return civ.n >= (regola.da || 0) && (regola.a === null || regola.a === undefined || civ.n <= regola.a);
}

// Le vie di Genova della tabella che contengono tutte le parole scritte (anche solo l'inizio: «sal prel» → Salita Preli), al massimo `massimo`.
// [{ via: 'Salita Preli', cap }]: il CAP solo se la via ne ha uno (o il civico lo decide). Servono alla ricerca delle vie quando OpenStreetMap non le trova.
function cercaVie(testo, civico = '', massimo = 6) {
  const parole = chiave(testo).split(' ').filter(Boolean);
  if (!parole.length) return [];
  const trovate = [];
  for (const [k, righe] of carica()) {
    const pezzi = k.split(' ');
    if (!parole.every((p) => pezzi.some((x) => x.startsWith(p)))) continue;
    const r = righe[0];
    const via = r.tipo + ' ' + r.nome;
    trovate.push({ via, cap: capPerVia(via, civico), k });
  }
  // Prima quelle col nome più corto (la via «esatta» prima delle lunghe che contengono le stesse parole).
  trovate.sort((a, b) => a.k.length - b.k.length);
  return trovate.slice(0, massimo).map(({ via, cap }) => ({ via, cap }));
}

// Il CAP di una via di Genova (con il civico, se c'è), o '' se la via non è in tabella o il CAP dipende da un civico che manca.
function capPerVia(via, civico) {
  const righe = carica().get(chiave(via));
  if (!righe || !righe.length) return '';
  const caps = new Set(righe.map((r) => r.cap));
  if (caps.size === 1) return righe[0].cap;
  const civ = leggiCivico(civico);
  if (!civ) return '';
  const conRegola = righe.find((r) => r.regole && r.regole.some((g) => vale(g, civ)));
  if (conRegola) return conRegola.cap;
  const restanti = righe.find((r) => r.restanti);
  return restanti ? restanti.cap : '';
}

module.exports = { cercaVie, capPerVia, chiave, eGenova, leggiCivico };
