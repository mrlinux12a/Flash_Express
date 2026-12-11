/* ---------- Area del corriere (views/corriere/*, docs/piano-corrieri-web.md «Fase 2») ----------
   Parte solo sulle pagine con <body data-corriere>. Fa quello che nell'app fanno i pulsanti:
   · «Sei disponibile»: PUT /corriere/api/disponibilita e la pagina si ricarica;
   · la posizione (D2): il browser la legge quando serve (elenco, dettaglio, «Accetta»), accettandone una vecchia al massimo 3 minuti. Con la posizione la parte
     `data-cor-ricarica` della pagina si rilegge con ?lat=..&lng=.. (tempi e km giusti, elenco dalla più vicina); le coordinate non finiscono nell'indirizzo della
     scheda né da nessun'altra parte. Senza, compare l'avviso «Serve la tua posizione» e «Accetta» non parte;
   · «Accetta richiesta», «Ho ritirato il materiale», «Consegna completata»: POST JSON alle rotte /corriere/api/…; gli errori previsti arrivano come
     { errore, codice } e si mostrano in basso (data-cor-toast);
   · il tempo reale («Fase 3»): eventi dal server (GET /api/eventi) e, come rete di sicurezza, l'elenco che si rilegge ogni 8 s (20 s con la scheda nascosta);
   · gli avvisi sul telefono («Fase 4»): l'iscrizione alle Web Push si rimette in regola all'apertura delle pagine. */
