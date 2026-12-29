# CLAUDE.md

## Arbeidsflyt

Verifiser før hver commit:

```bash
npm run typecheck
npm test
```

Et nytt worktree har ikke `node_modules` — kjør `npm ci` der først. Hjelpen,
`.env.eksempel` og dokumentasjonen oppdateres i samme commit som funksjonen
(se «Hjelp og veiledninger» under). CI (`.github/workflows/ci.yml`) kjører
typesjekk, tester og bygging, og bygger og starter Docker-bildet. På GitHub
legger `.github/workflows/bilde.yml` ut bildet for arm64 og x86 på ghcr.io
(`latest` fra main, versjoner fra tagger `v*`), og compose-filene bruker det
når `BILDE` er satt i `.env`. Klokka (`klokke/`) bygges med `klokke/bygg.sh`, som
trenger Connect IQ SDK, og er ikke med i CI.

Filene i bygget får nye navn hver gang, så en app som sto åpen under en
utrulling, kan be om en kodefil som er borte. `lib/nyversjon.ts` laster den da
på nytt, én gang per versjon, og serveren svarer 404 for ukjente filer under
`assets/`. Når en ny versjon ellers tas i bruk, står under «Ny versjon av appen». En ny del som lastes ved behov, skal gå gjennom `lazyNamed` (eller
`medNyVersjon`), og `onerror` på en ny arbeider skal kalle `vedArbeiderfeil`.

Hvor koden pushes og hvordan en tjeneste rulles ut, hører til den som kjører
den, og står i `CLAUDE.local.md` (utenfor git) hos den som har en.

## Oppsett med Docker

`docker-compose.yml` bygger appen og starter den med Caddy (`Caddyfile`), for
en ny klubb. `docker-compose.proxy.yml` er for en maskin som alt har en proxy,
valgt med `COMPOSE_FILE` i `.env`; navnene der (`loypelegging`, volumet
`loypelegging-data`) er fra før appen het O-løyper, og står for at en proxy
og data som finnes, skal virke. Begge sender hele `.env` inn (`env_file`), så
en ny variabel trenger ingen linje i compose-filene, bare i `konfig.ts` og
`.env.eksempel`.

## Navn og oppsett

Appen heter **O-løyper**, og skal kunne settes opp av en hvilken som helst
klubb med Docker, en adresse og et sertifikat. Ingenting om én bestemt
instans (domenet, klubben, arrangørsystemet) skal være innebygd: det hører til
`.env` eller en fil utenfor git (compose-filene sender hele `.env` inn). Alt serveren leser fra
miljøet, leses i `server/src/konfig.ts` (`lesKonfig`) og beskrives i
`.env.eksempel`; utenom `index.ts`, som sender det inn, leser ingen fil på serveren `process.env`.
Navnet brukerne ser, er `INSTANSNAVN` (standard O-løyper): serveren skriver
det inn i `index.html` og manifestet (`server/src/appnavn.ts`), og appen
leser det av sida (`appnavn()` i `lib/appnavn.ts`) — skriv aldri navnet rett
inn i noe brukerne ser. Klokkeappen og `creator` i filene heter O-løyper. Klokka får
standardadressen sin fra `klokke/bygg.sh` (`KLOKKE_SERVER` eller
`klokke/standardserver.txt`), ikke fra koden.

**Koblingen til arrangørsystemet er en modul som er av som standard**
(`ARRANGORSYSTEM=på` slår den på, `Konfig.arrangørsystem`). API-et den
bruker, står i `docs/teknisk.md`, og koden, dokumentasjonen og det brukerne
ser, sier bare «arrangørsystemet» — ingen klubbs navn, krets eller lokale
løp og steder skal stå i repoet, heller ikke i tester og eksempler («Heimby»
er den oppdiktede klubben). Uten den tar serveren ikke imot og gir ikke ut
klasseplanen og postregisteret (`utenArrangørsystem` i `api.ts`), utkastene av
klasseplanen finnes ikke, og brikketidene hentes bare fra Eventor. Appen får
bryteren fra `/api/konfig` og husker den (`useArrangørsystem` i
`lib/arrangorsystem.ts`); en rad eller et steg i hjelpen som bare gjelder
arrangørsystemet, merkes `arrangør: true` (`forTjenesten`, `veiledningFor`). Noe nytt som bare gir
mening med arrangørsystemet, skal bak den samme bryteren. Det som virker med
ethvert arrangørsystem — IOF XML-fila, varslene, tjenestenøkkelen og
tilgangene en tjeneste setter — hører ikke til modulen. Interne navn brukerne ikke ser —
IndexedDB-basen `controlcheck`, cookiene `loypelegging_*` og nøklene i
localStorage — står som de er, siden et bytte ville kostet hver enhet
utkastene eller innloggingen.

## Ny versjon av appen

En ny versjon tas i bruk ved å laste sida på nytt, og det skjer bare før appen
åpner noe (`klarTilStart` i `lib/oppdatering.ts`, kalt fra `main.tsx`), når den
hentes fram etter en lang pause (`UpdatePrompt`), eller når brukeren ber om det.
En omlasting mens appen er i gang, leser kartet to ganger og gir to spørsmål om
posisjonen på iPhone. Service workeren venter derfor (`skipWaiting: false` i
`vite.config.ts`) til appen sender `SKIP_WAITING`. Noe som leser kartet eller
spør om posisjonen, skal ikke starte før `klarTilStart` har svart.

**Posisjonen spørres det om først når noe trenger den.** GPS-en startes med
`startGps` (`lib/useGps.ts`), aldri ved oppstart: av Poster, kalibreringen og
posisjonsdelingen (`trengerGps` i `lib/gpsbehov.ts`), av posisjonsknappen i
kartet, og av startsida (`onTrengerPosisjon` i ImportView). Publikum i
avspillingen (`avspillingsside`) skal aldri spørres. Noe nytt som bruker `gps`,
skal inn der, og tåle at posisjonen kommer etter at det er åpnet
(`useHoppTilPosisjon`).

## Lisens

O-løyper er lisensiert under **AGPL-3.0-or-later** (`LICENSE`, `license` i
begge `package.json`), siden `ocad2geojson` har den lisensen. Alle som bruker
tjenesten, skal få tilbud om kildekoden: sida `/kildekode`
(`server/src/kildekode.ts`, lenket fra foten av startsida og innloggingssida)
gir ut `/kildekode.tar.gz`, som Dockerfile pakker med `git archive HEAD`
(`KILDEKODE_FIL`), og lenker til `KILDEKODE_URL` når den er satt. Sida sier
også at OCAD er et varemerke for OCAD AG, og at appen ikke er tilknyttet
OCAD AG. En ny avhengighet må ha en lisens som går sammen med AGPL-3.0.

## Klubbprofilen

Ingen klubbs merke, farger eller navn står i koden. Det som gjør arkene til
klubbens egne — kortnavnet foran arkmalene, fargene i ramma, klubbmerket,
nordpila, andre logoer og kretsens godkjenningsmerke — er klubbprofilen (`lib/klubbprofil.ts`): en mappe
på serveren (`KLUBBPROFIL`, standard `klubbprofil` i datamappa) med
`klubbprofil.json` og bildene, lest av `server/src/klubbprofil.ts` og gitt ut
på `/api/klubbprofil`. **Profilen kan også settes i appen**
(`KlubbprofilDialog`: fra `InnloggingDialog` for en administrator, nederst på
startsida med det felles passordet): `PUT /api/klubbprofil` lagrer hele
profilen med bildene i databasen (`Klubbprofildata`), og den går foran mappa
til den slettes. `lesNyKlubbprofil` sier fra om det `lesKlubbprofil` ellers
hopper over. Et nytt felt i profilen skal inn begge steder: i
`klubbprofilformat.ts` og i dialogen. Nye innstillinger der starter med
`foreslåttKlubbutskrift` (ringer forstørret fra 1:15 000, blandet løypetrykk,
høydekurver på høyst 125 %). Appen henter den med tjenesteoppsettet og husker den
på enheten (`useKlubbprofil`). Arkmalene med ramme og tittelfelt bygges av
den (`standardoppsett`), og bildene står i logobanken (`innebygdeLogoer`).
Uten profil er ramma svart og tittelfeltet uten bilder. **Godkjenningsmerkene**
(`godkjenningsmerker`, `Profilmerke`, `lib/godkjenningsmerke.ts`) er SVG med
«{år}» i teksten der året skal stå, og eventuelt en trykkfarge i CMYK. SVG-en
med «{år}» følger med i løypefila (`Kartobjekt.godkjenningsmerke`,
`layout-approval-stamp`), og året fra Kartopplysninger settes inn når det
tegnes (`merkeMedÅr`), så arket er likt uten profilen. Teksten i en SVG
tegnes bare i et slikt merke (`Vektorbilde.tekster`). Profilen kan også ha
klubbens egne utskriftsinnstillinger (`utskrift`, `Klubbutskrift`): hvordan
ringene måles opp, hvor mye strekene i hver symbolgruppe forstørres, og
Norges forslag til ISOM 2030 på stup og skrenter. Oppsettveiviseren spør i
steget «Løpet» om det er et løp der normen skal følges, eller en trening
eller et nærløp (`lib/lopstype.ts`). En trening får bare trinnene «Satt ut»
og «Hentet inn» (`TRENINGSTRINN`), uten streng modus og krav om en annen
(`trinnFor`), og klubbens utskriftsinnstillinger (den som er `standard`
valgt, eller normen); et løp får hele stigen, streng modus og normen.
Valget tas i bruk når man går videre, og bare når det er endret
(`løpstypeFor` leser det som står). Under valget står hva innstillingene
gjør, punkt for punkt (`klubbutskriftDetaljer`), regnet av innstillingene
selv og ikke av beskrivelsen i profilen, så brukeren ser hva som faktisk
skjer. Klubbens innstillinger blir
utskriftsinnstillinger på arrangementet (`medKlubbutskrift` i
`lib/trykk/klubbutskrift.ts`, id-en `klubbinnstillingId`) for alle løypene,
og kartpåtrykket skrives på arrangementet. ISOM 2030-forslaget regnes da av
symbolene i kartet (`kartsymboler` i en utskriftsarbeider i App). Testene bruker
`TESTPROFIL` i `src/test/klubbprofil.ts`. Noe nytt som gjelder én klubb,
skal inn i profilen, ikke i koden.

**Klubbens logoer** (`lib/klubblogoer.ts`, `server/src/klubblogoer.ts`,
`/api/klubblogoer`) er sponsorene og andre bilder klubben legger inn i appen,
uten å røre profilmappa: «Klubbens logoer» i `LogobankDialog`, gruppert etter
slag (`LOGOSLAG`: sponsor, klubb, annet). En administrator (rollen), eller
hvem som helst med det felles passordet, legger inn, endrer og tar bort; alle
innloggede ser dem. Appen husker lista i IndexedDB (`useKlubbensLogoer` i
`lib/klubbensLogoer.ts`; bildene er for store til localStorage). Med
arrangørsystemet på står også **sponsorene derfra** (`GET
/api/events/:kode/sponsorer`, `server/src/sponsorer.ts`, signert som
brikketidene mot `/api/loypelegging/sponsorer/:eventId` der): sponsorene til
arrangørklubbene, med avtalen og når den går ut. Er løpet ikke delt eller
ikke koblet der, hentes alle klubbenes (`GET /api/sponsorer`, mot
`/api/loypelegging/sponsorer` signert over `KLUBBNIVÅ`), under hver sin klubb. Sponsorene og avtalene
styres i arrangørsystemet; appen viser bare logoene, og skjuler dem med
utløpt avtale bak «Vis utløpte avtaler».

## Personvern

Personvernerklæringen er `/personvern` (`server/src/personvern.ts`), skrevet
ut fra oppsettet. **Noe nytt som lagrer eller sender opplysninger om folk,
skal inn i erklæringen i samme commit** (hva, hvor lenge, hvem som får det).
Et nytt klokkeløp er privat (`lesNyttløp`); løp fra før står som de var.
Innsyn og sletting per løper er `PersonvernDialog` (fra `InnloggingDialog`,
for administratoren) og `/api/personvern` (`sok`, `utdrag`, `slett`), med det
som er felles i `lib/personvern.ts`. Det som gjelder én løper på tvers av
løpene — resultatene i klokkeløpene og løpssporene — skal kunne finnes og
slettes der.

## Innlogging og tilgang

Verten velger innloggingsmåte med `INNLOGGING` i `.env` (`passord` er standard,
`eventor` og `lokal` gir brukere). Måtene er moduler i `server/src/innloggingsmater.ts`;
hvem som spør, og nivået i arrangementet, avgjøres i `server/src/adgang.ts`,
med brukere, økter og tilganger i `server/src/brukere.ts`. Nivåene (innsyn,
felt, løypelegger, eier) og rettene de gir, står i `src/lib/tilgang.ts`, felles
for appen og serveren. Hver rute som endrer noe i et arrangement, må stå med
retten den krever i `KREVER` i `server/src/api.ts` — ellers starter ikke
serveren. Rutene selv står i `server/src/ruter/`, én fil per ansvarsområde
(`arrangement.ts`, `felt.ts`, `klokke.ts`, `klokkelop.ts`, `kartarkiv.ts` …):
`byggRuter` i `api.ts` lager konteksten (`Rutekontekst`: lagrene, `lukket`,
`krev` og hjelperne flere moduler bruker) og gir den til hver modul. En ny
rute legges i modulen for området; en hjelper flere moduler trenger, i
konteksten. Appen leser nivået med `useMinTilgang` (`src/lib/minTilgang.ts`) og
tilbyr ikke det som ville blitt avvist: uten `felt` (innsyn) får panelene
`bareLes` (`BareLes.tsx` slår av alt inni seg), og skrivefunksjonene i App
(`updateStatus`, `lagreKommentar`, `lagreOppgave` …) skriver ikke. Noe nytt som
føres i felt, skal ha begge deler. Med felles passord er alle eiere.

**Roller på tjenesten** (`ROLLER` i `src/lib/tilgang.ts`: `medlem`, `admin`,
`superadmin`) er noe annet enn nivået i et arrangement. Alle som logger inn,
kan lage egne kart og løp. Spør alltid med `erAdmin(bruker)`, aldri
`rolle === 'admin'`: en superadministrator er også administrator.
`brukere.rolle` er det kilden sier (rollen i Eventor, eller
`EVENTOR_SUPERADMIN_PERSONER` og oppstartslenka for superadministratoren) og
skrives over ved hver innlogging; det en administrator gir i appen
(`admin_gitt`, `kartarkiv`), står urørt, også for en som er lagt inn før
første innlogging (`ventPå`). `tilBruker` i `brukere.ts` slår dem sammen. En
administrator styrer brukerne i `BrukereDialog` (`ruter/brukere.ts`, for alle
innloggingsmåtene): gjør andre til administratorer og gir kartarkivet. En
superadministrator kan ikke endres eller fjernes i appen, og ingen kan gjøres
til en der; rollen fra Eventor kan heller ikke tas bort.

**Kartarkivet krever tillatelse.** En bruker ser kartene som er lagt ut
(`synlig: 'alle'`), bare når en administrator har gitt hen kartarkivet
(`Bruker.kartarkiv`, `harKartarkiv` i `api.ts`). Administratorene ser alt; med
felles passord ser alle det som er lagt ut. Kartarkivet kan gis med bare bruk
(«Kartarkiv: bruke», `Bruker.kartfiler` av): brukeren legger løyper og
skriver ut, men et kart derfra (`MapRevision.arkivkart`) er låst hos hen
(`lib/kartfilrett.ts`): ingen «Last ned» av kartfila, og fila ligger bare i
minnet og hentes fra serveren igjen (`db.getMap`). Noe nytt som gir ut eller
lagrer kartfila, skal spørre `erLåst`.

**En administrator ser ikke løypene.** Hen kan selv skulle løpe. Uten å stå i
tilgangslista kommer hen ikke inn i et arrangement, og ingen rute skal gi en
administrator innholdet (eller delingsnøkkelen) på grunn av rollen.
`ArrangementerDialog` (`GET /api/arrangementer`, `arrangementsoversikt`) viser
at arrangementene finnes og hvem som har tilgang; derfra kan hen be eierne om
tilgang (`tilgangsforesporsler`, spørsmålet eierne får er
`Tilgangsforesporsler`, montert i `main.tsx`) eller slette arrangementet.

**Sletting er papirkurven.** Et slettet arrangement får `events.slettet`
(`Store.leggIPapirkurven`) og finnes ikke for noen, men ligger urørt i 30
dager (`PAPIRKURV_DAGER`), der en administrator kan gjenopprette det nederst
i `ArrangementerDialog`; så sletter oppryddingen det for godt
(`tømPapirkurven`, `slettArrangement`). Finnerne i `store.ts`, listene i
`brukere.ts` og klokkeløpene i `klokkelop.ts` ser bort fra det som er
slettet. Eieren (retten `styre`, med brukere) legger selv arrangementet i
papirkurven med `DELETE /api/events/:kode`, fra søppelbøtta på startsida
(`SlettArrangementDialog`, «Slett også fra serveren, for alle»); med felles
passord går det ikke, siden ingen administrator da kan gjenopprette det. **En ny spørring som går rett mot `events`, eller finner et
arrangement på noe annet enn disse, må ha `slettet is null`.** Ingen rute
sletter for godt. Arrangørsystemet får pinget `arrangement-slettet` og
`arrangement-gjenopprettet` (`lagArrangementsvarsler` i `varsel.ts`,
`varsleArrangement`), og rydder bort koblingen sin.

**Superadmin-modus** er bare for en superadministrator. Hen er til vanlig
som alle andre, og ser og endrer bare det hen har tilgang til. Eier overalt er
hen bare i superadmin-modus, som ligger på økta (`okter.superadmin_til`,
`Hvem.superadmin`, `POST /api/superadmin`), gjelder nettleseren den ble slått
på i, og slår seg av selv etter åtte timer (`SUPERADMIN_LEVETID_MS`). Bryteren
står i `InnloggingDialog`, og `SuperadminVarsel` (montert i `main.tsx`,
utenfor appen) tegner en rød ramme rundt hele skjermen så lenge. Noe nytt som
skal gå på tvers av arrangementer, spør etter `hvem.superadmin`, aldri etter
rollen alene; styring av brukerne (`administrator(req)`) følger rollen.

Med brukere følger arrangementene brukeren, ikke enheten. Et nytt arrangement
lastes aldri opp uten at brukeren har sagt ja (`LagringDialog`, eller «Lagre på
serveren» i `ShareDialog`). Å lagre er ikke å dele: det opprettes med
`privat`, som setter lenkenivået til `ingen`, så nøkkelen slipper ingen inn før
eieren deler det. Så lenge ingen andre kommer inn, får eieren `MinTilgang.privat`
fra serveren, og appen sier «privat», ikke «delt». Startsida viser det brukeren har tilgang til og som ikke
ligger på enheten (`GET /api/mine-arrangementer`), merket «På serveren», i
den samme lista som det enheten har (se «Startsida» under). I
`TilgangDialog` søker eieren i medlemslista til klubben (`GET /api/medlemmer`,
`server/src/medlemmer.ts`, hentet fra Eventor med klubbens API-nøkkel og holdt
en time). Den som får tilgang, legges inn med `ventPå`, så tilgangen står klar
ved første innlogging.

**Gjestelenker** (`src/lib/gjestelenke.ts`, `server/src/gjester.ts`) gir
enkelte løyper til en løypekontrollør eller til visning, uten innlogging.
Lenka har samme form som en delingsnøkkel og står på samme sted i adressene,
men røper aldri arrangementets egen nøkkel. Serveren siler alt den sender til
en gjest — løypene i versjonene (`silArrangement`), selve .ppen-fila
(`silPpen`, uten XML-parser), status og kommentarer (bare gjestens egne) — og
slipper den bare til rutene i `GJEST` i `api.ts`; en rute som ikke står der,
er stengt for gjester. Innloggingssida sender nøkkelen fra fragmentet til
`POST /api/gjest`, som gir en kapsel som bare slipper enheten til appen.
Eieren lager lenkene i «Lenker til enkelte løyper» i Oppsett
(`GjestelenkeDialog`); appen kjenner en gjest på `MinTilgang.gjest`.

