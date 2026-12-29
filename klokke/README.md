# O-løyper: klokkeappen på Garmin

En Connect IQ-app (Monkey C) som viser vei til nærmeste post som gjenstår,
dirrer når du er framme, og lar deg krysse den av — for utsetting, kontroll,
innhenting og de øvrige trinnene arrangementet bruker. Bygget for fēnix 6X Pro,
men virker også på klokkene under.

## Klokker

Appen krever API 3.0 (`minApiLevel` i `manifest.xml`), og manifestet har
alle klokkene det er lastet ned enhetsfiler for i SDK Manager: fēnix 5–9
(med E, Pro og Solar), epix 2 og epix Pro, D2 Mach 2, Forerunner 70, 165,
170, 245, 255, 265, 570, 935, 945, 955, 965 og 970, og Instinct 3
og Instinct Crossover med AMOLED-skjerm. Alle bygger. fēnix 5, 5S, 5X,
5 Plus, 6 og 6X Pro, Forerunner 55, 165, 245, 255, 265, 935, 945, 955, 965 og
970, Venu, Venu 2, Venu Sq, vívoactive 3 og 5, Instinct 3 AMOLED og Instinct
Crossover AMOLED er prøvd i simulatoren; de andre ikke ennå. Klokker med
svart-hvit skjerm (Instinct E og 3 Solar) er ikke med: skjermen er for liten og trang til
tekstene, og fargene som sier noe, blir borte. `oppdater-enheter.py` holder dem utenfor.

### To små apper for klokkene med 128 kB

Hele appen er på rundt 130 kB kode, og har ikke plass på klokkene som gir en
app 128 kB: Enduro, fēnix 5, 5S, 6 og 6S, fēnix Chronos, Forerunner 55, 245,
645 og 935, Venu Sq og vívoactive 3. (fēnix
5X, 5 Plus og 6 Pro har 1,25 MB og får hele appen.) De får to mindre apper i
stedet, og kan ha begge samtidig:

- **O-løyper arrangør** har postutsettingen: vei til postene, avkryssing,
  sjekklister, radar, markeringer og kartbildet rundt posten. Den kan ikke
  løpe en løype, og en løpskode gir beskjeden «Feil app».
- **O-løyper løper** har klokkeløpene: løpskoden, løype og klasse,
  stempling, strekktider og sporet. Den kan ikke kobles til et arrangement,
  og en slik kode gir «Feil app».

Ingen av dem har klokkens innebygde kart eller o-kartet i fliser, som disse
klokkene ikke har. De ligger ikke i Connect IQ-butikken, og legges over med
kabel (se «Over på klokka»). En app som er lagt over slik, har ingen
innstillinger i Connect IQ-appen på telefonen: serveradressen er den appen er
bygget med (`KLOKKE_SERVER` eller `standardserver.txt`), og navnet og
løpskoden tastes på klokka.

**Minnet er grensa der.** fēnix 5 gir appen 123,8 kB. Arrangørappen bruker 95 kB av
dem uten poster, og hver post rundt 0,23 kB. Når postene lastes på nytt, ligger de
gamle og de nye der samtidig, så den tar rundt 60 poster (målt 29.12.2026, med
simulatoren). Kartbildet rundt posten tar 14 kB til, og vises bare når det er plass
til det, regnet til om lag 35 poster. Løperappen har rundt 6 kB igjen når den viser
strekktidene til en løype på 40 poster. Hver kB kode koster fire–fem poster, så
`./bygg.sh arrangor` og `./bygg.sh loper` stopper når appen blir større enn taket i
`bygg.sh`. Skal noe nytt inn, må noe annet ut, eller holdes utenfor med `(:hel)`:
«Knappene» er tegnet i hele appen og en vanlig meny i de små, og navnevelgeren er
bare i løperappen, siden det er navnet fra koden som føres på postene. Hele appen
starter ikke der («Out Of Memory Error»).

I koden er det én kildekode og tre bygg. Det som bare hører til klokkeløpene,
er merket `(:loper)`, og det som bare hører til postutsettingen, `(:arrangor)`;
`arrangor.jungle` holder det første utenfor, `loper.jungle` det andre. Der det
som er felles, spør etter noe som mangler, står en erstatning merket
`(:ikkeLoper)` eller `(:ikkeArrangor)` (de fleste i `Smaa.mc`, de for `Modell`
nederst i `Modell.mc`), som hele appen ikke har med. `(:hel)` er bare i hele
appen (skjermene med klokkens innebygde kart) og `(:liten)` bare i de små.
**Noe nytt som bare gjelder klokkeløp eller bare postutsetting, skal merkes**,
ellers vokser begge de små appene.

### Farger

Fargene går gjennom `source/Skjerm.mc`: `Skjerm.gronn(lys)` er det grønne for alt som er i
orden, `varsel` det som må gjøres noe med, og `dempet` det som ikke er det viktigste. De er
ulike i lyst og mørkt tema, siden gult og lysegrønt ikke leses på hvitt.

### Det som er likt på skjermene

Også i `Skjerm.mc`, så det samme står på det samme stedet overalt:

- **`Skjerm.topp`**: telefonen, klokkeslettet og GPS-en. Telefonen har en strek
  over når den ikke er tilkoblet, og er grønn med bølger når sporet kommer fram.
  GPS-en er tre stolper (`Skjerm.gps`): to eller tre er godt nok til å stemple.
  Den røde prikken er bare aktiviteten.
- **`Skjerm.opptak`**: aktiviteten nederst, med en rød prikk og tida når den går,
  to streker og «Pauset», eller «Ikke startet».
- **`Skjerm.knapp`**: hva en knapp gjør, som en bue ytterst på skjermen ved den
  fysiske knappen, med ett eller to ord. Bruk den i stedet for linjer som «START:
  velg». `stor` er for den viktigste knappen, og høyst to knapper vises av gangen,
  bortsett fra på bekreftelsen. Knappene klokka ikke har, tegnes ikke
  (`Skjerm.harKnapp`): der sveiper man.

