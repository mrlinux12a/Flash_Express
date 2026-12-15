// ---------- Il catalogo dentro l'ordine, in un foglio sopra il carrello (11/12/2026, richiesta esplicita) ----------
// «+ Aggiungi pezzi» del carrello non porta più via: apre un foglio che sale dal basso con dentro il catalogo (/catalogo, ricerca, «I pezzi che ordini di
// più», categorie, e da lì le pagine delle categorie). I pezzi si aggiungono come sempre (/api/carrello); «Fatto» chiude il foglio e ricarica il carrello coi
// pezzi e i conti nuovi. Senza script il link porta a /catalogo come prima.
// Dentro il foglio (la pagina è in un riquadro) a <html> si aggiunge la classe `in-foglio`: barra in basso, inviti e «Vai al carrello» si nascondono
// (assets/css/25_catalogo_foglio.css). Se il riquadro finisce comunque sul carrello, il foglio si chiude.
(function () {
  'use strict';
  let dentro = false;
  try { dentro = window.self !== window.top && window.parent.location.origin === window.location.origin; } catch (e) { dentro = false; }
  if (dentro) {
    document.documentElement.classList.add('in-foglio');
    // Sulla prima pagina del foglio la testata della pagina non serve (il foglio ha la sua, con «Fatto»); nelle categorie resta, con la freccia indietro.
    if (window.location.pathname === '/catalogo') document.documentElement.classList.add('in-foglio-radice');
    return;
  }

  const foglio = document.querySelector('[data-catalogo-foglio]');
  if (!foglio) return;
  const riquadro = foglio.querySelector('iframe');
  const chiudi = foglio.querySelector('[data-catalogo-foglio-chiudi]');
  let aperto = false;

  const apri = function (url) {
    if (aperto) return;
    aperto = true;
    if (!riquadro.getAttribute('src')) riquadro.setAttribute('src', url || '/catalogo');
    foglio.hidden = false;
    document.documentElement.classList.add('foglio-aperto');
    requestAnimationFrame(function () { foglio.classList.add('aperto'); });
  };
  const chiudiERicarica = function () {
    if (!aperto) return;
    aperto = false;
    foglio.classList.remove('aperto');
    document.documentElement.classList.remove('foglio-aperto');
    // Il carrello si rilegge: pezzi, totali e barra «Paga e invia» tornano giusti.
    window.location.reload();
  };

  document.addEventListener('click', function (e) {
    const link = e.target.closest('[data-apri-catalogo]');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // nuova scheda: si lascia fare
    e.preventDefault();
    apri(link.getAttribute('href'));
  });
  if (chiudi) chiudi.addEventListener('click', chiudiERicarica);
  document.addEventListener('keydown', function (e) { if (aperto && e.key === 'Escape') chiudiERicarica(); });
  riquadro.addEventListener('load', function () {
    try {
      const p = riquadro.contentWindow.location.pathname;
      if (p === '/carrello' || p === '/login' || p === '/') chiudiERicarica();
    } catch (err) { /* altra origine: non succede */ }
  });
})();
