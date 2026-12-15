// Estrae le vie di Genova con il loro CAP dalla pagina di codiciavviamentopostale.it salvata con «Visualizza sorgente» (12/12/2026, richiesta esplicita:
// «prendi i cap collegati alle vie dell'html da riga 166 a riga 5275»). Scrive db/dati/cap_vie_genova.json, che legge src/logica/ordini/cap_genova.js.
//   node scripts/genera/cap_vie_genova.js <pagina salvata.html> [riga iniziale] [riga finale]
// Ogni riga della pagina è «<li> CAP  Nome  (Tipo)  [note]»; le note dicono per quali civici vale quel CAP:
//   «numeri pari 2/34 Neri», «numeri dispari 1/11», «numeri restanti», «tutti numeri pari», «13/fine», «2,4a», « - Acquasanta» (località),
//   « - Vedi Altra Via (Via)» (la via ha un altro nome: nessun CAP proprio).
const fs = require('fs');
const path = require('path');

const [file, daRiga = '166', aRiga = '5275'] = process.argv.slice(2);
if (!file) {
  console.error('Uso: node scripts/genera/cap_vie_genova.js <pagina salvata.html> [riga iniziale] [riga finale]');
  process.exit(1);
}

// Le righe del sorgente originale: la pagina «view-source» le tiene in una tabella (numero di riga, contenuto con l'HTML colorato).
const grezzo = fs.readFileSync(file, 'latin1');
const decodifica = (s) =>
  s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const righe = new Map();
const re = /<td class="line-number" value="(\d+)"><\/td><td class="line-content">([\s\S]*?)<\/td><\/tr>/g;
let m;
while ((m = re.exec(grezzo))) righe.set(Number(m[1]), decodifica(m[2]));

// Le regole sui civici di una nota: [{ parita: 'pari'|'dispari', da, a, colore: 'nero'|'rosso'|null }] e `restanti` (vale per i civici non coperti
// dalle altre righe della stessa via). `a` = null vuol dire «fino in fondo».
function regole(nota) {
  const out = [];
  let restanti = false;
  const reNum = /(?:tutti\s+)?numeri\s+(pari|dispari|restanti)\s*([0-9a-z/,]*)\s*(Ner[oi]|Ross[oi]?)?/gi;
  let r;
  while ((r = reNum.exec(nota))) {
    const parita = r[1].toLowerCase();
    if (parita === 'restanti') { restanti = true; continue; }
    const colore = r[3] ? (/^ner/i.test(r[3]) ? 'nero' : 'rosso') : null;
    const testo = (r[2] || '').toLowerCase();
    if (!testo) { out.push({ parita, da: 0, a: null, colore }); continue; }
    if (testo.includes('/')) {
      const [x, y] = testo.split('/');
      out.push({ parita, da: parseInt(x, 10) || 0, a: y === 'fine' ? null : parseInt(y, 10) || null, colore });
    } else {
      for (const n of testo.split(',').map((x) => parseInt(x, 10)).filter(Number.isFinite)) out.push({ parita, da: n, a: n, colore });
    }
  }
  return { regole: out, restanti };
}

const vie = [];
const rimandi = [];
for (let i = Number(daRiga); i <= Number(aRiga); i++) {
  const riga = righe.get(i);
  if (!riga || !/^<li>/.test(riga)) continue;
  const corpo = riga.replace(/^<li>/, '');
  // Moli, ponti, porte, stazioni («16128 Molo Giano») non hanno il tipo fra parentesi: il tipo è la prima parola.
  const p = corpo.match(/^\s*(\d{5})?\s*([^(]+?)\s*\(([^)]+)\)\s*(.*)$/) ||
    (corpo.match(/^\s*(\d{5})\s+(\S+)\s+(.+?)\s*$/) || []).length && ((x) => [x[0], x[1], x[3], x[2], ''])(corpo.match(/^\s*(\d{5})\s+(\S+)\s+(.+?)\s*$/));
  if (!p) {
    console.warn('riga ' + i + ' non letta: ' + corpo.trim());
    continue;
  }
  const [, cap, nome, tipo, resto] = p;
  const nota = resto.replace(/\s+/g, ' ').trim();
  const vedi = nota.match(/-\s*Vedi\s+(.+)$/i);
  if (vedi) {
    rimandi.push({ nome: nome.trim(), tipo: tipo.trim(), vedi: vedi[1].trim() });
    continue;
  }
  if (!cap) {
    console.warn('riga ' + i + ' senza CAP: ' + corpo.trim());
    continue;
  }
  const localita = (nota.match(/^-\s*([^-]+?)\s*$/) || nota.match(/-\s*([A-Za-zÀ-ÿ' ]+)$/) || [])[1] || '';
  const { regole: reg, restanti } = regole(nota);
  const voce = { cap, nome: nome.trim(), tipo: tipo.trim() };
  if (reg.length) voce.regole = reg;
  if (restanti) voce.restanti = true;
  if (localita && !/numeri/i.test(localita)) voce.localita = localita.trim();
  vie.push(voce);
}

const uscita = path.join(__dirname, '..', '..', 'db', 'dati', 'cap_vie_genova.json');
fs.mkdirSync(path.dirname(uscita), { recursive: true });
fs.writeFileSync(uscita, JSON.stringify({ fonte: 'codiciavviamentopostale.it/cap-genova.html', estratto: new Date().toISOString().slice(0, 10), vie, rimandi }));
console.log(`${vie.length} vie (${vie.filter((v) => v.regole || v.restanti).length} con regole sui civici), ${rimandi.length} rimandi → ${uscita}`);
