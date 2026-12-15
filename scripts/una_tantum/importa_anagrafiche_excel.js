// Crea gli account degli installatori da un file Excel di anagrafiche (11/12/2026, richiesta esplicita: «nome utente uguale alla ragione sociale, e password
// semplice e modificabile dopo il loro primo accesso»).
//   node scripts/una_tantum/importa_anagrafiche_excel.js <file.xlsx>            prova a secco: mostra cosa farebbe, non scrive nulla
//   node scripts/una_tantum/importa_anagrafiche_excel.js <file.xlsx> --applica  crea gli account
// Colonne attese: P.IVA, TELEFONO, NOME SOCIETA, NOME RESPONSABILE, SEDE LEGALE («Via X 14, 16141 Genova (GE)»), MAIL («a@b.it | PEC: c@pec.it»).
// - nome utente: la ragione sociale compatta («ARTIK IMPIANTI S.R.L.» → «artikimpiantisrl»); all'accesso si può scrivere anche com'è (utenti.js);
// - password iniziale: «flash» + le ultime 4 cifre della partita IVA; al primo accesso il sito chiede di cambiarla (deve_cambiare_password = 1);
// - stessa iscrizione del sito (anagrafiche.iscriviCliente): collegati al distributore predefinito, già approvati se l'approvazione è automatica;
// - chi c'è già (stesso nome utente o stessa partita IVA fra i clienti) si salta.
// Lavora SOLO su un database locale (127.0.0.1 / localhost): il database vero sulla VPS non si tocca da qui. Le credenziali create vanno in backup/
// (fuori da git).
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const file = process.argv[2];
const applica = process.argv.includes('--applica');
if (!file) {
  console.error('Uso: node scripts/una_tantum/importa_anagrafiche_excel.js <file.xlsx> [--applica]');
  process.exit(1);
}
if (!/@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(process.env.DATABASE_URL || '')) {
  console.error('DATABASE_URL non è un database locale: questo script lavora solo sulla copia del PC.');
  process.exit(1);
}

const db = require('../../db');
const anagrafiche = require('../../src/logica/account/anagrafiche');
const { nomeUtenteCompatto } = require('../../src/logica/account/utenti');

const NON_REPERITO = /non\s+reperit/i;

// Il primo numero di telefono della cella («010 8315636 / 329 7154640» → «010 8315636»).
function telefono(v) {
  const t = String(v || '').trim();
  if (!t || NON_REPERITO.test(t)) return '';
  return t.split('/')[0].trim();
}

// Email normale (la prima non PEC) e PEC dalla cella MAIL.
function email(v) {
  const t = String(v || '');
  if (NON_REPERITO.test(t)) return { email: '', pec: '' };
  let normale = '';
  let pec = '';
  for (const pezzo of t.split('|').map((x) => x.trim()).filter(Boolean)) {
    const m = pezzo.match(/[^\s:]+@[^\s|]+/);
    if (!m) continue;
    if (/^pec\s*:/i.test(pezzo)) pec = pec || m[0];
    else normale = normale || m[0];
  }
  return { email: normale, pec };
}

// «Via Lungobisagno Istria 14/11, 16141 Genova (GE)» → via e civico, CAP, città, provincia.
function sede(v) {
  const t = String(v || '').trim();
  const m = t.match(/^(.*?),\s*(\d{5})\s+(.+?)\s*\(([A-Z]{2})\)\s*$/);
  if (m) {
    const viaCivico = m[1].trim();
    const c = viaCivico.match(/^(.*?)\s+(\d+.*)$/);
    return { indirizzo: c ? c[1] : viaCivico, civico: c ? c[2] : '', cap: m[2], citta: m[3], provincia: m[4] };
  }
  const solo = t.match(/^(.+?)\s*\(([A-Z]{2})\)/);
  return { indirizzo: '', civico: '', cap: '', citta: solo ? solo[1].trim() : '', provincia: solo ? solo[2] : '' };
}

// Il referente senza le note fra parentesi («Rocco (Socio gestore; …)» → «Rocco»).
function referente(v) {
  return String(v || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

async function main() {
  const wb = XLSX.readFile(file);
  const righe = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  const distributori = await anagrafiche.distributoriPredefiniti();
  const creati = [];
  for (const r of righe) {
    const ragione = String(r['NOME SOCIETA'] || '').trim();
    const piva = String(r['P.IVA'] || '').replace(/\D/g, '');
    if (!ragione || piva.length !== 11) {
      console.log('SALTATA (ragione sociale o P. IVA mancanti):', ragione || '(senza nome)');
      continue;
    }
    const username = nomeUtenteCompatto(ragione);
    const password = 'flash' + piva.slice(-4);
    const s = sede(r['SEDE LEGALE']);
    const posta = email(r.MAIL);
    const gia = await db
      .prepare(`SELECT id, username FROM users WHERE username = ? OR (ruolo = 'cliente' AND partita_iva = ?)`)
      .get(username, piva);
    if (gia) {
      console.log(`GIÀ PRESENTE: ${ragione} (id ${gia.id}, ${gia.username})`);
      continue;
    }
    const dati = {
      ragione_sociale: ragione,
      tipo_soggetto: /S\.?R\.?L|S\.?P\.?A|S\.?N\.?C|S\.?A\.?S/i.test(ragione) ? 'impresa' : 'ditta_individuale',
      referente: referente(r['NOME RESPONSABILE']),
      email: posta.email,
      telefono: telefono(r.TELEFONO),
      partita_iva: piva,
      codice_fiscale: '',
      indirizzo: s.indirizzo,
      civico: s.civico,
      interno: '',
      cap: s.cap,
      citta: s.citta,
      provincia: s.provincia,
      sdi_pec: posta.pec,
      username,
      password,
    };
    console.log(`${applica ? 'CREO' : 'CREEREI'}: ${ragione} → utente «${username}», sede «${[s.indirizzo, s.civico].join(' ').trim()}, ${s.cap} ${s.citta} (${s.provincia})», tel «${dati.telefono}», email «${dati.email}», PEC «${dati.sdi_pec}»`);
    if (!applica) continue;
    const cliente = await anagrafiche.iscriviCliente(dati, distributori);
    await db.prepare('UPDATE users SET deve_cambiare_password = 1 WHERE id = ?').run(cliente.id);
    creati.push({ id: cliente.id, ragione_sociale: ragione, username, password });
  }
  if (applica && creati.length) {
    const cartella = path.join(__dirname, '..', '..', 'backup');
    fs.mkdirSync(cartella, { recursive: true });
    const out = path.join(cartella, 'credenziali_anagrafiche_' + new Date().toISOString().slice(0, 10) + '.json');
    fs.writeFileSync(out, JSON.stringify(creati, null, 2));
    console.log('Credenziali scritte in', out);
  }
  if (!applica) console.log('\nProva a secco: niente scritto. Per creare gli account aggiungi --applica.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.close && db.close());
