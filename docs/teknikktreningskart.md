# Plan: Støtte for teknikktreningskart

Denne planen beskriver hvordan vi kan bygge inn støtte for de viktigste teknikktreningskartene i orientering — stegvis, uten å endre selve kartfila (`.ocd`/`.omap`), og med full støtte i både forhåndsvisning, PDF og bildeeksport.

> [!NOTE]
> Alt som gjelder teknikktreningskart hører naturlig hjemme under **Utskrift** (samme mønster som *Trykk* og *Kartets farger*): det kan gjelde alle løyper eller én enkelt løype, og kan lagres i **Utskriftsoppsett** ([utskriftsprofil.ts](../src/lib/trykk/utskriftsprofil.ts)). Det gjør at man f.eks. kan ha en vanlig løype og en kurvekart-/korridor-utgave i samme arrangement.

---

## Overordnet veikart

```mermaid
flowchart LR
    F1["Fase 1: Kartfilter\n(Kurvekart, uten stier,\nuten meridianer m.m.)"]
    F2["Fase 2: Sirkulært utsnitt\n& rotasjon\n(ekstra kraftig uten meridianer)"]
    F3["Fase 3: Automatiske masker\n(Golf / Vindu, Smultring,\nBlinde strekk)"]
    F4["Fase 4: Korridorverktøy\n(variabel bredde langs\nløype eller fri trasé)"]
    F5["Fase 5: Videre utvidelser\n(Linje-O, speilvending,\nkarthusk m.m.)"]
    F1 --> F2 --> F3 --> F4 --> F5
```

---

## Fase 1: Kartfilter ved utskrift (lag- og symbolfiltrering)

> [!NOTE]
> **Status: bygget.** «Kartinnhold» under «Trykk» i Utskrift
> ([kartfilter.ts](../src/lib/trykk/kartfilter.ts), `Trykkvalg.filter`).
> Avvik fra planen under:
> * Stier/veier (501–509) og annet menneskeskapt (resten av 5xx) er to grupper
>   i «Eget utvalg …», i stedet for én gruppe med en ekstra bryter.
> * Gråtoner gjelder også bildekart: der har «Kartinnhold» bare
>   avkrysningen «Kartet i gråtoner», og bildet gjøres grått når utsnittet
>   klippes ut (`tegnRaster`).
> * Det felles filteret huskes bare i et lagret utskriftsoppsett (ikke i
>   nettleseren mellom gangene), så et kurvekart ikke henger igjen til neste
>   vanlige utskrift.
> * **Områder med eget kartinnhold** ([filteromrade.ts](../src/lib/filteromrade.ts),
>   verktøyet A i Utskrift): ulike deler av kartet kan ha hvert sitt filter —
>   kurvekart i én del, uten stier i en annen, vanlig kart ellers. Kartet
>   tegnes én gang per filter og klippes til hvert omriss; det øverste
>   området gjelder der de overlapper.

**Mål:** Med ett klikk velge klassiske forenklede kart uten å røre OCAD/OMAP-fila.

### Funksjoner
* **Forhåndsvalg (hurtigknapper / nedtrekksliste):**
  * **Normalt kart**
  * **Kurvekart** — kun terrengformer (`1xx`) + valgfritt nordlinjer
  * **Kurver + vann/myr** — `1xx` + `3xx`
  * **Uten stier og veier** — skjuler `501`–`509` (stier, tråkk, kjøreveier, skogsbilveier)
  * **Uten vegetasjon** — skjuler `4xx` (grønt, gult, skogsgrenser)
  * **Uten meridianer (nordlinjer)** — skjuler `601` (og nordlinje-flater/symboler, gjenbruker logikken i [nordlinjer.ts](../src/lib/nordlinjer.ts))
  * **Svart-hvitt / gråtoner** — gjør om kartets fargetabell til luminansgråtoner (løypa beholdes lilla)
