/* L'animazione d'apertura (18/12/2026, richiesta esplicita: la proposta A «Sfreccia» del canvas, «portala in web app»). Il logo Flash Express
   arriva veloce da sinistra con le strisce di velocità, frena con un piccolo rimbalzo, un riflesso lo attraversa e poi sfuma sulla pagina:
   1,3 s in tutto. Si carica nella <head> (partials/comune/app_head.ejs e auth/landing.ejs) così la pagina non si vede prima del logo.
   Una volta per sessione del browser (sessionStorage): aprendo la web app installata o una scheda nuova si rivede, navigando fra le pagine no.
   Non si mostra dentro il foglio del catalogo (iframe) né con «riduci movimento»; se il logo (public/img/apertura/icona.webp) non è pronto
   entro 1,5 s si salta, un tocco la chiude subito e dopo 4 s la pagina torna comunque. Spiegata in docs/aspetto-grafico.md, «Animazione d'apertura». */
(function () {
  'use strict';
  var CHIAVE = 'fd.apertura.vista';
  try {
    if (window.top !== window.self) return;
    if (sessionStorage.getItem(CHIAVE)) return;
    sessionStorage.setItem(CHIAVE, '1');
  } catch (e) { return; }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Il blu notte dello sfondo intorno al logo.
  var NOTTE = '#0c2544';
  var html = document.documentElement;
  html.classList.add('fd-apertura');
  var stile = document.createElement('style');
  stile.textContent =
    // Finché c'è l'animazione la pagina resta nascosta sotto il blu notte (e non scorre).
    'html.fd-apertura,html.fd-apertura body{background:' + NOTTE + '!important;overflow:hidden!important}' +
    'html.fd-apertura body>:not(#fd-apertura){visibility:hidden!important}' +
    '#fd-apertura{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;overflow:hidden;' +
    'background:' + NOTTE + ';transition:opacity .3s ease-in;-webkit-tap-highlight-color:transparent}' +
    '#fd-apertura.via{opacity:0;pointer-events:none}' +
    '#fd-apertura .fa-logo{position:relative;width:220px;height:220px;transition:transform .3s ease-in}' +
    '#fd-apertura.via .fa-logo{transform:scale(1.12)}' +
    // La corsa: entra inclinato e allungato, supera di poco il centro, torna indietro e si ferma.
    '#fd-apertura .fa-corsa{position:absolute;top:0;right:0;bottom:0;left:0;visibility:hidden}' +
    '#fd-apertura.parti .fa-corsa{visibility:visible;animation:fa-corsa .56s both}' +
    '@keyframes fa-corsa{0%{transform:translateX(-380px) skewX(-16deg) scaleX(1.15);animation-timing-function:cubic-bezier(.2,.75,.3,1)}' +
    '60%{transform:translateX(14px) skewX(-3deg) scaleX(1);animation-timing-function:ease-in-out}80%{transform:translateX(-4px) skewX(4deg)}100%{transform:none}}' +
    // Le tre strisce di velocità dietro al logo: si allungano durante la corsa e si ritirano quando frena.
    '#fd-apertura .fa-righe{position:absolute;right:100%;top:0;bottom:0;width:190px;margin-right:6px}' +
    '#fd-apertura .fa-righe i{position:absolute;right:0;height:6px;border-radius:3px;background:linear-gradient(90deg,rgba(255,122,26,0),#ff7a1a);' +
    'transform-origin:right center;opacity:0}' +
    '#fd-apertura .fa-righe i:nth-child(1){top:34%;width:130px}' +
    '#fd-apertura .fa-righe i:nth-child(2){top:47%;width:180px;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.85))}' +
    '#fd-apertura .fa-righe i:nth-child(3){top:60%;width:120px}' +
    '#fd-apertura.parti .fa-righe i{animation:fa-riga .64s ease-out both}' +
    '@keyframes fa-riga{0%{transform:scaleX(.4);opacity:1}55%{transform:scaleX(1);opacity:1}100%{transform:scaleX(0);opacity:0}}' +
    '#fd-apertura .fa-ombra,#fd-apertura .fa-vetro{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:20.3%}' +
    '#fd-apertura .fa-ombra{box-shadow:0 18px 40px rgba(3,12,28,.45)}' +
    '#fd-apertura .fa-vetro{overflow:hidden}' +
    '#fd-apertura img{position:absolute;top:0;left:0;width:100%;height:100%;display:block}' +
    // Il riflesso che attraversa il logo appena si è fermato.
    '#fd-apertura .fa-banda{position:absolute;top:-25%;bottom:-25%;left:0;width:42%;opacity:0;' +
    'background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.42) 50%,rgba(255,255,255,0))}' +
    '#fd-apertura.parti .fa-banda{animation:fa-luce .48s ease-in-out .56s both}' +
    '@keyframes fa-luce{from{transform:translateX(-140%) skewX(-18deg);opacity:1}to{transform:translateX(340%) skewX(-18deg);opacity:1}}';
  document.head.appendChild(stile);

  // La barra di stato del telefono (theme-color) diventa blu notte come l'animazione, poi torna com'era.
  var tema = document.querySelector('meta[name="theme-color"]');
  var temaPrima = tema ? tema.getAttribute('content') : null;
  if (tema) tema.setAttribute('content', NOTTE);

  // Il logo comincia a scaricarsi subito, mentre arriva il resto della pagina. ?v= va cambiato se si cambia l'immagine (il browser la tiene 7 giorni).
  var logo = new Image();
  logo.alt = '';
  logo.decoding = 'async';
  logo.src = '/img/apertura/icona.webp?v=2';

  var finito = false;
  var partita = false;
  var velo = null;

  // Fine dell'animazione (o salto): la pagina ricompare sotto il velo, che sfuma e poi si toglie.
  function chiudi() {
    if (finito) return;
    finito = true;
    html.classList.remove('fd-apertura');
    if (tema && temaPrima !== null) tema.setAttribute('content', temaPrima);
    if (!velo) return;
    velo.classList.add('via');
    setTimeout(function () { if (velo.parentNode) velo.parentNode.removeChild(velo); }, 350);
  }
  // Rete di sicurezza: in ogni caso dopo 4 s la pagina torna visibile.
  setTimeout(chiudi, 4000);

  // Il logo è pronto: parte la corsa; dopo 1 s comincia la dissolvenza (0,3 s) sulla pagina.
  function parti() {
    if (finito || partita) return;
    partita = true;
    velo.classList.add('parti');
    setTimeout(chiudi, 1000);
  }

  // Mette il velo nella pagina appena c'è il <body> e aspetta che il logo sia pronto.
  function monta() {
    if (finito || velo || !document.body) return;
    velo = document.createElement('div');
    velo.id = 'fd-apertura';
    velo.setAttribute('aria-hidden', 'true');
    velo.innerHTML = '<div class="fa-logo"><div class="fa-corsa"><div class="fa-righe"><i></i><i></i><i></i></div>' +
      '<div class="fa-ombra"></div><div class="fa-vetro"><div class="fa-banda"></div></div></div></div>';
    var corsa = velo.querySelector('.fa-corsa');
    corsa.insertBefore(logo, corsa.querySelector('.fa-vetro'));
    document.body.appendChild(velo);
    velo.addEventListener('click', chiudi);
    var pronto = logo.decode ? logo.decode() : new Promise(function (ok, ko) {
      if (logo.complete && logo.naturalWidth) ok();
      else { logo.onload = ok; logo.onerror = ko; }
    });
    pronto.then(parti, chiudi);
    // Rete lenta: se il logo non è pronto entro 1,5 s, niente attesa, si va alla pagina.
    setTimeout(function () { if (!partita) chiudi(); }, 1500);
  }
  // Lo script sta nella <head>: il <body> non c'è ancora. Si riprova a ogni fotogramma (così il logo parte senza aspettare il resto della
  // pagina e app.js) e, al più tardi, quando la pagina è stata letta tutta.
  function aspettaBody() {
    if (finito || velo) return;
    if (document.body) monta();
    else requestAnimationFrame(aspettaBody);
  }
  aspettaBody();
  document.addEventListener('DOMContentLoaded', monta);
})();
