# Plan: tydeligere klokkeapp

Et arbeidsnotat etter en gjennomgang av hele klokkeappen (`klokke/`) på
fēnix 6X Pro, 29.12.2026, på commit `32def2e`. Det sier hva som er feil, hva som
skal bygges, i hvilken rekkefølge, og hvordan det prøves. Linjenumrene gjelder
den commiten; søk etter funksjonsnavnet om de har flyttet seg.

> **Status: alle fasene er bygget** (29.12.2026). Skriv status under hver fase etter hvert som
> den er ferdig, som i de andre planene i `docs/`.

## Kort sagt

Gjennomgangen skulle svare på tre ting:

1. **Ser brukeren hva appen gjør nå?** Ikke godt nok. Modus, løype og pause
   mangler på flere skjermer, og det store tallet skifter mening uten å si det.
2. **Er ikoner, layout og tekster tydelige?** Ikke nok hierarki. Skjermen før
   start har åtte tekstlinjer, seks av dem i den samme, minste skrifta.
3. **Er knappene konsistente, med hjelp der den trengs?** Nei. START, BACK og
   lange trykk betyr ulike ting fra skjerm til skjerm, og hjelpen mangler
   akkurat der den trengs mest: framme ved posten og ved svak GPS.

I tillegg er det fire feil som bør rettes først (fase 1).

| Fase | Innhold | Avhenger av |
| --- | --- | --- |
| 1 | De fire feilene, og kvittering etter avkryssing | – |
| 2 | Felles byggesteiner i `Skjerm.mc`: knappebue, GPS-stolper, opptakslinje, topplinje | – |
| 3 | Klokkeløpet: skjermene får hierarki | 2 |
| 4 | Postutsettingen: modus, opptak og «framme» | 2 |
| 5 | Knappene: samme knapp, samme virkning | 1, 3, 4 |
| 6 | Ord, menyer, kobling og navnevelger | – |
| 7 | De andre klokkene, hjelpen og dokumentasjonen | alt |

Hver fase kan landes for seg. Hjelpen og README-en skal likevel følge med i den
samme commiten som det de beskriver (se CLAUDE.md); fase 7 er bare det som
gjelder på tvers.

## Bildene

Skjermene slik de er i dag, nummerert (tallene brukes i resten av notatet):

- [ark1](klokke-grensesnitt/ark1.png): 1–12, kobling, kode, navn, utsetting
- [ark2](klokke-grensesnitt/ark2.png): 13–24, framme, radar, datasiden, bekreftelsen
- [ark3](klokke-grensesnitt/ark3.png): 25–36, sjekkliste, løypevalg, før start
- [ark4](klokke-grensesnitt/ark4.png): 37–48, svak GPS, underveis, etter LAP
- [ark5](klokke-grensesnitt/ark5.png): 49–59, poengløype, drag, «Vis vei», i mål
- [ark6](klokke-grensesnitt/ark6.png): 60–62, kartbildet rundt posten (kartet er byttet med en ensfarget flate)

Forslagene, med dagens skjerm over:

![Klokkeløp, del 1](klokke-grensesnitt/lop-1.png)
![Klokkeløp, del 2](klokke-grensesnitt/lop-2.png)
![Postutsetting](klokke-grensesnitt/utsetting.png)

**Hvor sikre er bildene?** De er ikke skjermbilder. Klokka logget hvert
tegnekall i simulatoren, og et skript tegnet dem opp, så posisjoner, tekster,
farger og tekstbredder er klokkas egne, mens avstander på noen få piksler kan
avvike. Forslagene er skisser, ikke kode.

**Hva brukeren har sett:** de første utgavene av «Til starten», «I starten»,
«Underveis», «Svak GPS», «Utsetting, på vei», «Framme» og «Utsetting, pause», og
har bedt om at alt bygges. Skissene av «Etter LAP», «Aktiviteten på pause»,
«Poengløype», «Over tida», «Pause mellom drag», «I mål», «Bekreft kontroll» og
«Kvittering» kom til med notatet. Vis brukeren ekte skjermbilder etter fase 3 og
4, før resten bygges.

**Ikke sett i det hele tatt:** klokkens innebygde kart (`SporKartView`,
`LopKartView`), o-kartet i fliser, utseendet på Garmins menyer (`Menu2`; bare
tekstene er lest), lyst tema, og alt på en ekte klokke. Begynn gjerne med å se
på dem i simulatoren.

---

## Fase 1: Feilene

> **Bygget 29.12.2026.** Prøvd i simulatoren på fēnix 6X med ekte skjermer, der
> regien trykker gjennom appens egne delegater: «Nei», BACK og «Meld problem»
> etterlater ingen gammel skjerm. Avvik fra planen: kvitteringen vises også i
> radaren, siden poster føres derfra også; etter et problem ved utsetting står
> «Klubben ser det» når den nærmeste posten er den samme; og undertittelen er
> «Stemplingen stopper», siden «Klokka stempler ikke mer» ble kuttet på 6X.
> `server/src/api.test.ts` ventet også målet i posttallet.

### 1.1 OPP melder problem uten å spørre

