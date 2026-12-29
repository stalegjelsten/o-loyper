# O-løyper: teknisk dokumentasjon

Hvordan appen og serveren er bygget, og hvorfor. For å ta appen i bruk, se
[README](../README.md); for å utvikle på den, også [CLAUDE.md](../CLAUDE.md),
som beskriver arbeidsområdene og reglene for grensesnittet.

## Kom i gang

```sh
npm install
npm run dev        # utvikling
npm run build      # produksjonsbygg til dist/
npm run preview -- --host   # server bygget på lokalnettet
npm run icons      # bygger app-ikonet på nytt (krever rsvg-convert)
npm test           # kjør testene én gang
npm run typecheck  # typesjekk både appen og testene
```

Appen serveres over HTTPS også lokalt. Det er ikke pynt: nettleseren gir
hverken GPS-posisjon eller offline-støtte uten en sikker kontekst, og på en
LAN-adresse betyr det HTTPS. Sertifikatet er selvsignert, så nettleseren vil
advare første gang.

Skal serveren kjøres — `npm run server`, `docker compose up` — må passordet til
tjenesten være satt i en `.env`-fil først. Se **Passordet** under `Serveren`.

## Publisering

Appen bor på et eget underdomene, for eksempel `https://loyper.klubb.no`,
slik at alt kan ligge i rota. Det er grunnen til at `start_url`,
`scope` og ikonstiene i manifestet er absolutte `/`-stier: en app som deler
domene med noe annet måtte hatt `base` satt i `vite.config.ts` i tillegg.

`npm run build` gir en ren mappe med statiske filer i `dist/`, som kan legges på
hvilken som helst statisk vert. Tre ting må stemme:

- **HTTPS.** Uten sikker kontekst gir nettleseren hverken GPS-posisjon eller
  service worker, og appen mister både kartposisjon og offline-støtte.
- **`index.html` for ukjente adresser.** Appen har ingen ruter i dag, men
  service workeren serverer app-skallet fra cache, og verten bør gjøre det
  samme. Unntaket er `assets/`: en fil som ikke finnes der, er fra en eldre
  versjon og skal gi 404, ikke `index.html`.
- **Ingen cache på `index.html`.** Filnavnene til skript og stilark får ny hash
  ved hver bygging. Ligger `index.html` lenge i en mellomtjener, kan den peke på
  filer som ikke finnes lenger, og appen blir blank uten feilmelding.
  Ressursene med hash i navnet kan derimot caches så lenge man vil.

Inneholder adressen `ø`, `æ` eller `å`, blir den punycode i DNS og
sertifikater (`løyper.klubb.no` er `xn--lyper-vua.klubb.no`); nettleseren
viser den lesbare formen. Lenker som skrives av for hånd, bør derfor helst
kopieres framfor å tastes.

### Ny versjon på enhetene

Service workeren serverer appen fra lageret på enheten, så en ny versjon tas i
bruk ved at sida lastes på nytt. Det skjer før appen åpner noe
(`klarTilStart` i `src/lib/oppdatering.ts`): etterpå ville kartet blitt lest to
ganger, og en iPhone spør om posisjonen igjen etter hver sidelasting. Oppslaget får
høyst 1,5 sekunder og nedlastingen 8; uten svar starter appen med det den har.
En versjon som blir ferdig senere, venter til neste oppstart, eller til appen
hentes fram etter minst ti minutter i bakgrunnen.

En app som står åpen, laster seg på nytt når en annen fane tar i bruk den nye
versjonen. Får den ikke det med seg, som når telefonen sov, mangler filene den
ber om. Da ser `lib/nyversjon.ts` etter en ny versjon og laster appen på nytt,
én gang per versjon. Uten dekning, eller når versjonen er den samme, vises
feilen som før.

## Ikonet

App-ikonet er løypepåtrykket fra kartnormen — startpost, to poster og strekkene
mellom dem — i hvitt på magenta. `scripts/build-icons.mjs` er eneste kilde til
geometrien og skriver både `public/icon.svg` og PNG-utgavene. Maskable-utgaven
får motivet skalert ned så det holder seg innenfor sikkerhetssonen Android
klipper til, ofte en sirkel. Utdataene er sjekket inn, så skriptet trengs bare
når motivet endres.

## Filformater

Løyper kan komme fra to steder, og appen kjenner dem igjen på innholdet:

- **Purple Pen** (`.ppen`) — XML med poster, løyper og postbeskrivelser.
- **OCAD-løypefil** (`.ocd`) — poster ligger som kartobjekter med postkode og
  beskrivelse i objektstrengen, løypene som parameterstrenger. Løypa heter det
  ledeteksten i strengen sier, eller klassene som går den. `m` i løypestrengen
  er en merket del av løypa (`… c100 mT1 fM1`) og viser til et linjeobjekt
  mellom posten før og posten etter; den festes på det strekket i hver løype
  som viser til den. Beskrivelsene leses som 2024-nummerering, slik OCAD
  skriver dem i dag. Bare en fil som har plasseringen i gruppe 11 eller
  tilleggsopplysningene i gruppe 12, regnes som nummerert etter 2004 og løftes.

Bakgrunnskartet er alltid en OCAD-fil. Den parses i en web worker og klippes
til løypeområdet med 500 meters margin — et fullt orienteringskart er gjerne
mange ganger større enn løypene, og resten koster bare minne.

Klippingen skjer i to steg. Først siles kartobjektene på omsluttende boks: det
som er helt utenfor er ikke verdt å bygge om til GeoJSON i det hele tatt, og der
ligger gevinsten i minne. Deretter kuttes geometrien ved kanten av området. Uten
det andre steget beholdes objektene hele, og en høydekurve som bare berører
løypeområdet kan strekke seg kilometervis videre — kartet får en frynsete rand
av linjer som ender i ingenting, og utstrekningen måtte settes til boksen framfor
til dataene. Kuttingen er billig i forhold: et helt klubbkart klippet til et
løypeområde tar rundt et tiendedels sekund, og gir samtidig en tredjedel mindre
kartdata å tegne.

Å gjøre klippingen på en tjener ville ikke hjulpet. Kartfila lastes opp fra
telefonen og lever i nettleserens egen base; ingen tjener ser den i dag, og
delingen mot laget går bare på poststatus. En omvei via nett ville kostet mer
enn de hundre millisekundene den sparer — og ville ikke virket der appen faktisk
brukes, uten dekning.

## Strekkene mellom postene

Et strekk er ikke alltid den rette linja mellom to ringer. Løypeleggeren kan ha
lagt inn en knekk for å styre linja utenom et forbudt område, og deler av
strekket kan være merket i terrenget. Begge deler må vises slik de er tegnet: en
knekk som ikke vises, legger linja over terreng ingen skal inn i, og en merking
som ikke vises, ser ut som et fritt veivalg — mens det i praksis er en snitsel
noen må ut og henge opp. Merket del tegnes stiplet, 2,0 mm strek og 0,5 mm
mellomrom, i samme tykkelse som linja ellers.

De to formatene forteller det på hver sin måte. Purple Pen har et `<leg>` for
strekk som har noe ved seg — knekkpunktene i `<bends>`, merkingen i `<flagging>`
med `all`, `beginning-part` eller `end-part`, og punktet der en delvis merking
slutter. Strekk uten knekk og merking står ikke i fila i det hele tatt.

OCAD tegner i stedet én forbindelseslinje per løype og strekk, som et vanlig
linjeobjekt med løypa og de to postkodene i objektstrengen (`6  fS1  t31`). Har
linja mer enn to punkter, er de mellom knekkpunkter. Endepunktene bruker appen
ikke: de er OCADs innkorting mot postringene, og posten kan være flyttet siden.
Det samme postparet kan ha ulik knekk i to løyper, så strekkene slås opp per
løype. Merket løype kjennes igjen på hva symbolet er brukt til (`csObjType` 3),
ikke på symbolnummeret — OCAD har flyttet nummeret mellom symbolsettene, og i
eldre filer er 705 merket løype mens det i nyere er forbindelseslinja. Er
merkinga tegnet som en fri strek uten postene i objektstrengen, kobles den til
strekket ut fra hvor den begynner og slutter.

Løypelengden måles langs linja slik den er tegnet, altså om knekkene, eller langs
korteste lovlige vei når løypa er satt til det (se under).

### Lengde, veivalg og stigning

Et strekk har to slags veier ved siden av streken: **veivalgene** A, B, C …, som
løypeleggeren vurderer strekket etter, og den **korteste lovlige veien**, som
regnes av kartet.
IOF måler lengden som rett linje «deviating for, and only for, physically
impassable obstructions (high fences, lakes, impassable cliffs etc.),
prohibited areas and marked routes» (16.3), og stigningen «along the shortest
sensible route» (16.4). Derfor går lengden langs den lovlige veien når løypa er
satt til det (`Course.lengdemåling`), og stigningen langs det beste av
veivalgene: det løypeleggeren har merket, ellers det korteste (`besteValg`).

Begge er lagret som knekkpunkter på postparet (`EventData.veivalg`,
`lib/veivalg.ts`), ikke per løype, så løyper som deler et strekk, deler veien. Har
en løype egne forbudte områder, får den sin egen lovlige vei (`courseId`). I .ppen
står de på `<leg>`, og Purple Pen leser forbi dem:

| Attributt | Innhold |
| --- | --- |
| `layout-route-choices` | «løype=valg;valg», skilt med `\|`. Tom løype gjelder alle. Et valg er «slag:grunnlag:via:punkter»; slaget er `r` (rett mellom punktene), `a` (foreslått av appen) og `b` (det beste). Uten valg bak `=` er alle tatt bort |
| `layout-rejected-routes` | Forslagene løypeleggeren har avvist, som over, men bare «via:punkter» |
| `layout-best-route` | Det ene veivalget fra før det kunne være flere. Leses, men skrives ikke |
| `layout-legal-route` | «løype:grunnlag:slag:punkter», skilt med `;`. Tom løype gjelder alle; slaget er `n` (ingen vei) eller `h` (tegnet for hånd) |
| `layout-length` på `<course>` | `legal` eller `straight`; mangler det, er det langs strekene |
| `layout-climb` på `<course>` | «meter:grunnlag» når stigningen i `climb` er regnet av appen |

`grunnlag` sier hva veien er regnet av: kartversjonen (`kartmerke`) og versjonen av
reglene (`REGLER`) foran punktumet, og bak det et merke for postene, merkingen og
påtrykket i nærheten. Er det bakerste endret, regnes veien på nytt av seg selv mens
løypa legges. Er bare kartet eller reglene nye, spør appen først, så lengden aldri
endrer seg uten at noen har rørt løypa.
Flyttes en post uten at veien regnes på nytt, som i felt, følger enden av den med.
Alt som måler et strekk, går gjennom `strekkmål` (`lib/strekkmal.ts`), så
postbeskrivelsen, `$(CourseLength)`, dragene, delene, kuttingene, variantene, IOF
XML og klokkeløpene har den samme lengden, også på en enhet som ikke har regnet
den. En OCAD-løypefil har ikke plass til noe av dette, og gjøres om til Purple Pen
når det tas i bruk.

**Korteste lovlige vei** regnes i en egen arbeider (`lib/veivalg.worker.ts`):

1. `lib/passerbarhet.ts` sier for hvert symbol om det er et hinder, en vei
   gjennom et hinder, eller ingen av delene. Navnet går foran nummeret, siden
   norske kart nummererer ulikt; uten et navn som sier noe, avgjør nummeret i
   ISOM 2000/ISSOM 2007 eller ISOM 2017-2/ISSprOM 2019-2. Bare det som ikke kan
   eller får passeres, er et hinder. Kamp og myr er lovlig.
2. `lib/hinderkart.ts` tegner hindrene rundt strekket inn i ruter på 0,1 mm, i
   samme rekkefølge som fargene ligger på kartet: en vei tegnet over vannet er
   ei bru, et overbygg oppå huset en passasje. Murer og gjerder åpnes bare av et
   kryssingspunkt. Så kommer påtrykket i løypa. Blankt papir utenfor kartet er
   stengt (`lib/kartdekning.ts`). En undergang åpner ingenting: den er en
   forbindelse under det som er tegnet, fra munning til munning (`Hopp` i
   `rutesok.ts`), med flere baner side om side når den er bred. Munningen er den
   første åpne ruta utenfor portalmuren, siden strekene ofte slutter midt i den.
3. `lib/rutesok.ts` søker med Lazy Theta*, og strammer veien. Alt innenfor en
   halv rute fra en strek er stengt, og veien går bare gjennom ruter som deler
   en side, så en tynn mur aldri lekker, mens en åpning på 0,25 mm er nok.
   Vinduet vokser til det rommer alle veier som kunne vært kortere.

Kartet viser det øverste planet. Er en undergang ikke tegnet med tunnelsymbolet,
finnes den ikke for appen, og derfor kan den lovlige veien også tegnes for hånd.
Et forbudt område over veien stenger undergangen bare når det dekker en munning.
Et kryss for forbudt rute er bare et punkt, og stenger ingenting. Et farlig
område regnes som stengt.

Sida av posten (kolonne G) avgjør hvor løperen står når posten er tegnet på et
hinder. Retningen er den hjørnet peker, så ved et innvendig hjørne (12.4) står
løperen på motsatt side.

**Veivalgene** (`lib/veiforslag.ts`) søkes i de samme rutene av hindre, i den
samme arbeideren, men med underlaget: `underlag` i `lib/passerbarhet.ts` sier hva
løperen har under føttene, og `UNDERLAG` hvor lang en meter er på det mot en meter
på asfalt. Hardt går foran sti, sti foran gult, gult foran hvitt og hvitt foran
grønt. Tallene er anslag, og brukes bare til å finne veiene: lengdene som vises,
er ekte meter, og den lovlige veien bryr seg ikke om underlaget.

1. `lib/lopesok.ts` søker fra rute til rute i seksten retninger, siden en vei som
   følger en sti, ikke er rette stykker fra hjørne til hjørne. Så rettes veien ut
   der det ikke koster mer, og strammes uten å flytte den til en annen side av et
   hinder (`stramGjennom`).
2. Et veivalg er **punktene det går innom** (`Veialternativ.via`), ikke streken.
   `finnVeiGjennom` finner resten, også på nytt når en post flyttes. Punktet kan gi
   etter 10 m når veien strammes, så et trykk midt i smuget ikke gir en knekk der.
3. Forslagene (`finnVeiforslag`): kartet utforskes fra begge postene, så hver rute
   vet hva den beste veien gjennom den koster. Rutene der veien fra den ene posten
   går rett inn i veien til den andre, ligger på en vei som ikke kan bli bedre
   uten å gå på en annen side av noe. De beste som er ulike nok, blir forslag. De
   som skiller lag i den første tredelen, velges først, siden det er det valget
   løperen tar ut fra posten; en som skiller lag senere, må være helt ulik etterpå
   og omtrent like god. Ingenting over 15 % (og 8 m) lengre er med.

Forslagene ligger bare i kroken `useVeivalgene` (`components/veivalgene.ts`) til
løypeleggeren rører dem eller velger «Behold alle forslagene»: ellers ble løypa
endret, og en OCAD-løypefil gjort om, bare av å se på den. Kroken regner én ting om
gangen og velger det neste ut fra hvordan løypa er da, så lengdene følger en post
som dras uten at gamle plasser hoper seg opp. Mens noe dras, regnes de samme
veiene om; nye forslag kommer når det slippes, og beholder da bokstaven når veien
er den samme (`iSammeRekkefølge`). Et forslag som er avvist med krysset, lagres for seg
(`Veivalg.avvist`) og siles bort når forslagene vises (`utenAvviste`), så de andre
på strekket fortsatt bare er forslag. Et rutevindu huskes (`henterNett`), siden det
å tegne kartet inn i det er det meste av arbeidet. På et kart som er et bilde,
tegnes veivalgene rett mellom punktene.

Løypeleggeren skal kunne se etter at lengden er riktig. I Løyper tegnes derfor
veiene lengden er målt langs, i kartet (`lengdevei-…` i `veivalgstreker`), og
`strekklengder` gir lista «Per strekk» med luftlinja ved siden av. Begge leser det
samme som lengden: den lagrede veien og `strekkmål`, aldri et søk som er på vei.
Med «Velg» velger et trykk på en slik vei strekket i verktøyet «Veivalg», med
«Lovlig vei» valgt (`lengdeveiVed`), og først da kan den dras i, som postene: en panorering som
begynner på streken, skal ikke flytte noe. Et drag hvor som helst i den valgte
veien gir den et punkt der (`veistrøk`). Veien appen fant, vises med færre punkter
når den skal rettes (`grovere`, 0,2 mm), og blir løypeleggerens egen (`egen`) ved
den første endringen.

Regnet mot en uavhengig kontroll (hindrene tegnet av utskriftsmotoren, og veien
funnet med en bølgefront i ruter på 0,05 mm) var alle de 205 strekkene i fire
ekte løp innenfor 3 %, og summene innenfor 1 %.

Purple Pen hopper over attributtene våre og måler langs strekene. Fila som lastes
ned, får derfor den lovlige lengden i Purple Pens eget felt (`course-length`,
`lib/ppenLengde.ts`).

**Stigningen** (`lib/stigning.ts`) leses av Kartverkets høydemodell, den samme som
gir relieffet (`hentDtm` i `lib/trykk/relieff.ts`), i et rektangel rundt løypa. En
stigning teller først når den er over 1 m, og det telles over hele løypa i den
rekkefølgen den løpes: uten terskelen ville ujevnhetene i modellen gitt langt for
mye, og telte man strekk for strekk, ville slake bakker blitt borte. Summen
fordeles på strekkene etterpå. Tallet rundes til nærmeste 5 m. Et tall noen har
skrevet, byttes bare når brukeren ber om det.

### Merket løype, kryssingspunkt og påtrykk i løypeleggeren

I løypeleggeren merkes et strekk med verktøyet *Merket løype* (N): hele
strekket, et stykke ut fra posten eller et stykke inn mot den. Der bare en del
er merket, blir stedet merkinga begynner eller slutter en knekk i strekket —
slik Purple Pen lagrer det (`<flagging kind x y>`). Et obligatorisk
kryssingspunkt (X) settes inn i løypa som en egen posttype, på tvers av veien
løperen kommer, og kan dreies etterpå. Drikke, førstehjelp, valgfritt
kryssingspunkt, kryss for forbudt rute (O) og grense som ikke skal krysses (U)
legges på kartet uten å være med i løypa.

Postbeskrivelsen lages av strekkene, ikke for hånd (se `lib/merking.ts`):
målraden oppgir alltid meterne fra siste post og om veien er merket hele veien
(16.1), fra innløpet (16.2) eller ikke (16.3), og en post løypa er merket videre
fra, får en egen rad under seg (15.1 eller 15.2) med lengden på merkinga.
Kryssingspunktet har raden 15.3. Merkinga på strekket inn til mål og målsymbolet
følger hverandre. Avstandene rundes til ti meter, fem på de korte.

## Framdriften på en post

En post går gjennom åtte trinn, og de er arbeidet et arrangement faktisk består
av — gjort av ulike folk:

1. **Planlagt** — posten står i løypefila, og ingen har vært på stedet ennå.
2. **Sjekket** — noen har vært på postplassen og sett at den holder: at detaljen
   finnes, at den er den beskrivelsen sier, og at det går an å henge en enhet
   der.
3. **Merket** — snitslinga eller merkinga fram til posten er satt opp.
4. **Merke kontrollert** — en annen enn den som merket har gått strekket og sett
   at merkinga henger og fører dit den skal.
5. **Satt ut** — enheten henger i skogen. Her festes GPS-posisjonen enheten sto
   på, som dokumentasjon på hvor avkryssingen ble gjort.
6. **Post kontrollert** — en annen enn den som satte ut har vært innom og sett at
   koden og stedet stemmer. Hele poenget med en kontrollrunde er at det er noen
   andre som ser.
7. **Prøveløpt** — en prøveløper har funnet posten fra løypa, ikke fra en liste
   med koordinater. Det er den siste sjekken, og den eneste som fanger posten
   som står helt riktig, men bak et stup ingen kommer opp.
8. **Hentet inn** — enheten er tatt ned igjen etter løpet. Det er det ene
   trinnet som skjer *etter* at løpet er over, og det eneste som betyr at posten
   ikke lenger står i skogen.

**Problem** står utenfor rekken. Det er ikke et trinn på veien, men en beskjed om
at noe må ordnes, og en post med problem regnes ikke som satt ut uansett hvor
langt den var kommet.

Rekkefølgen ligger ett sted, `STEG` i `lib/status.ts`, og lister, knapper og
opptellinger leser den derfra. Postpanelet viser hele stigen som en rad små
knapper, med det trinnet posten står på markert, og under den den store knappen
som tar ett trinn videre. Raden gjør to ting den store knappen ikke gjør: den
viser hvor langt posten er kommet uten at man må lese en setning, og den lar den
som har gjort både sjekk og merking i samme slengen si det med ett trykk.
Å angre går ett trinn, ikke helt til start — den som har prøveløpt en post og ser
at kontrollen ikke var gjort, skal ikke måtte krysse av posten som utsatt på nytt
for å rette det.

### Trinn arrangementet ikke har

Ikke alle løp har alt arbeidet. Et sprintløp der postene settes ut samme morgen
har ingen merking å sette opp, og et løp uten prøveløper har ingen prøveløping —
og hvert trinn som ikke skal skje er et trykk til på hver eneste post for dem som
er i skogen. Derfor velges trinnene per arrangement, under **Tilpass trinn** i
postlista. Stigen går da rett fra trinnet før til trinnet etter.

To trinn kan ikke slås av: **planlagt**, som er der posten står før noen har rørt
den, og **satt ut**, som er spørsmålet appen finnes for å svare på.

Poster som allerede står på et trinn som slås av, blir stående og synlige — de
skal være å finne, ikke bare telles. Stigen finner nærmeste aktive trinn både
fram og tilbake, så en slik post har alltid en vei videre.

Valget gjelder arrangementet på den enheten det gjøres på. Statusene i seg selv
deles som før; en telefon i laget som har flere trinn på, kan altså sette en
status ingen andre kan sette, og den vises da med sitt eget navn hos de andre.

### Trinnet som kom til etterpå

**Hentet inn** er det eneste trinnet som skjer etter at løpet er over, og det
eneste som er et unntak i rekka. Stigen måler ellers hvor langt fram arbeidet er
kommet, og `erUtsatt` svarer sant fra utsettingen og oppover — men en post som er
hentet inn står ikke i skogen lenger. Uten unntaket ville opptellingen sagt «40 av
40 satt ut» om et løp der alt var ryddet, og det er det motsatte av sant.

Trinnet kom til etter at arrangementer begynte å lagre sitt eget valg av trinn, og
det tvang fram en regel til. `undefined` betyr «ikke bestemt», og har til nå
betydd hele stigen — men den regelen ble skrevet da stigen var ferdig. Innhentingen
ville ellers dukket opp av seg selv på hvert eneste eldre arrangement, som et
trinn til å trykke seg forbi på hver post, uten at noen hadde bedt om det. Derfor
står `NYE_STEG` i `lib/status.ts`: trinn som er kommet til etterpå, og som et
arrangement uten eget valg ikke får. Nye arrangementer skriver ned hele stigen
ved opprettelsen, se `createEvent` i `lib/db.ts`, så regelen gjelder bare det som
alt lå i basen.

### Hvem som har ansvar for hva

Et lite løp fordeler ingenting: den som er ute tar postene i den rekkefølgen som
passer. Et større løp gjør det motsatte — «du tar nordre del, Jens prøveløper
A-løypa» — og da lever fordelingen i en meldingstråd, der den ikke er til å slå
opp i når man står i skogen og lurer på om post 34 var ens egen.

**Tildelingen går på trinn, ikke på post.** Det er slik arbeidet faktisk fordeles:
prøveløperen får prøveløping på åtte poster, ikke åtte poster i sin helhet, og den
som henter inn er sjelden den som satte ut. En tildeling per post ville tvunget de
tre-fire rollene på en post inn i ett navn.

**Ingenting er obligatorisk.** En post uten tildeling er en post hvem som helst
kan ta, og det er den vanlige tilstanden. Tildelingen markerer og filtrerer; den
sperrer aldri, og appen spør aldri om den. På et løp der ingenting er fordelt, er
den nesten usynlig: postpanelet sier én linje om at ingen har fått posten, og
filteret i lista vises ikke i det hele tatt.

Feltet er `tildelt` på statusen, nøklet på trinn — speilbildet av `utført`, som
sier hvem som *gjorde* noe. Begge ligger i `payload`, så de når fram til laget
uten at serveren trenger å vite om dem.

#### Postene som venter på deg

Et trinn er ditt så lenge det **gjenstår**. Prøveløperen som har prøveløpt post 31
skal se sju igjen, ikke åtte — ellers måtte hen holde regnskapet i hodet, som er
nettopp det tildelingen skulle spare hen for. Selve tildelingen slettes ikke når
trinnet gjøres: «hvem hadde ansvaret» er et spørsmål som overlever at arbeidet er
utført, og det står fortsatt i postoversikten.

Lista får en **Mine (N)**-knapp når du har fått noe, og bare da. Den filtrerer, og
framdriftssøylene regner da av det som vises — «1 av 1», ikke «1 av 40». Filteret
slår seg av av seg selv når det ikke er noe igjen: ellers ville prøveløperen som
ble ferdig med den siste posten sin, sittet igjen med en tom liste og ingen
åpenbar vei tilbake, med hansker på, i skogen.

Radene som er dine får en strek i kanten og en linje som sier hvilket trinn det
gjelder. Er trinnet ditt ikke postens neste, står det **«venter på trinnet før»** —
en prøveløper kan ikke prøveløpe en post ingen har satt ut, og uten skillet ville
lista sett ut som en oppgaveliste over poster ingen kan gjøre noe med ennå.

