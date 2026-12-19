// ---------- «Ho capito»: le parole della frase che il motore ha letto, come gettoni (scelta dell'utente del 19/12/2026, proposta A «Gettoni sotto la barra»
// del canvas https://claude.ai/artifact/7Nwve8zEQ9y39s7tF5wECb; docs/piano-ricerca-catalogo.md, «Gettoni della misura e domande con le icone») ----------
// Il motore di db_serio (non si tocca) dice cosa ha letto solo a parole: `lette` = [{ da: '16', a: 'solo i pezzi con questa misura (62 … tolti)' },
// { da: 'gas', a: 'impianto: Gas' }, { da: '3/4"', a: 'filettato' }…] e `detti` = le domande a cui la frase risponde già ('misura', 'impianto'…).
// Qui diventano un gettone per parola: { tipo: 'misura' | 'impianto' | 'altro', da, testo, sotto, tolti, q_senza }. `q_senza` è la frase senza quella
// parola: la ✕ del gettone cerca quella (null se la parola non si ritrova nella frase o se senza di lei non resta niente: allora niente ✕).
// Nessun database, nessuna rete: si prova da solo (test/catalogo/capito.test.js).

// Una misura scritta: «16», «20x2», «1/2"», «3/4», «1 1/4"», «DN50», «Ø16», «16 mm», anche più misure di fila («20 16»).
const PEZZO_MISURA = String.raw`(?:ø\s*)?(?:dn\s*\d+|\d+(?:[.,]\d+)?(?:\s*[x×*/]\s*\d+(?:[.,]\d+)?)*(?:\s*(?:"|''|″|mm))?)`;
const RX_MISURA = new RegExp('^' + PEZZO_MISURA + '(?:\\s+' + PEZZO_MISURA + ')*$', 'i');
const ANGOLI = new Set(['30', '45', '87', '88', '90']);

// Vero se `testo` è una misura (vedi PEZZO_MISURA).
function eMisura(testo) {
  return RX_MISURA.test(String(testo || '').trim());
}

