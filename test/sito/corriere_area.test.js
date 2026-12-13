// L'area del corriere sul sito (docs/piano-corrieri-web.md, «Fase 2»): le schede Richieste, In corso, Storico e Profilo, il dettaglio, il riepilogo e le azioni
// JSON sotto /corriere/api/…. Il server vero con il DB finto (test/sito/_aiuti/server_finto.js); la logica dei corrieri (src/logica/corrieri/consegne.js, provata
// a parte in test/corrieri/) qui è sostituita da finti che registrano cosa ricevono, così si prova solo lo strato HTTP: accesso per ruolo, pagine, codici d'errore.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const aiuti = require('./_aiuti/server_finto');

aiuti.avvia(38491);
const { biscotti, chiedi, form, utenteCorriere, banco } = aiuti;
const consegne = require(path.join(aiuti.radice, 'src/logica/corrieri/consegne.js'));
const { ErroreCorriere } = consegne;
const guadagni = require(path.join(aiuti.radice, 'src/logica/corrieri/guadagni.js'));
guadagni.guadagni = async () => ({ a_consegna: 2.5, totale: { consegne: 21, euro: 52.5 }, oggi: { consegne: 1, euro: 2.5 }, settimana: { consegne: 4, euro: 10 }, mese: { consegne: 9, euro: 22.5 } });

// ---- I finti della logica: ogni prova li imposta; `chiamate` dice con che argomenti sono stati usati. ----
const chiamate = [];
const finto = (nome, fn) => {
  consegne[nome] = async (...a) => {
    chiamate.push({ nome, a });
    return fn(...a);
  };
};

const SCHEDA = { id: 41, fa_secondi: 130, ritiro: { ditta: 'BOREA', zona: 'Fegino' }, consegna: { zona: 'Sestri Ponente' }, tempo_totale_min: 34, km_totali: 12.4 };
const DETTAGLIO = {
  id: 41, fa_secondi: 130, tempo_totale_min: 34, km_totali: 12.4, alla_sede: { minuti: 12, km: 5.1 }, al_cantiere: { minuti: 22, km: 7.3 },
  banco: { ditta: 'BOREA', filiale: 'Fegino', nome: 'Borea Fegino', indirizzo: 'Via Fegino 3, 16161 Genova', telefono: '010 123456', orari: { aperto: true, oggi: ['7:30 – 12:30'], testo: 'Banco aperto 7:30 – 12:30', chiude_alle: '12:30' } },
  cantiere: { installatore: 'Rossi Impianti', indirizzo: 'Via Merano 10, 16154 Genova', zona: 'Genova', note: 'Citofonare cantiere' },
  mappe: { al_banco: 'https://www.google.com/maps/dir/?api=1&destination=44.4,8.9', al_cantiere: 'https://www.google.com/maps/dir/?api=1&origin=a&destination=b', percorso: '' },
};
const consegnaFase = (fase) => ({
  ordine_id: 77, codice: '#77', fase, accettata_il: null, ritirato_il: null, ritirato_alle: fase === 2 ? '10:05' : null,
  banco: { ...DETTAGLIO.banco }, cantiere: { installatore: 'Rossi Impianti', indirizzo: 'Via Merano 10, 16154 Genova', telefono: '333 1234567', note: '' },
  al_banco: { minuti: 12, km: 5.1 }, al_cantiere: { minuti: 22, km: 7.3 }, arrivo_stimato: '10:40',
  mappe: { al_banco: 'https://www.google.com/maps/dir/?api=1&destination=x', al_cantiere: 'https://www.google.com/maps/dir/?api=1&destination=y', percorso: '' },
});

