// Il filtro del periodo dell'area admin (docs/piano-admin.md, «Cosa mostra»): oggi, ultimi 7 giorni, ultimi 30 giorni o un intervallo a scelta, sempre a giorni
// interi IN ORA ITALIANA, più l'interruttore «escludi ordini di prova». Nessun accesso al database: qui si legge l'indirizzo e si preparano i due giorni (da, a)
// che le query trasformano in istanti (src/logica/admin/invii.js). Le funzioni sono pure, così si provano senza database (test/admin/periodo.test.js).
const FUSO = 'Europe/Rome';

// I periodi che si possono scegliere, con l'etichetta da mostrare. `giorni` = quanti giorni indietro, oggi compreso (null = intervallo a scelta).
const PERIODI = {
  oggi: { etichetta: 'Oggi', giorni: 1 },
  '7g': { etichetta: 'Ultimi 7 giorni', giorni: 7 },
  '30g': { etichetta: 'Ultimi 30 giorni', giorni: 30 },
  intervallo: { etichetta: 'Intervallo', giorni: null },
};
const PERIODO_PREDEFINITO = '30g';
// Un intervallo a scelta più lungo di così si accorcia (dalla data di fine all'indietro): più di un anno di dati in una pagina non serve e pesa sul database.
const GIORNI_MASSIMI = 366;

const RE_GIORNO = /^(\d{4})-(\d{2})-(\d{2})$/;

// Il giorno di calendario (AAAA-MM-GG) di un istante, in ora italiana.
function giornoRoma(istante = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(istante);
}

// Un giorno AAAA-MM-GG valido (che esiste davvero nel calendario), o null.
function giornoValido(testo) {
  const m = RE_GIORNO.exec(String(testo || '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  if (d.getUTCFullYear() < 2000 || d.getUTCFullYear() > 2100) return null;
  return m[0];
}

// Il giorno AAAA-MM-GG spostato di `n` giorni (n negativo = indietro). Conta giorni di calendario, quindi i cambi dell'ora legale non contano.
function spostaGiorno(giorno, n) {
  const [a, m, g] = giorno.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, g + n));
  return d.toISOString().slice(0, 10);
}

// Quanti giorni di calendario ci sono da `da` ad `a`, estremi compresi.
function giorniFra(da, a) {
  const ms = Date.parse(a + 'T00:00:00Z') - Date.parse(da + 'T00:00:00Z');
  return Math.round(ms / 86400000) + 1;
}

// Tutti i giorni da `da` ad `a`, in ordine (per riempire di zeri i giorni senza dati nei grafici).
function elencoGiorni(da, a) {
  const giorni = [];
  for (let g = da; g <= a; g = spostaGiorno(g, 1)) giorni.push(g);
  return giorni;
}

// Legge il periodo dall'indirizzo (?periodo=oggi|7g|30g|intervallo&da=AAAA-MM-GG&a=AAAA-MM-GG&escludi_prova=1). Qualsiasi valore sbagliato o mancante porta al
// periodo predefinito (ultimi 30 giorni): l'indirizzo lo scrive il browser e non deve mai far fallire la pagina. Un intervallo con le date invertite si raddrizza,
// uno più lungo di GIORNI_MASSIMI si accorcia. `adesso` serve alle prove.
// Ritorna { chiave, etichetta, da, a, giorni, escludiProva }.
function leggiPeriodo(query = {}, adesso = new Date()) {
  const oggi = giornoRoma(adesso);
  const escludiProva = ['1', 'si', 'true'].includes(String(query.escludi_prova || '').toLowerCase());
  let chiave = Object.prototype.hasOwnProperty.call(PERIODI, query.periodo) ? query.periodo : PERIODO_PREDEFINITO;
  let da;
  let a;
  if (chiave === 'intervallo') {
    da = giornoValido(query.da);
    a = giornoValido(query.a);
    if (!da || !a) {
      chiave = PERIODO_PREDEFINITO;
    } else {
      if (da > a) [da, a] = [a, da];
      if (giorniFra(da, a) > GIORNI_MASSIMI) da = spostaGiorno(a, -(GIORNI_MASSIMI - 1));
    }
  }
  if (chiave !== 'intervallo') {
    a = oggi;
    da = spostaGiorno(oggi, -(PERIODI[chiave].giorni - 1));
  }
  return { chiave, etichetta: PERIODI[chiave].etichetta, da, a, giorni: giorniFra(da, a), escludiProva };
}

// Il periodo come lo restituiscono i JSON (le pagine lo rimostrano nel filtro).
function periodoJson(p) {
  return { chiave: p.chiave, etichetta: p.etichetta, da: p.da, a: p.a, giorni: p.giorni, escludi_prova: p.escludiProva };
}

module.exports = { FUSO, PERIODI, PERIODO_PREDEFINITO, GIORNI_MASSIMI, giornoRoma, giornoValido, spostaGiorno, giorniFra, elencoGiorni, leggiPeriodo, periodoJson };