**Kartarkivet** (`src/lib/kartarkiv.ts`, `server/src/kartarkiv.ts`, filene i
`files/kartarkiv/<id>` via `skrivKartarkivfil` i `store.ts`) er bakgrunnskart
verten legger ut på tjenesten. En administrator (rollen, som brukerne) styrer
det i `KartarkivDialog`, fra «Kartarkivet …» i `InnloggingDialog` og under
kartfeltet bak «Nytt». Hvert kart har `synlig`: `admin` (standard for et nytt
kart, bare administratorene ser det) eller `alle` (de som har fått
kartarkivet av en administrator, se «Kartarkivet krever tillatelse»; ikke
gjester), eller `privat` («Bare meg»): bare for den ene administratoren i
`privatFor`, som blir den som gjør kartet privat. De andre administratorene
ser det ikke, og for dem finnes det ikke (`finnSynlig` i
`ruter/kartarkiv.ts`: 404 på endring, sletting, fila og som `utsnittAv`).
**Et kart kan gis til enkelte brukere** (`Arkivkart.deltMed`, tabellen
`kartarkivdeling`, `PUT /api/kartarkiv/:id/mottakere`, `Kartmottakere` i
dialogen), uansett `synlig` og uten at de har kartarkivet: de ser og bruker
kartet, men endrer det ikke. Hvem som kan endre, avgjør `kanStyreKart`
(`krevStyrbart` i rutene), aldri `kanSeKart`: en administrator som har fått en
annens private kart, får `bareSe`. Et kart uten omriss kan ikke gis bort.
I superadmin-modus (`Kartseer.superadmin`) ser en superadministrator dem,
merket med hvem de er for (`privatForNavn`), så hen kan rydde bort det som
er blitt liggende. Hvem som ser et kart, avgjøres ett sted: `kanSeKart` i
`lib/kartarkiv.ts` med en `Kartseer` (`kartseer` i konteksten). **Kartene skal være georeferert**: omrisset (`Arkivkart.omriss`,
`[lon, lat]`) regnes i appen av georefereringen i fila (`finnOmriss` i
`lib/kartarkivOmriss.ts`, før opplastingen og ved «Bytt fila»), og serveren
avviser et omriss der `omrissTvil` sier det ikke kan stemme (over
`MAKS_KARTSTØRRELSE_M`). Et kart uten omriss (ikke georeferert, eller lagt
inn før kravet) tas inn, men ser bare administratorene, og kan ikke settes
til `alle` (`valgfrittOmriss` i `ruter/kartarkiv.ts`). En OCAD-fil
georefereres da i arkivet («Georeferer kartet …», `lib/kartarkivGeoref.ts`):
punkter i kartfila (tegnet med `overlegg`) og et bakgrunnskart i
`GeorefDialog`, med målestokken fra fila, gir origo og grivasjon, som
`skrivGeoreferering` skriver inn i streng 1039 i en kopi, og kopien byttes
inn som ny fil. Oversiktskartet er
`KartarkivKart`, i dialogen og i velgeren på startsida. `KartarkivDialog` er
et arbeidsområde over nesten hele skjermen: oversiktskartet til venstre, og
til høyre én ting om gangen — lista (med søk, `søketekst` felles med
velgeren), kartet som er valgt, eller skjemaet for et nytt kart (med
omrisset uthevet i oversiktskartet). På smal skjerm står kartet og ruta én
om gangen over hele flaten (`flate`, «Liste» | «Kart» øverst, den andre
skjult med `visibility`, så kartet har en størrelse). Alt som skrives om et kart, står i ett
skjema (`Opplysningsskjema` i `KartarkivSkjema.tsx`), likt for et nytt og et
gammelt kart: «Må med» (navn og filnavn i arkivet, normen, karteier,
ekvidistanse og utgitt år), «Bør med» (kartnavnet, revidert og hvem som har
laget det), «Mer om kartet» og «Eierskap og merknader», med hvor mye som er
fylt inn øverst. Hva som må og bør med, står ett sted: `arkivfelt` i
`lib/kartarkiv.ts`. Et nytt kart legges ikke inn før det som må med, er
fylt inn; lista merker kart lagt inn før det med «Mangler» (`manglerMåMed`).
Endringer lagres samlet («Lagre endringene», `lagringsform`). Til vanlig står
bare klubbens egne kart framme; kart en annen klubb eier (`annenEier`, med
eller uten bruksavtale) kommer fram med
knappen «Andre klubbers kart» (`AndreKlubberBryter`,
`useAndreKlubber` i `components/AndreKlubber.tsx`, husket på enheten), i
dialogen, velgeren og bolken på startsida (som viser alle når klubben ingen
egne har). I oversiktskartet, tabellen i velgeren og på kortene på startsida står
karteieren under navnet på et slikt kart (`annenKlubb` i `lib/kartarkiv.ts`). Over
oversiktskartet bytter «Oversiktskart» | «Kartet …» (og «Forhåndsvis kartet»
ved «Bruk kartet») til kartfila selv
(`KartfilBilde`, lagt over kartet), så kolofonen kan leses av; et nytt kart
åpner der. En kartfil sluppet hvor
som helst i dialogen blir et nytt kart, og Escape går ett steg tilbake. Hvert kart
har navn, filnavn (`medEtternavn` beholder etternavnet) og `kartinfo`, som
følger med inn i løpet (`kartinfo` i `onImport`), sendt som `kartinfo` i
adressen til `POST /api/kartarkiv`. Arkivet tar aldri vare på «Trykk på
arket» (`arbeidPåArket`), som hvert løp velger selv (`utenArkvalg`); lista
over hvem som har laget kartet er `Kartarbeidsliste`, felles med
`KartinfoDialog`. `KartfilBilde` er et bilde fra utskriftsmotoren
(`overlegg`), siden kartvisningen ikke tegner tekst, med zoom og panorering.
Omrisset regnes helst av høydekurvene (`kurveomrissMm` i
`lib/kartarkivOmriss.ts`, fra `OcadMapResult.indeks`): kurvene i et
rutenett, lukket og fylt, og flaten med flest kurver blir omrisset (høyst
`MAKS_OMRISSPUNKTER` punkter), så rammer og tegnforklaring faller bort.
Kurver kortere enn `KORTESTE_KURVE_MM` (strekene i tegnforklaringen) er ikke
med, og heller ikke kurver som mest er lange rette stykker (`MAKS_RETT_ANDEL`,
`RETT_STYKKE_MM`: rammer, tittelfelt og logoer tegnet med kurvesymbolet).
Resten av innholdet nær kurvene (uten lange rette stykker) legges i det samme
rutenettet, så et parti uten kurver i kanten (en by) kommer med; kurvene
avgjør bare hvilken flate som er kartet. Har flaten ikke det meste av kurvene og resten av innholdet
(`MINSTE_KURVEANDEL`, `MINSTE_INNHOLDSANDEL`), brukes rektangelet rundt fila.
«Finn omrisset» regner det på nytt for et kart som alt ligger der.
Et kart kan være et utsnitt av et større kart i arkivet (`utsnittAv`, en egen
fil; `kanVæreUtsnittAv` stenger for seg selv og ringer, og utsnittene løses
når det store tas ut), eies av en annen klubb (`annenEier`), med eller
uten en bruksavtale som lar oss bruke det (`bruksavtale`, bare med
`annenEier`; vilkårene står i merknadene), og ha `merknader` (fritekst, satt med PUT etter
opplastingen, siden de kan være for lange til adressen). Velgeren viser dem
i tabellen, og merknadene til det merkede kartet under den. Startsida viser kartene
den innloggede ser, bak «Velg fra kartarkivet» under bakgrunnskartet
(`KartarkivVelger`): en tabell med opplysningene om hvert kart, og i «Kart og
tabell» (valget huskes på enheten, `kartarkiv.visning`) oversiktskartet ved
siden av. Et trykk på et omriss merker raden, et trykk på en rad merker
omrisset; der omriss overlapper, ligger det minste øverst, og nye trykk på
samme sted blar nedover (`nesteUnderTrykk`, `omrissAreal`); «Bruk …» (eller dobbeltklikk) henter kartet, som går gjennom
`readMapFile` som en fil fra disken. Kartarkivet står også framme på startsida for den
som ser kart i det (og for administratoren): knappen «Kartarkiv» ved «Nytt»
og «Bli med» (administratoren får `KartarkivDialog`, andre velgeren), og
bolken «Kartarkivet» med de nyeste kartene. Et kart derfra starter noe nytt
(`nyttMedArkivkart` i ImportView): kartet hentes mens modulene velges, og
står valgt i skjemaet. Fra `KartarkivDialog` gjør «Bruk kartet»
det samme (`onBruk`, `brukArkivkart` fra App). Løpet får ingen kopi av kartet på
serveren så lenge det er urørt: når kartversjonen (`MapRevision.arkivkart`,
uten `endringer`) synkes, sender appen SHA-256 av fila
(`sendRevisjonsfil` i `lib/deltarrangement.ts`, `PUT
/api/events/:kode/revisions/:id/arkivkart`), og er den lik arkivfila og
brukeren ser kartet i arkivet, viser versjonen dit (`arkivlenker`,
`lenkTilKartarkiv` i `store.ts`; `filInfo`, `harFil` og `lesFil` gir
arkivfila). Før fila i arkivet byttes eller kartet tas ut, får hver
versjon som viser dit, sin egen kopi (`løsArkivlenker`), så løpet står på
kartet det ble laget med. Enheten har alltid sin egen kopi. Karteieren fylles ut
med klubbens navn fra klubbprofilen for et nytt kart (`egetKlubbnavn`), og
avkrysningene «En annen klubb eier kartet» og «Vi har en bruksavtale» står
rett under den: den første følger karteieren som skrives (`erEgenKlubb`
holder den opp mot navnet og kortnavnet i profilen), og kan krysses om for
hånd. Et kart med bruksavtale fra før avtalen fikk sin egen avkrysning, er
en annen klubbs kart (`annen_eier` settes av `bruksavtale` ved oppstart).
Merknadene står i «Eierskap og merknader». **Grunneierne** (`lib/grunneiere.ts`,
`Arkivkart.grunneiere`, `Grunneierbolk` i `components/Grunneiere.tsx`,
bolken «Grunneiere» etter «Eierskap og merknader») er eiendommene kartet
dekker, med eier, kontakt og merknad skrevet inn for hånd. Eiendommene
hentes fra Matrikkelen hos Kartverket, åpen WFS uten nøkkel: serveren spør
om rektangelet rundt omrisset (`Eiendomshenter` i `server/src/eiendommer.ts`,
`POST /api/kartarkiv/eiendommer`, holdt et døgn), leser GML uten XML-parser
(`lesTeigerGml`) og tar teigene som går inn i omrisset (`eiendommerIKartet`).
Eierne (hjemmelshaverne) er ikke åpne data: hver eiendom lenker til «Se
eiendom» hos Kartverket (`seEiendomLenke`). En ny henting fletter inn og
beholder det som er skrevet (`flettGrunneiere`); en eiendom som ikke finnes
igjen, står bare når noe er skrevet om den. Teigene lagres ikke, bare
eiendommen; de tegnes i `KartarkivKart` (`eiendommer`) etter en henting, i
fargen `eiendomsfarge` gir. Eiertypen (`Eiertype`: privat, kommunen,
fylket, staten, annet) velges for hånd, siden den heller ikke er åpen. Med
eiendommene henter serveren to åpne kartlag (`OffentligOmråde`): de statlig
sikra friluftslivsområdene (Miljødirektoratet, ArcGIS som GeoJSON,
`lesFriluftslivGeojson`) og Forsvarets skyte- og øvingsfelt (Forsvarsbygg,
WFS, `lesSkytefeltGml`). Eiendommene i dem merkes (`merkEiendommer`,
`teigIOmråde`: det meste av teigen inni, så en nabo ikke teller), merkene
lagres på eiendommen (`Grunneier.offentlig`), og områdene tegnes stiplet.
Svarer ikke et kartlag, kommer eiendommene uten merker (`områdefeil`), de
gamle merkene står, og svaret holdes ikke. Merket er et hint, ikke hvem som
eier. Små private eiendommer (`erSmåPrivat`: under grensen i «Slå sammen
små private», `useSmåGrense`, husket på enheten; uten noe skrevet inn,
annen eiertype eller merke) står samlet nederst i lista og som én grå flate
uten kant i oversiktskartet (`FARGE_SMÅ`), så et boligfelt er ett felt. Det
gjelder bare visningen: hver eiendom lagres og står i CSV-en for seg.
Lista lagres med skjemaet og står i personvernerklæringen; alle som ser
kartet, ser den (`Grunneierliste` i `KartarkivVelger`). Hvert kart har en norm
(`Arkivkart.norm`, `ARKIVNORMER`: ISOM 2017-2, ISOM 2000, ISSprOM 2019-2,
ISSOM 2007, ISMTBOM, ISSkiOM eller `annet` med teksten i `normAnnet`) og
målestokken fra fila. `finnOmriss` gir et forslag (`normFraFil`, av
målestokken og `Kartindeks.isom2000`) når fila leses; en ny fil setter
normen bare når kartet ikke har noen (`nyFil`). Normen gir slaget
(`kartslag`: skog, sprint, annet, uten norm av målestokken), som farger
omrisset i `KartarkivKart` (over «Kartverket grå», `graatone`, så
omrissene synes) og siles med `Kartslagfilter` over
oversiktskartet, i dialogen og i velgeren. Arkivet het «kartlager» før: tabellen og
mappa på serveren får det nye navnet ved oppstart. Mens kartarkivet eller «Innlogging» er åpent, tar ikke vinduet imot
slipp (`useVinduslipp` i App), så filer går til slippfeltene i dialogen.

**Arkivkartet** (`lib/arkivkart.ts`, `useArkivkartSynk`,
`Utskriftsmotor.arkivkart`, `PUT /api/events/:kode/arkivkart`) er et
georeferert JPEG av kartet i et arrangement, uten løypetrykk, som appen
tegner og laster opp når noen som kan føre for laget har det åpent, og bare
når verten har satt `TJENESTE_NOKKEL` (`eksternTjeneste` i `/api/konfig`):
uten den kan ingen hente det. Ved
siden av tegner appen **løypebildene** (`lib/loypebilder.ts`,
`useLøypebildeSynk`, `/api/events/:kode/loypebilder`): hele arket hver
løype får i utskriften, med ramma og layouten, i 300 dpi
(`løypebildeside`), og eksportene gir dem som
`bilde` på løypa. Et
kartarkiv utenfor appen henter det med tjenestenøkkelen
(`ruter/arkivkart.ts`): klokkeløpene (`/api/klokkelop/:lopskode/eksport`) og
arrangementene en Eventor-person står i tilgangslista til
(`/api/tjeneste/eventor/:personId/arrangementer`, aldri på grunn av rollen).
En Eventor-person får de kartene hen ser i kartarkivet i appen, ut fra
rollen og retten til kartarkivet (`kartarkivFor`,
`/api/tjeneste/eventor/:personId/kartarkiv`), uten bilder. **Engangsløyper**
(`lib/engangsloype.ts`, `ruter/engangsloyper.ts`) settes i gang fra
kartarkivet utenfor, aldri fra appen: det bestiller, sender personen til
`/engangsloype/<id>`, og appen lager et arrangement på enheten
(`StoredEvent.engangsløype`, kartet låst med `MapRevision.låst`) som aldri
deles. «Send til kartarkivet» (`sendEngangsløypene`) tegner hver løype på
kartfeltet slik utskriften gjør det, uten arket rundt
(`lib/trykk/engangsbilder.ts`, meldingen `løypebilde` i
utskriftsarbeideren), laster opp bildene (tabellen `engangsbilder`) og så
løypene i WGS84 med bildets størrelse og hjørner, sletter arrangementet og
går tilbake. Uten løyper sendes hele kartet. Er kartet beskåret
(«Beskjær kartet» i linja, arbeidsområdet), er arbeidsområdet hele bildet
(`engangsområde`). Serveren tegner aldri kartet. Se «Et kartarkiv utenfor appen» i `docs/teknisk.md`. En feil
i tegningen skal aldri merkes av resten av appen. En engangsløype kan også
være på **eget kart** fra kartarkivet utenfor (`egetKart`: et kartbilde med
hjørner og målestokk, en OCAD-fil i tabellen `engangskart`, eller MapAnt rundt
sporet), med løperens spor og stemplingene: sporet står under løypa i
Løyper, farget etter farten og med minuttene (`lib/engangsspor.ts`),
stemplingene som merker der løperen var
(`lib/stemplingsmerker.ts`), og klokkeavviket (`Klokkeavvikpanel`) sendes med
løypene. Merkene viser bare hvor løperen var; appen foreslår aldri hvor
postene skal stå.

**KI-assistenter (MCP)** (`MCP=på`, `server/src/mcp/`, `src/lib/mcp.ts`):
en bruker kobler en assistent til `<SERVER_URL>/mcp` med OAuth (PKCE,
dynamisk registrering, godkjenningssida `/mcp/autoriser` med kapselen fra
appen), og velger bare lese eller også skrive. Verktøyene (`verktoy.ts`) er
kall på de samme rutene som appen, merket som brukerens
(`Adgang.somBruker`, `intern.ts`), så `lukket`, `KREVER` og nivåene avgjør
hva assistenten får — aldri superadmin-modus. Svarene skal være korte
(en oppsummering, og resten når noen ber om det), og løypene formes i
`mcp/loyper.ts`, resultatene i `mcp/resultater.ts`. Et nytt verktøy skal gå
gjennom rutene, ikke rett på lagrene. Koblingene står under «Innlogging»
(`/api/mcp/koblinger`). Se «KI-assistenter (MCP)» i `docs/teknisk.md`.

`lokal` i `INNLOGGING` gir brukere med brukernavn og passord på serveren, for
klubber uten Eventor: `server/src/lokale.ts` (passord med scrypt,
invitasjonslenker, oppstartslenka i loggen for den første administratoren, som
blir superadministrator),
sida lenka åpner i `server/src/invitasjonsside.ts`, og i appen
`BrukereDialog` (for en administrator) og passordbyttet i `InnloggingDialog`.
«Innlogging» nås fra knappen med navnet ytterst til høyre i toppbaren (på
telefon under «Mer») og fra foten av startsida. Det administratoren gjør for hele
tjenesten, står som en liste øverst der («Administrer tjenesten»); noe nytt av
det slaget blir en rad i den.

`passkey` i `INNLOGGING` (ved siden av en måte som gir brukere, og med
`SERVER_URL` satt) slår på passnøkler: `server/src/passkey.ts` med nøklene i
`passnokler` i `brukere.ts`, `src/lib/passkey.ts` i appen, knappen på
innloggingssida og i `PassordDialog`, og «Innlogging»
(`InnloggingDialog`: passnøkler og logg ut). Serverens ene pakke,
`@simplewebauthn/server`, står i `server/package.json` (det bildet installerer)
og som devDependency i rota (typesjekk og tester) — hold versjonen lik begge
steder.

## Kommandoer

| Kommando | Hva den gjør |
| --- | --- |
| `npm run dev` | Vite dev-server |
| `npm run build` | `tsc -b` + vite build |
| `npm run typecheck` | Typesjekk app, tester og server |
| `npm test` | Vitest, én kjøring |
| `npm run test:watch` | Vitest i watch-modus |
| `npm run server` | Backend (`server/src/index.ts`) |

## Retning for brukergrensesnittet

Funksjonene skal ligge etter hva brukeren holder på med, ikke etter hvilken
dialog de en gang havnet i. Appen er delt i områder:

| Område | Innhold |
| --- | --- |
| **Oppsett** | Løpet selv: navn, dato og serie, moduler, trinn og sjekklister, oppsettveiviseren, og deling og tilgang (del med klubben, tilganger, lenker til enkelte løyper, løp med klokka) |
| **Kart** | Kartredigereren, bakgrunnskart og kartversjoner, georeferering, kalibrering, justering, kartopplysninger, arbeidsområde (beskjæring) |
| **Løyper** | Løypelegging: poster, rekkefølge, strekk og terrengpåtrykk (forbudt område, drikke, grenser …), klasser og klasseplanen fra arrangørsystemet, kvalitetskontroll og løypeversjoner |
| **Utskrift** (i koden `layout`) | Alt som gjelder arket og trykking: rammer, hvite felt/nøkkelhull, logo og tekst, plassering av postbeskrivelse, kartoppsett, kartvinduer, plassering av arket over kartet, utseende og påtrykk, forhåndsvisning og PDF-utskrift, løse postbeskrivelser |
| **Poster** | Utsetting og kontroll av poster, postoversikt, oppgaver og roller, trinn og sjekklister, loggspor |
| **Spor** | Sporene etter løpet, avspillingen og løp med klokka |
| **Eksport** | Filer ut av appen som ikke er arklayout, i sidepanelet: GPX, IOF XML, CSV, postoversikt-PDF, Livelox, georefererte bilder av kartet og løypene (med høyderelieff), råfiler (.ppen/.ocd) og Garmin-klokke |

**Toppbaren har tre nivåer, fra venstre mot høyre: løpet, arbeidet, og deg.**
Det som gjelder løpet selv, ligger i **Oppsett** (`oppsettverktoy` i App), en
egen knapp ved siden av navnet på løpet (et trykk på navnet går samme sted), med
«Del» ved siden av, som viser tilstanden. Så kommer områdene, og ytterst til
høyre det som ikke har med løpet å gjøre: knappen med navnet ditt
(`personverktoy`: innloggingen, eller navnet med felles passord) og «?». Ingen
funksjoner skal gjemmes bak navnet på løpet: det var en meny før, og ingen fant
den. Oppsett står i sidepanelet med kartet framme, som Eksport, i to bolker: «Om
løpet» (hva løpet er og bruker) og «Deling og tilgang» (hvem som slipper inn, og
hvordan). Det som må deles først, står med «del først» og åpner delingen
(`delFørst`), framfor å mangle. En gjest har ikke området. Trinn og sjekklister
settes for hele laget og står derfor i Oppsett, og er lenket fra Poster.

**En liste med mer enn en håndfull rader deles i bolker** (`Verktoy.bolk`,
`iBolker` i `components/VerktoyMeny.tsx`): `Verktoyliste` og `Kortfliser` på
telefon lager overskriftene av seg selv, og radene i en bolk må stå etter
hverandre.

Appen åpner i Poster (i koden
heter området fortsatt `felt`) første gang; et arrangement som åpnes igjen fra
lista eller etter en omlasting, står der brukeren forlot det
(`lib/sistevisning.ts`: området, løypa og utsnittet, `lagreVisning` per
arrangement når man går ut til lista). En telefon åpner aldri rett i en
redigerer (`områdeVedÅpning`), og da lover heller ikke `ForlatDialog` det.

**Navnet på arrangementet** (`StoredEvent.title`, «Navn og dato») er også
tittelen i løypene: løypeleggeren legger det over tittelen fra løypefila
(`medArrangementsnavn` i `lib/loypelegging.ts`), så toppen av
postbeskrivelsen og `$(EventTitle)` følger et navnebytte. `lagVersjonAvLøyper`
skriver det i `<title>` i en .ppen, og nedlastingene som lager en ny fil, får
det med. I en OCAD-løypefil skrives det ikke, siden det er uvisst hvor OCAD
har det. `erEndret` ser bort fra tittelen, så et navnebytte alene gir
ingen ny versjon. Navnet og datoen deles med laget (`tittelUsendt`,
`datoUsendt`, `synkNavn` i `lib/deltarrangement.ts`, retten `løyper`), og
endres bare gjennom `lagreArrangement` i App, som setter merkene. Serverens
`navnEndret` skiller et nytt navn fra laget og et som ble byttet på enheten
før navnet ble synket.

**Navnet ditt** kommer fra innloggingen når serveren kjenner brukeren
(Eventor eller lokal bruker: `personFraInnlogging` i `lib/user.ts`, satt i
App når økta er hentet), og appen spør da ikke. Bare med felles passord og
for en gjest skrives det i `NameDialog` (knappen med navnet i toppbaren, og
«Navnet ditt» under «Mer» på telefon). Rollen i laget (`Person.rolle`) velges i postlista ved
«Framdrift» (`onVelgRolle` i `ControlList`), der filteret den gir, står.

**Postpanelet** (`ControlSheet.tsx`) er bygget rundt det ene man gjør førti
ganger i skogen. Øverst står koden, beskrivelsen og avstanden, så linja med
hvor langt posten er kommet (`Trinnlinje`; stigen med alle trinnene ligger bak
«Endre trinn»), sjekklista, og handlingslinja med Angre, Problem og ett trinn
fram (`.panel-handling`, som fester seg til bunnen når sjekklista er lang).
Etter et skritt fram står en kvittering med «Neste: …», den nærmeste posten
som venter på det samme (`finnNeste` i App). «Problem» spør hva som er galt
(teksten blir en kommentar på posten), og «Fjern problem» setter posten
tilbake der den sto (`ControlStatus.førProblem`, `trinnFørProblem`). Det som
hører til planleggingen — beskrivelsesrutene, «Flytt ring», ansvar og utstyr —
ligger bak «Mer om posten», åpen på bred skjerm. Noe nytt som gjøres på hver
post i skogen, skal inn over handlingslinja; resten hører til under «Mer».

**En gaflet løype vises med alle gaflingene** i Poster, Spor, Eksport og for
publikum (`gafletVisning` i `lib/gafletvisning.ts`): `Course.controlIds` er
bare den første, og den som setter ut etter den, går forbi postene i de andre
greinene. `controls`, `sequence` og `listeposter` i App er derfor bygget av
visningen, og `strekkPar` må gis kartet sammen med dem. `listeposter` har hver
post én gang, også når løypa er innom den flere ganger. Noe nytt i App som
gjelder postene i løypa, skal bruke dem, ikke `course.controlIds`.

**Sjekklister og trinnoppsett.** Sjekkpunktene (`lib/oppgaver.ts`, i koden
`Oppgave`) hører til et trinn og kan avgrenses til poster, start eller mål
(`Oppgave.gjelder`, `gjelderFor`; den som spør for en post, sender slaget med
til `forTrinn`/`gjenstår`). Ved posten står de rett over knappen, hukes ett
og ett eller med «Alt sjekket» (`medAvkryssinger`). Et sjekkpunkt kan også
gjelde bare postene med en tagg (`Oppgave.tagg`) eller én bestemt post
(`Oppgave.post`, skrevet under «Mer om posten»), så lista blir ulik fra post
til post: den som spør, sender hele posten (`postinfo`), og bare slaget (som
klokka) gir punktene for alle. **Tagger** (`lib/tagger.ts`: «Hardt
underlag», «Trenger fot», «Meldepost», «Postvakt» …) er bare navn, uten
egen liste på serveren: de ligger på statusen (`ControlStatus.tagger`,
flettet per tagg som `avkrysset`), sammenliknes uten store og små bokstaver,
og settes under «Mer om posten» eller på et utvalg i postoversikten.
Meldepost og postvakt står uthevet (`erViktigTagg`). **Noen tagger er
gjøremål**, som må være ordnet før løpet: «Trenger bukk», «Må bygges» og de
som lages med «Må ordnes før løpet» (`Taggføring.ordnes`; én post er nok til
at taggen er det på alle, `gjøremålstagger`). De merkes som ordnet per post
(`Taggføring.ordnet`, `medOrdnet`), med et trykk på taggen (`Taggmerker`), og
blir stående når det er gjort: det som er bygget, skal også rives. Hvilke trinn løpet bruker,
«må gjøres av en annen» og «krev streng modus av hele laget» er lagets
(`lib/trinnoppsett.ts`): de deles som modulene (`trinnoppsettUsendt`,
`synkTrinnoppsett`, feltet `trinnoppsett` på serveren, retten `løyper`), og
skrives bare gjennom `lagreTrinnoppsett` i App. Uten oppsett på serveren
gjelder det enheten har. `strengModus` er fortsatt enhetens eget valg; koden
kreves når den eller `strengForAlle` er på. I «Trinn og sjekklister» lenker
hvert trinn til sjekklista si (`onSjekkliste` i `StegSeksjon`).

**Postoversikten** (`PostoversiktDialog`) er arbeidsbordet på et stort løp.
Radene bygges av `lib/postoversikt.ts`, og hvilke som vises, i hvilken
rekkefølge og gruppe, av rene funksjoner i `lib/oversiktsvisning.ts`.
**Tallene øverst er filtrene**: status, taggene (gjøremålene som «4/10») og «Se
på» (`Merknad`: samme kode, gjøremål som gjenstår, glemte sjekkpunkter …), og
tallet på et valg regnes uten valget selv (`treff` med `utenom`). Noe nytt som
er verdt å si fra om, blir en `Merknad`, ikke en linje med tekst over
tabellen. Lista tar utgangspunkt i postene løypene bruker (`Bruk`). Søket
leser koder og intervaller («31-38, 45»). Filtrene huskes per arrangement så
lenge appen er åpen (`husk`), og kartutsnittet, regnearket og PDF-en har de
samme postene som lista. En post som er huket av, blir stående selv om den
ikke lenger passer med filteret. **Alt som endres på flere poster, går gjennom
`lib/masseendring.ts`** (`Masseendring`, panelet er `PostoversiktUtvalg`):
den gir bare postene som faktisk endres, så ingen får ny signatur av en
endring som ikke gjaldt dem, og `angre` tar bare tilbake det laget ikke har
endret siden. Panelet står under tabellen, så radene ikke flytter seg når den
første hukes av. En status som ville satt poster tilbake, spør først
(`kommetLenger`). Et nytt felt på statusen som settes på mange, blir et nytt
slag der, og må med i `angre`. På telefon er radene kort (bare CSS), med
nedtrekkene bak «Filter».

**Postmarkeringen** (`lib/postmarkering.ts`, `StoredEvent.postmarkering`) er
hva som står ute på postene: Emit (EKT), emiTag, merkebånd eller ingenting.
Oppsettveiviseren spør om det i steget «Poster», rett etter «Løpet», uten noe
valgt på forhånd (bortsett fra systemet i klubbens postregister). Den som åpner
et nytt løp uten veiviseren, får det samme spørsmålet i dialogen
(`spørPostmarkering` i App, før `LagringDialog`), og det endres
under «Postmarkering» i Oppsett (`PostmarkeringDialog`; valgene er
`Postmarkeringvalg` begge steder). Den deles med laget som modulene
(`postmarkeringUsendt`, `synkPostmarkering`, feltet `postmarkering`, retten
`løyper`). Uten svar er appen som før. Den styrer forslagene til sjekkpunkter
(`forslagFor`), trinnene et løp begynner med (`trinnFor`; ved et bytte følger de
bare med når ingen har valgt dem selv, `trinnVedPostmarkering`), streng modus
(av uten en kode å taste, `harKodePåPosten`), tellingen av stemplingsenheter
(`brukerEnheter`) og postregisteret (`registerFor`). Noe nytt som gjelder
enheten eller brikka, skal spørre den, ikke gå ut fra at det henger en enhet på
posten. Merkebåndet her er posten selv, ikke trinnet `merket`, som er merkinga
av postplassen før utsettingen.

**Moduler** (`lib/moduler.ts`, `StoredEvent.moduler`): et nytt løp starter
med «Hva trenger du?»: «Kartendringer», «Postutsetting og løypekontroll» og
«Løypelegging» står valgt (`STANDARDMODULER`), og brukeren tar bort det hen
ikke trenger før «Fortsett» (`Modulvalg`, på startsida første gang og bak
«Nytt» ellers). «Spesialkart» er av til man legger den til med +, der eller
senere: de fleste løp trenger den ikke. Bare de valgte står framme: uten Løypelegging ingen Løyper-fane,
uten Postutsetting ingen Poster (`områdeTillatt`), uten Kartendringer ingen
kartredigerer, sammenligning eller endringer til karttegneren (Kart viser da
bare oversikten), og uten Spesialkart ingen treningskart i Utskrift
(`skjulTreningskart`, bortsett fra det som alt er i bruk); valgt står de
framme uten bryter. Utskrift og Eksport er alltid med. Skjemaet følger
valget: bare Kartendringer (og Spesialkart) blir et kart uten løp, og uten
Løypelegging står løypefila framme. Oppsettveiviseren hopper over
kartopplysninger og løyper uten Løypelegging og slutter der modulene sier.
Kartopplysningene er heller ikke med for et bilde fra en karttjeneste
(MapAnt, OpenStreetMap, Kartverket, flyfoto: `Rasterplassering.kilde`, satt
i ImportView), men for et innskannet o-kart. Georef hoppes over når kartet
alt er georeferert, Løyper når løypefila alt har løyper, og Synk når løpet
alt er delt på serveren (lest når veiviseren åpner, så et steg ikke
forsvinner mens man står i det; avslutningen står da på det siste steget), og løypesteget har ingen ferdige maler med løyper eller
klasser: løypene skrives inn eller lages i løypeleggeren. «Løpet» er bare
med for den med retten `løyper` (se «Klubbprofilen»), og et nytt løp åpner
veiviseren der (`setVeiviser({ steg: 'lopstype' … })` i App): det avgjør
trinnene og utskriften, og skal aldri hoppes over. Det samme arrangementet
leses inn på nytt når en ny versjon tas i bruk (`openEvent`), og da står
veiviseren; den lukkes bare når et annet arrangement åpnes.
Modulene endres under «Moduler» i Oppsett (`ModulerDialog`); et
løp må ha Postutsetting eller Løypelegging, og raden er for den med retten
`løyper`. Modulene deles med laget som kartets farger (`modulerUsendt`,
`synkModuler` i `lib/deltarrangement.ts`, feltet `moduler` på serveren,
`lesModuler`), så den som blir med, får de samme; den siste som sender,
vinner. Uten feltet (gamle løp, `null` på serveren) gjelder alle. En ny
funksjon som hører til en modul, skal skjules sammen med den.

