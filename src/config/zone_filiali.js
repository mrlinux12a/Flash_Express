// Zone di consegna delle filiali (11/12/2026, richiesta esplicita): dal CAP dell'indirizzo di consegna si sceglie la SOLA filiale a cui va la richiesta.
// Le chiavi sono il nome della filiale come sta in `distributors.filiale` (basta che lo contenga: "Banco Genova Staglieno" → "Staglieno"). Un CAP che non
// sta in nessuna lista fa partire la richiesta come prima, a tutte le filiali attive. La logica è in src/logica/ordini/zone_filiali.js.
const ZONE_FILIALI = {
  Staglieno: [
    '16121', '16122', '16123', '16124', '16125', '16128', '16129', '16131', '16132', '16133', '16134', '16135', '16136', '16137',
    '16138', '16139', '16141', '16142', '16143', '16144', '16145', '16146', '16147', '16148', '16165', '16166', '16167',
  ],
  Fegino: [
    '16126', '16127', '16149', '16151', '16152', '16153', '16154', '16155', '16156', '16157', '16158', '16159', '16161', '16162',
    '16163', '16164',
  ],
};

module.exports = { ZONE_FILIALI };
