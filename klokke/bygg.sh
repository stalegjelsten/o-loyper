#!/bin/sh
# Bygger klokkeappen til bin/postutsetting.prg, og starter den i simulatoren
# med `./bygg.sh sim`. `./bygg.sh test` kjører enhetstestene (`(:test)`) i
# simulatoren.
#
# Kompilatoren trenger Java. Homebrew sin er ikke koblet til systemet, så den
# pekes ut her når den finnes. Nøkkelen bygget signeres med er personlig og
# ligger utenfor git; sett NOKKEL for å bruke en annen.
set -e
cd "$(dirname "$0")"

if [ -z "$JAVA_HOME" ] && [ -d /opt/homebrew/opt/openjdk ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk
  export PATH="$JAVA_HOME/bin:$PATH"
fi

NOKKEL="${NOKKEL:-$HOME/.connectiq/developer_key.der}"
ENHET="${ENHET:-fenix6xpro}"

mkdir -p bin

# `./bygg.sh enheter` skanner alle nedlastede klokkene i Connect IQ SDK Manager,
# oppdaterer `manifest.xml` og `monkey.jungle`, og genererer manglende ikonstørrelser.
if [ "$1" = "enheter" ]; then
  shift
  python3 oppdater-enheter.py "$@"
  exit 0
fi

# Serveradressen klokka bruker når innstillingen i Garmin Connect står tom:
# - For butikkpakker (`beta` og `pakke`): alltid tom som standard, så én klubbs
#   serveradresse ikke bakes inn i appen som publiseres til Connect IQ Store
#   (kan overstyres eksplisitt med `KLOKKE_SERVER=https://... ./bygg.sh beta`).
# - For lokalt bygg (`./bygg.sh`, `sim`, `test`, `alle`): `KLOKKE_SERVER` i
#   miljøet, ellers første linje i `standardserver.txt` (utenfor git).
if [ "$1" != "pakke" ] && [ "$1" != "beta" ] && [ -z "$KLOKKE_SERVER" ] && [ -f standardserver.txt ]; then
  KLOKKE_SERVER="$(head -n 1 standardserver.txt | tr -d '[:space:]')"
fi
KLOKKE_SERVER="${KLOKKE_SERVER%/}"
case "$KLOKKE_SERVER" in
  ""|https://*) ;;
  *) echo "KLOKKE_SERVER må begynne med https:// («$KLOKKE_SERVER»)" >&2; exit 1 ;;
esac
cat > source/Standardserver.mc <<SLUTT
// Laget av bygg.sh, se KLOKKE_SERVER der. Ikke rediger, og ikke legg i git.
(:background)
module Standardserver {
    const URL = "$KLOKKE_SERVER";
}
SLUTT
echo "Standard serveradresse: ${KLOKKE_SERVER:-(ingen, settes i Garmin Connect)}"

# `./bygg.sh alle` bygger for hver klokke i manifestet til bin/alle/<enhet>.prg
# (utenfor git), og skriver hvilken commit filene er fra i bin/alle/BYGGET.
# Kjøres i hovedkatalogen etter hver merge som rører klokka, så filene alltid
# er fra main. Feilsøkingsfilene (.debug.xml, 1 MB per klokke) tas ikke vare på.
if [ "$1" = "alle" ]; then
  rm -rf bin/alle
  mkdir -p bin/alle
  FEIL=""
  for e in $(grep -o 'product id="[^"]*"' manifest.xml | cut -d'"' -f2); do
    if monkeyc -f monkey.jungle -d "$e" -o "bin/alle/$e.prg" -y "$NOKKEL" -l 3 -O 2 >"bin/alle/$e.log" 2>&1; then
      rm -f "bin/alle/$e.log" "bin/alle/$e.prg.debug.xml" "bin/alle/$e-settings.json"
      echo "$e"
    else
      FEIL="$FEIL $e"
      echo "$e FEILET, se bin/alle/$e.log"
    fi
  done
  { git log -1 --format='%h %s (%ci)'; git rev-parse --abbrev-ref HEAD; } > bin/alle/BYGGET
  if [ -n "$FEIL" ]; then
    echo "Feilet:$FEIL" >&2
    exit 1
  fi
  echo "Alle bygget til bin/alle/"
  exit 0
fi

# `./bygg.sh pakke` lager pakka til Connect IQ-butikken, bin/O-loyper.iq,
# for alle klokkene i manifestet og uten feilsøkingsinformasjon. `./bygg.sh
# beta` lager den samme som bin/O-loyper-beta.iq, men med beta-appens egen
# id (BETA_ID): butikken krever at en beta-app har en annen id enn appen som
# publiseres for alle, og at hver av dem beholder sin id for alltid. Begge
# signeres med den samme nøkkelen, som heller aldri kan byttes for en app
# som ligger i butikken. Manifestet til betaen er en kopi, manifest-beta.xml,
# og beta.jungle en kopi av monkey.jungle som peker på det, begge utenfor git
# og ved siden av originalene (kompilatoren leter etter source/ og resources/
# der manifestet står).
BETA_ID=0d5cf5a47369419895ff343573d765b3
if [ "$1" = "pakke" ] || [ "$1" = "beta" ]; then
  JUNGLE=monkey.jungle
  UT=bin/O-loyper.iq
  if [ "$1" = "beta" ]; then
    trap 'rm -f manifest-beta.xml beta.jungle' EXIT
    sed "s/ id=\"[0-9a-f]\{32\}\"/ id=\"$BETA_ID\"/" manifest.xml > manifest-beta.xml
    grep -q "id=\"$BETA_ID\"" manifest-beta.xml || { echo "Fant ikke app-id-en i manifest.xml" >&2; exit 1; }
    sed 's|^project.manifest = .*|project.manifest = manifest-beta.xml|' monkey.jungle > beta.jungle
    JUNGLE=beta.jungle
    UT=bin/O-loyper-beta.iq
  fi
  monkeyc -f "$JUNGLE" -e -r -o "$UT" -y "$NOKKEL" -l 3 -O 2 -w
  rm -f "$UT.debug.xml"
  echo "Pakka til butikken: $UT ($(bsdtar -xOf "$UT" manifest.xml | grep -o ' id="[0-9a-f]*"' | head -n 1))"
  exit 0
fi

TEST=""
if [ "$1" = "test" ]; then
  TEST="--unit-test"
fi
monkeyc -f monkey.jungle -d "$ENHET" -o bin/postutsetting.prg -y "$NOKKEL" -l 3 -O 2 -w $TEST

if [ "$1" = "sim" ] || [ "$1" = "test" ]; then
  # Simulatoren må være oppe før appen kan lastes inn i den. Den startes
  # fra SDK-mappa ved siden av den ekte monkeyc, og binæren direkte: `open`
  # velger gjerne Homebrews kopi i ~/Applications, som ikke finner
  # version.txt ved siden av seg og feiler.
  if ! pgrep -x simulator >/dev/null; then
    SDK_BIN="$(dirname "$(python3 -c 'import os,sys;print(os.path.realpath(sys.argv[1]))' "$(command -v monkeyc)")")"
    "$SDK_BIN/ConnectIQ.app/Contents/MacOS/simulator" >/dev/null 2>&1 &
    sleep 6
  fi
  if [ "$1" = "test" ]; then
    monkeydo bin/postutsetting.prg "$ENHET" -t
  else
    monkeydo bin/postutsetting.prg "$ENHET"
  fi
fi
