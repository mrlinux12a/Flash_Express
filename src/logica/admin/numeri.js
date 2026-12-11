// Piccoli conti dell'area admin, senza database: medie, mediane, percentuali, arrotondamenti. Le zone (ordini, articoli, idraulici, banco, corrieri) li usano
// tutte, così una media si calcola dappertutto allo stesso modo.

// Arrotonda a un decimale (minuti, km, percentuali). null resta null.
function uno(n) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return null;
  return Math.round(Number(n) * 10) / 10;
}

// Arrotonda ai centesimi (euro).
function euro(n) {
  return Math.round((Number(n) || 0) * 100 + Number.EPSILON) / 100;
}

// Un numero letto dal database (NUMERIC e i conteggi arrivano come testo), o null se manca.
function numero(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// I valori validi di un elenco per una media di tempi: numeri, non negativi (un tempo negativo è un dato sbagliato, per esempio un orologio scritto a mano).
function tempiValidi(valori) {
  return valori.map(numero).filter((n) => n !== null && n >= 0);
}

// La media (un decimale) dei valori validi, null se non ce ne sono.
function media(valori) {
  const v = tempiValidi(valori);
  if (!v.length) return null;
  return uno(v.reduce((s, n) => s + n, 0) / v.length);
}

// La mediana (un decimale) dei valori validi, null se non ce ne sono. Accanto alla media perché pochi ordini lasciati aperti per giorni la spostano molto.
function mediana(valori) {
  const v = tempiValidi(valori).sort((a, b) => a - b);
  if (!v.length) return null;
  const meta = Math.floor(v.length / 2);
  return uno(v.length % 2 ? v[meta] : (v[meta - 1] + v[meta]) / 2);
}

// { media, mediana, quanti } di un elenco di tempi in minuti.
function riassunto(valori) {
  const v = tempiValidi(valori);
  return { media: media(v), mediana: mediana(v), quanti: v.length };
}

// La percentuale (un decimale) di `parte` su `totale`, null se il totale è zero.
function percentuale(parte, totale) {
  return totale > 0 ? uno((parte / totale) * 100) : null;
}

// Raggruppa un elenco per chiave: Map chiave → elementi, nell'ordine in cui compaiono.
function raggruppa(elenco, chiaveDi) {
  const gruppi = new Map();
  for (const x of elenco) {
    const k = chiaveDi(x);
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(x);
  }
  return gruppi;
}

module.exports = { uno, euro, numero, media, mediana, riassunto, percentuale, raggruppa };
