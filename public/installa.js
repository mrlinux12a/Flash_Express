/* Installa l'app, su OGNI interfaccia (installatore, banco, corriere, accesso, landing, area admin). Un solo file, caricato da ogni pagina
   (partials/comune/app_head.ejs, partials/admin/testa.ejs, views/auth/landing.ejs), così nessuna pagina resta senza.

   Cosa fa:
   · registra il service worker (/sw.js), senza il quale il browser non offre l'installazione (solo HTTPS o localhost: altrove non succede niente);
   · tiene da parte l'evento `beforeinstallprompt` (Chrome/Edge/Samsung, desktop e Android): "Installa" lo mostra (si può usare una volta sola);
   · su iPhone/iPad con Safari il sito non può installare da solo: "Installa" c'è lo stesso e toccandolo compare una freccia verso il Condividi di Safari,
     con i passi da fare (12/12/2026);
   · se la pagina ha le sue schede [data-installa] (home e profilo dell'installatore, partials/comune/installa.ejs) usa quelle: sulla home la × «Non ora»
     le nasconde per 30 giorni, nel profilo ([data-installa-sempre]) non spariscono mai;
   · se la pagina NON ha una scheda, in cima alla pagina compare una striscia «Installa l'app» (la × la nasconde fino alla chiusura della scheda del browser,
     poi torna: non c'è modo di perdere l'invito per sempre);
   · già installata (display-mode standalone / navigator.standalone): niente. Dopo l'installazione (`appinstalled`) tutto sparisce.
   Gli stili della striscia stanno qui dentro (con i colori del sito se ci sono, altrimenti quelli di riserva): le pagine di landing e admin non usano style.css. */
