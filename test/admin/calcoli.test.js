// I conti delle quattro zone dell'area admin (src/logica/admin/, docs/piano-admin.md «Fase 2») su dati finti con risultati noti: esiti degli invii, tempi per
// fase, grafici, soldi, ditte per P.IVA, banchi, corrieri, articoli. Le funzioni `calcola` non toccano il database: qui ricevono righe nella stessa forma che
// danno le query (la parte SQL si prova su un Postgres vero in test/admin/admin_postgres.test.js). In più: nessun file dei calcoli scrive nel database.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// Il database non serve: chi provasse a usarlo fa fallire la prova.
const percorsoDb = require.resolve('../../db');
require.cache[percorsoDb] = {
  id: percorsoDb, filename: percorsoDb, loaded: true,
  exports: { prepare: (sql) => { throw new Error('query non prevista: ' + sql.slice(0, 80)); } },
};

const { invioDa, esitoInvio } = require('../../src/logica/admin/invii');
const ordini = require('../../src/logica/admin/ordini');
const articoli = require('../../src/logica/admin/articoli');
const idraulici = require('../../src/logica/admin/idraulici');
const banco = require('../../src/logica/admin/banco');
const corrieri = require('../../src/logica/admin/corrieri');
const ricerche = require('../../src/logica/admin/ricerche');
const { leggiPeriodo } = require('../../src/logica/admin/periodo');

const PERIODO = leggiPeriodo({ periodo: 'intervallo', da: '2026-07-14', a: '2026-07-15' });

// Un ordine con gli importi divisi (come quelli nati dal 17/10/2026): merce 64,50, materiale 78,69, consegna 12,87 (corriere 5 + servizio 6,45 IVA inclusa).
const IMPORTI = {
  totale_netto: 64.5, totale_finale: 70.95, contributo_raee: 0, costo_consegna: 5, iva: 0, servizio: 6.45,
  imponibile_app: 10.55, iva_app: 2.32, da_pagare_app: 12.87, imponibile_banco: 64.5, iva_banco: 14.19, materiale_banco: 78.69,
};
const BOREA_FEGINO = { banco_id: 2, banco_filiale: 'Banco Genova Fegino', banco_nome: 'BOREA SRL', ditta_id: 6, ditta_nome: 'BOREA SRL' };

// Una riga della query degli invii, con i campi che non interessano già vuoti.
const riga = (x) => ({
  richiesta_stato: 'ordinata', pagamento_stato: 'pagato', pagamento_metodo: 'stripe', pagamento_importo: null, creata_il: '2026-07-14T07:00:00Z',
  giorno: '2026-07-14', ora: 9, giorno_settimana: 2, di_prova: false, cliente_id: 1, cliente_nome: 'Rossi Impianti S.r.l.', cliente_username: 'rossi', cliente_piva: '',
  ordine_id: null, consegnato_il: null, ore_da_ordine: null, arrivo_promesso_il: null, conferma_id: null, risposto_da: null, corriere_stato: null,
  corriere_minuti: null, corriere_km: null, consegna_km: null, banco_id: null, corriere_id: null, corriere_account_nome: null, corriere_nome_scritto: null,
  min_banco: null, min_corriere: null, min_ritiro: null, min_consegna: null, min_totale: null, min_scarto_arrivo: null,
  ...x,
});