I kartet markeres de med en **stiplet ring utenpå symbolet**. Fargene er alt i
bruk til å vise framdriften, og en egen farge for «din» ville tatt fra dem
betydning — mens en stiplet ring er en egen kanal som ikke kolliderer med noe.
Ringen ligger utenfor postringen, ikke oppå den, så ringens egen størrelse
fortsatt er den normen oppgir.

#### Der fordelingen faktisk gjøres

Postoversikten har en avkryssing per rad og et panel nederst som dukker opp når
noe er huket av: **Gi til noen**, velg trinn, skriv et navn, **Gi oppgaven**. Åtte
poster til Jens er ett håndgrep framfor åtte. **Frigi** tar det tilbake igjen uten
at et navn må gjettes bort. Panelet vises først når noe er valgt — en verktøylinje
som alltid står der, leses forbi.

Postpanelet fordeler den ene posten man har åpen, og er ellers stedet man *leser*
hvem som har den.

Navnefeltet er fritt, med forslag. Appen har ingen brukerliste — adgangen går
gjennom delingsnøkkelen, og navnet ligger på enheten — men alle som har gjort noe
har satt signaturen sin på det, og de navnene samles opp, se `kjenteNavn` i
`lib/tildeling.ts`. En prøveløper som ennå ikke har åpnet appen må tastes inn én
gang, og dukker opp i lista fra da av. Uten det frie feltet kunne ingen fordelt
arbeid til noen som ikke alt hadde gjort noe — som er nettopp den man vil fordele
til.

### Hvem som gjorde hvert trinn

Statusen har ett felt for hvem som sist endret noe, og det kan ikke svare på
hvem som satte ut posten: det skrives over av hver eneste endring, også av et
rettet enhetstall eller en ring som dras på plass. En post Kari satte ut og
Ståle senere rettet antallet enheter på, ville sett ut som Ståles.

Derfor føres hvert trinn for seg, i `utført` på statusen — hvem som tok posten
dit, og når. Feltet ligger på statusen framfor i løypefila av samme grunn som
postkoden og utstyret: statusen lagres som JSON i `payload`, så et nytt felt når
fram til resten av laget uten at serveren trenger å vite om det.

To ting følger av hva feltet betyr. **Framover fylles trinnene som passeres** —
stigen lar den som har gjort både sjekk og merking i samme slengen si det med ett
trykk, og da har hen gjort begge deler. **Bakover ryddes trinnene som forlates**,
for et trinn som er angret, er ikke gjort lenger. En oppføring på et trinn som
siden er slått av, blir derimot stående: det er historikk om noe som faktisk ble
gjort, og et valg tatt i etterkant skal ikke viske ut arbeid noen gjorde i går.

En post som ble krysset av av en eldre utgave av appen — eller av en telefon i
laget som ikke har oppdatert — har ingen oppføring. Da sier appen ingenting,
framfor å gjette.

### Kontrollen skal gjøres av en annen

Hele poenget med en kontrollrunde er at det er noen andre som ser. Den som hengte
opp enheten har allerede sett det hen forventet å se, og går forbi det samme
igjen — det er ikke vrangvilje, det er slik øyne virker.

Med `utført` kan appen se det, og den sier fra: står du ved en post du selv satte
ut, dempes den store knappen, den mister fargen sin, og under den står **«Du satte
ut denne posten 14:20. Kontrollen skal gjøres av en annen.»** Trykker du likevel,
spør en bekreftelse én gang.

**Det er aldri en sperre.** En person alene i skogen skal ikke hindres av appen i
å skrive ned det hen faktisk har gjort — da forsvinner arbeidet ut av appen, og
ingen vet hvor postene står. Det er verre enn å mangle en kontrollør.

Etter andre gang du trykker forbi, tilbyr bekreftelsen veien ut: **«Vi er alene —
slå av kravet.»** To ganger er ikke en glipp, det er et lite løp der én person gjør
alt, og da skal appen gi seg framfor å stille samme spørsmål på hver eneste post.

To trinn kan kreve det, og de velges hver for seg under **Tilpass trinn**, rett
under trinnet de gjelder: det er det samme spørsmålet ett hakk videre — har løpet
dette arbeidet, og krever det to personer? Et trinn som slås av, mister kravet
sitt med det samme; ellers ville regelen blitt liggende igjen om et trinn som
ikke finnes.

Trinnene før kontrollen kan ikke kreve det. Sjekk, merking og utsetting er
arbeid, ikke kontroll av arbeid. Prøveløping er en kontroll, men av noe annet —
at posten lar seg finne fra løypa — og en prøveløper som fant fram har bevist det
som er å bevise, uansett hvem hen er. På et lite løp er prøveløperen ofte
løypeleggeren selv.

Reglene ligger i `lib/annen.ts`, som rene funksjoner ved siden av `lib/streng.ts`.
Rekkefølgen mellom de to er ikke tilfeldig: spørsmålet om du i det hele tatt bør
gjøre dette, kommer før beviset på at du står her. Det er lite vits i å taste en
kode for en kontroll som skulle vært en annens.

#### Standarden følger delingen

Kravet er **av fram til arrangementet deles med laget**. Et arrangement som aldri
er delt har per definisjon én enhet og én person, og den personen skal ikke bli
spurt om noe hen umulig kan svare ja på — det er nettopp den friksjonen som gjør
at man slutter å krysse av.

I det øyeblikket det finnes et lag, snur det. Kravet settes når delingen skjer —
både hos den som deler og hos den som blir med på en nøkkel — og delingsdialogen
sier det med rene ord først. En sikring som slår seg på i stillhet, midt i et
løp, er en app som oppfører seg annerledes enn den gjorde for ti minutter siden.

Valget lagres én gang framfor å leses ut av delingsnøkkelen hver gang. Har noen
alt tatt stilling til det, blir deres valg stående, og arrangementer som var delt
fra før dette kom, får det ikke satt på i ryggen.

Som trinnene ellers gjelder valget arrangementet på den enheten det gjøres på.

#### Postene som ikke fikk to par øyne

Påminnelsen står ved posten, og der er den for sen for den som skal gjøre noe med
det: den som står i skogen kan ikke gjøre noe med at det var hen selv som satte
posten ut. Derfor teller **postoversikten** dem opp — «3 poster er satt ut og
kontrollert av samme person» — og det er lista man ser på kvelden før løpet, når
det ennå er tid til å sende noen ut.

Tallet regnes ut uansett hva arrangementet krever; det er et faktum om postene,
ikke en regel. Linja vises bare når kravet er på — et løp der én person gjør alt
med vitende og vilje, skal ikke få en advarsel om at det er nettopp det som
skjer. Men fordi tallet finnes hele tiden, kan kravet slås på i ettertid og vise
hva man faktisk hadde.

### Oppsummeringen

Postlista viser én linje per aktivt trinn, med en søyle som fylles. Hvert trinn
teller alle postene som har kommet **minst så langt**: den som er prøveløpt har
åpenbart også vært satt ut. En opptelling som bare talte dem som står nøyaktig på
trinnet ville sagt «merket: 0» om et arrangement der alt er satt ut — sant om
hvor postene står akkurat nå, men ikke svar på det man spurte om, som er hvor mye
av arbeidet som er gjort. Poster med problem teller ikke med; de er tatt ut av
rekka til noen har ordnet det.

### Fargene

Trinnene før utsettingen ligger på en rampe fra lilla mot blått, og fra utsatt og
oppover er det blått og grønt. Det man leser av kartet på avstand er hvor langt
fram i rekka en post er kommet, og en rampe gir det svaret uten at man må huske
åtte farger. Skillet som betyr noe i skogen står likevel skarpt, for det er der
fargen bytter familie: blått betyr at enheten henger.

**Hentet inn er grått, og faller med vilje utenfor hele rampen.** Fargene ellers
sier hvor langt fram arbeidet er kommet; grått sier at posten ikke er der lenger.
Under innhentingen er det nettopp det skillet man leser av kartet — grønt står
igjen i skogen, grått er i sekken — og et grønt-mot-grønnere skille ville vært
umulig å se i sollys.

Hake og fyll får de to trinnene der det ikke er mer å gjøre med posten:
prøveløpt, som er den siste sjekken, og hentet inn, som er posten ute av skogen
igjen. Fargen skiller dem.

Statusen **verifisert** fantes tidligere, som appens ord for at noen hadde sett
over posten en gang til. Den er borte: det som faktisk gjøres er en
kontrollrunde. Statusen **ikke-utsatt** het slik da utsetting var det første som
skjedde med en post, og heter nå planlagt. Begge oversettes både i
databaseoppgraderingen og i `lib/status.ts`, fordi en telefon i laget som ikke har
oppdatert appen fortsatt sender de gamle ordene.

## Utstyret posten trenger

To ting til står på hver post, og begge er svar man ofte får først når man står
på stedet:

- **Stemplingsenheter** — hvor mange enheter posten skal ha. Én når ingen har
  sagt noe annet, som er det aller vanligste. Noen poster trenger flere: en
  fellesstart med mange løpere gjennom samme post samtidig, eller en post to
  løyper deler i hver sin retning.
- **Stativ eller fot** — om det ikke finnes noe å feste i på postplassen.

Ingen av delene har et sted i løypefila — hverken Purple Pen eller OCAD har et
felt for dem — så de ligger på statusen, og følger dermed med til resten av laget.
Begge tallene legges sammen i postoversikten, som er der bilen pakkes fra.

## Versjoner

Et arrangement lever lenger enn én fil. Løypeleggeren flytter poster etter
befaring, kartet rettes, og de som skal sette ut må vite hva som er endret
siden sist. Hver opplasting blir derfor stående som en revisjon, og
arrangementet peker på den som gjelder nå. Knappen i toppbaren viser
versjonsnummeret, slik at det er lett å se hvilken utgave telefonen faktisk
kjører.

### Navn, dato og filnavn

Ved import spør appen om navn på løpet og dato for det. Navnet foreslås fra
løypefila, men datoen må fylles ut for hånd — den finnes ikke i noen av
formatene. Purple Pen har bare en `<title>`, og OCADs arrangementsnavn er
fritekst («Mellomdistanse 4. juli»), ikke et datofelt.

Grunnen til at appen krever dem er nedlastingen. Hver versjon kan lastes ned
igjen slik den ble lastet opp, og filnavnet bygges av dato, løpsnavn, filtype og
versjonsnummer:

```
2026-07-29 Sommercup 4 løyper v01.ppen
2026-07-29 Sommercup 4 bakgrunnskart v01.ocd
```

Datoen først gjør at filene sorterer seg kronologisk i nedlastingsmappa, og
versjonsnummeret er nullpadet så `v09` og `v10` sorterer riktig. Tegn som ikke
hører hjemme i et filnavn fjernes fra løpsnavnet — de ni Windows forbyr, og
firkanttegnet, som er lovlig men blir et fragmentskille i en adresse og må
siteres i et skall. «Sommercup #4» blir «Sommercup 4».

Løypefila tas vare på i original form, ikke bare som tolket løype. Det er
grunnen til at nedlastingen gir tilbake nøyaktig fila som kom inn — og
forutsetningen for at feltrettelser kan skrives inn i originalen framfor at fila
bygges opp på nytt fra det appen klarte å tolke.
Arrangementer fra før dette blir tatt vare på, har ingen løypefil å gi tilbake,
og da er nedlastingsknappen borte framfor å gi en feil når den trykkes.

Navn og dato kan endres i versjonsdialogen; filnavnene følger med. Er løpet
lagret på serveren, synkes de med de andre enhetene og laget (`synkNavn` i
`src/lib/deltarrangement.ts`): den siste som sender, vinner, og startsida tar
dem inn fra lista over arrangementene uten at løpet åpnes (`taImotNavn`).
Serveren husker når de sist ble endret (`navnEndret`). Står det tomt, er et
annet navn på en enhet et bytte fra før navnet ble synket, og enheten sender
det; ellers tar enheten inn navnet på serveren.

Verdien ligger ikke i opplastingen, men i sammenlikningen. Før en ny
løypeversjon tas i bruk, viser appen hva som skiller den fra den gjeldende:
hvilke poster som er flyttet og hvor mange meter, hva som er kommet til eller
falt bort, hvilke postbeskrivelser som er endret, og hvilke løyper som har fått
ny rekkefølge. Det som krever at noen går ut i skogen igjen, står øverst.

Poster kobles på id. I Purple Pen er det programmets egen id, som ligger fast; i
OCAD er den postkoden, så en omnummerering ville sett ut som at én post
forsvant og en annen kom til. Det som blir til overs, pares derfor på avstand,
og treffene merkes som omnummerert framfor å bli borte i støyen.

Det viktigste varselet gjelder poster som alt er krysset av som utsatt, men som
er flyttet eller fjernet i den nye versjonen. De står nå feil ute i skogen, og
ingen andre steder i appen ville det blitt oppdaget.

Feltstatusen er nøklet på post-id og følger med over til ny versjon av seg selv.
Gamle versjoner blir liggende og kan sammenliknes mot eller tas i bruk igjen;
den som er i bruk kan ikke slettes.

### Når laget går over til en ny versjon

Serveren har et pek til løype- og kartversjonen laget bruker, og enheten bytter
når peket er flyttet. Den husker hva det sto på sist den rettet seg etter det
(`Lagetspek` i `src/lib/db.ts`, `taIBruk` i `src/lib/deltarrangement.ts`). Står
det der det sto, har brukeren selv valgt en annen versjon, og får være i fred.

At versjonen nettopp kom inn, holder ikke som tegn. En opplasting går i tre steg:
opplysningene, fila og til slutt peket. En enhet som synker midt i den, får
versjonen i lista før laget har gått over til den, og ville med en slik regel
aldri byttet. Mangler kartfila når peket flyttes, venter byttet til den er der.

### Ulagrede utkast når versjonen byttes

Et utkast i kartredigereren eller løypeleggeren hører til versjonen det ble
laget på, og kommer det en ny fra laget imens, er det fortsatt brukerens arbeid.
Basen har derfor ett utkast per versjon (`lesUtkast`, `skrivUtkast` i
`src/lib/db.ts`): et nytt utkast skriver aldri over et som ligger på en annen.

**Kartutkastet flyttes.** Det er en liste over objekter, så hvert av dem kan
finnes igjen i den nye kartfila (`src/lib/utkastflytting.ts`). Er versjonen laget
i appen av den gamle (`byggerPå`), har objektene de samme nøklene, og det er dem
som gjelder. I en fil fra karttegneren har de ikke det: mellom to lagringer av et
kart med 29 000 objekter i OCAD byttet noen titalls plass, og noen av plassene
fikk et annet symbol. Der kjennes objektene igjen på innholdet, og de endrede på
likheten, som i «Sammenlign kart». Et objekt som også er endret i den nye
versjonen, blir en konflikt i utkastet (`Kartutkast.konflikter`) med begge
utgavene. Den avgjøres i sidepanelet i kartredigereren, og «Lag kartversjon»
venter til det er gjort.

Flyttingen skjer i `openEvent` (`src/lib/kartutkastlager.ts`), i en arbeider, før
den nye versjonen vises. Redigereren kan stå åpen på den gamle imens; gjøres det
et grep underveis, flyttes utkastet en gang til. Var utkastet felles, flytter alle
enhetene det hver for seg, og den første som kommer til serveren, gjelder. Et utkast på en *nyere* versjon
blir liggende: da har brukeren gått tilbake for å se på noe.

**Løypeutkastet flyttes ikke.** Det er hele løypefila, og lagt på den nye
versjonen ville det satt tilbake det den andre gjorde. Det ligger på sin versjon,
og en linje under toppbaren sier fra, med «Sammenlign», «Ta opp igjen» (som tar i
bruk den gamle versjonen på enheten) og «Forkast». Står løypeleggeren åpen med
utkastet, spør lagringen først. En åpen løypelegger uten endringer åpnes på nytt
med den nye versjonen.

### Felles kartutkast

I et delt arrangement tegner alle med retten `kart` i det samme utkastet. Et
kartutkast er en liste over det som er endret i kartfila, og hver ting i den — et
objekt, en slettet, en kartretting, en konflikt — er en **post** med sin egen
verdi (`src/lib/kartutkastdeling.ts`). To som retter hver sin sti, endrer hver sin
post, og kommer ikke i veien for hverandre. Et typisk objekt er rundt 300 byte,
mot flere megabyte for kartfila.

- **Kartredigereren** arbeider på et vanlig `Kartutkast` og gjør grep som før.
  `Kartutkastkobling` (`src/lib/kartutkastkobling.ts`) regner ut hvilke poster
  grepet endret, og legger dem i køen til serveren har tatt imot dem. Grepet regnes
  mot det som sto på skjermen, så noe som kom fra laget i samme øyeblikk, ikke ser
  slettet ut. Uten dekning blir køen liggende, også over en omstart.
- **Serveren** (`server/src/kartutkast.ts`) gir hver endring et løpenummer og har
  ellers ingen mening om kartet. En endring sier hvilket nummer posten hadde da
  den ble gjort. Har noen andre endret den siden, avvises den. Den andres utgave
  gjelder da, og brukerens egen blir en konflikt i utkastet, som alle ser og hvem som
  helst kan avgjøre. Ingenting går tapt stille; `src/lib/kartutkastkobling.test.ts`
  prøver det med tilfeldige grep, brudd i dekningen og svar som ikke kommer fram.
- **Nye objekter** får en tilfeldig negativ nøkkel, så to aldri får den samme.
- **Angring** gjelder egne grep: et steg er postene det endret, ikke hele utkastet.
  En post en annen har endret siden, blir stående.
- **«Lag kartversjon»** lukker utkastet på serveren (`/lukk`) når alt er hentet.
  Det andre tegner imens, blir i køen deres og flyttes over på den nye versjonen.
  Blir den som lukket, borte, åpner det seg etter fem minutter.
- **Hentingen** er ett kall som både sender og henter
  (`POST /api/events/:kode/kartutkast/:rev`): hvert 2,5. sekund når flere er i
  Kart, hvert tiende når man er alene, og bare når noe venter ellers
  (`src/lib/useKartutkastSynk.ts`).

**Hvem som holder på hvor** (`Her` og `Tegner` i `kartutkastdeling.ts`) følger med
i det samme kallet: nøklene til objektene som er valgt, og utsnittet på skjermen.
Serveren har det bare i minnet (`Tegnerlager`), og glemmer det etter 25 sekunder.
I kartet peker en hånd med navnet på det hver har valgt (`kartlagHender.ts`,
`pekepunkt` i `lib/hender.ts`), i en farge som er den samme overalt i appen
(`tegnerfarge`). Den følger objektet, ikke musepekeren. Postene har det samme i
Løyper og Poster, der den valgte posten sendes med livstegnet
(`Tilstedemelding.post` i `lib/tilstede.ts`): hvert femte sekund når flere er i
Løyper, hvert tiende i Poster. En post som bare finnes i løypeutkastet på enheten,
sendes ikke, siden de andre ikke har den.

Det er bare utkastet på kartversjonen laget bruker, som er felles. Den som har
gått tilbake til en eldre versjon, tegner for seg selv. En CRDT er ikke brukt med
vilje: det er én server, som kan avgjøre rekkefølgen, og to flettede kurver kunne
blitt en strek ingen har tegnet.

### Endringer i appen blir en versjon