**Ordet ligger langs buen.** Klokkene med skrifter som kan skaleres (fēnix 7 og
nyere, epix, Forerunner 165, 265, 955, 965 og 970, Venu 3 …) dreier det selv
(`drawRadialText`, merket `(:bueNy)`). fēnix 5 Plus, 6 Pro, 6X Pro, Forerunner 245
Music, 255 og 945 og de andre runde på 218–280 piksler får bokstaver som er dreid
ferdig, i en egen skrift i `resources-bue/` (`(:bueGammel)`), laget av
`ikon/bueskrift.py`. Den har små bokstaver uten c, q, w, x og z: en tekst med et
annet tegn står vannrett. Venu 2, vívoactive 5 og Instinct 3 AMOLED har for stor
skjerm til den skriften, men kan dreie et bilde: der tegnes hver bokstav i et lite
lerret, som så dreies (`(:bueBilde)`). Resten har ordet vannrett ved siden av buen
(`(:bueUten)`): de små appene, som ikke har minnet, og Venu. Firkantede skjermer har
en strek ved kanten. `oppdater-enheter.py` avgjør hvilken klokke som får
hva (`finn_bue`).

### Tekst som får plass

En linje øverst eller nederst på en rund skjerm har mye mindre plass enn en i
midten, og fontene er ulike fra klokke til klokke. `Skjerm.mc` regner ut hvor
bred en linje kan være der den står, og en ny tekst skal tegnes med en av disse,
ikke med `dc.drawText` rett:

- **`Skjerm.linje`** er for navn på arrangementer, løyper og klasser: i en mindre
  font når det trengs, og så kuttet på slutten («Klubbmesterskap me…»), så
  begynnelsen alltid synes.
- **`Skjerm.enAv`** er for faste tekster: den første i lista som får plass.
- **`Skjerm.linjeVedKnapp`** er for linja øverst på en skjerm der START har et ord
  til høyre, og `Skjerm.stort` og `Skjerm.avstand` for det ene som er stort: i en
  mindre skrift når den ikke får plass ved siden av ordet. `Skjerm.linjeVedBue` er
  for en linje i høyde med et ord langs buen.
- **`Skjerm.avsnitt`** er for meldinger midt på skjermen: slik de er delt, og
  ellers brutt mellom ordene over to til fire linjer.
- **`Skjerm.beskjed`** er for overskrifter og statuslinja: én linje, eller to
  der klokkeslettet ellers står.

Alle tekstene er målt i simulatoren på én klokke av hver av de 46 kombinasjonene
av skjerm og fonter (2026-12-28). Menyene (`Menu2`) bryter og kutter radene selv. Tittelen settes med
**`Skjerm.meny`**: klokkene fra før Connect IQ 4 kutter en tittel på to linjer, så der
tegner appen den selv (`Menytittel.mc`).

- **Kartskjermen** (`MapView`) finnes bare på klokker med kart; de andre
  hopper over den.
- **Lite minne.** fēnix 5, 5S og Forerunner 935 og 245 gir appen 128 kB, og
  har de to små appene over. Der ber arrangørappen om et kartbilde på
  skjermens størrelse i fire farger (hvitt, gult, grønt og mørkt for alle
  linjer), 14 kB i stedet for 57, og holder bare det ene bildet den viser. Dekker
  myr og bekker mer enn vegetasjonen, får utsnittet blått i stedet for grønt;
  åpent vann teller ikke, og er ellers hvitt med mørk kant. Paletten følger
  med hvert bilde. Er det for lite minne til bildet, fordi arrangementet har
  mange poster, viser klokka kompasset i stedet (`LEDIG_TIL_BILDET` i
  `Kartbilder.mc`).
- **Satellitter.** Klokka ber om det beste oppsettet den har: alle systemer
  på to frekvenser (L1+L5) på Forerunner 255, 265, 955 og 965, alle systemer
  på L1 på Forerunner 165, og SatIQ på Forerunner 970. fēnix 6X Pro og eldre
  bruker det som er valgt på klokka. Se `startPosisjon` i `KlokkeApp.mc`.
- **Kursen opp.** Forerunner 165, 255, 265, 955, 965 og 970 kan dreie et
  bilde (`drawBitmap2`, API 4.2), og viser kartbildet med retningen du peker
  opp. En rød kile i kanten viser nord, og **Kursen opp** i menyen slår det av.
  Utsnittet fyller skjermen: klokkene med AMOLED-skjerm (Forerunner 165,
  265, 965 og 970, 390–454 piksler) henter et eget, større bildesett på
  420 piksler av de samme 350 meterne, og skalerer det lille som skiller.
  Har serveren ikke det store settet, forstørres det vanlige bildet på 280. fēnix 6X Pro og eldre har
  kartets opp øverst, med en rød strek for retningen du peker.
- **API 4 og nyere** har ikke `new Graphics.BufferedBitmap`, bare
  `Graphics.createBufferedBitmap`. `monkey.jungle` velger utgave per klokke,
  og en ny klokke med API 4 eller nyere må føres opp der.

## Hvordan den snakker med løypeleggingen

Klokka når ikke appen på telefonen, bare serveren — gjennom Garmin Connect på
telefonen, over Bluetooth. Se «Garmin-klokke» i docs/teknisk.md og
`server/src/klokke.ts` for serverens halvdel.

- Hvert halve minutt sender klokka avkryssingene som ligger i kø (i bolker på
  opptil 20), og spør etter endringer. Når bare statuser er endret, svarer
  serveren med en kompakt statusstreng i stedet for hele postlista.
- Uten telefon eller dekning virker alt som før: postene er lagret i blokker
  på klokka, og avkryssingene ligger i køen til forbindelsen er tilbake. Ved
  feil økes intervallet gradvis (30 s → 60 s → 120 s) for å spare batteri, og
  nullstilles så snart telefonen kobler til igjen eller en post krysses av.
- Serveradressen settes i app-innstillingene i Garmin Connect IQ. Står den
  tom, gjelder standarden fra byggingen: `KLOKKE_SERVER` i miljøet, eller
  første linje i `standardserver.txt` her (utenfor git), som `bygg.sh` skriver
  inn i `source/Standardserver.mc`. Uten noen av dem sier klokka fra om
  adressen før en kode kan tastes.

## Bruk

1. I appen på telefonen: **Del med klubben → Koble klokke**. Du får en kode på
   seks sifre.
2. På klokka: START («tast kode»), og tast koden. OPP og NED endrer sifferet,
   START går til neste, BACK til forrige, og ut av velgeren fra det første. Mens
   koden sendes, står «Kobler...» (`Synk.kobler`); det er ingen feil, og har ikke
   fargen til en. Husker klokka et løp fra før, står det «velg løp» ved START.
