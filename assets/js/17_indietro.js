(function () {
  'use strict';

  // La freccia «‹» in alto porta alla pagina PRECEDENTE, non a un posto fisso come la home (richiesta esplicita dell'11/12/2026). Il link nella pagina (href) resta
  // come ripiego: vale quando non c'è una pagina precedente di questo sito (si è aperta la pagina da un link esterno o dall'icona dell'app) e per chi ha JavaScript spento.
  // Con la pagina precedente di questo stesso sito si usa la cronologia del browser, così si torna dov'era, con lo scorrimento di prima, anche da iPhone e Android.
  document.addEventListener('click', function (e) {
    const freccia = e.target.closest ? e.target.closest('a.icona-btn[aria-label="Indietro"]') : null;
    if (!freccia || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    let precedente = null;
    try { precedente = document.referrer ? new URL(document.referrer) : null; } catch (err) { precedente = null; }
    if (!precedente || precedente.origin !== window.location.origin || precedente.href === window.location.href || window.history.length < 2) return;
    // Le pagine dentro l'Account (Localizzazione, Notifiche, Storico aperto dalla scheda Account…) tornano SEMPRE all'Account (12/12/2026, richiesta
    // esplicita): se la pagina precedente è un'altra (per esempio la Home, dopo essere passati da una scheda all'altra), vale il link della freccia.
    if (freccia.getAttribute('href') === '/account' && precedente.pathname !== '/account') return;
    e.preventDefault();
    window.history.back();
  });
})();