const RIGHE = [
  // R1: consegnato con un corriere dell'app: 2 + 1 + 10 + 20 = 33 minuti; promessi 12 minuti al banco, arrivato 3 minuti prima dell'orario promesso; 2,5 + 4,5 km
  riga({ richiesta_id: 1, ordine_id: 11, consegnato_il: '2026-07-14T07:33:00Z', ...IMPORTI, pagamento_importo: 12.87, conferma_id: 101, ...BOREA_FEGINO,
    corriere_id: 50, corriere_account_nome: 'Marco Bianchi', corriere_stato: 'preso', corriere_minuti: 12, corriere_km: '2.5', consegna_km: '4.5',
    min_banco: 2, min_corriere: 1, min_ritiro: 10, min_consegna: 20, min_totale: 33, min_scarto_arrivo: -3 }),
  // R2: consegnato con un corriere di WhatsApp (solo il nome), pagamento simulato di 0,50: 67 minuti in tutto, ritiro non segnato
  riga({ richiesta_id: 2, cliente_id: 2, cliente_nome: 'Rossi Impianti Srl', ordine_id: 12, consegnato_il: '2026-07-14T08:07:00Z', ...IMPORTI,
    pagamento_metodo: 'simulato', pagamento_importo: 0.5, di_prova: true, conferma_id: 102, ...BOREA_FEGINO, corriere_nome_scritto: 'Jordy', corriere_stato: 'preso',
    min_banco: 4, min_corriere: 3, min_totale: 67 }),
  // R3: ordine nato da 2 ore, non ancora consegnato: in corso (il corriere dell'app l'ha presa ma non ha ancora ritirato)
  riga({ richiesta_id: 3, cliente_id: 3, cliente_nome: 'pio', giorno: '2026-07-15', ora: 10, giorno_settimana: 3, ordine_id: 13, ore_da_ordine: 2, ...IMPORTI,
    pagamento_importo: 12.87, conferma_id: 103, ...BOREA_FEGINO, corriere_id: 50, corriere_account_nome: 'Marco Bianchi', corriere_stato: 'preso', min_banco: 1, min_corriere: 2 }),
  // R4: ordine nato da 30 ore e mai segnato consegnato
  riga({ richiesta_id: 4, giorno: '2026-07-15', ora: 10, giorno_settimana: 3, ordine_id: 14, ore_da_ordine: 30, ...IMPORTI, pagamento_importo: 12.87, conferma_id: 104, ...BOREA_FEGINO }),
  // R5: nessun banco ha accettato
  riga({ richiesta_id: 5, cliente_id: 3, cliente_nome: 'pio', richiesta_stato: 'nessuna_offerta', pagamento_stato: 'rimborsato' }),
  // R6: il banco di Staglieno ha accettato, nessun corriere in tempo
  riga({ richiesta_id: 6, richiesta_stato: 'nessuna_offerta', pagamento_stato: 'rimborsato', conferma_id: 106, corriere_stato: 'scaduto',
    banco_id: 181, banco_filiale: 'Banco Genova Staglieno', banco_nome: 'BOREA SRL', ditta_id: 6, ditta_nome: 'BOREA SRL' }),
  // R7: annullata dall'installatore prima di ogni conferma
  riga({ richiesta_id: 7, richiesta_stato: 'annullata', pagamento_stato: 'rimborsato' }),
  // R8: un banco aveva accettato, l'ordine è stato eliminato dal banco e il pagamento restituito
  riga({ richiesta_id: 8, richiesta_stato: 'annullata', pagamento_stato: 'rimborsato', conferma_id: 108, ...BOREA_FEGINO }),
  // R9: flusso di prima, senza pagamento: annullata dopo un'offerta
  riga({ richiesta_id: 9, richiesta_stato: 'annullata', pagamento_stato: null, pagamento_metodo: null, conferma_id: 109, ...BOREA_FEGINO }),
];
const INVII = RIGHE.map((r) => invioDa(r, 22, 10));

test('ogni invio ha un esito solo: consegnato, in corso, mai chiuso, nessun banco, scaduto, annullato, rimborsato', () => {
  assert.deepEqual(INVII.map((i) => i.esito), ['consegnato', 'consegnato', 'in_corso', 'mai_chiuso', 'nessun_banco', 'scaduto', 'annullato', 'rimborsato', 'annullato']);
  assert.equal(esitoInvio(riga({ richiesta_stato: 'in_attesa', pagamento_stato: 'pagato' })), 'in_corso', 'aspetta ancora un banco');
  assert.equal(esitoInvio(riga({ richiesta_stato: 'in_attesa', conferma_id: 1, corriere_stato: 'in_attesa' })), 'in_corso', 'aspetta ancora un corriere');
  // i tempi di un ordine non consegnato non entrano nelle medie
  assert.equal(INVII[2].tempi.totale, null);
  assert.equal(INVII[2].tempi.consegna, null);
  assert.equal(INVII[2].tempi.banco, 1);
  assert.equal(INVII[0].km, 7);
  assert.deepEqual(INVII[0].corriere, { chiave: 'id:50', nome: 'Marco Bianchi', account: true });
  assert.deepEqual(INVII[1].corriere, { chiave: 'nome:jordy', nome: 'Jordy', account: false });
});

test('gli importi sono quelli di pricing.importiOrdine: materiale, consegna incassata (anche un importo di prova) e calcolata, quota del corriere', () => {
  assert.deepEqual(INVII[0].importi, {
    materiale: 78.69, materiale_imponibile: 64.5, merce: 64.5, consegna_incassata: 12.87, consegna_calcolata: 12.87, consegna_imponibile: 10.55, servizio: 6.45, corriere: 5,
  });
  assert.equal(INVII[1].importi.consegna_incassata, 0.5, 'il pagamento simulato di prova');
  assert.equal(INVII[1].importi.consegna_calcolata, 12.87);
  assert.equal(INVII[4].importi, null, 'senza ordine niente importi');
});

