# Avspilling av spor

Plan for å spille av sporene fra et løp i etterkant: sporet klokka tok opp i
et klokkeløp, og spor løpere i klubben laster opp selv (GPX/FIT fra egen
klokke). Det bygges i dette repoet og i den samme containeren. Kartet,
løypene, georefereringen, sporleserne, strekktidene og tilgangen finnes her
allerede, og en egen tjeneste måtte laget dem på nytt.

## Rammer

- **Arbeidslager, ikke arkiv.** Sporene ligger på serveren så lenge løpet er
  aktuelt, og ryddes etter en tid. Det som skal ligge for alltid, går til
  Livelox. Plassen er ikke et problem.
- **Full oppløsning i bakgrunnen.** Hvert punkt lagres slik det kom, uten
  tynning, med tid i millisekunder og koordinatene med full presisjon, i
  tillegg til høyde og nøyaktighet når de finnes. Opplastede filer lagres også
  som de er, så de kan leses på nytt og sendes videre urørt.
- **Tynning bare der det tegnes.** Nettleseren tynner linja etter zoomen, men
  posisjonen i avspillingen, strekktidene og postsjekken regnes alltid av de
  rå punktene.

## Det som finnes i dag, og hvorfor det ikke holder

| Hva | Hvor | Begrensning |
| --- | --- | --- |
| Loggsporet fra klokka | `Modell.leggTilSpor` i `klokke/source/Modell.mc` | Et punkt hvert 5. sekund (10 m) eller hvert halve minutt, høyst 120 ventende, fem desimaler (`sporTekst`) |
| Loggsporene på serveren | `spor_punkt` i `server/src/store.ts`, `Posisjonslager` | Ryddes (`ryddSpor`), og appen holder høyst `SPOR_MAKS_PUNKTER = 5000` per enhet (`lib/posisjon.ts`) |
| Opplastede GPX/FIT | `lib/sporfil.ts`, `Filspor` i `lib/db.ts` | Bare på enheten som lastet opp, og tynnes til 20 000 punkter (`tynn`) |
| Klokkeløpet | `lib/klokkelop.ts`, `server/src/klokkelop.ts` | `Løpsmelding` har bare stemplingene, ingen posisjoner |
| Aktiviteten på klokka | `klokke/source/Opptak.mc` | Full FIT-fil, men den går til Garmin Connect, og appen kan ikke lese den tilbake |

Live-delingen og loggsporet skal fortsette å virke slik de gjør i dag. Sporene
til avspilling er noe annet og får sin egen vei.

## 1. Lagring på serveren

En ny modul, `server/src/lopsspor.ts`, med egen tabell:

```sql
create table if not exists lopsspor (
  id         text primary key,
  event_id   text not null,
  lop_id     text,            -- klokkeløpet, når sporet hører til ett
  resultat   text,            -- Løpsresultat.id, når det kom fra klokka
  loype      text,            -- Løpsløype.id eller løypenavn i arrangementet
  navn       text not null,   -- løperen
  kilde      text not null,   -- 'klokke' | 'fil'
  punkter    blob not null,   -- se formatet under
  original   blob,            -- den opplastede fila, urørt
  filnavn    text,
  opprettet  integer not null,
  oppdatert  integer not null
);
```

- **Format for punktene:** delta-koding av heltall, `lat`/`lon` × 1e7 (rundt
  en centimeter, mer enn GPS-en gir), tid i ms, høyde i desimeter og
  nøyaktighet. Pakkes med `zlib`, som Node har innebygd, så det trengs ingen
  ny avhengighet. Koden for å pakke og pakke ut legges i `src/lib/lopsspor.ts`,
  ren og uten avhengigheter, så både appen og serveren kan bruke den. Det
  følger mønsteret i `lib/klokkelop.ts`.
- **Rydding:** Sporene slettes sammen med klokkeløpet eller arrangementet, og
  ellers når de er eldre enn `SPOR_LEVETID_DAGER` (i `.env`, med 180 dager
  som standard). Ryddingen kjøres når serveren starter, og så en gang i
  døgnet.
- **Ruter i `ruter/lopsspor.ts`:**
  - `GET /api/events/:kode/lopsspor` gir lista uten punktene (navn, løype,
    kilde, start, slutt, antall punkter). Retten er `visning`.
  - `GET /api/events/:kode/lopsspor/:id` gir punktene i full oppløsning.
    Retten er `visning`.
  - `GET /api/events/:kode/lopsspor/:id/fil` gir originalfila, eller en GPX
    bygget av punktene, til Livelox. Retten er `visning`.
  - `POST /api/events/:kode/lopsspor` laster opp en fil. Retten er `felt`.
  - `DELETE /api/events/:kode/lopsspor/:id` krever `felt`, og den som lastet
    opp sporet, kan alltid slette sitt eget.
  - Rutene legges i `KREVER`, og lese-rutene også i `GJEST`, for
    visningskapselen (se «Visning for alle, fra et tidspunkt»).
