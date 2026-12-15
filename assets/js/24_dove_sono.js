// ---------- Account › Localizzazione: «Dove ti trovi» (12/12/2026, richiesta esplicita) ----------
// Sotto la scheda del permesso mostra l'ultima posizione rilevata dal telefono (window.FDPosizione, assets/js/19_posizione.js): indirizzo, precisione,
// quando è stata presa e una piccola mappa (Leaflet servito in locale, caricato solo qui). «Aggiorna la posizione» la rilegge; se il telefono la blocca
// lo dice. Si ridisegna a ogni evento 'fd:posizione' (cerco, pronta, negata, errore).
(function () {
  const scheda = document.querySelector('[data-dove-sono]');
  if (!scheda || !window.FDPosizione) return;
  const indirizzo = scheda.querySelector('[data-ds-indirizzo]');
  const dettaglio = scheda.querySelector('[data-ds-dettaglio]');
  const nodoMappa = scheda.querySelector('[data-ds-mappa]');
  const aggiorna = scheda.querySelector('[data-ds-aggiorna]');
  let mappa = null;
  let segno = null;
  let cerchio = null;

  const caricaLeaflet = function () {
    if (window.L) return Promise.resolve(window.L);
    return new Promise(function (ok, no) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/vendor/leaflet/leaflet.css';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = '/vendor/leaflet/leaflet.js';
      js.onload = function () { ok(window.L); };
      js.onerror = no;
      document.head.appendChild(js);
    });
  };

  const quando = function (ms) {
    const d = new Date(ms);
    const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const oggi = new Date();
    if (d.toDateString() === oggi.toDateString()) return 'oggi alle ' + ora;
    return 'il ' + d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ' alle ' + ora;
  };

  const disegna = function (d) {
    if (!d || !d.campi) {
      indirizzo.textContent = 'Nessuna posizione rilevata finora.';
      dettaglio.textContent = 'Accendi la localizzazione qui sopra, poi tocca «Aggiorna la posizione».';
      nodoMappa.hidden = true;
      return;
    }
    const c = d.campi;
    indirizzo.textContent = [c.indirizzo, [c.cap, c.citta].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'Indirizzo non trovato';
    dettaglio.textContent = 'Precisione ± ' + (d.metri || 0) + ' m · rilevata ' + quando(d.quando) + (d.precisa === false ? ' · indirizzo approssimato' : '');
    if (typeof d.lat !== 'number' || typeof d.lng !== 'number') { nodoMappa.hidden = true; return; }
    nodoMappa.hidden = false;
    caricaLeaflet().then(function (L) {
      const punto = [d.lat, d.lng];
      if (!mappa) {
        mappa = L.map(nodoMappa, { zoomControl: false, attributionControl: true, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(mappa);
        segno = L.circleMarker(punto, { radius: 8, color: '#fff', weight: 3, fillColor: '#245a8f', fillOpacity: 1 }).addTo(mappa);
        cerchio = L.circle(punto, { radius: Math.max(d.metri || 0, 10), color: '#245a8f', weight: 1, fillOpacity: 0.12 }).addTo(mappa);
      } else {
        segno.setLatLng(punto);
        cerchio.setLatLng(punto).setRadius(Math.max(d.metri || 0, 10));
      }
      mappa.setView(punto, 17);
      setTimeout(function () { mappa.invalidateSize(); }, 50);
    }, function () { nodoMappa.hidden = true; });
  };

  // Un avviso sotto i dettagli (posizione bloccata, errore), senza togliere precisione e ora dell'ultima rilevata.
  const nota = document.createElement('div');
  nota.className = 'ds-nota';
  nota.hidden = true;
  dettaglio.after(nota);
  const avvisa = function (testo) { nota.textContent = testo; nota.hidden = !testo; };

  disegna(window.FDPosizione.ultima());

  document.addEventListener('fd:posizione', function (e) {
    const st = e.detail && e.detail.stato;
    if (st === 'cerco') {
      aggiorna.disabled = true;
      aggiorna.textContent = e.detail.dati && e.detail.dati.metri ? 'Cerco… ± ' + e.detail.dati.metri + ' m' : 'Cerco la posizione…';
      return;
    }
    aggiorna.disabled = false;
    aggiorna.textContent = 'Aggiorna la posizione';
    if (st === 'pronta') { avvisa(''); disegna(e.detail.dati); }
    else if (st === 'negata') avvisa('La posizione è bloccata sul telefono: qui sopra i passi per sbloccarla.' + (window.FDPosizione.ultima() ? ' Qui vedi l’ultima rilevata.' : ''));
    else if (st === 'errore') avvisa('Non riesco a leggere la posizione adesso: riprova all’aperto o fra poco.');
  });

  aggiorna.addEventListener('click', function () { window.FDPosizione.aggiorna().catch(function () { /* lo dice l'evento */ }); });
})();
