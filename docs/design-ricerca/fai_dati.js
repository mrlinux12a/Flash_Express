// Rifà dati.js (i dati veri della bozza) da docs/ricerca-dati-esempio.json.
// La bozza si apre col doppio clic (file://), dove fetch() di un JSON non funziona: per questo i dati stanno in
// uno script che mette window.DATI. Uso: node docs/design-ricerca/fai_dati.js
'use strict';
const fs = require('fs');
const path = require('path');

const sorgente = path.join(__dirname, '..', 'ricerca-dati-esempio.json');
const meta = path.join(__dirname, 'dati.js');
const dati = JSON.parse(fs.readFileSync(sorgente, 'utf8'));
fs.writeFileSync(meta, '// Fatto da fai_dati.js: non cambiarlo a mano.\nwindow.DATI = ' + JSON.stringify(dati) + ';\n');
console.log('Scritto', meta, Math.round(fs.statSync(meta).size / 1024) + ' KB');
