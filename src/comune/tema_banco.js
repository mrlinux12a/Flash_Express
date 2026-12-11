// Aspetto delle pagine del banco (richiesta del 10/12/2026): due versioni, entrambe serie. «Sobrio» (la predefinita: grigi neutri, angoli stretti, nessun
// effetto) e «Deciso» (barra blu notte, schede con la fascia del colore di fase, numeri grandi). Cambia solo il CSS (assets/css 20-22, sotto
// html[data-aspetto-banco]): pagine, rotte e testi sono gli stessi. La scelta sta in un cookie del browser, così vale per quel computer del banco anche
// dopo l'uscita e il nuovo accesso, senza toccare il database. Non è un tema scuro (quello è stato tolto, docs/aspetto-grafico.md): sono due versioni chiare.

const TEMI = ['sobrio', 'vivace'];
const PREDEFINITO = 'sobrio';
const NOME_COOKIE = 'tema_banco';

// Il tema scritto nel cookie della richiesta (intestazione `Cookie` grezza), o quello predefinito se manca o non è uno dei due.
function temaDaCookie(intestazioneCookie) {
  const trovato = /(?:^|;\s*)tema_banco=([a-z]+)/.exec(String(intestazioneCookie || ''));
  return trovato && TEMI.includes(trovato[1]) ? trovato[1] : PREDEFINITO;
}

// Dice se un valore arrivato da un modulo è uno dei temi.
function eTema(valore) {
  return TEMI.includes(valore);
}

module.exports = { TEMI, PREDEFINITO, NOME_COOKIE, temaDaCookie, eTema };