- **Lesing av filene på serveren:** FIT-leseren i `lib/sporfil.ts` har ingen
  avhengigheter og kan flyttes over som den er. GPX leses i dag med
  `DOMParser`, som ikke finnes i Node. Den trenger en liten egen leser for
  `trkpt` (`lat`, `lon`, `<time>`, `<ele>`), uten XML-parser, slik `silPpen`
  gjør det. Da leser appen og serveren likt, og resultatsida kan laste opp
  uten appen. `tynn` brukes ikke i denne veien.

## 2. Klokka tar opp hele sporet, uten telefon

De fleste løper uten mobil. Klokka må derfor ta opp hele løpet alene, også
når det varer i flere timer, og sende sporet når den neste gang har
forbindelse gjennom telefonen. Stemplingen virker allerede uten telefon,
fordi postene hentes før start. Sporet må få det på samme måte.

- **Opptak:** I `KlokkeApp.onPosisjon` legges hver posisjon mens
  `Lop.aktiv()` (1 Hz med `LOCATION_CONTINUOUS`) i en ny modul,
  `Lopsspor.mc`, som er adskilt fra loggsporet. Opptaket bryr seg ikke om
  forbindelsen. Det skriver bare til klokka.
- **Pakking:** Punktene kan ikke ligge som `Double` i lister, for det tåler
  ingen klokke i timevis (fēnix 5, Forerunner 935 og 245 har 128 kB til
  appen, se `Kartbilder.mc`). De pakkes derfor fortløpende:
  - Tid, bredde- og lengdegrad (×1e6, om lag 10 cm), høyde i desimeter og
    nøyaktigheten skrives som forskjellen fra punktet før, med varint og
    zigzag, i en `ByteArray`.
  - I løp på 1 Hz er forskjellene små, så hvert punkt blir på om lag 5–6
    byte. Tre timer blir da rundt 60 kB, og seks timer rundt 120 kB.
  - Hvert femte minutt (300 punkter, om lag 2 kB) skrives biten til
    `Application.Storage` (`ls0`, `ls1`, …). I minnet ligger bare biten som
    fylles. Et krasj, et tomt batteri eller en omstart av appen mister høyst
    de siste minuttene.
- **Taket:** Hvor mye `Application.Storage` tåler, både per verdi og samlet,
  må måles på de minste klokkene vi støtter, før formatet låses. Nås taket,
  halveres tettheten i de eldste bitene på klokka (annethvert punkt), heller
  enn at noe kastes, og sporet merkes med det.
- **Sending i appen:** `POST /api/klokke/lop/spor` med løpsnøkkelen, forsøket
  (`n`) og bitnummeret. Serveren lagrer bitene idempotent, så samme bit to
  ganger er ufarlig. `Synk.kjorLop` sender bitene som venter etter tidene,
  også underveis hvis telefonen er med. En bit slettes på klokka først når
  serveren har svart 200.
- **Sending i bakgrunnen:** Den som avslutter appen i mål og først etterpå
  kommer til telefonen, skal ikke måtte åpne appen igjen. En bakgrunnstjeneste
  (`Background`-tillatelsen, en `ServiceDelegate` med `registerForTemporalEvent`
  hvert 5. minutt) sender én bit om gangen mens det er biter igjen, og
  melder seg av når alt er sendt. Bakgrunnen har lite minne, så den leser én
  bit fra `Storage`, sender den og slipper den. Resultatet (`Løpsmelding`)
  sendes samme vei, så det heller ikke venter på at appen åpnes.
- **Garmin Connect som reserve:** FIT-aktiviteten (`Opptak`) går til Garmin
  Connect som før, med hele sporet. Lykkes ikke klokka med å sende, eller
  løp noen med en annen klokke, kan løperen laste ned FIT-fila fra Connect
  og laste den opp på resultatsida (del 3). Den samme fila kan gå til
  Livelox.

## 3. Opplasting fra løpere

- **I appen:** «Last opp spor» i avspillingen og i `SporDialog`. Den som
  laster opp, velger løype og navn, og sporet lagres på serveren i stedet for
  bare på enheten. Det enhetslokale `Filspor` blir værende for den som ikke
  har delt arrangementet.