**Kart uten løp** (`StoredEvent.kartprosjekt`) er for den som bare vil rette
et kart, georeferere det eller sammenligne versjoner. Det lages ved å velge
bare «Kartendringer» på startsida (`bareKart` i ImportView: navn, ingen dato, ingen
løypefil og ingen veiviser), får en tom løypefil som alle andre, og står for
seg under «Kart uten løp». Det åpnes i Kart, og bare Kart, Utskrift og
Eksport står framme (`områdeTillatt`); oppsettveiviseren, Garmin-klokka og
«Del med klubben» er borte, siden serveren vil ha en dato. Utskriften legger
arket rundt postene eller utsnittet i fila; uten noen av delene får løypefila
hele kartet som utsnitt når den åpnes (`medKartetSomUtsnitt` i
`lib/kartprosjekt.ts`, bare i minnet), så arket står midt på kartet, og
«Alle poster» heter «Kartet» i utskriften. Filnavnene bygges uten dato
(`medDato` i `lib/revisions.ts`). Får det en dato i «Navn, eller gjør om til
løp» (`ArrangementDialog` med `kartprosjekt`), blir det et vanlig løp.

«‹» øverst til venstre gjør alltid det samme: tilbake til arrangementslista,
etter en bekreftelse (`ForlatDialog`). Nettleserens tilbake og tilbake-sveipet
på telefon viser den samme dialogen: en vakt i historikken fanger `popstate`
(`useTilbakevakt` i `lib/tilbakevakt.ts`). Ingen annen modus skal låne den plassen
eller det tegnet — det som ligger over appen (som den fullskjerms utskriften),
lukkes med et kryss til høyre. På telefon er det ingen toppbar, og veien ut er
«Bytt arrangement» under «Mer». Backspace og Delete utenfor skrivefelt når aldri
nettleseren (som ellers kan gå tilbake en side), se `erSkrivbart` i App.

Kart, Løyper, Utskrift og Poster er fire måter å arbeide i kartet på, og **fanen
er modusen**: Kart åpner kartredigereren, Løyper og Utskrift åpner hver sin modus
av den samme løypeleggeren (`modus: 'løyper' | 'layout'`), og Poster er
utsettingen. På bred skjerm står de fire som en veksler i toppbaren, med
Eksport som en egen knapp ved siden av — det er veien ut av appen, ikke en
femte kartmodus. På telefon står de som en linje nederst, se «Telefon» under.

**Fanene står stille** på bred skjerm (`.hovedbar` i styles.css): de, Eksport,
navnet ditt og «?» er festet til høyre i toppbaren, og alt som hører til et område
(løypevelgeren, klassevelgeren i Spor, sidepanelknappen), står i den venstre delen
(`midt` i `toppbar`), som brekker på to linjer før fanene flytter seg. En fane er
like bred valgt som ikke valgt (`.fanenavn`), og pila og det gule merket tar
ingen bredde. Noe nytt i toppbaren skal inn til venstre. Toppbaren står også
mens en redigerer lastes (`lasterVisning(hode)`).

Bare Kart har en meny for området, i tre bolker: «Kartet» (kartfil og
kartversjoner, kalibrering, kartopplysninger, arbeidsområde), «Endringer i
kartet» (sammenligning, overføring, og det som går til karttegneren) og «På denne
enheten» (rask karttegning). På bred skjerm
ligger den i fanen selv: den valgte fanen har en pil, og et trykk til på den lar
fanen vokse nedover til et panel i samme farge med radene (`fanemeny` og
`områdefane` i App, `.fanemeny` i styles.css). På telefon har alle områdene et slikt kort,
se «Telefon» under. Løyper og Utskrift har ingen meny: det som hører til dem, står i
redigereren — «Versjoner» (med versjonsmerket) og «Rapporter» i verktøyraden i
Løyper, «Kartpåtrykk» og en lenke til «Kartopplysninger» i sidepanelet i
Utskrift (`menyverktoy` siler dem bort). Målestokklinja nederst i kartet er sin
egen bryter: et trykk skjuler den, og et lite tegn tar den fram igjen
(`onVekslMålestokk` i MapView). En ny rad for et område legges i lista til området
(`kartverktoy`, `løypeverktoy`, `layoutverktoy`), og havner da i menyen av seg
selv. Kan redigereren ikke åpnes (bildekart, løypefil som mangler), viser
området hele lista som en oversikt i stedet (slik at utskrift og kartpåtrykk
fortsatt virker i Utskrift).

**Telefon** (under 900 px, `useBredSkjerm`; målet er en iPhone 13 mini,
375 × 812). **Kartet har hele skjermen, og det er én linje: områdene nederst.**
Det er ingen toppbar og ingen verktøyrad. Høyst fire områder står fast
(`fordelOmråder` i `lib/mobilnavigasjon.ts`), og «Mer» har resten (Spor og
Eksport), radene i Oppsett rett i kortet, og det som gjelder deg og appen
(`appverktoy`). **Fanen man står i, er også menyen**:
den har en pil, og et trykk til åpner et kort rett over den (`Områdekort` i
`components/Omradekort.tsx`), som fanemenyen på bred skjerm. Linja kan også
dras i (`Fanelinje`): fingeren glir langs den og velger fanen den slippes på,
og opp fra en fane (eller å holde på den) åpner kortet. Det er bare snarveier:
alt skal nås med trykk. Området byttes først når fingeren slippes. Et sveip fra siden brukes ikke: der ligger tilbake-sveipet og
panoreringen av kartet. Poster og «Mer» tegnes i App; Kart, Løyper og Utskrift
tegner sitt eget kort (`kort` fra App), siden de vet hva som er valgt. Hvor
noe nytt skal på telefon:

- **I kartet** står bare det man gjør igjen og igjen: høyst tre–fire knapper
  nederst til høyre (`.kart-knapper`, `Verktøyskinne`), og til venstre
  «Angre» når det er noe å angre og navnet på løypa når én vises
  (`Kartvenstre`). Alle verktøyene står med navn i `Verktøyark`, bak den siste
  knappen; et verktøy med langt navn får `kort`.
- **I kortet** står visningen (kart, liste, forhåndsvisning), løypevelgeren og
  flisene (`Kortfliser`) for resten. «Lagre» står øverst når det er noe å lagre, med
  «Forkast» ved siden av (`Kortlagring`).
  En rad i `kartverktoy`, `feltverktoy` eller `oppsettverktoy` blir en flis
  av seg selv (`somFliser`); `sjeldne` i Loypelegger likeså. To bolker med høyst
  to fliser hver står ved siden av hverandre (`.kortbolker`).
- **Paneler** (posten, det valgte objektet) er ark nederst i kartet, høyst halve
  kartflata i redigererne. Lange valg står lukket til de åpnes, som «Valg» under
  forhåndsvisningen (`panelUnder`).
- En beskjed over kartet skal være kort og kunne lukkes. Ikke nevn taster eller
  høyreklikk uten mus (`harMus` i Kartredigerer).

**Kartet går helt ut til kanten**, også bak klokka og adressefeltet
(`lib/helskjerm.ts`). `.innhold` er ruta mellom klokka og fanene, og alt i kartet
står i den; bare `.kart` strekkes ut over den (`useKartUnderLinjene` måler).
Noe som regner med størrelsen på kartet, må derfor spørre `dekketAvLinjene`
(`luftRundt` gir margene til `fitBounds`). Fra hjemskjermen gjør
`black-translucent` i index.html at appen går bak klokka, som da er hvit og får
mørk bunn av `body::before`. Det gjelder bare den som la appen på hjemskjermen
etter at det kom: iOS leser det når ikonet lages, så en eldre installasjon
begynner under klokka og blir ved med det. Høyden på `html.hjemskjerm` må passe
begge, og noe som endrer den, skal prøves med begge. I Safari tegnes bare vanlig sideinnhold bak
feltene, så `useHelskjerm` gjør siden litt høyere enn skjermen og ruller den
ned (`html.helskjerm`, samme grep som i kartarkivet). Skriftstørrelsen i felt er
16 px på telefon: med mindre zoomer Safari inn og blir stående.

**Kartet på skjermen har to tegnere** (`lib/karttegner.ts`, «Rask
karttegning» i kartmenyen, på enheten, på som standard): MapLibres egne lag av
GeoJSON, og den raske, som tegner trekanter regnet ut én gang av den samme
tegnelista som utskriften (`lib/karttrekanter.ts` i arbeideren,
`lib/karttegnelag.ts` som eget lag i MapLibre). `OcadMapResult.geometri` er
satt når den raske er i bruk, og da er `style`, `data` og `deler` tomme: kode
som viser kartet, skal gå gjennom `kartgrunnlag`/`byggKartstil` og
`kobleKartdeler`, aldri lese `mapData.style` selv. En feil i hvordan et symbol
tegnes, rettes i `ocadTegner.ts`/`omapTegner.ts`, så skjermen og arket er like.
I
kartredigereren skjules og erstattes enkeltobjekter gjennom `karttegnelaget(kart)`
(`settSkjulte`, `settUtkast`); noe nytt der må virke med begge tegnerne. Se «Kartet på skjermen» i
`docs/teknisk.md`.

**Et kart som er regnet ut, huskes på enheten** (`lib/ferdigkart.ts`): `lesKart`
henter de ferdige trekantene, og `useMørkekart` mørket bak numrene, i stedet for
å lese kartfila igjen. Det er bare en hurtigbuffer: kartfila ligger urørt i
`db.ts`, og alt annet enn visningen bruker den. Avtrykket har byggnummeret, så en
endring i tegningen trenger ikke noe eget versjonstall. **Et låst kart
(`erLåst`) skal aldri dit**, og noe nytt som lagrer noe regnet ut av kartfila,
skal spørre det samme, både før og etter lagringen. Et kart som bare åpnes én
gang (sammenligningen), leses med `lesKart(id, utsnitt, false)`.

**OCAD-løypefiler** åpnes i løypeleggeren og blir værende OCAD så lenge det
går (`lib/ocadKonvertering.ts`). Løypeskriveren (`skrivLøyperOcad` i
`lib/ocadLoypeSkriv.ts`, OCAD 9 og 12/2018) skriver poster, koder,
beskrivelser, ringklipp, løyper og rekkefølge, og løypevisningene (knekk,
klipp i strekk, flyttede nummer) inn i en kopi av fila, og leser den tilbake
før den godtas. Hva den tar, avgjør `hvorforIkkeOcad9` (`lib/ocadSkrivbar.ts`,
uten filskriveren, så appen kan spørre for hvert grep); `skrivesAvLøypeskriveren`
velger den i lagringen i App. Feltrettelser som flytter en post eller gir ny
kode, går samme vei fra `skrivOcad` i `ocadSkriv.ts`, så numrene og strekkene
følger med; ellers patches posten alene (`kanLagresIOcad`, `ocadPostendringer`).
Påtrykk, layout, merket løype og andre slag poster har appen ingen
OCAD-skriver til.

**En OCAD-fil appen har skrevet i, er ikke en ny originalfil.** Appen er ikke
OCAD, og en feil i fila synes ikke alltid med en gang; originalen holdes ren,
og endringene går til karttegneren, som legger dem inn i OCAD eller
OpenOrienteering Mapper. Det sies tydelig fra (`OriginalfilVarsel`): før
«Lag kartversjon» (`KartversjonVarselDialog`, til brukeren krysser av for
det på enheten), i lagredialogen for en OCAD-løypefil, og ved filene i Eksport
(`erOcadSkrevetAvAppen` i `lib/revisions.ts`). Noe nytt som skriver i en
OCAD-fil, skal ha den samme advarselen.

Råfilene lastes ned under appens egne navn («… bakgrunnskart v02.ocd»), og
løypefila skrives om så den peker på kartet under det navnet
(`filTilNedlasting` i App, `medKartfil` i `lib/kartreferanse.ts`: `<map>` i
.ppen, parameterstreng type 8 i en OCAD-løypefil). Da finner Purple Pen og
OCAD kartet når filene ligger i samme mappe. Purple Pen leser ikke
SVG-bilder, så en .ppen som lastes ned, får dem som PNG
(`ppenTilPurplePen` i `lib/ppenBilder.ts`); appens egen fil beholder SVG.
Måles en løype langs korteste lovlige vei, får fila den lengden i Purple Pens
eget felt (`ppenMedOppgittLengde` i `lib/ppenLengde.ts`).
Purple Pen tegner et layoutobjekt likt i alle løypene, så den samme fila får
også layouten slik appen viser den i hver løype (`ppenMedLayoutPerLøype` i
`lib/ppenLayout.ts`, i `ppenForPurplePen` i App): det som `layoutPåArket`
legger ulikt, blir ett objekt per plassering (en oppgitt skrifthøyde, som Purple
Pen regner i kartets millimeter, skaleres med målestokken arket legges ut i), løypas egen postbeskrivelse
går foran den felles, og plassholdere bare appen kjenner (`$(MapBlock)` …)
skrives ut. Eksport har «Last ned begge» og,
for en OCAD-løypefil, «Løypene som Purple Pen-fil» (`tilPurplePen`). For
andre løypefiler lager «Løypene som OCAD-løypefil» en ny fil i OCAD
2018- eller OCAD 9-format, valgt i raden (`lagOcadLøypefil` i
`lib/ocadNyLoypefil.ts`): løypeskriveren fyller en tom løypefil
(`src/assets/ocad2018-loypemal.ocd` eller `ocad9-loypemal.ocd`, unntatt fra
`*.ocd` i .gitignore; fila får malens format) med arrangementets poster og løyper, med nye id-er så
ingen tas for malens, og georefereringen (streng 1039) tas fra kartfila når
den er fra OCAD (til OCAD 9-malen bare fra et kart fra før OCAD 12). Malen er en løypefil fra OCAD 2018 tømt for objekter,
løyper, filstier og skjermtilstand, med alt indeksene ikke peker på nullet
ut, og med indeksene samlet uten hull (én tom objektblokk, strengene først i
den første blokka), slik OCAD selv skriver dem. Det fila ikke har plass til, står i merknadene.
Første grep av det slaget gir en advarsel, én gang per arrangement
(`OcadVarselDialog`, `ocadvarsel:<id>` på enheten), og når utkastet lagres,
gjøres løypene om til Purple Pen-format (`tilPurplePen`: et tomt arrangement
fra `byggUtkastPpen`, fylt med `skrivLøyperPpen`, nye id-er fra
`purplePenIder`). Brukeren kan også velge det selv: avkrysning i
lagredialogen, og «Gjør om til Purple Pen» på versjonen i bruk i Versjoner.
Feltarbeidet flyttes med `nyId` i `lagVersjonAvLøyper`.
Løypefiler fra OCAD 9 lagrer kode og beskrivelse i strenger som peker på
objektene, ikke på objektene selv (`docs/ocad9-loypefil.md`).
`medObjektstrenger` i `ocadCourse.ts` gjør dem om til OCAD 12-formen før
lesingen (pekeren fra `kobleStrengerTilObjekter` i `ocadLes.ts`), og leser
klipte ringer (`ocad9Ringklipp`), delte strekk som klipp og flyttede nummer
(`nummerplasser`). `EventData.ocadVersjon` sier at fila er fra før OCAD 12,
og da er løypeskriveren eneste vei inn i fila.

På bred skjerm står redigererne i live når man går til et annet område
(`.modus.skjult`), så angre-historikken overlever. En telefon slipper dem når man
forlater dem (men beholder løypeleggeren i live mellom Løyper og Utskrift);
utkastet er lagret for hvert grep. **Kartet selv er ett på telefon**, og flyttes
mellom Poster, Spor, Løyper og Utskrift (`DeltMapView` i
`components/DeltKart.tsx`), så et bytte ikke leser og tegner det på nytt.
Fanene må da ha den samme innlesingen (`mapData`): når løypeleggeren har lest
hele kartet, tar hovedkartet over den (`deltHele` i App). Det en fane setter
rett på MapLibre-kartet, må den rydde opp i selv, siden kartet lever videre, og
et lag bare den ene bruker, skjules med `visLag`. Kartredigereren har sitt eget
kart, og da kastes det delte (`hold`). På bred skjerm har hver sitt. Beskjæring (arbeidsområde) og kalibrering gjøres i hovedkartet, som kommer
fram over kartredigereren så lenge de varer.

Status: toppbaren, områdene og arrangementsmenyen er bygget i `src/App.tsx`
(`OMRÅDER`, `toppbar` og `arrangementsverktoy`). Versjoner og Innstillinger
åpnes med et `omfang`, så hvert område bare ser sin del.

- **Løyper og Utskrift** deler samme monterte `Loypelegger.tsx`-instans med
  `modus: 'løyper' | 'layout'`, montert under den felles toppbaren (`hode`/`fot`).
  De deler samme utkast (`Løypeutkast`), kart og angre-historikk, men har helt
  adskilte verktøypaletter, sidepaneler, hurtigtaster og kartinteraksjon. Den
  har ingen «Lukk»: man går ut ved å bytte område. «Forkast utkastet» åpner den
  på nytt fra versjonen som gjelder.
- **Løyper** handler bare om selve løypene: poster, rekkefølge, knekk/bue/merking,
  klipp i ring/strekk, **løypetype** (`lib/loypetype.ts`, «Løypetype» i
  løypeskjemaet, `Course.løypetype` og `medKartbytte`: gafling, drag, klyper,
  tsjekkisk stafett og kartbytte står bare framme i skjemaet, postpanelet og
  paletten når løypa er satt opp med det, eller alt har det (`løypevalgFor`);
  noe nytt som hører til én slags løype, skal bak det samme valget, og sjeldne
  grep på en post bak «Flere valg» i `Postpanel`; en tekst som ber brukeren
  velge en post, viser til postlista, for i kartet tar et trykk med «Sett post»
  posten med en gang til i stedet for å åpne panelet),
  flytting av postnummer (med musa dras tallet rett i
  kartet, også i Utskrift, når posten er valgt — som i Purple Pen, så et drag
  ved en post som ikke er valgt, panorerer kartet; `nummerhåndtak` i
  Loypelegger og MapView), og en valgt post dras med musa hvor som helst inne i ringen,
  med et trådkors på midten mens den dras, Shift for finjustering og Esc for
  å avbryte (`ringdrag` og `DragHandle.ringFor` i MapView; knotten under
  punktet vises bare for berøring, også i Poster; alle andre punkter som
  dras med mus — håndtakene i MapView (endene av en sperring, knekkpunkter,
  hjørner), og ankerpunktene i kartredigereren (`sikte` i MapView) — skjuler
  pekeren og viser det samme trådkorset på punktet, `sikteSvg` og
  `.kart.drar-punkt`; Esc avbryter, og håndtakene dras med musa gjennom
  `ringdrag` uten finjustering, siden Shift der er vinkellåsen; noe nytt
  som drar et punkt, skal gjøre det samme),
  terrengpåtrykk (`Kartsymbol`:
  forbudt/farlig/stengt område, grense, drikke, førstehjelp, kryssingspunkt,
  forbudt rute), linjal, klasser (`KlasserDialog`, med klasseplanen fra
  arrangørsystemet holdt opp mot løypefila via `planMotLøypene` i `lib/planavvik.ts`),
  kvalitetskontroll (`RapportDialog`) og løypeversjoner. **Sammenlign
  løypeversjoner** (`Loypesammenligning.tsx`, `lib/loypesammenligning.ts`,
  fra Versjoner: «Sammenlign løypeversjoner» og «Sammenlign i kartet» på en
  versjon, `åpneLøypesammenligning` i App) legger to versjoner, eller
  utkastet mot versjonen i bruk, i samme kart: postene kjennes igjen som i
  `diffCourses` (id, så posisjon, `kobleOm`), og med én løype valgt
  (`løypevalg`, paret som `parLøyper`) merkes strekkene like, nye eller borte,
  over alle variantene i en gaflet løype. Bakgrunnen er hele kartet som ett
  bilde fra utskriftsmotoren (`overlegg`), med løypene som SVG i kartets
  millimeter oppå. «Løypenivåer» i
  verktøyraden (`NivaguideDialog`, `lib/loypeniva.ts`) er nivåene N1–A fra
  Norges Orienteringsforbund i kortform, med egne ord og lenke til
  orientering.no; den åpner på nivået `nivåFra` leser av klasseplanen,
  løypenavnet eller klassene, og «Klasser» lenker dit. **Postlista skal stå i ro og ha plassen**
  på bred skjerm: panelet for posten (og påtrykket) står under lista i
  sidespalta, aldri over, så radene ikke flytter seg når noe velges, og lista
  ruller bare når raden eller plassen som er valgt, ikke synes (`rullTilValgt`,
  kalt ett sted i Loypelegger). Kartet står like stille: `valgtIRo` i MapView
  flytter det bare til en post utenfor kartflata eller bak panelet. Over
  postene står bare hodet (`.løypehode` i `Løypeskjema`: navn, lengde, Liste |
  IOF-ark og dragene eller kartdelene, `Delrad`), som er festet øverst. Alt
  som settes sjelden, ligger bak «Innstillinger» der, framme bare i en løype
  uten poster. Noe nytt for løypa hører til bak den knappen, ikke mellom
  hodet og lista. Merket «Neste post kommer her» er ikke høyere enn plassen
  det står på. **Gafling** (`lib/gafling.ts`:
  gafling, sommerfugl og diamant, i Purple Pens grafmodell `Course.ledd`) vises
  i postlista som et tre nedover (`Strukturliste`, `løypestruktur`): stammen er
  postene alle løper, og greinene deler seg under posten de går fra, hver i sin
  farge, til de møtes. Greinene står i spalter ved siden av hverandre, som i
  Purple Pen, når lista er bred nok (`greinoppsett` i `lib/gaflingsspalter.ts`,
  regnet av den målte bredden; en gafling inne i en grein deler spalta videre),
  ellers innrykket under hverandre. `radplass` sier hva en rad har plass til:
  noe nytt på raden må tåle `smal`, der bare nummeret og koden står. Raden har nummeret fra kartet (`nummerIListe`: «6/7»
  når variantene har ulikt). En løype der en post står flere ganger på rad med poster
  imellom (36–37–52–36–53–54–36), er en sommerfugl lagt ut som én variant:
  panelet for posten foreslår «Lag sommerfugl av sløyfene»
  (`sløyferRundtPost`, `sommerfuglAvSløyfer` i `lib/gafling.ts`). **Plassen neste post får, er ett
  `Innsettingspunkt`** — et ledd i grafen (`etter`), eller etter gaflingen
  (`etterGafling`, den nye posten blir da møteposten) — aldri et nummer i en
  variant, siden en post står flere ganger i en sommerfugl og en diamant.
  Trykket i kartet, de stiplede strekkene (`innsetting`), meldingen
  (`innsettingstekst`) og merket «Neste post kommer her» i treet leser alle
  det samme punktet (`innsettingspunkt` i Loypelegger): plassen som er pekt
  ut i treet (`utpekt`), ellers etter posten som er valgt (`punktEtterPost`),
  ellers foran målet og felles for variantene (`standardpunkt`) — aldri
  stille inn i en grein. Noe nytt som setter en post inn i en gaflet løype,
  skal gå gjennom punktet (`settInnVedInnsettingspunkt`). Start, mål og
  kartutdeling har faste plasser, felles for variantene, og settes med
  `settInnILøype`, som endrer grafen i en gaflet løype (`settInnIGraf`). **Skriv
  aldri `controlIds` alene i en gaflet løype**: den regnes av grafen, så det
  kommer ikke med i variantene eller fila, og om løypa har start og mål, sier
  `endepunkter`. En post i grein A er med i løypa også når variant B vises: spør
  `medILøypa` før noe tilbyr å ta den med, og ta den ut med `taUtAvLøypa`. En
  post dras i treet
  til en av de samme plassene (`flyttLedd`), bortsett fra den en gafling går fra. Løypa kan ha et tak
  på antall varianter (`Course.maksVarianter`, `layout-max-variations` på
  `<name>` i .ppen, «Høyst antall varianter» i løypeskjemaet):
  `alleVarianter` gir da et utvalg der greinene kommer med like ofte
  (`utvalg`), og utskriften, stafettfordelingen og eksporten bruker bare det.
  **Løperlista** (`lib/loperliste.ts`, `StoredEvent.løperlister`, per løype-id)
  sier hvem som løper hvilken gafling: navn, startnummer, lag, etappe og
  variantkoden, der det som ikke er kjent, mangler (en rad uten navn er et
  startnummer kartet alt kan trykkes til). `Løperliste` (`Loperliste.tsx`) er
  det ene skjemaet for den, i `LøperlisteDialog` («Løpere» ved siden av
  varianten i Løyper og Utskrift, øverst i gaflingsgruppa, og «Legg inn løpere
  …» der «Lag PDF til løperne» kommer) og i klokkeløpet
  (`Gaflingstildeling`). Innlimingen (`lib/loperinnliming.ts`) leser kolonnene
  av overskriften eller innholdet, og fletter på startnummer og navn
  (`flettLøpere`), så gaflingen står. `fordelPåLøperne`
  (`lib/gaflingsfordeling.ts`) gir de på samme lag ulike greiner, hver gafling
  like mange løpere, og sprer dem så mye som mulig: likheten mellom to
  gaflinger (`lib/gaflingslikhet.ts`, greinene de har felles) teller for hvert
  par, siden greiner brukt like ofte ikke hindrer at to løper nesten det samme.
  `jevntUtvalg` bruker den samme spredningen (`spredteGaflinger`). Nye løpere
  får en gafling med en gang. Lista deles med
  laget som modulene (`løperlisterUsendt`, `synkLøperlister`, retten `løyper`),
  gjester får den ikke, `/api/personvern` finner og sletter radene, og den
  følger løypa når id-ene byttes (`medNyeLøypeIder`). Den brukes av «Lag PDF
  til løperne» (`lagLøperPdf`: ett ark per rad, `Sidevalg.løper` og
  plassholderne `$(Runner)`, `$(BibNumber)`, `$(TeamName)`, `$(RelayLeg)`; i
  all annen utskrift og i forhåndsvisningen er de tomme, og kartet viser et
  navn bare med én variant valgt, `eksempelløper`, ellers plassholderen
  svakt, `tekstIKartet`), av
  et nytt klokkeløp (`tildelingAvLista`) og av IOF XML-fila i Eksport
  (`IofMeta.løperlister`); fila serveren gir ut, er uten navn. Noe nytt som
  gjelder hvem som løper hva, skal lese lista, ikke `Course.stafett`, som bare
  er Purple Pens oppsett uten navn.
  Postbeskrivelsen viser aldri variantkoden (`beskrivelsesark` bruker løypas
  eget navn); den settes på arket med `$(Variation)` i en tekst, som
  «Variantkode på arket …» i Utskrift legger ut. **Kutting** («Kutting»,
  J, under «Strekk og klipp», `lib/kutting.ts`) er en forbindelseslinje i egen
  farge (blå, `KUTTFARGE`) som hopper over poster, for en kortere klasse på
  samme kart: et påtrykk (`Kartsymbol` med `art: 'kutt'` og `farge`) i løypa
  det er tegnet i, og aldri i «Alle poster» (`visesUtenLøype`). Et trykk i en post setter punktet midt i den, og linja
  kortes inn ved ringene når den tegnes (`kuttlinje`, i `tegnLøype` og i
  MapView). Panelet viser postene det hopper over (`kuttinfo`). Kutt i
  samme farge er én kortere løype: `kuttoversikt` gir lengden per farge og
  for hver kombinasjon av farger (`null` der kutt overlapper), som panelet
  viser i en tabell (`Kuttlengder`), og `$(CutLength)` (blå),
  `$(CutLength:Grønn)` eller `$(CutLength:Blå+Rød)` skriver den på arket
  (`kuttlengdeTekst`, `MAKRO` i `lib/layoutverktoy.ts` tar valget etter
  kolon). Lengdene regnes fra `Course.lengthM`, som `$(CourseLength)`. Det trykkes som løypetrykket, ikke som layout:
  fargen ligger rett over den lilla og følger `Lilla` (under kartets streker,
  blandet eller over, og oppå hvite felt), `kuttnummer` i `tegnLøype`. I .ppen står det som en farget linje (`kind="line"` med
  `layout-cut="true"`), som Purple Pen viser likt. **Klype-O** («Klype-O», E,
  `lib/klypeo.ts`) er en ekstrapost for den som tar en klesklype på en post:
  `Course.klyper` (`Klypepost`: posten, ekstraposten, antall klyper). Det er
  ikke en gafling: ekstraposten står aldri i `controlIds`, så lengden,
  numrene, klokkeløpene og IOF XML er løypa uten klyper. Alt som skal vise
  den, går over `klypevisning` (postene, strekkene ut og videre, og
  etiketten), som gjelder strekkene som vises. Strekkene er lilla og stiplet
  kortere enn merket løype (`KLYPESTREK_MM`), og ekstraposten står uten
  nummer, som i «Klypeløp» i Aktivitetsbanken; koden står bare når løypa viser
  koder, og i Poster (`visKode`). `allePostIderILøype` har ekstrapostene med,
  og `med()` i `lib/loypelegging.ts` rydder klyper som ikke lenger henger
  sammen (`ryddKlyper`). En løype med poster som ikke er med i
  `controlIds`, må derfor spørre `allePostIderILøype`, ikke `controlIds`. I
  .ppen står de i `layout-clothespins` på `<course>`, med plassen til
  nummeret og ringklippene til ekstraposten, siden den ikke har noe ledd.
  Resultatene teller ikke klyper. **Intervalløyper** («Intervaller …» i
  løypeskjemaet, `IntervallDialog`, og «Nytt drag» i postpanelet) er én
  sammenhengende løype med flere drag på det samme kartet. En start- og
  stopp-post er et `KartbyttePåPost` med `drag`, som sier hva
  postbeskrivelsen viser under posten (`Dragrad`: raden for kartbytte, «Drag
  2 · 1,2 km» eller ingenting). Posten beholder ring og nummer, og får en
  trekant i ringen for hvert drag som begynner der (`Delvisning.dragstarter`,
  `trekantretninger`). Løypa deles **ikke** til vanlig: `løypedeler` gir
  dragene som deler med `drag: true` bare når løypa ikke har ekte kartbytter,
  og den som ikke ber om en del (`del` null), får hele løypa. Kode som går
  over delene, må derfor spørre `deler[0]?.drag` før den deler noe opp. I
  .ppen står det i `layout-interval` på `<course-control>`, uten
  `map-exchange`, så Purple Pen har én hel løype. I Utskrift velges «Alle
  dragene på ett kart», «Hvert drag for seg» eller «Dragene fordelt på sider»
  (`velgDragoppsett`). Sidene er utgaver med faste id-er (`dragsideId`,
  `medDragfordeling` i `utgaver.ts`, valgt i `Dragsider`) der `valg.del` er
  en liste av drag. `del` er derfor et `Delvalg`: ett tall eller en liste. Det
  som går over strekkene i en visning, skal bruke `parIVisningen` med
  `Delvisning.hopp`, siden drag som ikke er med, er hoppet over, og
  `delErMed` for layout og påtrykk som hører til bestemte deler.
  **En intervalløype kan også være gaflet**: dragene (og kartbyttene) står da
  på leddene i grafen (`Løypeledd.kartbytte`/`drag`), aldri bare i
  `Course.kartbytter`, som er den første varianten. De settes med
  `settByttePåLedd` og `settDragsteder` i `lib/gafling.ts`, og stedene
  (`dragsteder`) er ledd, ikke plasser. Posten en gafling går fra, har ett
  ledd per grein, og alle skal ha det samme; noe nytt som lager et slikt
  ledd, må ta det med (`byttePåLedd`). Midten i en sommerfugl gir et nytt drag
  hver gang, mens et kartbytte der skjer én gang: etter alle sløyfene, eller
  etter så mange som `Løypeledd.etterSløyfe` sier. Hvilken sløyfe det er, er
  ulikt fra variant til variant, så plassen regnes per variant (`bytteplass`),
  og panelet leser byttet av grafen. `dragoversikt` slår dragene sammen over
  variantene, og `Dragliste` viser lengden på hvert i løypeskjemaet mens løypa legges.
  **Tsjekkisk stafett** («Tsjekkisk stafett …» i
  løypeskjemaet, `TsjekkiskDialog`, `lib/tsjekkisk.ts`) lager løypene til to
  løpere av én **grunnløype** (`Course.tsjekkisk`, `TsjekkiskOppsett`) der noen
  av postene er vekslingspunkter. Løypene er vanlige løyper med flere starter
  og mål: sløyfe fra start til mål, og transporten (mål → neste start) merket
  hele veien langs stien (`langsStien` i `lib/stifolging.ts`, korteste vei i
  nettet av stier i kartindeksen; uten sti rett fram). `lagTsjekkisk` både
  lager og oppdaterer: id-ene på løypene, startene og målene står, og knekk på
  transporten med dem. Rekkefølgen er `etapper`, og `erUtdatert` sier om
  grunnløypa er endret siden. Noe nytt som endrer rekkefølgen i løypene, skal
  gjøres i grunnløypa. En start løypa går ut fra to ganger, tegnes med en
  trekant for hver vei (`starttrekanter` i `lib/loypedeler.ts`). Klokkeløp tar
  bare løyper med én start (`harFlereStarter`). I .ppen
  `layout-czech-relay` på grunnløypa. Ringklipp finnes i
  tre slag, og tegnes samlet (`ringklippSomTegnes` i `lib/ringklipp.ts`):
  for alle løyper (`Control.ringklipp`, det saksa gjør i Alle poster, eller
  med «Alle løyper» valgt), for én løype (`Course.ringklipp`, `<circle-gaps>`
  i leddet) og automatisk der to ringer går inn i hverandre. «Foreslå klipp»
  i linja til saksa (`lib/klippforslag.ts`, `foreslåRingklipp`) holder
  ringene i løypa opp mot kartindeksen (`hentNære` i `kartgjenkjenning.ts`):
  der streken går over en punktdetalj, en liten flate eller et stup, blir
  det et forslag, og over stier, bekker og gjerder bare med «Også stier og
  bekker» (`Klippvalg.linjer`: på et detaljert kart hakker de opp hver
  ring) — ikke for høydekurver
  og store flater, ikke for en linje som følger ringen
  (`LENGSTE_KLIPP_GRADER`), og høyst `MEST_KLIPT_GRADER` av en ring.
  Forslagene tegnes som røde klammer utenfor ringen (`klippforslag` i
  Loypelegger), stiplet og uvalgt:
  kartet foreslår mer enn noen vil klippe, så brukeren trykker på dem som
  skal med (`klippValgt`, klammen blir hel), og «Klipp» lagrer de valgte som
  vanlige klipp i ett grep. Inne i en løype er strekkene med
  (`foreslåStrekklipp`, langs `strekkbane` mellom ringene): punktdetaljer og
  små flater under streken, og linjer som går langs den
  (`MEST_SPRIK_GRADER`, minst `MINSTE_LANGS_MM`) — en linje som krysser,
  gir ikke forslag — høyst `MEST_KLIPT_ANDEL` av strekket, tegnet som en
  ramme rundt biten. De regnes aldri
  stille ved tegning: hva som er verdt et klipp, er skjønn. Layoutobjekter
  (`Kartobjekt`) skjules på kartet — bare den stiplede arkrammen vises som
  størrelseshjelp i valgt arkstørrelse og målestokk, uten å kunne dras.
  Løypeskjemaet lenker til Utskrift for å flytte arket.
