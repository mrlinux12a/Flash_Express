# Bozza: la ricerca col banconista sul telefono (fase 3)

Fase 3 di [docs/piano-ricerca-catalogo.md](../piano-ricerca-catalogo.md). `bozza.html` è una pagina **autonoma** con i dati veri di
`GET /api/ricerca` e `GET /api/prodotto/:id` ([docs/ricerca-dati-esempio.json](../ricerca-dati-esempio.json)) e le foto dell'app
(`public/img/prodotti/nuovo/`). Non tocca il sito.

## Come si guarda

- Server statico: voce `bozza-ricerca` di `.claude/launch.json` (porta 8090, solo `127.0.0.1`), poi
  `http://localhost:8090/docs/design-ricerca/bozza.html`. Col doppio clic sul file (file://) i dati e le foto possono non caricarsi
  (il browser pane non li carica).
- La striscia scura in alto **non fa parte del disegno**: salta da una schermata all'altra. Le schermate: ricerca vuota, mentre si
  scrive, prima domanda, «Altre…», dopo una e due risposte, «Non so», pochi pezzi, codice scritto, nessun risultato, motore spento,
  «Vedi tutti», scheda del prodotto.
- Si può anche usare: scrivere (`tee 16`, `pompa`, `raccordo gas 3/4 f`, `0802N404`, `canapa`), toccare le risposte, il tasto
  indietro (toglie l'ultima risposta o chiude la scheda), le foto e i nomi (aprono la scheda), lo stepper. I riquadri tratteggiati
  sono note della bozza.
- Se cambia l'esempio: `node scripts/verifica/ricerca_dati_esempio.js`, poi `node docs/design-ricerca/fai_dati.js` (rifà `dati.js`).

## Scelte della bozza (approvate dall'utente il 17/12/2026)

- Campo fisso in alto 48 px, testo 16 px, ✕ per svuotare; segnaposto subito, «Cerco…» dopo 300 ms.
- Risposte date: `‹` · «Acqua (sanitario, riscaldamento) · A pressare» · «Ricomincia», niente chip.
- La nota del motore si accorcia: «16» letto come «solo i pezzi con questa misura (62 …)» diventa «16» = misura;
  «gas» letto come «impianto: Gas» diventa «gas» = Gas.
- Domanda in una scheda bianca: titolo 18 px; ogni risposta è un pulsante a tutta larghezza (52 px, testo 16 px, numero dei
  **prodotti** a destra in grigio) con sotto la fila di massimo 8 foto da 64 px. «Altre…» (con quante sono) e «Non so / tutti» in
  fondo, grigi; le «Altre» aperte non hanno foto (il motore non ne manda).
- Sotto: «Pezzi adatti · N» con le righe; con le domande, «Vedi tutti i risultati della ricerca» porta all'elenco di sempre.
- Riga del prodotto: foto 72 px su bianco, nome su 2 righe, sotto la variante scelta (tocco = scheda) o il codice, prezzo + IVA e
  lo **stepper `− N +` del sito** (non «+ Aggiungi» come diceva il piano: la regola delle righe compatte del 16/10/2026 vieta
  «Aggiungi» nelle righe).
- Scheda: foglio dal basso, foto alta al massimo 280 px, nome e codice, variante nella tendina (la scelta vale subito), dati tecnici
  a due colonne, in basso stepper (parte da 1) e «Aggiungi · € prezzo cad.» alto 52 px.
- Motore spento: l'elenco di oggi, senza domande e senza avvisi.

**Dopo, nel sito (17/12/2026)**: le stesse schermate hanno preso lo stile in rilievo della home (proposta A «Rilievo morbido»): titolo della domanda
21 px, risposte alte 54 px con il gradino, conti nei pozzetti, foto sul palco con l'ombra a terra. Misure e comportamento qui sopra restano; i
pezzi nuovi sono in [docs/aspetto-grafico.md](../aspetto-grafico.md), «Home e ricerca in rilievo». La bozza in questa cartella non è stata rifatta.
