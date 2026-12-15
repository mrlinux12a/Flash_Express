/* Ricerca dei comuni nel campo «Città» della registrazione (views/auth/registrati.ejs, 11/12/2026, richiesta esplicita). Mentre si scrive chiede a
   /api/comuni i comuni simili (refusi, accenti e apostrofi perdonati) e li mostra in una tendina sotto il campo. Scegliendone uno si scrivono città,
   provincia e, se il campo CAP è vuoto o non è di quel comune, il primo CAP del comune. Si può sempre scrivere a mano: la tendina è solo un aiuto. */
(function () {
  'use strict';
  // Ogni campo «Città» con data-comuni (registrazione e indirizzo di consegna, 12/12/2026) ha la sua tendina.
  document.querySelectorAll('input[name="citta"][data-comuni]').forEach(function (campo, numero) {
  const modulo = campo.form || campo.closest('[data-consegna]');
  const provincia = modulo && modulo.querySelector('input[name="provincia"]');
  const cap = modulo && modulo.querySelector('input[name="cap"]');

  const tendina = document.createElement('ul');
  tendina.className = 'comuni-tendina';
  tendina.id = 'comuni-tendina-' + numero;
  tendina.setAttribute('role', 'listbox');
  tendina.hidden = true;
  campo.parentNode.classList.add('comuni-box');
  campo.parentNode.appendChild(tendina);
  campo.setAttribute('role', 'combobox');
  campo.setAttribute('aria-autocomplete', 'list');
  campo.setAttribute('aria-controls', tendina.id);
  campo.setAttribute('aria-expanded', 'false');
  campo.setAttribute('autocomplete', 'off');

  let risultati = [];
  let scelto = -1;
  let attesa = null;
  let ultimaRichiesta = 0;

  function chiudi() {
    tendina.hidden = true;
    campo.setAttribute('aria-expanded', 'false');
    scelto = -1;
  }

  function evidenzia(i) {
    scelto = i;
    Array.prototype.forEach.call(tendina.children, function (li, j) {
      li.setAttribute('aria-selected', j === i ? 'true' : 'false');
    });
  }

  function mostra(lista) {
    risultati = lista;
    tendina.textContent = '';
    if (!lista.length) { chiudi(); return; }
    lista.forEach(function (c, i) {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      const nome = document.createElement('span');
      nome.className = 'comuni-nome';
      nome.textContent = c.nome;
      const sotto = document.createElement('span');
      sotto.className = 'comuni-sotto';
      sotto.textContent = (c.nomeProvincia || c.provincia) + (c.provincia ? ' (' + c.provincia + ')' : '') + (c.cap.length === 1 ? ' · ' + c.cap[0] : '');
      li.appendChild(nome);
      li.appendChild(sotto);
      // mousedown (non click): arriva prima che il campo perda il fuoco e chiuda la tendina.
      li.addEventListener('mousedown', function (e) { e.preventDefault(); scegli(i); });
      tendina.appendChild(li);
    });
    tendina.hidden = false;
    campo.setAttribute('aria-expanded', 'true');
    scelto = -1;
  }

  function scegli(i) {
    const c = risultati[i];
    if (!c) return;
    campo.value = c.nome;
    if (provincia && c.provincia) provincia.value = c.provincia;
    if (cap && c.cap.length && (!/^\d{5}$/.test(cap.value.trim()) || c.cap.indexOf(cap.value.trim()) === -1)) cap.value = c.cap[0];
    [campo, provincia, cap].forEach(function (el) { if (el) el.dispatchEvent(new Event('input', { bubbles: true })); });
    chiudi();
  }

  function cerca() {
    const q = campo.value.trim();
    if (q.length < 2) { mostra([]); return; }
    const numero = ++ultimaRichiesta;
    fetch('/api/comuni?q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : { comuni: [] }; })
      .then(function (dati) {
        if (numero !== ultimaRichiesta || document.activeElement !== campo) return; // una risposta vecchia o il campo già lasciato
        mostra((dati && dati.comuni) || []);
      })
      .catch(function () { /* senza rete il campo resta di testo normale */ });
  }

  campo.addEventListener('input', function (e) {
    if (!e.isTrusted) return; // l'evento mandato da scegli() non riapre la tendina
    clearTimeout(attesa);
    attesa = setTimeout(cerca, 180);
  });
  campo.addEventListener('keydown', function (e) {
    if (tendina.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); evidenzia(Math.min(scelto + 1, risultati.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); evidenzia(Math.max(scelto - 1, 0)); }
    else if (e.key === 'Enter' && scelto >= 0) { e.preventDefault(); scegli(scelto); }
    else if (e.key === 'Escape') chiudi();
  });
  campo.addEventListener('blur', function () { setTimeout(chiudi, 120); });
  });
})();