- **Veivalg** («Veivalg» i hodet til løypa, ved siden av Liste og IOF-ark, og
  verktøyet R; `Veivalgspanel.tsx`, kroken `useVeivalgene`): veivalgene A, B,
  C … på hvert strekk, i hver sin farge, med lengde og stigning. Appen foreslår
  dem (`finnVeiforslag` i `lib/veiforslag.ts`): bare veier som er reelt ulike,
  helst rett ut fra posten, og omtrent like lange — en som er nesten lik en
  annen, eller åpenbart lengre, skal aldri foreslås — og med hardt underlag
  foran sti, gult, hvitt og grønt (`UNDERLAG` i `lib/passerbarhet.ts`). Et
  veivalg er **punktene det går innom** (`Veialternativ.via`), ikke streken, så
  det regnes om når en post flyttes, også mens den dras. Forslagene lagres ikke
  før løypeleggeren rører dem. Et som avvises (krysset), lagres for seg
  (`Veivalg.avvist`) og kommer ikke igjen. Linja over kartet har to rader med fast
  høyde, og knappene står på samme sted på alle strekkene: noe nytt der gråes ut
  når det ikke gjelder, eller står bakerst. ← og → blar mellom strekkene. Et trykk i kartet gir et nytt, og et drag i en
  vei legger den om. Lengdene som vises, er ekte meter; underlaget teller bare
  i søket, og aldri i den lovlige veien.
- **Lengde og stigning** (`lib/veivalg.ts`, `LengdeOgStigning` bak
  «Innstillinger»): stigningen regnes langs det beste veivalget på strekket, og
  strekket har en korteste lovlig vei, regnet av kartet, som lengden måles langs når
  `Course.lengdemåling` er `lovlig` (det nye løyper på et sprintkart får,
  `lengdeForNyLøype`; en løype fra før valget har ikke feltet, og måles som
  før). Begge er knekkpunkter på postparet i `EventData.veivalg` (`layout-…` på
  `<leg>` i .ppen), aldri per løype — bortsett fra når løypa har egne forbud
  (`courseId`) — og de skrives aldri på arket. Veien lengden er målt
  langs, skal alltid kunne ses: i kartet i Løyper (`useVisLovlig`) og strekk for
  strekk (`Strekklengder`, av `strekklengder`). **Alt som måler et
  strekk, skal gå gjennom `strekkmål`** (`lib/strekkmal.ts`), ikke
  `strekklengdeMm`, ellers får løypa to lengder. Buene rundt poster (`lib/bueform.ts`)
  er bare tegning og regnes aldri med i lengden (`utenBuer`). `grunnlag` sier hva en vei er
  regnet av: `useVeivalg` (`veivalgHook.ts`) regner av seg selv når en post
  eller påtrykket er endret, i steget som alt er gjort (`byttUt`), men spør når
  det er kartet som er nytt. Søket går i `veivalg.worker.ts`: `passerbarhet.ts`
  sier hva et symbol er (hinder, vei gjennom, eller ingenting),
  `hinderkart.ts` tegner det inn i ruter i fargerekkefølgen, og `rutesok.ts`
  finner veien. En undergang er en forbindelse mellom munningene, aldri et hull i
  hindrene. Et hinder skal aldri lekke; en ny regel der skal ha en test på
  det, og `REGLER` i `veivalg.ts` høynes. Stigningen (`lib/stigning.ts`) er
  Kartverkets høydemodell med 1 m terskel over hele løypa. Et tall brukeren har
  skrevet, byttes aldri uten at hen ber om det (`stigningskilde`).
- **Utskrift** samler alt som gjelder arket og utskriften: layoutverktøyene
  (`Kartobjekt`: hvitt felt/nøkkelhull, ramme, linje, ellipse, tekst, bilde/logo
  og postbeskrivelse på kartet), pluss klipp i ring/strekk og flytting av
  postnummer (uten at selve postene kan flyttes eller endres). Sidepanelet
  (`Layoutpanel`) viser løypemålestokk, «Plassering av arket» («Velg i kartet»
  og «Midt på løypa»), snarveier til arkmalene (`Kartoppsett`), `Utseende` og `Forhåndsvis
  og skriv ut`, og lista over alle layoutobjektene på arket. Den stiplede kanten
  av arket kan dras i kartet med «Velg» (`arkstrøk`, gjennom `onStrøk` i
  MapView). Med Shift eller «Velg flere» trekker et drag i kartet i stedet en
  ramme, og layout som ligger helt inni den, kommer med i flervalget
  (`layoutstrøk`, `objekterIRamme` i `lib/layoutverktoy.ts`); flere valgte
  flyttes samlet med «flytt» (`flyttObjekter`). Tekst, bilder, rammer, ellipser, hvite felt
  og postbeskrivelsen snapper når de dras: kantene og midten legges på de
  andre objektenes og arkets (`snappBoks` i `lib/layoutverktoy.ts`, seks
  skjermpiksler, `snappRef` og `snappmål` i Loypelegger), med magenta
  hjelpelinjer (`snapplinjer`); Shift og Alt slår det av. Trykket legges ut farge for farge, så
  fargen avgjør hva som ligger over hva (`tegnelag`: hvite felt, nedre og
  øvre lilla, egne farger, SVG-bilder, svart og bilder, postbeskrivelsen);
  innenfor et lag er det rekkefølgen i `event.objekter`. «Objekter på arket»
  viser dem lag for lag, det øverste først (`tegnerekkefølge`), med piler, og
  det valgte objektet har «Fram» og «Bak» (`flyttObjektILaget`). Kartet
  ordner tekst, bilder og streker likt, og .ppen-fila får rekkefølgen
  (`skrivObjekter`). Arket lagres i løypefila (`arkMedMidt`, `midtPåLøypa`,
  `flyttArket`). Kartsenteret panorerer bare kartet og løypetrykket under
  layouten: rammer, tekst, postbeskrivelse, nøkkelhull og felles hvite felt står
  fast på papiret. Hvert layoutobjekt husker midten av arket det er lagt ut på
  (`Kartobjekt.arkmidt`, `layout-sheet-center-x/-y` i .ppen), slik det husker
  målestokken og arket, og `layoutPåArket` flytter det dit arket står i hver
  løype. Et ark som flyttes, merker layout uten midte med midten den stod på;
  koordinatene endres ikke. Vanlige hvite felt som står i bestemte løyper (én
  eller flere) og ikke er bakgrunn for annen layout, dekker noe i terrenget og
  ligger på kartet (`kartfaste`); et hvitt felt i alle løyper står på arket —
  bortsett fra på et dreid kart, der felt man har tegnet selv (med
  `nordlinjer`), dreies med kartet (`kartfaste(…, { dreid })`).
  Hvite felt teller ikke når utskriften sjekker om layouten går utenfor arket.
  Et hvitt felt kan slippe nordlinjene gjennom (`Kartobjekt.nordlinjer`,
  `layout-north-lines` i .ppen). Linjene i kartfila er kuttet ved detaljer,
  så de brukes ikke: retning, avstand, fase og tykkelse leses ut av dem
  (symbol 601 eller et nordlinjenavn, eller en skravert 601-flate) som et
  rutenett (`lib/nordlinjer.ts`, `ocadNordlinjegitter`/`omapNordlinjegitter`,
  `Tegneliste.nordlinjegitter` og `OcadMapResult.nordlinjer`), og hele linjer
  klippes til feltet (`nordlinjerIFelter`). Hver linje går bare 1 tomme på
  arket videre der den forlater kartet, målt langs linja
  (`NORDLINJER_UT_MM`); kartet er det ingen hvite felt dekker og der fila
  har egne nordlinjer (`Nordlinjegitter.kartlinjer`, kutt under `KUTT_MM`
  slått sammen), så blankt papir utenfor det kartlagte ikke teller, og et
  nøkkelhull dekker alt utenom hullet (`nordlinjefelt`, `utenfor`). En
  linje som går langs kanten av et felt uten å krysse kartet, tegnes
  ikke. Et hvitt felt uten valget
  (margen og tittelfeltet i en arkmal) stopper dem, så de aldri går ut over
  ramma — på arket i `tegnLøype` og i kartet i
  laget `objekt-nordlinjer` i MapView. Felt man tegner selv, har det på;
  arkmalenes felt har det ikke.
- **Utgaver og utskriftsinnstillinger** (`lib/trykk/utgaver.ts`,
  `StoredEvent.utskriftsutgaver`) lar samme løype skrives ut
  på flere måter. De er to ting, etter hvem de hører til. En **utgave** hører
  til løypa (varianten, delen): et ark til, med egen målestokk, størrelse og
  plassering (`Utgave.valg`). Den står i løypelista under løypa, krysses av
  for seg — så 1:10 000 og 1:7 500 av samme løype kan komme i samme PDF — og
  har nøkkelen til løypa med id-en bak (`utgavenøkkel`, `delNøkkel`), så alt
  i Utskriftsmodus som går på nøkkel, virker for den. Arket i løypefila er
  hovedutgavens: en utgave har aldri `papir: 'fil'`, lagres aldri i fila og
  rører ikke det som huskes for løypa (`endreEgne` skiller dem). «Ny utgave
  av …» under lista lager den lik arket løypa har; «… av de avkryssede»
  lager én med samme id for hver løype, og «Alle «navn»» krysser dem av
  samlet. **Utskriftsinnstillinger** er trykket (lilla, strektykkelse,
  kartinnhold, maskering, dreining) og kartpåtrykket (`Profilpaatrykk`)
  under et navn, øverst under «Trykk». De lagres bare når brukeren ber om
  det («Lagre som nye …», «Oppdater»); det som endres ellers, gjelder
  utskriften, og trykket som gjelder alle løypene, huskes for seg
  (`Utskriftsutgaver.trykk`). Å velge dem i «Lagrede innstillinger» bruker
  dem for alle løypene, og skriver da kartpåtrykket på arrangementet
  (`lagrePaatrykkoppsett` i App). En utgave kan i stedet tegnes med dem
  (`Utgave.innstilling`, valget «tegnes med»): da legges trykket og
  påtrykket på bare når den tegnes (`trykkFor`, `paatrykkFor`), ingenting
  annet endres, og valgene under «Trykk» og «Treningskart» er låst
  (`bundet`). Standard utskriftsmålestokk og kartets farger er ikke med.
  Utgavene og innstillingene deles med laget som kartets farger: den siste
  som sender, vinner (`utskriftsutgaverUsendt`, `synkUtgaver` i
  `lib/deltarrangement.ts`, feltet `utskriftsutgaver` på arrangementet på
  serveren, retten `løyper`). Formatet og sjekken serveren gjør, står i
  `lib/trykk/delteUtgaver.ts`, som ikke har noe med seg fra resten av appen.
  Trykket som står nå (`trykk`), og hvilke innstillinger som sist ble brukt
  (`aktiv`), er enhetens og sendes ikke; en gjest får ingen utgaver.
  De gamle utskriftsoppsettene (`utskriftsprofiler`, der ett oppsett eide
  arkene til alle løypene) gjøres om første gang Utskrift åpnes
  (`fraProfiler`). Alt som gjelder visning og trykk, hører til i Utskrift;
  Kart er bare bakgrunnskartet og opplysningene om det. Kartpåtrykket står
  derfor som en bolk i «Trykk og symboler» i venstre rute, ved siden av
  trykket og symbolene (`Kartpaatrykkvalg`, gitt som `kartpåtrykk` fra App
  gjennom Loypelegger til `påtrykkbolk` i Utskriftsmodus); uten venstre rute
  (telefon, oversikten) åpner «Kartpåtrykk …» dialogen med de samme valgene.
  `Utskriftsoppsett` i koden er utsnittet og arket valgene gir, ikke noe
  brukeren lagrer.
- **Alle gaflingene på ett kart** (`lib/gaflingsoversikt.ts`): en gaflet
  løype har raden «… – alle gaflinger» nederst under løypa i løypelista i
  Utskrift (nøkkelen til løypa uten variant, `erOversikt` i Utskriftsmodus).
  Den er til løypeleggeren og kontrolløren, så den krysses aldri av uten at
  brukeren ber om det («Alle løyper» og startvalget tar bare variantene),
  men den vises når løypeleggeren står i «alle varianter». `tegnLøype` tegner
  den av `alleVarianterVisning`, med strekkene fra `oversiktsstrekk`: et
  strekk uten knekk som går gjennom ringen til en annen post, legges i en
  slak bue utenom (`slakBue`, høyst `STØRSTE_PIL` av lengden; bare det som
  tegnes av strekket, teller, så det kan komme inn til en post fra siden),
  ellers rett fram med en bue rundt ringen (`rundtRingene`), og et strekk som
  løpes begge veier, bues til hver sin side (`tilSiden`). Buene kuttes der
  de krysser ringene i endene (`synlig`), siden tegneren korter inn mot det
  første knekkpunktet og ellers ville tegnet inn i ringen. Buene er
  knekkpunkter som bare finnes i tegningen — aldri i løypefila — og
  krysningene kuttes av `kuttKryssinger` som ellers. Strekk løypeleggeren har
  knekt, står. Kartet i Utskrift viser de samme buene (`strekk` i
  Loypelegger); i Løyper står strekkene slik de er lagt.
  Greinene i hver gafling har hver sin farge (`GREINFARGER` og `greinfarger`
  i `lib/gafling.ts`, plassen i gaflingen, de samme som `.gaffelgrein.grein-N`
  i treet): ringene og strekkene i en grein, trykt som den lilla
  (`kuttnummer`), og det alle løper, eller som står i flere greiner, er lilla.
  Postene i en grein har ikke nummer i oversikten (`tekstFor` i `tegnLøype`,
  `greinposter` i Loypelegger for kartet i Utskrift); det alle løper, har.
  Hvert strekk har en pil (›) midt på den lengste biten som tegnes, i
  strekkets farge (`strekkpil` i `lib/gaflingsoversikt.ts`, armen
  `PILARM_ANDEL` av postringen), på arket og i kartet (der `strekkPar` er
  gitt MapView, også i Løyper).
  **Variantene velges samlet, ikke rad for rad** (`Gaflingsgruppe`,
  `lib/gaflingsvalg.ts`): en gaflet løype er én rad i løypelista, åpen når den
  vises, med alle/ingen, et jevnt utvalg (`jevntUtvalg`), greinene som kan slås
  av og på (`greinsteder`, `medGrein`; det som er på, leses av variantene som
  er valgt, og har ingen egen tilstand), og et rutenett med kodene. Det hver
  variant kan skrives ut med — delene, dragene for seg, sidene og utgavene — er
  «Kart av hver variant», felles for variantene (`grupper` i Utskriftsmodus,
  `Variantkartslag`). En variant som krysses av, får de samme kartene som de
  andre har (`settVarianter`). Et nytt kart per variant hører til der, aldri
  som en rad per variant. Hvilke som er valgt, huskes på enheten per
  arrangement (`lib/variantvalg.ts`), siden Utskrift lukkes når man går til
  Løyper; alle variantene er utgangspunktet og huskes ikke.
  **`Course.controlIds` er bare den første varianten av en gaflet løype.**
  Alt i løypeleggeren som leter etter et strekk — saksa, «Foreslå klipp»,
  knekk, bue, merking — går over `vistePar` (alle strekkene når alle
  variantene vises, ellers varianten som er valgt) og `finnStrekk`
  (`nærmesteStrekk` med `par` og `bane`), og måler langs `vistBane`, som er
  buen når oversikten har lagt strekket i en. Noe nytt som går over strekkene
  i en løype, skal bruke dem, ikke `løype.controlIds`.
  **En bue rundt en post tegnes bare der posten er på kartet**
  (`strekkPåKartet` i `lib/strekkpaakartet.ts`): buen er knekkpunkter på
  strekket, som er felles for variantene, delene og løypene, og på den andre
  siden av en kartvending har den ingenting å gå utenom. Buene kjennes igjen på
  mønsteret `bueRundtPost` legger, så knekk lagt for hånd står, og løypa røres
  ikke. Noe nytt som tegner strekk på et kart, skal bruke den, ikke
  `legOppslag`. Løyper viser alle postene, og der står buene til en del er
  valgt. Verktøyene som endrer strekket (knekk, bue, saksa …), viser det alltid
  slik det er lagret (`strekkSomPåArket`); et nytt slikt verktøy skal inn der.
  **En gaflet løype kan ha 512 varianter**, og ganget med dragene tusenvis av
  nøkler i Utskrift. Variantene huskes derfor per graf (`variantminne` i
  `lib/gafling.ts`): `alleVarianter` gir den samme lista hver gang, som
  aldri skal endres på stedet, og én variant slås opp med `finnVariant`
  eller `variantLøype`, aldri med et søk i lista. I Utskriftsmodus regnes
  valgene, arket, forslaget og navnet for en nøkkel først når noen spør
  (`valgFor`, `oppsettFor`, `navnPå`), og på nytt bare når den er endret. Noe
  nytt der skal ikke lete gjennom `basisnøkler` for hver nøkkel (bruk
  `dragPerLøype` og `basissett`), og det som gjøres per variant, skal
  gjøres én gang per strekk når det gjelder strekkene (`kandidater` i
  `lib/buerundt.ts`). Mens noe dras i kartet, står postnumrene der de sto i
  forhold til posten, og legges på nytt når det slippes (`nummerplasser` i
  Loypelegger).
  Postbeskrivelsen for en gaflet løype uten valgt variant er oversikten
  (`gaflingsoversikt` i `lib/beskrivelsesark.ts`): postene i rekkefølgen
  `løypestruktur` har dem, lagt på rekke som en vanlig løype så mål og
  merking tegnes av den samme koden, med en linje foran hver grein («Grein
  A», «Sløyfe C», i greinas farge), «Alle variantene» der de møtes, og numrene fra
  `alleVarianterVisning` i kolonne A, som ved ringene på kartet.
