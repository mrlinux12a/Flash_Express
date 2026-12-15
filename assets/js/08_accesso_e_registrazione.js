/* Password con l'occhio (partials/comune/acc_campo.ejs): il pulsante parte nascosto, perché senza script non farebbe niente.
   Mostra o nasconde il testo del campo accanto e aggiorna etichetta e stato per chi usa uno screen reader. */
(function () {
  'use strict';
  const pulsanti = document.querySelectorAll('[data-mostra-password]');
  if (!pulsanti.length) return;
  pulsanti.forEach(function (pulsante) {
    pulsante.hidden = false;
    pulsante.addEventListener('click', function () {
      const campo = pulsante.parentNode.querySelector('input');
      if (!campo) return;
      const mostra = campo.type === 'password';
      campo.type = mostra ? 'text' : 'password';
      pulsante.setAttribute('aria-pressed', mostra ? 'true' : 'false');
      pulsante.setAttribute('aria-label', mostra ? 'Nascondi password' : 'Mostra password');
    });
  });
})();

/* Registrazione a passi (views/auth/registrati.ejs): un solo modulo diviso in tre fieldset, qui se ne mostra uno alla volta.
   "Avanti" controlla solo i campi del passo corrente (la validazione vera resta sul server); dopo un errore del server
   la pagina arriva già sul primo passo sbagliato (data-passo-iniziale). Senza script i tre blocchi restano tutti
   visibili e il modulo funziona come un modulo qualunque. */
(function () {
  'use strict';
  const radice = document.querySelector('[data-registrazione]');
  if (!radice) return;
  const form = radice.querySelector('[data-reg-form]');
  const passi = Array.prototype.slice.call(radice.querySelectorAll('[data-reg-passo]'));
  const segmenti = radice.querySelectorAll('.reg-avanzamento span');
  const avanti = radice.querySelector('[data-reg-avanti]');
  const indietro = radice.querySelector('[data-reg-indietro]');
  if (!form || passi.length < 2 || !avanti) return;

  const ultimo = passi.length - 1;
  let corrente = Math.min(passi.length, Math.max(1, Number(radice.getAttribute('data-passo-iniziale')) || 1)) - 1;

  // Un fieldset nascosto con un campo non valido farebbe fallire l'invio del browser senza un messaggio ("campo non
  // focalizzabile"): i controlli li facciamo noi, passo per passo, prima dell'invio.
  form.noValidate = true;
  radice.setAttribute('data-passi', 'attivi');

  function campiDel(indice) {
    return Array.prototype.slice.call(passi[indice].querySelectorAll('input, select, textarea'));
  }

  // Primo campo non valido del passo, o null.
  function primoSbagliato(indice) {
    return campiDel(indice).find(function (campo) { return !campo.checkValidity(); }) || null;
  }

  function mostra(indice, conFocus) {
    corrente = indice;
    passi.forEach(function (passo, i) { passo.hidden = i !== indice; });
    segmenti.forEach(function (segmento, i) { segmento.classList.toggle('fatto', i <= indice); });
    avanti.textContent = indice === ultimo ? "Crea l'anagrafica" : 'Avanti';
    if (conFocus) {
      window.scrollTo(0, 0);
      const primo = campiDel(indice).find(function (campo) { return campo.type !== 'radio'; });
      if (primo) primo.focus({ preventScroll: true });
    }
  }

  // Mostra il passo e fa uscire il messaggio del browser sul campo sbagliato.
  function segnala(indice, campo) {
    if (indice !== corrente) mostra(indice, false);
    campo.focus({ preventScroll: true });
    campo.reportValidity();
  }

  avanti.addEventListener('click', function (e) {
    if (corrente < ultimo) {
      e.preventDefault();
      const sbagliato = primoSbagliato(corrente);
      if (sbagliato) return segnala(corrente, sbagliato);
      return mostra(corrente + 1, true);
    }
    // Ultimo passo: prima di inviare si controllano tutti, e si torna sul primo che ha un problema.
    for (let i = 0; i <= ultimo; i++) {
      const sbagliato = primoSbagliato(i);
      if (sbagliato) {
        e.preventDefault();
        return segnala(i, sbagliato);
      }
    }
  });

  // Rete di sicurezza (invio con Invio da un campo, o da script): non deve partire un modulo con un passo sbagliato.
  form.addEventListener('submit', function (e) {
    for (let i = 0; i <= ultimo; i++) {
      const sbagliato = primoSbagliato(i);
      if (sbagliato) {
        e.preventDefault();
        return segnala(i, sbagliato);
      }
    }
  });

  if (indietro) {
    indietro.addEventListener('click', function (e) {
      if (corrente > 0) {
        e.preventDefault();
        mostra(corrente - 1, false);
        window.scrollTo(0, 0);
      }
    });
  }

  mostra(corrente, false);
})();