En versjon er alltid en fil, men fila behøver ikke komme utenfra. Det finnes
tre veier til en ny versjon: laste opp en ny løype- eller kartfil, skrive
feltrettelsene inn i den løypefila versjonen som gjelder ble lastet opp som,
eller lagre et løypeutkast laget i appen — som skrives inn i den samme fila, se
[Løypelegging i appen](#løypelegging-i-appen). Noe tredje — en versjon som bare finnes som tolket løype inni appen — ville
delt arrangementet i to: løypa appen viser, og fila kartene trykkes fra.

Rettelser gjort i felt — en ring dratt dit posten faktisk står, en kode rettet
til den som henger på enheten, en beskrivelse som ikke stemte — lever på statusen,
ikke på løypa. Det er riktig sted mens man er ute: statusen spres til laget med én
gang, uten at noen må laste opp en fil på en telefon med halv strek dekning.

Men løypa selv blir liggende med det løypeleggeren opprinnelig tegnet, og da kan
ingen se om «flyttet 40 m» er noe som er gjort eller noe som gjenstår. Derfor kan
rettelsene skrives inn i løypefila som en ny versjon: **Endringer gjort i appen** i
versjonsdialogen viser hva som venter, foreslår en forklaring, og lager versjonen.
Versjonsknappen i toppbaren blir gul med en stjerne så lenge noe venter — ellers
ville rettelsene blitt liggende usett, og løypa ville sagt noe annet enn skogen.

Løypeleggeren plukker selv hvilke rettelser som skal med. Hver linje i lista har
en avkryssingsboks, og alt er med til noen sier noe annet. En rettelse som ikke
tas med, forkastes ikke: den blir tonet ned i lista, står fortsatt på statusen der
laget ser den, og kan tas med i en senere versjon. Det er en forskjell som betyr
noe når en i laget har foreslått noe løypeleggeren vil se på selv først.

Uten originalfila på enheten kan ingen versjon lages her — det er ingenting å
skrive rettelsene inn i. Da sier kortet at løypefila må lastes opp på nytt først,
framfor at knappen bare er grå. Det som fila likevel ikke kunne uttrykke — et
beskrivelsessymbol som ikke finnes i nummereringen Purple Pen bruker, en postkode
som er i bruk fra før — listes opp etterpå med beskjed om å rette det for hånd.
En fil som ser komplett ut uten å være det, er verre enn en beskjed.

#### Versjonen må ses over i løypeleggerprogrammet

Appen endrer en fil løypeleggeren eier, og den sier det høyt — tre steder, fordi
det er tre ulike øyeblikk noen trenger å vite det:

- **Før versjonen lages**, i kortet: at rettelsene skrives inn i fila, at appen
  endrer posisjoner, koder og beskrivelser og lar resten stå, og at versjonen bør
  ses over i Purple Pen eller OCAD etterpå.
- **Etter at den er laget**, som en oppfordring om å åpne den i programmet før det
  trykkes kart av den. Den kommer uansett om patchingen meldte noe eller ikke, og
  det er hele poenget: merknadene sier hva appen *vet* at den ikke fikk med, mens
  denne gjelder alt den skrev uten å kunne bedømme følgene.
- **I versjonslista**, på den som er i bruk. Der følger beskjeden versjonen
  framfor enheten, slik at en i laget som fikk den gjennom synkroniseringen ser
  den like godt som den som lagde den. Bare på den som er i bruk — det er den
  kart trykkes fra.

Grunnen til at dette ikke er nok å si én gang, er hva slags feil det er. Appen
kan se at et beskrivelsessymbol ikke finnes i nummereringen, og melder det. Den
kan ikke se at en postring nå står et sted løypeleggeren ville plassert den
annerledes, eller at en patchet objektstreng gjør noe uventet i et oppsett appen
ikke leser. Programmet som eier formatet er den eneste som kan svare på det, og
det svaret må komme før kartene er skrevet ut — ikke etter.

Fra da av er det en versjon som alle andre: den kan sammenliknes mot, forklares
med et notat, og tas ut av bruk igjen. To ting blir med vilje stående:

- **Overstyringene på statusen slettes ikke.** En annen i laget kan fortsatt ha
  den gamle løypa — den nye versjonen er ikke nødvendigvis kommet dit ennå — og en
  sletting ville tatt rettelsen fra dem, siden statusen er det eneste som når fram
  med én gang. I stedet blir overstyringene liggende, og peker nå på samme sted som
  løypa selv. Derfor sammenlikner appen posisjoner framfor å se om overstyringen
  finnes: da er posten ikke «flyttet» lenger, uten at noe måtte slettes for å si
  det.
- **Avkryssingen står.** En post som er satt ut og kontrollert, er fortsatt satt ut
  og kontrollert etter at posisjonen er skrevet inn i fila. Den nye versjonen
  beskriver det som står i skogen; den ber ingen om å gå ut igjen.

Løypelengdene regnes om for de løypene som har fått en post flyttet — lengden er
det første løperne ser. Knekkpunktene i strekkene røres ikke: de hører til
terrenget mellom postene, ikke til posten, så en ring flyttet noen meter skal ikke
flytte veien utenom det forbudte området.

Kommentarene er ofte nettopp det som er rettet — «her er det for tett, flytt
posten hit» — så de uløste kan merkes som løst i samme håndgrep.

En slik versjon kan lastes ned som løypefil og åpnes i Purple Pen eller OCAD
igjen, akkurat som en som ble lastet opp. Filnavnet arves fra versjonen
rettelsene ble skrevet inn i — det er samme fil, med noen koordinater, koder og
kolonner rettet — og versjonslista sier «Endret i appen» framfor et filnavn ingen
lastet opp. Hvordan patchingen gjøres, uten å bygge fila på nytt, står under
[Rettelsene tilbake i løypefila](#rettelsene-tilbake-i-løypefila).

### Rettelsene tilbake i løypefila

Løypeoppsettet lever i Purple Pen eller OCAD, og en ring som er flyttet i appen
står fortsatt på gammelt sted der. Alternativet — å skrive av endringene manuelt,
post for post, kvelden før løpet — er nettopp der feilene kommer inn. Derfor gis
fila tilbake i sitt eget format.

Fila bygges ikke opp på nytt av det appen klarte å tolke. Originalen for hver
versjon ligger i basen, og den patches: de koordinatene, kodene og kolonnene som
er rettet blir satt, og alt annet passerer urørt. Forskjellen er vesentlig. En
løypefil er full av ting appen ikke bryr seg om, men løypeleggeren har brukt
kvelder på — hull i postringene, trykkflater, fonter, plasseringen av hvert
postnummer — og å bygge fila på nytt ville stilt den tilbake til noe enklere enn
den var. En .ppen leses inn i en DOM og skrives ut igjen med BOM-en den kom med;
en .ocd får objektene sine flyttet på plass, og objektstrenger som blir for lange
for plassen de har, skrives bakerst i fila med indeksen pekende dit — slik OCAD
selv vokser en fil.

Begge skriverne leser fila tilbake etterpå og holder den opp mot det som var
meningen. Det som ikke kunne skrives, meldes i klartekst framfor å bli borte:
beskrivelseskolonner Purple Pens 2004-nummerering ikke har symbol for, postkoder
som alt er i bruk i fila, poster som ikke lenger finnes der. OCAD-filer fra før
versjon 12 har ingen objektstrenger å skrive i, og avvises framfor å patches i
blinde.

### Gamle versjoner ryddes bort av seg selv

Et løp som gikk i fjor kommer ingen tilbake til, men versjonene ligger igjen. Et
orienteringskart er gjerne åtte megabyte, og en telefon som har vært med på tre
sesonger har flere hundre megabyte gamle kart i nettleserens base. Det er ikke
bare bortkastet plass: går nettleseren tom, kan den tømme hele basen — også det
som er i bruk nå.

Derfor slettes løypefilene og bakgrunnskartene når arrangementet er **minst ett
år gammelt**, regnet fra løpsdagen. Det gjøres uten at noen blir spurt, både i
appen ved oppstart og på serveren én gang i døgnet, og reglene for hva som går er
de samme på begge steder — `lib/opprydding.ts` er delt mellom dem. To utgaver av
samme regel ville før eller siden sagt forskjellige ting om samme arrangement.

Tre ting blir stående:

- **Historikken.** Versjonsnummer, dato, hvem som lastet opp og forklaringen på
  hva som var endret — «flyttet 12 og 14 etter befaring» — er det man vil ha igjen
  lenge etter at filene er uinteressante, og det koster nesten ingenting å ta vare
  på. Versjonslista ser derfor like komplett ut som før; det er bare
  nedlastingsknappen som er borte. Løyperevisjonene bærer dessuten den tolkede
  løypa videre, så gamle versjoner kan fortsatt sammenliknes mot.
- **Nyeste løypefil og nyeste bakgrunnskart.** Ett års gammelt eller ikke: det
  skal fortsatt være mulig å åpne arrangementet, laste ned filene og dele det
  videre.
- **Versjonene som er i bruk**, om noen skulle ha tatt en eldre utgave i bruk
  igjen. En opprydding som slettet kartet appen faktisk viser, ville gjort
  arrangementet umulig å åpne.

Et kart uten fil kan ikke tas i bruk — det er ingenting å vise postene på. Da er
knappen borte, og versjonen sier hvorfor, framfor at byttet ender med et
arrangement som peker på en fil som ikke finnes.

## Løypelegging i appen

Løypene kan også lages her, uten et løypeprogram. **Legg løyper** (✎ i
toppbaren, eller bak «⋯» på en telefon) åpner løypeleggeren, og arbeidsmåten er
lånt fra Purple Pen, fordi det er den løypeleggerne i klubben kan fra før:

- **Postene er arrangementets, ikke løypas.** «Alle poster» er stedet de settes
  og flyttes. En post settes én gang og brukes av så mange løyper som vil ha
  den, og flyttes den, flytter den seg i alle.
- **En løype er en rekkefølge gjennom postene.** Den bygges ved å peke: et trykk
  i terrenget setter en ny post og tar den med, et trykk på en post som finnes
  tar med den, også om den alt står i løypa — slik kan løypa gå innom samme
  post flere ganger. Postene utenfor løypa står dempet i kartet, så de er til å peke
  på. Start (△) og mål (◎) har hvert sitt verktøy.
- **En ny post kommer sist i løypa, foran målet** — som i Purple Pen, uansett
  hvor på kartet det trykkes. Er en post i løypa valgt — med pekeren eller i
  postlista — fortsetter løypa derfra: velges post 4, blir neste post en ny
  post 5, og valget følger med, så posten etter blir 6.
- **En ny løype får starten og målet** når arrangementet har nøyaktig ett av
  hvert.

Postene får neste ledige kode — fra postregisteret når arrangementet har et, så
posten som settes finnes i kassa, ellers fra 31 og oppover. Koden,
postbeskrivelsen, løypas navn, klasser (undertittelen i Purple Pen) og stigning
rettes i sidespalta. Lengden regnes ut underveis, og stigningen når man ber om det
(se «Lengde, veivalg og stigning»).

Det som lages er et **utkast**. Det lagres på enheten for hvert grep og kan
angres steg for steg, men laget ser ingenting til det før det lagres som en
versjon. Da skrives det inn i Purple Pen-fila — poster, løyper og kjeden av
`course-control` slik programmet selv skriver dem — og resten av fila passerer
urørt, som ved feltrettelsene. Versjonen kan lastes ned og åpnes i Purple Pen,
der utsnitt og plasseringen av postnumrene settes før kartene trykkes.

Et arrangement kan startes uten løypefil: importskjemaet har **Lag løypene her i
appen**, og da trengs bare kartet. Appen lager en tom Purple Pen-fil — med
løypene fra klasseplanen når arrangementet kommer fra arrangørsystemet — så
arrangementet har en fil fra første stund.

### Knekk og klipp

- **Knekk (∧).** Et trykk legger en knekk på strekket som går nærmest, der det
  ble trykket. Knekkene i løypa får hver sin knott og kan dras; et trykk på en
  knekk tar den bort. Strekkene hører til løypa, så verktøyet virker inne i en.
- **Klipp (✂).** Ett verktøy for begge: et trykk på postringen klipper en bue av
  den, et trykk på et strekk klipper en bit av linja. Et trykk på et klipp tar det
  bort igjen. Klippene i ringen skrives i begge formene Purple Pen bruker — de 32
  bitene eldre utgaver leser, og buene de nye gjør — for hver utskriftsmålestokk
  fila har.

Klipp og knekk vises også i hovedkartet, siden de er en del av påtrykket.

### Layout på kartet

«＋» nederst i verktøyraden legger på det som ikke er løype:

- **Hvitt felt** dekker kartet under seg, men ikke løypa. Trykk rundt området og
  velg Ferdig.
- **Tekst**, med skrifthøyde, fet og farge.
- **Bilde** — en logo eller en sponsor. Bildet krympes til høyst 1400 piksler og
  legges inn i løypefila, slik Purple Pen gjør.
- **Linje** og **ramme**, hel eller stiplet, i løypefarge eller svart.
- **Postbeskrivelse**: arket for løypa som er framme, med IOF-symbolene. Dra i
  «størrelse» for å endre rutene. Det som trykkes, tegner Purple Pen selv av de
  samme beskrivelsene; appen bestemmer hvor arket står og hvor stort det er.

Et objekt lagt i en løype hører til den løypa; lagt i «Alle poster» står det i
alle. Panelet for det valgte objektet har en hake for å bytte. Objektene flyttes
og endres med knottene, som postene. De vises bare i løypeleggeren — de hører til
det trykte kartet, ikke til arbeidet i skogen.

Begrensninger:

- **Bare Purple Pen-filer.** En OCAD-fil kan få postene sine rettet, men ikke nye
  poster og løyper bygd inn. Løypeleggeren sier det når den åpnes.
- **Løyper med gafling** kan ikke få rekkefølgen endret med pilene: postene
  settes inn og tas ut i treet i postlista (`Strukturliste`), der plassen neste
  post får, er et ledd i grafen (`Innsettingspunkt` i `lib/gafling.ts`).
- **Løperlista** til en gaflet løype (`lib/loperliste.ts`) står på
  arrangementet, ikke i løypefila: Purple Pen har bare antall lag og etapper
  (`<relay>`). På serveren er den kolonnen `loperlister` på arrangementet, sendt
  som `løperlister` i `PUT /api/events/:kode` med retten `løyper`: høyst 1000
  løpere per løype, og `null` tar dem bort. Den siste som sender, vinner.
  Gjester får `null`. Fordelingen (`lib/gaflingsfordeling.ts`) velger for ett
  lag om gangen, med flere forsøk per lag, siden det første valget kan stenge
  for et bedre siste.
- **Tsjekkisk stafett** (`lib/tsjekkisk.ts`) er vanlige løyper med flere
  starter og mål etter hverandre. Hvordan de er laget av grunnløypa, står i
  attributtet `layout-czech-relay` på `<course>` til grunnløypa
  (`lib/tsjekkiskOppsett.ts`): `v` vekslingspunktene, `u` postene som ikke er
  med i de korte løypene, `t` og `k` fram og tilbake og korte løyper (0/1),
  `p` starten og målet ved hvert punkt (`post:start:mål`) og `l` løypene
  (`slag:løype`). Det er ikke prøvd hvordan Purple Pen viser en løype med
  flere starter.
- **Dragene i en intervalløype** (`KartbyttePåPost.drag`) står i attributtet
  `layout-interval` på `<course-control>` til start- og stopp-posten:
  `exchange`, `text` eller `none`, etter hva postbeskrivelsen viser der.
  Leddet har ikke `map-exchange`, så Purple Pen viser én hel løype, uten
  trekanten i ringen. I en gaflet løype står attributtet på hvert av leddene
  posten har, ett per grein der en gafling går fra den. I en OCAD-løypefil finnes de ikke, så løypene gjøres om
  til Purple Pen-format.
- **Kartbytte mellom sløyfene i en sommerfugl** (`Løypeledd.etterSløyfe`) står
  på leddet ut av sommerfuglen: `layout-loop-exchange` er antall sløyfer som er
  løpt når kartet byttes (0 er før den første), og
  `layout-loop-exchange-flip="true"` sier at det er en vending. Purple Pen
  fester byttet til ett ledd, og hvilken sløyfe som er den første, er ulikt fra
  variant til variant. Leddet har derfor ikke `map-exchange`, så Purple Pen
  viser løypa udelt. Et bytte når alle sløyfene er løpt, står i `map-exchange`
  som ellers.
- **Løypetypen** (`Course.løypetype`, `lib/loypetype.ts`) sier bare hvilke
  valg løypeleggeren viser, og står i `layout-course-type` på `<course>`
  (`forked`, `intervals`, `clothespins`, `czech-relay`), med
  `layout-map-exchanges="true"` når løypa skal ha kartbytte. En OCAD-løypefil
  har ikke plass til dem; der leses typen av det løypa har i seg.
- **Ekstrapostene i klype-O** (`lib/klypeo.ts`) har ikke noe
  `<course-control>` og står i attributtet `layout-clothespins` på `<course>`:
  Purple Pen viser posten, men ikke strekkene til den. I en OCAD-løypefil
  finnes de ikke, så løypene gjøres om til Purple Pen-format.
- **Merking og annet påtrykk i terrenget** — snitsling, forbudte områder,
  kryssingspunkter — vises, men tegnes fortsatt i Purple Pen.
- **Doble linjer og avrundede hjørner** leses og skrives, men tegnes som enkle.
  Utsnitt og plasseringen av postnumrene kan settes både her og i Purple Pen, og
  brukes i utskriften, se «Kartet som PDF til trykk».

Løypeleggeren viser hele kartet, ikke utsnittet hovedkartet er klippet til: en ny
post skal kunne stå hvor som helst på det.

### Fylte flater, Noto Sans og arkmalene med skråbånd

**Fylte flater** (`Kartobjekt.art === 'flate'`) er mangekanter i én farge.
Hver flate får sitt eget lag, over løypetrykket og under teksten i egne farger.
Purple Pen har ingen fylte flater og avviser slag det ikke kjenner, så i .ppen
står flaten som én bred linje fram og tilbake over den (`lib/fyltflate.ts`),
med hjørnene i `layout-fill`, som er det appen leser.

**Noto Sans** (smal, vanlig og fet) følger med som bokstavformer
(`lib/trykk/skrifter/notoSans.ts`, laget av `scripts/skriftformer.swift`), og
tegnes som flater både i PDF-en og i kartet. Den blir dermed lik overalt uten
en fontfil i PDF-en eller på maskinen. Lisensen er SIL OFL
(`lib/trykk/skrifter/OFL.txt`). `lib/tekstoppsett.ts` regner ut størrelsen,
grunnlinja og hvor hver linje begynner, også for «Krymp til boksen»
(`krymp`, `layout-shrink-to-fit`) og plassen i boksen (`juster`).

**Arkmalene med skråbånd** (`lib/arkmalSkrabaand.ts`) bygges av
klubbprofilen som de andre malene. Nordpila (`lib/nordpil.ts`) tegnes i de to
klubbfargene. Bredden på feltet øverst til høyre endres i sidespalta
(`lib/toppfelt.ts`): hvert objekt husker hvilke av punktene sine som følger
kanten (`Kartobjekt.toppfelt`, `layout-heading-points` i .ppen).

**Klubbfarger i PDF-en.** Layout i egne farger og SVG-bilder er valgt som
RGB, og skrives som RGB (`Farge.skjermfarge`). Regnet rett fram til CMYK ble
klubbgrønt til blågrønt. Kartet, løypetrykket og svart er CMYK som før.

## Kartet på skjermen

Skjermkartet er MapLibre med to mulige tegnere, valgt på enheten med «Rask
karttegning» i kartmenyen (`src/lib/karttegner.ts`, på som standard):

- **MapLibres egne lag.** `ocadMap.worker.ts` og `omapMap.worker.ts` gjør
  kartet om til GeoJSON og ett lag per symbol (150–350 lag). MapLibre deler det
  i ruter og lager dem på nytt for hvert zoomnivå. Det er mottaket av de ferdige
  rutene på hovedtråden som får en svak maskin til å henge.
- **Den raske tegneren.** Arbeideren lager tegnelista utskriften bruker
  (`tegnOcad`/`tegnOmap`, se under), og `karttrekanter.ts` gjør den om til
  trekanter. Alt i et o-kart har en fast størrelse på papiret, så trekantene
  er de samme på alle zoomnivåer: de regnes ut og lastes opp én gang, og siden
  endres bare plasseringen. `karttegnelag.ts` er et eget lag i MapLibre som
  tegner dem, farge for farge i rekkefølgen fra fargetabellen, bare rutene
  (40 mm) som synes.

Kameraet, bakgrunnskartene, postene, sporene og alt annet påtrykk er MapLibre
uansett. Byttet skjer i `kartgrunnlag` (ocadStil.ts), som setter av plassen til
laget i stilen, og `kobleKartdeler` (kartdeler.ts), som legger det der. Alle
kartvisningene går gjennom de to, så noe nytt som viser kartet, må også gjøre det.

Hvert hjørne er 12 byte: plassen som to float32 og forskyvningen ut fra
midtlinja som to int16, med siden i det laveste bitet. Avstanden til kanten
gir kantutjevningen i skyggeleggeren, siden maskinvarens (MSAA) gjorde det
tregere enn før uten skjermkort. Formene ligger i seks slag (`Slag`): flater,
kantene rundt dem, streker, runde ender på tynne streker, og en grov utgave av
flatene og strekene til oversiktsbilder. Kantene lages ikke på en skjerm med
2,5 piksler per punkt eller mer. Skravur og mønster klippes til flata når
trekantene lages (`Klippflate`).

Lar den raske tegneren seg ikke starte — skyggeleggerne eller minnet på
skjermkortet — slår appen den av på enheten og leser kartet på nytt
(`girOppRaskTegner`). Kan arbeideren ikke lage trekantene, gir den kartdataene
til MapLibre i stedet, og resten av appen merker ikke forskjell.

I kartredigereren merkes formene med objektet de kommer fra (`medObjekter` i
`tegnOcad`), så `Kartgeometri.objekter` sier hvilke indekser hvert objekt har.
Et objekt som slettes eller endres, skjules ved at indeksene dets nulles ut på
skjermkortet (`settSkjulte`), og de nye og endrede objektene tegnes av
arbeideren som en liten geometri for seg (`settUtkast`), flettet inn i hvert
sitt fargelag. Resten av kartet røres ikke. Med et bakgrunnskart under tones
hele kartet samlet (`settDekkevne`), gjennom en tekstur. Endringene tas i bruk i
neste `render`, siden MapLibre eier tilstanden i WebGL ellers. Med MapLibres lag
gjør redigereren det samme med et filter og et ekstra lag per symbol. Stilen har
ellers bare lag for symbolene kartet bruker. Arbeideren lager derfor lag for
resten også, merket så de bare brukes til utkastet (`utkastlag.ts`); uten dem er
et nytt objekt usynlig til kartversjonen lages.

MapLibre tegner heldekkende flater før alle andre lag, også når de ligger øverst
i stilen, og lar dybden avgjøre hva som synes. Det hvite rundt et arbeidsområde
(laget `kropp` i MapView) er en slik flate. `Karttegnelag.render` må derfor la
dybdetesten stå slik MapLibre har satt den.

I avspillingen kan kartet vises i 3D (`useTerreng`). Med terreng på kaller
MapLibre `renderToTerrainTile` i stedet for `render`: kartet tegnes i en flis om
gangen (`finnFlisplassering`), i en tekstur MapLibre legger over bakken og bruker
om igjen til noe er endret. `terrainTileRevision` sier fra når det er det. Høydene
kommer fra Kartverkets DTM (`lib/terreng.ts`), gitt som `raster-dem`-fliser
gjennom en egen protokoll (`addProtocol`), siden kartet tegnes i det syntetiske
rommet og ikke kan bruke ferdige høydefliser.

### Ferdige kart på enheten

Når den raske tegneren har regnet ut et kart, husker enheten trekantene, og neste
åpning leser dem rett inn i stedet for å lese kartfila (`src/lib/ferdigkart.ts`,
kalt fra `lesKart` i `AppHjelpere.tsx`). Det samme gjelder mørket bak
postnumrene (`morkekartHenter.ts`), som ellers leser hele kartfila en gang til i
utskriftsarbeideren halvannet sekund etter åpningen.

- Det er bare en hurtigbuffer, i en egen base (`o-loyper-ferdigkart`). Kartfila
  ligger urørt i `controlcheck`, og brukes til redigering, utskrift og eksport.
  Mangler noe, eller svarer ikke basen, leses kartet av fila.
- Avtrykket har byggnummeret, utsnittet og om kantene er med. Etter en ny versjon
  av appen leses hvert kart av fila én gang. Under utvikling (`vite dev`) er
  bufferen av, siden koden der endres uten at byggnummeret gjør det.
- Hver kartversjon har høyst tre: hele kartet, utsnittet og mørket. Til sammen
  får de ta 200 MB, og ett kart 120 MB; de som er brukt for lengst siden, viker.
  Er det lite plass igjen på enheten, lagres ingenting.
- Bufferne lagres i biter på 4 MB med pauser mellom, for nettleseren kopierer dem
  på hovedtråden. Raden i oversikten skrives til slutt, så en avbrutt lagring
  aldri ser hel ut.
- **Et låst kart fra kartarkivet lagres aldri** (`erLåst`): trekantene er kartet i
  ny form. Det spørres både før og etter lagringen, og `ryddKartfilerEtterRett`
  sletter det som ble husket før retten ble borte. Avspillingen fra «Se sporene»
  leser fra minnet og husker heller ingenting.

Målt i et ferdig bygg med hele nettleserprosessen strupet omtrent fem ganger (ny
prosess for hver måling, midtverdien av tre). «Stort» er et sprintkart på 20,7 MB
med 100 000 objekter, «vanlig» et skogskart på 7,3 MB med 29 000. Utsnittet er
1,2 × 1,2 km. Minnet er toppen over en tom side, uten struping.

| Chromium, ms | Stort | Stort, utsnitt | Vanlig | Vanlig, utsnitt |
| --- | ---: | ---: | ---: | ---: |
| Lese fila fra IndexedDB | 58 | 57 | 20 | 20 |
| Starte arbeideren | 57 | 58 | 57 | 57 |
| Lese OCAD (`lesOcadFil`) | 304 | 358 | 132 | 129 |
| Sile og klippe | 37 | 148 | 18 | 54 |
| Kartindeksen | 545 | 94 | 263 | 75 |
| Tegnelista (`tegnOcad`) | 510 | 76 | 191 | 74 |
| Trekantene (`byggKartgeometri`) | 2161 | 376 | 640 | 172 |
| Utstrekning og overføring | 91 | 4 | 35 | 17 |
| Opplasting til skjermkortet | 56 | 10 | 18 | 15 |
| MapLibre og første bilde | 133 | 131 | 153 | 117 |
| **Av kartfila** | **3951** | **1317** | **1524** | **716** |
| **Husket på enheten** | **567** | **190** | **342** | **152** |
| Minnetopp av fila / husket, MB | 637 / 264 | 264 / 43 | 246 / 77 | 142 / 27 |

| WebKit | Stort | Stort, utsnitt | Vanlig | Vanlig, utsnitt |
| --- | ---: | ---: | ---: | ---: |
| Av kartfila, ms | 4361 | 2142 | 1842 | 1055 |
| Husket på enheten, ms | 376 | 282 | 245 | 172 |
| Minnetopp av fila / husket, MB | 1125 / 313 | 591 / 40 | 465 / 91 | 184 / 27 |

Mørket bak postnumrene tok 10,4 s for det store kartet i Chromium og 2,5 s i
WebKit, med en egen minnetopp på 403 og 694 MB; husket er det 3 MB å hente.
Strupingen i utviklerverktøyene (`Emulation.setCPUThrottlingRate`) gjelder bare
hovedtråden, ikke arbeiderne der kartet leses. En måling av åpningen må derfor
bremse hele prosessen.

Første gang et arrangement hentes, er det nedlastingen som tar tid. Serveren
sender derfor kart- og løypefiler komprimert (`strømFil` i
`server/src/ruter/felles.ts`): 20,7 MB blir 8,5 og 7,3 MB blir 2,8. Størrelsen på
selve fila står i `x-filstorrelse`, til framdriften.

Tekst og bilder i kartfila vises ikke i noen av dem.
Overtrykk i fargetabellen vises heller ikke på skjermen, bare i utskriften.

Målt på et skogskart med 29 000 objekter i et ferdig bygg, med prosessoren
strupet til en sjettedel, gikk zoom i Løyper fra 38 til 59 bilder i sekundet, og
det lengste rykket ved panorering fra 200 til 17 ms. I kartredigereren gikk det
lengste rykket når et objekt ble flyttet, fra 650 til 50 ms. Helt uten skjermkort
(SwiftShader) er den også raskere, men tallene svinger der.

## Kartet som PDF til trykk

Skjermkartet duger ikke på papir. Det går via GeoJSON og MapLibre, og på veien
blir kurver til rette stykker, CMYK til RGB, og linjesymbolene til det MapLibre
klarer å tegne — uten taggene på en skrent eller prikkene i en vegetasjonsgrense.
Trykk-PDF-en lages derfor av en egen rendrer i `src/lib/trykk/`, som leser
symboldefinisjonene i OCAD-fila direkte og skriver vektorgrafikk. `ocad2geojson`
brukes bare til å lese fila.

Rendreren har tre ledd, og det midterste vet hverken hva OCAD eller PDF er:

1. **`ocadTegner.ts`** gjør kartets objekter og symboler om til en tegneliste i
   kart-millimeter, og **`loypeTegner.ts`** legger løypepåtrykket og layouten i
   den samme lista.
2. **`tegneliste.ts`** er lista: streker, fyll, klipp, tekst og bilder, ett lag
   per farge.
3. **`pdfSkriver.ts`** skriver lista som én PDF-side, pakket med deflate.

`kartPdf` gir kartet alene, `løypePdf` kartet med en løype på.

Utskrift tegner i en arbeider som leser kartet én gang (`workerMotor` i
`utskriftMotor.ts`). Feiler kartet eller arbeideren, er den ubrukelig, og alt den
blir spurt om etterpå, feiler også. Utskrift ber derfor om `nyttForsøk`: det som
feiler, prøves én gang til i en ny arbeider med kartet lest på nytt, og først når
det også feiler, vises feilen. Det gjelder forhåndsvisningen, PDF-en og bildene av
arket. Den første feilen skrives i konsollen.

Det som avgjør om kartet blir riktig:

- **Fargerekkefølgen.** Lagene tegnes nedenfra og opp i fargetabellen, ikke i
  den rekkefølgen objektene ligger i fila. Det er derfor en sti synes over åpen
  mark og en høydekurve gjennom grønt, uansett hva som ble tegnet sist.
- **CMYK.** Fargene skrives med verdiene fra fargetabellen, uten omregning, slik
  OCAD gjør i sine egne PDF-er.
- **Strekmønsteret.** OCAD lar ikke en stiplet linje ende i en halv strek: det
  velger antall mellomrom som passer best, og strekker strekene til mønsteret går
  opp, med hel strek i begge ender. Mønsteret begynner på nytt i hjørne- og
  strekpunkter. Se `strekmonster.ts`.
- **Symboler langs linja.** Hovedsymbolet står i skjøten mellom strekene, dreid
  etter linja; hjørnesymbolet i halveringslinja i hjørnepunktene; start- og
  sluttsymbol i endene.
- **Dobbeltlinjer.** Kantene på en vei er egne parallelle linjer, ikke en bred
  strek med en smalere oppå — fargene ligger hver sitt sted i tabellen.
- **Flater.** Hull fylles ikke. Skravur og mønster ligger i et rutenett gjennom
  kartets origo, så to flater inntil hverandre går i ett.
- **Kurver.** Bézier-kurver skrives som kurver. De deles i rette stykker bare
  der det må måles langs linja, og da til fem tusendels millimeter.

Det rendreren ikke gjør riktig, sier den fra om: `kartPdf` gir en liste med
advarsler sammen med PDF-en. I dag gjelder det tekst langs linje og
rektangelobjekter (tegnes ikke), tekst i boks (brytes ikke om), symboler som
skal stå tettere mot enden av linja (de avtar i størrelse, men med jevn
avstand), og andre skrifter enn Arial og
Helvetica, som erstattes med Helvetica — den eneste av dem som ligger i enhver
PDF-leser. Uregelmessige mønstre, som steinet grunn, får samme tetthet som i
OCAD, men ikke prikkene på de samme stedene.

Om et symbol ser riktig ut, kan ikke en test avgjøre. Rendreren er sammenlignet
side om side med OCADs egen PDF av samme kart, og `kartPdf.fil.test.ts` lager en
PDF av en ekte kartfil når den blir bedt om det:

```sh
KART_OCD=kart.ocd KART_PDF=ut.pdf npx vitest run src/lib/trykk/kartPdf.fil.test.ts
```

`KART_UTSNITT` (kart-millimeter), `KART_MALESTOKK` og `KART_PAPIR` (millimeter)
velger utsnitt, utskriftsmålestokk og ark. Et helt klubbkart tar under et sekund
og blir noen megabyte.

### Løypa på kartet

Løypepåtrykket tegnes med de samme funksjonene som skjermkartet bruker — strekk
kortet inn mot ringene med knekk, klipp og merking, ringklipp, spesialsymboler,
nummerplassering — så det som står på arket er det løypeleggeren så. Det som
skiller trykket fra skjermen:

- **Utsnitt, ark og målestokk** følger løypefila. Purple Pen lagrer dem per
  løype (`<print-area>` og `print-scale`), og appen leser dem. Uten oppsett i
  fila lages et utsnitt rundt postene.
- **Symbolstørrelsen** følger også fila: Purple Pens `scale-sizes` blir
  påtrykksmodusen, se `kartnorm.ts`. «Relativt til kartet» er en egen modus,
  `kart`, der normmålet gjelder i kartets målestokk.
- **Kartnormen** er ISOM 2017-2 for skogkart og ISSprOM 2019-2 for sprint, se
  `Normmål` i `kartnorm.ts`. Purple Pens `<standards map>` avgjør; uten den er
  en kartfil i 1:5 000 eller større et sprintkart. Sprintnormen oppgir målene
  ved 1:4 000 og har større symboler: postring 6,0 mm, start 7,0 mm, mål 5,0 og
  7,0 mm, grense for forbudt område 1,0 mm. I ISOM er starten 6,0 mm.
  Normen kan overstyres i innstillingene (Kart → Kartpåtrykk), og valget
  lagres på arrangementet som målestokken og modusen. Merk at Purple Pens
  «relativt til 1:15 000» alltid regner fra 1:15 000, også for sprint; appen
  forstørrer fra sprintnormens 1:4 000.
- **Egne størrelser** fungerer som i Purple Pen: slås «Normens størrelser
  (IOF)» av, skrives postringens ytre diameter, strekbredden og nummerhøyden
  inn i millimeter ved normens målestokk. De lagres som forhold til normen
  (Purple Pens `control-circle-size-ratio`, `line-width-ratio` og
  `number-size-ratio`, som også leses fra løypefila), så de forstørres med
  målestokken akkurat som normens egne mål. Ringforholdet gjelder også start,
  mål, kartutdeling og kryssingspunkt; strekforholdet alle påtrykkets streker.
- **Postnummeret** har sifre på 4 mm etter normen, og står der løypeleggeren har
  flyttet det (`<number-location>`), ellers der det er ledig.
- **Startrekanten** peker mot første post, eller første knekk på veien dit.
- **Forbindelseslinja** slutter 0,3 mm utenfor ringens strek, så detaljene rett
  ved posten synes (ISOM 705). Det samme gjelder på skjermen.
- **Lilla** skal ikke dekke det som ligger under. Standard er kartnormens
  løsning: lilla legges under kartets svarte, brune og blå streker i
  fargerekkefølgen, så detaljene tegnes oppå ringen. Det ser likt ut i alle
  PDF-lesere og på alle skrivere. Kartets egen farge for underliggende lilla
  bestemmer plassen når den finnes; ellers legges lilla under den nederste av
  fargene kartet bruker i full styrke svart, brunt eller blått. Normen deler
  lilla i to: merket rute, kartutdeling og forbudte områder og ruter er
  **øvre lilla** og ligger over kartet, det samme gjør postnumrene i sprint og
  layout i Purple Pens «purple». Resten er nedre lilla. Lilla kan også blandes med alt under
  (multiplisering, i en egen gjennomsiktighetsgruppe så den ikke blandes med seg
  selv), men da skifter den farge etter underlaget — over vann blir den blå.
- **Hvite felt** dekker kartet, men ikke løypa: påtrykket tegnes en gang til
  oppå feltet, klippet til det.
- **Postbeskrivelsen** er appens eget ark, se `beskrivelsesark.ts`, og IOF-
  symbolene er de samme SVG-tegningene som på skjermen, gjort om til baner av
  `svgTegner.ts`. Arket brytes i spalter slik objektet i løypefila ber om.
  Oppsettet er ikke Purple Pens: det mangler raden for undertittel, og rader for
  kryssingspunkt og avstand til mål.
- **Layout** måles i millimeter på arket, som i Purple Pen. Tekst kan ha
  plassholdere som `$(PrintScale)` og `$(CourseName)`. JPEG-bilder legges inn
  uendret; andre bildeformater meldes som advarsel og utelates.

`loypePdf.fil.test.ts` lager en løype-PDF av ekte filer på samme måte som for
kartet:

```sh
KART_OCD=kart.ocd LOYPE_FIL=løyper.ppen LOYPE_NAVN="A kort" LOYPE_PDF=ut.pdf \
  npx vitest run src/lib/trykk/loypePdf.fil.test.ts
```

### PDF-knappen i løypeleggeren

**PDF** i løypeleggerens topplinje åpner utskriftsdialogen
(`components/UtskriftDialog.tsx`). Den lager PDF av løypa slik den står i
utkastet akkurat nå, også det som ikke er lagret som versjon. Valgene er løype,
målestokk, ark og hvordan lilla legges på; resten av påtrykket er som i
løypeleggeren.

Dialogen åpner med det løypefila sier — utsnitt, ark og målestokk per løype —
og ellers A4 i den retningen løypa ligger. Før noe lages, viser den hvor stort
arket blir og om løypa får plass på det: med et fast ark er utsnittet et
ark-stort vindu midt over løypa, så det blir kart helt ut til kanten, og løypa
må holde seg fem millimeter innenfor, der en vanlig skriver slutter å trykke.
Regnestykket står i `trykk/utskriftsvalg.ts`.

PDF-en lages i en web worker (`trykk/loypePdf.worker.ts`), så dialogen ikke
fryser mens et kart på tjue megabyte leses og tegnes. Etterpå lister dialogen
det rendreren ikke fikk tegnet slik filene ber om.

Fra hovedkartet, og for løypefiler fra OCAD, finnes det ingen PDF-knapp ennå:
løypeleggeren åpner bare Purple Pen-filer.

## Hvem du er

Første gang appen åpnes spør den om fornavn og etternavn, og slipper deg ikke
videre før den har fått det. Navnet settes på kommentarene du skriver, versjonene
du laster opp og postene du krysser av, og vises som fornavn og forbokstav —
«Ståle G.». Kort nok til å stå på en lapp i kartet, entydig nok i et lag der alle
kjenner hverandre.

Dette er ikke innlogging, og skal ikke bli det. Adgangen til et arrangement går
gjennom delingskoden; navnet er der bare for at de andre skal se hvem som har
gjort hva. Poenget med å se at post 31 er satt ut, er å vite hvem man skal spørre
om den. Navnet ligger på enheten og kan endres fra startskjermen; det som alt er
stemplet, beholder navnet det ble skrevet under.

### Rollen din

Ved navnet kan du velge en rolle i laget — løypelegger, merker, postutsetter,
kontrollør, prøveløper eller innhenter. Rollen er valgfri, ligger på enheten
sammen med navnet, og kan byttes fra startskjermen eller fra **Velg rolle** i
postlista.

Rollen er tildelingen sagt om hele løpet på én gang. Lista får et filter med
rollens navn — **Postutsetter (12)** — som viser postene der neste trinn er et
rollen gjør. Bare neste trinn teller: en prøveløper skal ikke se hver post som
ennå ikke er satt ut. Er trinnet tildelt en annen, er posten ikke din;
tildelingen er det mer presise av de to, og den vinner. Som tildelingen sperrer
rollen ingenting. Reglene står i `lib/rolle.ts`.

### Posisjonen din i kartet

Under **Del med klubben** kan du slå på **Del posisjonen min med klubben**. Da ser
de andre deg i kartet som en oransje prikk med navn, rolle og hvor gammel
posisjonen er. Den er av til du slår den på, og gjelder det ene arrangementet
på den ene enheten — og **bare ut dagen**. Ved midnatt slår den seg av, og
posisjonen fjernes fra serveren. Den som slo den på på løpsdagen og glemte
den, skal ikke vise fram hvor hen er dagen etter. Det som lagres er datoen den
ble slått på, se `delerIDag` i `lib/posisjon.ts`. Du ser de andre så lenge arrangementet er delt, også uten å
dele din egen.

Appen sender når du har gått et stykke, og ellers et livstegn i minuttet.
Serveren holder bare den siste posisjonen per enhet, i minnet, og glemmer den
etter et kvarter — ingen base og ingen historikk. Slår du av, fjernes den med
en gang. Se `lib/posisjon.ts`.

## Kommentarer i kartet

Løypelegging er en samtale: «her er det for tett, flytt posten hit», «denne
stien er ikke i terrenget lenger». Samtalen hører hjemme på stedet den gjelder,
og settes derfor rett i kartet — enten som en lapp på ett punkt, eller som en
pil fra et sted til et annet. Pila er formen man trenger for å forklare en
endring.

Pila settes med to trykk framfor å dras. Et dratt fingertrykk flytter kartet, og
å tegne ved å dra ville blitt en kamp mot panoreringen.

Geometrien ligger i kartmillimeter, samme system som postene. Det gjør at en
kommentar overlever en ny versjon av løypefila — den henger i terrenget, ikke i
fila. En lapp blir stående der den ble satt, også om posten den handler om
flyttes; det er nettopp forskjellen man vil se. Settes kommentaren mens en post
er valgt, noteres posten i tillegg, så det står i panelet hva den gjelder.

En kommentar kan besvares og merkes som løst. Det som er løst blir stående, men
dempet: å fjerne det ville skjult at spørsmålet har vært stilt, og nettopp det
er ofte verdt å vite når man står i terrenget og lurer på om noen har tenkt på
dette før. Uløste kommentarer ligger øverst i lista, uansett hvor nye de løste
er.

### Kommentar eller notat

En lapp er én av to ting, og skillet er hva den krever av andre:

- **Kommentar** — noe som må løses: «denne stubben er råtnet bort», «her kommer
  man ikke opp». Den står åpen til noen har gjort noe med den, og telles i merket
  på fanen. Den er en oppgave.
- **Notat** — en huskelapp: «hengt litt lavt», «snitsla går på venstre side». Den
  som leser det har nytte av det, men ingen skylder noe tilbake, og derfor har et
  notat hverken åpen/løst eller plass i opptellingen.

Uten skillet drukner de tre tingene som må ordnes i tjue lapper som bare er greie
å vite. Notatene er lysegule i kartet, som en huskelapp på papirkartet, og ligger
i sin egen bunke nederst i kommentarlista.

Begge deler kan skrives fra postpanelet, med hver sin knapp — det er der man står
når man har noe å si om posten, og lappen havner da på postens sted uten at man
må plassere den. Det som tegnes i kartet med lapp- og pilknappene er alltid en
kommentar: det man tegner der, er noe man vil ha svar på.

Posten hadde tidligere ett fritekstfelt for notat. Det ble overskrevet av den
neste som skrev noe, og det sto ingen steder hvem som hadde skrevet hva. Gamle
notat gjøres om til notat-lapper når basen oppgraderes. Id-en regnes ut av
arrangementet og posten framfor å trekkes tilfeldig: notatet lå på den
synkroniserte statusen, så hver telefon i laget har den samme teksten liggende og
oppgraderer hver for seg — med en tilfeldig id ville laget endt opp med én kopi
per telefon av hvert eneste notat.

## Postoversikten

Postlista svarer på hva som gjenstår. **Postoversikt** svarer på noe annet: alle
postene på én skjerm, sortert på kode, med status, utstyr, hvem som sist gjorde
noe, og hva som er skrevet på posten. Det er lista man trenger når man ikke er i
skogen — når enhetene skal programmeres, når bilen skal pakkes, og når noen spør
hvor langt laget er kommet.

Kodene sorteres som tall der de er tall: «31» skal komme før «100», og det gjør
den ikke i en vanlig tekstsortering. Poster uten kode — start, mål,
passeringspunkter — havner til slutt.

Oversikten tar med postene i alle løypene, ikke bare den valgte. Poster ingen
løype bruker, skal ikke settes ut, og står bak et eget valg («Ikke i noen løype»).
Med kodene under hverandre er **samme kode to steder** umulig å overse. Det er
ikke en smakssak: løperen stempler den ene og får den andre godkjent. Duplikater
får derfor sin egen advarsel øverst, en rød kode i tabellen og et utropstegn i
PDF-en, og de telles over alle postene i fila.

### Filtrene

Nitti poster i én liste er til å slå opp i, men ikke til å svare på «hvilke
trenger bukk». Tallene øverst er derfor knapper: statusene, taggene og det som er
verdt å se på. Filtrene snevrer inn sammen, og tallet på hvert valg regnes uten
valget selv, så det sier hva man får ved å trykke (`treff` i
`lib/oversiktsvisning.ts`). Et søk som bare er koder, leses som en liste: «31-38,
45». Kartutsnittet, regnearket og PDF-en har de samme postene som lista.

Gruppert etter løype viser overskriftene hvor langt hver løype er kommet, og
boksen i overskriften velger alle postene i den. En post i tre løyper står i alle
tre.

### Det som må ordnes

En tagg kan være et gjøremål: «Trenger bukk», «Må bygges», eller en egen med «Må
ordnes før løpet» (`Taggføring.ordnes`). Det merkes som ordnet på hver post, med
hvem og når (`Taggføring.ordnet`), og taggen blir stående, siden det som er
bygget, også skal rives. Alt ligger i `tagger` på statusen og flettes per tagg.
En eldre utgave av appen viser taggen uten ruta, og sender feltene videre urørt.

### Endringer på mange poster

`lib/masseendring.ts` regner ut hva hver post skal få, og App skriver det. Tre
ting er verdt å vite:

- **Poster som alt står slik, skrives ikke.** Er tre av tolv satt ut av Per, skal
  de ikke få Karis signatur av at hun setter resten.
- **En status som tar poster tilbake, spør først.** «Satt ut» på hele lista skal
  ikke ta kontrollen fra de fire som er kontrollert.
- **Siste endring kan angres**, men bare der den fortsatt står. Har noen i laget
  tatt posten videre i mellomtida, er det den endringen som gjelder.

Utvalget står etter en endring, og en post som er valgt, blir i lista selv om den
ikke lenger passer med filteret. Ellers ville tolv planlagte poster forsvunnet i
det de ble satt ut.

### Eksport til regneark og PDF

Lista kan tas ut av appen på to måter, fordi det er to behov:

- **Regneark** (`.csv`) til den som skal regne videre — sortere på status, legge
  sammen enhetene, lime inn i lista over enheter som skal programmeres.
  Kolonnene skilles med semikolon og fila begynner med et byterekkefølgemerke,
  som er det som skal til for at Excel med norsk landinnstilling leser den rett.
- **PDF** til den som vil ha lista på papir i bilen, der en telefon i regnet er
  en dårlig leseplass. Liggende A4, med overskriftsraden gjentatt på hver side og
  en sum nederst: poster, satt ut, stemplingsenheter, stativ.

PDF-en skrives for hånd i `lib/pdf.ts` framfor med et bibliotek. Dokumentet
består av streker og tekst i én font, de fjorten standardfontene ligger i
leseren, og et PWA-bygg som skal lastes ned av en telefon i skogkanten har ikke
råd til hundrevis av kilobyte for det. Det som skrives der er derfor bevisst
snevert: A4, Helvetica, en tabell med faste kolonner.

### Bildene av løypene, og filene til Livelox

**Plasseringen er inne i bildet, og ved siden av.** Hvert georeferert bilde ut av
appen (Eksport og Utskrift) har world-fil og `.prj`, og hjørnene sine inne i
fila (`lib/innebygdGeoref.ts`): en PNG som bildene Livelox selv laster ned (JSON
med `livelox.cornerCoordinates` i EXIF-feltet UserComment), en JPEG som
QuickRoute (`ImageCornerPositions` i APP0). World-fila er det kartprogrammene
leser, men den blir fort borte når bildet sendes videre alene.

**Til kartarkivet** (`lib/trykk/loypebildeEksport.ts`) blir hver løype tegnet med
trykket den har i Utskrift, uten nordlinjer og postbeskrivelse som standard. En
gaflet løype får ett bilde per variant, og postene i greinene varianten ikke går,
står halvt gjennomsiktige i greinas farge med bokstaven (`Løypevalg.andreGreiner`,
`Farge.dekning`). Alle bildene av løypa har samme ark. Kartet uten løype heter
`… .blank`, som i DOMA.

**Til Livelox** (`lib/trykk/livelox.ts`) er ZIP-en delt i `Kart/` og `Løyper/`,
etter de to sidene filene lastes opp på der. Valgene følger
[veiledningen deres](https://www.livelox.com/Documentation/EventOrganisers/Courses#importcourseprint)
og det Purple Pen gjør når det publiserer dit:

- Livelox legger trykket på plass slik: det finner starttrekanten i trykket, regner
  ut hvor de andre postene står i det av `MapPosition` i XML-fila og målestokken
  til kartet, og tilpasser de punktene til GPS-posisjonene. Regnet ut av tre
  løyper som ble lagt feil, i desember 2026: avviket var 0,1 %.
- **`MapPosition` har derfor y oppover. Det er et bevisst avvik fra normen**:
  `IOF.xsd` sier at y er antall enheter «below the center of the coordinate
  system». Condes, OCAD og Purple Pen skriver også y oppover (sett i filer fra
  Condes 9 og 11, OCAD 11 og Purple Pen 3), og IOFs egne eksempelfiler måler fra
  «the map's lower left corner». Med y nedover ble trykket dreid og for stort i
  Livelox, siden en speilvendt løype aldri passer.
- Løypetrykket er én SVG (`lib/trykk/svgSkriver.ts`) eller PDF per løype, i samme
  målestokk som kartet i ZIP-en (`liveloxMålestokk`, `Sidevalg.feltmålestokk`),
  beskåret til løypa og uten postbeskrivelse, ramme og tekst. I SVG-en er én enhet
  én millimeter, og numrene er bokstavformer i Nimbus
  Sans (`lib/trykk/skrifter/nimbusSans.ts`, laget av `scripts/nimbusformer.mjs`),
  URWs utgave av Helvetica: de ser ut som i PDF-en, uansett hvilke skrifter
  leseren har. Lisensen er AGPL, som appen. Arimo og Liberation Sans har de samme
  målene, men en fot under ettallet.
- Banene i SVG-en er skrevet som OCAD skriver dem: `M138.5,71.94 L141.2,70 C…`,
  med luft foran hver bokstav, komma i punktet og uten `Z`, og hver ring og strek
  er sin egen `<path>`. Livelox deler banen på luft og komma, og `L10 20C30 40`
  ga feilen «Invalid number of vertexStrings».
- Ringene og strekene blandes med kartet de legges oppå (`Trykkdekning`,
  `blandet`), og numrene er heldekkende med hvit kant. Det er standarden, og kan
  endres i «Avanserte innstillinger»:
  `mix-blend-mode:multiply` i SVG-en og `/BM /Multiply` i PDF-en, så lilla legger
  seg på kartet som trykkfarge. Det krever at programmet som legger filene oppå
  hverandre, kan det; ellers blir trykket heldekkende. Sida i PDF-en har ingen
  egen gjennomsiktighetsgruppe (`Sideoppsett.overlegg`), for Quartz (macOS)
  blander ikke det som ligger i en slik gruppe, med kartet under. Prøvd
  i Chromium, Poppler, Ghostscript og Quartz. En SVG i et `<img>` blandes
  aldri med det bak bildet.
- Trykket kan i stedet være gjennomsiktig, for programmer uten multiply.
  Dekningen står på hele laget (`opacity` på `<g>`, en gruppe med `/ca` i
  PDF-en), så streker som krysser hverandre, ikke blir mørkere der.
- Numrene har sitt eget lag, med den hvite kanten mellom dem og strekene. Kanten
  er en strek midt på omrisset av sifrene, så gjennom tallet ville man sett hvitt
  i stedet for kartet; den klippes derfor til utsiden (`lib/trykk/nimbus.ts`), og
  tallene tegnes som de samme bokstavformene også i PDF-en.
- Veiledningen til Livelox sier ikke noe om multiply, gjennomsiktighet eller hvit
  kant. Standarden ble valgt etter en prøve med et ekte løp i desember 2026.
- Starttrekanten er de tre hjørnene og tilbake til det første, som i OCAD, uten
  andre punkter. Ellers finner ikke Livelox den.
- IOF XML har GPS-posisjon på postene, men ikke kuttede ringer og flyttede
  numre. De er i trykket, så de to sammen gir begge deler. En `.ppen` har ingen
  georeferering.
- Oppløsningen Livelox anbefaler, er 0,75 piksler per meter i terrenget, og 2,5
  for sprint.

## Georeferering

Er kartet georeferert (mange nyere OCAD-filer er det), regnes GPS-posisjoner om
gjennom den ekte kartprojeksjonen, og ingen kalibrering trengs. UTM-sonene i
`ETRS89`- og `WGS84`-familiene støttes.

Et georeferert kart oppgir også sin egen **grivasjon** — vinkelen mellom
kartnord og rutenettets nord — og den er ikke en detalj å ta lett på. Papiret
skal dreies med *negativ* grivasjon på vei ut i rutenettet, akkurat slik
`ocad2geojson` dreier kartobjektene den tegner bakgrunnskartet av. Regner appen
løypene om på en annen måte, står postene skjevt i forhold til kartbildet, og
avviket vokser med avstanden fra kartets referansepunkt: én grad er 17 meter per
kilometer, så en post halvannen kilometer ute på et kart med fire graders
grivasjon havner hundre meter feil. Derfor går både kartstrekene, postene og
GPS-posisjonen gjennom den *samme* funksjonen — `mmToWorld` i `lib/geo.ts` — og
ikke gjennom hver sin kopi av den samme formelen. Biblioteket oppgir grivasjonen
i radianer og resten av appen i grader; oversettelsen skjer på ett sted,
`mapCrsFraOcad` i `lib/ocadGeoref.ts`.

Er kartet ikke georeferert — som er vanlig for eldre klubbkart — må brukeren
kalibrere: still deg på et gjenkjennelig punkt, trykk i kartet, la appen lese
GPS-en. To punkter med god avstand gir riktig skala og retning. Det siste er
verdt å merke seg: orienteringskart tegnes mot magnetisk nord, som ikke er det
samme som geografisk nord.

Regnestykket bak er en Helmert-transform: ensartet skala, rotasjon og flytting,
fire ukjente, altså to punkter for en entydig løsning. Kalibreringen viser derfor
alltid hva den utledet — målestokk, kartnord og avvik. Stemmer den utledede
målestokken dårlig med den kartet oppgir, er det et punkt som er målt inn feil,
og ikke noe appen kan rette opp.

### Georeferering i kartarkivet

Et kart i kartarkivet uten georeferering kan legges inn, men bare for
administratorene: uten georeferering har det intet omriss i terrenget, og
serveren gir det ikke til andre (`valgfrittOmriss` i `ruter/kartarkiv.ts`).
For en OCAD-fil georefereres det i arkivet («Georeferer kartet …»,
`lib/kartarkivGeoref.ts`): fila tegnes som ett bilde (`overlegg` i
utskriftsmotoren), og punkter pekes ut i bildet og i et bakgrunnskart med
`GeorefDialog`. Målestokken står i fila, så transformen er bare dreining og
flytting (Helmert med fast skala). Origo, grivasjonen og UTM-sonen skrives
inn i skalaparameteret (streng 1039) i en kopi av fila (`skrivGeoreferering`
i `lib/ocadKoordinatsystem.ts`; strengen flyttes bakerst i fila om den ikke
får plass), og kopien byttes inn som en ny fil. Resten av appen ser da et
vanlig georeferert kart. En OpenOrienteering Mapper-fil georefereres i Mapper.

### Kalibrering fra flyfoto

Kalibreringen over krever at man står ute i terrenget, på punktet. Den som legger
arrangementet inn kvelden før har hverken skogen eller GPS-en tilgjengelig, og
kan i stedet peke ut de samme punktene i et flyfoto: trykk på et gjenkjennelig
sted i orienteringskartet, og finn det samme stedet i bakgrunnskartet som åpner
seg. Resten av regnestykket er det samme — appen ser ingen forskjell på et punkt
målt med GPS og et pekt ut i et flyfoto, ut over at lista sier hvor det kom fra.

Tre kilder er tilgjengelige, alle åpne og uten nøkkel: flyfoto (Esri), Kartverkets
topografiske kart og OpenStreetMap. Flyfotoet er standardvalget, fordi det er
enkeltdetaljer man skal treffe — et veikryss, en husnov, en myrkant — og de er
lettest å kjenne igjen der. Kartverket er det bedre valget når man kjenner igjen
en sti eller en bekk framfor en form i terrenget. Norge i bilder ville vært det
opplagte norske flyfotoet, men tjenesten krever autentisering.

Dialogen viser to kart side om side: utsnittet av orienteringskartet rundt
punktet man trykket på, og bakgrunnskartet som skal flyttes. Begge har et
siktekors i midten, og de holdes i samme målestokk — zoomer man inn på det ene,
følger det andre etter. Uten utsnittet ved siden av er det ikke til å huske
hvilken av tre myrkanter man traff, og hele oppgaven er å kjenne igjen den ene
formen i den andre.

Posisjonen leses av i midten av kartet framfor der fingeren treffer. Et siktekors
kan sikte på en husnov mens en finger dekker hele huset.

Bakgrunnskartet åpnes så nær punktet som appen klarer å gjette: har kartet en
georeferering eller er ett punkt alt målt inn, regnes punktets antatte posisjon
ut og kartet står der. Ellers brukes utsnittet forrige punkt ble målt inn i, så
enhetens egen posisjon, og først til slutt hele Norge.

Dette er den ene delen av appen som krever nett. Flisene hentes fra kilden mens
dialogen står åpen, og caches ikke: kalibreringen gjøres én gang per kart, og
gjøres den hjemme, er det nettopp fordi man har dekning der.

### Å dra postene på plass

Kalibreringen over går den veien at man peker ut et sted og oppgir hvor det er.
Det forutsetter at man vet at noe er galt. Den vanligere situasjonen er motsatt:
postene tegnes oppå et flyfoto, og ringen ligger synlig ved siden av veikrysset
den skulle ligget i. Da er den korteste veien til et riktig kart å ta tak i
ringen og legge den der den hører hjemme. Hvert drag blir et anker — én post
flytter hele kartet, to gir også dreining og målestokk.

For et georeferert kart rettes ankrene oppå projeksjonen framfor å erstatte den
med en Helmert-tilpasning. Det er verdt forskjellen: projeksjonen regnes riktig
ut helt i kartkantene, mens en affin tilnærming bommer med titalls meter der.

Men det er en grense for hva dette bør få lov til å rette. Er kartfila
georeferert og koordinatsystemet riktig, er veien fra papir til projeksjonen
eksakt. Et referansepunkt som er satt feil gir da en **ren forskyvning** — det
kan ikke gi dreining, og det kan ikke gi feil målestokk. Utleder dragene slikt
likevel, er det sjelden fila som er gal; det er lesingen av den. Derfor viser
appen filas egne tall ved siden av de utledede, og sier fra når dreiningen
passerer en halv grad eller målestokken en halv prosent. Man får lov å lagre
uansett — en kartkonstruktør som har glemt å sette grivasjonen finnes — men det
skal være et valg, ikke noe som skjer stille mens man drar.

En håndkalibrering står i en annen stilling og måles ikke mot noe: der er
dreining og målestokk brukerens egne målinger, og de har ingen fasit å bomme på.
Regelen ligger i `justeringsavvik` i `lib/geo.ts`.

### Misvisningen i utskriften

Et o-kart er tegnet mot magnetisk nord slik den var da kartet ble laget, og
magnetisk nord flytter seg — i Sør-Norge omtrent 0,15–0,2° østover i året.
Et kart fra 2005 kan derfor ha nordlinjer som bommer med 2–3° mot et vanlig
kompass i dag, også om det ble dreid for misvisningen den gangen.

For et georeferert vektorkart regner utskriften ut begge retningene
(`lib/misvisning.ts`): hvor kartets «opp» peker i terrenget, målt gjennom
georefereringen der løypene ligger, og hvor magnetisk nord er på løpsdagen
etter World Magnetic Model 2025. Koeffisientene står i fila, så det trengs
ikke nett, og regnestykket er prøvd mot NOAAs egne testverdier. Er
forskjellen minst to grader, sier utskriften fra ved «Lag PDF» til den er
rettet, og den kan rettes i «Nordlinjer»: kartet og løypa
dreies på arket med den samme dreiningen treningskartene bruker, kartets egne
nordlinjer tegnes ikke, og nye tegnes mot magnetisk nord, slik at de står
parallelt med kanten av arket. Kartfila endres aldri.

De nye linjene står bare der kartet hadde egne. Karttegneren har kuttet
linjene ved tittelen, tegnforklaringen og utenfor det kartlagte, og hvert
stykke av de gamle linjene blir et rektangel så bredt som avstanden mellom
dem. De nye linjene, som går på skrå over de gamle, klippes til rektanglene,
og står 1 tomme på arket videre i endene, som i hvite felt. Tekst som står
vannrett i kartet (tittelen, tegnforklaringen, de fleste navnene), dreies
tilbake om sitt eget anker, så den står vannrett på arket; tekst på skrå,
som et navn langs en bekk, følger kartet. Avkrysningen «Vannrett tekst i
kartet står rett på arket» slår det av, og da dreies all tekst med kartet.

Kartsymbolene følger samme regel: det som ikke har fått noen retning, står
mot nord. Et punktsymbol eller et flatemønster som ikke kan dreies i OCAD
eller Mapper (uten «Rotatable»), eller som kan, men står på 0°, dreies
tilbake så det står mot magnetisk nord — en grop, en myrskravur. Et symbol
karttegneren har gitt en vinkel, følger terrenget og dreies med kartet.

Løypetrykket følger kartet der det hører til terrenget: strekkene,
trekanten som peker mot første post, ringklippene og kryssingspunktene.
Det som står mot nord, står mot magnetisk nord, altså rett på arket:
postnumrene, starttrekanten i «Alle poster» og i poengløyper,
piktogrammene for drikke, førstehjelp, parkering, informasjon og toalett,
kryssene for forbudt rute og skraveringen i forbudte og farlige områder.

Modellen er nøyaktig til omtrent en halv grad, og lokale avvik i berggrunnen
er ikke med. Et kompass med sonebalansering for Nord-Europa endrer ikke
regnestykket: balanseringen gjelder hvordan nåla heller, ikke retningen.

## Å finne fram til neste post

To ting hjelper den som går med telefonen i hånda.

**Postlista sorteres etter avstand** når GPS-en har fiks: nærmeste post står
øverst, med meterne til høyre på hver rad. Sorteringen gjøres innenfor hver
statusgruppe, ikke på tvers av dem. Spørsmålet i skogen er hvilken av postene
som *gjenstår* som er nærmest — en post man satte ut for en time siden skal ikke
legge seg øverst fordi man tilfeldigvis går forbi den.

Avstandene måles i ti meters trinn, ikke i hele meter. Telefonens posisjon
hopper noen meter for hver avlesing, og to poster som står omtrent like langt
unna ville ellers byttet plass i lista flere ganger i minuttet — under fingeren
til den som prøver å treffe en rad med hansker på.

**Kartet kan følge deg.** Knappen `◎` nederst til høyre sentrerer kartet på
GPS-prikken og holder det der for hver avlesing. Panorerer eller zoomer du selv,
slipper appen taket — kartet blir liggende der du la det, og knappen er veien
tilbake. Skillet går på om flyttingen kom fra en finger eller fra appen selv:
kartets egne bevegelser, som hoppet til en valgt post, slår ikke av følgingen.

Å velge en post eller en kommentar slår derimot av følgingen, uansett hvor
valget ble gjort. Det er en beskjed om å få se noe bestemt, og hadde følgingen
stått på, ville kartet dratt seg tilbake til GPS-prikken med én gang.

Begge deler krever at kartet er georeferert eller kalibrert — se
**Georeferering** over. Uten det vet ikke appen hvor du står i kartet.

**Appen spør om posisjonen først når den trengs.** Nettleseren spør i det
GPS-en startes (`startGps` i `lib/useGps.ts`), og den startes av Poster (etter
oppsettveiviseren i et nytt løp), kalibreringen og delingen av posisjonen
(`trengerGps` i `lib/gpsbehov.ts`), av posisjonsknappen i kartet, og på
startsida når et bakgrunnskart skal åpnes der du er eller UTM-sona til en
world-fil uten `.prj` må gjettes. Deretter går den til appen lukkes. Den som ser på et
klokkeløp fra resultatsida, blir aldri spurt. Bakgrunnskartet på startsida åpner
mens spørsmålet står, og flyttes dit du er når svaret kommer, hvis du ikke alt har
flyttet det selv (`flyttTilPosisjonen` i `lib/bakgrunnskart.ts`).

## GPX til GPS-klokke

Postlista har en knapp som laster ned postene som en GPX-fil — ett veipunkt per
post, med postkoden som navn og postbeskrivelsen som detalj. Fila kan overføres
til en GPS-klokke eller en håndholdt GPS, som da kan navigere til posten.

Det er en bevisst arbeidsdeling. Appen viser posten i orienteringskartet, som er
det man trenger de siste hundre meterne; klokka tar den lange biten dit, uten at
telefonen må være framme. Den som setter ut poster i ukjent terreng har ofte
klokka som eneste hjelpemiddel mellom postene.

Eksporten følger løypevalget i toppbaren: er «Alle poster» valgt, kommer alle
med; er én løype valgt, kommer bare den. Løypenavnet havner i filnavnet, slik at
to eksporter fra samme arrangement ikke overskriver hverandre.

Fila leser statusen, ikke bare løypefila. Er koden rettet på stedet eller ringen
dratt dit enheten faktisk henger, er det dét som havner i veipunktet — klokka
skal peke på posten som står der, ikke på planen. Notatet fra felt følger med som
kommentar.

Knappen krever at kartet er georeferert eller kalibrert. Uten det finnes ingen
kobling fra kartmillimeter til breddegrad, og et veipunkt uten riktig posisjon er
verre enn ingen fil. Se **Georeferering** over.

## Postringens størrelse

Ringen er ikke pynt. Størrelsen forteller hvor stort området rundt posten er, og
en ring i feil størrelse gir inntrykk av at posten er mer nøyaktig plassert enn
den er. Derfor følger appen normen: **5,0 mm ved 1:15 000**, altså 75 meter
terreng. Sprintnormen oppgir **6,0 mm ved 1:4 000**, altså 24 meter.

Skal kartet skrives ut i en større målestokk, forstørres symbolene med samme
faktor som kartet — 7,5 mm på en 1:10 000-utskrift, 10 mm på 1:7 500. Ringen
dekker de samme 75 metrene uansett. Det er dette OCAD og Purple Pen gjør når de
er satt opp etter normen, og det kan etterprøves: en ekte løypefil
har symbol 703 tegnet med diameter 7,50 mm på et
1:10 000-kart. `paatrykk.test.ts` måler appens regnestykke mot nettopp den
symboldefinisjonen.

**Utskriftsmålestokken leses fra løypefila.** Purple Pen har den per løype
(`<options print-scale>`), OCAD i utskriftsparametrene (parameterstreng 1026,
felt `a`). Den er sjelden lik kartets egen: et 1:10 000-kart trykkes gjerne i
1:7 500 til en mellomdistanse. Har løypeleggeren ombestemt seg siden, kan den
overstyres under **1:7 500**-knappen i toppbaren, sammen med valget mellom

- **forstørret fra normen** — anbefalt, og det normen krever, eller
- **fast normmål på utskriften** — 5 mm på papiret uansett målestokk. Noen
  løypeleggere gjør det bevisst: ringen skjuler mindre terreng, men sier
  samtidig mindre om nøyaktigheten.

To feil gjorde ringene for små tidligere, og de gikk i samme retning. Ringen
fulgte kartfilas målestokk framfor utskriftens, som ga 50 meter i stedet for 75
på et 1:10 000-kart. Og pikselregningen brukte 256 piksler som verdensbredde ved
zoom 0, mens MapLibre bruker 512 — en faktor to i seg selv. Til sammen ble
ringen tre ganger for liten.

### Valgt post

Fargene på ringene er alt i bruk: lilla for ikke utsatt, grønt for utsatt, rødt
for problem. En egen farge for den valgte posten ville tatt fra dem betydning, så
i stedet tones de andre ringene ned — ring og postnummer sammen. Nivået står som
`--dempet` i `styles.css`, ett sted å skru på: for lavt, og nabopostene
forsvinner; for høyt, og valget synes ikke.

Nedtoningen ligger på SVG-en inne i markøren, ikke på markøren selv. MapLibre
eier markørelementets `style.opacity` og skriver den tilbake til 1 ved hver
kartbevegelse, så en regel på `.postring` ville virket til første gang kartet
flyttet seg. Samtidig bygges symbolet bare om når det faktisk ser annerledes ut
— ellers ble hver ring reparset ved hvert klikk, og nedtoningen hadde ingenting å
tone fra.

## Serveren

Flere kan legge løyper og sette ut poster sammen. Det krever en server, og den
ligger i `server/`.

### Sette opp en tjeneste

Det som trengs, er en maskin med Docker (en Raspberry Pi 4 med 2 GB holder),
en adresse som peker dit, og portene 80 og 443 åpne:

```sh
git clone <repoet> o-loyper && cd o-loyper
cp .env.eksempel .env
$EDITOR .env                     # DOMENE, INNLOGGING og det den trenger
docker compose up -d --build     # bygger appen og starter den med Caddy
```

`docker-compose.yml` har Caddy med (`Caddyfile`), som henter og fornyer
sertifikatet selv. En oppgradering er `git pull` og samme kommando; dataene
ligger i volumet `o-loyper-data`. Den første byggingen tar noen minutter på en
Pi. Med `INNLOGGING=lokal` står lenka til den første administratoren i
`docker compose logs o-loyper`.

Har maskinen alt en proxy på 80 og 443, velges `docker-compose.proxy.yml` med
`COMPOSE_FILE` i `.env` (se `.env.eksempel`): da lages ingen Caddy, appen går
inn i proxyens nett (`PROXY_NETT`, standard `caddy_net`), og proxyen peker på
`loypelegging:8080`. Proxyen må sette `X-Forwarded-For` selv og ikke sende
videre det klienten skrev der (Caddy gjør det av seg selv), ellers kan
bremsen på innloggingen omgås.

Begge compose-filene kjører appen med skrivebeskyttet filsystem (`read_only`,
bare datavolumet og `/tmp` kan skrives), uten kapabiliteter (`cap_drop: ALL`)
og med `no-new-privileges`. I `docker-compose.yml` venter Caddy til
helsesjekken i bildet svarer. CI starter bildet på samme måte.

Én container, ingen database ved siden av. Så snart den er i gang, serverer den
både appen og `/api/*` på 8080 inne i containeren. Basen er
`o-loyper.sqlite` i datamappa; en base fra før navnebyttet
(`loypelegging.sqlite`) får det nye navnet ved oppstart.

Alt verten stiller inn, kommer fra miljøet (`.env`, som compose-filene sender
inn hele),
og er beskrevet i `.env.eksempel`. Serveren leser det ett sted,
`server/src/konfig.ts`, og starter ikke når oppsettet ikke henger sammen —
meldingen i loggen sier hva som mangler.

Bak en proxy som står i en container, når ikke proxyen vertens `127.0.0.1`.
Derfor er appen med i proxyens docker-nett, og proxyen peker på
`loypelegging:8080` — containernavnet og porten inne i nettet, ikke en port på
verten. Porten `127.0.0.1:8297` er publisert i tillegg, bare til loopback: en
vei inn for `curl` og feilsøking hvis proxyen ligger nede.

### Passordet

Hele tjenesten ligger bak ett passord. Det settes i en `.env`-fil i prosjektrota
— kopier `.env.eksempel` og fyll inn verdien:

```sh
cp .env.eksempel .env
$EDITOR .env        # APP_PASSORD=…
```

`.env` er utelatt fra git og fra docker-bildet, og passordet skal bli der.
`docker compose` leser fila selv og sender verdien inn i containeren; `npm run
server` leser den ved oppstart. Uten passord nekter serveren å starte, med en
beskjed i loggen. Et innebygd standardpassord ville betydd at en glemt linje i
oppsettet ga en tjeneste som så beskyttet ut og var det for alle som hadde lest
kildekoden.

**Ingen brukernavn.** Enheten som har skrevet passordet én gang, er godkjent for
all bruk. Godkjenningen ligger i en informasjonskapsel som varer 400 dager —
taket nettleserne setter — og den overlever både omstart av containeren og et
halvår i skogen. Poenget er at ingen skal måtte logge inn med hansker på og halv
dekning når posten skal krysses av.

Kapselen er signert med en nøkkel avledet av passordet, ikke en økt serveren
holder rede på. To ting følger av det: serveren kan startes på nytt uten at noen
faller ut, og et **passordbytte kaster ut alle enheter samtidig** — som er
nettopp det man vil når en telefon er kommet på avveie. Endre `APP_PASSORD` og
start containeren på nytt.

Sperra gjelder appfila like mye som `/api/*`. Hadde bare API-et vært stengt,
kunne hvem som helst brukt appen lokalt — den lagrer arrangementer i nettleseren
og virker uten dekning med vilje. En enhet som ikke er godkjent, får derfor en
liten innloggingsside i stedet for appen (`server/src/innlogging.ts`).
Helsesjekken `/api/helse` står åpen, så appen kan si fra når en adresse ikke
peker på en løypeleggingsserver; den røper ingenting utover at det står en her.

Ti feilede forsøk fra samme avsender i kvarteret gir en pause, og hundre for
tjenesten under ett. Det siste taket finnes fordi avsenderen bak proxyen leses
av `x-forwarded-for`, som kan settes fritt av den som kommer utenom proxyen.

#### Serveradressen

Hvilken adresse appen bor på utenfra, er `SERVER_URL`, for eksempel
`https://loyper.klubb.no`: med Caddy settes den av `DOMENE`, bak en annen
proxy står den i `.env`. Appen henter den fra `/api/konfig` ved
oppstart og bruker den til to ting: api-kallene, og delelenkene.

Det siste er grunnen til at variabelen finnes. Appen nås på flere adresser —
`127.0.0.1:8297` fra verten, en IP på lokalnettet — og en delelenke laget der
peker et sted mottakeren ikke kommer til. Uten adressen måtte hver telefon fått
den skrevet inn for hånd under **Del med klubben → Tilkobling**, og den er ikke
til å gjette. Det feltet virker fortsatt, og det som skrives inn der vinner over
`SERVER_URL` på den enheten.

Adressen leses ved oppstart, ikke under byggingen. Flyttes tjenesten, er det én
linje å endre og en omstart — `docker compose up -d` — og ingen ny bygging av
appen, som tar sin tid på en Raspberry Pi. Står variabelen tom, bruker appen
adressen den selv ble hentet fra, som er nok så lenge alle går inn samme vei.
Blir den satt til noe som ikke er en http- eller https-adresse, sier serveren
fra i loggen og starter uten den.

Til utvikling går den også uten Docker:

```sh
npm run build && npm run server   # DATA_DIR=./data, PORT=8080
```

### Innloggingsmåter og tilgangsnivåer

Hver klubb som setter opp sin egen server, velger selv hvordan folk logger inn,
med `INNLOGGING` i `.env`:

| Måte | Hva den er | Hva den gir |
| --- | --- | --- |
| `passord` | Ett felles passord (`APP_PASSORD`). Standard når linja er tom | Enheten er godkjent, og alle som er inne, kan alt |
| `eventor` | Brukeren hver enkelt har i Eventor (`EVENTOR_API_KEY`, `EVENTOR_ORGANISATION_ID`) | En bruker serveren kjenner igjen, og tilgangsnivåer i hvert arrangement |
| `lokal` | Brukere med brukernavn og passord på denne serveren, for klubber uten Eventor | Det samme som Eventor: brukere og tilgangsnivåer. Nye brukere kommer inn med en invitasjonslenke |
| `passkey` | Passnøkler, ved siden av en måte som gir brukere: `eventor,passkey`. Krever `SERVER_URL` | En som er logget inn, kan legge til en passnøkkel på enheten og slippe passordet der |

Flere måter skilles med komma, og innloggingssida får da en veksler. En måte er
en liten modul i `server/src/innloggingsmater.ts` som tar det som ble skrevet
i skjemaet, og svarer med hvem det er. Kapselen, økta, bremsen mot gjetting og
nivåene er felles og ligger utenfor (`adgang.ts`, `brukere.ts`), så en ny måte
er én funksjon og én linje i `MÅTER`.

Med Eventor sendes brukernavnet og passordet videre til Eventor sammen med
klubbens API-nøkkel, og lagres aldri her. Bare medlemmer av klubben slipper
inn. Rolletypen i `EVENTOR_ADMIN_ROLES` (standard 2) gjør en til administrator,
og person-id-ene i `EVENTOR_SUPERADMIN_PERSONER` til superadministratorer (se
«Roller på tjenesten» under). En bruker er inne i 180 dager; rollen fra Eventor
og medlemskapet leses på nytt ved hver innlogging.

Med `lokal` bor brukerne på serveren selv (`server/src/lokale.ts`). Ingen kan
registrere seg: en administrator lager en invitasjonslenke under «Innlogging» →
«Brukere og invitasjoner», sender den til den det gjelder, og mottakeren velger
navn, brukernavn og passord på sida lenka åpner. Lenka gjelder én gang, i to
uker. Et glemt passord løses likt, med «Nytt passord» på brukeren — serveren
har ingen e-post å sende noe med. Den første administratoren lages med en lenke
serveren skriver i loggen ved oppstart, så lenge ingen administrator finnes, og
blir superadministrator:

```bash
docker compose logs 2>&1 | grep -A1 'ingen administrator'
```

Passordene lagres med scrypt og eget salt. Eieren av et arrangement kan søke
opp de andre brukerne og gi dem tilgang.

**Roller på tjenesten.** Ved siden av nivåene i hvert arrangement har en
bruker en rolle på tjenesten (`ROLLER` i `src/lib/tilgang.ts`):

| Rolle | Kan |
| --- | --- |
| Bruker | Logge inn, lage egne kart og løp, og åpne det hen har fått tilgang til. Ikke kartarkivet, uten at en administrator har gitt det |
| Administrator | Styre brukerne (roller og kartarkivtilgang), kartarkivet, klubbens logoer og fargeoppsett og personvernet. Se hvilke arrangementer som ligger på serveren og hvem som har tilgang, be om tilgang, og slette dem — men ikke se løypene uten tilgang |
| Superadministrator | Det samme, og superadmin-modus. Rollen kommer fra oppsettet og kan ikke endres i appen |

En administrator blir en enten gjennom rollen i klubben i Eventor, eller ved
at en administrator utnevner en under «Innlogging» → «Brukere og tilganger»
(`BrukereDialog`, `PUT /api/brukere/:id`). Det som gis i appen
(`brukere.admin_gitt`, `brukere.kartarkiv`), røres ikke av innloggingen;
`brukere.rolle` er det kilden sier, og skrives over hver gang. Rollen fra
Eventor kan ikke tas bort i appen, og en superadministrator kan ikke endres
der i det hele tatt. Et medlem som ikke har logget inn ennå, kan legges inn fra
medlemslista (`POST /api/brukere`), så det som gis, står klart.

**Kartarkivet** er ikke for alle innloggede: en bruker ser kartene som er satt
til «Alle med tilgang til kartarkivet» først når en administrator har krysset
av «Kartarkiv» på hen (`Bruker.kartarkiv`, `harKartarkiv` i `api.ts`).
Administratorene ser alltid alt. Med det felles passordet finnes ingen brukere
å gi det til, og alle ser kartene som er lagt ut.

**Et kart til enkelte brukere.** Et kart kan gis til brukere hver for seg
(`kartarkivdeling`, `Arkivkart.deltMed`, `PUT /api/kartarkiv/:id/mottakere` med
`gi` og `ta`), uansett hvem det ellers er synlig for. De ser og bruker det uten
kartarkivet (`kanSeKart`), men styrer det ikke (`kanStyreKart`). Uten
kartarkivet er kartfila låst for dem, som under. Kartet må være georeferert.

**Bare bruke kartene.** Tilgangen til kartarkivet kan gis uten kartfilene
(«Kartarkiv: bruke» i `BrukereDialog`, `brukere.kartfiler`,
`Bruker.kartfiler`, `kanLasteNedKartfiler` i `adgang.ts`). Brukeren kan legge
løyper på kartene og skrive ut, men får ikke OCAD-fila: en kartversjon fra
kartarkivet (`MapRevision.arkivkart`, også de laget av den i
kartredigereren) er låst hos hen (`lib/kartfilrett.ts`). Appen tilbyr ikke
«Last ned» for den (Versjoner, Eksport, sikkerhetskopien), lagrer ikke fila i
IndexedDB, men i minnet, og `db.getMap` henter den fra løpet på serveren
(eller fra kartarkivet, når løpet ikke er delt og kartet er urørt) når den
mangler. En ny kartversjon av et låst kart krever at løpet er delt. Serveren
sender fila uten filnavn og med `no-store` (`harKartfiler` i `api.ts`), men
den må til nettleseren for at kartet skal tegnes, så det stenger ikke for
den som leter i utviklerverktøyene. Retten kommer fra `/api/okt`
(`kartfiler`) og huskes på enheten. Kolonnen står på for alle fra før, så de
som alt hadde kartarkivet, kan det de kunne.

**Administratorene og arrangementene.** En administrator kan selv skulle løpe,
og ser derfor ikke inn i arrangementer hen ikke står i tilgangslista til.
«Arrangementer på serveren» (`ArrangementerDialog`, `GET /api/arrangementer`)
viser bare navn, dato og hvem som har tilgang — aldri innholdet, og aldri
delingsnøkkelen. «Be om tilgang» (`POST /api/arrangementer/:id/foresporsel`)
legger en forespørsel til eierne, som får den som et spørsmål neste gang de
åpner appen (`Tilgangsforesporsler`, `GET /api/tilgangsforesporsler`, svaret
til `POST /api/events/:kode/tilgangsforesporsler/:brukerId`). «Slett»
(`DELETE /api/arrangementer/:id`) skrives i loggen og legger arrangementet i
papirkurven.

**Papirkurven.** Et slettet arrangement får et tidspunkt i `events.slettet`
(`Store.leggIPapirkurven`), og finnes fra da ikke for noen: oppslagene på
nøkkelen og id-en (`finnArrangement`, `finnArrangementId`,
`finnArrangementPåId`), listene i `brukere.ts` og klokkeløpene
(`klokkelop.ts`) ser bort fra det, så verken appen, en klokke, en gjestelenke,
resultatsidene eller arrangørsystemet kommer til det. Alt det eier, står
urørt. En administrator ser papirkurven nederst i «Arrangementer på serveren»
og gjenoppretter med `POST /api/arrangementer/:id/gjenopprett`. Etter
`PAPIRKURV_DAGER` (30) sletter den faste oppryddingen det for godt
(`Store.tømPapirkurven`, `slettArrangement`): versjonene, filene, vedleggene,
statusene, sporene og klokkeløpene. Å dele et arrangement som ligger i
papirkurven på nytt, avvises med 409 `i-papirkurven`.

Med `VARSEL_URL` satt får arrangørsystemet et ping når et arrangement slettes
(`arrangement-slettet`) og når det gjenopprettes (`arrangement-gjenopprettet`),
med bare id-en, signert som de andre (`lagArrangementsvarsler` i `varsel.ts`).
Mottakeren rydder bort koblingen sin ved det første; etter en gjenoppretting
kobles løpet på nytt der. Et løp koblet fra arrangørsystemet får tilgangene sine
derfra som før (`PUT /api/events/:kode/tilganger/tjeneste`); rollen på tjenesten
endrer ikke nivået noen har i et arrangement.

**Superadmin-modus.** En superadministrator er til vanlig som alle andre: hen ser og
endrer bare arrangementene hen selv har laget eller fått tilgang til. Under
«Innlogging» kan hen slå på superadmin-modus, og er da eier i alle
arrangementene på serveren — også dem ingen står som eier av (som dem fra tida
med felles passord) og dem andre har lagret uten å dele — og ser dem under «På
serveren» på startsida. Så lenge modusen står på, ligger en dempet rød ramme rundt
hele skjermen, med «Avslutt» øverst. Modusen ligger på økta: den gjelder bare
nettleseren den ble slått på i, slår seg av selv etter åtte timer, og serveren
skriver i loggen hver gang den slås på eller av. En administrator har ikke
modusen.

En passnøkkel (passkey) er en snarvei til en bruker som alt finnes, ikke en måte
for seg selv. Den som er logget inn, legger den til under «Innlogging» (knappen
med navnet øverst til høyre), og logger siden inn med fingeren, ansiktet eller skjermlåsen fra
knappen «Logg inn med passnøkkel». Nøkkelen bindes til vertsnavnet i
`SERVER_URL`, så serveren starter ikke med `passkey` uten den, og en nøkkel
følger ikke med om tjenesten flytter til et annet navn. Den spør ikke Eventor på
nytt, og virker derfor bare i 400 dager etter siste innlogging der. WebAuthn-
sjekken gjør `@simplewebauthn/server`, den eneste pakka serveren har
(`server/package.json`, installert i bildet); den lastes bare når `passkey` er
slått på (`server/src/passkey.ts`).

Når serveren kjenner brukerne, har hvert arrangement fire nivåer
(`src/lib/tilgang.ts`):

| Nivå | Kan |
| --- | --- |
| Innsyn | Se kartet, løypene og poststatus |
| Felt | Det samme, og føre poster, kommentere, oppgaver, spor og klokke |
| Løypelegger | Det samme, og løypeversjoner, klasser, kartversjoner, georeferering og kartopplysninger |
| Eier | Alt, og hvem som har tilgang |

Den som deler arrangementet, blir eier. Andre får nivået eieren har valgt for
delelenka (standard felt) første gang de åpner den, og står fra da av i lista
under «Tilganger» i Oppsett, der eieren kan endre nivået eller
stenge noen ute. Serveren håndhever det: hver rute som endrer noe, står med
retten den krever i `KREVER` i `server/src/api.ts`, og en rute som mangler
der, stanser serveren ved oppstart. Appen skjuler Kart og Løyper for dem som
ikke kan endre dem.

En annen tjeneste hos samme vert, som et arrangørsystem, kan ikke logge inn med
Eventor. Den slipper inn med `TJENESTE_NOKKEL` i `Authorization: Bearer …`, og
er eier av alt.

Tjenesten kan også si hvem som skal ha tilgang, med
`PUT /api/events/:kode/tilganger/tjeneste` og kroppen
`{ kilde: 'eventor', folk: [{ eksternId, navn, nivå }] }`, der `eksternId` er
person-id-en i Eventor. Det er hele lista fra tjenesten: de som ikke står der
lenger, mister tilgangen, og personer som ikke har logget inn her ennå, får
tilgangen klar til de gjør det. Arrangørsystemet sender den for løpene som er
koblet hit, ut fra rollene der. Nivået eieren har satt for hånd, blir stående,
og første sending stenger delelenka til eieren åpner den igjen.

### Hvorfor den ser ut som den gjør

**Ingen avhengigheter.** SQLite er innebygd i Node (`node:sqlite`), og
TypeScript kjøres rett av Node, som stripper typene. Det er ikke sparsommelighet
for sin egen del: uten native moduler bygges bildet like greit for arm64 som for
x86, og en Raspberry Pi slipper å kompilere noe som helst. Det er også derfor
serveren ikke har noe byggesteg — bare appen har det.

**Selvhostet framfor en ferdig plattform.** Et selvhostet Supabase er Postgres,
Kong, GoTrue, Storage og Realtime for å få noe som her dekkes av noen hundre
linjer. Appen delte tidligere status gjennom Supabase, men den koblingen er
fjernet: den kunne bare status, mens kommentarer og versjoner måtte gå gjennom
serveren likevel.

**SQLite for metadata, filer på disk.** En OCAD-fil er gjerne åtte megabyte, og
en base som vokser med det for hver versjon blir tung å kopiere ut. En mappe med
filer kan sikkerhetskopieres med `rsync`. Begge ligger under `/data`, som er et
volum — en oppgradering av bildet tar ikke med seg dataene.

Det er også dette som gjør oppryddingen billig: filer fra arrangementer som er
over et år gamle slettes fra disk ved oppstart og deretter én gang i døgnet, uten
at basen røres og uten noen `vacuum` etterpå. Radene blir liggende som
historikk — en revisjon uten fil er en form serveren allerede kjenner, se
`hasFile` i `ruter/versjoner.ts`. Reglene står i `src/lib/opprydding.ts` og er de samme som
appen bruker på sin egen base; se [Gamle versjoner ryddes bort av seg
selv](#gamle-versjoner-ryddes-bort-av-seg-selv). En Raspberry Pi kan stå i
måneder uten omstart, så oppstarten alene ville ikke vært nok — og en cron-jobb
ved siden av containeren ville vært en ting mer å sette opp, og en ting mer å
glemme.

Den samme jobben tar restene etter det som aldri ble ferdig eller er gått ut
(`ryddRester` i `index.ts`): midlertidige filer fra avbrutte opplastinger
(`*.tmp.<uuid>`, eldre enn et døgn), kart i kartarkivet som aldri fikk fila
si, og utløpte økter og invitasjoner.

### Å dele et arrangement

**Del med klubben** → **Del dette arrangementet** laster opp gjeldende løypefil og
bakgrunnskart, og gir en delingsnøkkel og en lenke. Den som får lenka, trenger
ingen filer: appen henter kartet og løypene selv, og er i gang.

Det er den tunge halvdelen som manglet. En løypefil er lett å sende i en
meldingstråd, men et orienteringskart på åtte megabyte er det ingen som gidder å
lete etter i innboksen mens de står ved bilen og skal ut — og uten kartet viser
appen ingenting.

Nøkkelen og revisjons-id-ene beholdes som de er hos alle. Det er ikke en detalj:
status er nøklet på arrangement-id og post-id, og en enhet som ga dem nye id-er
ville sett ut som et helt nytt arrangement for de andre. «Versjon 3» ville
dessuten betydd noe forskjellig fra telefon til telefon.

Opplastingen kan tas opp igjen. Nøkkelen lagres på arrangementet med en gang den
finnes, og hvert steg tåler å gjentas, så en opplasting som ryker i skogkanten
kan fortsette på samme nøkkel framfor å begynne forfra med en de andre må få på
nytt. Peket til gjeldende versjon settes til slutt, når filene faktisk ligger
der — ellers ville et avbrutt forsøk etterlatt et arrangement som viste til
filer som aldri kom fram.

Løypefila er valgfri i delingen, kartfila er det ikke. Revisjonen bærer løypa
ferdig tolket, så den som blir med ser postene uansett; originalfila følger med
når den finnes, slik at versjonen også kan lastes ned igjen i formatet den kom
i. Uten kartfila ville derimot delingen sett vellykket ut og endt i en tom
skjerm hos noen andre, og appen nekter derfor å dele uten den.

#### Originalfila finner veien til alle

Alle i laget skal kunne skrive feltrettelser tilbake i løypefila, ikke bare den
som lastet den opp. Det krever at originalfila ligger på enheten, og der er
opplastingen i to steg det svake punktet: først revisjonen, så fila. Ryker
dekningen mellom dem — som den gjør i en skogkant — blir raden stående på
serveren uten fil.

Det er ikke noe metadataene alene avslører, for løypa vises like fullt: en
løyperevisjon bærer den ferdig tolkede løypa, og den tas i bruk uten å vente på
originalfila. Å vente ville holdt laget tilbake fra en løype de skal ut på. Men
uten fila er det ingenting å skrive rettelsene inn i, og versjonen kan ikke
lastes ned i sitt eget format.

Derfor spør hver synk etter det som mangler, i begge retninger, for versjonene
som er i bruk:

- **Opp** — har serveren raden uten fil, mens enheten har fila, lastes den opp.
  Uten dette var en commit der fila røk permanent strandet: revisjonen er ikke ny
  lenger, så den vanlige opplastingen hopper over den, og resten av laget ville
  aldri sett versjonen. Fila tar peket med seg når den kommer fram.
- **Ned** — har serveren fila, mens enheten mangler den, hentes den. Fila kan ha
  kommet opp først etter at versjonen ble tatt i bruk her, og da kom sjansen
  aldri igjen av seg selv.

Bare versjonene som er i bruk fylles ut. Det er dem noen faktisk trenger fila
til, og å ta alle ville kjempet mot oppryddingen på serveren, som med vilje
sletter filene til gamle versjoner og beholder nettopp dem som er i bruk. Når alt
er på plass — det vanlige — koster det ingen overføringer, bare et oppslag i
lista appen alt henter.

#### Arrangementer opprettet i arrangørsystemet

Ledelsen kan opprette arrangementet herfra i arrangørsystemet, før løypeleggeren
har noe å laste opp. Da finnes arrangementet på serveren med navn, dato og
nøkkel, men uten løypefil og kart. Den som åpner lenka, får ikke en feilmelding,
men skjemaet for et nytt arrangement med navn og dato fylt ut: velg løypefila og
kartet, så lages arrangementet på enheten med serverens id og nøkkel, og deles
med én gang (`TomtDeltArrangement` i `src/lib/deltarrangement.ts`). En ny id
ville gjort det til et annet arrangement enn det arrangørsystemet er koblet til.

#### Advarsel når løypefila ikke stemmer med klasseplanen

Planen brukes også til å holde løypefila opp mot det som er bestemt
(`src/lib/planavvik.ts`, `Planvarsel`). Advarselen står der fila velges: i
skjemaet for et arrangement som venter på filene, og under Versjoner når en ny
løypefil er lest, før den tas i bruk. Planen lagres på enheten ved synk
(`StoredEvent.plan`), så sjekken virker uten dekning. Den hindrer aldri en
opplasting, og ingenting nytt sendes til arrangørsystemet, som oppdager avviket selv.

Sammenlikningen går på klassene, ikke løypenavnene: «Løype 1» i planen og «1» i
fila er samme løype når de samme klassene går den. Klassene leses som i
arrangørsystemet (klassefeltet, ellers undertittelen delt på `,` `;` `/` `og` `&`) og
sammenliknes normalisert, så «H 21-» og «H21» er samme klasse. Avvikene er
klasser som mangler i fila, klasser som ikke står i planen, og klasser som går
en annen løype enn i planen. Løyper uten klasser i fila gir bare en mild merknad.

#### Postmarkeringen

Oppsettveiviseren spør i et nytt løp hva som står ute på postene: `ekt`,
`emitag`, `merkebånd` eller `ingen` (`src/lib/postmarkering.ts`). Svaret deles
med laget i feltet `postmarkering` (`PUT /api/events/<nøkkel>`, retten `løyper`;
`null` er at ingen har svart), og den siste som sender, vinner. Uten svar er
appen som før feltet fantes. Det avgjør:

- hvilke sjekkpunkter som foreslås (`forslagFor` i `lib/oppgaver.ts`),
- trinnene et løp begynner med: uten merkerunden når posten selv er et
  merkebånd, og uten innhentingen når ingenting står ute (`trinnFor`). Byttes
  svaret, følger trinnene med så lenge ingen har valgt dem selv
  (`trinnVedPostmarkering`),
- streng modus, som er av når postene ikke har noen kode å taste,
- om stemplingsenhetene telles i postpanelet, postoversikten og eksporten.

#### Postregisteret fra utstyrsregisteret

Arrangørsystemet har klubbens utstyrsregister, og vet dermed hvilke postenheter
klubben har, hvilket brikkesystem de hører til (emiTag eller Emit med EKT), og om
noen har meldt et avvik på en av dem. Det sendes hit som arrangementets
**postregister** (`postregister` i `POST /api/events` og `PUT /api/events/<nøkkel>`;
`null` tar det bort): `{ system, units: [{ code, avvik, opptatt }] }`, alt silt
på løpets brikkesystem. Det ligger på arrangementet (kolonnen `postregister`),
og appen sender det aldri selv, så en vanlig synk lar det stå. Synken tar det
med ned på enheten (`StoredEvent.postregister`), så det også virker uten
dekning (`src/lib/postregister.ts`).

Registeret brukes bare når løpet går med det samme systemet: er
postmarkeringen (under) satt til noe annet, er enhetene i registeret ikke dem
som skal ut (`registerFor` i `src/lib/postmarkering.ts`).

Appen bruker det til tre ting, med hver sin styrke:

- **Forslag:** kodene som er ledige og uten avvik står i skjemaet før løypefila
  er lastet opp, nederst i tekstlista i utkastet, og i postoversikten. Purple
  Pen-utkastet begynner nummereringen på den første ledige koden.
- **Liten merknad:** koder i løypa som ikke står i registeret. Det er slik et
  første utkast ser ut, med kodene løypeprogrammet delte ut, og står bare som en
  grå linje i postoversikten og «ikke i registeret» i raden.
- **Stor advarsel:** koder der enheten har et åpent avvik. Rød boks i
  postoversikten og en rød linje over kartet.

Koden som gjelder er feltets, ikke løypefilas: er enheten byttet i skogen, er
det den nye koden som holdes opp mot registeret.

#### Utkast til løypefil fra klasseplanen

I arrangørsystemet bestemmes klassene og løypene før løypeleggeren tegner noe: hvilke
klasser løpet har, og hvilke som går samme løype. Planen følger med når
arrangementet opprettes (`plan` i `POST /api/events`), og sendes på nytt når den
endres der (`plan` i `PUT /api/events/<nøkkel>`; `null` tar den bort). Den ligger
på arrangementet (kolonnen `plan`), og appen selv sender den aldri, så en vanlig
synk lar den stå.

Skjemaet for filene viser planen og gir utkastet til nedlasting
(`src/lib/utkast.ts`):

- **Purple Pen** (`.ppen`): løypene i rekkefølge, uten poster, med klassene i
  undertittelen. Kartet er et navn Purple Pen ikke finner, så programmet spør
  etter kartfila når utkastet åpnes. Sprint settes opp i 1:4000 og sprintnormen.
- **Liste** (`.txt`): løypene med nivå og klasser, til OCAD og andre programmer.
  En OCAD-fil kan ikke bygges fra bunnen, og IOF XML krever minst én post i hver
  løype, så der lages løypene i programmet med lista ved siden av. Tekstfila er
  den vanlige, fordi alle kan åpne den. Under «Andre formater» ligger den samme
  lista som regneark (`.csv`).

Arrangørsystemet henter de samme filene, bak passordet som alt annet:

```
GET /api/events/<nøkkel>/utkast.ppen
GET /api/events/<nøkkel>/utkast.txt
GET /api/events/<nøkkel>/utkast.csv
```

Uten plan svarer de `404` med koden `ingen-plan`. Utkastet bygges ved hver
henting, så det følger planen slik den er.

Purple Pen-fila er ikke prøvd i Purple Pen selv: den leses av `parsePpen`, og
har de samme elementene som en fil programmet har skrevet.

### Personvern

Serveren lagrer personopplysninger: navnene i laget, og for klokkeløpene
løpernes navn, tider og GPS-spor. Det som gjelder, står i
personvernerklæringen på `/personvern` (`server/src/personvern.ts`), åpen for
alle og lenket fra innloggingssida, resultatsidene og foten av startsida.
Den skrives ut fra oppsettet — innloggingsmåtene, levetiden for sporene
(`SPOR_LEVETID_DAGER`), Eventor og arrangørsystemet — og verten fyller inn hvem
som er ansvarlig og hvor man spør (`PERSONVERN_ANSVARLIG`,
`PERSONVERN_KONTAKT`).

Et nytt klokkeløp er **privat**: resultatene og sporene ses bare av dem som er
logget inn, til verten gjør løpet offentlig (`lesNyttløp` i
`lib/klokkelop.ts`; løp fra før valget fantes, beholder det de hadde).
Et offentlig løp står i løpsarkivet (`/lop`) uten innlogging først når kartet
og sporene er åpne (`kanSes`): lenka har koden, og den som har koden, kan
hente postene som en klokke (`/api/klokke/koble`). Løypa som er tegnet ved
løpet (`server/src/loypetegning.ts`), følger det samme: før kartet er åpent,
står bare en starttrekant, også for den som er logget inn. Tegningen har verken
koder eller koordinater.
Klokka får vite det (`o` i oversikten) og sier «Del med klubben» i stedet
for «Offentlig».

Med en tjenestenøkkel kan et kartarkiv hos verten hente klokkeløpene, med
navn, klubb, tider og spor, også fra et privat løp, og lista over
arrangementene en person har tilgang til, med kartet og løypene (se «Et
kartarkiv utenfor appen»). Erklæringen sier det når `TJENESTE_NOKKEL` er satt
(`Personvernoppsett.tjenestenøkkel`), og at det som er hentet, ikke slettes
der når det slettes her.

Når en løper ber om innsyn eller sletting, søker administratoren på navnet
eller Eventor-ID-en under «Innlogging» → «Innsyn og sletting for en løper …»
(`PersonvernDialog`, `lib/personvern.ts`). Rutene under `/api/personvern`
(`sok`, `utdrag`, `slett`) går på tvers av løpene og arrangementene, og er for
en administrator eller alle med det felles passordet. Et resultat tar sporet
sitt med seg når det slettes. Loggen sier hvem som slettet og hvor mye, ikke
hvem det gjaldt.

### Navnet på tjenesten

`INSTANSNAVN` gir tjenesten et eget navn, for eksempel «Heimby-løyper». Appen
bygges med navnet O-løyper, og serveren skriver det om i `index.html` og
manifestet når den sender dem (`server/src/appnavn.ts`), så navnet er en
linje i `.env` og en omstart. Appen leser det av sida (`lib/appnavn.ts`),
og innloggingssida, invitasjonssida og personvernerklæringen får det samme.
Klokkeappen og `creator` i filene appen lager, heter fortsatt O-løyper.

### Koblingen til arrangørsystemet

Et arrangørsystem kan brukes når det svarer på rutene beskrevet her
(`/api/loypelegging/…`) og signerer på samme måte.

Det meste under er en egen modul som er **av som standard**, så O-løyper står
for seg selv: `ARRANGORSYSTEM=på` i `.env` slår den på (se `.env.eksempel` og
`server/src/konfig.ts`). Uten den tar serveren ikke imot og gir ikke ut
klasseplanen og postregisteret (`utenArrangørsystem` i `api.ts`; det som står lagret,
blir liggende), utkastene av klasseplanen svarer 404, og brikketidene hentes
bare fra Eventor. `/api/konfig` sier om den er på, og appen husker svaret
(`lib/arrangorsystem.ts`) og skjuler det som hører til den, også i hjelpen (`arrangør`
på radene i `lib/hjelp.ts`). IOF XML-fila, varslene (`VARSEL_URL`),
tjenestenøkkelen og tilgangene en tjeneste setter, er ikke laget for
arrangørsystemet og virker uten modulen.

Arrangørsystemet trenger løypene — postkodene, rekkefølgen, lengdene og hvilke
klasser som går hvilken løype — og den trenger dem slik de er *nå*. Eksporten
fra Purple Pen eller OCAD er nettopp det som blir glemt når en post flyttes
kvelden før løpet. Derfor ligger løypene alltid klare herfra, i formatet
arrangørsystemer leser:

```
GET /api/events/<nøkkel>/iof.xml
```

Svaret er IOF XML 3.0 `CourseData` for **versjonen som er i bruk**. Adressen er
den samme hele arrangementets levetid, og fila bygges for hvert kall framfor å
lagres ved siden av versjonen — da finnes det ingen kopi som kan bli hengende
etter. Navn og dato er arrangementets egne, ikke tittelen løypefila bar.

Endepunktet ligger bak passordet og nøkkelen som alt annet: logg inn én gang
med `POST /api/logg-inn` og ta vare på kapselen. Før noen har lastet opp
løyper, svarer det 404 med koden `ingen-løype`.

| Hode | Betydning |
| --- | --- |
| `ETag` | Merke regnet av innholdet. Send det tilbake i `If-None-Match`, og svaret er 304 uten kropp så lenge løypene er de samme. |
| `X-Loypeversjon` | Versjonsnummeret laget ser i appen. |

**Hva som står i fila.** Poster med kode som id — start og mål uten kode heter
`S1` og `F1`, passeringspunkter `X1` — løypene med lengde, stigning og
strekklengder målt om knekkene, og én `ClassCourseAssignment` per klasse
løypeleggeren har ført på løypa. Kartbytte og kartutdeling er ikke poster i
IOFs forstand og utelates. Posisjonene står i kartets millimeter (`MapPosition`,
med y oppover, som i Condes, OCAD og Purple Pen, og ikke nedover som skjemaet
sier), ikke i lengde- og breddegrad: georefereringen lever på enheten og når
aldri serveren. En løype uten poster utelates, for skjemaet krever minst én.
Fila er validert mot IOFs eget skjema (`IOF.xsd`, versjon 3.0) med `xmllint`.

Den samme fila kan lastes ned for hånd fra **Eksport** i appen, under
**Løypene**. Der sier dialogen fra når det finnes feltrettelser som ikke er
skrevet inn i en versjon ennå, og som derfor ikke er med.

**Feltrettelsene er ikke med uten at det bes om dem.** Standardsvaret er
versjonen slik den er, altså fila kartene trykkes fra. `?felt=1` skriver i
tillegg inn det som er rettet i skogen — koden som faktisk henger på enheten,
ringen dratt dit posten står. Det er utgaven tidtakeren vil ha: løperen
stempler koden som henger der, ikke den som sto i planen.

Resultatene i et klokkeløp kan lastes ned i dialogen som IOF XML 3.0
`ResultList` (`src/lib/klokkelopeksport.ts`), med strekktidene, plassen og for
gaflede løyper løypa hver løper løp. En post godkjent uten tid er en `SplitTime`
uten `Time`, en løper som er ute, er `Active` (og lista er da `Snapshot`), og
poster tatt i feil rekkefølge gir `MissingPunch`.

#### Pinget om ny versjon

Å spørre ofte er én måte å holde seg fersk på. Den andre er at serveren sier
fra: i det en ny løypeversjon tas i bruk, sendes en `POST` til adressen i
`VARSEL_URL`.

```json
{
  "hendelse": "ny-loypeversjon",
  "eventId": "…",
  "revisjonId": "…",
  "versjon": 3,
  "tidspunkt": "2026-07-20T10:00:00.000Z"
}
```

Pinget bærer hverken løypene eller delingsnøkkelen. Det er en beskjed, ikke en
leveranse: Arrangørsystemet kjenner arrangementet på id-en og har nøkkelen fra da
det ble opprettet, og henter `iof.xml` når den selv vil. Løyper før et løp skal
ikke ligge i en forespørsel som går ut av huset uten at noen ba om dem.

Er `VARSEL_HEMMELIGHET` satt, signeres kroppen med HMAC-SHA256, og signaturen
står i hodet `X-Loypelegging-Signatur` som `sha256=<hex>`. Mottakeren regner
det samme over kroppen slik den kom, og vet da at pinget er vårt. Begge
variablene settes i `.env`, og begge er valgfrie.

Det sendes bare når peket faktisk flyttes — appen sender hele arrangementet ved
hver synk, og et ping per synk ville lært mottakeren å overse dem. Det gjøres
ett forsøk, uten kø: et ping som ikke kom fram, er ikke tapt arbeid, for fila
ligger der, og `ETag` forteller den som spør senere at den er ny. En mottaker
som vil være sikker, gjør derfor begge deler — lytter på pinget, og spør en
gang iblant likevel. Feltrettelser gir ikke dette pinget; de er ikke en ny
versjon før løypeleggeren har gjort dem til en.

#### Pinget om poststatus

I arrangørsystemet står arbeidet i skogen også som oppgaver i oppgavelista: «Merk
postene i terrenget», «Sett ut postenheter», «Organiser prøveløping», «Ta inn
poster». Det er de samme trinnene postene går gjennom her, og oppgavene der
følger dem: en oppgave som følger trinnet *satt ut*, viser «23 av 31 poster er
satt ut», blir påbegynt når den første posten er satt ut, og ferdig når alle
er det. Ingen skal måtte krysse av det samme to steder.

For at oppgavelista ikke skal henge etter skogen, sier serveren fra når laget
fører noe på postene, til den samme adressen og med den samme signaturen:

```json
{
  "hendelse": "poststatus",
  "eventId": "…",
  "tidspunkt": "2026-07-20T10:00:00.000Z"
}
```

Pinget bærer bare id-en. Hva som er ført, henter mottakeren selv fra
`GET /api/events/<nøkkel>/status`, der `state` er trinnet posten står på og
`utført` hvem som tok den til hvert trinn. `utført` er det som gjør at en post
som er satt ut og siden meldt som problem, fortsatt teller som satt ut.

**Samlet, ikke per post.** Den som setter ut poster, fører en post i minuttet,
og en telefon som kommer i dekning sender en hel runde på en gang. Det første
som føres, starter en ventetid på fem sekunder, og alt som kommer innenfor den
går i samme ping (`lagStatusvarsler` i `server/src/varsel.ts`). Det sendes bare
når noe faktisk ble skrevet: appen sender statusene den har ved hver synk, og
dem serveren alt kjenner, gir ikke noe ping.

Som det andre pinget gjøres det ett forsøk, uten kø. Arrangørsystemet henter
statusen hvert kvarter uansett, så et ping som ikke kom fram, betyr bare at
oppgavelista er litt senere ute.

### Garmin-klokke

En Garmin-klokke kan hente postene og krysse dem av. Klokkeappen (Connect IQ,
Monkey C) ligger i `klokke/`, med egen bruksanvisning i `klokke/README.md`;
dette er serverens halvdel, som den snakker med.

Klokka må vite adressen til serveren. Den settes i app-innstillingene i
Garmin Connect, eller bygges inn som standard med `KLOKKE_SERVER` (eller
`klokke/standardserver.txt`, utenfor git) når `klokke/bygg.sh` kjøres.

Klokka når ikke appen på telefonen — Connect IQ slipper bare til mobilapper
bygget med Garmins SDK. Den gjør HTTPS-kall gjennom Garmin Connect, og møter
derfor resten av laget på serveren:

```
klokke ──Bluetooth──> Garmin Connect ──> serveren <──> appen på de andre enhetene
```

**Kobling.** Under «Del med klubben» lager «Koble klokke» en kode på seks sifre
som gjelder i ti minutter og én gang. Klokka bytter den mot en nøkkel
(`POST /api/klokke/koble`) og sender nøkkelen i `Authorization: Bearer …`
etterpå. Nøkkelen gjelder ett arrangement og ingenting annet, bærer signaturen
til den som koblet, og faller som alle andre når passordet byttes.

**Posisjonene kommer fra telefonen.** Serveren har postene i kartmillimeter, og
georefereringen finnes bare på enheten. Telefonen som koblet klokka laster
derfor opp postenes bredde- og lengdegrad (`PUT …/klokke/oppsett`), og på nytt
når en ring dras på plass eller løypa byttes. Bare den telefonen gjør det, så to
enheter med hver sin kalibrering ikke bytter på å flytte postene.

**Pakka.** `GET /api/klokke/pakke` gir tittel, løypeversjon, trinnene og én
liste per post: id, kode, breddegrad, lengdegrad, status, postbeskrivelse.
Ingen kan si fra til en klokke, så den spør selv; sender den med merket fra
forrige svar (`?m=`), får den bare `{ m, uendret: true }` når ingenting er
endret.

**Avkryssing.** `POST /api/klokke/status` tar `{ meldinger: [...] }`, en liste med
`{ id, s, t, k?, g? }` — post, status, tidspunkt i sekunder siden 1970, rettet
kode og posisjon. Hver melding blir en vanlig status og flettes som fra en
telefon, så en kø klokka har samlet uten dekning kan sendes når som helst, og
gjerne to ganger.

### KI-assistenter (MCP)

Med `MCP=på` kan en bruker koble en KI-assistent (Claude, eller en annen
MCP-klient) til tjenesten, med adressen `<SERVER_URL>/mcp`. Alt står i
`server/src/mcp/`, og ligger foran ruteren i `index.ts`: assistenten har
ingen kapsel og spør fra en annen maskin.

**Innloggingen** er OAuth 2.1 slik MCP-spesifikasjonen vil ha den:
`/.well-known/oauth-protected-resource` og
`/.well-known/oauth-authorization-server` sier hvor assistenten går,
`POST /mcp/registrer` er dynamisk registrering (åpen, med tak på antallet
klienter), `/mcp/autoriser` er godkjenningssida og `POST /mcp/token` gir
nøklene. PKCE med S256 kreves, og bare offentlige klienter (uten hemmelighet).
Godkjenningssida bruker kapselen fra appen: den som ikke er inne, sendes til
innloggingen med `?til=/mcp/autoriser…` og tilbake. Det felles passordet kan
ikke godta en assistent, siden det ikke er noen bruker å koble den til; derfor
krever `MCP` en innloggingsmåte som gir brukere, og `SERVER_URL`. Sida viser
navnet assistenten oppga og vertsnavnet svaret sendes til, og brukeren velger
**bare lese** eller **lese og skrive** (kommentarer). Tilgangsnøkkelen gjelder
en time, fornyingsnøkkelen 90 dager og byttes ved hver fornying.
Koblingene står i `mcp_koblinger` (`mcp/lager.ts`), med nøklene bare som
hasher. Brukeren ser og kobler dem fra under «Innlogging» i appen
(`/api/mcp/koblinger`), og et nytt passord kobler fra alle.

**Endepunktet** `POST /mcp` er Streamable HTTP uten strøm: hver forespørsel
får ett JSON-svar, og serveren husker ingen økt. Det kan `initialize`, `ping`,
`tools/list` og `tools/call`.

**Tilgangen er brukerens egen.** Verktøyene (`mcp/verktoy.ts`) gjør ingenting
selv: hvert er ett eller flere kall på de samme rutene appen bruker, laget
inne i serveren (`mcp/intern.ts`) og merket som brukerens med
`Adgang.somBruker`. De går derfor gjennom `lukket`, `KREVER`, nivåene,
gjestereglene og papirkurven nøyaktig som et kall fra appen, og et avslag
derfra blir feilmeldingen assistenten får. Merket er et `WeakMap` på selve
forespørselen, så ingen forespørsel utenfra kan få det, og det gir aldri
superadmin-modus, som hører til økta i en nettleser. En kobling som bare
leser, får ikke se verktøyene som skriver, og avvises om den kaller dem.

Verktøyene som leser:

- `hvem_er_jeg` og `mine_arrangementer`.
- `les_arrangement`: kartopplysningene og løypene i versjonen i bruk
  (`løypeUt` i `mcp/loyper.ts`). En gaflet løype deler seg i «poster» der den
  gjør det i postlista (`løypestruktur`), med lengden per variantkode (høyst 40
  varianter listes); en intervalløype har dragene (`dragoversikt` i
  `lib/drag.ts`), en poengløype poengene, og klype-O ekstrapostene.
- `poststatus`: postene samlet på trinnet de står på, og taggene som er
  gjøremål, med postene der de gjenstår. Med `detaljer` en rad per post.
- `les_post`: beskrivelsen, stedet, løypene posten er med i, hvem som har gjort
  hva, ansvaret, sjekklista, taggene, det som må ordnes, og de åpne kommentarene. Serveren har ikke
  kartfilas georeferering, så bredde- og lengdegraden regnes med hjørnene til
  arkivkartet (`GET /api/events/:kode/arkivkart` gir `omrade` og `hjorner` ved
  siden av `fv`), og mangler uten det.
- `kommentarer` og `kartarkiv`.
- `klokkelop`: resultatene i et løp med klokka (`mcp/resultater.ts`), av de
  samme gruppene som CSV- og XML-fila (`gruppene` i `lib/klokkelopeksport.ts`).
  Ruta krever retten `styre`, så bare eieren får dem. Navn, klubb og tider er
  med; person-id-en i Eventor, sporene og pulsen er det aldri.

`skriv_kommentar` og `svar_pa_kommentar` skriver i brukerens navn og krever
Felt. Med vilje er det ingen som fører status på postene: trinnene har regler
appen holder (streng modus, «må gjøres av en annen»), og de hører til den som
står ved posten. **Et nytt verktøy skal være kall på rutene, ikke på lagrene
direkte**, så tilgangen ikke får to steder å gli fra hverandre. Gir det ut noe
nytt om folk, skal det inn i personvernerklæringen og på godkjenningssida
(`mcp/samtykkeside.ts`) samtidig.

En post heter det samme i alle verktøyene (`postnavnene`): koden som henger i
skogen, ellers `S` og `M` (`S1`, `S2` når det er flere). Svarene er kompakt
JSON, og skal være korte: assistenten leser alt hver gang. Et verktøy som kan
gi mye, gir en oppsummering og tar resten med når noen ber om det. Alt
verktøyene importerer fra `src/lib/`, må kunne lastes av Node: `.ts` i
importene, og ingen React eller `DOMParser` — testene merker det ikke, men
`node -e "import('./server/src/mcp/verktoy.ts')"` gjør det.

### Et kartarkiv utenfor appen

Et kartarkiv hos verten (et eget system) kan bruke arrangementene som
bakgrunnskart, og hente én løpers gjennomføring av et klokkeløp: kartet,
løypa, strekktidene og GPS-sporet. Herfra kommer data, et georeferert
kartbilde uten løypetrykk, og et bilde av hver løype slik utskriften tegner
den (løypebildene, under). Sporene tegner kartarkivet selv, og løypene der
det ikke har noe løypebilde.
(Ikke det samme som kartarkivet i appen, `lib/kartarkiv.ts`.)

**Arkivkartet tegnes av appen.** Serveren har verken georefereringen eller
noe som tegner OCAD. Når noen som kan føre for laget (`kanFøreForLaget`), har
et delt arrangement med kart og georeferering åpent, og verten har satt
`TJENESTE_NOKKEL` (`eksternTjeneste` i `/api/konfig`; uten den kan ingen hente
det, og det tegnes ikke), tegner appen ett JPEG
av kartet (`useArkivkartSynk`, `src/lib/arkivkart.ts`): postene med 300 m
rundt (`ARKIVKART_MARG_M`), rundet ut til et rutenett på 160 m
(`arkivområde`), eller hele kartet når det ikke har poster. Oppløsningen er
0,625 m/px når det går, ellers grovere så den lengste siden er høyst 4096
piksler (`arkivkartstørrelse`), med JPEG-kvalitet 0,85 på hvit bunn.
Arbeideren tegner det med meldingen `arkivkart`
(`Utskriftsmotor.arkivkart`), og regner hjørnene med `overleggHjørner`.
Merket (`fv`) regnes av kartversjonen, georefereringen og området, og appen
spør `GET /api/events/:kode/arkivkart` (`{ fv, omrade, hjorner }`, eller 404 med koden
`ingen-arkivkart`) før den tegner. `PUT` samme sti (retten `felt`) tar
`{ fv, bredde, hoyde, omrade: { minX, minY, maxX, maxY }, hjorner: { nw, ne,
se, sw }, jpeg }`, med området i kartmillimeter, hjørnene som `[lat, lon]`
og bildet i base64, høyst 8 MB (`MAKS_ARKIVKART_BYTE`), og erstatter det som
var (tabellen `arkivkartbilde`). Et bilde som ikke lot seg tegne, prøves ikke
igjen før merket endres, og en feil merkes ikke av resten av appen.

**Løypebildene tegnes også av appen** (`useLøypebildeSynk`,
`src/lib/loypebilder.ts`), på samme vilkår (men også uten
`TJENESTE_NOKKEL`, siden treningsbiblioteket bruker dem) og etter arkivkartet (én tegning
om gangen, `lib/tegneko.ts`): hver løype i versjonen i bruk tegnet som
hele arket den får i Utskrift (`løypebildeside` i
`lib/trykk/engangsbilder.ts`, meldingen `løypebilde` i arbeideren med en
side som har `papir`) — kartet, løypetrykket, ramma, tittelen,
tegnforklaringen og postbeskrivelsen, slik løperne fikk det i hånda, i 300
dpi på arket (`ARKBILDE_DPI`, `arkbildeskala`; et ark som ikke lar seg
tegne, prøves med 18, 12 og 6,1 megapiksler, så et A4-ark aldri får under
250 dpi). Hjørnene er arkets hjørner regnet om til kartet (`arketIKartet`)
og gjennom georefereringen, så kartarkivet kan tegne sporet rett på
bildet. Dreining, speiling, rundt kart og maskering er aldri med. Arket er
det som er husket for løypa i utskriften på enheten, ellers arket i
løypefila, ellers standardarket; uten et ark blir det kartfeltet, som
engangsløypene. Hvert bilde har sitt merke, regnet av kartversjonen,
georefereringen, arbeidsområdet og siden med bare den ene løypa
(`planleggLøypebilder`), så en endring i én løype bare tegner den på nytt.
Appen spør `GET /api/events/:kode/loypebilder` (`{ loyper: { <løype>: <fv> } }`),
tegner og laster opp de som mangler eller har et annet merke med `PUT
/api/events/:kode/loypebilder/:loype?fv=…&hjorner=…` (retten `felt`, rått
JPEG med `Content-Type: image/jpeg`, hjørnene som JSON, høyst 16 MB,
`MAKS_LØYPEBILDE_BYTE`, og høyst 100 løyper), og sletter bildene av løyper
som ikke finnes lenger (`DELETE` samme sti). Bare løyper med en id som
passer `^[A-Za-z0-9_-]{1,64}$`, får bilde. Tabellen er `loypebilde`.

Med området og hjørnene regner serveren kartmillimeter om til WGS84 uten
projeksjonskode (`mmTilWgs84`, bilineært mellom hjørnene): det er slik
løypene til et arrangement får posisjoner. Uten arkivkart har de ingen.

**Rutene for kartarkivet** (`server/src/ruter/arkivkart.ts`) er bare for
tjenestenøkkelen (`Authorization: Bearer <TJENESTE_NOKKEL>`): uten innlogging
401, innlogget på annen måte 403. Parameterne heter ikke `:kode`, så sjekken
av nivået i et arrangement i `lukket` ikke slår inn.

- `GET /api/klokkelop/:lopskode/eksport` gir klokkeløpet med den sekssifrede
  løpskoden som JSON:

  ```json
  {
    "versjon": 1,
    "kode": "123456",
    "tittel": "Trening tirsdag",
    "arrangement": "Sommercup 4",
    "dato": "2026-07-29",
    "offentlig": true,
    "kanSes": true,
    "kart": { "bredde": 3000, "hoyde": 2000,
              "hjorner": { "nw": [59.91, 10.69], "ne": [59.91, 10.71],
                           "se": [59.89, 10.71], "sw": [59.89, 10.69] } },
    "loyper": [{ "id": "A", "navn": "A", "lengde": 3200, "poengloep": false,
                 "poster": [["S1", 59.9, 10.7, "s"], ["31", 59.901, 10.7, "p"], ["F1", 59.9, 10.7, "m"]],
                 "stemplingsposter": ["31", "F1"],
                 "bilde": { "bredde": 2480, "hoyde": 3508,
                            "hjorner": { "nw": [59.91, 10.69], "…": "…" } } }],
    "resultater": [{ "id": "…", "navn": "Kari Nordmann", "klubb": "Heimby OK", "loype": "A",
                     "start": 1762365600, "tider": [123, 456], "ferdig": true, "spor": true }]
  }
  ```

  `dato` er arrangementets dato, ellers dagen løpet ble laget (norsk tid).
  `kart` er arkivkartet til arrangementet løpet hører til, `null` til det
  finnes. `tider` er sekunder fra start (`start`, sekunder siden 1970) til
  hver kode i `stemplingsposter`, `null` uten stempling; posisjonen står ved
  koden i `poster`. Tiden er da sporet var nærmest posten, når klokka har sendt
  det (målet og en post stemplet for hånd har klokkas tid), og en post klokka
  ikke stemplet, men som er funnet igjen i sporet, har tiden derfra. I en gaflet løype er hver gafling en løype for seg
  i `loyper`, med variantkoden bak id-en og navnet, og alle har bildet av den
  gaflede løypa. `klubb` er `null` når løperen ikke har oppgitt noen. Alle
  resultatene er med, også brikketidene fra Eventor og spor fra filer, hver
  med sin egen `id`. `bilde` står bare på en løype som har et løypebilde, med
  bildets egne hjørner (andre enn arkivkartets); det er valgfritt, så
  `versjon` er den samme.
- `GET /api/klokkelop/:lopskode/eksport/kart.jpg` gir arkivkartet (404 før det
  finnes).
- `GET /api/klokkelop/:lopskode/eksport/loyper/:loype.jpg` gir løypebildet
  til en løype i løpet (404 før det finnes). Bildet er av løypa i
  arrangementet med samme id, slik den står i versjonen i bruk.
- `GET /api/klokkelop/:lopskode/eksport/spor/:resultatId.gpx` gir sporet til
  et resultat som GPX (`.gpx` er valgfritt), 404 uten spor.
- `GET /api/tjeneste/eventor/:personId/arrangementer` gir arrangementene
  personen med den person-id-en i Eventor står i tilgangslista til (et
  hvilket som helst nivå utenom «ingen», som i «På serveren» i appen). Rollen
  gir ingenting: en administrator uten plass i lista får dem ikke. En ukjent
  person får en tom liste, ikke 404. Det som ligger i papirkurven, er ikke med.

  ```json
  { "arrangementer": [
    { "kode": "ABCD-EFGH", "tittel": "Sommercup 4", "dato": "2026-07-29",
      "kart": { "bredde": 3000, "hoyde": 1500, "hjorner": { "nw": [59.91, 10.69], "…": "…" } },
      "loyper": [{ "id": "A", "navn": "A", "lengde": 2400,
                   "poster": [["S1", 59.91, 10.69, "s"], ["31", 59.9, 10.7, "p"], ["F1", 59.89, 10.71, "m"]] }] }
  ] }
  ```

  `kode` er delingsnøkkelen, `dato` `null` når arrangementet ikke har noen.
  Løypene er fra versjonen i bruk (den `iof.xml` gir), med postene i WGS84
  regnet med arkivkartet; uten arkivkart er `kart` `null` og `loyper` tom.
  Hver løype kan ha `bilde`, som i eksporten av et klokkeløp.
- `GET /api/tjeneste/eventor/:personId/arrangementer/:kode/arkivkart.jpg` gir
  arkivkartet, men bare når personen har tilgang til arrangementet; ellers 404.
- `GET /api/tjeneste/eventor/:personId/arrangementer/:kode/loyper/:loype.jpg`
  gir løypebildet, med det samme kravet.

**Kartene i kartarkivet i appen** kan også brukes der, til engangsløyper
(under). Serveren har ingen bilder av dem: et bilde av kartet tegner appen
hos personen som legger løypa, når den sendes, med løypa på (eller uten, når
ingen løype er lagt). Bakgrunnsbildene en administrator tegnet før
(`kartarkivbilde`), er borte; tabellen slettes ved oppstart.

Hvilke kart en Eventor-person får, avgjøres av tilgangen hen har i
kartarkivet her (`kartarkivFor` i `api.ts`, med `serKart`): en administrator
får alle kartene, et medlem med retten til kartarkivet de som er lagt ut til
alle og er georeferert, og andre bare dem de har fått hver for seg. Personen må dessuten fortsatt være
medlem i klubben: stå i medlemslista (`Medlemsliste`, fra Eventor), eller,
uten medlemsliste eller når Eventor ikke svarer, ha logget inn med Eventor
her. Den som aldri har vært innom, har ingen bruker og får ingen kart.

- `GET /api/tjeneste/eventor/:personId/kartarkiv` gir kartene for et medlem,
  ellers en tom liste:

  ```json
  { "kart": [
    { "id": "6f1c…", "navn": "Kolsås", "beskrivelse": "", "malestokk": 10000,
      "omriss": [[10.48, 59.91], [10.52, 59.91], [10.52, 59.93]] }
  ] }
  ```

  `omriss` er `[lon, lat]` som i appen, `malestokk` `null` når fila ikke sier
  det.

**Engangsløyper** (`src/lib/engangsloype.ts`, `server/src/engangsloyper.ts`,
`server/src/ruter/engangsloyper.ts`): et medlem legger en løype på et kart fra
kartarkivet her, og kartarkivet får den med en gang, uten at det lages noe
arrangement på serveren. Det settes i gang fra kartarkivet, aldri fra appen:

1. Kartarkivet bestiller med tjenestenøkkelen:
   `POST /api/tjeneste/eventor/:personId/engangsloyper` med
   `{ "kart": "<id>", "tittel": "Intervaller", "tilbake": "https://…" }`.
   Personen må være medlem og kartet med i lista over (ellers 404), `tittel`
   høyst 200 tegn (tom gir navnet på kartet) og `tilbake` en hel http(s)-adresse
   på høyst 500 tegn (ellers 400). `loypenavn` er valgfri, høyst 100 tegn:
   navnet løypa appen lager, får (se under). Svaret er `201 { "id": "<22 tegn>", "sti":
   "/engangsloype/<id>" }`; id-en er 128 tilfeldige bit i base64url.
2. Kartarkivet sender personen til `<SERVER_URL>/engangsloype/<id>`. Uten
   innlogging står innloggingssida på den adressen, og appen åpner seg der
   etterpå. Appen henter bestillingen (`GET /api/engangsloyper/:id`: `{ id,
   kart, tittel, tilbake, sendt }` og `loypenavn` når det er gitt, bare for brukeren som har Eventor-id-en,
   ellers 404) og kartfila (`GET /api/kartarkiv/:id/fil`, som brukeren får
   uten kartarkivet så lenge bestillingen står, men alltid låst: uten
   filnavn og med `no-store`). Den lager et arrangement på enheten
   (`lagEngangsarrangement`: dagens dato, tittelen, bare Løyper,
   `StoredEvent.engangsløype`, og én tom løype som heter det kartarkivet ga i
   `loypenavn` — løypa eller klassen fra Eventor — ellers `ENGANGSLØYPE_NAVN`), med
   kartet låst uansett retten til kartfilene (`MapRevision.låst`), og åpner
   det. Løypeleggeren åpnes med løypa valgt og starten som verktøy, så den
   som legger, setter ut starten og postene rett i løypa. En løype uten
   poster sendes ikke (`byggLøpsløype` gir `null`). Det deles aldri: «Del»,
   «Del med klubben» og klokka står ikke, og `delDette` avviser.
3. Linja over kartet har «Send til kartarkivet», «Beskjær kartet» og
   «Avbryt». «Beskjær kartet» åpner det vanlige verktøyet for
   arbeidsområdet (`startBeskjæring`, `StoredEvent.kartkropp`), og står det
   som «Endre beskjæring» når kartet er beskåret. Sendingen
   (`sendEngangsløypene` i `lib/engangsarrangement.ts`) regner postene i hver
   løype om til WGS84 med georefereringen som gjelder (`engangsløyperFra`,
   som klokkeløpene), og tegner et bilde av hver løype i utskriftsarbeideren
   (meldingen `løypebilde`, `Utskriftsmotor.løypebilde`): kartfeltet med
   løypetrykket nøyaktig som utskriften tegner det (`løypetegning`: de samme
   symbolene, numrene, strekkene, kuttene og de hvite feltene som dekker
   terreng), men uten arket rundt — ingen ramme, tittel, tegnforklaring,
   postbeskrivelse eller marg (`engangsside` i `lib/trykk/engangsbilder.ts`,
   som bare tar med `kartfaste` layout). Feltet er utsnittet løypa får på
   arket i Utskrift (husket på enheten, ellers fra løypefila, ellers
   standardarket), utvidet så alle postene står med 15 mm luft på arket.
   Er kartet beskåret, er arbeidsområdet hele bildet i stedet, for alle
   løypene og for kartet uten løyper (`engangsområde` i `lib/engangsloype.ts`):
   det brukeren har valgt å ta med. Trykket er som i Utskrift
   (`trykketIBildet`): løypas eget, ellers det felles
   (`Utskriftsutgaver.trykk`) — kartinnholdet (kurvekart og de andre
   kartfiltrene), strekbreddene, nordlinjene og kartets farger. Men
   dreining, speiling, rundt kart og maskering er aldri med. Bildet tegnes med
   10 piksler per kartmillimeter (`ENGANGSBILDE_PX_PER_MM`, omtrent 254 dpi i
   kartets målestokk), tynnere når den lengste siden ellers går over 8192
   piksler eller bildet over 40 megapiksler (`engangsbildestørrelse`), som
   JPEG med kvalitet 0,88 på hvit bunn. Hjørnene er hjørnene til området
   bildet dekker i hele piksler, regnet gjennom georefereringen som gjelder
   (`overleggHjørner`). Et bilde nettleseren ikke klarer å tegne, eller som
   blir over 25 MB, prøves med 16 og så 6 megapiksler. Uten løyper sendes ett
   bilde av hele kartet (eller arbeidsområdet) uten påtrykk, med id-en `kart` (`HELE_KARTET`), `navn`
   tom, `lengde` 0, `poengloep` usann og ingen poster.

   Hvert bilde lastes opp for seg, med en gang det er tegnet:
   `PUT /api/engangsloyper/:id/bilder/:loype` med rått JPEG i kroppen
   (`Content-Type: image/jpeg`, ellers 415; over 25 MB 413). Serveren sjekker
   at det er et JPEG, leser bredden og høyden av rammehodet (`jpegMål` i
   `lib/arkivkart.ts`; over 8192 piksler på en side eller 40 megapiksler gir
   400), lagrer det i tabellen `engangsbilder` og svarer `{ bredde, hoyde }`.
   Løype-id-en er `^[\w-]{1,64}$` (en id fra løypefila som ikke er det, får
   `loype-<n>`); et nytt bilde av samme løype erstatter det forrige, og en
   engangsløype har høyst 50 bilder (ellers 400 med koden
   `for-mange-bilder`). Så sendes løypene:
   `PUT /api/engangsloyper/:id/loyper` med `{ "loyper": [...] }`, hver med
   `bilde: { bredde, hoyde, hjorner: { nw, ne, se, sw } }` (høyst 50 løyper
   med 200 poster, hver id én gang). Serveren avviser (400) når en løype
   mangler et opplastet bilde (`mangler-bilde`), når bredden eller høyden
   ikke er den fila har (`feil-bildestorrelse`), eller når hjørnene ikke kan
   være et kart (mer enn 0,5° mellom dem). Et nytt sending erstatter det
   forrige, og bildene av løyper som ikke er med lenger, slettes. Mens det
   tegnes og lastes opp, står det i linja hva som skjer. Går noe galt, står
   arrangementet og feilen vises, så det kan sendes på nytt; ellers slettes
   arrangementet på enheten, og appen går til `tilbake`. «Avbryt» gjør det
   samme uten å sende.
4. Kartarkivet henter løypene med `GET /api/tjeneste/engangsloyper/:id`:

   ```json
   { "id": "…", "kart": "6f1c…", "tittel": "Intervaller", "sendt": true,
     "loyper": [{ "id": "1", "navn": "Kort", "lengde": 1800, "poengloep": false,
                  "poster": [["S1", 59.92, 10.49, "s"], ["31", 59.921, 10.495, "p"], ["F1", 59.922, 10.5, "m"]],
                  "bilde": { "bredde": 3000, "hoyde": 2000,
                             "hjorner": { "nw": [59.93, 10.48], "ne": [59.93, 10.52],
                                          "se": [59.91, 10.52], "sw": [59.91, 10.48] } } }] }
   ```

   Hver løype har samme form som i `loyper` i eksporten av et klokkeløp, uten
   `stemplingsposter`, og med `bilde`; `loyper` er tom til `sendt` er sann.
   Hjørnene er `[lat, lon]` for øverst til venstre, øverst til høyre, nederst
   til høyre og nederst til venstre i bildet. Bildet hentes med
   `GET /api/tjeneste/engangsloyper/:id/bilder/:loype.jpg` (`image/jpeg`,
   `no-store`; 404 uten bilde). Så sletter kartarkivet bestillingen:
   `DELETE /api/tjeneste/engangsloyper/:id` (204, også når den ikke finnes),
   som også sletter bildene. Alle tre er bare for tjenestenøkkelen; en
   bestilling som ikke finnes eller er gått ut, gir 404.

En bestilling står høyst et døgn (`ENGANGSLØYPE_LEVETID_MS`): det som er
eldre, slettes med bildene når noen spør, og av oppryddingen; appen sletter et
arrangement for en bestilling som er gått ut, ved oppstart. Id-en står i
stien, ikke i fragmentet som delingsnøkkelen: den gir ingenting uten
innloggingen til personen den er bestilt for.

**Engangsløype på eget kart.** Kartarkivet kan også bestille en engangsløype
på et kart det har selv, for et gammelt løp der løypa ikke finnes noe sted:
løperen har kartet uten løype og GPS-sporet, og legger løypa selv ut fra hvor
hen løp. Bestillingen har da `egetKart` i stedet for `kart` (`EgetKart`,
`lesEgetKart` i `lib/engangsloype.ts`):

- `{ "format": "bilde", "hjorner": { nw, ne, se, sw }, "malestokk": 10000 }`:
  et kartbilde (PNG eller JPEG), med hjørnene til bildets ytterkanter i
  `[lat, lon]` og målestokken (1:500 til 1:200 000).
- `{ "format": "ocad" }`: en OCAD-fil (binær eller XML), med georefereringen
  og målestokken i fila.
- `{ "format": "mapant", "malestokk": 10000 }`: ingen fil. Appen lager
  bakgrunnen av MapAnt-flisene rundt sporet, med 300 m marg
  (`mapantUtsnitt`, `MAPANT_MARG_M`), som «Bakgrunnskart» på startsida
  (`lagBakgrunnsbilde`). Sporet må være med (ellers 400 `mangler-spor`).

Med kartet kan `spor` (punktene `[lat, lon, ms]` i tidsrekkefølge, høyst
200 000, `lesEngangsspor`) og `stemplinger` følge (`{ "poster": [{ "kode":
"31", "art": "p", "t": <ms> }, …], "klokkeavvik": 27 }`, med start (`s`) og
mål (`m`) når de er kjent; bare med sporet, `lesStemplinger`). Tidene er
brikkesystemets, og `klokkeavvik` er sekundene kartarkivet foreslår lagt til
dem før de settes på sporet (høyst seks timer hver vei). Kroppen kan være
16 MB. Personen må være medlem og ha vært innom som bruker
(`erBrukerIKlubben`, ellers 404 `ukjent-person`), men trenger ikke
kartarkivet; uten tittel heter løypa «Engangsløype». Det som ikke kan leses,
gir 400 (`ugyldig-kart`, `ugyldig-spor`, `ugyldige-stemplinger`).

Fila lastes opp etterpå, rå i kroppen: `PUT
/api/tjeneste/engangsloyper/:id/kart` (bare tjenestenøkkelen, høyst 60 MB,
204). Serveren sjekker at den er det kartet sier (PNG eller JPEG for et
bilde, OCAD eller XML ellers; ellers 415 `feil-kartfil`), og lagrer den i
tabellen `engangskart`, som slettes med bestillingen. For MapAnt er det
ingen fil (404).

Appen får det samme i `GET /api/engangsloyper/:id` (`egetKart`, `harKart`,
`spor`, `stemplinger`) og fila med `GET /api/engangsloyper/:id/kart`
(`private, no-store`, bare for personen). `hentEgetKart` i
`lib/engangsarrangement.ts` gjør et bilde til et bildekart med
`plasserMedHjørner` i `lib/rasterkart.ts` (hjørnene regnes om til en
world-fil i UTM-sona midt i kartet), og lager MapAnt-bakgrunnen.
Arrangementet får sporet og stemplingene i `StoredEvent.engangsløype`. I
Løyper står sporet alltid under løypa, farget etter farten og med et merke og
et tall for hvert minutt fra starten (`sporMedTid` i `lib/engangsspor.ts`,
`Kartspor.biter` og `minutter`, `useMinuttall`), og med stemplinger står et merke der
løperen var ved hver stempling (`stemplingsmerker` i
`lib/stemplingsmerker.ts`, `useStemplingsmerker` i
`components/kartlagSpor.ts`): «S», «3 · 31» og «M» med tiden fra start.
Merkene tar ikke imot trykk, og postene legger løypeleggeren selv. Nede til
venstre i kartet flytter «Klokkeavvik» (`Klokkeavvikpanel`) alle merkene like
mye; avviket lagres på arrangementet, og «Send til kartarkivet» sender det
med løypene (`{ "loyper": [...], "klokkeavvik": -12 }`). Kartarkivet får det
som `klokkeavvik` i `GET /api/tjeneste/engangsloyper/:id` (`null` når ingen
er sendt; feltet står bare på eget kart).

### Delelenka

Lenka ser slik ut, og åpner arrangementet direkte:

```
https://loyper.klubb.no/#/del/K7QM2-ZBXR9-TFNP3-AWC4D
```

**Nøkkelen ligger i fragmentet, ikke i stien.** Det er ikke en smakssak:
fragmentet sendes aldri til noen tjener. En nøkkel i stien ville stått i
tilgangsloggen til hver mellomtjener lenka passerte, og blitt sendt videre i
`Referer` til alt appen senere hentet — mens fragmentet blir igjen i nettleseren.

Nøkkelen fjernes fra adressen så snart den er lest. En oppfriskning skal ikke
sette i gang nedlastingen på nytt, og nøkkelen skal ikke bli stående synlig i
adressefeltet på en telefon som ligger framme.

Feltet for å bli med tar imot begge deler — hele lenka eller nøkkelen alene.
Folk limer inn det de har: den som fikk lenka i en meldingstråd limer inn lenka,
mens den som fikk nøkkelen lest opp over telefon taster den.

### Sikkerhetsmodellen

To lag. Ytterst passordet til tjenesten: ingen kommer inn i det hele tatt uten å
ha skrevet det på enheten sin én gang, se **Passordet** over. Innenfor er
delingsnøkkelen adgangskontrollen til det enkelte arrangementet — den som har
den, får kartet, løypene, statusen og kommentarene i akkurat det løpet.

At laget deler ett passord uten brukernavn er et bevisst valg — en innlogging
med brukernavn i skogen, med hansker og flekkvis dekning, koster mer enn den gir
for et lag som allerede kjenner hverandre. Delingsnøkkelen må fortsatt behandles
som en hemmelighet, og et arrangement lages på nytt hvis den kommer på avveie.

**Nøkkelen er tjue tegn fra et alfabet på 31**, altså vel 99 bit:
`K7QM2-ZBXR9-TFNP3-AWC4D`. Den er så lang fordi den nå gir kartet og løypene, og
ikke bare avkryssingene. Løypene før et løp er hemmelige, og en nøkkel som kan
gjettes er en løype som kan leses av dem som skal løpe den. Den gamle
åttetegnskoden på rundt 40 bit godtas fortsatt, så delinger som er i gang ikke
ryker — men et arrangement som fortsatt bruker en slik bør deles på nytt.

Tegnene trekkes med avvisning framfor med rest. En rest ville gitt de første
tegnene i alfabetet rundt en tredjedel større sjanse enn de siste — 256 deler
ikke på 31 — og skjevheten koster entropi uten å spare noe. Alfabetet mangler I,
L, O, 0 og 1, som forveksles når en nøkkel leses opp.

Formen er definert ett sted, i `src/lib/deling.ts`, som både appen og serveren
leser. En server med sitt eget mønster ville før eller siden avvist nøkler appen
selv laget.

Nøkkelen ligger i stien til hvert kall, og formen sjekkes før oppslaget, slik at
en ugyldig nøkkel ikke engang treffer basen. En revisjon nås bare gjennom
arrangementet den hører til — revisjons-id-en alene er ikke nok til å lese fila.
Id-er som skal bli filnavn valideres mot uuid-formen før de rører disken. En
versjon eller kommentar som alt hører til ett arrangement, kan ikke skrives over
med nøkkelen til et annet — id-en er nøkkelen i tabellen, på tvers av
arrangementer, og uten sjekken var den alene nok til å ta over raden.

### Hva som skjer ved konflikt

Alle endringer lagres lokalt først og legges i en kø. Køen sendes når det er
dekning — med jevne mellomrom, når appen hentes fram igjen, og når enheten
kobler seg på nettet.

For **status** vinner den nyeste endringen, målt på tidspunktet enheten satte —
felt for felt, ikke for statusen under ett. Statusen til en post bærer flere
ting som ikke har noe med hverandre å gjøre: hvor langt posten er kommet, hvem
som har ansvar for hvert trinn, hakkene i sjekklista, koden som er rettet i
felt, ringen som er flyttet. Hvert av dem har sitt eget tidspunkt (`endret` på
statusen, se `src/lib/statusflett.ts`). Uten det kunne en tildeling gjort hjemme
kl. 10:05 slette en utsetting gjort uten dekning kl. 10:00: den som tildelte,
satt med en kopi der posten ikke var satt ut, og hele den kopien var «nyest».
Trinnet, hvem som tok posten dit og GPS-posisjonen følger hverandre som ett
felt; hver tildeling og hvert hakk flettes for seg.

Ved likt tidspunkt beholdes det serveren har: da er endringene enten identiske,
eller det finnes ingenting å skille dem på, og å bytte ville bare gjort utfallet
avhengig av hvem som kom sist. Dette er hele grunnen til at serveren finnes — en
telefon som endelig får dekning skal ikke kunne trekke tilbake noe andre har
gjort i mellomtiden. Enheten fletter med de samme reglene når den tar imot.

En telefon som ikke har oppdatert appen, kjenner ikke tidspunktene per felt.
Det den sender, flettes som før: hele statusen på tidspunktet for siste endring.

For **kommentarer** følger teksten, statusen og geometrien den nyeste utgaven,
men svarene slås sammen framfor å velges mellom. To personer kan ha svart
uavhengig av hverandre mens begge var uten dekning, og med ren nyeste-vinner
ville det ene svaret forsvunnet. Samme svar som kommer inn to ganger kjennes
igjen på tidspunkt, avsender og tekst — køen sendes på nytt når nettet faller ut
midt i, og det er bedre å sende dobbelt enn å miste noe.

Hver endring på en kommentar — ny tekst, et svar, «løst», et flyttet punkt —
stempler den på nytt (`medEndring` i `src/lib/annotations.ts`). Tidspunktet er
klokka «nyeste» måles på, så en endring som ikke flytter det, er en endring
ingen andre får se. Når kommentaren ble *skrevet* tas vare på for seg, og det
er det som står ved navnet.

Svarene og slettingene flettes på enheten også, ikke bare på serveren. Serveren
legger et svar inn i en kommentar uten å flytte tidspunktet, så utgaven som
kommer tilbake kan være like ny som enhetens egen og likevel bære noe den ikke
har sett.

En **sletting** står seg mot enhver senere redigering, og skjer ved at det
settes en gravstein framfor at raden fjernes. En hard sletting ville ikke
overlevd synkronisering: den andre enheten vet ingenting om at raden er borte, og
ville sendt kommentaren tilbake ved neste pull.

Reglene ligger samlet i `server/src/merge.ts`, som rene funksjoner. Det er med
vilje: de er det eneste i serveren som kan gi feil svar uten å krasje.

### Feilmeldinger med kode

Feil fra API-et har både en melding til mennesker og en maskinlesbar `code`.
Appen skiller tilfellene på koden, aldri på teksten. Uten det ville en språkvask
på serveren stille brutt logikk i appen — noe som skjedde én gang under
utviklingen, og som er grunnen til at det er slik nå.

### Postkoden kan rettes i felt

Enheten som faktisk henges opp har ikke alltid den koden løypefila sier, og
stemmer de ikke, er det løperen som får problemet — hen leter etter «31» og
finner «13». Den som setter ut kan derfor rette koden på stedet, ved å trykke på
den i postpanelet.

Rettelsen legges på statusen, ikke på løypefila. Da følger den med til de andre i
laget, og den blir stående når en ny løypeversjon lastes inn. Lista viser «kode
endret fra 31», som er den eneste måten å oppdage at to poster har byttet kode.

Deles arrangementet, følger rettelsen med uten at serveren trenger noe nytt:
statusen lagres som JSON i `payload`, så et nytt felt krever ingen endring i
skjemaet.

## Større skjermer

Appen er laget for en telefon i skogen, og det er fortsatt hovedsaken. Men
løypene planlegges gjerne på en større skjerm først, og der er telefonoppsettet
i veien: kartet og postlista skjuler hverandre, og panelet legger seg over
terrenget i full bredde.

Fra 900 piksler vises kartet og lista side om side, og panelet for valgt post
flytter inn i sidespalta der det ikke dekker kartet. Vekslingen mellom kart og
liste forsvinner — det er ikke noe å veksle mellom. Fra 600 piksler slutter
dialogene å være bunnark og sentreres i stedet.

Kartet trenger å vite når det får ny bredde uten at vinduet endrer størrelse, og
det følges av en `ResizeObserver` i `MapView`. Uten den blir lerretet stående i
gammel størrelse, strukket og forskjøvet, når sidespalta dukker opp.

## Oppbygning

```
src/lib/
  ppen.ts         Purple Pen-løypefiler
  ocadCourse.ts   OCAD-løypefiler
  courseFile.ts   velger parser ut fra filinnhold
  revisions.ts    versjoner av løype og kart, og hva som skiller dem
  ocadMap.ts      lasting av bakgrunnskart (web worker)
  karttegner.ts   valget av tegner på enheten
  karttrekanter.ts  kartet som trekanter, av tegnelista til utskriften
  karttegnelag.ts   laget i MapLibre som tegner trekantene (WebGL)
  terreng.ts        høydene under kartet, til avspillingen i 3D
  trykk/          kartet som vektor-PDF til trykk, tegnet rett fra OCAD-symbolene
  clipGeoJson.ts  kutter kartgeometri ved kanten av kartområdet
  geo.ts          koordinatsystemer og georeferering
  ocadGeoref.ts   georeferering hentet fra kartfila
  gpx.ts          postene som veipunkter til en GPS-klokke
  kartnorm.ts     mål fra kartnormen for løypepåtrykk
  legs.ts         strekk mellom poster: knekk og merking
  strekkmal.ts    hvor langt et strekk er, slik løypa er satt til å måles
  veivalg.ts      veivalgene og korteste lovlige vei på strekkene
  veiforslag.ts   veivalgene appen foreslår, og veien gjennom et punkt (med lopesok.ts og veilikhet.ts)
  veivalgsliste.ts veivalgene slik de vises: bokstaver, farger og lapper
  hinderkart.ts   det som ikke kan passeres i kartet, og veien utenom (med passerbarhet.ts og rutesok.ts)
  stigning.ts     stigningen regnet av høydemodellen
  control.ts      postkode og rolle, med feltrettelser tatt hensyn til
  skjerm.ts       skjermbredde, for oppsettet på større skjermer
  iof.ts          IOF-symbolkoder til norsk tekst
  iofSymbols.ts   IOF-symboler tegnet som SVG
  iofXml.ts       løypene som IOF XML 3.0, til arrangørsystemet — delt med serveren
  utkast.ts       utkast til løypefil fra klasseplanen i arrangørsystemet — delt med serveren
  postregister.ts kodene klubben har postenheter til, fra arrangørsystemet — delt med serveren
  postmarkering.ts hva som står ute på postene: Emit, emiTag, merkebånd eller ingenting — delt med serveren
  planavvik.ts    løypefila holdt opp mot klasseplanen fra arrangørsystemet
  annotations.ts  kommentarer tegnet i kartet
  user.ts         hvem du er, til signatur på det du gjør
  rolle.ts        rollen din i laget, og postene som står klare for den
  posisjon.ts     posisjonene laget deler — delt med serveren
  risteangre.ts   hindrer iOS i å angre lukkede felt når telefonen ristes
  status.ts       framdriften en post går gjennom
  annen.ts        kravet om at kontrollen gjøres av en annen
  tildeling.ts    hvem som har ansvar for hvilket trinn
  postoversikt.ts alle postene på én rad hver, med utstyr og duplikatkoder
  eksport.ts      postoversikten som regneark og PDF
  pdf.ts          en liten PDF-skriver, akkurat stor nok til en tabell
  commit.ts       feltrettelser skrevet inn i løypa som en ny versjon
  loypelegging.ts løypelegging i appen: poster, løyper, knekk, klipp og layout som et utkast
  beskrivelsesark.ts  postbeskrivelsen tegnet som ark, til å legge på kartet
  tilbakeskriving.ts  de samme rettelsene patchet inn i løypefila
  ocadSkriv.ts    patching av .ocd: objekter, koder og kolonner
  opprydding.ts   når gamle filer ryddes bort — delt med serveren
  db.ts           lokal lagring (IndexedDB)
  ferdigkart.ts   ferdige trekanter, husket til neste åpning
  sync.ts         deling mot andre enheter
  server.ts       klient mot vår egen server
  deling.ts       delingsnøkkelen og delelenka
  deltarrangement.ts  hele arrangementet opp og ned: kart, løyper, nøkkel

server/src/
  index.ts        prosessen: /api/* og den bygde appen
  api.ts          oppsettet, KREVER og GJEST, og konteksten rutene får
  ruter/          endepunktene, én fil per ansvarsområde (se under)
  auth.ts         passordet, og kapselen som godkjenner en enhet
  innlogging.ts   sida en enhet som ikke er godkjent møter
  store.ts        SQLite for metadata, filer på disk
  merge.ts        reglene for hva som skjer ved konflikt
  varsel.ts       pingene til arrangørsystemet: ny løypeversjon, og endret poststatus
  http.ts         ruter, kropp og svar — uten rammeverk
```

### Rutene på serveren

`byggRuter` i `server/src/api.ts` lager én kontekst (`byggKontekst`, typen
`Rutekontekst`) med lagrene, `lukket` og `krev`, og hjelperne flere områder
bruker, og gir den til hver modul i `server/src/ruter/`. En modul er en
funksjon som tar konteksten og legger rutene sine:

| Fil | Rutene |
| --- | --- |
| `innlogging.ts` | helsesjekken, økta, logg inn og ut, gjestekapselen, superadmin, passordbyttet og passnøklene |
| `personvern.ts` | innsyn og sletting per løper (`/api/personvern`) |
| `brukere.ts` | de lokale brukerne og invitasjonene |
| `klubb.ts` | klubbens fargeoppsett, klubbprofilen, logoene og sponsorene |
| `kartarkiv.ts` | kartarkivet |
| `arrangement.ts` | `/api/konfig`, og å opprette, hente og endre et arrangement |
| `tilgang.ts` | tilgangene, medlemslista, «mine arrangementer», administratorenes oversikt og forespørsler, og gjestelenkene |
| `kartrapporter.ts` | rapportene til karttegneren |
| `felt.ts` | status, kommentarer med vedlegg, posisjoner og loggspor, hvem som er inne, oppgavene |
| `lopsspor.ts` | løpssporene til avspilling |
| `klokke.ts` | Garmin-klokka: koblingen, oppsettet, kartbildene, pakka og det klokka sender |
| `klokkelop.ts` | klokkeløpene, det klokka henter og sender i et løp, og sidene under `/lop` |
| `sider.ts` | `/personvern` og `/kildekode` |
| `versjoner.ts` | georefereringen og versjonene av kart og løyper |
| `eksport.ts` | IOF XML og utkastene av klasseplanen |
| `arkivkart.ts` | arkivkartet, og det et kartarkiv henter med tjenestenøkkelen: klokkeløpene og arrangementene til en Eventor-person |
| `felles.ts` | tak for kroppene og rene hjelpere flere moduler bruker |

`KREVER` og `GJEST` står samlet i `api.ts`, ikke ved rutene: de er hele svaret
på hvem som får gjøre hva. En hjelper som bare én modul bruker, står i
modulen; trenger en modul til den, flyttes den til konteksten. Serveren kjøres
rett av Node, så importene har `.ts`-endelse, og konteksten importeres som
type (`import type { Rutekontekst } from '../api.ts'`).

## Tester

```sh
npm test                 # kjør alt én gang
npm run test:watch       # kjør på nytt ved hver endring
npm run test:coverage    # med dekningsrapport og terskler
```

Testene ligger ved siden av koden de prøver, som `*.test.ts`. Vitest kjører i
jsdom, siden løypeparsingen bruker `DOMParser` og komponentene trenger DOM.
IndexedDB kommer fra `fake-indexeddb`.

Testene har sin egen `tsconfig.test.json`. Den gir dem `node`-typene de trenger
for å lese filer, mens appen holdes fri for Node-globaler som ikke finnes i
nettleseren. `npm run typecheck` kjører begge.

Tre steder er verdt å kjenne til:

**Grunnformene i `iofSymbols.test.ts`.** De retningsbestemte symbolene tegnes
alltid med retningen rett nord, og appen dreier dem derfra. Normen illustrerer
dem i hver sin retning — 12.5 «hjørnet, utside» er avbildet mot sør — så en
tegning kopiert rett fra normen peker feil vei. Da viser ikonet én retning mens
teksten sier en annen, og posten blir liggende på motsatt side av objektet.
Testen fester hvor retningsmarkøren skal ligge i hver grunnform, og feiler også
om symbolet blir speilvendt.

**2024-migreringen i `iof.test.ts` og `db.test.ts`.** `fra2004()` kan ikke
kjøres to ganger på samme data: flere koder betyr noe eget i begge normene, så
en ny runde ville flyttet dem videre. Derfor hører oversettelsen til
databaseoppgraderingen, og `db.test.ts` sjekker at den holder seg i ro når
basen åpnes på nytt.

**Forstørrelsen i `kartnorm.test.ts`.** Normen oppgir målene ved 1:15 000, og
symbolene skal forstørres med samme faktor som kartet, slik at postringen alltid
dekker de samme 75 metrene. Følger ringen kartfilas målestokk i stedet, blir den
for liten — og gir løperen inntrykk av at posten er mer nøyaktig plassert enn
den er.

Tersklene i `vitest.config.ts` gjelder `src/lib` og ligger med noen
prosentpoengs slakk under dagens nivå. De skal fange at dekningen siger over
tid, ikke stå i veien for arbeid som er i gang.

## OCADs koding av postbeskrivelser

OCAD skriver tre sifre etter punktumet, og bruker samme regel i alle kolonner:

- **Begynner de tre sifrene med null**, er de to siste symbolnummeret, og
  symbolet har ingen retning. `1.010` er 1.10, og `12.014` er 12.14.
- **Ellers** er første siffer symbolnummeret og de to siste en himmelretning.
  `12.208` er symbol 12.2 mot nordøst.

Nummereringen er den samme som appen bruker internt — begge følger 2024-normen,
der plasseringssymbolene ligger i gruppe 12.

Retningskodene følger en egen rekkefølge: først de fire rette retningene mot
klokka fra nord, så de fire diagonale mot klokka fra nordvest.

| Kode | 01 | 02 | 03 | 04 | 05 | 06 | 07 | 08 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Retning | N | V | S | Ø | NV | SV | SØ | NØ |

Alt dette er bekreftet mot en løypefil med kjent fasit: alle åtte
retningskodene, `12.2` som «kant», `12.7` som «enden», og `12.014` som
«mellom» på en post der kolonne D og E begge var høydepunkt — nettopp den
kombinasjonen symbolet krever.