- **Arkmal** er navnet i grensesnittet på et ferdig oppsett av rammer, tekst,
  postbeskrivelse og kartvinduer (i koden `Kartoppsett`, `KartoppsettDialog`).
  Malene med **skråbånd** (`skråbåndmaler` i `lib/arkmalSkrabaand.ts`) har en
  topp i klubbprofilens to farger og en nordpil tegnet i dem
  (`lib/nordpil.ts`, også i logobanken). Løypenavnet står ikke der, det er
  i postbeskrivelsen; feltet til høyre har kartnavnet, året og
  målestokken, og bredden på det endres i `Toppfeltvalg` (`lib/toppfelt.ts`,
  `Kartobjekt.toppfelt`). De er bygget av fylte flater
  (`Kartobjekt.art === 'flate'`, `layout-fill` i .ppen; Purple Pen ser en
  skravert linje, `lib/fyltflate.ts`) og tekst i Noto Sans, som følger med som
  bokstavformer (`NOTO` i `lib/trykk/skrifter.ts`) og ikke trenger noen
  fontfil. Tekst legges ut ett sted, `tekstoppsett` i `lib/tekstoppsett.ts`:
  arket, kartet, forhåndsvisningen av malene og .ppen-fila bruker den, også
  for «Krymp til boksen» (`krymp`) og `juster`. Layout i egne farger og
  SVG-bilder skrives som RGB i PDF-en (`Farge.skjermfarge`), kartet og
  løypetrykket som CMYK.
- **1:1-visning** nede til venstre i både Løyper og Utskrift: kartet zoomes til
  samme størrelse som på arket, og zoomen låses. Pikselstørrelsen anslås ut
  fra kjente skjermer eller kalibreres med diagonalen eller et bankkort
  (`lib/ektestorrelse.ts`, `EkteStorrelseDialog`), lagret per skjerm.
- **Forhåndsvisning og utskrift (`Utskriftsmodus`)**: hører til Utskrift, og
  står alltid framme der — det er ingen egen knapp for å forhåndsvise eller
  skrive ut. På bred skjerm står den som en rute mellom kartet og sidespalta
  (`innebygd`, `visForhånd` i Loypelegger): tegn og juster til venstre, se
  arket slik det skrives ut i midten. Forhåndsvisningen får mest av plassen
  (`VANLIG_ANDEL`), og viser bare litt av kartet rundt arket (`SYNLIG_RUNDT`),
  men tegner mer (`OMGIVELSER`), så det er klart når kartet dras. Kartet
  zoomes til hele arket når Utskrift åpnes (`zoomTilArket`, også C uten noe
  valgt), og Løyper og Utskrift husker hvert sitt utsnitt på bred skjerm
  (`utsnittIModus` i Loypelegger). Linja mellom dem kan dras (`kartandel`,
  huskes på enheten), og en pil legger ruta sammen til en smal stripe
  (`sammen`), og da tegnes den ikke. Sidespalta viser utskriftsvalgene og
  layoutvalgene under hverandre, uten faner, og ruller samlet. Rekkefølgen
  følger arbeidet, fra det som bestemmer mest til det som bestemmer minst:
  «Løyper» (med utgavene), «Løyper per ark», «Ark og
  målestokk» (arket før målestokken) og «Plassering» (`panelTopp`, tegnet i
  `toppMål`), så «Innhold på arket» (`Layoutpanel` med `medUtskrift`: arkmal,
  utseende og objektene), og til slutt «Trykk og kartinnhold» og «PDF»
  (`panelBunn`, i `panelMål`). En ny bolk skal inn der den hører hjemme i den
  rekka, ikke nederst. Det som bare gjelder trykket — «Trykk» med «Symboler»,
  «Treningskart» og «Kartets farger» — har hjemmet sitt i venstre rute: en
  knapperad ytterst i verktøyraden (`arbeidslinjeMål`, `Arbeidsvisning` i Utskriftsmodus,
  `arbeidsvisning` i Loypelegger) bytter mellom «Layout» (kartet) og dem, og
  da legges valgene over kartet med god plass (`arbeidsMål`), mens kartet
  står i live under. I spalta står bare hva de er satt til, som rader som
  åpner dem der (`arbeidsvalg`). Et verktøy eller et objekt som velges, gir
  layouten tilbake. Uten linja (telefon, eller forhåndsvisningen lagt
  sammen) står bolkene i panelet som før. Noe nytt som bare endrer trykket,
  hører hjemme der. Knappene «Velg i kartet» og «Midt på løypa» kommer fra
  løypeleggeren (`plassering`). Målestokken settes ett sted i spalta: står
  arket i løypefila, skrives den dit også (`endreMålestokk`).
  De lange listene — «Objekter på arket» og «Kartets farger» — er sammenlagt
  til de åpnes, med antallet i overskriften (`Foldbolk`, åpen eller ikke
  huskes på enheten). «Lag PDF» står i en linje fast nederst i spalta
  (`knappMål`, `sidespalte-pdf`; uten den nederst i panelet,
  `utskrift-pdflinje`), så den nås uansett hvor langt valgene går. «Fil»
  i panelet velger PDF, PNG eller JPEG (`Filformat`, huskes på enheten):
  et bilde per ark, tegnet av de samme arkene som PDF-en (`utskriftsark`,
  `arkbilder` i arbeideren), og et ark med én løype får world-fil (.pgw/.jgw)
  og .prj (`lib/worldfil.ts`, `arketIKartet`). Eksport har det samme for
  hele kartet uten løyper («Kartet som georeferert bilde»). «Til Livelox» i
  Eksport (`liveloxFiler` i `lib/trykk/livelox.ts`) gir en ZIP med mappene
  `Kart/` og `Løyper/`, etter de to sidene i Livelox: kartet uten løyper,
  løypetrykket uten kart per løype (SVG, PDF eller ingen) og løypene (IOF XML,
  .ppen eller ingen). Kartet er arket til «Alle poster» som PNG i 300 dpi,
  eller i oppløsningen Livelox anbefaler (`anbefaltDpi`), med world-fil
  (`liveloxKartside`, `Sidevalg.utenLøype`: kartet og
  layouten som står i alle løypene, uten poster, strekk, påtrykk og
  postbeskrivelse, og med `$(CourseName)` tomt). Kartet kan i stedet følge
  arket til en løype eller en utgave, eller et eget utsnitt dratt ut i kartet
  i Eksport (`lib/trykk/eksportutsnitt.ts`, husket på enheten per
  arrangement; bare kartet, uten layouten på arket), og er uten nordlinjer
  til «Nordlinjer» krysses av (`utenNordlinjer`). Løypetrykket er etter
  veiledningen til Livelox i målestokken til kartet (`feltmålestokk`),
  beskåret til løypa og uten postbeskrivelse, ramme og tekst; SVG-en skrives
  av `lib/trykk/svgSkriver.ts` (`lagSvg` i motoren), med banene skrevet som
  OCAD gjør det, siden Livelox ellers ikke kan lese dem, og starttrekanten som
  bare de tre hjørnene: Livelox legger trykket på plass etter den og
  `MapPosition` i IOF XML-fila, som derfor har y oppover. Ringene og strekene
  blandes med kartet det legges oppå (multiply), og numrene er heldekkende med
  hvit kant; hver del kan i stedet blandes, dekke helt eller være gjennomsiktig
  (`Trykkdekning`, `Liveloxvalg.dekning`, `nummerkant`). Standarden står både i
  `liveloxSider` og i `Liveloxside` (det første i `STREKMÅTER` og `NUMMERMÅTER`).
  **Bare utsnittet og høyderelieffet står framme på siden**; alt annet ligger i
  «Avanserte innstillinger» (`Foldbolk`) med en forklaring til hvert valg
  (`Forklart`), og et nytt valg skal dit, med i `endret` og `tilStandard`.
  Numrene står i sitt eget lag (`FARGE_NUMMER`) med kanten mellom
  dem og strekene, og synes kartet gjennom dem, klippes kanten til utsiden av
  sifrene (`medOmrissUtenforTallene` i `lib/trykk/nimbus.ts`). En PDF uten kart
  skal ikke ha noen gruppe på sida (`Sideoppsett.overlegg`): Quartz blander da
  ikke med kartet under.
  «Løypene som
  bilder» (`løypebildeFiler` i `lib/trykk/loypebildeEksport.ts`) gir
  de samme sidene med kartet under (`Liveloxvalg.medKart`): ett
  georeferert bilde per løype med trykket fra Utskrift (`trykketIBildet`),
  PNG eller JPEG, i en ZIP. Nordlinjene og postbeskrivelsen er av til de
  krysses av (`utenPostbeskrivelse` tar også det hvite feltet bak den), og
  kartet uten løype («… .blank») kan følge med. Bildene av en gaflet løype
  (`Gaflingsbilder`) har samme ark alle sammen: ett per variant, med postene
  i de andre greinene tonet ned i greinas farge (`Løypevalg.andreGreiner`,
  `Farge.dekning`) eller uten dem, og ett felles med alle greinene (på som
  standard, `medSamlet`, det samme som «alle gaflinger» i Utskrift); variantene
  er de som er valgt i Utskrift. Alle georefererte bilder får også hjørnene
  inne i fila (`lib/innebygdGeoref.ts`: som Livelox i PNG, som QuickRoute i
  JPEG), gjennom `georeferertBilde`. Bildene av kartet
  — Livelox-kartet, hele kartet og løypebildene — kan få høyderelieff under
  seg (en velger ved hver, huskes på enheten for hver for seg,
  `useRelieffvalg` i `Eksportpanel`):
  `lib/trykk/relieff.ts` henter Kartverkets DTM (1 m, åpen WCS på
  geonorge.no, UTM 32/33/35) i nettleseren (`hentRelieff`; for løypebildene
  én gang for rektangelet rundt alle arkene, for hele kartet i arbeideren,
  som først da vet hvor stort kartet er, `Kartbilderelieff`), og arbeideren
  skyggelegger det i «alpenglow» (lav sol fra nordvest, varmt lys og blå
  skygge, flatt terreng hvitt) og legger det som et JPEG i en farge som
  blandes, over kartets farger og under påtrykket (`Sidevalg.relieff`,
  `leggTilRelieff` i `loypePdf.ts`). En feil gir en advarsel, og kartet
  kommer uten.
  **Eksport er rader som i Oppsett**, rett i sidepanelet (`Eksportpanel`,
  montert i `områdepanel` i App, tegnet av `Verktoyliste`), med kartet framme,
  i bolkene «Postene», «Løypene», «Kartet» (med Garmin-klokka) og «Filene»,
  aldri lagt sammen. En rad gjør én av to ting, og tegnet ytterst sier hvilken
  (`Verktoy.ende`): `last-ned` gir fila med ett trykk, `videre` åpner eksporten
  på sin egen side i panelet (`Eksportside`, holdt i App siden panelet er borte
  på telefon mens utsnittet dras), med valgene, knappen fast nederst og «Alle
  eksportene» tilbake. Raden har én linje om hva fila er til; valg og
  forklaringer hører til på siden, aldri i lista. Det som må ses ved raden (et
  varsel, svaret fra nedlastingen), står i `Verktoy.under`. En ny eksport
  legges i bolken den hører til.
  Alle filer ut av appen går gjennom `lastNedFil` i `lib/eksport.ts`. På
  iPhone og iPad gir den fila til delingsarket (`navigator.share`), siden en
  lenke til en blob der åpnes i en visning og gir «WebKitBlobResource»-feil;
  har trykket gått ut mens fila ble laget, spør «Lagre fila» nederst
  (`visLagrelinje`) om et nytt.
  Andre veien plasseres et kartbilde som velges eller slippes på startsida
  sammen med world-fila (og .prj) med samme navn, av dem, uten at noe pekes
  ut i flyfoto (`plasserMedWorldfil` i `lib/rasterkart.ts`, `lesWorldfil` og
  `epsgFraPrj` i `lib/worldfil.ts`); uten .prj velges UTM-sonen i ImportView. På telefon er forhåndsvisningen en egen visning,
  valgt i kortet over fanen eller med øyet i kartet, med valgene bak «Valg» (`panelUnder`). Løypa følger hverandre begge veier
  (`onVelgLøype`), og et ark som dras i forhåndsvisningen, lagres rett i
  løypefila (kan angres), så den stiplede rammen og forhåndsvisningen står
  likt. Linja over forhåndsvisningen har tre verktøy: «Panorer» (hånda
  flytter visningen, og er valgt når Utskrift åpnes; mellomrom holdt inne med
  pekeren over forhåndsvisningen og midtknappen gir den også), «Flytt kartet» og «Flytt
  alt» (det samme som «Flytt» i panelet). Hjulet (og knip) zoomer hele arket
  rundt musa, som i kartet; man kommer rundt med hånda. Mellomrom holdt inne panorerer også
  i kartet i Løyper og Utskrift, med hvilket verktøy som helst (`panorerMedMellomrom` i
  MapView, `useMellomrom` i `lib/skjerm.ts`): et lag over kartet tar draget,
  så verktøyet under ikke får trykket. Arket
  står fast på skjermen, og det som dras (eller flyttes med pilene), glir under
  det. «Flytt» velger hva: «Bare kartet» flytter kartet og løypa under
  layouten, som følger arket (`Utskriftsvalg.lagtVed`, `Arkplass.lagtVed`);
  «Alt» flytter kartet, løypa og layouten sammen på papiret (`layoutFlytt`,
  millimeter på arket, lagret som `layout-offset-x/-y` på `<print-area>` og
  lagt på som et forskjøvet ark i `medLayoutFlytt`). Mens kartet dras under
  layouten, tegnes forhåndsvisningen i to lag (`Forhåndsvisning.lag`), så
  layouten står i ro, og slik står de til den nye er tegnet (`forskjøvet`:
  det gamle bildet er plassert etter kartet). Det huskes i nettleseren; «Lagre arket i løypefila»
  lagrer det som i Utskrift. Forhåndsvisningen kutter hvite felt utenfor ramma
  ved papirkanten, så kartet rundt synes (`hvittBarePåArket`). Et ark som er
  flyttet i utskriften, tas inn i utkastet når løypa åpnes i Løyper/Utskrift
  (flyttingen kan angres), så ramma står på det stiplede arket; den huskede
  flyttingen slippes da.
- **Arbeidsområde (beskjæring, `StoredEvent.kartkropp`)** settes i Kart.
  Utsnittet synkes som metadata med laget (`lib/kartkropp.ts`, `kartkroppUsendt`,
  samme mønster som `kartinfo`), mens OCAD-fila alltid lagres og synkes helt
  urørt. Når `kartkropp` er satt, klippes OCAD-innlastingen og tegningen til
  utsnittet overalt — i Poster, Løyper, Utskrift og Kartredigereren (som patcher
  originalfila uten å røre objekter utenfor) — og bakgrunnsflisene i
  `components/bakgrunnslag.ts` henter bare fliser innenfor arbeidsområdet.
  Utskriftsarbeideren får det med kartet (`workerMotor(…, kropp)`,
  `Kartkilde.kropp`): forhåndsvisningen, PDF-en, arkbildene og «Kartet som
  georeferert bilde» tegner bare kartet innenfor, klippet langs kanten
  (`tegnOcad` med `kropp`, `klippTil` i `tegneliste.ts`).
  Under selve beskjæringen og kalibreringen lastes hele kartet midlertidig.
- **Kart** er kartredigereren (`Kartredigerer.tsx`), montert under den felles
  toppbaren slik løypeleggeren er.
  Redigeringen er et utkast (`Kartutkast` i `lib/kartobjekt.ts`): nye, endrede
  og slettede objekter i forhold til kartfila, lagret for hvert grep. «Lag
  kartversjon» patcher dem inn i en kopi av OCAD-fila
  (`lib/ocadKartSkriv.ts`, OCAD 9–12 og 2018) — fila bygges aldri på nytt.
  Kartversjonen får med seg `endringer` (før og etter for hvert objekt).
  **Utkastene ligger per versjon** (`lesUtkast`/`skrivUtkast` i `lib/db.ts`,
  aldri `setMeta` rett): kommer det en ny kartversjon, flyttes kartutkastet over
  på den i `openEvent` (`lib/kartutkastlager.ts`, `lib/utkastflytting.ts`), og det
  begge har endret, blir `Kartutkast.konflikter`, som avgjøres i sidepanelet før
  «Lag kartversjon». Kode som spør om utkastet har noe i seg, bruker `harInnhold`,
  ikke `erTomt`. **I et delt arrangement er kartutkastet felles**
  (`Kartutkastkobling` i `lib/kartutkastkobling.ts`, `kartkobling` i App,
  `server/src/kartutkast.ts`): hvert grep går gjennom `kobling.gjør`, som finner
  postene det endret og sender dem, og angringen gjelder bare brukerens egne grep.
  Kartredigereren leser `bilde` og har ingen egen utgave av utkastet. Et nytt felt på
  `Kartutkast` må bli en post i `poster`, `verdiI` og `medVerdier`
  (`lib/kartutkastsynk.ts`) og få en form i `kartutkastdeling.ts`, ellers når det
  aldri de andre. Det som bare gjelder brukerens eget (kartrettingen som skrives,
  «Forkast»), spør `kobling.erMitt`. **Hvem som holder på hvor** vises med en hånd
  med navnet på og et omriss i den samme fargen (`visHender` i
  `components/kartlagHender.ts`, `tegnerfarge` i `lib/tegnerfarger.ts`): objektene i
  Kart sendes med utkastet (`kobling.settHer`), og postene i Løyper og Poster med
  livstegnet (`andresPoster` i App og MapView). Hånda følger det som er valgt, aldri
  musa, og fargene er uten lilla, som er løypene. Se «Felles kartutkast» i
  `docs/teknisk.md`. Et løypeutkast er hele løypefila, og flyttes ikke: det blir på
  versjonen sin (`andreLøypeutkast` i App), med en linje som sier fra. Se
  «Ulagrede utkast når versjonen byttes» i `docs/teknisk.md`.
  Synken bytter versjon når lagets pek er flyttet siden sist (`Lagetspek`,
  `taIBruk` i `lib/deltarrangement.ts`), aldri fordi en versjon nettopp kom inn:
  opplysningene om den kommer før fila og peket.
  Raden «Endringer til karttegneren» (`KartendringerDialog`) lager av dem en
  PDF med kartet før og etter for hver endring (`lib/trykk/kartendringsPdf.ts`)
  og GPX/GeoJSON (`lib/kartendringsrapport.ts`), med samme nummer i alle
  filene. **Kartretting** («Kartretting», C, i verktøyraden, `lib/kartretting.ts`)
  samler det som er endret siden forrige retting under én kommentar
  (`Kartutkast.rettinger`, fulgt med til `Kartendringer.rettinger`): i
  rapporten blir det én post (`slag: 'retting'`, `Endringspost.deler`) med
  kartet før og etter rundt alle objektene, først i versjonen, og delene står
  ikke for seg i tillegg. En kommentar som er skrevet, men ikke lagret, følger
  med når kartversjonen lages. Kommentarer og notater i kartet kan krysses av med «Gjelder kartet»
  (`Annotation.kategori === 'kart'`), og følger da med i de samme filene,
  nummerert etter endringene. I PDF-en tegnes de på kartversjonen som var i
  bruk da de ble skrevet (`Annotation.kartRevisionId`, ellers anslått ut fra
  tiden, `kartversjonFor`). En løst kommentar får også kartet slik det er nå
  ved siden av, og en pil tegnes som en tynn pil med spiss, ikke som et
  merket objekt (`markering`). Raden vises når en kartversjon har endringer
  eller en lapp er merket slik.
  Endringene kan også flettes inn på en annen kartversjon, typisk et nytt kart
  fra karttegneren (`lib/kartfletting.ts`, `KartflettingDialog`). Objektene
  finnes igjen på innholdet (symbol, type, dreining, punkter), ikke nøkkelen,
  og hver endring er «kan legges inn», «finnes alt» eller «konflikt». De
  valgte blir et utkast i kartredigereren. Raden «Overfør endringer» vises når
  en redigert kartversjon ikke er med i den som gjelder (`basis` og
  `overførtFra` i `Kartendringer`), og dialogen åpnes av seg selv etter
  opplasting av et nytt kart.
  **Sammenlign kart** (`Kartsammenligning.tsx`, `lib/kartsammenligning.ts`)
  viser to kart som følger hverandre, som i Lightroom: «Side ved side» (med
  et merke i den andre ruta der musa står) eller «Glidebryter» (oppå
  hverandre, en strek som dras). Det åpnes fra raden «Sammenlign kart» i
  kartmenyen, «Sammenlign» på en versjon i Kartfil og kartversjoner, og
  «Sammenlign med kartet i bruk» på en ny kartfil før den tas i bruk
  (`onSammenlignNy`, kilden `ny`); mappeknappen åpner en fil fra disken uten
  å laste den opp (`lesKartfil` i App). Utsnittet regnes om gjennom
  projeksjonen når begge filene har samme EPSG (`terreng`), ellers gjennom
  kartmillimeterne (`ark`). Lenkeknappen løsner kartene; låses de igjen,
  huskes forskyvningen (`forskyvningMellom`, og et zoomskift). Ligger over
  appen og lukkes med krysset til høyre.
  «Forskjeller» markerer objektene som er nye (grønt), borte (rødt) eller
  endret (oransje) fra venstre til høyre, og det som står i det andre kartet,
  stiplet (`lib/kartforskjell.ts`, i en arbeider: `kartforskjell.worker.ts`,
  `nyForskjellsarbeider`). Objektene finnes igjen på innholdet i fire runder:
  likt, samme form med nytt symbol, samme symbol i nærheten (flyttet, ny
  form), og samme symbol der omrissene mest overlapper. En flate er lik
  med eller uten et sluttpunkt som gjentar starten av ringen
  (`utenLukkepunkt`): noen OCAD-filer lukker ringene, andre ikke. Vinkelen
  på et punktsymbol som ikke kan dreies (uten «Rotatable», `faste` fra
  `lesKartobjekter`), teller ikke. Høyre fil regnes over
  i venstres millimeter med en affin avbildning (`affinHøyreTilVenstre`), så
  nytt origo, ny grivasjon og forskyvningen er med. Pilene nederst og ← →
  blar og zoomer begge kartene til forskjellen (`gåTil`). Bare OCAD; kildene
  gir fila med `Sammenligningskilde.fil`.
  «Rapport» lager rapporten til karttegneren av forskjellene som er krysset
  av («Med i rapporten») eller har fått en kommentar nederst
  (`Forskjellsrapport.tsx`): de blir `Endringspost`er (`endringsposterFra`,
  med `kommentar`, uten `versjon`) i den samme PDF-en, GPX-en og GeoJSON-en
  som «Endringer til karttegneren». Har høyre kart et annet papir, tegnes
  etter-ruta rundt det samme stedet i det (`etterRom`, `etterIEgetKart`).
  Utvalget huskes på enheten for paret (`kartrapport:<venstre>|<høyre>`).
  **Rapportene kan lagres på serveren** (`lib/kartrapport.ts`,
  `server/src/kartrapporter.ts`, `/api/events/:kode/kartrapporter`, retten
  `kart`), når løpet er delt: «Lagre i rapporten» i `Forskjellsrapport`
  legger de valgte inn i en ny eller en lagret rapport og tømmer utvalget på
  enheten. En lagret rapport har selve postene (objektene før og etter,
  kommentaren) og kartene hver kom fra (`Rapportkart`: en kartversjon, et kart
  i kartarkivet eller en fil fra disken, kjent på navnet og størrelsen), så
  «Rapporter til karttegneren» i kartmenyen (`KartrapportDialog`) kan rette
  kommentarene, flytte og ta ut poster, legge til endringene fra
  kartredigereren, og lage filene på nytt (`etterRom` og `rutenavn` per post i
  `kartendringsPdf`). Den lagres av seg selv; serveren avviser en lagring
  som bygger på en eldre utgave (`forrige`, 409 `endret-av-andre`). Det
  vanlige er å holde kartet i arrangementet opp mot originalen fra OCAD, som
  ikke lastes opp: filene fra disken huskes i minnet så lenge appen er åpen
  (`lib/originalfiler.ts`), står i lista i sammenligningen, og rapporten ber
  om fila igjen når den ikke er der. Kartene i kartarkivet står også i lista
  (de arrangementet bygger på, `MapRevision.arkivkart`, først).
  M tar forskjellen med, K går til kommentaren, og «?» viser tastene
  (`HURTIGTASTER` i `Kartsammenligning.tsx`, i den felles `Hurtigtaster`).
  Under det som tegnes kan det ligge et bakgrunnskart (Kartverket, Kartverket
  grå, OpenStreetMap, flyfoto eller MapAnt), valgt i verktøyraden. Flisene legges ut én
  og én gjennom georefereringen (`components/bakgrunnslag.ts`), siden
  redigereren tegner i det syntetiske rommet; kartet tones ned med en glider.
  MapAnt har fliser i UTM 33, ikke web-mercator, så underlagene har hvert sitt
  `Flisnett` (`UNDERLAG`, `MAPANT` i `lib/bakgrunnskart.ts`). Dialogene som
  bruker `byggStil` (MapLibre i web-mercator), har bare `BAKGRUNNSKART`,
  bortsett fra «Bruk MapAnt, Kartverket, flyfoto eller OpenStreetMap» på
  startsida (`BakgrunnsutsnittDialog`), der MapAnt-flisene legges oppå som
  bilder (`kobleFlisbilder`) og kartbildet lages i UTM 33 med flisene lagt
  rett inn (`Flisnett.utm`, `Bildeplan.rett` i `lib/bakgrunnsbilde.ts`), så
  løypene kan legges og skrives ut på MapAnt.
  Knappen «Spor» viser lagets loggspor fra utsettingen og kontrollen, med
  det samme valget som i Poster (`SporDialog`, `sporIKartet` i App); spor fra
  klokkeløp og GPX/FIT står i Spor (`bareLagetsSpor`). Løyper har også «Spor»
  i verktøyraden (`spor`, `onVelgSpor` i Loypelegger), med alle sporene,
  under løypa; Utskrift viser dem ikke.
  Knappen «Kartkommentarer» viser lappene merket «Gjelder kartet» over
  tegningen, med en liste i sidepanelet som zoomer til den man trykker på.
  De er av til de slås på (huskes på enheten), og de løste står bare framme
  bak «Vis løste» i lista; tallet på knappen er de uløste. En kommentar kan
  løses eller åpnes igjen fra lista (`medByttetStatus`, som i
  kommentarpanelet).
  Med «Velg» kan kommentaren trykkes på i kartet (`kommentarerTrykkbare` i
  MapView): den åpnes i et kort nederst i kartet med teksten, svarene og «Løs».
  Markeringer fra klokka av typen sti, vegetasjon og kartfeil får selv
  `kategori: 'kart'` (`erKartfeil` i `lib/klokkemerke.ts`).
  Verktøyene er ikoner: på bred skjerm i en palett langs venstre kant av
  kartet (som i løypeleggeren), på telefon i `Verktøyark`. Hvert verktøy står
  i `VERKTØY` med navn, hurtigtast og en setning, som vises i verktøytipset
  (`Tips`) og i meldingen i kartet. Et nytt verktøy skal inn der og i
  `HURTIGTASTER`, som «?» viser (`Hurtigtaster.tsx`, felles med
  løypeleggeren). Et valgt objekt som er under minstemålet i ISOM 2017-2
  eller ISSprOM 2019-2, får en advarsel i panelet (`lib/minstemal.ts`):
  stiplede linjer skal ha to streker (regnet av symbolets egne streker),
  andre symboler kjennes igjen på navnet, siden norske kart nummererer ulikt,
  og målene forstørres som høydekurven (0,14 mm i ISOM, 0,21 i ISSprOM).
  Bare det som avslutter arbeidet («Lag kartversjon»,
  «Forkast», «Lukk»), har ord på knappen. For nye brukere står «Slik retter
  du kartet» i sidepanelet til den skjules (`kartredigerer.hjelp`).
