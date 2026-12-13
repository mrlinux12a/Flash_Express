// I calcoli dell'area admin (src/logica/admin/, docs/piano-admin.md «Fase 2») sulle query vere, su un Postgres VERO: il filtro del periodo in ora italiana (anche
// a cavallo della mezzanotte), gli esiti, i tempi di ogni fase con colonne con e senza fuso, «escludi ordini di prova», le zone e le rotte JSON /admin/api/…,
// le ricerche degli idraulici (il periodo e l'unione delle battute di src/logica/catalogo/ricerche.js), e che le letture non scrivano niente. I conti su righe finte stanno in test/admin/calcoli.test.js; qui conta che le query diano le righe giuste.
//
// Parte SOLO se TEST_DATABASE_URL punta a un database sul computer stesso il cui nome comincia per «prova_» (per esempio
// postgres://postgres:postgres@127.0.0.1:5432/prova_admin, con lo schema applicato: `DATABASE_URL=... node scripts/db/apply_schema_pg.js`). Altrimenti viene
// saltato, come in `npm test`. ATTENZIONE: all'inizio SVUOTA utenti, banchi, prodotti, richieste e ordini di quel database: mai su un database vero.
const test = require('node:test');
const assert = require('node:assert/strict');

const URL_PROVA = process.env.TEST_DATABASE_URL || '';

// Il database di prova sta sul computer stesso e si chiama prova_...: è l'unico che questo test accetta di svuotare.
function urlLocaleDiProva(url) {
  try {
    const u = new URL(url);
    return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && /^\/prova_[a-z0-9_]+$/.test(u.pathname);
  } catch (e) {
    return false;
  }
}

const motivoSalto = !URL_PROVA
  ? 'manca TEST_DATABASE_URL (prova su un Postgres locale, vedi l\'intestazione di questo file)'
  : !urlLocaleDiProva(URL_PROVA)
  ? 'TEST_DATABASE_URL non punta a un database «prova_...» sul computer stesso: per sicurezza non parto'
  : false;

if (motivoSalto) test('area admin su Postgres vero', { skip: motivoSalto }, () => {});
else eseguiProve();

