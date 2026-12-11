// Zona «Idraulici» dell'area admin (docs/piano-admin.md, «Cosa mostra»): le ditte degli installatori, cioè gli account `cliente` con la stessa partita IVA
// (nessuna tabella nuova), con ordini e spesa del periodo, ultimo ordine, data d'iscrizione e numero di account; la pagina di una ditta con i suoi account e gli
// articoli più ordinati; in più i nuovi iscritti per settimana, chi riordina e chi è fermo da un certo numero di giorni. SOLO letture.
//
// La P.IVA si confronta pulita: senza spazi, in maiuscolo, senza «IT» davanti. Una P.IVA vuota o di soli zeri (quella di prova del modulo di registrazione) non
// è una ditta: quegli account stanno nella voce «Senza partita IVA» (chiave `privati`). Il nome della ditta è la ragione sociale dell'account iscritto per ultimo.
const db = require('../../../db');
const { conCache } = require('../../comune/memo');
const { invii, MEMORIA_MS } = require('./invii');
const { periodoJson, spostaGiorno } = require('./periodo');
const { euro, uno, numero, percentuale, raggruppa } = require('./numeri');
const articoli = require('./articoli');

const CHIAVE_PRIVATI = 'privati';
// «Fermi da X giorni»: X di default e i limiti (dall'indirizzo, ?fermi_giorni=).
const GIORNI_FERMI_PREDEFINITI = 30;
const GIORNI_FERMI_MASSIMI = 365;
// Gli articoli più ordinati che si mostrano per la ditta e per ogni account.
const QUANTI_ARTICOLI = 10;

// La P.IVA pulita per il confronto, o '' se non è una P.IVA (vuota, soli zeri, caratteri strani).
function pivaPulita(testo) {
  const p = String(testo || '').replace(/\s+/g, '').toUpperCase().replace(/^IT/, '');
  if (!p || /^0+$/.test(p) || !/^[A-Z0-9]{1,20}$/.test(p)) return '';
  return p;
}

// La chiave della ditta di un account: la P.IVA pulita, o `privati`.
const chiaveDitta = (piva) => pivaPulita(piva) || CHIAVE_PRIVATI;

// I giorni «fermi» dall'indirizzo: un intero fra 1 e GIORNI_FERMI_MASSIMI, altrimenti quello di default.
function leggiGiorniFermi(valore) {
  const n = Number(valore);
  return Number.isInteger(n) && n >= 1 && n <= GIORNI_FERMI_MASSIMI ? n : GIORNI_FERMI_PREDEFINITI;
}

// Il lunedì della settimana di un giorno AAAA-MM-GG.
function lunediDi(giorno) {
  const dow = new Date(giorno + 'T00:00:00Z').getUTCDay(); // 0 = domenica
  return spostaGiorno(giorno, -((dow + 6) % 7));
}

// Tutti gli account degli installatori, con il primo e l'ultimo ordine (di sempre, e senza quelli di prova).
const leggiAccount = conCache(MEMORIA_MS, () =>
  db
    .prepare(
      `WITH ordini AS (
         SELECT o.cliente_id, o.creato_il,
                (COALESCE(r.pagamento_metodo, '') = 'simulato'
                  OR EXISTS (SELECT 1 FROM stripe_pagamenti sp WHERE sp.request_id = r.id AND sp.modo = 'test')) AS di_prova
           FROM orders o
           LEFT JOIN requests r ON r.id = o.request_id
       )
       SELECT u.id, u.username, u.ragione_sociale, u.partita_iva, u.attivo,
              to_char(COALESCE(u.iscritto_il, u.creato_il), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS iscritto_il,
              to_char((COALESCE(u.iscritto_il, u.creato_il) AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS giorno_iscrizione,
              COUNT(x.creato_il) AS ordini_sempre,
              COUNT(x.creato_il) FILTER (WHERE NOT x.di_prova) AS ordini_sempre_veri,
              to_char((MIN(x.creato_il) AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS primo_ordine_giorno,
              to_char((MIN(x.creato_il) FILTER (WHERE NOT x.di_prova) AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS primo_ordine_vero_giorno,
              to_char(MAX(x.creato_il), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ultimo_ordine_il,
              to_char(MAX(x.creato_il) FILTER (WHERE NOT x.di_prova), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ultimo_ordine_vero_il,
              EXTRACT(EPOCH FROM (NOW() - (MAX(x.creato_il) AT TIME ZONE 'UTC'))) / 86400 AS giorni_da_ultimo,
              EXTRACT(EPOCH FROM (NOW() - (MAX(x.creato_il) FILTER (WHERE NOT x.di_prova) AT TIME ZONE 'UTC'))) / 86400 AS giorni_da_ultimo_vero
         FROM users u
         LEFT JOIN ordini x ON x.cliente_id = u.id
        WHERE u.ruolo = 'cliente'
        GROUP BY u.id
        ORDER BY u.id`
    )
    .all()
);

