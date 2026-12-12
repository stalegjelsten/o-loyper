# Garmin-kart fra et o-kart (OCAD)

Utredning, desember 2026. Mål: hele o-kartet som kartlag på fēnix 6X Pro, i
klokkas egne kartskjermer og helst i Connect IQ-appens `MapView`.

## Kort svar

**Anbefalt vei: o-kartet som rasterkart i KMZ (Garmin Custom Maps), laget i
nettleseren og kopiert til klokka over USB.** Kartet ser da ut nøyaktig som på
papir, og vi har allerede alt som trengs for å tegne det med georeferanse.
En prototype ligger i [`verktoy/garmin-kart/`](../verktoy/garmin-kart/) og har
laget en KMZ av Hæstad–Åmland–Eidjord-kartet (11 fliser, 2,6 MB).

Vektorveien (`.img` via mkgmap) er mulig, men krever at hvert OCAD-symbol
oversettes til en Garmin-type og en egen TYP-fil, og resultatet blir aldri likt
et o-kart. Den er ikke prøvd. Automatisk overføring til klokka finnes ikke:
verken Garmin Express, Garmin Connect eller en Connect IQ-app kan legge kart på
klokka. USB-kabel er eneste vei.

## 1. Hvilke kartformater fēnix 6X Pro tar imot

| Format | Status på fēnix 6X Pro | Sikkerhet |
| --- | --- | --- |
| **Garmin Custom Maps (KMZ med JPEG-fliser)** i `GARMIN/CustomMaps/` | Virker etter brukerrapporter; en eier av 6X Pro forteller om tak på **100 JPEG-fliser totalt** på klokka. Ikke på Garmins egen liste så vidt vi har funnet. | Rapportert, ikke prøvd på klokka |
| **Vektor `.img`** (gmapsupp-format) i `GARMIN/` | Tredjepartskart (f.eks. OSM-kart laget med mkgmap) virker på 6X Pro/Pro Solar. Flere `.img` kan ligge side om side med ulike filnavn. | Godt dokumentert av brukere |
| **BirdsEye (JNX)** | Garmin har **fjernet** støtten for fēnix 6 Pro-serien; noen bruker det likevel uoffisielt, og BirdsEye-abonnementet skal være lagt ned. Ikke aktuelt. | Garmin-sitat i forum |

Begrensninger for KMZ (Garmin Custom Maps). Delvis fra kilder, delvis fra
Garmins kjente spesifikasjon som vi ikke har fått lest i økta:

- Bare **JPEG**, ingen transparens. Det hvite rundt kartet dekker basiskartet.
- Hver flis høyst om lag **1 megapiksel** (1024 × 1024). Prototypen holder seg
  til det.
- Fliser kan **ikke dreies**; `LatLonBox` må stå nord–sør. O-kart står i UTM
  med grivasjon, så prototypen sampler kartet om til et rutenett som følger
  lengde- og breddegradene (synlig som skjeve kanter i bildet).
- **Tak på antall fliser** på klokka (rapportert 100 for 6X Pro). Med 1,5 m per
  piksel blir et vanlig o-kart på 3 × 5 km rundt 10–15 fliser.
- `drawOrder` styrer om kartet ligger over Garmins vektorkart. På 50 ble
  o-kartet liggende under et OSM-kart på fēnix 6X Pro; appen bruker nå 60
  (antatt: over 50 ligger over, ikke bekreftet på klokka ennå).
- KMZ-kart slås av og på under kartinnstillingene på klokka (antatt ut fra
  hvordan andre Garmin-enheter gjør det).

Begrensninger for `.img`:

- Kartet må lages med `--transparent` og høyere `--draw-priority` for å legge
  seg *over* basiskartet; ellers skjuler det eller skjules det. Kildene er
  uenige om tallområdet for draw-priority (31 eller 100).
- Farger og streker bestemmes av en TYP-fil, men Garmin har et fast sett med
  linjetyper og fyllmønstre. Skravur, prikkfyll, vinkelstrek, ulike sorter
  myr og O-kartets punktsymboler kan bare tilnærmes.
- Gamle fēnix-modeller hadde ca. 20 MB til kart; 6X Pro har 32 GB, så plass er
  ikke et problem.

## 2. Verktøykjeder

### A. Raster → KMZ (anbefalt, prototype finnes)

OCAD → appens egen tegning (`tegnOcad` / `kartPdf`) → piksler → omsampling til
lengde/bredde med `wgs84ToMm` → JPEG-fliser → `doc.kml` + `files/` → zip.

- **I nettleseren:** utskriftsarbeideren tegner allerede kartet til lerret for
  klokkebildene (`src/lib/klokkebilder.ts`). Den kan tegne hele kartet i stedet,
  `OffscreenCanvas.convertToBlob({ type: 'image/jpeg' })` gir JPEG, og en zip
  uten komprimering er noen titalls linjer (JPEG komprimeres uansett ikke mer).
  Ingen nye avhengigheter og ingen last på Pi-en. **Dette er anbefalt for en
  ekte versjon.**