function eseguiProve() {
  // Va scritto PRIMA di caricare i moduli, che leggono il database dall'ambiente. L'indirizzo admin è quello con cui la prova chiama il server.
  Object.assign(process.env, { DATABASE_URL: URL_PROVA, ADMIN_HOST: '127.0.0.1', LIMITE_RICHIESTE_DISATTIVATO: '1' });

  const express = require('express');
  const db = require('../../db');
  const periodo = require('../../src/logica/admin/periodo');
  const invii = require('../../src/logica/admin/invii');
  const ordini = require('../../src/logica/admin/ordini');
  const articoli = require('../../src/logica/admin/articoli');
  const idraulici = require('../../src/logica/admin/idraulici');
  const banco = require('../../src/logica/admin/banco');
  const corrieri = require('../../src/logica/admin/corrieri');
  const registroRicerche = require('../../src/logica/catalogo/ricerche');

  // Il periodo delle prove: 14 e 15 luglio 2026 (ora legale: Roma = UTC + 2).
  const PERIODO = periodo.leggiPeriodo({ periodo: 'intervallo', da: '2026-07-14', a: '2026-07-15' });
  const SENZA_PROVA = periodo.leggiPeriodo({ periodo: 'intervallo', da: '2026-07-14', a: '2026-07-15', escludi_prova: '1' });

  // Le query che passano da db.prepare mentre girano i calcoli: nessuna deve scrivere.
  const viste = [];
  let registra = false;
  const prepareVero = db.prepare.bind(db);
  db.prepare = (sql) => {
    if (registra) viste.push(sql.replace(/\s+/g, ' ').trim());
    return prepareVero(sql);
  };

  const id = {};
  let server;
  let base;
  let sessioneFinta = null; // l'utente collegato per le rotte (null = nessuno)

  // Una riga nuova; ritorna il suo id.
  const inserisci = async (sql, ...p) => (await db.prepare(sql + ' RETURNING id').get(...p)).id;

  test.before(async () => {
    await db.prepare('TRUNCATE TABLE users, distributors, ditte, products, brands, macro_categorie, requests, orders, stripe_pagamenti RESTART IDENTITY CASCADE').run();

    await db.prepare(`INSERT INTO brands (slug, nome) VALUES ('caleffi', 'Caleffi')`).run();
    await db.prepare(`INSERT INTO macro_categorie (slug, nome) VALUES ('idraulica', 'Idraulica')`).run();
    id.p1 = await inserisci(`INSERT INTO products (codice, nome, macro_slug, brand_slug, prezzo_listino) VALUES ('C1', 'Valvola', 'idraulica', 'caleffi', 10)`);
    id.p2 = await inserisci(`INSERT INTO products (codice, nome, macro_slug, prezzo_listino) VALUES ('C2', 'Raccordo', 'idraulica', 50)`);

    id.borea = await inserisci(`INSERT INTO ditte (nome) VALUES ('BOREA SRL')`);
    id.cambielli = await inserisci(`INSERT INTO ditte (nome) VALUES ('CAMBIELLI SPA')`);
    id.fegino = await inserisci(`INSERT INTO distributors (nome, filiale, zona, ditta_id) VALUES ('BOREA SRL', 'Banco Genova Fegino', 'Genova', ?)`, id.borea);
    id.campi = await inserisci(`INSERT INTO distributors (nome, filiale, zona, ditta_id) VALUES ('CAMBIELLI SPA', 'Banco Genova Campi', 'Genova', ?)`, id.cambielli);

    const utente = (username, ruolo, ragione, extra = '') =>
      inserisci(`INSERT INTO users (username, ruolo, password_hash, ragione_sociale, creato_il${extra ? ', ' + extra.split('=')[0] : ''}) VALUES (?, ?, 'x', ?, '2026-07-01 08:00:00'${extra ? ', ?' : ''})`,
        ...[username, ruolo, ragione].concat(extra ? [extra.split('=')[1]] : []));
    id.a = await utente('rossi', 'cliente', 'Rossi Impianti S.r.l.', 'partita_iva=IT02345678911');
    id.b = await utente('rossi2', 'cliente', 'Rossi Impianti Srl', 'partita_iva=02345678911');
    id.c = await utente('pio', 'cliente', 'pio', 'partita_iva=00000000000');
    await db.prepare(`UPDATE users SET creato_il = '2026-07-14 09:00:00' WHERE id = ?`).run(id.b);
    id.dip = await utente('fegino', 'distributore', 'Borea Fegino', 'nome=Mario');
    await db.prepare('UPDATE users SET distributor_id = ? WHERE id = ?').run(id.fegino, id.dip);
    id.marco = await utente('marco@example.com', 'corriere', 'Marco Bianchi', 'nome=Marco');
    await db.prepare(`UPDATE users SET cognome = 'Bianchi', corriere_disponibile = 1 WHERE id = ?`).run(id.marco);
    id.luca = await utente('luca@example.com', 'corriere', 'Luca Neri', 'nome=Luca');

    const richiesta = (cliente, creato, stato, pagamentoStato, metodo, importo = null) =>
      inserisci(`INSERT INTO requests (cliente_id, zona, stato, creato_il, scade_il, pagamento_stato, pagamento_metodo, pagamento_importo)
                 VALUES (?, 'Genova', ?, ?::timestamp, ?::timestamp + INTERVAL '10 minutes', ?, ?, ?)`, cliente, stato, creato, creato, pagamentoStato, metodo, importo);
    const risposta = (richiestaId, banco, esito, risposto, extra = {}) =>
      inserisci(`INSERT INTO request_responses (request_id, distributor_id, esito, risposto_il, risposto_da, corriere_stato, corriere_preso_il, corriere_minuti, corriere_km, consegna_km, corriere_id)
                 VALUES (?, ?, ?, ?::timestamp, ?, ?, ?::timestamptz, ?, ?, ?, ?)`,
        richiestaId, banco, esito, risposto, extra.da || null, extra.corriereStato || null, extra.preso || null, extra.minuti || null, extra.kmBanco || null, extra.kmCantiere || null, extra.corriere || null);

    // R1: 13 luglio 22:30 UTC = 14 luglio 00:30 a Roma: nel periodo. Banco 2 min, corriere 1, ritiro 10, consegna 20: 33 minuti; arriva 3 minuti prima del promesso.
    id.r1 = await richiesta(id.a, '2026-07-13 22:30:00', 'ordinata', 'pagato', 'stripe', 12.87);
    await risposta(id.r1, id.fegino, 'confermato', '2026-07-13 22:32:00', { da: id.dip, corriereStato: 'preso', preso: '2026-07-13 22:33:00+00', minuti: 12, kmBanco: 2.5, kmCantiere: 4.5, corriere: id.marco });
    await risposta(id.r1, id.campi, 'scaduto', '2026-07-13 22:33:30');
    id.o1 = await inserisci(
      `INSERT INTO orders (cliente_id, stato, modalita, totale_netto, totale_finale, creato_il, in_evasione_il, request_id, distributor_id, costo_consegna, servizio, imponibile_app, iva_app,
                           da_pagare_app, imponibile_banco, iva_banco, materiale_banco, corriere_id, corriere_minuti, corriere_risposto_il, corriere_arrivo_il, ritirato_il, consegnato_il)
       VALUES (?, 'in_evasione', 'consegna_esterna', 64.5, 70.95, '2026-07-13 22:33:30', '2026-07-13 22:38:00', ?, ?, 5, 6.45, 10.55, 2.32, 12.87, 64.5, 14.19, 78.69, ?, 12,
               '2026-07-13 22:33:00+00', '2026-07-13 23:06:00+00', '2026-07-13 22:43:00+00', '2026-07-13 23:03:00')`,
      id.a, id.r1, id.fegino, id.marco
    );
    await db.prepare('UPDATE requests SET order_id = ? WHERE id = ?').run(id.o1, id.r1);
    await db.prepare(`INSERT INTO order_items (order_id, product_id, codice_snapshot, nome_snapshot, quantita, prezzo_listino_snapshot, sconto_pct_snapshot, prezzo_netto_unitario, subtotale)
                      VALUES (?, ?, 'C1', 'Valvola', 2, 10, 0, 10, 20), (?, ?, 'C2', 'Raccordo', 1, 50, 0, 50, 50)`).run(id.o1, id.p1, id.o1, id.p2);
    await db.prepare(`INSERT INTO stripe_pagamenti (cliente_id, modo, stato, importo_cent, request_id) VALUES (?, 'live', 'incassato', 1287, ?)`).run(id.a, id.r1);

    // R2: 13 luglio 21:59 UTC = 23:59 a Roma del 13: fuori dal periodo.
    await richiesta(id.a, '2026-07-13 21:59:00', 'nessuna_offerta', 'rimborsato', 'stripe');
    // R3: 15 luglio 21:59 UTC = 23:59 a Roma: dentro, all'ultimo minuto. Pagamento simulato (di prova). Nessun banco accetta: Fegino rifiuta, Campi lascia scadere.
    id.r3 = await richiesta(id.b, '2026-07-15 21:59:00', 'nessuna_offerta', 'rimborsato', 'simulato', 0.5);
    await risposta(id.r3, id.fegino, 'non_disponibile', '2026-07-15 22:01:00', { da: id.dip });
    await risposta(id.r3, id.campi, 'scaduto', '2026-07-15 22:09:00');
    // R4: 15 luglio 22:00 UTC = 16 luglio 00:00 a Roma: fuori.
    await richiesta(id.a, '2026-07-15 22:00:00', 'nessuna_offerta', null, null);
    // R5: il banco aveva accettato (4 min), poi ha eliminato l'ordine: pagamento restituito.
    id.r5 = await richiesta(id.c, '2026-07-15 08:00:00', 'annullata', 'rimborsato', 'stripe', 12.87);
    await risposta(id.r5, id.fegino, 'confermato', '2026-07-15 08:04:00', { da: id.dip, corriereStato: 'preso' });
    // R6: Fegino accetta in 1 minuto, nessun corriere in tempo.
    id.r6 = await richiesta(id.a, '2026-07-14 10:00:00', 'nessuna_offerta', 'rimborsato', 'stripe', 12.87);
    await risposta(id.r6, id.fegino, 'confermato', '2026-07-14 10:01:00', { corriereStato: 'scaduto' });

    // Pagamenti mai diventati richiesta: uno di prova lasciato a metà, uno vero respinto, uno fuori dal periodo.
    await db.prepare(`INSERT INTO stripe_pagamenti (cliente_id, modo, stato, importo_cent, creato_il) VALUES (?, 'test', 'scaduto', 1287, '2026-07-14 12:00:00')`).run(id.a);
    await db.prepare(`INSERT INTO stripe_pagamenti (cliente_id, modo, stato, importo_cent, motivo, creato_il) VALUES (?, 'live', 'rilasciato', 1287, 'respinto', '2026-07-15 12:00:00')`).run(id.a);
    await db.prepare(`INSERT INTO stripe_pagamenti (cliente_id, modo, stato, importo_cent, creato_il) VALUES (?, 'live', 'scaduto', 1287, '2026-07-16 12:00:00')`).run(id.a);

    // Adesso: una richiesta che aspetta un banco (5 minuti fa) e un ordine di 10 minuti fa che Marco va a ritirare.
    id.r7 = await inserisci(`INSERT INTO requests (cliente_id, zona, stato, creato_il, scade_il) VALUES (?, 'Genova', 'in_attesa', (NOW() AT TIME ZONE 'UTC') - INTERVAL '5 minutes', (NOW() AT TIME ZONE 'UTC') + INTERVAL '5 minutes')`, id.a);
    id.r8 = await inserisci(`INSERT INTO requests (cliente_id, zona, stato, creato_il, scade_il) VALUES (?, 'Genova', 'ordinata', (NOW() AT TIME ZONE 'UTC') - INTERVAL '12 minutes', NOW() AT TIME ZONE 'UTC')`, id.c);
    await risposta(id.r8, id.fegino, 'confermato', null, { corriereStato: 'preso', corriere: id.marco });
    id.o8 = await inserisci(`INSERT INTO orders (cliente_id, modalita, totale_netto, totale_finale, creato_il, request_id, distributor_id, corriere_id)
                             VALUES (?, 'consegna_esterna', 10, 11, (NOW() AT TIME ZONE 'UTC') - INTERVAL '10 minutes', ?, ?, ?)`, id.c, id.r8, id.fegino, id.marco);

    // Ricerche: la prima alle 00:30 del 14 a Roma (dentro), una alle 23:59 del 15 (dentro), due appena fuori (23:59 del 13, 00:00 del 16).
    await db.prepare(`INSERT INTO sottocategorie (macro_slug, slug, nome) VALUES ('idraulica', 'valvole', 'Valvole') ON CONFLICT DO NOTHING`).run();
    const ricerca = (utente, testo, risultati, quando, extra = '') =>
      inserisci(`INSERT INTO ricerche (utente_id, testo, risultati, creato_il, aggiornato_il${extra ? ', categoria, sottocategoria' : ''})
                 VALUES (?, ?, ?, ?::timestamptz, ?::timestamptz${extra ? ", 'idraulica', 'valvole'" : ''})`, utente, testo, risultati, quando, quando);
    id.s1 = await ricerca(id.a, 'valvola sfera', 3, '2026-07-13 22:30:00+00', 'ambito');
    await ricerca(id.a, 'fuori prima', 1, '2026-07-13 21:59:00+00');
    id.s2 = await ricerca(id.a, 'Valvola sfera', 5, '2026-07-14 09:00:00+00');
    id.s3 = await ricerca(id.b, 'tubo multistrato', 0, '2026-07-15 21:59:00+00');
    await ricerca(id.b, 'fuori dopo', 1, '2026-07-15 22:00:00+00');

    // Le rotte dell'area admin, con una sessione finta (il login vero è provato in test/sito/admin.test.js).
    const app = express();
    app.use((req, res, next) => { req.session = { user: sessioneFinta }; next(); });
    app.use(require('../../src/routes/admin'));
    app.use((err, req, res, next) => res.status(500).json({ errore: err.message })); // eslint-disable-line no-unused-vars
    await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
    base = 'http://127.0.0.1:' + server.address().port;
    registra = true;
  });

  test.after(async () => {
    if (server) await new Promise((r) => server.close(r));
  });

  test('gli invii del periodo: le richieste dalle 00:00 del primo giorno alle 24:00 dell\'ultimo, in ora italiana', async () => {
    const elenco = await invii.invii(PERIODO);
    assert.deepEqual(elenco.map((i) => i.richiesta_id).sort((x, y) => x - y), [id.r1, id.r3, id.r5, id.r6]);
    const r1 = elenco.find((i) => i.richiesta_id === id.r1);
    assert.deepEqual([r1.giorno, r1.ora, r1.giorno_settimana, r1.creata_il, r1.consegnato_il], ['2026-07-14', 0, 2, '2026-07-13T22:30:00Z', '2026-07-13T23:03:00Z']);
    const r3 = elenco.find((i) => i.richiesta_id === id.r3);
    assert.deepEqual([r3.giorno, r3.ora, r3.di_prova], ['2026-07-15', 23, true]);
    assert.deepEqual(Object.fromEntries(elenco.map((i) => [i.richiesta_id, i.esito])), { [id.r1]: 'consegnato', [id.r3]: 'nessun_banco', [id.r5]: 'rimborsato', [id.r6]: 'scaduto' });
    // tempi con colonne con e senza fuso mescolate: 2 + 1 + 10 + 20 = 33, arrivo 3 minuti prima del promesso
    assert.deepEqual(r1.tempi, { banco: 2, corriere: 1, ritiro: 10, consegna: 20, totale: 33 });
    assert.equal(r1.stima.scarto_arrivo, -3);
    assert.equal(r1.stima.al_banco_promessi, 12);
    assert.equal(r1.km, 7);
    assert.deepEqual(r1.corriere, { chiave: 'id:' + id.marco, nome: 'Marco Bianchi', account: true });
    assert.equal(r1.banco.ditta, 'BOREA SRL');
    assert.equal(r1.importi.materiale, 78.69);
    assert.equal(r1.importi.consegna_incassata, 12.87);
    // «escludi ordini di prova» toglie la richiesta pagata col pagamento simulato
    assert.deepEqual((await invii.invii(SENZA_PROVA)).map((i) => i.richiesta_id).sort((x, y) => x - y), [id.r1, id.r5, id.r6]);
    assert.deepEqual(await invii.pagamentiNonCompletati(PERIODO), { rifiutati: 1, abbandonati: 1 });
    assert.deepEqual(await invii.pagamentiNonCompletati(SENZA_PROVA), { rifiutati: 1, abbandonati: 0 });
  });

  test('Generale: ordini e articoli sulle query vere', async () => {
    const o = await ordini.riepilogo(PERIODO);
    assert.equal(o.invii.richieste, 4);
    assert.equal(o.invii.totale, 6);
    assert.deepEqual(o.tempi.consegna, { media: 33, mediana: 33, quanti: 1 });
    assert.deepEqual(o.per_giorno.map((g) => [g.giorno, g.invii]), [['2026-07-14', 2], ['2026-07-15', 2]]);
    assert.equal(o.per_ora[0].invii, 1);
    assert.equal(o.per_ora[23].invii, 1);
    assert.equal(o.soldi.materiale, 78.69);
    assert.equal(o.ordini.elenco[0].ordine_id, id.o1);

    const a = await articoli.riepilogo(PERIODO);
    assert.deepEqual(a.totale, { quantita: 3, fatturato: 70, ordini: 1, articoli: 2 });
    assert.deepEqual(a.per_marchio.map((m) => [m.nome, m.fatturato]), [['Senza marchio', 50], ['Caleffi', 20]]);
    assert.deepEqual(a.per_categoria.map((m) => [m.nome, m.fatturato]), [['Idraulica', 70]]);
  });

  test('«adesso»: richiesta che aspetta un banco e ordine con il corriere verso il banco; i corrieri liberi, occupati, non disponibili', async () => {
    const ora = await ordini.adesso();
    assert.deepEqual(ora.elenco.map((x) => [x.richiesta_id, x.fase]), [[id.r8, 'al_ritiro'], [id.r7, 'attesa_banco']]);
    assert.equal(ora.elenco[0].corriere, 'Marco Bianchi');
    assert.ok(ora.elenco[1].da_minuti >= 4.9 && ora.elenco[1].da_minuti < 7, 'da circa 5 minuti: ' + ora.elenco[1].da_minuti);
    const c = await corrieri.adesso();
    assert.deepEqual(c.corrieri.map((x) => [x.nome, x.stato]), [['Marco Bianchi', 'verso_banco'], ['Luca', 'non_disponibile']]);
    assert.deepEqual([c.disponibili, c.liberi, c.in_consegna], [1, 0, 1]);
  });

  test('Idraulici, Banco e Corrieri sulle query vere', async () => {
    const i = await idraulici.riepilogo(PERIODO);
    assert.deepEqual(i.ditte.map((d) => [d.chiave, d.nome, d.account, d.ordini]), [['02345678911', 'Rossi Impianti Srl', 2, 1]]);
    assert.deepEqual([i.privati.account, i.privati.invii], [1, 1]);
    assert.deepEqual(i.nuovi_iscritti, [{ settimana: '2026-07-13', account: 1 }]);
    const ditta = await idraulici.ditta('02345678911', PERIODO);
    assert.deepEqual(ditta.account.map((x) => [x.username, x.ordini]), [['rossi', 1], ['rossi2', 0]]);
    assert.deepEqual(ditta.articoli.map((x) => [x.codice, x.quantita]), [['C1', 2], ['C2', 1]]);
    assert.equal(await idraulici.ditta('99999999999', PERIODO), null);

    const b = await banco.riepilogo(PERIODO);
    assert.deepEqual(Object.fromEntries(b.esiti.map((e) => [e.chiave, e.numero])), { accettata: 3, rifiutata: 1, scaduta: 1, chiusa: 1, in_attesa: 0 });
    assert.deepEqual(b.totale.accettazione, { media: 2.3, mediana: 2, quanti: 3 });
    assert.deepEqual(b.totale.preparazione, { media: 6, mediana: 6, quanti: 1 });
    assert.deepEqual(b.totale.fino_al_ritiro, { media: 11, mediana: 11, quanti: 1 });
    assert.deepEqual(b.per_dipendente.map((d) => [d.nome, d.accettate, d.rifiutate]), [['Mario', 2, 1]]);
    assert.deepEqual(b.per_filiale.map((f) => [f.nome, f.ricevute, f.fatturato]), [['Banco Genova Fegino', 4, 78.69], ['Banco Genova Campi', 2, 0]]);

    const c = await corrieri.riepilogo(PERIODO);
    assert.deepEqual(c.per_corriere.map((x) => [x.nome, x.consegnate, x.km, x.compenso]), [['Marco Bianchi', 1, 7, 5]]);
    assert.deepEqual(c.per_corriere[0].stima.al_banco, { quanti: 1, promessi_medi: 12, reali_medi: 10, scarto_medio: -2 });
    assert.deepEqual(c.senza_corriere.elenco.map((x) => x.richiesta_id), [id.r6]);
  });

  test('Idraulici · ricerche: solo quelle del periodo in ora italiana, con l\'ambito per nome, per ditta e per account', async () => {
    const r = await idraulici.ricerche(PERIODO);
    assert.deepEqual(r.elenco.map((x) => x.id), [id.s3, id.s2, id.s1]);
    assert.deepEqual(r.elenco.map((x) => x.ambito), [null, null, 'Idraulica › Valvole']);
    assert.deepEqual(r.piu_cercate.map((x) => [x.testo, x.volte]), [['Valvola sfera', 2], ['tubo multistrato', 1]]);
    assert.deepEqual(r.senza_risultato.map((x) => x.testo), ['tubo multistrato']);
    assert.equal(r.elenco[0].il, '2026-07-15T21:59:00Z');
    assert.deepEqual((await idraulici.ricerche(PERIODO, { account: id.a })).elenco.map((x) => x.id), [id.s2, id.s1]);
    assert.equal((await idraulici.ricerche(PERIODO, { ditta: 'privati' })).totale.ricerche, 0);
    assert.equal(await idraulici.ricerche(PERIODO, { account: id.dip }), null); // non è un installatore
    const i = await idraulici.riepilogo(PERIODO);
    assert.deepEqual([i.ditte[0].ricerche, i.ditte[0].ricerche_senza_risultato, i.ricerche.totale.ricerche], [3, 1, 3]);
    const ditta = await idraulici.ditta('02345678911', PERIODO);
    assert.deepEqual(ditta.account.map((x) => [x.username, x.ricerche, x.ultime_ricerche.length]), [['rossi', 2, 2], ['rossi2', 1, 1]]);
    assert.equal(ditta.ricerche.elenco.length, 3);
  });

  test('le rotte /admin/api/…: solo titolari collegati con la password già cambiata, JSON uguale ai calcoli, 404 per una ditta o un indirizzo che non c\'è', async () => {
    const chiedi = async (percorso) => {
      const r = await fetch(base + percorso);
      return { status: r.status, json: await r.json() };
    };
    const q = '?periodo=intervallo&da=2026-07-14&a=2026-07-15';
    sessioneFinta = null;
    assert.equal((await chiedi('/admin/api/ordini' + q)).status, 401);
    sessioneFinta = { id: 1, ruolo: 'cliente' };
    assert.equal((await chiedi('/admin/api/ordini' + q)).status, 403);
    sessioneFinta = { id: 900, ruolo: 'admin', deve_cambiare_password: true };
    assert.equal((await chiedi('/admin/api/ordini' + q)).status, 403);

    sessioneFinta = { id: 900, ruolo: 'admin', deve_cambiare_password: false };
    const o = await chiedi('/admin/api/ordini' + q);
    assert.equal(o.status, 200);
    assert.deepEqual(o.json, JSON.parse(JSON.stringify(await ordini.riepilogo(PERIODO))));
    assert.equal((await chiedi('/admin/api/ordini' + q + '&escludi_prova=1')).json.invii.richieste, 3);
    for (const zona of ['adesso', 'articoli', 'idraulici', 'banco', 'corrieri', 'idraulici/02345678911', 'idraulici/privati']) {
      const r = await chiedi('/admin/api/' + zona + q);
      assert.equal(r.status, 200, zona);
    }
    assert.equal((await chiedi('/admin/api/idraulici/99999999999' + q)).status, 404);
    assert.equal((await chiedi('/admin/api/idraulici/' + encodeURIComponent("1' OR 1=1--") + q)).status, 404);
    assert.equal((await chiedi('/admin/api/non-esiste')).status, 404);

    const tutte = await chiedi('/admin/api/ricerche' + q);
    assert.equal(tutte.status, 200);
    assert.deepEqual(tutte.json, JSON.parse(JSON.stringify(await idraulici.ricerche(PERIODO))));
    assert.equal((await chiedi('/admin/api/ricerche' + q + '&account=' + id.b)).json.totale.ricerche, 1);
    assert.equal((await chiedi('/admin/api/ricerche' + q + '&ditta=IT02345678911')).json.totale.ricerche, 3);
    for (const filtro of ['&account=999999', '&account=abc', '&account=' + id.dip, '&ditta=99999999999', '&ditta=' + encodeURIComponent("1' OR 1=1--")]) {
      assert.equal((await chiedi('/admin/api/ricerche' + q + filtro)).status, 404, filtro);
    }
    sessioneFinta = { id: 1, ruolo: 'cliente' };
    assert.equal((await chiedi('/admin/api/ricerche' + q)).status, 403);
  });

  test('il registro delle ricerche: le battute di chi scrive diventano una riga; un\'altra parola, un altro ambito, l\'app o una pausa lunga ne fanno una nuova', async () => {
    // Questa prova scrive (è il registro, non l'area admin): le sue query non vanno nel controllo «solo letture» qui sotto.
    registra = false;
    try {
      const ultime = async () => (await db.prepare('SELECT testo, risultati, troncato, origine, categoria FROM ricerche WHERE utente_id = ? ORDER BY id').all(id.c));
      const salva = (q, n, extra = {}) => registroRicerche.registra({ utenteId: id.c, q, risultati: n, ...extra });
      for (const q of ['va', 'valv', 'Valvola', 'valvola sf', 'valvola sfera', 'valvola s']) assert.equal(await salva(q, 4), true);
      assert.deepEqual(await ultime(), [{ testo: 'valvola s', risultati: 4, troncato: 0, origine: 'sito', categoria: null }]);

      await salva('raccordo', 0); // non allunga né accorcia: nuova
      await salva('raccordo', 2, { ambito: { categoria: 'idraulica' } }); // altro ambito: nuova
      await salva('raccordo ottone', 1, { ambito: { categoria: 'idraulica' } }); // allunga quella dell'ambito: si aggiorna
      await salva('raccordo ottone', 0, { origine: 'app' }); // dall'app: nuova
      await db.prepare(`UPDATE ricerche SET aggiornato_il = NOW() - INTERVAL '2 minutes' WHERE id = (SELECT MAX(id) FROM ricerche WHERE utente_id = ?)`).run(id.c);
      await salva('raccordo ottone 3/4', 0, { origine: 'app' }); // allunga, ma dopo una pausa lunga: nuova
      assert.deepEqual((await ultime()).map((x) => [x.testo, x.risultati, x.origine, x.categoria]), [
        ['valvola s', 4, 'sito', null],
        ['raccordo', 0, 'sito', null],
        ['raccordo ottone', 1, 'sito', 'idraulica'],
        ['raccordo ottone', 0, 'app', null],
        ['raccordo ottone 3/4', 0, 'app', null],
      ]);
      // Uno che cerca solo «%» o «_» non unisce per sbaglio: il confronto è sulle lettere vere, non un LIKE.
      await salva('%%', 0);
      assert.equal((await ultime()).length, 6);
    } finally {
      await db.prepare('DELETE FROM ricerche WHERE utente_id = ?').run(id.c);
      registra = true;
    }
  });

  test('i calcoli e le rotte hanno solo letto: nessuna query di scrittura', () => {
    assert.ok(viste.length > 10, 'le query sono state registrate');
    for (const s of viste) assert.match(s, /^(SELECT|WITH)\b/i, s.slice(0, 120));
    for (const s of viste) assert.doesNotMatch(s, /\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i, s.slice(0, 120));
  });
}