3. Klokka har tre skjermer, som datasidene i en vanlig aktivitet. OPP og NED
   blar mellom dem:
   1. **Posten** du er på vei til: telefonen, klokkeslett og GPS-kvalitet øverst,
      modusen og hvor mange som er igjen («UTSETTING · 4 igjen»), postkoden,
      utstyrskrav (f.eks. `2 enh. + stativ`), kompasspil med nord-markør (`N`),
      avstand, postbeskrivelse, og nederst om aktiviteten går, er pauset eller ikke
      er startet. Ved START står det hva den gjør («sett ut», «hent inn»). Venter
      avkryssinger på å bli sendt, står «2 venter», og er posten valgt for hånd,
      «valgt 2/12» (den nest nærmeste av tolv), med «nærmeste» ved BACK. **Framme**
      står koden stort, med «Du er framme» og START i grønt. Når telefonen har
      tegnet kartbilder, viser den kartet rundt posten i stedet, med det samme på
      svarte lapper; hva START gjør, står der først når du er framme.
   2. **Kart**: o-kartet der du er, på klokkene som kan dreie et bilde, når
      telefonen har tegnet kartflisene; ellers klokkens innebygde Garmin-kart
      med alle postene. Se under.
   3. **Treningsdata**: klokkeslett, tid, distanse, høyde og puls.

| Knapp | Hva den gjør |
| --- | --- |
| START | Skjerm 1: åpne bekreftelse for posten. Skjerm 2: bytt mellom forhåndsvisning og panorer/zoom. Skjerm 3: pause / fortsett aktiviteten |
| Langt trykk på START | Marker stedet du står (kartfeil o.l.), se under |
| OPP / NED | Forrige / neste skjerm |
| Langt trykk på NED | Neste post (nærmere → lenger unna) |
| BACK | Skjerm 1: angre posten som nettopp ble ført, eller tilbake til nærmeste post. Ellers: lukk appen, og lagre eller forkast aktiviteten |
| Langt trykk på OPP | Meny: modus, marker her, løp en løype, skriv på telefon, radar, poster, gå til post, angre siste, lyst tema, del posisjon, synk, koble fra |

Et langt trykk er minst 0,7 sekunder. Klokka dirrer kort når du kan slippe, og
det som skal skje, skjer når du slipper. **Knappene** i menyen viser hva hver
knapp gjør i modusen klokka er i, med kort og langt trykk (`KnappeView.mc`), også i
et klokkeløp. De små appene viser det som en meny.

I et klokkeløp er det løpet knappene hører til:

| Knapp | Før start | Underveis | I mål |
| --- | --- | --- | --- |
| START | Start aktiviteten; går den, pause med meny | Pause med meny | Strekktider |
| Langt trykk på START | Pause uten meny | Pause uten meny | Pause uten meny |
| BACK (LAP) | Start løpet for hånd | Stemple for hånd, eller start draget | Lukk appen |
| OPP / NED | Forrige / neste skjerm | Forrige / neste skjerm | Forrige / neste skjerm |
| Langt trykk på OPP | Meny | Meny | Meny |

På datasiden gjør START det samme som før start og underveis, også i mål
(`startILop`). Står aktiviteten på pause, setter START den i gang igjen. Pausen har
sitt eget dirr, uten lyd (`Opptak.dirrSkift`): lyden for noe som er ferdig, hører til
en post som er ført. OPP og NED blar eller velger, og fører aldri noe.

Når du er innen 15 meter fra en gjenstående post (med brukbar GPS-kvalitet),
dirrer klokka med dobbel puls og velger den posten. Bekreftelsesskjermen har
modusen øverst, koden stort, et spørsmål («Stemmer koden?») og hva hver knapp gjør
ved knappen. START heter «videre» når koden eller sjekklista kommer etterpå:

- **START** bekrefter posten i aktiv modus (kort puls + pipelyd). Ved
  utsetting spør klokka alltid etter koden på enheten du henger opp:
  tallvelgeren står på postens kode, så er det riktig enhet, trykker du START
  gjennom sifrene. Er det en annen, retter du sifrene, og posten settes ut med
  den koden. Koder som ikke er tall (S1, F1) bekreftes rett. Klokkens
  GPS-posisjon og -kvalitet lagres på posten, så det i ettertid kan sjekkes mot
  kartet (georeferering, GPS-signal, riktig sted).
- **OPP** melder **problem** på posten. Klokka spør først («Problem på 31?»,
  `ProblemDelegate`), med «Nei» øverst og valgt: OPP og NED blar overalt ellers,
  og statusen går til hele laget. To korte dirr uten lyd (`dirrProblem`) sier at
  det er meldt.
- **NED** ved kontroll: tast koden som faktisk henger der. Ellers gjør den
  ingenting.
- **BACK** avbryter.

Når posten er ført, viser klokka det i fire sekunder: «31 er satt ut», den neste
posten med avstand, og **BACK** for å angre (`tegnKvittering`,
`Modell.visKvittering`), på skjerm 1 og i radaren. Et hvilket som helst annet
trykk gjør det det pleier og tar kvitteringen bort, og den viker når du er
framme ved en ny post. Etterpå ligger **Angre** i menyen.

I kontrollmodus viser klokka en gul advarsel dersom det var du selv som satte
ut posten.

**Sjekkpunkter.** Har arrangementet sjekkpunkter på trinnet (under «Trinn og
sjekklister» i appen), viser klokka dem etter START på bekreftelsen, før
koden tastes: ett og ett, med hele teksten. START huker av og går videre, NED
sier at det ikke er gjort, OPP går tilbake, og BACK går tilbake til
bekreftelsen uten at noe er ført. Er alle huket av, føres posten med en gang;
ellers sier en side hvor mange som står igjen, og START bekrefter likevel.
Hakkene følger avkryssingen til serveren (`a` i meldingen) og står på posten
i appen med ditt navn, og hakk andre har satt, står ferdig huket av på
klokka. Angres avkryssingen, forsvinner hakkene på trinnet også.

### Løpe en løype (klokkeløp)

Verten lager et løp i appen («Løp med klokka» i menyen bak tittelen eller i
**Spor**-området), krysser av løypene og får en kode på seks sifre. Mange kan
bruke den samme koden så lenge løpet er åpent, og ingen trenger å logge inn:
koden tastes på klokka (START før klokka er koblet, eller **Løp en løype** i
menyen), og telefonen er bare broen gjennom Garmin Connect. Klokka husker
forrige løpskode med navn og dato, og foreslår samme løp ved neste oppstart
(eller lar deg taste en ny kode). Navnet på resultatet og sporet er én
innstilling (`navn`), den samme på klokka og i Connect IQ-appen på telefonen:
skrives det på klokka (**Navnet ditt** i menyen, eller ved første løp), går det
rett i innstillingen (`Modell.settLopernavn`), og telefonen viser det. Et navn
fra en eldre versjon (`lopernavn` i Storage) flyttes dit når appen åpnes
(`Modell.flyttLopernavn`). Innstillingene i Connect IQ-appen på telefonen har
også **Klubb** og **Eventor-ID** (begge valgfrie, `klubb` og `eventorId`), som
sendes med resultatet (`klubb` og `eid`). Klubben står ved navnet i
resultatene, og Eventor-ID-en knytter sporet til brikketidene fra Eventor
(`brikkekobling`), også når flere i løypa har samme navn.