- **På serveren (Node i Docker, arm64):** prototypens vei. `kartPdf` er ren
  TypeScript og går i Node; det som trengs i tillegg er `ghostscript` (PDF →
  piksler), en JPEG-koder (`imagemagick` eller npm-pakken `sharp`, som har
  arm64-binærer) og `zip`. Alt finnes i Debian/Alpine for arm64. Fungerer, men
  gir et tyngre bilde og dobbelt opp med tegnekode.

### B. Vektor → `.img` (ikke prøvd)

OCAD-objekter → OSM XML eller Polish-format (`.mp`) med koordinater fra
`mmToWgs84` og en tagg per OCAD-symbol → `mkgmap` med egen stil og TYP-fil →
`gmapsupp.img`. Kjent fra o-miljøet siden 2009 (worldofo, freegeographytools),
og den gamle `ocad2img` gjorde det samme.

- mkgmap er Java, går fint på arm64 (OpenJDK), men gjør Docker-bildet ~200 MB
  større. Ikke i nettleseren.
- Fordel: skarpt i alle zoomnivåer, ingen flisgrense, kan ligge gjennomsiktig
  over basiskartet, og er ekte vektordata klokka kan tegne raskt.
- Ulempe: en symboloversetting (ISOM/ISSprOM → Garmin-typer) må lages og
  vedlikeholdes, og kartet ser ikke ut som et o-kart. Stort arbeid for et
  dårligere bilde.

## 3. Overføring

- **Manuelt over USB:** fēnix 6X Pro kobles til som MTP-enhet. På Mac trengs
  et MTP-program (f.eks. OpenMTP eller Android File Transfer); Finder ser ikke
  klokka. KMZ i `GARMIN/CustomMaps/` (lag mappa om den mangler), `.img` i
  `GARMIN/`. En 6X Pro-eier melder at kopiering rett i mappa virket der
  BaseCamp feilet.
- **Garmin Express / Garmin Connect:** overfører bare Garmins egne kart. Ingen
  måte å sende egne kart på er funnet.
- **Connect IQ-app:** kan ikke installere kart. En Connect IQ-app har ikke
  tilgang til filsystemet; den kan bare lagre i egen lagring
  (`Application.Storage`) og hente data/bilder over telefonen. Det er derfor
  dagens løsning med små kartbilder rundt postene finnes. (Bekreftet indirekte:
  API-et har ingen slik funksjon, og forumsvar sier det rett ut.)

## 4. `MapView` i Connect IQ-appen

`WatchUi.MapView` (API 3.0.0, støttet på fēnix 6X Pro) tegner klokkas **egne**
kart, med markører og linjer fra appen oppå. API-et har ingen måte å gi den egne
kartdata på. Om den også tegner et KMZ- eller `.img`-kart vi har lagt på klokka,
er **ikke dokumentert** — det må prøves. Er svaret ja, kan appen vise o-kartet
med postene oppå uten å hente bilder over telefonen.

## Prototypen

[`verktoy/garmin-kart/lagKmz.fil.test.ts`](../verktoy/garmin-kart/lagKmz.fil.test.ts)
er skrevet som en «fil-test» som resten av repoet (kjører bare når den får en
kartfil), slik at den kan bruke appens kode uten nytt byggeoppsett. Den krever
`gs`, `magick` og `zip` (Homebrew).

```bash
KART_OCD="$HOME/Kart/skogen.ocd" \
KMZ_UT=skogen.kmz \
npx vitest run --config verktoy/garmin-kart/vitest.config.ts verktoy/garmin-kart
```

Valg: `KMZ_MPP` (meter per piksel, standard 1,5), `KMZ_MAKS_FLISER` (standard
40) og `KMZ_DRAWORDER` (standard 50). Ved siden av KMZ-en skrives `.txt` med
flisantall og boks. For Hæstad-kartet: 11 fliser, 2299 × 3474 px, 2,6 MB, tar
fire sekunder. Kartet krever georeferanse i fila (EPSG-kode), som appen.

### Slik prøver du den på klokka

1. Åpne KMZ-en i Google Earth først og se at kartet ligger riktig.
2. Koble klokka til Mac-en med kabel og åpne den i OpenMTP.
3. Kopier `haestad.kmz` til `GARMIN/CustomMaps/` (lag mappa om den mangler).
4. Koble fra. På klokka: hold MENU → Kart (eller i en aktivitet: Kart →
   Kartoppsett) → Konfigurer kart, og se etter kartet med navnet
   «Hæstad Åmland Eidjord 2025 v012». Slå det på.
