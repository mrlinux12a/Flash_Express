/* Il video di lancio all'apertura (11/12/2026, richiesta esplicita: «mettilo in apertura dell'app, http/https, web app»). Si carica nella <head>
   (partials/comune/app_head.ejs e auth/landing.ejs) così la pagina non si vede prima del video. Una volta per sessione del browser (sessionStorage):
   aprendo la web app installata o una scheda nuova si rivede, navigando fra le pagine no. Il video (public/video/lancio.mp4, 8 s) parte muto
   (il telefono non fa partire da solo un video col suono) e a schermo intero; alla fine, toccandolo o con «Salta» sparisce e resta la pagina.
   Non si mostra: dentro il foglio del catalogo (iframe), con «riduci movimento» o «risparmio dati» attivi, se il video non parte entro 3 s. */
(function () {
  'use strict';
  var CHIAVE = 'fd.lancio.visto';
  try {
    if (window.top !== window.self) return;
    if (sessionStorage.getItem(CHIAVE)) return;
    sessionStorage.setItem(CHIAVE, '1');
  } catch (e) { return; }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;

  var html = document.documentElement;
  html.classList.add('fd-lancio');
  var stile = document.createElement('style');
  stile.textContent =
    'html.fd-lancio,html.fd-lancio body{background:#000!important;overflow:hidden!important}' +
    'html.fd-lancio body>:not(#fd-lancio){visibility:hidden!important}' +
    '#fd-lancio{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:#000;transition:opacity .35s ease}' +
    '#fd-lancio.via{opacity:0}' +
    '#fd-lancio video{width:100%;height:100%;object-fit:cover}' +
    // Il video è verticale (1080×1920): su uno schermo orizzontale (computer) si vede intero, con il nero ai lati.
    '@media (orientation:landscape){#fd-lancio video{object-fit:contain}}' +
    '#fd-lancio button{position:absolute;right:16px;top:calc(env(safe-area-inset-top,0px) + 14px);min-height:44px;padding:0 16px;border:0;border-radius:999px;' +
    'background:rgba(255,255,255,.18);color:#fff;font:700 15px/1 system-ui,sans-serif;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);cursor:pointer}';
  document.head.appendChild(stile);

  var finito = false;
  var velo = null;
  function chiudi() {
    if (finito) return;
    finito = true;
    html.classList.remove('fd-lancio');
    if (!velo) return;
    velo.classList.add('via');
    setTimeout(function () { if (velo && velo.parentNode) velo.parentNode.removeChild(velo); }, 400);
  }
  // Rete di sicurezza: in ogni caso dopo 11 s la pagina torna visibile.
  setTimeout(chiudi, 11000);

  function monta() {
    if (finito) return;
    velo = document.createElement('div');
    velo.id = 'fd-lancio';
    velo.setAttribute('role', 'presentation');
    var video = document.createElement('video');
    video.src = '/video/lancio.mp4';
    video.muted = true;
    video.defaultMuted = true;
    video.autoplay = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.preload = 'auto';
    var salta = document.createElement('button');
    salta.type = 'button';
    salta.textContent = 'Salta';
    velo.appendChild(video);
    velo.appendChild(salta);
    document.body.appendChild(velo);
    video.addEventListener('ended', chiudi);
    video.addEventListener('error', chiudi);
    velo.addEventListener('click', chiudi);
    var partito = false;
    video.addEventListener('playing', function () { partito = true; });
    var prova = video.play();
    if (prova && prova.catch) prova.catch(chiudi);
    // Rete lenta: se il video non è partito entro 3 s, niente attesa, si va alla pagina.
    setTimeout(function () { if (!partito) chiudi(); }, 3000);
  }
  if (document.body) monta();
  else document.addEventListener('DOMContentLoaded', monta);
})();