**I dag:** På bekreftelsen (22, 24, 25) fører OPP posten som `problem` med en
gang, og ved utsetting gjør NED det samme (`BekreftDelegate.meldProblem`,
`BekreftView.mc:137`). Overalt ellers blar OPP og NED. Skjermen lukkes, dirret er
det samme som ved «satt ut» (`Modell.dirrBekreft`, med `TONE_SUCCESS`), ingen
beskjed vises, og angringen ligger i menyen («Angre 31»). Statusen går til hele
laget.

**Skal bli:**

- OPP åpner et spørsmål i samme form som `visJaNei` (`HovedView.mc:996`): «Problem
  på 31?», med «Nei / Tilbake» først og valgt, og «Meld problem / Klubben ser det».
- NED ved utsetting gjør ingenting. Ved kontroll er NED fortsatt «annen kode».
- Etter «Meld problem»: beskjeden «31 er meldt», og et eget dirr som ikke kan
  forveksles med «satt ut» (`Modell.dirrProblem`: to korte, uten
  `TONE_SUCCESS`).

**Slik:** en egen `ProblemDelegate(postId)` merket `(:arrangor)`. Bytt skjerm med
`WatchUi.switchToView`, som `SjekkDelegate.onBack` gjør, så det aldri ligger en
bekreftelse igjen under menyen: «Nei» og BACK bytter tilbake til
`BekreftView`, «Meld problem» fører posten og lukker. `Menu2InputDelegate.onBack`
lukker av seg selv, og må derfor overstyres.

### 1.2 Løpet heter «Postutsetting» i Garmin Connect

**I dag:** `Opptak.veksle()` og `Opptak.fortsett()` kaller `start()` når det ikke
finnes noe opptak, og `start()` gir navnet «Postutsetting» (`Opptak.mc:41`,
`:129`). I et klokkeløp treffer det når aktiviteten startes før løpet fra
datasiden (START, `DataView.mc:185`) eller med et langt trykk på START
(`pauseIAktiviteten`, `Sider.mc:250`). Navnet følger aktiviteten til Garmin
Connect og Strava. Starter løpet etterpå, beholder `startMed("O-løp")` navnet
opptaket alt har.

**Skal bli:** navnet følger av hva klokka gjør, ett sted:

```
function navn() as Lang.String {
    return Lop.aktiv() ? "O-løp" : "Postutsetting";
}
```

`start()` bruker `navn()`. `Lop.aktiv()` finnes også i arrangørappen (stubben i
`Smaa.mc`). Test: `navn()` med og uten `Lop.nokkel`. Et opptak som alt er i gang
som postutsetting når noen velger «Løp en løype», beholder navnet; Garmin lar
ikke en økt bytte det.

### 1.3 Målet telles som post

**I dag:** `Lop.poster` har målet med, så skjermen før start sier «5 poster» for
en løype med fire (`LopView.mc:143`, `poster.size()`). Løypevalget teller likt,
siden serveren sender `stemplingsposter(l).length` (`server/src/klokkelop.ts:974`).
Oppslaget teller bare postene (`oppslagsløyper` i `src/lib/trykk/oppslagPdf.ts`),
så arket på samlingsplassen og klokka er uenige.

**Skal bli:** serveren sender antall poster med slaget `'p'`. Da blir
løypevalget riktig også på klokker med dagens app, så snart serveren er rullet
ut. Tallet brukes bare til teksten i `lagLoypevalg` (`LopView.mc:866`). På klokka
bruker skjermen `Lop.antallTatt()[1]`, som ikke teller målet, om tallet fortsatt
står der etter fase 3. Rett forventningen i `server/src/poengorientering.test.ts`
fra `['Poeng', 3, 0]` til `['Poeng', 2, 0]`. **Ikke endre `stemplingsposter`**:
tidene (`tider`) følger den.

### 1.4 «Lagre» midt i løpet lukker appen

**I dag:** START underveis gir pausemenyen «Fortsett / Lagre / Forkast»
(`visPauseMeny`, `LopView.mc:557`). «Lagre» og «Forkast» kaller `System.exit()`,
men teksten sier bare «Aktiviteten til Connect». Løpet er ikke tapt (`Lop.iGang()`
leses inn igjen neste gang), men klokka stempler ikke og tar ikke opp spor mens
appen er lukket.

**Skal bli:** underveis i løpet (`Lop.iGang()`):

| Rad | Under |
| --- | --- |
| Fortsett | Aktiviteten går videre |
| Lagre og lukk appen | Klokka stempler ikke mer |
| Forkast og lukk appen | Sletter aktiviteten |

«Lagre og lukk appen» spør en gang til mens løpet er i gang: «Lukke midt i
løpet?», med «Nei» først. «Forkast» spør alt. Menyen i `visAvslutt`
(`Sider.mc:262`) får de samme ordene: «Lagre og lukk appen», «Forkast og lukk
appen».

### 1.5 Ingen kvittering etter avkryssing

**I dag:** Når en post er ført, hopper skjermen rett til den neste nærmeste. Bare
dirret sier at det gikk bra, og `merkPost` viser ingen beskjed.