1. Har løperen ikke satt navn ennå, spør klokka etter det først (`TekstView`).
   Bokstavene står over hverandre, så OPP går til den forrige og NED til den
   neste; START velger, «OK» lagrer, og BACK sletter den siste.
   Deretter velges løype (og ev. klasse), og **hvem som ser løpet**: det kan være
   «Offentlig» (på tjenesten, navnet fra `INSTANSNAVN` eller vertsnavnet) eller
   «Privat». Privat stempler klokka som ellers, men verken sporet eller tidene
   forlater klokka (`Lop.privat`: `Lop.usendt` er alltid usann, og
   `Lopsspor.vedPosisjon` tar ikke opp) — for den som bare vil ha stemplingene
   for seg selv. Spørsmålet kommer også når løpet har én løype.
2. **Oppvarming og start:** Aktiviteten på klokka starter ikke automatisk før
   løpet starter — løperen kan fritt starte, pause og lagre/forkaste oppvarming
   med **START** (pausemenyen har **Fortsett**, **Lagre oppvarming**, **Forkast
   oppvarming** og **Lagre og lukk appen**). Gå til starttrekanten: klokka viser
   stort hvor langt det er, og når du er i den, dirrer den kort og viser et grønt
   felt med «LØP!». **Tidtakingen starter når
   du forlater starttrekanten for siste gang** før første post er stemplet
   (oppvarming gjennom start overskrives automatisk av siste utgang), og sikrer
   at aktiviteten går med ny runde. Vil du starte for hånd (eller har løypa
   ingen start), trykker du **LAP** (BACK, «start nå») og bekrefter «Start
   løpet?» med **START**.
3. Klokka stempler den neste posten når GPS-en er innenfor radiusen verten
   valgte, i rekkefølgen løypa har — med to korte dirr og en lyd. Svak GPS
   stempler ikke. Øverst står et lite telefonikon: med en strek over når
   telefonen ikke er tilkoblet, og grønt med bølger når sporet kommer fram
   underveis (`Synk.sporesNaa`). At telefonen er borte, er ingen feil i et løp,
   og står ikke som tekst (`Synk.uteAvKontakt`). Skjermen (`LopView.mc`) viser
   klassen og løypa, tiden stort, posten den venter på («Post 2 · 102»), og nederst
   distansen fra start (km) og pulsen; ingen pil og ingen avstand til posten: det
   er orientering. Strekktidene står i mål. Er den store tida noe annet enn tida i
   løypa, står det under: «IGJEN» og «OVER TIDA» i en poengløype, «DRAG 2 AV 5» og
   «PAUSE» i en intervalløype. Distansen og pulsen viker når noe må gjøres: ved
   svak GPS («stemple» ved BACK), etter LAP, og når aktiviteten står på pause.
   Etter en stempling viser klokka hvor posten står i løypa, med avstand og
   kompassretning (`Lop.etterStempling`): etter GPS-stempling så lenge du er
   innenfor radiusen («31: 12 m NØ»), etter stempling for hånd i et halvt
   minutt («31 er 45 m SV»). Da ser løperen om løypa eller georefereringen
   er litt forskjøvet.
