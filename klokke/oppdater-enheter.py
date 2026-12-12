#!/usr/bin/env python3
"""
Synkroniserer `manifest.xml`, `monkey.jungle` og startikonene (`resources-ikon-*`)
mot alle kompatible klokker som er lastet ned i Connect IQ SDK Manager.

Bruk:
    ./bygg.sh enheter                # oppdater manifest.xml, monkey.jungle og ikoner
    ./bygg.sh enheter --sjekk        # bare kontroller uten å skrive filer
    ./bygg.sh enheter --uten-monokrom  # utelat 1-bits svart-hvitt-klokker (Instinct MIP)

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
    }


def vurder_enhet(e: dict, *, med_monokrom: bool, alle_typer: bool) -> str | None:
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
    if not med_monokrom and e["bpp"] == 1:
        return "monokrom (1-bit)"
    return None


def ikon_mappe_for(e: dict) -> tuple[str | None, str, int, int]:
    """Returnerer (ressursmappe eller None for default, svg-fil, bredde, høyde)."""
    w, h = e["ikon"]
    if e["bpp"] == 1:
        navn = f"resources-ikon-sh-{w}" if w == h else f"resources-ikon-sh-{w}x{h}"
        return (navn, "ikon-svarthvit.svg", w, h)
    if (w, h) == STANDARD_IKON:
        return (None, "ikon.svg", w, h)
    navn = f"resources-ikon-{w}" if w == h else f"resources-ikon-{w}x{h}"
    return (navn, "ikon.svg", w, h)


def sikre_ikon(mappe: str, svg: str, w: int, h: int, *, sjekk: bool) -> bool:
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
        ["rsvg-convert", "-w", str(w), "-h", str(h), str(IKON_DIR / svg), "-o", str(png)],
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


def bygg_manifest(eksisterende: str, enheter: list[dict]) -> str:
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


def bygg_jungle(enheter: list[dict]) -> str:
    api4 = [e["id"] for e in enheter if e["min_api"] >= (4, 0, 0)]
    ikoner = []
    for e in enheter:
        mappe, _, _, _ = ikon_mappe_for(e)
        if mappe is not None:
            ikoner.append((e["id"], mappe))

    linjer = [
        "project.manifest = manifest.xml",
        "",
        "# Kartbildene lages med `new Graphics.BufferedBitmap` på API 3 og med",
        "# `Graphics.createBufferedBitmap` fra API 4, der den gamle konstruktøren er",
        "# borte (se Kartbilder.mc). Typesjekken godtar ikke begge i samme bygg, så",
        "# hver klokke får én av dem. Vedlikeholdes automatisk av `./bygg.sh enheter`.",
        "base.excludeAnnotations = bitmapNy",
    ]
    for eid in api4:
        linjer.append(f"{eid}.excludeAnnotations = bitmapGammel")

    linjer += [
        "",
        "# Startikonet i størrelsen klokka vil ha (launcherIcon i SDK-ens",
        "# compiler.json), laget av ikon/lag.sh eller `./bygg.sh enheter`. Klokkene",
        "# som ikke står her, tar 40 piksler fra resources/; 1-bits svart-hvitt-",
        "# klokker får ikonet uten bakgrunn.",
    ]
    for eid, mappe in ikoner:
        linjer.append(f"{eid}.resourcePath = $({eid}.resourcePath);{mappe}")

    return "\n".join(linjer) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Synk Connect IQ-enheter mot SDK Manager.")
    parser.add_argument("--sjekk", action="store_true", help="Bare verifiser uten å endre filer")
    parser.add_argument(
        "--uten-monokrom",
        action="store_true",
        help="Utelat 1-bits svart-hvitt-klokker (f.eks. Instinct MIP med subscreen)",
    )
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
        grunn = vurder_enhet(
            e,
            med_monokrom=not args.uten_monokrom,
            alle_typer=args.alle_typer,
        )
        if grunn is None:
            stottede.append(e)
        else:
            utelatte.append((e["id"], grunn))

    stottede.sort(key=lambda e: e["id"])
    if not stottede:
        raise SystemExit(f"Fant ingen kompatible klokker i {enhetsmappe}")

    manglende_ikoner: list[str] = []
    for e in stottede:
        mappe, svg, w, h = ikon_mappe_for(e)
        if mappe is not None and sikre_ikon(mappe, svg, w, h, sjekk=args.sjekk):
            manglende_ikoner.append(f"{mappe} ({w}x{h})")

    gammelt_manifest = MANIFEST_PATH.read_text(encoding="utf-8")
    nytt_manifest = bygg_manifest(gammelt_manifest, stottede)

    gammel_jungle = JUNGLE_PATH.read_text(encoding="utf-8")
    ny_jungle = bygg_jungle(stottede)

    if args.sjekk:
        avvik = False
        if nytt_manifest != gammelt_manifest:
            print("AVVIK: manifest.xml er ikke oppdatert med installerte SDK-enheter.")
            avvik = True
        if ny_jungle != gammel_jungle:
            print("AVVIK: monkey.jungle er ikke oppdatert med installerte SDK-enheter.")
            avvik = True
        if manglende_ikoner:
            print("AVVIK: mangler startikoner:", ", ".join(sorted(set(manglende_ikoner))))
            avvik = True
        if avvik:
            print("Kjør `./bygg.sh enheter` for å oppdatere.")
            return 1
        print(f"OK: {len(stottede)} klokker i manifest.xml og monkey.jungle stemmer med SDK-en.")
        return 0

    MANIFEST_PATH.write_text(nytt_manifest, encoding="utf-8")
    JUNGLE_PATH.write_text(ny_jungle, encoding="utf-8")

    api3 = sum(1 for e in stottede if e["min_api"] < (4, 0, 0))
    api4 = len(stottede) - api3
    print(f"Oppdaterte manifest.xml og monkey.jungle med {len(stottede)} klokker ({api3} API 3, {api4} API 4+).")
    if manglende_ikoner:
        print("Genererte nye ikoner:", ", ".join(sorted(set(manglende_ikoner))))
    if utelatte:
        print(f"Utelot {len(utelatte)} enheter:")
        for eid, grunn in utelatte:
            print(f"  - {eid}: {grunn}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