* **Tilpasset filter:** Avkrysningsbokser for symbolgruppene `1xx` Terreng, `2xx` Stein, `3xx` Vann/myr, `4xx` Vegetasjon, `5xx` Menneskeskapt (med egen bryter for kun stier/veier) og `601` Nordlinjer.
* **Omfang:** Kan settes for *Alle løyper* eller *Bare denne løypa* (samme «Gjelder»-velger som i *Trykk*).

### Teknisk plassering
* Ny modul `src/lib/trykk/kartfilter.ts` med datamodell (`Kartfilter`), forhåndsvalg og predikatet `skalTegneSymbol(symbolnummer, navn, filter)` — bygger på samme ISOM-gruppering som [strektynning.ts](../src/lib/trykk/strektynning.ts).
* Filtrering i [ocadTegner.ts](../src/lib/trykk/ocadTegner.ts) og [omapTegner.ts](../src/lib/trykk/omapTegner.ts) (hopp over objekter hvis symbolet er filtrert bort; for svart-hvitt konverteres CMYK i `medFargejustering`).
* Når `utenNordlinjer` er aktivt, slås også gjenopptegning av nordlinjer i hvite felt ([loypeTegner.ts](../src/lib/trykk/loypeTegner.ts)) automatisk av.
* Lagres i `Trykkvalg` ([utskriftsvalg.ts](../src/lib/trykk/utskriftsvalg.ts)) og følger med i [utskriftsprofil.ts](../src/lib/trykk/utskriftsprofil.ts).
* *Begrensning:* Symbolfiltrering krever vektorkart (OCAD/OMAP); på bildekart (raster) tilbys kun *Svart-hvitt* (og fasene 2–4 under).

---

## Fase 2: Sirkulært utsnitt og rotasjon (ekte «uten nord»-kart)

> [!NOTE]
> **Status: bygget.** «Dreining», «Rundt kart» og knappen «Uten nord» under
> «Trykk» i Utskrift ([dreining.ts](../src/lib/trykk/dreining.ts),
> `Trykkvalg.form`). Avvik fra planen under:
> * Dreiningen ligger ikke i PDF-skriveren og lerretstegneren, men på
>   tegnelista: kartet, løypa og det som ligger på kartet, tegnes, hele lista
>   dreies om midten av utsnittet, og layouten på arket legges rett oppå.
>   Dermed blir PDF, forhåndsvisning og bildeeksport like.
> * Sirkelen er et hvitt felt utenfor, ikke en klippebane. Den står midt på
>   arket. «Diameter på sirkelen» setter størrelsen i millimeter på arket;
>   helt ut er størst mulig, 5 mm fra nærmeste kant. Løype som går utenfor
>   sirkelen, tegnes over det hvite, og plass-sjekken sier fra.
> * Kanten rundt sirkelen kan være hel eller stiplet («Stiplet, som
>   klippekant»), svart og 0,18 mm.
> * Postnumrene dreies hver for seg etter et frø som lagres med valget, og
>   tall som blir et annet tall opp ned, får strek under.
> * «Drei 90°» og «Opp ned» dreier kartet et fast stykke fra der det står.
> * «Juster til løypa» dreier kartet så hovedretningen til løypa (der
>   postene, knekkene og symbolene sprer seg mest) ligger langs den lengste
>   sida av arket, den veien som dreier minst.
> * Sjekken av om løypa får plass regner med dreiningen, speilingen og
>   sirkelen (`medKartform`), og den stiplede arkrammen i kartet i Utskrift
>   viser arket dreid, med sirkelen. Ikke bygget: forslaget om en mindre
>   målestokk tar ikke hensyn til formen, arket kan ikke gripes i den dreide
>   kanten (bare der den udreide ville stått), og et ark som lages etter
>   løypa («Tilpasset utsnittet»), sjekkes som før.
> * Hvite felt man har tegnet selv (de som slipper nordlinjene gjennom),
>   dreies med kartet, også når de står i alle løyper (`kartfaste` med
>   `dreid`). Arkmalenes hvite felt står rett på arket, og nordlinjer i dem
>   tegnes ikke på et dreid kart.

