#!/usr/bin/env python3
"""Lager skriftene til knappebuene (`Skjerm.knapp`): bokstaver som er dreid ferdig.

Klokkene før fēnix 7 kan ikke tegne tekst langs en bue. Her tegnes derfor hver
bokstav dreid for hver sjette grad, som en vanlig bitmapskrift, og klokka setter
dem sammen langs buen (`buetekst` i source/Skjerm.mc). Klokkene som kan det
selv (`drawRadialText`), bruker sin egen skrift.

    python3 ikon/bueskrift.py <RobotoCondensed-Bold.ttf>

Skriften er Roboto Condensed (Apache 2.0), som klokkas egen, og følger med SDK-en
i ~/Library/Application Support/Garmin/ConnectIQ/Fonts. Resultatet legges i
resources-bue/, og er i git: kjør på nytt bare når tegnene, vinklene eller
størrelsene endres. Hvilke klokker som får den, skriver oppdater-enheter.py i
monkey.jungle (runde skjermer på 218-280 piksler). Rekkefølgen her og i Skjerm.mc
må være den samme. De to tar 34 og 43 kB av minnet på fēnix 6X.
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

# Som BUETEGN i Skjerm.mc. Mellomrommet er bare en bredde. En tekst med andre
# tegn tegnes vannrett.
TEGN = "abdefghijklmnoprstuvyæøå "
# Som BUESTEG, og vinklene mot klokka: først START og NED (bokstavene helt mot
# høyre), så BACK og OPP (mot venstre).
STEG = 6
LITEN = [*range(-90, -29, STEG), *range(30, 109, STEG)]
# Den store er bare for START og BACK.
STOR = [*range(-90, -29, STEG), *range(30, 91, STEG)]
FORSTE = 0xE000
SS = 8  # så mange ganger større tegnes den før den krympes


def lag(ttf, ut, navn, px, vinkler):
    f = ImageFont.truetype(ttf, px * SS)
    asc, desc = f.getmetrics()
    # Grunnlinja midt under bokstaven havner så langt til høyre og ned for der
    # teksten tegnes. Klokka regner det ut av linjehøyden, som er det dobbelte,
    # og klipper det som er utenfor den.
    rot = px + 4
    glyfer = []
    for r, grader in enumerate(vinkler):
        v = math.radians(grader)
        co, si = math.cos(v), math.sin(v)
        for b, tegn in enumerate(TEGN):
            bredde = f.getlength(tegn)
            luft = px * SS
            rett = Image.new("L", (int(bredde) + 2 * luft, asc + desc + 2 * luft), 0)
            ImageDraw.Draw(rett).text((luft, luft), tegn, font=f, fill=255)
            gx, gy = luft + bredde / 2, luft + asc
            side = 4 * px * SS
            m = side / 2
            dreid = rett.transform((side, side), Image.AFFINE,
                                   (co, -si, gx - co * m + si * m, si, co, gy - si * m - co * m), Image.BILINEAR)
            liten = dreid.resize((4 * px, 4 * px), Image.BOX)
            # To biter per piksel på klokka.
            liten = liten.point(lambda p: round(p / 85) * 85)
            boks = liten.getbbox() or (2 * px, 2 * px, 2 * px + 1, 2 * px + 1)
            # xadvance er åttedels piksler: den brukes bare til å måle.
            glyfer.append((FORSTE + r * len(TEGN) + b, liten.crop(boks), boks[0] - 2 * px + rot, boks[1] - 2 * px + rot,
                           round(bredde)))
    # Pakkes radvis, de høyeste først.
    vidde, x, y, rad, plass = 256, 0, 0, 0, {}
    for id_, im, *_ in sorted(glyfer, key=lambda g: (-g[1].height, -g[1].width)):
        if x + im.width + 1 > vidde:
            x, y, rad = 0, y + rad + 1, 0
        plass[id_] = (x, y)
        x += im.width + 1
        rad = max(rad, im.height)
    hoyde = y + rad
    ark = Image.new("L", (vidde, hoyde), 0)
    linjer = [
        f'info face="Roboto Condensed" size={px} bold=1 italic=0 charset="" unicode=1 stretchH=100 smooth=1 aa=1 padding=0,0,0,0 spacing=1,1 outline=0',
        f"common lineHeight={2 * rot} base={rot} scaleW={vidde} scaleH={hoyde} pages=1 packed=0 alphaChnl=0 redChnl=0 greenChnl=0 blueChnl=0",
        f'page id=0 file="{navn}.png"',
        f"chars count={len(glyfer)}",
    ]
    for id_, im, xo, yo, adv in glyfer:
        px_, py = plass[id_]
        ark.paste(im, (px_, py))
        linjer.append(f"char id={id_} x={px_} y={py} width={im.width} height={im.height} xoffset={xo} yoffset={yo} xadvance={adv} page=0 chnl=15")
    ark.save(os.path.join(ut, navn + ".png"), optimize=True)
    with open(os.path.join(ut, navn + ".fnt"), "w", encoding="ascii") as fil:
        fil.write("\n".join(linjer) + "\n")
    print(f"{navn}: {len(glyfer)} tegn, {vidde}x{hoyde}, om lag {vidde * hoyde // 4 // 1024} kB på klokka")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    ut = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "resources-bue", "fonts")
    os.makedirs(ut, exist_ok=True)
    # Størrelsene er de samme som i `buestorrelse` i Skjerm.mc.
    lag(sys.argv[1], ut, "bue-liten", 18, LITEN)
    lag(sys.argv[1], ut, "bue-stor", 24, STOR)
    with open(os.path.join(ut, "fonts.xml"), "w", encoding="utf-8") as fil:
        fil.write("""<fonts>
    <!-- Laget av ikon/bueskrift.py: teksten langs knappebuene (Skjerm.mc). -->
    <font id="BueLiten" filename="bue-liten.fnt" antialias="true"/>
    <font id="BueStor" filename="bue-stor.fnt" antialias="true"/>
</fonts>
""")
