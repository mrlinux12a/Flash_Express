# -*- coding: utf-8 -*-
"""Parte Python di importa_catalogo_nuovo.js: usa le regole del progetto del catalogo (categorie e tendine delle
varianti) e prepara le foto ridotte. Legge un JSON da stdin e scrive un JSON su stdout.

argv: <cartella del progetto del catalogo> <cartella public/img/prodotti/nuovo> <public/img/categorie> <public/img/sottocategorie>
"""
import hashlib
import json
import os
import sys

from PIL import Image, ImageChops

PROGETTO, USCITA, DIR_MACRO, DIR_SOTTO = sys.argv[1:5]
sys.path.insert(0, os.path.join(PROGETTO, "web"))
sys.dont_write_bytecode = True
import categorie  # noqa: E402
import prodotti  # noqa: E402

FOTO = os.path.join(PROGETTO, "foto")
TIPI = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}
Image.MAX_IMAGE_PIXELS = None


def indice_foto():
    """Come web/server.py: nome del file = codice (per catalogo), poi le foto collegate dalle mappa.json."""
    indice = {}
    for radice, cartelle, files in os.walk(FOTO):
        cartelle[:] = sorted(c for c in cartelle if not c.startswith((".", "_")))
        rel = os.path.relpath(radice, FOTO).replace("\\", "/")
        rel = "" if rel == "." else rel
        catalogo = rel.split("/")[0].lower()
        for nome in sorted(files):
            base, est = os.path.splitext(nome)
            if est.lower() not in TIPI or nome.startswith("."):
                continue
            percorso = (rel + "/" if rel else "") + nome
            base = base.lower()
            indice.setdefault((catalogo, base), percorso)
            if "_" in base:
                indice.setdefault((catalogo, base.split("_", 1)[0]), percorso)
        if "mappa.json" in files and rel and "/" not in rel:
            with open(os.path.join(radice, "mappa.json"), encoding="utf-8") as f:
                mappa = json.load(f)
            for cod, v in mappa.items():
                percorso = rel + "/" + v["file"]
                chiave = (catalogo, cod.strip().lower())
                if chiave not in indice and os.path.isfile(os.path.join(FOTO, percorso)):
                    indice[chiave] = percorso
    return indice


def inquadra(im, rapporto):
    """Toglie il bianco attorno al pezzo e lo rimette centrato su un foglio della forma del riquadro (margine 4%)."""
    sfondo = Image.new("RGB", im.size, "white")
    box = ImageChops.difference(im, sfondo).convert("L").point(lambda p: 255 if p > 12 else 0).getbbox()
    if box:
        im = im.crop(box)
    larg, alt = im.size
    lato = max(larg, alt * rapporto) * 1.08
    foglio = Image.new("RGB", (max(1, round(lato)), max(1, round(lato / rapporto))), "white")
    foglio.paste(im, ((foglio.width - larg) // 2, (foglio.height - alt) // 2))
    foglio.thumbnail((600, 600))
    return foglio


def riduci(rel, destinazione, rapporto):
    """Copia ridotta in webp, inquadrata sul riquadro (larghezza/altezza); False se il file non si legge."""
    if os.path.exists(destinazione):
        return True
    try:
        with Image.open(os.path.join(FOTO, rel)) as im:
            im.draft("RGB", (1200, 1200))
            im = im.convert("RGBA")
            im.thumbnail((1200, 1200))
            fondo = Image.new("RGB", im.size, "white")
            fondo.paste(im, mask=im.getchannel("A"))
            inquadra(fondo, rapporto).save(destinazione, "WEBP", quality=78)
        return True
    except (OSError, ValueError) as e:
        print("foto illeggibile:", rel, e, file=sys.stderr)
        return False


def main():
    dati = json.load(sys.stdin.buffer)
    os.makedirs(USCITA, exist_ok=True)
    indice = indice_foto()
    foto, fatte = {}, {}
    for codice, cod_fornitore, catalogo in dati["articoli"]:
        rel = None
        for c in (catalogo.lower(), ""):
            for k in (cod_fornitore, codice):
                rel = rel or (indice.get((c, k.strip().lower())) if k else None)
        if not rel:
            continue
        if rel not in fatte:
            nome = hashlib.sha1(rel.encode("utf-8")).hexdigest()[:16] + ".webp"
            fatte[rel] = "/img/prodotti/nuovo/" + nome if riduci(rel, os.path.join(USCITA, nome), 1) else None
        if fatte[rel]:
            foto[codice] = fatte[rel]

    with open(os.path.join(PROGETTO, "copertine.json"), encoding="utf-8") as f:
        copertine = json.load(f)
    # forme dei riquadri: categorie in home 6:5, schede delle sottocategorie 4:3
    for cartella, rapporto, voci in ((DIR_MACRO, 6 / 5, dati["copertineMacro"]), (DIR_SOTTO, 4 / 3, dati["copertineSotto"])):
        for slug, gruppo, nomi in voci:
            for nome in nomi:
                rel = copertine.get(gruppo, {}).get(nome)
                if rel and os.path.isfile(os.path.join(FOTO, rel)):
                    riduci(rel, os.path.join(cartella, slug + ".webp"), rapporto)
                    break

    json.dump({
        "macro": [m[0] for m in categorie.MACRO] + [categorie.ALTRO],
        "famiglie": {str(i): categorie.macro_di(nome, madre) for i, nome, madre in dati["famiglie"]},
        "assi": [prodotti.assi([(c, f, a) for c, f, a in g], dati["ordineAttributi"]) for g in dati["gruppi"]],
        "foto": foto,
    }, sys.stdout)


main()
