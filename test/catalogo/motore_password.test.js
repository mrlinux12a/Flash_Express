// Il motore di ricerca sulla VPS chiede nome e password (WEB_UTENTE/WEB_PASSWORD di db_serio): MOTORE_RICERCA_URL li porta
// dentro l'indirizzo e motore.js li manda come autenticazione Basic, togliendoli dall'indirizzo (fetch li rifiuterebbe).
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const motore = require('../../src/logica/catalogo/motore');

test('indirizzo con nome e password: Basic e indirizzo pulito', () => {
  const prima = process.env.MOTORE_RICERCA_URL;
  process.env.MOTORE_RICERCA_URL = 'http://user:p%40ss@127.0.0.1:8001';
  try {
    const { url, intestazioni } = motore.indirizzoMotore('/api/articoli');
    assert.strictEqual(url.toString(), 'http://127.0.0.1:8001/api/articoli');
    assert.strictEqual(intestazioni.Authorization, 'Basic ' + Buffer.from('user:p@ss').toString('base64'));
  } finally {
    process.env.MOTORE_RICERCA_URL = prima ?? '';
    if (prima === undefined) delete process.env.MOTORE_RICERCA_URL;
  }
});

test('indirizzo senza password: nessuna intestazione', () => {
  const prima = process.env.MOTORE_RICERCA_URL;
  process.env.MOTORE_RICERCA_URL = 'http://127.0.0.1:8001';
  try {
    assert.deepStrictEqual(motore.indirizzoMotore('/api/banco').intestazioni, {});
  } finally {
    if (prima === undefined) delete process.env.MOTORE_RICERCA_URL; else process.env.MOTORE_RICERCA_URL = prima;
  }
});

test('chiedi entra in un motore che vuole la password', async () => {
  const atteso = 'Basic ' + Buffer.from('user:segreta').toString('base64');
  const server = http.createServer((req, res) => {
    if (req.headers.authorization !== atteso) { res.writeHead(401); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, percorso: req.url }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const prima = process.env.MOTORE_RICERCA_URL;
  process.env.MOTORE_RICERCA_URL = `http://user:segreta@127.0.0.1:${server.address().port}`;
  try {
    const risposta = await motore.chiedi('/api/articoli', [['q', 'tubo']]);
    assert.deepStrictEqual(risposta, { ok: true, percorso: '/api/articoli?q=tubo' });
  } finally {
    if (prima === undefined) delete process.env.MOTORE_RICERCA_URL; else process.env.MOTORE_RICERCA_URL = prima;
    server.close();
  }
});
