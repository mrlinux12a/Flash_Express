// Il catalogo che sfoglia l'installatore: home con le categorie, ricerca, categorie e sottocategorie, "Elementi con foto", marchi e punti vendita sulla mappa.
const { creaRouter } = require('../base');
const { requireLogin, requireRole } = require('../../middleware/auth');
const catalogo = require('../../logica/catalogo/catalogo');
const geo = require('../../logica/ordini/geo');
const { prodottoJson } = require('../../logica/catalogo/prodotto_json');
const { getCarrello } = require('../../logica/ordini/carrello_sessione');
const limiti = require('../../middleware/limiti');
const richieste = require('../../logica/ordini/richieste');
const flusso = require('../../logica/ordini/flusso_cliente');
const orari = require('../../logica/ordini/orari');
const ricerche = require('../../logica/catalogo/ricerche');
const banconista = require('../../logica/catalogo/banconista');
const scheda = require('../../logica/catalogo/scheda');

const router = creaRouter();

// ---------- Home, ricerca, categorie ----------

// Mostra la home dell'installatore (ragionamento in docs/aspetto-grafico.md, «Home dell'installatore»): in cima la striscia del servizio (ordini aperti con la
// promessa «in massimo 1 ora», oppure chiusi e quando riapre), le schede di quello che è in corso, la ricerca, «Il tuo ultimo ordine» (solo a chi ha già
// avuto un ordine consegnato) e la griglia delle categorie.
// Con `dentroOrdine` è il catalogo «dentro l'ordine» (/catalogo, 11/12/2026, richiesta esplicita): lo apre «+ Aggiungi pezzi» del carrello. Stessa ricerca,
// stesse categorie e «I pezzi che ordini di più», ma senza la striscia del servizio, le schede degli ordini in corso e l'invito a installare; in basso la
// barra dell'ordine (scheda «Carrello» col numero dei pezzi) e in alto la freccia che torna al carrello.
async function paginaHome(req, res, { dentroOrdine = false } = {}) {
  const [{ inEvidenza, altre }, prodottiConFotoConta, banco, piuOrdinati] = await Promise.all([
    catalogo.categorieHome(),
    catalogo.contaProdottiConFoto(),
    richieste.bancoPerInstallatore(),
    // «I pezzi che ordini di più» (dall'11/12/2026 al posto di «Il tuo ultimo ordine», che resta nel carrello vuoto).
    flusso.piuOrdinati(req.session.user.id),
  ]);
  const statoBanco = banco.stato;
  res.render('cliente/home', {
    titolo: dentroOrdine ? 'Catalogo' : 'Flash Delivery',
    inEvidenza,
    altre,
    prodottiConFotoConta,
    carrello: getCarrello(req),
    // La striscia del servizio: stessi testi e stessi conti del carrello (src/logica/ordini/orari.js), così home e carrello non si contraddicono mai.
    servizio: {
      aperto: !!statoBanco.aperto,
      promessa: orari.PROMESSA_CONSEGNA,
      testiChiuso: orari.testiChiuso(statoBanco, banco.nome),
      avvisoChiusura: orari.avvisoChiusura(statoBanco),
      cambiaSec: orari.secondiAlCambio(statoBanco),
    },
    piuOrdinati,
    dentroOrdine,
  });
}

router.get('/home', requireRole('cliente'), (req, res) => paginaHome(req, res));

// Il catalogo dentro l'ordine: vedi paginaHome.
router.get('/catalogo', requireRole('cliente'), (req, res) => paginaHome(req, res, { dentroOrdine: true }));

// Salva la ricerca dell'installatore per l'area admin (src/logica/catalogo/ricerche.js), senza aspettarla: non rallenta né rompe la risposta.
function salvaRicerca(req, q, risultati, ambito = {}) {
  ricerche.registra({ utenteId: req.session.user.id, q, risultati, ambito, origine: 'sito' });
}

// Una ricerca dentro una categoria o un marchio, nella forma dell'elenco delle pagine ({ righe, ricerca, troncato }). `req` serve a salvarla.
async function cercaComeElenco(req, q, ambito) {
  const righe = await catalogo.cercaProdotti(q, ambito);
  salvaRicerca(req, q, righe, { categoria: ambito.macroSlug, sottocategoria: ambito.sotto, marchio: ambito.brandSlug });
  return { righe, ricerca: true, troncato: !!righe.troncato };
}

// Mostra la pagina dei risultati di una ricerca (/cerca?q=...).
router.get('/cerca', limiti.ricerca, requireRole('cliente'), async (req, res) => {
  const q = (req.query.q || '').trim();
  const diametro = req.query.diametro || null;
  const materiale = req.query.materiale || null;
  const risultati = q ? await catalogo.cercaProdotti(q, { diametro, materiale }) : [];
  if (q) salvaRicerca(req, q, risultati);
  res.render('cliente/cerca', {
    titolo: 'Cerca',
    q,
    diametro,
    materiale,
    risultati,
    troncato: !!risultati.troncato,
    carrello: getCarrello(req),
  });
});

