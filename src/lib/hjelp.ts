/**
 * Brukerhjelpen: veiledningene i «Hjelp og veiledninger».
 *
 * Hver veiledning er en rekke steg. Et steg kan peke på noe i appen (`mål`, en
 * CSS-velger), og da kan veiledningen også vises som en omvisning: appen går
 * til området veiledningen hører til, og lyser opp det steget handler om, ett
 * steg om gangen (`Omvisning` i components/Hjelp.tsx). Steg uten mål, eller med
 * et mål som ikke er framme på denne skjermen, vises midt på skjermen.
 *
 * Teksten skrives til den som skal legge et løp, ikke til den som kan appen:
 * hva man vil få til først, så hvor man trykker. Navnene på knapper og rader
 * skal være de samme som i appen — endres et navn der, endres det her også.
 */

/** Hvor veiledningen hører hjemme. Områdene er de samme som i appen. */
export type Hjelpeområde =
  | 'start'
  | 'kart'
  | 'løyper'
  | 'layout'
  | 'felt'
  | 'eksport'
  | 'arrangement'
  /** Avspillingen fra «Se sporene» på resultatsida, for løperne. */
  | 'avspilling'

export interface Hjelpesteg {
  tittel: string
  /** Avsnitt, skilt med tom linje. */
  tekst: string
  /**
   * Det steget handler om, som CSS-velger. Den første synlige treffet lyses
   * opp i omvisningen.
   */
  mål?: string
  /** Bare når serveren er koblet til arrangørsystemet, se `lib/arrangorsystem.ts`. */
  arrangør?: true
}

export interface Veiledning {
  id: string
  tittel: string
  område: Hjelpeområde
  /** Én setning om hva veiledningen lærer bort. */
  ingress: string
  steg: Hjelpesteg[]
}

/** Navnene på områdene, i den rekkefølgen hjelpen viser dem. */
export const HJELPEOMRÅDER: { id: Hjelpeområde; navn: string }[] = [
  { id: 'start', navn: 'Kom i gang' },
  { id: 'arrangement', navn: 'Arrangementet og klubben' },
  { id: 'kart', navn: 'Kart' },
  { id: 'løyper', navn: 'Løyper' },
  { id: 'layout', navn: 'Utskrift' },
  { id: 'felt', navn: 'Poster' },
  { id: 'eksport', navn: 'Eksport' },
  { id: 'avspilling', navn: 'Avspilling av spor' },
]

/** Velgerne omvisningene peker på. Samlet her så de er lette å holde ved like. */
const MÅL = {
  tilbake: '[data-omvisning="tilbake"]',
  arrangement: '[data-omvisning="arrangement"]',
  deling: '[data-omvisning="deling"]',
  områder: '[data-omvisning="områder"]',
  fane: (id: string) => `[data-omvisning="område-${id}"]`,
  verktøy: '[role="toolbar"][aria-label="Verktøy"]',
  løypevelger: 'select[aria-label="Løype"]',
  verktøyrad: '.verktøyrad',
  sidespalte: '.sidespalte',
  kart: '.kartflate, .maplibregl-canvas',
  postliste: '.sidespalte-liste',
  forhåndsvisning: '.utskrift-innebygd',
  ektestørrelse: '.ekte-størrelse',
  områdeliste: '.områdepanel',
} as const