test('Generale · Ordini: invii per esito, pagamenti mai diventati richiesta, conversione, tempi per fase, grafici e soldi', () => {
  const o = ordini.calcola(INVII, { rifiutati: 1, abbandonati: 2 }, PERIODO);
  assert.equal(o.invii.richieste, 9);
  assert.equal(o.invii.totale, 12);
  assert.deepEqual(Object.fromEntries(o.invii.per_esito.map((e) => [e.chiave, e.numero])), {
    consegnato: 2, in_corso: 1, mai_chiuso: 1, nessun_banco: 1, scaduto: 1, annullato: 2, rimborsato: 1,
  });
  assert.equal(o.invii.per_esito[0].percentuale, 22.2);
  assert.deepEqual(o.invii.pagamenti_non_completati.map((e) => e.numero), [1, 2]);
  assert.deepEqual(o.conversione, { richieste: 9, ordini: 4, percentuale: 44.4 });

  assert.deepEqual(o.tempi.consegna, { media: 50, mediana: 50, quanti: 2 });
  assert.deepEqual(o.tempi.fasi.map((f) => [f.chiave, f.media, f.quanti]), [['banco', 3, 2], ['corriere', 2, 2], ['ritiro', 10, 1], ['consegna', 20, 1]]);

  assert.deepEqual(o.per_giorno.map((g) => [g.giorno, g.invii, g.ordini, g.consegnati, g.minuti_medi]), [['2026-07-14', 7, 2, 2, 50], ['2026-07-15', 2, 2, 0, null]]);
  assert.equal(o.per_ora.length, 24);
  assert.deepEqual(o.per_ora[9], { ora: 9, invii: 7, ordini: 2, consegnati: 2, minuti_medi: 50, minuti_mediana: 50 });
  assert.equal(o.mappa.length, 7 * 24);
  assert.deepEqual(o.mappa.find((c) => c.giorno_settimana === 2 && c.ora === 9), { giorno_settimana: 2, ora: 9, invii: 7, consegnati: 2, minuti_medi: 50 });

  assert.deepEqual(o.soldi, {
    ordini: 4, materiale: 314.76, materiale_imponibile: 258, consegna_incassata: 39.11, consegna_calcolata: 51.48, consegna_imponibile: 42.2, servizio: 25.8,
    scontrino_medio: 78.69, consegna_media: 9.78,
  });
  // l'elenco degli ordini: dal più recente, con i tempi di ognuno
  assert.deepEqual(o.ordini.elenco.map((x) => x.ordine_id), [14, 13, 12, 11]);
  assert.equal(o.ordini.elenco[3].tempi.totale, 33);
  assert.equal(o.ordini.elenco[3].banco, 'BOREA SRL · Banco Genova Fegino');
  assert.equal(o.ordini.troncato, false);
});

test('«adesso»: la fase di quello che è in corso', () => {
  assert.equal(ordini.faseAdesso({ ordine_id: null, banco_accettato: false }), 'attesa_banco');
  assert.equal(ordini.faseAdesso({ ordine_id: null, banco_accettato: true }), 'attesa_corriere');
  assert.equal(ordini.faseAdesso({ ordine_id: 1, ritirato: false, corriere_id: 5 }), 'al_ritiro');
  assert.equal(ordini.faseAdesso({ ordine_id: 1, ritirato: true, corriere_id: 5 }), 'in_consegna');
  assert.equal(ordini.faseAdesso({ ordine_id: 1, ritirato: false, corriere_id: null, corriere_nome_scritto: null }), 'in_preparazione');
});

