// La squadra dell'installatore (12/12/2026): accessi dedicati ai dipendenti, creati dall'impresa. Il dipendente entra col suo nome utente e la sua password
// e lavora come l'impresa (stessi dati anagrafici, stesso banco, stessi ordini); non può cambiare i dati, la password dell'impresa né gestire la squadra.
const bcrypt = require('bcryptjs');
const db = require('../../../db');
const { passwordValida, erroriNuovaPassword } = require('./password');

const MASSIMO = 30;
const pulito = (v) => String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim();

// I dipendenti dell'impresa, per cognome.
async function elenco(impresaId) {
  return (await db.prepare('SELECT id, nome, cognome, username FROM membri_squadra WHERE impresa_id = ? ORDER BY cognome, nome').all(impresaId)) || [];
}

// Crea un accesso. Ritorna { ok: true } o { ok: false, errore }.
async function crea(impresaId, dati) {
  const nome = pulito(dati.nome).slice(0, 60);
  const cognome = pulito(dati.cognome).slice(0, 60);
  const username = pulito(dati.username).toLowerCase();
  if (!nome || !cognome) return { ok: false, errore: 'Scrivi nome e cognome.' };
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return { ok: false, errore: 'Il nome utente: da 3 a 40 caratteri, lettere, numeri, punto o trattino.' };
  const errori = erroriNuovaPassword(dati.password, dati.ripeti);
  if (errori.nuova || errori.ripeti) return { ok: false, errore: errori.nuova || errori.ripeti };
  if ((await elenco(impresaId)).length >= MASSIMO) return { ok: false, errore: `Puoi avere al massimo ${MASSIMO} accessi.` };
  const preso =
    (await db.prepare('SELECT id FROM users WHERE LOWER(username) = ?').get(username)) ||
    (await db.prepare('SELECT id FROM membri_squadra WHERE username = ?').get(username));
  if (preso) return { ok: false, errore: 'Questo nome utente è già usato: scegline un altro.' };
  await db
    .prepare('INSERT INTO membri_squadra (impresa_id, nome, cognome, username, password_hash) VALUES (?, ?, ?, ?, ?)')
    .run(impresaId, nome, cognome, username, await bcrypt.hash(dati.password, 10));
  return { ok: true };
}

// Chiude le sessioni di un dipendente e toglie le notifiche dai suoi telefoni (altrimenti continuerebbe a ricevere quelle dell'impresa).
async function scollega(impresaId, id) {
  const chiave = String(id);
  const aperte = (await db.prepare("SELECT sess->>'pushEndpoint' AS endpoint FROM session WHERE sess->'user'->'membro'->>'id' = ?").all(chiave)) || [];
  const webPush = require('../notifiche/web_push');
  for (const s of aperte) if (s.endpoint) await webPush.rimuovi(s.endpoint, impresaId).catch(() => {});
  await db.prepare("DELETE FROM session WHERE sess->'user'->'membro'->>'id' = ?").run(chiave);
}

// Password nuova scelta dall'impresa per un suo dipendente.
async function nuovaPassword(impresaId, id, dati) {
  const errori = erroriNuovaPassword(dati.password, dati.ripeti);
  if (errori.nuova || errori.ripeti) return { ok: false, errore: errori.nuova || errori.ripeti };
  const esito = await db
    .prepare('UPDATE membri_squadra SET password_hash = ? WHERE id = ? AND impresa_id = ?')
    .run(await bcrypt.hash(dati.password, 10), id, impresaId);
  if (!esito.changes) return { ok: false, errore: 'Accesso non trovato.' };
  await risolvi(impresaId, 'password', id);
  await scollega(impresaId, id);
  return { ok: true };
}

// Il titolare cambia nome, cognome e nome utente di un profilo. Se cambia qualcosa il dipendente deve rientrare: la sua sessione porta i dati di prima.
async function modifica(impresaId, id, dati) {
  const nome = pulito(dati.nome).slice(0, 60);
  const cognome = pulito(dati.cognome).slice(0, 60);
  const username = pulito(dati.username).toLowerCase();
  if (!nome || !cognome) return { ok: false, errore: 'Scrivi nome e cognome.' };
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return { ok: false, errore: 'Il nome utente: da 3 a 40 caratteri, lettere, numeri, punto o trattino.' };
  const prima = await db.prepare('SELECT nome, cognome, username FROM membri_squadra WHERE id = ? AND impresa_id = ?').get(id, impresaId);
  if (!prima) return { ok: false, errore: 'Accesso non trovato.' };
  if (prima.nome === nome && prima.cognome === cognome && prima.username === username) return { ok: true };
  const preso =
    (await db.prepare('SELECT id FROM users WHERE LOWER(username) = ?').get(username)) ||
    (await db.prepare('SELECT id FROM membri_squadra WHERE username = ? AND id <> ?').get(username, id));
  if (preso) return { ok: false, errore: 'Questo nome utente è già usato: scegline un altro.' };
  await db.prepare('UPDATE membri_squadra SET nome = ?, cognome = ?, username = ? WHERE id = ? AND impresa_id = ?').run(nome, cognome, username, id, impresaId);
  if (prima.username !== username) await risolvi(impresaId, 'utente', id);
  await scollega(impresaId, id);
  return { ok: true };
}