export const VEILEDNINGER: Veiledning[] = [
  {
    id: 'hva-er-appen',
    tittel: 'Hva appen gjør',
    område: 'start',
    ingress: 'En kort runde gjennom hva du kan bruke appen til, fra kart til ferdig løp.',
    steg: [
      {
        tittel: 'Ett sted for hele løpet',
        tekst:
          'Appen følger et orienteringsløp fra kartet kommer inn til den siste posten er hentet inn igjen. Du legger løypene, skriver ut kartene, og klubben setter ut og kontrollerer postene — alt i det samme arrangementet.\n\nDen virker i nettleseren på PC, nettbrett og telefon, og alt lagres på enheten, så den virker også uten dekning i skogen.',
      },
      {
        tittel: 'Kart',
        tekst:
          'Bakgrunnskartet, helst en OCAD- (.ocd) eller OpenOrienteering Mapper-fil (.omap/.xmap). Her kalibrerer du kartet mot terrenget, fyller inn kartopplysningene, avgrenser arbeidsområdet og (for OCAD) retter småfeil i selve kartet, som du kan sende videre til karttegneren.',
        mål: MÅL.fane('kart'),
      },
      {
        tittel: 'Løyper',
        tekst:
          'Løypeleggingen: sett ut poster, bind dem sammen til løyper, legg inn forbudte områder og drikkeposter, fordel klassene og la kvalitetskontrollen se etter feil. Hver lagret utgave blir en løypeversjon.',
        mål: MÅL.fane('løyper'),
      },
      {
        tittel: 'Utskrift',
        tekst:
          'Alt som gjelder arket: hvor på kartet arket står, rammer, logo og tekst, postbeskrivelse, målestokk og kartpåtrykk. Du ser arket slik det blir, og lager PDF eller bilde til trykkeriet.',
        mål: MÅL.fane('layout'),
      },
      {
        tittel: 'Poster',
        tekst:
          'Arbeidet i skogen. Hver post går gjennom trinn som sjekket, merket, satt ut, kontrollert og hentet inn. Alle i klubben ser hverandres framdrift, kan skrive kommentarer i kartet og dele oppgaver.',
        mål: MÅL.fane('felt'),
      },
      {
        tittel: 'Eksport',
        tekst:
          'Filer ut av appen: GPX, IOF XML til tidtakingen, CSV, postoversikt som PDF, råfilene, og kartet til Garmin-klokka.',
        mål: MÅL.fane('eksport'),
      },
    ],
  },
  {
    id: 'nytt-arrangement',
    tittel: 'Start et nytt arrangement',
    område: 'start',
    ingress: 'Fra bakgrunnskart til et arrangement du kan legge løyper i.',
    steg: [
      {
        tittel: 'Velg modulene du trenger',
        tekst:
          'Startsida spør hva du trenger. Alle modulene står valgt; trykk på dem du ikke trenger, så tas de bort (+ legger dem til igjen), og trykk «Fortsett». «Kartendringer» er for den som vil rette kartet selv eller melde inn endringer til karttegneren. «Postutsetting og løypekontroll» passer for alle slags løp: status for hver post, samarbeid med postutsetterne, og appen på mobilen eller Garmin-klokka. «Løypelegging» er først og fremst for treningsløp og nærløp. «Spesialkart» er treningskartene: kurvekart, golf, korridor, karthusk og andre. Velger du bare Kartendringer, blir det et kart uten løp og dato. Uten Løypelegging tar du med løypefila fra Purple Pen eller OCAD. Har du alt løp, står valget bak «Nytt». Utskrift og Eksport er alltid med, og modulene kan endres senere under «Moduler» i menyen bak tittelen. De deles med klubben, så den som blir med, får de samme.',
        mål: '.modulvalg',
      },
      {
        tittel: 'Du trenger bare kartet',
        tekst:
          'Last opp bakgrunnskartet. Det beste er OCAD- (.ocd) eller OpenOrienteering Mapper-fila (.omap/.xmap) fra karttegneren: da vet appen hvor kartet ligger, og utskriften blir skarp. Et bilde (.png eller .jpg) går også, men da må du peke ut minst tre steder i kartet og i et flyfoto, så appen vet hvor det ligger. Har bildet en world-fil (.pgw, .jgw eller .wld) med samme navn, slipper du det: velg eller slipp den sammen med bildet, gjerne med .prj-fila også. Mangler .prj-fila, velger du UTM-sonen selv. Ligger kartet i kartarkivet på tjenesten, trykker du «Velg fra kartarkivet» under feltet. Har du ikke noe orienteringskart, trykker du «Bruk MapAnt, Kartverket, flyfoto eller OpenStreetMap» under feltet og velger et utsnitt. Har du valgt feil kart, tar krysset øverst til høyre i feltet det bort igjen.',
      },
      {
        tittel: 'Navn og dato',
        tekst:
          'Gi løpet et navn og en dato. De brukes i filnavnene når du laster ned løypefiler og PDF-er, så de andre kjenner dem igjen. Navnet står også øverst i postbeskrivelsen og i tittelfeltet på arket. Bytter du det senere (menyen bak tittelen), følger de med, og Purple Pen-fila får det nye navnet neste gang du lagrer en løypeversjon.',
      },
      {
        tittel: 'Har du alt løyper?',
        tekst:
          'Har du lagt løypene i Purple Pen eller OCAD, kan du laste opp løypefila (.ppen, eller .ocd fra OCAD) sammen med kartet, under «Har du alt lagt løypene i Purple Pen eller OCAD?». Ellers lager du løypene i appen, under Løyper.',
      },
      {
        tittel: 'Del med klubben',
        tekst:
          'Når arrangementet er åpnet, kan du dele det med de andre under «Del» øverst. De får en nøkkel eller en lenke, og henter kartet og løypene selv — de trenger ingen filer.',
      },
      {
        tittel: 'På alle enhetene dine',
        tekst:
          'Er du logget inn med Eventor, spør appen om arrangementet skal lagres på serveren. Svarer du ja, ligger det under «På serveren» på startsida når du logger inn på en annen enhet. Det deles ikke med noen av det — bare du kommer inn, til du deler det eller gir noen i klubben tilgang.',
      },
    ],
  },
  {
    id: 'bli-med',
    tittel: 'Bli med på et arrangement noen har delt',
    område: 'start',
    ingress: 'For deg som har fått en lenke eller en delingsnøkkel.',
    steg: [
      {
        tittel: 'Lim inn nøkkelen eller lenka',
        tekst:
          'På startsida, under «Bli med på et delt arrangement», limer du inn nøkkelen eller hele lenka du fikk. Appen henter kartet og løypene og åpner arrangementet.',
      },
      {
        tittel: 'Si hvem du er',
        tekst:
          'Er du logget inn med Eventor eller en egen bruker, kjenner appen navnet ditt fra før. Ellers spør den om det første gang. Navnet står på alt du krysser av og skriver, så de andre ser hvem som har gjort hva. Rollen din i klubben (løypelegger, merker, postutsetter, kontrollør, prøveløper eller innhenter) velger du i postlista i Poster, om du vil.',
      },
      {
        tittel: 'Ute i skogen',
        tekst:
          'Gå til Poster. Der ser du hvor du er, hvilke poster du skal til, og hva som er gjort. Endringene sendes til de andre når du har dekning.',
      },
    ],
  },
  {
    id: 'toppbaren',
    tittel: 'Toppbaren og områdene',
    område: 'arrangement',
    ingress: 'Hvor du finner fram når et arrangement er åpent.',
    steg: [
      {
        tittel: 'Tilbake til arrangementene',
        tekst:
          '«‹» øverst til venstre tar deg alltid tilbake til lista over arrangementer, etter at du har bekreftet det. Arbeidet ditt er lagret.',
        mål: MÅL.tilbake,
      },
      {
        tittel: 'Arrangementet',
        tekst:
          'Trykk på navnet på løpet for navn og dato, modulene, deling, hvem du er, og for å bytte arrangement. Her finner du også denne hjelpen.',
        mål: MÅL.arrangement,
      },
      {
        tittel: 'Del med klubben',
        tekst:
          'Delingen står alltid framme. Før arrangementet er delt, står det «Del». Etterpå viser tegnet om alt er sendt, eller om endringer venter på dekning.',
        mål: MÅL.deling,
      },
      {
        tittel: 'Fire måter å jobbe i kartet på',
        tekst:
          'Kart, Løyper, Utskrift og Poster er fire arbeidsområder i det samme kartet. Fanen du står i, bestemmer hvilke verktøy du har. Eksport står for seg, fordi det er veien ut av appen.\n\nPå telefon står områdene som en linje nederst på skjermen.',
        mål: MÅL.områder,
      },
    ],
  },
  {
    id: 'deling',
    tittel: 'Dele arrangementet med klubben',
    område: 'arrangement',
    ingress: 'Slik får de andre i klubben det samme kartet, de samme løypene og den samme framdriften.',
    steg: [
      {
        tittel: 'Del',
        tekst:
          'Trykk «Del» i toppbaren. Arrangementet lastes opp, og du får en nøkkel og en lenke du kan sende til klubben.',
        mål: MÅL.deling,
      },
      {
        tittel: 'Bare for deg, eller for noen få',
        tekst:
          'Er du logget inn med Eventor, kan du i stedet velge «Lagre på serveren». Da følger arrangementet deg til enhetene du logger inn på, men nøkkelen slipper ingen inn. Under «Tilganger» søker du opp folk i medlemslista til klubben og gir dem tilgang — de finner arrangementet på startsida første gang de logger inn.',
      },
      {
        tittel: 'Synk',
        tekst:
          'Etterpå sendes endringene fram og tilbake av seg selv: avkryssinger, kommentarer, nye løypeversjoner og kartversjoner. Uten dekning venter de på enheten og sendes når nettet er tilbake.',
      },
      {
        tittel: 'Posisjon',
        tekst:
          'I delingen kan du også velge å dele posisjonen din, så de andre ser hvor du er i kartet mens dere er ute.',
      },
      {
        tittel: 'Hvem som er inne',
        tekst:
          'Er andre inne i det samme arrangementet, står et tegn med tallet på dem ved navnet på løpet i toppbaren. Trykk på det for å se hvem, hvor de er i appen, og om de har noe som ikke er kommet fram til deg: ulagrede endringer i kartet eller løypene (et utkast som ikke er lagret som versjon), eller endringer som ikke er sendt fordi de mangler dekning. Tegnet er gult når noen har det. En som har gått fra noe ulagret, står der som «ikke inne» med når hen sist ble sett. Holder noen på i kartet eller løypene mens du er i det samme området, står en beskjed over kartet: lager dere hver deres versjon, kommer ikke den enes endringer med i den andres.',
        mål: '[data-omvisning="tilstede"]',
      },
      {
        tittel: 'Enkelte løyper til en kontrollør',
        tekst:
          'Under «Lenker til enkelte løyper» i menyen bak navnet på løpet lager du en lenke til bare de løypene du krysser av. «Løypekontroll» lar den som får lenka se og skrive ut løypene, kommentere og føre status på postene i dem. «Visning» gir bare se og skrive ut. De andre løypene og postene deres, og kommentarene klubben har skrevet, får hen aldri se. Lenka virker uten passord, og du trekker den tilbake i samme dialog.',
      },
      {
        tittel: 'Løp med klokka',
        tekst:
          'Under «Løp med klokka» i menyen bak navnet på løpet lager du et løp av løypene du krysser av, og får en kode på seks sifre. Løperne taster koden i klokkeappen O-løyper, eller «O-løyper løper» på eldre klokker med lite minne (START før klokka er koblet, eller «Løp en løype» i menyen), velger løype på klokka (og klasse, når løypa har flere klasser i løypefila) og løper. I stedet for å taste koden med knappene kan løperen skrive den under «Løpskode» i innstillingene til O-løyper i Connect IQ-appen på telefonen: klokka kobler seg da til løpet neste gang appen er åpen, én gang per kode. Et løp tar imot høyst 500 klokker; deretter sier klokka at løpet er fullt. Aktiviteten på klokka går fra løypa er valgt (klokka sier fra når den starter), men tidtakingen i løypa starter når de løper ut av starttrekanten, og stopper når de kommer i mål. Klokka stempler posten når GPS-en er innenfor radiusen du valgte, i rekkefølgen løypa har, og sender tidene underveis. Vil ikke GPS-en, trykker løperen LAP og så START for å stemple for hånd. Etter en stempling viser klokka avstanden og retningen til der posten står i løypa (innenfor radiusen, og et halvt minutt etter stempling for hånd), så løperen ser om løypa eller kartet er litt forskjøvet. Langt trykk på START setter aktiviteten på pause; tidtakingen i løypa går uansett. I mål viser START strekktidene. Når klokka har kontakt med telefonen og sporet er sendt, regner serveren dem om fra sporet: hver post teller der løperen var nærmest den, midt i ringen, ikke der klokka kom innenfor radiusen (en post stemplet for hånd står), og ved hvert strekk står hvor langt bak den beste løperen var og plassen på strekket. Taster løperen den samme koden igjen, står «Strekktider» fra forrige gang i løpemenyen (langt trykk på OPP). Stempler løperen med brikke og bare vil ha sporet med, slår hen av «Pip ved poster» i løpemenyen på klokka (langt trykk på OPP): da stempler klokka postene og mål uten å dirre eller pipe. Lar du løperne få hjelp, har menyen på klokka «Vis vei» (pil og avstand) og kartet, og strekkene der de ble brukt, merkes med † i resultatene. Ingen trenger å logge inn: navnet, klubben og Eventor-ID-en står i innstillingene til O-løyper i Connect IQ-appen på telefonen, og alle er valgfrie. Navnet er det samme der og under «Navnet ditt» på klokka: endres det ett sted, gjelder det begge. Klubben står ved navnet i resultatene. Resultatene og strekktidene står fordelt på klasser i dialogen, og på resultatsida /lop/<koden>, som løperne når med den samme koden. Der har hver klasse en oppsummering (antall løpere, vinneren med tid per kilometer og idealtiden, de beste strekkene lagt sammen) og to visninger: «Strekktider», der hver rute viser strekktiden og sammenlagttiden med plassen på hver, farget etter hvor mye løperen tapte mot den beste på strekket, med anslåtte bom merket med rødt og summert i «Bom»; og «Tidstap», en graf over hvor langt bak idealløperen hver løper var ved hver post. På telefon står bare den smale navnekolonna fast mens tida og strekkene rulles sidelengs; fornavn, etternavn og klubb står på hver sin linje, kortet inn så alle radene er like høye, og farten og «Bom» står bare på bred skjerm. Klokka tar også opp hele sporet, uten telefon, og sender det når den har forbindelse igjen, også etter at appen er lukket. Sporene står under «Spor fra løpet» i «Loggspor», der de kan spilles av. Når løypa er valgt, spør klokka om løpet skal sendes hit (som «Offentlig» når løpet er offentlig, ellers «Del med klubben») eller holdes privat på klokka. Privat stempler klokka postene som ellers, men verken tidene eller sporet sendes: løperen kommer ikke i resultatlista, og sporet blir ikke med i avspillingen. På resultatsida kan et spor (GPX eller FIT) lastes opp for seg selv eller for en annen løper, med fornavn og etternavn hver for seg (eller valgt blant klubbens medlemmer fra Eventor), og løperen kommer i resultatlista med merket «fil». «Hvem kan laste opp spor» velger hvem som får: de som er logget inn i klubben (standard), også alle med Eventor-bruker fra andre klubber, eller alle med koden. «Resultatene og sporene er offentlige» (av for et nytt løp) gjør løpet synlig for alle i løpsarkivet på /lop og på resultatsida; slått av ser bare de som er logget inn, det. «Kartet og sporene kan ses fra» velger når resultatsida får «Se sporene», som viser løypene og spiller av sporene for alle med koden; før det viser den bare resultatlista. «Brikketider fra Eventor» under løpet i dialogen henter resultatlista med strekktidene fra stevnet: lim inn lenka til løpet i Eventor. Løperne som stemplet med brikke, kommer i resultatlista med merket «brikke», og en løper som også har et spor (fra klokka eller lastet opp på resultatsida), står én gang, med navnet og brikketidene fra Eventor, og spilles av med dem. Sporet kjennes igjen på Eventor-ID-en når løperen har skrevet den i klokkeinnstillingene (sikrest, også når flere heter det samme), så på navnet (med klubben når flere i løypa har samme navn), eller på at det var ved de samme postene til samme tid som brikka, så en klokke som bare heter «Løper», finner også fram. «Hent på nytt» henter lista igjen når resultatene er rettet.',
      },
      {
        tittel: 'Brikketider fra arrangørsystemet',
        arrangør: true,
        tekst:
          'Står arrangementet i arrangørsystemet, hentes løpet i Eventor derfra: lenka står under feltet «Brikketider fra Eventor», som da kan stå tomt.',
      },
      {
        tittel: 'Poengorientering med klokka',
        mål: '[data-omvisning="klokkelop-poeng"]',
        tekst:
          'En poengløype i løpet løpes som poengorientering: løperne har en makstid og tar så mange poster de rekker, i den rekkefølgen de vil, og hver post gir poengene sine én gang. Under løypa i «Nytt løp» setter du makstida, trekket for hvert påbegynte minutt over (tomt: den minste postverdien) og hvor mange minutter over som gjør at resultatet ikke teller (tomt: ingen grense). Klokka stempler hvilken post løperen er ved, teller ned makstida, dirrer når fem minutter er igjen og når tida er ute, og viser poengene så langt og den nærmeste posten som er igjen. Den som ikke kommer i mål, eller kommer for sent, får ikke plass. Resultatene står etter poengene, og ved likt etter tiden, med trekket og når hver post ble tatt, og i hvilken rekkefølge. Et spor lastet opp på resultatsida stemples på samme måte.',
      },
    ],
  },
  {
    id: 'kart-kom-i-gang',
    tittel: 'Gjør kartet klart',
    område: 'kart',
    ingress: 'Kalibrering, kartopplysninger og arbeidsområde — det kartet trenger før løypene legges.',
    steg: [
      {
        tittel: 'Kartmenyen',
        tekst:
          'Trykk en gang til på Kart-fanen (på telefon: menytegnet først i verktøyraden) for kartmenyen: kartfil og kartversjoner, sammenligning av kart, kalibrering, kartopplysninger, arbeidsområde og endringer til karttegneren.',
        mål: MÅL.fane('kart'),
      },
      {
        tittel: 'Kalibrering',
        tekst:
          'En OCAD-fil vet som regel selv hvor den ligger. Stemmer ikke GPS-prikken med kartet ute, kalibrerer du ved å peke ut kjente steder. Kalibreringen trengs for at GPS, klokka og GPX-fila skal treffe.',
      },
      {
        tittel: 'Kartopplysninger',
        tekst:
          'Kartnavn, utgitt og revidert år, ekvidistanse og karteier. De trykkes på arket i Utskrift. Under «Hvem har laget kartet» legger du inn én linje for hver omgang — konstruksjon, synfaring, rentegning eller revisjon, med person og år. Kryss av for «Trykk på arket» når de skal stå på kartet, som på større løp. Er kartet godkjent av kretsen, krysser du av for det under «Godkjenning» og skriver inn året — da kan godkjenningsmerket legges ut i Utskrift.',
      },
      {
        tittel: 'Arbeidsområde',
        tekst:
          'Er kartet mye større enn området løpet bruker, kan du beskjære det. Resten skjules og tegnes ikke, så appen blir raskere — særlig på telefon. Selve kartfila endres ikke.',
      },
    ],
  },
  {
    id: 'kartredigerer',
    tittel: 'Rette i kartet',
    område: 'kart',
    ingress: 'Små endringer i OCAD-kartet, lagret som en ny kartversjon.',
    steg: [
      {
        tittel: 'Verktøyene',
        tekst:
          'Langs kanten står verktøyene: velg, flytt, roter, punkt, tegn, klipp, bytt symbol, plukk symbol og magnetisk snapping. Hold Mellomrom (eller midtknappen) og dra for å panorere kartet uansett verktøy, høyreklikk for hurtigmeny, og trykk «?» for alle hurtigtastene.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Tegne',
        tekst:
          'Velg et symbol i sidepanelet (eller trykk F og Enter på første treff) og tegn i kartet. Med «90°-modus» (O) setter første side retningen, og hvert neste stykke låses i 90° — perfekt til hus og murer. Med «Buer» (B) holder du musa nede og drar i retningen kurven skal ha. Høyreklikk eller Enter avslutter.',
        mål: MÅL.sidespalte,
      },
      {
        tittel: 'Bakgrunnskart og spor',
        tekst:
          'I verktøyraden kan du legge Kartverket, OpenStreetMap, flyfoto eller MapAnt (orienteringskartet fra laserdata på mapant.no) under tegningen, og vise loggsporene klubben har gått i utsettingen og kontrollen. Det hjelper når du skal rette en sti du har gått. Spor fra klokkeløp og GPX- eller FIT-filer vises ikke her, men i Spor.',
        mål: MÅL.verktøyrad,
      },
      {
        tittel: 'Kartretting: flere endringer, én kommentar',
        tekst:
          'Ofte er én retting flere grep: en sti som var feil, slettes, en ny tegnes, og myra ved siden av justeres. Slå på «Kartretting» i verktøyraden (C). Gjør endringene, skriv hva du har rettet i «Kommentar til karttegneren» i sidepanelet, og trykk «Lagre kartretting». Alt som er endret siden forrige retting, blir med, og det blir én endring med kartet før og etter og kommentaren under i rapporten til karttegneren. De lagrede rettingene kan få ny kommentar, flere objekter eller løses opp.',
        mål: MÅL.verktøyrad,
      },
      {
        tittel: 'Lag kartversjon',
        tekst:
          'Endringene er et utkast som lagres for hvert grep. «Lag kartversjon» skriver dem inn i en kopi av OCAD-fila — originalen røres ikke. Kopien er til feltarbeid og utskrift, ikke en ny originalfil: appen er ikke OCAD, og en feil i fila synes ikke alltid med en gang. Hold originalfila ren: under «Endringer til karttegneren» får du en PDF og GPX med det som er endret, til den som eier kartet, så hen legger det inn i OCAD, eller i OpenOrienteering Mapper om kartet er laget der.',
      },
      {
        tittel: 'Nytt kart fra karttegneren',
        tekst:
          'Kommer det et nytt kart, kan endringene du har gjort, flettes inn på det med «Overfør endringer». Appen viser hva som kan legges inn, hva som alt finnes, og hva som er i konflikt.',
      },
      {
        tittel: 'Sammenlign med det nye kartet',
        tekst:
          'Før du tar i bruk et nytt kart, kan du se det ved siden av det du har jobbet i: «Sammenlign med kartet i bruk» når fila er valgt i «Kartfil og kartversjoner», eller «Sammenlign kart» i kartmenyen. Begge kartene følger hverandre når du zoomer og panorerer. Er begge georeferert i samme koordinatsystem, stilles de etter terrenget; ellers etter millimeterne på arket. «Forskjeller» markerer det som er nytt, borte eller endret, og pilene nederst blar fra den ene forskjellen til den neste. Det du krysser av eller kommenterer, blir en rapport til karttegneren under «Rapport».',
      },
    ],
  },
  {
    id: 'legg-løyper',
    tittel: 'Legg løypene',
    område: 'løyper',
    ingress: 'Fra tomt kart til ferdige løyper med poster, rekkefølge og klasser.',
    steg: [
      {
        tittel: 'Velg løype',
        tekst:
          '«Alle poster» viser hele postsettet. Velg en løype for å bygge den, eller lag en ny løype i lista.',
        mål: MÅL.løypevelger,
      },
      {
        tittel: 'Sett ut poster',
        tekst:
          'Velg postverktøyet og trykk i kartet. Med en løype valgt havner den nye posten i løypa, i rekkefølge. Start og mål har egne verktøy. Hold pekeren over verktøyene for hurtigtastene, eller trykk «?».',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Flytt og juster',
        tekst:
          'En valgt post dras hvor som helst inne i ringen. Hold Shift for finjustering, og Esc avbryter. Postnummeret dras rett i kartet når posten er valgt: trykk på ringen først. Strekk kan få knekk og bue, og ringer og strekk kan klippes der de dekker viktige detaljer. Med saksa valgt finner «Foreslå klipp» det ringene og strekkene dekker i kartet, og viser forslagene som røde klammer, så du kan trykke på dem du vil ha med.',
      },
      {
        tittel: 'Løypeskjemaet',
        tekst:
          'Sidepanelet viser den valgte posten eller løypa: kode, postbeskrivelse, lengde, stigning og målestokk. Postbeskrivelsen settes med de vanlige IOF-symbolene.',
        mål: MÅL.sidespalte,
      },
      {
        tittel: 'Terrengpåtrykk',
        tekst:
          'Forbudt, farlig og stengt område, grenser, sperringer, kryssingsseksjon, forbudt rute, drikkepost, førstehjelp, frivillig kryssingspunkt, parkering, informasjon og toalett legges inn med verktøyene for påtrykk. De følger med på utskriften.',
      },
      {
        tittel: 'Sperret vegvalg',
        tekst:
          '«Sperring» (G) under «Forbudt og grenser» tegner et sperret vegvalg slik det er vanlig i sprint: en tykk grense som ikke skal krysses der sperringa står i terrenget, og et krysskravert belte med forbudt område bak den. Trykk punktene langs sperringa og avslutt med Enter eller dobbeltklikk; beltet legges på høyre side i retningen du tegner. Bredden på beltet velges før du tegner. På en valgt sperring snur «Bytt side» beltet, «Belte» endrer bredden, og «Bare grense» tar bort skraveringa. Beltet følger grensa når du flytter punktene, og en vanlig grense blir en sperring med «Gjør om til sperring».',
      },
      {
        tittel: 'Gafling, sommerfugl og diamant',
        tekst:
          'Velg løypa øverst (ikke «Alle poster»), og sett ut posten gaflingen skal gå fra og posten der greinene møtes igjen. Gaflingstegnet på raden i postlista lager en gafling med to greiner fra posten (eller starten) til neste post. Postlista blir da et tre nedover: postene alle løper, står i stammen, og under posten gaflingen går fra, står greinene A, B … innrykket, hver i sin farge, til «Greinene møtes på …». Merket «Neste post kommer her» viser alltid hvor posten du setter ut i kartet, havner — i en grein, eller felles for alle variantene — og meldingen over kartet sier det samme. Trykk på en plass i treet («Tom — sett ut poster her», «Post i grein A», eller mellom to rader) for å flytte merket dit; postverktøyet velges, og de stiplede strekkene i kartet viser posten før og posten etter. Postene kommer så etter hverandre i den greina. Uten at du har pekt ut noe, går en ny post inn foran målet, felles for alle. «Ta ut» på raden tar posten ut på den plassen, og gaflingstegnet gafler videre inne i en grein. «+ Grein» i hodet på gaflingen legger til en til (opptil fire), og «Fjern» tar gaflingen bort. Sommerfugl og diamant lager du fra panelet for posten: «+ Sommerfugl (2 sløyfer)», der løperne kommer tilbake til den samme posten. Har du alt lagt ut sløyfene i én løype, med posten flere ganger (36–37–52–36–53–54–36), foreslår panelet for posten «Lag sommerfugl av sløyfene», som gjør dem om til en sommerfugl med de samme postene. Den andre veien er «+ Diamant» fra posten til neste post — velg posten løperne tar på vei tilbake (X) og posten på den andre veien (Y), og appen lager to varianter med de samme strekkene, som 31–32–33–31–34–32 og 31–34–32–33–31–32. Mange gaflinger gir fort hundrevis av varianter: «Høyst antall varianter» under «Varianter» setter et tak, og appen velger da ut variantene så greinene kommer med like ofte; utskriften, stafettfordelingen og eksporten bruker bare dem. «Stafett» fordeler variantene på lag og etapper. Postbeskrivelsen viser ikke variantkoden: i Utskrift setter «Variantkode på arket …» den ut som en egen tekst der du vil ha den ($(Variation) i en tekst gjør det samme).',
      },
      {
        tittel: 'Kutting',
        tekst:
          'Skal en kortere klasse gå den samme løypa, men hoppe over noen poster, tegnes hoppet med «Kutting» (J) under «Strekk og klipp»: fra posten kuttingen begynner ved, til posten den slutter ved. Linja blir blå på kartet og på utskriften, trykt som løypetrykket (under kartets streker, eller blandet, slik lilla er valgt), og hører bare til løypa den er tegnet i — den vises ikke i «Alle poster». Kuttingene i samme farge er én kortere løype: tegn en blå, en grønn og en rød, så viser panelet lengden med hver farge og med kombinasjonene av dem (og «Overlapper» der to kutt går over samme del av løypa). Plassholderen bak hver rad — $(CutLength) for blå, $(CutLength:Grønn), $(CutLength:Blå+Rød) — skriver lengden på arket; trykk på den for å kopiere.',
      },
      {
        tittel: 'Angre',
        tekst:
          'Alt du gjør, er et utkast som lagres for hvert grep, og kan angres (Ctrl/Cmd+Z). «Forkast utkastet» går tilbake til versjonen som gjelder.',
      },
    ],
  },
  {
    id: 'løypenivåer',
    tittel: 'Riktig nivå på løypene',
    område: 'løyper',
    ingress: 'N1, N2, C, B og A: hva som skiller nivåene, og hvordan du holder løypa på nivået.',
    steg: [
      {
        tittel: 'Nivåene',
        tekst:
          'Norske løp har fem løypenivåer. N1 og N2 (grønt) er for nybegynnere og D/H 9-10, C (blått) for avanserte begynnere og D/H 11-12, B (rødt) for D/H 13-14 og andre som mestrer C, og A (svart) for de erfarne. Løperne skal kunne stole på at nivået er det samme fra løp til løp.',
      },
      {
        tittel: 'Det vanskeligste strekket avgjør',
        tekst:
          'En løype er aldri lettere enn det vanskeligste strekket eller den vanskeligste posten. Ta gjerne med strekk på nivået under, særlig først i løypa, men aldri noe over.\n\nN-løypene følger sammenhengende, tydelige ledelinjer hele veien. På C kan løperen forlate ledelinja, men skal fanges opp igjen innen 200–300 m. På B kommer kurveorienteringen, med sikre oppfangere bak postene.',
      },
      {
        tittel: 'Guiden i appen',
        tekst:
          '«Løypenivåer» i verktøyraden har kjennetegnene, hva løperne skal kunne og tipsene for hvert nivå, også i sprint og for parautøvere. Den åpner på nivået løypa du står i, er lagt for.',
        mål: MÅL.verktøyrad,
      },
      {
        tittel: 'Mer hos Orienteringsforbundet',
        tekst:
          'Norges Orienteringsforbund har nivåstigen for o-teknikk, løypeeksempler og mer for arrangører på orientering.no/page/arrangor. Lenken står nederst i «Løypenivåer».',
      },
    ],
  },
  {
    id: 'klasser-og-kontroll',
    tittel: 'Klasser, kvalitetskontroll og versjoner',
    område: 'løyper',
    ingress: 'Før løypene sendes videre: klasser på plass, ingen feil, og en lagret versjon.',
    steg: [
      {
        tittel: 'Klasser',
        tekst:
          'Fordel klassene på løypene. Har arrangementet en klasseplan, holdes den opp mot løypene, og appen sier fra om noe mangler eller ikke stemmer.',
      },
      {
        tittel: 'Klasseplanen fra arrangørsystemet',
        arrangør: true,
        tekst:
          'Klassene og løypene bestemmes i arrangørsystemet. Kommer arrangementet derfra, står klasseplanen i «Klasser», og en løype som mangler, lages med ett trykk.',
      },
      {
        tittel: 'Rapporter',
        tekst:
          '«Rapporter» i verktøyraden kjører kvalitetskontrollen: poster for nær hverandre, like koder, koder under 31, strekk gjennom forbudt område, jevnlange strekk, en meldepost (taggen «Meldepost» i Poster) på en gaflet post og mer. Der finner du også løypeoversikt, belastning per post og postmatrise.',
        mål: MÅL.verktøyrad,
      },
      {
        tittel: 'Versjoner',
        tekst:
          '«Versjoner» lagrer utkastet som en ny løypeversjon (v01, v02 …) og deler den med klubben. Det er versjonen som gjelder, klubben ser i Poster. Du kan alltid gå tilbake til en eldre versjon.',
        mål: MÅL.verktøyrad,
      },
      {
        tittel: 'Sammenlign løypeversjoner',
        tekst:
          '«Sammenlign løypeversjoner» under «Versjoner» (eller «Sammenlign i kartet» på en eldre versjon) legger to versjoner i samme kart: den gamle grå og stiplet, den nye lilla. Flyttede poster får en oransje pil fra der de sto, nye er grønne og fjernede røde. Velg en løype for å se strekkene som er nye eller borte. Utkastet du ikke har lagret, kan også sammenlignes med versjonen i bruk. Lista til høyre har endringene, og et trykk på en av dem zoomer dit.',
      },
      {
        tittel: 'Løypefil fra OCAD',
        tekst:
          'Er løypefila fra OCAD (OCAD 9, 12 eller nyere), blir den værende OCAD så lenge du arbeider med poster og løyper: flytte, legge til og slette poster, rette koder og beskrivelser, klippe ringen, lage løyper, endre rekkefølgen, knekke og klippe strekk og flytte nummer skrives rett inn i fila. Påtrykk, layout, merket løype og poster som kartbytte kan ikke lagres i en OCAD-fil. Første gang du gjør noe slikt, sier appen fra, og når du lagrer, blir løypene gjort om til Purple Pen-format (.ppen), appens eget. Du kan også gjøre det med en gang med «Gjør om til Purple Pen» under «Versjoner». OCAD-fila blir liggende som versjonen før.',
      },
    ],
  },
  {
    id: 'utskrift',
    tittel: 'Skriv ut kartene',
    område: 'layout',
    ingress: 'Fra løype til ferdig ark: plassering, layout, målestokk og PDF.',
    steg: [
      {
        tittel: 'Kartet og arket side om side',
        tekst:
          'Til venstre tegner og justerer du i kartet. I midten ser du arket slik det blir skrevet ut. Verktøyene for forhåndsvisningen — panorer, flytt kartet, flytt alt og zoom — står øverst inne i den. Linja mellom kartet og forhåndsvisningen kan dras, og pila øverst til høyre i den legger forhåndsvisningen sammen.',
        mål: MÅL.forhåndsvisning,
      },
      {
        tittel: 'Utskriftsvalgene',
        tekst:
          'Sidespalta går fra det som bestemmer mest til det som bestemmer minst: løyper og utgavene av dem, løyper per ark, ark og målestokk, plassering, innholdet på arket, og hva trykket står på. «Løyper per ark» og «Plassering» er lagt sammen til du åpner dem med pila — det som er valgt, står i overskriften. «Lag PDF» står alltid nederst.',
        mål: MÅL.sidespalte,
      },
      {
        tittel: 'Trykk, treningskart og farger til venstre',
        tekst:
          'Knappene ytterst i verktøyraden bytter hva venstre rute viser: «Layout» er kartet med layoutverktøyene. «Trykk og symboler» (med kartpåtrykket), «Treningskart» og «Kartets farger» legger valgene for trykket over kartet, med god plass, mens forhåndsvisningen ved siden av viser hva de gjør. Under «Trykk og kartinnhold» i sidespalta står hva hvert av dem er satt til, og et trykk der åpner det til venstre. Velger du et verktøy eller et objekt på arket, kommer layouten tilbake. På telefon står de i panelet under forhåndsvisningen.',
        mål: '[data-omvisning="arbeidsveksler"]',
      },
      {
        tittel: 'Plassering av arket',
        tekst:
          'Åpne «Plassering» i sidespalta. «Midt på løypa» legger arket rundt løypa. «Velg i kartet» lar deg peke ut midten selv, og den stiplede kanten kan dras. I forhåndsvisningen kan du også dra kartet under arket med «Flytt kartet».',
      },
      {
        tittel: 'Layout',
        tekst:
          'Verktøyene langs kanten lager hvite felt, rammer, linjer, tekst, logo og postbeskrivelse på arket. En logo i SVG blir skarp på trykk. En arkmal gir et ferdig oppsett med rammer, tekst og kartvinduer.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Logo',
        tekst:
          'Bildeverktøyet (I) åpner logobanken: velg en logo og trykk i kartet der den skal stå. Bilder du laster opp, legges i banken så du slipper å finne dem igjen neste løp, og et bilde som alt står på arket, kan legges dit med «Legg i logobanken» i panelet. Banken ligger på enheten; klubbens logoer og sponsorer, som en administrator legger inn under «Klubbens logoer», står der på alle enhetene i klubben.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Flere utgaver av samme løype',
        tekst:
          'Skal den samme løypa skrives ut på flere måter — for eksempel 1:10 000 og 1:7 500 — trykker du «Ny utgave av …» under løypelista. Utgaven står under løypa med sitt eget ark, sin målestokk og plassering, og krysses av for seg, så begge kan komme i samme PDF. Med flere løyper krysset av lager «… av de avkryssede» en utgave av hver, og «Alle «navnet»» krysser dem av samlet. Løypefila og løypas eget ark røres ikke. Utgavene deles med klubben.',
        mål: '[data-omvisning="utgaver"]',
      },
      {
        tittel: 'Lagrede innstillinger for trykket',
        tekst:
          'Øverst under «Trykk» lagrer «Lagre som nye …» lilla, strektykkelse, treningskart og kartpåtrykket under et navn. Det du endrer etterpå, gjelder utskriften, men lagres ikke i innstillingene før du trykker «Oppdater». Velg dem i lista for å bruke dem på alle løypene — eller la bare én utgave tegnes med dem, i valget «tegnes med» når utgaven er åpen. Slik får 1:7 500-utgaven tynnere streker uten at resten endres. De lagrede innstillingene deles med klubben; trykket som står nå, er ditt på denne enheten.',
        mål: '[data-omvisning="utskriftsinnstillinger"]',
      },
      {
        tittel: 'Symbolene i utskriften',
        tekst:
          '«Symboler», ved siden av «Trykk» når du velger «Trykk og symboler» i verktøyraden, endrer hvordan enkeltsymboler trykkes, uten å røre kartfila: strekbredden, lengden på taggene (målt fra kanten av grunnlinja), «Tagger etter hovedretningen» (der et stup eller en skrent svinger bort fra taggene, står de vinkelrett på retningen linja har over noen millimeter, ikke på biten de står på, så de ikke møtes på innsiden av svingen; der linja buer mot taggene, som rundt en knaus, stråler de ut som i fila) og overtrykk, som blander symbolet med det som ligger under (multiply i PDF-en). Som i symboleditoren i OCAD kan du også redefinere målene: strekene og mellomrommene i en stiplet linje (eller avstanden mellom symbolene langs den, som taggene på et gjerde), rammelinja, bredden og kantene på en dobbeltlinje, avstanden, strekbredden og vinkelen på skravuren og avstanden i mønsteret i en flate, og størrelsen på et punktsymbol i prosent. Hvert felt viser kartfilas mål til du skriver et nytt. «Tegn på nytt …» åpner symboltegneren, der du tegner elementene i symbolet på nytt, som i symboleditoren i OCAD: et punktsymbol, symbolene langs en linje (taggene på et gjerde, prikkene i en prikkete linje, i starten, slutten og hjørnene) og mønsteret i en flate. Tegneflaten er symbolets eget rom i kartfilas millimeter, med et rutenett du kan feste til (Alt slipper). «Strek» (L) og «Flate» (F) setter et punkt per trykk, og dobbeltklikk, Enter eller høyreklikk avslutter; «Ring» (R) og «Prikk» (P) dras ut fra midten. Med «Velg» (V) flytter du et element eller drar i punktene, og i panelet setter du farge, strekbredde, diameter, ender og punktene på hundredels millimeter, dupliserer, speiler og sletter. Langs en linje går linja mot høyre, og det du tegner under den, havner på høyre side; nabosymbolene står svakt med den avstanden linja setter dem. «Slik blir det» viser symbolet forstørret fire ganger. Ctrl+Z angrer, «Som i kartfila» setter delen tilbake, og «Bruk» tar tegningen i bruk i utskriften. «Norges forslag til ISOM 2030» legger overtrykk på høydekurver og myr, korter taggene på stup og skrenter til 0,33 mm og gir skrent med tagger 0,18 mm grunnlinje — forstørret som kartets egne symboler i et 1:10 000-kart. Panelet viser målene ved normens målestokk (1:15 000), som forslaget oppgir dem. Velg flere symboler i lista under. Endringene er en del av trykket, og lagres og deles med de lagrede innstillingene.',
        mål: '[data-omvisning="kartsymboler"]',
      },
      {
        tittel: 'Nordlinjene i utskriften',
        tekst:
          '«Nordlinjer» under «Trykk og symboler» i verktøyraden velger fargen på nordlinjene (som i kartet, svart eller blå) og hvor tett de står. Forstørres kartet, blir det langt mellom linjene på arket: «2× så tett» legger en linje midt mellom hvert par i kartet, «3×» og «4×» flere. Kartets egne linjer står som karttegneren tegnet dem; linjene som legges til, er hele. Panelet viser hvor langt det blir mellom linjene i terrenget og på arket, og sier fra når det avviker fra normen: ISOM 2017-2 vil ha 300 m (20 mm ved 1:15 000, 30 mm forstørret til 1:10 000), ISSprOM 2019-2 120 m. Tettere enn normen er greit på trening, men ikke i løp som skal følge den; har kartet for få linjer, sier panelet hvilken tetthet som treffer. Klipp dem der de går over tekst eller detaljer med saksa over forhåndsvisningen: dra over linja, eller trykk for et kort klipp. Alt og et trykk tar bort et klipp, og «Fjern alle klipp» i bolken tar bort alle. Saksa går ikke på et dreid eller speilvendt kart. Valgene er en del av trykket, så de lagres og deles med de lagrede innstillingene, og kartfila endres ikke.',
        mål: '[data-omvisning="nordlinjer"]',
      },
      {
        tittel: 'Kart til teknikktrening',
        tekst:
          'Treningskart står ikke framme før du ber om dem: velg «Treningskart» i verktøyraden (på telefon: åpne bolken under «Trykk»; eller kryss av for treningskart i oppsettveiviseren, som da viser et eksempel på hvert slag og forklarer gangen), så kommer bolken «Treningskart» og verktøyene «Korridor» og «Skrapepensel». Der velger «Kartinnhold» hva av kartet som skrives ut: kurvekart, kurver med vann og myr, uten stier og veier, uten vegetasjon, uten nordlinjer eller gråtoner — eller ditt eget utvalg av symbolgrupper. Løypa står som før, og kartfila endres ikke. Lag en utgave av løypa og gi den «Sitt eget trykk», så har du både det vanlige kartet og treningskartet av samme løype.',
        mål: '[data-omvisning="treningskart"]',
      },
      {
        tittel: 'Korridor',
        tekst:
          'Med «Korridor» (K), som står blant verktøyene når treningskart er slått på, synes kartet bare i et belte, og resten av arket er hvitt. Trykk punktene langs midten av beltet, eller «Langs løypa» for en korridor gjennom postene. Korridoren svinger mykt gjennom punktene, som en Bézier-kurve; «Myke svinger» i panelet kan slås av for rette stykker. Hvert punkt har sin egen bredde: dra i ↔ på kanten, så snevres korridoren inn eller åpnes der, og bredden glir jevnt til neste punkt. Flere korridorer i samme løype blir én åpning. Korridoren følger kartet, ikke arket, og er ikke med i arkmaler.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Skrapepensel',
        tekst:
          'Til forenklingskart: med «Skrapepensel» (S), som står ved siden av «Korridor» når treningskart er slått på, skraper du bort det hvite der kartet skal synes. Dra over stien, høyden eller vannet løperen skal bruke. Bredden settes med glideren nede i kartet, og Alt (⌥) eller «Visk ut» legger det hvite tilbake. Det du skraper fram, og korridorene i løypa, blir én åpning.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Flytte flere objekter',
        tekst:
          'Hold Shift (eller slå på «Velg flere» i panelet) og trykk på layoutobjektene, eller dra en ramme rundt dem i kartet: alt som ligger helt inni, kommer med. Dra i «flytt» for å flytte dem sammen, eller dytt dem med Alt og pilene.',
        mål: MÅL.kart,
      },
      {
        tittel: 'Rette inn layouten',
        tekst:
          'Tekst, bilder, rammer, hvite felt og postbeskrivelsen snapper når de dras: kantene og midten legger seg på kantene og midten av de andre objektene og arket, og en tynn magenta linje viser innretningen. Hold Alt (⌥) mens du drar for å plassere fritt.',
        mål: MÅL.kart,
      },
      {
        tittel: 'Hva ligger foran',
        tekst:
          'Trykket legges ut farge for farge, så fargen avgjør om noe ligger over eller under: svart og bilder ligger over lilla, og postbeskrivelsen øverst. Tekst og bilder i samme lag stokker du om i «Objekter på arket» med pilene, eller med «Fram» og «Bak» på det valgte objektet.',
      },
      {
        tittel: '1:1',
        tekst:
          'Nede til venstre i kartet zoomer 1:1 til samme størrelse som på papiret. Kalibrer skjermen første gang, med diagonalen eller et bankkort.',
        mål: MÅL.ektestørrelse,
      },
      {
        tittel: 'PDF eller bilde',
        tekst:
          '«Lag PDF» lager arkene til trykkeriet. På iPhone og iPad kommer delingsarket opp, der du velger «Arkiver i Filer», skriver ut eller sender fila videre; har fila tatt tid å lage, står «Lagre fila» nederst først. Under «Fil» kan du velge PNG eller JPEG i stedet — et ark med én løype får da også georeferering, så bildet kan brukes i andre kartprogrammer.',
      },
    ],
  },
  {
    id: 'poster-i-felt',
    tittel: 'Sett ut og kontroller postene',
    område: 'felt',
    ingress: 'Arbeidet i skogen: trinnene, kartet, lista og kommentarene.',
    steg: [
      {
        tittel: 'Kartet',
        tekst:
          'Kartet viser postene i den gjeldende løypeversjonen, med farge etter hvor langt de er kommet. Den blå prikken er deg. Trykk på en post for å åpne den: øverst står koden, beskrivelsen og hvor langt unna du er, og rett under den store knappen som tar posten ett trinn fram. Etter avkryssingen står en kvittering, og «Neste: …» tar deg til den nærmeste posten som venter på det samme.',
        mål: MÅL.kart,
      },
      {
        tittel: 'Lista',
        tekst:
          'Lista viser postene med status, og hvem som har dem. På telefon bytter du mellom kart og liste øverst.',
        mål: MÅL.postliste,
      },
      {
        tittel: 'Trinnene',
        tekst:
          'En post går fra planlagt til sjekket, merket, merke kontrollert, satt ut, post kontrollert, prøveløpt og hentet inn. Under «Trinn og sjekklister» velger løypeleggeren hvilke trinn løpet bruker, og om en kontroll må gjøres av en annen. Valget gjelder hele klubben. I postpanelet viser linja over knappen hvor langt posten er kommet; «Endre trinn» åpner alle trinnene for den som skal hoppe eller rette.',
      },
      {
        tittel: 'Sjekklister',
        tekst:
          'I «Trinn og sjekklister» har hvert trinn en lenke til sjekkpunktene sine: skriv det du ellers ville sagt i en melding kvelden før, eller plukk fra «Vanlige». «Gjelder» avgrenser et punkt til poster, start, mål eller postene med en tagg. Ved posten står punktene rett over knappen. Huk dem av ett og ett, eller trykk «Alt sjekket». Knappen viser hvor mange som står igjen. Sjekkpunktene for alle poster kommer også på Garmin-klokka: når en post bekreftes der, går klokka gjennom punktene for trinnet ett og ett, og hakkene følger posten.',
      },
      {
        tittel: 'Tagger og sjekkpunkter per post',
        tekst:
          'En tagg sier noe som gjelder flere poster: «Hardt underlag», «Trenger fot», «Stripses til gjerde», «Meldepost» eller «Postvakt». Sett taggene under «Mer om posten» i postpanelet, eller på mange poster samtidig i «Postoversikt» (huk av postene og bruk «Tagg postene»). «+ Ny tagg» lager en egen. Et sjekkpunkt som gjelder en tagg, står bare i sjekklista til postene med taggen. Det som gjelder én bestemt post, legger du til under «Sjekkpunkter for denne posten» samme sted.',
      },
      {
        tittel: 'Når noe er galt',
        tekst:
          '«Problem» i postpanelet spør hva som er galt. Det du skriver, blir en kommentar på posten, så den som skal ordne det, vet hva det gjelder. «Fjern problem» setter posten tilbake på trinnet den sto på.',
      },
      {
        tittel: 'Mer om posten',
        tekst:
          '«Mer om posten» nederst i panelet har det som hører til planleggingen: postbeskrivelsen med symbolene, «Flytt ring», hvem som har ansvar, og utstyret posten trenger. På en bred skjerm står den åpen. En ring du har flyttet eller en beskrivelse du har rettet, settes tilbake slik løypefila har den med «Tilbakestill».',
      },
      {
        tittel: 'Oppgaver og roller',
        tekst:
          'I «Postoversikt» kan du gi mange poster samme status, eller fordele dem til folk i klubben. Hver får se sine egne oppgaver først.',
        mål: MÅL.områdeliste,
      },
      {
        tittel: 'Kommentarer i kartet',
        tekst:
          'Med kommentarknappen i kartet setter du en lapp der du trykker: «Stien er gjengrodd», «Bytt til post 54». Pila ved siden av tegner en pil med kommentar, og linjalen måler avstand. Slå på «Gjelder kartet» ved navnet under teksten, så følger lappen med til karttegneren. Svaret skrives i feltet nederst, med pila for å sende og kamera og mikrofon ved siden av; «Svar og løs» sender svaret og løser kommentaren. Endre, flytt og slett ligger bak «⋯» øverst, og postnummeret øverst åpner posten.',
        mål: '[aria-label="Sett en kommentar"]',
      },
      {
        tittel: 'Loggspor',
        tekst:
          '«Loggspor» viser hvor de i klubben har gått i dag, fra telefonen eller klokka i utsettingen og kontrollen. Det er nyttig når noen skal finne en post en annen har satt ut. Spor fra klokkeløp og GPX- eller FIT-filer fra løperne vises ikke over postene eller i Kart: de står i Spor.',
      },
      {
        tittel: 'Spille av spor fra løpet',
        tekst:
          'I Spor laster du opp GPX- eller FIT-filer fra løperne under «Spor fra løpet» i «Velg / last opp». De lagres på serveren med alle punktene, så hele klubben ser dem, og ryddes etter et halvt år. Slå på sporene du vil se, og trykk «Spill av». Linja nederst i kartet har spill og pause (mellomrom), tidslinja (← og → hopper ti sekunder), farten (knappen med «10×» gir en glider, eller − og + på tastaturet) og starten: «Egen», «Felles», som lar alle starte samtidig, eller «Live». Høyreklikk i kartet (eller hold fingeren stille, eller Alt og et trykk) gir «Fellesstart herfra», fra et punkt du velger selv. Et trykk på en løper i lista lar kartet følge hen, og blyanten bak gir hen nytt navn (klokka heter ofte bare «Løper»). Kartet kan dreies med knappene øverst til venstre. «Visning» har «Spor bak» og «Farge etter fart». Ved hvert spor sjekker lista-tegnet det mot postene, pila ned gir fila som den ble lastet opp (til Livelox), og søppelbøtta sletter det. Fra Spor («Velg / last opp») viser dialogen bare sporene fra løpet.',
      },
      {
        tittel: 'Sammenligne et strekk',
        tekst:
          'Sporene fra et klokkeløp vet når løperen var ved hver post. Velg «Strekk for strekk» i linja nederst: da vises ett strekk om gangen, kartet dreies så strekket peker opp, og hele strekket står tegnet for alle løperne, grønt for den raskeste og mot rødt for den tregeste. «Spill av» lar alle starte samtidig ved posten, med de samme fargene og hele strekket bak løperen. Tabellen viser hvem som var raskest, hvor langt hver løp, omveien i forhold til rett linje og tempoet. Pilene øverst i kartet (eller ← og →) blar mellom strekkene, og «Hele løpet» går tilbake. Et spor lastet opp i «Loggspor» har ingen tider ved postene, så appen stempler det selv mot løypa i løypefila det passer best i, og tidene merkes «regnet». Klokkas stemplinger flyttes dit sporet var nærmest posten, så strekktidene her kan avvike litt fra resultatlista. «Farge» over tabellen velger «Tid» (standard), «Vegvalg» eller «Løper». Vegvalg viser hvem som tok samme vei: løperne grupperes etter veien, får samme farge og bokstav (A har den raskeste), og over tabellen står beste tid og snittet for hvert vegvalg.',
      },
    ],
  },
  {
    id: 'eksport',
    tittel: 'Filer ut av appen',
    område: 'eksport',
    ingress: 'Til tidtakingen, til Eventor, til klokka og til arkivet.',
    steg: [
      {
        tittel: 'Last ned filer',
        tekst:
          'Postene som GPX (til GPS og kartprogrammer), IOF XML (til tidtakingen og Eventor), CSV og postoversikt som PDF. Her ligger også råfilene arrangementet bygger på: løypefila (.ppen eller .ocd) og kartfila (.ocd/.omap). Løypefila peker på kartet under navnet det lastes ned med, så Purple Pen og OCAD finner det i samme mappe.',
        mål: MÅL.områdeliste,
      },
      {
        tittel: 'Kartet som bilde',
        tekst:
          'Hele kartet uten løyper kan lastes ned som et georeferert bilde, til andre kartprogrammer.',
      },
      {
        tittel: 'Garmin-klokke',
        tekst:
          'Klokkeappen heter O-løyper (O-Loyper på klokker som ikke er satt til norsk). Kobler du klokka til arrangementet, viser den vei til postene og kan krysse dem av. Den kan også få o-kartet på kartskjermene sine. Arrangementet må være delt og kartet kalibrert først. Ber klokka om serveradressen, står den under koden i «Garmin-klokke», og skrives under «Serveradresse» i innstillingene til O-løyper i Connect IQ-appen på telefonen. Eldre klokker med lite minne (fēnix 5 og 6 uten Pro, Forerunner 55, 245, 645 og 935, Instinct E og 3 Solar, Venu Sq og vívoactive 3) har ikke plass til hele appen. De har to mindre apper, som ikke ligger i Connect IQ-butikken og legges over på klokka med kabel: «O-løyper arrangør» til postene og «O-løyper løper» til klokkeløp. Klokker som kan dreie kartet (fēnix 7 og nyere, epix og Forerunner 165, 255, 265, 955, 965, 970) får hele o-kartet rundt postene som kartskjerm: telefonen tegner det i små fliser, og klokka henter dem der du er, med kursen opp, så lenge den har kontakt med telefonen. I et klokkeløp er det det samme kartet, med løypa tegnet inn, under «Kart» i løpemenyen.',
      },
    ],
  },
]

