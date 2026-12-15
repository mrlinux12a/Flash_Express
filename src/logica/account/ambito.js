// Chi della squadra sta chiedendo (12/12/2026): il titolare vede tutti gli ordini dell'impresa, il dipendente solo quelli che ha inviato lui.
// Il dipendente è ricordato per la durata della richiesta HTTP, così le letture dell'installatore filtrano da sole; fuori da una richiesta (timer, webhook,
// banco) non c'è nessuno e non si filtra niente.
const { AsyncLocalStorage } = require('node:async_hooks');
const db = require('../../../db');

const contesto = new AsyncLocalStorage();

// Esegue `fn` per conto di un dipendente (o di nessuno).
const per = (membroId, fn) => contesto.run({ membroId }, fn);

// L'id del dipendente collegato, o null per il titolare.
const membroId = () => (contesto.getStore() || {}).membroId || null;

// Le richieste e gli ordini del dipendente collegato: { richieste: Set, ordini: Set }, o null se non c'è da filtrare. Si legge una volta per richiesta HTTP.
async function miei() {
  const stato = contesto.getStore();
  if (!stato || !stato.membroId) return null;
  if (!stato.miei) {
    stato.miei = Promise.resolve(db.prepare('SELECT id, order_id FROM requests WHERE ordinato_da_id = ?').all(stato.membroId)).then((righe) => ({
      richieste: new Set((righe || []).map((r) => Number(r.id))),
      ordini: new Set((righe || []).filter((r) => r.order_id).map((r) => Number(r.order_id))),
    }));
  }
  return stato.miei;
}

// Solo le righe che il dipendente può vedere: `tipo` è 'richieste' o 'ordini', `campo` la colonna con il loro numero.
async function soloMiei(righe, tipo, campo = 'id') {
  const m = await miei();
  return m ? righe.filter((r) => m[tipo].has(Number(r[campo]))) : righe;
}

// Una notifica è visibile se non parla di una richiesta o di un ordine di un altro.
function notificaMia(n, m) {
  const link = String(n.link || '');
  if (link.startsWith('/account/squadra') || link.startsWith('/profilo')) return false; // le richieste dei dipendenti sono del titolare
  const ordine = n.order_id || (link.match(/^\/ordini\/(\d+)/) || [])[1];
  if (ordine) return m.ordini.has(Number(ordine));
  const richiesta = n.request_id || (link.match(/^\/richieste\/(\d+)/) || [])[1];
  return richiesta ? m.richieste.has(Number(richiesta)) : true;
}

module.exports = { per, membroId, miei, soloMiei, notificaMia };
