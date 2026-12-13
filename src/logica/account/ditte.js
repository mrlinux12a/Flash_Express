// Le ditte degli idraulici e i loro account (docs/account-installatore.md, «Ditte e collaboratori»). Richiesta del 12/12/2026:
//  · un titolare registra una ditta dal pannello admin, con gli stessi dati della registrazione del sito: nasce l'account PRINCIPALE;
//  · l'account principale crea gli account dei COLLABORATORI della sua ditta: nome utente e password li genera il programma, il capo li consegna a mano;
//  · chi entra con una password generata deve sceglierne una sua al primo accesso (`users.deve_cambiare_password`), e può cambiare anche il nome utente.
//
// Un collaboratore è un `cliente` come gli altri con `account_principale_id` = l'account del capo. I dati fiscali e i legami con i banchi si COPIANO dal
// principale: ordini, ricevute, pagine del banco e area admin (che raggruppa per partita IVA) funzionano senza sapere niente dei collaboratori.
// Le password generate si vedono una volta sola: nel database c'è solo l'hash, e non si scrivono né nei log né nella sessione.
const bcrypt = require('bcryptjs');
const db = require('../../../db');
const anagrafiche = require('./anagrafiche');
const { passwordValida, passwordCasuale, erroriNuovaPassword } = require('./password');
const { scriviNuovaPassword, chiudiAltreSessioni, revocaAccessiApp } = require('./password_account');

// Quanti collaboratori attivi può avere una ditta: un tetto largo, perché un account rubato non riempia il database.
const MAX_COLLABORATORI = 50;
const NOME_IN_USO = 'Questo nome utente è già in uso.';

// Testo di un campo di modulo: sempre una stringa, senza spazi doppi né ai bordi.
const testo = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
// L'errore di Postgres «valore unico già presente»: il nome utente è stato preso da un altro fra il controllo e la scrittura.
const giaPreso = (e) => !!e && e.code === '23505';

// Vero se l'utente (riga di `users`) è entrato con una password generata e deve ancora scegliere la sua.
const deveScegliere = (utente) => !!utente && Number(utente.deve_cambiare_password) === 1;

// La partita IVA per il confronto: solo le 11 cifre, senza spazi né «IT» davanti.
const pivaPulita = (v) => String(v || '').replace(/\s/g, '').toUpperCase().replace(/^IT/, '');

// ---------- Registrazione di una ditta (pannello admin) ----------

// Registra una ditta: gli stessi controlli del sito, più due (una P.IVA di soli zeri non è una ditta; una ditta già registrata non si registra due volte).
// La password la genera il programma. Ritorna { cliente, password } oppure { errori: [{ testo, campi }] }.
async function registraDitta(dati) {
  const password = passwordCasuale();
  const completi = { ...dati, password, password2: password };
  const errori = await anagrafiche.validaIscrizione(completi);
  const piva = pivaPulita(dati.partita_iva);
  if (/^0+$/.test(piva)) errori.push({ testo: 'La partita IVA non è valida.', campi: ['partita_iva'] });
  else if (/^\d{11}$/.test(piva)) {
    const altra = await db
      .prepare(
        `SELECT username, ragione_sociale FROM users
          WHERE ruolo = 'cliente' AND attivo = 1 AND regexp_replace(upper(regexp_replace(partita_iva, '[[:space:]]', '', 'g')), '^IT', '') = ?
          ORDER BY id LIMIT 1`
      )
      .get(piva);
    if (altra) errori.push({ testo: `Questa partita IVA è già registrata: ${altra.ragione_sociale} (nome utente ${altra.username}).`, campi: ['partita_iva'] });
  }
  if (errori.length) return { errori };
  try {
    const cliente = await anagrafiche.iscriviCliente(completi, await anagrafiche.distributoriPredefiniti(), { passwordDaCambiare: true });
    return { cliente, password };
  } catch (e) {
    if (giaPreso(e)) return { errori: [{ testo: NOME_IN_USO, campi: ['username'] }] };
    throw e;
  }
}