/** Veiledningene som hører til et område, i rekkefølge. */
export function veiledningerFor(område: Hjelpeområde): Veiledning[] {
  return VEILEDNINGER.filter((v) => v.område === område)
}

/** Har veiledningen noe å peke på, slik at den kan vises som omvisning? */
export function kanVises(v: Veiledning): boolean {
  return v.steg.some((s) => s.mål)
}

/**
 * Hjelpen for skjermbildet brukeren står i: det «?»-knappen i toppbaren viser
 * først. Hver rad er noe man kan gjøre her — hva først, så hvor man trykker —
 * og `veiledninger` peker på de lengre veiledningene for området.
 *
 * Hvert skjermbilde med en «?»-knapp skal ha en oppføring her. Kommer det en
 * ny funksjon i et område, skal den inn i lista til området (og i
 * veiledningen, om den trenger mer enn én setning).
 */
export interface Skjermhjelp {
  /** Navnet på skjermbildet, slik det står i appen. */
  navn: string
  /** Én eller to setninger om hva skjermbildet er til. */
  ingress: string
  /** Det man kan gjøre her. */
  kan: { hva: string; hvordan: string; /** Som `Hjelpesteg.arrangør`. */ arrangør?: true }[]
  /** Id-ene til veiledningene som går videre, i rekkefølge. */
  veiledninger: string[]
}