- **Garmin-klokka** (kobling og kart til klokka) har hjemmet sitt i raden
  «Garmin-klokke» under Eksport (`KlokkeDialog`). Poster har en rad som åpner
  samme dialog. Delingen er en forutsetning for koblingen, og dialogen lenker
  til «Del med klubben» når den mangler. Klokkene som kan dreie et bilde
  (`kanDreieKart`) viser hele o-kartet der du er (`klokke/source/Fliskart.mc`):
  telefonen tegner kartet rundt postene i fliser (`FLIS_PIKSLER` i
  `lib/klokkekart.ts`, `tegnKlokkefliser` i arbeideren) under et eget merke
  (`Klokkekart.fv`), serveren tar dem imot i porsjoner og tar dem bare i bruk
  når settet er helt (`klokkeflissett`), og klokka henter dem der du er, også
  med løpsnøkkelen i et klokkeløp (`/api/klokke/lop/flis/…`, `k` i
  løpsoversikten). I et klokkeløp lagrer klokka flisene langs løypa før start
  (`klokke/source/Kartlager.mc`), så kartet virker uten telefon, og der har også
  klokkene som ikke kan dreie et bilde, det. Flisene tegnes av enheten som har
  koblet en klokke eller åpnet «Løp med klokka» med et løp der hjelp er på
  (`StoredEvent.klokke` og `klokkeløpskart`). **Klokkene med 128 kB til en app** (fēnix 5 og 6 uten
  Pro, Forerunner 55, 245, 645 og 935 …) har ikke
  plass til hele appen, og får to små i stedet, lagt over med kabel og ikke
  med i butikkpakka: «O-løyper arrangør» (`klokke/arrangor.jungle`, uten alt
  merket `(:loper)`) og «O-løyper løper» (`klokke/loper.jungle`, uten alt
  merket `(:arrangor)`). Erstatningene for det som mangler, er merket
  `(:ikkeLoper)` og `(:ikkeArrangor)` (`Smaa.mc`, og nederst i `Modell.mc`).
  Noe nytt på klokka som bare gjelder klokkeløp eller bare postutsetting,
  skal merkes, og `./bygg.sh arrangor` og `./bygg.sh loper` skal bygge. De stopper
  når appen er blitt for stor: minnet er fullt der, og hver kB kode er fire–fem
  poster færre på klokka. Legg det nye utenfor de små (`(:hel)`), eller ta ut noe
  annet, framfor å høyne taket. Se «To små apper» i `klokke/README.md`. **Farger og navn på klokka går
  gjennom `klokke/source/Skjerm.mc`**: en visning bruker `Skjerm.gronn`, `varsel` og
  `dempet`, som er ulike i lyst og mørkt tema. Klokker med svart-hvit skjerm er ikke
  med (`vurder_enhet` i `oppdater-enheter.py`). En
  tekst tegnes med `Skjerm.linje` (navn: begynnelsen synes), `enAv` (faste
  tekster, med en kortere til de små skjermene), `avsnitt` eller `beskjed`,
  aldri med `dc.drawText` rett, siden plassen er ulik på hver klokke. En meny
  lages med `Skjerm.meny`, så tittelen får plass. **Hva en
  knapp gjør, sies med `Skjerm.knapp`** (en bue ved knappen, med ordet langs
  den der klokka klarer det), ikke med en linje som «START: velg». Topplinja er
  `Skjerm.topp`, og aktiviteten står nederst med `Skjerm.opptak`. Ordene er de
  samme overalt («Ordene» i `klokke/README.md`): det Garmin tar opp, er
  «aktiviteten», appen «lukkes», og et løp «forlates».
- **Klokkeløp** («Løp med klokka» i Spor og i Oppsett, `KlokkelopDialog`,
  `lib/klokkelop.ts`, `server/src/klokkelop.ts`): verten lager et løp av
  noen løyper og får én kode på seks sifre som mange kan bruke så lenge
  løpet er åpent (høyst `MAKS_KLOKKER_PER_LØP` klokker, og spor fra dem;
  deretter svarer serveren 409 `fullt`, siden koden deles vidt og er eneste
  adgang). Løperne taster den i klokkeappen uten å logge inn
  (`POST /api/klokke/koble` kjenner løpskoden og gir en løpsnøkkel,
  `Portvakt.nyLøpsnøkkel`; eller står koden under «Løpskode» i
  Connect IQ-innstillingene, `lopskode`, og `Synk.kobleFraInnstilling` kobler
  én gang per kode, husket i `lopskodeBrukt`), velger løype (og klasse, når løypa har flere i løypefila:
  `Løpsløype.klasser`, fjerde felt i oversikten til klokka, `k` i meldingen,
  `klasseI`) og løper; resultatene, plassen klokka viser og resultatsida er
  fordelt på klasser (`Løpsresultat.klasse`, `resultatgrupper`,
  `iSammeKlasse`), og opplastingen velger klasse. Tida starter når de løper ut av starttrekanten og
  stopper i mål, klokka stempler neste post innenfor radiusen, og LAP (BACK)
  og så START stempler for hånd (`klokke/source/Lop.mc`). START etter LAP
  hører til spørsmålet og setter aldri aktiviteten på pause, heller ikke når
  GPS-en tok posten først (`fangStart`, `Lop.vernTil`), og LAP rett etter en
  GPS-stempling gjelder den posten (`Lop.gpsNettopp`). Aktiviteten går videre
  etter mål til løperen lagrer den, og målskjermen viser det (`tegnOpptak`);
  sporet til serveren slutter i mål. Rundene i fit-fila er delene av økta
  (oppvarming, løpet, nedjogg, og dragene og pausene), aldri postene:
  `Opptak.nyRunde` når tilstanden skifter, og `Lop.rundeNaa` sier hva den er. Etter en
  stempling viser løpeskjermen avstand og kompassretning til posten
  (`Lop.etterStempling`): innenfor radiusen, og et halvt minutt etter
  stempling for hånd. I mål viser klokka strekktidene
  (`lagStrekktider` i `LopView.mc`) for det siste løpet som er over
  (`Lop.forrige`, lagret for seg, så «Strekktider» står i løpemenyen også
  når koden tastes igjen, `harStrekktider`). Når tidene og sporet er sendt,
  henter klokka dem regnet om av serveren (`GET /api/klokke/lop/strekk/:n`,
  `klokkestrekk` i `lib/klokkestrekk.ts`): de samme tidene som i resultatlista,
  og tiden bak og plassen per strekk i klassen. **Tiden ved en post er der
  sporet var nærmest den**, overalt: klokka stempler i det den kommer innenfor
  radiusen, og når sporet er kommet, flytter serveren postene
  (`flyttTilNærmest` i `lesSporet`, med `medNærmestePasseringer`;
  `Sporfunn.nærmest`). Det klokka sendte, står urørt i raden. Målet, postene
  stemplet for hånd og et hull i sporet beholder klokkas tid, så sluttiden er den
  samme. Går sporet så vidt ut av ringen og kommer klart nærmere (`NÆRMERE_M`),
  er det det siste som gjelder, også for et spor fra fil. **En post klokka ikke stemplet, finnes igjen i sporet**: klokka venter på
  den neste posten, så én GPS-bom tok før med seg alle postene etter. Når
  løpet er ferdig og sporet er kommet, leter serveren (`finnISporet`,
  `finnManglende` i `lib/stempling.ts`; innenfor radiusen eller høyst
  `SLINGRING_M` utenfor), lagrer funnene i kolonnen `funnet` ved siden av det
  klokka sendte, og `medFunnet` legger dem til når resultatet leses
  (`Løpsresultat.fraSpor`, merket ≈). Noe nytt som skriver et resultat tilbake,
  må gå ut fra det klokka sendte (`#fraKlokka`), ikke det som er lest.
  **Gaflede løyper**: hver gafling er en egen `Løpsløype` i løpet, med `gafling`
  (løypa den er en variant av, `id` er `gaflingId`), så klokka velger den som en
  løype, uten noe nytt i klokkeappen. Dialogen velger hvilke som er med
  (`lib/klokkelopgafling.ts`; standard er de som sist ble krysset av i
  Utskrift). Det som gjelder løypa i løypefila — løypebildet, gjestelenka,
  klassene, arkivet — går over `grunnløype`/`grunnløyper`, aldri `l.id`.
  Resultatene samles i én gruppe (`Resultatgruppe.varianter`), og et strekk
  sammenlignes med dem som løp mellom de samme postene (`strekknøkler`); i
  avspillingen er hver gafling en løype for seg (`løypaTil`). Verten kan gi
  løperne hver sin (`Klokkeløp.tildeling`, `Gaflingstildeling`; løperlista i
  arrangementet følger med når løpet lages): den står først
  på klokka som har navnet (`rekkefølgeFor`), og rekkefølgen huskes per klokke
  (`påKlokka`), for klokka sier «løype n» om sin egen liste. Løp løperen en
  annen gafling enn den som ble valgt, retter `lesSporet` det av sporet
  (`valgtGafling`). **Drag** (`Løpsløype.drag`) er postene der et nytt drag
  begynner, og `Løpsresultat.avgang` når løperen gikk fra dem. Ventingen skal
  aldri inn i draget, og ringen alene er ikke nok til å si når den er over: laget
  står gjerne like utenfor den, og GPS-en driver. `lib/dragpause.ts` leter etter
  stoppene i sporet (`finnStopp`): draget slutter når løperen er framme, eller da
  hen stoppet ved posten (`stansetVed`), og det neste begynner når hen løper fra
  det siste stoppet, eller passerer posten etterpå (`gikkFra`). Et stopp utenfor
  ringen må vare 20 sekunder, så en som leser kartet, ikke får draget delt.
  Klokka gjør det samme underveis (`klokke/source/LopDrag.mc`: `d` til klokka,
  `a` i `Løpsmelding`); endres en regel, endres den begge steder. Når sporet er
  der, går det foran klokka (`medFunnet`), unntatt for et drag løperen startet
  for hånd (1 til slutt i `Avgang`) og der sporet har et hull (`målt`). Har klokka
  stemplet slutten på et drag lenge etter at løperen stoppet, rettes tiden
  (`stempletForSent`, `Sporfunn.framme`). `LESEMÅTE` i `server/src/klokkelop.ts`
  høynes når reglene endres, så leser serveren sporene igjen når den starter.
  Tiden ved en slik post er da løperen kom, aldri der sporet var nærmest.
  `dragliste` gir tiden på hvert drag. Et resultat har pausene med i `tider`;
  `sammenlign` og alt den gir, er uten (`utenPauser`).
  **Verten retter resultatene** med blyanten i dialogen (`Resultatretting`,
  `lib/resultatretting.ts`): navn, løype, klasse, tider og poster godkjent
  uten tid. En `Rettelse` ligger i sin egen tabell og legges til til slutt når
  resultatet leses (`tilResultat`: det klokka sendte, løypa verten har satt, funnene
  i sporet, resten av rettelsene), så den står når klokka eller Eventor sender på nytt.
  Et slettet resultat fra en klokke huskes på id-en (`erSlettet`), og det klokka
  sender etterpå, tas ikke imot. Merkene ved en post (`*`, `≈`, `‡`, `✓`) kommer
  fra `postmerke`.
  **Dialogen viser én del av et løp om gangen**: «Resultater» (med brikketidene
  over), «Oppslag» eller «Innstillinger» (`KlokkelopInnstillinger`: navnet, når koden går
  ut, radiusen, hjelpen, gaflingene til løperne, hvem som ser og laster opp, og
  treningsbiblioteket). Noe nytt verten setter ved et løp, hører til i
  innstillingene, og kan det settes før løpet lages, også i «Nytt løp», bak
  «Flere valg», med det samme feltet (`Radiusfelt`, `Hjelpfelt` …). Navnet,
  radiusen, `utløper` og hjelpen endres med PATCH (`Løpsendring`,
  `settFelt`). En ny radius leser sporene om igjen (`regnOm`), og et spor
  verten har ført i en annen løype, blir der (`Løpsresultat.løypeSatt`). Klokka
  får radiusen når løypa velges, men navnet og hjelpen bare når koden tastes.
  **Resultatene som fil** (`lib/klokkelopeksport.ts`, knappene over tabellene i
  «Resultater»): CSV (`resultattabell`) og IOF XML 3.0 `ResultList`
  (`resultatXml`), begge bygget av de samme gruppene som dialogen viser. Et nytt
  utfall uten plass i dialogen må også inn i `utfall` der. XML-en leses tilbake
  med `lesResultatliste` i testene.
  **Oppslaget** til samlingsplassen (`KlokkelopOppslag`, `lib/trykk/oppslagPdf.ts`)
  er en PDF laget i appen: koden, fremgangsmåten, løypene (`oppslagsløyper`) og
  en QR-kode til resultatsida (`lib/qrkode.ts`, egen koder for høyst 106
  bytes). Gaflingene på løperne er navn på et sted alle ser dem, så de er på
  egne ark og av til verten krysser av hver gang. Endres stegene på klokka,
  må `stegene` rettes.
  **Flyttede poster**: løypene i løpet er et øyeblikksbilde, så dialogen
  sammenligner dem med løypene slik de er nå (`FlyttedePoster`,
  `flyttedePoster`), og «Oppdater løpet» sender dem (`løyper` i PATCH).
  Serveren tar bare nye plasser og koder (`medFlyttedePoster`): løypene, rekkefølgen
  og antall poster er som før, siden klokkene og resultatene viser til dem på
  plassen. Så leses sporene om igjen (`regnOm`).
  «Pip ved poster» i løpemenyen (`Modell.pipPost`,
  `pip` i innstillingene på klokka) gjør stemplingen av poster og mål stille
  (`dirrPost`, `dirrMaal`), for den som stempler med brikke og bare sporer
  løpet. **Fri rekkefølge** (`Lop.fri`, «Fri rekkefølge» i løpemenyen) lar
  løperen ta postene som hen vil midt i en vanlig løype; tidene i resultatet er
  da ikke stigende, og `iRekkefølge` i `lib/klokkelop.ts` avgjør at det ikke
  får plass. Noe nytt som går over strekkene i et resultat, skal bruke
  `strekkILøypa` og `tiderIRekkefølge`, ikke trekke tidene fra hverandre selv.
  Uten telefon er det normale i et løp: tilstanden vises med ikonet øverst på
  løpeskjermen, aldri som en feiltekst. «Vis vei» og
  kartet i løpemenyen (`LopHjelp.mc`, verten kan slå dem av,
  `Klokkeløp.hjelp`) merker strekket med † (`Løpsresultat.hjelp`), og et
  strekk med hjelp teller ikke for beste strekk. Løypene lagres som et
  øyeblikksbilde med postene i grader, regnet ut i appen
  (`byggLøpsløype`). Resultatene og strekktidene (`sammenlign`) står i
  dialogen og på den åpne resultatsida `/lop/<kode>` (`lopsside.ts`). Resultatsida
  tegner hver klasse i `server/src/resultattabell.ts`: en linje
  om løypa og hvor mange som er i mål (`klassehode`; en klasse ingen har løpt, er
  bare en linje og står sist), «Strekktider» (tonet etter tap mot beste strekk, plassen på strekket og
  sammenlagt) og «Tidstap» (en SVG-graf over tiden bak idealløperen), med
  analysen i `lib/strekkanalyse.ts` (idealløperen, `bom` mot løperens
  vanlige forhold til beste strekk, plassen underveis, tid per km). Sidene
  under `/lop` er lyse eller mørke etter enheten (`prefers-color-scheme`),
  med fargene som variabler øverst i `ramme`. Sida henter seg selv
  hvert halve minutt og bytter ut `#resultater`, så skjemaet, rullingen og
  visningen står; et klikk i tabellene må derfor lyttes etter på dokumentet, eller
  settes i `visResultater`. På smal skjerm står bare navnekolonna
  fast, og radene er like høye (navnet kortes inn, `navnedeler`). Ruta
  for å lage løp krever `styre`, som gjestelenkene.
