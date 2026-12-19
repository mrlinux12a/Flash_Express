// Genera le icone PNG della PWA in public/icons dal logo (il furgone, scripts/genera/logo.js) e il logo completo dell'animazione d'apertura
// (public/img/apertura/icona.webp: se cambia va cambiato il «?v=» in public/apertura.js).
// Uso: node scripts/genera/genera_icone_pwa.js [altro_originale]
// Se le immagini cambiano va cambiato anche il «?v=» degli indirizzi delle icone (manifest, <link>, public/sw.js).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const logo = require('./logo');

const USCITA = path.join(__dirname, '..', '..', 'public', 'icons');

async function genera() {
  const originale = process.argv[2] || logo.ORIGINALE;
  const taglio = await logo.ritaglia(originale);
  await sharp(await logo.completo(610, originale))
    .webp({ quality: 90 })
    .toFile(path.join(__dirname, '..', '..', 'public', 'img', 'apertura', 'icona.webp'));
  const file = [
    ['icona-192.png', () => logo.icona(taglio, 192, { quanto: 0.86, raggio: 0.22 })],
    ['icona-512.png', () => logo.icona(taglio, 512, { quanto: 0.86, raggio: 0.22 })],
    // maskable: il telefono ritaglia i bordi, il furgone sta nel cerchio centrale
    ['icona-maskable-512.png', () => logo.icona(taglio, 512, { quanto: 0.66 })],
    ['apple-touch-icon.png', () => logo.icona(taglio, 180, { quanto: 0.84 })], // iOS arrotonda da solo gli angoli: sfondo pieno
    // distintivo delle notifiche di Android: la barra di stato usa solo la trasparenza
    ['icona-distintivo-96.png', () => logo.sagoma(taglio, 96, 0.98)],
  ];
  fs.mkdirSync(USCITA, { recursive: true });
  for (const [nome, disegna] of file) {
    const png = await disegna();
    fs.writeFileSync(path.join(USCITA, nome), png);
    console.log(nome, png.length + ' byte');
  }
}

genera();