4. **Stemple for hånd og pause:** vil ikke GPS-en, trykker du **LAP** (BACK), og
   klokka spør «Stemple 104?». **START** bekrefter, **LAP** igjen angrer, og
   etter ti sekunder glemmes det. START etter LAP hører til spørsmålet, kort
   eller langt, og setter aldri aktiviteten på pause (`fangStart`): tok GPS-en
   posten før du rakk å svare, var tiden ute, eller trykker du to ganger, skjer
   det ingenting, og klokka viser at posten er stemplet, eller «Aktiviteten
   går». Det varer til fem sekunder etter spørsmålet (`Lop.vernTil`). Kommer
   LAP rett etter at GPS-en stemplet, gjelder den posten GPS-en tok, og klokka
   svarer «104 er stemplet» framfor å spørre om den neste (`Lop.gpsNettopp`).
   **START** ellers setter aktiviteten på pause
   (med pausemenyen **Fortsett** / **Lagre og lukk appen** / **Forkast og lukk
   appen**) og gjenopptar den; tidtakingen i løypa går uansett, som i
   orientering ellers, og skjermen sier det («Tida i løpet går»). Lukkes appen midt i løpet, stempler klokka ikke og tar
   ikke opp spor før den er åpnet igjen, så **Lagre og lukk appen** spør en gang
   til da (`lagreOgLukk`). Menyen (langt
   trykk på OPP) har det du trenger der og da, først: **Stemple**, **Hopp over**,
   **Vis vei** og **Kart**, så **Fri rekkefølge** og **Gi opp** (resten av postene
   mangler), så aktiviteten og innstillingene, og sist **Lukk appen** og **Forlat
   løpet** — BACK lukker ikke appen midt i løpet.
   **Fri rekkefølge** i menyen (`Lop.fri`, `Lop.settFri`) avbryter rekkefølgen:
   klokka stempler den posten du er ved, som i en poengløype (`sjekkFritt`), og
   skjermen viser hvor mange som er tatt og hvilken som er nærmest. **Følg
   rekkefølgen** går videre fra den siste som ble stemplet. En post som står
   flere ganger i løypa, stemples én gang per besøk. Er postene tatt i en annen
   rekkefølge enn løypas, får resultatet ingen plass (`iRekkefølge` i
   `src/lib/klokkelop.ts`), og bare strekk løpt rett fra post til post i løypa
   sammenlignes.
   **Hjelp:** lar verten det (avkrysningen «Løperne kan få hjelp på klokka»,
   på som standard), har menyen **Vis vei** (pil og avstand) og **Kart**
   (o-kartet med løypa, når arrangementet har kartfliser, med kursen opp på
   klokkene som kan dreie et bilde og kartets opp på de andre; ellers
   klokkens eget kart, på klokker med kart). De ligger ikke blant skjermene OPP/NED blar i, så et
   feiltrykk ikke gir hjelp. Strekket du er på når en av dem åpnes, og
   strekk du stempler mens den står åpen, merkes med † i resultatene, og
   teller ikke når beste strekk regnes ut (`Lop.hjelpVises`,
   `source/LopHjelp.mc`). Før start viser de vei til starttrekanten, uten
   merke.
   **Kartet uten telefon:** når løypa er valgt, henter klokka flisene langs
   løypa, og så resten av området rundt, og legger dem i Storage
   (`Kartlager.mc`). Løpeskjermen viser «Kart 40 %» eller «Uten o-kart»
   før start (`kartstatus`); er kartet klart, står det ingenting. En flis er rundt 13 kB og en løype på
   4 km har rundt 45; simulatoren gir 10 MB. Blir det fullt, kastes fliser til
   fordel for sporet og løpet (`slippKart`). Mangler løpet kart, spør klokka igjen
   hvert halve minutt fram til start (`savnerKart`). Kartet slettes når løpet
   glemmes. De små appene for klokkene med 128 kB har det ikke.
   **Drag og pauser** (`LopDrag.mc`): i en intervalløype er noen av postene
   slutten på et drag, pausen, og starten på det neste. Serveren sender hvilke
   (`d` i svaret med postene). Når en slik post stemples, dirrer klokka som i
   mål og viser «Drag 1: 4:32», og den store tida går over til å vise hvor
   lenge pausen har vart. Ingenting stemples i pausen. **Neste drag begynner når
   du løper fra posten.** Å stå utenfor ringen, eller at GPS-en driver ut av
   den, er ikke nok: klokka følger med på om du står stille (høyst 8 m fra samme
   sted i 10 sekunder, `staar`), og starter først når du er ute av ringen og har
   holdt løpefart i tre posisjoner, eller er 50 m unna (`loper`). Tida regnes
   likevel fra da du sist sto stille ved posten, eller passerte den etterpå
   (`gikk`). Kommer du tilbake i ringen, eller blir stående i 20 sekunder
   mindre enn 50 m unna (`venter`), før neste post, går pausen videre. Starten på
   det første draget går etter de samme reglene. **LAP** og så **START** («Start
   drag 2?») starter draget med en gang, og låser det, til en felles start på
   signal.
   Underveis viser den store tida draget du er på («DRAG 2 AV 5»). Stemples
   posten for hånd et stykke unna, varer pausen til du løper derfra. Bommet
   GPS-en på en post i draget, er draget likevel over når du har stått 20
   sekunder ved posten det slutter ved (`sjekkSlutt`), også når målet er på
   samme sted. Stopper du like utenfor ringen (høyst 15 m), slutter draget også
   da, fra da du stoppet, og målet stemples ikke mens et drag slutter like ved. Sluttida og strekktidene i mål er uten pausene, og dragene står
   øverst. Hver pause er en egen runde i Garmin Connect. Tidene som sendes
   (`t`), har pausene i, og avgangene følger med (`a`: `[plass, sekunder fra
   start]`, og 1 til slutt når draget ble startet for hånd), også når bakgrunnen
   sender (`Bakgrunn.mc`). Når sporet er sendt, regner serveren dragene på nytt av
   det (`src/lib/dragpause.ts`), og går foran klokka, unntatt for et drag startet
   for hånd. Med **Fri rekkefølge**
   har løypa ingen drag.
5. **Tida stopper i mål**, når du kommer dit. Målet stempler også om poster
   mangler, men først etter at du har stemplet
   minst én ordinær post og vært et stykke unna målet, så oppvarming gjennom
   start og mål ikke avslutter løpet. Bommet GPS-en på en post, venter klokka på
   den resten av løpet; serveren finner da postene igjen i sporet når det er
   sendt (`finnManglende` i `src/lib/stempling.ts`), og merker dem med ≈.
   I en gaflet løype er hver gafling en egen løype i lista. Har verten tildelt
   løperen en, står den først, med «Din:» foran (`rekkefølgeFor` i
   `src/lib/klokkelop.ts`). Rekkefølgen huskes på serveren for hver klokke
   (`klokkelop_rekkefolge`), siden klokka kjenner løypa på plassen i lista.
6. I mål viser klokka «Fullført» eller hvor mange poster som mangler, tiden, og
   plassen i løypa når serveren har svart. **START** («strekk») viser strekktidene. Når tidene og sporet er
   sendt (telefonen i nærheten), regner serveren dem om, her og i
   resultatlista: hver post flyttes dit
   sporet var nærmest den, midt i ringen, i stedet for der klokka kom innenfor
   radiusen, og en post stemplet for hånd står. Med dem følger hvor langt bak
   den beste du var på hvert strekk, og plassen der, i klassen
   (`GET /api/klokke/lop/strekk/:n`, `src/lib/klokkestrekk.ts`). Klokka spør
   igjen hver gang strekktidene åpnes, siden flere kan ha kommet i mål.
   **Løp på nytt** i menyen gir et nytt forsøk, som blir en egen rad.
7. Det siste løpet som er over, huskes for seg (`Lop.forrige`, «forrigeLop»):
   tastes den samme koden igjen, eller velges en ny løype, står
   **Strekktider** («Forrige gang») fortsatt i løpemenyen.

**Aktiviteten går videre etter mål**, til du velger **Lagre og lukk appen**
(BACK i mål), så nedjoggen kommer med — som når postene er ferdige i
postutsettingen. Målskjermen viser det med en rød prikk og tida i aktiviteten, som
løper (`Skjerm.opptak`). Datasiden viser tida og distansen for hele aktiviteten,
«TID TOTALT» og «KM TOTALT». Nedjoggen er en egen runde i Garmin
Connect, og er ikke med i sporet som sendes til serveren: det slutter i mål.
START viser strekktidene der, så aktiviteten settes på pause, og i gang igjen,
med et langt trykk på START.

Tidene sendes ved start, etter hver post og i mål, hver gang med alt, og
venter på klokka uten dekning. Verten ser resultatene og strekktidene i
dialogen, og løperne på `/lop/<koden>`. **Forlat løpet** i menyen glemmer
løpet på klokka, og går tilbake til postutsettingen, eller dit koden tastes når
klokka ikke er koblet til et arrangement. Se `Lop.mc`, `LopView.mc` og
`server/src/klokkelop.ts`.

