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
    // I pezzi («Quale di questi pezzi?», «Di che tipo?»): richiesta dell'utente del 19/12/2026, «ci sono domande senza icona, tipo valvola».
    // Le valvole e i rubinetti: il corpo sul tubo e quello che si tocca (leva, volantino, testa, molla…).
    valvolaSfera: '<path d="M2 16h6M2 22h6M24 16h6M24 22h6"/><rect x="8" y="12" width="16" height="14" rx="3"' + P + '/><circle cx="16" cy="19" r="3.5"/><path d="M16 12V7"/><path d="M11 6h17" stroke-width="3.2"/>',
    farfalla: '<path d="M2 16h6M2 22h6M24 16h6M24 22h6"/><rect x="8" y="12" width="16" height="14" rx="3"' + P + '/><path d="M16 12V8"/><path d="M3 4.5h26l-4 4.5H7z" fill="currentColor"/>',
    volantino: '<ellipse cx="16" cy="5.5" rx="8" ry="2.5"/><path d="M16 8v4M12 12h8v3h-8z"/><rect x="8" y="15" width="16" height="11" rx="3"' + P + '/><path d="M2 18h6M2 23h6M24 18h6M24 23h6"/>',
    cappuccio: '<path d="M2 16h6M2 22h6M24 16h6M24 22h6"/><rect x="8" y="12" width="16" height="14" rx="3"' + P + '/><rect x="11.5" y="3" width="9" height="9" rx="1.5" fill="currentColor"/>',
    sicurezza: '<path d="M13 30v-5M19 30v-5"/><rect x="8" y="15" width="15" height="10" rx="2"' + P + '/><path d="M23 17h7M23 23h7"/><path d="M11 15v-3h10v3"/><path d="M12.5 11.5l7-2-7-2 7-2-7-2" stroke-width="1.6"/>',
    ritegno: '<path d="M2 13h4M2 19h4M26 13h4M26 19h4"/><rect x="6" y="9" width="20" height="14" rx="3"' + P + '/><path d="M9.5 16h9M15.5 12.5l3.5 3.5-3.5 3.5"/><path d="M22 11.5v9" stroke-width="3"/>',
    termostatica: '<rect x="9" y="2" width="14" height="12" rx="3"' + P + '/><path d="M13 5v6M16 5v6M19 5v6"/><rect x="11" y="14" width="10" height="8" rx="1.5"/><path d="M2 16h9M2 20h9M14 22v8M18 22v8"/>',
    tre_vie: '<path d="M2 14h7M2 20h7M23 14h7M23 20h7M13 23.5V30M19 23.5V30"/><circle cx="16" cy="17" r="7"' + P + '/><path d="M16 10V6M12 5h8"/><path d="M12.5 17h7M16 17v3.5" stroke-width="1.6"/>',
    riduttore: '<path d="M2 16h5M2 22h5M25 16h5M25 22h5"/><rect x="7" y="13" width="18" height="12" rx="3"' + P + '/><path d="M9.5 13a6.5 6 0 0 1 13 0"/><path d="M16 7V3M14 3h4"/><path d="M16 15.5v6M13.5 19l2.5 2.5 2.5-2.5"/>',
    sfiato: '<path d="M13 30v-4M19 30v-4"/><rect x="9" y="12" width="14" height="14" rx="3"' + P + '/><path d="M13 12V9h6v3"/><path d="M16 7V2M14 4l2-2 2 2"/><circle cx="10.5" cy="5" r="1.3"/><circle cx="21.5" cy="4.5" r="1.3"/>',
    elettrovalvola: '<path d="M2 20h6M2 26h6M24 20h6M24 26h6"/><rect x="8" y="17" width="16" height="11" rx="3"' + P + '/><path d="M16 17v-3"/><rect x="8" y="2" width="16" height="12" rx="2"/><path d="M17.5 4.5l-3 4h3l-3 4"/>',
    rubinetto: '<path d="M2 13h7M2 19h7"/><rect x="9" y="11" width="12" height="10" rx="2"' + P + '/><path d="M15 11V7"/><path d="M10 6h10" stroke-width="3"/><path d="M21 12.5h4a3.5 3.5 0 0 1 3.5 3.5v6H23v-4h-2"/><path d="M25.8 25.5c-.8 1.1-1.3 1.7-1.3 2.4a1.3 1.3 0 0 0 2.6 0c0-.7-.5-1.3-1.3-2.4z" fill="currentColor"/>',
    diritta: '<path d="M2 15h6M2 21h6M24 15h6M24 21h6"/><rect x="8" y="12" width="16" height="12" rx="3"' + P + '/><path d="M16 12V8M12 7h8"/>',
    squadra: '<path d="M2 12h7M2 18h7M14 22v8M20 22v8"/><rect x="9" y="9" width="15" height="13" rx="3"' + P + '/><path d="M16.5 9V5M12.5 4h8"/>',
    vitone: '<rect x="12" y="2" width="8" height="5" rx="1"' + P + '/><path d="M16 7v3"/><path d="M10 10h12v6H10z"' + P + '/><path d="M12 16v12h8V16"/><path d="M12 19l8 1.5M12 22.5l8 1.5" stroke-width="1.5"/>',
    // I raccordi
    manicotto: '<path d="M2 12h7M2 20h7M23 12h7M23 20h7"/><rect x="9" y="9" width="14" height="14" rx="2"' + P + '/><path d="M16 11v10" stroke-dasharray="2 2"/>',
    riduzione: '<path d="M2 8h8M2 24h8M23 13h7M23 19h7"/><path d="M10 6h6l7 6v8l-7 6h-6z"' + P + '/>',
    raccordo: '<path d="M2 13h5M2 19h5M25 13h5M25 19h5"/><rect x="7" y="11" width="6" height="10" rx="1"' + P + '/><rect x="13" y="8" width="6" height="16" rx="1" fill="currentColor" fill-opacity=".35"/><path d="M13 12.5h6M13 19.5h6"/><rect x="19" y="11" width="6" height="10" rx="1"' + P + '/>',
    nipplo: '<path d="M3 12h9M3 20h9M20 12h9M20 20h9M3 12v8M29 12v8"/><path d="M5 12l1.5 8M8.5 12l1.5 8M22 12l1.5 8M25.5 12l1.5 8" stroke-width="1.5"/><rect x="12" y="8" width="8" height="16" rx="1"' + P + '/><path d="M12 12.5h8M12 19.5h8"/>',
    tappo: '<path d="M2 12h14M2 20h14"/><path d="M14 8h11a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H14z"' + P + '/>',
    croce: '<path d="M12 3h8v9h9v8h-9v9h-8v-9H3v-8h9z"' + P + '/>',
    braga: '<path d="M12 30V18l-7.5-7.5 5-5L16 12l6.5-6.5 5 5L20 18v12z"' + P + '/>',
    portagomma: '<path d="M2 12h8M2 20h8"/><rect x="10" y="9" width="6" height="14" rx="1"' + P + '/><path d="M16 11h2l4 2v-2l4 2v-2l4 2v6l-4 2v-2l-4 2v-2l-4 2h-2z"' + P + '/>',
    prolunga: '<rect x="2" y="10" width="28" height="12" rx="1.5"' + P + '/><path d="M6 10l2 12M10 10l2 12M14 10l2 12M18 10l2 12M22 10l2 12" stroke-width="1.5"/>',
    esagono: '<path d="M16 3l11.3 6.5v13L16 29 4.7 22.5v-13z"' + P + '/><circle cx="16" cy="16" r="5.5"/>',
    // Tubi, isolanti, canaline
    flessibile: '<rect x="2" y="10" width="6" height="12" rx="1"' + P + '/><rect x="24" y="10" width="6" height="12" rx="1"' + P + '/><path d="M8 12c1.3-2 2.7 2 4 0s2.7 2 4 0 2.7 2 4 0 2.7 2 4 0M8 20c1.3-2 2.7 2 4 0s2.7 2 4 0 2.7 2 4 0 2.7 2 4 0"/>',
    isolante: '<path fill-rule="evenodd" d="M16 3a13 13 0 1 0 0 26 13 13 0 1 0 0-26zm0 7.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 1 1 0-11z" fill="currentColor" fill-opacity=".3"/><circle cx="16" cy="16" r="13"/><circle cx="16" cy="16" r="5.5"/><circle cx="16" cy="16" r="3.5"/><path d="M10 8.5h.01M22 8.5h.01M7.5 18h.01M24.5 18h.01M16 25.5h.01" stroke-width="2.4"/>',
    canalina: '<path d="M3 12l6-6h20v14l-6 6H3z"' + P + '/><path d="M3 12h20v14M23 12l6-6"/>',
    // Fissaggi, guarnizioni, sigillanti
    collare: '<circle cx="16" cy="20" r="8.5"' + P + '/><circle cx="16" cy="20" r="5"/><path d="M16 11.5V2"/><path d="M14 4.5l4 1M14 7.5l4 1" stroke-width="1.5"/><path d="M7.5 20H3M24.5 20H29"/>',
    vite: '<path d="M10 4h12l-1 4H11z" fill="currentColor"/><path d="M12 8h8v18l-4 4-4-4z"' + P + '/><path d="M12 12l8 2M12 16l8 2M12 20l8 2" stroke-width="1.5"/>',
    staffa: '<path d="M5 3h6v18h18v6H5z"' + P + '/><path d="M8 8v.01M8 14v.01M17 24h.01M24 24h.01" stroke-width="2.6"/>',
    guarnizione: '<path fill-rule="evenodd" d="M16 4a12 12 0 1 0 0 24 12 12 0 1 0 0-24zm0 6a6 6 0 1 1 0 12 6 6 0 1 1 0-12z" fill="currentColor" fill-opacity=".18"/><circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="6"/>',
    tubetto: '<path d="M4 12h18v8H4z"' + P + '/><path d="M22 13.5l7 1.5v2l-7 1.5"/><path d="M8 12v8"/>',
    nastro: '<circle cx="13" cy="15" r="10"' + P + '/><circle cx="13" cy="15" r="4.5"/><path d="M13 25h16v-4"/>',
    flacone: '<path d="M13 3h6v4l3 3v17a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V10l3-3z"' + P + '/><path d="M10 16h12M10 23h12"/>',
    // Bagno, WC, scarico
    wc: '<path d="M5 4h7v10H5z"' + P + '/><path d="M4 14h22c0 4.5-3 7.5-7 8l1 7H11l1-6.5C7 21.5 4 18.5 4 14z"' + P + '/>',
    cassetta: '<rect x="4" y="4" width="24" height="20" rx="2"' + P + '/><path d="M4 11h24" stroke-dasharray="2 2.5"/><circle cx="21" cy="16" r="3"/><path d="M21 13V8h-5"/><path d="M10 24v5h4v-5"/>',
    placca: '<rect x="5" y="3" width="22" height="26" rx="3"' + P + '/><rect x="9" y="9" width="6" height="14" rx="1.5"/><rect x="17" y="9" width="6" height="14" rx="1.5"/>',
    sifone: '<path d="M9 3v13.5a6.5 6.5 0 0 0 13 0V14a3 3 0 0 1 3-3h5" stroke-width="3.6"/><path d="M4 3h10"/>',
    piletta: '<circle cx="16" cy="16" r="12"' + P + '/><circle cx="16" cy="16" r="7"/><path d="M11 13h10M9.5 16h13M11 19h10" stroke-width="1.5"/>',
    doccia: '<path d="M2 4h12a6 6 0 0 1 6 6v1"/><path d="M12 15a8 4 0 0 1 16 0z"' + P + '/><path d="M14 19l-1 3M20 19v3M26 19l1 3M16.5 25l-.7 3M23.5 25l.7 3"/>',
    miscelatore: '<path d="M7 29h14"/><path d="M9 29V14a5 5 0 0 1 10 0v15"' + P + '/><path d="M19 17h6a3 3 0 0 1 3 3v1" stroke-width="3"/><path d="M14 9l10-5" stroke-width="3"/>',
    lavabo: '<path d="M3 13h26c0 7-5 11-13 11S3 20 3 13z"' + P + '/><path d="M16 24v6M11 30h10"/><path d="M16 13V8a2 2 0 0 1 2-2h3"/>',
    // Pompe, strumenti, riscaldamento
    pompa: '<path d="M2 21h5M2 27h5M25 21h5M25 27h5"/><rect x="7" y="18" width="18" height="12" rx="3"' + P + '/><rect x="10" y="3" width="12" height="15" rx="2"/><path d="M13 7h6M13 10.5h6M13 14h6" stroke-width="1.5"/>',
    pompaSommersa: '<path d="M2 8c2-1.5 4 1.5 6 0s3 1 5 0M19 8c2 1 3-1.5 5 0s4 1.5 6 0"/><rect x="11" y="12" width="10" height="17" rx="3"' + P + '/><path d="M16 12V3M11 17h10M11 22h10"/>',
    manometro: '<circle cx="16" cy="13" r="11"' + P + '/><path d="M16 13l5-5"/><circle cx="16" cy="13" r="1.6" fill="currentColor"/><path d="M8.5 16h.01M10 9h.01M16 6.5h.01M22 9h.01" stroke-width="2.4"/><path d="M14 24v6h4v-6"/>',
    termometro: '<path d="M13 19.5V6a3 3 0 0 1 6 0v13.5a6 6 0 1 1-6 0z"' + P + '/><path d="M16 9v13"/><circle cx="16" cy="24" r="2.5" fill="currentColor"/><path d="M22 8h3M22 12h3M22 16h3"/>',
    termostato: '<rect x="4" y="5" width="24" height="22" rx="4"' + P + '/><circle cx="16" cy="18" r="5"/><path d="M16 15v3"/><path d="M10 10h12"/>',
    espansione: '<rect x="6" y="3" width="20" height="22" rx="10"' + P + '/><path d="M6 14h20" stroke-dasharray="2 2"/><path d="M14 25v5h4v-5"/>',
    filtro: '<path d="M2 6h28" stroke-width="3"/><path d="M8 8h16v18a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z"' + P + '/><path d="M12 12v13M16 12v13M20 12v13" stroke-width="1.5"/>',
    radiatore: '<rect x="3" y="6" width="26" height="20" rx="2"' + P + '/><path d="M9.5 6v20M16 6v20M22.5 6v20"/><path d="M7 26v3M25 26v3"/>',
    contatore: '<path d="M2 22h6M2 28h6M24 22h6M24 28h6"/><rect x="8" y="4" width="16" height="26" rx="3"' + P + '/><rect x="11" y="8" width="10" height="5" rx="1"/><path d="M13 18h.01M16 18h.01M19 18h.01" stroke-width="2.4"/>',
    fulmine: '<path d="M18 2L7 18h8l-2 12 12-17h-8z"' + P + '/>',
    // Aria, clima, attrezzi
    griglia: '<rect x="3" y="5" width="26" height="22" rx="2"' + P + '/><path d="M7 10h18M7 14h18M7 18h18M7 22h18"/>',
    unitaEsterna: '<rect x="3" y="5" width="26" height="19" rx="2"' + P + '/><circle cx="12" cy="14.5" r="6"/><path d="M12 8.5v12M6 14.5h12" stroke-width="1.5"/><path d="M22 9h3M22 13h3M22 17h3"/><path d="M7 24v4M25 24v4"/>',
    chiave: '<path d="M21 3a7 7 0 0 0-6.5 9.5L3.5 23.5a2.8 2.8 0 0 0 4 4l11-11A7 7 0 0 0 28 10l-4 1.5-3.5-3.5L22 4z"' + P + '/>',
    // Dove si monta (installazione)
    parete: '<path d="M4 3v26"/><path d="M4 7L2 9M4 13l-2 2M4 19l-2 2M4 25l-2 2" stroke-width="1.5"/><rect x="8" y="9" width="18" height="14" rx="2"' + P + '/>',
    soffitto: '<path d="M3 4h26"/><path d="M7 4L5 2M13 4l-2-2M19 4l-2-2M25 4l-2-2" stroke-width="1.5"/><rect x="8" y="8" width="16" height="10" rx="2"' + P + '/><path d="M11 22l-1 3M16 22v3M21 22l1 3"/>',
    incasso: '<rect x="3" y="3" width="26" height="26" rx="2"' + P + '/><rect x="9" y="9" width="14" height="14" rx="1.5" fill="#fff"/>',
    pavimento: '<path d="M3 26h26"/><path d="M7 26l-2 3M13 26l-2 3M19 26l-2 3M25 26l-2 3" stroke-width="1.5"/><rect x="8" y="10" width="16" height="16" rx="2"' + P + '/>',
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
    rosso: ['#c8382c', '#ffffff'],
    giallo: ['#f2c94c', '#57554b'],
    bluCampione: ['#2f6db3', '#ffffff'],
    verdeCampione: ['#3c8c4a', '#ffffff'],
    avorio: ['#f3ead3', '#57554b'],
    marrone: ['#7a5232', '#ffffff'],
    rame: ['linear-gradient(135deg,#e0a477,#a9603a)', '#ffffff'],
    zincato: ['linear-gradient(135deg,#e8ecef,#aab3ba 55%,#dfe4e8)', '#57554b'],
    alluminio: ['linear-gradient(135deg,#eceeef,#c3c7ca)', '#57554b'],
    champagne: ['linear-gradient(135deg,#efe2c4,#c9b58a)', '#57554b'],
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
    vie: { testo: 'Quante vie?', aiuto: '', icona: 'tre_vie' },
    materiale_gruppo: { testo: 'Di che materiale?', aiuto: '', icona: 'materiale' },
    marca: { testo: 'Che marca usi?', aiuto: 'Utile se hai già le pinze o i raccordi di una marca.', icona: 'marca' },
    lettura: { testo: 'Cosa intendi con questo numero?', aiuto: '', icona: 'misura' },
  };
  // L'icona delle domande che non hanno parole nuove (il testo resta quello del motore).
  const ICONA_DIM = {
    misura: 'misura', attacco: 'filetto', filettatura: 'filetto', dn: 'misura', tubo_misura: 'tubo', finitura: 'colore', colore: 'colore', gamma: 'marca',
    lunghezza: 'misura', dimensioni: 'misura', corpo: 'squadra', pn: 'manometro', scala: 'manometro', tensione: 'fulmine', potenza: 'fulmine',
    comando: 'valvolaSfera', installazione: 'parete',
  };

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
    ['colore', /rosso/i, 'campione', 'rosso', ''],
    ['colore', /giall/i, 'campione', 'giallo', ''],
    ['colore', /blu|azzurr/i, 'campione', 'bluCampione', ''],
    ['colore', /verde/i, 'campione', 'verdeCampione', ''],
    ['colore', /avorio|ral 9001/i, 'campione', 'avorio', ''],
    ['colore', /marrone/i, 'campione', 'marrone', ''],
    ['colore', /rame/i, 'campione', 'rame', ''],
    ['finitura', /bianc/i, 'campione', 'bianco', ''],
    ['finitura', /nero/i, 'campione', 'nero', ''],
    ['finitura', /crom|nichel/i, 'campione', 'cromato', ''],
    ['finitura', /bronz/i, 'campione', 'bronzo', ''],
    ['finitura', /zincat/i, 'campione', 'zincato', ''],
    ['finitura', /giall/i, 'campione', 'giallo', ''],
    ['finitura', /allumin|spazzolat|satinat/i, 'campione', 'alluminio', ''],
    ['finitura', /champagne|oro/i, 'campione', 'champagne', ''],
    // Quante vie, il corpo della valvola, il comando, dove si monta.
    ['vie', /^2\s*[/-]\s*3/, 'tee', 'blu', ''],
    ['vie', /^1\b/, 'tappo', 'blu', ''],
    ['vie', /^2\b/, 'diritta', 'blu', ''],
    ['vie', /^3\b/, 'tre_vie', 'blu', ''],
    ['vie', /^([4-9]|\d\d)\b/, 'croce', 'blu', ''],
    ['corpo', /diritt/i, 'diritta', 'blu', 'il tubo entra ed esce in linea'],
    ['corpo', /squadra/i, 'squadra', 'blu', 'il tubo gira di 90°'],
    ['comando', /farfalla/i, 'farfalla', 'blu', ''],
    ['comando', /volantino|meccanico/i, 'volantino', 'blu', ''],
    ['comando', /cappuccio|presa stradale/i, 'cappuccio', 'grigio', ''],
    ['comando', /normalmente|on-off|proporzional|punti|elettric|motore/i, 'elettrovalvola', 'gas', ''],
    ['comando', /leva|maniglia/i, 'valvolaSfera', 'blu', ''],
    ['installazione', /incass|cartongesso/i, 'incasso', 'grigio', ''],
    ['installazione', /soffitto/i, 'soffitto', 'grigio', ''],
    ['installazione', /pavimento|terra|appoggio/i, 'pavimento', 'grigio', ''],
    ['installazione', /canale/i, 'griglia', 'blu', ''],
    ['installazione', /parete|muro/i, 'parete', 'grigio', ''],
  ];

  // I pezzi: [regola sul nome, icona, colore], vale la prima che combacia (per «Quale di questi pezzi?» e «Di che tipo?»). L'ordine conta:
  // prima i nomi che dicono a cosa serve il pezzo («Griglia per canalina doccia» è della doccia, «Pompa scarico condensa» è una pompa,
  // «Miscelatore termostatico» è una valvola a tre vie), poi i pezzi da soli. Quello che non combacia prende l'icona della sua categoria (MACRO).
  const PEZZI = [
    [/pressatrice|pinza|inserto per pressatrice/i, 'pressare', 'grigio'],
    [/saldatrice|elettrofusion/i, 'elettrofusione', 'grigio'],
    [/cannello/i, 'cannello', 'gas'],
    [/matrice|polifusor/i, 'polifusione', 'grigio'],
    [/chiave|tagliatubi|curvatubi|cartellatrice|calibratore|raschiatubo|smussatore|allargatubi|espansore|fresa|\bpunta\b|valigetta|toglivalvole|estrattore|\bdima\b|sturatore|disotturatore|attrezz|utensil/i, 'chiave', 'grigio'],
    [/doccia|doccetta|soffione/i, 'doccia', 'acqua'],
    [/\bsifone|colonna di scarico/i, 'sifone', 'verde'],
    [/piletta|pozzetto|chiusino|imbuto/i, 'piletta', 'verde'],
    [/miscelatore termostatico|antilegionella|miscelatric|deviatric|valvola di zona|tre vie|3 vie|gruppo di rilancio|gruppo di regolazione|satellite|modulo d.utenza|kit di distribuzione/i, 'tre_vie', 'gas'],
    [/termostatic|detentore|monotubo|bitubo|kit raccordi per radiatore/i, 'termostatica', 'gas'],
    [/vitone|cartuccia per miscelatore/i, 'vitone', 'acqua'],
    [/miscelatore|\baeratore|rubinetto elettronico|canna per rubinetto|curvetta sottolavabo/i, 'miscelatore', 'acqua'],
    [/placca|pulsante|cornice|leva di scarico|comando orinatoio/i, 'placca', 'verde'],
    [/cassetta di scarico|per cassetta|galleggiante per cassetta|valvola di scarico wc|campana di scarico/i, 'cassetta', 'verde'],
    [/\bwc\b|orinatoio|sanitari|tubo di cacciata/i, 'wc', 'verde'],
    [/lavabo|lavello|bidet|mobile bagno|specchio|vasca|lavatoio|accessorio bagno/i, 'lavabo', 'verde'],
    [/unit[aà] esterna/i, 'unitaEsterna', 'blu'],
    [/climatizzator|condizionator|split/i, 'clima', 'blu'],
    [/canalina|terminale per canalina/i, 'canalina', 'blu'],
    [/plenum|bocchett(?!one)|griglia|diffusor|serrand|microforato|\bvmc\b|barriera d.aria|silenziator|valvola di ventilazione|recuperatore/i, 'griglia', 'blu'],
    [/manometr|vacuometr|pressostato|flussometro|flussostato|presa di pressione|cercafughe|misuratore/i, 'manometro', 'viola'],
    [/termometr|termoigrometr|sonda/i, 'termometro', 'gas'],
    [/contatore/i, 'contatore', 'viola'],
    [/elettric|\bcavo\b|termocoppia|inverter|sensore|elettronica|alimentatore|batteria|bobina|interfaccia|modulo di comunicazione|rivelatore|resistenza/i, 'fulmine', 'gas'],
    [/canna fumaria|\bfumi\b|comignolo/i, 'fumo', 'grigio'],
    [/sommers|sommergibil|sollevamento/i, 'pompaSommersa', 'acqua'],
    [/pompa|circolatore|pressurizzazione|esybox/i, 'pompa', 'acqua'],
    [/\bcondensa/i, 'condensa', 'grigio'],
    [/termostato|cronotermostato|centralina|kit comandi|regolatore climatico/i, 'termostato', 'gas'],
    [/elettrovalvola|attuatore|servocomando|servomotore|elettrotermic/i, 'elettrovalvola', 'gas'],
    [/vaso di espansione|ammortizzatore/i, 'espansione', 'gas'],
    [/filtro|defangatore|addolcitore|dosator|cartuccia|contenitore|kit di analisi|anticalcare|salvacaldaia/i, 'filtro', 'acqua'],
    [/disaerator|sfogo aria|sfiato|separatore|aerazione|jolly/i, 'sfiato', 'blu'],
    [/riduttore manuale/i, 'volantino', 'blu'],
    [/riduttore di pressione|regolatore di (pressione|portata|flusso)|stabilizzatore|riduttore di flusso|bilanciamento|valvola di regolazione|riempimento/i, 'riduttore', 'blu'],
    [/sicurezza|intercettazione combustibile|scarico termico/i, 'sicurezza', 'gas'],
    [/ritegno|antiriflusso|valvola di fondo|disconnettore/i, 'ritegno', 'blu'],
    [/farfalla/i, 'farfalla', 'blu'],
    [/saracinesca|valvola manuale|volantino|manopola|intercettazione|valvola anticondensa/i, 'volantino', 'blu'],
    [/a sfera|\bleva\b|maniglia/i, 'valvolaSfera', 'blu'],
    [/rubinett/i, 'rubinetto', 'blu'],
    [/valvol/i, 'diritta', 'blu'],
    [/isolant|coibent|guscio|gusci|lastra|anticondensa/i, 'isolante', 'verde'],
    [/radiator|scaldasalviette|radiante/i, 'radiatore', 'gas'],
    [/flessibil|tubetto|tubo per lavatrice|corrugat|cannuccia/i, 'flessibile', 'acqua'],
    [/sorpasso/i, 'curva180', 'viola'],
    [/curva|gomito|curvetta|stacco a sella|presa acqua/i, 'curva90', 'viola'],
    [/croce/i, 'croce', 'viola'],
    [/\btee?\b|derivazione|a sella/i, 'tee', 'viola'],
    [/braga|raccordo a y/i, 'braga', 'viola'],
    [/riduzion|eccentrico/i, 'riduzione', 'viola'],
    [/vite prolungata|tronchetto/i, 'prolunga', 'viola'],
    [/collare di fissaggio/i, 'collare', 'grigio'],
    [/barra filettata|tassell|\bvit[ei]\b|fissaggio|ancorant/i, 'vite', 'grigio'],
    [/manicotto|giunto|fascia di riparazione|compensatore|canotto/i, 'manicotto', 'viola'],
    [/nipplo|spina filettata|barilotto/i, 'nipplo', 'viola'],
    [/tappo|cappuccio|calotta|coperchio/i, 'tappo', 'viola'],
    [/flang|bocchello/i, 'flangia', 'viola'],
    [/collettor/i, 'coll4', 'viola'],
    [/portagomma|attacco rapido/i, 'portagomma', 'viola'],
    [/prolunga|tronchetto|codolo/i, 'prolunga', 'viola'],
    [/rosetta|rosone|anello|guarnizion|o-ring/i, 'guarnizione', 'grigio'],
    [/dado|ghiera|ogiva/i, 'esagono', 'viola'],
    [/a pressare/i, 'pressare', 'viola'],
    [/bicono|compressione|meccanico/i, 'dado', 'viola'],
    [/innesto/i, 'innesto', 'verde'],
    [/raccord|adattatore|bocchettone|scarpetta|attacco/i, 'raccordo', 'viola'],
    [/collar|fascett|cavallotto|graffetta|\bclip\b|fissatubo|morsetto|bandella/i, 'collare', 'grigio'],
    [/staffa|mensola|supporto|telaio|profilo|piastra|connettore per profilati|distanziatore/i, 'staffa', 'grigio'],
    [/nastro|teflon|canapa/i, 'nastro', 'grigio'],
    [/silicone|sigillant|adesivo|colla|mastice|pasta/i, 'tubetto', 'grigio'],
    [/igienizzant|detergent|pulitore|inibitore|additivo|disincrostant|protettiv|liquido|antigelo|lavaggio|bombola|integratore/i, 'flacone', 'acqua'],
    [/tub[oi]\b|pluviale/i, 'tubo', 'acqua'],
  ];
  // L'icona della categoria del pezzo (macro del catalogo), per i pezzi che nessuna regola riconosce.
  const MACRO = {
    'Raccordi': ['raccordo', 'viola'], 'Aria e ventilazione': ['griglia', 'blu'], 'Valvole e rubinetti': ['diritta', 'blu'],
    'Riscaldamento e centrale termica': ['radiatore', 'gas'], 'Fissaggi e staffaggi': ['staffa', 'grigio'], 'WC, cassette e placche': ['wc', 'verde'],
    'Scarico': ['sifone', 'verde'], 'Bagno e rubinetteria sanitaria': ['miscelatore', 'acqua'], 'Tubi e flessibili': ['tubo', 'acqua'],
    'Pompe': ['pompa', 'acqua'], 'Climatizzazione e refrigerazione': ['clima', 'blu'], 'Attrezzi e utensili': ['chiave', 'grigio'],
    'Trattamento acqua': ['filtro', 'acqua'], 'Guarnizioni, sigillanti e antincendio': ['guarnizione', 'grigio'], 'Isolamento': ['isolante', 'verde'],
    'Strumenti, controllo ed elettrico': ['manometro', 'viola'], 'Canne fumarie e fumi': ['fumo', 'grigio'], 'Gas': ['fiamma', 'gas'],
  };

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

  // Il pezzo come icona: [icona, colore] dalla prima regola di PEZZI che combacia col nome, se no dalla categoria (`macro`), se no null.
  function pezzo(testo, macro) {
    const p = PEZZI.find((x) => x[0].test(testo));
    if (p) return [p[1], p[2]];
    return MACRO[macro] || null;
  }

  // Una risposta come si mostra: { titolo, spiega, icona, fondo, segno }. `spiega` del motore (es. «Gamme: …») vince sulla nostra.
  // `macro` (facoltativa) è la categoria del catalogo del primo articolo della risposta: serve ai pezzi che nessuna regola riconosce.
  const macroVista = {}; // dim|testo -> categoria vista disegnando le righe: serve ai passi del percorso, che la categoria non l'hanno
  function risposta(dim, testo, spiegaMotore, macro) {
    const { corto, tra } = dividi(testo);
    if (macro) macroVista[dim + '|' + testo] = macro;
    else macro = macroVista[dim + '|' + testo];
    let r = RISPOSTE.find((x) => x[0] === dim && x[1].test(corto));
    if (!r && (dim === 'pezzo' || dim === 'tipo')) {
      const p = pezzo(String(testo || ''), macro);
      if (p) r = [dim, null, p[0], p[1], ''];
    }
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
