// Genera le immagini dell'app Android in mobile/assets dal logo (scripts/genera/logo.js).
// Uso: node scripts/genera/genera_icone_android.js [altro_originale]
//
//   icon.png                      1024×1024  icona dell'app (e dell'anteprima su Google Play): il furgone sul blu
//   android-icon-background.png   1024×1024  sfondo dell'icona adattiva: il blu sfumato
//   android-icon-foreground.png   1024×1024  primo piano dell'icona adattiva: il furgone nella zona sicura, sfondo trasparente
//   android-icon-monochrome.png   1024×1024  versione per le icone "a tema" di Android 13+: solo la forma (il sistema la colora)
//   splash-icon.png               1024×1024  il logo completo, con la scritta, per la schermata di avvio
//   logo.png                       256×256   il furgone nel quadrato arrotondato, per le schermate di accesso dell'app
//   notification-icon.png           96×96    icona della barra delle notifiche: solo la forma, bianca su trasparente (Android la tinge)
//   favicon.png                     48×48    per la versione web di sviluppo
const fs = require('fs');
const path = require('path');
const logo = require('./logo');

const USCITA = path.join(__dirname, '..', '..', 'mobile', 'assets');

async function genera() {
  const originale = process.argv[2] || logo.ORIGINALE;
  const taglio = await logo.ritaglia(originale);
  const file = [
    ['icon.png', () => logo.icona(taglio, 1024, { quanto: 0.84 })],
    ['android-icon-background.png', () => logo.fondo(1024)],
    // Zona sicura delle icone adattive: il sistema ritaglia fino a un terzo ai bordi.
    ['android-icon-foreground.png', () => logo.icona(taglio, 1024, { quanto: 0.55, sfondo: false })],
    ['android-icon-monochrome.png', () => logo.sagoma(taglio, 1024, 0.55)],
    ['splash-icon.png', () => logo.completo(1024, originale)],
    ['logo.png', () => logo.icona(taglio, 256, { quanto: 0.86, raggio: 0.22 })],
    ['notification-icon.png', () => logo.sagoma(taglio, 96, 0.98)],
    ['favicon.png', () => logo.icona(taglio, 48, { quanto: 0.94, raggio: 0.22 })],
  ];
  fs.mkdirSync(USCITA, { recursive: true });
  for (const [nome, disegna] of file) {
    const png = await disegna();
    fs.writeFileSync(path.join(USCITA, nome), png);
    console.log(nome, png.length + ' byte');
  }
}

genera();