**Skal bli:** skissen «Kvittering»: hake, «31 er satt ut», den neste posten med
avstand, og BACK for å angre. Den står i 4 sekunder, og forsvinner straks når en
annen knapp trykkes eller klokka er framme ved en ny post.

**Slik:** tilstanden hører hjemme i `Modell` (hvilken post, hvilken status, til
når), og `HovedView` tegner den. Sett den der posten føres: `fullforPost` og
`Kodemottak.onKode` i `BekreftView.mc`, og «Meld problem» i 1.1. `HovedDelegate.onBack`
(`HovedView.mc:741`) spør den før `Modell.valgt`, og bruker
`Modell.angreSiste(synk.sendt)` som menyen gjør, med beskjeden «Angret: 31».
Runden i aktiviteten (`Opptak.runde`) kan ikke tas tilbake; det er greit.
Teksten kommer fra modusen: «er satt ut», «er kontrollert», «er hentet inn»,
«er merket» osv., ved siden av `modusBekreftTekst`.

---

## Fase 2: Felles byggesteiner

> **Bygget 29.12.2026**, og sett i simulatoren på fēnix 6X, Forerunner 965, 255S
> og 55, Venu 2, Venu Sq, fēnix 5 og Instinct E. Avvik fra planen: ordet ligger
> **langs buen** der klokka klarer det (ønske fra brukeren), se «Det som er likt
> på skjermene» i `klokke/README.md`. Derfor trenger ikke det store tallet å
> flyttes på de klokkene (`Skjerm.midtVedKnapp`). `Skjerm.opptak` tar ikke `y`:
> plassen er den samme overalt. Topplinja, stolpene og synkfeilen med ord er i
> bruk i postutsettingen og klokkeløpet; buen og opptakslinja er i bruk på
> kvitteringen, og kommer på de andre skjermene i fase 3 og 4.
>
> **Til fase 7:** Venu, Venu 2, vívoactive 5 og Instinct 3 AMOLED kan ikke tegne
> langs en bue selv, og den egne skriften tar for mye av grafikkminnet deres
> (målt: 1,2 og 1,7 MB av 2 på Venu 2). `drawBitmap2` med en `AffineTransform` per
> bokstav kan trolig gjøre det.

Alt her hører til i `klokke/source/Skjerm.mc`, i to utgaver der det trengs
(`(:farge)` og `(:svarthvit)`), og brukes av alle skjermene etterpå. Små hjelpere,
ingen ny ramme.

### 2.1 Knappebuen

`Skjerm.knapp(dc, hvilken, tekst, farge)` tegner en kort bue ytterst på skjermen,
rett ved den fysiske knappen, med ett eller to ord innenfor. Den erstatter linjer
som «START: velg» midt på skjermen. Garmin bruker det samme grepet i sine egne
apper.

**Vinklene kan være faste.** Målt i `simulator.json` for alle klokkene i
manifestene (0° er til høyre, positivt er oppover):

| Knapp | På klokkene | Bruk |
| --- | --- | --- |
| START | 20–35° | 30° |
| BACK/LAP | −20 til −35° | −30° |
| OPP | rundt 180° | 180° |
| NED | −145 til −155° | −150° |

Buen er 22° lang, 5 piksler bred på 280, med radius `w / 2 - 4`. Teksten er
`FONT_XTINY`, høyrejustert for START og BACK og venstrejustert for OPP og NED,
med ankeret `w / 2 - 14` fra midten. Den viktigste knappen på skjermen kan ha
`FONT_TINY` og grønt; de andre er dempet. Høyst to buer om gangen, bortsett fra
bekreftelsen.

Unntakene:

- **Uten OPP og NED** (Venu, vívoactive, Venu X, Venu Sq): der er det sveip, så
  tegn bare buene for knappene som finnes. `System.getDeviceSettings().inputButtons`
  mot `System.BUTTON_INPUT_UP`, `_DOWN`, `_ESC` og `_SELECT` sier hvilke. Den
  finnes fra API 1.2, så alle klokkene i manifestene har den.
- **vívoactive 3** har én knapp, ved 0°.
- **Firkantede skjermer** (Venu Sq, Venu Sq 2, Venu X): ingen bue; en kort
  loddrett strek ved kanten i samme høyde.
- **Instinct E og Instinct 3 Solar**: den runde ruta øverst til høyre dekker
  stedet der START-buen skulle stått. Behold teksten «START: …» der, gjennom den
  `(:svarthvit)`-merkede utgaven.
- **På kartbildet** trenger buen og ordet svart bunn, som `tekstPaaLapp`.

SDK-en har ferdige slike symboler (`system_icon_dark__hint_button_right_top.svg`
m.fl.), men bare 68 av de 86 klokkene i hovedmanifestet har dem, og 7 av de 15
små. Tegn derfor buen selv.

### 2.2 GPS som stolper

**I dag** er GPS-en en farget prikk på fire pikslers radius (`Skjerm.gps`,
`Skjerm.mc:52`), og opptaket en like stor rød prikk. På skjerm 37 står begge
røde: den ene betyr at GPS-en mangler, den andre at alt er i orden.