// Dà una password generata nuova a un account installatore attivo (il titolare dal pannello admin: password iniziale persa). Chiude ogni accesso aperto.
// Ritorna { username, password }, o null se l'account non c'è.
async function nuovaPassword(cliente) {
  if (!cliente || cliente.ruolo !== 'cliente' || Number(cliente.attivo) !== 1) return null;
  const password = passwordCasuale();
  await db.transaction(async () => {
    await db.prepare('UPDATE users SET deve_cambiare_password = 1 WHERE id = ?').run(cliente.id);
    await scriviNuovaPassword(cliente.id, password, '');
  })();
  return { username: cliente.username, password };
}

// ---------- Collaboratori (account principale della ditta) ----------

// L'account principale con questo id, riletto dal database: un cliente attivo che non è a sua volta un collaboratore. null altrimenti.
async function principale(id) {
  const u = await db.prepare(`SELECT * FROM users WHERE id = ? AND ruolo = 'cliente'`).get(id);
  return u && Number(u.attivo) === 1 && !u.account_principale_id ? u : null;
}

// I collaboratori di una ditta, prima gli attivi. Chi ha eliminato il suo account (nome utente «eliminato-…») non c'è più.
async function collaboratori(principaleId) {
  return db
    .prepare(
      `SELECT id, username, referente, telefono, email, attivo, deve_cambiare_password
         FROM users
        WHERE account_principale_id = ? AND ruolo = 'cliente' AND username <> 'eliminato-' || id
        ORDER BY attivo DESC, lower(referente), id`
    )
    .all(principaleId);
}

// Il collaboratore con questo id, solo se è di QUESTA ditta: un id di un'altra ditta vale come inesistente.
async function collaboratore(principaleId, id) {
  return (await collaboratori(principaleId)).find((c) => Number(c.id) === Number(id)) || null;
}

// Un pezzo di nome utente: minuscolo, senza accenti, solo lettere e cifre.
const pezzo = (v) => anagrafiche.normalizzaUtente(v).replace(/[^a-z0-9]/g, '').slice(0, 13);

// Un nome utente libero per una persona: «marco.bianchi», poi «marco.bianchi2», «marco.bianchi3»…
async function usernameLibero(nome, cognome) {
  const base = [pezzo(nome), pezzo(cognome)].filter(Boolean).join('.');
  const radice = base.length >= 3 ? base : 'utente.' + (base || 'ditta');
  const presi = new Set((await db.prepare('SELECT username FROM users WHERE left(username, ?) = ?').all(radice.length, radice)).map((r) => r.username));
  if (!presi.has(radice)) return radice;
  let n = 2;
  while (presi.has(radice + n)) n += 1;
  return radice + n;
}

// Controlla il modulo del nuovo collaboratore: errori per campo, `{}` se va bene.
function controllaCollaboratore(v) {
  const errori = {};
  if (!v.nome) errori.nome = 'Scrivi il nome.';
  else if (v.nome.length > 60) errori.nome = 'Al massimo 60 caratteri.';
  if (!v.cognome) errori.cognome = 'Scrivi il cognome.';
  else if (v.cognome.length > 60) errori.cognome = 'Al massimo 60 caratteri.';
  if (v.telefono.length > 40) errori.telefono = 'Al massimo 40 caratteri.';
  if (v.email && (v.email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email))) errori.email = "L'email non sembra valida.";
  return errori;
}

