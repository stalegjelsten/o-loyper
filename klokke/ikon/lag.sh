#!/bin/sh
# Tegner startikonet (ikon.svg, og ikon-svarthvit.svg for klokkene med
# svart-hvit skjerm) i størrelsene klokkene vil ha, i SDK-ens compiler.json
# (launcherIcon). resources/ har 40 piksler; de andre størrelsene ligger i
# resources-ikon-<størrelse>/, og monkey.jungle sier hvilken klokke som tar
# hvilken. Kjøres når ikonet endres, og trenger rsvg-convert
# (`brew install librsvg`).
set -e
cd "$(dirname "$0")/.."

tegn() { # kilde størrelse mappe
  mkdir -p "$3/drawables"
  rsvg-convert -w "$2" -h "$2" "ikon/$1" -o "$3/drawables/launcher_icon.png"
  if [ "$3" != resources ]; then
    cat > "$3/drawables/ikon.xml" <<SLUTT
<drawables>
    <!-- Laget av ikon/lag.sh. -->
    <bitmap id="LauncherIcon" filename="launcher_icon.png"/>
</drawables>
SLUTT
  fi
}

tegn ikon.svg 40 resources
for s in 36 38 54 60 65; do tegn ikon.svg "$s" "resources-ikon-$s"; done
for s in 52 62; do tegn ikon-svarthvit.svg "$s" "resources-ikon-sh-$s"; done

# Heltebildet til Connect IQ Store (1440 × 720, høyst 2 MB). Butikkikonet,
# butikk-ikon-500.png, er et eget bilde og lages ikke her.
rsvg-convert -w 1440 -h 720 ikon/helt.svg -o ikon/butikk-helt-1440x720.png