**Skal bli:** tre stolper på fargeskjermene også, fylt etter kvaliteten (den
svart-hvite utgaven på linje 65 gjør det alt, med de samme tersklene): 3 grønne, 2
grønne, 1 gul, 0 røde og bare omriss. Den røde prikken er da bare opptaket.
Funksjonen har én signatur, så stedene som kaller den, trenger bare litt mer
plass til høyre.

### 2.3 Opptakslinja

`Skjerm.opptak(dc, y)` sier det samme på det samme stedet på alle skjermene:

| Tilstand | Viser |
| --- | --- |
| Går | rød prikk og aktivitetstida, dempet |
| Pause | to loddrette streker og «Pauset», gult |
| Ikke startet | «Ikke startet», dempet |

Plassen er `y = 0,92 h`. Der er det rundt 150 piksler på en 280-skjerm.

### 2.4 Topplinja

Telefonikonet, klokkeslettet og GPS-en står i `LopView.tegnTopp`
(`LopView.mc:387`), mens postutsettingen har sin egen uten telefon
(`HovedView.tegnKlokkeOgGps`, `HovedView.mc:581`). Flytt den til `Skjerm.topp`, og
bruk den begge steder. `Synk.sporesNaa` er `(:loper)`, så arrangørappen trenger en
stubb i `Smaa.mc`.

Dermed kan postutsettingen vise synkfeil slik løpet gjør: **i dag er «4 igjen» i
gult det eneste tegnet på at ingenting når serveren** (13). Med telefonen borte er
ikonet strøket over; en annen feil står med ord i statuslinja.

---

## Fase 3: Klokkeløpet

> **Bygget 29.12.2026**, og sett i simulatoren på fēnix 6X, 5, Forerunner 965,
> 255S og 55, Venu 2 og Instinct E, i begge temaene, med lange navn og tid over en
> time. Avvik fra planen: «Uten o-kart» står fortsatt før start (dempet), siden
> kartet da ikke kommer; får ikke klassen og løypa plass, står bare klassen; «3
> poster mangler» blir «3 mangler» der den ellers ble i den minste skrifta; ved
> pause i mål står «Hold START: fortsett»; og på datasiden heter feltet bare «KM»
> når «fortsett» står ved siden av. Minustegnet «−» finnes ikke i skriften på
> fēnix 5 og Instinct, så trekket skrives med «-».
>
> **Ønsket underveis, også bygget:** rundene i fit-fila er delene av økta
> (oppvarming, løpet, nedjogg, og i en intervalløype dragene og pausene), med navn,
> og ikke lenger en runde per post. Se «Aktivitet til Garmin Connect og Strava» i
> `klokke/README.md`. Prøvd med ekte opptak i simulatoren, og lest ut av fila.

Regelen for alle skjermene: **én ting er stor, resten er dempet, og det som ikke
hjelper løperen akkurat nå, er borte.**

Målene under er andeler av høyden, tatt fra skissene (280 piksler). Tekst tegnes
med `Skjerm.linje`, `enAv`, `avsnitt` eller `beskjed`, aldri `dc.drawText` med en
fast bredde i tankene. Der START-buen står, flyttes det store litt til venstre.

| Del | y | Font |
| --- | --- | --- |
| Topplinja | 0,08 | XTINY |
| Klasse og løype, eller en beskjed | 0,19 | TINY |
| Det store | 0,40 (0,36 med merke under) | NUMBER_MEDIUM |
| Merke under det store | 0,49 | XTINY |
| Neste post, poeng eller spørsmålet | 0,60 | MEDIUM |
| Statuslinja («31: 9 m NØ», «Nærmest 102») | 0,69 | XTINY |
| KM og PULS | 0,79 og 0,87 | SMALL og XTINY |
| Opptakslinja | 0,92 | XTINY |

### 3.1 Før start (33–37)

Skjermen brukeren selv pekte på. Bort med arrangementsnavnet, antall poster,
«stempler innen 20 m», «START: …», «LAP: start løp nå» og «Kartet er klart».

- **På vei til starten:** avstanden stort («49 m»), «til start» under. Buer: START
  «start», «pause» eller «fortsett» (om aktiviteten), BACK «start nå».
- **I starten:** en fylt, grønn flate med «LØP!», og «Tida går når du drar» under.
  Den skal kjennes igjen på et blikk.
- **Svak GPS:** «Venter på GPS» på plassen til det store, i gult.
- **Løypa har ingen start:** «Trykk LAP når du starter», siden det er eneste vei.
- **Kartet** nevnes bare når det ikke er klart: «Kart 40 %» i statuslinja. Klart
  kart trenger ingen linje.

### 3.2 Underveis (40–46)

- **Klasse og løype** («H21 · A-løypa») der arrangementsnavnet står i dag. Er
  klassen og løypa det samme, bare det ene. I en gaflet løype er det gaflingen
  løperen har valgt.
- «Post 2 · 102» i stedet for «Til 2 (102)», og «Mål» for målet.
- **Svak GPS (44):** «Svak GPS» i gult og BACK-buen «stemple». KM og PULS viker.
  Det er her løperen trenger å vite at LAP stempler for hånd.