async function entraCorriere() {
  biscotti.cookie = '';
  const r = await chiedi('/login', form({ profilo: 'corriere', email: utenteCorriere.email, password: 'password-corriere' }));
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/corriere');
}
const inviaJson = (metodo, percorso, corpo) =>
  chiedi(percorso, { method: metodo, headers: { 'content-type': 'application/json', accept: 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });

test('accesso per ruolo: senza sessione le pagine portano al login e le azioni danno 401 JSON; installatore e banco ricevono 403', async () => {
  biscotti.cookie = '';
  for (const p of ['/corriere', '/corriere/in-corso', '/corriere/storico', '/corriere/profilo', '/corriere/richieste/41', '/corriere/completata/77']) {
    const r = await chiedi(p);
    assert.equal(r.status, 302, p);
    assert.equal(r.headers.get('location'), '/login', p);
  }
  const anonima = await inviaJson('PUT', '/corriere/api/disponibilita', { disponibile: true });
  assert.equal((await chiedi('/corriere/api/richieste/41/dettaglio')).status, 401);
  assert.equal(anonima.status, 401);
  assert.equal((await anonima.json()).codice, 'non_collegato');

  // l'installatore
  assert.equal((await chiedi('/login', form({ username: 'prova', password: 'password-di-prova' }))).status, 302);
  for (const p of ['/corriere', '/corriere/in-corso', '/corriere/storico', '/corriere/profilo']) assert.equal((await chiedi(p)).status, 403, p);
  const r = await inviaJson('POST', '/corriere/api/richieste/41/accetta', { lat: 44.4, lng: 8.9 });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).codice, 'non_corriere');

  // il banco
  banco.attivo = true;
  try {
    biscotti.cookie = '';
    assert.equal((await chiedi('/login', form({ username: 'banco', password: 'password-di-prova' }))).status, 302);
    assert.equal((await chiedi('/corriere')).status, 403);
    assert.equal((await inviaJson('POST', '/corriere/api/consegne/77/ritirato')).status, 403);
  } finally {
    banco.attivo = false;
  }
});

