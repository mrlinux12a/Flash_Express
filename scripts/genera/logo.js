// Il disegno del logo (il furgone con chiave, tubo e vite) per le icone del sito e dell'app: lo ritaglia dall'immagine del logo completo togliendo lo
// sfondo blu e la scritta (in un'icona piccola non si legge) e lo rimette al centro di uno sfondo blu pulito. Lo usano genera_icone_pwa.js e
// genera_icone_android.js. Serve `sharp` (arriva in node_modules con le dipendenze del progetto; solo per generare, il server non lo usa).
// L'originale è logo_originale.jpg qui accanto (1024 px, mandato dall'utente il 19/12/2026): il quadrato arrotondato col logo al centro di uno
// sfondo blu notte. Le misure qui sotto valgono per quell'immagine.
const path = require('path');
const sharp = require('sharp');

const ORIGINALE = path.join(__dirname, 'logo_originale.jpg');
// Il quadrato del logo dentro l'originale (frazioni del lato) e quanto sono tondi i suoi angoli (frazione del suo lato).
const PIASTRELLA = { da: 207 / 1024, lato: 610 / 1024, raggio: 0.185 };
// Dove sta il disegno nel quadrato (frazioni del suo lato): sotto comincia la scritta.
const RIQUADRO = { x0: 0.08, y0: 0.13, x1: 0.92, y1: 0.71 };
// I due blu dello sfondo del logo, in alto e in basso.
const BLU_ALTO = '#1f5289';
const BLU_BASSO = '#0f274b';
// Quanto un punto può essere diverso dallo sfondo ed essere ancora sfondo (distanza fra colori).
const SOGLIA = 22;

// Il cassone del furgone ha quasi lo stesso blu dello sfondo: questo contorno (frazioni del lato del quadrato) non si toglie mai.
const CASSONE = [[0.635, 0.313], [0.603, 0.548], [0.285, 0.548], [0.285, 0.54], [0.41, 0.453], [0.518, 0.334]];

// Dice se il punto sta dentro il contorno (conta quanti lati si attraversano andando verso destra).
function dentro(x, y, contorno) {
  let si = false;
  for (let i = 0, j = contorno.length - 1; i < contorno.length; j = i++) {
    const [ax, ay] = contorno[i];
    const [bx, by] = contorno[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) si = !si;
  }
  return si;
}

// I termini della superficie che descrive la sfumatura dello sfondo nel punto (x, y).
const termini = (x, y) => [1, x, y, x * x, x * y, y * y];

// I numeri della superficie più vicina (minimi quadrati) ai valori dei campioni [x, y, indice].
function superficie(campioni, valore) {
  const n = termini(0, 0).length;
  const m = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (const [x, y, indice] of campioni) {
    const t = termini(x, y);
    for (let r = 0; r < n; r++) {
      for (let k = 0; k < n; k++) m[r][k] += t[r] * t[k];
      m[r][n] += t[r] * valore(indice);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = m[r][i] / m[i][i];
      for (let k = i; k <= n; k++) m[r][k] -= f * m[i][k];
    }
  }
  return m.map((riga, i) => riga[n] / riga[i]);
}

// Il valore della superficie nel punto (x, y).
const quota = (numeri, x, y) => termini(x, y).reduce((somma, t, i) => somma + t * numeri[i], 0);

// Il quadrato del logo ritagliato dall'originale (PNG, senza lo sfondo attorno).
async function quadrato(file) {
  const { width } = await sharp(file).metadata();
  const da = Math.round(PIASTRELLA.da * width);
  const lato = Math.round(PIASTRELLA.lato * width);
  return sharp(file).extract({ left: da, top: da, width: lato, height: lato }).png().toBuffer();
}