- **På resultatsida `/lop/<kode>`:** Løpskoden er adgangen der, slik den er
  for klokka. Løperen velger løype, skriver navnet og laster opp fila. Bare
  mens løpet er åpent og noen dager etter, med en grense på filstørrelsen
  (10 MB) og antall spor per løp.
- **Tilpasning:** Sporet kortes ned til tiden mellom start og mål ved å finne
  passeringen av starttrekanten og målet med `postnaerhet`. Hele fila tas
  likevel vare på i `original`.
- **Virtuelle stemplinger:** Postene løperen var innom (innenfor løpets
  `radius`, i rekkefølge, som klokka stempler), gir tider per post på samme
  form som `Løpsresultat.tider`.
- **Opplastede spor i resultatlista:** Sporet blir et `Løpsresultat` med
  `kilde: 'fil'`, og står i resultatlista og strekktidene ved siden av
  klokkeløperne, med et merke for at tidene er regnet av et opplastet spor.
  Mangler en post, blir status `mangler` som for klokka.
- **Starttid:** Starten er det siste øyeblikket løperen var i
  starttrekanten før hen forlot den, som på klokka. Resultatet regnes på
  nytt hvis løypa eller radiusen endres.
- **Samme løper to ganger:** Har løperen løpt med klokka og laster opp en
  fil i tillegg, er de to forsøk, slik to forsøk med klokka er i dag.

## 4. Avspillingen

Kartet tegnes bare i appen (OCAD i nettleseren, georefereringen på enheten),
så avspillingen bor der, ikke på resultatsida.

- **Hvor:** et lag over appen, som `Kartsammenligning`, som lukkes med krysset
  til høyre. Det åpnes fra:
  - resultatene i `KlokkelopDialog` («Spill av», for én eller alle løpere i en
    løype)
  - `SporDialog` i Poster, for spor som ikke hører til et klokkeløp
- **Kartet:** kartet og løypa slik løypeleggeren tegner dem, med løypa valgt,
  og sporene i `SPORFARGER`.
- **Tidslinja:**
  - spill av og pause (mellomrom), fart 1×–120×
  - **felles start** (alle starter samtidig) eller **klokketid** (slik de
    faktisk løp)
  - en hale med de siste N sekundene, eller hele sporet
- **Strekk:**
  - ← → hopper til forrige eller neste strekk, ut fra stemplingene
  - «Bare dette strekket» viser strekket for alle løperne samtidig, med
    tiden hver brukte
  - «Følg løper» holder løperen midt i kartet
- **Tegning:**
  - Linja tynnes med Douglas–Peucker i skjermpiksler for zoomen som står.
  - Posisjonen ved tiden t finnes med binærsøk og interpolasjon i de rå
    punktene.
  - Tegningen er et SVG- eller canvas-lag i MapView, som loggsporene.
- **Senere:** fart og tempo per strekk som en graf under tidslinja, og
  sammenligning av vegvalg.
- **Hjelp:** en rad i `SKJERMHJELP`, og tastene i `HURTIGTASTER`.

## 5. Eksport

«Last ned som GPX» per spor og for alle sporene i en løype, i full
oppløsning, til import i Livelox. Den samme fila kan også bli en rad i
Eksport.

## Status

**Fase 1 er bygget** (desember 2026):
- **Lagring:** `src/lib/lopsspor.ts` har formatet, base64 og GPX ut.
  `server/src/lopsspor.ts` har tabellen, og rutene står i `ruter/lopsspor.ts`.
- **Opplasting:** Når arrangementet er delt, går opplastingen i «Loggspor»
  (`SporDialog`, «Spor fra løpet») til serveren.
- **Avspillingen:** `lib/avspilling.ts` og `components/Avspilling.tsx`.

**Avvik fra planen over:**
- **Avspillingen ligger i kartet i Poster** som en linje nederst, ikke som et
  eget lag over appen. Kartet lytter selv på klokka (`avspilling` i
  MapView), så resten av appen tegnes ikke på nytt mens tiden går.
- **Ikke med ennå:**
  - Høyde og nøyaktighet. Formatet har en versjonsbyte, så de kan komme
    senere.
  - Tynning etter zoom.
  - Hopp mellom strekk, siden det trenger stemplingene fra fase 4.
- **Sletting:** Alle med `felt` kan slette et løpsspor. Regelen om at den som
  lastet opp, alltid kan slette sitt eget, er ikke med.