- **Løpsspor og avspilling** (`lib/lopsspor.ts`, `server/src/lopsspor.ts`,
  `lib/avspilling.ts`, `components/Avspilling.tsx`, planen i
  `docs/avspilling-av-spor.md`): GPX/FIT lastet opp i «Loggspor» under «Spor
  fra løpet» går til serveren som de er, når løpet er delt. Serveren leser dem
  med de samme leserne som appen (`lesSporbytes`; GPX uten `DOMParser`), og
  tar vare på alle punktene og på fila. Sporene ryddes etter 180 dager
  (`LEVETID_DAGER`, `SPOR_LEVETID_DAGER`). «Spill av» legger en linje
  nederst i kartet i Spor. Poster og Kart viser bare lagets loggspor fra
  utsettingen og kontrollen (`bareLagetsSpor`, `visesIKartet` i App,
  `bareLagets` i `SporDialog`): løpssporene og filene står i Spor, også når
  de er slått på der, og et spor sluppet i Poster eller Kart går
  til Spor. Kartet lytter selv på `Avspillingsklokke`
  (`avspilling` i MapView), så App ikke tegnes på nytt mens tiden går.
  Klokka tar opp hele løpet uten telefon (`klokke/source/Lopsspor.mc`, biter
  på fem minutter i Storage) og sender bitene til `/api/klokke/lop/spor`, der
  de flettes inn i sporet til resultatet (`leggTilFraKlokke`, `resultatId`).
  Kodingen på klokka og `lesKlokkebit` må være like; `./bygg.sh test` i
  `klokke/` prøver det i simulatoren.
  Er appen lukket med noe som venter, sender `Bakgrunn.mc` det hvert femte
  minutt (`planleggBakgrunn`). `KlokkeApp` er `(:background)` og lastes
  også der: forgrunnen starter i `getInitialView` (`startForgrunn`), og
  metodene som bare hører til forgrunnen, har
  `(:typecheck(disableBackgroundCheck))`.
  På resultatsida kan den som løp uten klokkeappen, laste opp sporet. Tidene
  regnes av det med klokkas regler (`lib/stempling.ts`), bortsett fra at
  en post stemples der sporet er nærmest den i sirkelen (`nærmest`), og resultatet får
  `kilde: 'fil'`. Fra `visesFra(løp)` (`Klokkeløp.visningFra`, satt i
  `KlokkelopDialog`) gir «Se sporene» en gjestelenke for løpet
  (`Gjestelager.forLøp`, `løpId`) som bare slipper inn så lenge tidspunktet
  er passert, og bare til sporene i løpet. Appen er da bare avspillingen
  (`avspillingsside` i App): kartet med løypa (som følger strekket som er
  valgt), sporene og avspillingslinja uten «Avslutt», en løypevelger og «?»
  (`SKJERMHJELP.avspilling`, `HjelpDialog` med `bareSkjermbildet`) — ingen
  faner, meny, postpanel eller «‹», og nettleserens tilbake går til
  resultatsida. **Løpet lagres aldri på enheten**: «Se sporene» går til
  `/lop/<kode>/kart` (`lopKartKode` i App), og adressen bærer alt.
  `POST /api/lop/:kode/visning` gir gjestenøkkelen, også til den som har
  løpet selv: fra resultatsida er det alltid publikumsavspillingen, aldri
  arrangementet i appen. Løpet, løypene og kartfila hentes til minnet
  (`hentAvspilling` i `lib/deltarrangement.ts`, `åpneAvspilling` i App,
  `StoredEvent.avspilling` på et `stored` som aldri lagres): synken står av
  (`synkKode`), «sist åpnet» skrives ikke, og mørket i kartet leses fra
  minnet (`kartIMinnet`). En ny innlasting henter det igjen (kartfila med
  etag fra nettleserens hurtigbuffer). Gamle kopier med `avspilling`
  slettes ved oppstart. Krysset til høyre (`tilAppen`) går til `/`.
  «Som publikum» i Spor (`forhåndsvisPublikum`, `vekslPublikum` i App) viser
  den samme visningen lagt over appen (`.publikumslag`, så redigererne står),
  med sporene i ett klokkeløp (`publikumsløp`, `avspillingsgrunnlag`), og
  krysset går tilbake til Spor med sporene og valgene man hadde.
  «Resultater» der viser resultatsida i en iframe i laget (`/lop/<kode>?publikum`,
  som serveren tegner som for en som ikke er logget inn), og sida sender
  «Kart og spor» tilbake til appen med `postMessage` (`lop-kart`). De to
  sidene i løpet står som en veksler øverst på begge:
  «Resultater» | «Kart og spor» (`.sidevelger` i toppbaren, `nav.sider` i
  `lopsside.ts`; `resultatside` fra koden i adressen). Et
  strekk i tabellhodet på resultatsida åpner avspillingen rett i det
  strekket (`?loype=&strekk=`), og et drag i dragtabellen rett i det draget
  (`?loype=&drag=`, `avspillingsstartFraSøk` i `lib/avspilling.ts`). Den åpner med
  felles start og i klassen flest har løpt; klassevelgeren siler også løperne
  (`sporILøypa`, `velgAvspillingsløype`). Velgeren øverst er klassen
  (`avspillingsklasse`, `klassevelger` i App): klassene fra
  løypefila (`Course.klasser`, `avspillingsklasser`; en løype uten flere
  er én), og sporene fordeles på `Passeringer.klasse` (`sporIUtvalget`).
  Den åpner i klassen den innloggede løp (`egenKlasse`, på navnet). **Spor i
  appen virker likt**: den samme klassevelgeren (ikke løypevelgeren), den samme
  åpningen og den samme løypa i kartet. Løypa velges aldri for seg, men regnes
  av det som vises (`løypaIAvspillingen` i `lib/avspilling.ts`: strekket,
  draget, løperen som følges, de som sammenlignes, klassen, og ellers løypa
  alle løp), og ligger i `sporløype` i App, adskilt fra `courseId`, som er
  løypa i Poster og Eksport. Noe nytt i avspillingen skal gjelde begge steder;
  bare det publikum ikke har lov til (navnebytte, skjuling, pulsen), skilles
  ut. Et spor brukeren slår på i «Loggspor» eller laster opp (`nyeSpor`),
  bytter til «Alle klasser» når det står utenfor klassen. «Vis»
  slår sammen med klassene med samme løype eller felles strekk, eller viser
  alle (`Klasseutvalg`, `klassegruppe`); et strekk kjennes igjen i en annen løype på postenes
  id-er (`Avspillingsspor.poster`, `løypeposter` i App), så `iStrekk` og
  strekktabellen tar med alle som løp det. Lappen ved løperen har navnet
  forkortet (`kortnavn`: to bokstaver av fornavn og etternavn), og
  resultatsida ber om fornavn og etternavn hver for seg. Et strekk som velges, zoomer
  kartet til det (`avspillingsfokus`, `fokus` i MapView, også i Poster), og
  pila i linja skjuler valgene (`sammen` i `Avspilling`).
  **Linja har bare det man bruker hele tiden**: spill, tidslinja, farten
  (minus og pluss, `nesteFart`), «Fellesstart» og modusen «Hele løpet» |
  «Strekk for strekk»; «Spor bak» og «Farge etter fart» ligger bak
  «Visning». Noe nytt som ikke brukes hele tiden, skal dit eller i ruta med
  løperne, ikke i linja. **Strekk for strekk** (`valg.strekk`) har sin egen
  linje øverst i kartet (`.avspilling-strekknav`): piler til forrige og
  neste strekk (← og → på tastaturet; Shift hopper da i tid), og en brikke
  per strekk. Kartet dreies så strekket peker opp, eller på skrå mot et
  hjørne når det er så langt at det ellers ble under
  `STREKK_OPP_PX_PER_MM` (`Kartfokus.retning`, regnet i MapView av
  pikslene kartet har); tilbake i hele løpet står nord opp. «Farge etter
  vegvalg» står over strekktabellen. Under avspillingen kan kartet dreies
  (`dreibart` i MapView: to fingre, høyre museknapp, og knappene øverst til
  venstre med kompasset som setter nord opp). Et trykk på en løper i lista
  eller på navnelappen i kartet lar kartet følge hen (`valg.følg`,
  `onFølg`; å dra kartet slipper). Kartet panorerer da ikke etter
  løperen, men står stille på et utsnitt (`følgeutsnitt` i
  `lib/avspilling.ts`): zoomet så hele strekket løperen tar fatt på synes,
  med de neste strekkene når de ikke krever mye mer utzooming
  (`zoomutAndel`), og aldri forbi neste dreining. Når løperen er gjennom
  dem, glir midten, zoomen og dreiningen samlet til neste (`FØLG_OVERGANG_MS`,
  myk inn og ut); zoomer brukeren selv, legges det på de neste
  (`følgZoomRef`). Under avspillingen tegnes postringene og numrene som lag
  i kartet under sporene (`poster-avspilling`, numrene som bilder som står
  rett), og elementene over kartet skjules (`.avspilles .postring`).
  Utenom avspillingen dreies elementene med kartet (`--kartdreining`, tallene
  dreid tilbake) og står uten pikselavrunding (`subpixelPositioning`), og med «Kursen opp»
  (`følgRetning`) dreies det etter en plan for hele sporet (`dreieplan` i
  `lib/avspilling.ts`): strekkene (minutter uten passeringer) slås sammen
  der én retning opp passer, så kartet står stille over flere strekk og
  glir over (rundt løperen) bare der løypa svinger mye. **Felles start fra et punkt**
  (`valg.startpunkt`, `fraPunkt`): Alt og et trykk i kartet, eller «Felles
  start herfra» i menyen fra høyreklikk og langt trykk (`.kartmeny`,
  `onStartpunkt`), kutter sporene til der hver løper var nærmest punktet.
  Det avspillingen dekker av kartet, måles i `dekketAvAvspillingen`. Løperne og
  strekktabellen står i en egen rute (`.avspilling-liste`): en spalte til
  høyre når kartflaten er bred nok (containerspørring på `.avspilling-ramme`),
  ellers under linja. Overskriften i ruta legger den sammen (`listeSammen`);
  spill, tidslinja og tiden står alltid. Adressen gjør at visningen kjennes
  igjen før tilgangen er hentet, og at gjesten slipper å skrive navnet sitt.
  **Tiden** (`lib/avspillingstid.ts`) gjøres ved å klippe og flytte sporene, så
  resten kan regne `punkter[0].t + t`: felles start er alltid fra løperen gikk ut
  fra start (`fraStart`), aldri fra det første GPS-punktet, siden en fil har et
  minutt eller hele oppvarmingen før. «Poster» (`valg.samle`,
  `samletVedPostene`) lar løperne vente på hverandre ved postene de har felles,
  og `Avspillingsspor.pauser` er da ventingen: noe nytt som måler tid i et
  avspilt spor, må trekke den fra (`løpstid`, `strekktid`). Starten til én løper
  justeres med stoppeklokka i lista (`medJustertStart`, i localStorage). Pausene
  der ingen løper (`fellespauser`), går klokka gjennom på `PAUSE_VARER_MS`.
  **Sammenligningen** (`Sporsammenligning`, `valg.panel`: `sammenlign` eller
  `duell`) står i ruta med løperne. Regnestykkene er rene, i
  `lib/sporsammenligning.ts` og `lib/sporduell.ts`, fra kartarkivet utenfor appen;
  de beste tidene, nivået og styrken regnes av alle i utvalget, ikke bare dem som
  sammenlignes. Det den legger i kartet, går gjennom `Sporkartlag`
  (`lib/sporkartlag.ts`), som kartet lytter på selv, så App ikke tegnes på nytt
  mens musa går over grafen (`Løypegraf`). Kartet viser da bare løperne som er med
  (`iPanelet`), i ulike farger (`ulikeFarger`). De fem første i
  `AVSPILLINGSFARGER` skilles også av fargesvake; behold rekkefølgen.
  **Kameraet** (`Avspillingsvalg.kamera`, valgt i linja øverst når en løper
  følges, husket på enheten): `oversikt` står stille på de neste strekkene
  (`følgKamera`), og `bakfra` følger bak løperen og flytter kartet for hvert bilde
  med `jumpTo` (`bakfraKamera` i `kartlagSpor.ts`, regnestykkene i
  `lib/kamera.ts`: `roligPlan` som standard, `levendeMål`). `jumpTo` avbryter det
  brukeren gjør i kartet, så kameraet står mens en finger er nede eller zoomer, og
  tar hjulet selv; noe nytt som flytter kartet mens en løper følges, må spørre
  `valg.kamera`.
  **3D** (`kamera: '3d'`, og knappen under dreieknappene; `useTerreng` i
  `kartlagTerreng.ts`, `lib/terreng.ts`) er det samme kartet over Kartverkets
  høydemodell: MapLibre draperer lagene (`setTerrain`), og den raske tegneren tegner i
  flisene (`renderToTerrainTile`; endres det den tegner, må `terrainTileRevision`
  telles opp). Kartet kan ellers ikke skråstilles (`maxPitch: 0`), og legger seg flatt
  før terrenget tas bort, siden den raske tegneren bare kan tegne et flatt kart.
  Kameraet er det bak løperen med en helling, og kartet blir stående i 3D når løperen
  slippes (`fri3D`). `map.project` er ikke en ren dreining i 3D: noe nytt som måler et
  utsnitt, skal bruke `flattKart` i MapView. Nye lag for sporene skal være linjer,
  flater eller symboler, så de følger bakken. `kanTerreng` sier om kartet har høyder.
  **Grafen med fart og puls** (`Fartpulsgraf`, `lib/fartpuls.ts`, G) står under
  tidslinja for én løper, og er en tidslinje til. **Pulsen er en helseopplysning**
  og er derfor aldri en del av punktene: den er en egen rekke (`Pulspunkt`,
  `pakkPuls`) som serveren leser av originalfila (`pulsen` i `lopsspor.ts`),
  eller får fra klokka (`h` i biten, `lesKlokkepuls`) når løperen har svart ja
  på den («Send pulsen?», `Lopsspor.sendPuls`, «Puls i sporet» i løpemenyen).
  Et løp uten puls får den fra en fil på resultatsida, som kjenner igjen løpet
  (`lib/sammelop.ts`) og spør først, aldri av seg selv. Serveren gir den bare
  til laget og løperen selv (`fårPuls` i `ruter/lopsspor.ts`), aldri til
  publikum eller en tjeneste utenfor. I avspillingen ligger den på punktene som
  `Tidspunkt.p` (`medPuls`), så den følger med når sporene klippes og flyttes.
  Noe nytt som gir ut spor, skal ikke ha den med uten å spørre `fårPuls`.
  **TV-visningen** (`Tvvisning`, T) legger `.kartflate` over hele skjermen med
  `data-tv` på `<html>` (`våken`/`hvile`), over en stripe med løpet og klokka,
  ber om fullskjerm og holder skjermen våken (`useVåkenSkjerm`). Linja er bare
  innom, så `dekketAvAvspillingen` er null da. Løperne tegnes større
  (`tvSkala`, `Avspillingslag.skala` og `--tv-skala`): et nytt mål for sporene i
  kartet skal inn i `SKALERES`.
  **Det man ellers gjør med sporene, står i ruta med løperne**, ikke i toppbaren
  (`sporverktoy` i App, `handlinger` i `Avspilling`): velge og laste opp spor,
  «Løp med klokka» og «Som publikum». Toppbaren har bare klassevelgeren, så den
  holder seg på én linje og kartet står i ro når man går til Spor. Er det ingen
  avspilling (`ingenAvspilling`), står de samme radene i et kort i kartet
  (`.sporkort`), og på telefon i kortet over fanen. Publikum får dem ikke.
  **En løper som er skjult, skal alltid kunne finnes og vises igjen i ruta**, med
  øyet eller under «Skjult for alle», i alle modusene. Bruk aldri klassen `skjult`
  på noe som skal synes: `.skjult` i styles.css er bare for skjermlesere, og tok
  raden til løperen bort fra skjermen uten at testene så det.
  **Drag for drag** (`valg.drag`, `iDrag`) står i linja når sporene er løpt i en
  intervalløype: ett drag om gangen, kuttet fra løperen gikk ut på det
  (`Passeringer.drag`), så pausene er borte og alle starter samtidig. Drag n er
  det samme i alle gaflingene. Kartet zoomer til draget, og resten av løypa
  står svakt (`utenforDraget`). Et strekk ut fra en slik post begynner også når
  løperen gikk (`strekktid`). Er løperne i flere løyper eller gaflinger, bytter
  velgeren i linja øverst mellom dem, for strekkene og dragene.
  Kartet tegner avspillingen i to lag, så den går
  jevnt: linjene bak løperne (`spor`) byttes høyst hvert `TEGNEPAUSE_MS`, og
  først når forrige utgave står i kartet, mens biten fra der de slutter fram
  til løperen, prikken og lappen (`spor-hode`) tegnes for hvert bilde.
  Farget etter farten har sporet en hul ytterkant i løperens farge
  (`fartslinjer` i `kartlagSpor.ts`, egenskapen `kant`, `LØPERKANT_BREDDE` i
  MapView), så løperne kan skilles.
  Linjene og løperne tegnes av en utjevnet kopi av sporet (`jevntSpor` i
  `lib/jevnspor.ts`): den samme veien og de samme tidene, uten rykkene fra
  GPS-en. Bare tegningen (`løpere` i `useSporlag`) bruker den; tidene,
  strekktabellen, vegvalgene og kameraet regnes av sporet slik det ble tatt
  opp, og noe nytt som måler, skal gjøre det samme.
  I en gaflet løype står gaflingen til løperen som følges, eller til strekket
  som er valgt, fram (`framhevetGafling`, `gafletIKartet` i App), og postene og
  strekkene i de andre greinene svakt (`svakt` i MapView, `dekning` i lagene).
  − og + på tastaturet endrer farten.
  Øyet ved hver løper i lista skjuler hen i kartet (`Avspillingsvalg.skjult`).
  Blyanten bak gir løperen nytt navn (`navngi` i `Avspilling`, `navngiLøper`
  i App, `PUT /api/events/:kode/lopsspor/:id/navn` med retten `felt`), bare
  for spor på serveren og ikke i avspillingen fra en gjestelenke. Resultatet
  i klokkeløpet får det samme navnet, og navnet står fast mot det klokka
  sender etterpå og mot navnet fra brikketidene (`navn_satt` i `lopsspor`,
  `Løpssporinfo.navnSatt`, `Løpsresultat.navnSatt`).
  Lapper som ligger oppå hverandre, stables (`stablLapper`). Et strekk
  spilles saktere (`fartForStrekk`), og sporet bak løperen er ett minutt til
  å begynne med (`HALE_STANDARD`).
  `scripts/klokkesimulator.ts` later som klokker og sender GPX/FIT-spor inn
  i et klokkeløp med løpskoden, til å teste avspillingen av klokkespor.
  Strekkanalysen bruker `passeringer` i sporlista (`Klokkeløplager.passeringer`;
  et nytt felt må også leses i `lesPasseringer` i `lib/lopsspor.ts`, ellers er det
  borte i appen):
  «Strekk for strekk» i `Avspilling` kutter sporene til et strekk (`iStrekk`)
  og viser `strekktabell`. Et strekk åpner stående med hele strekket tegnet
  (klokka på slutten, og sporet bak løperen er alltid hele strekket), farget
  etter tiden på strekket: grønt for den raskeste, mot rødt
  (`plassfarger`, `Sporfarge` `plass`); «Farge» over tabellen bytter til
  vegvalg eller løper (`gjeldendeFarge`: uten valg er det tiden strekk for
  strekk og løperen i hele løpet). «Spill av» spiller fra posten med de
  samme fargene. Et spor uten passeringer (lastet opp i «Loggspor») stemples
  i appen mot løypene i løypefila (`finnPasseringer` i `lib/stempling.ts`,
  `stemplingsløyper` i App) og merkes «regnet». Klokkas passeringer (stemplet
  der den kom innenfor radiusen) flyttes dit sporet var nærmest posten
  (`medNærmestePasseringer`; ikke start, mål, brikketider eller en stempling
  over 60 m unna): av serveren, som i resultatene, og i avspillingen for et løp
  som ikke er ferdig. Avspillingen har egne farger
  (`AVSPILLINGSFARGER`) og navnelapper ved hodene; fargen
  (`Avspillingsvalg.farge`) kan byttes til farten (`medFart`, `fartsbiter`, hver
  løper mot seg selv) eller vegvalget på strekket (`vegvalg`, gruppert etter
  veien, A raskest).
  **Brikketider fra Eventor** («Brikketider fra Eventor» under løpet i
  `KlokkelopDialog`, `server/src/brikketider.ts`): resultatlista med
  strekktider (IOF XML 3.0, `results/event/iofxml`) hentes fra arrangørsystemet
  for løpet som er koblet til arrangementet (`GET
  /api/loypelegging/resultater/:eventId` der, ved siden av `VARSEL_URL` og
  signert med `VARSEL_HEMMELIGHET` over id-en og tidspunktet, med klubbens
  nøkkel der), eller rett fra Eventor med `EVENTOR_API_KEY` når verten har
  limt inn lenka (`Klokkeløp.eventorId`). Dialogen viser lenka fra
  arrangørsystemet før hentingen (`GET /api/events/:kode/klokkelop/arrangor`,
  `lagArrangørløpoppslag`, `/api/loypelegging/eventorlop/:eventId` der). Løperne føres som resultater med
  `kilde: 'eventor'` i løypa med de samme postkodene (ellers klassen og like
  mange poster, `brikkeresultater`), og byttes ut ved hver henting
  (`settBrikketider`). `brikkekobling` finner løperen med brikke bak et
  resultat fra klokka eller en fil i samme løype: på navnet, ellers på
  tidene (`brikkeavstand`: midtverdien av avstanden ved starten og postene,
  høyst `BRIKKE_SLINGRING_S`, én klokke og én fil per løper), siden klokkene
  ofte bare heter «Løper». Tidene alene skiller ikke to som løper tett i en
  fellesstart, så navnet må kunne være det samme (`kanHeteDet`): en løper for
  mye i lista er bedre enn en som forsvinner. `medBrikketider` slår dem sammen til raden fra brikka, og
  `passeringer` gir avspillingen brikketidene og navnet fra Eventor
  (`Passeringer.kilde`, `Passeringer.navn`, som lista over løpsspor bruker).
    **Løpsarkivet** `/lop` (`løpsarkiv` i `lopsside.ts`, `Klokkeløplager.alle`)
  viser alle løpene på serveren for den som er logget inn. Andre ser bare de
  offentlige der kartet og sporene er åpne (`kanSes`), siden koden i lenka gir
  postene. Det siste løpet noen har løpt (`fremsteLøp`, etter `løpsdag`), står
  stort øverst med løypa og de tre beste i hver klasse, og resten måned for
  måned under; et løp sier bare fra om det som er annerledes nå (`tilstand`).
  Løypa er tegnet av postene i løpet (`loypetegning.ts`) og viser hvor de står i
  forhold til hverandre: **den tegnes aldri før `kanSes`**, heller ikke for en
  innlogget (`lukketTegning`, bare en starttrekant). Sidene under `/lop` har et
  gult felt øverst (`.band`, som åpent terreng) med det løpet er, og det som skal
  leses, på hvitt under, uten kort og rammer. Titlene er i Schibsted Grotesk
  (`public/skrifter/`, åpen i `sikkerhet.ts`; en ny utgave får et nytt tall i
  navnet), og krymper så det lengste ordet får plass (`ordlengde`). Noe nytt på
  resultatsida som ikke er resultater, hører til i toppen eller i `.bunn`, aldri
  mellom dem. Per løp velger verten i
  `KlokkelopDialog` om resultatene og sporene er offentlige
  (`Klokkeløp.offentlig`, `erOffentlig`; ellers bare for innloggede, også
  med gjestelenka) og hvem som kan laste opp spor (`Klokkeløp.opplasting`:
  `klubb` som standard, `eventor` med egen Eventor-innlogging på
  resultatsida for andre klubber, `alle`; `opplasterI` i `ruter/klokkelop.ts`). Den som
  slipper til, kan laste opp for andre løpere (`Løpsresultat.lastetOppAv`).
  Innloggingssida sender tilbake med `?til=/lop…`. Klokka spør når løypa
  velges, om løpet skal være offentlig på tjenesten (`INSTANSNAVN`, ellers
  vertsnavnet) eller privat (`Lop.privat`: klokka stempler, men verken
  sporet eller tidene sendes).
  **Poengorientering** (score-O): en poengløype (`Course.art === 'poeng'`,
  poengene i `Course.poeng`, «Poeng etter koden» i løypeskjemaet,
  `settPoengEtterKode`) blir i et klokkeløp en løype med `Løpsløype.poeng`
  (`Poengregler`: verdiene per post i `stemplingsposter`, makstida, trekket
  per påbegynte minutt og grensen i minutter over, satt under løypa i
  «Nytt løp», standard i `poengregler`). `tider` er fortsatt per post i
  løypa, men stemples i hvilken som helst rekkefølge (`besøksrekkefølge`).
  `poengFor` regner poengene, og `resultatstatus`, `sluttid`,
  `resultatliste`, `sammenlign` og `plassering` tar løypa med og ordner
  etter summen og så tiden; `strekk` er da tiden ved posten, uten plass.
  Uten mål, eller over grensen, er resultatet `mangler`. Klokka får `pg` og
  `pr` (`klokkeløype`); `Lop.sjekkPoeng` stempler den posten den er ved, og
  `neste` er den nærmeste som er igjen. `stemple` i `lib/stempling.ts`
  stempler et opplastet spor fritt (`stempleFritt`), og resultatsida har en
  egen tabell (`poengseksjon`). Strekkanalysen og «Strekk for strekk» i
  avspillingen regner med rekkefølgen i løypa, og passer ikke for en
  poengløype.