// Ricerca mentre si digita: stessa logica parziale della pagina /cerca, ma risponde con i risultati in JSON (da 2 lettere in su).
router.get('/api/cerca', limiti.ricerca, requireRole('cliente'), async (req, res) => {
  const q = (req.query.q || '').trim();
  // L'ambito arriva dalla pagina che sta cercando: categoria, marchio, famiglia, gruppo.
  const ambito = {
    macroSlug: req.query.macro || null,
    brandSlug: req.query.marchio || null,
    famiglia: req.query.famiglia || null,
    sotto: req.query.sotto || null,
    misura: req.query.misura || null,
    materiale: req.query.materiale || null,
    diametro: req.query.diametro || null,
  };
  const risultati = q.length >= 2 ? await catalogo.cercaProdotti(q, ambito) : [];
  if (q.length >= 2) salvaRicerca(req, q, risultati, { categoria: ambito.macroSlug, sottocategoria: ambito.sotto, marchio: ambito.brandSlug });
  res.json({ risultati: risultati.map((p) => prodottoJson(p)), troncato: !!risultati.troncato });
});

// La ricerca con le domande del banconista (docs/piano-ricerca-catalogo.md, «Fase 2»): `q` = la frase, `r` = le risposte già date
// («dim:valore;dim:valore»). Risponde con il JSON unico: domanda, risposte con le foto, pezzi e, sotto, tutti i risultati di sempre. Con il motore spento
// o lento niente domande: `prodotti` sono i risultati di sempre. Si salva come le altre ricerche.
// Velocità (17/12/2026, assets/js/26_banconista.js): `anticipo=1` = il telefono prepara in anticipo la risposta a una domanda che l'idraulico non ha
// ancora toccato: non si salva (non l'ha cercata lui). `senza_tutti=1` = il telefono ha già i risultati di sempre di questa frase: non si rimandano.
router.get('/api/ricerca', limiti.ricerca, requireRole('cliente'), async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 200);
  if (q.length < 2) return res.json(banconista.jsonRicerca({ q, tutti: [], dom: null }, prodottoJson));
  const esito = await banconista.ricerca(q, String(req.query.r || ''));
  if (req.query.anticipo !== '1') salvaRicerca(req, q, esito.tutti);
  res.json(banconista.jsonRicerca(esito, (p) => prodottoJson(p), { senzaTutti: req.query.senza_tutti === '1' }));
});

// La scheda del prodotto in JSON (docs/piano-ricerca-catalogo.md, «Fase 2»): il prodotto con varianti, prezzo e dati tecnici. 404 se non c'è o è spento.
router.get('/api/prodotto/:id', limiti.ricerca, requireRole('cliente'), async (req, res) => {
  const trovata = await scheda.schedaProdotto(req.params.id);
  if (!trovata) return res.status(404).json({ errore: 'Prodotto non trovato.' });
  res.json({ prodotto: scheda.jsonScheda(trovata, (p) => prodottoJson(p)) });
});

// Mostra la vetrina "Elementi con foto": trasversale alle categorie, cresce da sola man mano che i prodotti guadagnano una foto (vedi
// catalogo.prodottiConFoto).
router.get('/con-foto', requireRole('cliente'), async (req, res) => {
  const elenco = await catalogo.prodottiConFoto({ pagina: req.query.p });
  res.render('cliente/con_foto', {
    titolo: 'Elementi con foto',
    elenco,
    carrello: getCarrello(req),
  });
});

// Dà la pagina successiva di "Elementi con foto" in JSON, per lo scroll infinito.
router.get('/api/con-foto/prodotti', limiti.ricerca, requireRole('cliente'), async (req, res) => {
  const elenco = await catalogo.prodottiConFoto({ pagina: req.query.pagina });
  res.json({
    risultati: elenco.righe.map((p) => prodottoJson(p)),
    pagina: elenco.pagina,
    pagine: elenco.pagine,
    totale: elenco.totale,
  });
});

// Dà la pagina successiva di una categoria/sottocategoria in JSON, per lo scroll infinito: stessi filtri di /categoria/:slug, ma restituisce solo i
// prodotti da accodare.
router.get('/api/categoria/:slug/prodotti', limiti.ricerca, requireRole('cliente'), async (req, res) => {
  const macro = await catalogo.macroCategoria(req.params.slug);
  if (!macro) return res.status(404).json({ risultati: [] });
  const elenco = await catalogo.prodottiDellaCategoria(macro.slug, {
    sotto: req.query.sotto || null,
    misura: req.query.misura || null,
    marchio: req.query.marchio || null,
    pagina: req.query.pagina,
  });
  res.json({
    risultati: elenco.righe.map((p) => prodottoJson(p)),
    pagina: elenco.pagina,
    pagine: elenco.pagine,
    totale: elenco.totale,
  });
});