- **Opprydding:** Ryddingen skjer i lageret selv, høyst en gang i timen når
  lista hentes eller et spor lagres, framfor i `ryddOpp` i `index.ts`.
- **Før opplastingen til serveren:** Spor lastet opp før arrangementet ble
  delt, blir på enheten under «På denne enheten».

**Fase 2 er bygget** (desember 2026):
- **Opptaket:** `klokke/source/Lopsspor.mc` tar opp løpet fra start til mål.
- **Sendingen:** `Synk.sendSpor` sender bitene til
  `POST /api/klokke/lop/spor`, og `leggTilFraKlokke` i
  `server/src/lopsspor.ts` fletter dem inn i sporet til resultatet
  (`resultatId`). Sporet slettes med klokkeløpet.

**Avvik fra planen:**
- **Formatet på klokka** er tekst, ikke `ByteArray`: tegn med fem biter hver
  (`kod`, `lesKlokkebit`), om lag fem tegn per punkt. Tekst går rett gjennom
  JSON og Storage.
- **Taket, målt i simulatoren** (`lopssporTaketHolder`):
  - fēnix 5 og Forerunner 245 tok 64 biter på 1,8 kB, om lag 118 kB.
  - fēnix 6X Pro og de nyere tok alle 100.
  - Med tynningen er det om lag fem timer på de små klokkene og over åtte på
    de andre, før opptaket stopper.
  - Taket er ikke målt på en ekte klokke ennå.
- **Pulsen** kom til etterpå (28. desember 2026): `h` i biten, kodet som punktene, med en
  måling hvert femte sekund (sekunder og slag fra målingen før). Den er med
  bare når løperen har svart ja på klokka (`Lopsspor.sendPuls`). Kan `h` ikke
  leses, tas sporet uten, siden klokka kaster en bit som avvises.
- **Pulsen etterpå, fra en fil:** Lastes en fil med puls opp på resultatsida, og
  klokka alt har sendt det samme løpet (`avstandISammeLøp` i `lib/sammelop.ts`:
  minst 80 % av punktene innenfor 30 m på samme tid), svarer
  `POST /api/lop/:kode/spor` 409 `samme-løp`, og sida spør. `&puls=<resultat>`
  legger bare pulsen til det sporet (`leggTilPulsFraFil`), uten ny rad;
  `&ny=1` gir en egen rad. Den spør alltid, siden to som løper sammen, har
  nesten like spor.
- **Ikke med:** høyde og nøyaktighet fra klokka.

**Fase 3 er bygget** (desember 2026):
- **Bakgrunnstjenesten:** `klokke/source/Bakgrunn.mc` sender resultatet
  (`«lop»` med `u`) og bitene fra Storage når appen er lukket.
  `KlokkeApp.planleggBakgrunn` ber om en tur hvert femte minutt når appen
  lukkes med noe som venter, og bakgrunnen melder seg av når alt er framme.
  Mens appen er åpen, er bakgrunnen meldt av.
- **Oppstarten:** `KlokkeApp` lastes også i bakgrunnen. Alt appen gjør i
  forgrunnen, starter derfor i `getInitialView` (`startForgrunn`). Metodene
  som bare hører til forgrunnen, har
  `(:typecheck(disableBackgroundCheck))`.
- **Ved lukking:** Biten som fylles, lukkes når appen lukkes, så bakgrunnen
  kan sende den.

**Begrensninger:**
- Bakgrunnen skriver i Storage, og det krever Connect IQ 3.2. fēnix 5
  kaster, og da melder bakgrunnen seg av.
- En tur har 30 sekunder, så et langt spor går over flere turer.
- Ikke prøvd på en ekte klokke.

**Fase 4 er bygget** (desember 2026):
- **Virtuelle stemplinger:** `src/lib/stempling.ts` (`stemple`) regner
  tidene av et spor med reglene klokka bruker. Det regnes på strekene mellom
  punktene, så glisne filer stempler også. Starten er den siste utgangen fra
  starttrekanten før den første posten.
- **Poster som mangler:** Klokka ser bare den neste posten, og bommer GPS-en på
  én, blir ingen av dem etter stemplet. Med hele sporet koster en post bare seg
  selv: `finnKjede` velger flest mulig poster i rekkefølge, og en post sporet
  gikk høyst 15 m utenfor sirkelen til (`SLINGRING_M`), er med. For et resultat
  fra klokka finner `finnManglende` postene som mangler, i sporet mellom dem
  klokka stemplet, når løpet er ferdig og hver gang mer av sporet kommer
  (`Klokkeløplager.finnISporet`). De lagres for seg i kolonnen `funnet`, så det
  klokka sendte, står urørt, og legges til når resultatet leses (`medFunnet`,
  `Løpsresultat.fraSpor`, merket ≈). Gjelder ikke poengløyper eller et løp der
  postene ble tatt i en annen rekkefølge. Resultatene fra før sjekkes når
  serveren starter.
