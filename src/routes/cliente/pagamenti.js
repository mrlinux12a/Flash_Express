// La pagina di pagamento con Stripe e il ritorno da Stripe. La carta non passa mai dal nostro server (Payment Element, public/pagamento.js).
// La logica dei pagamenti sta in src/logica/pagamenti/stripe_pagamenti.js: qui solo le pagine.
const { creaRouter } = require('../base');
const { requireRole } = require('../../middleware/auth');
const pricing = require('../../logica/pagamenti/pricing');
const pagamenti = require('../../logica/pagamenti/pagamenti');
const stripePagamenti = require('../../logica/pagamenti/stripe_pagamenti');
const { eLocale, urlBase } = require('../../comune/url_sito');
const flusso = require('../../logica/ordini/flusso_cliente');
const { righeCarrello, svuotaCarrello } = require('../../logica/ordini/carrello_sessione');
const geo = require('../../logica/ordini/geo');

const router = creaRouter();

// Decide cosa fare dopo un tentativo di pagamento (ritorno da Stripe o pagina già pagata): la richiesta è nata -> alla sua schermata di attesa; la sta
// creando qualcun altro -> pagina che si ricarica da sola; carta non autorizzata -> di nuovo il form; respinto -> errore con il motivo; altro -> carrello.
async function esitoPagamento(req, res, esito) {
  if (esito.esito === 'ok') {
    if (esito.tipo !== 'reinvio') await svuotaCarrello(req);
    return res.redirect('/richieste/' + esito.requestId);
  }
  if (esito.esito === 'in_corso') return res.render('cliente/pagamento_esito', { titolo: 'Pagamento in corso' });
  if (esito.esito === 'da_pagare') return res.redirect('/pagamento/' + esito.id + '?riprova=1');
  if (esito.esito === 'rifiutato') {
    return res.status(400).render('comune/errore', { titolo: esito.titolo, messaggio: esito.messaggio, link: '/carrello', linkTesto: 'Torna al riepilogo' });
  }
  if (esito.esito === 'non_configurato') {
    return res.status(503).render('comune/errore', {
      titolo: 'Pagamento non disponibile',
      messaggio:
        'Il pagamento online non è ancora configurato. Non è stato addebitato nulla.' +
        // Chi sviluppa in locale deve sapere cosa guardare: ai clienti veri non si dice niente delle chiavi.
        (eLocale(req)
          ? ' In locale: controlla le chiavi Stripe nel .env (la pubblicabile deve iniziare con pk_test_) e gli avvisi [stripe] nel log del server.'
          : ''),
      link: '/carrello',
      linkTesto: 'Torna al riepilogo',
    });
  }
  return res.redirect('/carrello'); // annullato o sconosciuto: il cliente è tornato indietro senza pagare
}

// Il cliente torna dal pagamento: da Stripe dopo il 3-D Secure (con ?payment_intent=...) o dal nostro script, subito dopo aver pagato senza
// reindirizzamenti. Se la carta è autorizzata la richiesta nasce adesso, se non è già nata (la crea chi arriva primo fra questa pagina, il webhook e il
// timer).
router.get('/pagamento/esito', requireRole('cliente'), async (req, res) => {
  if (!stripePagamenti.attivo()) return res.redirect('/carrello');
  return esitoPagamento(req, res, await stripePagamenti.esitoRitorno(req.query.payment_intent, req.session.user.id));
});

// Mostra la pagina di pagamento: riepilogo e form di Stripe (Payment Element, public/pagamento.js). La carta non passa dal nostro server. Solo il
// cliente della riga; se la carta è già autorizzata, si va avanti.
router.get('/pagamento/:id', requireRole('cliente'), async (req, res) => {
  if (!stripePagamenti.attivo()) return res.redirect('/carrello');
  const pagina = await stripePagamenti.preparaPagina(Number(req.params.id), req.session.user.id, { dipendente: !!req.session.user.membro });
  if (pagina.esito !== 'pagina') return esitoPagamento(req, res, pagina);
  // «Cosa paghi e a chi» (spostato qui dal carrello l'11/12/2026): i conti del carrello, che resta pieno finché la richiesta non nasce. Nel reinvio di una
  // richiesta il carrello non c'entra: il riquadro non c'è.
  const righe = pagina.tipo === 'reinvio' ? [] : await righeCarrello(req);
  const vista = righe.length ? (await flusso.riepilogoCarrello(righe)).vista : null;
  res.render('cliente/pagamento', {
    titolo: 'Pagamento',
    ...pagina,
    vista,
    righe, // i pezzi scelti, per la tendina sotto il banco in «Riepilogo ordine» (11/12/2026)
    pagamentoId: Number(req.params.id),
    // L'indirizzo si chiede qui (11/12/2026), tranne nel reinvio di una richiesta, che ha già il suo.
    chiediIndirizzo: pagina.tipo !== 'reinvio',
    ritorno: urlBase(req) + '/pagamento/esito',
    minutiTesto: await pricing.getFinestraMinutiTesto(), // il numero scritto sotto il pulsante: 10, anche se il timer è accorciato per le prove
    riprova: req.query.riprova === '1',
    // In sandbox la pagina lo dice (carta di prova, nessun addebito): su un sito pubblico lasciato per sbaglio in prova nessuno deve credere di aver pagato.
    modoProva: pagamenti.modoStripe() === 'test',
  });
});

// Salva l'indirizzo di consegna scritto nella pagina di pagamento (11/12/2026: non sta più nel carrello). La pagina lo manda prima di confermare la carta:
// senza un indirizzo completo (indirizzo, civico, CAP, città; l'interno è facoltativo) risponde 400 col messaggio e la carta non parte. Salva anche la posizione per il
// tragitto, come faceva l'invio dal carrello.
router.post('/pagamento/:id/indirizzo', requireRole('cliente'), async (req, res) => {
  let destinazione;
  try {
    destinazione = flusso.destinazioneDaCorpo(req.body, { obbligatoria: true });
  } catch (e) {
    if (!(e instanceof flusso.ErroreFlusso)) throw e;
    return res.status(400).json({ ok: false, errore: e.message, campi: e.campi || [] });
  }
  const salvato = await stripePagamenti.salvaDestinazione(Number(req.params.id), req.session.user.id, destinazione,
    typeof req.body.note === 'string' ? req.body.note : undefined,
    typeof req.body.note_consegna === 'string' ? req.body.note_consegna : undefined);
  if (!salvato) return res.status(409).json({ ok: false, errore: 'Questo pagamento non è più aperto: torna al carrello.' });
  const posizione = await geo.posizioneDellaDestinazione(destinazione, req.body.dest_lat, req.body.dest_lng);
  if (posizione) await geo.salvaPosizioneCliente(req.session.user.id, posizione.lat, posizione.lng, null);
  res.json({ ok: true, destinazione });
});

module.exports = router;