test('Generale · Articoli: classifiche per quantità, fatturato, marchio, categoria; andamento; mancanti; comprati insieme', () => {
  const r = (order_id, product_id, quantita, subtotale, marchio, categoria) => ({ order_id, product_id, codice: product_id ? 'C' + product_id : 'X9', nome: product_id ? 'Articolo ' + product_id : 'Articolo tolto', quantita, subtotale, marchio, categoria });
  const righe = [
    r(11, 1, 2, 20, 'Caleffi', 'Idraulica'), r(11, 2, 1, 50, 'Wavin', 'Idraulica'),
    r(12, 1, 3, 30, 'Caleffi', 'Idraulica'), r(12, 2, 1, 50, 'Wavin', 'Idraulica'),
    r(13, null, 10, 5, '', ''),
    r(14, 1, 1, 10, 'Caleffi', 'Idraulica'),
  ];
  const mancanti = [
    { product_id: 2, codice: 'C2', nome: 'Articolo 2', quantita_richiesta: 3, quantita_disponibile: 1 },
    { product_id: 2, codice: 'C2', nome: 'Articolo 2', quantita_richiesta: 2, quantita_disponibile: 1 },
  ];
  const a = articoli.calcola(INVII, righe, mancanti, PERIODO);
  assert.deepEqual(a.totale, { quantita: 18, fatturato: 165, ordini: 4, articoli: 3 });
  assert.deepEqual(a.per_quantita.map((x) => [x.codice, x.quantita]), [['X9', 10], ['C1', 6], ['C2', 2]]);
  assert.deepEqual(a.per_fatturato.map((x) => [x.codice, x.fatturato, x.ordini]), [['C2', 100, 2], ['C1', 60, 3], ['X9', 5, 1]]);
  assert.deepEqual(a.per_marchio.map((x) => [x.nome, x.fatturato, x.quantita]), [['Wavin', 100, 2], ['Caleffi', 60, 6], ['Senza marchio', 5, 10]]);
  assert.deepEqual(a.per_categoria.map((x) => [x.nome, x.fatturato]), [['Idraulica', 160], ['Senza categoria', 5]]);
  assert.deepEqual(a.andamento.giorni.map((g) => [g.giorno, g.quantita, g.fatturato]), [['2026-07-14', 7, 150], ['2026-07-15', 11, 15]]);
  assert.deepEqual(a.andamento.giorni[0].articoli.map((x) => [x.codice, x.quantita]), [['X9', 0], ['C1', 5], ['C2', 2]]);
  assert.deepEqual(a.mancanti, [{ prodotto_id: 2, codice: 'C2', nome: 'Articolo 2', volte: 2, quantita_mancante: 3 }]);
  assert.deepEqual(a.comprati_insieme, [{ a: { prodotto_id: 1, codice: 'C1', nome: 'Articolo 1' }, b: { prodotto_id: 2, codice: 'C2', nome: 'Articolo 2' }, ordini: 2 }]);
});

