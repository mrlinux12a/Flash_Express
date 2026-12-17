// ---------- «Rilievo morbido» (assets/css/30_rilievo.css): i due piccoli movimenti della home e della ricerca che il CSS da solo non sa fare ----------
// Solo nelle pagine con <body class="rilievo"> (home e /cerca). Le classi del verso delle domande («entra da destra / da sinistra») le mette
// assets/js/26_banconista.js, che sa se una risposta è stata data o tolta.
(function () {
  'use strict';

  if (!document.body || !document.body.classList.contains('rilievo')) return;

  // Ogni foto di una riga di prodotto va su un piccolo palco (fondo chiaro e ombra a terra): l'immagine finisce dentro uno <span class="riga-palco">.
  // Le righe le disegnano più script (ricerca live, banconista, «Mostra altri», la pagina /cerca): un osservatore le prende tutte appena entrano.
  // Solo le immagini figlie dirette della riga, quindi una già sul palco non si tocca più (e il cambio che fa l'osservatore stesso non lo richiama).
  function mettiSulPalco(radice) {
    radice.querySelectorAll('.riga-prod > img.riga-foto').forEach(function (img) {
      const palco = document.createElement('span');
      palco.className = 'riga-palco';
      img.replaceWith(palco);
      palco.appendChild(img);
    });
  }

  const risultati = document.getElementById('risultati');
  if (risultati && window.MutationObserver) {
    mettiSulPalco(risultati);
    new MutationObserver(function () { mettiSulPalco(risultati); }).observe(risultati, { childList: true, subtree: true });
  }

  // «N pezzi» della barra blu sopra la navbar: un saltino quando il numero cambia (lo cambiano più script: si guarda il testo).
  const pezzi = document.querySelector('[data-barra-pezzi]');
  if (pezzi && window.MutationObserver) {
    let prima = pezzi.textContent;
    new MutationObserver(function () {
      if (pezzi.textContent === prima) return;
      prima = pezzi.textContent;
      pezzi.classList.remove('rl-pop');
      void pezzi.offsetWidth; // così l'animazione riparte anche se era già in corso
      pezzi.classList.add('rl-pop');
    }).observe(pezzi, { childList: true, characterData: true, subtree: true });
  }
})();
