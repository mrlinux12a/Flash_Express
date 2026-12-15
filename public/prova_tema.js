// PROVA di font, colori e forme su tutto il sito (12/12/2026). Si carica solo col server di prova (PROVA_TEMA=1, vedi .claude/launch.json): senza, il sito è quello di sempre.
// Il pulsante «Aspetto» è tolto (richiesta del 12/12/2026): si applica sempre «Prova 1». Per rimetterlo: PULSANTE_ASPETTO = true (la scelta allora resta nel browser, localStorage).
(() => {
  const FONT = [['Attuale'], ['IBM Plex', 'IBM Plex Sans'], ['Inter', 'Inter'], ['Barlow', 'Barlow'], ['Manrope', 'Manrope'], ['Space Grotesk', 'Inter', 'Space Grotesk'], ['Alta leggibilità', 'Atkinson Hyperlegible']];
  // nome, struttura, struttura scura, sfondo, pulsanti
  const TEMI = [['Attuale'], ['Blu e giallo', '#0F2942', '#1E293B', '#F4F6F8', '#f5c33b'], ['Blu e arancione', '#0F2942', '#1E293B', '#F4F6F8', '#FF5A00'],
    ['Notte e giallo', '#111c2e', '#0b1220', '#eef0f3', '#ffcc00'], ['Verde cantiere', '#1f4d3a', '#163829', '#f6f3ec', '#f5c33b'],
    ['Antracite e lime', '#22262b', '#111417', '#f2f3f4', '#b7e33b'], ['Petrolio e corallo', '#0f5c66', '#0a434b', '#f3f6f6', '#ff6b4a']];
  // Forme: nome e valore (null = quello di oggi).
  const FORME = {
    angoli: ['Angoli dei riquadri', [['Attuale', null], ['Squadrati', 3], ['Morbidi', 10], ['Tondi', 20], ['Molto tondi', 28]]],
    pulsanti: ['Forma dei pulsanti', [['Attuale', null], ['Squadrati', 3], ['Arrotondati', 12], ['A pillola', 999]]],
    bordi: ['Bordi', [['Attuale', null], ['Sottili', 0.5], ['Marcati', 2], ['Senza', 0]]],
    ombre: ['Ombre', [['Attuale', null], ['Nessuna', 'none'], ['Leggere', '0 2px 8px rgba(0,0,0,.10)'], ['Marcate', '0 8px 22px rgba(0,0,0,.22)']]]
  };
  // Combinazioni salvate (richieste dell'utente): un tocco rimette tutte le scelte insieme.
  const PROVE = [['Prova 1', { font: 'IBM Plex', tema: 'mio', blu: '#000000', cta: '#ffdd00', angoli: 'Tondi', pulsanti: 14, bordi: 'Sottili', ombre: 'Leggere' }]];
  // Colori scritti a mano nei fogli di stile (non come variabili): si riportano a quelli scelti.
  const rgbDi = (h) => 'rgb(' + [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)).join(', ') + ')';
  const SCAMBI = [['var(--blu)', ['#245a8f', '#2563eb']], ['var(--blu-scuro)', ['#1a4468', '#1f3f60', '#1d3f91']], ['var(--blu-chiaro)', ['#e3edf7']],
    ['var(--bordo)', ['#e2ded3', '#ece9e2', '#ece9e1', '#d6d1c6']], ['var(--sfondo)', ['#faf9f6', '#f7f6f2', '#f1efea', '#f3f1ec']],
    ['color-mix(in srgb,var(--blu) 28%,#fff)', ['#a9c4df']]]
    .map(([nuovo, vecchi]) => [new RegExp(vecchi.map((h) => h + '\\b|' + rgbDi(h).replace(/[()]/g, '\\$&')).join('|'), 'gi'), nuovo]);
  const PULSANTE = /btn|button|pillola|chip|tasto/i;
  const CHIAVE = 'fd.prova.aspetto';
  let scelta = { font: 'Attuale', tema: 'Attuale', blu: '#0F2942', cta: '#f5c33b', angoli: 'Attuale', pulsanti: 'Attuale', bordi: 'Attuale', ombre: 'Attuale' };
  try { Object.assign(scelta, JSON.parse(localStorage.getItem(CHIAVE) || '{}')); } catch (e) { /* memoria non disponibile */ }
  const PULSANTE_ASPETTO = false;
  if (!PULSANTE_ASPETTO) Object.assign(scelta, PROVE[0][1]);

  const radice = document.documentElement;
  const VARIABILI = ['--blu', '--blu-scuro', '--blu-chiaro', '--sfondo', '--testo', '--grigio', '--bordo', '--verde', '--verde-chiaro', '--icona-nav', '--account', '--bk-testo', '--bk-sfondo'];
  const CTA = ['.po-btn', '.bv-pillola', '.btn-paga:not(:disabled)', '.st-btn-riordina', '.btn.sq-aggiungi', '.btn.sq-crea', '.btn-banco-accetta', '[data-riga-passo="1"]']
    .map((s) => 'html.prova-colori ' + s).join(',');
  const css = document.createElement('style');
  css.textContent = CTA + '{background:var(--prova-cta)!important;border-color:var(--prova-cta)!important;color:var(--prova-su)!important}'
    + 'html.prova-font body *:not(#prova *){font-family:var(--prova-f),system-ui,sans-serif!important}'
    + 'html.prova-font body :is(h1,h2,h3,.appbar *):not(#prova *){font-family:var(--prova-t),system-ui,sans-serif!important}'
    + [['acqua-calda', '#0284C7'], ['bagno', '#0284C7'], ['raccord', '#0284C7'], ['scarico', '#0284C7'], ['tubaz', '#0284C7'], ['riscald', '#E11D48'], ['cald', '#E11D48'],
      ['gas', '#D97706'], ['condiz', '#0D9488'], ['ventil', '#0D9488'], ['fissagg', '#475569'], ['ricamb', '#475569'], ['elettr', '#475569']]
      .map(([k, c]) => 'html.prova-colori a.cat[href*="' + k + '"]{box-shadow:inset 0 -2px 0 ' + c + '}').join('')
    + '#prova{position:fixed;left:8px;bottom:92px;z-index:10000;font:700 14px system-ui,sans-serif}#prova>button{min-height:44px;padding:0 14px;border-radius:999px;border:2px solid #fff;background:#1E293B;color:#fff;font:inherit;box-shadow:0 4px 14px #0005}'
    + '#prova .pannello{position:fixed;left:8px;right:8px;bottom:144px;max-width:520px;max-height:55vh;overflow-y:auto;background:#1E293B;color:#fff;border-radius:18px;padding:12px;box-shadow:0 10px 30px #0007}#prova .pannello[hidden]{display:none}'
    + '#prova .riga{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 12px;align-items:center}#prova .riga button{min-height:38px;padding:0 12px;border-radius:999px;border:1px solid #64748B;background:none;color:#fff;font:inherit;display:flex;align-items:center;gap:6px}'
    + '#prova .riga button[aria-pressed=true]{background:#fff;color:#111}#prova i{width:18px;height:18px;border-radius:50%;border:1px solid #fff}#prova input[type=color]{width:40px;height:34px;border:0;background:none;padding:0}#prova input[type=range]{width:110px}';
  document.head.appendChild(css);

  const chiaroScuro = (h) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1a1a1a' : '#ffffff';
  };
  let caricati = false;
  // Riscrive le regole dei fogli di stile secondo le scelte; l'originale resta da parte, così «Attuale» rimette tutto com'era.
  const originali = new Map();
  const valore = (gruppo) => {
    if (typeof scelta[gruppo] === 'number') return scelta[gruppo];
    const v = FORME[gruppo][1].find((o) => o[0] === scelta[gruppo]);
    return v ? v[1] : null;
  };
  function nuovoStile(testo, selettore) {
    const colori = radice.classList.contains('prova-colori');
    const tasto = PULSANTE.test(selettore);
    const raggio = valore(tasto ? 'pulsanti' : 'angoli');
    const bordo = valore('bordi');
    const ombra = valore('ombre');
    let riquadro = false;
    const parti = testo.split(';').map((riga) => {
      const due = riga.indexOf(':');
      if (due < 0) return riga;
      const nome = riga.slice(0, due).trim();
      let v = riga.slice(due + 1);
      if (nome.startsWith('--')) return riga;
      if (colori && !nome.startsWith('box-shadow')) {
        SCAMBI.forEach(([cerca, nuovo]) => { v = v.replace(cerca, nuovo); });
        v = v.replace(/rgba\(36, 90, 143, ([\d.]+)\)/g, (m, a) => 'color-mix(in srgb,var(--blu) ' + Math.round(a * 100) + '%,transparent)');
        if (tasto && /^background(-color)?$/.test(nome)) v = v.replace(/var\(--blu\)/g, 'var(--prova-cta)');
      }
      // Angoli: si cambiano solo quelli in pixel (o var(--raggio)); i cerchi (50%) restano cerchi.
      if (raggio !== null && /radius/.test(nome) && !v.includes('%')) v = v.replace(/var\(--raggio[^)]*\)|\b\d*\.?\d+px/g, (m) => (parseFloat(m) <= 2 ? m : raggio + 'px'));
      if (bordo !== null && /^border(-(top|right|bottom|left))?(-width)?$/.test(nome)) {
        v = v.replace(/(^|\s)(1|1\.5|2)px/g, '$1' + bordo + 'px');
      }
      if (ombra !== null && nome === 'box-shadow' && !v.includes('inset') && !/(^|\s)0(px)? 0(px)? 0(px)? \d/.test(v)) v = ' ' + ombra + (v.includes('!important') ? ' !important' : '');
      if (/radius/.test(nome) && !v.includes('%')) riquadro = true;
      return riga.slice(0, due + 1) + v;
    });
    let esito = parti.join(';');
    if (tasto && colori && /var\(--prova-cta\)/.test(esito)) esito += ' color: var(--prova-su);';
    // Con le ombre scelte, le prendono anche i riquadri che oggi hanno solo il bordo.
    if (ombra !== null && ombra !== 'none' && riquadro && !/input|select|textarea/.test(selettore) && /border(-width)?:\s*\d*\.?[1-9]\d*px/.test(esito) && !/box-shadow/.test(esito)) esito += ' box-shadow: ' + ombra + ';';
    return esito;
  }
  function ritocca() {
    const passa = (regole) => [...regole].forEach((r) => {
      if (r.cssRules && r.cssRules.length) passa(r.cssRules);
      if (!r.style || !r.selectorText || /:root|#prova|prova-/.test(r.selectorText)) return;
      if (!originali.has(r)) originali.set(r, r.style.cssText);
      const prima = originali.get(r);
      const dopo = nuovoStile(prima, r.selectorText);
      // Con «Attuale» non si riscrive niente: riscrivere le regole a ogni pagina la faceva ridisegnare.
      if (dopo !== prima || r.style.cssText !== prima) r.style.cssText = dopo;
    });
    [...document.styleSheets].forEach((foglio) => {
      if (foglio.ownerNode === css) return;
      try { passa(foglio.cssRules); } catch (e) { /* font di Google: foglio di un altro sito */ }
    });
  }

  function applica() {
    const tema = scelta.tema === 'mio' ? ['mio', scelta.blu, scelta.blu, '#F4F6F8', scelta.cta] : TEMI.find((t) => t[0] === scelta.tema) || TEMI[0];
    VARIABILI.forEach((v) => radice.style.removeProperty(v));
    radice.classList.toggle('prova-colori', !!tema[1]);
    if (tema[1]) {
      const [, blu, scuro, sfondo, cta] = tema;
      const valori = [blu, scuro, 'color-mix(in srgb,' + blu + ' 10%,#fff)', sfondo, '#1E293B', '#475569', '#E2E8F0', '#10B981', '#ECFDF5', blu, blu, '#1E293B', sfondo];
      VARIABILI.forEach((v, i) => radice.style.setProperty(v, valori[i]));
      radice.style.setProperty('--prova-cta', cta);
      radice.style.setProperty('--prova-su', chiaroScuro(cta));
    }
    const font = FONT.find((f) => f[0] === scelta.font) || FONT[0];
    radice.classList.toggle('prova-font', !!font[1]);
    if (font[1]) {
      if (!caricati) {
        caricati = true;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=Inter:wght@400;600;700;800&family=Barlow:wght@400;600;700;800&family=Manrope:wght@400;600;700;800&family=Space+Grotesk:wght@600;700&family=Atkinson+Hyperlegible:wght@400;700&display=swap';
        // Scritto mentre la pagina si legge il foglio è «bloccante»: i caratteri non cambiano sotto gli occhi.
        if (document.readyState === 'loading') document.write(link.outerHTML);
        else document.head.appendChild(link);
      }
      radice.style.setProperty('--prova-f', '"' + font[1] + '"');
      radice.style.setProperty('--prova-t', '"' + (font[2] || font[1]) + '"');
    }
    ritocca();
    try { localStorage.setItem(CHIAVE, JSON.stringify(scelta)); } catch (e) { /* memoria non disponibile */ }
  }

  function barra() {
    const box = document.createElement('div');
    box.id = 'prova';
    box.innerHTML = '<div class="pannello" hidden>Le tue prove<div class="riga" data-prove></div>Font<div class="riga" data-r="font"></div>Colori<div class="riga" data-r="tema"></div>'
      + '<div class="riga">Scegli tu: struttura <input type="color" data-c="blu"> pulsanti <input type="color" data-c="cta"></div>'
      + Object.entries(FORME).map(([k, [titolo]]) => titolo + '<div class="riga" data-r="' + k + '"></div>').join('')
      + '<div class="riga">Angoli a mano <input type="range" min="0" max="32" data-cursore="angoli"> pulsanti <input type="range" min="0" max="32" data-cursore="pulsanti"></div>'
      + '<div class="riga"><button type="button" data-azzera>Torna tutto ad Attuale</button></div></div><button type="button">Aspetto</button>';
    const pannello = box.querySelector('.pannello');
    const segna = () => box.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', scelta[b.parentNode.dataset.r] === b.dataset.v));
    const metti = (dove, nome, pallino) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.v = nome;
      b.innerHTML = (pallino || '') + nome;
      b.onclick = () => { scelta[dove] = nome; applica(); segna(); };
      box.querySelector('[data-r="' + dove + '"]').appendChild(b);
    };
    PROVE.forEach(([nome, valori]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = nome;
      b.onclick = () => {
        Object.assign(scelta, valori);
        applica();
        box.querySelectorAll('[data-c]').forEach((i) => { i.value = scelta[i.dataset.c]; });
        box.querySelectorAll('[data-cursore]').forEach((i) => { if (typeof scelta[i.dataset.cursore] === 'number') i.value = scelta[i.dataset.cursore]; });
        segna();
      };
      box.querySelector('[data-prove]').appendChild(b);
    });
    FONT.forEach((f) => metti('font', f[0]));
    TEMI.forEach((t) => metti('tema', t[0], t[1] ? '<i style="background:linear-gradient(135deg,' + t[1] + ' 50%,' + t[4] + ' 50%)"></i>' : ''));
    box.querySelectorAll('[data-c]').forEach((i) => {
      i.value = scelta[i.dataset.c];
      i.oninput = () => { scelta[i.dataset.c] = i.value; scelta.tema = 'mio'; applica(); segna(); };
    });
    Object.entries(FORME).forEach(([k, [, scelte]]) => scelte.forEach((o) => metti(k, o[0])));
    box.querySelectorAll('[data-cursore]').forEach((i) => {
      const k = i.dataset.cursore;
      i.value = typeof scelta[k] === 'number' ? scelta[k] : 14;
      i.oninput = () => { scelta[k] = Number(i.value); applica(); segna(); };
    });
    box.querySelector('[data-azzera]').onclick = () => {
      Object.assign(scelta, { font: 'Attuale', tema: 'Attuale' }, Object.fromEntries(Object.keys(FORME).map((k) => [k, 'Attuale'])));
      applica();
      segna();
    };
    box.lastElementChild.onclick = () => { pannello.hidden = !pannello.hidden; };
    segna();
    document.body.appendChild(box);
  }

  applica();
  if (PULSANTE_ASPETTO) {
    if (document.body) barra();
    else document.addEventListener('DOMContentLoaded', barra);
  }
  // I fogli di stile possono arrivare dopo questo script: si ripassa a pagina pronta.
  document.addEventListener('DOMContentLoaded', ritocca);
  window.addEventListener('load', ritocca);
})();