- **Tiden ved posten:** Klokka stempler i det den kommer innenfor radiusen, og
  det kan være 10–15 sekunder før løperen er ved posten. Når sporet er kommet,
  flyttes derfor også postene klokka stemplet, dit sporet var nærmest dem
  (`flyttTilNærmest` i `lesSporet`, lagret i `funnet` som `nærmest`), så de er
  regnet som for et spor fra fil, og strekkene kan sammenlignes. Målet og
  postene stemplet for hånd står. Et streif av ringen teller ikke når sporet
  like etter kommer minst 5 m nærmere (`NÆRMERE_M`).
- **Opplasting på resultatsida:** `POST /api/lop/:kode/spor?l=&navn=&filnavn=`
  tar fila rå (10 MB, 300 per løp; fristen er senere tatt bort, og
  innlogging kreves, se «Løpsarkivet og opplasting»). Resultatet får `kilde: 'fil'` og merket «fil», og
  sporet kortes til løpet med et minutt på hver side og knyttes til
  resultatet. Fila tas vare på.
- **`visningFra`:** Feltet står på løpet (kolonnen `visning_fra`), settes i
  `KlokkelopDialog` og flyttes med `PATCH /api/events/:kode/klokkelop/:id`
  (`styre`).
- **«Se sporene»:** `POST /api/lop/:kode/visning` gir en gjestelenke for
  løpet (`Gjestelager.forLøp`, kolonnen `lop_id`) og setter kapselen.
  Lenka slipper bare inn fra `visesFra(løp)`, sjekket ved hvert kall, og gir
  bare sporene i løpet (`GJEST`-rutene for `lopsspor`). Appen kjenner den
  på `MinTilgang.gjest.løp` og åpner i avspillingen (`avspill` i
  `sessionStorage`).

**Avvik fra planen:**
- Løypene i et løp er et øyeblikksbilde. Resultatene regnes på nytt bare når
  verten tar inn flyttede poster eller endrer radiusen (`regnOm`).
- Opplasting i «Loggspor» i appen havner ikke i resultatlista. Bare
  resultatsida gjør det.

**Fase 5 er påbegynt** (desember 2026):
- **Utseende:** Avspillingen har egne farger (`AVSPILLINGSFARGER`): tolv
  mettede, uten lilla og gult. Linjene er bredere med hvit kant, og en lapp
  med navnet følger hodet (`.avspilling-lapp`, Marker i MapView, siden
  kartet ikke har skrifter).
- **Passeringene:** Sporlista fra serveren har `passeringer` for spor som
  hører til et resultat (`Klokkeløplager.passeringer`), også for gjesten fra
  «Se sporene».
- **Strekk:** `Avspillingsvalg.strekk` velger et strekk (↑ og ↓). Sporene
  kuttes til det (`iStrekk`, `utsnitt`), og alle starter ved posten.
  `strekktabell` gir plass, tid, bak beste, meter løpt (`Tidspunkt.m`),
  omvei mot rett linje mellom passeringene og tempo.

- **Spor uten resultat:** Et spor lastet opp i «Loggspor» stemples i appen
  mot løypene i løypefila (`finnPasseringer` i `lib/stempling.ts`, med
  `byggLøpsløype` og `RADIUS_STANDARD`). Løypa der sporet er innom flest
  poster, vinner, og sporet må ha vært i starten og innom minst halvparten.
  Tidene merkes «regnet» i strekktabellen (`Avspillingsspor.beregnet`).
- **Farge etter fart:** `medFart` gir farten i hvert punkt (`Tidspunkt.v`,
  meterne løpt i et vindu på ±10 s). `fartsskala` er 10. og 90. persentil for
  hver løper, så hver løper måles mot seg selv. `fartsbiter` deler linja i
  biter med én farge (`FARTSFARGER`, rødt til grønt), som MapView tegner over
  linja i løperens farge.
- **Vegvalg:** `vegvalg` grupperer sporene på et strekk. Hvert spor legges ut
  med 40 punkter langs banen, og avstanden mellom to er snittavstanden fra
  det ene til det andre, den største av de to retningene. Gruppene slås
  sammen (average linkage) så lenge avstanden er under en tidel av strekket,
  minst 20 og høyst 150 m. A er vegvalget med den raskeste løperen. «Farge»
  i linja velger løper, fart eller vegvalg (`Avspillingsvalg.farge`).