test('Idraulici: P.IVA pulita, ditte per P.IVA col nome dell\'account più recente, privati a parte, iscritti per settimana, chi riordina, chi è fermo', () => {
  assert.equal(idraulici.pivaPulita(' it 0234 5678911 '), '02345678911');
  assert.equal(idraulici.pivaPulita('00000000000'), '');
  assert.equal(idraulici.pivaPulita(''), '');
  assert.equal(idraulici.pivaPulita('IT-123'), '');
  assert.equal(idraulici.leggiGiorniFermi('45'), 45);
  assert.equal(idraulici.leggiGiorniFermi('0'), 30);
  assert.equal(idraulici.leggiGiorniFermi('abc'), 30);
  assert.equal(idraulici.lunediDi('2026-07-19'), '2026-07-13');
  assert.equal(idraulici.lunediDi('2026-07-13'), '2026-07-13');

  const account = (x) => ({
    attivo: 1, ordini_sempre: 0, ordini_sempre_veri: 0, primo_ordine_giorno: null, primo_ordine_vero_giorno: null, ultimo_ordine_il: null, ultimo_ordine_vero_il: null,
    giorni_da_ultimo: null, giorni_da_ultimo_vero: null, ...x,
  });
  const righe = [
    account({ id: 1, username: 'rossi', ragione_sociale: 'Rossi Impianti S.r.l.', partita_iva: 'IT 02345678911', iscritto_il: '2026-07-01T08:00:00Z', giorno_iscrizione: '2026-07-01',
      ordini_sempre: 3, ordini_sempre_veri: 3, primo_ordine_giorno: '2026-06-01', primo_ordine_vero_giorno: '2026-06-01', ultimo_ordine_il: '2026-07-15T08:00:00Z', ultimo_ordine_vero_il: '2026-07-15T08:00:00Z', giorni_da_ultimo: 1, giorni_da_ultimo_vero: 1 }),
    account({ id: 2, username: 'rossi2', ragione_sociale: 'Rossi Impianti Srl', partita_iva: '02345678911', iscritto_il: '2026-07-14T08:00:00Z', giorno_iscrizione: '2026-07-14',
      ordini_sempre: 1, primo_ordine_giorno: '2026-07-14', ultimo_ordine_il: '2026-07-14T08:00:00Z', giorni_da_ultimo: 1 }),
    account({ id: 3, username: 'pio', ragione_sociale: 'pio', partita_iva: '00000000000', iscritto_il: '2026-07-15T08:00:00Z', giorno_iscrizione: '2026-07-15',
      ordini_sempre: 1, ordini_sempre_veri: 1, primo_ordine_giorno: '2026-07-15', primo_ordine_vero_giorno: '2026-07-15', ultimo_ordine_il: '2026-07-15T08:00:00Z', ultimo_ordine_vero_il: '2026-07-15T08:00:00Z', giorni_da_ultimo: 0.5, giorni_da_ultimo_vero: 0.5 }),
    account({ id: 4, username: 'fermo', ragione_sociale: 'Ferma S.r.l.', partita_iva: '01234567890', iscritto_il: '2026-01-01T08:00:00Z', giorno_iscrizione: '2026-01-01',
      ordini_sempre: 2, ordini_sempre_veri: 2, primo_ordine_giorno: '2026-02-01', primo_ordine_vero_giorno: '2026-02-01', ultimo_ordine_il: '2026-03-01T08:00:00Z', ultimo_ordine_vero_il: '2026-03-01T08:00:00Z', giorni_da_ultimo: 136.4, giorni_da_ultimo_vero: 136.4 }),
  ];
  const i = idraulici.calcola(righe, INVII, PERIODO, 30);
  assert.deepEqual(i.totale, { ditte: 2, account: 4, account_senza_piva: 1, collaboratori: 0 });
  const rossi = i.ditte[0];
  assert.deepEqual(
    [rossi.chiave, rossi.nome, rossi.account, rossi.invii, rossi.ordini, rossi.consegnati, rossi.spesa_materiale, rossi.spesa_consegna, rossi.spesa, rossi.iscritta_il, rossi.ultimo_ordine_il, rossi.ordini_sempre],
    ['02345678911', 'Rossi Impianti Srl', 2, 7, 3, 2, 236.07, 26.24, 262.31, '2026-07-01T08:00:00Z', '2026-07-15T08:00:00Z', 4]
  );
  assert.equal(i.ditte[1].chiave, '01234567890');
  assert.equal(i.ditte[1].ordini, 0);
  assert.deepEqual([i.privati.nome, i.privati.account, i.privati.invii, i.privati.ordini], ['Senza partita IVA', 1, 2, 1]);
  assert.deepEqual(i.nuovi_iscritti, [{ settimana: '2026-07-13', account: 2 }]);
  assert.deepEqual(i.riordinano, { con_ordini: 2, riordinano: 1, percentuale: 50, gia_clienti_prima: 1 });
  assert.deepEqual(i.fermi, { giorni: 30, account: [{ id: 4, nome: 'Ferma S.r.l.', username: 'fermo', ditta: '01234567890', ultimo_ordine_il: '2026-03-01T08:00:00Z', giorni: 136, ordini_sempre: 2 }] });

  // «escludi ordini di prova»: contano gli ordini veri di sempre (rossi2 ha solo un ordine di prova)
  const senzaProva = idraulici.calcola(righe, INVII.filter((x) => !x.di_prova), { ...PERIODO, escludiProva: true }, 30);
  assert.equal(senzaProva.ditte[0].ordini_sempre, 3);
  assert.equal(senzaProva.ditte[0].ordini, 2);
});