// Il logo completo, con la scritta: il quadrato con gli angoli arrotondati e trasparenti, di lato `lato`.
async function completo(lato, file = ORIGINALE) {
  const maschera = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lato}" height="${lato}"><rect width="${lato}" height="${lato}" rx="${lato * PIASTRELLA.raggio}"/></svg>`
  );
  return sharp(await quadrato(file))
    .resize(lato, lato, { kernel: 'lanczos3' })
    .ensureAlpha()
    .composite([{ input: maschera, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

// Il disegno senza sfondo: { dati: RGBA, larghezza, altezza }. Lo sfondo è quello che si raggiunge dai bordi del riquadro restando vicino al
// colore dello sfondo in quel punto: l'interno del disegno, chiuso dal suo contorno scuro, resta.
async function ritaglia(file = ORIGINALE) {
  const originale = sharp(await quadrato(file));
  const { width: lato, height } = await originale.metadata();
  const left = Math.round(RIQUADRO.x0 * lato);
  const top = Math.round(RIQUADRO.y0 * height);
  const larghezza = Math.round(RIQUADRO.x1 * lato) - left;
  const altezza = Math.round(RIQUADRO.y1 * height) - top;
  const dati = await originale.extract({ left, top, width: larghezza, height: altezza }).ensureAlpha().raw().toBuffer();

  // Lo sfondo sfuma in più direzioni: per ogni colore la superficie che passa più vicino ai punti del margine (in alto e ai due lati, dove il
  // disegno non arriva).
  const campioni = [];
  for (let y = 0; y < altezza; y++) {
    for (let x = 0; x < larghezza; x++) if (y < 8 || x < 8 || x >= larghezza - 8) campioni.push([x / larghezza, y / altezza, (y * larghezza + x) * 4]);
  }
  let superfici = [0, 1, 2].map((c) => superficie(campioni, (i) => dati[i + c]));
  // secondo giro senza i punti del margine che non sono sfondo (le strisce di velocità, l'ombra)
  const scarto = ([x, y, i]) => Math.hypot(...superfici.map((k, c) => dati[i + c] - quota(k, x, y)));
  const puliti = campioni.filter((q) => scarto(q) < SOGLIA);
  superfici = [0, 1, 2].map((c) => superficie(puliti, (i) => dati[i + c]));
  const distanza = (p) => scarto([(p % larghezza) / larghezza, Math.floor(p / larghezza) / altezza, p * 4]);
  const protetto = (p) => dentro((left + (p % larghezza)) / lato, (top + Math.floor(p / larghezza)) / height, CASSONE);

  const fuori = new Uint8Array(larghezza * altezza);
  const coda = [];
  const prova = (p) => {
    if (!fuori[p] && distanza(p) < SOGLIA && !protetto(p)) {
      fuori[p] = 1;
      coda.push(p);
    }
  };
  for (let x = 0; x < larghezza; x++) {
    prova(x);
    prova((altezza - 1) * larghezza + x);
  }
  for (let y = 0; y < altezza; y++) {
    prova(y * larghezza);
    prova(y * larghezza + larghezza - 1);
  }
  while (coda.length) {
    const p = coda.pop();
    const x = p % larghezza;
    if (x > 0) prova(p - 1);
    if (x < larghezza - 1) prova(p + 1);
    if (p >= larghezza) prova(p - larghezza);
    if (p < larghezza * (altezza - 1)) prova(p + larghezza);
  }
  // il bordo del disegno sfuma: trasparenza in base a quanto il punto è lontano dallo sfondo
  for (let p = 0; p < larghezza * altezza; p++) {
    const x = p % larghezza;
    const vicino = (x > 0 && fuori[p - 1]) || (x < larghezza - 1 && fuori[p + 1]) || fuori[p - larghezza] || fuori[p + larghezza];
    if (fuori[p]) dati[p * 4 + 3] = 0;
    else if (vicino) dati[p * 4 + 3] = Math.round(255 * Math.min(1, distanza(p) / (SOGLIA * 2)));
  }
  return { dati, larghezza, altezza };
}

// Il disegno ritagliato, largo `larghezzaPx`, come PNG.
async function disegno(taglio, larghezzaPx) {
  const { dati, larghezza, altezza } = taglio;
  const png = await sharp(dati, { raw: { width: larghezza, height: altezza, channels: 4 } }).png().toBuffer();
  // si toglie il margine trasparente, così il disegno si centra davvero
  const stretto = await sharp(png).trim({ threshold: 1 }).png().toBuffer();
  return sharp(stretto).resize({ width: Math.round(larghezzaPx), kernel: 'lanczos3' }).sharpen({ sigma: 0.4 }).png().toBuffer();
}

// Lo sfondo blu sfumato del logo, quadrato di lato `lato`; con `raggio` (0..0.5) gli angoli arrotondati.
function fondo(lato, raggio = 0) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lato}" height="${lato}"><defs><linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1">` +
    `<stop offset="0" stop-color="${BLU_ALTO}"/><stop offset="1" stop-color="${BLU_BASSO}"/></linearGradient></defs>` +
    `<rect width="${lato}" height="${lato}" rx="${lato * raggio}" fill="url(#g)"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

// Un'icona quadrata: il disegno largo `quanto` (frazione del lato) al centro. `sfondo`: false = trasparente; `raggio`: angoli dello sfondo.
async function icona(taglio, lato, { quanto, sfondo = true, raggio = 0 }) {
  const base = sfondo
    ? await fondo(lato, raggio)
    : await sharp({ create: { width: lato, height: lato, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  return sharp(base)
    .composite([{ input: await disegno(taglio, lato * quanto), gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

// La sola forma del disegno, bianca su trasparente: per le icone delle notifiche e «a tema» di Android, che usano solo la trasparenza.
async function sagoma(taglio, lato, quanto) {
  const piena = await icona(taglio, lato, { quanto, sfondo: false });
  const { data } = await sharp(piena).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    // bianco dove il disegno è chiaro o colorato; il contorno scuro resta trasparente e dà i dettagli
    const luce = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
    const piu = Math.min(1, Math.max(0, (luce - 45) / 45));
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(data[i + 3] * piu);
  }
  return sharp(data, { raw: { width: lato, height: lato, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
}

module.exports = { ORIGINALE, completo, ritaglia, fondo, icona, sagoma };