// Come si mostra una misura sul gettone: «1/2"» → «1/2″», «20x2» → «20×2», «DN50» → «DN 50», «ø16» → «16» (la Ø la disegna il gettone).
function mostraMisura(da) {
  return String(da || '')
    .trim()
    .replace(/^ø\s*/i, '')
    .replace(/\s*[x×*]\s*/gi, '×')
    .replace(/''|"/g, '″')
    .replace(/^dn\s*/i, 'DN ')
    .replace(/\s+/g, ' ');
}

// L'impianto letto, accorciato per il gettone: «Acqua (sanitario, riscaldamento)» → «Acqua».
function impiantoCorto(v) {
  return String(v || '').replace(/\s*\(.*\)\s*$/, '').trim() || String(v || '');
}

// Cosa vuol dire una lettura del motore (il testo `a` di `lette`).
function significato(a) {
  const t = String(a || '');
  let m = t.match(/^impianto:\s*(.+)$/i);
  if (m) return { impianto: m[1].trim() };
  m = t.match(/^solo i pezzi con questa misura(?:\s*\((\d+)\b)?/i);
  if (m) return { misura: true, tolti: m[1] ? Number(m[1]) : 0 };
  if (/^filettat/i.test(t)) return { extra: 'filettato' };
  if (/^pezzo uguale/i.test(t)) return { extra: 'uguale' };
  if (eMisura(t)) return { misura: true, tolti: 0 };
  return { extra: t };
}

// Un'espressione che ritrova la parola `da` nella frase anche scritta un po' diversa: «3/4"» trova «3/4» e «3/4''», «DN50» trova «dn 50», «20x2» trova
// «20 x 2». Null se `da` è vuota.
function cercaNellaFrase(da) {
  const t = String(da || '').trim().replace(/^ø\s*/i, '').replace(/(?:''|"|″)$/, '');
  if (!t) return null;
  const corpo = t
    .split('')
    .map((c, i, tutte) => {
      if (/[x×*]/i.test(c) && /\d/.test(tutte[i - 1] || '')) return '\\s*[x×*]\\s*';
      if (/\s/.test(c)) return '\\s+';
      const sicuro = c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
      const prossimo = tutte[i + 1] || '';
      // fra una lettera e una cifra (o il contrario) uno spazio è facoltativo: «dn50» = «dn 50»
      if ((/[a-z]/i.test(c) && /\d/.test(prossimo)) || (/\d/.test(c) && /[a-z]/i.test(prossimo) && !/[x×]/i.test(prossimo))) return sicuro + '\\s*';
      return sicuro;
    })
    .join('');
  return new RegExp('(^|[^\\w/.,])(?:ø\\s*)?' + corpo + '(?:\\s*(?:"|\'\'|″))?(?=$|[^\\w/.,])', 'iu');
}

// La frase `q` senza la parola `da`; null se non si ritrova o se non resta niente.
function fraseSenza(q, da) {
  const rx = cercaNellaFrase(da);
  if (!rx || !rx.test(q)) return null;
  const resto = q.replace(rx, '$1').replace(/\s+/g, ' ').trim();
  return resto || null;
}

// Le misure della frase quando il motore dice «misura» fra le cose dette ma non ha scritto quale (succede se non ha dovuto togliere pezzi: «tubo
// multistrato 16x2»). Si cercano parola per parola; «dn 50» vale come una. Un 90 o un 45 con l'angolo detto è l'angolo, non una misura.
function misureDellaFrase(q, detti) {
  const parole = String(q || '').trim().split(/\s+/).filter(Boolean);
  const fuori = [];
  for (let i = 0; i < parole.length; i++) {
    let p = parole[i];
    if (/^(dn|ø)$/i.test(p) && /^\d/.test(parole[i + 1] || '')) p = p + parole[++i];
    if (!/\d/.test(p) || !eMisura(p)) continue;
    if (detti.includes('angolo') && ANGOLI.has(p.replace(/°$/, ''))) continue;
    fuori.push(p);
  }
  return fuori;
}

// I gettoni della frase `q` dalle letture del motore (`lette`) e dalle cose dette (`detti`), nell'ordine in cui il motore le ha lette.
function gettoni(q, lette = [], detti = []) {
  const perParola = new Map(); // parola (in minuscolo) -> { da, significati: [] }
  for (const x of lette || []) {
    if (!x || !x.da) continue;
    const chiave = String(x.da).trim().toLowerCase();
    if (!perParola.has(chiave)) perParola.set(chiave, { da: String(x.da).trim(), significati: [] });
    perParola.get(chiave).significati.push(significato(x.a));
  }
  const fuori = [];
  for (const { da, significati } of perParola.values()) {
    const imp = significati.find((s) => s.impianto);
    const extra = [...new Set(significati.filter((s) => s.extra).map((s) => s.extra))];
    const tolti = significati.reduce((n, s) => n + (s.tolti || 0), 0);
    let g;
    if (imp) g = { tipo: 'impianto', da, testo: impiantoCorto(imp.impianto), sotto: 'impianto', tolti: 0 };
    else if (eMisura(da)) g = { tipo: 'misura', da, testo: mostraMisura(da), sotto: ['misura', ...extra].join(' · '), tolti };
    else g = { tipo: 'altro', da, testo: da, sotto: extra.join(' · '), tolti };
    g.q_senza = fraseSenza(q, da);
    fuori.push(g);
  }
  if ((detti || []).includes('misura') && !fuori.some((g) => g.tipo === 'misura')) {
    for (const p of misureDellaFrase(q, detti || [])) {
      fuori.push({ tipo: 'misura', da: p, testo: mostraMisura(p), sotto: 'misura', tolti: 0, q_senza: fraseSenza(q, p) });
    }
  }
  return fuori;
}

module.exports = { gettoni, eMisura, mostraMisura, fraseSenza };