// Un account come lo usano i conti: i dati di sempre scelti secondo «escludi ordini di prova».
function accountDa(r, escludiProva) {
  return {
    id: r.id,
    username: r.username,
    nome: r.ragione_sociale || r.username,
    piva: pivaPulita(r.partita_iva),
    ditta: chiaveDitta(r.partita_iva),
    attivo: Number(r.attivo) === 1,
    iscritto_il: r.iscritto_il,
    giorno_iscrizione: r.giorno_iscrizione,
    ordini_sempre: Number(escludiProva ? r.ordini_sempre_veri : r.ordini_sempre) || 0,
    primo_ordine_giorno: (escludiProva ? r.primo_ordine_vero_giorno : r.primo_ordine_giorno) || null,
    ultimo_ordine_il: (escludiProva ? r.ultimo_ordine_vero_il : r.ultimo_ordine_il) || null,
    giorni_da_ultimo: uno(numero(escludiProva ? r.giorni_da_ultimo_vero : r.giorni_da_ultimo)),
  };
}

// I numeri del periodo di un gruppo di account (una ditta o un account solo), dagli invii del periodo.
function numeriDelPeriodo(inviiDelGruppo) {
  const ordini = inviiDelGruppo.filter((i) => i.ordine_id);
  const materiale = euro(ordini.reduce((s, i) => s + i.importi.materiale, 0));
  const consegna = euro(ordini.reduce((s, i) => s + i.importi.consegna_incassata, 0));
  return {
    invii: inviiDelGruppo.length,
    ordini: ordini.length,
    consegnati: ordini.filter((i) => i.esito === 'consegnato').length,
    spesa: euro(materiale + consegna),
    spesa_materiale: materiale,
    spesa_consegna: consegna,
  };
}

// La riga di un account nelle tabelle.
function rigaAccount(a, inviiDi) {
  return {
    id: a.id,
    username: a.username,
    nome: a.nome,
    attivo: a.attivo,
    iscritto_il: a.iscritto_il,
    ultimo_ordine_il: a.ultimo_ordine_il,
    ordini_sempre: a.ordini_sempre,
    ...numeriDelPeriodo(inviiDi.get(a.id) || []),
  };
}

// La riga di una ditta (gruppo di account con la stessa chiave).
function rigaDitta(chiave, accountDitta, inviiDi) {
  const piuRecente = [...accountDitta].sort((x, y) => (x.iscritto_il < y.iscritto_il ? 1 : x.iscritto_il > y.iscritto_il ? -1 : y.id - x.id))[0];
  const ultimi = accountDitta.map((a) => a.ultimo_ordine_il).filter(Boolean).sort();
  const iscrizioni = accountDitta.map((a) => a.iscritto_il).filter(Boolean).sort();
  return {
    chiave,
    piva: chiave === CHIAVE_PRIVATI ? '' : chiave,
    nome: chiave === CHIAVE_PRIVATI ? 'Senza partita IVA' : piuRecente.nome,
    account: accountDitta.length,
    account_attivi: accountDitta.filter((a) => a.attivo).length,
    iscritta_il: iscrizioni[0] || null,
    ultimo_ordine_il: ultimi.length ? ultimi[ultimi.length - 1] : null,
    ordini_sempre: accountDitta.reduce((s, a) => s + a.ordini_sempre, 0),
    ...numeriDelPeriodo(accountDitta.flatMap((a) => inviiDi.get(a.id) || [])),
  };
}

