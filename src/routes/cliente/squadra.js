// «La mia squadra» (dalla scheda Account). L'impresa crea e toglie gli accessi dei dipendenti; il dipendente qui vede solo i dati dell'impresa.
const { creaRouter } = require('../base');
const { requireRole } = require('../../middleware/auth');
const format = require('../../comune/format');
const utenti = require('../../logica/account/utenti');
const squadra = require('../../logica/account/squadra');

const router = creaRouter();

// Disegna la pagina: elenco e modulo per l'impresa, dati dell'impresa per il dipendente.
async function pagina(req, res, extra = {}) {
  const membro = req.session.user.membro || null;
  const impresa = await utenti.utentePerId(req.session.user.id);
  res.status(extra.stato || 200).render('cliente/squadra', {
    titolo: membro ? 'Dati dell’impresa' : 'La mia squadra',
    membro,
    impresa,
    indirizzoImpresa: format.indirizzoCompleto(impresa),
    membri: membro ? [] : await squadra.elenco(req.session.user.id),
    errore: extra.errore || '',
    valori: extra.valori || {},
    ok: String(req.query.ok || ''),
  });
}

router.get('/account/squadra', requireRole('cliente'), (req, res) => pagina(req, res));

// Il dipendente chiede al titolare di cambiare un dato (fuori da /account/squadra, dove lui non può scrivere).
router.post('/account/richiesta-titolare', requireRole('cliente'), async (req, res) => {
  const membro = req.session.user.membro;
  if (!membro) return res.redirect(303, '/account/squadra');
  const testo = (req.body || {}).testo;
  const esito = await squadra.chiediModifica(req.session.user.id, membro, testo, (req.body || {}).cosa);
  if (!esito.ok) return pagina(req, res, { stato: 400, errore: esito.errore, valori: { testo } });
  res.redirect(303, '/account/squadra?ok=richiesta');
});

// Il dipendente si scrive il nome come vuole nella sua app (il titolare continua a vedere quello che ha scritto lui).
router.post('/account/mio-nome', requireRole('cliente'), async (req, res) => {
  const membro = req.session.user.membro;
  if (!membro) return res.redirect(303, '/account/squadra');
  const nome = String((req.body || {}).nome || '').trim();
  // Uguale a quello del titolare = nessun nome proprio: se il titolare lo corregge, la correzione arriva anche al dipendente.
  membro.mioNome = await squadra.mioNome(req.session.user.id, membro.id, nome === membro.nome ? '' : nome);
  res.redirect(303, '/account/squadra?ok=nome');
});

router.post('/account/squadra/richieste/:id/fatta', requireRole('cliente'), async (req, res) => {
  await squadra.chiudiRichiesta(req.session.user.id, req.params.id);
  res.redirect(303, (req.body || {}).torna === 'profilo' ? '/profilo#dati' : '/account/squadra');
});

router.post('/account/squadra', requireRole('cliente'), async (req, res) => {
  const esito = await squadra.crea(req.session.user.id, req.body || {});
  if (!esito.ok) return pagina(req, res, { stato: 400, errore: esito.errore, valori: req.body });
  res.redirect(303, '/account/squadra?ok=creato');
});

router.post('/account/squadra/:id/modifica', requireRole('cliente'), async (req, res) => {
  const esito = await squadra.modifica(req.session.user.id, req.params.id, req.body || {});
  if (!esito.ok) return pagina(req, res, { stato: 400, errore: esito.errore });
  res.redirect(303, '/account/squadra?ok=modificato');
});

router.post('/account/squadra/:id/password', requireRole('cliente'), async (req, res) => {
  const esito = await squadra.nuovaPassword(req.session.user.id, req.params.id, req.body || {});
  if (!esito.ok) return pagina(req, res, { stato: 400, errore: esito.errore });
  res.redirect(303, '/account/squadra?ok=password');
});

router.post('/account/squadra/:id/elimina', requireRole('cliente'), async (req, res) => {
  await squadra.rimuovi(req.session.user.id, req.params.id);
  res.redirect(303, '/account/squadra?ok=eliminato');
});

module.exports = router;