**Mål:** Når man fjerner meridianene, fungerer fortsatt de rette papirkantene som nordlinjer. Ved å kombinere **uten meridianer**, **sirkulært utsnitt** og **rotasjon i forhold til nord** blir det umulig å «jukse» på papirkanten — løperen må orientere kartet rent etter terrenget.

### Funksjoner
* **Sirkulært utsnitt (maske / klipping):**
  * Kartet og løypa klippes til en sirkel sentrert på arket (eller rundt løypa), med valgbar diameter (standard: største sirkel som får plass innenfor arkmargene, eller tilpasset løypa).
  * Valgfri tynn stiplet eller heltrukket klippekant rundt sirkelen (praktisk hvis man vil klippe ut runde kart, eller bare som ren avgrensning på A4-arket).
  * Eventuell tittel og postbeskrivelse kan fortsatt plasseres i hjørnene utenfor sirkelen (eller slås av).
* **Rotasjon i forhold til nord:**
  * Vinkelvelger (`0°`–`359°`, med glider og hurtigknapper som *Tilfeldig vinkel* / *90°* / *180°* / *Juster til løypa*).
  * Kartet og løypa roteres samlet rundt midten av utsnittet/sirkelen.
  * **Viktig detalj:** Når man velger forhåndsvalget **«Uten meridianer (rundt & rotert)»**, kan vi med ett klikk slå av nordlinjer, skru på sirkulært utsnitt og sette en tilfeldig (eller valgt) rotasjon — samtidig som alle tre innstillingene kan kombineres fritt (f.eks. rotert kurvekart eller rotert Golf).
  * **Postnummer ved rotasjon (bestemt):** På et rotert kart skal postnumrene også roteres, og **hvert nummer for seg, i en tilfeldig vinkel** — ikke samlet med kartet, og ikke rett på arket. Tall som alle står samme vei, røper enten nord (om de følger kartet) eller papirretningen, så retningen på numrene skal ikke kunne brukes til å finne nord.
    * Vinkelen trekkes jevnt over hele sirkelen for hvert nummer, og skal ikke henge sammen med kartets rotasjon eller med nabonumrene.
    * Den trekkes fra et frø som lagres med valget (f.eks. `rotasjon.frø`), så forhåndsvisningen, PDF-en og en ny utskrift av samme oppsett blir like. «Tilfeldig vinkel» trekker nytt frø sammen med ny kartrotasjon.
    * Nummeret dreies om sitt eget midtpunkt, så plasseringen ved ringen (og sjekken mot mørke detaljer i kartet) står som før.
    * Gjelder også postkoder der de trykkes («Alle poster»). Tall som kan forveksles opp ned (6/9, 66/99, 68/89 …) får strek under, som på postflagg.
    * Tittel, postbeskrivelse og annen layout utenfor sirkelen står urotert på papiret, som før.

### Teknisk plassering
* Utvid `Sideoppsett` i [pdfSkriver.ts](../src/lib/trykk/pdfSkriver.ts) med `rotasjon?: number` (grader) og `sirkel?: { r: number; kant?: boolean }` (radius i mm på arket).
* **PDF ([pdfSkriver.ts](../src/lib/trykk/pdfSkriver.ts)):** Sirkulær klippebane (4 kubiske Bézier-buer, samme som `sirkel()` i [bane.ts](../src/lib/trykk/bane.ts)) + én `cm`-rotasjonsmatrise rundt utsnittets midtpunkt før kart- og løypelista tegnes.
* **Forhåndsvisning og bildeeksport ([skjermTegner.ts](../src/lib/trykk/skjermTegner.ts) / [tilLerret.ts](../src/lib/trykk/tilLerret.ts)):** Tilsvarende `flate.arc(...) + flate.clip()` og `flate.rotate(...)` rundt midtpunktet.
* **Utvidet utsnitt ved rotasjon:** Når `rotasjon !== 0`, må [loypePdf.ts](../src/lib/trykk/loypePdf.ts) hente kartobjekter innenfor omskrevet sirkel/diagonal (ikke bare aksialt `utsnitt`), slik at ingen hjørner mangler innhold etter rotasjon.
* **Postnumrene:** [loypeTegner.ts](../src/lib/trykk/loypeTegner.ts) legger numrene ut som tekst; med rotasjon får hvert nummer en egen vinkel fra en liten frøstyrt tilfeldighetsgenerator (frø + postens id), lagt på som dreining om tekstens midtpunkt i tegnelista.
* **Layout på papiret:** Forhåndsvisning i to lag skiller allerede kart+løype fra arklayout — layout utenfor sirkelen (tittel, postbeskrivelse) tegnes urotért på papiret.