- **Etter LAP (45, 52):** i dag står «START: ja BACK: nei» helt inntil tallene
  under. La KM og PULS vike, gjør spørsmålet stort, og bruk buene «ja» og «nei».
- **Aktiviteten på pause (43):** «AKTIVITET PÅ PAUSE» og «Tida i løpet går».
  I dag står det «PAUSE» mens den store tida går videre, uten forklaring.

### 3.3 Det store tallet får navn (48–51)

Det kan i dag være fem ting uten at det står hvilken. Et merke rett under:

| Løype | Merke |
| --- | --- |
| Vanlig | ingen (tida i løpet) |
| Poengløype | «IGJEN», og «OVER TIDA» i gult |
| Intervall, på draget | «DRAG 2 AV 5» |
| Intervall, pausen | «PAUSE», dempet tall |

«30 p» blir «30 poeng», og «1 av 4» med fri rekkefølge blir «1 av 4 poster».

### 3.4 I mål (56–59)

«Fullført · H21» øverst i grønt, tida, plassen, buene «strekk» (START) og «avslutt»
(BACK), og opptakslinja, som viser at aktiviteten går videre. «1 mangler» blir
«1 post mangler». «BACK: lagre» åpner i dag en meny som heter «Avslutt?» med «Nei»
valgt, så ordet på knappen må være «avslutt».

### 3.5 Datasiden i et løp (39, 54, 55)

Løpsskjermen viser tid og km i løpet, datasiden de samme merkene for hele
aktiviteten med oppvarmingen (2,21 og 3,42 km i eksempelet). Når `Lop.start > 0`,
heter feltene «TID TOTALT» og «KM TOTALT». Bunnen blir opptakslinja, og på pause
får START buen «fortsett».

---

## Fase 4: Postutsettingen

> **Bygget 29.12.2026**, og sett i simulatoren på fēnix 6X, 5, Forerunner 965, 255S
> og 55, Venu 2, Venu Sq og Instinct E. Avvik fra planen:
>
> - START på posten sier «kontroller» framfor «kontrollert», som «sett ut» og «hent
>   inn».
> - Venter noe på å bli sendt, og alt ikke får plass, går «2 venter» foran modusen.
> - Bekreftelsen har fortsatt spørsmålet («Stemmer koden?») under koden: «riktig»
>   er et svar på det.
> - På kartbildet står klokkeslettet ved GPS-en, så modusen får plass, og
>   beskrivelsen når du er framme.
> - I radaren er OPP «+» (nærmere) og NED «-», motsatt av planen, som i klokkas eget
>   kart.
> - Buen for et kartbilde på vei fra telefonen går nå rundt kompasset, siden kanten
>   av skjermen er til knappene.
> - «PÅ PAUSE» heter «Pauset» overalt, med strekene foran (ønske fra brukeren).
>
> **Til fase 7:** på Instinct E er det trangt på posten og sjekklista.

### 4.1 Posten (7–15)

- **Modus med hele ordet:** «UTSETTING · 4 igjen». I dag gir `Modell.modusKort`
  (`Modell.mc:1147`) tomt for utsetting og KONTR, MERK, MKONT, PRØVE og HENT for de
  andre. Bruk `modusNavn`, og la de korte være reserven i `Skjerm.enAv`.
- **Køen:** «*2» blir «2 venter».
- **Opptakslinja nederst.** Skjerm 8, 9 og 10 er helt like, enda opptaket går, står
  på pause og ikke er startet. Lukker noen modusvalget uten å velge, tas ingenting
  opp, og det synes ikke noe sted.
- **START-buen «sett ut»** (eller «kontrollert», «hent inn» …) hele veien, dempet
  underveis.
- **Framme (15):** koden stort, «Du er framme» og buen i grønt og større. I dag
  står det «HER» uten et ord om hva som skal gjøres.
- Postbeskrivelsen blir stående på begge.
- **Valgt post:** «2/12» sier ikke at posten er valgt for hånd. Skriv «valgt ·
  2/12», og gi BACK buen «nærmeste», siden BACK da går tilbake til den.

### 4.2 Kartbildet rundt posten (60–62)

Denne skjermen står i stedet for kompasset når telefonen har tegnet kartet rundt
posten, og «Kartbilde» er på som standard. Den mangler også modus, opptak og pause, og viser ikke postbeskrivelsen. Topplappen får
modusen, og bunnlappen en opptaksprikk eller pausestreker foran koden. Buen for
START på svart bunn, bare når du er framme, så kartet ikke dekkes unødig.

### 4.3 Bekreftelsen og sjekklista (22–29)

- Modusen øverst («KONTROLL»), koden stort, og fire buer i stedet for fire linjer:
  START «riktig» / «sett ut» / «hent inn», OPP «problem», NED «annen kode» (bare
  kontroll), BACK «avbryt».
- Ved utsetting sier START «satt ut», mens posten først er ført etter at koden er
  tastet. Skriv «videre» når det kommer en sjekkliste eller kode etterpå.
- På sjekklista går BACK tilbake til bekreftelsen, men det står «avbryt». Skriv
  «tilbake».
