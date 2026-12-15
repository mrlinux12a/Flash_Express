// ---------- Posizione dell'installatore all'apertura (11/12/2026, richiesta esplicita) ----------
// «La geo deve avermela già presa nel momento in cui sono entrato nell'app»: appena si apre una pagina dell'installatore (sito, web app installata o app), se il
// telefono ha già dato il permesso, si legge la posizione nel modo più preciso possibile, la si trasforma in indirizzo (GET /api/indirizzo) e la si tiene nel
// telefono (localStorage, una chiave per utente). Il riquadro «Consegna in cantiere» della pagina di pagamento la usa per partire già compilato; la home la mostra
// nella sezione «La tua posizione». Il permesso si chiede solo dalla finestra «Attiva la posizione» della home (o dal mirino): mai una richiesta a sorpresa.
// Precisione: si ascolta il GPS fino a 20 s tenendo il rilevamento migliore, e ci si ferma prima se scende sotto i 10 m o se per 6 s non migliora. Più di così
// dipende dal dispositivo: un telefono all'aperto col GPS dà 5-20 m, un computer (solo Wi-Fi) spesso 100-300 m.
(function () {
  'use strict';
  const utente = (document.querySelector('meta[name="utente"]') || {}).content || '';
  if (!utente || !document.body || document.body.getAttribute('data-loggato') !== '1') return;
  const CHIAVE = 'minuteria.posizione.ultima.' + utente;
  const VALIDA_MS = 30 * 60 * 1000; // una posizione di più di 30 minuti fa si rilegge
  const PRECISIONE_OTTIMA_M = 10;
  const ATTESA_MASSIMA_MS = 20000;
  const ATTESA_SENZA_MIGLIORAMENTI_MS = 6000;

  // L'ultima posizione salvata ({ lat, lng, metri, precisa, campi: { indirizzo, cap, citta }, quando }) o null.
  function ultima() {
    try {
      const d = JSON.parse(window.localStorage.getItem(CHIAVE) || 'null');
      return d && d.campi && d.quando ? d : null;
    } catch (e) { return null; }
  }
  function salva(d) {
    try { window.localStorage.setItem(CHIAVE, JSON.stringify(d)); } catch (e) { /* senza archivio si rilegge la prossima volta */ }
  }
  // Il «sì» alla posizione dato una volta (12/12/2026, «mi spegne in automatico la localizzazione»): alcuni browser non lo ricordano (Safari con «Chiedi»,
  // Chrome su un sito col certificato fatto da noi) e a ogni apertura il permesso torna «da chiedere». Qui ci si ricorda che l'installatore l'aveva
  // acceso: allora all'apertura si rilegge la posizione lo stesso (il telefono, se serve, ripropone la sua domanda) e la pagina non la dice «spenta».
  // Si dimentica quando il telefono la blocca.
  const CHIAVE_CONSENSO = 'minuteria.posizione.consenso';
  function consensoDato() {
    try { return window.localStorage.getItem(CHIAVE_CONSENSO) === '1'; } catch (e) { return false; }
  }
  function ricordaConsenso(si) {
    try { if (si) window.localStorage.setItem(CHIAVE_CONSENSO, '1'); else window.localStorage.removeItem(CHIAVE_CONSENSO); } catch (e) { /* niente archivio */ }
  }
  // Se il telefono non ricorda il «sì», ogni lettura fa ricomparire la sua domanda: da sola (senza un tocco) la si fa UNA volta per apertura dell'app, non a
  // ogni schermata (12/12/2026, «mi chiede più volte di confermare la posizione»). Con il permesso già «dato» non serve: si legge senza domande.
  function primaVoltaDellApertura() {
    try {
      if (window.sessionStorage.getItem('fd.posizione.chiesta')) return false;
      window.sessionStorage.setItem('fd.posizione.chiesta', '1');
    } catch (e) { /* senza archivio si chiede */ }
    return true;
  }
  // Avvisa le pagine (home, pagamento) che la posizione è cambiata o che si sta cercando.
  function annuncia(stato, dati) {
    document.dispatchEvent(new CustomEvent('fd:posizione', { detail: { stato: stato, dati: dati || ultima() } }));
  }

  // Il rilevamento migliore entro il tempo massimo (vedi in cima). Permesso negato: errore subito.
  function leggiMigliore() {
    return new Promise(function (ok, no) {
      let migliore = null;
      let ultimoErrore = null;
      let finito = false;
      let tFermo = null;
      let sorveglianza = null;
      const concludi = function () {
        if (finito) return;
        finito = true;
        clearTimeout(tMassimo);
        clearTimeout(tFermo);
        if (sorveglianza !== null) navigator.geolocation.clearWatch(sorveglianza);
        if (migliore) ok(migliore); else no(ultimoErrore || { code: 2 });
      };
      const tMassimo = setTimeout(concludi, ATTESA_MASSIMA_MS);
      sorveglianza = navigator.geolocation.watchPosition(function (p) {
        if (!migliore || p.coords.accuracy < migliore.coords.accuracy) {
          migliore = p;
          clearTimeout(tFermo);
          tFermo = setTimeout(concludi, ATTESA_SENZA_MIGLIORAMENTI_MS);
          annuncia('cerco', { metri: Math.round(p.coords.accuracy || 0) });
        }
        if (p.coords.accuracy <= PRECISIONE_OTTIMA_M) concludi();
      }, function (errore) {
        ultimoErrore = errore;
        if (errore && errore.code === 1) concludi();
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: ATTESA_MASSIMA_MS });
    });
  }

  let inCorso = null;
  // Legge la posizione, la trasforma in indirizzo e la salva. Restituisce la posizione salvata (o lancia l'errore: code 1 = permesso negato).
  function aggiorna() {
    if (inCorso) return inCorso;
    if (!window.isSecureContext || !('geolocation' in navigator)) return Promise.reject({ code: 2 });
    annuncia('cerco');
    inCorso = leggiMigliore()
      .then(function (p) {
        const lat = p.coords.latitude;
        const lng = p.coords.longitude;
        const metri = Math.round(p.coords.accuracy || 0);
        return fetch('/api/indirizzo?lat=' + encodeURIComponent(lat) + '&lng=' + encodeURIComponent(lng) + '&precisione=' + encodeURIComponent(metri),
          { headers: { Accept: 'application/json' } })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d || !d.ok || !d.campi) throw { code: 4 };
            const dati = { lat: lat, lng: lng, metri: metri, precisa: d.precisa !== false, campi: { indirizzo: d.campi.indirizzo || '', cap: d.campi.cap || '', citta: d.campi.citta || '' }, quando: Date.now() };
            salva(dati);
            ricordaConsenso(true);
            annuncia('pronta', dati);
            return dati;
          });
      })
      .then(function (dati) { inCorso = null; return dati; }, function (errore) {
        inCorso = null;
        if (errore && errore.code === 1) ricordaConsenso(false);
        annuncia(errore && errore.code === 1 ? 'negata' : 'errore');
        throw errore;
      });
    return inCorso;
  }

  window.FDPosizione = { ultima: ultima, aggiorna: aggiorna, VALIDA_MS: VALIDA_MS, consensoDato: consensoDato };

  // La sezione «La tua posizione» della home (views/partials/cliente/posizione_home.ejs).
  const sezione = document.querySelector('[data-posizione-home]');
  if (sezione) {
    const via = sezione.querySelector('[data-ph-via]');
    const sotto = sezione.querySelector('[data-ph-sotto]');
    const bottone = sezione.querySelector('[data-ph-aggiorna]');
    const attiva = sezione.querySelector('[data-ph-attiva]');
    const metriInTesto = function (m) { return m >= 1000 ? (Math.round(m / 100) / 10).toString().replace('.', ',') + ' km' : Math.max(1, Math.round(m)) + ' m'; };
    const quandoInTesto = function (t) {
      const min = Math.round((Date.now() - t) / 60000);
      return min < 1 ? 'adesso' : min === 1 ? '1 minuto fa' : min < 60 ? min + ' minuti fa' : 'più di un’ora fa';
    };
    // Con la posizione presa il pannello si chiude (12/12/2026, richiesta esplicita): resta in vista solo finché manca, si sta cercando o non è attiva.
    // Appena trovata si legge l'indirizzo per 2,5 s, poi sparisce; riaprendo la home con una posizione recente non compare proprio.
    let chiusura = null;
    const chiudiPannello = function (subito) {
      clearTimeout(chiusura);
      if (subito) { sezione.hidden = true; return; }
      chiusura = setTimeout(function () { sezione.hidden = true; }, 2500);
    };
    const mostra = function (stato, dati) {
      clearTimeout(chiusura);
      sezione.hidden = false;
      sezione.classList.toggle('ph-cerco', stato === 'cerco');
      sezione.classList.toggle('ph-spenta', stato === 'negata' || stato === 'da_chiedere');
      bottone.hidden = stato === 'negata';
      attiva.hidden = stato !== 'negata';
      bottone.disabled = stato === 'cerco';
      const u = ultima();
      if (stato === 'cerco') {
        if (!u) via.textContent = 'Cerco la tua posizione…';
        sotto.textContent = dati && dati.metri ? 'Precisione attuale circa ' + metriInTesto(dati.metri) + '…' : 'Un momento, sto leggendo il GPS…';
        return;
      }
      if (stato === 'negata' && u) {
        via.textContent = [u.campi.indirizzo, [u.campi.cap, u.campi.citta].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        sotto.textContent = 'Ultima posizione, ' + quandoInTesto(u.quando) + ' · posizione non attiva: attivala per aggiornarla.';
        return;
      }
      if (stato === 'negata') {
        via.textContent = 'Posizione non attiva';
        sotto.textContent = 'Attivala per avere l’indirizzo di consegna già scritto.';
        return;
      }
      if (u) {
        via.textContent = [u.campi.indirizzo, [u.campi.cap, u.campi.citta].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'Posizione trovata';
        sotto.textContent = 'Precisione circa ' + metriInTesto(u.metri) + ' · ' + quandoInTesto(u.quando) + (u.precisa ? '' : ' · controlla la via quando paghi');
        chiudiPannello(false);
        return;
      }
      if (stato === 'errore') {
        via.textContent = 'Posizione non disponibile';
        sotto.textContent = 'Prova all’aperto, oppure scrivi l’indirizzo quando paghi.';
        return;
      }
      if (stato === 'da_chiedere') {
        via.textContent = 'Posizione non ancora attiva';
        sotto.textContent = 'Tocca Aggiorna e consenti la posizione: l’indirizzo di consegna si scrive da solo.';
      }
    };
    document.addEventListener('fd:posizione', function (e) { mostra(e.detail.stato, e.detail.dati); });
    bottone.addEventListener('click', function () { aggiorna().catch(function () {}); });
    // Posizione recente già presa: il pannello non si mostra (se il permesso risulta poi tolto, l'evento «negata» lo riapre).
    if (ultima() && Date.now() - ultima().quando <= VALIDA_MS) chiudiPannello(true);
    else if (ultima()) mostra('pronta');
    if (!window.isSecureContext || !('geolocation' in navigator)) {
      via.textContent = 'Posizione non disponibile qui';
      sotto.textContent = 'Il telefono dà la posizione solo su un sito sicuro (HTTPS): scrivi l’indirizzo quando paghi.';
      bottone.hidden = true;
    }
  }

  // All'apertura: solo se il permesso c'è già (mai una richiesta a sorpresa) e l'ultima posizione è vecchia o manca.
  const vecchia = function () { const u = ultima(); return !u || Date.now() - u.quando > VALIDA_MS; };
  if (window.isSecureContext && 'geolocation' in navigator && navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: 'geolocation' }).then(function (p) {
      if (p.state === 'granted') { ricordaConsenso(true); if (vecchia()) aggiorna().catch(function () {}); }
      else if (p.state === 'denied') { ricordaConsenso(false); annuncia('negata'); }
      // Già accesa una volta ma il browser non l'ha ricordata: si rilegge (al più il telefono ripropone la sua domanda).
      else if (p.state === 'prompt' && consensoDato()) { if (vecchia() && primaVoltaDellApertura()) aggiorna().catch(function () {}); }
      else if (p.state === 'prompt' && !ultima()) annuncia('da_chiedere');
    }, function () {});
  } else if (window.isSecureContext && 'geolocation' in navigator && ultima() && vecchia() && primaVoltaDellApertura()) {
    // Senza l'API dei permessi (Safari vecchi): se una posizione c'è già stata, il permesso era dato.
    aggiorna().catch(function () {});
  }
})();