**Sporet.** Fra starten til mål tar klokka vare på hver posisjon, ett punkt
i sekundet, uten at telefonen trenger å være med (`Lopsspor.mc`). Sporet går
i biter på fem minutter i Storage, hver med nøkkelen til løpet, og sendes til
`/api/klokke/lop/spor` når klokka har forbindelse: underveis om telefonen er
med, ellers fra bakgrunnen når appen er lukket (`Bakgrunn.mc`): appen ber
om en tur hvert femte minutt når den lukkes med noe som venter, og turen
sender resultatet og bitene til alt er framme. Bakgrunnen skriver i Storage,
og det krever Connect IQ 3.2; på fēnix 5 melder den seg av, og resten sendes
neste gang appen er åpen ved telefonen. Bitene sendes også etter at løpet er
glemt eller et nytt har begynt. Biten som fylles, skrives hvert minutt. Blir
det mange biter som venter, tas færre punkter (hvert andre, så hvert femte
sekund), og over taket ingen. Det gir om lag fem timer på en klokke med lite
minne og over åtte på de andre.

**Pulsen** er en helseopplysning, og følger bare med når løperen har sagt ja.
Første gang et løp skal deles, spør klokka «Send pulsen?» (`lagPulsvalg` i
`LopView.mc`), med «Nei» først. Svaret huskes («lspuls» i Storage,
`Lopsspor.sendPuls`), BACK er ikke noe svar, og «Puls i sporet» i løpemenyen
endrer det. Etter et nei sendes den heller ikke for biter som alt venter. Den tas
hvert femte sekund, også på pause, og står for seg i biten (`h` i meldingen), så
en server fra før den kom, leser sporet som før. Klokka slår selv på pulsmåleren
(`slaaPaaPuls`). Et privat løp har verken spor eller puls.

Serveren fletter bitene inn i sporet til
resultatet, og appen spiller det av under «Spor fra løpet» i «Loggspor». Se
`docs/avspilling-av-spor.md`.

### Aktivitet til Garmin Connect og Strava

Når du har valgt modus (utsetting, kontroll, innhenting …) ved oppstart, tar
klokka opp en vanlig aktivitet (terrengløp) — har arrangementet bare én modus,
med en gang postene er der. Ingenting tas opp før det, og klokka sier
«Aktiviteten tas opp» og dirrer når opptaket starter. Lukker du modusvalget
uten å velge, starter du opptaket med START på treningsdataskjermen eller
**Start aktiviteten** i menyen. Den heter «Postutsetting», eller «O-løp» når klokka
er i et klokkeløp, uansett hvilken knapp som startet den (`Opptak.navn`). Du velger
**Lagre og lukk appen** eller **Forkast og lukk appen** når du trykker BACK. Å
forkaste spør en gang til før aktiviteten slettes. En lagret aktivitet hentes av Garmin Connect ved neste synk, og går
videre til Strava og det andre Connect er koblet til. Blir appen lukket uten
at du har valgt, lagres opptaket hvis det er lengre enn to minutter. START på
treningsdataskjermen setter aktiviteten på pause, i et klokkeløp med menyen.

Når alle postene er ferdige, viser skjerm 1 pil og avstand tilbake til der økta
startet — første brukbare GPS-posisjon etter at appen ble åpnet — så du finner
bilen også på en klokke uten kart. Startpunktet huskes om appen lukkes
underveis, og glemmes når du lukker appen selv.

Økta er ikke over: kartskjermen og treningsdataene
er der som før, og aktiviteten tas opp til du avslutter — på vei tilbake til
bilen, for eksempel. Kartskjermen følger deg som før, nå uten postmerker.

Hver post du krysser av, blir en runde i aktiviteten, så Garmin Connect og
Strava viser tid og distanse mellom postene. En problemmelding gir ingen runde,
og heller ikke en avkryssing mens aktiviteten står på pause.

**I et klokkeløp er rundene delene av økta, ikke postene** (`Opptak.nyRunde`):
Oppvarming, Løpet og Nedjogg, og i en intervalløype Oppvarming, Drag 1, Pause 1,
Drag 2 … og Nedjogg. Strekktidene per post står i O-løyper. Hva runden er
(`Lop.rundeNaa`), står i to egne felt på hver runde i fit-fila
(`FitContributor`): `runde` med navnet, og `intensity` med FIT-formatets egen
kode (0 aktiv, 1 hvile, 2 oppvarming, 3 nedtrapping), merket som felt 23 i
lap-meldingen, for programmene som leser den. Garmin Connect viser navnet i
rundene som «Del av løpet» (`resources/fit/fit.xml`), men bare for en app fra
Connect IQ-butikken. Går løperen gjennom starttrekanten flere ganger, blir
rundene før siste utgang også oppvarming, og en falsk start på et drag blir pause
(`Opptak.merkRunde`). Kommer du i mål mens aktiviteten står på pause, begynner
nedjoggen når den går igjen.

### Markere et sted

Langt trykk på START (eller **Marker her** i menyen) gir en kort liste:
Kartfeil, Sti/vei, Vegetasjon, Fare og Annet. Velg ett, så blir stedet du står
en åpen kommentar i løypeleggingen, med kategorien som tekst og ditt navn. Du
trenger ikke skrive noe. Markeringen går i samme kø som avkryssingene og venter
på dekning på samme måte. Serveren stedfester den med postene: hver post finnes
både i kartmillimeter og i grader, så den kan regne GPS-posisjonen om til et
punkt i kartet, se `src/lib/klokkemerke.ts`. Uten GPS-posisjon blir ingenting
markert, og klokka sier fra.

**Strekk.** Er det feil langs en strekning, ikke på ett punkt (en sti som ikke
finnes, et hogstfelt som er større enn på kartet), velger du **Strekk herfra**
øverst i lista og så kategorien der det begynner. Gå langs det som er feil.
Klokka tar et punkt for hver 10. meter (høyst 80, så tynnes de), og øverst på
skjermen står «Strekk 120 m» så lenge det varer. Der det slutter, gir langt
trykk på START **Avslutt strekk**, eller **Avbryt strekk** om du angrer.
Strekket blir én kommentar med en linje i kartet og lappen midt på. Endene kan
rettes i appen med **Flytt endene**. Strekket forsvinner om appen lukkes før
det er avsluttet.

Vil du si mer enn kategorien, velger du **Skriv på telefon** i menyen etterpå.
Garmin Connect viser da et varsel på telefonen, og et trykk på det åpner
markeringen i løypeleggingen, der du kan skrive eller diktere. Lenka har ingen
nøkkel, så den virker i nettleseren der arrangementet alt ligger. På iPhone
åpner den i Safari, ikke i appen på hjemskjermen; de to har hvert sitt lager.