// Mostra una categoria: le sue sottocategorie, oppure (scelta una sottocategoria, o se non ce ne sono) l'elenco dei prodotti con la ricerca dentro la
// categoria.
router.get('/categoria/:slug', requireRole('cliente'), async (req, res) => {
  const macro = await catalogo.macroCategoria(req.params.slug);
  if (!macro) return res.status(404).render('comune/errore', { titolo: 'Non trovata', messaggio: 'Categoria non trovata.' });

  const sottocategorie = await catalogo.sottocategorieDi(macro.slug);
  const sottoSlug = req.query.sotto || (sottocategorie.length === 1 ? sottocategorie[0].slug : null);
  const sotto = sottoSlug ? await catalogo.sottocategoria(macro.slug, sottoSlug) : null;
  // Una categoria con più tipi mostra prima i tipi; ?tutti=1 (la scheda "Tutti") salta all'elenco.
  const tipi = sotto && !req.query.tutti && !req.query.q && !req.query.p ? await catalogo.sottocategorieDi(macro.slug, sotto.slug) : [];
  const schedeTipi = tipi.length > 1;
  // Senza sottocategorie censite si sfoglia direttamente tutta la macro categoria, invece di mostrare un elenco di sottocategorie vuoto.
  const sfogliaDiretto = sottocategorie.length === 0;
  const misura = req.query.misura || null;
  const marchio = req.query.marchio || null;
  const q = (req.query.q || '').trim();

  // Con una ricerca attiva l'elenco è quello dei risultati, senza paginazione.
  const elenco = q
    ? await cercaComeElenco(req, q, { macroSlug: macro.slug, sotto: sottoSlug })
    : (sottoSlug && !schedeTipi) || sfogliaDiretto
    ? await catalogo.prodottiDellaCategoria(macro.slug, { sotto: sottoSlug, misura, marchio, pagina: req.query.p })
    : null;

  res.render('cliente/categoria', {
    titolo: schedeTipi ? sotto.nome : macro.nome,
    macro,
    sottocategorie: schedeTipi ? tipi : sottocategorie,
    schedeTipi,
    sotto,
    sottoSlug,
    marchi: sottoSlug || sfogliaDiretto ? await catalogo.marchiNellaCategoria({ macroSlug: macro.slug, sotto: sottoSlug }) : [],
    marchio,
    misura,
    q,
    elenco,
    carrello: getCarrello(req),
  });
});

// ---------- Punti vendita sulla mappa ----------

// Mostra i punti vendita sulla mappa, con la distanza se l'utente ha condiviso la posizione. Il banco non ha più questa pagina (tolta dal suo menu il
// 14/10/2026): per lui è come se non esistesse (404).
router.get('/punti-vendita', requireLogin, async (req, res, next) => {
  if (req.session.user.ruolo === 'distributore') return next();
  const punti = await geo.puntiVendita();

  const mia = await geo.statoUtente(req.session.user.id);
  const conDistanza = punti.map((p) => {
    const km = mia.consenso ? geo.distanzaKm({ lat: mia.lat, lng: mia.lng }, { lat: p.geo_lat, lng: p.geo_lng }) : null;
    return { ...p, km, distanza: geo.formattaDistanza(km) };
  });
  // Con la posizione condivisa l'elenco parte dal punto vendita più vicino.
  if (mia.consenso) conDistanza.sort((a, b) => (a.km === null ? 1 : b.km === null ? -1 : a.km - b.km));

  const insegne = [...new Set(punti.map((p) => p.distributore))];

  res.render('cliente/punti_vendita', {
    titolo: 'Punti vendita',
    punti: conDistanza,
    insegne,
    citta: [...new Set(punti.map((p) => p.citta))],
  });
});

// ---------- Marchi ----------

// Mostra l'elenco dei marchi.
router.get('/marchi', requireRole('cliente'), async (req, res) => {
  res.render('cliente/marchi', { titolo: 'Marchi', marchi: await catalogo.marchi() });
});

// Mostra un marchio: le sue famiglie di prodotti, oppure (scelta una famiglia) i prodotti, con la ricerca dentro il marchio.
router.get('/marchi/:slug', requireRole('cliente'), async (req, res) => {
  const marca = await catalogo.marchio(req.params.slug);
  if (!marca) return res.status(404).render('comune/errore', { titolo: 'Non trovato', messaggio: 'Marchio non trovato.' });

  const famiglie = await catalogo.famiglieDelMarchio(marca.slug);
  const codice = req.query.famiglia || null;
  const famiglia = codice ? await catalogo.famigliaDelMarchio(marca.slug, codice) : null;
  const q = (req.query.q || '').trim();

  // Cercando dentro un marchio i risultati restano dentro quel marchio (e, se si sta sfogliando una famiglia, dentro quella famiglia).
  const elenco = q
    ? await cercaComeElenco(req, q, { brandSlug: marca.slug, famiglia: codice })
    : codice
    ? await catalogo.prodottiDelMarchio(marca.slug, codice, req.query.p)
    : null;

  res.render('cliente/marchio', { titolo: marca.nome, marca, famiglie, famiglia, q, elenco, carrello: getCarrello(req) });
});

module.exports = router;