test('Idraulici · collaboratori: la squadra e gli account figli si contano per ditta; i loro ordini sono già nei totali della ditta e in quelli generali', () => {
  const account = (x) => ({
    attivo: 1, ordini_sempre: 0, ordini_sempre_veri: 0, primo_ordine_giorno: null, primo_ordine_vero_giorno: null, ultimo_ordine_il: null, ultimo_ordine_vero_il: null,
    giorni_da_ultimo: null, giorni_da_ultimo_vero: null, iscritto_il: '2026-07-01T08:00:00Z', giorno_iscrizione: '2026-07-01', ...x,
  });
  const righe = [
    account({ id: 1, username: 'rossi', ragione_sociale: 'Rossi Impianti S.r.l.', partita_iva: '02345678911' }),
    // un account figlio di prima (non se ne creano più) e uno eliminato (non conta)
    account({ id: 2, username: 'rossi.figlio', ragione_sociale: 'Rossi Impianti S.r.l.', partita_iva: '02345678911', account_principale_id: 1 }),
    account({ id: 30, username: 'eliminato-30', ragione_sociale: 'Rossi Impianti S.r.l.', partita_iva: '02345678911', account_principale_id: 1, attivo: 0 }),
    account({ id: 4, username: 'bianchi', ragione_sociale: 'Bianchi Srl', partita_iva: '01234567890' }),
  ];
  const squadra = [
    { id: 7, impresa_id: 1, nome: 'Marco', cognome: 'Prova', username: 'marco' },
    { id: 8, impresa_id: 1, nome: 'Anna', cognome: 'Verdi', username: 'anna' },
    { id: 9, impresa_id: 4, nome: 'Luca', cognome: 'Neri', username: 'luca' },
  ];
  // gli ordini mandati da Marco e da Anna sono già sull'account dell'impresa (`cliente_id`): chi li ha mandati non cambia i totali, che sono quelli dell'account
  const con = idraulici.calcola(righe, INVII, PERIODO, 30, [], squadra);
  const [bianchi, rossi] = [...con.ditte].sort((a, b) => a.nome.localeCompare(b.nome));
  assert.deepEqual([bianchi.nome, bianchi.collaboratori], ['Bianchi Srl', 1]);
  assert.deepEqual([rossi.nome, rossi.collaboratori], ['Rossi Impianti S.r.l.', 3], 'due della squadra + un account figlio vivo');
  assert.deepEqual(con.totale, { ditte: 2, account: 4, account_senza_piva: 0, collaboratori: 4 });
  assert.deepEqual([rossi.invii, rossi.ordini], [7, 3], 'gli ordini del suo account, anche quelli mandati dalla squadra, sono tutti nel conto della ditta');
  // senza la tabella della squadra (database vecchio) nessun collaboratore
  assert.equal(idraulici.calcola(righe, INVII, PERIODO, 30).ditte.find((d) => d.chiave === '02345678911').collaboratori, 1);
});

test('Idraulici · ricerche: parole contate senza maiuscole, senza risultato, per account, ambito, elenco dalla più recente; senza tabella «non disponibile»', () => {
  // Come le dà la query: dalla più recente.
  const r = (id, utente, testo, risultati, extra = {}) => ({
    id, utente_id: utente, testo, risultati, troncato: 0, categoria: null, sottocategoria: null, marchio: null, origine: 'sito',
    categoria_nome: null, sottocategoria_nome: null, marchio_nome: null, creato_il: `2026-07-15T10:${String(id).padStart(2, '0')}:00Z`, ...extra,
  });
  const righe = [
    r(6, 2, 'Valvola  sfera', 4, { origine: 'app' }),
    r(5, 1, 'tubo multistrato', 0),
    r(4, 1, 'valvola sfera', 2, { categoria: 'idraulica', sottocategoria: 'valvole', categoria_nome: 'Idraulica', sottocategoria_nome: 'Valvole' }),
    r(3, 3, 'Tubo multistrato', 0),
    r(2, 1, 'caleffi', 7, { marchio: 'caleffi', troncato: 1 }),
    r(1, 1, 'valvola sfera', 3),
  ];
  const perId = new Map([
    [1, { id: 1, nome: 'Rossi Impianti S.r.l.', username: 'rossi', ditta: '02345678911' }],
    [2, { id: 2, nome: 'Rossi Impianti Srl', username: 'rossi2', ditta: '02345678911' }],
  ]);
  const c = ricerche.calcola(righe, perId, 3);
  assert.deepEqual(c.totale, { ricerche: 6, account: 3, senza_risultato: 2, percentuale_senza_risultato: 33.3, dal_sito: 5, dall_app: 1, troppe: false });
  assert.deepEqual(c.piu_cercate.map((x) => [x.testo, x.volte, x.account, x.senza_risultato, x.risultati]), [
    ['Valvola  sfera', 3, 2, 0, 4],
    ['tubo multistrato', 2, 2, 2, 0],
    ['caleffi', 1, 1, 0, 7],
  ]);
  assert.deepEqual(c.senza_risultato.map((x) => [x.testo, x.volte, x.account]), [['tubo multistrato', 2, 2]]);
  assert.deepEqual(c.per_account.map((x) => [x.id, x.nome, x.ricerche, x.senza_risultato, x.ultima_il]), [
    [1, 'Rossi Impianti S.r.l.', 4, 1, '2026-07-15T10:05:00Z'],
    [3, null, 1, 1, '2026-07-15T10:03:00Z'], // non è fra gli installatori conosciuti: resta, senza nome
    [2, 'Rossi Impianti Srl', 1, 0, '2026-07-15T10:06:00Z'],
  ].sort((x, y) => y[2] - x[2] || (x[4] < y[4] ? 1 : -1)));
  assert.deepEqual(c.elenco.map((x) => [x.id, x.testo, x.ambito, x.origine, x.account.nome]), [
    [6, 'Valvola  sfera', null, 'app', 'Rossi Impianti Srl'],
    [5, 'tubo multistrato', null, 'sito', 'Rossi Impianti S.r.l.'],
    [4, 'valvola sfera', 'Idraulica › Valvole', 'sito', 'Rossi Impianti S.r.l.'],
  ]);
  assert.equal(ricerche.ambitoDi(righe[4]), 'Marchio caleffi');
  assert.equal(ricerche.ambitoDi({ categoria: 'idraulica', categoria_nome: null }), 'idraulica');
  assert.equal(ricerche.calcola(righe.slice(4), perId).elenco[0].troncato, true);

  // Senza la tabella (null) la zona non fallisce: dice che le ricerche non sono disponibili.
  assert.deepEqual(ricerche.calcola(null), { disponibile: false, totale: null, piu_cercate: [], senza_risultato: [], per_account: [], elenco: [] });

  // Nella zona Idraulici: quante ricerche ha fatto ogni ditta, e il riassunto senza l'elenco.
  const account = (x) => ({ attivo: 1, ordini_sempre: 0, ordini_sempre_veri: 0, iscritto_il: '2026-07-01T08:00:00Z', giorno_iscrizione: '2026-07-01', ...x });
  const conti = idraulici.calcola(
    [account({ id: 1, username: 'rossi', ragione_sociale: 'Rossi Impianti S.r.l.', partita_iva: '02345678911' }), account({ id: 2, username: 'rossi2', ragione_sociale: 'Rossi Impianti Srl', partita_iva: '02345678911' })],
    [], PERIODO, 30, righe
  );
  assert.deepEqual([conti.ditte[0].ricerche, conti.ditte[0].ricerche_senza_risultato], [5, 1]);
  assert.equal(conti.ricerche.totale.ricerche, 6);
  assert.equal(conti.ricerche.elenco, undefined);
  assert.equal(conti.ricerche.piu_cercate[0].testo, 'Valvola  sfera');
  assert.equal(idraulici.calcola([], [], PERIODO, 30, null).ricerche.disponibile, false);
});