---

## Fase 3: Automatiske maskeringskart (Golf, Smultring, Blinde strekk)

> [!NOTE]
> **Status: bygget.** «Maskering» under «Trykk» i Utskrift
> ([teknikkmaske.ts](../src/lib/trykk/teknikkmaske.ts), `Trykkvalg.maske`).
> * Golf tegner strekene mellom postene over det hvite, som bestemt.
>   Nordlinjer i det hvite (1 tomme ut fra vinduene) og en tynn strek rundt
>   vinduene kan slås av og på. Radius 20–300 m. Vinduer og korridorer i
>   samme løype blir én åpning.
> * Smultring: ring 20–200 m rundt hver post (ikke start og mål). Det som
>   ligger inne i postringen, synes (kan slås av), og hver post kan ha sin
>   egen radius under «Egen størrelse for enkelte poster».
> * Blinde strekk: andel 20–80 %, bredde 20–500 m, alle eller annethvert
>   strekk. Beltet smalnes på korte strekk, så det aldri dekker postene.
> * Golf har egen radius for enkelte vinduer (også start og mål), og
>   «Streker mellom postene»: hele veien, bare en kort strek ut av vinduet
>   (4 mm forbi kanten, aldri forbi midten av strekket) eller ingen.
> * Golfvinduene kan forskyves mot forrige post («Forskyv vinduene mot
>   forrige post», opptil 80 % av radien): hvert vindu flyttes langs
>   strekket inn (mot den siste knekken, når strekket har en), så løperen
>   ser mer av kartet i forkant av posten. Starten, poengløyper og «Alle
>   poster» har vinduet midt på.
> * Korridoren har «Strek langs kanten» med valgfri farge og tykkelse.
> * Blinde strekk kan velges ut ett og ett under «Velg strekkene selv».
>   Utvalget er nøklet på postene i hver ende, så det tåler at løypa får
>   flere poster, og gjelder i stedet for «Bare annethvert strekk».
> * Masken synes i forhåndsvisningen og på utskriften, ikke i kartet man
>   tegner i.

**Mål:** Løypeleggeren legger en helt vanlig løype, slår på en maskeringsmodus i *Utskrift*, og justerer parametrene direkte i forhåndsvisningen.

### Funksjoner
1. **Golf / Postvindu:**
   * Hele kartet dekkes av hvitt, med åpne sirkler (vinduer) rundt **start**, hver **post** og **mål**.
   * **Radius:** Glider i meter i terrenget (f.eks. `30 m`–`300 m`, standard `100 m`) — eller individuelt overstyrt per post senere.
   * **Strekklinjer (bestemt):** På et golfkart tegnes **forbindelseslinjene mellom postene med strek**, hele veien over det hvite, fra vindu til vindu — som på en vanlig løype. Det er standarden, og det som skal bygges først.
     * Linjene ligger over det hvite laget (i lilla, som resten av løypepåtrykket), og klippes ved ringene som ellers.
     * Knekk og buer i strekket følger med, så linja viser det løypeleggeren har tegnet.
     * *Kun utgangsretning* (kort strek rett ut fra vinduet) og *Ingen strekklinjer* er mulige tilleggsvalg senere, ikke standard.
   * **Nordlinjer gjennom hvitt:** På som standard (gjenbruker [nordlinjer.ts](../src/lib/nordlinjer.ts)), slås av hvis «Uten meridianer» er valgt.
   * **Valgfri tynn sirkelkant** rundt vinduene (f.eks. svak grå strek) så man tydelig ser hvor vinduet slutter.

