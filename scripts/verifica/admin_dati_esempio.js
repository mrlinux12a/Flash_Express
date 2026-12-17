// Scrive docs/admin-dati-esempio.json: i JSON veri delle quattro zone dell'area admin (docs/piano-admin.md, fine della «Fase 2»), letti dal database del .env
// (sul PC la copia `prova_reale`). Serve a Claude Design per disegnare le pagine sui numeri veri e non su dati inventati. Solo letture: non scrive niente nel
// database.
//
// Uso:  node scripts/verifica/admin_dati_esempio.js [--da AAAA-MM-GG] [--a AAAA-MM-GG] [--esci <file>]
//   senza date prende tutto quello che c'è (dalla prima richiesta a oggi); --esci sceglie un altro file al posto di docs/admin-dati-esempio.json.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');

// Legge gli argomenti: { da, a, esci }.
function leggiArgomenti(argv) {
  const out = { da: null, a: null, esci: path.join(__dirname, '..', '..', 'docs', 'admin-dati-esempio.json') };
  for (let i = 0; i < argv.length; i += 1) {
    if (['--da', '--a', '--esci'].includes(argv[i])) {
      out[argv[i].slice(2)] = argv[i + 1];
      i += 1;
    } else throw new Error(`Argomento non riconosciuto: ${argv[i]}`);
  }
  return out;
}

async function main() {
  const arg = leggiArgomenti(process.argv.slice(2));
  const db = require('../../db');
  const periodo = require('../../src/logica/admin/periodo');
  const ordini = require('../../src/logica/admin/ordini');
  const articoli = require('../../src/logica/admin/articoli');
  const idraulici = require('../../src/logica/admin/idraulici');
  const banco = require('../../src/logica/admin/banco');
  const corrieri = require('../../src/logica/admin/corrieri');

  const dove = new URL(process.env.DATABASE_URL || 'postgres://?');
  console.log(`[esempio admin] database: ${dove.hostname}:${dove.port || 5432}${dove.pathname}`);

  // Senza --da: dal giorno (italiano) della prima richiesta.
  let da = arg.da;
  if (!da) {
    const prima = await db
      .prepare(`SELECT to_char((MIN(creato_il) AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS giorno FROM requests`)
      .get();
    da = (prima && prima.giorno) || periodo.giornoRoma();
  }
  const p = periodo.leggiPeriodo({ periodo: 'intervallo', da, a: arg.a || periodo.giornoRoma() });

  const zonaIdraulici = await idraulici.riepilogo(p);
  const primaDitta = zonaIdraulici.ditte[0];
  const esempio = {
    _info: {
      cosa: 'Esempio dei JSON dell\'area admin (docs/piano-admin.md, «Fase 2»), con i numeri della copia del database vero. Ogni chiave qui sotto è la risposta di una rotta.',
      creato_il: new Date().toISOString(),
      database: dove.pathname.replace(/^\//, ''),
      rotte: {
        ordini: 'GET /admin/api/ordini',
        adesso: 'GET /admin/api/adesso',
        articoli: 'GET /admin/api/articoli',
        idraulici: 'GET /admin/api/idraulici',
        idraulici_ditta: 'GET /admin/api/idraulici/:piva (o /admin/api/idraulici/privati)',
        ricerche: 'GET /admin/api/ricerche (di tutti; &ditta=<piva>|privati o &account=<id> per una ditta o un account)',
        banco: 'GET /admin/api/banco',
        corrieri: 'GET /admin/api/corrieri',
      },
      filtro: '?periodo=oggi|7g|30g|intervallo&da=AAAA-MM-GG&a=AAAA-MM-GG&escludi_prova=1 (idraulici anche &fermi_giorni=30)',
      unita: 'tempi in minuti (un decimale); importi in euro; istanti in ISO UTC; giorni (AAAA-MM-GG) e ore (0-23) in ora italiana; giorno_settimana 1 = lunedì',
    },
    ordini: await ordini.riepilogo(p),
    adesso: await ordini.adesso(),
    articoli: await articoli.riepilogo(p),
    idraulici: zonaIdraulici,
    idraulici_ditta: primaDitta ? await idraulici.ditta(primaDitta.chiave, p) : null,
    ricerche: await idraulici.ricerche(p),
    banco: await banco.riepilogo(p),
    corrieri: await corrieri.riepilogo(p),
  };
  fs.writeFileSync(arg.esci, JSON.stringify(esempio, null, 2) + '\n');
  console.log(`[esempio admin] periodo ${p.da} → ${p.a}: scritto ${path.relative(process.cwd(), arg.esci)} (${Math.round(fs.statSync(arg.esci).size / 1024)} KB)`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[esempio admin] ERRORE:', err.message);
    process.exit(1);
  });
