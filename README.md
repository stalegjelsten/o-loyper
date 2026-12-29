# O-løyper

O-løyper er et verktøy for orienteringsklubber: løypelegging, kartretting,
utskrift av kart, postutsetting og løpskontroll i skogen, og løp med
GPS-klokke. Det er en app i nettleseren (som kan installeres på telefonen og
virker uten dekning) og en server klubben kjører selv, der klubben deler
arrangementene.

Appen er på norsk, og laget for norske klubber: Eventor-innlogging,
medlemslista fra Eventor og ISOM/ISSprOM-kartnormene.

## Hva den gjør

Appen er delt i fem arbeidsområder:

- **Kart:** bakgrunnskartet fra OCAD eller OpenOrienteering Mapper, eller et
  bilde. Georeferering og kalibrering, arbeidsområde, kartopplysninger, en
  redigerer for småfeil i OCAD-kartet med endringsrapport til karttegneren,
  og sammenligning av to kartversjoner.
- **Løyper:** legg løypene i appen, eller les dem fra Purple Pen (.ppen) eller
  OCAD. Poster, strekk, klipp, terrengpåtrykk, klasser, kvalitetskontroll og
  versjoner. OCAD-løypefiler skrives tilbake som OCAD.
- **Utskrift:** arket og trykket: rammer, tekst, logo, postbeskrivelse,
  kartvinduer, flere løyper per ark, forhåndsvisning og PDF, og treningskart
  (maskering, korridor, mikroorientering, kart uten nord, karthusk og mer).
- **Poster:** utsetting og kontroll i skogen, også uten dekning: hvor langt
  hver post er kommet, sjekklister, problemer, kommentarer, oppgaver og
  loggspor for klubben.
- **Eksport:** GPX, IOF XML, CSV, postoversikt som PDF, råfilene, og kart til
  Garmin-klokke.

**Løp med klokka:** lag et løp av løypene, gi løperne en kode, og de løper
med Garmin-klokka (klokkeappen ligger i [`klokke/`](klokke/)). Et oppslag til
samlingsplassen med koden og fremgangsmåten skrives ut fra appen. Tidene og
GPS-sporene kommer til serveren, med resultatliste, strekktider og
avspilling av sporene. Brikketider kan hentes fra Eventor.

**Kartarkiv:** klubbens kart på serveren, med omriss i et oversiktskart, til å
starte nye løp fra.

Hjelpen i appen («?» øverst til høyre) viser hva som kan gjøres der du står,
og har veiledninger med omvisning.

## Sette opp en tjeneste for klubben

Det som trengs:

- en maskin med Docker og Docker Compose (en Raspberry Pi 4 med 2 GB holder)
- en adresse (et domene eller underdomene) som peker på maskinen
- portene 80 og 443 åpne inn til den

```sh
git clone <adressen til repoet> o-loyper
cd o-loyper
cp .env.eksempel .env
$EDITOR .env
docker compose up -d --build
```

