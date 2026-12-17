# Prompt: artefatto con le proposte per l'area dei corrieri

Da incollare in una sessione di Claude Code aperta nella cartella del progetto (preparato il 15/12/2026). Fa solo un'anteprima: un canvas «Design» privato con le schermate del corriere prima e dopo, le varianti e un prototipo cliccabile. Il codice del progetto non cambia. Il testo fra parentesi quadre è un'ipotesi: correggilo prima di inviarlo, se serve. I punti deboli elencati sono quelli visti nel codice il 15/12/2026; il prompt chiede comunque di verificarli.

---

```
Crea un artefatto con le tue proposte per migliorare l'area del corriere di Flash Delivery (la web app su /corriere), partendo da come la usa davvero un corriere durante il turno. Obiettivo: in ogni momento del giro le informazioni più importanti si vedono per prime, si capiscono in 2 secondi, e le azioni stanno dove arriva il pollice. È solo un'anteprima: non modificare viste, CSS, JS, rotte, test né database. Quali proposte realizzare lo decido io alla fine.

CHI LO USA
- Corrieri a Genova, col telefono in mano o sul supporto, spesso all'aperto e al sole, di fretta, a volte coi guanti, con una mano sola e la rete che va e viene. Mezzo: [scooter, auto o furgone: non lo sappiamo, pensa a tutti e tre].
- Guadagnano 2,50 € per consegna completata; una consegna alla volta; vince il primo che accetta.
- Usano il sito dal browser del telefono o aggiunto alla schermata Home: le schede Richieste · In corso · Storico · Profilo stanno in una barra in basso. La versione da computer non serve.

PRIMA DI DISEGNARE, STUDIA COM'È OGGI (verifica nel codice, non fidarti di questo riassunto; non serve avviare il server)
- docs/piano-corrieri-web.md («Fase 2» e «Restyling Rilievo»), docs/app-corrieri.md («Scelte esplicite dell'utente», «Il ciclo di una consegna», «Da fare / punti aperti»), docs/ditte-e-filiali.md («RITIRO PROVVISORIO»).
- Le schermate: views/corriere/*.ejs e views/partials/corriere/*.ejs. Lo stile: assets/css/23_corriere.css. Il comportamento: assets/js/16_corriere.js (posizione, «Ispeziona», elenco riletto ogni 8 s, «+n», cursore da trascinare).
- I dati di ogni schermata: src/logica/corrieri/consegne.js (schedaRichiesta, dettaglioRichiesta, consegnaJson, riepilogo, storico), guadagni.js, avvisi.js (il testo della notifica), src/logica/ordini/tappe.js.

Il giro di oggi: accende «Sei disponibile» → dà la posizione (serve per i tempi e per accettare) → le richieste arrivano con la notifica, il «+n» sul menu e l'elenco che si rilegge → ogni scheda mostra «Nuova · da N min», il tempo totale in grande, i km, il ritiro (ditta e «Ritiro · filiale») e la consegna (zona) → «Ispeziona» apre i dettagli dentro la scheda, «Accetta» prende la consegna → «In corso», fase 1: i due passi, la strada col furgone, «Ordine #N, dillo al banco», il banco con indirizzo e orari, tre numeri (minuti, km, arrivo), Apri in Maps, Chiama il banco, «Scorri: materiale ritirato» → fase 2: installatore, indirizzo, nota, tre numeri, Maps, Chiama il cliente, «Scorri: consegna fatta» → «Consegna completata» con + € 2,50, orari, tempo e km → lo Storico diviso per giorno e i guadagni nel Profilo.

Punti deboli che ho già visto (controllali e cercane altri):
1. La «zona» della consegna è la città (zonaDaIndirizzo prende quello che viene dopo il CAP): a Genova ogni scheda dice «Genova», e quello che distingue una richiesta dall'altra (via, quartiere, CAP) non si vede.
2. Oggi c'è un solo banco, Borea (filiali Fegino e Staglieno), e col ritiro provvisorio (verifica che sia ancora attivo) tutte e due ritirano all'Enoteca Squillari, Via Antonio Cantore 266r: «BOREA» su ogni scheda non aiuta a scegliere, e il titolo dice Borea mentre il posto dove andare è l'enoteca.
3. Non si vede fra quanto scade la richiesta (requests.scade_il; al corriere dovrebbe restare la parte della finestra di 10 minuti che il banco non ha usato: verifica). «da 2 min» dice da quanto tempo c'è, non quanto è urgente.
4. Sulla scheda mancano il guadagno e quanto materiale c'è. Articoli e quantità stanno in request_items e order_items; peso e volume non esistono, e i «pezzi» sono la somma delle quantità (200 viti fanno 200 pezzi).
5. Il tempo totale somma «da me al banco» e «dal banco al cantiere»: la divisione si vede solo aprendo «Ispeziona».
6. In «In corso» la strada decorativa (112 px) e i passi spingono giù indirizzo e pulsanti; l'orario di arrivo promesso all'installatore è uno di tre numeri tutti uguali; la nota del cantiere (spesso le istruzioni per entrare) è una riga piccola; «chiude alle» del banco è testo grigio anche quando il banco chiude fra dieci minuti.
7. Lo stato del turno (disponibile o no, posizione, avvisi, rete) si vede poco, e i guadagni di oggi stanno solo nel Profilo.
8. La notifica dice «Ritiro da {banco}»: con un banco solo non aiuta a decidere.
9. Se qualcosa va storto (banco chiuso, cliente che non risponde, materiale che non torna) c'è solo la frase «chiama il banco o il cliente»: non si può segnalare un problema né rinunciare a una consegna. Si può proporre, ma come decisione da prendere.

COSA DEVE CONTENERE
Un canvas «Design» intitolato «Flash Delivery · corrieri: proposte», con le tavole del telefono a 390×844, tutto in italiano semplice, diviso in pagine; si apre su «In breve».
1. «In breve»: le cinque proposte che contano di più, ognuna con un piccolo prima e dopo.
2. «Percorso»: il giro del corriere per fasi (inizio turno, attesa, scelta, verso il banco, al banco, verso il cantiere, al cantiere, fine e guadagni). Per ogni fase: la domanda che si fa il corriere («Mi conviene?», «Dove vado?», «Cosa dico al banco?», «Come entro?», «Quanto ho fatto oggi?»…), le informazioni che servono in ordine di importanza (P1 si vede subito, P2 con un tocco, P3 altrove o mai), cosa mostra oggi l'app e cosa manca.
3. Una pagina per schermata: «Richieste» (elenco e scheda aperta con «Ispeziona»), «Verso il banco» (fase 1), «Verso il cantiere» (fase 2), «Fine e guadagni» (Consegna completata, Storico, Profilo). In ognuna la tavola PRIMA, fedele alle viste di oggi e con le stesse parole, accanto alla tavola DOPO. Per la scheda della richiesta e per «Verso il banco» due DOPO (A e B) affiancati, con due idee diverse di cosa mettere al centro. Accanto a ogni gruppo una nota con i cambi numerati, il perché in una riga ciascuno, e una riga di verifica: cosa si vede senza scorrere e quanti tocchi servono per chiamare, aprire la strada e confermare.
4. Nella pagina della loro schermata, solo nel DOPO (anche più stati in una tavola), gli stati che contano: offline; disponibile senza richieste; posizione negata; richiesta che sta per scadere; richiesta presa da un altro mentre la guardi; banco che chiude fra poco; in ritardo sull'arrivo promesso; consegna annullata dal banco; senza rete. In «Richieste» anche la notifica sulla schermata di blocco (prima e dopo) e il «+n» sul menu.
5. «Prototipo»: le tavole DOPO collegate in un giro cliccabile, da «Sei offline» a «Consegna completata», con Accetta e i due cursori.
6. «Piano»: una tabella con ogni proposta: quanto aiuta il corriere, quanto lavoro chiede, se bastano vista, CSS e JS o serve un dato nuovo dal server (quale, e da dove: per esempio scade_il o gli articoli della richiesta) e i file da toccare. Sotto, le scelte che restano come sono e le domande per me.

REGOLE
- Lo stile è quello del codice, «Rilievo» in verde acqua #17b897, scelto da me il 12/12/2026: colori, raggi, ombre, font (Source Sans 3 per il testo, Sora per i numeri) e icone (le stesse svg del sito) da assets/css/23_corriere.css e dalle viste. Non usare un altro design system e non cambiare stile; puoi aggiungere colori di stato (attenzione, urgente) che stiano bene col verde acqua. Solo tema chiaro. Riferimento visivo facoltativo: l'anteprima da cui è nato lo stile, https://claude.ai/artifact/KBhegkQZSwnxhn3M2wce31 (variante A).
- Restano come sono: si accetta dalla scheda senza ispezionare; «Ispeziona» apre i dettagli dentro la scheda, senza cambiare pagina; il «+1 / +n» sulla voce «Richieste» del menu, senza card fluttuanti; 2,50 € a consegna; una consegna alla volta; la posizione è obbligatoria, si legge solo quando serve, senza tracciamento né mappa in tempo reale; «Consegna completata» senza foto né codici; solo la web app, non l'app in mobile/.
- Dati verosimili e uguali in tutte le tavole: ritiro di Borea Fegino o Staglieno all'Enoteca Squillari, Via Antonio Cantore 266r, 16149 Genova; cantieri in vie vere di Genova con quartiere e CAP giusti; installatori e note inventati ma credibili; minuti, km e orari plausibili per Genova. Niente testo finto né numeri a caso.
- Leggibilità: informazioni P1 e azione principale visibili senza scorrere a 390×844 contando la barra delle schede (controlla anche 360×800); numeri chiave da 28 px in su, testo da 16 px in su, niente di importante in grigio piccolo; contrasto di almeno 4,5:1; tocchi di almeno 48 px; azioni principali nel terzo basso dello schermo.
- Ogni proposta si deve poter fare in questo progetto (EJS, CSS e JS, senza build). Se un'idea chiede un dato che oggi non c'è, scrivilo.
- Non farmi domande prima di costruire: dove manca un'informazione fai un'ipotesi ragionevole, scrivila nella nota e mettila fra le domande finali.

Alla fine dammi il link, le cinque proposte che contano di più in ordine, e chiedimi quali realizzare.
```