// Tutti i conti della zona. Pura: niente database.
function calcola(righeAccount, elenco, periodo, giorniFermi = GIORNI_FERMI_PREDEFINITI) {
  const tutti = righeAccount.map((r) => accountDa(r, periodo.escludiProva));
  const inviiDi = raggruppa(elenco, (i) => i.cliente.id);
  const perDitta = raggruppa(tutti, (a) => a.ditta);

  const ditte = [...perDitta.entries()]
    .filter(([chiave]) => chiave !== CHIAVE_PRIVATI)
    .map(([chiave, gruppo]) => rigaDitta(chiave, gruppo, inviiDi))
    .sort((a, b) => b.spesa - a.spesa || b.ordini - a.ordini || a.nome.localeCompare(b.nome, 'it'));
  const privati = perDitta.has(CHIAVE_PRIVATI) ? rigaDitta(CHIAVE_PRIVATI, perDitta.get(CHIAVE_PRIVATI), inviiDi) : null;

  // Nuovi iscritti per settimana (dal lunedì), solo le settimane del periodo.
  const settimane = [];
  for (let l = lunediDi(periodo.da); l <= periodo.a; l = spostaGiorno(l, 7)) settimane.push(l);
  const iscrittiPerSettimana = raggruppa(tutti.filter((a) => a.giorno_iscrizione >= periodo.da && a.giorno_iscrizione <= periodo.a), (a) => lunediDi(a.giorno_iscrizione));

  // Chi riordina: fra le ditte (e i privati, account per account) con almeno un ordine nel periodo, quante ne hanno due o più, e quante avevano già ordinato
  // prima del periodo.
  const clienti = [...ditte.map((d) => ({ d, account: perDitta.get(d.chiave) })), ...(perDitta.get(CHIAVE_PRIVATI) || []).map((a) => ({ d: rigaDitta(CHIAVE_PRIVATI, [a], inviiDi), account: [a] }))];
  const conOrdini = clienti.filter((c) => c.d.ordini > 0);
  const riordinano = conOrdini.filter((c) => c.d.ordini >= 2).length;
  const tornati = conOrdini.filter((c) => c.account.some((a) => a.primo_ordine_giorno && a.primo_ordine_giorno < periodo.da)).length;

  // Fermi: account attivi che hanno ordinato almeno una volta e non lo fanno da più di `giorniFermi` giorni.
  const fermi = tutti
    .filter((a) => a.attivo && a.ultimo_ordine_il && a.giorni_da_ultimo !== null && a.giorni_da_ultimo > giorniFermi)
    .sort((a, b) => b.giorni_da_ultimo - a.giorni_da_ultimo)
    .map((a) => ({ id: a.id, nome: a.nome, username: a.username, ditta: a.ditta, ultimo_ordine_il: a.ultimo_ordine_il, giorni: Math.floor(a.giorni_da_ultimo), ordini_sempre: a.ordini_sempre }));

  return {
    periodo: periodoJson(periodo),
    totale: { ditte: ditte.length, account: tutti.length, account_senza_piva: privati ? privati.account : 0 },
    ditte,
    privati,
    nuovi_iscritti: settimane.map((lunedi) => ({ settimana: lunedi, account: (iscrittiPerSettimana.get(lunedi) || []).length })),
    riordinano: { con_ordini: conOrdini.length, riordinano, percentuale: percentuale(riordinano, conOrdini.length), gia_clienti_prima: tornati },
    fermi: { giorni: giorniFermi, account: fermi },
  };
}

// La zona «Idraulici» per un periodo. `giorniFermi` viene da ?fermi_giorni= (leggiGiorniFermi).
async function riepilogo(periodo, giorniFermi = GIORNI_FERMI_PREDEFINITI) {
  const [righe, elenco] = await Promise.all([leggiAccount(), invii(periodo)]);
  return calcola(righe, elenco, periodo, giorniFermi);
}

// La classifica degli articoli più ordinati di un gruppo di invii (righe degli ordini già lette).
function piuOrdinati(righeOrdini, ordiniIds) {
  const ids = new Set(ordiniIds);
  return articoli
    .classificaArticoli(righeOrdini.filter((r) => ids.has(r.order_id)))
    .sort((a, b) => b.quantita - a.quantita || b.fatturato - a.fatturato)
    .slice(0, QUANTI_ARTICOLI);
}

// La pagina di una ditta (chiave = P.IVA pulita o `privati`) per un periodo: { ditta, account: [... con i loro articoli], articoli } o null se non c'è.
async function ditta(chiave, periodo) {
  const [righe, elenco] = await Promise.all([leggiAccount(), invii(periodo)]);
  const tutti = righe.map((r) => accountDa(r, periodo.escludiProva));
  const suoi = tutti.filter((a) => a.ditta === chiave);
  if (!suoi.length) return null;
  const inviiDi = raggruppa(elenco, (i) => i.cliente.id);
  const ordiniDi = (a) => (inviiDi.get(a.id) || []).filter((i) => i.ordine_id).map((i) => i.ordine_id);
  const tuttiGliOrdini = suoi.flatMap(ordiniDi);
  const righeOrdini = await articoli.leggiRighe(tuttiGliOrdini);
  return {
    periodo: periodoJson(periodo),
    ditta: rigaDitta(chiave, suoi, inviiDi),
    account: suoi
      .map((a) => ({ ...rigaAccount(a, inviiDi), articoli: piuOrdinati(righeOrdini, ordiniDi(a)) }))
      .sort((x, y) => y.spesa - x.spesa || y.ordini - x.ordini || x.nome.localeCompare(y.nome, 'it')),
    articoli: piuOrdinati(righeOrdini, tuttiGliOrdini),
  };
}

module.exports = { CHIAVE_PRIVATI, GIORNI_FERMI_PREDEFINITI, pivaPulita, chiaveDitta, leggiGiorniFermi, lunediDi, calcola, riepilogo, ditta };