/* Selettore del profilo (views/auth/login.ejs): «Installatore | Corriere» in cima all'accesso. Ci sono già tutti e due i moduli: qui si mostra quello
   scelto senza ricaricare la pagina, si aggiornano i link che dipendono dal profilo (data-href-corriere / data-href-installatore) e l'indirizzo
   (/login o /login?profilo=corriere, così un ricaricamento resta sullo stesso lato). Il messaggio d'errore dell'altro lato sparisce. Senza script le due
   voci sono link normali e la pagina arriva già sul lato giusto. */
(function () {
  'use strict';
  const radice = document.querySelector('[data-accesso-profili]');
  if (!radice) return;
  const voci = radice.querySelectorAll('[data-profilo-scelta]');

  function scegli(profilo, conFocus) {
    if (radice.getAttribute('data-profilo') === profilo) return;
    radice.setAttribute('data-profilo', profilo);
    // Quello che si è già scritto passa all'altro profilo (12/12/2026, richiesta esplicita): nome utente/email e password.
    const campoProfilo = radice.querySelector('[data-profilo-campo]');
    if (campoProfilo && profilo !== 'corriere') campoProfilo.value = profilo;
    [['username', 'email'], ['password', 'password-corriere']].forEach(function (coppia) {
      const banco = radice.querySelector('#' + coppia[0]);
      const corriere = radice.querySelector('#' + coppia[1]);
      if (!banco || !corriere) return;
      const da = profilo === 'corriere' ? banco : corriere;
      const a = profilo === 'corriere' ? corriere : banco;
      if (da.value && !a.value) a.value = da.value;
    });
    voci.forEach(function (voce) {
      const aperta = voce.getAttribute('data-profilo-scelta') === profilo;
      voce.classList.toggle('attiva', aperta);
      if (aperta) voce.setAttribute('aria-current', 'page');
      else voce.removeAttribute('aria-current');
    });
    // `data-solo-profilo` può elencare più profili separati da spazi (es. il modulo con nome utente vale per installatore e distributore).
    radice.querySelectorAll('[data-solo-profilo]').forEach(function (el) {
      el.hidden = el.getAttribute('data-solo-profilo').split(' ').indexOf(profilo) === -1;
    });
    radice.querySelectorAll('[data-href-corriere]').forEach(function (link) {
      if (!link.hasAttribute('data-href-installatore')) link.setAttribute('data-href-installatore', link.getAttribute('href'));
      link.setAttribute('href', link.getAttribute(profilo === 'corriere' ? 'data-href-corriere' : 'data-href-installatore'));
    });
    const messaggio = radice.querySelector('[data-messaggio-accesso]');
    if (messaggio) messaggio.remove();
    try {
      history.replaceState(null, '', profilo === 'installatore' ? '/login' : '/login?profilo=' + profilo);
    } catch (e) { /* indirizzo non aggiornabile: la pagina funziona lo stesso */ }
    if (conFocus) {
      const campo = radice.querySelector('form:not([hidden]) input:not([type="hidden"])');
      if (campo) campo.focus({ preventScroll: true });
    }
  }

  voci.forEach(function (voce) {
    voce.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return; // apri in un'altra scheda: lascia fare al browser
      e.preventDefault();
      scegli(voce.getAttribute('data-profilo-scelta'), false);
    });
  });
})();