5. Åpne kartet i en aktivitet og zoom inn ved Hæstad. Sjekk:
   - om o-kartet vises, og over eller under Garmins topokart;
   - om posisjonen stemmer med terrenget;
   - om Connect IQ-appens kartskjerm (`MapView`) også viser det.
6. Vises ikke kartet: prøv `KMZ_DRAWORDER=51` eller høyere, og lavere
   `KMZ_MAKS_FLISER` (taket på 100 gjelder alle KMZ-kart på klokka til sammen).

## Hva er bekreftet, og hva er antatt

Bekreftet i økta:
- Prototypen lager en gyldig KMZ med riktig utseende og nord-opp-fliser
  (sett på bildene). Plasseringen bruker samme `mmToWgs84`/`wgs84ToMm` som
  appens GPS-posisjon.
- `MapView` finnes på fēnix 6X Pro og har ingen API for egne kartdata.
- Garmin har tatt fēnix 6 Pro-serien ut av BirdsEye.

Rapportert av brukere, ikke prøvd av oss:
- KMZ virker på fēnix 6X Pro, med tak på 100 fliser.
- `.img` fra mkgmap virker på 6X Pro; `--transparent` + `--draw-priority` gir
  et lag over basiskartet.

Antatt:
- Flisstørrelse 1 MP, `drawOrder` over 50 legger seg over vektorkartet, kun
  JPEG (Garmins Custom Maps-spesifikasjon, ikke lest i økta).
- At `MapView` viser egne KMZ- eller `.img`-kart.

## Forslag til neste steg

1. Prøv prototypens KMZ på klokka (punktene over).
2. **Gjort:** «Last ned kart til klokka» under Garmin-klokke i delingsdialogen
   tegner KMZ-en i utskriftsarbeideren (`src/lib/garminkart.ts`) og laster den
   ned. For Hæstad-kartet: 11 fliser, 2,4 MB, under ett sekund.
3. Virker det også i `MapView`: la klokkeappen bruke kartskjermen i stedet for
   å hente bilder rundt postene.

## Kilder

- DC Rainmaker: [Installing third-party maps on Garmin wearables](https://dcrainmaker.com/2019/08/installing-garmin-forerunner.html) — fēnix 6X Pro / Pro Solar på lista over klokker som tar tredjepartskart.
- Garmin-forum: [Custom Maps on fenix 6x Pro](https://forums.garmin.com/outdoor-recreation/outdoor-recreation/f/fenix-6-series/208509/custom-maps-on-fenix-6x-pro), [need help getting custom map to work on my Fenix 6X Pro](https://forums.garmin.com/outdoor-recreation/outdoor-recreation/f/fenix-6-series/287290/need-help-getting-custom-map-to-work-on-my-fenix-6x-pro).
- NZ Hunting and Shooting: [Fenix 6x Pro Solar and custom maps](https://www.nzhuntingandshooting.co.nz/f22/fenix-6x-pro-solar-custom-maps-61020/) — 100 JPEG-er, direkte kopiering til CustomMaps.
- osm2cdr: [Garmin Custom Maps KMZ deep dive](https://osm2cdr.com/en/blog/format-garmin-kmz-deep-dive/) — KMZ-oppbygging (`doc.kml` + `files/`).
- Garmin BaseCamp-manual: [Importing Garmin Custom Maps](https://www8.garmin.com/manuals/webhelp/basecampmac/EN-US/GUID-80DB33DF-4C55-4B1E-9D18-1B6F4B89347B.html).
- Garmin-forum: [Be warned: BaseCamp satellite imagery is now no longer fēnix 6 compatible](https://forums.garmin.com/outdoor-recreation/outdoor-recreation/f/fenix-6-series/265515/be-warned-basecamp-satellite-imagery-is-now-no-longer-fenix-6-compatible/1272018), [Birdseye Imagery](https://forums.garmin.com/outdoor-recreation/outdoor-recreation/f/fenix-6-series/257645/birdseye-imagery).
- OSM-wiki: [Garmin/Fenix](https://wiki.openstreetmap.org/wiki/Garmin/Fenix), [Mkgmap](https://wiki.openstreetmap.org/wiki/Mkgmap).
- mkgmap: [kommandolinjevalg](https://www.mkgmap.org.uk/doc/options) (`--transparent`, `--draw-priority`, `--gmapsupp`); [Zoomies using mkgmap](https://terrycornall.wixsite.com/website/post/zoomies-using-mkgmap) — gjennomsiktig lag på fēnix.
- World of O: [Howto convert any orienteering map to a Garmin map](https://news.worldofo.com/2009/10/11/howto-convert-any-orienteering-map-to-a-garmin-map) (2009); freegeographytools: [Convert OCAD maps into Garmin format](https://freegeographytools.com/2009/convert-ocad-maps-into-garmin-format).
- Connect IQ API: [Toybox.WatchUi.MapView](https://developer.garmin.com/connect-iq/api-docs/Toybox/WatchUi/MapView.html).