test('Richieste: le quattro schede, l\'interruttore e l\'elenco; la posizione nell\'indirizzo arriva alla logica', async () => {
  await entraCorriere();
  finto('elencoRichieste', (id, pos) => ({ disponibile: true, in_corso: false, posizione: !!pos, richieste: [SCHEDA] }));
  chiamate.length = 0;
  const t = await (await chiedi('/corriere')).text();
  for (const href of ['/corriere"', '/corriere/in-corso"', '/corriere/storico"', '/corriere/profilo"']) assert.match(t, new RegExp('href="' + href.replace(/\//g, '\\/')), href);
  assert.match(t, /aria-current="page"[^>]*>\s*<span class="cor-scheda-icona"[^]*?Richieste/);
  assert.match(t, /Ciao Marco Bianchi/);
  assert.match(t, /data-cor-disponibile checked/);
  assert.match(t, /BOREA/);
  assert.match(t, /Ritiro · Fegino/);
  assert.match(t, /Sestri Ponente/);
  assert.match(t, /34 min/);
  assert.match(t, /12,4 km/);
  // si accetta dalla scheda senza ispezionare; «Ispeziona» è un pulsante che apre i dettagli lì, non un link a un'altra pagina
  assert.match(t, /data-cor-ispeziona="41" aria-expanded="false" aria-controls="dettaglio-41"/);
  assert.match(t, /data-cor-accetta="41"/);
  assert.doesNotMatch(t, /href="\/corriere\/richieste\/41"/);
  assert.match(t, /data-cor-con-posizione="0"/);
  assert.equal(chiamate[0].a[0], utenteCorriere.id);
  assert.equal(chiamate[0].a[1], null);

  chiamate.length = 0;
  const conPos = await (await chiedi('/corriere?lat=44.41&lng=8.93')).text();
  assert.deepEqual(chiamate[0].a[1], { lat: 44.41, lng: 8.93 });
  assert.match(conPos, /data-cor-con-posizione="1"/);
  assert.match(conPos, /dalla più vicina/);
});

test('Richieste: da spento «Sei offline», con una consegna in corso il rimando, senza richieste il vuoto', async () => {
  await entraCorriere();
  finto('elencoRichieste', () => ({ disponibile: false, in_corso: false, richieste: [] }));
  let t = await (await chiedi('/corriere')).text();
  assert.match(t, /Sei offline/);
  assert.doesNotMatch(t, /data-cor-disponibile checked/);
  finto('elencoRichieste', () => ({ disponibile: true, in_corso: true, richieste: [] }));
  t = await (await chiedi('/corriere')).text();
  assert.match(t, /Hai una consegna in corso/);
  assert.match(t, /href="\/corriere\/in-corso">Vai alla consegna/);
  finto('elencoRichieste', () => ({ disponibile: true, in_corso: false, richieste: [] }));
  t = await (await chiedi('/corriere')).text();
  assert.match(t, /Nessuna richiesta al momento/);
});

test('Dettaglio richiesta: il pezzo per la scheda con le due tappe; il link degli avvisi apre l\'elenco; già presa → 410 con il messaggio; già sua → In corso; inesistente → 404', async () => {
  await entraCorriere();
  finto('dettaglioRichiesta', () => DETTAGLIO);
  const link = await chiedi('/corriere/richieste/41');
  assert.equal(link.status, 302);
  assert.equal(link.headers.get('location'), '/corriere?apri=41');
  chiamate.length = 0;
  const r = await chiedi('/corriere/api/richieste/41/dettaglio?lat=44.41&lng=8.93');
  assert.equal(r.status, 200);
  assert.deepEqual(chiamate[0].a, [utenteCorriere.id, 41, { lat: 44.41, lng: 8.93 }]);
  const t = await r.text();
  assert.match(t, /Ritiro al banco/);
  assert.match(t, /BOREA · Fegino/);
  assert.match(t, /Via Fegino 3/);
  assert.match(t, /Banco aperto 7:30 – 12:30/);
  assert.match(t, /Consegna in cantiere/);
  assert.match(t, /Citofonare cantiere/);
  assert.match(t, /12 min · 5,1 km/);
  assert.match(t, /22 min · 7,3 km/);
  assert.doesNotMatch(t, /<html/, 'è un pezzo, non una pagina');
  // senza posizione i minuti fino al banco non si sanno
  finto('dettaglioRichiesta', () => ({ ...DETTAGLIO, alla_sede: null, tempo_totale_min: null, km_totali: null }));
  assert.equal((await chiedi('/corriere/api/richieste/41/dettaglio')).status, 200);

  finto('dettaglioRichiesta', () => { throw new ErroreCorriere(410, 'gia_accettata', 'Un altro corriere ha già accettato questa richiesta.'); });
  const presa = await chiedi('/corriere/richieste/41');
  assert.equal(presa.status, 410);
  const tp = await presa.text();
  assert.match(tp, /Richiesta già presa/);
  assert.match(tp, /Un altro corriere ha già accettato/);
  const presaPezzo = await chiedi('/corriere/api/richieste/41/dettaglio');
  assert.equal(presaPezzo.status, 410);
  assert.equal((await presaPezzo.json()).codice, 'gia_accettata');

  finto('dettaglioRichiesta', () => { throw new ErroreCorriere(410, 'tua', 'Questa consegna è già tua.'); });
  const tua = await chiedi('/corriere/richieste/41');
  assert.equal(tua.status, 302);
  assert.equal(tua.headers.get('location'), '/corriere/in-corso');

  finto('dettaglioRichiesta', () => { throw new ErroreCorriere(404, 'non_trovata', 'Richiesta non trovata.'); });
  assert.equal((await chiedi('/corriere/richieste/41')).status, 404);
  assert.equal((await chiedi('/corriere/richieste/abc')).status, 404); // :id non numerico
});

test('In corso: fase 1 «Vai al ritiro», fase 2 «Vai al cantiere», nessuna consegna, consegna sparita, in preparazione', async () => {
  await entraCorriere();
  finto('inCorso', () => ({ consegna: consegnaFase(1) }));
  let t = await (await chiedi('/corriere/in-corso')).text();
  assert.match(t, /Vai al ritiro/);
  assert.match(t, /Ordine #77/);
  assert.match(t, /href="tel:010123456"/);
  assert.match(t, /data-cor-ritirato="77"/);
  assert.doesNotMatch(t, /data-cor-consegnato/);

  finto('inCorso', () => ({ consegna: consegnaFase(2) }));
  t = await (await chiedi('/corriere/in-corso')).text();
  assert.match(t, /Vai al cantiere/);
  assert.match(t, /Consegna il materiale a Rossi Impianti\./);
  assert.match(t, /Materiale ritirato alle 10:05/);
  assert.match(t, /href="tel:3331234567"/);
  assert.match(t, /data-cor-consegnato="77" data-cor-codice="#77"/);

  finto('inCorso', () => ({ consegna: null }));
  assert.match(await (await chiedi('/corriere/in-corso')).text(), /Nessuna consegna in corso/);
  assert.match(await (await chiedi('/corriere/in-corso?sparita=1')).text(), /Questa consegna non c’è più/);
  finto('inCorso', () => ({ consegna: null, in_preparazione: true }));
  assert.match(await (await chiedi('/corriere/in-corso')).text(), /data-cor-ricarica-tra="2"/);
});

test('Consegna completata e Storico', async () => {
  await entraCorriere();
  finto('riepilogo', () => ({ ordine_id: 77, codice: '#77', ritirata_alle: '10:05', consegnata_alle: '10:31', tempo_effettivo_min: 41, tempo_stimato_min: 34, distanza_km: 12.4 }));
  let t = await (await chiedi('/corriere/completata/77')).text();
  assert.match(t, /Consegna completata/);
  assert.match(t, /10:05/);
  assert.match(t, /10:31/);
  assert.match(t, /41 min/);
  assert.match(t, /stima 34 min/);
  assert.match(t, /\+ € 2,50/);
  finto('riepilogo', () => { throw new ErroreCorriere(409, 'non_consegnata', 'Questa consegna non è ancora stata completata.'); });
  const presto = await chiedi('/corriere/completata/77');
  assert.equal(presto.status, 302);
  assert.equal(presto.headers.get('location'), '/corriere/in-corso');

  finto('storico', (id, pagina) => ({
    pagina: Number(pagina) || 1, pagine: 2, totale: 21, guadagno_totale: 52.5,
    consegne: [{ ordine_id: 77, codice: '#77', consegnata_il: null, consegnata_quando: '10/12/2026 · 10:31', banco: 'BOREA · Fegino', installatore: 'Rossi Impianti', distanza_km: 12.4,
      giorno: { chiave: '2026-12-10', etichetta: 'Ieri', consegne: 3, euro: 7.5 }, banco_indirizzo: 'Via Fegino 3, Genova', cantiere_indirizzo: 'Via Merano 10, Genova', zona: 'Genova', nota: 'Citofonare <b>cantiere</b>',
      pezzi: 6, guadagno: 2.5, accettata_alle: '09:50', ritirata_alle: '10:05', consegnata_alle: '10:31', tempo_effettivo_min: 41, tempo_stimato_min: 34 }],
  }));
  chiamate.length = 0;
  t = await (await chiedi('/corriere/storico?pagina=2')).text();
  assert.equal(chiamate[0].a[1], '2');
  assert.match(t, /21 consegne completate, € 52,50 in tutto/);
  assert.match(t, /Ieri<\/span><small>3 consegne · € 7,50/);
  for (const testo of [/09:50/, /10:05/, /10:31/, /Ritirata da BOREA · Fegino/, /Via Fegino 3/, /Consegnata a Rossi Impianti/, /Via Merano 10/, /41 min/, /stima 34 min/, /12,4 km/, /6 pezzi/, /Ordine #77/, /€ 2,50/]) assert.match(t, testo);
  assert.match(t, /Citofonare &lt;b&gt;cantiere/, 'la nota è testo, non HTML');
  assert.match(t, /Pagina 2 di 2/);
  finto('storico', () => ({ pagina: 1, pagine: 1, totale: 0, consegne: [] }));
  assert.match(await (await chiedi('/corriere/storico')).text(), /Nessuna consegna completata/);
});

test('Profilo: nome, email, cambio password ed «Esci»; la password attuale sbagliata dà 400', async () => {
  await entraCorriere();
  const t = await (await chiedi('/corriere/profilo')).text();
  assert.match(t, /Marco Bianchi/);
  assert.match(t, /corriere@example\.com/);
  assert.match(t, /Totale guadagnato/);
  assert.match(t, /data-cor-conta="52\.5">52,50/);
  assert.match(t, /21 consegne completate, € 2,50 l’una/);
  assert.match(t, /action="\/corriere\/profilo\/password"/);
  assert.match(t, /action="\/logout"/);
  const r = await chiedi('/corriere/profilo/password', form({ attuale: 'sbagliata', nuova: 'nuova-password-1', ripeti: 'nuova-password-1' }));
  assert.equal(r.status, 400);
  assert.match(await r.text(), /La password attuale non è corretta\./);
});

test('azioni: disponibilità, accetta, ritirato, consegnato; errori previsti come { errore, codice }', async () => {
  await entraCorriere();
  finto('impostaDisponibilita', (id, v) => v);
  chiamate.length = 0;
  let r = await inviaJson('PUT', '/corriere/api/disponibilita', { disponibile: true });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, disponibile: true });
  assert.deepEqual(chiamate[0].a, [utenteCorriere.id, true]);
  r = await inviaJson('PUT', '/corriere/api/disponibilita', { disponibile: 'sì' });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).codice, 'dato_non_valido');

  // accetta: la posizione dal corpo arriva alla logica; senza, l'errore della logica torna con il suo codice
  finto('accetta', (corriere, id, pos) => {
    if (!pos) throw new ErroreCorriere(400, 'posizione_mancante', 'Attiva la posizione per accettare le richieste.');
    return { ok: true, ordine_id: 77 };
  });
  chiamate.length = 0;
  r = await inviaJson('POST', '/corriere/api/richieste/41/accetta', { lat: 44.4, lng: 8.9 });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, ordine_id: 77 });
  assert.equal(chiamate[0].a[0].id, utenteCorriere.id);
  assert.equal(chiamate[0].a[1], 41);
  assert.deepEqual(chiamate[0].a[2], { lat: 44.4, lng: 8.9 });
  r = await inviaJson('POST', '/corriere/api/richieste/41/accetta', {});
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { ok: false, errore: 'Attiva la posizione per accettare le richieste.', codice: 'posizione_mancante' });

  finto('accetta', () => { throw new ErroreCorriere(410, 'gia_accettata', 'Un altro corriere ha già accettato questa richiesta.'); });
  r = await inviaJson('POST', '/corriere/api/richieste/41/accetta', { lat: 44.4, lng: 8.9 });
  assert.equal(r.status, 410);
  assert.equal((await r.json()).codice, 'gia_accettata');

  finto('segnaRitirato', () => ({ consegna: consegnaFase(2) }));
  r = await inviaJson('POST', '/corriere/api/consegne/77/ritirato');
  assert.equal(r.status, 200);
  assert.equal((await r.json()).consegna.fase, 2);
  finto('segnaRitirato', () => { throw new ErroreCorriere(404, 'ordine_non_trovato', 'Questa consegna non c\'è più: il banco potrebbe averla annullata.'); });
  r = await inviaJson('POST', '/corriere/api/consegne/77/ritirato');
  assert.equal(r.status, 404);
  assert.equal((await r.json()).codice, 'ordine_non_trovato');

  finto('segnaConsegnato', () => { throw new ErroreCorriere(409, 'non_ritirato', 'Conferma prima di aver ritirato il materiale.'); });
  r = await inviaJson('POST', '/corriere/api/consegne/77/consegnato');
  assert.equal(r.status, 409);
  assert.equal((await r.json()).codice, 'non_ritirato');
  finto('segnaConsegnato', () => ({ ok: true, riepilogo: { ordine_id: 77 } }));
  r = await inviaJson('POST', '/corriere/api/consegne/77/consegnato');
  assert.equal(r.status, 200);
  assert.equal((await r.json()).riepilogo.ordine_id, 77);

  // un'azione da un altro sito viene rifiutata dal controllo di origine
  r = await chiedi('/corriere/api/consegne/77/consegnato', { method: 'POST', headers: { origin: 'https://altro.example', accept: 'application/json' } });
  assert.equal(r.status, 403);
});

test('il «+n» sulla voce «Richieste» del menu: spento nella pagina, e i numeri da GET /corriere/api/richieste', async () => {
  await entraCorriere();
  const t = await (await chiedi('/corriere/profilo')).text();
  assert.match(t, /<a href="\/corriere" class="cor-scheda">[^]*?Richieste<\/span>\s*<span class="cor-nuove" data-cor-nuove hidden><\/span>\s*<\/a>/);
  finto('elencoRichieste', () => ({ disponibile: true, in_corso: false, posizione: false, richieste: [SCHEDA, { ...SCHEDA, id: 42 }] }));
  const r = await chiedi('/corriere/api/richieste');
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).richieste.map((x) => x.id), [41, 42]);
  assert.match(await (await chiedi('/app.js')).text(), /data-cor-nuove/);
});

test('lo script e lo stile del corriere sono nei file composti', async () => {
  const js = await (await chiedi('/app.js')).text();
  assert.match(js, /data-cor-accetta/);
  assert.match(js, /\/corriere\/api\/disponibilita/);
  const css = await (await chiedi('/style.css')).text();
  assert.match(css, /\.cor-schede/);
});