// Crea l'account di un collaboratore, con nome utente e password generati. `capo`: l'account principale (da `principale`). Senza telefono vale quello della
// ditta (serve al corriere); senza email l'account non ha «Password dimenticata?»: ci pensa il capo. Ritorna { username, password, nome } oppure { errori, valori }.
async function creaCollaboratore(capo, corpo) {
  const c = corpo && typeof corpo === 'object' ? corpo : {};
  const valori = { nome: testo(c.nome), cognome: testo(c.cognome), telefono: testo(c.telefono), email: testo(c.email) };
  const errori = controllaCollaboratore(valori);
  if (Object.keys(errori).length) return { errori, valori };

  const nomeCompleto = valori.nome + ' ' + valori.cognome;
  const attivi = (await collaboratori(capo.id)).filter((x) => Number(x.attivo) === 1);
  // Ferma anche il modulo inviato due volte (doppio tocco, pagina ricaricata).
  if (attivi.some((x) => String(x.referente).toLowerCase() === nomeCompleto.toLowerCase())) {
    return { errori: { nome: `C'è già un account attivo per ${nomeCompleto}.` }, valori };
  }
  if (attivi.length >= MAX_COLLABORATORI) return { errori: { nome: `Hai già ${MAX_COLLABORATORI} collaboratori attivi: disattivane uno.` }, valori };

  const password = passwordCasuale();
  const hash = await bcrypt.hash(password, 10);
  const inserisci = db.transaction(async (username) => {
    const info = await db
      .prepare(
        `INSERT INTO users
           (ruolo, username, password_hash, ragione_sociale, email, telefono, zona, partita_iva, codice_fiscale, indirizzo, cap, citta, provincia, sdi_pec,
            indirizzo_consegna, referente, tipo_soggetto, stato_anagrafica, iscritto_il, geo_consenso, geo_lat, geo_lng, account_principale_id, deve_cambiare_password)
         SELECT 'cliente', ?, ?, ragione_sociale, ?, COALESCE(NULLIF(?, ''), telefono), zona, partita_iva, codice_fiscale, indirizzo, cap, citta, provincia, sdi_pec,
                indirizzo_consegna, ?, tipo_soggetto, stato_anagrafica, NOW(), geo_consenso, geo_lat, geo_lng, id, 1
           FROM users WHERE id = ?`
      )
      .run(username, hash, valori.email, valori.telefono, nomeCompleto, capo.id);
    await db
      .prepare(
        `INSERT INTO client_distributors (cliente_id, distributor_id, stato, codice_cliente, deciso_il)
         SELECT ?::int, distributor_id, stato, codice_cliente, deciso_il FROM client_distributors WHERE cliente_id = ?`
      )
      .run(Number(info.lastInsertRowid), capo.id);
  });

  // Due capi che creano lo stesso nome nello stesso momento: il secondo riprova con il numero dopo.
  for (let tentativo = 1; ; tentativo += 1) {
    const username = await usernameLibero(valori.nome, valori.cognome);
    try {
      await inserisci(username);
      return { username, password, nome: nomeCompleto };
    } catch (e) {
      if (!giaPreso(e) || tentativo >= 5) throw e;
    }
  }
}

// Password nuova per un collaboratore che l'ha persa: solo il suo capo, solo se è attivo. Ritorna { username, password, nome } o null.
async function nuovaPasswordCollaboratore(principaleId, id) {
  const c = await collaboratore(principaleId, id);
  if (!c) return null;
  const esito = await nuovaPassword({ ...c, ruolo: 'cliente' });
  return esito && { ...esito, nome: c.referente };
}

// Accende o spegne l'account di un collaboratore. Spento non entra più: si chiudono subito sessioni, accessi dell'app e avvisi sul telefono. Gli ordini restano.
// Ritorna false se non è un collaboratore di questa ditta.
async function impostaAttivo(principaleId, id, attivo) {
  const c = await collaboratore(principaleId, id);
  if (!c) return false;
  await db.transaction(async () => {
    await db.prepare(`UPDATE users SET attivo = ? WHERE id = ? AND account_principale_id = ?`).run(attivo ? 1 : 0, c.id, principaleId);
    if (attivo) return;
    await chiudiAltreSessioni(c.id, '');
    await revocaAccessiApp(c.id);
  })();
  if (!attivo) {
    await require('../notifiche/push').rimuoviUtente(c.id).catch((err) => console.error('[collaboratori] telefoni non rimossi:', err.message));
    await require('../notifiche/web_push').rimuoviUtente(c.id).catch((err) => console.error('[collaboratori] browser non rimossi:', err.message));
  }
  return true;
}

// ---------- Gli ordini della ditta, visti dal capo ----------
// Il capo vede gli ordini dei suoi collaboratori (richiesta del 12/12/2026), solo in lettura: pagina, ricevute e Storico. Un collaboratore vede solo i suoi.

// Vero se `utenteId` può vedere gli ordini di `clienteId`: sono i suoi, oppure di un collaboratore della sua ditta.
async function vedeOrdiniDi(utenteId, clienteId) {
  if (Number(utenteId) === Number(clienteId)) return true;
  return !!(await db.prepare('SELECT id FROM users WHERE id = ? AND account_principale_id = ?').get(clienteId, utenteId));
}