2. **Smultring / Donut-O (Angrepspunkt):**
   * Det motsatte av Golf: hvit skive med valgbar radius (f.eks. `40 m`–`200 m`) sentrert over hver post, mens resten av kartet er synlig.
   * Valgfritt å la selve postringen og koden/nummeret stå oppå det hvite (standard), eller også la et lite «øye» i midten være åpent.

3. **Blinde strekk / Tåke-O:**
   * Et hvitt belte legges over midtpartiet av hvert strekk (f.eks. midterste `50 %`, justerbart `20 %`–`80 %`), med bredde nok til å dekke korridoren rundt strekket (eller hele kartet mellom to linjer vinkelrett på strekket).
   * Alternativt kan man velge hvilke strekk som er blinde (f.eks. annethvert strekk).

### Teknisk plassering
* Ny modul `src/lib/trykk/teknikkmaske.ts` som beregner maskegeometrien (ytre rektangel + hull-ringer for Golf, eller fylte sirkler for Smultring) ut fra løypas poster (`Control`) og `posisjon`-oppslaget (så flyttede poster i felt følger med automatisk!).
* Tegnes i [loypeTegner.ts](../src/lib/trykk/loypeTegner.ts) rett etter bakgrunnskartet og før løypepåtrykket — akkurat på samme sted og måte som eksisterende `whiteout`/nøkkelhull (`hvitfeltRinger` + `nordlinjerI`), slik at det både dekker kartet, slipper nordlinjene gjennom og lar lilla løypepåtrykk ligge over.

---

## Fase 4: Korridorverktøy med variabel bredde

> [!NOTE]
> **Status: bygget** (før fase 2 og 3). «Korridor» (K) blant verktøyene i
> Utskrift ([korridor.ts](../src/lib/korridor.ts), `Kartobjekt.art === 'korridor'`).
> Avvik fra planen under:
> * Kanten regnes ikke som to forskjøvne kurver med polygon-union, men med et
>   rutenett av avstanden til midtlinja (marching squares). Det gir runde
>   svinger, tåler sløyfer og kryssinger, og trenger ikke noe bibliotek.
> * Korridoren svinger mykt: midtlinja er en Bézier-kurve gjennom punktene
>   (sentripetal Catmull–Rom), slik korridorkart vanligvis tegnes. «Myke
>   svinger» i panelet kan slås av for rette stykker. Kurven har ikke egne
>   håndtak: formen styres med punktene.
> * En korridor trenger ingen poster: arket legges rundt korridoren når løypa
>   (eller «Alle poster») ikke har annet. Med poster kan «Ingen streker mellom
>   postene på arket» slås på for korridoren, så den kan gå en annen vei enn
>   rett mellom postene uten at strekklinjene krysser det hvite.
> * I .ppen står korridoren som en linje (`kind="line"`) med
>   `layout-corridor-widths`, ikke som et eget slag: Purple Pen avviser slag
>   den ikke kjenner. I Purple Pen vises den som en lilla linje langs midten.
> * Nordlinjene står 1 tomme ut fra korridoren, som i andre hvite felt — ikke
>   over hele arket.
> * «Strek langs kanten» er av eller på, med valgfri farge og tykkelse.
> * **Korridor på deler av løypa:** velg «Fra» og «til» i verktøylinja, så går
>   korridoren mellom de to postene, med postene underveis inni. Det er bare
>   hvitt i et belte langs korridoren (`belte`, 60 m til å begynne med), og
>   kartet synes ellers. Det hvite slutter rett på tvers i endene, så løperen
>   har kartet når hen kommer ut, og kanten går fra postring til postring.
> * Åpne sirkler ved start og mål kommer med golf-vinduene i fase 3; til da
>   kan korridoren gjøres bredere i endene.