// Il dipendente non può cambiare i suoi dati: manda la richiesta al titolare, che riceve l'avviso e vede un pallino rosso fino al punto da modificare.
// Si appoggia alle notifiche (tipo 'richiesta_dati', sottostato 'membro:<id>:<cosa>'): «Fatto», o la modifica stessa, la cancella. Al massimo cinque aperte per dipendente.
const RICHIESTE_APERTE = 5;
const COSE = ['password', 'utente', 'impresa', 'altro'];
async function chiediModifica(impresaId, membro, testo, cosa) {
  const scritto = pulito(testo).slice(0, 300);
  if (!scritto) return { ok: false, errore: 'Scrivi cosa c’è da cambiare.' };
  const campo = COSE.includes(cosa) ? cosa : 'altro';
  if ((await richieste(impresaId)).filter((r) => r.membroId === Number(membro.id)).length >= RICHIESTE_APERTE) {
    return { ok: false, errore: 'Hai già mandato più richieste: aspetta che il titolare le guardi.' };
  }
  await require('../notifiche/notifiche').notifica(impresaId, {
    titolo: `${membro.nome} chiede una modifica`,
    testo: scritto,
    link: campo === 'impresa' ? '/profilo' : '/account/squadra',
    tipo: 'richiesta_dati',
    sottostato: `membro:${membro.id}:${campo}`,
  });
  return { ok: true };
}

// Le richieste dei dipendenti ancora da guardare, dalle più recenti: { id, titolo, testo, membroId, cosa }.
async function richieste(impresaId) {
  const righe = (await db.prepare("SELECT id, titolo, testo, sottostato FROM notifications WHERE user_id = ? AND tipo = 'richiesta_dati' ORDER BY id DESC").all(impresaId)) || [];
  return righe.map((r) => {
    const [, membroId, cosa] = String(r.sottostato || '').split(/^membro:|:/);
    return { id: r.id, titolo: r.titolo, testo: r.testo, membroId: Number(membroId), cosa: cosa || 'altro' };
  });
}

// Il titolare ha visto la richiesta: si toglie.
async function chiudiRichiesta(impresaId, id) {
  await db.prepare("DELETE FROM notifications WHERE id = ? AND user_id = ? AND tipo = 'richiesta_dati'").run(id, impresaId);
}

// La modifica è fatta: si tolgono le richieste di quel tipo (di un dipendente, o di tutti per i dati dell'impresa).
async function risolvi(impresaId, cosa, membroId = null) {
  for (const r of await richieste(impresaId)) {
    if (r.cosa === cosa && (membroId === null || r.membroId === Number(membroId))) await chiudiRichiesta(impresaId, r.id);
  }
}

// Il nome che il dipendente vede nella sua app; vuoto = torna quello scritto dal titolare. Per il titolare non cambia niente. Ritorna il nome salvato.
async function mioNome(impresaId, id, nome) {
  const scelto = pulito(nome).slice(0, 120);
  await db.prepare('UPDATE membri_squadra SET nome_mio = ? WHERE id = ? AND impresa_id = ?').run(scelto || null, id, impresaId);
  return scelto;
}

// Toglie un accesso.
async function rimuovi(impresaId, id) {
  const esito = await db.prepare('DELETE FROM membri_squadra WHERE id = ? AND impresa_id = ?').run(id, impresaId);
  if (esito.changes) {
    for (const r of await richieste(impresaId)) if (r.membroId === Number(id)) await chiudiRichiesta(impresaId, r.id);
    await scollega(impresaId, id);
  }
}

// L'accesso di un dipendente: { impresa, membro } se nome utente e password sono giusti e l'impresa è attiva, altrimenti null.
async function accesso(username, password) {
  const membro = await db.prepare('SELECT * FROM membri_squadra WHERE username = ?').get(pulito(username).toLowerCase());
  if (!membro || !(await passwordValida(password, membro))) return null;
  const impresa = await db.prepare("SELECT * FROM users WHERE id = ? AND ruolo = 'cliente' AND attivo = 1").get(membro.impresa_id);
  return impresa ? { impresa, membro: { id: membro.id, nome: `${membro.nome} ${membro.cognome}`, mioNome: membro.nome_mio || '', username: membro.username } } : null;
}

// Scrive sulla richiesta (o sul pagamento da cui nascerà) il nome del dipendente che l'ha inviata. Per il titolare non scrive niente.
async function segnaRichiesta(id, membro) {
  if (membro) await db.prepare('UPDATE requests SET ordinato_da = ?, ordinato_da_id = ? WHERE id = ?').run(membro.nome, membro.id, id);
}
async function segnaPagamento(id, membro) {
  if (membro) await db.prepare('UPDATE stripe_pagamenti SET ordinato_da = ?, ordinato_da_id = ? WHERE id = ?').run(membro.nome, membro.id, id);
}

module.exports = { segnaRichiesta, segnaPagamento, MASSIMO, elenco, crea, modifica, nuovaPassword, rimuovi, accesso, chiediModifica, richieste, chiudiRichiesta, mioNome, risolvi };