- **Jevn bevegelse:** Et GPS-spor hopper i fart fra sekund til sekund, så en
  løper som går rett fra punkt til punkt, rykker. Kartet tegner derfor en
  utjevnet kopi (`jevntSpor` i `lib/jevnspor.ts`, etter `evenTrack` i
  kartarkivet utenfor appen): linja jevnes litt, og så farten langs den, over
  2,5 sekunder. Endene, hullene og tidene står. På et prøvespor med støy på
  ±1,2 m ble rykkene 17 ganger mindre, og løperen var høyst 4 m unna der hen
  var. Et bredere snitt ved høy fart ga nesten ikke mer, men flyttet løperen
  opptil 10 m, så vinduet er det samme for alle farter. Tidene,
  strekktabellen, vegvalgene og kameraet regnes av sporet slik det ble tatt
  opp.

- **Gaflede løyper:** Kartet viser alle gaflingene i løypa som er valgt
  (`gafletVisning` i `lib/gafletvisning.ts`), med visningen
  løypeleggeren har (`alleVarianterVisning`). Gaflingen til løperen som
  følges, eller til strekket som er valgt, står fram med sine egne numre, og
  de andre greinene svakt. I «Strekk for strekk» velges gaflingen i linja
  øverst.
- **Samme visning i Spor og for publikum:** Spor i appen hadde løypevelgeren
  fra Poster, som sto på «Alle poster», så kartet viste postene uten strekk, og
  løypa fulgte ikke løperen. Nå har begge klassevelgeren, åpner i den samme
  klassen og viser den samme løypa (`løypaIAvspillingen`): strekkets, løperens
  som følges, klassens, eller den alle løp. Med «Alle klasser» og løpere i
  ulike løyper står alle postene, til en løper følges. Løypa som er valgt i
  Poster, endres ikke av det (`sporløype` i App).
- **Ytterkant i løperens farge:** Med «Farge etter fart» hadde alle sporene de
  samme fargene, og bare lappen skilte løperne. Sporet har nå en hul kant i
  løperens farge, med litt mørkt mellom kanten og fartsfargen, så en grønn
  løper også skilles fra det grønne for høy fart.
- **Drag for drag:** I en intervalløype spilles ett drag om gangen
  (`iDrag` i `lib/avspilling.ts`), fra løperen gikk ut på det til hen var ved
  posten det slutter ved, så pausene er borte og alle starter samtidig.
  Avgangene leses av sporet (`lib/dragpause.ts`), ellers er de klokkas
  (`LopDrag.mc`). Et trykk på «Drag 2» i tabellen på resultatsida åpner rett i
  det draget (`avspillingsstartFraSøk`). Feltene i `Passeringer` leses ett for ett
  av svaret fra serveren (`lesPasseringer` i `lib/lopsspor.ts`): `drag` manglet
  der, og da kom valget aldri fram for spor fra et klokkeløp.
  Tiden ved en post løperen ble stående ved, er da hen kom (`kommet`): der
  sporet var nærmest, kunne være hvor som helst i pausen, og ga i en prøve et
  drag på 193 s 54 s for mye. Avgangen var først sist løperen var innenfor
  ringen. Ventet laget 25 m unna posten, havnet ventingen da i draget: i
  simulerte økter med 90 sekunders pauser og 5 m GPS-støy ble nær halvparten av
  dragene mer enn 15 sekunder feil. Med stoppene i sporet ble 2 av 300 det.

