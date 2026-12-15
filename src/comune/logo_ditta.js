// Il logo di una ditta (richiesta esplicita dell'11/12/2026: ogni ordine dello Storico porta il logo del distributore da cui si è comprato). I loghi sono file in
// public/img/ditte/<nome>.png, dove <nome> è il nome commerciale della ditta in minuscolo (BOREA SRL -> borea.png): per aggiungere una ditta basta metterci il file, niente
// da cambiare nel codice né nel database. Senza file la scheda usa l'icona del negozio.
const fs = require('fs');
const path = require('path');
const format = require('./format');

const CARTELLA = path.join(__dirname, '..', '..', 'public', 'img', 'ditte');
const DURATA_MS = 60 * 1000; // un logo aggiunto o tolto compare entro un minuto, senza riavviare
const memoria = new Map();

// "BOREA SRL" -> "borea": il nome del file, o '' se il nome non dà niente di sicuro da cercare (il nome viene dal DB, ma non si costruisce mai un percorso da un valore strano).
function nomeFile(nomeDitta) {
  return format.nomeCommerciale(nomeDitta).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// L'indirizzo del logo della ditta ('/img/ditte/borea.png') se il file esiste, altrimenti null.
function logoDitta(nomeDitta) {
  const nome = nomeFile(nomeDitta);
  if (!nome) return null;
  const adesso = Date.now();
  const noto = memoria.get(nome);
  if (noto && adesso - noto.quando < DURATA_MS) return noto.url;
  const url = fs.existsSync(path.join(CARTELLA, nome + '.png')) ? '/img/ditte/' + nome + '.png' : null;
  memoria.set(nome, { url, quando: adesso });
  return url;
}

module.exports = { logoDitta, nomeFile };