Appen minner også om det selv: åpner du løypeleggingen på telefonen innen tolv
timer, står markeringen din som en linje øverst, med **Skriv mer**. Det virker
også i appen på hjemskjermen på iPhone.

### Ordene

Det samme heter det samme på alle skjermene:

| Bruk | Om | Ikke |
| --- | --- | --- |
| aktiviteten | det Garmin tar opp | opptak, klokke, økt |
| løpet | tidtakingen i løypa | aktivitet |
| lukk appen | avslutte appen | avslutt |
| forlat løpet | glemme løpet på klokka | avslutt løpet |
| gi opp | slutte uten å fullføre | – |

### Menyvalg

- **Modus**: bytt mellom arrangementets aktive trinn (utsetting, kontroll, innhenting, merking m.m.).
- **Marker her**: som langt trykk på START.
- **Skriv på telefon**: åpner siste markering på telefonen. Vises når du har markert noe i økta.
- **Radar**: enkel 2D-oversikt med de nærmeste postene rundt deg, rotert etter kompasset. OPP («+») går nærmere og NED («-») lenger ut (100–1000 m), START bekrefter målposten, som er størst og grønn.
- **Kursen opp**: på klokkene som kan dreie kartbildet, se «Klokker». På som standard.
- **Bare mine**: står på fra start. Har du fått poster på aktivt trinn, ser du bare dem; uten tildelinger viser klokka alle postene. Slå det av for å se alle uansett.
- **Knappene**: hva hver knapp gjør nå, med kort og langt trykk. Står også i løpemenyen.
- **Angre**: angrer siste avkryssing i økta, som BACK mens kvitteringen står.
- **Lyst tema**: sort på hvitt for bedre lesbarhet i sterkt sollys på MIP-skjerm.
- **Del posisjon**: legger ved klokkens GPS-posisjon ved hver synk (hvert halve minutt), så klubben ser deg i kartet. Imellom samler klokka sporpunkter — hvert 5. sekund når du har flyttet deg 10 m, ellers hvert halve minutt — og sender dem med neste synk, så loggsporet i appen blir tett. Den er **på** ved oppstart og kan slås av her.

### O-kartet i fliser

Klokkene som kan dreie et bilde (`kanDreieKart`, API 4.2) viser selve
o-kartet der du er, ikke bare rundt posten (`source/Fliskart.mc`). Telefonen
tegner kartet rundt postene, 300 m ut fra dem, i fliser på 128 × 128 piksler
(1,25 m per piksel) i den samme kartflaten som bildene rundt postene, og
laster dem opp i porsjoner under et eget merke (`fv`), så en post som
flyttes, ikke tegner alle flisene på nytt (`FLIS_PIKSLER` i
`src/lib/klokkekart.ts`). Tomme fliser sendes ikke. Serveren gir dem som
fargeløp, som bildene: `/api/klokke/flis/<fv>/<i_j>/<rad>/<antall>`, og i et
klokkeløp `/api/klokke/lop/flis/…` med løpsnøkkelen; merket, flisenes side og
avbildningen står i løpsoversikten (`k`).

Klokka henter flisene som synes, nærmest deg først, og så en ring rundt, og
holder de siste 24 i minnet (16 kB hver; færre om grafikkminnet er fullt).
Den limer dem inn i ett lerret rundt deg, som dreies med kursen opp, og limer
på nytt når du har flyttet deg 24 piksler (30 m) eller en flis kommer.
Postene tegnes oppå: lilla ring for det som gjenstår, grønn for det som er
ferdig, og posten klokka viser vei til i rødt; i et klokkeløp løypa
med starttrekant, strekk og mål. START bytter mellom kursen opp og kartets
opp. «Kartbilde» av i menyen gir Garmins kart igjen.

I postutsettingen hentes flisene over telefonen, som bildene: uten telefon står
det kartet som alt er hentet, og resten er hvitt. I et klokkeløp er flisene
langs løypa lagret på klokka før start (`source/Kartlager.mc`, se «Løpe en
løype»), og der har også klokkene som ikke kan dreie et bilde, kartet: uten
dreining og forstørring, med så mange fliser i minnet som det er plass til.

Telefonen tegner flisene når en klokke er koblet til arrangementet, eller når
«Løp med klokka» har vist et åpent løp der løperne kan få hjelp
(`StoredEvent.klokkeløpskart`). Dialogen sier når de er lastet opp.

### Kartskjermen

På klokker uten kartflisene er kartskjermen et vanlig kart som når du løper (`MapTrackView`): det følger
deg, med klokkas navigasjonspil i nedre del av skjermen (om lag 70 % ned), så
du ser mer av det som ligger foran. Postene som gjenstår står som merker med
koden som etikett: rød blink er posten klokka viser vei til, lilla ring de
andre. Ferdige poster er ikke med, og postene styrer ikke utsnittet. Om kartet
vender med kursen opp eller nord opp, bestemmer klokkas egen kartinnstilling
(på fēnix: **Kart → Orientering → Kursen opp**); en Connect IQ-app kan ikke
dreie det selv. Legger du inn orienteringskartet som en Garmin Custom Map
(`.kmz`) i `GARMIN/CustomMaps/`, vises det under merkene. START gir
panorering og zoom; da tar kartet OPP/NED selv, og BACK går tilbake.

Klokker med kart som ikke kan følge deg, får i stedet en oversikt (`MapView`)
som rammer inn målet og deg, med ferdige poster som grønn hake.

## Bygging

```bash
./bygg.sh          # bygger bin/postutsetting.prg med streng typesjekk (-l 3 -O 2 -w)
./bygg.sh sim      # bygger, og starter appen i simulatoren
ENHET=fenix5 ./bygg.sh sim   # en annen klokke enn fēnix 6X Pro
./bygg.sh test     # enhetstestene, `(:test)` i *Test.mc, i simulatoren
./bygg.sh arrangor # «O-løyper arrangør» for fēnix 5, bin/o-loyper-arrangor.prg;
                   # stopper når appen er blitt for stor for minnet
./bygg.sh loper sim          # «O-løyper løper», og starter den i simulatoren
ENHET=fr245 ./bygg.sh loper  # en annen av klokkene med 128 kB
./bygg.sh enheter  # synkroniserer manifestene, jungle-filene og ikoner mot SDK Manager
./bygg.sh alle     # hver klokke til bin/alle/<enhet>.prg, og de små appene til
                   # bin/alle/<enhet>-arrangor.prg og -loper.prg (fra main, utenfor git)
./bygg.sh beta     # pakka til beta-appen i Connect IQ-butikken, bin/O-loyper-beta.iq
./bygg.sh pakke    # pakka til appen for alle i butikken, bin/O-loyper.iq
```

