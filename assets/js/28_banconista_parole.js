// ---------- Le parole e le icone del banconista (scelta dell'utente del 19/12/2026, proposta B «Righe con icona e spiegazione» del canvas
// https://claude.ai/artifact/7Nwve8zEQ9y39s7tF5wECb; docs/piano-ricerca-catalogo.md, «Gettoni della misura e domande con le icone») ----------
// Il motore di db_serio (non si tocca) fa domande da catalogo («Per che impianto?», «Come si collega?») e risposte senza spiegazione. Qui, solo per
// come si mostrano: la domanda detta con parole da cantiere, un'icona e un colore per ogni risposta, una riga che spiega. Il valore che torna al motore
// (`v`) resta quello suo. Quello che qui non c'è si mostra com'è arrivato, con l'icona della domanda. Lo usa assets/js/26_banconista.js, solo quando
// disegna (i pezzi sono riuniti in ordine di numero: questo viene dopo, ma la prima ricerca arriva sempre dopo che tutto il file è stato letto).
// Icone «che fanno capire» (scelta dell'utente del 19/12/2026, proposta 1 del canvas https://claude.ai/artifact/SbMfxuTQy7LHxackKKSYAT): ogni icona
// disegna il pezzo sul tubo e l'attrezzo (le ganasce della pressatrice, la chiave sul dado, il cannello, l'anello da spingere…), non un simbolo astratto.
(function () {
  'use strict';

  // Le icone nuove: disegni su 32×32, a tratto (2), con le parti piene in `currentColor` (tenui con fill-opacity .18).
  const P = ' fill="currentColor" fill-opacity=".18"'; // parte tenue
  const I = {
    // Cosa ci passa dentro
    goccia: '<path d="M4 8.5v7"/><path d="M4 12h12a4 4 0 0 1 4 4v2" stroke-width="3.2"/><path d="M11 12V7M7.5 7h7"/><path d="M20 22.5c-1.6 2.2-2.6 3.4-2.6 4.8a2.6 2.6 0 0 0 5.2 0c0-1.4-1-2.6-2.6-4.8z" fill="currentColor"/>',
    fiamma: '<path d="M16 3c1.5 4.5 7 6.5 7 12.5a7 7 0 0 1-14 0c0-3.2 1.8-5.2 3-6.3.3 2.5 1.4 3.8 3 4.3.4-4.3-.6-7.5 1-10.5z"' + P + '/><path d="M8 27h16"/><path d="M11 30h10"/>',
    clima: '<rect x="3" y="5" width="26" height="11" rx="2.5"' + P + '/><path d="M7 12.5h18"/><path d="M9 20l-1.5 4.5M16 20v5M23 20l1.5 4.5"/>',
    scarico: '<path d="M3 7h26l-3.5 8h-19z"' + P + '/><path d="M16 15v5a3.5 3.5 0 0 0 7 0v-1h6"/><path d="M8 19v8M5 24l3 3 3-3"/>',
    condensa: '<rect x="7" y="3" width="16" height="19" rx="2"' + P + '/><path d="M11 8h8"/><path d="M15 22v3"/><path d="M15 27.3c-1 1.4-1.7 2.2-1.7 3a1.7 1.7 0 0 0 3.4 0c0-.8-.7-1.6-1.7-3z" fill="currentColor"/>',
    fumo: '<path d="M2 28l14-10 14 10"/><path d="M20 21V12h5v12.5"' + P + '/><path d="M21.5 9c-2-1.5 1-3-1-5M25.5 8c-1.5-1.2.8-2.4-.8-4"/>',
    aria: '<rect x="3" y="5" width="13" height="22" rx="2"' + P + '/><path d="M6 10h7M6 16h7M6 22h7"/><path d="M20 10h5a2.5 2.5 0 1 0-2.5-2.5M20 16h9M20 22h5a2.5 2.5 0 1 1-2.5 2.5"/>',
    sole: '<path d="M3 28l5-12h21l-5 12z"' + P + '/><path d="M15 16l-5 12M22 16l-5 12M5.5 22h21"/><circle cx="8" cy="7" r="3"/><path d="M8 1.5v1M13.5 7h-1M3.5 7h-1M11.9 3.1l-.7.7M4.1 3.1l.7.7"/>',
    vapore: '<rect x="3" y="24" width="26" height="5" rx="1"' + P + '/><path d="M10 20c-2.5-2 2.5-4 0-6s2.5-4 0-6M16 20c-2.5-2 2.5-4 0-6s2.5-4 0-6M22 20c-2.5-2 2.5-4 0-6s2.5-4 0-6"/>',
    // Come lo attacchi al tubo
    pressare: '<path d="M2 13h9M2 19h9"/><rect x="11" y="11" width="19" height="10" rx="2"' + P + '/><path d="M14.5 11v10M18.5 11v10"/><path d="M11 2h11v5l-2 2.5h-7L11 7z" fill="currentColor"/><path d="M11 30h11v-5l-2-2.5h-7L11 25z" fill="currentColor"/>',
    dado: '<path d="M2 14h8M2 20h8"/><rect x="10" y="11" width="8" height="12" rx="1"' + P + '/><path d="M12.7 11v12M15.3 11v12"/><rect x="18" y="13" width="12" height="8" rx="1"/><path d="M9 12V9a5 4 0 0 1 10 0v3"/><path d="M18 6l8-4.5" stroke-width="3"/>',
    filetto: '<rect x="18" y="9" width="12" height="14" rx="2"' + P + '/><path d="M2 12h16M2 20h16"/><path d="M6 12l2 8M10 12l2 8M14 12l2 8"/><path d="M4.5 6.5a7 3.5 0 0 1 11-1.5"/><path d="M15.8 2l-.4 3.3-3.2-.6"/>',
    cannello: '<path d="M2 17h11M2 23h11"/><rect x="13" y="15" width="17" height="10" rx="1.5"' + P + '/><path d="M2.5 3.5l7.5 5" stroke-width="3.2"/><path d="M10.5 8.5c2.8.3 4.8 2.3 5.3 5.3-2.8.1-4.9-1-6.4-3z" fill="currentColor"/><path d="M13 27.5v2"/>',
    innesto: '<rect x="18" y="11" width="12" height="12" rx="2"' + P + '/><rect x="15.5" y="9" width="3" height="16" rx="1.3" fill="currentColor"/><path d="M2 14h13.5M2 20h13.5"/><path d="M3 4.5h9M9 1.5l3 3-3 3"/>',
    cartella: '<path d="M2 13h18M2 19h18"/><path d="M20 13l7-5v16l-7-5"/><rect x="7" y="10" width="7" height="12" rx="1"' + P + '/>',
    flangia: '<path d="M2 13h9M2 19h9M21 13h9M21 19h9"/><rect x="11" y="5" width="4" height="22" rx="1"' + P + '/><rect x="17" y="5" width="4" height="22" rx="1"' + P + '/><path d="M8.5 8.5h15M8.5 23.5h15"/>',
    polifusione: '<path d="M2 12h9M2 20h9"/><rect x="21" y="10" width="9" height="12" rx="1.5"' + P + '/><rect x="13" y="7" width="6" height="18" rx="1" fill="currentColor"/><path d="M16 25v5"/><path d="M14 4.5c-.8-.8.8-1.6 0-2.5M18 4.5c-.8-.8.8-1.6 0-2.5"/>',
    elettrofusione: '<path d="M2 14h6M24 14h6M2 20h6M24 20h6"/><rect x="8" y="11" width="16" height="12" rx="2"' + P + '/><path d="M10.5 17l1.5-2.5 1.5 5 1.5-5 1.5 5 1.5-5 1.5 5 1.5-2.5" stroke-width="1.5"/><path d="M11 11V7M21 11V7M9.5 7h3M19.5 7h3"/><path d="M17 1.5l-2.2 3.5h2.6L15 8.5"/>',
    bicchiere: '<path d="M10 9h6l3 3h11v10H19l-3 3h-6z" fill="currentColor" fill-opacity=".18" stroke="none"/><path d="M30 12H19l-3-3h-6M30 22H19l-3 3h-6"/><path d="M2 12.5h15M2 21.5h15"/><circle cx="13" cy="10.6" r="1.3" fill="currentColor"/><circle cx="13" cy="23.4" r="1.3" fill="currentColor"/>',
    eurocono: '<path d="M2 13h9M2 19h9"/><path d="M11 12.5h5l4 2.5v2l-4 2.5h-5z"' + P + '/><rect x="18" y="9" width="6" height="14" rx="1"' + P + '/><rect x="24" y="3" width="6" height="26" rx="1.5"' + P + '/>',
    // Le uscite
    tee: '<path d="M3 9h26v8h-9v12h-8V17H3z"' + P + '/>',
    teeRidotto: '<path d="M3 9h26v8h-11.3v9h-3.4v-9H3z"' + P + '/>',
    teeFilettato: '<path d="M3 9h26v8h-9v12h-8V17H3z"' + P + '/><path d="M12 20.5l8 1.5M12 24l8 1.5"/>',
    // Il tubo (visto in sezione: parete sottile, a tre strati, spessa)
    tubo: '<ellipse cx="9" cy="16" rx="4" ry="7"' + P + '/><ellipse cx="9" cy="16" rx="2.6" ry="5"/><path d="M9 9h19M9 23h19M28 9a4 7 0 0 1 0 14"/>',
    tuboMulti: '<ellipse cx="9" cy="16" rx="4.4" ry="7.5"' + P + '/><ellipse cx="9" cy="16" rx="3.1" ry="5.4"/><ellipse cx="9" cy="16" rx="1.8" ry="3.3"/><path d="M9 8.5h19M9 23.5h19M28 8.5a4.4 7.5 0 0 1 0 15"/>',
    tuboPlastica: '<ellipse cx="9" cy="16" rx="4" ry="7" fill="currentColor" fill-opacity=".35"/><ellipse cx="9" cy="16" rx="1.6" ry="3" fill="#fff"/><path d="M9 9h19M9 23h19M28 9a4 7 0 0 1 0 14"/>',
    // Il filetto
    maschio: '<rect x="2" y="9" width="10" height="14" rx="1.5"' + P + '/><path d="M12 12h17M12 20h17M29 12v8"/><path d="M15 12l2 8M19 12l2 8M23 12l2 8"/>',
    femmina: '<rect x="2" y="7" width="27" height="18" rx="2"' + P + '/><path d="M29 11.5H14v9h15"/><path d="M17 11.5l2 9M21 11.5l2 9M25 11.5l2 9" stroke-width="1.5"/>',
    mf: '<path d="M11 12H2v8h9"/><path d="M4.5 12l1.5 8M8 12l1.5 8" stroke-width="1.5"/><rect x="11" y="8" width="19" height="16" rx="1.5"' + P + '/><path d="M30 12h-9v8h9"/><path d="M23 12l1.5 8M26.5 12l1.5 8" stroke-width="1.5"/>',
    ff: '<rect x="2" y="8" width="28" height="16" rx="1.5"' + P + '/><path d="M2 12h9v8H2M30 12h-9v8h9"/><path d="M4 12l1.5 8M7.5 12l1.5 8M23 12l1.5 8M26.5 12l1.5 8" stroke-width="1.5"/>',
    // L'angolo
    curva90: '<path d="M4 3h7v12a6 6 0 0 0 6 6h12v7H17A13 13 0 0 1 4 15z"' + P + '/>',
    curva45: '<path d="M5 2h7v11.5l15 9-3.6 6L5 17z"' + P + '/>',
    curva180: '<path d="M4 3h7v13a5 5 0 0 0 10 0V3h7v13a12 12 0 0 1-24 0z"' + P + '/>',
    // Le derivazioni del collettore
    coll4: '<rect x="2" y="6" width="28" height="7" rx="1.5"' + P + '/><path d="M7 13v9M13 13v9M19 13v9M25 13v9M5.5 22h3M11.5 22h3M17.5 22h3M23.5 22h3"/>',
    coll6: '<rect x="2" y="6" width="28" height="7" rx="1.5"' + P + '/><path d="M5.5 13v9M9.5 13v9M13.5 13v9M18.5 13v9M22.5 13v9M26.5 13v9"/>',
    coll8: '<rect x="2" y="6" width="28" height="7" rx="1.5"' + P + '/><path d="M4.5 13v9M7.9 13v9M11.3 13v9M14.7 13v9M18.1 13v9M21.5 13v9M24.9 13v9M28.3 13v9" stroke-width="1.6"/>',
    // Le icone di prima (un solo tracciato su 24×24): restano dove non c'è un disegno nuovo.
    vie: 'M12 21V11M12 11 5 4M12 11l7-7',
    materiale: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
    colore: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 2-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5zM7.5 11v.01M10 7v.01M15 7v.01',
    marca: 'M3 12V4h8l10 10-8 8zM7.5 7.5v.01',
    pezzo: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10',
    misura: 'M4 20 20 4M4 20h5M4 20v-5M20 4h-5M20 4v5',
    domanda: 'M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V14M12 18h.01',
    punto: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    tutti: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    campione: '', // solo il colore del riquadro (colore e finitura)
  };

  // I colori: fondo chiaro e segno scuro (contrasto almeno 4,5:1), presi dalla tavolozza del sito.
  const T = {
    blu: ['#e3edf7', '#245a8f'],
    acqua: ['#ddeff5', '#1d6a88'],
    gas: ['#fbe6da', '#ab4d24'],
    verde: ['#e3f3e6', '#297c3c'],
    viola: ['#eee8f7', '#6b4fa0'],
    grigio: ['#ebe7de', '#57554b'],
    // Colori e finiture veri, come campione (il riquadro è il colore del pezzo).
    bianco: ['linear-gradient(135deg,#ffffff,#e4e0d6)', '#57554b'],
    nero: ['#26241f', '#ffffff'],
    antracite: ['#4a4e53', '#ffffff'],
    cromato: ['linear-gradient(135deg,#ffffff,#b9c1c9 55%,#eef1f3)', '#57554b'],
    bronzo: ['linear-gradient(135deg,#c9a46a,#8c6a3c)', '#ffffff'],
    trasparente: ['linear-gradient(135deg,#f4f9fc,#d7e6ee)', '#1d6a88'],
  };

  // Le domande dette con parole da cantiere; `aiuto` vale solo se il motore non ne manda uno suo.
  const DOMANDE = {
    impianto: { testo: 'Cosa ci passa dentro?', aiuto: 'Così ti mostro solo i pezzi adatti a quell’impianto.', icona: 'goccia' },
    giunzione: { testo: 'Come lo attacchi al tubo?', aiuto: 'Dipende dall’attrezzo che usi.', icona: 'pressare' },
    forma: { testo: 'Le uscite sono tutte uguali?', aiuto: '', icona: 'tee' },
    tubo: { testo: 'Su che tubo va?', aiuto: '', icona: 'tubo' },
    pezzo: { testo: 'Quale di questi pezzi?', aiuto: '', icona: 'pezzo' },
    tipo: { testo: 'Di che tipo?', aiuto: '', icona: 'pezzo' },
    maschio_femmina: { testo: 'Filetto fuori o dentro?', aiuto: 'Maschio = filetto fuori, femmina = filetto dentro.', icona: 'maschio' },
    angolo: { testo: 'Che angolo fa?', aiuto: '', icona: 'curva90' },
    n_derivazioni: { testo: 'Quante uscite?', aiuto: '', icona: 'coll4' },
    vie: { testo: 'Quante vie?', aiuto: '', icona: 'vie' },
    materiale_gruppo: { testo: 'Di che materiale?', aiuto: '', icona: 'materiale' },
    marca: { testo: 'Che marca usi?', aiuto: 'Utile se hai già le pinze o i raccordi di una marca.', icona: 'marca' },
    lettura: { testo: 'Cosa intendi con questo numero?', aiuto: '', icona: 'misura' },
  };
  // L'icona delle domande che non hanno parole nuove (il testo resta quello del motore).
  const ICONA_DIM = { misura: 'misura', attacco: 'filetto', dn: 'misura', tubo_misura: 'tubo', finitura: 'colore', colore: 'colore', gamma: 'marca', lunghezza: 'misura', dimensioni: 'misura', corpo: 'curva90' };

  // Le risposte conosciute: [domanda, regola sul testo, icona, colore, spiegazione].
  const RISPOSTE = [
    ['impianto', /^acqua/i, 'goccia', 'acqua', 'sanitario e riscaldamento'],
    ['impianto', /^gas$/i, 'fiamma', 'gas', 'metano o GPL'],
    ['impianto', /condensa/i, 'condensa', 'grigio', 'lo scarico della caldaia'],
    ['impianto', /^scarico/i, 'scarico', 'grigio', 'acque di scarico'],
    ['impianto', /fumi|fumaria/i, 'fumo', 'grigio', 'canna fumaria, fumi della caldaia'],
    ['impianto', /aria compressa/i, 'aria', 'blu', 'impianti ad aria compressa'],
    ['impianto', /^aria/i, 'aria', 'blu', 'ventilazione e VMC'],
    ['impianto', /frigo|clima/i, 'clima', 'blu', 'condizionatori, gas refrigerante'],
    ['impianto', /solare/i, 'sole', 'gas', 'pannelli solari termici'],
    ['impianto', /vapore/i, 'vapore', 'grigio', ''],
    ['giunzione', /press/i, 'pressare', 'viola', 'serve la pressatrice'],
    ['giunzione', /stringer|compression|bicono/i, 'dado', 'blu', 'con la chiave: dado e ogiva'],
    ['giunzione', /filettat/i, 'filetto', 'blu', 'si avvita'],
    ['giunzione', /innest/i, 'innesto', 'verde', 'si spinge dentro, senza attrezzi'],
    ['giunzione', /saldar|brasar/i, 'cannello', 'gas', 'con cannello e lega'],
    ['giunzione', /pp-?r|polifusion/i, 'polifusione', 'gas', 'con il polifusore'],
    ['giunzione', /elettrofusion|testa a testa|^pe\b/i, 'elettrofusione', 'gas', 'con la saldatrice per polietilene'],
    ['giunzione', /flang/i, 'flangia', 'grigio', 'con flange e bulloni'],
    ['giunzione', /bicchier/i, 'bicchiere', 'verde', 'a bicchiere, con guarnizione'],
    ['giunzione', /cartell/i, 'cartella', 'blu', 'tubo svasato a cartella'],
    ['giunzione', /eurocon/i, 'eurocono', 'blu', 'per collettori e valvole'],
    ['forma', /^uguale/i, 'tee', 'blu', 'tutte della stessa misura'],
    ['forma', /ridott/i, 'teeRidotto', 'blu', 'un’uscita più piccola'],
    ['forma', /filettat/i, 'teeFilettato', 'viola', 'un’uscita filettata, per un rubinetto o un raccordo'],
    ['tubo', /multistrato/i, 'tuboMulti', 'blu', ''],
    ['tubo', /rame|cupronichel/i, 'tubo', 'gas', ''],
    ['tubo', /acciaio|inox|ferro|carbonio/i, 'tubo', 'grigio', ''],
    ['tubo', /pe-?x|polietilene|pp-?r|pvc|plastica/i, 'tuboPlastica', 'verde', ''],
    ['maschio_femmina', /^(maschio|m)\s*[/x-]?\s*(femmina|f)$|^(femmina|f)\s*[/x-]?\s*(maschio|m)$|^mf$/i, 'mf', 'viola', 'uno fuori, uno dentro'],
    ['maschio_femmina', /^(maschio|m)(\s*[/x-]?\s*(maschio|m))?$/i, 'maschio', 'blu', 'filetto fuori'],
    ['maschio_femmina', /^(femmina|f)\s*[/x-]?\s*(femmina|f)$/i, 'ff', 'gas', 'filetto dentro da tutte e due le parti'],
    ['maschio_femmina', /^(femmina|f)$/i, 'femmina', 'gas', 'filetto dentro'],
    ['angolo', /^45/, 'curva45', 'blu', ''],
    ['angolo', /^90/, 'curva90', 'blu', ''],
    ['angolo', /^180/, 'curva180', 'blu', 'a U'],
    ['n_derivazioni', /^[2-4]\b/, 'coll4', 'blu', ''],
    ['n_derivazioni', /^[5-6]\b/, 'coll6', 'blu', ''],
    ['n_derivazioni', /^([7-9]|\d\d)\b/, 'coll8', 'blu', ''],
    ['materiale_gruppo', /ottone|bronzo/i, 'materiale', 'gas', ''],
    ['materiale_gruppo', /acciaio|inox|ghisa|ferro|rame/i, 'materiale', 'grigio', ''],
    ['materiale_gruppo', /pp|pvc|pe\b|polietilene|polipropilene|abs|plastica/i, 'materiale', 'verde', ''],
    ['colore', /bianc/i, 'campione', 'bianco', ''],
    ['colore', /nero/i, 'campione', 'nero', ''],
    ['colore', /grigio|antracite/i, 'campione', 'antracite', ''],
    ['colore', /trasparent/i, 'campione', 'trasparente', ''],
    ['finitura', /bianc/i, 'campione', 'bianco', ''],
    ['finitura', /nero/i, 'campione', 'nero', ''],
    ['finitura', /cromat/i, 'campione', 'cromato', ''],
    ['finitura', /bronz/i, 'campione', 'bronzo', ''],
  ];

  // Il testo senza la parte fra parentesi («Acqua (sanitario, riscaldamento)» → «Acqua», «sanitario, riscaldamento»).
  function dividi(testo) {
    const t = String(testo || '').trim();
    const m = t.match(/^(.+?)\s*\((.+)\)\s*$/);
    return m ? { corto: m[1], tra: m[2] } : { corto: t, tra: '' };
  }

  // La domanda come si mostra: { testo, aiuto, icona } (aiuto del motore se c'è).
  function domanda(d) {
    const nostra = DOMANDE[d.dim];
    return {
      testo: nostra ? nostra.testo : d.testo,
      aiuto: d.aiuto || (nostra ? nostra.aiuto : ''),
      icona: I[(nostra && nostra.icona) || ICONA_DIM[d.dim] || 'punto'],
    };
  }

  // Una risposta come si mostra: { titolo, spiega, icona, fondo, segno }. `spiega` del motore (es. «Gamme: …») vince sulla nostra.
  function risposta(dim, testo, spiegaMotore) {
    const { corto, tra } = dividi(testo);
    const r = RISPOSTE.find((x) => x[0] === dim && x[1].test(corto));
    const nostra = DOMANDE[dim];
    const icona = I[r ? r[2] : (nostra && nostra.icona) || ICONA_DIM[dim] || 'punto'];
    const tinta = T[r ? r[3] : 'grigio'];
    return { titolo: corto, spiega: spiegaMotore || (r && r[4]) || tra, icona: icona, fondo: tinta[0], segno: tinta[1] };
  }

  // Un'icona come SVG (decorativa: aria-hidden). Le nuove sono disegni su 32×32 (cominciano con «<»); quelle di prima un tracciato su 24×24,
  // ingrandito allo stesso riquadro con il tratto ridotto in proporzione (lo spessore resta uguale). Un'icona vuota (campione di colore) non disegna nulla.
  function svg(icona, misura) {
    const m = misura || 24;
    if (!icona) return '';
    const dentro = icona.charAt(0) === '<' ? icona : '<path transform="scale(1.3333)" stroke-width="1.5" d="' + icona + '"/>';
    return '<svg viewBox="0 0 32 32" width="' + m + '" height="' + m + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + dentro + '</svg>';
  }

  window.BanconistaParole = { domanda: domanda, risposta: risposta, svg: svg, icone: I, tinte: T };
})();
