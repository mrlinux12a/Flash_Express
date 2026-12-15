// ---------- Conferma dentro la pagina (11/12/2026) ----------
// Al posto della finestra del browser (confirm): i form con data-conferma="domanda" chiedono conferma con un foglio della pagina, «Annulla» e il pulsante
// data-conferma-si (di norma «Conferma»). Motivo: confirm() su alcuni browser e nelle web app installate non si vede o viene annullato da solo (il browser
// integrato dell'app di sviluppo rispondeva «Annulla»), e non ha l'aspetto del sito. Il form parte solo col «sì»; senza script il form parte e basta.
(function () {
  'use strict';
  let foglio = null;
  function crea() {
    foglio = document.createElement('div');
    foglio.className = 'conferma-velo';
    foglio.hidden = true;
    foglio.innerHTML = '<div class="conferma-foglio" role="alertdialog" aria-modal="true" aria-labelledby="conferma-testo">' +
      '<p class="conferma-testo" id="conferma-testo"></p>' +
      '<div class="conferma-azioni"><button type="button" class="conferma-no">Annulla</button><button type="button" class="conferma-si"></button></div></div>';
    document.body.appendChild(foglio);
    return foglio;
  }
  function chiedi(testo, si) {
    return new Promise(function (risolvi) {
      const f = foglio || crea();
      f.querySelector('.conferma-testo').textContent = testo;
      const bottoneSi = f.querySelector('.conferma-si');
      const bottoneNo = f.querySelector('.conferma-no');
      bottoneSi.textContent = si || 'Conferma';
      f.hidden = false;
      bottoneNo.focus();
      const fine = function (risposta) {
        f.hidden = true;
        bottoneSi.onclick = bottoneNo.onclick = f.onclick = document.onkeydown = null;
        risolvi(risposta);
      };
      bottoneSi.onclick = function () { fine(true); };
      bottoneNo.onclick = function () { fine(false); };
      f.onclick = function (e) { if (e.target === f) fine(false); }; // tocco fuori dal foglio = annulla
      document.onkeydown = function (e) { if (e.key === 'Escape') fine(false); };
    });
  }
  window.FDConferma = chiedi; // per i pulsanti che non sono in un form (popup «Ispeziona» del banco)
  document.addEventListener('submit', function (e) {
    const form = e.target;
    // La domanda può stare sul form o sul pulsante premuto (un form con «Accetta» e «Non disponibile»).
    const chi = e.submitter && e.submitter.hasAttribute('data-conferma') ? e.submitter : form;
    if (!chi || !chi.hasAttribute || !chi.hasAttribute('data-conferma')) return;
    const pulsante = e.submitter;
    if (form.dataset.confermato === '1') { delete form.dataset.confermato; return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    chiedi(chi.getAttribute('data-conferma'), chi.getAttribute('data-conferma-si')).then(function (si) {
      if (!si) return;
      form.dataset.confermato = '1';
      if (form.requestSubmit) form.requestSubmit(pulsante || undefined); else form.submit();
    });
  }, true);
})();