- Advarslene («240 m fra posten», «Du satte ut denne selv!») blir som de er.

### 4.4 Radaren og alle ferdige (16–18)

- **Radaren** sier ingenting om knappene: OPP og NED zoomer, START bekrefter målet.
  Gi OPP og NED buene «−» og «+», og målposten en større prikk; de lilla prikkene
  på fire piksler er vanskelige å se på svart.
- **Alle ferdige:** «til start (pause)» byttes med opptakslinja.

---

## Fase 5: Knappene

> **Bygget 29.12.2026.** START gjør det samme på løpsskjermen og datasiden
> (`startILop`), pausen har sitt eget dirr uten lyd (`Opptak.dirrSkift`), og
> «Knappene» står i begge menyene (`KnappeView.mc`). Den følger tilstanden: før
> start, underveis, i mål, eller modusen i postutsettingen. Punkt 3 kom i fase 1,
> og punkt 4 med buene i fase 3 og 4; navnene som står igjen med ord
> (koblingsskjermen, tall- og navnevelgeren), er utenfor løpet og hører til fase 6.
> På klokker uten OPP og NED står «sveip: bla», og menyen ved BACK, der den ligger.
> Vernet rundt LAP og START er urørt.

Slik var det før:

| Knapp | Posten | Datasiden | Løp før start | Underveis | I mål |
| --- | --- | --- | --- | --- | --- |
| START | bekreft posten | pause/fortsett | start, ellers pause med meny | pause med meny | strekktider |
| Hold START | marker stedet | marker (utsetting), pause (løp) | pause | pause | pause |
| BACK | nærmeste post, så avslutt | avslutt (utsetting), LAP (løp) | LAP: start for hånd | LAP: stemple | avslutt |
| OPP/NED | bla | bla | bla | bla | bla |
| Hold OPP | meny | meny | meny | meny | meny |
| Hold NED | neste post | neste post (utsetting) | – | – | – |

At START er forskjellig i utsetting og løp, er riktig: det er det man gjør
oftest. Dette skal rettes:

1. **Pause virker likt i hele løpet.** På løpsskjermen gir START pause med meny, på
   datasiden bare pause (`DataDelegate.kortStart`). Trekk pausedelen av
   `LopDelegate.kortStart` ut i en felles funksjon (`(:loper)`, med en tom i
   `Smaa.mc`), og kall den fra begge.
2. **Pause høres ikke ut som suksess.** `DataDelegate` spiller `TONE_SUCCESS`
   gjennom `dirrBekreft`. Bruk samme dirr som løpsskjermen.
3. **OPP/NED blar eller velger, og fører aldri noe** (1.1).
4. **Den samme knappen har ett navn per skjerm.** Etter «LAP: …» står det i dag
   «BACK: nei». Buene løser det, siden de peker på knappen. Der navnet må skrives,
   er det LAP i løpet og BACK ellers.
5. **Lange trykk må kunne oppdages.** Ingen skjerm nevner «hold START» for å markere
   eller «hold NED» for neste post. En rad «Knappene» i begge menyene åpner en
   skjerm med fire buer og to linjer ved hver: kort og langt trykk, for den modusen
   klokka er i.

**Ikke rør vernet rundt LAP og START** (`fangStart`, `Lop.vernTil`,
`gpsNettopp`): det hindrer at et trykk som gjaldt stemplingen, setter aktiviteten
på pause. Testene `startEtterLapErVernet` og `lapEtterGpsGjelderPosten` holder på det.

---

## Fase 6: Ord, menyer, kobling og navn

> **Bygget 29.12.2026.** Alle fem punktene. Det som ble annerledes enn planen:
>
> - Ordlista står også i `klokke/README.md` («Ordene»). BACK i mål heter «lukk».
> - «Kobler...» er et eget felt (`Synk.kobler`). START gjør ingenting så lenge, og
>   en kode som ikke får svar, gir opp etter 45 sekunder også før klokka er koblet.
> - Feilen står i stedet for forklaringen på koblingsskjermen, ikke under den.
> - Aktiviteten står etter «Gi opp» i løpemenyen underveis, og først ellers.
> - I tallvelgeren heter BACK «avbryt» på det første sifferet, der den går ut.
> - Instinct viser tegnet eller sifferet som gjelder, med en ramme, siden den ikke
>   har farger. Teksten der får ikke lenger gå inn under den runde ruta
>   (`SLINGRING` i `Skjerm.mc`).
>
> Til fase 7: på Forerunner 55 går menytitlene over to linjer, og systemmenyen
> kutter den andre («Hvem ser løpet?», «Lukke appen?», navnet på løpet). En tittel
> vi tegner selv (`Drawable` i `Menu2`), løser det for alle menyene.
> På Instinct E kuttes «Aktiviteten tas opp» og «31 stemplet» ved siden av ruta.

### 6.1 Én ordliste

| Bruk | Om | Ikke |
| --- | --- | --- |
| aktiviteten | det Garmin tar opp | opptak, klokke, økt |
| løpet | tidtakingen i løypa | aktivitet |
| lukk appen | avslutte appen | avslutt |
| forlat løpet | glemme løpet på klokka | avslutt løpet |
| gi opp | slutte uten å fullføre | – |

