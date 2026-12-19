// ---------- Ogni scheda della barra in basso ha il suo percorso e lo ricorda (12/12/2026, richieste esplicite) ----------
// Come le app del telefono: Home, Stato ordini e Account sono tre percorsi indipendenti. Una pagina aperta da una scheda resta di quella
// scheda (lo Storico aperto da Account è di Account, una categoria aperta dalla Home è della Home): nella barra resta accesa quella scheda e la freccia
// «indietro» in alto, se portava alla home, porta all'inizio della scheda (Account → /account). Toccando un'altra scheda si torna dove la si era
// lasciata (pagina, altezza, tendine aperte come gli ordini espansi dello Storico); toccando di nuovo la scheda in cui sei si torna al suo inizio.
// «Stato ordini» per richieste e ordini porta sempre a quello del momento: ricorda solo le pagine fuori dagli ordini.
// Il ricordo vive in sessionStorage (solo questa finestra, sparisce chiudendo l'app). Nel catalogo dentro il foglio del carrello non si fa niente.
// Solo la barra dell'installatore (partials/cliente/nav.ejs, link con data-scheda): anche il banco ha una `.navbar .interno`, e prima le sue pagine
// ereditavano la scheda «Account» e la ricordavano come /distributore; rientrati come installatore nella stessa finestra, «Account» portava lì (403).
// Il ricordo è di un solo account (data-utente sulla barra): se nella finestra entra qualcun altro, quello di prima si butta (17/12/2026).
(function () {
  if (document.documentElement.classList.contains('in-foglio')) return;
  const barra = document.querySelector('.navbar .interno');
  if (!barra || !barra.querySelector('a[data-scheda]')) return;
  const CHIAVE = 'fd.scheda.';
  const VAI = 'fd.scheda.vai';
  const ULTIMA = 'fd.scheda.ultima';
  const UTENTE = 'fd.scheda.utente';
  const INVIATA = 'fd.scheda.inviata';
  const INIZIO = { home: '/home', ordini: '/ordini', account: '/account' };
  const leggi = function (k) { try { return JSON.parse(window.sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const scrivi = function (k, v) { try { if (v === null) window.sessionStorage.removeItem(k); else window.sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* niente archivio */ } };
  const qui = function () { return window.location.pathname + window.location.search; };
  const utente = barra.parentNode.getAttribute('data-utente') || '';
  if (leggi(UTENTE) !== utente) {
    try {
      Object.keys(window.sessionStorage).forEach(function (k) { if (k.indexOf(CHIAVE) === 0) window.sessionStorage.removeItem(k); });
    } catch (e) { /* niente archivio */ }
    scrivi(UTENTE, utente);
  }
  // La scheda di un link della barra: data-scheda, o «ordini» per l'icona di Stato ordini (che si ridisegna da sola).
  const schedaDi = function (a) { return a.getAttribute('data-scheda') || (a.classList.contains('nav-ordini') ? 'ordini' : null); };
  const linkDi = function (s) { return Array.prototype.slice.call(barra.querySelectorAll('a')).find(function (a) { return schedaDi(a) === s; }) || null; };
  const tendine = function () { return Array.prototype.slice.call(document.querySelectorAll('.contenuto details')); };

  // La scheda di questa pagina. Le pagine d'inizio (/home, /account e le sue voci, richieste e ordini) e il carrello sono della scheda che il
  // server accende; tutte le altre (categorie, ricerca, Storico, Profilo…) sono della scheda da cui ci si è arrivati.
  const accesa = barra.querySelector('a.attivo');
  const p = window.location.pathname;
  const radice = p === '/home' || p === '/catalogo' || p === '/carrello' || /^\/account(\/|$)/.test(p) || /^\/(ordini|richieste)(\/|$)/.test(p);
  // Arrivati toccando una scheda: la pagina è di quella scheda, qualunque fosse la pagina di prima.
  const vai = leggi(VAI);
  const daScheda = vai && vai.url === qui() ? vai.scheda : null;
  const prima = daScheda || leggi(ULTIMA);
  const ereditata = INIZIO[prima] ? prima : null; // un ricordo della vecchia scheda «Catalogo» non vale più
  let scheda;
  if (radice || !ereditata) {
    scheda = accesa ? schedaDi(accesa) : null;
  } else {
    scheda = ereditata;
    // Nella barra si accende la scheda del percorso, e la freccia «indietro» che portava alla home porta al suo inizio.
    const giusto = linkDi(scheda);
    if (giusto && giusto !== accesa) {
      if (accesa) accesa.classList.remove('attivo');
      giusto.classList.add('attivo');
    }
    const indietro = document.querySelector('.appbar a.icona-btn[aria-label="Indietro"]');
    if (indietro && indietro.getAttribute('href') === '/home' && INIZIO[scheda]) indietro.setAttribute('href', INIZIO[scheda]);
  }
  scrivi(ULTIMA, scheda);

  // Ordine inviato (schermata di attesa): la Home dimentica dove si era (categoria, ricerca) e torna al suo inizio, cioè al catalogo (19/12/2026,
  // richiesta esplicita). Una volta sola per richiesta: riaprendo la stessa attesa, il percorso fatto dopo l'invio resta.
  const attesa = document.querySelector('.contenuto[data-attesa]');
  if (attesa && leggi(INVIATA) !== attesa.getAttribute('data-attesa')) {
    scrivi(CHIAVE + 'home', null);
    scrivi(INVIATA, attesa.getAttribute('data-attesa'));
  }

  // Arrivati da una scheda: si riaprono le tendine e si torna all'altezza di prima (dopo il disegno, e di nuovo a pagina caricata).
  if (vai) {
    scrivi(VAI, null);
    if (vai.url === qui()) {
      const lista = tendine();
      (vai.aperti || []).forEach(function (i) { if (lista[i]) lista[i].open = true; });
      if (vai.y > 0) {
        if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
        const scendi = function () { window.scrollTo(0, vai.y); };
        requestAnimationFrame(scendi);
        window.addEventListener('load', scendi, { once: true });
      }
    }
  }

  // Si ricorda pagina, altezza e tendine aperte del percorso, mentre scorri, quando apri o chiudi una tendina e quando lasci la pagina.
  if (scheda) {
    let attesa = null;
    // L'altezza si legge mentre si scorre, non quando si lascia la pagina: in quel momento può risultare in cima.
    const altezza = function () { return Math.round(window.scrollY || 0); };
    let y = altezza();
    const ricorda = function () {
      const aperti = [];
      tendine().forEach(function (d, i) { if (d.open) aperti.push(i); });
      scrivi(CHIAVE + scheda, { url: qui(), y: y, aperti: aperti });
    };
    const presto = function () { y = altezza(); clearTimeout(attesa); attesa = setTimeout(ricorda, 150); };
    ricorda();
    window.addEventListener('scroll', presto, { passive: true });
    document.addEventListener('toggle', presto, true);
    window.addEventListener('pagehide', ricorda);
  }

  barra.addEventListener('click', function (e) {
    const link = e.target.closest('a');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
    const verso = schedaDi(link);
    if (!verso) return; // Carrello
    if (verso === scheda) { scrivi(CHIAVE + verso, null); if (INIZIO[verso] && link.getAttribute('href') !== INIZIO[verso] && verso !== 'ordini') { e.preventDefault(); window.location.href = INIZIO[verso]; } return; } // stessa scheda: al suo inizio
    const ricordo = leggi(CHIAVE + verso);
    if (!ricordo || !ricordo.url) return; // mai aperta: al suo inizio
    if (verso === 'ordini' && /^\/(ordini|richieste)(\/|$)/.test(ricordo.url)) return; // ordini e richieste: sempre quello del momento
    e.preventDefault();
    scrivi(VAI, { url: ricordo.url, y: ricordo.y, aperti: ricordo.aperti, scheda: verso });
    window.location.href = ricordo.url;
  });
})();
