// ---------- Il banconista: la ricerca con le domande (docs/piano-ricerca-catalogo.md, fase 4; disegno approvato in docs/design-ricerca/) ----------
// Nella home e in /cerca (#risultati[data-banconista]) la ricerca live non chiede più /api/cerca ma /api/ricerca: sopra i pezzi compare una domanda
// alla volta («Cosa ci passa dentro?», «Come lo attacchi al tubo?»…: le parole e le icone in assets/js/28_banconista_parole.js), con le foto nella riga di ogni risposta;
// sopra, i gettoni «Ho capito» della frase (la misura con la Ø). Le risposte date stanno nell'indirizzo (?q=…&r=dim:valore;…):
// ogni risposta è un passo della cronologia, così il tasto indietro del telefono toglie l'ultima. Foto e nome di un pezzo aprono la sua scheda in un
// foglio dal basso (anche lei un passo della cronologia: indietro la chiude). Con il motore spento o lento il server risponde senza domande e qui si
// disegna l'elenco di sempre (lo stesso di assets/js/02_catalogo_e_carrello.js). Le righe dei pezzi sono le righe compatte del sito (stepper − N +).
(function () {
  'use strict';

  const contenitore = document.getElementById('risultati');
  const campo = document.querySelector('[data-ricerca]');
  const R = window.RigheCompatte;
  const C = window.RicercaLive;
  if (!contenitore || !campo || !R || !C || !contenitore.hasAttribute('data-banconista') || campo.dataset.ambito) return;
  const { leggiJson } = Minuteria;

  const PASSO = 20; // pezzi mostrati alla volta («Mostra altri»)
  const iconaVuota = contenitore.dataset.iconaVuota || '';
  const memoria = new Map(); // «q|r» -> risposta di /api/ricerca: tornando indietro si ridisegna subito
  // Velocità (17/12/2026): appena compare una domanda si preparano in anticipo, una alla volta, le prime ANTICIPO risposte (e quella toccata, dal primo
  // contatto del dito): toccandole la schermata dopo c'è già. Una richiesta in corso si condivide (inCorso). I risultati di sempre di una frase non
  // cambiano con le risposte: si chiedono una volta (tuttiPerFrase) e dopo si manda senza_tutti=1 (metà del peso della risposta).
  const ANTICIPO = 3;
  const inCorso = new Map(); // «q|r» -> promessa della risposta
  const tuttiPerFrase = new Map(); // q -> «tutti» di /api/ricerca
  let giro = 0; // cresce a ogni ricerca: una risposta arrivata tardi si scarta
  let ultimo = null; // l'ultima risposta disegnata e il suo stato

  const ico = {
    freccia: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    giu: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    indietro: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    chiudi: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    meno: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>',
    piu: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>',
  };

  // Testo sicuro dentro l'HTML.
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- Lo stato nell'indirizzo: q (la frase), r (le risposte), v (altre | tutti), p (la scheda aperta) ----------

  // Lo stato della ricerca scritto adesso nell'indirizzo.
  function statoAttuale() {
    const p = new URLSearchParams(window.location.search);
    return { q: p.get('q') || '', r: p.get('r') || '', v: p.get('v') || '', p: p.get('p') || '' };
  }

  // L'indirizzo della pagina con lo stato `s` (solo le voci piene).
  function indirizzo(s) {
    const p = new URLSearchParams();
    ['q', 'r', 'v', 'p'].forEach(function (k) { if (s[k]) p.set(k, s[k]); });
    const testo = p.toString();
    return window.location.pathname + (testo ? '?' + testo : '');
  }

  // Quanti passi del banconista ci sono prima di questo nella cronologia (0 = il primo): «‹» torna indietro solo se ce n'è uno.
  function profondita() {
    return (window.history.state && window.history.state.banconista) || 0;
  }

  // Scrive lo stato nell'indirizzo: `nuovo` aggiunge un passo alla cronologia (una risposta, la scheda), altrimenti sostituisce quello di adesso.
  function scrivi(s, nuovo) {
    try {
      if (nuovo) window.history.pushState({ banconista: profondita() + 1 }, '', indirizzo(s));
      else window.history.replaceState({ banconista: profondita() }, '', indirizzo(s));
    } catch (e) { /* l'indirizzo resta com'è: la pagina funziona lo stesso */ }
  }

  // Le risposte «dim:valore;…» senza l'ultima.
  function senzaUltima(r) {
    const parti = String(r || '').split(';').filter(Boolean);
    parti.pop();
    return parti.join(';');
  }

  // ---------- Pezzi di HTML ----------

  function fotoHtml(p) {
    return p.foto_url
      ? '<img src="' + esc(p.foto_url) + '" alt="" loading="lazy">'
      : '<span class="bc-foto-vuota" aria-hidden="true">' + iconaVuota + '</span>';
  }

  // La nota del motore, accorciata (scelta approvata): «16» letto come «solo i pezzi con questa misura (62 …)» → «16» = misura.
  function notaBreve(nota) {
    if (!nota) return '';
    return nota.split(' · ').map(function (t) {
      const m = t.match(/^«(.+?)» letto come «(.+)»$/);
      if (!m) return t;
      if (/solo i pezzi con questa misura/.test(m[2])) return '«' + m[1] + '» = misura';
      return '«' + m[1] + '» = ' + m[2].replace(/^impianto: /, '');
    }).join(' · ');
  }

  // «Ho capito» (scelta dell'utente del 19/12/2026, proposta A «Gettoni sotto la barra»): un gettone per ogni parola della frase che il motore ha letto
  // (`capito` di /api/ricerca, src/logica/catalogo/capito.js): la misura con la Ø, l'impianto con la sua icona. La ✕ cerca la frase senza quella parola
  // (un passo della cronologia: indietro la rimette). Sotto, quanti pezzi di altre misure sono nascosti. Senza gettoni resta la nota accorciata di prima.
  function gettoniHtml(d) {
    const g = d.capito || [];
    if (!g.length) {
      const nota = notaBreve(d.nota);
      return nota ? '<p class="bc-nota">' + esc(nota) + '</p>' : '';
    }
    const mis = g.find(function (x) { return x.tipo === 'misura' && x.tolti > 0; });
    let spiega = mis ? 'Solo pezzi da ' + mis.testo + ': ' + mis.tolti + (mis.tolti === 1 ? ' di un\'altra misura nascosto.' : ' di altre misure nascosti.') : '';
    if (g.some(function (x) { return x.q_senza; })) spiega += (spiega ? ' ' : '') + 'Tocca la ✕ se ho capito male.';
    return '<div class="bc-capito"><p class="bc-capito-titolo">Ho capito</p><div class="bc-gettoni">' + g.map(gettoneHtml).join('') + '</div>' +
      (spiega ? '<p class="bc-capito-spiega">' + esc(spiega) + '</p>' : '') +
      (d.nota_altre ? '<p class="bc-nota">' + esc(d.nota_altre) + '</p>' : '') + '</div>';
  }

  function gettoneHtml(x) {
    const P = window.BanconistaParole;
    let segno;
    if (x.tipo === 'misura') segno = '<span class="bc-g-segno bc-g-misura" aria-hidden="true">Ø</span>';
    else {
      const r = P.risposta(x.tipo === 'impianto' ? 'impianto' : '', x.testo);
      segno = '<span class="bc-g-segno" style="background:' + r.fondo + ';color:' + r.segno + '">' + P.svg(r.icona, 20) + '</span>';
    }
    return '<span class="bc-gettone">' + segno +
      '<span class="bc-g-testo"><b>' + esc(x.testo) + '</b>' + (x.sotto ? '<small>' + esc(x.sotto) + '</small>' : '') + '</span>' +
      (x.q_senza ? '<button type="button" class="bc-g-togli" data-bc-togli="' + esc(x.q_senza) + '" aria-label="Togli ' + esc(x.testo) + '">' + ico.chiudi + '</button>' : '') +
      '</span>';
  }

  // Le risposte già date come percorso a passi (scelta del 19/12/2026, proposta B): «‹  [goccia] Acqua — [pinza] A pressare — (?) adesso  Ricomincia».
  // Ogni passo ha l'icona e il colore della sua risposta (assets/js/28_banconista_parole.js); il percorso scorre di lato e si apre sull'ultimo.
// Toccare un passo rifà quella scelta (richiesta dell'utente del 19/12/2026): torna la sua domanda, senza le risposte date dopo.
  // Con `lampo` l'ultimo passo (la risposta appena data) si accende un attimo (.bc-ultima, assets/css/30_rilievo.css).
  function dateHtml(d, lampo) {
    if (!d.risposte_date || !d.risposte_date.length) return '';
    const P = window.BanconistaParole;
    const ultima = d.risposte_date.length - 1;
    const passi = d.risposte_date.map(function (x, i) {
      const r = x.v === '*'
        ? { titolo: 'Tutti', icona: P.icone.tutti, fondo: P.tinte.grigio[0], segno: P.tinte.grigio[1] }
        : P.risposta(x.dim, x.testo);
      // Toccare un passo rifà quella scelta: si torna alla sua domanda, con le risposte date prima di lei (le dopo si tolgono).
      const prima = d.risposte_date.slice(0, i).map(function (y) { return y.dim + ':' + y.v; }).join(';');
      return (i ? '<i class="bc-passo-linea" aria-hidden="true"></i>' : '') +
        '<button type="button" class="bc-passo' + (lampo && i === ultima ? ' bc-ultima' : '') + '" data-bc-rifai="' + esc(prima) + '"' +
        ' aria-label="Cambia la risposta ' + esc(r.titolo) + '">' +
        '<span class="bc-passo-ico" style="background:' + r.fondo + ';color:' + r.segno + '">' + P.svg(r.icona, 24) + '</span>' +
        '<b>' + esc(r.titolo) + '</b></button>';
    }).join('') + (d.domanda
      ? '<i class="bc-passo-linea" aria-hidden="true"></i><span class="bc-passo bc-passo-ora"><span class="bc-passo-ico" aria-hidden="true">?</span><b>adesso</b></span>'
      : '');
    return '<div class="bc-date">' +
      '<button type="button" class="bc-date-indietro" data-bc-indietro aria-label="Togli l\'ultima risposta">' + ico.indietro + '</button>' +
      '<div class="bc-passi" data-bc-passi aria-label="Risposte date">' + passi + '</div>' +
      '<button type="button" class="bc-date-ricomincia" data-bc-ricomincia>Ricomincia</button></div>';
  }

  // Una risposta (proposta B): una riga a tutta larghezza con l'icona nel suo riquadro colorato, il nome, una riga che spiega, fino a 4 foto piccole
  // dei pezzi e a destra quanti sono. Tutta la riga, foto comprese, sceglie la risposta.
  function rispostaHtml(dim, x) {
    const P = window.BanconistaParole;
    const primo = (x.anteprima || [])[0];
    const r = P.risposta(dim, x.testo, x.spiega, primo && primo.macro_nome);
    const foto = (x.anteprima || []).slice(0, 4).map(function (p) { return '<span class="bc-mini">' + fotoHtml(p) + '</span>'; }).join('');
    return '<button type="button" class="bc-riga" data-bc-risposta="' + esc(dim + ':' + x.v) + '">' +
      '<span class="bc-riga-ico" style="background:' + r.fondo + ';color:' + r.segno + '">' + P.svg(r.icona, 38) + '</span>' +
      '<span class="bc-riga-testo"><b>' + esc(r.titolo) + '</b>' + (r.spiega ? '<small>' + esc(r.spiega) + '</small>' : '') +
      (foto ? '<span class="bc-mini-fila">' + foto + '</span>' : '') + '</span>' +
      '<span class="bc-riga-n"><b>' + x.n + '</b><small>' + (x.n === 1 ? 'pezzo' : 'pezzi') + '</small></span></button>';
  }

  function domandaHtml(dom, altreAperte) {
    const D = window.BanconistaParole.domanda(dom);
    return '<section class="bc-banco" aria-labelledby="bc-domanda">' +
      '<h2 id="bc-domanda">' + esc(D.testo) + '</h2>' +
      (D.aiuto ? '<p class="bc-aiuto">' + esc(D.aiuto) + '</p>' : '') +
      '<div class="bc-risposte">' + dom.risposte.map(function (x) { return rispostaHtml(dom.dim, x); }).join('') + '</div>' +
      (altreAperte && dom.altre.length
        ? '<p class="bc-altre-titolo">Altre</p><div class="bc-risposte">' + dom.altre.map(function (x) { return rispostaHtml(dom.dim, x); }).join('') + '</div>'
        : '') +
      '<div class="bc-fondo">' +
      (dom.altre.length && !altreAperte ? '<button type="button" data-bc-altre>Altre… (' + dom.altre.length + ')</button>' : '') +
      '<button type="button" data-bc-risposta="' + esc(dom.dim + ':*') + '">Non so, mostra tutto</button></div></section>';
  }

  function elencoHtml(prodotti) {
    return '<div class="card card-fitta elenco-righe bc-elenco" data-bc-elenco>' + prodotti.slice(0, PASSO).map(R.rigaHtml).join('') + '</div>' +
      (prodotti.length > PASSO ? '<button type="button" class="bc-piu" data-bc-piu>Mostra altri ' + Math.min(PASSO, prodotti.length - PASSO) + '</button>' : '');
  }

  function caricamentoHtml() {
    const riga = '<div class="bc-segnaposto"><i class="f"></i><div><i class="l1"></i><i class="l2"></i><i class="l3"></i></div></div>';
    return '<div class="bc" aria-busy="true"><div class="bc-cerco" data-bc-cerco></div><i class="bc-banco-segnaposto"></i>' +
      '<div class="card card-fitta elenco-righe bc-elenco">' + riga + riga + riga + '</div></div>';
  }

  // ---------- Disegno ----------

  // Da dove arriva la schermata dello stato `s`, rispetto a quella disegnata prima (`prima`): 'avanti' (una risposta in più), 'indietro' (una in meno),
  // 'nuova' (un'altra frase) o '' (stessa frase e stesse risposte: «Altre…», «Vedi tutti»). Serve solo al movimento dello stile «Rilievo»
  // (classi bc-verso-… in assets/css/30_rilievo.css): la domanda entra da destra o da sinistra.
  function verso(prima, s) {
    if (!prima || prima.s.q !== s.q) return 'nuova';
    const quante = function (r) { return String(r || '').split(';').filter(Boolean).length; };
    if (quante(s.r) > quante(prima.s.r)) return 'avanti';
    if (quante(s.r) < quante(prima.s.r)) return 'indietro';
    return '';
  }

  // Disegna la risposta `d` di /api/ricerca nello stato `s`.
  function disegna(d, s) {
    const modo = verso(ultimo, s);
    ultimo = { d: d, s: s };
    if (!d.banconista && !(d.prodotti || []).length) {
      contenitore.innerHTML = '<div class="bc bc-vuoto"><span class="bc-vuoto-icona" aria-hidden="true">' + iconaVuota + '</span>' +
        '<h2>Nessun pezzo per «' + esc(s.q) + '»</h2><p>Controlla come è scritto, prova con meno parole o con il codice del pezzo.</p>' +
        '<button type="button" class="bc-nuova" data-bc-nuova>Nuova ricerca</button></div>';
      return;
    }
    if (!d.banconista) {
      // Motore spento, un codice, nessun tipo riconosciuto: l'elenco di sempre.
      C.disegnaRisultati(d.prodotti || [], !!d.troncato);
      return;
    }
    let html = gettoniHtml(d) + dateHtml(d, modo === 'avanti');
    let elenco;
    if (s.v === 'tutti' && d.tutti) {
      elenco = d.tutti;
      html += '<div class="bc-sezione"><h2>Tutti i risultati</h2><span>' + d.tutti.length + '</span></div>' + elencoHtml(d.tutti) +
        '<button type="button" class="bc-link" data-bc-torna>Torna alle domande</button>';
    } else {
      elenco = d.prodotti || [];
      if (d.domanda) html += domandaHtml(d.domanda, s.v === 'altre');
      html += '<div class="bc-sezione"><h2>' + (d.domanda ? 'Pezzi adatti' : 'Ecco i pezzi') + '</h2><span>' + d.n + '</span></div>' +
        elencoHtml(elenco) +
        (d.tutti && d.tutti.length ? '<button type="button" class="bc-link" data-bc-tutti>Vedi tutti i risultati della ricerca</button>' : '');
    }
    contenitore.innerHTML = '<div class="bc' + (modo ? ' bc-verso-' + modo : '') + '">' + html + '</div>';
    contenitore.querySelector('.bc').bcElenco = elenco;
    const passi = contenitore.querySelector('[data-bc-passi]');
    if (passi) passi.scrollLeft = passi.scrollWidth; // il percorso si apre sull'ultimo passo
    R.ridisegna();
    // Pagina ricaricata con la scheda aperta: la scheda è arrivata prima dell'elenco, ora si sa quali varianti mostrare.
    if (scheda.foglio && !scheda.foglio.hidden) ridisegnaScheda();
  }

  // La risposta di /api/ricerca per la frase `q` e le risposte `r`: dalla memoria, dalla richiesta già in corso o chiesta adesso. `anticipo`: preparata
  // prima che l'idraulico tocchi (il server non la registra fra le sue ricerche). Una risposta arrivata finisce in memoria (le ultime 40).
  function richiesta(q, r, anticipo) {
    const chiave = q + '|' + r;
    if (memoria.has(chiave)) return Promise.resolve(memoria.get(chiave));
    if (inCorso.has(chiave)) return inCorso.get(chiave);
    const tutti = tuttiPerFrase.get(q);
    const p = fetch('/api/ricerca?q=' + encodeURIComponent(q) + (r ? '&r=' + encodeURIComponent(r) : '') +
        (tutti ? '&senza_tutti=1' : '') + (anticipo ? '&anticipo=1' : ''))
      .then(leggiJson)
      .then(function (d) {
        if (d.tutti_omessi) d.tutti = tutti;
        else if (d.banconista && d.tutti) tuttiPerFrase.set(q, d.tutti);
        if (tuttiPerFrase.size > 20) tuttiPerFrase.delete(tuttiPerFrase.keys().next().value);
        memoria.set(chiave, d);
        if (memoria.size > 40) memoria.delete(memoria.keys().next().value);
        return d;
      });
    inCorso.set(chiave, p);
    const via = function () { inCorso.delete(chiave); };
    p.then(via, via);
    return p;
  }

  // Le prime risposte della domanda disegnata adesso, preparate una alla volta finché l'idraulico resta su questa schermata (giro uguale). Non con il
  // risparmio dati del telefono acceso.
  function anticipa(d, s) {
    if (!d.domanda || (navigator.connection && navigator.connection.saveData)) return;
    const mio = giro;
    const prossime = d.domanda.risposte.slice(0, ANTICIPO).map(function (x) {
      return (s.r ? s.r + ';' : '') + d.domanda.dim + ':' + x.v;
    });
    function prossima() {
      const r = prossime.shift();
      if (r == null || mio !== giro) return;
      richiesta(s.q, r, true).then(prossima, function () { /* una non riuscita: le altre non servono */ });
    }
    // col cursore nel campo l'idraulico può star ancora scrivendo: si aspetta un attimo (se scrive, il giro cambia e non parte niente)
    setTimeout(prossima, document.activeElement === campo ? 600 : 0);
  }

  // Il primo contatto del dito (o del mouse) su una risposta: la sua schermata si chiede subito, prima che il tocco finisca.
  contenitore.addEventListener('pointerdown', function (e) {
    const b = e.target.closest('[data-bc-risposta]');
    if (!b || !contenitore.contains(b)) return;
    const s = statoAttuale();
    if (s.q) richiesta(s.q, s.r ? s.r + ';' + b.dataset.bcRisposta : b.dataset.bcRisposta, true).catch(function () {});
  });

  // Chiede (o riprende dalla memoria) la ricerca dello stato `s` e la disegna. Il segnaposto compare subito, «Cerco…» solo dopo 300 ms.
  function carica(s) {
    const mio = ++giro;
    const chiave = s.q + '|' + s.r;
    if (memoria.has(chiave)) { disegna(memoria.get(chiave), s); anticipa(memoria.get(chiave), s); return; }
    const eraFocus = document.activeElement === campo;
    contenitore.innerHTML = caricamentoHtml();
    if (eraFocus) campo.focus(); // da cellulare il ridisegno può chiudere la tastiera
    setTimeout(function () {
      const cerco = mio === giro && contenitore.querySelector('[data-bc-cerco]');
      if (cerco) cerco.textContent = 'Cerco…';
    }, 300);
    richiesta(s.q, s.r, false)
      .then(function (d) {
        if (mio !== giro) return;
        const focus = document.activeElement === campo;
        disegna(d, s);
        if (focus) campo.focus();
        anticipa(d, s);
      })
      .catch(function (err) {
        if (mio !== giro || (err && err.sessioneScaduta)) return;
        contenitore.innerHTML = '<div class="vuoto">Non riesco a cercare adesso: controlla la connessione e riprova.</div>';
      });
  }

  // Dopo un passo della cronologia (indietro, avanti) o all'apertura della pagina: campo, risultati e scheda come dice l'indirizzo.
  function seguiIndirizzo() {
    const s = statoAttuale();
    if (!s.q) {
      if (ultimo || contenitore.querySelector('.bc')) { ultimo = null; giro++; campo.value = ''; svuota.hidden = true; C.tornaAllElenco(); }
    } else {
      if (document.activeElement !== campo || campo.value.trim() !== s.q) campo.value = s.q;
      svuota.hidden = false;
      C.cercata(s.q);
      if (!ultimo || ultimo.s.q !== s.q || ultimo.s.r !== s.r || ultimo.s.v !== s.v) carica(s);
    }
    if (s.p) apriScheda(+s.p); else chiudiScheda();
  }

  // ---------- La scheda del prodotto: foglio dal basso ----------

  // `sorgi`: vero solo nel disegno in cui arrivano i dati, così la foto «sorge» sul suo palco una volta sola (non a ogni − / + o cambio di variante).
  const scheda = { velo: null, foglio: null, id: null, dati: null, scelta: null, qta: 1, apritore: null, sorgi: false };

  function creaFoglio() {
    scheda.velo = document.createElement('div');
    scheda.velo.className = 'bc-velo';
    scheda.velo.hidden = true;
    scheda.foglio = document.createElement('section');
    scheda.foglio.className = 'bc-foglio';
    scheda.foglio.hidden = true;
    scheda.foglio.setAttribute('role', 'dialog');
    scheda.foglio.setAttribute('aria-modal', 'true');
    scheda.foglio.setAttribute('aria-labelledby', 'bc-scheda-nome');
    document.body.appendChild(scheda.velo);
    document.body.appendChild(scheda.foglio);
    scheda.velo.addEventListener('click', function () { window.history.back(); });
    scheda.foglio.addEventListener('click', toccoScheda);
  }

  // Le varianti che la ricerca mostra adesso per il pezzo `id` (solo quelle adatte alla frase e alle risposte date), come elenco di id; null = tutte
  // (ricerca senza domande, «Vedi tutti i risultati», pezzo non in elenco).
  function variantiMostrate(id) {
    if (!ultimo || !ultimo.d.banconista || ultimo.s.v === 'tutti') return null;
    const p = (ultimo.d.prodotti || []).find(function (x) {
      return x.id === id || (x.varianti || []).some(function (v) { return v.id === id; });
    });
    return p && p.varianti ? p.varianti.map(function (v) { return v.id; }) : null;
  }

  function schedaHtml() {
    const p = scheda.dati;
    const testa = '<div class="bc-foglio-testa"></div><button type="button" class="bc-foglio-chiudi" data-bc-chiudi aria-label="Chiudi la scheda">' + ico.chiudi + '</button>';
    if (!p) {
      return testa + '<div class="bc-foglio-corpo"><i class="bc-scheda-segnaposto"></i>' +
        '<div class="bc-segnaposto"><div><i class="l1"></i><i class="l2"></i></div></div></div>';
    }
    if (p.errore) return testa + '<div class="bc-foglio-corpo"><p class="vuoto">' + esc(p.errore) + '</p></div>';
    const ammesse = variantiMostrate(scheda.id);
    const tutte = p.varianti || [];
    const adatte = ammesse ? tutte.filter(function (x) { return ammesse.indexOf(x.id) >= 0; }) : tutte;
    const varianti = adatte.length ? adatte : (tutte.length ? tutte : null);
    const v = (varianti && varianti.find(function (x) { return x.id === scheda.scelta; })) || (varianti ? varianti[0] : p);
    const attributi = (varianti ? v.attributi : null) || p.attributi || [];
    let html = testa + '<div class="bc-foglio-corpo">' +
      '<div class="bc-scheda-foto' + (p.foto_url ? '' : ' vuota') + (scheda.sorgi ? ' sorge' : '') + '">' + (p.foto_url ? '<img src="' + esc(p.foto_url) + '" alt="">' : iconaVuota) + '</div>' +
      '<div class="bc-scheda-testa"><h2 id="bc-scheda-nome">' + esc(p.nome) + '</h2><p>Cod. ' + esc(v.codice) + (p.macro_nome ? ' · ' + esc(p.macro_nome) : '') + '</p>' +
      (v.disponibilita !== 'disponibile' ? '<span class="badge badge-' + esc(v.disponibilita) + '">' + esc(v.disponibilita_testo) + '</span>' : '') + '</div>';
    if (varianti && varianti.length === 1) {
      // Una sola misura adatta: si legge, non c'è niente da scegliere.
      html += '<div class="bc-blocco"><p class="bc-occhiello">' + esc((p.varianti_info && p.varianti_info.occhiello) || 'Variante') + '</p>' +
        '<div class="bc-tendina bc-fissa"><span>' + esc(v.etichetta) + '</span></div></div>';
    } else if (varianti) {
      const info = p.varianti_info || { occhiello: 'Variante' };
      html += '<div class="bc-blocco"><p class="bc-occhiello">' + esc(info.occhiello || 'Variante') + ' · ' + varianti.length + '</p>' +
        '<button type="button" class="bc-tendina" data-bc-tendina aria-expanded="false"><span>' + esc(v.etichetta) + '</span>' + ico.giu + '</button>' +
        '<div class="bc-scelte" role="radiogroup" hidden>' + varianti.map(function (x) {
          return '<button type="button" role="radio" aria-checked="' + (x.id === v.id) + '" data-bc-variante="' + x.id + '">' +
            '<span class="bc-pallino" aria-hidden="true"></span><span>' + esc(x.etichetta) + '</span><b>€ ' + esc(x.prezzo) + '</b></button>';
        }).join('') + '</div></div>';
    }
    if (attributi.length) {
      html += '<div class="bc-blocco"><p class="bc-occhiello">Dati tecnici</p><dl class="bc-dati">' +
        attributi.map(function (x) { return '<dt>' + esc(x.etichetta) + '</dt><dd>' + esc(x.valore) + '</dd>'; }).join('') + '</dl></div>';
    }
    html += '</div>';
    if (v.disponibilita !== 'non_disponibile') {
      html += '<div class="bc-foglio-piede"><div class="riga-stepper attivo" role="group" aria-label="Quanti pezzi">' +
        '<button type="button" class="riga-passo" data-bc-qta="-1" aria-label="Uno in meno"' + (scheda.qta > 1 ? '' : ' disabled') + '>' + ico.meno + '</button>' +
        '<span class="riga-qta" aria-live="polite">' + scheda.qta + '</span>' +
        '<button type="button" class="riga-passo" data-bc-qta="1" aria-label="Uno in più">' + ico.piu + '</button></div>' +
        '<button type="button" class="bc-aggiungi" data-bc-aggiungi="' + v.id + '">Aggiungi <small>€ ' + esc(v.prezzo) + ' cad.</small></button></div>';
    }
    return html;
  }

  function ridisegnaScheda() {
    const corpo = scheda.foglio.querySelector('.bc-foglio-corpo');
    const sopra = corpo ? corpo.scrollTop : 0;
    scheda.foglio.innerHTML = schedaHtml();
    const nuovo = scheda.foglio.querySelector('.bc-foglio-corpo');
    if (nuovo) nuovo.scrollTop = sopra;
  }

  // Apre il foglio della scheda del prodotto `id` (dati da /api/prodotto/:id; la variante toccata resta quella scelta).
  function apriScheda(id) {
    if (!id) return;
    if (!scheda.foglio) creaFoglio();
    if (scheda.id !== id) {
      scheda.id = id;
      scheda.dati = null;
      scheda.scelta = id;
      scheda.qta = 1;
      fetch('/api/prodotto/' + id)
        .then(function (r) { if (r.status === 404) return { prodotto: { errore: 'Questo pezzo non è più nel catalogo.' } }; return leggiJson(r); })
        .then(function (d) {
          if (scheda.id !== id) return;
          scheda.dati = d.prodotto;
          if (d.prodotto && d.prodotto.varianti && !d.prodotto.varianti.some(function (x) { return x.id === scheda.scelta; })) scheda.scelta = d.prodotto.scelta;
          scheda.sorgi = true;
          ridisegnaScheda();
          scheda.sorgi = false;
        })
        .catch(function (err) {
          if (scheda.id !== id || (err && err.sessioneScaduta)) return;
          scheda.dati = { errore: 'Non riesco ad aprire la scheda: controlla la connessione.' };
          ridisegnaScheda();
        });
    }
    ridisegnaScheda();
    if (scheda.foglio.hidden) {
      scheda.apritore = document.activeElement;
      scheda.foglio.hidden = false;
      scheda.velo.hidden = false;
      document.documentElement.classList.add('bc-scheda-aperta');
      requestAnimationFrame(function () { scheda.foglio.classList.add('su'); scheda.velo.classList.add('su'); });
      const chiudi = scheda.foglio.querySelector('[data-bc-chiudi]');
      if (chiudi) chiudi.focus({ preventScroll: true });
    }
  }

  function chiudiScheda() {
    if (!scheda.foglio || scheda.foglio.hidden) return;
    scheda.id = null;
    scheda.foglio.classList.remove('su');
    scheda.velo.classList.remove('su');
    document.documentElement.classList.remove('bc-scheda-aperta');
    setTimeout(function () { if (!scheda.id) { scheda.foglio.hidden = true; scheda.velo.hidden = true; } }, 250);
    if (scheda.apritore && scheda.apritore.isConnected) scheda.apritore.focus({ preventScroll: true });
  }

  function toccoScheda(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-bc-chiudi')) { window.history.back(); return; }
    if (b.hasAttribute('data-bc-tendina')) {
      const aperta = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!aperta));
      b.nextElementSibling.hidden = aperta;
      return;
    }
    if (b.dataset.bcVariante) { scheda.scelta = +b.dataset.bcVariante; ridisegnaScheda(); return; }
    if (b.dataset.bcQta) { scheda.qta = Math.max(1, Math.min(9999, scheda.qta + +b.dataset.bcQta)); ridisegnaScheda(); return; }
    if (b.dataset.bcAggiungi) {
      R.aggiungi(+b.dataset.bcAggiungi, scheda.qta);
      window.history.back();
    }
  }

  // ---------- Tocchi nella ricerca ----------

  contenitore.addEventListener('click', function (e) {
    const bc = e.target.closest('.bc');
    if (!bc) return;
    const s = statoAttuale();
    const b = e.target.closest('button');
    // Foto e nome di una riga: la scheda (la riga dice la variante scelta adesso). La foto può stare sul suo palco (.riga-palco, assets/js/27_rilievo.js).
    const rigaTocco = !b && e.target.closest('.riga-prod .riga-foto, .riga-prod .riga-palco, .riga-prod .riga-nome');
    if (rigaTocco) {
      const riga = rigaTocco.closest('[data-prodotto]');
      if (riga) { scrivi({ q: s.q, r: s.r, v: s.v, p: riga.getAttribute('data-prodotto') }, true); seguiIndirizzo(); }
      return;
    }
    if (!b) return;
    if (b.hasAttribute('data-bc-nuova')) { campo.value = ''; campo.focus(); campo.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (b.dataset.bcRisposta) {
      scrivi({ q: s.q, r: s.r ? s.r + ';' + b.dataset.bcRisposta : b.dataset.bcRisposta }, true);
      seguiIndirizzo();
      const sopra = contenitore.getBoundingClientRect().top + window.scrollY - 140;
      if (window.scrollY > sopra) window.scrollTo(0, Math.max(0, sopra));
      return;
    }
    // ✕ di un gettone «Ho capito»: si cerca la frase senza quella parola (un passo della cronologia, le risposte date ripartono da zero).
    if (b.dataset.bcTogli) { scrivi({ q: b.dataset.bcTogli }, true); seguiIndirizzo(); return; }
    if (b.dataset.bcScheda) { scrivi({ q: s.q, r: s.r, v: s.v, p: b.dataset.bcScheda }, true); seguiIndirizzo(); return; }
    if (b.hasAttribute('data-bc-indietro')) {
      if (profondita() > 0) window.history.back();
      else { scrivi({ q: s.q, r: senzaUltima(s.r) }); seguiIndirizzo(); }
      return;
    }
    // Un passo del percorso: si rifà quella scelta (un passo della cronologia: indietro rimette le risposte di prima).
    if (b.hasAttribute('data-bc-rifai')) { scrivi({ q: s.q, r: b.dataset.bcRifai }, true); seguiIndirizzo(); return; }
    if (b.hasAttribute('data-bc-ricomincia')) { scrivi({ q: s.q }, true); seguiIndirizzo(); return; }
    if (b.hasAttribute('data-bc-altre')) { scrivi({ q: s.q, r: s.r, v: 'altre' }); seguiIndirizzo(); return; }
    if (b.hasAttribute('data-bc-tutti')) { scrivi({ q: s.q, r: s.r, v: 'tutti' }, true); seguiIndirizzo(); window.scrollTo(0, 0); return; }
    if (b.hasAttribute('data-bc-torna')) {
      if (profondita() > 0) window.history.back();
      else { scrivi({ q: s.q, r: s.r }); seguiIndirizzo(); }
      return;
    }
    if (b.hasAttribute('data-bc-piu')) {
      const elenco = bc.bcElenco || [];
      const lista = bc.querySelector('[data-bc-elenco]');
      const gia = lista.children.length;
      lista.insertAdjacentHTML('beforeend', elenco.slice(gia, gia + PASSO).map(R.rigaHtml).join(''));
      R.ridisegna();
      const resto = elenco.length - lista.children.length;
      if (resto > 0) b.textContent = 'Mostra altri ' + Math.min(PASSO, resto); else b.remove();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && scheda.foglio && !scheda.foglio.hidden) { e.preventDefault(); window.history.back(); }
  });
  window.addEventListener('popstate', seguiIndirizzo);

  // Invio nel campo: niente pagina nuova (la ricerca è già qui sotto), si chiude la tastiera.
  const modulo = campo.closest('form');
  if (modulo) {
    modulo.addEventListener('submit', function (e) {
      e.preventDefault();
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      campo.blur();
    });
  }

  // ✕ per svuotare il campo, visibile solo col testo.
  const svuota = document.createElement('button');
  svuota.type = 'button';
  svuota.className = 'bc-svuota';
  svuota.setAttribute('aria-label', 'Svuota la ricerca');
  svuota.innerHTML = ico.chiudi;
  svuota.hidden = !campo.value;
  campo.insertAdjacentElement('afterend', svuota);
  campo.addEventListener('input', function () { svuota.hidden = !campo.value; });
  svuota.addEventListener('click', function () {
    campo.value = '';
    svuota.hidden = true;
    campo.focus();
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // Quello che chiama la ricerca live (assets/js/02_catalogo_e_carrello.js).
  window.Banconista = {
    // Una frase scritta nel campo: sostituisce il passo di adesso (scrivendo non si riempie la cronologia) e cerca.
    cerca: function (q) {
      scrivi({ q: q });
      svuota.hidden = false;
      if (ultimo && ultimo.s.q === q && !ultimo.s.r && !ultimo.s.v) return;
      carica({ q: q, r: '', v: '', p: '' });
    },
    // Campo svuotato: l'indirizzo perde la ricerca.
    svuotato: function () {
      giro++;
      ultimo = null;
      scrivi({});
      chiudiScheda();
    },
  };

  // All'apertura (ricarica, ritorno da un'altra pagina, /cerca?q=…): si riprende la ricerca dell'indirizzo.
  if (statoAttuale().q) {
    scrivi(statoAttuale());
    seguiIndirizzo();
  }
})();