test('Banco: ogni risposta finisce in un modo solo; tempi di accettazione e preparazione per ditta, filiale, dipendente e ora', () => {
  const r = (x) => ({
    request_id: 1, distributor_id: 2, esito: 'scaduto', risposto_da: null, richiesta_stato: 'ordinata', banco_nome: 'BOREA SRL', filiale: 'Banco Genova Fegino', ditta_id: 6,
    ditta_nome: 'BOREA SRL', dipendente_nome: null, dipendente_username: null, ora: 9, altro_ha_accettato: false, ordine_id: null, min_accettazione: null, min_preparato: null, min_ritiro: null, ...x,
  });
  const STAGLIENO = { distributor_id: 181, filiale: 'Banco Genova Staglieno' };
  const CAMBIELLI = { distributor_id: 3, filiale: 'Banco Genova Campi', banco_nome: 'CAMBIELLI SPA', ditta_id: 7, ditta_nome: 'CAMBIELLI SPA' };
  const righe = [
    r({ id: 1, esito: 'confermato', risposto_da: 369, dipendente_nome: 'Fegino', ordine_id: 11, min_accettazione: '2', min_preparato: '5', min_ritiro: '12' }),
    r({ id: 2, ...STAGLIENO, altro_ha_accettato: true }), // un'altra filiale ha accettato prima: chiusa
    r({ id: 3, request_id: 5, ...CAMBIELLI, richiesta_stato: 'nessuna_offerta', ora: 15 }), // lasciata scadere
    r({ id: 4, request_id: 5, esito: 'non_disponibile', risposto_da: 369, dipendente_nome: 'Fegino', richiesta_stato: 'nessuna_offerta', ora: 15 }),
    r({ id: 5, request_id: 3, ...CAMBIELLI, esito: 'in_attesa', richiesta_stato: 'in_attesa' }),
    r({ id: 6, request_id: 9, ...CAMBIELLI, esito: 'in_attesa', richiesta_stato: 'annullata' }), // rimasta «in attesa» su una richiesta annullata
    r({ id: 7, request_id: 2, esito: 'confermato', ordine_id: 12, min_accettazione: '4', min_preparato: '15' }),
  ];
  assert.deepEqual(righe.map(banco.esitoRisposta), ['accettata', 'chiusa', 'scaduta', 'rifiutata', 'in_attesa', 'chiusa', 'accettata']);
  const b = banco.calcola(INVII, righe, PERIODO);
  assert.deepEqual(
    [b.totale.ricevute, b.totale.accettate, b.totale.rifiutate, b.totale.scadute, b.totale.chiuse, b.totale.in_attesa, b.totale.percentuale_accettate],
    [7, 2, 1, 1, 2, 1, 50]
  );
  assert.deepEqual(b.totale.accettazione, { media: 3, mediana: 3, quanti: 2 });
  assert.deepEqual(b.totale.preparazione, { media: 10, mediana: 10, quanti: 2 });
  assert.deepEqual(b.totale.fino_al_ritiro, { media: 12, mediana: 12, quanti: 1 });
  assert.equal(b.totale.fatturato, 157.38);
  assert.deepEqual(b.per_ditta.map((d) => [d.nome, d.filiali, d.ricevute, d.accettate, d.scadute, d.in_attesa]), [['BOREA SRL', 2, 4, 2, 0, 0], ['CAMBIELLI SPA', 1, 3, 0, 1, 1]]);
  assert.deepEqual(b.per_filiale.map((f) => [f.nome, f.ricevute, f.accettate, f.fatturato]), [['Banco Genova Campi', 3, 0, 0], ['Banco Genova Fegino', 3, 2, 157.38], ['Banco Genova Staglieno', 1, 0, 0]]);
  assert.deepEqual(b.per_dipendente.map((d) => [d.nome, d.accettate, d.rifiutate, d.accettazione.media]), [['Fegino', 1, 1, 2]]);
  assert.deepEqual([b.per_ora[9].ricevute, b.per_ora[9].accettazione.media, b.per_ora[15].ricevute, b.per_ora[15].scadute], [5, 3, 2, 1]);
});

