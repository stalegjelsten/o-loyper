#!/usr/bin/env python3
"""
Synkroniserer manifestene, jungle-filene og startikonene (`resources-ikon-*`)
mot alle kompatible klokker som er lastet ned i Connect IQ SDK Manager.

Klokkene med mer enn 128 kB til en app får hele appen (`manifest.xml`,
`monkey.jungle`), som er den som legges i Connect IQ-butikken. Klokkene med
128 kB har ikke plass til den, og får to mindre apper i stedet, som bare
legges over med kabel: «O-løyper arrangør» (`manifest-arrangor.xml`,
`arrangor.jungle`) med postutsettingen, og «O-løyper løper»
(`manifest-loper.xml`, `loper.jungle`) med klokkeløpene. Se «To små apper» i
README.md. Klokker med svart-hvit skjerm er ikke med.

Bruk:
    ./bygg.sh enheter                # oppdater manifest.xml, monkey.jungle og ikoner
    ./bygg.sh enheter --sjekk        # bare kontroller uten å skrive filer

For å støtte flere klokker:
1. Åpne Connect IQ SDK Manager → Devices og last ned ønskede klokkemodeller
   (f.eks. fēnix 6/6S/6 Pro, Forerunner 245M/255SM/265S/745/945 LTE, Enduro,
   Venu 2/3, vívoactive 4/5, MARQ, tactix, Descent m.fl.).
2. Kjør `./bygg.sh enheter`.
3. Verifiser med `./bygg.sh alle` og bygg pakke med `./bygg.sh beta`.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

KLOKKE_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = KLOKKE_DIR / "manifest.xml"
JUNGLE_PATH = KLOKKE_DIR / "monkey.jungle"
IKON_DIR = KLOKKE_DIR / "ikon"

# Minimumskrav for O-løyper.
MIN_API = (3, 0, 0)
MIN_WATCHAPP_MEM = 131072  # 128 kB
# Med så lite til en app, eller mindre, har ikke hele appen plass: koden alene
# fyller minnet. De får de to små appene.
LITEN_WATCHAPP_MEM = 131072

# De små appene: fila med manifestet og jungle-fila, app-id-en (som aldri
# byttes), mappa med navnet på appen, og annotasjonene som holdes utenfor.
# Den fulle appen holder `ikkeLoper` og `ikkeArrangor` utenfor: det er
# erstatningene for det som mangler i de små.
SMAA_APPER = (
    {
        "navn": "arrangor",
        "id": "4133b267e1ce45e4b670322d984b6e46",
        "utelat": "fliser;hel;loper;ikkeArrangor",
    },
    {
        "navn": "loper",
        "id": "6b695dc6633d42d2abbcab158c0f6148",
        "utelat": "fliser;hel;arrangor;ikkeLoper",
    },
)
FULL_UTELAT = "ikkeLoper;ikkeArrangor;liten"

# Enhetsfamilier / prefikser som ikke er klokker (sykkelcomputere, håndholdte GPS-er).
IKKE_KLOKKE_PREFIKS = (
    "edge",
    "oregon",
    "rino",
    "gpsmap",
    "montana",
    "etrex",
    "dashcam",
)

# Standardikonet i `resources/` har denne størrelsen (farge).
STANDARD_IKON = (40, 40)


def finn_enhetsmappe() -> Path:
    if env := os.environ.get("CONNECTIQ_DEVICES"):
        return Path(env).expanduser()
    for kandidat in (
        Path.home() / "Library/Application Support/Garmin/ConnectIQ/Devices",
        Path.home() / ".Garmin/ConnectIQ/Devices",
        Path.home() / "AppData/Roaming/Garmin/ConnectIQ/Devices",
    ):
        if kandidat.is_dir():
            return kandidat
    raise SystemExit(
        "Fant ikke Connect IQ Devices-mappa. Sett CONNECTIQ_DEVICES eller last ned "
        "enheter i Connect IQ SDK Manager."
    )


def parse_versjon(s: str) -> tuple[int, int, int]:
    deler = [int(x) for x in re.findall(r"\d+", s)[:3]]
    while len(deler) < 3:
        deler.append(0)
    return (deler[0], deler[1], deler[2])


# Hvordan ordet ved en knappebue tegnes (`buetekst` i Skjerm.mc): langs buen av
# klokka selv, langs buen med bokstaver som er dreid ferdig, langs buen med ordet
# som et bilde klokka dreier bokstav for bokstav, eller vannrett.
BUER = ("bueNy", "bueGammel", "bueBilde", "bueUten")


def finn_bue(data: dict, enhetsmappe: Path) -> str:
    fil = enhetsmappe / "simulator.json"
    # Klokkene som kan skalere skriftene sine, har `drawRadialText`.
    if fil.is_file() and '"system_ttf"' in fil.read_text(encoding="utf-8"):
        return "bueNy"
    # De dreide bokstavene er i størrelsen til skjermene på 218-280 piksler. På
    # AMOLED-skjermene pakkes de dessuten ut til over 1 MB i grafikkminnet.
    bredde = int((data.get("resolution") or {}).get("width") or 0)
    rund = str(data.get("deviceFamily") or "").startswith("round")
    if not rund:
        return "bueUten"
    # `drawBitmap2` med en dreining kom i 4.2.1.
    if min(parse_versjon(str(pn["connectIQVersion"])) for pn in data["partNumbers"]) >= (4, 2, 1):
        return "bueBilde" if bredde > 280 else "bueGammel"
    return "bueGammel" if bredde <= 280 else "bueUten"


def les_enhet(enhetsmappe: Path) -> dict | None:
    fil = enhetsmappe / "compiler.json"
    if not fil.is_file():
        return None
    data = json.loads(fil.read_text(encoding="utf-8"))
    enhet_id = str(data.get("deviceId") or enhetsmappe.name)

    app_types = {a.get("type"): a.get("memoryLimit", 0) for a in data.get("appTypes", [])}
    versjoner = [
        parse_versjon(str(pn["connectIQVersion"]))
        for pn in data.get("partNumbers", [])
        if pn.get("connectIQVersion")
    ]
    min_api = min(versjoner) if versjoner else (0, 0, 0)
    max_api = max(versjoner) if versjoner else (0, 0, 0)

    li = data.get("launcherIcon") or {}
    ikon_w = int(li.get("width") or 40)
    ikon_h = int(li.get("height") or 40)
    bpp = int(data.get("bitsPerPixel") or 8)
    gruppe = str(data.get("webDocDeviceGroup") or "")

    return {
        "id": enhet_id,
        "navn": str(data.get("displayName") or enhet_id),
        "familie": str(data.get("deviceFamily") or ""),
        "gruppe": gruppe,
        "watchapp_mem": int(app_types.get("watchApp", 0)),
        "har_background": "background" in app_types,
        "min_api": min_api,
        "max_api": max_api,
        "ikon": (ikon_w, ikon_h),
        "bpp": bpp,
        "bue": finn_bue(data, enhetsmappe),
    }


def vurder_enhet(e: dict, *, alle_typer: bool) -> str | None:
    """Returnerer grunn til utelatelse, eller None dersom enheten støttes."""
    if not alle_typer:
        if any(e["id"].startswith(p) for p in IKKE_KLOKKE_PREFIKS):
            return "ikke klokke"
        if e["gruppe"].lower() in ("edge", "outdoor handhelds", "handhelds"):
            return f"gruppe={e['gruppe']}"
    if e["watchapp_mem"] <= 0:
        return "mangler watchApp"
    if e["watchapp_mem"] < MIN_WATCHAPP_MEM:
        return f"for lite minne ({e['watchapp_mem'] // 1024} kB)"
    if not e["har_background"]:
        return "mangler Background"
    if e["min_api"] < MIN_API:
        return f"API {'.'.join(map(str, e['min_api']))} < 3.0.0"
    # Instinct E, 3 Solar og lignende: en 1-bits skjerm viser ikke fargene, og er for
    # liten og trang til tekstene.
    if e["bpp"] == 1:
        return "svart-hvit skjerm"
    return None


def ikon_mappe_for(e: dict) -> tuple[str | None, int, int]:
    """Returnerer (ressursmappe eller None for default, bredde, høyde)."""
    w, h = e["ikon"]
    if (w, h) == STANDARD_IKON:
        return (None, w, h)
    return (f"resources-ikon-{w}" if w == h else f"resources-ikon-{w}x{h}", w, h)


def sikre_ikon(mappe: str, w: int, h: int, *, sjekk: bool) -> bool:
    """Lager `resources-ikon-.../drawables/{launcher_icon.png,ikon.xml}` hvis det mangler."""
    drawables = KLOKKE_DIR / mappe / "drawables"
    png = drawables / "launcher_icon.png"
    xml = drawables / "ikon.xml"
    if png.is_file() and xml.is_file():
        return False
    if sjekk:
        return True
    drawables.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["rsvg-convert", "-w", str(w), "-h", str(h), str(IKON_DIR / "ikon.svg"), "-o", str(png)],
        check=True,
    )
    xml.write_text(
        "<drawables>\n"
        "    <!-- Laget av ikon/lag.sh / oppdater-enheter.py. -->\n"
        '    <bitmap id="LauncherIcon" filename="launcher_icon.png"/>\n'
        "</drawables>\n",
        encoding="utf-8",
    )
    return True


def bygg_manifest(eksisterende: str, enheter: list[dict], app_id: str | None = None) -> str:
    if app_id is not None:
        eksisterende, antall_id = re.subn(r' id="[0-9a-f]{32}"', f' id="{app_id}"', eksisterende, count=1)
        if antall_id != 1:
            raise SystemExit("Fant ikke app-id-en i manifest.xml")
    linjer = "\n".join(f'            <iq:product id="{e["id"]}"/>' for e in enheter)
    ny_blokk = f"<iq:products>\n{linjer}\n        </iq:products>"
    resultat, antall = re.subn(
        r"<iq:products>.*?</iq:products>",
        ny_blokk,
        eksisterende,
        count=1,
        flags=re.DOTALL,
    )
    if antall != 1:
        raise SystemExit("Fant ikke <iq:products>...</iq:products> i manifest.xml")
    return resultat


def utelat_for(e: dict, liten: dict | None) -> str:
    """Annotasjonene klokka ikke skal ha med, i rekkefølgen jungle-fila har dem."""
    # Løperappen har ingen kartbilder, så alle klokkene tar den samme utgaven.
    api4 = e["min_api"] >= (4, 0, 0) and not (liten is not None and liten["navn"] == "loper")
    deler = ["bitmapGammel" if api4 else "bitmapNy"]
    # De små appene har ikke plass til bokstavene.
    bue = e["bue"] if liten is None else "bueUten"
    deler += [b for b in BUER if b != bue]
    if bue == "bueUten":
        # Det som er felles for dem som har ordet langs buen.
        deler.append("bue")
    deler.append(liten["utelat"] if liten is not None else f"ikkeFliser;{FULL_UTELAT}")
    return ";".join(deler)


# En klokke med API 3, som er det `base` i jungle-filene er for.
VANLIG = {"min_api": (3, 0, 0), "bue": "bueGammel"}


def bue_mappe_for(e: dict) -> str | None:
    """Mappa med de ferdig dreide bokstavene til knappebuene (ikon/bueskrift.py)."""
    return "resources-bue" if e["bue"] == "bueGammel" else None


def bygg_jungle(enheter: list[dict], liten: dict | None = None) -> str:
    ikoner = {}
    for e in enheter:
        mappe, _, _ = ikon_mappe_for(e)
        if mappe is not None:
            ikoner[e["id"]] = mappe

    if liten is None:
        linjer = [
            "project.manifest = manifest.xml",
            "",
            "# Kartbildene lages med `new Graphics.BufferedBitmap` på API 3 og med",
            "# `Graphics.createBufferedBitmap` fra API 4, der den gamle konstruktøren er",
            "# borte (se Kartbilder.mc). Typesjekken godtar ikke begge i samme bygg, så",
            "# hver klokke får én av dem. `ikkeFliser` er for de små appene, som ikke har",
            "# o-kartet i fliser (Fliskart.mc). `ikkeLoper` og `ikkeArrangor` er erstatningene de små appene",
            "# har for det de mangler (arrangor.jungle, loper.jungle), og er aldri med",
            "# her. `bueNy` er for klokkene som kan tegne tekst langs en bue selv,",
            "# `bueGammel` for dem som får bokstavene dreid ferdig (resources-bue),",
            "# `bueBilde` for dem som dreier et bilde av ordet, og `bueUten` for dem der",
            "# ordet ved knappebuen står vannrett.",
            "# Vedlikeholdes automatisk av `./bygg.sh enheter`.",
        ]
    else:
        andre = "loper" if liten["navn"] == "arrangor" else "arrangor"
        linjer = [
            f"project.manifest = manifest-{liten['navn']}.xml",
            "",
            f"# «O-løyper {liten['navn'].replace('arrangor', 'arrangør').replace('loper', 'løper')}»: den ene av de to små appene for klokkene med 128 kB,",
            f"# som ikke har plass til hele appen. Alt merket `{andre}` holdes utenfor, og",
            "# o-kartet i fliser (`fliser`). Vedlikeholdes automatisk av",
            "# `./bygg.sh enheter`, og bygges med `./bygg.sh "
            + liten["navn"] + "`.",
        ]

    linjer += [
        "",
        "# Bare koden i source/. Ellers leser kompilatoren alle .mc-filene her, også",
        "# prøver og kopier som ligger i bin/.",
        "base.sourcePath = source",
        "",
    ]
    vanlig = utelat_for(VANLIG, liten)
    linjer.append(f"base.excludeAnnotations = {vanlig}")
    for e in enheter:
        utelat = utelat_for(e, liten)
        if utelat != vanlig:
            linjer.append(f"{e['id']}.excludeAnnotations = {utelat}")

    linjer += [
        "",
        "# Startikonet i størrelsen klokka vil ha (launcherIcon i SDK-ens",
        "# compiler.json), laget av ikon/lag.sh eller `./bygg.sh enheter`. Klokkene",
        "# som ikke står her, tar 40 piksler fra resources/.",
    ]
    if liten is None:
        for e in enheter:
            mapper = [m for m in (ikoner.get(e["id"]), bue_mappe_for(e)) if m is not None]
            if mapper:
                linjer.append(f"{e['id']}.resourcePath = $({e['id']}.resourcePath);{';'.join(mapper)}")
    else:
        linjer.append("# Navnet på appen ligger i resources-" + liten["navn"] + "/.")
        for e in enheter:
            eid = e["id"]
            ekstra = (ikoner[eid] + ";") if eid in ikoner else ""
            linjer.append(f"{eid}.resourcePath = $({eid}.resourcePath);{ekstra}resources-{liten['navn']}")

    return "\n".join(linjer) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Synk Connect IQ-enheter mot SDK Manager.")
    parser.add_argument("--sjekk", action="store_true", help="Bare verifiser uten å endre filer")
    parser.add_argument(
        "--alle-typer",
        action="store_true",
        help="Ta også med ikke-klokker (Edge, håndholdte) hvis de oppfyller kravene",
    )
    args = parser.parse_args()

    enhetsmappe = finn_enhetsmappe()
    stottede: list[dict] = []
    utelatte: list[tuple[str, str]] = []

    for under in sorted(enhetsmappe.iterdir()):
        if not under.is_dir():
            continue
        e = les_enhet(under)
        if e is None:
            continue
        grunn = vurder_enhet(e, alle_typer=args.alle_typer)
        if grunn is None:
            stottede.append(e)
        else:
            utelatte.append((e["id"], grunn))

    stottede.sort(key=lambda e: e["id"])
    if not stottede:
        raise SystemExit(f"Fant ingen kompatible klokker i {enhetsmappe}")

    manglende_ikoner: list[str] = []
    for e in stottede:
        mappe, w, h = ikon_mappe_for(e)
        if mappe is not None and sikre_ikon(mappe, w, h, sjekk=args.sjekk):
            manglende_ikoner.append(f"{mappe} ({w}x{h})")

    # Hele appen for klokkene med plass til den, de to små for resten.
    store = [e for e in stottede if e["watchapp_mem"] > LITEN_WATCHAPP_MEM]
    smaa = [e for e in stottede if e["watchapp_mem"] <= LITEN_WATCHAPP_MEM]

    gammelt_manifest = MANIFEST_PATH.read_text(encoding="utf-8")
    filer: list[tuple[Path, str]] = [
        (MANIFEST_PATH, bygg_manifest(gammelt_manifest, store)),
        (JUNGLE_PATH, bygg_jungle(store)),
    ]
    for app in SMAA_APPER:
        filer.append((KLOKKE_DIR / f"manifest-{app['navn']}.xml", bygg_manifest(gammelt_manifest, smaa, app["id"])))
        filer.append((KLOKKE_DIR / f"{app['navn']}.jungle", bygg_jungle(smaa, app)))

    if args.sjekk:
        avvik = False
        for sti, innhold in filer:
            if not sti.is_file() or sti.read_text(encoding="utf-8") != innhold:
                print(f"AVVIK: {sti.name} er ikke oppdatert med installerte SDK-enheter.")
                avvik = True
        if manglende_ikoner:
            print("AVVIK: mangler startikoner:", ", ".join(sorted(set(manglende_ikoner))))
            avvik = True
        if avvik:
            print("Kjør `./bygg.sh enheter` for å oppdatere.")
            return 1
        print(f"OK: {len(store)} klokker med hele appen og {len(smaa)} med de små stemmer med SDK-en.")
        return 0

    for sti, innhold in filer:
        sti.write_text(innhold, encoding="utf-8")

    api3 = sum(1 for e in store if e["min_api"] < (4, 0, 0))
    api4 = len(store) - api3
    print(f"Oppdaterte manifest.xml og monkey.jungle med {len(store)} klokker ({api3} API 3, {api4} API 4+),")
    print(f"og de små appene (arrangør og løper) med {len(smaa)}: " + " ".join(e["id"] for e in smaa))
    if manglende_ikoner:
        print("Genererte nye ikoner:", ", ".join(sorted(set(manglende_ikoner))))
    if utelatte:
        print(f"Utelot {len(utelatte)} enheter:")
        for eid, grunn in utelatte:
            print(f"  - {eid}: {grunn}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