**Flere klokker.** Kompilatoren kan bare bygge for modeller som er lastet ned i
Connect IQ SDK Manager under *Devices*. Last ned alle klokkene du vil støtte
der (f.eks. fēnix 6/6S/6 Pro, Forerunner 245M/255SM/265S/745/945 LTE, Enduro,
Venu 2/3, vívoactive 4/5, MARQ, tactix, Descent m.fl.), og kjør deretter
`./bygg.sh enheter`. Skriptet (`oppdater-enheter.py`) leser `compiler.json` for
hver klokke, oppdaterer `manifest.xml` og `monkey.jungle` (API 3 vs. API 4+, og
ikonstørrelse), og lager eventuelle nye startikoner med `rsvg-convert`.
Klokkene med 128 kB eller mindre til en app skriver det i stedet i
`manifest-arrangor.xml`, `manifest-loper.xml`, `arrangor.jungle` og
`loper.jungle`, så `manifest.xml`, og dermed pakka til butikken, bare har
klokkene med plass til hele appen.

**Startikonet** tegnes av `ikon/ikon.svg` i størrelsen hver klokke vil ha, med
`ikon/lag.sh`, som også tegner heltebildet til Connect IQ Store,
`ikon/butikk-helt-1440x720.png`, av `ikon/helt.svg`. Butikkikonet,
`ikon/butikk-ikon-500.png`, er et eget bilde av klokka med kartet; butikken
vil ha omslagsbildet under 300 KB, så det lastes opp som
`ikon/butikk-omslag-500.jpg` (JPEG i kvalitet 90).

**Connect IQ-butikken.** Butikken kjenner en app på id-en i `manifest.xml`,
og en beta-app må ha sin egen id. `manifest.xml` har id-en til appen som
publiseres for alle; `./bygg.sh beta` bytter den med `BETA_ID` fra
`bygg.sh` i en midlertidig kopi, så betaen kan lastes opp med avkrysningen
«Beta App» uten at noe rettes for hånd. Merk at Garmin sin «Beta App»-modus kun
gjør appen synlig for din egen utviklerkonto; for at andre i klubben skal kunne
laste den ned fra butikken, må appen publiseres som vanlig app (gjerne merket
«Beta» i tittel/beskrivelse først). Ingen av id-ene kan byttes etter at de er
lastet opp, og alle versjoner må signeres med den samme utviklernøkkelen: ta
vare på `~/.connectiq/developer_key.der`.

**Ingen hardkodet server i butikkpakker:** `./bygg.sh beta` og `./bygg.sh pakke`
ignorerer `standardserver.txt` og bygger med tom standardadresse, slik at ingen
enkelt klubbs adresse bakes inn i appen i Connect IQ Store. Hver bruker legger
inn sin klubbs HTTPS-adresse under innstillingene i Connect IQ-appen på
telefonen (skriver man bare `loyper.klubb.no`, legger klokka selv på `https://`).
Se [`PRIVACY.md`](PRIVACY.md) for personvernerklæring som kan lenkes fra
butikkoppføringen. Betaen og appen for alle er to ulike apper på klokka, med
hver sine innstillinger og hvert sitt lager: det som er koblet i den ene, følger
ikke med til den andre.

Skriptet trenger tre ting på maskinen:

- **Connect IQ SDK**, med `monkeyc` i stien. På Mac: `brew install --cask
  connectiq`. Garmin Express er ikke SDK-en.
- **Enheten «fēnix 6X Pro»** (og de andre klokkene du bygger for), lastet ned
  i Connect IQ SDK Manager under *Devices*. Det krever innlogging med Garmin-konto, og uten den svarer
  kompilatoren `Invalid device id`.
- **En utviklernøkkel** i `~/.connectiq/developer_key.der`. Den er personlig og
  skal ikke i git. Lag en med:

  ```bash
  mkdir -p ~/.connectiq && cd ~/.connectiq
  openssl genrsa -out developer_key.pem 4096
  openssl pkcs8 -topk8 -inform PEM -outform DER -in developer_key.pem -out developer_key.der -nocrypt
  ```

## Over på klokka

Koble klokka til Mac-en med kabel og kopier `bin/postutsetting.prg` til mappa
`GARMIN/APPS` på klokka. fēnix 6 bruker MTP, så på Mac trengs et program som
OpenMTP eller Android File Transfer for å se mappene. Appen dukker opp i lista
over aktiviteter og apper.

Klokkene med 128 kB får filene fra `./bygg.sh alle` i stedet:
`bin/alle/<enhet>-arrangor.prg` og `bin/alle/<enhet>-loper.prg` (for
eksempel `fenix5-loper.prg`), den ene eller begge. De er bygget uten
feilsøkingsinformasjon, som ellers tar over 5 kB av minnet på klokka.

## Kjente begrensninger

- **O-kart på klokka.** Klokker som ikke kan dreie et bilde (fēnix 6 og
  eldre, Forerunner 245, 935, 945), bruker klokkens innebygde topokart i
  postutsettingen (i et klokkeløp har de o-kartet, bortsett fra klokkene med
  128 kB). Vil du ha selve o-kartet under postmarkørene der, må det legges i
  `GARMIN/CustomMaps/` som en georeferert `.kmz`-fil. Garmin har ingen API for
  å sende kart til klokka.
- **Kartflisene uten telefon.** I postutsettingen henter klokka flisene over
  Bluetooth mens den har telefonen, og holder bare de siste 24. I et klokkeløp
  lagres de før start, men bare når telefonen er med til «Kart 40 %» er
  borte. Hvor mye en ekte klokke har plass til, er ikke prøvd; simulatoren
  gir 10 MB.
- **Garmin LiveTrack** kan ikke startes fra en Connect IQ-app, og posisjonene
  der når ikke løypeleggingen. Delingen med klubben går derfor gjennom serveren,
  som med telefonene.
- **Nøyaktigheten** som følger med en avkryssing er et anslag (10, 25 eller
  50 m for god, brukbar og svak GPS): klokka oppgir bare en karakter for
  GPS-kvaliteten, ikke meter.