Søk etter «opptak», «økt», «klokke» og «Avslutt» i tekstene. «START: start
klokke», «START: start opptak» og «Start aktiviteten» er i dag samme handling.

### 6.2 Løpemenyen (`visLopMeny`, `LopView.mc:1056`)

- «Gi opp / Avslutter løpet», «Avslutt appen» og «Avslutt løpet» ligger i samme
  meny. Bruk «Gi opp / Resten av postene mangler», «Lukk appen / Lagre eller
  forkast» og «Forlat løpet».
- «Avslutt løpet» lover «Tilbake til postutsetting». Det stemmer bare når klokka
  også er koblet til et arrangement; ellers havner løperen på koblingsskjermen.
  Undertittelen: `Modell.nokkel != null ? "Tilbake til postutsetting" : "Tilbake
  til koden"`.
- Rekkefølgen: det løperen trenger underveis først (Stemple, Hopp over, Vis vei,
  Kart), så Fri rekkefølge og Gi opp, så innstillingene, og de to som lukker, sist.

### 6.3 Koblingsskjermen (1–3)

- «Koble klokke i appen, eller koden til et klokkeløp.» mangler et verb. Bruk
  «Tast koden fra appen eller fra løpet» (arrangørappen: «Tast koden fra appen»,
  løperappen: «Tast koden til løpet»). Se `koblingshjelp`, tre utgaver.
- «Kobler…» ligger i `synk.feil` (`Synk.mc:304`) og får varselfargen. Den skal være
  nøytral: et eget felt, eller et unntak der den tegnes. Se etter steder som bruker
  `feil != null` til mer enn fargen.
- START-buen: «tast kode», eller «velg løp» når klokka husker et.

### 6.4 Spørsmålene før løpet

- «Løpet ditt» er tittelen på valget mellom å dele og holde privat. Bruk «Hvem ser
  løpet?».
- Tallvelgeren heter «Kode» begge steder. Bruk «Kode fra appen eller løpet» og
  «Kode til løpet».

### 6.5 Navnevelgeren (5, 6)

Bokstavene ligger bortover, mens pilene og knappene peker opp og ned. Legg hjulet
loddrett: forrige bokstav over, neste under. OPP går alt til den forrige
(`TekstDelegate`), så det blir riktig uten å endre knappene. I tallvelgeren øker
OPP sifferet, og BACK går til forrige siffer; det siste står ikke noe sted, så gi
BACK buen «tilbake».

---

## Fase 7: Alle klokkene, hjelpen og dokumentasjonen

> **Bygget 29.12.2026.** Skjermene er sett i simulatoren på fēnix 6X, 5S og 6,
> Forerunner 965, 255S og 55, Venu, Venu 2, Venu Sq, vívoactive 3 og 5, Instinct 3
> AMOLED, Instinct Crossover AMOLED og Instinct E, i begge temaene og med lange navn.
>
> - **Minnet var det viktigste.** Fase 1–6 la 13 kB på de små appene, og på fēnix 5
>   gikk arrangørappen tom for minne når 50 poster ble lastet på nytt. Før planen gikk
>   det til rundt 66. Navnevelgeren er tatt ut av den (serveren bruker ikke navnet
>   der), «Knappene» er en vanlig meny i de små, og postene deler teksten for
>   statusen. Den tar nå rundt 60. Kartbildet rundt posten hentes bare når det er
>   plass til det, og `./bygg.sh arrangor` og `loper` stopper når appen blir for stor.
> - **Ordet langs buen** også på Venu 2, vívoactive 5 og Instinct 3 AMOLED: hver
>   bokstav tegnes i et lite lerret, som dreies (`(:bueBilde)`). Sett i simulatoren,
>   ikke på en ekte klokke.
> - **Menytitlene** tegnes av appen på klokkene fra før Connect IQ 4 (`Skjerm.meny`,
>   `Menytittel.mc`), siden de kuttet den andre linja.
> - Grønt på hvitt er mørkere i de små appene: Forerunner 55 har åtte farger.
> - **Instinct E og 3 Solar er tatt ut** samme dag, med den svart-hvite utgaven av
>   skjermene: beskjeder over ni tegn ble kuttet, og postskjermen og sjekklista var
>   for tette. Det planen sier om dem over, gjelder ikke lenger.
> - Viserne på Instinct Crossover ligger over midten av skjermen. De er ikke flyttet.

- **Minnet:** de små appene har 123,8 kB på fēnix 5, og arrangørappen brukte rundt
  93 kB med 80 poster. Merk alt nytt (`(:loper)`, `(:arrangor)`, `(:hel)`,
  `(:farge)`, `(:svarthvit)`), og legg stubber i `Smaa.mc`. `./bygg.sh arrangor` og
  `./bygg.sh loper` skal både bygge og starte.
- **Lyst tema** på hver skjerm som er endret. Gult på hvitt er ikke lesbart; der
  brukes oransje.
- **Skjermene å se på:** fēnix 6X (280), fēnix 5S (218), Forerunner 55 (208),
  Forerunner 965 (454), Venu (berøring, to knapper), Venu Sq (firkant) og
  Instinct E (svart-hvitt), minst før start, underveis, framme og bekreftelsen.
