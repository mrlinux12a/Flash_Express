/* Ricerca delle vie in ogni campo dove si scrive un indirizzo (12/12/2026, richiesta esplicita): i campi con data-vie (sede legale della registrazione,
   indirizzo di consegna nel carrello e nel pagamento). Mentre si scrive chiede a /api/vie le vie simili, vicine alla posizione del telefono se c'è
   (window.FDPosizione) o a Genova, e le mostra in una tendina. Scegliendone una si scrivono la via e, nello stesso modulo, civico (se la voce lo ha e
   il campo è vuoto), CAP, città, provincia e le coordinate della consegna (dest_lat / dest_lng, che la mappa del pagamento segue). Si può sempre
   scrivere a mano: la tendina è solo un aiuto. Stesso aspetto della tendina dei comuni (assets/css 26_comuni.css). */
(function () {
  'use strict';
  document.querySelectorAll('input[data-vie]').forEach(function (campo, numero) {
    const radice = campo.closest('[data-consegna]') || campo.form || document;
    const trova = function (sel) { return radice.querySelector(sel); };
    const altri = {
      civico: trova('input[name="civico"]'),
      cap: trova('input[name="cap"]'),
      citta: trova('input[name="citta"]'),
      provincia: trova('input[name="provincia"]'),
      lat: trova('[data-dest-lat]'),
      lng: trova('[data-dest-lng]'),
    };

    const tendina = document.createElement('ul');
    tendina.className = 'comuni-tendina';
    tendina.id = 'vie-tendina-' + numero;
    tendina.setAttribute('role', 'listbox');
    tendina.hidden = true;
    // La tendina va sotto il campo: nel contenitore del campo (che diventa il riferimento della posizione).
    const contenitore = campo.parentNode;
    contenitore.classList.add('comuni-box');
    contenitore.appendChild(tendina);
    campo.setAttribute('role', 'combobox');
    campo.setAttribute('aria-autocomplete', 'list');
    campo.setAttribute('aria-controls', tendina.id);
    campo.setAttribute('aria-expanded', 'false');
    campo.setAttribute('autocomplete', 'off');

    let risultati = [];
    let scelto = -1;
    let attesa = null;
    let ultima = 0;

    function chiudi() {
      tendina.hidden = true;
      campo.setAttribute('aria-expanded', 'false');
      scelto = -1;
    }
    function evidenzia(i) {
      scelto = i;
      Array.prototype.forEach.call(tendina.children, function (li, j) { li.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
    }
    function mostra(lista) {
      risultati = lista;
      tendina.textContent = '';
      if (!lista.length) { chiudi(); return; }
      lista.forEach(function (v, i) {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        const nome = document.createElement('span');
        nome.className = 'comuni-nome';
        nome.textContent = v.via + (v.civico ? ' ' + v.civico : '');
        const sotto = document.createElement('span');
        sotto.className = 'comuni-sotto';
        sotto.textContent = [v.cap, v.citta + (v.provincia ? ' (' + v.provincia + ')' : ''), v.zona && v.zona !== v.citta ? v.zona : ''].filter(Boolean).join(' · ');
        li.appendChild(nome);
        li.appendChild(sotto);
        li.addEventListener('mousedown', function (e) { e.preventDefault(); scegli(i); });
        tendina.appendChild(li);
      });
      tendina.hidden = false;
      campo.setAttribute('aria-expanded', 'true');
      scelto = -1;
    }
    function scrivi(el, valore) {
      if (!el || valore === undefined || valore === null || valore === '') return;
      el.value = valore;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function scegli(i) {
      const v = risultati[i];
      if (!v) return;
      scrivi(campo, v.via);
      if (v.civico && altri.civico && !altri.civico.value.trim()) scrivi(altri.civico, v.civico);
      scrivi(altri.cap, v.cap);
      scrivi(altri.citta, v.citta);
      scrivi(altri.provincia, v.provincia);
      if (v.lat && v.lng) { scrivi(altri.lat, String(v.lat)); scrivi(altri.lng, String(v.lng)); }
      chiudi();
      // Il campo che resta da scrivere: di solito il civico.
      const prossimo = [altri.civico, altri.cap, altri.citta].find(function (el) { return el && !el.value.trim(); });
      if (prossimo) prossimo.focus();
    }
    function cerca() {
      const q = campo.value.trim();
      if (q.length < 3) { mostra([]); return; }
      const numeroRichiesta = ++ultima;
      let url = '/api/vie?q=' + encodeURIComponent(q);
      const pos = window.FDPosizione && window.FDPosizione.ultima && window.FDPosizione.ultima();
      if (pos && isFinite(pos.lat) && isFinite(pos.lng)) url += '&lat=' + pos.lat.toFixed(3) + '&lng=' + pos.lng.toFixed(3);
      fetch(url, { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : { vie: [] }; })
        .then(function (dati) {
          if (numeroRichiesta !== ultima || document.activeElement !== campo) return;
          mostra((dati && dati.vie) || []);
        })
        .catch(function () { /* senza rete il campo resta di testo normale */ });
    }

    campo.addEventListener('input', function (e) {
      if (!e.isTrusted) return; // il valore scritto da scegli() non riapre la tendina
      clearTimeout(attesa);
      attesa = setTimeout(cerca, 300);
    });
    campo.addEventListener('keydown', function (e) {
      if (tendina.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); evidenzia(Math.min(scelto + 1, risultati.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); evidenzia(Math.max(scelto - 1, 0)); }
      else if (e.key === 'Enter' && scelto >= 0) { e.preventDefault(); scegli(scelto); }
      else if (e.key === 'Escape') chiudi();
    });
    campo.addEventListener('blur', function () { setTimeout(chiudi, 120); });

    // Il CAP di Genova dalla tabella delle vie (12/12/2026): quando cambiano la via (scritta a mano) o il civico, se la città è Genova o vuota si chiede
    // /api/cap-via e, se la tabella lo sa, si scrive il CAP (alcune vie cambiano CAP coi civici pari/dispari o oltre un certo numero).
    let attesaCap = null;
    function aggiornaCap() {
      if (!altri.cap) return;
      const citta = altri.citta ? altri.citta.value.trim() : '';
      if (citta && !/^genova\b/i.test(citta)) return;
      const v = campo.value.trim();
      if (v.length < 3) return;
      const civico = altri.civico ? altri.civico.value.trim() : '';
      fetch('/api/cap-via?via=' + encodeURIComponent(v) + '&civico=' + encodeURIComponent(civico) + '&citta=' + encodeURIComponent(citta), { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (d) { if (d && d.cap && altri.cap.value !== d.cap) scrivi(altri.cap, d.cap); })
        .catch(function () {});
    }
    function piuTardi() { clearTimeout(attesaCap); attesaCap = setTimeout(aggiornaCap, 400); }
    campo.addEventListener('change', piuTardi);
    if (altri.civico) altri.civico.addEventListener('input', piuTardi);
  });
})();
