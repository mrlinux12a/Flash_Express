// ---------- La ricevuta dentro la pagina (13/12/2026, richiesta esplicita) ----------
// Toccando «Ricevuta», «Ricevuta rimborso» o «Ricevute del mese» non si apre più un'altra scheda col PDF: sale un foglio sopra la pagina con la ricevuta
// (il server la manda con ?vista=pagina) e il tasto «Scarica PDF». Si chiude con «Chiudi», Esc o il «indietro» del telefono. Senza script il link apre il PDF.
(function () {
  'use strict';
  const LINK = 'a[href*="/ricevuta.pdf"], a[href*="/ricevuta-rimborso.pdf"], a[href*="/ricevute.pdf"]';
  let foglio = null;

  const togli = function () {
    if (!foglio) return;
    foglio.remove();
    foglio = null;
    document.documentElement.classList.remove('rc-aperto');
  };
  const chiudi = function () {
    if (!foglio) return;
    if (window.history.state && window.history.state.ricevuta) window.history.back(); // il popstate qui sotto toglie il foglio
    else togli();
  };

  const apri = function (href) {
    foglio = document.createElement('div');
    foglio.className = 'rc-foglio';
    foglio.setAttribute('role', 'dialog');
    foglio.setAttribute('aria-modal', 'true');
    foglio.setAttribute('aria-label', 'Ricevuta');
    foglio.innerHTML = '<div class="rc-barra"><button type="button" class="rc-chiudi">Chiudi</button></div><div class="rc-corpo">Carico la ricevuta…</div>';
    document.body.appendChild(foglio);
    document.documentElement.classList.add('rc-aperto');
    window.history.pushState({ ricevuta: true }, '');
    foglio.querySelector('.rc-chiudi').addEventListener('click', chiudi);
    foglio.querySelector('.rc-chiudi').focus();
    const corpo = foglio.querySelector('.rc-corpo');
    fetch(href + (href.indexOf('?') < 0 ? '?' : '&') + 'vista=pagina', { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok || r.redirected) throw new Error('ricevuta');
        return r.text();
      })
      .then(function (html) { corpo.innerHTML = html; })
      .catch(function () { corpo.textContent = 'La ricevuta non si è aperta. Chiudi e riprova.'; });
  };

  document.addEventListener('click', function (e) {
    const link = e.target.closest(LINK);
    if (!link || link.classList.contains('rc-scarica') || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
    e.preventDefault();
    if (!foglio) apri(link.getAttribute('href'));
  });
  window.addEventListener('popstate', togli);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') chiudi(); });
})();