// Di chi sono gli ordini da mostrare nello Storico. `scelta` (dall'indirizzo): 'miei', l'id di un collaboratore, oppure 'tutti' (anche se manca o non vale).
// Ritorna null per chi non ha collaboratori; altrimenti { scelta, voci: [{ valore, nome }], persone: [{ id, nome }] }. Chi ha eliminato il suo account non è fra
// le voci, ma i suoi ordini restano in «tutti»: la ditta deve pagarne il materiale.
async function ordiniDiChi(utenteId, scelta) {
  const righe = await db
    .prepare('SELECT id, username, referente, ragione_sociale, account_principale_id FROM users WHERE id = ? OR account_principale_id = ? ORDER BY lower(referente), id')
    .all(utenteId, utenteId);
  const altri = righe.filter((r) => Number(r.id) !== Number(utenteId));
  if (!altri.length) return null;
  const eliminato = (r) => r.username === 'eliminato-' + r.id;
  const persone = righe.map((r) => ({ id: Number(r.id), nome: eliminato(r) ? 'Account eliminato' : r.referente || r.username }));
  const voci = [
    { valore: 'tutti', nome: 'Tutta la ditta' },
    { valore: 'miei', nome: 'I miei' },
    ...altri.filter((r) => !eliminato(r)).map((r) => ({ valore: String(r.id), nome: r.referente || r.username })),
  ];
  return { scelta: voci.some((v) => v.valore === scelta) ? scelta : 'tutti', voci, persone };
}

// ---------- Primo accesso ----------

// Chi è entrato con una password generata sceglie la sua (obbligatoria, diversa da quella generata) e, se vuole, un altro nome utente. Le altre sessioni e gli
// accessi dell'app si chiudono. Ritorna { ok: true, username } o { ok: false, errori } (per campo: username, nuova, ripeti); `scaduto` = non c'è più niente da
// scegliere (già fatto da un'altra parte).
async function primoAccesso(utenteId, sessioneCorrente, corpo) {
  const c = corpo && typeof corpo === 'object' ? corpo : {};
  const utente = await db.prepare(`SELECT * FROM users WHERE id = ? AND ruolo = 'cliente'`).get(utenteId);
  if (!utente || Number(utente.attivo) !== 1 || !deveScegliere(utente)) return { ok: false, scaduto: true, errori: {} };

  const errori = erroriNuovaPassword(c.nuova, c.ripeti);
  const username = anagrafiche.normalizzaUtente(c.username) || utente.username;
  if (username !== utente.username) {
    const sbagli = await anagrafiche.erroriUsername(c.username);
    if (sbagli.length) errori.username = sbagli.join(' ');
  }
  if (!Object.keys(errori).length && (await passwordValida(c.nuova, utente))) errori.nuova = 'Scegli una password diversa da quella che ti è stata data.';
  if (Object.keys(errori).length) return { ok: false, errori };

  const hash = await bcrypt.hash(c.nuova, 10);
  try {
    const r = await db
      .prepare('UPDATE users SET username = ?, password_hash = ?, deve_cambiare_password = 0 WHERE id = ? AND deve_cambiare_password = 1')
      .run(username, hash, utenteId);
    if (!r.changes) return { ok: false, scaduto: true, errori: {} };
  } catch (e) {
    if (giaPreso(e)) return { ok: false, errori: { username: NOME_IN_USO } };
    throw e;
  }
  await chiudiAltreSessioni(utenteId, sessioneCorrente);
  await revocaAccessiApp(utenteId);
  return { ok: true, username };
}

// Toglie il segno «password da scegliere» a chi ne ha scelta una sua dal link dell'email («Password dimenticata?»).
async function passwordScelta(utenteId) {
  await db.prepare(`UPDATE users SET deve_cambiare_password = 0 WHERE id = ? AND ruolo = 'cliente' AND deve_cambiare_password = 1`).run(utenteId);
}

module.exports = {
  MAX_COLLABORATORI, deveScegliere, registraDitta, nuovaPassword, principale, collaboratori, creaCollaboratore, nuovaPasswordCollaboratore, impostaAttivo,
  vedeOrdiniDi, ordiniDiChi, primoAccesso, passwordScelta,
};
