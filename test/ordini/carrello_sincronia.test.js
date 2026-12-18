// Prove del carrello uguale su ogni dispositivo (18/12/2026, src/logica/ordini/carrello_sessione.js): il carrello si salva nella tabella `carrelli` e ogni
// sessione della stessa persona lo rilegge; un dipendente della squadra ha il suo; senza tabella resta nella sessione. DB finto in memoria: nessun accesso
// al database vero. Si lancia con `npm test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

let righe = new Map(); // "utente:membro" -> { contenuto, aggiornato_il, sessione }
let tabellaAssente = false;
const dbFinto = {
  prepare: (sql) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    const esegui = async (p) => {
      if (tabellaAssente) { const e = new Error('relation "carrelli" does not exist'); e.code = '42P01'; throw e; }
      if (/^SELECT contenuto, aggiornato_il, sessione FROM carrelli/.test(s)) return righe.get(p[0] + ':' + p[1]);
      if (/^INSERT INTO carrelli/.test(s)) {
        const riga = { contenuto: JSON.parse(p[2]), aggiornato_il: new Date(Date.now() + righe.size), sessione: p[3] };
        righe.set(p[0] + ':' + p[1], riga);
        return { aggiornato_il: riga.aggiornato_il };
      }
      throw new Error('query inattesa: ' + s);
    };
    return { get: (...p) => esegui(p), all: async (...p) => [].concat((await esegui(p)) || []), run: (...p) => esegui(p) };
  },
};
const percorsoDb = require.resolve(path.join(__dirname, '..', '..', 'db', 'index.js'));
require.cache[percorsoDb] = { id: percorsoDb, filename: percorsoDb, loaded: true, exports: dbFinto };

const eventi = require('../../src/logica/notifiche/eventi');
const carrello = require('../../src/logica/ordini/carrello_sessione');

const richiesta = (sessionID, user) => ({ sessionID, session: { user } });
const MARIO = { id: 7, ruolo: 'cliente' };

test.beforeEach(() => { righe = new Map(); tabellaAssente = false; });

test('quello che si mette da un dispositivo si ritrova sull\'altro', async () => {
  const pc = richiesta('sessione-pc', MARIO);
  const telefono = richiesta('sessione-telefono', MARIO);
  await carrello.caricaCarrello(pc);
  carrello.getCarrello(pc)[12] = 3;
  await carrello.salvaCarrello(pc);

  await carrello.caricaCarrello(telefono);
  assert.deepEqual(telefono.session.carrello, { 12: 3 });
  // Il telefono vede che l'ultimo cambio l'ha fatto un'altra sessione.
  const stato = carrello.statoSincronia(telefono);
  assert.notEqual(stato.scrittoDa, stato.sessione);
  assert.ok(stato.versione > 0);

  // Svuotato dal telefono, il computer lo ritrova vuoto.
  await carrello.svuotaCarrello(telefono);
  await carrello.caricaCarrello(pc);
  assert.deepEqual(pc.session.carrello, {});
});

test('un carrello di sessione di prima della modifica si salva al primo giro', async () => {
  const req = richiesta('vecchia', MARIO);
  req.session.carrello = { 5: 2 };
  await carrello.caricaCarrello(req);
  assert.deepEqual(righe.get('7:0').contenuto, { 5: 2 });
});

test('il dipendente della squadra ha il suo carrello, separato da quello del titolare', async () => {
  const titolare = richiesta('a', MARIO);
  const dipendente = richiesta('b', { ...MARIO, membro: { id: 4 } });
  await carrello.caricaCarrello(titolare);
  carrello.getCarrello(titolare)[1] = 1;
  await carrello.salvaCarrello(titolare);
  await carrello.caricaCarrello(dipendente);
  assert.deepEqual(carrello.getCarrello(dipendente), {});
  assert.ok(righe.has('7:0'));
  assert.ok(!righe.has('7:4'));
});

test('il salvataggio avvisa le pagine aperte della persona con l\'evento «carrello»', async () => {
  const scritti = [];
  const finta = { write: (m) => scritti.push(m), end() {} };
  const togli = eventi.iscrivi(MARIO.id, finta);
  try {
    const req = richiesta('pc', MARIO);
    await carrello.caricaCarrello(req);
    carrello.getCarrello(req)[9] = 1;
    await carrello.salvaCarrello(req);
  } finally { togli(); }
  assert.equal(scritti.length, 1);
  assert.match(scritti[0], /^event: carrello\n/);
});

test('righe rovinate nel database non entrano nel carrello', async () => {
  righe.set('7:0', { contenuto: { 3: 2, abc: 1, 4: -1, 6: 'x' }, aggiornato_il: new Date(), sessione: '' });
  const req = richiesta('pc', MARIO);
  await carrello.caricaCarrello(req);
  assert.deepEqual(req.session.carrello, { 3: 2 });
});

test('senza la tabella il carrello resta nella sessione e niente si rompe', async () => {
  tabellaAssente = true;
  const req = richiesta('pc', MARIO);
  req.session.carrello = { 8: 1 };
  await carrello.caricaCarrello(req);
  await carrello.salvaCarrello(req);
  assert.deepEqual(req.session.carrello, { 8: 1 });
});

test('banco e utenti non collegati non toccano la tabella', async () => {
  await carrello.caricaCarrello(richiesta('x', { id: 2, ruolo: 'distributore' }));
  await carrello.caricaCarrello({ session: {} });
  assert.equal(righe.size, 0);
});