(function () {
  'use strict';

  // Il service worker: serve alle notifiche e rende l'app installabile. Non mette in cache pagine né file (vedi public/sw.js).
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* l'app funziona anche senza */ });
    });
  }

  const CHIAVE = 'minuteria.installa.nascosto';
  const CHIAVE_STRISCIA = 'minuteria.installa.striscia';
  const TRENTA_GIORNI_MS = 30 * 24 * 60 * 60 * 1000;
  function leggi(deposito, chiave) { try { return window[deposito].getItem(chiave); } catch (e) { return null; } }
  function scrivi(deposito, chiave, valore) { try { window[deposito].setItem(chiave, valore); } catch (e) { /* si va avanti senza */ } }

  const giaInstallata = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  if (giaInstallata) return;

  const agente = window.navigator.userAgent || '';
  const iosSafari = (/iphone|ipad|ipod/i.test(agente) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)) && !/crios|fxios|edgios|opios/i.test(agente);
  const TESTO_STANDARD = 'Aprila dalla schermata Home, a tutto schermo e senza la barra del browser.';
  let proposta = null; // l'evento beforeinstallprompt
  let schede = [];     // le schede della pagina ([data-installa]) o, se non ce ne sono, la striscia

  // La striscia in cima alla pagina, per le pagine che non hanno una scheda propria. Nascosta finché non si può installare.
  function creaStriscia() {
    const stile = document.createElement('style');
    stile.textContent =
      '.installa-striscia{display:flex;align-items:center;gap:10px;margin:0;padding:8px 6px 8px 14px;box-sizing:border-box;width:100%;' +
      'background:var(--surface,#fff);color:var(--testo,#1c2430);border-bottom:1px solid var(--bordo,#e2ded3);' +
      'font:14px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;position:relative;z-index:30}' +
      '.installa-striscia[hidden]{display:none}' +
      '.installa-striscia strong{font-weight:700}' +
      '.installa-striscia .installa-testi{flex:1;min-width:0;display:block}' +
      '.installa-striscia .installa-testi span{display:block;color:var(--grigio,#5f6b7a);font-size:12.5px}' +
      '.installa-striscia .installa-btn{flex:none;min-height:36px;padding:0 16px;border:0;border-radius:18px;background:var(--blu,#245a8f);' +
      'color:var(--su-blu,#fff);font:inherit;font-weight:700;cursor:pointer}' +
      '.installa-striscia .installa-chiudi{flex:none;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:none;' +
      'color:var(--grigio,#5f6b7a);font:inherit;font-size:20px;line-height:1;cursor:pointer}' +
      '.installa-striscia .installa-btn:focus-visible,.installa-striscia .installa-chiudi:focus-visible{outline:2px solid var(--blu,#245a8f);outline-offset:2px}';
    document.head.appendChild(stile);

    const striscia = document.createElement('section');
    striscia.className = 'installa-striscia';
    striscia.setAttribute('data-installa', '');
    striscia.setAttribute('data-installa-striscia', '');
    striscia.setAttribute('aria-label', "Installa l'app");
    striscia.hidden = true;
    striscia.innerHTML =
      '<div class="installa-testi"><strong>Installa l’app</strong><span data-installa-testo></span></div>' +
      '<button type="button" class="installa-btn" data-installa-btn>Installa</button>' +
      '<button type="button" class="installa-chiudi" data-installa-chiudi aria-label="Non ora">×</button>';
    striscia.querySelector('[data-installa-testo]').textContent = TESTO_STANDARD;
    document.body.insertBefore(striscia, document.body.firstChild);
    return striscia;
  }

  // iPhone/iPad: un sito non può aprire il Condividi di Safari, quindi si indica dov'è. Su iPad sta in alto a destra; su iPhone in basso al centro, e da Safari 26
  // dentro il tasto ••• in basso a destra. Si chiude toccando ovunque (o con Esc). Gli stili stanno qui (con i colori del sito se ci sono): la landing e
  // l'area admin non usano style.css.
  let stileGuida = false;
  function frecciaCondividi() {
    if (!stileGuida) {
      stileGuida = true;
      const stile = document.createElement('style');
      stile.textContent =
        '.installa-guida{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;justify-content:flex-end;gap:8px;' +
        'padding:16px 16px calc(8px + env(safe-area-inset-bottom,0px));background:rgba(10,18,30,.72)}' +
        '.ig-foglio{width:100%;max-width:420px;margin:0 auto;padding:18px;border-radius:18px;box-sizing:border-box;background:var(--surface,#fff);' +
        'color:var(--testo,#1c2430);font:15px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}' +
        '.ig-foglio strong{display:block;font-size:18px}' +
        '.ig-foglio ol{margin:10px 0 14px;padding-left:22px;font-size:15px;line-height:1.5}' +
        '.ig-foglio button{width:100%;min-height:48px;border:0;border-radius:12px;background:var(--blu,#245a8f);color:var(--su-blu,#fff);' +
        'font:inherit;font-weight:700;cursor:pointer}' +
        '.ig-freccia{align-self:center;color:#fff;animation:ig-giu 1s ease-in-out infinite alternate}' +
        '.ig-destra .ig-freccia{align-self:flex-end}' +
        '.ig-alto{justify-content:flex-start;padding-top:calc(8px + env(safe-area-inset-top,0px))}' +
        '.ig-alto .ig-freccia{order:-1;align-self:flex-end;transform:rotate(180deg);animation:none}' +
        '@keyframes ig-giu{to{transform:translateY(10px)}}' +
        '@media (prefers-reduced-motion:reduce){.ig-freccia{animation:none}}';
      document.head.appendChild(stile);
    }
    const ipad = !/iphone|ipod/i.test(agente);
    const nuovo = !ipad && Number((/Version\/(\d+)/.exec(agente) || [])[1]) >= 26;
    const velo = document.createElement('div');
    velo.className = 'installa-guida ' + (ipad ? 'ig-alto' : nuovo ? 'ig-destra' : 'ig-centro');
    velo.setAttribute('role', 'dialog');
    velo.setAttribute('aria-modal', 'true');
    velo.setAttribute('aria-label', 'Come installare l’app');
    velo.innerHTML = '<div class="ig-foglio"><strong>Installa l’app</strong><ol><li>'
      + (nuovo ? 'Tocca <b>•••</b> in basso a destra, poi <b>Condividi</b>' : 'Tocca <b>Condividi</b> (il quadrato con la freccia)')
      + '</li><li>Scegli <b>Aggiungi alla schermata Home</b></li></ol><button type="button">Ho capito</button></div>'
      + '<span class="ig-freccia" aria-hidden="true"><svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v17M5 13l7 7 7-7"/></svg></span>';
    const esc = function (e) { if (e.key === 'Escape') chiudi(); };
    function chiudi() { velo.remove(); document.removeEventListener('keydown', esc); }
    velo.addEventListener('click', chiudi);
    document.addEventListener('keydown', esc);
    document.body.appendChild(velo);
    velo.querySelector('button').focus();
  }

  // Dice se una scheda va mostrata adesso: le «sempre» sì; la striscia se non è stata chiusa in questa sessione; le altre se non sono state nascoste per 30 giorni.
  function daMostrare(scheda) {
    if (scheda.hasAttribute('data-installa-sempre')) return true;
    if (scheda.hasAttribute('data-installa-striscia')) return !leggi('sessionStorage', CHIAVE_STRISCIA);
    return Date.now() > (Number(leggi('localStorage', CHIAVE)) || 0);
  }
  function mostra() { schede.forEach(function (scheda) { if (daMostrare(scheda)) scheda.hidden = false; }); }
  function nascondi() { schede.forEach(function (scheda) { scheda.hidden = true; }); }

  function avvia() {
    schede = Array.prototype.slice.call(document.querySelectorAll('[data-installa]'));
    if (!schede.length) schede = [creaStriscia()];

    if (iosSafari) {
      mostra();
    } else if (proposta) {
      mostra(); // l'evento era già arrivato prima che la pagina fosse pronta
    }

    schede.forEach(function (scheda) {
      const bottone = scheda.querySelector('[data-installa-btn]');
      const chiudi = scheda.querySelector('[data-installa-chiudi]');
      if (bottone) {
        bottone.addEventListener('click', function () {
          if (iosSafari) { frecciaCondividi(); return; }
          if (!proposta) return;
          const evento = proposta;
          proposta = null; // una proposta si può mostrare una volta sola
          evento.prompt();
          evento.userChoice.then(function (scelta) {
            if (scelta && scelta.outcome === 'accepted') nascondi();
          }).catch(function () { /* il browser ha annullato: l'invito resta fino al prossimo evento */ });
        });
      }
      if (chiudi) {
        chiudi.addEventListener('click', function () {
          if (scheda.hasAttribute('data-installa-striscia')) scrivi('sessionStorage', CHIAVE_STRISCIA, '1');
          else scrivi('localStorage', CHIAVE, String(Date.now() + TRENTA_GIORNI_MS));
          scheda.hidden = true;
        });
      }
    });
  }

  // L'evento si ascolta subito (può arrivare prima che la pagina sia pronta); le schede si cercano a pagina pronta.
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); // niente mini-barra del browser: l'invito è il nostro
    proposta = e;
    mostra();
  });
  window.addEventListener('appinstalled', function () {
    proposta = null;
    nascondi();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia);
  else avvia();
})();