I `.env` må i alle fall `DOMENE` og innloggingen fylles inn. Alt står
beskrevet i [`.env.eksempel`](.env.eksempel). Compose-fila starter appen og
[Caddy](https://caddyserver.com/), som henter og fornyer sertifikatet selv.
Den første byggingen tar noen minutter på en Raspberry Pi. Har maskinen alt
en proxy på 80 og 443, bruk `docker-compose.proxy.yml` i stedet (se
`.env.eksempel`).

### Ferdig bilde

I stedet for å bygge selv kan dere hente et ferdig bilde fra GitHub Container
Registry. Det bygges for arm64 (Raspberry Pi) og x86 for hver endring på
`main` (`latest`) og hver versjon. Sett i `.env`:

```sh
BILDE=ghcr.io/stalegjelsten/o-loyper:latest
```

og start med `docker compose pull` og `docker compose up -d` (uten
`--build`). Bildet har kildekoden det er bygget av med seg (se «Lisens»).

### Innlogging

`INNLOGGING` i `.env` velger hvordan folk logger inn:

| Verdi | Hva det er |
| --- | --- |
| `passord` | Ett felles passord (`APP_PASSORD`). Alle som er inne, kan alt. Standard. |
| `eventor` | Med Eventor-brukeren. Bare klubbens medlemmer slipper inn, og hvert arrangement har tilgangsnivåer. Krever klubbens API-nøkkel. |
| `lokal` | Brukere med brukernavn og passord på serveren, for klubber uten Eventor. Den første administratoren lages med en lenke serveren skriver i loggen (`docker compose logs o-loyper`). |
| `passkey` | Passnøkler, ved siden av `eventor` eller `lokal`. |

### Ellers i `.env`

| Variabel | Hva den gjør |
| --- | --- |
| `INSTANSNAVN` | Navnet tjenesten har hos dere, for eksempel «Heimby-løyper». Standard: O-løyper. |
| `PERSONVERN_ANSVARLIG`, `PERSONVERN_KONTAKT` | Hvem som er ansvarlig, og hvor man spør, i personvernerklæringen på `/personvern`. Fyll dem inn. |
| `SPOR_LEVETID_DAGER` | Hvor lenge GPS-sporene tas vare på. Standard: 180 dager. |
| `ARRANGORSYSTEM` | Koblingen til et arrangørsystem (klasseplan, postregister og brikketider). Av som standard. |
| `VARSEL_URL`, `TJENESTE_NOKKEL` | Ping til et annet system når en ny løypeversjon tas i bruk, og nøkkelen et slikt system slipper inn med. |

En endring i `.env` trenger bare `docker compose up -d`, ikke en ny bygging.

### Klubbprofilen

Arkmalene med ramme og tittelfelt får klubbens kortnavn, farger, merke og
nordpil fra klubbprofilen, som også har kretsens godkjenningsmerke og klubbens utskriftsinnstillinger til
trening og nærløp. Den settes enklest i appen: «Innlogging» → «Klubbprofilen
…» for en administrator, eller «Klubbprofil» nederst på startsida med det
felles passordet.

Profilen kan også legges på serveren: en mappe med `klubbprofil.json` og bildene (se
`KLUBBPROFIL` i `.env.eksempel`). Den ligger i datavolumet og legges inn slik:

```sh
docker compose cp klubbprofil o-loyper:/data/
```

En profil lagret i appen går foran mappa. Bildene står også i logobanken i Utskrift. Uten profil er ramma svart og
tittelfeltet uten bilder.

Malene med «skråbånd» har en topp med skrå bånd i de to klubbfargene, og en
nordpil appen tegner i dem. Teksten er i Noto Sans, som følger med appen
(SIL Open Font License, `src/lib/trykk/skrifter/OFL.txt`). Titlene på sidene
under `/lop` er i Schibsted Grotesk (samme lisens, `public/skrifter/`).

Sponsorene og andre logoer klubben vil ha for hånden, legges enklest inn i
appen: «Klubbens logoer» i logobanken (bildeverktøyet i Utskrift), for en
administrator eller alle med det felles passordet. De lagres i databasen og
står i logobanken på alle enhetene. Med koblingen til arrangørsystemet på
(`ARRANGORSYSTEM=på`) står også sponsorene fra arrangørsystemet der: til
arrangørklubbene når løpet er koblet til et arrangement der, ellers til alle
klubbene der.

### Oppgradering og sikkerhetskopi

```sh
git pull
docker compose up -d --build
```

Med et ferdig bilde (`BILDE` i `.env`):

```sh
git pull
docker compose pull
docker compose up -d
```

Databasen og filene ligger i Docker-volumet `o-loyper-data`, ikke i bildet,
så en oppgradering rører dem ikke. En sikkerhetskopi av hele volumet:

```sh
docker compose stop o-loyper
docker run --rm --volumes-from "$(docker compose ps -aq o-loyper)" -v "$PWD":/ut \
  alpine tar czf "/ut/o-loyper-$(date +%F).tgz" -C /data .
docker compose start o-loyper
```

### Garmin-klokka

Klokkeappen bygges med Connect IQ SDK og `klokke/bygg.sh`, med adressen til
tjenesten som standardserver (`KLOKKE_SERVER`). Løperne kan også skrive
adressen selv i innstillingene til appen i Connect IQ. Se
[`klokke/README.md`](klokke/README.md).

## Personvern

Serveren lagrer navn på dem som arbeider i klubben, og for løp med klokka
løpernes navn, tider og GPS-spor. Hva som lagres, hvor lenge og hvem som får
det, står i personvernerklæringen på `/personvern`, som skrives ut fra
oppsettet. Et nytt klokkeløp er privat til arrangøren gjør det offentlig.
Administratoren kan finne, gi ut og slette resultatene og sporene til én
løper under «Innlogging» → «Innsyn og sletting for en løper». Klubben som
kjører tjenesten, er behandlingsansvarlig.

## Utvikling

Appen er React og TypeScript med Vite. Serveren er Node 24 med innebygd
SQLite, og TypeScript kjøres rett av Node.

```sh
npm ci
npm run dev         # appen, med HTTPS også lokalt
npm run server      # serveren (leser .env)
npm run typecheck
npm test
```

[`docs/teknisk.md`](docs/teknisk.md) beskriver hvordan appen og serveren er
bygget. [`CLAUDE.md`](CLAUDE.md) beskriver arbeidsområdene, reglene for
grensesnittet og hjelpen, og gjelder for alle som endrer koden, også med
Claude Code.

## Lisens

GNU Affero General Public License, versjon 3 eller senere
([LICENSE](LICENSE)). Den som kjører en endret utgave som en tjeneste for
andre, må gi brukerne kildekoden til den. Appen bruker
[ocad2geojson](https://github.com/perliedman/ocad2geojson), som har samme
lisens.

Lisensen krever at alle som bruker tjenesten over nettet, får tilbud om
kildekoden. Det gjør sida `/kildekode`, lenket fra startsida og
innloggingssida: den lenker til `KILDEKODE_URL` når den er satt, og gir ut
kildekoden bildet er bygget av (`/kildekode.tar.gz`, laget med `git archive`
i Dockerfile). Har du endret koden, er det altså din kode som gis ut.
Klokkeappen hører til den samme kildekoden; legges den ut i Connect
IQ-butikken, bør beskrivelsen der lenke til kildekoden.

OCAD er et varemerke for OCAD AG. O-løyper er ikke tilknyttet, godkjent eller
støttet av OCAD AG; appen leser og skriver OCAD-filer for å arbeide sammen med
OCAD. Purple Pen, OpenOrienteering Mapper, Eventor og Garmin er navn og
varemerker som tilhører sine eiere.