- **Fra kartarkivet utenfor appen** (28. desember 2026):
  - **Starten:** Felles start ble regnet fra det første punktet i sporet. En fil
    fra resultatsida har et minutt før starten, så løperen lå et minutt bak hele
    veien. Nå klippes sporene til løpet (`fraStart` i `lib/avspillingstid.ts`),
    og første strekk får tiden fra starten også når GPS-en kom sent i gang.
    Brukeren kan justere starten for én løper (`medJustertStart`), på enheten.
  - **Felles start fra hver post** (`samletVedPostene`): sporene flyttes strekk
    for strekk til en felles tid, der hvert strekk varer så lenge som den
    tregeste brukte. Postene som er felles, er den lengste felles delrekka av
    kodene, så gaflingene samles der greinene møtes.
  - **Pausene** der ingen løper, varer tre sekunder (`fellespauser`). Det gjelder
    også dagene mellom løperne i et løp som har stått åpent lenge.
  - **Sammenligningen** (`lib/sporsammenligning.ts`): tid, lengde, tempo og
    anslått tidstap, tiden bak og farten langs løypa, vegvalgene regnet som om
    løperne var like sterke, og hva som avgjorde. Tidstapet er tiden ut over det
    løperen vanligvis bruker mot snittet av de tre beste på strekket. Det er ikke
    det samme tallet som «bom» på resultatsida, som bare merker de store.
  - **To og to** (`lib/sporduell.ts`): løperne pares etter hvor de var (dynamic
    time warping), så forskjellen deles i stykkene de løp sammen og hver for seg.
  - **Kamera bak løperen** (`lib/kamera.ts`): det rolige velger retningene for
    hele løpet samlet, med en kostnad for hver dreining, og holder én målestokk;
    det levende ser dit løperen skal, og zoomer til neste post. Avstandene er i
    kartets millimeter (1 mm er 10 m i 1:10 000), så et sprintkart vises nærmere.
    Med `prefers-reduced-motion` hopper det i stedet for å gli.
  - **TV-visning** (`Tvvisning`): kartet alene, i fullskjerm der nettleseren har
    det, med skjermen våken. Appen sender ingenting til TV-en; brukeren deler
    skjermen.
  - **Fart og puls** (`Fartpulsgraf`, `lib/fartpuls.ts`): en graf under
    tidslinja for én løper, som også er en tidslinje. I kartarkivet står farten og
    pulsen i samme graf med hver sin akse; her har de hver sin graf over den samme
    tiden, siden det ikke sier noe hvor to slike kurver krysser hverandre.
    Pulsen er en egen rekke ved siden av punktene (`Pulspunkt` i `lib/sporfil.ts`,
    `pakkPuls` i `lib/lopsspor.ts`), så formatet på punktene er som før.
    Serveren leser den av originalfila første gang noen som skal ha den, spør
    (`pulsen` i `server/src/lopsspor.ts`), og husker den i kolonnen `puls`. Slik
    har også sporene fra før pulsen kom, den. Pulsen fra klokkeappen kommer med
    bitene av sporet og flettes inn i den samme kolonnen (`leggTilFraKlokke`).
  - **Hvem som ser pulsen:** Den er en helseopplysning. Laget får den; publikum
    får den ikke, bortsett fra løperen selv, innlogget med navnet sporet har
    (`fårPuls` i `ruter/lopsspor.ts`). Den er med i utdraget til løperen fra
    `/api/personvern`, men ikke i det et kartarkiv utenfor appen henter.
  - **3D** (`useTerreng` i `kartlagTerreng.ts`, `lib/terreng.ts`): kartarkivet har
    en egen WebGL-scene med kartbildet som tekstur. Her er det MapLibre som draperer
    kartet over høydene, så løypa, sporene, vegvalgene og «To og to» er med uten å
    tegnes på nytt et annet sted, og kartet er like skarpt på nært hold: den raske
    tegneren tegner rett i flisene (`renderToTerrainTile`). Høydene er Kartverkets
    DTM for hele kartet, høyst 640 ruter langs den lengste siden, hentet én gang
    og gitt til MapLibre som fliser. Utenfor kartet går de over i en slette.
    Kameraet er det samme som bak løperen, med en helling (`Skråkamera`,
    `friSikt`): det rolige holder én helling hele løpet, bratt nok til at terrenget
    sjelden skjuler veien videre. Målt med Chromium på en Mac: 60 bilder i sekundet
    både i vanlig og dobbel oppløsning, og med telefonskjerm. Ikke prøvd på en
    ekte telefon.

**Løpsarkivet og opplasting** (desember 2026):
- `/lop` er arkivet over alle løpene på serveren (`Klokkeløplager.alle`,
  `løpsarkiv` i `lopsside.ts`), åpent for alle: det siste løpet øverst, med
  løypa og de beste i hver klasse, og resten måned for måned (søk fra ni løp). Lenka til
  innloggingen (`/?til=/lop`) sender tilbake dit.
- **Offentlig eller ikke** velger verten per løp (`Klokkeløp.offentlig`,
  standard sann). Et løp som ikke er offentlig, står bare i arkivet for
  innloggede, resultatsida ber om innlogging, og «Se sporene» og
  gjestelenka for løpet slipper bare innloggede til — nøkkelen alene er
  ikke nok.
