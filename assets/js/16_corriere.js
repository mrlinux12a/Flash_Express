/* ---------- Area del corriere (views/corriere/*, docs/piano-corrieri-web.md «Fase 2») ----------
   Parte solo sulle pagine con <body data-corriere>. Fa quello che nell'app fanno i pulsanti:
   · «Sei disponibile»: PUT /corriere/api/disponibilita e la pagina si ricarica;
   · la posizione (D2): il browser la legge quando serve (elenco, dettaglio, «Accetta»), accettandone una vecchia al massimo 3 minuti. Con la posizione la parte
     `data-cor-ricarica` della pagina si rilegge con ?lat=..&lng=.. (tempi e km giusti, elenco dalla più vicina); le coordinate non finiscono nell'indirizzo della
     scheda né da nessun'altra parte. Senza, compare l'avviso «Serve la tua posizione» e «Accetta» non parte;
   · «Ispeziona» apre i dettagli dentro la scheda, senza cambiare pagina (12/12/2026); la scheda aperta resta aperta quando l'elenco si rilegge;
   · «Ho ritirato» e «Consegna completata» si confermano trascinando il cursore fino in fondo (data-cor-scorri);
   · «Accetta», «Ho ritirato il materiale», «Consegna completata»: POST JSON alle rotte /corriere/api/…; gli errori previsti arrivano come
     { errore, codice } e si mostrano in basso (data-cor-toast);
   · il tempo reale («Fase 3»): eventi dal server (GET /api/eventi) e, come rete di sicurezza, l'elenco che si rilegge ogni 8 s (20 s con la scheda nascosta);
   · il «+1 / +n» sulla voce «Richieste» del menu (12/12/2026), dalle altre pagine: conta le richieste arrivate e non ancora viste;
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

  // ---------- «Ispeziona»: i dettagli dentro la scheda ----------

  let aperta = null; // { id, conPosizione, pronta }: la scheda aperta (una alla volta)
  const schedaDi = function (id, dentro) { return (dentro || document).querySelector('[data-cor-richiesta="' + String(id).replace(/[^0-9]/g, '') + '"]'); };

  // Mette una scheda nello stato aperto o chiuso (classe, testo e stato del pulsante).
  function segnaAperta(voce, si) {
    if (!voce) return;
    voce.classList.toggle('aperta', si);
    const btn = voce.querySelector('[data-cor-ispeziona]');
    if (btn) { btn.textContent = si ? 'Chiudi' : 'Ispeziona'; btn.setAttribute('aria-expanded', si ? 'true' : 'false'); }
  }

  function chiudiScheda() {
    if (!aperta) return;
    segnaAperta(schedaDi(aperta.id), false);
    aperta = null;
  }

  // Scarica i dettagli della scheda aperta (coi tempi giusti se la posizione si sa già) e li mette al loro posto.
  async function caricaDettaglio(id) {
    const pos = ultimaPosizione && Date.now() - ultimaPosizione.quando < MAX_ETA_POSIZIONE ? ultimaPosizione : null;
    let r = null;
    try {
      r = await fetch('/corriere/api/richieste/' + encodeURIComponent(id) + '/dettaglio' + (pos ? '?lat=' + pos.lat.toFixed(5) + '&lng=' + pos.lng.toFixed(5) : ''), {
        credentials: 'same-origin', headers: { accept: 'text/html' },
      });
    } catch (e) { r = null; }
    if (!aperta || aperta.id !== id) return; // nel frattempo ha chiuso o ne ha aperta un'altra
    if (r && r.status === 401) return (window.location.href = '/login?profilo=corriere');
    if (!r || !r.ok) {
      if (aperta.pronta) return; // era un aggiornamento: restano i dettagli di prima
      let dati = {};
      if (r) { try { dati = await r.json(); } catch (e) { dati = {}; } }
      chiudiScheda();
      avvisa(dati.errore || 'Non riesco ad aprire i dettagli. Controlla la connessione e riprova.');
      if (r && (r.status === 410 || r.status === 404)) rinfrescaElenco();
      return;
    }
    const html = await r.text();
    const posto = aperta && aperta.id === id && schedaDi(id) ? schedaDi(id).querySelector('[data-cor-dettaglio]') : null;
    if (!posto) return;
    posto.innerHTML = html; // pezzo di pagina del nostro server, già con i testi messi in sicurezza da EJS
    aperta.pronta = true;
    aperta.conPosizione = !!pos;
  }

  async function apriScheda(id) {
    const voce = schedaDi(id);
    if (!voce) return;
    chiudiScheda();
    aperta = { id: String(id), conPosizione: false, pronta: false };
    voce.querySelector('[data-cor-dettaglio]').innerHTML = '<div class="cor-attesa" role="status" aria-label="Carico i dettagli"><i></i><i></i><i></i></div>';
    voce.classList.remove('cor-arriva');
    voce.style.removeProperty('--rx');
    voce.style.removeProperty('--ry');
    segnaAperta(voce, true);
    await caricaDettaglio(String(id));
    // Aperta per intero, se finisce sotto la barra delle schede si porta in vista quanto basta.
    setTimeout(function () {
      const v = aperta && aperta.id === String(id) && schedaDi(id);
      if (!v) return;
      const q = v.getBoundingClientRect();
      const fondo = window.innerHeight - (window.innerWidth < 768 ? 104 : 24);
      const alto = window.innerWidth < 768 ? 12 : 90;
      if (q.bottom > fondo || q.top < alto) {
        const passo = Math.min(q.bottom - fondo, q.top - alto);
        const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollBy({ top: q.top < alto ? q.top - alto : passo, behavior: calmo ? 'auto' : 'smooth' });
      }
    }, 460);
  }

  // Mette l'elenco riletto al posto di quello vecchio senza farlo notare: la scheda aperta resta aperta coi suoi dettagli, il pulsante che aveva il fuoco lo
  // tiene, e solo le richieste nuove entrano con l'animazione.
  function sostituisciElenco(vecchia, nuova) {
    const prima = Array.prototype.map.call(vecchia.querySelectorAll('[data-cor-richiesta]'), function (v) { return v.getAttribute('data-cor-richiesta'); });
    const attivo = document.activeElement && vecchia.contains(document.activeElement) ? document.activeElement : null;
    const fuoco = attivo && ['data-cor-ispeziona', 'data-cor-accetta'].filter(function (a) { return attivo.hasAttribute(a); })[0];
    nuova.querySelectorAll('[data-cor-richiesta]').forEach(function (v) {
      if (prima.indexOf(v.getAttribute('data-cor-richiesta')) < 0) v.classList.add('cor-arriva');
    });
    let persa = false;
    if (aperta) {
      const da = schedaDi(aperta.id, vecchia);
      const a = schedaDi(aperta.id, nuova);
      if (da && a) {
        a.querySelector('[data-cor-dettaglio]').replaceWith(da.querySelector('[data-cor-dettaglio]'));
        segnaAperta(a, true);
      } else { aperta = null; persa = true; }
    }
    vecchia.replaceWith(nuova);
    segnaRichiesteViste();
    if (fuoco) {
      const el = nuova.querySelector('[' + fuoco + '="' + attivo.getAttribute(fuoco) + '"]');
      if (el) el.focus({ preventScroll: true });
    }
    if (persa) avvisa('Questa richiesta non c’è più: l’ha presa un altro corriere o è scaduta.');
    if (aperta && aperta.pronta && !aperta.conPosizione && ultimaPosizione) caricaDettaglio(aperta.id);
  }

  // Rilegge la parte `data-cor-ricarica` della pagina con la posizione: stessa pagina, con ?lat=..&lng=.. solo nella richiesta (non nella barra dell'indirizzo).
  // Senza `pos` la rilegge com'è (tempi «—»): serve al tempo reale quando la posizione manca.
  async function ricaricaConPosizione(pos) {
    const url = new URL(window.location.href);
    url.searchParams.delete('apri');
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
      if (nuova && vecchia && !vecchia.querySelector('.in-corso')) sostituisciElenco(vecchia, document.importNode(nuova, true));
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
  // Se la richiesta che un altro ha preso è quella aperta, un messaggio lo dice. Su «In corso», se il banco annulla, compare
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

  // ---------- Il «+n» sulla voce «Richieste» del menu (12/12/2026) ----------
  // Su ogni pagina tranne l'elenco «Richieste» (In corso, Storico, Profilo, riepilogo...). Conta le richieste da prendere che il corriere non ha ancora visto
  // nell'elenco: se un altro ne prende una il numero scende, a zero sparisce. Con «Sei disponibile» spento o una consegna in corso il server non ne dà, quindi
  // non compare. In sessionStorage (solo numeri di richiesta): `viste` = già viste nell'elenco, `nuove` = quelle contate, per riscrivere subito il numero
  // cambiando pagina.
  const CHIAVE_NUOVE = 'minuteria.corriere.richieste';
  const segno = document.querySelector('[data-cor-nuove]');
  const pagina = document.querySelector('[data-cor-disponibile]') ? 'elenco' : 'altra';
  let memoria = { viste: [], nuove: [] }; // copia in pagina: basta da sola se il browser non dà sessionStorage

  function leggiMemoria() {
    try {
      const m = JSON.parse(window.sessionStorage.getItem(CHIAVE_NUOVE) || 'null');
      if (m && Array.isArray(m.viste) && Array.isArray(m.nuove)) memoria = m;
    } catch (e) { /* resta la copia in pagina */ }
    return memoria;
  }
  function scriviMemoria(viste, nuove) {
    memoria = { viste: viste, nuove: nuove };
    try { window.sessionStorage.setItem(CHIAVE_NUOVE, JSON.stringify(memoria)); } catch (e) { /* resta la copia in pagina */ }
  }

  // Le richieste che si vedono nell'elenco sono viste: il «+n» non le conterà più.
  function segnaRichiesteViste() {
    if (pagina !== 'elenco') return;
    scriviMemoria(Array.prototype.map.call(document.querySelectorAll('[data-cor-richiesta]'), function (v) { return Number(v.getAttribute('data-cor-richiesta')); }), []);
  }

  // Scrive il «+n» (0: lo toglie). `arrivata`: ce n'è una in più, il numero si muove.
  function disegnaNuove(n, arrivata) {
    segno.hidden = !n;
    segno.textContent = n ? '+' + n : '';
    if (!n || !arrivata) return;
    segno.classList.remove('cor-nuove-arriva');
    void segno.offsetWidth; // fa ripartire l'animazione anche se il numero c'era già
    segno.classList.add('cor-nuove-arriva');
  }

  // Chiede al server le richieste da prendere e aggiorna il «+n». Se un avviso arriva durante una lettura, alla fine si rilegge.
  let letturaNuove = false;
  let rileggiNuove = false;
  async function controllaNuove() {
    if (!segno || pagina === 'elenco') return;
    if (letturaNuove) { rileggiNuove = true; return; }
    letturaNuove = true;
    try {
      const r = await chiama('GET', '/corriere/api/richieste');
      if (r.stato !== 200 || !Array.isArray(r.dati.richieste)) return; // senza rete il numero resta com'è
      const m = leggiMemoria();
      const nuove = r.dati.richieste.filter(function (x) { return m.viste.indexOf(x.id) < 0; });
      const arrivata = nuove.some(function (x) { return m.nuove.indexOf(x.id) < 0; });
      scriviMemoria(m.viste, nuove.map(function (x) { return x.id; }));
      disegnaNuove(nuove.length, arrivata);
    } finally {
      letturaNuove = false;
      if (rileggiNuove) { rileggiNuove = false; controllaNuove(); }
    }
  }

  if (pagina === 'elenco') segnaRichiesteViste();
  else if (segno) {
    disegnaNuove(leggiMemoria().nuove.length, false);
    controllaNuove();
    // La rete di sicurezza degli eventi, come per l'elenco: ogni 8 s con la pagina in vista, e subito quando ci si torna.
    setInterval(function () { if (!document.hidden) controllaNuove(); }, 8000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) controllaNuove(); });
  }

  // La pagina sta facendo un'azione (Accetta, Ho ritirato...): un evento non la deve interrompere.
  const azioneInCorso = function () { return !!document.querySelector('.in-corso'); };

  if ('EventSource' in window) {
    let sorgente = null;
    let apertaGiaUnaVolta = false;
    const apriEventi = function () {
      if (sorgente) return;
      try { sorgente = new EventSource('/api/eventi'); } catch (e) { sorgente = null; return; }
      sorgente.addEventListener('open', function () {
        if (apertaGiaUnaVolta) { rinfrescaElenco(); controllaNuove(); } // riaperta dopo una caduta: si guarda cosa è successo nel frattempo
        apertaGiaUnaVolta = true;
      });
      sorgente.addEventListener('nuova_richiesta', function () { rinfrescaElenco(); controllaNuove(); });
      sorgente.addEventListener('richiesta_presa', function (ev) {
        let dati = {};
        try { dati = JSON.parse(ev.data || '{}'); } catch (e) { dati = {}; }
        const id = String(dati.risposta || '');
        // Elenco: la scheda sparisce subito, poi si rilegge (il conteggio, l'elenco vuoto).
        const voce = id && document.querySelector('[data-cor-richiesta="' + id.replace(/[^0-9]/g, '') + '"]');
        if (voce && voce.classList.contains('cor-parte')) return; // è lui che la sta accettando
        if (voce && voce.querySelector('.in-corso')) return;
        if (voce && aperta && aperta.id === id) { aperta = null; avvisa('Questa richiesta non c’è più: l’ha presa un altro corriere o è scaduta.'); }
        if (voce) voce.remove();
        rinfrescaElenco();
        controllaNuove();
      });
      sorgente.addEventListener('consegna_annullata', function () {
        if (azioneInCorso()) return;
        if (scheda === 'in-corso') return (window.location.href = '/corriere/in-corso?sparita=1');
        if (scheda === 'richieste') window.location.reload();
      });
    };
    apriEventi();
    window.addEventListener('pagehide', function () { if (sorgente) { sorgente.close(); sorgente = null; } });
    window.addEventListener('pageshow', function (e) { if (e.persisted) { apriEventi(); rinfrescaElenco(); controllaNuove(); } });
  }

  // ---------- Il cursore da trascinare ----------
  // «Ho ritirato» e «Consegna completata»: portato in fondo conferma, lasciato prima torna indietro. Un tocco semplice, la tastiera e i lettori di schermo passano
  // dal clic del pulsante, che chiede conferma col dialogo del browser.
  let trascinato = false;
  const confermati = new WeakSet();
  function giaConfermato(btn) { const si = confermati.has(btn); confermati.delete(btn); return si; }
  function cursoreIndietro(btn) {
    const c = btn && btn.closest('[data-cor-scorri]');
    if (!c) return;
    c.classList.add('torna');
    c.style.setProperty('--k', '0px');
  }
  document.querySelectorAll('[data-cor-scorri]').forEach(function (c) {
    const btn = c.querySelector('button');
    let da = null;
    let k = 0;
    const massimo = function () { return c.clientWidth - btn.offsetWidth - 12; };
    c.addEventListener('pointerdown', function (e) {
      if (btn.disabled || e.button) return;
      da = e.clientX;
      k = 0;
      trascinato = false;
      c.classList.remove('torna');
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* senza cattura il trascinamento funziona finché si resta sopra */ }
    });
    c.addEventListener('pointermove', function (e) {
      if (da === null) return;
      k = Math.max(0, Math.min(massimo(), e.clientX - da));
      if (Math.abs(e.clientX - da) > 6) trascinato = true;
      c.style.setProperty('--k', k + 'px');
    });
    const lascia = function (riuscito) {
      if (da === null) return;
      da = null;
      setTimeout(function () { trascinato = false; }, 60); // il clic di fine trascinamento, se arriva, arriva subito
      if (riuscito && k > massimo() * 0.8) {
        c.classList.add('torna');
        c.style.setProperty('--k', massimo() + 'px');
        setTimeout(function () { confermati.add(btn); btn.click(); }, 120);
      } else cursoreIndietro(btn);
    };
    c.addEventListener('pointerup', function () { lascia(true); });
    c.addEventListener('pointercancel', function () { lascia(false); });
  });

  // ---------- Piccoli movimenti ----------

  // Con il mouse le schede si inclinano un poco verso il puntatore (sul telefono no; nemmeno se si è chiesto meno movimento).
  if (window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
    let inclinata = null;
    const raddrizza = function () { if (inclinata) { inclinata.style.removeProperty('--rx'); inclinata.style.removeProperty('--ry'); inclinata = null; } };
    document.addEventListener('pointermove', function (e) {
      const voce = e.target.closest && e.target.closest('.cor-richiesta:not(.aperta)');
      if (voce !== inclinata) raddrizza();
      if (!voce) return;
      inclinata = voce;
      const q = voce.getBoundingClientRect();
      voce.style.setProperty('--ry', (((e.clientX - q.left) / q.width - 0.5) * 4).toFixed(2) + 'deg');
      voce.style.setProperty('--rx', (((e.clientY - q.top) / q.height - 0.5) * -4).toFixed(2) + 'deg');
    });
  }

  // Profilo: il totale guadagnato conta fino al suo valore.
  const conta = document.querySelector('[data-cor-conta]');
  if (conta && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const fine = Number(conta.getAttribute('data-cor-conta')) || 0;
    const testoFinale = conta.textContent;
    const inizio = performance.now();
    const passo = function (ora) {
      const p = Math.min(1, (ora - inizio) / 700);
      if (p >= 1) { conta.textContent = testoFinale; return; }
      conta.textContent = (fine * (1 - Math.pow(1 - p, 3))).toFixed(2).replace('.', ',');
      requestAnimationFrame(passo);
    };
    if (fine > 0) requestAnimationFrame(passo);
  }

  // Il link di un avviso (/corriere/richieste/<id>) porta qui con ?apri=<id>: la scheda si apre da sola e l'indirizzo torna pulito.
  const daAprire = new URLSearchParams(window.location.search).get('apri');
  if (daAprire && scheda === 'richieste') {
    window.history.replaceState(null, '', window.location.pathname);
    if (schedaDi(daAprire)) apriScheda(daAprire);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !aperta) return;
    const btn = schedaDi(aperta.id) && schedaDi(aperta.id).querySelector('[data-cor-ispeziona]');
    chiudiScheda();
    if (btn) btn.focus();
  });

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

    // «Ispeziona» / «Chiudi»: i dettagli dentro la scheda.
    const ispeziona = t.closest('[data-cor-ispeziona]');
    if (ispeziona) {
      const id = ispeziona.getAttribute('data-cor-ispeziona');
      if (aperta && aperta.id === id) chiudiScheda();
      else apriScheda(id);
      return;
    }

    // «Accetta», dalla scheda chiusa o aperta: prima la posizione (obbligatoria), poi la chiamata. Il primo che accetta vince.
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
        const box = document.querySelector('[data-cor-posizione-avviso]');
        if (box) box.scrollIntoView({ block: 'center' });
        return avvisa('Attiva la posizione per accettare le richieste.');
      }
      const id = accetta.getAttribute('data-cor-accetta');
      const r = await chiama('POST', '/corriere/api/richieste/' + encodeURIComponent(id) + '/accetta', { lat: pos.lat, lng: pos.lng });
      if (r.stato === 200) {
        // La scheda parte, poi si passa a «In corso».
        const voce = schedaDi(id);
        if (voce) voce.classList.add('cor-parte');
        return setTimeout(function () { window.location.href = '/corriere/in-corso'; }, voce ? 380 : 0);
      }
      const codice = r.dati && r.dati.codice;
      if (codice === 'gia_accettata' || codice === 'scaduta' || codice === 'non_trovata') {
        occupato(accetta, false);
        if (aperta && aperta.id === id) aperta = null;
        const voce = schedaDi(id);
        if (voce) voce.remove();
        avvisa((r.dati && r.dati.errore) || 'Questa richiesta non c’è più.');
        return rinfrescaElenco();
      }
      if (codice === 'posizione_mancante') mostraAvvisoPosizione('da_chiedere');
      occupato(accetta, false);
      return avvisa((r.dati && r.dati.errore) || 'Non è andata a buon fine. Riprova.');
    }

    // «Ho ritirato il materiale»: trascinando il cursore (o con un tocco e la conferma del browser); poi la pagina passa alla fase 2.
    const cursore = t.closest('[data-cor-scorri]');
    if (cursore && trascinato) { trascinato = false; return; } // il clic che il browser manda alla fine di un trascinamento
    const bersaglio = cursore ? cursore.querySelector('button') : t;
    const ritirato = bersaglio.closest('[data-cor-ritirato]');
    if (ritirato) {
      ev.preventDefault();
      if (!giaConfermato(ritirato) && !window.confirm('Hai ritirato il materiale? Banco e cliente sapranno che sei in viaggio verso il cantiere.')) return;
      occupato(ritirato, true);
      const r = await chiama('POST', '/corriere/api/consegne/' + encodeURIComponent(ritirato.getAttribute('data-cor-ritirato')) + '/ritirato');
      if (r.stato === 200) return window.location.reload();
      if (r.dati && r.dati.codice === 'ordine_non_trovato') return (window.location.href = '/corriere/in-corso?sparita=1');
      occupato(ritirato, false);
      cursoreIndietro(ritirato);
      return avvisa((r.dati && r.dati.errore) || 'Non è andata a buon fine. Riprova.');
    }

    // «Consegna completata»: dopo una conferma (non si può annullare); poi il riepilogo.
    const consegnato = bersaglio.closest('[data-cor-consegnato]');
    if (consegnato) {
      ev.preventDefault();
      const codice = consegnato.getAttribute('data-cor-codice') || '';
      if (!giaConfermato(consegnato) && !window.confirm('Confermi di aver consegnato il materiale dell’ordine ' + codice + '? Dopo non si può annullare.')) return;
      occupato(consegnato, true);
      const id = consegnato.getAttribute('data-cor-consegnato');
      const r = await chiama('POST', '/corriere/api/consegne/' + encodeURIComponent(id) + '/consegnato');
      if (r.stato === 200) return (window.location.href = '/corriere/completata/' + encodeURIComponent((r.dati.riepilogo && r.dati.riepilogo.ordine_id) || id));
      if (r.dati && r.dati.codice === 'ordine_non_trovato') return (window.location.href = '/corriere/in-corso?sparita=1');
      occupato(consegnato, false);
      cursoreIndietro(consegnato);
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