- **Lange navn:** en løype på 30 tegn, en klasse på 12 og en kode som ikke er
  tall (S1).

Dette skal rettes i samme commit som det det beskriver:

| Fil | Hva |
| --- | --- |
| `klokke/README.md` | «Bruk» (knappetabellen, bekreftelsen), «Løpe en løype» 2, 4 og 6, «Aktivitet til Garmin Connect», «Menyvalg», «Klokkene med svart-hvit skjerm» (GPS-stolpene) og «Tekst som får plass» (`Skjerm.knapp`) |
| `src/lib/hjelp.ts` | radene om klokka: søk etter «START», «klokka» og «LAP» |
| `src/lib/trykk/oppslagPdf.ts` | `stegene`: «Etter nedjoggen: BACK og «Lagre»» må følge de nye ordene |
| `src/components/KlokkelopDialog.tsx` | teksten om LAP og START og om «Lagre» (rundt linje 369) |
| `CLAUDE.md` | avsnittene om Garmin-klokka og klokkeløp, der en regel endres |

---

## Slik prøves det

**Bygg og tester** (fra `klokke/`):

```bash
./bygg.sh
./bygg.sh test
./bygg.sh arrangor
./bygg.sh loper
```

I rota: `npm run typecheck` og `npm test`. Serveren og oppslaget er med i dem.

**Skjermbilder.** Simulatoren kan avbildes med `screencapture -l <vindu>` når økta
kjører lokalt og har lov til skjermopptak. Knappene kan ikke trykkes fra skallet,
så skjermene må fram på en annen måte. Regien fra gjennomgangen gjør det: den lager
en kopi av `klokke/`, tegner hver skjerm med en gitt tilstand og skriver ut
tegnekallene og menytekstene. Den ligger utenfor git i hovedkatalogen, i
`klokke/bin/gjennomgang/`:

```bash
klokke/bin/gjennomgang/kjor.sh <klokke-mappa i worktreet> [enhet]
```

- `Regi.mc` har scenene (`Scener`), `lapp.py` gjør om kopien, `tegn.py` tegner
  loggen, og `forslag.py` er skissene over. Det tar under et halvt minutt.
- Nye scener legges i `Scener`. Finner ikke `lapp.py` en funksjon som er flyttet,
  sier den hvilken.
- Fontene er fēnix 6X sine. På en annen klokke stemmer målene, men ikke
  bokstavformene.
- `ekte/` ved siden av tar ekte skjermbilder fra simulatoren og trykker gjennom
  appens egne delegater (`LESMEG.md` der), og `ekte/kap.sh` måler hvor mange poster
  arrangørappen har minne til.
- `Menu2` tegnes av klokka, så menyene kommer bare som tekst (`menyer.txt`).

**Simulatoren er felles for alle øktene på maskinen.** Se etter en kjørende
`monkeydo` først, og stopp bare det du har startet selv.

**Det som må prøves for hånd** i simulatoren eller på klokka, siden regien ikke
trykker på knapper:

- [x] OPP på bekreftelsen, så «Nei», BACK og «Meld problem»: aldri en gammel skjerm igjen under
- [x] Kvitteringen: BACK angrer, andre knapper virker som ellers, og den viker når klokka er framme ved neste post
- [x] Aktiviteten startet fra datasiden før løpet heter «O-løp»
- [x] START og hold START på alle skjermene, i begge modusene, stemmer med tabellen i fase 5
- [x] LAP og START rett etter en GPS-stempling setter ikke aktiviteten på pause (enhetstestene)
- [ ] «Lagre og lukk appen» midt i løpet, og løpet går videre når appen åpnes igjen
- [ ] Et helt løp: oppvarming, start, stempling, pause, mål, nedjogg, lagre
- [ ] Berøringsklokke: trykk på skjermen er START (buene for knapper som ikke finnes, er borte)

## Det som ikke skal endres

- Løpsskjermen har ingen pil og ingen avstand til posten. Det er orientering, og
  hjelpen ligger bak menyen og merker strekket med †.
- At telefonen er borte i et løp, er ingen feil, og står bare som ikon.
- «Nei» står først og er valgt i alle spørsmål som ikke kan angres.
- START i mål er strekktidene, og aktiviteten går videre til den lagres.
- Tidtakingen i løpet stopper aldri av en pause i aktiviteten.
- Navn, farger og adresser til én klubb skal ikke inn i koden eller tekstene.

## Å avklare med brukeren

Ingen av disse stopper arbeidet; bruk forslaget om ikke annet blir sagt.

1. **Kvitteringen i 4 sekunder:** lenge nok til å angre, eller i veien når postene
   står tett? Forslag: 4 sekunder, og vekk ved første knapp.
2. **«Knappene» i menyen** (fase 5, punkt 5): bygg den, eller holder README-en?
   Forslag: bygg den sist.
3. **Utrulling:** posttallet i løypevalget (1.3) blir riktig først når serveren er
   rullet ut, og det gjøres bare når brukeren ber om det.