test('Corrieri: per corriere (account o nome di WhatsApp) consegne, tempi, km, compenso, stima contro realtà; consegne senza corriere', () => {
  const c = corrieri.calcola(INVII, PERIODO);
  assert.deepEqual(c.per_corriere.map((x) => [x.nome, x.account, x.prese, x.consegnate, x.in_corso, x.km, x.compenso]), [
    ['Jordy', false, 1, 1, 0, 0, 5],
    ['Marco Bianchi', true, 2, 1, 1, 7, 5],
  ]);
  const marco = c.per_corriere[1];
  assert.deepEqual(marco.accettazione, { media: 1.5, mediana: 1.5, quanti: 2 });
  assert.deepEqual(marco.al_ritiro, { media: 10, mediana: 10, quanti: 1 });
  assert.deepEqual(marco.ritiro_consegna, { media: 20, mediana: 20, quanti: 1 });
  assert.deepEqual(marco.stima, { al_banco: { quanti: 1, promessi_medi: 12, reali_medi: 10, scarto_medio: -2 }, arrivo: { quanti: 1, scarto_medio: -3, in_orario: 1, in_ritardo: 0 } });
  assert.equal(c.totale.consegnate, 2);
  assert.equal(c.totale.compenso, 10);
  assert.deepEqual(c.senza_corriere, { numero: 1, elenco: [{ richiesta_id: 6, creata_il: '2026-07-14T07:00:00Z', cliente: 'Rossi Impianti S.r.l.', banco: 'BOREA SRL · Banco Genova Staglieno', di_prova: false }] });
  assert.equal(corrieri.statoCorriere({ ordine_id: null, corriere_disponibile: 1 }), 'libero');
  assert.equal(corrieri.statoCorriere({ ordine_id: 3, ritirato: true }), 'verso_cantiere');
  assert.equal(corrieri.statoCorriere({ ordine_id: null, corriere_disponibile: 0 }), 'non_disponibile');
});

test('i calcoli dell\'area admin solo leggono: nessuna scrittura nel database nei loro file', () => {
  const cartella = path.join(__dirname, '..', '..', 'src', 'logica', 'admin');
  for (const nome of ['periodo.js', 'numeri.js', 'invii.js', 'ordini.js', 'articoli.js', 'idraulici.js', 'banco.js', 'corrieri.js', 'ricerche.js']) {
    const testo = fs.readFileSync(path.join(cartella, nome), 'utf8');
    assert.doesNotMatch(testo, /\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|TRUNCATE|DROP|ALTER\s+TABLE|\.run\()/i, nome);
  }
});
