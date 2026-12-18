/* Pagina di pagamento (views/cliente/pagamento.ejs): monta il form di Stripe (Payment Element) e conferma il pagamento.
   La carta la raccoglie Stripe dentro il suo iframe: qui non passa. Con la carta solo "bloccata" (capture_method
   manual) il PaymentIntent arriva a `requires_capture`; poi si va su /pagamento/esito, dove il server verifica con
   Stripe e fa nascere la richiesta. Con il 3-D Secure Stripe porta fuori e riporta da solo allo stesso indirizzo. */
(function () {
  'use strict';
  const radice = document.querySelector('[data-pagamento]');
  if (!radice) return;
  const pulsante = radice.querySelector('[data-pag-paga]');
  const messaggio = radice.querySelector('[data-pag-messaggio]');
  const etichetta = pulsante.textContent;
  // Con questi metodi il tasto «Paga» diventa la loro icona con il nome (12/12/2026, richiesta esplicita).
  const svg = function (dentro) { return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' + dentro + '</svg>'; };
  const MARCHI = {
    satispay: ['Satispay', svg('<path fill="#fff" d="M12 2l5 5-5 5 5 5-5 5-5-5 5-5-5-5z"/>')],
    paypal: ['PayPal', svg('<path fill="#fff" d="M6 3h7.5c3.3 0 5 1.8 4.6 4.6-.5 3.4-2.8 5-6.100 5H9.700L8.800 19H4.500z"/><path fill="#fff" d="M9.5 7.500h6.300c2.600.3 3.900 2 3.400 4.600-.6 3-2.800 4.400-5.700 4.400h-1.700L11 22H7.200z" opacity=".85"/>')],
    apple_pay: ['Apple Pay', svg('<path fill="currentColor" d="M16.4 12.700c0-2.400 2-3.500 2.100-3.600-1.100-1.700-2.900-1.900-3.500-1.900-1.500-.2-2.900.9-3.600.9s-1.900-.9-3.100-.8c-1.600 0-3.1.9-3.900 2.400-1.700 2.900-.4 7.200 1.200 9.500.8 1.200 1.700 2.500 3 2.400 1.200 0 1.700-.8 3.100-.8s1.900.8 3.200.8 2.100-1.200 2.900-2.300c.9-1.300 1.3-2.600 1.300-2.700 0 0-2.700-1-2.700-3.900zM14 5.600c.7-.8 1.100-1.900 1-3.100-1 0-2.200.7-2.900 1.500-.6.7-1.200 1.900-1 3 1.100.1 2.200-.6 2.900-1.400z"/>')],
    google_pay: ['Google Pay', svg('<path fill="#4285f4" d="M21.6 12.2c0-.7-.1-1.3-.2-1.9H12v3.700h5.4a4.6 4.6 0 0 1-2 3v2.500h3.200c1.900-1.700 3-4.300 3-7.300z"/><path fill="#34a853" d="M12 22c2.700 0 5-.9 6.6-2.5L15.400 17a6 6 0 0 1-9-3.100H3.100v2.600A10 10 0 0 0 12 22z"/><path fill="#fbbc05" d="M6.400 13.9a6 6 0 0 1 0-3.800V7.500H3.100a10 10 0 0 0 0 9z"/><path fill="#ea4335" d="M12 6c1.5 0 2.800.5 3.8 1.500l2.900-2.900A10 10 0 0 0 3.100 7.500l3.300 2.600A6 6 0 0 1 12 6z"/>')],
    samsung_pay: ['Samsung Pay', svg('<rect x="2" y="2" width="20" height="20" rx="6" fill="none"/><path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" d="M15.5 8.500c-1-1.500-6-1.500-6 1s6 2 6 5-5 3-6.500 1"/>')],
  };
  const COLORI = { satispay: '#e8303a', paypal: '#003087', apple_pay: '#000000', google_pay: '#000000', samsung_pay: '#1428a0' };
  let metodoScelto = '';
  function disegnaPaga() {
    const marchio = MARCHI[metodoScelto];
    // Il tasto prende il colore del logo (richiesta esplicita). «important»: deve vincere anche sui colori di prova.
    ['background', 'border-color', 'color'].forEach(function (p) {
      if (marchio) pulsante.style.setProperty(p, p === 'color' ? '#fff' : COLORI[metodoScelto], 'important');
      else pulsante.style.removeProperty(p);
    });
    if (!marchio) { pulsante.textContent = etichetta; return; }
    pulsante.innerHTML = '<span class="pag-marchio">' + marchio[1] + '<span>' + marchio[0] + '</span></span>';
  }

  function mostraErrore(testo) {
    messaggio.textContent = testo;
    messaggio.hidden = !testo;
  }

  // Stripe.js arriva da js.stripe.com: senza rete (o con un blocco) non c'è form, e lo si dice.
  if (typeof Stripe === 'undefined') {
    mostraErrore('Non riesco a caricare il modulo di pagamento. Controlla la connessione e ricarica la pagina.');
    return;
  }

  const stripe = Stripe(radice.dataset.chiave);
  // Le carte salvate dell'installatore (12/12/2026): con la «customer session» del server il form le mostra in cima.
  const sessioneCliente = (radice.dataset.sessioneCliente || '').trim();
  // L'ultimo metodo scelto (carta, Satispay, Klarna…), ricordato su questo telefono per l'installatore: si propone per primo e già aperto.
  const CHIAVE_METODO = 'fd.pagamento.metodo.' + (radice.dataset.utente || '');
  let ultimoMetodo = '';
  try { ultimoMetodo = window.localStorage.getItem(CHIAVE_METODO) || ''; } catch (e) { ultimoMetodo = ''; }
  if (!/^[a-z_]{2,40}$/.test(ultimoMetodo)) ultimoMetodo = '';
  const VERDE = '#127a3c';
  let inVerde = false;
  // Colori e forme del form di Stripe.
  function aspetto() {
    return {
      theme: 'stripe',
      variables: {
        colorPrimary: '#245a8f',
        colorText: '#232019',
        colorDanger: '#bd3a3a',
        colorBackground: '#ffffff',
        fontFamily: '"Source Sans 3", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
        fontSizeBase: '16px', // sotto i 16px Safari su iPhone ingrandisce la pagina al tocco dei campi
        borderRadius: '12px',
        spacingUnit: '4px',
      },
    };
  }
  const elements = stripe.elements({
    clientSecret: radice.dataset.segreto,
    ...(sessioneCliente ? { customerSessionClientSecret: sessioneCliente } : {}),
    locale: 'it',
    fonts: [{ cssSrc: 'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600&display=swap' }],
    appearance: aspetto(),
  });

  // I metodi che compaiono (carta, Apple Pay, Google Pay, Link...) li decide Stripe in base al Dashboard, al paese e al
  // dispositivo: Apple Pay e Google Pay si vedono solo in HTTPS e con un dispositivo che li ha configurati.
  // Elenco in verticale (una riga per metodo, si sceglie scorrendo la pagina), non a schede: con le schede Stripe mostra
  // 3 metodi e nasconde gli altri dietro un menu "altro" (un <select> che sul telefono è scomodo e taglia il logo).
  // Email e telefono NON si chiedono (richiesta esplicita del 21/10/2026): sono già nell'account dell'installatore e il server li mette nella pagina
  // (data-email / data-telefono). Si nascondono i campi di Stripe e gli stessi valori si passano alla conferma (billing_details): con un campo "never" Stripe
  // pretende il dato in confirmPayment. Se l'account non ha un dato valido (stringa vuota) quel campo resta com'era, così il pagamento non si blocca.
  const email = (radice.dataset.email || '').trim();
  const telefono = (radice.dataset.telefono || '').trim();
  const datiFatturazione = {};
  const campiNascosti = {};
  if (email) { datiFatturazione.email = email; campiNascosti.email = 'never'; }
  if (telefono) { datiFatturazione.phone = telefono; campiNascosti.phone = 'never'; }
  const pagamento = elements.create('payment', {
    // Con un metodo ricordato il form parte con quello in cima e già aperto (12/12/2026, richiesta esplicita); la prima volta tutto chiuso, come prima.
    // Con un metodo ricordato si vede solo quello: gli altri stanno dietro il pulsante con la freccia che Stripe mette sotto (12/12/2026, richiesta esplicita).
    layout: { type: 'accordion', defaultCollapsed: !ultimoMetodo, radios: true, spacedAccordionItems: true, visibleAccordionItemsCount: ultimoMetodo ? 1 : 10 },
    ...(ultimoMetodo ? { paymentMethodOrder: [ultimoMetodo] } : {}),
    defaultValues: { billingDetails: datiFatturazione },
    fields: { billingDetails: campiNascosti },
    // Niente Link (11/12/2026, richiesta esplicita): su Chrome, dopo un primo pagamento, Link riconosceva l'installatore e il form mostrava solo la carta
    // salvata («Usa pagamento salvato»), nascondendo Satispay, Klarna e gli altri. Stripe non lo lascia escludere dal pagamento (excluded_payment_method_types
    // rifiuta 'link'): si spegne qui, nel form.
    wallets: { link: 'never' },
  });
  pagamento.mount('#elemento-pagamento');
  pagamento.on('ready', function () { pulsante.disabled = false; });
  // Il modulo di Stripe è completo? (un metodo scelto e i suoi dati scritti): serve a «Paga» per capire cosa manca.
  let pagamentoCompleto = false;
  pagamento.on('change', function (e) {
    pagamentoCompleto = !!(e && e.complete);
    // Si ricorda il metodo scelto per la prossima volta (solo il tipo: «card», «satispay»…, mai i dati).
    const tipo = e && e.value && e.value.type;
    metodoScelto = tipo || '';
    // «Salvate» scelto si scrive in verde (richiesta esplicita). Stripe non lascia colorare una voce sola: si cambia il colore del form finché è lei la scelta.
    const salvato = !!(e && e.value && e.value.payment_method);
    if (salvato !== inVerde) {
      inVerde = salvato;
      const attuale = aspetto();
      elements.update({ appearance: { ...attuale, variables: { ...attuale.variables, ...(salvato ? { colorPrimary: VERDE } : {}) } } });
    }
    if (!inCorso) disegnaPaga();
    if (tipo && /^[a-z_]{2,40}$/.test(tipo)) { try { window.localStorage.setItem(CHIAVE_METODO, tipo); } catch (err) { /* niente archivio */ } }
  });

  // «Paga» con dati mancanti porta da solo al primo che manca (11/12/2026, richiesta esplicita), dando la precedenza al pagamento: prima il modulo di
  // Stripe (che segna lui i campi da sistemare), poi l'indirizzo di consegna. Restituisce true se manca qualcosa.
  const NOMI_IND = { indirizzo: 'l’indirizzo', civico: 'il numero civico', interno: 'l’interno', cap: 'il CAP (5 cifre)', citta: 'la città' };
  async function portaAlMancante() {
    if (!pagamentoCompleto) {
      const zona = document.getElementById('elemento-pagamento');
      if (zona) zona.scrollIntoView({ behavior: 'smooth', block: 'center' });
      try { await elements.submit(); } catch (e) { /* i campi li segna Stripe */ }
      mostraErrore('Scegli come vuoi pagare e completa i dati.');
      return true;
    }
    const modulo = radice.querySelector('[data-pag-indirizzo]');
    if (!radice.dataset.indirizzoUrl || !modulo) return false;
    // L'interno è facoltativo (17/12/2026, richiesta esplicita): non si guarda.
    const campi = Array.prototype.slice.call(modulo.querySelectorAll('[data-ind-campo]:not([data-ind-campo="interno"])'));
    const manca = campi.find(function (c) {
      const v = String(c.value || '').trim();
      return !v || (c.getAttribute('data-ind-campo') === 'cap' && !/^\d{5}$/.test(v));
    });
    if (!manca) return false;
    // La scheda chiusa («Cambia») si riapre per mostrare il campo.
    const zonaCampi = modulo.querySelector('[data-consegna-campo]');
    const cambia = modulo.querySelector('[data-consegna-cambia]');
    if (zonaCampi && zonaCampi.hidden && cambia) cambia.click();
    const box = modulo.querySelector('[data-consegna-pos]');
    const testo = modulo.querySelector('[data-consegna-pos-testo]');
    if (box && testo) { testo.textContent = 'Manca ' + (NOMI_IND[manca.getAttribute('data-ind-campo')] || 'un dato') + ': compilalo per pagare.'; box.hidden = false; }
    manca.scrollIntoView({ behavior: 'smooth', block: 'center' });
    manca.focus({ preventScroll: true });
    return true;
  }
  // Carta o indirizzo incompleti: il pulsante resta nero ma sbiadito, l'importo giallo resta (18/12/2026, richiesta esplicita, gli stessi colori del
  // carrello). Si può toccare lo stesso: porta al dato che manca (portaAlMancante).
  function indirizzoCompleto() {
    const modulo = radice.querySelector('[data-pag-indirizzo]');
    if (!radice.dataset.indirizzoUrl || !modulo) return true;
    return !Array.prototype.some.call(modulo.querySelectorAll('[data-ind-campo]:not([data-ind-campo="interno"])'), function (c) {
      const v = String(c.value || '').trim();
      return !v || (c.getAttribute('data-ind-campo') === 'cap' && !/^\d{5}$/.test(v));
    });
  }
  function aggiornaSbiadito() {
    pulsante.classList.toggle('ro-paga-incompleto', !(pagamentoCompleto && indirizzoCompleto()));
  }
  aggiornaSbiadito();
  setInterval(aggiornaSbiadito, 600); // anche quando i campi li riempie la posizione senza un evento
  radice.addEventListener('input', aggiornaSbiadito);
  pagamento.on('change', aggiornaSbiadito);

  pagamento.on('loaderror', function (e) {
    mostraErrore((e && e.error && e.error.message) || 'Non riesco a mostrare il modulo di pagamento. Ricarica la pagina.');
  });

  let inCorso = false;
  pulsante.addEventListener('click', async function () {
    if (inCorso) return;
    mostraErrore('');
    if (await portaAlMancante()) return;
    inCorso = true;
    pulsante.disabled = true;
    pulsante.textContent = 'Sto pagando…';
    mostraErrore('');

    // Prima l'indirizzo di consegna (11/12/2026: si scrive qui, non più nel carrello). Senza un indirizzo salvato la carta non parte.
    const urlIndirizzo = radice.dataset.indirizzoUrl;
    const moduloIndirizzo = radice.querySelector('[data-pag-indirizzo]');
    if (urlIndirizzo && moduloIndirizzo) {
      let salvato = null;
      try {
        const r = await fetch(urlIndirizzo, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: new URLSearchParams(new FormData(moduloIndirizzo)).toString(),
        });
        salvato = await r.json().catch(function () { return null; });
      } catch (e) {
        salvato = { ok: false, errore: 'Connessione assente: riprova.' };
      }
      if (!salvato || !salvato.ok) {
        mostraErrore((salvato && salvato.errore) || 'Non riesco a salvare l\'indirizzo di consegna. Riprova.');
        const vuoto = Array.prototype.find.call(moduloIndirizzo.querySelectorAll('[data-ind-campo]:not([data-ind-campo="interno"])'), function (c) { return !String(c.value || '').trim(); });
        moduloIndirizzo.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (vuoto && vuoto.focus) vuoto.focus({ preventScroll: true });
        pulsante.disabled = false;
        disegnaPaga();
        inCorso = false;
        return;
      }
      // L'indirizzo completo appena confermato si ricorda nel telefono (11/12/2026): la prossima volta, se la posizione è lì vicino, la pagina lo rimette
      // già confermato (assets/js/02_catalogo_e_carrello.js). Le coordinate sono quelle del modulo o, se l'indirizzo è stato scritto a mano, l'ultima
      // posizione letta dall'app (assets/js/19_posizione.js).
      try {
        const utente = (document.querySelector('meta[name="utente"]') || {}).content || '';
        const val = function (n) { const c = moduloIndirizzo.querySelector('[name="' + n + '"]'); return c ? String(c.value || '').trim() : ''; };
        let lat = Number(val('dest_lat'));
        let lng = Number(val('dest_lng'));
        if (!val('dest_lat') || !val('dest_lng')) {
          const ultima = JSON.parse(window.localStorage.getItem('minuteria.posizione.ultima.' + utente) || 'null');
          lat = ultima ? Number(ultima.lat) : NaN;
          lng = ultima ? Number(ultima.lng) : NaN;
        }
        if (utente && Number.isFinite(lat) && Number.isFinite(lng)) {
          window.localStorage.setItem('minuteria.indirizzo.confermato.' + utente, JSON.stringify({
            lat: lat, lng: lng, quando: Date.now(),
            campi: { indirizzo: val('indirizzo'), civico: val('civico'), interno: val('interno'), cap: val('cap'), citta: val('citta') },
          }));
        }
      } catch (e) { /* senza archivio la prossima volta si riscrive */ }
    }

    const esito = await stripe.confirmPayment({
      elements: elements,
      confirmParams: { return_url: radice.dataset.ritorno, payment_method_data: { billing_details: datiFatturazione } },
      redirect: 'if_required',
    });

    if (esito.error) {
      // Carta rifiutata, dati incompleti, 3-D Secure non superato: si resta qui e si può riprovare.
      mostraErrore(esito.error.message || 'Il pagamento non è andato a buon fine. Riprova.');
      pulsante.disabled = false;
      disegnaPaga();
      inCorso = false;
      return;
    }
    // Nessun reindirizzamento (carta senza 3-D Secure): si va al ritorno a mano, con lo stesso parametro che
    // Stripe aggiunge quando reindirizza.
    window.location.assign(radice.dataset.ritorno + '?payment_intent=' + encodeURIComponent(esito.paymentIntent.id));
  });

  // Tornando con "indietro" il browser può rimostrare la pagina com'era, col pulsante bloccato.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    inCorso = false;
    pulsante.disabled = false;
    disegnaPaga();
  });
})();