- **Utskriftsmålestokk, kartnorm og symbolstørrelse** settes ett sted:
  «Kartpåtrykk» i Utskrift (`StoredEvent.paatrykk`, `Kartpaatrykkvalg`). Det går foran løypefila
  overalt, og skrives inn i fila når en versjon lagres fra løypeleggeren.
  «Utseende» i Utskrift viser verdiene og lenker dit (til bolken i venstre
  rute, `åpnePåtrykk` i Loypelegger). En løype kan ha egen
  målestokk i løypeskjemaet og i Utskrift-panelet, og et ark i utskriften.
  «Hvitt omriss på postnumrene» (`Paatrykk.nummeromriss`, normens mm) legger
  den samme teksten som hvit kant i et eget lag rett under tallene
  (`FARGE_NUMMEROMRISS`, `Tekst.omriss`, tekst tegnet som strek i PDF-en og
  på lerretet); kartet viser det i `ringSvg`.
  «Gjelder» øverst i Kartpåtrykk velger alle løyper eller én: en løype kan ha
  egen symbolstørrelse, norm, strekbredde/ringer, luft ved ringen og omriss
  (`StoredEvent.paatrykkPerLøype`, lagt over med `forLøype` i
  `lib/kartnorm.ts`, også i `tegnLøype`). Det står bare på arrangementet —
  løypefila har ikke plass til det.
  «Trykk» i utskriften (lilla og strektykkelsen i kartet) har også «Gjelder»:
  alle løyper eller bare løypa som er åpen (`Utskriftsvalg.trykk`, husket per
  arrangement med de andre utskriftsvalgene). Strektykkelsen velges felles
  i lista, og hver strekgruppe som tynnes (1xx–5xx) har en glider for sin
  egen tykkelse (`Strektynning.perGruppe`); en ny verdi i lista setter alle
  likt igjen.
  «Farge på løypetrykket» (`Løypefargevalg`, `lib/loypefarge.ts`,
  `Trykkvalg.løypefarge`, CMYK i andeler) bytter kartets lilla i `tegnLøype`
  mot en ferdig eller egen farge, bare i utskriften; klubbprofilen kan ha den.
  «Symboler» (`Kartsymboler.tsx`, `lib/trykk/symboljustering.ts`,
  `Trykkvalg.symboler`) endrer enkeltsymboler i et OCAD-kart bare i
  utskriften: strekbredde, taggelengde (målt fra kanten av grunnlinja),
  overtrykk, tagger vinkelrett på hovedretningen (`taggerEtterHovedretning`,
  `hovedretning` i `bane.ts`: korden over `HOVEDRETNING_MM` der linja buer
  bort fra taggene, så de ikke møtes på innsiden av en sving; buer den mot
  dem, som rundt en knaus, står de vinkelrett på linja som før), og målene i
  symboleditoren i OCAD (`medMål`): stiplingen
  (A–E i `strekmonster.ts`), rammelinja, dobbeltlinja, skravuren og
  mønsteret i en flate, og størrelsen på et punktsymbol. Panelet viser bare
  målene symbolet har (`kartsymboler` leser dem).
  **Symboltegneren** («Tegn på nytt …», `Symboltegner.tsx`,
  `lib/trykk/symboltegning.ts`) tegner elementene i symbolet på nytt, som i
  symboleditoren i OCAD: punktsymbolet, symbolene langs en linje (hoved,
  sekundær, hjørne, start, slutt) og mønsteret i en flate
  (`Symboldel`, `symboldeler`). Tegningen lagres i millimeter med y oppover
  (`Symbolendring.tegning`, bare delene som er ulike fila) og gjøres om til
  OCAD-elementer (`medTegning`, `tilOcad`) før målene legges på, så tegneren
  er urørt. Kurver og hull fra fila beholdes; nye streker og flater tegnes
  med rette stykker. Symboldefinisjonene skrives om før `tegnOcad` tegner; et symbol
  med overtrykk tegnes i en kopi av fargen (`overtrykksfarge`, `Farge.kilde`)
  som blandes (multiply) rett over originalen. «Norges forslag til ISOM 2030»
  (`isom2030Norge`) kjenner symbolene igjen på navnet, som i `minstemal.ts`.
  «Nordlinjer» (`lib/trykk/nordlinjevalg.ts`, `Trykkvalg.nordlinjer`) gir
  nordlinjene svart eller blå farge og legger linjer mellom kartets egne
  (`tetthet`, `tettereGitter`), bare i utskriften. Kartets linjer beholder
  kuttene: fargen legges på symbolet i `tegnOcad` (`nordlinjefarge`; et kart
  fra Mapper får nye linjer i stedet), mens linjene som legges til, er hele
  (`tegnNordlinjer` i `loypePdf.ts`) og klippes med saksa i
  forhåndsvisningen (`klipp`, strøk i kartets millimeter; Alt og et trykk
  tar bort ett, `utenKlippVed`). På et dreid eller speilvendt kart, også
  for misvisningen, regnes trykket om til kartet før dreiningen
  (`fraKartformen`, og `medKartformen` når klippene tegnes), så saksa
  klipper de nye linjene misvisningen gir. Hvite felt som slipper nordlinjene
  gjennom, får det tettere rutenettet.
  Panelet viser avstanden i meter og på arket mot normen (`nordlinjeavstand`,
  `NORMAVSTAND_M`: 300 m i ISOM, 120 m i ISSprOM), med kartets avstand fra
  motoren (`nordlinjeavstand()` i `Utskriftsmotor`).
  **Misvisningen** (`lib/misvisning.ts`, `Nordlinjevalg.misvisning`, øverst
  i «Nordlinjer»): retningen kartets «opp» har i terrenget leses av
  georefereringen (`kartnordGrader`, så grivasjonen, meridiankonvergensen og
  en dreining kartet har fått før er med), og magnetisk nord på løpsdagen
  regnes med World Magnetic Model 2025 (`magnetiskNord`, koeffisientene i
  fila, uten nett). Rettingen foreslås bare fra `MINSTE_RETTING_GRADER`
  (2°), og bare for et georeferert vektorkart. Er avviket over
  `VARSEL_OVER_GRADER` (4°, `børVarsles`) og rettingen ikke slått på, står
  en advarsel ved «Lag PDF», på én linje, og under «Nordlinjer», der
  forklaringen er (`misvisningsvarsel` i Utskriftsmodus). Slått på legges den til
  dreiningen (`medRetting`, `formFor` i Utskriftsmodus, med desimaler),
  kartets egne nordlinjer tegnes ikke (`utenEgneNordlinjer` i tegnerne, men
  de teller i utstrekningen), og `løypetegning` tegner nye av rutenettet
  dreid like mye motsatt vei (`Sidevalg.misvisning`, `dreidGitter`), så de
  står parallelt med arket; postnumrene står rett (`nummervinkel`). De nye
  linjene står bare der kartet har egne: `dreidGitter` gjør `kartlinjer` om
  til rektangler rundt stykkene (`Nordlinjegitter.kartflate`, forlenget
  `NORDLINJER_UT_MM` på arket i endene), og `nordlinjestykker` klipper til
  dem (`iKartflata`), så tittelen, tegnforklaringen og blankt papir står
  uten. Tekst som står vannrett i kartfila (innenfor 1°), dreies tilbake så
  den står vannrett på arket (`tekstvinkel` i `trykk/dreining.ts`,
  `tekstdreining` i `tegnOcad`/`tegnOmap`); tekst på skrå følger kartet.
  Avkrysningen «Vannrett tekst i kartet står rett på arket» under rettingen
  slår det av (`Nordlinjevalg.tekstMedKartet`). Kartsymboler som står mot
  nord — punktsymboler og flatemønstre uten «Rotatable», og de som kan
  dreies, men ikke har fått noen vinkel (groper, myrskravur …) — dreies
  tilbake mot magnetisk nord (`symboldreining` i `tegnOcad`/`tegnOmap`,
  `motNord`); et symbol med en vinkel følger terrenget. Påtrykket som står mot nord,
  rettes mot magnetisk nord (`nordvinkel` i `tegnLøype`, `nord` i
  `symbolgeometri`): starttrekanten uten løype og i poengløyper,
  piktogrammene (drikke, førstehjelp …), kryssene for forbudt rute og
  skraveringen. Det som følger terrenget — strekkene, ringklippene,
  kryssingspunktet og kartutdelingen med egen vinkel — dreies med kartet.
  Noe nytt i påtrykket som står mot nord, skal bruke `nordvinkel`. Kartfila
  endres aldri.
  **Treningskart** står ikke framme før brukeren ber om dem
  (`lib/treningskart.ts`, `useTreningskart`, på enheten per arrangement):
  avkrysningen i løypesteget i oppsettveiviseren, eller ved å åpne bolken
  «Treningskart» etter «Trykk», som ellers står sammenlagt med en pil som
  «Kartets farger». Åpen viser den valgene (maskering, kartinnhold, nord og
  retning), og verktøyet «Korridor» kommer i paletten (også hurtigtasten). Det som alt er i bruk — et filter, en maske, en form
  eller en korridor — vises uansett (`treningskartIBruk`, `harKorridor`), og
  da kan bolken ikke skjules (og bryteren slås på av seg selv). Noe nytt til
  teknikktrening skal inn bak den samme bryteren, ikke rett i «Trykk».
  Bolken har tre grupper (`.treningsgruppe`), i denne rekka: «Maskering»
  (slagene som knapper der én gjelder, `.brikker`, med «Ingen» først, og
  «Tegn korridor …» som velger verktøyet, `onKorridor`), «Kartinnhold» og
  «Nord og retning» («Uten nord» først, så dreining, rundt og speilvendt).
  «Tilbake til vanlig kart» nederst tar bort alt (`vanligKart`). Et nytt
  slag treningskart legges i gruppa det hører til; hver glider har navnet
  sitt over seg (`.glider-navn`), og avkrysninger står i `.avkryssliste`.
  «Kartinnhold» under «Treningskart» er kartfilteret til teknikktrening
  (`lib/trykk/kartfilter.ts`, `Trykkvalg.filter`): kurvekart, uten stier, uten
  nordlinjer, gråtoner eller et eget utvalg av symbolgrupper. Objektene i
  gruppene som er skjult, hoppes over i `tegnOcad`/`tegnOmap` (ikke for
  bildekart), gråtonene legges på fargene i `løypetegning` (et bildekart
  gjøres grått når utsnittet klippes ut, `tegnRaster` med `gråtoner`; det er
  det eneste filteret et bildekart har), og uten nordlinjer
  tegnes de heller ikke i hvite felt. Det felles filteret huskes på
  arrangementet (`Utskriftsutgaver.trykk`), ikke på tvers av arrangementer.
  **Områder med eget kartinnhold** (`lib/filteromrade.ts`, verktøyet A i
  Utskrift, bak treningskart-bryteren som «Korridor») gjør ulike deler av
  kartet til ulike treningskart: et layoutobjekt
  (`Kartobjekt.art === 'filterområde'`, `filter.skjul`) med omrisset i
  kartets millimeter, som ligger på kartet (`kartfaste`) og står i løypene
  det er lagt i. `løypetegning` tegner kartet én gang per filter (samme
  buffer som grunnkartet) og setter det sammen med klipp
  (`medFilterområder`): grunnkartet utenfor alle områdene, og hvert område
  inni omrisset, utenom områdene over det, så det øverste gjelder der de
  overlapper. Det felles filteret gjelder utenfor; gråtonene gjelder hele
  kartet. Kartet i Utskrift viser bare omrisset stiplet i blått. I .ppen
  står det som en lukket, hvit hårstrek (`kind="line"`) med
  `layout-map-filter`. «Maskering» samme sted
  (`lib/trykk/teknikkmaske.ts`, `Trykkvalg.maske`) dekker kartet med hvitt ut
  fra løypa selv: golf (vinduer rundt postene, strekene over det hvite),
  smultring (ringer rundt postene, med hull i postringen — `innover` dekker en del av den, i prosent av radien — og egen radius per post i `perPost`) og blinde strekk (belter over midten av
  strekkene), og en form (`slag: 'form'`, `lib/trykk/formmaske.ts`): kartet
  synes bare inne i et omriss — juletre, hjerte, stjerne eller en egen SVG
  (`omrissFraSvg`, lest med `lesSvg`, rastrert og slått sammen til én flate
  med `nivåkurver`, lagret normert i `Teknikkmaske.omriss`) — som plasseres og
  skaleres av seg selv rundt postene og strekkene (`plasserOmriss`, med et
  avstandsfelt), med `luft` og `større`. Den regnes i `tegnLøype` med rutenettet i `lib/korridor.ts`,
  huskes som filteret, og golfvinduer og korridorer i samme løype blir én
  åpning. «Dreining» og «Rundt kart» samme sted (`Trykkvalg.form`,
  `lib/trykk/dreining.ts`) gir kart uten nord: `løypetegning` tegner kartet,
  løypa og det som ligger på kartet, dreier hele tegnelista om midten av
  utsnittet (`dreidListe`), og legger så layouten som står på arket, rett
  oppå — så PDF, forhåndsvisning og bilder blir like uten at tegnerne vet om
  det. Hvert postnummer dreies for seg etter et lagret frø (`nummerfrø`), og
  sirkelen er et hvitt felt utenfor. Planen står i
  `docs/teknikktreningskart.md`.
  «Speilvendt kart» (`Kartform.speilet`) går samme vei: `dreidListe` speiler
  lista om midten før den dreier, og teksten settes leselig på den
  speilvendte plassen (motsatt justering). «Linje-O» står som et slag under
  «Maskering» (`slag: 'linje'`), selv om det ikke dekker noe: `tegnLøype`
  hopper over postringene og numrene, og strekene går uten kutt gjennom
  postene som én strek. Golf har egen radius per vindu (`perPost`, som
  smultring), `streker` (`utgang`: en kort strek ut av vinduet, `ingen`) og
  `forskyv` (vinduet flyttes mot forrige post, langs strekket inn, så det er
  mer kart i forkant av posten: `golfmidt` med `Golfpost.fra`, som
  `tegnLøype` regner ut; `golfkant` gir kanten langs strekket ut),
  og blinde strekk kan velges ut ett og ett (`Teknikkmaske.strekk`, nøklet på
  postene med `strekknøkkel`, aldri sammen med `annethvert`). Valgene for
  golf og blinde strekk står i `components/Maskevalg.tsx` (`Golfvalg`,
  `Blindevalg`), montert i Utskriftsmodus.
  **Karthusk** (`lib/trykk/karthusk.ts`, `KarthuskDialog`, «Karthusk-ark …»
  under «Treningskart») er løypa som én liten kartbit per strekk, i et
  rutenett på arket, til å klippe opp og henge på postene. Navnet er
  karthusk, ikke minne-O. Det er ikke en egen tegner: `karthusk(side, valg)`
  gir én `Sidevalg` per strekk og et `Samleark`, og motoren tegner dem som
  løyper på felles ark (`forhåndsvisArk`, `lagPdf`). `Sidevalg.strekk` gjør
  at `tegnLøype` bare tegner postene på strekket (numrene er de fra hele
  løypa), og `rute` gir merket i hjørnet og streken å klippe etter. Kartet
  synes bare i en ellipse rundt strekket: `Karthuskvalg.belte` er den minste
  bredden på midten i meter, et langt strekk får mer (`beltebredde`,
  `BELTEANDEL`), og `perStrekk` gir ett strekk sin egen (nøklet på postene,
  `Huskestrekk.nøkkel`). Åpningen er en korridor lagt inn i sida
  (`ellipsebelte`), så resten av biten er hvit og sparer toner. Bare det
  som ligger på kartet (`kartfaste`), er med; dreining, sirkel og speiling
  gjelder ikke. Valgene (ark, ruter, målestokk) huskes på enheten, ikke på
  arrangementet.
  Det runde kartet har valgbar diameter (`Kartform.diameter`, millimeter på
  arket; uten er den størst mulig, `sirkelradius`) og hel eller stiplet kant
  (`stiplet`). «Juster til løypa» legger hovedretningen til løypa langs den
  lengste sida av arket (`graderLangsLøypa`). Plass-sjekken i
  `utskriftsoppsett` kjenner ikke formen; `medKartform` legger den på etterpå
  (`sjekket` i Utskriftsmodus): løypepunktene flyttes dit de havner på arket
  (`medKartformen`) og holdes mot arket, eller mot sirkelen. Forhåndsvisningen
  melder formen til løypeleggeren (`onKartform`), som tegner den stiplede
  arkramma dreid og sirkelen i kartet (`formarkIKartet`).
  **Kartform** (F i Utskrift, `lib/kartform.ts`) er verktøyet for å la kartet
  synes bare inne i en form, uavhengig av treningskart: juletre, hjerte,
  stjerne, oval (`KARTFORMER`, de tre første fra `FORMER` i formmaske),
  omrisset i en SVG-fil, eller en form man tegner selv punkt for punkt
  («Tegn selv», med «Myke kanter»: `mykRing`). Formen er ikke et eget slag
  objekt: den er et hvitt felt utenfor et område (`hvittUtenfor`), merket
  med `Kartobjekt.kartform` (`layout-map-shape` i .ppen), så Purple Pen,
  kartet og PDF-en tegner den som et vanlig nøkkelhull. Merket gjør bare at
  størrelsen dras i boksen rundt formen — hjørnene holder forholdet (Shift
  slipper det), kantene endrer bare bredden eller høyden (`o|str|grep` i
  `medDrag`, `boksMedGrep`, `hullMedStørrelse`) — og at panelet viser bredde
  og høyde i millimeter (`Kartformmål`). «Dra i: Punktene» tar merket bort,
  og da har hvert punkt sin knott som i andre hvite felt. «Legg rundt løypa»
  bruker `plasserOmriss`. «Form» under «Maskering» i Treningskart er den
  eldre veien, som legger samme form rundt hver løype av seg selv.
  **Masker kartet** (M i Utskrift, id-en `maskering`, `lib/kurvemaske.ts`)
  er et område tegnet med bézierkurver, med alt utenfor hvitt. Et trykk gir et
  mykt punkt (håndtaket regnes av naboene, `håndtakFor`) eller et hjørne, og
  et drag drar ut håndtaket som i kartredigereren (`maskestrøk` i Loypelegger).
  Som en kartform er den et hvitt felt utenfor et område (`hvittUtenfor`), med
  kurven delt i rette stykker, så Purple Pen og tegnerne ikke trenger å vite om
  den. Ankerpunktene står i `Kartobjekt.kurve` (`layout-map-curve` i .ppen) i
  enhetsruta til hullet, så de følger med når `punkter` flyttes eller skaleres;
  les dem med `kurveIKartet` og skriv dem med `medKurve`, aldri hver for seg.
  Håndtakene står bare ved punktet som er valgt (`kurvevalg`), og
  `kartform` på den samme masken gir størrelsesboksen i stedet. En arkmal
  beholder formen, men ikke kurvepunktene.
  **Korridor** (`Kartobjekt.art === 'korridor'`, `lib/korridor.ts`) er et
  layoutverktøy i Utskrift (K): `punkter` er midtlinja og `bredder` bredden i
  hvert punkt, i kartets millimeter. Alt utenfor korridorene i løypa er
  hvitt. Midtlinja går som en myk kurve gjennom punktene (sentripetal
  Catmull–Rom, `midtlinje`), med mindre korridoren er `kantet`. Med
  `utenStrekk` tegnes ikke strekene mellom postene i løypa, og en korridor
  uten poster er nok til et ark (`omLøypa` regner den med). Kanten regnes ikke som parallelle linjer, men med et rutenett av
  avstanden til midtlinja (`korridorRinger`, marching squares), så svinger
  blir runde og kryssende korridorer én åpning; `hvittRundtKorridorer` gir
  ringene som fylles med partall-ulik i `tegnLøype` og i kartet (svakere der,
  så kartet under synes mens man tegner). Korridoren ligger på kartet
  (`kartfaste`), er ikke med i arkmaler, og gripes i midtlinja. «Strek langs
  kanten» i panelet (`linje` og `farge` på korridoren, med farge og tykkelse)
  tegner kanten av hele åpningen. Breddene dras
  i ↔-knottene på kanten (`o|bredde|i|side` i `medDrag`). I .ppen står den som
  en linje (`kind="line"`) med `layout-corridor-widths`, siden Purple Pen
  avviser slag den ikke kjenner.
  **Korridor på deler av løypa** (`Kartobjekt.belte`, `korridorfelt` i
  `lib/korridor.ts`): er alle korridorene i løypa merket med et belte
  (`bareBelter`), er det bare hvitt så langt ut fra kanten, og kartet synes
  ellers; én uten gjør alt utenfor hvitt, som før. «Fra» og «til» i
  verktøylinja (`Korridorstrekning`, `korridorMellom`) lager den fra post til
  post, med postene underveis inni. Det hvite slutter rett på tvers i endene,
  kartet synes alltid inne i postringene, og kantlinja går langs sidene fra
  ring til ring. `utenStrekk` gjelder da bare strekkene der korridoren når
  begge postene (`strekkErstattet`). Noe nytt som trenger det hvite eller
  kanten, skal bruke `korridorfelt` med ringene i løypa, i kartet og på arket.
  I .ppen `layout-corridor-belt`.
  **Innfelt kart** (N i Utskrift, `lib/innfelt.ts`,
  `lib/trykk/innfeltTegner.ts`) er mikroorientering: et område av kartet i
  større målestokk på det samme arket. Det er en ramme med et kartutsnitt
  (`Kartobjekt.innfelt`: midten av området og målestokken; spør med
  `erInnfelt`), så den snapper, flyttes og følger arket som layout ellers, og
  Purple Pen ser en ramme (`layout-inset-*`). Størrelsen på området følger av
  ramma og målestokken (`områdeboks`), og «område»-knotten i kartet flytter
  midten. Mikropostene (`mikroposter`: poster løypa både kommer til og går fra
  inne i området) står bare der, med mindre `allePoster` er satt; det regnes
  ut hver gang og lagres aldri på løypa. `løypetegning` tegner området ved å
  kalle seg selv (`innfeltOmriss`, bare layouten som ligger på kartet), og
  `leggInnfelt` legger det i tegnelista med egne fargenumre over løypetrykket
  og under resten av layouten, så PDF, forhåndsvisning og bilder blir like.
  Ringene er like store på arket som ellers (`Paatrykk.symbolmålestokk`).
  Det kan ha sitt eget kartinnhold (`innfelt.filter`, `Innfeltvalg`: kurvekart,
  gråtoner …), som da går foran det felles filteret og filterområdene; uten
  følger det kartet rundt. Ramma kan formes med kurver (`rammeform`): da har
  den `kurve`, de samme ankerpunktene som «Masker kartet», mens `punkter`
  fortsatt er hjørnene i boksen rundt. Spør alltid `rammeomriss` og
  `områdeomriss` om formen, aldri `punkter`. Når ramma endres med et hjørne eller
  et punkt, står kartet i den i ro på arket (`medKartetIRo`).
  Eksportene uten layouten på arket (trykket til Livelox, engangsløypene) har
  det ikke, og da står alle postene i kartet. Verktøyet står bak
  treningskart-bryteren, som «Korridor».
  **Skrapepensel** (S i Utskrift, `lib/pensel.ts`) er til forenklingskart:
  et drag i kartet skraper bort det hvite der kartet skal synes. Hvert strøk
  er en korridor med `pensel: true` (`kantet`, penselens bredde hele veien,
  `layout-corridor-brush` i .ppen), så det blir én åpning med korridorene og
  tegnes likt overalt; kartet viser ikke midtlinja eller punktknottene. Alt
  eller «Visk ut» visker: strøkene viskelæret går over, deles eller slettes
  (`viskUt`). Verktøyet står bak treningskart-bryteren, som «Korridor».
  Layouten følger arket: hvert objekt husker arket det er lagt ut på —
  målestokken og størrelsen (`Kartobjekt.målestokk` og `.ark`, `layout-scale`
  og `layout-sheet-*` i .ppen). Skrives løypa ut i en annen målestokk eller på
  et annet ark, forankres objektet i hjørnet eller kanten det står ved
  (`lib/layoutPaArket.ts`). Samme kartoppsett kan dermed brukes av løyper i
  ulik målestokk, og når flere løyper deler ark, legges hver løypes oppsett
  på feltet. Feltmalen («… felt (flere løyper per ark)») er laget for A5- og
  A6-felt. Malene med ramme og tittelfelt bygges av klubbprofilen
  (`standardoppsett(profil)` i `kartoppsettBibliotek.ts`, se «Klubbprofilen»).
  Et kartoppsett kan også ha `vinduer` (kartvinduer, f.eks. kartbyttemalen).
  Det velges under «Løyper per ark» → «Kartvinduer» (`Arkdeling`, der også
  «Én løype» og «Flere, i ruter» med 2–8 ruter står, `rutenett` i
  `utskriftsvalg.ts`; retningen på rutene følger det flest løyper får plass i,
  `retningFor`; ei rute står midt på løypa eller draget når arket i fila
  ville satt poster utenfor, og påtrykk for alle løypene teller ikke,
  `stårBedreMidtPåLøypa` og `utenFellesSymboler`): arket får
  én felles ramme og info, og hver løype eller del klippes til sitt vindu.
  Objekter med `vindu: n` tegnes med den løypa som står i vinduet
  (`arkMedVinduer`, `medArklayout` i `loypePdf.ts`). Løypenes egen layout
  er ikke med på et slikt ark, og oppsettet kan ikke legges på en løype —
  bortsett fra en postbeskrivelse løypa har fått satt ut, som da står der
  den er satt i stedet for oppsettets, og hvite felt som dekker terreng
  (`kartfaste`), som klippes til vinduet (`iKartvinduet`). Har
  vinduene ulik målestokk, får løypenavnet i hvert vindu målestokken bak.
  En løype kan likevel få et ark for seg mens de andre deler («Gi noen av
  løypene et eget ark» under «Løyper per ark», `Utskriftsvalg.egetArk`,
  `Sidevalg.egetArk`):
  `arkfordeling` i `utskriftsvalg.ts` sier hvilke løyper som står på hvilket
  ark, og PDF-en, bildene og forhåndsvisningen følger den; en slik løype har
  sitt eget ark og sin egen layout, ikke kartvinduene.
  Når løypene deler ark (med eller uten kartvinduer), viser
  forhåndsvisningen hele arket slik PDF-en blir (`forhåndsvisArk`,
  `løyperPåArk`, `arkTilLerret`); et trykk på et felt åpner løypa der.
  Med «Flytt kartet» dras kartet i et felt rett på arket, som står i ro
  (`begynnFeltdrag`): bare kartet og løypa glir, og layouten står i ro over
  (`arkILag` i arbeideren gir lagene, som `Forhåndsvisning.lag`). Et todelt valg i linja over, «Hele arket» |
  løypenavnet, viser i stedet feltet til løypa alene, med kartet rundt.

**Startsida** (`ImportView`, `lib/startliste.ts`) deler arrangementene
etter hva de er og når de er, ikke etter hvor de ligger: «Dine arrangementer»
har det enheten har og det som bare ligger på serveren i én liste, i «Denne
uka» (i dag og seks dager fram), «Kommende», «Tidligere» (per år i en
`details` når de er mange, `ÅR_FRA`) og «Kart uten løp». Slaget
(`Startslag`: løp, trening, kart) leses av trinnene (`erTreningstrinn` i
`lib/trinnoppsett.ts`, det steget «Løpet» i oppsettveiviseren setter), og
serveren merker treningene med `MittArrangement.trening` etter
trinnoppsettet laget deler. Med mange arrangementer (`VERKTØY_FRA`) står
valget «Alle · Løp · Treninger · Kart» (husket på enheten,
`startside.filter`) og søket over lista. Arrangementer i samme **serie**
(`lib/serie.ts`, `StoredEvent.serie`, satt under «Serie» i «Navn og dato»)
samles til ett kort (`samleSerier`) med datoen til det neste i serien, og
et trykk legger dem ut under kortet. Serien er bare et navn, uten egen liste
på serveren, og deles med laget som modulene (`serieUsendt`, `synkSerie`,
feltet `serie`, retten `løyper`). Noe nytt som skal sile eller ordne
lista, hører til i `lib/startliste.ts`.

**Treningsbiblioteket** (`lib/bibliotek.ts`, `ruter/bibliotek.ts`,
`Treningsbibliotek.tsx` på startsida) er klokkeløp verten har lagt ut for
klubben, uten dato: «Legg i treningsbiblioteket» under løpet i
`KlokkelopDialog` (`Bibliotekfelt`, `bibliotek` i PATCH, `Klokkeløp.bibliotek`
med beskrivelsen, `lagtUt` og en valgfri sluttdato `til`). Et løp der
utløper ikke før `til` (`iBiblioteket`, `erÅpent`, i `åpentMedKode`;
etter den er det borte fra lista og rutene), settes til ikke offentlig når det legges ut, og kartet og
sporene vises fra `lagtUt` (`visesFra`). Alle som er logget inn (bruker
eller felles passord, ikke gjester), får lista (`GET /api/bibliotek`) uten
tilgang til arrangementet, og løypene bare som løypebildet: `GET
/api/bibliotek/:lopskode/loyper/<id>.jpg` og utskriftssida
`/bibliotek/<kode>/<løype>` (arket i millimeter fra 300 dpi, `arkMm`).
Biblioteket er bare for klubben; noe nytt der skal ikke gi ut mer av
arrangementet enn løypebildene.

**Hjelp og veiledninger** (`lib/hjelp.ts`, `components/Hjelp.tsx`). Det står
**alltid** en hjelpeknapp («?», `hjelpeknapp` i App) ytterst i toppbaren —
på startsida og i hvert område. Den åpner `HjelpDialog` med området brukeren
står i: først «Dette kan du gjøre her» for skjermbildet (`SKJERMHJELP`: hva
man vil få til, og hvor man trykker), med knapper til veiledningene for
området, så alle veiledningene. På
telefon, i et arrangement, er den flisa «Hjelp» under «Mer»; startsida har «?».
Hver veiledning er en rekke steg, og et steg med `mål` (en CSS-velger, helst
`data-omvisning="…"`) kan vises som en omvisning som lyser opp det steget
handler om. Startsida (`ImportView`, `Velkomst`) spør først hvilke moduler den nye
trenger (eller om hen skal bli med i et delt løp) og fører til skjemaet for
det, og viser så gangen i et løp i samme rekkefølge som fanene. Den ber bare
om bakgrunnskartet; en løypefil fra Purple Pen eller OCAD er et valg man åpner.

**Hjelpen er en del av funksjonen, ikke noe som kommer etterpå.** Når en ny
funksjon bygges, eller en eksisterende endres, skal hjelpen oppdateres i samme
commit:

- Ny funksjon brukeren gjør noe med → en rad i `SKJERMHJELP` for området
  (hva + hvordan, med navnene slik de står i appen), og et steg i
  veiledningen for området om den trenger mer enn én setning.
- Nytt navn på en fane, knapp, rad eller dialog → søk etter det gamle navnet
  i `lib/hjelp.ts` og rett det. Flyttes noe, rettes «hvordan» og `mål`.
- Nytt skjermbilde eller område → en oppføring i `SKJERMHJELP` (testen i
  `Hjelp.test.tsx` krever det for hvert område) og en «?» i toppbaren.
- Et verktøy i en redigerer → navn, hurtigtast og en setning i `VERKTØY`
  (verktøytipset) og `HURTIGTASTER` (det «?» på tastaturet viser).
- Funksjoner som står for seg i et panel (som «Slik retter du kartet» i
  kartredigereren) kan ha en kort forklaring der de står, men den skal ikke
  erstatte raden i `SKJERMHJELP`.

Når en ny funksjon skal inn: legg den i området den hører til, ikke i en ny
knapp i toppbaren eller en ny fane i Innstillinger. En innstilling skal ha ett
hjem; andre steder viser verdien og lenker dit.

### Framtidige mål som områdene skal ha plass til

- **Endre fargene i OCAD-kartet.** Første trinn er bygget, i utskriftsmodusen,
  som åpnes fra Utskrift («Kartets farger», `Kartfarger.tsx`): en glider
  for styrken til hver farge i fargetabellen, og et trykk på fargen åpner
  CMYK-sammensetningen. Justeringen gjelder bare utskriften, lagres på
  arrangementet (`StoredEvent.kartfarger`, `lib/fargejustering.ts`), ikke i
  kartfila, og legges på i `medFargejustering` i `ocadTegner.ts`, så
  forhåndsvisningen og PDF-en er like. Den deles med laget gjennom serveren
  som kartopplysningene (`kartfargerUsendt`, `synkKartfarger` i
  `lib/deltarrangement.ts`), og kan eksporteres og importeres som en liten
  JSON-fil (`fargefil`/`lesFargefil`) til et annet arrangement med samme kart.
  Den gjelder ikke kartvisningen eller klokka. Øverst velges hvilke farger
  som gjelder: kartfilas egne, et importert oppsett eller et eget
  (`Fargeoppsett`, `StoredEvent.kartfargeoppsett`, bare på enheten). Et
  importert oppsett endres aldri; justeres fargene fra det eller fra
  kartfilas farger, blir det et nytt eget oppsett (`medJustertOppsett`), og
  farger som ikke står i noe oppsett, tas vare på før et annet velges
  (`medUlagret`). **Klubbens fargeoppsett** (`lib/klubbfarger.ts`,
  `server/src/klubbfarger.ts`, `/api/klubbfarger`) er oppsett klubben har
  lagret på tjenesten, typisk ett per skriver: alle innloggede (ikke gjester)
  ser dem, en administrator (rollen, som kartarkivet) lagrer dem fra «Del med
  klubben …» i Kartets farger og gir nytt navn eller tar dem bort der. Appen
  husker lista på enheten (`useKlubbensFarger` i `lib/klubbensFarger.ts`), og
  de står i velgeren som `kilde: 'klubb'`, men lagres aldri på arrangementet.
  Et oppsett kan være anbefalt for kart i kartarkivet (`Klubbfargeoppsett.kart`,
  valgt under «Fargeoppsett til utskriften» i skjemaet for kartet, og gitt ut
  som `Arkivkart.fargeoppsett`); en kartversjon fra kartarkivet husker kartet
  (`MapRevision.arkivkart`, arvet av versjoner fra kartredigereren og delt med
  laget med versjonen), og da står de anbefalte først.
- **Pre-klippet lettvekts visningsformat for telefon i felt.** Når et stort
  OCAD-kart (f.eks. 20 MB) er avgrenset med `kartkropp`, kunne serveren levert
  et eget klippet visningsformat til telefoner med dårlig dekning, mens selve
  `.ocd`-fila forblir helt urørt for redigering og eksport. Det haster ikke:
  enheten husker det ferdige kartet, og fila sendes komprimert, så det som er
  igjen å vinne, er den første nedlastingen (målt i «Ferdige kart på enheten» i
  `docs/teknisk.md`).
- **Redigere bakgrunnskartet (OCAD-fila) i appen**, med funksjonaliteten i
  OpenOrienteering Mapper som utgangspunkt. Hører til i Kart. Første trinn er
  bygget: velge, flytte, slette, bytte symbol, flytte/legge til/fjerne punkter
  og tegne nye punkt, linjer og flater, med rette stykker eller buer («Buer»
  i verktøyraden: som i OCAD holdes musa nede der punktet skal stå, og dras
  ut i retningen kurven skal ha gjennom det; et trykk uten drag er et hjørne.
  Håndtakene blir kontrollpunkter i `medBuer`). Verktøyraden har også «Punkt» (griper enkeltpunkter
  i et hvilket som helst objekt, uten å flytte objektet), «Klipp» (deler en
  linje, eller en flate med et rett snitt mellom to steder på kanten) og
  «Bytt symbol» (objektene som trykkes på, får symbolet som er valgt i
  lista). Det valgte objektet kan dupliseres, og en linje kan snus og slås
  sammen med en annen. Et punktsymbol dreies i panelet, og en flate får hull
  med «Lag hull» (tegnes som en flate, lagres som en ring med `Y_HULL`).
  «Velg flere» eller Shift legger til og tar ut objekter og trekker en ramme
  rundt dem; flere valgte kan flyttes, slettes, dupliseres og få nytt symbol
  samlet. «Flytt» (T) griper hele objekter hvor som helst, også inne i en
  flate, og «Roter» (R) dreier de valgte om midten av dem (`dreidOm`, Shift
  gir 15°-steg; punkter, tekst og flater får vinkelen lagt til, så symbolet og
  mønsteret følger med). Q gir linjer og flater rette vinkler (`rettvinklet`:
  hovedretningen veid med lengden, hvert stykke vannrett eller loddrett på
  den, buer rettes ut). Geometrien ligger i `lib/kartobjekt.ts`. Gjenstår
  blant annet tekst.

Følger for det som bygges nå:

- Kart-området skal kunne vokse til en fullverdig redigerer, slik Løyper er
  det. Hvert område må derfor kunne ha sin egen verktøylinje, sitt eget
  sidepanel og sin egen angre-historikk — ikke bare en liste med dialoger.
- Kartet får da utkast og versjoner på samme måte som løypene. Hold
  versjonsmodellen felles for kart og løyper framfor å lage en til.
- Farger og symboler bør leses og tegnes gjennom ett felles lag
  (`src/lib/trykk/ocadTegner.ts` tegner OCAD-kartet i dag), slik at en
  fargeendring virker likt i kartvisningen, forhåndsvisningen og PDF-en.
