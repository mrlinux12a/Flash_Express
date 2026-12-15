// Il dipendente della squadra: ricorda chi è per le letture (src/logica/account/ambito.js) e non gli lascia aprire richieste, ordini, ricevute o pagamenti
// di altri scrivendone il numero nell'indirizzo.
const db = require('../../db');
const ambito = require('../logica/account/ambito');

const PERCORSO = /^\/(?:api\/)?(ordini|richieste|storico|pagamento)\/(\d+)(?:\/|$)/i;

// Dice se il dipendente può aprire quell'indirizzo.
async function consentito(sezione, id) {
  if (sezione === 'pagamento') {
    const riga = await db.prepare('SELECT ordinato_da_id FROM stripe_pagamenti WHERE id = ?').get(id);
    return !!riga && Number(riga.ordinato_da_id) === ambito.membroId();
  }
  const miei = await ambito.miei();
  return miei[sezione === 'richieste' ? 'richieste' : 'ordini'].has(Number(id));
}

function ambitoSquadra(req, res, next) {
  const membro = req.session && req.session.user && req.session.user.membro;
  if (!membro) return next();
  ambito.per(Number(membro.id), () => {
    const m = req.path.match(PERCORSO);
    if (!m) return next();
    consentito(m[1].toLowerCase(), Number(m[2])).then((ok) => {
      if (ok) return next();
      res.status(404).type('text/plain; charset=utf-8').send('Pagina non trovata.');
    }, next);
  });
}

module.exports = { ambitoSquadra };
