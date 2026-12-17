// Lo script dell'area admin dei titolari (docs/piano-admin.md, fase 3; disegno «Sobrio 3D» in docs/design-admin/). Fa tre cose:
// 1) su tutte le pagine: tema chiaro/scuro, occhio e misura della password, avvisi brevi;
// 2) sulle pagine interne: menu (indicatore che scorre, tasti 1-5, Ctrl K «Cerca e vai»), periodo e «Escludi ordini di prova» nell'indirizzo;
// 3) sulle pagine di dati (#view): legge i JSON di /admin/api/…, li disegna e li rilegge ogni 30 s.
// Tutto il testo che arriva dal server entra nella pagina passato da `e()` (caratteri speciali resi innocui), mai così com'è. Solo letture: niente scritture.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RADICE = document.documentElement;
  const AGGIORNA_OGNI_MS = 30000;

  // ---------- pezzi comuni ----------

  // Rende innocuo un testo prima di metterlo nell'HTML.
  const e = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Un numero all'italiana con `d` decimali.
  const fmt = (v, d = 0) => Number(v || 0).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
  // Euro con due decimali.
  const eur = (v) => fmt(v, 2) + ' €';
  // Una percentuale di `a` su `b`, 0 se b è zero.
  const pc = (a, b) => (b ? (a / b) * 100 : 0);
  // Minuti in parole brevi: «5,8 min», «2 h 15 min», «3 g 4 h»; «—» se non c'è il dato.
  function minuti(m) {
    if (m == null || isNaN(m)) return '—';
    if (m < 60) return fmt(m, 1) + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' h ' + Math.round(m - h * 60) + ' min';
    return Math.floor(h / 24) + ' g ' + (h % 24) + ' h';
  }
  const FUSO = 'Europe/Rome';
  // Data e ora in ora italiana: «11/12 11:19» (corta) o «11/12/2026 11:19».
  function quando(iso, lunga) {
    if (!iso) return '—';
    const d = new Date(iso);
    const data = d.toLocaleDateString('it-IT', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: lunga ? 'numeric' : undefined });
    return data + ' ' + d.toLocaleTimeString('it-IT', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
  }
  // Solo il giorno: «11/12/2026».
  const giorno = (iso) => (iso ? new Date(iso).toLocaleDateString('it-IT', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
  // Un giorno AAAA-MM-GG scritto corto: «11 dic».
  const giornoCorto = (g) => new Date(g + 'T12:00:00Z').toLocaleDateString('it-IT', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  // Quanti giorni fa (0 = oggi).
  const giorniFa = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : null);

  const I = {
    ok: '<path d="M20 6 9 17l-5-5"/>', box: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
    pct: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>', clk: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    eur: '<path d="M17 6a7 7 0 1 0 0 12"/><path d="M4 10h9M4 14h9"/>', tag: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', shop: '<path d="M3 9h18l-1.5-5h-15L3 9z"/><path d="M5 9v11h14V9"/>',
    truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>', alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17v.5"/>',
    srch: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', ref: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>', back: '<path d="M15 18l-6-6 6-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>', out: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  };
  // Un'icona (disegno fisso, nessun testo del server).
  const ic = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

  // Un avviso breve in basso.
  let tToast;
  function toast(m) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(tToast);
    tToast = setTimeout(() => t.classList.remove('on'), 2600);
  }

  // ---------- tema chiaro (predefinito) e scuro ----------

  // Allinea interruttori ed etichette al tema attuale e lo ricorda.
  function aggiornaTema() {
    const s = RADICE.classList.contains('scuro');
    $$('[data-tema-interruttore]').forEach((i) => (i.checked = s));
    $$('[data-tema-etichetta]').forEach((t) => (t.textContent = s ? 'Tema chiaro' : 'Tema scuro'));
    try { localStorage.setItem('admin-tema', s ? 'scuro' : 'chiaro'); } catch (err) { /* navigazione privata */ }
  }
  // Cambia tema con un cerchio che si allarga dal punto toccato (dove il browser lo sa fare e il movimento non è ridotto).
  function cambiaTema(scuro, el) {
    const vai = () => { RADICE.classList.toggle('scuro', scuro); aggiornaTema(); };
    if (RM || !document.startViewTransition || !el) return vai();
    const r0 = el.getBoundingClientRect();
    const x = r0.left + r0.width / 2, y = r0.top + r0.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(vai).ready.then(() => RADICE.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 600, easing: 'cubic-bezier(.2,.9,.3,1)', pseudoElement: '::view-transition-new(root)' },
    )).catch(() => {});
  }
  $$('[data-tema-interruttore]').forEach((i) => i.addEventListener('change', () => { cambiaTema(i.checked, i); toast(i.checked ? 'Tema scuro' : 'Tema chiaro'); }));
  $$('[data-tema-pulsante]').forEach((b) => b.addEventListener('click', () => cambiaTema(!RADICE.classList.contains('scuro'), b)));
  aggiornaTema();

  // ---------- password: occhio e misura ----------

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-occhio]');
    if (!b) return;
    const i = b.previousElementSibling;
    i.type = i.type === 'password' ? 'text' : 'password';
    b.setAttribute('aria-label', i.type === 'password' ? 'Mostra la password' : 'Nascondi la password');
    b.style.color = i.type === 'text' ? 'var(--ac)' : '';
  });
  // Colora le quattro tacche sotto «Nuova password» (solo un aiuto: la regola vera la controlla il server).
  document.addEventListener('input', (ev) => {
    if (!ev.target.matches('[data-forza]')) return;
    const p = ev.target.value;
    let s = 0;
    if (p.length >= 8) s++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
    if (/\d/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p) || p.length >= 14) s++;
    const c = ['var(--bad)', 'var(--warn)', 'var(--am)', 'var(--ok)'][Math.max(0, s - 1)];
    const m = ev.target.closest('form').querySelector('[data-misura]');
    if (m) $$('i', m).forEach((i, k) => (i.style.background = p && k < s ? c : ''));
  });

  // ---------- animazioni ----------

  // Applica un cambio senza transizione la prima volta (così l'elemento parte già al posto giusto).
  function subito(el, fn) {
    if (el.dataset.pronto) return fn();
    el.style.transition = 'none';
    fn();
    void el.offsetWidth;
    el.style.transition = '';
    if (el.offsetWidth) el.dataset.pronto = 1;
  }
  // Porta il «pollice» di una scelta a segmenti sotto il pulsante scelto.
  function pollice(s) {
    const b = s.querySelector('[aria-pressed=true]'), t = s.querySelector('.th');
    if (!b || !t || !b.offsetWidth) return;
    subito(t, () => { t.style.width = b.offsetWidth + 'px'; t.style.transform = `translateX(${b.offsetLeft}px)`; });
  }
  // Fa contare i numeri e crescere barre e anelli. `quieto`: senza animazione (aggiornamento ogni 30 s).
  function anima(r, quieto) {
    $$('.n', r).forEach((el) => {
      const v = +el.dataset.v, d = +el.dataset.d;
      if (RM || quieto || !v) { el.textContent = fmt(v, d); return; }
      const t0 = performance.now(), D = 900;
      el.textContent = fmt(0, d);
      const passo = (t) => { const p = Math.min(1, (t - t0) / D); el.textContent = fmt(v * (1 - (1 - p) ** 3), d); if (p < 1) requestAnimationFrame(passo); };
      requestAnimationFrame(passo);
    });
    const metti = () => {
      $$('[data-w]', r).forEach((x) => (x.style.width = x.dataset.w));
      $$('[data-h]', r).forEach((x) => (x.style.height = x.dataset.h));
      $$('[data-da]', r).forEach((x) => x.setAttribute('stroke-dasharray', x.dataset.da));
    };
    if (quieto) { $$('[data-w],[data-h]', r).forEach((x) => (x.style.transition = 'none')); metti(); requestAnimationFrame(() => $$('[data-w],[data-h]', r).forEach((x) => (x.style.transition = ''))); }
    else requestAnimationFrame(() => requestAnimationFrame(metti));
    $$('.seg', r).forEach(pollice);
  }
  // Sposta gli elementi di `box` al loro nuovo posto con un movimento (FLIP).
  function flip(box, fn) {
    const L = [...box.children], prima = new Map(L.map((x) => [x, x.getBoundingClientRect()]));
    fn();
    if (RM) return;
    L.forEach((x) => {
      const a = prima.get(x), b = x.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (!a.width || !b.width) return; // nascosta prima o dopo (oltre le prime righe della lista): niente movimento
      if (dx || dy) x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.2,.9,.3,1)' });
    });
  }

  // Il rilievo delle schede dei numeri sotto il mouse e i suggerimenti al passaggio.
  const tip = $('#tip');
  let kc = null;
  document.addEventListener('pointerover', (ev) => {
    const t = ev.target.closest('[data-tip]');
    if (t && tip) { tip.textContent = t.dataset.tip; tip.style.opacity = 1; }
    const l = ev.target.closest('.lg [data-i]'), s = l && l.closest('section') && l.closest('section').querySelector('.stk');
    $$('.stk.dim').forEach((x) => x !== s && x.classList.remove('dim'));
    if (s) { s.classList.add('dim'); $$('i', s).forEach((i) => i.classList.toggle('hl', i.dataset.i === l.dataset.i)); }
  });
  document.addEventListener('pointerout', (ev) => { if (tip && ev.target.closest('[data-tip]')) tip.style.opacity = 0; });
  document.addEventListener('pointermove', (ev) => {
    if (tip) { tip.style.left = ev.clientX + 'px'; tip.style.top = ev.clientY + 'px'; }
    if (RM || ev.pointerType !== 'mouse') return;
    const k = ev.target.closest('.kpi');
    if (kc && kc !== k) { kc.style.transform = ''; kc = null; }
    if (!k) return;
    kc = k;
    const r = k.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
    k.style.transform = `perspective(700px) rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg) translateY(-4px)`;
    k.style.setProperty('--mx', (x + 0.5) * 100 + '%');
    k.style.setProperty('--my', (y + 0.5) * 100 + '%');
  });

  // Le pagine di accesso finiscono qui: il resto vale solo dentro l'area.
  const nav = $('#nav');
  if (!nav) return;

  // ---------- menu ----------

  // Porta l'indicatore sotto la voce attiva, partendo da dove stava nella pagina di prima (così sembra scorrere da una pagina all'altra).
  function indicatore() {
    const b = $('.nv.on', nav), i = $('#ind');
    if (!i) return;
    if (!b || !b.offsetHeight) { i.style.opacity = 0; return; }
    i.style.opacity = 1;
    subito(i, () => (i.style.transform = `translateY(${b.offsetTop}px)`));
  }
  (function indicatoreIniziale() {
    const i = $('#ind'), b = $('.nv.on', nav);
    let prima = null;
    try { prima = sessionStorage.getItem('admin-ind'); } catch (err) { /* niente */ }
    if (i && b && prima !== null && !RM && b.offsetHeight) {
      i.style.transition = 'none';
      i.style.opacity = 1;
      i.style.transform = `translateY(${prima}px)`;
      void i.offsetWidth;
      i.style.transition = '';
      i.dataset.pronto = 1;
      requestAnimationFrame(() => (i.style.transform = `translateY(${b.offsetTop}px)`));
    } else indicatore();
    // Sul telefono il menu è una barra che scorre: la voce attiva si mette in vista.
    if (b && innerWidth <= 900) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    addEventListener('pagehide', () => { try { sessionStorage.setItem('admin-ind', b ? b.offsetTop : 0); } catch (err) { /* niente */ } });
  })();

  // ---------- periodo nell'indirizzo ----------

  const CHIAVI_PERIODO = ['periodo', 'da', 'a', 'escludi_prova'];
  // Il pezzo «?periodo=…» dell'indirizzo attuale (solo le voci del periodo), da portare da una pagina all'altra.
  function queryPeriodo() {
    const q = new URLSearchParams(location.search), out = new URLSearchParams();
    CHIAVI_PERIODO.forEach((k) => q.get(k) && out.set(k, q.get(k)));
    const s = out.toString();
    return s ? '?' + s : '';
  }
  // Le voci del menu e i link interni tengono il periodo scelto.
  function aggiornaLink() {
    const q = queryPeriodo();
    $$('a.nv[data-p]', nav).forEach((a) => { if (a.dataset.p !== 'profilo') a.href = a.getAttribute('href').split('?')[0] + q; });
  }
  aggiornaLink();
  // Vai a un'altra pagina dell'area, col periodo.
  const vai = (percorso) => { location.href = percorso + (percorso.startsWith('/admin/profilo') ? '' : queryPeriodo()); };

  const filt = $('#filt'), per = $('#per'), prova = $('#prova'), intervallo = $('#intervallo');
  // Scrive il periodo («29 ago – 11 dic 2026») accanto alla scelta.
  function scriviPeriodo(da, a) {
    if (!per || !da) return;
    const anno = (g) => g.slice(0, 4);
    per.textContent = da === a ? giornoCorto(da) + ' ' + anno(a) : giornoCorto(da) + (anno(da) !== anno(a) ? ' ' + anno(da) : '') + ' – ' + giornoCorto(a) + ' ' + anno(a);
  }
  if (per) scriviPeriodo(per.dataset.da, per.dataset.a);
  // Cambia il periodo: nuovo indirizzo (si può tornare indietro) e numeri riletti.
  function cambiaPeriodo(valori) {
    const q = new URLSearchParams(location.search);
    Object.entries(valori).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k)));
    if (q.get('periodo') !== 'intervallo') { q.delete('da'); q.delete('a'); }
    history.pushState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    aggiornaLink();
    if (view) carica(false);
  }
  // Segna nella scelta a segmenti il periodo dell'indirizzo (dopo «indietro» del browser).
  function segnaPeriodo() {
    if (!filt) return;
    const q = new URLSearchParams(location.search), p = q.get('periodo') || '30g';
    $$('[data-seg=periodo] button', filt).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === p));
    pollice($('[data-seg=periodo]', filt));
    if (prova) prova.checked = q.get('escludi_prova') === '1';
  }
  if (prova) prova.addEventListener('change', () => { cambiaPeriodo({ escludi_prova: prova.checked ? '1' : '' }); toast(prova.checked ? 'Ordini di prova esclusi' : 'Ordini di prova inclusi'); });
  if (intervallo) {
    intervallo.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const da = intervallo.da.value, a = intervallo.a.value;
      if (!da || !a) return;
      intervallo.hidden = true;
      $$('[data-seg=periodo] button', filt).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === 'intervallo'));
      pollice($('[data-seg=periodo]', filt));
      cambiaPeriodo({ periodo: 'intervallo', da: da <= a ? da : a, a: da <= a ? a : da });
    });
    $('[data-chiudi-intervallo]', intervallo).addEventListener('click', () => { intervallo.hidden = true; segnaPeriodo(); });
  }
  addEventListener('popstate', () => { segnaPeriodo(); aggiornaLink(); if (view) carica(false); });

  // ---------- stato delle scelte dentro le pagine ----------

  const st = { art: 'quantita', grp: 'filiale', cor: 'consegnate', dacc: 'ditta', ricerca: '', cercaDitta: '', ordina: {}, aperte: new Set() };

  // Una scelta a segmenti. `ops`: [[valore, testo]] (testi fissi o già resi innocui).
  const seg = (nome, val, ops, lab) => `<div class="seg" data-seg="${nome}" role="group" aria-label="${lab}"><span class="th"></span>${ops.map(([v, t]) => `<button type="button" aria-pressed="${String(v) === String(val)}" data-v="${e(v)}">${t}</button>`).join('')}</div>`;
  document.addEventListener('click', (ev) => {
    const sb = ev.target.closest('.seg button');
    if (!sb) return;
    const s = sb.parentElement;
    if (s.dataset.seg === 'periodo') {
      if (sb.dataset.v === 'intervallo') {
        $$('button', s).forEach((b) => b.setAttribute('aria-pressed', b === sb));
        pollice(s);
        intervallo.hidden = false;
        intervallo.da.focus();
        return;
      }
      if (intervallo) intervallo.hidden = true;
    }
    if (sb.getAttribute('aria-pressed') === 'true') return;
    $$('button', s).forEach((b) => b.setAttribute('aria-pressed', b === sb));
    pollice(s);
    cambiaSeg(s.dataset.seg, sb.dataset.v);
  });
  // Cosa fa ogni scelta a segmenti.
  function cambiaSeg(nome, v) {
    if (nome === 'periodo') return cambiaPeriodo({ periodo: v });
    if (nome === 'art') { st.art = v; return riordinaArticoli(); }
    if (nome === 'grp') { st.grp = v; delete st.ordina.tbanco; return ridisegna(true); }
    if (nome === 'cor') { st.cor = v; return riordinaSquadra(); }
    if (nome === 'dacc') { st.dacc = v; return ridisegna(true); }
  }

  // ---------- liste: prime righe e «Mostra tutte» ----------

  // Ogni lista (una tabella con id, o un riquadro con `data-lista`) mostra le prime righe; se ce ne sono di più, sotto c'è «Mostra tutte» (e poi «Mostra meno»).
  const RIGHE_VISIBILI = 4;
  const righeDi = (box) => (box.tagName === 'TABLE' ? [...box.tBodies[0].rows] : [...box.children]);
  const chiaveLista = (box) => box.id || box.dataset.lista;
  // Mentre si cerca dentro una lista, si vede tutto quello che corrisponde.
  const cercando = (box) => (box.id === 'tditte' && st.cercaDitta.trim() !== '') || (box.id === 'tricerche' && st.ricerca.trim() !== '');
  // Mette a posto una lista: nasconde le righe oltre le prime e (ri)disegna il pulsante sotto. Si può richiamare quando vuole: riparte sempre da come sono le righe adesso.
  function limite(box) {
    if (!box || (box.tagName === 'TABLE' && !box.tBodies[0])) return;
    const chiave = chiaveLista(box), dopo = (box.tagName === 'TABLE' && box.closest('.scroll')) || box;
    const vecchio = dopo.nextElementSibling;
    if (vecchio && vecchio.classList.contains('piu') && vecchio.dataset.per === chiave) vecchio.remove();
    const righe = righeDi(box).filter((r) => !r.hidden);
    const tutte = st.aperte.has(chiave) || cercando(box);
    righeDi(box).forEach((r) => r.classList.toggle('oltre', !tutte && !r.hidden && righe.indexOf(r) >= RIGHE_VISIBILI));
    if (righe.length <= RIGHE_VISIBILI || cercando(box)) return;
    dopo.insertAdjacentHTML('afterend', `<p class="piu" data-per="${e(chiave)}"><button class="btn sec picc" type="button" data-espandi="${e(chiave)}" aria-expanded="${st.aperte.has(chiave)}">${st.aperte.has(chiave) ? 'Mostra meno' : 'Mostra tutte (' + fmt(righe.length) + ')'}</button></p>`);
  }
  // Mette a posto tutte le liste di una zona della pagina.
  const limiti = (radice) => $$('table[id], [data-lista]', radice).forEach(limite);
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-espandi]');
    if (!b) return;
    const k = b.dataset.espandi;
    if (st.aperte.has(k)) st.aperte.delete(k); else st.aperte.add(k);
    limite(document.getElementById(k) || $(`[data-lista="${k}"]`));
    const nuovo = $(`[data-espandi="${k}"]`);
    if (nuovo) nuovo.focus({ preventScroll: true });
  });

  // ---------- tabelle ordinabili ----------

  // Intestazione di colonna ordinabile.
  const th = (t, destra) => `<th data-k${destra ? ' class="r"' : ''} tabindex="0">${t}<span class="ar" aria-hidden="true">▲</span></th>`;
  // Ordina una tabella per la colonna toccata (prima dal più grande, poi al contrario) e lo ricorda fino al cambio di pagina.
  function ordina(t, dir) {
    const tab = t.closest('table'), i = t.cellIndex;
    dir = dir || (t.getAttribute('aria-sort') === 'descending' ? 'ascending' : 'descending');
    $$('th', tab).forEach((h) => h.removeAttribute('aria-sort'));
    t.setAttribute('aria-sort', dir);
    if (tab.id) st.ordina[tab.id] = [i, dir];
    const b = tab.tBodies[0], R = [...b.rows];
    const v = (r) => { const c = r.cells[i]; if (!c) return ''; const x = c.dataset.v != null ? c.dataset.v : c.textContent; return x !== '' && !isNaN(+x) ? +x : x; };
    R.sort((a, c) => {
      const x = v(a), y = v(c);
      const o = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'it');
      return dir === 'ascending' ? o : -o;
    });
    flip(b, () => { R.forEach((r) => b.appendChild(r)); limite(tab); });
  }
  // Rimette l'ordine scelto dopo un nuovo disegno.
  function rimettiOrdine(r) {
    $$('table[id]', r).forEach((tab) => {
      const o = st.ordina[tab.id];
      if (o && tab.tHead.rows[0].cells[o[0]]) ordina(tab.tHead.rows[0].cells[o[0]], o[1]);
    });
  }
  document.addEventListener('click', (ev) => { const t = ev.target.closest('th[data-k]'); if (t) ordina(t); });

  // ---------- pezzi di disegno ----------

  // Un numero che conta fino al valore.
  const N = (v, d = 0) => `<span class="n" data-v="${+v || 0}" data-d="${d}">${fmt(v, d)}</span>`;
  // Una scheda dei numeri in alto.
  const kpi = (icona, titolo, valore, sotto, tono = '') => `<div class="card kpi ${tono}"><div class="kh"><span class="ki">${ic(icona)}</span>${titolo}</div><div class="kv">${valore}</div><div class="ks">${sotto}</div></div>`;
  // Il riquadro «non c'è niente».
  const vuoto = (t, s, tono = '') => `<div class="vuoto ${tono}"><span class="ki">${ic(tono === 'bad' ? 'alert' : 'ok', 22)}</span><b style="color:var(--ink)">${t}</b><span>${s}</span></div>`;
  // Minuti come numero che conta, con l'unità.
  const minutiN = (m) => (m == null ? '—' : m < 60 ? N(m, 1) + '<small> min</small>' : `<span>${e(minuti(m))}</span>`);
  // Un grafico a barre verticali. `valori`: numeri; `etichette`: per il suggerimento; `assi`: le scritte sotto.
  function barre(valori, etichette, assi, { alto = 170, fitto = false, classe = () => '' } = {}) {
    const max = Math.max(1, ...valori);
    return `<div class="hb${fitto ? ' fitto' : ''}" style="height:${alto}px">${valori.map((v, i) => `<i style="--j:${i}" class="${v ? '' : 'z'} ${classe(i)}" data-h="${(v / max) * 100}%" data-tip="${e(etichette[i])}"></i>`).join('')}</div><div class="ax">${assi.map((a) => `<span>${e(a)}</span>`).join('')}</div>`;
  }
  // Le scritte sotto un grafico per giorno: primo, qualcuno in mezzo, ultimo.
  function assiGiorni(giorni) {
    if (!giorni.length) return [];
    const n = giorni.length, passi = Math.min(4, n - 1) || 1;
    const out = [];
    for (let k = 0; k <= passi; k++) out.push(giornoCorto(giorni[Math.round((k * (n - 1)) / passi)]));
    return [...new Set(out)];
  }
  // Una barra divisa in pezzi colorati con la legenda sotto. `voci`: [{ etichetta, numero, colore }].
  function pezzi(voci) {
    const T = voci.reduce((a, x) => a + x.numero, 0);
    if (!T) return null;
    return `<div class="stk">${voci.map((x, i) => (x.numero ? `<i data-i="${i}" data-w="${pc(x.numero, T)}%" style="background:${x.colore}" data-tip="${e(x.etichetta)}: ${fmt(x.numero)}"></i>` : '')).join('')}</div>
      <div class="lg">${voci.map((x, i) => `<div data-i="${i}"><span class="sq" style="background:${x.colore}"></span><span>${e(x.etichetta)}</span><b>${fmt(x.numero)}</b><em>${fmt(pc(x.numero, T), 1)}%</em></div>`).join('')}</div>`;
  }
  const AGGIORNATO = `<span class="live"><span class="dot"></span><span>aggiornato <b class="ls">0</b> s fa</span><span class="rf">${ic('ref', 15)}</span></span>`;

  // Colori e pillole degli esiti di un invio.
  const ESITO = {
    consegnato: ['var(--ok)', 'ok'], in_corso: ['var(--ac2)', 'ac'], mai_chiuso: ['var(--line2)', 'gr'], nessun_banco: ['var(--warn)', 'warn'],
    scaduto: ['var(--am)', 'warn'], annullato: ['var(--gr)', 'gr'], rimborsato: ['var(--bad)', 'bad'],
  };

  // ---------- Ordini ----------

  function paginaOrdini(d, adesso) {
    const inv = d.invii, es = Object.fromEntries(inv.per_esito.map((x) => [x.chiave, x]));
    const cons = es.consegnato ? es.consegnato.numero : 0;
    const nonPagati = inv.pagamenti_non_completati.reduce((a, x) => a + x.numero, 0);
    const soldi = d.soldi, t = d.tempi;
    const maxFase = Math.max(1, ...t.fasi.map((f) => f.mediana || 0));
    const elenco = d.ordini.elenco;
    const etichettaEsito = Object.fromEntries(inv.per_esito.map((x) => [x.chiave, x.etichetta]));
    const mmax = Math.max(1, ...d.mappa.map((c) => c.invii));
    const GG = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
    const fasiAdesso = adesso ? adesso.conteggi : [];
    const inCorso = adesso ? adesso.elenco : [];
    return `<div class="k">
      ${kpi('box', 'Richieste', N(inv.richieste), `${fmt(nonPagati)} pagamenti non completati`)}
      ${kpi('ok', 'Consegnati', N(cons), `${fmt(pc(cons, inv.richieste), 1)}% delle richieste`, 'ok')}
      ${kpi('pct', 'Diventano ordini', N(d.conversione.percentuale) + '<small> %</small>', `${fmt(d.conversione.ordini)} su ${fmt(d.conversione.richieste)}`)}
      ${kpi('clk', 'Tempo di consegna', minutiN(t.consegna.mediana), `mediana dall’invio · media ${e(minuti(t.consegna.media))}`)}
      <div class="card kpi wide"><div class="kh"><span class="ki">${ic('eur')}</span>Incassi</div><div class="duo">
        <div><div class="kv">${N(soldi.materiale, 2)}<small> €</small></div><div class="ks">materiale · scontrino medio ${eur(soldi.scontrino_medio)}</div></div>
        <div><div class="kv">${N(soldi.servizio, 2)}<small> €</small></div><div class="ks">servizio · consegne ${eur(soldi.consegna_incassata)}</div></div></div></div>
    </div>
    <div class="row">
      <section class="card w2"><div class="hd"><h2>Come sono finite le richieste</h2><span class="sub">passa sulle voci</span></div>
        ${pezzi(inv.per_esito.map((x) => ({ etichetta: x.etichetta, numero: x.numero, colore: (ESITO[x.chiave] || ['var(--gr)'])[0] }))) || vuoto('Nessuna richiesta', 'in questo periodo')}
      </section>
      <section class="card"><div class="hd"><h2>Dove passa il tempo</h2><span class="sub">mediana</span></div>
        <div class="flow">${t.fasi.map((f) => `<div class="st"><p>${e(f.etichetta)}</p><div class="v">${f.mediana == null ? '—' : e(minuti(f.mediana))}</div><div class="pr" style="margin:10px 0 6px"><i data-w="${pc(f.mediana || 0, maxFase)}%"></i></div><p>${fmt(f.quanti)} ${f.quanti === 1 ? 'ordine' : 'ordini'}</p></div>`).join('')}</div>
        ${t.fasi.some((f) => f.quanti > 0 && f.quanti < 5) ? '<p class="sub" style="margin-top:12px">Le fasi con pochi ordini misurati vanno lette con cautela.</p>' : ''}
      </section>
    </div>
    <div class="row">
      <section class="card"><div class="hd"><h2>Adesso</h2>${AGGIORNATO}</div>
        <div class="k" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px">${fasiAdesso.map((c) => `<div class="st"><p>${e(c.etichetta)}</p><div class="v">${fmt(c.numero)}</div></div>`).join('')}</div>
        ${inCorso.length ? `<div data-lista="incorso" style="margin-top:10px">${inCorso.map((x) => `<div class="now"><span class="dot"></span><span><b>${e(x.cliente || 'Cliente')}</b><div class="sub">${e(x.etichetta)}${x.banco ? ' · ' + e(x.banco) : ''}${x.corriere ? ' · ' + e(x.corriere) : ''}</div></span><span class="pl ${x.da_minuti > 15 ? 'warn' : 'ac'}">${e(minuti(x.da_minuti))}</span></div>`).join('')}</div>`
          : '<p class="sub" style="margin-top:12px">Tutto tranquillo: nessun ordine in corso.</p>'}
      </section>
      <section class="card w2"><div class="hd"><h2>Richieste per ora del giorno</h2><span class="sub">passa sulle barre</span></div>
        ${barre(d.per_ora.map((x) => x.invii), d.per_ora.map((x) => `ore ${x.ora}: ${x.invii} richieste · ${x.consegnati} consegnati`), ['0', '6', '12', '18', '23'])}
      </section>
    </div>
    <div class="row">
      ${d.per_giorno.length > 1 ? `<section class="card w2"><div class="hd"><h2>Richieste per giorno</h2><span class="sub">${fmt(d.per_giorno.length)} giorni</span></div>
        ${barre(d.per_giorno.map((x) => x.invii), d.per_giorno.map((x) => `${giornoCorto(x.giorno)}: ${x.invii} richieste · ${x.consegnati} consegnati${x.minuti_mediana != null ? ' · ' + minuti(x.minuti_mediana) : ''}`), assiGiorni(d.per_giorno.map((x) => x.giorno)), { alto: 140, fitto: d.per_giorno.length > 40 })}
      </section>` : ''}
      <section class="card"><div class="hd"><h2>Giorno e ora</h2><span class="sub">più scuro, più richieste</span></div>
        ${d.per_giorno.length < 7 ? vuoto('Serve un periodo più lungo', 'scegli 7 giorni o più') : `<div class="hm">${GG.map((g, r) => `<span>${g}</span>` + d.mappa.filter((c) => c.giorno_settimana === r + 1).map((c) => `<i style="animation-delay:${(r * 24 + c.ora) * 4}ms;${c.invii ? `background:color-mix(in srgb,var(--ac2) ${Math.round(22 + (78 * c.invii) / mmax)}%,var(--well))` : ''}" data-tip="${g} ore ${c.ora}: ${c.invii} richieste"></i>`).join('')).join('')}<span></span><span class="hx"><span>0</span><span>6</span><span>12</span><span>18</span><span>23</span></span></div>`}
      </section>
    </div>
    <section class="card p0"><div class="hd"><h2>Ordini del periodo</h2><span class="sub">${fmt(d.ordini.totale)} ordini${d.ordini.troncato ? ' · elencati i più recenti' : ''} · clicca una riga</span></div>
      ${elenco.length ? `<div class="scroll" style="margin-top:12px"><table id="tordini"><thead><tr>${th('Ordine')}${th('Inviato')}${th('Cliente')}${th('Banco')}${th('Esito')}${th('Tempo', 1)}${th('Materiale', 1)}</tr></thead>
        <tbody>${elenco.map((o) => {
          const p = ESITO[o.esito] || ['', 'gr'];
          return `<tr class="cl" data-ordine="${o.ordine_id || ''}" data-richiesta="${o.richiesta_id}" tabindex="0"><td class="mono" style="color:var(--ac);font-weight:700" data-v="${o.ordine_id || 0}">${o.ordine_id ? '#' + o.ordine_id : 'R' + o.richiesta_id}${o.di_prova ? ' <span class="pl gr">prova</span>' : ''}</td><td data-v="${e(o.creata_il)}">${e(quando(o.creata_il))}</td><td>${e(o.cliente)}</td><td class="sub">${e(o.banco)}</td><td><span class="pl ${p[1]}">${e(etichettaEsito[o.esito] || o.esito)}</span></td><td class="r" data-v="${o.tempi && o.tempi.totale != null ? o.tempi.totale : -1}">${e(minuti(o.tempi && o.tempi.totale))}</td><td class="r" data-v="${o.materiale || 0}">${eur(o.materiale)}</td></tr>`;
        }).join('')}</tbody></table></div>
        ` : `<div style="padding:0 20px 20px">${vuoto('Nessun ordine', 'in questo periodo')}</div>`}
    </section>`;
  }

  // Il pannello di un ordine: i passaggi con i minuti veri del JSON.
  function apriOrdine(id, perRichiesta) {
    const d = dati.ordini;
    if (!d) return;
    const o = d.ordini.elenco.find((x) => (perRichiesta ? x.richiesta_id === id : x.ordine_id === id));
    if (!o) { toast('Ordine non nel periodo scelto'); return; }
    const t = o.tempi || {}, ok = o.esito === 'consegnato';
    const etichetta = (d.invii.per_esito.find((x) => x.chiave === o.esito) || {}).etichetta || o.esito;
    const passo = (b, s, c) => ({ b, s, c });
    const passi = [
      passo('Richiesta inviata', `${quando(o.creata_il, true)} · ${o.cliente}`, 'ok'),
      passo(o.banco ? o.banco + ' accetta' : 'Il banco accetta', t.banco != null ? minuti(t.banco) + ' dopo l’invio' : 'tempo non registrato', o.banco ? 'ok' : 'no'),
      passo(o.corriere ? o.corriere + ' accetta' : 'Il corriere accetta', t.corriere != null ? minuti(t.corriere) + ' dopo il banco' : o.corriere ? 'tempo non registrato' : 'nessun corriere', o.corriere ? 'ok' : 'no'),
      passo('Ritiro al banco', t.ritiro != null ? minuti(t.ritiro) : 'non registrato', t.ritiro != null ? 'ok' : 'no'),
      ok ? passo('Consegnato in cantiere', (o.consegnato_il ? quando(o.consegnato_il, true) + ' · ' : '') + (t.consegna != null ? minuti(t.consegna) + ' dal ritiro' : ''), 'ok')
        : passo(etichetta, 'esito dell’invio', 'no'),
    ];
    const tono = (ESITO[o.esito] || ['', 'gr'])[1];
    $('#drp').innerHTML = `<button class="xc" data-chiudi aria-label="Chiudi">${ic('x')}</button>
      <p class="sub mono">${o.ordine_id ? 'ORDINE' : 'RICHIESTA'}</p><h1 id="drt" style="font-size:30px;margin:4px 0 10px">${o.ordine_id ? '#' + o.ordine_id : 'R' + o.richiesta_id}</h1>
      <div class="tags"><span class="pl ${tono}">${e(etichetta)}</span><span class="pl gr">${e(o.cliente)}</span>${o.di_prova ? '<span class="pl gr">di prova</span>' : ''}</div>
      <div class="k" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:18px"><div class="st"><p>Materiale</p><div class="v">${fmt(o.materiale, 2)}<small> €</small></div></div><div class="st"><p>Tempo totale</p><div class="v">${e(minuti(t.totale))}</div></div>
      <div class="st"><p>Consegna incassata</p><div class="v">${fmt(o.consegna_incassata, 2)}<small> €</small></div></div><div class="st"><p>Richiesta</p><div class="v mono" style="font-size:18px">R${o.richiesta_id}</div></div></div>
      <ol class="tl">${passi.map((p, i) => `<li class="${p.c}" style="--i:${i}"><b>${e(p.b)}</b><span>${e(p.s)}</span></li>`).join('')}</ol>`;
    apri($('#dr'));
    $('#drp .xc').focus();
    history.replaceState(null, '', location.pathname + location.search + '#ordine-' + (o.ordine_id || 'r' + o.richiesta_id));
  }
  document.addEventListener('click', (ev) => {
    const tr = ev.target.closest('tr[data-richiesta]');
    if (tr) return tr.dataset.ordine ? apriOrdine(+tr.dataset.ordine) : apriOrdine(+tr.dataset.richiesta, true);
  });

  // ---------- Articoli ----------

  const chiaveArt = (a) => (a.prodotto_id ? 'p' + a.prodotto_id : 'c' + a.codice);
  const COLORI = ['var(--ac)', 'var(--ac2)', 'var(--ok)', 'var(--am)', 'var(--warn)', 'var(--gr)', 'var(--bad)', 'var(--line2)'];
  function paginaArticoli(d) {
    const T = d.totale;
    const insieme = new Map();
    [...d.per_quantita, ...d.per_fatturato].forEach((a) => insieme.set(chiaveArt(a), a));
    const arts = [...insieme.values()].sort((a, b) => b[st.art] - a[st.art]);
    const max = arts.length ? arts[0][st.art] || 1 : 1;
    const totCat = d.per_categoria.reduce((a, c) => a + c.fatturato, 0);
    const maxMar = Math.max(1, ...d.per_marchio.map((m) => m.fatturato));
    const giorni = d.andamento.giorni;
    return `<div class="k">
      ${kpi('box', 'Pezzi venduti', N(T.quantita), 'in tutti gli ordini')}
      ${kpi('eur', 'Fatturato articoli', N(T.fatturato, 2) + '<small> €</small>', 'senza consegna e servizio')}
      ${kpi('shop', 'Ordini con articoli', N(T.ordini), 'ordini confermati')}
      ${kpi('tag', 'Articoli diversi', N(T.articoli), 'almeno un pezzo')}
    </div>
    <div class="row">
      <section class="card p0 w2"><div class="hd"><h2>Più venduti</h2>${seg('art', st.art, [['quantita', 'Pezzi'], ['fatturato', 'Fatturato']], 'Ordina per')}</div>
        <div id="alist" data-lista="alist" class="${st.art === 'fatturato' ? 'byf' : ''}" style="margin-top:14px">${arts.length ? arts.map((a, i) => `<div class="it${i ? '' : ' top'}" data-quantita="${a.quantita}" data-fatturato="${a.fatturato}"><span class="rk">${String(i + 1).padStart(2, '0')}</span><div class="nm"><div style="font-weight:600">${e(a.nome)}</div><div class="sub"><span class="mono">${e(a.codice)}</span>${a.marchio ? ' · ' + e(a.marchio) : ''} · ${fmt(a.ordini)} ordini</div><div class="pr"><i data-w="${(a[st.art] / max) * 100}%"></i></div></div><div class="vals"><b>${fmt(a.quantita)} pz</b><span>${eur(a.fatturato)}</span></div></div>`).join('') : `<div style="padding:0 20px 20px">${vuoto('Nessun articolo', 'in questo periodo')}</div>`}</div>
      </section>
      <div class="stack">
        <section class="card"><div class="hd"><h2>Per categoria</h2></div>
          ${totCat ? `<div class="stk">${d.per_categoria.map((c, i) => `<i data-w="${Math.max(0.6, pc(c.fatturato, totCat))}%" style="background:${COLORI[i % COLORI.length]}" data-tip="${e(c.nome)}: ${eur(c.fatturato)}"></i>`).join('')}</div>
          <div data-lista="categorie" style="margin-top:12px">${d.per_categoria.map((c, i) => `<div class="now n0"><span class="sq" style="background:${COLORI[i % COLORI.length]}"></span><span>${e(c.nome)}<div class="sub">${fmt(c.quantita)} pezzi</div></span><b>${eur(c.fatturato)}</b></div>`).join('')}</div>` : vuoto('Nessuna vendita', 'in questo periodo')}
        </section>
        <section class="card"><div class="hd"><h2>Per marchio</h2></div>
          ${d.per_marchio.length ? `<div data-lista="marchi">${d.per_marchio.slice(0, 10).map((m) => `<div style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14px;margin-bottom:6px"><span>${e(m.nome)}</span><b>${eur(m.fatturato)}</b></div><div class="pr"><i data-w="${Math.max(1, pc(m.fatturato, maxMar))}%"></i></div></div>`).join('')}</div>` : vuoto('Nessun marchio', 'in questo periodo')}
        </section>
      </div>
    </div>
    ${giorni.length > 1 ? `<section class="card"><div class="hd"><h2>Pezzi venduti per giorno</h2><span class="sub">passa sulle barre</span></div>
      ${barre(giorni.map((g) => g.quantita), giorni.map((g) => `${giornoCorto(g.giorno)}: ${g.quantita} pezzi · ${eur(g.fatturato)}`), assiGiorni(giorni.map((g) => g.giorno)), { alto: 120, fitto: giorni.length > 40 })}
    </section>` : ''}
    <div class="row">
      <section class="card w2"><div class="hd"><h2>Comprati spesso insieme</h2></div>
        ${d.comprati_insieme.length ? `<div data-lista="insieme">${d.comprati_insieme.map((c) => `<div class="pair"><span>${e(c.a.nome)}</span><span class="x">+</span><span>${e(c.b.nome)}</span><b>${fmt(c.ordini)} ordini</b></div>`).join('')}</div>` : vuoto('Nessuna coppia', 'servono più ordini con più articoli')}
      </section>
      <section class="card"><div class="hd"><h2>Mancanti al banco</h2></div>
        ${d.mancanti.length ? `<div data-lista="mancanti">${d.mancanti.map((m) => `<div class="now"><span><b>${e(m.nome)}</b><div class="sub mono">${e(m.codice)}</div></span><span class="pl warn">${fmt(m.volte)} volte · ${fmt(m.quantita_mancante)} pz</span></div>`).join('')}</div>` : vuoto('Nessuna consegna parziale', 'qui compaiono gli articoli richiesti che il banco non aveva')}
      </section>
    </div>`;
  }
  // Riordina «Più venduti» (pezzi o fatturato) con un movimento.
  function riordinaArticoli() {
    const L = $('#alist');
    if (!L || !L.querySelector('.it')) return;
    const k = st.art;
    L.classList.toggle('byf', k === 'fatturato');
    flip(L, () => {
      const it = [...L.children].sort((a, b) => b.dataset[k] - a.dataset[k]), max = +it[0].dataset[k] || 1;
      it.forEach((x, i) => {
        L.appendChild(x);
        x.querySelector('.rk').textContent = String(i + 1).padStart(2, '0');
        x.classList.toggle('top', !i);
        x.querySelector('.pr i').style.width = (x.dataset[k] / max) * 100 + '%';
      });
      limite(L);
    });
  }

  // ---------- Ricerche (in Idraulici e nella pagina della ditta) ----------

  // Il riquadro delle ricerche: parole più cercate, senza risultato, per account (`perAccount`), ultime ricerche (`elenco`, filtrate da `soloAccount`).
  function blocchiRicerche(r, { perAccount = true, elenco = null, soloAccount = null } = {}) {
    if (!r || !r.disponibile) return `<section class="card"><div class="hd"><h2>Ricerche nel catalogo</h2></div>${vuoto('Ricerche non ancora registrate', 'su questo database manca la tabella delle ricerche')}</section>`;
    const tot = r.totale;
    const parole = (chiave, lista, vuotoT) => (lista.length ? `<div class="parole" data-lista="${chiave}">${lista.slice(0, 10).map((p) => `<div class="now"><span><b>${e(p.testo)}</b><div class="sub">${fmt(p.account)} account · ultima ${e(quando(p.ultima_il))}</div></span><span class="pl ${p.senza_risultato ? 'warn' : 'gr'}">${fmt(p.volte)}×${p.senza_risultato ? ' · 0 risultati' : ''}</span></div>`).join('')}</div>` : vuoto(vuotoT, 'in questo periodo'));
    let righe = elenco ? elenco.filter((x) => !soloAccount || (x.account && String(x.account.id) === String(soloAccount))) : null;
    const q = st.ricerca.trim().toLowerCase();
    if (righe && q) righe = righe.filter((x) => (x.testo + ' ' + (x.account ? x.account.nome + ' ' + x.account.username : '')).toLowerCase().includes(q));
    return `<div class="k">
      ${kpi('srch', 'Ricerche', N(tot.ricerche), `${fmt(tot.account)} account · ${fmt(tot.dal_sito)} dal sito, ${fmt(tot.dall_app)} dall’app`)}
      ${kpi('alert', 'Senza risultato', N(tot.senza_risultato), `${fmt(tot.percentuale_senza_risultato, 1)}% delle ricerche`, tot.senza_risultato ? 'warn' : '')}
    </div>
    ${tot.troppe ? '<p class="msg warn">Nel periodo ci sono moltissime ricerche: i conti usano le più recenti. Scegli un periodo più corto per vederle tutte.</p>' : ''}
    <div class="row">
      <section class="card"><div class="hd"><h2>Le più cercate</h2></div>${parole('piu-cercate', r.piu_cercate, 'Nessuna ricerca')}</section>
      <section class="card"><div class="hd"><h2>Cercate senza trovare niente</h2><span class="sub">cosa manca nel catalogo</span></div>${parole('senza-risultato', r.senza_risultato, 'Tutte le ricerche hanno trovato qualcosa')}</section>
    </div>
    ${perAccount && r.per_account.length ? `<section class="card p0"><div class="hd"><h2>Chi cerca di più</h2></div><div class="scroll" style="margin-top:12px"><table id="tricacc"><thead><tr>${th('Account')}${th('Ricerche', 1)}${th('Senza risultato', 1)}${th('Ultima')}</tr></thead><tbody>
      ${r.per_account.map((a) => `<tr${a.ditta !== undefined ? ` class="cl" data-ditta="${e(a.ditta || 'privati')}" tabindex="0"` : ''}><td data-v="${e(a.nome)}"><b>${e(a.nome)}</b><div class="sub">${e(a.username)}${a.ditta ? ' · P.IVA ' + e(a.ditta) : ' · senza P.IVA'}</div></td><td class="r" data-v="${a.ricerche}">${fmt(a.ricerche)}</td><td class="r" data-v="${a.senza_risultato}">${fmt(a.senza_risultato)}</td><td data-v="${e(a.ultima_il)}">${e(quando(a.ultima_il))}</td></tr>`).join('')}
    </tbody></table></div></section>` : ''}
    ${righe ? `<section class="card p0"><div class="hd"><h2>Ultime ricerche</h2><label class="srch">${ic('srch', 16)}<input data-cerca-ricerche type="search" placeholder="Cerca parola o account" aria-label="Cerca fra le ricerche" value="${e(st.ricerca)}"></label></div>
      ${righe.length ? `<div class="scroll" style="margin-top:12px"><table id="tricerche"><thead><tr>${th('Quando')}${th('Account')}${th('Cercato')}${th('Dove')}${th('Risultati', 1)}</tr></thead><tbody>
        ${righe.slice(0, 200).map((x) => `<tr><td data-v="${e(x.il)}" style="white-space:nowrap">${e(quando(x.il))}</td><td>${x.account ? e(x.account.nome) + `<div class="sub">${e(x.account.username)}</div>` : '—'}</td><td><b>${e(x.testo)}</b></td><td class="sub">${x.ambito ? e(x.ambito) : 'tutto il catalogo'} · ${x.origine === 'app' ? 'app' : 'sito'}</td><td class="r" data-v="${x.risultati}">${x.risultati ? fmt(x.risultati) + (x.troncato ? '+' : '') : '<span class="pl warn">0</span>'}</td></tr>`).join('')}
      </tbody></table></div>${righe.length > 200 ? `<p class="sub" style="padding:12px 20px">Mostrate le 200 più recenti su ${fmt(righe.length)}.</p>` : ''}` : `<div style="padding:0 20px 20px">${vuoto('Nessuna ricerca', q ? 'con questa parola' : 'in questo periodo')}</div>`}
    </section>` : ''}`;
  }
  document.addEventListener('input', (ev) => {
    if (ev.target.matches('[data-cerca-ricerche]')) {
      st.ricerca = ev.target.value;
      clearTimeout(st.tCerca);
      st.tCerca = setTimeout(() => { ridisegna(true); const i = $('[data-cerca-ricerche]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200);
    }
    if (ev.target.id === 'cerca-ditta') { st.cercaDitta = ev.target.value; filtraDitte(); }
  });

  // ---------- Idraulici ----------

  // Pillola dello stato di una ditta o di un account: ordine oggi, fermo da N giorni, mai ordinato.
  function statoOrdini(ultimo) {
    const g = giorniFa(ultimo);
    if (g == null) return '<span class="pl gr">nessun ordine</span>';
    if (g === 0) return '<span class="pl ok">ordine oggi</span>';
    if (g >= 30) return `<span class="pl warn">fermo da ${g} giorni</span>`;
    return `<span class="pl gr">${g} ${g === 1 ? 'giorno' : 'giorni'} fa</span>`;
  }
  function paginaIdraulici(d, ric) {
    const T = d.totale, tutte = [...d.ditte, d.privati].filter((x) => x && (x.chiave !== 'privati' || x.account));
    const sett = d.nuovi_iscritti;
    return `<div class="k">
      ${kpi('user', 'Ditte con P.IVA', N(T.ditte), `${fmt(T.collaboratori)} collaboratori in tutto`)}
      ${kpi('user', 'Senza partita IVA', N(T.account_senza_piva), 'account privati')}
      ${kpi('ref', 'Riordinano', N(d.riordinano.percentuale) + '<small> %</small>', `${fmt(d.riordinano.riordinano)} su ${fmt(d.riordinano.con_ordini)} con ordini`, 'ok')}
      ${kpi('alert', `Fermi da ${d.fermi.giorni} giorni`, N(d.fermi.account.length), 'account che ordinavano', d.fermi.account.length ? 'warn' : '')}
    </div>
    <section class="card p0"><div class="hd"><h2>Ditte</h2><label class="srch srch-ditte">${ic('srch', 16)}<input id="cerca-ditta" type="search" placeholder="Cerca ditta o P.IVA" aria-label="Cerca ditta o partita IVA" value="${e(st.cercaDitta)}"></label><a class="btn picc" href="/admin/nuova-ditta">Registra ditta</a></div>
      <div class="scroll" style="margin-top:14px"><table id="tditte"><thead><tr>${th('Ditta')}${th('Collaboratori', 1)}${th('Richieste', 1)}${th('Ordini', 1)}${th('Spesa', 1)}${th('Ricerche', 1)}${th('Ultimo ordine')}</tr></thead><tbody>
      ${tutte.map((x) => `<tr class="cl" data-ditta="${e(x.chiave)}" tabindex="0" data-q="${e((x.nome + ' ' + x.piva).toLowerCase())}"><td data-v="${x.chiave === 'privati' ? 'zzz' : e(x.nome)}"><b${x.chiave === 'privati' ? ' class="mut"' : ''}>${e(x.nome)}</b><div class="sub mono">${x.piva ? 'P.IVA ' + e(x.piva) : 'account privati'}</div></td><td class="r" data-v="${x.collaboratori || 0}">${fmt(x.collaboratori || 0)}</td><td class="r" data-v="${x.invii}">${fmt(x.invii)}</td><td class="r" data-v="${x.ordini}"><b>${fmt(x.ordini)}</b></td><td class="r" data-v="${x.spesa}">${eur(x.spesa)}</td><td class="r" data-v="${x.ricerche || 0}">${fmt(x.ricerche || 0)}${x.ricerche_senza_risultato ? ` <span class="sub">(${fmt(x.ricerche_senza_risultato)} a vuoto)</span>` : ''}</td><td data-v="${x.ultimo_ordine_il ? -giorniFa(x.ultimo_ordine_il) : -99999}">${statoOrdini(x.ultimo_ordine_il)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="sub" id="nores" hidden style="padding:16px 20px">Nessuna ditta trovata.</p>
    </section>
    <div class="row">
      <section class="card w2"><div class="hd"><h2>Nuovi iscritti per settimana</h2><span class="sub">${fmt(sett.reduce((a, x) => a + x.account, 0))} nel periodo</span></div>
        ${barre(sett.map((x) => x.account), sett.map((x) => `settimana del ${giornoCorto(x.settimana)}: ${x.account}`), assiGiorni(sett.map((x) => x.settimana)), { alto: 110 })}
      </section>
      <section class="card"><div class="hd"><h2>Fermi da ${d.fermi.giorni} giorni</h2></div>
        ${d.fermi.account.length ? `<div data-lista="fermi">${d.fermi.account.map((a) => `<div class="now cl" data-ditta="${e(a.ditta || 'privati')}" tabindex="0" style="cursor:pointer"><span class="av">${e((a.username || '?').slice(0, 1))}</span><span><b>${e(a.nome)}</b><div class="sub">${e(a.username)} · ${fmt(a.ordini_sempre)} ordini in tutto</div></span><span class="pl warn">${fmt(a.giorni)} g</span></div>`).join('')}</div>` : vuoto('Nessuno fermo', 'chi ordinava continua a ordinare')}
      </section>
    </div>
    <h2 style="font-size:20px;margin-top:8px">Ricerche nel catalogo</h2>
    ${blocchiRicerche(ric || d.ricerche, { elenco: ric ? ric.elenco : null })}`;
  }
  // Nasconde le ditte che non corrispondono a quello che si cerca.
  function filtraDitte() {
    const q = st.cercaDitta.trim().toLowerCase();
    let n = 0;
    $$('#tditte tbody tr').forEach((r) => { const ok = !q || r.dataset.q.includes(q); r.hidden = !ok; n += ok; });
    const nr = $('#nores');
    if (nr) nr.hidden = !!n;
    limite($('#tditte'));
  }
  document.addEventListener('click', (ev) => {
    const r = ev.target.closest('[data-ditta]');
    if (r && !ev.target.closest('a,button,input')) vai('/admin/idraulici/' + encodeURIComponent(r.dataset.ditta));
  });

  // ---------- una ditta ----------

  function paginaDitta(d) {
    const x = d.ditta, col = d.collaboratori || [], principali = d.account.filter((a) => !a.collaboratore);
    const scelto = st.dacc !== 'ditta' ? col.find((c) => c.chiave === st.dacc) || null : null;
    const articoli = scelto ? scelto.articoli : d.articoli;
    const g = giorniFa(x.ultimo_ordine_il);
    const ops = [['ditta', 'Tutta la ditta'], ...col.map((c) => [c.chiave, e(c.nome)])];
    const scelta = col.length ? (col.length <= 3 ? seg('dacc', st.dacc, ops, 'Di chi') : `<select class="scelta" data-dacc aria-label="Di chi">${ops.map(([v, t]) => `<option value="${e(v)}"${String(v) === st.dacc ? ' selected' : ''}>${t}</option>`).join('')}</select>`) : '';
    return `<div><a class="bk" href="/admin/idraulici${e(queryPeriodo())}">${ic('back', 16)} Idraulici</a>
      <div class="tags">${x.piva ? `<span class="pl gr mono">P.IVA ${e(x.piva)}</span>` : '<span class="pl gr">account senza partita IVA</span>'}${x.iscritta_il ? `<span class="pl gr">iscritta il ${e(giorno(x.iscritta_il))}</span>` : ''}<span class="pl gr">${fmt(col.length)} ${col.length === 1 ? 'collaboratore' : 'collaboratori'}</span>${statoOrdini(x.ultimo_ordine_il)}</div></div>
    <div class="k">
      ${kpi('box', 'Richieste', N(x.invii), 'inviate nel periodo')}
      ${kpi('ok', 'Ordini', N(x.ordini), `${fmt(x.consegnati)} consegnati · ${fmt(x.ordini_sempre)} da sempre`)}
      ${kpi('eur', 'Spesa', N(x.spesa, 2) + '<small> €</small>', `materiale ${eur(x.spesa_materiale)} · consegne ${eur(x.spesa_consegna)}`)}
      ${kpi('clk', 'Ultimo ordine', x.ultimo_ordine_il ? `<span>${e(giorno(x.ultimo_ordine_il).slice(0, 5))}</span>` : '—', g == null ? 'mai' : g === 0 ? 'oggi alle ' + e(quando(x.ultimo_ordine_il).slice(6)) : `${g} giorni fa`, g != null && g >= 30 ? 'warn' : '')}
      ${kpi('srch', 'Ricerche', N(x.ricerche || 0), `${fmt(x.ricerche_senza_risultato || 0)} senza risultato`)}
    </div>
    <div class="row">
      <section class="card"><div class="hd"><h2>Collaboratori</h2><span class="sub">${fmt(col.length)}</span></div>
        ${principali.map((a) => `<div class="sub" style="margin-bottom:8px">Account principale: <b>${e(a.username)}</b>${a.referente ? ' · ' + e(a.referente) : ''}${a.attivo ? ` · <a href="/admin/account/${Number(a.id)}/password">Nuova password</a>` : ' · disattivato'}</div>`).join('')}
        ${col.length ? `<div class="parole" data-lista="collab">${col.map((c) => `<div class="now"><span class="av">${e((c.nome || '?').slice(0, 1))}</span><span><b>${e(c.nome)}</b><div class="sub">nome utente <span class="mono">${e(c.username)}</span> · ${fmt(c.ordini)} ${c.ordini === 1 ? 'ordine' : 'ordini'} · ${eur(c.spesa)}${c.attivo ? '' : ' · disattivato'}</div>${c.tipo === 'account' && c.attivo ? `<a class="sub" href="/admin/account/${Number(c.id)}/password">Nuova password</a>` : ''}</span>${statoOrdini(c.ultimo_ordine_il)}</div>`).join('')}</div>`
          : vuoto('Nessun collaboratore', 'compaiono quando la ditta li aggiunge da «La mia squadra»')}
        <p class="sub" style="margin-top:8px">Gli ordini dei collaboratori sono già contati nei totali della ditta.</p>
      </section>
      <section class="card p0 w2"><div class="hd"><h2>Cosa compra</h2>${scelta}</div>
        ${articoli.length ? `<div class="scroll" style="margin-top:14px"><table id="tart"><thead><tr>${th('Articolo')}${th('Pezzi', 1)}${th('Ordini', 1)}${th('Fatturato', 1)}</tr></thead><tbody>
          ${articoli.map((a) => `<tr><td data-v="${e(a.nome)}">${e(a.nome)}<div class="sub"><span class="mono">${e(a.codice)}</span>${a.marchio ? ' · ' + e(a.marchio) : ''}</div></td><td class="r" data-v="${a.quantita}"><b>${fmt(a.quantita)}</b></td><td class="r" data-v="${a.ordini}">${fmt(a.ordini)}</td><td class="r" data-v="${a.fatturato}">${eur(a.fatturato)}</td></tr>`).join('')}
        </tbody></table></div>` : `<div style="padding:0 20px 20px">${vuoto('Nessun articolo', 'in questo periodo')}</div>`}
      </section>
    </div>
    <h2 style="font-size:20px;margin-top:8px">Ricerche nel catalogo${scelto && scelto.tipo === 'account' ? ' di ' + e(scelto.username) : ''}</h2>
    ${blocchiRicerche(d.ricerche, { perAccount: false, elenco: d.ricerche && d.ricerche.elenco ? d.ricerche.elenco : [], soloAccount: scelto && scelto.tipo === 'account' ? scelto.id : null })}`;
  }
  document.addEventListener('change', (ev) => { if (ev.target.matches('[data-dacc]')) { st.dacc = ev.target.value; ridisegna(true); } });

  // ---------- Banco ----------

  const COLORE_BANCO = { accettata: 'var(--ok)', rifiutata: 'var(--bad)', scaduta: 'var(--warn)', chiusa: 'var(--gr)', in_attesa: 'var(--ac2)' };
  function righeBanco(d) {
    const L = st.grp === 'ditta' ? d.per_ditta.map((x) => ({ nome: x.nome, sotto: x.filiali + (x.filiali === 1 ? ' filiale' : ' filiali'), ...x }))
      : st.grp === 'dipendente' ? d.per_dipendente.map((x) => ({ ...x, sotto: x.filiale + ' · ' + x.ditta }))
        : d.per_filiale.map((x) => ({ ...x, sotto: x.ditta }));
    return L.map((x) => {
      const a = x.percentuale_accettate || 0, c = a >= 40 ? 'g' : a > 0 ? 'w' : '';
      return `<tr><td data-v="${e(x.nome)}"><b>${e(x.nome)}</b><div class="sub">${e(x.sotto)}</div></td><td class="r" data-v="${x.ricevute}">${fmt(x.ricevute)}</td><td data-v="${a}" style="min-width:180px"><div style="display:flex;align-items:center;gap:10px"><div class="pr ${c}" style="flex:1"><i data-w="${a}%"></i></div><span style="width:50px;text-align:right;${a ? '' : 'color:var(--bad)'}">${fmt(a, 1)}%</span></div></td><td class="r" data-v="${x.scadute}">${fmt(x.scadute)}</td><td class="r" data-v="${x.accettazione.mediana == null ? 99999 : x.accettazione.mediana}">${e(minuti(x.accettazione.mediana))}</td><td class="r" data-v="${x.preparazione.mediana == null ? 99999 : x.preparazione.mediana}">${e(minuti(x.preparazione.mediana))}</td><td class="r" data-v="${x.fatturato || 0}"><b>${eur(x.fatturato)}</b></td></tr>`;
    }).join('');
  }
  function paginaBanco(d) {
    const T = d.totale, es = d.esiti.filter((x) => x.numero || x.chiave !== 'in_attesa');
    const S = es.reduce((a, x) => a + x.numero, 0), C = 2 * Math.PI * 70;
    let off = 0;
    const ore = d.per_ora;
    return `<div class="k">
      ${kpi('clk', 'Tempo per accettare', minutiN(T.accettazione.mediana), `mediana · media ${e(minuti(T.accettazione.media))}`)}
      ${kpi('ok', 'Accettate', N(T.percentuale_accettate, 1) + '<small> %</small>', `${fmt(T.accettate)} su ${fmt(T.ricevute)} ricevute`, 'ok')}
      ${kpi('alert', 'Lasciate scadere', N(T.scadute), `rifiutate: ${fmt(T.rifiutate)}`, T.scadute ? 'warn' : '')}
      ${kpi('box', 'Preparazione', minutiN(T.preparazione.mediana), `mediana fino a «Preparato» · ${fmt(T.preparazione.quanti)} ordini`)}
      ${kpi('eur', 'Fatturato dei banchi', N(T.fatturato, 0) + '<small> €</small>', `${fmt(T.ordini)} ordini`)}
    </div>
    <div class="row">
      <section class="card"><div class="hd"><h2>Risposte dei banchi</h2></div>
        <div class="donut"><svg width="170" height="170" viewBox="0 0 170 170"><circle cx="85" cy="85" r="70" fill="none" stroke="var(--well)" stroke-width="22"/>
          ${S ? es.map((x) => { const l = (x.numero / S) * C, o = off; off += l; return x.numero ? `<circle cx="85" cy="85" r="70" fill="none" stroke="${COLORE_BANCO[x.chiave] || 'var(--gr)'}" stroke-width="22" stroke-dasharray="0 ${C}" data-da="${Math.max(0, l - 2)} ${C}" stroke-dashoffset="${-o}" transform="rotate(-90 85 85)" data-tip="${e(x.etichetta)}: ${fmt(x.numero)}"/>` : ''; }).join('') : ''}
          <text x="85" y="84" text-anchor="middle" font-size="30" font-weight="800" fill="currentColor">${fmt(T.ricevute)}</text><text x="85" y="104" text-anchor="middle" font-size="12" fill="var(--mut)">ricevute</text></svg>
          <div style="flex:1;min-width:180px">${es.map((x) => `<div class="now n0"><span class="sq" style="background:${COLORE_BANCO[x.chiave] || 'var(--gr)'}"></span><span>${e(x.etichetta)}</span><b>${fmt(x.numero)}</b></div>`).join('')}</div></div>
      </section>
      <section class="card w2"><div class="hd"><h2>Richieste ricevute per ora</h2><span class="sub">sopra: minuti per accettare · <b style="color:var(--warn)">arancio</b> oltre 2 min</span></div>
        <div class="ml">${ore.map((o) => { const m = o.accettazione.mediana; return `<span class="${m > 2 ? 'w' : ''}">${m == null ? '·' : fmt(m, m < 10 ? 1 : 0)}</span>`; }).join('')}</div>
        ${barre(ore.map((o) => o.ricevute), ore.map((o) => `ore ${o.ora}: ${o.ricevute} ricevute · ${o.accettate} accettate${o.accettazione.mediana == null ? '' : ' · ' + minuti(o.accettazione.mediana)}`), ['0', '6', '12', '18', '23'], { classe: (i) => (ore[i].accettazione.mediana > 2 ? 'w' : '') })}
      </section>
    </div>
    <section class="card p0"><div class="hd"><h2>Chi risponde</h2>${seg('grp', st.grp, [['ditta', 'Ditta'], ['filiale', 'Filiale'], ['dipendente', 'Dipendente']], 'Raggruppa per')}</div>
      <div class="scroll" style="margin-top:14px"><table id="tbanco"><thead><tr>${th('Nome')}${th('Ricevute', 1)}${th('Accettate')}${th('Scadute', 1)}${th('Per accettare', 1)}${th('Preparazione', 1)}${th('Fatturato', 1)}</tr></thead><tbody class="fx">${righeBanco(d)}</tbody></table></div>
      <p class="sub" style="padding:12px 20px">I tempi sono mediane. La preparazione va dalla conferma del banco a «Preparato».</p>
    </section>`;
  }

  // ---------- Corrieri ----------

  const TONO_CORRIERE = { libero: 'ok', verso_banco: 'ac', verso_cantiere: 'ac', non_disponibile: 'gr' };
  function carteCorrieri(d) {
    const L = [...d.per_corriere].sort((x, y) => (st.cor === 'compenso' ? y.compenso - x.compenso : y.consegnate - x.consegnate));
    return L.map((x) => {
      const a = x.stima.arrivo, t = a.in_orario + a.in_ritardo;
      return `<div class="cc" data-chiave="${e(x.chiave)}"><div class="t"><span class="av">${e((x.nome || '?').slice(0, 1))}</span><b>${e(x.nome)}</b><span class="pl ${x.account ? 'ac' : 'gr'}">${x.account ? 'App o sito' : 'WhatsApp'}</span></div>
        <div class="m"><div><b>${fmt(x.consegnate)}</b>consegne</div><div><b>${x.accettazione.mediana == null ? '—' : fmt(x.accettazione.mediana, 1) + '′'}</b>per accettare</div><div><b>${fmt(x.compenso, 0)} €</b>compenso</div></div>
        <div class="stk" style="height:8px">${t ? `<i data-w="${pc(a.in_orario, t)}%" style="background:var(--ok)"></i><i data-w="${pc(a.in_ritardo, t)}%" style="background:var(--warn)"></i>` : ''}</div>
        <div class="sub" style="margin-top:6px">${fmt(a.in_orario)} in orario · ${fmt(a.in_ritardo)} in ritardo${x.km ? ` · ${fmt(x.km)} km` : ''}${x.in_corso ? ` · ${fmt(x.in_corso)} in corso` : ''}</div></div>`;
    }).join('');
  }
  function paginaCorrieri(d) {
    const T = d.totale, A = d.adesso, arr = T.stima.arrivo, tArr = arr.in_orario + arr.in_ritardo, sc = d.senza_corriere;
    return `<div class="row">
      <section class="card"><div class="hd"><h2>Adesso</h2>${AGGIORNATO}</div>
        <div class="k" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px"><div class="st"><p>Disponibili</p><div class="v" style="color:var(--ok)">${fmt(A.disponibili)}</div></div><div class="st"><p>Liberi</p><div class="v">${fmt(A.liberi)}</div></div><div class="st"><p>In consegna</p><div class="v">${fmt(A.in_consegna)}</div></div></div>
        <div data-lista="corrieri-adesso" style="margin-top:10px">${A.corrieri.length ? A.corrieri.map((c) => `<div class="now">${c.stato === 'non_disponibile' ? '<span class="sq" style="background:var(--gr);border-radius:50%"></span>' : '<span class="dot"></span>'}<span>${e(c.nome)}${c.ordine_id ? `<div class="sub">ordine #${c.ordine_id}${c.arrivo_promesso_il ? ' · arrivo promesso ' + e(quando(c.arrivo_promesso_il).slice(6)) : ''}</div>` : ''}</span><span class="pl ${TONO_CORRIERE[c.stato] || 'gr'}">${e(c.etichetta)}</span></div>`).join('') : '<p class="sub">Nessun corriere registrato.</p>'}</div>
      </section>
      <div class="w2 stack"><div class="k">
        ${kpi('truck', 'Consegne fatte', N(T.consegnate), `su ${fmt(T.prese)} prese${T.in_corso ? ' · ' + fmt(T.in_corso) + ' in corso' : ''}`)}
        ${kpi('clk', 'Tempo per accettare', minutiN(T.accettazione.mediana), `mediana · media ${e(minuti(T.accettazione.media))}`)}
        ${kpi('eur', 'Compenso', N(T.compenso, 0) + '<small> €</small>', `quota «Corriere» delle consegne${T.km ? ' · ' + fmt(T.km) + ' km' : ''}`)}
        ${kpi('alert', 'Senza corriere', N(sc.numero), 'consegne rimaste scoperte', sc.numero ? 'bad' : '')}
      </div>
      <section class="card"><div class="hd"><h2>Arrivo promesso e arrivo vero</h2>${arr.scarto_medio != null ? `<span class="sub">scarto medio <b style="color:${arr.scarto_medio > 0 ? 'var(--warn)' : 'var(--ok)'}">${arr.scarto_medio > 0 ? '+' : ''}${fmt(arr.scarto_medio, 1)} min</b></span>` : ''}</div>
        ${tArr ? pezzi([{ etichetta: 'In orario', numero: arr.in_orario, colore: 'var(--ok)' }, { etichetta: 'In ritardo', numero: arr.in_ritardo, colore: 'var(--warn)' }]) : vuoto('Nessuna consegna con arrivo promesso', 'in questo periodo')}
        ${T.stima.al_banco.quanti ? `<p class="sub" style="margin-top:12px">Al banco: promessi in media ${fmt(T.stima.al_banco.promessi_medi, 1)} min, veri ${fmt(T.stima.al_banco.reali_medi, 1)} min (${fmt(T.stima.al_banco.quanti)} ritiri).</p>` : ''}
      </section></div>
    </div>
    <section class="card p0"><div class="hd"><h2>La squadra</h2>${seg('cor', st.cor, [['consegnate', 'Per consegne'], ['compenso', 'Per compenso']], 'Ordina la squadra')}</div>
      ${d.per_corriere.length ? `<div class="team" id="team" data-lista="team" style="margin-top:14px">${carteCorrieri(d)}</div>` : `<div style="padding:0 20px 20px">${vuoto('Nessuna consegna', 'in questo periodo')}</div>`}
    </section>
    ${sc.numero ? `<section class="card p0"><div class="hd"><h2>Rimaste senza corriere</h2><span class="sub">il banco aveva accettato</span></div><div class="scroll" style="margin-top:12px"><table id="tscoperte"><thead><tr>${th('Richiesta')}${th('Inviata')}${th('Cliente')}${th('Banco')}</tr></thead><tbody>
      ${sc.elenco.map((x) => `<tr><td class="mono" data-v="${x.richiesta_id}">R${x.richiesta_id}${x.di_prova ? ' <span class="pl gr">prova</span>' : ''}</td><td data-v="${e(x.creata_il)}">${e(quando(x.creata_il))}</td><td>${e(x.cliente)}</td><td class="sub">${e(x.banco)}</td></tr>`).join('')}
    </tbody></table></div></section>` : ''}`;
  }
  // Riordina le schede della squadra con un movimento.
  function riordinaSquadra() {
    const box = $('#team');
    if (!box || !dati.corrieri) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = carteCorrieri(dati.corrieri);
    const ordine = [...tmp.children].map((c) => c.dataset.chiave);
    flip(box, () => { [...box.children].sort((a, b) => ordine.indexOf(a.dataset.chiave) - ordine.indexOf(b.dataset.chiave)).forEach((c) => box.appendChild(c)); limite(box); });
  }

  // ---------- caricamento e aggiornamento ----------

  const view = $('#view');
  const dati = {};
  let ultimoCarico = 0, inCorso = null;

  // Legge un JSON di /admin/api/… col periodo dell'indirizzo. Sessione scaduta → accesso; password iniziale → Profilo.
  async function leggi(percorso, extra) {
    const q = new URLSearchParams(location.search), out = new URLSearchParams();
    CHIAVI_PERIODO.forEach((k) => q.get(k) && out.set(k, q.get(k)));
    if (extra) Object.entries(extra).forEach(([k, v]) => out.set(k, v));
    const r = await fetch('/admin/api/' + percorso + (out.toString() ? '?' + out : ''), { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (r.status === 401) { location.href = '/login'; throw new Error('sessione'); }
    if (r.status === 403) { location.href = '/admin/profilo'; throw new Error('password'); }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  // Quali JSON servono a ogni pagina.
  const PAGINE = {
    ordini: async () => { const [o, a] = await Promise.all([leggi('ordini'), leggi('adesso')]); dati.ordini = o; dati.adesso = a; return o; },
    articoli: async () => (dati.articoli = await leggi('articoli')),
    idraulici: async () => { const [i, r] = await Promise.all([leggi('idraulici'), leggi('ricerche')]); dati.idraulici = i; dati.ricerche = r; return i; },
    ditta: async () => (dati.ditta = await leggi('idraulici/' + encodeURIComponent(view.dataset.ditta))),
    banco: async () => (dati.banco = await leggi('banco')),
    corrieri: async () => (dati.corrieri = await leggi('corrieri')),
  };
  // Il disegno di ogni pagina coi dati già letti.
  const DISEGNI = {
    ordini: () => paginaOrdini(dati.ordini, dati.adesso),
    articoli: () => paginaArticoli(dati.articoli),
    idraulici: () => paginaIdraulici(dati.idraulici, dati.ricerche),
    ditta: () => paginaDitta(dati.ditta),
    banco: () => paginaBanco(dati.banco),
    corrieri: () => paginaCorrieri(dati.corrieri),
  };
  const pagina = view && view.dataset.pagina;

  // Disegna la pagina con i dati che ci sono. `quieto`: aggiornamento (niente entrata animata, scorrimento fermo).
  function ridisegna(quieto) {
    if (!view || !DISEGNI[pagina]) return;
    const y = scrollY;
    const fuoco = document.activeElement && document.activeElement.id;
    view.innerHTML = `<div class="pg stack${quieto ? ' quieto' : ''}">${DISEGNI[pagina]()}</div>`;
    [...view.firstChild.children].forEach((c, i) => c.style.setProperty('--i', i));
    anima(view, quieto);
    rimettiOrdine(view);
    limiti(view);
    if (pagina === 'idraulici') filtraDitte();
    secondi();
    if (quieto) { scrollTo(0, y); if (fuoco && $('#' + fuoco)) $('#' + fuoco).focus(); }
  }

  // Legge i dati della pagina e la ridisegna. `quieto`: è l'aggiornamento ogni 30 s.
  async function carica(quieto) {
    if (!view || !PAGINE[pagina]) return;
    const mio = (inCorso = {});
    try {
      const d = await PAGINE[pagina]();
      if (mio !== inCorso) return; // è partito un caricamento più nuovo (cambio di periodo)
      ultimoCarico = Date.now();
      if (!d) { view.innerHTML = `<div class="pg stack">${vuoto(pagina === 'ditta' ? 'Ditta non trovata' : 'Dati non trovati', 'torna a Idraulici e scegline un’altra', 'bad')}</div>`; return; }
      if (d.periodo) scriviPeriodo(d.periodo.da, d.periodo.a);
      if (pagina === 'ditta') { $('#tt').textContent = d.ditta.nome; document.title = d.ditta.nome + ' · Admin'; }
      ridisegna(quieto);
      $$('.rf svg').forEach((s) => { s.classList.remove('spin'); void s.getBoundingClientRect(); s.classList.add('spin'); });
      if (!quieto) apriDaIndirizzo();
    } catch (err) {
      if (/sessione|password/.test(err.message)) return;
      if (!quieto || !view.querySelector('.pg')) view.innerHTML = `<div class="pg stack">${vuoto('Non riesco a leggere i numeri', 'riprovo fra poco da solo', 'bad')}</div>`;
      else toast('Aggiornamento non riuscito: riprovo fra 30 secondi');
      $$('.live .dot').forEach((x) => x.classList.add('gr'));
    }
  }
  // «aggiornato N s fa».
  function secondi() {
    const s = ultimoCarico ? Math.max(0, Math.round((Date.now() - ultimoCarico) / 1000)) : 0;
    $$('.ls').forEach((b) => (b.textContent = s));
  }
  if (view) {
    carica(false);
    setInterval(secondi, 1000);
    // Ogni 30 s, solo con la scheda in vista; tornando sulla scheda, subito se i numeri sono vecchi.
    setInterval(() => { if (!document.hidden && Date.now() - ultimoCarico >= AGGIORNA_OGNI_MS - 500) carica(true); }, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultimoCarico >= AGGIORNA_OGNI_MS) carica(true); });
  }
  // Un indirizzo con #ordine-123 apre il pannello di quell'ordine.
  function apriDaIndirizzo() {
    const m = /^#ordine-(r?)(\d+)$/.exec(location.hash);
    if (m && pagina === 'ordini') apriOrdine(+m[2], !!m[1]);
  }

  // ---------- pannelli ----------

  let ultimoFuoco = null;
  function apri(m) { ultimoFuoco = document.activeElement; m.classList.add('open'); }
  function chiudi() {
    const m = $('.mod.open');
    if (!m) return;
    m.classList.remove('open');
    if (m.id === 'dr' && /^#ordine-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    if (ultimoFuoco && ultimoFuoco.focus) ultimoFuoco.focus();
  }
  document.addEventListener('click', (ev) => { if (ev.target.closest('[data-chiudi]')) chiudi(); });

  // ---------- Cerca e vai (Ctrl K) ----------

  const VOCI_FISSE = [
    ...$$('a.nv[data-p]', nav).map((a) => ({ t: a.firstChild.textContent.trim(), dove: a.getAttribute('href').split('?')[0], g: 'Pagina', i: 'grid' })),
    { t: 'Profilo', dove: '/admin/profilo', g: 'Account', i: 'user' },
    { t: 'Cambia tema', azione: 'tema', g: 'Aspetto', i: 'moon' },
    { t: 'Esci', azione: 'esci', g: 'Account', i: 'out' },
  ];
  let voci = VOCI_FISSE, vis = [], sel = 0, extraLette = false;
  // Aggiunge alle voci le ditte e gli ordini del periodo (letti la prima volta che si apre).
  async function vociExtra() {
    if (extraLette) return;
    extraLette = true;
    try {
      const [idr, ord] = await Promise.all([dati.idraulici || leggi('idraulici'), dati.ordini || leggi('ordini')]);
      const ditte = idr ? [...idr.ditte, idr.privati].filter((x) => x && x.account).map((x) => ({ t: x.nome, dove: '/admin/idraulici/' + encodeURIComponent(x.chiave), g: x.piva ? 'Ditta · ' + x.piva : 'Ditta', i: 'user' })) : [];
      const ordini = ord ? ord.ordini.elenco.slice(0, 40).filter((o) => o.ordine_id).map((o) => ({ t: 'Ordine #' + o.ordine_id + ' · ' + o.cliente, dove: '/admin#ordine-' + o.ordine_id, ordine: o.ordine_id, g: quando(o.creata_il), i: 'box' })) : [];
      voci = [...VOCI_FISSE.slice(0, -2), ...ditte, ...ordini, ...VOCI_FISSE.slice(-2)];
      if ($('#pal').classList.contains('open')) filtra();
    } catch (err) { /* restano le voci fisse */ }
  }
  function apriPal() { apri($('#pal')); const q = $('#pq'); q.value = ''; filtra(); q.focus(); vociExtra(); }
  function filtra() {
    const q = $('#pq').value.trim().toLowerCase();
    vis = voci.filter((v) => (v.t + ' ' + v.g).toLowerCase().includes(q)).slice(0, 60);
    sel = 0;
    disegnaPal();
  }
  function disegnaPal() {
    $('#pl').innerHTML = vis.length ? vis.map((v, i) => `<li class="${i === sel ? 'on' : ''}" data-i="${i}" role="option" aria-selected="${i === sel}">${ic(v.i, 16)}<span>${e(v.t)}</span><small>${e(v.g)}</small></li>`).join('') : '<li>Niente trovato</li>';
    const on = $('#pl li.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function scegli(i) {
    const v = vis[i];
    if (!v) return;
    chiudi();
    if (v.azione === 'tema') return cambiaTema(!RADICE.classList.contains('scuro'), $('[data-tema-interruttore]'));
    if (v.azione === 'esci') return $('form[data-esci]').submit();
    if (v.ordine && pagina === 'ordini') return apriOrdine(v.ordine);
    if (v.ordine) { location.href = '/admin' + queryPeriodo() + '#ordine-' + v.ordine; return; }
    vai(v.dove);
  }
  const pq = $('#pq');
  if (pq) {
    pq.addEventListener('input', filtra);
    pq.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); sel = (sel + (ev.key === 'ArrowDown' ? 1 : -1) + vis.length) % Math.max(1, vis.length); disegnaPal(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); scegli(sel); }
    });
    $('#pl').addEventListener('click', (ev) => { const l = ev.target.closest('li[data-i]'); if (l) scegli(+l.dataset.i); });
    $('#pl').addEventListener('pointermove', (ev) => { const l = ev.target.closest('li[data-i]'); if (l && +l.dataset.i !== sel) { sel = +l.dataset.i; disegnaPal(); } });
  }
  $$('[data-apri-cerca]').forEach((b) => b.addEventListener('click', apriPal));

  // ---------- tastiera ----------

  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); apriPal(); return; }
    if (ev.key === 'Escape') { if (intervallo && !intervallo.hidden) { intervallo.hidden = true; segnaPeriodo(); } chiudi(); return; }
    const riga = ev.target.closest && ev.target.closest('tr.cl,.now.cl');
    if (riga && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); riga.click(); return; }
    const t = ev.target.closest && ev.target.closest('th[data-k]');
    if (t && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ordina(t); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || $('.mod.open')) return;
    const voce = $(`a.nv[data-tasto="${ev.key}"]`, nav);
    if (voce) location.href = voce.href;
  });

  addEventListener('resize', () => { indicatore(); $$('.seg').forEach(pollice); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { indicatore(); $$('.seg').forEach(pollice); });
  $$('.seg').forEach(pollice);
})();