**Mål:** Gjøre korridor-O like lett å lage som å legge en vanlig løype — inkludert muligheten til å gjøre korridoren smalere og bredere underveis.

### Funksjoner
* **To måter å starte på:**
  1. **Fra løypa:** Ett klikk i *Utskrift* lager en korridor langs strekkene i løypa som utgangspunkt (så kan man legge til knekkpunkter og justere bredden).
  2. **Fri korridor:** Tegn en polylinje direkte i kartet (nyttig for korridor-O uten poster, eller med egne sløyfer).
* **Variabel bredde underveis:**
  * Hver node langs midtlinja har en egen bredde i meter i terrenget (f.eks. standard `60 m`, altså `30 m` til hver side).
  * I kartet vises midtlinja (kun under redigering) + dragbare breddehåndtak på kanten ved hver node, slik at man visuelt ser nøyaktig hvilke detaljer som kommer med innenfor korridoren.
  * Jevn interpolering av bredde mellom noder, med pene avrundede svinger (ikke skarpe spisser som stikker ut).
* **Utseende på utskriften:**
  * Alt utenfor korridoren dekkes hvitt (med nordlinjer gjennom som standard).
  * Valgfri tynn ramme/kantlinje langs korridorkanten (f.eks. grå eller lilla).
  * Mulighet for flere korridorer (eller åpne sirkler ved start/mål) kombinert til én samlet åpning i det hvite laget.

### Teknisk plassering
* Geometrimodul `src/lib/korridor.ts`: beregner venstre/høyre offset-kurver fra en sekvens av `{ x, y, bredde }`-noder med avrundede hjørner og løser eventuelle selv-kryssinger (enkel polygon-union eller sammensatt hull i `even-odd` / `non-zero` fyll).
* Lagres enten som en ny `KartobjektArt` (`'korridor'`) i [types.ts](../src/lib/types.ts) (med ren XML-serialisering i `.ppen` som Purple Pen ignorerer, samme mønster som `layout-north-lines` og `hvitBunn`) — da får den **angre/gjør om**, **per-løype-tilhørighet** og **delings-synk** gratis!
* Redigeringsverktøy i *Utskrift*-paletten (i `Loypelegger.tsx` / `MapView.tsx`), pluss oppdatering av `VERKTØY`, `HURTIGTASTER` og `SKJERMHJELP` i `lib/hjelp.ts`.

---

## Fase 5: Videre utvidelser (senere / ved behov)