export type Skjerm = Exclude<Hjelpeområde, 'arrangement'>

/** Det som gjelder tjenesten: uten det som er merket `arrangør`, når koblingen til arrangørsystemet er av. */
export function forTjenesten<T extends { arrangør?: true }>(liste: T[], arrangørsystem: boolean): T[] {
  return arrangørsystem ? liste : liste.filter((d) => !d.arrangør)
}

/** Veiledningen med stegene som gjelder tjenesten, se `forTjenesten`. */
export function veiledningFor(v: Veiledning, arrangørsystem: boolean): Veiledning {
  return arrangørsystem ? v : { ...v, steg: forTjenesten(v.steg, false) }
}

export const SKJERMHJELP: Record<Skjerm, Skjermhjelp> = {
  avspilling: {
    navn: 'Avspilling av spor',
    ingress:
      'Sporene fra løpet spilles av over kartet, med løypa. Du ser hvor alle var underveis, og kan sammenligne strekk for strekk.',
    kan: [
      {
        hva: 'Spille av og stoppe',
        hvordan:
          'Trykk på den runde spill-knappen nederst, eller mellomrom. Dra i tidslinja for å hoppe; ← og → hopper ti sekunder (med Shift et minutt). Knappen med farten («10×») åpner en glider med merkede hakk fra 1× til 50×; − og + på tastaturet gjør det samme. Tastene står også under valgene. Bak «Visning» velger «Spor bak» hvor mye av sporet som står igjen bak løperen (ett minutt til å begynne med).',
      },
      {
        hva: 'Se avspillingen slik publikum ser den',
        hvordan:
          '«Som publikum» øverst i Spor viser avspillingen slik den som ikke er logget inn, ser den fra «Se sporene» på resultatsida: bare sporene i klokkeløpet (det siste, har arrangementet flere), klassevelgeren øverst, felles start og ingen navnebytte. «Resultater» viser resultatsida slik publikum ser den, inne i appen, og «Kart og spor» eller et strekk der går tilbake til avspillingen. Publikum ser den bare når løpet er offentlig og tidspunktet i «Kartet og sporene kan ses fra» er passert. «Tilbake til Spor» eller krysset gir deg sporene og valgene du hadde.',
      },
      {
        hva: 'Gå til appen',
        hvordan:
          'Krysset øverst til høyre lukker avspillingen og åpner arrangementene dine i appen. Løpet lagres ikke på enheten: avspillingen henter det fra serveren hver gang. «Se sporene» åpner alltid denne visningen, også når du har løpet i appen selv; ditt eget løp åpner du fra arrangementene, i Spor.',
      },
      {
        hva: 'La alle starte samtidig',
        hvordan:
          '«Felles» i linja nederst lar alle løpe fra sin egen start på samme tid, så du ser hvem som tar inn på hvem. Fra «Se sporene» står den på; trykk på «Egen» for å se løperne slik de faktisk startet, med klokkeslett. «Live» ved siden av følger løpet i sanntid.',
      },
      {
        hva: 'Fellesstart fra et punkt i kartet',
        hvordan:
          'Høyreklikk i kartet, eller hold fingeren stille på telefon, og velg «Fellesstart herfra». Alt og et trykk gjør det samme med én gang. Alle som var innom punktet, starter derfra samtidig. Da står det «Punkt» i linja nederst; trykk på det for å ta punktet bort.',
      },
      {
        hva: 'Se strekk for strekk',
        hvordan:
          'Velg «Strekk for strekk» i linja nederst. Kartet viser ett strekk om gangen, dreid så strekket peker opp (et veldig langt strekk legges på skrå). Først står hele strekket tegnet for alle løperne, farget etter tiden; «Spill av» lar alle starte fra posten samtidig, med de samme fargene. Farten settes ned så strekket tar minst et halvt minutt, og farten fra før kommer tilbake med «Hele løpet». Pilene øverst i kartet, eller ← og → på tastaturet, blar til forrige og neste strekk, og tallene under går rett til et strekk. Tabellen viser tid, lengde, omvei og tempo for hver løper. «Hele løpet» går tilbake.',
      },
      {
        hva: 'Se vegvalgene på strekket',
        hvordan:
          'Strekket farges etter tiden: grønt for den raskeste, og mot rødt for den tregeste. «Farge» over strekktabellen bytter: «Vegvalg» gir løperne som tok omtrent samme vei, samme farge og bokstav (A har den raskeste), med beste tid og snittet for hvert vegvalg, og «Løper» gir hver løper sin egen farge.',
      },
      {
        hva: 'Følge eller skjule en løper',
        hvordan:
          'Trykk på løperen i lista, eller på navnelappen i kartet. Kartet panorerer da ikke etter løperen: det står stille, zoomet så hele strekket løperen tar fatt på, synes (og de neste, når de står i samme område), og glir videre til de neste strekkene når løperen er gjennom dem. Zoomer du selv, holder kartet den zoomen videre. Mens sporene spilles av, ligger postringene og numrene i kartet under sporene, og når kartet dreies, står numrene der de står i løypa, med tallene rett vei. Med «Kursen opp» dreies kartet så strekkene som kommer, går oppover: appen ser over hele løpet og holder samme retning over flere strekk, og dreier mykt bare der løypa svinger mye. Trykk på «Kursen opp» for å låse nord opp. Et trykk til på løperen, eller å dra kartet, slipper hen. Øyet foran navnet skjuler løperen i kartet for deg, og et trykk til tar hen fram. Står løperne samlet, legges navnelappene under hverandre.',
      },
      {
        hva: 'Gi en løper nytt navn',
        hvordan:
          'Blyanten bak løperen i lista gir et felt med navnet: skriv det nye og trykk Enter eller «Lagre». Navnet gjelder for hele klubben, også i resultatlista til klokkeløpet, og står fast selv om klokka sender mer etterpå. Blyanten står for den som kan føre i arrangementet, og bare ved spor som ligger på serveren.',
      },
      {
        hva: 'Skjule eller slette et spor for alle',
        hvordan:
          'Blyanten bak løperen i lista har også «Skjul for alle» og «Slett sporet …». Et spor som er skjult for alle, står på serveren som før, men spilles ikke av for noen — heller ikke for publikum fra resultatsida. Det står nederst i lista under «Skjult for alle», der «Vis for alle» tar det fram igjen. «Slett» fjerner sporet for godt (du blir spurt først); resultatet i klokkeløpet står. Øyet foran navnet skjuler bare løperen i kartet ditt, så lenge du ser på. Blyanten står for den som kan føre i arrangementet, og bare ved spor som ligger på serveren.',
      },
      {
        hva: 'Flytte og dreie kartet',
        hvordan:
          'Dra for å flytte og bruk hjulet eller to fingre for å zoome. Kartet dreies med to fingre, med høyre museknapp (eller Ctrl og dra), eller med pilene øverst til venstre. Kompasset over dem setter nord opp igjen.',
      },
      {
        hva: 'Velge klasse',
        hvordan:
          'Har løpet flere klasser, velger du klassen du vil følge i nedtrekket øverst. Klassene er de som står på løypene i løypefila, og løperne valgte sin på klokka eller da sporet ble lastet opp. Kartet viser løypa, og bare løperne i klassen spilles av. Er du logget inn og har løpt selv, åpner den i klassen din. «Alle klasser» viser alle samtidig.',
      },
      {
        hva: 'Sammenligne klasser som løp det samme',
        hvordan:
          '«Vis» ved siden av klassen slår sammen: «Samme løype» tar med de andre klassene i løypa og klassene som løp nøyaktig de samme postene, «Felles poster» også klassene som har noen strekk felles, og «Alle spor» viser alle. Med et strekk valgt kommer alle som løp det strekket, i tabellen, også fra de andre klassene; tallet bak strekket i velgeren sier hvor mange.',
      },
      {
        hva: 'Gi kartet mer plass',
        hvordan:
          'Løperne og strekktidene står i en spalte til høyre på bred skjerm, og under linja på telefon. Et trykk på overskriften i ruta («8 løpere», eller «Strekktider») legger den sammen, og pila ytterst i linja nederst skjuler valgene. Spill, tidslinja og tiden står alltid. Et trykk til tar dem fram.',
      },
      {
        hva: 'Gå til resultatene',
        hvordan:
          '«Resultater» øverst åpner resultatlista og strekktidene for løpet. Derfra kommer du tilbake med «Kart og spor», eller rett til et strekk ved å trykke på det øverst i tabellen.',
      },
      {
        hva: 'Kjenne igjen løperne i kartet',
        hvordan:
          'Lappen ved hver løper har de to første bokstavene i fornavnet og i etternavnet («OlNo» for Ola Nordmann), i løperens farge, så lappene ikke dekker kartet. Lista over løperne har den samme lappen foran hele navnet. Har to samme lapp, får de et tall bak.',
      },
      {
        hva: 'Hvor mye av sporet som vises, og farge etter fart',
        hvordan:
          '«Visning» (tegnet med glidere i linja nederst) har «Spor bak» («Alt» for hele sporet, eller en lengde du skriver i feltet: 45 er sekunder, 1:30 er minutter og sekunder; − og + gjør den ett sekund kortere eller lengre, ti sekunder med Shift, og holdt inne fortsetter de), som velger hvor lang hale hver løper har, og «Farge etter fart», som farger sporet fra rødt der løperen gikk tregt til grønt der det gikk fort. De små prikkene langs sporet står med 15 sekunders mellomrom: tett der det gikk sakte, glissent der det gikk fort.',
      },
    ],
    veiledninger: [],
  },
  start: {
    navn: 'Startsida',
    ingress:
      'Her velger du hva du vil bruke appen til — bare kartendringer, hjelp til postutsettingen eller hele arrangementet — åpner et løp du alt har, eller blir med på et som noen i klubben har delt.',
    kan: [
      {
        hva: 'Velge modulene løpet skal ha',
        hvordan:
          'Første gang (og bak «Nytt» når du har løp) står alle modulene valgt: «Kartendringer», «Postutsetting og løypekontroll», «Løypelegging» og «Spesialkart». Trykk på dem du ikke trenger, så tas de bort, og så «Fortsett». Bare modulene du velger, står framme i løpet: uten Løypelegging ingen Løyper-fane, uten Postutsetting ingen Poster, uten Kartendringer ingen kartredigerer, og uten Spesialkart ingen treningskart i Utskrift. Utskrift og Eksport er alltid med. Modulene endres under «Moduler» i menyen bak tittelen, og deles med klubben: den som blir med, får de samme.',
      },
      {
        hva: 'Starte et nytt løp',
        hvordan:
          'Trykk «Nytt», velg modulene og «Fortsett», velg bakgrunnskartet (OCAD, OpenOrienteering Mapper eller et bilde), gi løpet navn og dato, og trykk «Åpne arrangementet». Har du alt lagt løypene i Purple Pen eller OCAD, kan du ta med løypefila.',
      },
      {
        hva: 'Sette opp en trening eller et nærløp',
        hvordan:
          'Oppsettveiviseren spør i steget «Løpet» om normen skal følges. Svarer du «Trening eller nærløp», får postene bare trinnene «Satt ut» og «Hentet inn», streng modus slås av, og kartet kan skrives ut med klubbens utskriftsinnstillinger. Trinnene og streng modus endres senere i «Trinn og sjekklister» i Poster.',
      },
      {
        hva: 'Rette, georeferere eller sammenligne et kart uten å lage et løp',
        hvordan:
          'Trykk «Nytt», velg bare «Kartendringer» (første gang står valget rett på startsida) og «Fortsett med kartet», velg kartfila og gi kartet et navn — ingen dato. Det åpnes rett i Kart, med bare Kart, Utskrift og Eksport, og står under «Kart uten løp» på startsida. I Utskrift skriver du ut kartet uten løyper: arket står midt på kartet og kan flyttes, og rammer, tekst og logo legges på som vanlig. Vil du legge løyper på det senere, gir du det en dato under «Navn, eller gjør om til løp» i menyen bak tittelen.',
      },
      {
        hva: 'Bruke et kart fra kartarkivet',
        hvordan:
          'Kartarkivet er for dem en administrator har gitt tilgang til det (og for administratorene). Har du det, og det ligger kart i arkivet du kan se, står bolken «Kartarkivet» på startsida med de nyeste kartene, og knappen «Kartarkiv» øverst ved siden av «Nytt» og «Bli med». Trykk på et kart i bolken, så starter du et nytt løp med det: velg modulene, og kartet står valgt som bakgrunnskart i skjemaet. «Kartarkiv» øverst (eller «Alle … kart» i bolken) åpner hele arkivet. Det samme valget står bak «Nytt» som «Velg fra kartarkivet» under feltet for bakgrunnskartet. Øverst velger du «Tabell», med navn, karteier, år, ekvidistanse og fil for hvert kart, eller «Kart og tabell», der oversiktskartet med omrisset av kartene står ved siden av. Omrisset er oransje for skogkart, blått for sprintkart og lilla for andre kart, og «Norm» i tabellen sier hvilken kartnorm kartet følger. «Alle», «Skog», «Sprint» og «Annet» øverst i kartet viser bare de kartene. Trykk på et omriss, så merkes kartet i tabellen (ligger flere kart oppå hverandre, merkes det minste først, og et nytt trykk på samme sted merker kartet under); trykk på en rad, så merkes omrisset i kartet. «Søk» siler lista. Til vanlig står bare klubbens egne kart framme; kart som eies av en annen klubb og brukes etter bruksavtale, kommer fram når du trykker «Andre klubbers kart» øverst (knappen er fylt når de vises) (valget huskes på enheten, og gjelder også bolken på startsida). Trykk «Bruk …» (eller dobbeltklikk på raden): kartet hentes fra tjenesten og brukes som om du hadde valgt fila selv, og kartopplysningene følger med inn i løpet.',
      },
      {
        hva: 'Legge kart i kartarkivet (bare for en administrator)',
        hvordan:
          'Trykk «Kartarkiv» øverst på startsida eller «Legg til og endre …» i bolken «Kartarkivet» (også «Innlogging» nederst på sida, så «Kartarkivet …»). Kartarkivet fyller nesten hele skjermen: oversiktskartet til venstre, og lista over kartene til høyre (med «Søk» øverst). På telefon står de ikke ved siden av hverandre: «Liste» og «Kart» øverst bytter mellom dem, og et kart du trykker på i oversiktskartet, står med navnet under kartet — trykk der for opplysningene. Trykk «Legg til kart» øverst, eller slipp OCAD- eller OpenOrienteering Mapper-fila hvor som helst i kartarkivet. Ruta til høyre blir da skjemaet for det nye kartet, og til venstre står kartet selv tegnet, så du kan lese karteieren, årstallene og ekvidistansen av kolofonen: zoom med hjulet (eller to fingre) og dra. «Oversiktskart» over det viser omrisset i terrenget. Kartene brukes i mange løp, så skjemaet ber om alt på én gang. Øverst står hvor mye som er fylt inn, og hva som mangler. «Må med» (merket med *) er navn og filnavn i arkivet, kartnormen, karteieren, ekvidistansen og året kartet ble utgitt — kartet kan ikke legges inn uten dem. Normen leser appen av fila (av målestokken og symbolnumrene: 1:5 000 og større er sprint, 1:7 500–1:15 000 skog); stemmer den ikke, velger du en annen, og følger kartet ingen av dem, velger du «Annen norm, eller ingen» og skriver hvilken. «Bør med» er kartnavnet slik det står på kartet, når det sist ble revidert, og hvem som har laget det (én linje for konstruksjon, synfaring, rentegning og revisjon, med hvem og når). Under «Mer om kartet» står beskrivelsen og om kartet er godkjent av kretsen. Er kartet en del av et større kart i arkivet, velger du det under «Eierskap og merknader» → «Utsnitt av et større kart». Eies kartet av en annen klubb og brukes etter avtale, krysser du av «Eid av en annen klubb, brukes etter bruksavtale», og i merknadsfeltet rett under skriver du det andre bør vite: avtalen, kontaktperson, hva som er nytt. Et slikt kart står bare framme når «Andre klubbers kart» øverst er trykket inn. I oversiktskartet, i tabellen og på kortene på startsida står karteieren da under navnet. Trykk så «Legg i kartarkivet» nederst. Om hvem som har laget kartet skal trykkes på arket, velges i hvert løp, ikke i arkivet. Omrisset i oversiktskartet følger høydekurvene og resten av kartet rundt dem (også en by eller et jorde uten kurver i kanten), så rammer, tittel og tegnforklaring rundt kartet ikke kommer med; har kartet for få kurver til det, blir omrisset et rektangel rundt hele fila. Kartet må være georeferert: appen finner det i terrenget av georefereringen i fila, og sier fra om det ikke er georeferert eller havner urimelig stort — da retter du det i OCAD først. Et nytt kart er bare for administratorene; sett «Hvem ser kartet» til «Alle innloggede» når andre skal få bruke det. Under «Fargeoppsett til utskriften» krysser du av klubbens fargeoppsett som passer til kartet: de står først i «Kartets farger» i utskriften for løp laget av kartet.',
      },
      {
        hva: 'Endre et kart i kartarkivet (bare for en administrator)',
        hvordan:
          'Trykk på kartet i lista til høyre, eller på omrisset eller navnet i oversiktskartet. Ligger flere kart oppå hverandre, velger det første trykket det minste, og hvert nye trykk på samme sted velger kartet under. Ruta til høyre viser da alt om kartet, og «Alle kartene» øverst (eller Escape) går tilbake til lista. «Forhåndsvis kartet» ved siden av «Bruk kartet» (eller «Kartet …» over oversiktskartet) tegner selve kartfila til venstre, så du ser kartet og kan lese av kolofonen; «Vis oversiktskartet» går tilbake. Står «Mangler» ved et kart i lista, mangler noe av det som må med; skjemaet sier hva øverst. «Bruk kartet» øverst starter noe nytt med kartet: velg modulene, et løp eller bare kartendringer. «Hvem ser kartet» bytter mellom «Bare administratorer» og «Alle med tilgang til kartarkivet», og lagres med en gang. Resten står i ett skjema, som når kartet ble lagt inn: «Må med», «Bør med», «Mer om kartet» og «Eierskap og merknader». «Les normen fra fila» leser normen av målestokken og symbolnumrene i fila. Normen avgjør fargen i oversiktskartet: oransje for skog, blå for sprint, lilla for annet, og «Alle», «Skog», «Sprint» og «Annet» øverst i oversiktskartet viser bare de kartene. Når noe er endret, står «Lagre endringene» og «Angre» nederst; går du fra kartet uten å lagre, spør appen først. Merknadene om avtalen og vilkårene kan skrives inn lenge etter at kartet ble lagt inn. Under «Fila» slipper du en ny utgave av fila for å bytte den, og «Finn omrisset på nytt» regner omrisset etter høydekurvene for et kart som ble lagt inn før det. Et kart uten omriss kan ikke gis til andre: prøv «Finn omrisset», ellers rett georefereringen i OCAD og bytt fila. «Fjern fra arkivet» tar det ut, men løp som alt bruker det, beholder kartet.',
      },
      {
        hva: 'Skrive inn grunneierne på et kart (bare for en administrator)',
        hvordan:
          'Åpne kartet i kartarkivet og gå ned til «Grunneiere», under «Eierskap og merknader». Trykk «Hent eiendommene fra Kartverket»: eiendommene kartet dekker, hentes fra Matrikkelen med gårds- og bruksnummer, bruksnavn og areal, og teigene tegnes i oversiktskartet — gule når ingenting er fylt inn, grønne med eier, og i egen farge for kommunen, fylket, staten og annet. Samtidig hentes to åpne kartlag: de statlig sikra friluftslivsområdene (Miljødirektoratet) og Forsvarets skyte- og øvingsfelt (Forsvarsbygg). De står med stiplet kant i oversiktskartet, og eiendommene som ligger i dem, får et merke i lista. Merket er et hint, ikke hvem som eier: grunnen i et sikra område kan være privat, med en avtale om bruken. Hvem som eier dem, er ikke åpne data: «Se eiendom» ved hver eiendom åpner Kartverkets side der eierne står. Velg eiertypen (privat, kommunen, fylket, staten eller annet), og skriv inn eieren, telefon eller e-post og en merknad (svaret, hensyn, områder som er stengt). Kommunen kan ofte gi deg en liste over eiendommene den eier. Trykk på en teig i oversiktskartet for å finne eiendommen i lista; «Søk» og «Vis» siler den (uten eier, uten eiertype, i et offentlig område, eller én eiertype), og «Største først» setter de største eiendommene øverst. Seksjonene i et boligsameie står som én eiendom. Små private eiendommer (som boligtomtene i et boligfelt) står samlet nederst i lista og som én grå flate uten grenser i oversiktskartet; «Slå sammen små private» velger grensen (under 1, 2 eller 5 daa, eller Nei). En liten eiendom med noe skrevet inn, en annen eiertype enn privat eller i et offentlig område, står for seg. Trykk «Lagre endringene» nederst. «Hent eiendommene på nytt» tar med nye eiendommer og beholder det som er skrevet inn; en eiendom som ikke finnes lenger, står med streket nummer så lenge noe er skrevet inn om den. «Last ned som CSV» gir lista til et regneark eller en utsendelse. Alle som ser kartet, ser grunneierne under «Grunneiere» når kartet er merket i kartarkivet.',
      },
      {
        hva: 'Legge løyper på MapAnt, Kartverket, flyfoto eller OpenStreetMap',
        hvordan:
          'Har du ikke noe orienteringskart: trykk «Nytt», og under feltet for bakgrunnskartet «Bruk MapAnt, Kartverket, flyfoto eller OpenStreetMap». Velg kartet øverst, flytt og zoom til rammen dekker området, og trykk «Bruk dette utsnittet». MapAnt er orienteringskartet fra laserdata på mapant.no, og kan brukes til ikke-kommersiell orientering. Utsnittet hentes som et bilde som alt står på plass i terrenget, med krediteringen nede i hjørnet, og løypene legges og skrives ut som på et vanlig kart. Målestokken er 1:10 000 om du ikke skriver en annen. Jo mindre området er, desto skarpere blir utskriften.',
      },
      {
        hva: 'Bruke et georeferert kartbilde (med world-fil)',
        hvordan:
          'Velg eller slipp bildet (.png, .jpg) sammen med world-fila (.pgw, .jgw eller .wld) og .prj-fila i feltet for bakgrunnskartet. Filene må ha samme navn som bildet. Da plasseres kartet uten at du peker det ut i et flyfoto. Uten .prj velger du koordinatsystemet (EUREF89 UTM sone 32 eller 33) i lista som kommer fram, og sjekker at midten av kartet havner der det skal.',
      },
      {
        hva: 'Bli med på et løp noen har delt',
        hvordan:
          'Trykk «Bli med», lim inn nøkkelen eller lenka du har fått, og trykk «Bli med». Kartet og løypene hentes av seg selv.',
      },
      {
        hva: 'Åpne et løp du har',
        hvordan:
          'Arrangementene på denne enheten står øverst. Er du logget inn, står de du har tilgang til på serveren under «På serveren».',
      },
      {
        hva: 'Se hvor langt utsettingen er kommet, og om noe står igjen i skogen',
        hvordan:
          'Kortet til hvert løp har en statuslinje, også under «På serveren». Før løpet står det hvor mange poster som er satt ut («18 av 32 satt ut»), med en linje som fylles; den blir gul når løpet er i dag eller i morgen og ikke alt er satt ut. Når innhentingen har begynt, og etter løpsdagen, står det hvor mange poster som står ute, i rødt til alt er hentet inn («Alt hentet inn»). Poster med problem står i et rødt merke ved siden av. Uten trinnet «Hentet inn» kan appen ikke vite hva som er hentet, og da står det ingenting om tidligere løp. Er løpet delt, hentes det laget har sendt, fra serveren hver gang startsida vises, så tallene er ferske uten at du åpner løpet; det du ikke har fått sendt selv, blir stående. Uten dekning står tallene fra sist enheten hadde kontakt.',
      },
      {
        hva: 'Legge appen på telefonen',
        hvordan:
          'På en telefon eller et nettbrett står «Legg … på telefonen» øverst på startsida til appen er installert. Trykk «Installer» (Android), eller trykk på Del-knappen i Safari og velg «Legg til på Hjem-skjerm» (iPhone og iPad). Da åpnes appen fra hjemskjermen i fullskjerm og virker uten dekning, og nettleseren rydder ikke bort kartene og løpene den har lagret. «Ikke nå» skjuler forslaget i 30 dager. Uten forslaget: i Chrome på Android ligger «Installer app» eller «Legg til på startskjermen» i menyen bak de tre prikkene.',
      },
      {
        hva: 'Endre navnet ditt',
        hvordan:
          'Trykk på navnet ditt øverst på sida. Navnet står på det du krysser av og skriver. Er du logget inn, kommer navnet fra innloggingen (Eventor eller brukeren din), og trykket åpner «Innlogging».',
      },
      {
        hva: 'Gi noen tilgang til kartarkivet, eller gjøre noen til administrator (bare for en administrator)',
        hvordan:
          '«Innlogging» nederst på sida, så «Brukere og tilganger …» (med egne brukere på serveren: «Brukere og invitasjoner …»). Alle som har logget inn, står i lista. Velg i lista ved navnet hva hen skal kunne med kartarkivet: «Kartarkiv: bruke» gir kartene til å legge løyper på og skrive ut PDF-er, men ikke OCAD-fila — appen tilbyr den ikke, og lagrer den ikke på enheten, så kartet hentes fra tjenesten hver gang appen åpnes (og trenger nett da). «Kartarkiv: laste ned» gir også kartfila. «Uten kartarkiv» tar tilgangen bort. Velg «Administrator» i lista ved navnet for den som skal styre brukerne, kartarkivet og klubbens logoer og fargeoppsett. Med Eventor kan du søke opp et medlem som ikke har logget inn ennå, under «Legg til noen som ikke har logget inn ennå», og gi tilgangen på forhånd. En superadministrator og den som er administrator gjennom rollen i klubben i Eventor, kan ikke endres her.',
      },
      {
        hva: 'Se hvilke arrangementer som ligger på serveren, be om tilgang eller slette (bare for en administrator)',
        hvordan:
          '«Innlogging» nederst på sida, så «Arrangementer på serveren …». Du ser navnet, datoen og hvem som har tilgang til hvert arrangement, men ikke løypene og postene. «Be om tilgang» sender en forespørsel til eierne, med en melding om du vil; de får spørsmålet neste gang de åpner appen, og arrangementet står under «På serveren» på startsida når de har sagt ja. «Slett» tar arrangementet bort for alle og legger det i papirkurven nederst i samme dialog. Derfra kan du eller en annen administrator trykke «Gjenopprett» i 30 dager, og løpet kommer tilbake slik det var; etterpå slettes det for godt. Er tjenesten koblet til arrangørsystemet, får det beskjed når løpet slettes, og koblingen der fjernes — etter en gjenoppretting kobles løpet på nytt der.',
      },
      {
        hva: 'Svare en administrator som ber om tilgang til løpet ditt',
        hvordan:
          'Er du eier av et arrangement og en administrator har bedt om tilgang, kommer «Forespørsel om tilgang» opp når du åpner appen. Velg nivået og trykk «Gi tilgang», eller «Avslå» — for eksempel når hen skal løpe løpet og ikke skal se løypene. «Senere» lar spørsmålet ligge til neste gang.',
      },
      {
        hva: 'Åpne alle arrangementene på serveren (bare for en superadministrator)',
        hvordan:
          '«Innlogging» nederst på sida, så «Slå på superadmin-modus». Da er du eier i alle arrangementene, også dem du ikke er med i, og de står under «På serveren». En rød ramme rundt skjermen viser at modusen er på; «Avslutt» øverst i ramma slår den av, og den slår seg av selv etter åtte timer.',
      },
      {
        hva: 'Vise eller slette det som er lagret om en løper (bare for en administrator)',
        hvordan:
          '«Innlogging» nederst på sida, så «Innsyn og sletting for en løper …». Søk på navnet eller Eventor-ID-en: du får resultatene i klokkeløpene og GPS-sporene i alle arrangementene. Kryss av det som gjelder løperen, og trykk «Last ned utdrag» for en fil du kan gi hen, eller «Slett valgte …» og så «Ja, slett» — et resultat tar sporet sitt med seg. «Personvern» nederst på startsida viser hva tjenesten lagrer og hvor lenge.',
      },
      {
        hva: 'Se lisensen og hente kildekoden',
        hvordan:
          '«Kildekode og lisens» nederst på startsida (og på innloggingssida). Appen er fri programvare under AGPL-3.0: der kan du laste ned kildekoden tjenesten kjører, og lese et kort sammendrag av lisensen. OCAD er et varemerke for OCAD AG, og appen er ikke tilknyttet OCAD AG.',
      },
    ],
    veiledninger: ['hva-er-appen', 'nytt-arrangement', 'bli-med'],
  },
  kart: {
    navn: 'Kart',
    ingress:
      'Bakgrunnskartet: gjør det klart for løypene, og rett småfeil i OCAD-kartet som du kan sende til karttegneren.',
    kan: [
      {
        hva: 'Se om andre endrer det samme',
        hvordan:
          'Tegnet med tallet ved navnet på løpet viser hvem andre som er inne, og om noen har ulagrede endringer i kartet. Holder noen på med det samme som deg, står en beskjed over kartet — snakk sammen før dere lager hver deres versjon, for den enes endringer kommer ikke med i den andres.',
      },
      {
        hva: 'Gjøre et kart uten løp om til et løp',
        hvordan:
          'Trykk på tittelen øverst → «Navn, eller gjør om til løp», og fyll inn datoen. Da kommer Løyper og Poster fram, og kartet kan deles med klubben.',
      },
      {
        hva: 'Kalibrere, fylle inn kartopplysninger og avgrense arbeidsområdet',
        hvordan:
          'Trykk en gang til på Kart-fanen (på telefon: menytegnet først i verktøyraden) for kartmenyen.',
      },
      {
        hva: 'Skrive inn hvem som har konstruert, synfart, rentegnet og revidert kartet',
        hvordan:
          'Kartmenyen → «Kartopplysninger» → «Hvem har laget kartet»: «+ Legg til linje» for hver omgang, med slag, person og år. «Trykk på arket» setter dem under kartopplysningene i arkmalene.',
      },
      {
        hva: 'Merke kartet som godkjent av kretsen',
        hvordan:
          'Kartmenyen → «Kartopplysninger» → «Godkjenning»: kryss av, og skriv inn hvem som godkjente og året. Merket legges ut i Utskrift.',
      },
      {
        hva: 'Rette i kartet',
        hvordan:
          'Velg et verktøy langs kanten, eller et symbol i sidepanelet, og tegn i kartet. Hold pekeren over et verktøy for hva det gjør, og trykk «?» på tastaturet for alle hurtigtastene.',
      },
      {
        hva: 'Se kommentarene som gjelder kartet',
        hvordan:
          'Snakkebobla i verktøyraden viser lappene merket «Gjelder kartet» over tegningen, med en liste i sidepanelet; tallet er de som ikke er løst. De er av til du slår dem på. De løste står bak «Vis løste» nederst i lista.',
      },
      {
        hva: 'Tegne helt rette linjer',
        hvordan:
          'Hold Shift mens du tegner, drar i et punkt eller flytter et objekt: stykket blir vannrett, loddrett eller 45°. Et punkt legges rett ut fra nabopunktet, eller i hjørnet når begge stykkene kan bli rette.',
      },
      {
        hva: 'Panorere og zoome',
        hvordan: 'Dra med mellomrom holdt inne (eller midtknappen), og zoom med hjulet eller to fingre.',
      },
      {
        hva: 'Lagre endringene',
        hvordan:
          'Endringene er et utkast som lagres for hvert grep. «Lag kartversjon» skriver dem inn i en kopi av kartfila; originalen røres ikke. Bruk ikke kopien som ny originalfil: send endringene til karttegneren med «Endringer til karttegneren», så legger hen dem inn i OCAD eller OpenOrienteering Mapper.',
      },
      {
        hva: 'Samle flere endringer under én kommentar til karttegneren',
        hvordan:
          'Slå på «Kartretting» i verktøyraden (C), gjør endringene som hører sammen, skriv kommentaren i sidepanelet og trykk «Lagre kartretting». I PDF-en blir det én endring med kartet før og etter rundt alle objektene.',
      },
      {
        hva: 'Sende endringer til karttegneren',
        hvordan: '«Endringer til karttegneren» i kartmenyen lager PDF og GPX med det som er endret.',
      },
      {
        hva: 'Se to kartversjoner, eller en ny kartfil, ved siden av hverandre',
        hvordan:
          '«Sammenlign kart» i kartmenyen, «Sammenlign» på en versjon i «Kartfil og kartversjoner», eller «Sammenlign med kartet i bruk» når du har valgt en ny kartfil. Zoom og panorer i det ene kartet, så følger det andre; «Glidebryter» legger dem oppå hverandre med en strek du drar. Mappeknappen åpner en kartfil uten å laste den opp, og du kan også dra en OCAD-fil rett inn i ruta du vil ha den i (to filer fyller begge rutene). Står de ikke likt, løsner du dem med lenka, drar det ene på plass og låser igjen.',
      },
      {
        hva: 'Se hva som er nytt, borte eller endret mellom to kartversjoner',
        hvordan:
          '«Forskjeller» i «Sammenlign kart» markerer objektene: grønt er nytt, rødt er borte og oransje er endret (flyttet, ny form eller nytt symbol), fra venstre til høyre. Det som står i det andre kartet, vises stiplet. Bla med pilene nederst eller ← og →, så zoomer begge kartene inn på forskjellen; den du står på, er tykk, og de andre tones ned. «Slik blir den i PDF-en» øverst til høyre viser utsnittet før og etter med det som merkes i rosa i rapporten til karttegneren. Trykk på en markering for å se hva den er, og på brikkene for å skjule et slag.',
      },
      {
        hva: 'Lage en rapport til karttegneren av forskjellene mellom to kart',
        hvordan:
          'Slå på «Forskjeller» i «Sammenlign kart» og bla til en forskjell. Kryss av «Med i rapporten» nederst (M), eller skriv en kommentar til karttegneren i feltet ved siden av (K, og Enter går til neste). «?» viser alle hurtigtastene. «Rapport» øverst viser de valgte med kommentarene, og lager PDF med kartet før og etter for hver, og GPX og GeoJSON med de samme numrene. Utvalget huskes til neste gang du sammenligner de samme kartene.',
      },
      {
        hva: 'Sammenligne med originalkartet fra OCAD',
        hvordan:
          'Åpne originalen med mappeknappen i «Sammenlign kart» (eller dra fila inn), eller velg den fra kartarkivet i lista over kart. Fila fra disken lastes ikke opp. Appen husker den til du laster sida på nytt.',
      },
      {
        hva: 'Lagre rapporten på serveren, og rette og fylle på den senere',
        hvordan:
          'I «Rapport» i «Sammenlign kart»: velg en rapport (eller «Ny rapport») under «Lagre i rapporten» og trykk «Lagre». «Rapporter til karttegneren» i kartmenyen åpner rapportene laget har lagret. Der retter du kommentarene, flytter eller tar ut endringer, legger til endringene fra kartredigereren, og lager PDF, GPX og GeoJSON på nytt. «Sammenlign kart» i rapporten åpner kartet i bruk mot originalen, så nye forskjeller kan legges i den samme rapporten. Er originalen en fil fra disken, ber rapporten om fila igjen når PDF-en lages. Arrangementet må være delt med klubben.',
      },
    ],
    veiledninger: ['kart-kom-i-gang', 'kartredigerer'],
  },
  løyper: {
    navn: 'Løyper',
    ingress: 'Løypeleggingen: poster, rekkefølge, strekk, terrengpåtrykk, klasser og kvalitetskontroll.',
    kan: [
      {
        hva: 'Se om andre endrer det samme',
        hvordan:
          'Tegnet med tallet ved navnet på løpet viser hvem andre som er inne, og om noen har ulagrede endringer i løypene. Holder noen på med det samme som deg, står en beskjed over kartet — snakk sammen før dere lager hver deres versjon, for den enes endringer kommer ikke med i den andres.',
      },
      {
        hva: 'Velge eller lage en løype',
        hvordan: 'I løypevelgeren. «Alle poster» viser hele postsettet.',
      },
      {
        hva: 'Legge en løype for klubbens kartarkiv',
        hvordan:
          'Det starter i kartarkivet til klubben, utenfor appen: der velger du et kart og ber om å legge en løype på det. Du kommer hit (logg inn med Eventor om appen ber om det), og kartet står klart i Løyper, uten at du trenger tilgang til kartarkivet her. Legg én eller flere løyper, og trykk «Send til kartarkivet» i linja øverst: appen tegner hver løype på kartet slik den står på en utskrift (bare kartet, uten ramme, tittel og postbeskrivelse), og sender bildene og løypene dit. Linja viser hvor langt den er kommet; et stort kart kan ta litt tid på en telefon. Vil du ikke ha med hele kartet, trykker du «Beskjær kartet» i linja og drar i hjørnene og kantene til arbeidsområdet: da får kartarkivet akkurat det, både med løypene og uten. Så slettes arrangementet fra enheten, og du er tilbake i kartarkivet. Går noe galt, står løypene igjen, og du kan trykke «Send til kartarkivet» på nytt. Sender du uten å ha lagt noen løype, får kartarkivet et bilde av hele kartet, eller av det beskårne. «Avbryt» forkaster løypene. Arrangementet deles ikke med noen, og kartfila kan ikke lastes ned. Løypa må sendes innen et døgn.',
      },
      {
        hva: 'Sette ut poster, start og mål',
        hvordan:
          'Velg verktøyet langs kanten (eller høyreklikk i kartet) og trykk der posten skal stå. Statuslinja viser strekklengde og retning mens du peker eller drar.',
      },
      {
        hva: 'Lage en poengløype (poengorientering)',
        hvordan:
          'Velg «Poengløype (Score-O)» under «Løypeart» i løypeskjemaet, og legg postene i løypa. Hver post får poengene sine under «Poeng i …» når den er valgt, eller alle på én gang med «Poeng etter koden»: «31 → 3 p» gir tierssifferet (31–39 gir 3 poeng), «31 → 30 p» det samme i tiere. Makstid og trekk for å komme for sent settes når løpet lages i «Løp med klokka».',
      },
      {
        hva: 'Bruke kodene til enhetene klubben har',
        arrangør: true,
        hvordan:
          'Kommer løpet fra arrangørsystemet, får nye poster koden til en ledig enhet i utstyrsregisteret. Er enheter satt av til løpet der, hentes kodene fra dem («Kun satt av til løpet» over postlista); kryss det bort for å bruke hele registeret.',
      },
      {
        hva: 'Flytte en post eller et postnummer',
        hvordan: 'Trykk på ringen for å velge posten, og dra så i ringen eller i tallet. Shift gir finjustering, Esc avbryter. Høyreklikk på en post for hurtigmeny.'
      },
      {
        hva: 'Sette postbeskrivelsen',
        hvordan:
          'Velg posten og trykk på en rute i postbeskrivelsen i panelet, eller hold Shift og trykk C, D, E, F, G eller H for å åpne den kolonnen (bokstavene alene er verktøyene her). 1, 2 og 3 tar et av forslagene fra kartet.',
      },
      {
        hva: 'Ta en post ut av løypa, eller slette den',
        hvordan:
          'Velg posten og trykk Delete (eller ⌫). Med en løype valgt tas posten bare ut av den løypa, og står igjen i kartet og i de andre løypene. Knekk og klipp på strekkene inn til og ut fra posten i løypa tas bort, og det samme gjør klipp i ringen og flyttet nummer som bare gjaldt løypa (klipp som gjelder alle løyper, blir stående). Angre tar alt tilbake. I «Alle poster», eller når posten ikke er med i løypa, slettes den helt, etter et spørsmål når den står i løyper.',
      },
      {
        hva: 'Legge inn forbudt område, drikkepost og annet påtrykk',
        hvordan:
          'Med påtrykkverktøyene langs kanten. Hold Shift for 45°/90°-lås, høyreklikk eller trykk Enter for å fullføre, og Ctrl/Cmd+D eller Ctrl/Cmd+C/V for å duplisere og kopiere.',
      },
      {
        hva: 'Vise et sperret vegvalg',
        hvordan:
          '«Sperring» (G) under «Forbudt og grenser»: trykk punktene langs sperringa, og avslutt med Enter. Du får grensa og et skravert belte på høyre side i retningen du tegnet. «Bytt side» på den valgte sperringa snur beltet.',
      },
      {
        hva: 'Klippe ringer og strekk der de dekker noe i kartet',
        hvordan:
          'Velg saksa under «Strekk og klipp» og dra langs ringen eller strekket over det som skal fram. «Foreslå klipp» i linja over kartet ser selv etter steiner, koller, stup, små bygninger og andre detaljer under ringene i løypa, og merker forslagene med stiplede røde klammer utenfor ringen. Inne i en løype ser den også på strekkene: punktdetaljene under streken, og stier, bekker, gjerder og stup som går langs den (en linje som bare krysser, leses greit), merket med en stiplet ramme rundt biten. Ingen er valgt: trykk på dem du vil ha med (ramma blir hel), og «Klipp» for å klippe der. «Velg alle» tar med alle, og et nytt trykk tar et forslag ut igjen. Kryss av for «Også stier og bekker» for å få forslag også der linjer krysser en ring. Det virker for OCAD- og Mapper-kart, ikke bildekart.',
      },
      {
        hva: 'Gafle en løype, eller lage en sommerfugl eller diamant',
        hvordan:
          'Gaflingstegnet på raden i postlista gafler fra posten (eller starten) til neste post. Lista blir et tre: greinene står innrykket under posten, og merket «Neste post kommer her» viser hvor neste post havner. Trykk på en plass i treet for å flytte merket, og sett ut postene i kartet. «+ Grein» og «Fjern» står i hodet på gaflingen. Sommerfugl og diamant: trykk på posten gaflingen går fra, og velg «+ Sommerfugl (2 sløyfer)» eller «+ Diamant» i panelet. Står posten flere ganger på rad med sløyfer imellom, foreslår panelet «Lag sommerfugl av sløyfene». I «Alle poster» står ikke valget.',
      },
      {
        hva: 'Holde antall varianter nede i en løype med mange gaflinger',
        hvordan:
          '«Høyst antall varianter» under «Varianter» i løypeskjemaet. Appen velger ut så mange, slik at greinene kommer med like ofte, og utskriften, stafettfordelingen og eksporten bruker bare dem. Tomt felt gir alle.',
      },
      {
        hva: 'Legge en kortere løype på samme kart (kutting)',
        hvordan:
          '«Kutting» (J) under «Strekk og klipp»: trykk i posten kuttingen går fra, eventuelle knekk, og posten den går til, og Enter. Linja blir blå og stopper ved ringene. Panelet viser postene kuttingen hopper over, og der kan fargen byttes. Kuttingene i samme farge er én kortere løype: tabellen viser lengden med hver farge og med kombinasjonene, og plassholderen bak raden ($(CutLength), $(CutLength:Grønn), $(CutLength:Blå+Rød)) skriver lengden på arket.',
      },
      {
        hva: 'Få helt rette linjer og strekk',
        hvordan:
          'Hold Shift mens du tegner, eller drar i et punkt i påtrykket eller en knekk i et strekk: stykket blir vannrett, loddrett eller 45°. Det som flyttes med «flytt», går da bare i 45°-steg.',
      },
      {
        hva: 'Legge løypa på riktig nivå (N1, N2, C, B, A)',
        hvordan:
          '«Løypenivåer» i verktøyraden (på smalere skjerm bak «⋯») viser hva som kjennetegner en god løype på hvert nivå, hva løperne skal kunne, og tips til løypeleggeren, med lenke til Norges Orienteringsforbund. Den åpner på nivået løypa du står i, er lagt for, når det kan leses av klasseplanen, navnet eller klassene (D/H 11-12 er C). Lenken står også i «Klasser».',
      },
      {
        hva: 'Se hva som er endret mellom to løypeversjoner',
        hvordan:
          '«Versjoner» i verktøyraden → «Sammenlign løypeversjoner». Velg «Fra» og «Til» (også utkastet som ikke er lagret) og eventuelt én løype. Kartet viser den gamle versjonen grå og stiplet og den nye lilla, med piler for flyttede poster, grønt for nytt og rødt for det som er borte. Trykk på en endring i lista for å zoome dit.',
      },
      {
        hva: 'Kontrollere løypene og lagre en versjon',
        hvordan:
          '«Rapporter» i verktøyraden ser etter feil. «Versjoner» lagrer utkastet som en ny løypeversjon som klubben ser.',
      },
      {
        hva: 'Angre',
        hvordan: 'Ctrl/Cmd+Z. Alt lagres som et utkast for hvert grep.',
      },
    ],
    veiledninger: ['legg-løyper', 'løypenivåer', 'klasser-og-kontroll'],
  },
  layout: {
    navn: 'Utskrift',
    ingress: 'Alt som gjelder arket: plassering, rammer og tekst, målestokk, trykk, og PDF eller bilde.',
    kan: [
      {
        hva: 'Se arket slik det blir',
        hvordan: 'Forhåndsvisningen står ved siden av kartet (på telefon: fanen «Forhåndsvisning»).',
      },
      {
        hva: 'Bruke klubbens utskriftsinnstillinger i stedet for normen',
        hvordan:
          'Har klubben lagt utskriftsinnstillinger i klubbprofilen, tilbyr oppsettveiviseren dem i steget «Løpet» når du svarer «Trening eller nærløp»: «Som normen» forstørrer alt like mye fra kartets målestokk, mens klubbens kan holde ringene i 1:15 000-millimeter, forstørre høydekurver og stup mindre, og gi stup og skrenter tagger og strek etter Norges forslag til ISOM 2030. Valget gjelder alle løypene og står etterpå under «Lagrede innstillinger» i «Trykk», der det kan endres eller byttes. Steget kan åpnes igjen fra oppsettveiviseren i Kart-menyen.',
      },
      {
        hva: 'Klippe strekk og ringer i en gaflet løype',
        hvordan:
          'Saksa, «Foreslå klipp», knekk og bue virker på strekkene som står i kartet: alle greinene når «alle varianter» er valgt, ellers varianten du har valgt. Et klipp i et strekk gjelder strekket i alle variantene som løper det. I Utskrift står oversikten med strekkene buet utenom andre poster, og klippet settes langs buen.',
      },
      {
        hva: 'Skrive ut ett kart med alle gaflingene',
        hvordan:
          'En gaflet løype har raden «… – alle gaflinger» øverst blant variantene sine under «Løyper»: alle postene og strekkene i alle variantene på ett ark, til løypeleggeren og kontrolløren. Trykk på raden for å se arket, og kryss den av for å få den med i PDF-en («Alle løyper» tar den ikke med). Strekk som ville gått tvers gjennom ringen til en annen post, legges i en bue utenom, et strekk som løpes begge veier, bues til hver sin side, og krysninger kuttes. Strekk du selv har knekt i Løyper, står som du la dem. En pil midt på hvert strekk viser hvilken vei det løpes. Greinene i hver gafling har hver sin farge — rød, blå, oransje og grønn, de samme som i treet i postlista — på ringene og strekkene, og det alle løper, er lilla. Postene i en grein har ikke nummer på kartet, siden de har ulike nummer i variantene; postene alle løper, har nummeret sitt (som «5/8/11» for midtposten i en sommerfugl). Postbeskrivelsen på arket viser alle postene med nummer: greinene står etter hverandre under «Grein A», «Grein B» eller «Sløyfe C» i greinas farge, så «Alle variantene» der de møtes.',
      },
      {
        hva: 'Vise gaflingsvarianten på kartet',
        hvordan:
          'Postbeskrivelsen viser ikke variantkoden. «Variantkode på arket …» under «Innhold på arket» (når løypa er gaflet) setter ut en tekst med koden der du trykker i kartet; den flyttes og får skrift som annen tekst. $(Variation) i en tekst du skriver selv, gjør det samme.',
      },
      {
        hva: 'Plassere arket',
        hvordan: '«Midt på løypa» eller «Velg i kartet» under «Plassering» i sidespalta (åpne den med pila), dra den stiplede kanten, eller høyreklikk i kartet og velg «Sett midten av arket her».',
      },
      {
        hva: 'Zoome og flytte i forhåndsvisningen',
        hvordan:
          'Med knappene øverst inne i forhåndsvisningen: hånda panorerer, «Flytt kartet» drar kartet under layouten, «Flytt alt» flytter hele trykket, og − og + zoomer. Pila helt til høyre legger forhåndsvisningen sammen.',
      },
      {
        hva: 'Lage løse postbeskrivelser',
        hvordan: '«⋯» i verktøyraden, så «Løse postbeskrivelser …».',
      },
      {
        hva: 'Velge ark og målestokk',
        hvordan: 'Under «Ark og målestokk» i sidespalta.',
      },
      {
        hva: 'Skrive ut samme løype i flere målestokker',
        hvordan:
          '«Ny utgave av …» under løypelista gir løypa et ark til, med egen målestokk og plassering. Kryss av utgavene som skal med.',
      },
      {
        hva: 'Skrive ut flere løyper på samme ark (og noen på et eget ark)',
        hvordan:
          'Åpne «Løyper per ark» i sidespalta og velg for eksempel «2 per A4 (A5-felt)»: de avkryssede løypene fyller feltene i rekkefølgen i lista, og du klipper arket etterpå. Skal en lang løype ha et helt ark for seg mens de korte deler, krysser du den av under «Eget ark» samme sted. Den får arket du velger for den under «Ark og målestokk», og alt havner i samme PDF.',
      },
      {
        hva: 'Jobbe med trykket, treningskart eller fargene med god plass',
        hvordan:
          'Velg «Trykk og symboler», «Treningskart» eller «Kartets farger» i verktøyraden, så står valgene i venstre rute mens forhåndsvisningen viser hva de gjør. «Layout» i samme linje tar kartet fram igjen.',
      },
      {
        hva: 'Bruke klubbens fargeoppsett for skriveren',
        hvordan:
          'Åpne «Kartets farger» og velg oppsettet i lista «Farger»: klubbens står under «Klubbens», og de som er anbefalt for kartet (når løpet er laget av et kart i kartarkivet) står først under «Anbefalt for kartet». Justerer du fargene videre, blir det et eget oppsett, og klubbens står urørt.',
      },
      {
        hva: 'Dele et fargeoppsett med klubben (bare for en administrator)',
        hvordan:
          'Juster fargene i «Kartets farger», og trykk «Del med klubben …». Gi oppsettet et navn (gjerne skriveren) og kryss av «Anbefalt for dette kartet i kartarkivet» når det passer. Velger du et av klubbens oppsett, kan du gi det nytt navn, anbefale det for kartet eller ta det bort. Hvilke oppsett som er anbefalt for et kart, velges også i kartarkivet under «Fargeoppsett til utskriften».',
      },
      {
        hva: 'Bruke de samme trykkinnstillingene igjen',
        hvordan:
          'Velg «Trykk og symboler» i verktøyraden (på telefon: «Trykk» i panelet). «Lagre som nye …» øverst der lagrer lilla, strektykkelse og kartpåtrykk under et navn. Velg dem i «Lagrede innstillinger», eller la en utgave tegnes med dem.',
      },
      {
        hva: 'Endre hvordan symbolene trykkes (overtrykk, tagger, strekbredde, stipling, skravur)',
        hvordan:
          'Under «Symboler» i «Trykk og symboler» i verktøyraden: «Norges forslag til ISOM 2030», eller velg et symbol og sett overtrykk, strek og tagger (også «Tagger etter hovedretningen», når taggene på et stup møtes i en krapp sving) — og for stiplede linjer, dobbeltlinjer, skravur, mønster og punktsymboler målene de har. Kartfila endres ikke.',
      },
      {
        hva: 'Tegne et symbol på nytt, som i symboleditoren i OCAD',
        hvordan:
          'Under «Symboler» i «Trykk og symboler»: velg symbolet og trykk «Tegn på nytt …». Tegn med «Strek» (L), «Flate» (F), «Ring» (R) og «Prikk» (P); «Velg» (V) flytter elementer og punkter. Et punktsymbol, symbolene langs en linje (som taggene på et gjerde) og mønsteret i en flate kan tegnes. «Bruk» tar det i bruk i utskriften; kartfila endres ikke.',
      },
      {
        hva: 'Endre størrelsen på postringer, streker og numre (kartpåtrykket)',
        hvordan:
          'Under «Kartpåtrykk» i «Trykk og symboler» i verktøyraden, ved siden av trykket og symbolene: kartnorm, symbolstørrelse, strekbredde, ringer og luft ved ringen, for alle løypene eller én løype om gangen («Gjelder»). Forhåndsvisningen viser det med en gang. På telefon står det bak «Kartpåtrykk …» under «Trykk».',
      },
      {
        hva: 'Legge til rammer, tekst, logo, hvite felt og postbeskrivelse',
        hvordan:
          'Med verktøyene langs kanten, eller et ferdig oppsett under «Arkmal». Hold Shift for 1:1 eller 45°/90°, og bruk Ctrl/Cmd+D eller Ctrl/Cmd+C/V for å duplisere og kopiere mellom løyper.',
      },
      {
        hva: 'Få helt rette linjer',
        hvordan:
          'Hold Shift mens du tegner en linje eller et hvitt felt, eller drar i et punkt i det: stykket blir vannrett, loddrett eller 45°. Det som flyttes med «flytt», går da bare i 45°-steg.',
      },
      {
        hva: 'Rette inn tekst, bilder og rammer',
        hvordan:
          'Dra objektet i «flytt»: når en kant eller midten kommer nær kanten eller midten av et annet objekt eller arket, legger det seg der, og en tynn magenta linje viser hva det er rettet inn etter. Hold Alt (⌥) for å slippe det fritt.',
      },
      {
        hva: 'Legge noe foran noe annet',
        hvordan:
          '«Objekter på arket» i sidespalta viser objektene i den rekkefølgen de tegnes, det øverste først, gruppert etter lag. Fargen bestemmer laget (hvite felt nederst, så lilla, egne farger, SVG-bilder, svart og bilder, postbeskrivelsen øverst). Innenfor et lag flytter du et objekt over eller under et annet med pilene, eller med «Fram» og «Bak» i panelet når objektet er valgt.',
      },
      {
        hva: 'Gjøre nordlinjene svarte eller blå, eller tettere',
        hvordan:
          'Under «Nordlinjer» i «Trykk og symboler» i verktøyraden: velg «Svart» eller «Blå», og «2× så tett» (eller 3×, 4×) for linjer mellom kartets egne. Avstanden i meter står på knappene, og panelet sier fra når den avviker fra normen. De nye linjene klippes med saksa over forhåndsvisningen: dra over linja der den går over tekst eller detaljer; Alt og et trykk tar bort et klipp.',
      },
      {
        hva: 'La nordlinjene gå gjennom et hvitt felt',
        hvordan:
          'Velg det hvite feltet og kryss av «Slipp nordlinjene gjennom». Appen tegner nordlinjer der de skulle stått, med retning, avstand og tykkelse fra kartet, og hver linje går 1 tomme videre der den kommer ut av kartet, både i kartet og på arket. Hvite felt uten valget, som margen og tittelfeltet i en arkmal, stopper dem. Felt du tegner selv, har det på fra start; feltene i en arkmal har det ikke.',
      },
      {
        hva: 'Bytte navnet på arket og i postbeskrivelsen',
        hvordan:
          'Trykk på tittelen øverst → «Navn og dato» og skriv det nye navnet. Toppen av postbeskrivelsen og «Arrangement» ($(EventTitle)) i arkmalene følger med. En tekst du har skrevet navnet rett inn i, retter du selv: velg den og skriv på nytt.',
      },      {
        hva: 'Få løpsdatoen på arket',
        hvordan:
          'Arkmalene med tittelfelt har datoen rett under tittelen. I en egen tekst setter du inn «Dato» ($(EventDate)); datoen hentes fra navn og dato i menyen bak tittelen.',
      },
      {
        hva: 'Legge en logo på arket',
        hvordan:
          'Bildeverktøyet (I) åpner logobanken med klubbens logoer og sponsorer, klubbmerket, nordpila og logoene fra klubbprofilen, og logoene du har lastet opp før. Velg en, eller «Last opp fra PC …», og trykk i kartet der den skal stå.',
      },
      {
        hva: 'Legge inn klubbens sponsorer og logoer',
        hvordan:
          'Bildeverktøyet (I) → «Klubbens logoer»: velg «Sponsorer», «Klubben» eller «Andre» og trykk «Legg til for klubben …». En logo du alt har i logobanken, deles med ↑. Da står de i logobanken på alle enhetene i klubben. «Endre …» gir nytt navn, bytter slag og tar dem bort. Det kan en administrator, eller alle med det felles passordet.',
      },
      {
        hva: 'Bruke sponsorene fra arrangørsystemet',
        hvordan:
          'Sponsorene fra arrangørsystemet står under «Sponsorer fra arrangørsystemet» i logobanken (bildeverktøyet, I), hovedsponsorene først: til arrangørklubbene når løpet er delt og koblet til et arrangement der, ellers til alle klubbene der, under hver sin klubb. Hold over en logo for å se avtalen. Sponsorer med en avtale som har gått ut, ligger bak «Vis utløpte avtaler». Sponsorene, logoene og avtalene legges inn i arrangørsystemet.',
        arrangør: true,
      },
      {
        hva: 'Sette kretsens godkjenningsmerke på kartet',
        hvordan:
          'Merk kartet som godkjent under Kart → «Kartopplysninger» → «Godkjenning», med året. Så bildeverktøyet (I) → «Godkjenningsmerke» (Agder o-krets, eller Vest-Agder o-krets for kart godkjent før 2020), og trykk der merket skal stå. Året på merket følger kartopplysningene, og merket faller bort fra arket om avkrysningen tas av.',
      },
      {
        hva: 'Få en skarp logo på trykk',
        hvordan:
          'Last opp logoen som SVG i logobanken («Bilde», I, så «Last opp fra PC …»). Den blir vektorgrafikk i PDF-en og er skarp i alle størrelser; PNG og JPEG blir piksler. Tekst i SVG-en må gjøres om til stier i tegneprogrammet først.',
      },
      {
        hva: 'Lage kurvekart og andre kart til teknikktrening',
        hvordan:
          'Velg «Treningskart» i verktøyraden. «Kartinnhold» der: kurvekart, kurver med vann og myr, uten stier og veier, uten vegetasjon, uten nordlinjer eller gråtoner. «Eget utvalg …» lar deg krysse av symbolgruppene selv. Med «Gjelder» under «Trykk» får én løype sitt eget kart. Kartfila endres ikke.',
      },
      {
        hva: 'Lage et kart uten nord (rundt og rotert)',
        hvordan:
          'Under «Nord og retning» i «Treningskart» i verktøyraden: «Uten nord» gjør kartet rundt, dreier det tilfeldig og tar bort nordlinjene, så verken papirkanten eller tallene viser nord. «Dreining» og «Rundt kart» kan også settes hver for seg, og «Tilfeldig» trekker en ny vinkel. Hvert postnummer står i sin egen tilfeldige retning, og tall som kan forveksles opp ned, får strek under. Tittel, rammer og postbeskrivelse står rett på arket, mens hvite felt du har tegnet over terrenget, dreies med kartet.',
      },
      {
        hva: 'Lage golfkart, smultringkart eller blinde strekk',
        hvordan:
          'Legg en vanlig løype, og velg «Maskering» under «Treningskart» i verktøyraden: «Golf» viser kartet bare i en sirkel rundt hver post, med strekene mellom postene over det hvite; «Smultring» dekker kartet i en ring rundt hver post, mens det som er inne i postringen, synes — glideren under bestemmer hvor langt det hvite går inn i ringen — og «Egen størrelse for enkelte poster» gir hver smultring sin radius; «Blinde strekk» dekker midten av strekkene. Gliderne setter radius og bredde i meter i terrenget, og forhåndsvisningen viser resultatet. «Ingen» tar masken bort, og «Tilbake til vanlig kart» nederst i bolken tar bort alt på en gang: maskering, kartinnhold og dreining. Med «Gjelder» under «Trykk» kan masken stå på bare én løype.',
      },
      {
        hva: 'La kartet synes bare inne i en form (hjerte, juletre, stjerne, oval eller din egen)',
        hvordan:
          'Velg «Kartform» (F) blant verktøyene i Utskrift. Velg formen i verktøyraden — «Juletre», «Hjerte», «Stjerne», «Oval», «SVG-fil …» for omrisset i en fil, eller «Tegn selv» — og trykk i to motstående hjørner der den skal stå; «Legg rundt løypa» setter den rundt løypa av seg selv. Med «Tegn selv» trykker du rundt området som skal synes (Enter eller et trykk på første punkt lukker), og «Myke kanter» runder av formen mellom punktene. Etterpå drar du i hjørnene av boksen rundt formen for å gjøre den større eller mindre, i kantene for bare bredden eller høyden (Shift lar hjørnet gå fritt), og i «flytt» for å flytte den. Bredden og høyden i millimeter står i panelet. «Dra i: Punktene» gir en knott for hvert punkt i omrisset, så formen kan rettes på. Formen er et hvitt felt utenfor et område, og står i løypefila som det.',
      },
      {
        hva: 'Lage et kart der formen legger seg rundt hver løype av seg selv',
        hvordan:
          'Verktøyet «Kartform» (F) setter en form ut i én løype, der du vil ha den. Skal alle løypene ha samme form, hver rundt sin løype: velg «Form» under «Maskering» i «Treningskart» i verktøyraden. Velg «Juletre», «Hjerte» eller «Stjerne», eller «Last inn SVG …» for en egen form. Kartet synes bare inne i formen, og formen plasseres og skaleres av seg selv så hele løypa ligger inni. «Luft» er minste avstand fra løypa til kanten i meter, og «Større» gjør formen større enn det minste som rommer løypa. En SVG med flere deler blir én flate; en hvit bakgrunn hoppes over.',
      },
      {
        hva: 'Lage et kart til å trene forenkling',
        hvordan:
          'Legg løypa som vanlig. Åpne «Treningskart» i verktøyraden i Utskrift, og trykk «Skrap fram kartet …» — eller velg «Skrapepensel» (S) blant verktøyene. Dra penselen over detaljene løperen skal navigere etter — en sti, en tydelig høyde, et vann — så skrapes det hvite bort der, og kartet synes. Alt annet blir hvitt. «Bredde» i linja nede i kartet setter hvor bred penselen er, i meter i terrenget. Hold Alt (⌥) nede, eller velg «Visk ut», for å legge det hvite tilbake der du drar. Hvert strøk kan angres. Vil du ta bort mer, velger du «Uten vegetasjon» eller «Eget utvalg …» under «Kartinnhold».',
      },
      {
        hva: 'Lage et korridorkart',
        hvordan:
          'Velg «Treningskart» i verktøyraden. Trykk «Tegn korridor …» under «Maskering», eller velg «Korridor» (K) blant verktøyene, og trykk punktene langs midten — Enter når den er ferdig — eller trykk «Langs løypa» for en korridor gjennom postene. Alt utenfor blir hvitt på arket, og korridoren svinger mykt gjennom punktene. Dra i punktene for å flytte korridoren, i + for et nytt punkt, og i ↔ på kanten for å gjøre den smalere eller bredere akkurat der. Bredden i meter settes i panelet.',
      },
      {
        hva: 'Sette strek langs kanten av korridoren',
        hvordan:
          'Velg korridoren i Utskrift og kryss av «Strek langs kanten» i panelet. Under avkrysningen velger du fargen og tykkelsen på streken. Den går rundt hele åpningen, også der flere korridorer går inn i hverandre.',
      },
      {
        hva: 'Vise mer kart i forkant av posten i et golfkart',
        hvordan:
          'Med «Golf» valgt under «Maskering» og en løype åpen: dra «Forskyv vinduene mot forrige post». Hvert vindu flyttes langs strekket inn, opptil 80 % av radien, så løperen ser mer av kartet før posten og mindre bak den. Starten har vinduet midt på.',
      },
      {
        hva: 'Trykke et bildekart i gråtoner',
        hvordan:
          'Er kartet et bilde (PNG eller JPEG): velg «Treningskart» i verktøyraden og kryss av «Kartet i gråtoner» under «Kartinnhold». Løypa er fortsatt lilla. Et bildekart har ingen symboler å ta bort, så kurvekart og de andre filtrene finnes bare for OCAD- og OMAP-kart.',
      },
      {
        hva: 'Lage korridor uten poster, eller uten streker mellom postene',
        hvordan:
          'En korridor trenger ingen poster: tegn den med «Korridor» (K) i en løype uten poster, eller i «Alle poster», og arket legges rundt den. Har løypa poster, kan korridoren gå en annen vei enn rett mellom dem — tegn den fritt, og kryss av «Ingen streker mellom postene på arket» i panelet for korridoren.',
      },
      {
        hva: 'Få hvitt omriss rundt postnumrene',
        hvordan:
          '«Kartpåtrykk» i «Trykk og symboler» i verktøyraden (på telefon: «Kartpåtrykk …» under «Trykk»): kryss av «Hvitt omriss på postnumrene», og sett bredden om du vil. Med «Gjelder» kan én løype ha det for seg selv.',
      },
      {
        hva: 'Lage linje-O',
        hvordan:
          'Legg en vanlig løype, med knekk og buer der linja skal svinge, og velg «Linje-O» under «Maskering» i «Treningskart» i verktøyraden. Postringene og numrene trykkes da ikke, og løypa er én sammenhengende linje fra start til mål. Postbeskrivelsen og løypa ellers er som før.',
      },
      {
        hva: 'Lage et speilvendt kart',
        hvordan:
          'Kryss av «Speilvendt kart» under «Nord og retning» i «Treningskart» i verktøyraden. Kartet og løypa speilvendes, så øst og vest bytter plass, mens postnumre, stedsnavn, tittel og postbeskrivelse står leselig. «Drei 90°» og «Opp ned» samme sted dreier kartet et fast stykke.',
      },
      {
        hva: 'Legge løypa langs arket, og sette størrelsen på et rundt kart',
        hvordan:
          'Under «Nord og retning» i «Treningskart» i verktøyraden: «Juster til løypa» dreier kartet så løypa ligger langs den lengste sida av arket. Med «Rundt kart» krysset av setter «Diameter på sirkelen» størrelsen i millimeter på arket; helt ut er størst mulig. «Tynn strek rundt sirkelen» og «Stiplet, som klippekant» gir en kant å klippe etter. Går løypa utenfor sirkelen eller det dreide arket, sier linja under «Ark og målestokk» fra, og den stiplede ramma i kartet viser arket og sirkelen slik de ligger.',
      },
      {
        hva: 'Gi golfvinduene ulik størrelse, eller ta bort strekene mellom dem',
        hvordan:
          'Med «Golf» valgt under «Maskering»: «Egen størrelse for enkelte vinduer» gir start, mål eller en post sitt eget vindu, og «Streker mellom postene» velger hele veien, bare en kort strek ut av vinduet, eller ingen.',
      },
      {
        hva: 'Velge hvilke strekk som er blinde',
        hvordan:
          'Med «Blinde strekk» valgt under «Maskering»: åpne «Velg strekkene selv» og kryss av strekkene som skal dekkes. «Alle strekkene» går tilbake til alle, og «Bare annethvert strekk» gjelder i stedet for utvalget når det krysses av.',
      },
      {
        hva: 'Lage karthusk: én kartbit per strekk',
        hvordan:
          'Åpne løypa og trykk «Karthusk-ark …» under «Karthusk» i «Treningskart» i verktøyraden. Hvert strekk får sin egen lille kartbit i et rutenett på arket: velg ark og hvor mange ruter bortover og nedover, og se arket før du trykker «Lag PDF». Målestokken tilpasses det lengste strekket, eller du velger den selv. Kartet synes bare i en ellipse rundt strekket, så arket ikke bruker mer toner enn det må: glideren setter den minste bredden, lange strekk får en bredere åpning, og under «Bredde for hvert strekk» kan hvert strekk få sin egen. «Bare kartet rundt strekket» kan slås av. Klipp arket i biter: løperen får den første på start, og biten «3 – 4» henger på post 3. Kartinnholdet og trykket er som for løypa ellers, så karthusk kan også være et kurvekart.',
      },
      {
        hva: 'Lage PDF eller bilde',
        hvordan: '«Lag PDF» nederst i sidespalta. Under «Fil» velger du PNG eller JPEG i stedet.',
      },
    ],
    veiledninger: ['utskrift'],
  },
  felt: {
    navn: 'Poster',
    ingress: 'Arbeidet i skogen: sett ut og kontroller postene, og se hva resten av klubben har gjort.',
    kan: [
      {
        hva: 'Krysse av en post',
        hvordan:
          'Trykk på posten i kartet eller lista, og på den store knappen. «Neste: …» i kvitteringen tar deg til den nærmeste som venter på det samme. «Endre trinn» lar deg hoppe eller rette.',
      },
      {
        hva: 'Bruke sjekklista ved posten',
        hvordan:
          'Sjekkpunktene står rett over knappen. Huk av ett og ett, eller «Alt sjekket». De skrives under «Trinn og sjekklister», med «Gjelder» for poster, start, mål eller en tagg.',
      },
      {
        hva: 'Tagge poster (hardt underlag, meldepost, postvakt …)',
        hvordan:
          '«Mer om posten» i postpanelet, under «Tagger»: trykk på taggen, eller «+ Ny tagg». For mange poster: huk dem av i «Postoversikt» og bruk «Tagg postene». Et trykk på en tagg øverst i oversikten velger ut postene med den.',
      },
      {
        hva: 'Sjekkpunkt for én bestemt post',
        hvordan:
          '«Mer om posten» i postpanelet, «+ Sjekkpunkt for denne posten». Velg trinnet det hører til; det står så i sjekklista på den posten.',
      },
      {
        hva: 'Melde et problem',
        hvordan:
          '«Problem» i postpanelet, og skriv hva som er galt. «Fjern problem» setter posten tilbake der den sto.',
      },
      {
        hva: 'Rette postbeskrivelsen, flytte ringen eller sette utstyr',
        hvordan: '«Mer om posten» nederst i postpanelet.',
      },
      {
        hva: 'Angre en rettelse gjort i felt (flyttet ring, ny kode eller beskrivelse)',
        hvordan:
          '«Tilbakestill» ved «Flytt ring», ved postkoden og under postbeskrivelsen i «Mer om posten». Alle rettelsene som ikke er tatt inn i løypa, står under «Endringer gjort i appen» i «Versjoner», der «Forkast» ved hver post tar dem bort.',
      },
      {
        hva: 'Finne fram',
        hvordan: 'Den blå prikken er deg. Velg en løype øverst for å se bare postene i den.',
      },
      {
        hva: 'Skrive en kommentar i kartet',
        hvordan: 'Med kommentarknappen i kartet, og trykk der lappen skal stå.',
      },
      {
        hva: 'Svare på og løse en kommentar',
        hvordan:
          'Trykk på lappen i kartet eller i «Kommentarer». Skriv svaret i feltet nederst og send med pila, eller trykk «Svar og løs» når du har ordnet det. Endre, flytt og slett ligger bak «⋯» øverst i panelet.',
      },
      {
        hva: 'Se de løste kommentarene i kartet',
        hvordan:
          'Løste kommentarer står ikke i kartet til vanlig, bare i lista under «Kommentarer». Kryss av «Vis løste i kartet» der, så tegnes de også. Valget huskes på enheten.',
      },
      {
        hva: 'Se bare postene for rollen din',
        hvordan:
          'Velg rollen din (merker, postutsetter, kontrollør …) i valget over postlista, ved «Framdrift». Da står en knapp med rollen der, som viser bare postene som venter på det rollen skal gjøre.',
      },
      {
        hva: 'Fordele poster og se framdriften',
        hvordan:
          '«Postoversikt» i lista over verktøy for Poster. Trinnene velges under «Trinn og sjekklister», og gjelder hele klubben.',
      },
      {
        hva: 'Spille av spor fra løpet',
        hvordan:
          'Gå til Spor (eller «Gå til Spor» i «Loggspor»), last opp GPX eller FIT under «Spor fra løpet» i «Velg / last opp», slå på sporene og trykk «Spill av». I Poster og Kart vises bare klubbens spor fra utsettingen og kontrollen. Mellomrom spiller og stopper, ← og → hopper, og «Felles» lar alle starte samtidig; høyreklikk i kartet gir felles start fra et punkt du velger. «Strekk for strekk» viser ett strekk om gangen med hele strekket tegnet for alle, farget fra grønt (raskest) til rødt, og kartet dreid etter strekket; «Spill av» lar alle starte fra posten samtidig. Piler (← og →) til neste strekk og en tabell med tid, lengde, omvei og tempo. Spor uten tider ved postene stemples mot løypa i løypefila de passer i, der sporet er nærmest hver post. Klokka stempler i det den kommer innenfor radiusen, så i avspillingen flyttes også klokkas tider dit sporet var nærmest posten; tidene i resultatlista er klokkas egne. Et trykk på en løper lar kartet følge hen, og kartet dreies med knappene øverst til venstre.',
      },
      {
        hva: 'Sjekkpunkter på klokka',
        hvordan: 'Skrives under «Trinn og sjekklister», og kommer på Garmin-klokka av seg selv. Bekreft posten med START, så viser klokka sjekkpunktene for trinnet: START huker av, NED er ikke gjort.',
      },
    ],
    veiledninger: ['poster-i-felt'],
  },
  eksport: {
    navn: 'Eksport',
    ingress: 'Filer ut av appen: til tidtakingen, Eventor, klokka og arkivet.',
    kan: [
      {
        hva: 'Laste ned postene',
        hvordan: 'GPX, IOF XML, CSV eller postoversikt som PDF. Velg løype øverst for bare én.',
      },
      {
        hva: 'Laste ned råfilene',
        hvordan: 'Løypefila (.ppen eller .ocd) og kartfila (.ocd/.omap) arrangementet bygger på, eller «Last ned begge» under «Løypefila og kartet sammen». Er kartet fra kartarkivet og du bare har fått bruke kartene der, står det uten «Last ned»: løypene, PDF-ene og bildene av kartet kan du lage, men ikke laste ned kartfila. Løypefila peker på kartet under navnet det lastes ned med, så Purple Pen og OCAD finner kartet med en gang når filene ligger i samme mappe. Logoer og bilder i SVG blir PNG i .ppen-fila du laster ned, siden Purple Pen ikke leser SVG. Layouten står i .ppen-fila slik appen viser den i hver løype: ramme, tekst og hvite felt som følger arket, blir lagt ut for hver løype, løypas egen postbeskrivelse går foran den felles, og kartopplysninger som $(MapBlock) er skrevet ut som tekst. Er løypefila fra OCAD, får du den også som Purple Pen-fil under «Løypene som Purple Pen-fil». Er den lagt i appen eller Purple Pen, får du en OCAD-løypefil under «Løypene som OCAD-løypefil»: velg OCAD 2018 (for OCAD 2018 og nyere) eller OCAD 9 (som også OCAD 9 åpner). Fila er georeferert som kartet, med postene, beskrivelsene, løypene, knekk og flyttede nummer, men uten påtrykk, layout, klasser og merket løype. En OCAD-fil appen har skrevet i, er merket «Skrevet av appen»: den er til feltarbeid og utskrift, ikke en ny originalfil. Behold originalene, og gjør endringene der, i OCAD eller OpenOrienteering Mapper.',
      },
      {
        hva: 'Laste løypene opp i Livelox',
        hvordan: '«Last ned til Livelox» under «Til Livelox»: en ZIP med kartet uten løyper (PNG i 300 dpi med world-fil og .prj, med ramma og layouten arket «Alle poster» har i Utskrift), løypetrykket uten kart (én PDF per løype, på arket den har i Utskrift) og løypene som IOF XML. Last opp alle filene i Livelox. Med kartet georeferert legger kartet og postene seg på plass, og kuttede ringer, forbudte områder og flyttede postnumre blir med. Last ikke opp løypefila (.ppen): den har ingen georeferering.',
      },
      {
        hva: 'Bruke arrangementet i et kartarkiv hos klubben',
        hvordan:
          'Av seg selv: når et delt arrangement med kalibrert kart er åpent hos noen som kan føre for laget, laster appen opp et bilde av kartet rundt postene, uten løyper. Har verten koblet til et kartarkiv, kan det bruke kartet og løypene som bakgrunn for dem som har tilgang til arrangementet her, og hente klokkeløpene med tidene og sporene.',
      },
      {
        hva: 'Koble Garmin-klokka',
        hvordan: '«Garmin-klokke», med klokkeappen O-løyper. Arrangementet må være delt og kartet kalibrert først.',
      },
      {
        hva: 'O-kartet der du er, på klokka',
        hvordan:
          'Av seg selv når klokka er koblet: telefonen tegner o-kartet rundt postene i fliser og laster dem opp. Klokker som kan dreie kartet, viser det på kartskjermen (OPP/NED fra posten), og under «Kart» i løpemenyen i et klokkeløp, med løypa. START bytter mellom kursen opp og kartets opp. Flisene hentes over telefonen, så de rundt deg bør være hentet før du løper fra den.',
      },
      {
        hva: 'Poengorientering med klokka',
        hvordan:
          'Ta med en poengløype i «Løp med klokka», og sett makstida og trekket under den. Klokka stempler postene i den rekkefølgen løperen vil, teller ned tida og viser poengene; resultatene står etter poengene.',
      },
      {
        hva: 'Løpe en løype med klokka, som stempler postene selv',
        hvordan:
          '«Løp med klokka» i menyen bak tittelen: kryss av løypene og trykk «Lag løpet», og gi løperne koden. De taster den i klokkeappen O-løyper (eller skriver den under «Løpskode» i innstillingene til appen i Connect IQ på telefonen), velger løype og løper — uten innlogging. Tida går fra starttrekanten til mål, og LAP og så START stempler for hånd når GPS-en ikke vil. Resultatene og strekktidene ser du i den samme dialogen, og løperne på /lop/<koden>. Alle løpene i klubben står i løpsarkivet på /lop. Under løpet i dialogen velger du om resultatene og sporene er offentlige, og hvem som kan laste opp spor: innloggede i klubben, alle med Eventor-bruker eller alle med koden. Sporet klokka tar opp, kommer under «Spor fra løpet» i «Loggspor», klart til å spilles av. Tidspunktet under «Kartet og sporene kan ses fra» åpner «Se sporene» på resultatsida for alle med koden, og «Åpne nå» gjør det med en gang. «Hent brikketider» tar inn strekktidene fra brikka i Eventor, fra lenka du limer inn, så de som stemplet med brikke, kommer i resultatlista, og sporene spilles av med brikketidene.',
      },
      {
        hva: 'Brikketider fra løpet i arrangørsystemet',
        arrangør: true,
        hvordan:
          'Står arrangementet i arrangørsystemet, hentes løpet i Eventor derfra: lenka står under feltet «Brikketider fra Eventor» i «Løp med klokka», som da kan stå tomt.',
      },
    ],
    veiledninger: ['eksport'],
  },
}