- **Klokka spør** når løypa er valgt, om løpet skal være offentlig på
  tjenesten (`i` i oversikten, `INSTANSNAVN` eller vertsnavnet i
  `SERVER_URL`) eller privat. Privat (`Lop.privat`) stempler klokka som
  ellers, men ingenting sendes: sporet tas ikke opp, og tidene går ikke til
  resultatlista (`Lop.usendt` er usann). Det er for den som bare vil ha
  stemplingene i skogen.
- **Hvem kan laste opp** velger verten per løp (`Klokkeløp.opplasting`,
  `PATCH` med `opplasting`): `klubb` (standard, de som er logget inn i
  appen), `eventor` (også Eventor-brukere fra andre klubber: innlogging på
  resultatsida mot `POST /api/lop/:kode/eventor`, som sjekker med
  `oppsett.eventorperson` og gir en kapsel, `lopsopplaster`, som bare
  gjelder opplastingen, holdt i minnet i tolv timer) eller `alle` (koden er
  nok). `opplasterI` i `ruter/klokkelop.ts` avgjør. Den som slipper til, kan laste opp
  for hvem som helst, så lenge løpet finnes. Navnefeltet foreslår navnene i resultatene og medlemmene i
  klubben (`/api/medlemmer`). Resultatet får `lastetOppAv`.
- Fristen på sju dager etter koden (`FILER_DAGER_ETTER`, `tarImotFiler`)
  er tatt bort.
- **Eget domene:** Sidene kan stå under et eget vertsnavn som peker på den
  samme containeren (Caddy). Lenkene er relative. Innloggingskapselen
  gjelder bare vertsnavnet den ble satt på.

## Rekkefølge

1. **Lagring og avspilling av opplastede spor:** `lib/lopsspor.ts` (format og
   tester), tabellen og rutene, GPX-leseren uten `DOMParser`, opplasting fra
   appen og avspillingen. Alt dette kan prøves uten klokka, med ekte FIT-filer.
2. **Klokka tar opp uten telefon:** Først måles taket i `Storage` på den
   minste klokka. Deretter kommer `Lopsspor.mc` med pakkingen og bitene,
   `POST /api/klokke/lop/spor`, og sending fra appen. Så prøves et løp på
   flere timer uten telefon.
3. **Sending i bakgrunnen**, for sporet og resultatet.
4. **Opplasting på resultatsida, virtuelle stemplinger i resultatlista, og
   visning for alle fra `visningFra`.** Opplasting av FIT fra Garmin Connect
   er reserven når klokka ikke får sendt.
5. **Strekkanalyse:** «Bare dette strekket», tempo og vegvalg.

## Avgjort

- **Levetid:** Sporene ryddes etter 180 dager.
- **Alle kan se sporene,** også løpere uten bruker, men først etter et
  tidspunkt verten setter (se under).
- **Opplastede spor står i resultatlista,** med tidene fra de virtuelle
  stemplingene.

## Visning for alle, fra et tidspunkt

Avspillingen viser kartet og hvor postene står. Mens noen ennå ikke har
løpt, må det ikke slippe ut.

- **`Klokkeløp.visningFra`** (ms, valgfritt) er det tidligste tidspunktet
  kartet og sporene kan ses av andre enn verten og dem med tilgang til
  arrangementet. Verten setter det når løpet lages, og kan endre det i
  `KlokkelopDialog`. Standard er det samme som `utløper`, altså når koden
  slutter å slippe inn nye. Uten verdi gjelder `utløper`.
- **Det serveren håndhever:**
  - Før `visningFra` gir resultatsida bare resultatlista og strekktidene,
    slik den gjør i dag.
  - Rutene som gir kart, løyper og spor til en uten tilgang, svarer 403.
  - Klokka får sin egen løype som før, for den trenger den for å løpe.
- **Fra `visningFra`:**
  - Resultatsida `/lop/<kode>` får knappen «Se sporene».
  - Knappen går til `POST /api/lop/:kode/visning`, som gir en gjestekapsel
    av samme slag som gjestelenkene (`server/src/gjester.ts`). Kapselen gir
    innsyn i løypene i løpet og sporene til løpet, og ingenting annet i
    arrangementet. Serveren siler som for andre gjester (`silArrangement`,
    `silPpen`).
  - Appen åpner da rett i avspillingen, og kapselen varer til sporene
    ryddes.
- **Lukket igjen:** Verten kan flytte `visningFra` fram i tid igjen. Da
  avvises kapslene som er gitt, ved neste kall, fordi serveren sjekker
  tidspunktet hver gang og ikke bare da kapselen ble laget.
- **Rettene:** `PATCH` av `visningFra` krever `styre`, som resten av
  klokkeløpet.