> [!NOTE]
> **Status: delvis bygget.**
> * **Linje-O** er et slag under «Maskering» i Utskrift, ikke et valg på
>   løypa: det velges da samme sted som de andre treningskartene, kan gjelde
>   én løype, og huskes i et utskriftsoppsett. Postringene og numrene trykkes
>   ikke, og strekene går som én strek gjennom postene, med knekk og buer.
>   Start og mål står. Linja har vanlig strektykkelse.
> * **Speilvendt kart** er «Speilvendt kart» under «Rundt kart»
>   (`Kartform.speilet`). Det ligger på tegnelista som dreiningen, ikke i
>   `Sideoppsett`. Postnumre og stedsnavn i kartet står leselig på den
>   speilvendte plassen; layouten på arket står som før. Nordlinjer i hvite
>   felt på arket tegnes ikke på et speilvendt kart.
> * **Egen vindusradius per post i golf** er bygget, se fase 3.
> * **Karthusk** er «Karthusk-ark …» under «Treningskart» i Utskrift
>   ([karthusk.ts](../src/lib/trykk/karthusk.ts), `KarthuskDialog`): ett
>   strekk per rute i et rutenett på A4 eller A3, med valgfritt antall ruter
>   bortover og nedover. Avvik fra planen:
>   * Det er en egen dialog med forhåndsvisning av arket og «Lag PDF», ikke
>     et valg under «Løyper per ark»: felles ark der er bygget rundt flere
>     løyper, med ett flyttbart utsnitt per løype.
>   * Alle bitene har samme målestokk: den som får det lengste strekket til
>     å passe (rundet til 500, aldri større enn løypas egen), eller en man
>     velger selv. Da sier dialogen fra om strekk som er for lange.
>   * Hver bit viser strekket midt i ruta, med begge postene, knekkene og
>     det strekket går innom. Numrene er de fra hele løypa. «3 – 4» i
>     hjørnet og en strek rundt biten kan slås av.
>   * Kartet synes bare i en ellipse rundt strekket, og resten av biten er
>     hvit, så arket ikke bruker mer toner enn det må. Åpningen er minst
>     300 m bred på midten (kan settes), 60 % av lengden for lange strekk,
>     og hvert strekk kan få sin egen bredde. Den er en korridor lagt inn i
>     hver bit; «Bare kartet rundt strekket» kan slås av.
>   * Kartinnholdet og trykket følger løypa (kurvekart, farger,
>     strektykkelse). Dreining, rundt kart og speiling gjelder ikke.
>   * Ikke bygget: bilder (PNG/JPEG) av arket, golfvindu rundt postene i
>     hver bit, ulik målestokk per bit, og poengløyper og gaflede løyper
>     uten valgt variant. Valgene huskes på enheten, ikke i et
>     utskriftsoppsett.
> * Ikke bygget: kartfilteret i redigeringskartet.
> * **Mikroorientering** («Innfelt kart», N, [innfelt.ts](../src/lib/innfelt.ts)):
>   et område av kartet tegnes en gang til i større målestokk i ei ramme på det
>   samme arket. Postene løypa både kommer til og går fra inne i området, står
>   bare der. Det innfelte kartet kan ha sitt eget kartinnhold (kurvekart,
>   uten stier, gråtoner …), og ramma kan være firkantet, oval eller formet med
>   bézierpunkter. Ikke bygget: en markering av området på kartet rundt. I redigeringskartet vises bare ramma
>   og omrisset av området; kartet i den står i forhåndsvisningen.

Ting som er lette å henge på når grunnmuren fra fase 1–4 er på plass:
* **Linje-O:** Valg på løypa for å skjule postringene og tegne en kontinuerlig, tynn linje gjennom punktene (med eller uten knekk/buer).
* **Speilvendt kart:** Enkel horisontal speiling i `Sideoppsett` (ved siden av rotasjon).
* **Karthusk (vindu-for-vindu):** Et utskriftsoppsett som automatisk legger ett strekk per lite kartvindu på samme A4-ark (bygger rett på eksisterende `Samleark` / `vinduer` i [utskriftsvalg.ts](../src/lib/trykk/utskriftsvalg.ts)).
* **Individuell vindusradius per post i Golf** (f.eks. større vindu rundt start/mål enn rundt postene, eller forskjøvet vindu mot inngangen).
* **Forhåndsvisning av kartfilter også i redigeringskartet** (i første omgang vises filteret i forhåndsvisningen og PDF-en, på samme måte som *Kartets farger*).

---

## Verifisering og kvalitet (for hver fase)
* **Enhetstester:**
  * `kartfilter.test.ts` (ISOM-gruppering, stier, nordlinjer, svart-hvitt).
  * `loypePdf.test.ts` / `pdfSkriver.test.ts` (sirkulær klipping, rotasjon, utvidet utsnitt).
  * `teknikkmaske.test.ts` (Golf-hull, Smultring-skiver, blinde strekk, samspill med nordlinjer).
  * `korridor.test.ts` (variabel bredde, svinger, `.ppen`-lagring tur-retur).
* **Hjelp og dokumentasjon:** Oppdatere `SKJERMHJELP` og veiledningen for *Utskrift* i `src/lib/hjelp.ts` i samme commit som hver fase.
* **Typecheck og tester:** `npm run typecheck` og `npm test` skal passere for hver fase.