(function () {
  const corpo = document.body;
  if (!corpo || !corpo.hasAttribute('data-corriere')) return;

  const MAX_ETA_POSIZIONE = 3 * 60 * 1000;
  let ultimaPosizione = null; // { lat, lng, quando }: solo in memoria, per non richiederla a ogni tocco

  // Un messaggio in basso per qualche secondo (errori delle azioni).
  let timerToast = null;
  function avvisa(testo) {
    const t = document.querySelector('[data-cor-toast]');
    if (!t) return window.alert(testo);
    t.textContent = testo;
    t.hidden = false;
    clearTimeout(timerToast);
    timerToast = setTimeout(function () { t.hidden = true; }, 6000);
  }

  // Una chiamata JSON alle rotte del corriere. Risolve sempre con { stato, dati }; senza rete { stato: 0 }. Con la sessione scaduta si torna all'accesso.
  async function chiama(metodo, url, corpoJson) {
    let r;
    try {
      r = await fetch(url, {
        method: metodo,
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: corpoJson ? JSON.stringify(corpoJson) : undefined,
      });
    } catch (e) {
      return { stato: 0, dati: { errore: 'Controlla la connessione e riprova.' } };
    }
    if (r.status === 401) {
      window.location.href = '/login?profilo=corriere';
      return { stato: 401, dati: {} };
    }
    let dati = {};
    try { dati = await r.json(); } catch (e) { dati = {}; }
    return { stato: r.status, dati: dati };
  }

  // Disattiva un pulsante mentre l'azione è in corso (niente doppio tocco).
  function occupato(btn, si) {
    if (!btn) return;
    btn.disabled = si;
    btn.classList.toggle('in-corso', si);
  }

  // ---------- Posizione ----------

  // Lo stato del permesso, dove il browser lo dice: 'granted' | 'prompt' | 'denied' | null (non si sa).
  async function statoPermesso() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) return null;
      const p = await navigator.permissions.query({ name: 'geolocation' });
      return p.state;
    } catch (e) {
      return null;
    }
  }

  // La posizione del browser: { lat, lng } oppure un errore con `codice` 'negata' | 'non_disponibile'. `fresca`: non usa quella in memoria.
  function leggiPosizione(fresca) {
    if (!fresca && ultimaPosizione && Date.now() - ultimaPosizione.quando < MAX_ETA_POSIZIONE) return Promise.resolve(ultimaPosizione);
    return new Promise(function (ok, no) {
      if (!navigator.geolocation) return no({ codice: 'non_disponibile' });
      navigator.geolocation.getCurrentPosition(
        function (p) {
          ultimaPosizione = { lat: p.coords.latitude, lng: p.coords.longitude, quando: Date.now() };
          ok(ultimaPosizione);
        },
        function (err) { no({ codice: err && err.code === 1 ? 'negata' : 'non_disponibile' }); },
        { enableHighAccuracy: false, maximumAge: MAX_ETA_POSIZIONE, timeout: 15000 }
      );
    });
  }

  // Mostra (o toglie) l'avviso della posizione con il testo giusto per il motivo.
  function mostraAvvisoPosizione(motivo) {
    const box = document.querySelector('[data-cor-posizione-avviso]');
    if (!box) return;
    if (!motivo) { box.hidden = true; return; }
    const titolo = box.querySelector('[data-cor-posizione-titolo]');
    const testo = box.querySelector('[data-cor-posizione-testo]');
    const btn = box.querySelector('[data-cor-posizione-chiedi]');
    if (motivo === 'negata') {
      titolo.textContent = 'La posizione è bloccata';
      testo.textContent = 'Senza la posizione non puoi accettare le richieste. Riattivala dalle impostazioni del sito nel browser (il lucchetto accanto all’indirizzo), poi tocca «Riprova».';
      btn.textContent = 'Riprova';
    } else if (motivo === 'non_disponibile') {
      titolo.textContent = 'Non trovo la tua posizione';
      testo.textContent = 'Controlla che la posizione del telefono sia accesa e prova a spostarti all’aperto.';
      btn.textContent = 'Riprova';
    } else {
      titolo.textContent = 'Serve la tua posizione';
      testo.textContent = 'Serve per calcolare quanto manca al banco. Senza la posizione non puoi accettare le richieste.';
      btn.textContent = 'Attiva la posizione';
    }
    box.hidden = false;
  }

  // Rilegge la parte `data-cor-ricarica` della pagina con la posizione: stessa pagina, con ?lat=..&lng=.. solo nella richiesta (non nella barra dell'indirizzo).
  // Senza `pos` la rilegge com'è (tempi «—»): serve al tempo reale quando la posizione manca.
  async function ricaricaConPosizione(pos) {
    const url = new URL(window.location.href);
    if (pos) {
      url.searchParams.set('lat', pos.lat.toFixed(5));
      url.searchParams.set('lng', pos.lng.toFixed(5));
    }
    try {
      const r = await fetch(url.toString(), { credentials: 'same-origin', headers: { accept: 'text/html' } });
      if (!r.ok) return;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const nuova = doc.querySelector('[data-cor-ricarica]');
      const vecchia = document.querySelector('[data-cor-ricarica]');
      if (nuova && vecchia && !vecchia.querySelector('.in-corso')) vecchia.replaceWith(document.importNode(nuova, true));
    } catch (e) {
      /* la pagina resta com'era, con i tempi «—» */
    }
  }

  // Chiede la posizione e aggiorna la pagina; senza, mostra l'avviso. `chiedendo`: il corriere ha toccato «Attiva la posizione» (si chiede anche se il permesso
  // non è ancora stato dato).
  async function aggiornaPosizione(chiedendo) {
    const zona = document.querySelector('[data-cor-ricarica]');
    if (!zona || zona.getAttribute('data-cor-serve-posizione') !== '1') return;
    const permesso = await statoPermesso();
    if (permesso === 'denied') return mostraAvvisoPosizione('negata');
    try {
      const pos = await leggiPosizione(!!chiedendo);
      mostraAvvisoPosizione(null);
      await ricaricaConPosizione(pos);
    } catch (e) {
      mostraAvvisoPosizione(e && e.codice ? e.codice : 'non_disponibile');
    }
  }

  const zona = document.querySelector('[data-cor-ricarica]');
  if (zona && zona.getAttribute('data-cor-serve-posizione') === '1' && zona.getAttribute('data-cor-con-posizione') !== '1') aggiornaPosizione(false);

  // «Sto preparando la consegna…»: la pagina si ricarica da sola dopo qualche secondo.
  const attesa = document.querySelector('[data-cor-ricarica-tra]');
  if (attesa) setTimeout(function () { window.location.reload(); }, (Number(attesa.getAttribute('data-cor-ricarica-tra')) || 2) * 1000);

  // ---------- Tempo reale (docs/piano-corrieri-web.md «Fase 3») ----------
  // Sulla scheda «Richieste» (con «Sei disponibile» acceso e nessuna consegna in corso) l'elenco si rilegge da solo: subito quando il server avvisa
  // ('nuova_richiesta', 'richiesta_presa'), e comunque ogni 8 s (20 s con la scheda nascosta), perché gli eventi valgono dentro un solo processo del server.
  // Sul dettaglio di una richiesta che un altro ha preso, la pagina si ricarica e dice «Richiesta già presa». Su «In corso», se il banco annulla, compare
  // «Questa consegna non c'è più».
  const scheda = corpo.getAttribute('data-corriere');
  const sullElenco = function () {
    const z = document.querySelector('[data-cor-ricarica]');
    return scheda === 'richieste' && !!document.querySelector('[data-cor-disponibile]') && !!z && z.getAttribute('data-cor-serve-posizione') === '1';
  };

  // Rilegge l'elenco con la posizione, se il browser la dà; senza, lo rilegge lo stesso e rimette l'avviso. Mai due letture insieme.
  let rinfrescoInCorso = false;
  async function rinfrescaElenco() {
    if (rinfrescoInCorso || !sullElenco()) return;
    rinfrescoInCorso = true;
    try {
      let pos = null;
      let motivo = null;
      if ((await statoPermesso()) === 'denied') motivo = 'negata';
      else {
        try { pos = await leggiPosizione(false); } catch (e) { motivo = e && e.codice ? e.codice : 'non_disponibile'; }
      }
      await ricaricaConPosizione(pos);
      mostraAvvisoPosizione(motivo);
    } finally {
      rinfrescoInCorso = false;
    }
  }

  // Il controllo lento: 8 s con la pagina in vista, 20 s nascosta; tornando in vista, subito.
  let timerRinfresco = null;
  function programmaRinfresco() {
    clearTimeout(timerRinfresco);
    if (!sullElenco()) return;
    timerRinfresco = setTimeout(async function () {
      await rinfrescaElenco();
      programmaRinfresco();
    }, document.hidden ? 20000 : 8000);
  }
  programmaRinfresco();
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) rinfrescaElenco();
    programmaRinfresco();
  });

  // La pagina sta facendo un'azione (Accetta, Ho ritirato...): un evento non la deve interrompere.
  const azioneInCorso = function () { return !!document.querySelector('.in-corso'); };

  if ('EventSource' in window) {
    let sorgente = null;
    let apertaGiaUnaVolta = false;
    const apriEventi = function () {
      if (sorgente) return;
      try { sorgente = new EventSource('/api/eventi'); } catch (e) { sorgente = null; return; }
      sorgente.addEventListener('open', function () {
        if (apertaGiaUnaVolta) rinfrescaElenco(); // riaperta dopo una caduta: si guarda cosa è successo nel frattempo
        apertaGiaUnaVolta = true;
      });
      sorgente.addEventListener('nuova_richiesta', function () { rinfrescaElenco(); });
      sorgente.addEventListener('richiesta_presa', function (ev) {
        let dati = {};
        try { dati = JSON.parse(ev.data || '{}'); } catch (e) { dati = {}; }
        const id = String(dati.risposta || '');
        // Dettaglio di quella richiesta: se non è lui ad accettarla, la pagina si ricarica e dice che non c'è più.
        const accetta = document.querySelector('[data-cor-accetta]');
        if (accetta && accetta.getAttribute('data-cor-accetta') === id && !azioneInCorso()) return window.location.reload();
        // Elenco: la scheda sparisce subito, poi si rilegge (il conteggio, l'elenco vuoto).
        const voce = id && document.querySelector('[data-cor-richiesta="' + id.replace(/[^0-9]/g, '') + '"]');
        if (voce) voce.remove();
        rinfrescaElenco();
      });
      sorgente.addEventListener('consegna_annullata', function () {
        if (azioneInCorso()) return;
        if (scheda === 'in-corso') return (window.location.href = '/corriere/in-corso?sparita=1');
        if (scheda === 'richieste') window.location.reload();
      });
    };
    apriEventi();
    window.addEventListener('pagehide', function () { if (sorgente) { sorgente.close(); sorgente = null; } });
    window.addEventListener('pageshow', function (e) { if (e.persisted) { apriEventi(); rinfrescaElenco(); } });
  }

  // ---------- Azioni ----------

  // «Sei disponibile»: si scrive subito; se non riesce l'interruttore torna com'era.
  document.addEventListener('change', async function (ev) {
    const inter = ev.target.closest && ev.target.closest('[data-cor-disponibile]');
    if (!inter) return;
    const voluto = inter.checked;
    inter.disabled = true;
    const r = await chiama('PUT', '/corriere/api/disponibilita', { disponibile: voluto });
    if (r.stato === 200) return window.location.reload();
    inter.checked = !voluto;
    inter.disabled = false;
    avvisa('Non sono riuscito a cambiare lo stato. ' + ((r.dati && r.dati.errore) || 'Controlla la connessione e riprova.'));
  });

  document.addEventListener('click', async function (ev) {
    const t = ev.target.closest ? ev.target : null;
    if (!t) return;

    if (t.closest('[data-cor-posizione-chiedi]')) {
      ev.preventDefault();
      return aggiornaPosizione(true);
    }

    // «Accetta richiesta»: prima la posizione (obbligatoria), poi la chiamata. Il primo che accetta vince.
    const accetta = t.closest('[data-cor-accetta]');
    if (accetta) {
      ev.preventDefault();
      occupato(accetta, true);
      let pos;
      try {
        pos = await leggiPosizione(false);
      } catch (e) {
        occupato(accetta, false);
        mostraAvvisoPosizione(e && e.codice ? e.codice : 'non_disponibile');
        return avvisa('Attiva la posizione per accettare le richieste.');
      }
      const id = accetta.getAttribute('data-cor-accetta');
      const r = await chiama('POST', '/corriere/api/richieste/' + encodeURIComponent(id) + '/accetta', { lat: pos.lat, lng: pos.lng });
      if (r.stato === 200) return (window.location.href = '/corriere/in-corso');
      const codice = r.dati && r.dati.codice;
      if (codice === 'gia_accettata' || codice === 'scaduta' || codice === 'non_trovata') return window.location.reload();
      if (codice === 'posizione_mancante') mostraAvvisoPosizione('da_chiedere');
      occupato(accetta, false);
      return avvisa((r.dati && r.dati.errore) || 'Non è andata a buon fine. Riprova.');
    }

    // «Ho ritirato il materiale»: dopo una conferma; poi la pagina passa alla fase 2.
    const ritirato = t.closest('[data-cor-ritirato]');
    if (ritirato) {
      ev.preventDefault();
      if (!window.confirm('Hai ritirato il materiale? Banco e cliente sapranno che sei in viaggio verso il cantiere.')) return;
      occupato(ritirato, true);
      const r = await chiama('POST', '/corriere/api/consegne/' + encodeURIComponent(ritirato.getAttribute('data-cor-ritirato')) + '/ritirato');
      if (r.stato === 200) return window.location.reload();
      if (r.dati && r.dati.codice === 'ordine_non_trovato') return (window.location.href = '/corriere/in-corso?sparita=1');
      occupato(ritirato, false);
      return avvisa((r.dati && r.dati.errore) || 'Non è andata a buon fine. Riprova.');
    }

    // «Consegna completata»: dopo una conferma (non si può annullare); poi il riepilogo.
    const consegnato = t.closest('[data-cor-consegnato]');
    if (consegnato) {
      ev.preventDefault();
      const codice = consegnato.getAttribute('data-cor-codice') || '';
      if (!window.confirm('Confermi di aver consegnato il materiale dell’ordine ' + codice + '? Dopo non si può annullare.')) return;
      occupato(consegnato, true);
      const id = consegnato.getAttribute('data-cor-consegnato');
      const r = await chiama('POST', '/corriere/api/consegne/' + encodeURIComponent(id) + '/consegnato');
      if (r.stato === 200) return (window.location.href = '/corriere/completata/' + encodeURIComponent((r.dati.riepilogo && r.dati.riepilogo.ordine_id) || id));
      if (r.dati && r.dati.codice === 'ordine_non_trovato') return (window.location.href = '/corriere/in-corso?sparita=1');
      occupato(consegnato, false);
      return avvisa((r.dati && r.dati.errore) || 'Non è andata a buon fine. Riprova.');
    }
  });

  // ---------- Avvisi sul telefono (docs/piano-corrieri-web.md «Fase 4») ----------
  // L'interruttore sta nel Profilo ed è lo stesso dell'installatore (assets/js/02_catalogo_e_carrello.js, `data-abilita-notifiche`, preferenza
  // 'minuteria.avvisi.telefono'). Sulle altre pagine, se il permesso c'è e gli avvisi non sono stati spenti, il browser si rimette in regola da solo (nuovo
  // accesso, chiavi cambiate): Minuteria.iscriviPush confronta col <meta name="push-endpoint"> e non chiama il server se è già tutto a posto.
  if (!document.querySelector('[data-abilita-notifiche]') && 'Notification' in window && Notification.permission === 'granted' && typeof Minuteria !== 'undefined') {
    let voluti = true;
    try { voluti = window.localStorage.getItem('minuteria.avvisi.telefono') !== 'no'; } catch (e) { /* senza memoria: si danno per voluti */ }
    if (voluti) window.addEventListener('load', function () { Minuteria.iscriviPush(); });
  }
})();
