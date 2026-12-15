/* iPhone / web app installata: la barra in basso (e le barre "Vai al carrello" / "Paga" sopra di lei) sono position: fixed e devono stare ferme sul bordo basso.
   Capita solo dopo la tastiera che iOS le lasci a metà schermo: in quel caso si scrive in --vv-sposta lo scarto, che il CSS applica come translateY.
   Mentre si scorre non si tocca niente (12/12/2026, richiesta esplicita: scorrendo in fretta la barra si muoveva e spariva): prima lo scarto si calcolava a
   ogni scroll contro l'altezza del layout, e quando Safari ritirava la sua barra la nostra veniva spinta fuori dallo schermo. Ora si misura solo dopo
   la tastiera e dove si trova DAVVERO un elemento fisso appoggiato in fondo: se è già al suo posto lo scarto è zero. Con la pagina ingrandita (pinch) niente. */
(function () {
  const ua = navigator.userAgent || '';
  const suIos = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const vv = window.visualViewport;
  if (!suIos || !vv) return;
  const radice = document.documentElement;
  const sonda = document.createElement('div');
  sonda.setAttribute('aria-hidden', 'true');
  sonda.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;visibility:hidden;pointer-events:none';
  document.body.appendChild(sonda);
  const aggiorna = function () {
    let sposta = 0;
    if (Math.abs(vv.scale - 1) < 0.01) {
      const scarto = vv.offsetTop + vv.height - sonda.getBoundingClientRect().bottom;
      if (Math.abs(scarto) >= 2) sposta = Math.round(scarto);
    }
    radice.style.setProperty('--vv-sposta', sposta + 'px');
  };
  // La correzione vive solo subito dopo la tastiera: al primo tocco o scorrimento si azzera, così mentre si scorre la barra è un normale elemento fisso.
  const azzera = function () { radice.style.setProperty('--vv-sposta', '0px'); };
  document.addEventListener('focusout', function (e) {
    if (e.target && e.target.matches && e.target.matches('input, textarea, select')) setTimeout(aggiorna, 500);
  });
  window.addEventListener('touchstart', azzera, { passive: true });
  window.addEventListener('scroll', azzera, { passive: true });
  window.addEventListener('pageshow', azzera);
  window.addEventListener('orientationchange', azzera);
})();

/* Il vecchio ritorno di "Catalogo" all'ultima pagina di catalogo (21/10/2026) è stato tolto il 12/12/2026: faceva puntare «Home» all'ultima categoria
   vista («home non ti deve portare a catalogo»). Ora ogni scheda della barra ha il suo percorso e lo ricorda: assets/js/23_schede.js. */
