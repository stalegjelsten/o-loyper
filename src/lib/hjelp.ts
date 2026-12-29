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
  // På en telefon ligger det som gjelder arrangementet, og områdene det ikke er
  // plass til, bak «Mer» nederst. Den finnes ikke på bred skjerm.
  tilbake: '[data-omvisning="tilbake"], [data-omvisning="mer"]',
  arrangement: '[data-omvisning="område-oppsett"], [data-omvisning="mer"]',
  person: '[data-omvisning="person"], [data-omvisning="mer"]',
  deling: '[data-omvisning="deling"], [data-omvisning="mer"]',
  mer: '[data-omvisning="mer"]',
  åpenFane: '.faner.områder [aria-current="true"]',
  områder: '[data-omvisning="områder"]',
  fane: (id: string) => `[data-omvisning="område-${id}"], [data-omvisning="mer"]`,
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
          'Startsida spør hva du trenger. Alle modulene utenom Spesialkart står valgt; trykk på dem du ikke trenger, så tas de bort (+ legger til), og trykk «Fortsett». «Kartendringer» er for den som vil rette kartet selv eller melde inn endringer til karttegneren. «Postutsetting og løypekontroll» passer for alle slags løp: status for hver post, samarbeid med postutsetterne, og appen på mobilen eller Garmin-klokka. «Løypelegging» er først og fremst for treningsløp og nærløp. «Spesialkart» er treningskartene (kurvekart, golf, korridor, karthusk og andre), som du legger til når du skal lage dem. Velger du bare Kartendringer, blir det et kart uten løp og dato. Uten Løypelegging tar du med løypefila fra Purple Pen eller OCAD. Har du alt løp, står valget bak «Nytt». Utskrift og Eksport er alltid med, og modulene kan endres senere under «Moduler» i Oppsett (på telefon: «Mer»). De deles med klubben, så den som blir med, får de samme.',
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
          'Gi løpet et navn og en dato. De brukes i filnavnene når du laster ned løypefiler og PDF-er, så de andre kjenner dem igjen. Navnet står også øverst i postbeskrivelsen og i tittelfeltet på arket. Bytter du det senere (under Oppsett), følger de med, og Purple Pen-fila får det nye navnet neste gang du lagrer en løypeversjon.',
      },
      {
        tittel: 'Har du alt løyper?',
        tekst:
          'Har du lagt løypene i Purple Pen eller OCAD, kan du laste opp løypefila (.ppen, eller .ocd fra OCAD) sammen med kartet, under «Har du alt lagt løypene i Purple Pen eller OCAD?». Ellers lager du løypene i appen, under Løyper.',
      },
      {
        tittel: 'Hva slags løp, og hva står ute?',
        tekst:
          'Når arrangementet åpnes, spør oppsettveiviseren om det er et løp der normen skal følges, eller en trening, og så hva som står ute på postene: Emit (EKT), emiTag, merkebånd eller ingenting i terrenget. Svarene avgjør trinnene, sjekklistene og om koden skal tastes ved posten. Begge kan endres senere under Oppsett.',
      },
      {
        tittel: 'Del med klubben',
        tekst:
          'Når arrangementet er åpnet, kan du dele det med de andre under «Del» øverst. De får en nøkkel eller en lenke, og henter kartet og løypene selv — de trenger ingen filer.',
      },
      {
        tittel: 'På alle enhetene dine',
        tekst:
          'Er du logget inn med Eventor, spør appen om arrangementet skal lagres på serveren. Svarer du ja, står det på startsida, merket «På serveren», når du logger inn på en annen enhet. Det deles ikke med noen av det — bare du kommer inn, til du deler det eller gir noen i klubben tilgang.',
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
          '«‹» øverst til venstre tar deg alltid tilbake til lista over arrangementer, etter at du har bekreftet det. Arbeidet ditt er lagret, og på en bred skjerm åpner arrangementet i det samme området neste gang. En telefon åpner det i Poster. På telefon er det «Bytt arrangement» under «Mer» nederst.',
        mål: MÅL.tilbake,
      },
      {
        tittel: 'Oppsett',
        tekst:
          '«Oppsett» ved siden av navnet på løpet har det som gjelder løpet selv: under «Om løpet» navn og dato, modulene, postmarkeringen, trinnene og oppsettveiviseren, og under «Deling og tilgang» delingen, tilgangene, lenkene til enkelte løyper og løp med klokka. Et trykk på navnet går samme sted. På telefon står det samme under «Mer» nederst.',
        mål: MÅL.arrangement,
      },
      {
        tittel: 'Del med klubben',
        tekst:
          'Delingen står alltid framme. Før arrangementet er delt, står det «Del». Etterpå viser tegnet om alt er sendt, eller om endringer venter på dekning. På telefon ligger «Del med klubben» under «Mer», som får en gul prikk når noe venter.',
        mål: MÅL.deling,
      },
      {
        tittel: 'Fire måter å jobbe i kartet på',
        tekst:
          'Kart, Løyper, Utskrift og Poster er fire arbeidsområder i det samme kartet. Fanen du står i, bestemmer hvilke verktøy du har. Spor viser sporene etter løpet, og Eksport står for seg, fordi det er veien ut av appen.\n\nPå telefon står områdene som en linje nederst på skjermen, og Spor og Eksport ligger under «Mer».',
        mål: MÅL.områder,
      },
      {
        tittel: 'Deg og hjelpen',
        tekst:
          'Helt til høyre står knappen med navnet ditt, som åpner innloggingen din (eller lar deg endre navnet, med felles passord), og «?» med hjelp for skjermbildet du står i. På telefon står begge nederst under «Mer».',
        mål: MÅL.person,
      },
    ],
  },
  {
    id: 'telefon',
    tittel: 'Appen på telefonen',
    område: 'arrangement',
    ingress: 'Kartet har hele skjermen. Alt annet ligger bak linja nederst.',
    steg: [
      {
        tittel: 'Fanen du står i, er også menyen',
        tekst:
          'Trykk en gang til på fanen du står i. Da kommer et kort opp over den med det som hører til området: kart eller liste, hvilken løype du ser, og verktøy som versjoner, rapporter og spor. Er det noe å lagre, står det øverst i kortet, med «Forkast» ved siden av, og fanen har en gul prikk.\n\nDu kan også dra: la fingeren gli langs linja og slipp på området du vil til, eller dra opp fra en fane for å få kortet dens med en gang. Å holde på en fane gjør det samme.',
        mål: MÅL.åpenFane,
      },
      {
        tittel: 'Mer',
        tekst:
          '«Mer» har Spor og Eksport under «Gå til», det som på en større skjerm heter Oppsett under «Om løpet» og «Deling og tilgang», og nederst innloggingen din, denne hjelpen og «Bytt arrangement».',
        mål: MÅL.mer,
      },
      {
        tittel: 'I kartet',
        tekst:
          'Nederst til høyre står det du bruker mest. I Poster: lista med postene, kommentar og posisjonen din. I Kart, Løyper og Utskrift: velg, og den siste knappen har alle verktøyene med navn. «Angre» kommer fram til venstre når det er noe å angre, og viser kartet bare én løype, står navnet på den der; trykk på det for å bytte.',
        mål: '.kart-knapper',
      },
      {
        tittel: 'Tilbake til kartet',
        tekst:
          'Fra lista, løypeskjemaet og forhåndsvisningen tar knappen «Kart» nederst til høyre deg tilbake. Paneler lukkes med krysset, eller ved å dra dem ned.',
        mål: '.kartpille',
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
          'Trykk «Del» i toppbaren (på telefon: «Mer» → «Del med klubben»). Arrangementet lastes opp, og du får en nøkkel og en lenke du kan sende til klubben.',
        mål: MÅL.deling,
      },
      {
        tittel: 'Bare for deg, eller for noen få',
        tekst:
          'Er du logget inn med Eventor, kan du i stedet velge «Lagre på serveren». Da følger arrangementet deg til enhetene du logger inn på, men nøkkelen slipper ingen inn, og «Del med klubben» under Oppsett sier «privat» til du deler det. Under «Tilganger» søker du opp folk i medlemslista til klubben og gir dem tilgang — de finner arrangementet på startsida første gang de logger inn.',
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
          'Er andre inne i det samme arrangementet, står et tegn med tallet på dem ved navnet på løpet i toppbaren (på telefon: øverst i «Mer»). Trykk på det for å se hvem, hvor de er i appen, og om de har noe som ikke er kommet fram til deg: ulagrede endringer i løypene (et utkast som ikke er lagret som versjon), eller endringer som ikke er sendt fordi de mangler dekning. Tegnet er gult når noen har det. Prikken ved navnet har den samme fargen som hånda hens i kartet: i Løyper, Poster og Kart peker den, med navnet på, på posten eller objektet hen holder på med. En som har gått fra noe ulagret, står der som «ikke inne» med når hen sist ble sett. Holder noen på i kartet eller løypene mens du er i det samme området, står en beskjed over kartet. I Kart tegner dere i det samme utkastet (se «Rette i kartet»), men lager dere hver deres løypeversjon, kommer ikke den enes endringer med i den andres.',
        mål: '[data-omvisning="tilstede"]',
      },
      {
        tittel: 'Enkelte løyper til en kontrollør',
        tekst:
          'Under «Lenker til enkelte løyper» i Oppsett (på telefon: «Mer») lager du en lenke til bare de løypene du krysser av. «Løypekontroll» lar den som får lenka se og skrive ut løypene, kommentere og føre status på postene i dem. «Visning» gir bare se og skrive ut. De andre løypene og postene deres, og kommentarene klubben har skrevet, får hen aldri se. Lenka virker uten passord, og du trekker den tilbake i samme dialog.',
      },
      {
        tittel: 'Løp med klokka',
        tekst:
          'Under «Løp med klokka» i Oppsett (på telefon: «Mer»), eller i Spor, lager du et løp av løypene du krysser av, og får en kode på seks sifre. Løperne taster koden i klokkeappen O-løyper, eller «O-løyper løper» på eldre klokker med lite minne (START før klokka er koblet, eller «Løp en løype» i menyen), velger løype på klokka (og klasse, når løypa har flere klasser i løypefila) og løper. En gaflet løype står på klokka med hver gafling for seg, og du kan gi løperne hver sin på forhånd under «Gaflinger til løperne». I stedet for å taste koden med knappene kan løperen skrive den under «Løpskode» i innstillingene til O-løyper i Connect IQ-appen på telefonen: klokka kobler seg da til løpet neste gang appen er åpen, én gang per kode. Et løp tar imot høyst 500 klokker; deretter sier klokka at løpet er fullt. Aktiviteten på klokka går fra løypa er valgt (klokka sier fra når den starter), men tidtakingen i løypa starter når de løper ut av starttrekanten, og stopper når de kommer i mål. Klokka stempler posten når GPS-en er innenfor radiusen du valgte, i rekkefølgen løypa har, og sender tidene underveis. Vil ikke GPS-en, trykker løperen LAP og så START for å stemple for hånd; aktiviteten går mens det gjøres, også om GPS-en rakk å ta posten først. Etter mål tas aktiviteten opp videre, med nedjoggen, til løperen trykker BACK og velger «Lagre og lukk appen»; sporet som sendes hit, slutter i mål. Bommer GPS-en uten at løperen merker det, leter serveren i sporet når løpet er sendt: postene løperen var ved, får tiden derfra og merkes med ≈. Etter en stempling viser klokka avstanden og retningen til der posten står i løypa (innenfor radiusen, og et halvt minutt etter stempling for hånd), så løperen ser om løypa eller kartet er litt forskjøvet. Vil løperen ta postene i en annen rekkefølge, eller hoppe over noen, velger hen «Fri rekkefølge» i løpemenyen (langt trykk på OPP): da stempler klokka den posten hen er ved, til hen velger «Følg rekkefølgen». Resultatet kommer med uten plass når rekkefølgen er en annen enn løypas. Øverst på skjermen viser et lite ikon om telefonen er tilkoblet (en strek over når den ikke er det), og grønt med bølger når løpet følges direkte. Uten telefon virker alt som ellers. Langt trykk på START setter aktiviteten på pause; tidtakingen i løypa går uansett. I mål viser START strekktidene. Når klokka har kontakt med telefonen og sporet er sendt, regner serveren tidene om fra sporet, på klokka og i resultatlista: hver post teller der løperen var nærmest den, midt i ringen, ikke der klokka kom innenfor radiusen (en post stemplet for hånd og målet står, så sluttiden er den samme), og ved hvert strekk på klokka står hvor langt bak den beste løperen var og plassen på strekket. Taster løperen den samme koden igjen, står «Strekktider» fra forrige gang i løpemenyen (langt trykk på OPP). Stempler løperen med brikke og bare vil ha sporet med, slår hen av «Pip ved poster» i løpemenyen på klokka (langt trykk på OPP): da stempler klokka postene og mål uten å dirre eller pipe. Lar du løperne få hjelp, har menyen på klokka «Vis vei» (pil og avstand) og kartet, som klokka lagrer før start («Kartet er klart» på løpeskjermen), og strekkene der de ble brukt, merkes med † i resultatene. Ingen trenger å logge inn: navnet, klubben og Eventor-ID-en står i innstillingene til O-løyper i Connect IQ-appen på telefonen, og alle er valgfrie. Navnet er det samme der og under «Navnet ditt» på klokka: endres det ett sted, gjelder det begge. Klubben står ved navnet i resultatene. Resultatene og strekktidene står fordelt på klasser i dialogen, og på resultatsida /lop/<koden>, som løperne når med den samme koden. Øverst står dagen, løypa tegnet når kartet er åpent («Se sporene») og «Resultater» | «Kart og spor». Hver klasse har løypelengden, hvor mange som er i mål, og idealtiden (de beste strekkene lagt sammen), og to visninger: «Strekktider», der hver rute viser strekktiden og sammenlagttiden med plassen på hver, farget etter hvor mye løperen tapte mot den beste på strekket, med anslåtte bom merket med rødt og summert i «Bom»; og «Tidstap», en graf over hvor langt bak idealløperen hver løper var ved hver post. På telefon står bare den smale navnekolonna fast mens tida og strekkene rulles sidelengs; fornavn, etternavn og klubb står på hver sin linje, kortet inn så alle radene er like høye, og farten og «Bom» står bare på bred skjerm. Klokka tar også opp hele sporet, uten telefon, og sender det når den har forbindelse igjen, også etter at appen er lukket. Sporene står under «Spor fra løpet» i «Loggspor», der de kan spilles av. Når løypa er valgt, spør klokka om løpet skal sendes hit (som «Offentlig» når løpet er offentlig, ellers «Del med klubben») eller holdes privat på klokka. Privat stempler klokka postene som ellers, men verken tidene eller sporet sendes: løperen kommer ikke i resultatlista, og sporet blir ikke med i avspillingen. Første gang et løp skal sendes, spør klokka også «Send pulsen?». Svarer løperen ja, følger pulsen med sporet, og de som har tilgang til arrangementet, ser den i grafen i avspillingen; publikum ser den ikke. Svaret huskes på klokka, og endres med «Puls i sporet» i løpemenyen. På resultatsida kan et spor (GPX eller FIT) lastes opp for seg selv eller for en annen løper, med fornavn og etternavn hver for seg (eller valgt blant klubbens medlemmer fra Eventor), og løperen kommer i resultatlista med merket «fil». Har klokkeappen alt sendt det samme løpet, og fila har puls, kjenner sida det igjen på sporet og spør: «Legg til pulsen» gir løpet fra klokka pulsen uten en rad til, og «Nei, lag en egen rad» tar inn fila for seg. Over resultatene laster du dem ned som regneark (CSV) eller IOF XML med strekktidene. «Oppslag» lager et A4-ark til samlingsplassen med koden, fremgangsmåten, løypene og en QR-kode til resultatsida. Valgene ved et løp som er laget, står under «Innstillinger» ved siden av «Resultater», og der endrer du også navnet, radiusen, hjelpen på klokka og når koden går ut. «Hvem kan laste opp spor» velger hvem som får: de som er logget inn i klubben (standard), også alle med Eventor-bruker fra andre klubber, eller alle med koden. «Resultatene og sporene er offentlige» (av for et nytt løp) gjør resultatsida synlig for alle med koden, og løpet synlig for alle i løpsarkivet på /lop fra kartet og sporene kan ses (før det står det der bare for dem som er logget inn, siden koden gir postene); slått av ser bare de som er logget inn, det. «Kartet og sporene kan ses fra» velger når resultatsida får «Se sporene», som viser løypene og spiller av sporene for alle med koden; før det viser den bare resultatlista. «Brikketider fra Eventor» over resultatene i dialogen henter resultatlista med strekktidene fra stevnet: lim inn lenka til løpet i Eventor. Løperne som stemplet med brikke, kommer i resultatlista med merket «brikke», og en løper som også har et spor (fra klokka eller lastet opp på resultatsida), står én gang, med navnet og brikketidene fra Eventor, og spilles av med dem. Sporet kjennes igjen på Eventor-ID-en når løperen har skrevet den i klokkeinnstillingene (sikrest, også når flere heter det samme), så på navnet (med klubben når flere i løypa har samme navn), eller på at det var ved de samme postene til samme tid som brikka, så en klokke som bare heter «Løper» eller «Kari N», finner også fram. Har klokka et helt annet navn, står løperen for seg, også når hen fulgte en med brikke tett. Er det samme løper likevel, retter du navnet med blyanten i resultatlista, så de blir én rad. «Hent på nytt» henter lista igjen når resultatene er rettet.',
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
          'Trykk en gang til på Kart-fanen (også på telefon) for kartmenyen: kartfil og kartversjoner, sammenligning av kart, kalibrering, kartopplysninger, arbeidsområde og endringer til karttegneren.',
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
        tittel: 'Flere som retter samtidig',
        tekst:
          'Er løpet delt, er utkastet felles for alle som kan rette i kartet. Det du tegner, sendes for hvert grep, og de andre ser det etter noen sekunder. Nederst til høyre (på telefon: i kortet over fanen Kart) står «Felles utkast», og hvor mye som er fra andre. En hånd med navnet på peker på det en annen har valgt akkurat nå, og objektet er merket i den samme fargen. Navnene på dem som er i kartet, står øverst til høyre (på telefon: initialene til venstre), og et trykk viser hvor hen holder på. Det de har endret, er merket med fargen deres; «Hvem har tegnet hva» i verktøyraden (U) slår det av. Angre tar bare tilbake dine egne grep, og «Forkast» bare det du selv har endret. Uten dekning tegner du videre, og endringene sendes når det er nett. «Lag kartversjon» tar med alt i utkastet, også det de andre har tegnet.',
        mål: '[data-omvisning="kartdeling"]',
      },
      {
        tittel: 'Når to endrer det samme',
        tekst:
          'Rekker dere å endre det samme objektet før dere ser hverandres endring, gjelder den som kom først, og den andre blir tatt vare på. Den står under «Velg hva som gjelder» i sidepanelet (på telefon: nederst i Kart) hos dere begge. Trykk på objektet for å se begge utgavene i kartet: den som venter på svar, er blå, og den som står nå, er oransje. Så velger én av dere «Bruk» eller «Behold». Du kan ikke lage en kartversjon før alt er valgt.',
      },
      {
        tittel: 'Når en annen lager en kartversjon imens',
        tekst:
          'Det du tegner mens en annen lager en kartversjon, flyttes over på den nye, og en beskjed sier hvor mye som fulgte med. Det gjelder også et nytt kart fra karttegneren. Er et objekt endret både i utkastet og i det nye kartet, står det under «Velg hva som gjelder».',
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
          'Velg postverktøyet og trykk i kartet. Med en løype valgt havner den nye posten i løypa, i rekkefølge. Start og mål har egne verktøy. Hold pekeren over verktøyene for hurtigtastene, eller trykk «?». På telefon står Velg og Post i kartet, og resten bak knappen under dem.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Flytt og juster',
        tekst:
          'En valgt post dras hvor som helst inne i ringen. Hold Shift for finjustering, og Esc avbryter. Andre punkter du drar i med musa, som endene av en sperring eller et knekkpunkt, får det samme trådkorset, og Esc avbryter dem også. Postnummeret dras rett i kartet når posten er valgt: trykk på ringen først. Strekk kan få knekk og bue, og ringer og strekk kan klippes der de dekker viktige detaljer. Med saksa valgt finner «Foreslå klipp» det ringene og strekkene dekker i kartet, og viser forslagene som røde klammer, så du kan trykke på dem du vil ha med.',
      },
      {
        tittel: 'Løypeskjemaet',
        tekst:
          'Sidepanelet viser postene i løypa, med navnet, lengden og dragene øverst. «Innstillinger» har det du setter sjelden: navn, løypetype, klasser, lengde og stigning, nummerering og målestokk. En ny løype åpner med dem framme, og de lukkes når den første posten er satt. Velger du en post, kommer kode, postbeskrivelse og valg for den under lista, som står i ro.',
        mål: MÅL.sidespalte,
      },
      {
        tittel: 'Veivalgene på strekkene',
        tekst:
          'Trykk «Veivalg» øverst i panelet for løypa (eller R). Appen finner veivalgene på hvert strekk, A, B, C og D, i hver sin farge, med lengden og stigningen. Den leter etter veier som skiller lag tidlig ut fra posten, og velger hardt underlag før sti, sti før gress, og gress før skog, som løperne gjør. Trykk i kartet der et nytt veivalg skal gå, så finner appen veien innom punktet og strammer den rundt hjørnene. Dra i en post, så regnes lengdene på strekkene ved den om mens du drar, og du ser når to veivalg blir like lange. Veivalgene står bare i kartet i Løyper, aldri på arket.',
        mål: '[data-omvisning="veivalgsfane"]',
      },
      {
        tittel: 'Lengde og stigning',
        tekst:
          'Under «Innstillinger» velger du hva lengden måles langs. «Luftlinje» følger strekene i løypa, og er det vanlige i skogen. «Korteste lovlige vei» går utenom det som ikke kan eller får passeres: stup, murer, gjerder, vann, hus og hager i kartet, og forbudte områder og grenser du har tegnet. Slik måles en sprintløype, og nye løyper på et sprintkart får det av seg selv. Veiene står da som en grønn strek i kartet, og «Per strekk» viser luftlinja og den korteste veien på hvert strekk, så du kan se etter at lengden er riktig. Går en vei feil, trykker du på streken og drar den dit den skal gå. Appen finner veiene på nytt når du flytter en post. Stigningen skal måles langs veien løperne velger, så se over veivalgene med «Veivalg» først. «Regn ut» ved «Stigning» henter høydene fra Kartverket og gir stigningen for løypa og for hvert strekk. Et tall du har skrevet selv, blir stående til du sier noe annet.',
        mål: '[data-omvisning="løypeinnstillinger"]',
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
          'Velg løypa øverst (ikke «Alle poster»), sett «Løypetype» under «Innstillinger» i panelet til «Gaflet», og sett ut posten gaflingen skal gå fra og posten der greinene møtes igjen. Gaflingstegnet på raden i postlista lager en gafling med to greiner fra posten (eller starten) til neste post. Postlista blir da et tre nedover: postene alle løper, står i stammen, og under posten gaflingen går fra, deler det seg i greinene A, B …, hver i sin farge, til «Greinene møtes på …». Greinene står ved siden av hverandre, med postene nedover, når lista er bred nok; er spaltene smale, viser de bare nummeret og koden (hold musa over raden for beskrivelsen), og med for mange greiner til det står de under hverandre. Numrene foran postene er de samme som på kartet: «6/7» er en post som er nummer 6 i én variant og 7 i en annen. Merket «Neste post kommer her» (kortere i en smal spalte) viser alltid hvor posten du setter ut i kartet, havner — i en grein, eller felles for alle variantene — og meldingen over kartet sier det samme. Trykk på en plass i treet («Tom», «Post i grein A», eller mellom to rader) for å flytte merket dit; postverktøyet velges, og de stiplede strekkene i kartet viser posten før og posten etter. Postene kommer så etter hverandre i den greina. Uten at du har pekt ut noe, går en ny post inn foran målet, felles for alle. «Ta ut» på raden tar posten ut på den plassen, og gaflingstegnet gafler videre inne i en grein. «+ Grein» i hodet på gaflingen legger til en til (opptil fire), og «Fjern» tar gaflingen bort. Sommerfugl og diamant lager du fra panelet for posten: «+ Sommerfugl», der løperne kommer tilbake til den samme posten. Har du alt lagt ut sløyfene i én løype, med posten flere ganger (36–37–52–36–53–54–36), foreslår panelet for posten «Lag sommerfugl av sløyfene», som gjør dem om til en sommerfugl med de samme postene. Den andre veien er «+ Diamant» fra posten til neste post — velg posten løperne tar på vei tilbake (X) og posten på den andre veien (Y), og appen lager to varianter med de samme strekkene, som 31–32–33–31–34–32 og 31–34–32–33–31–32. Mange gaflinger gir fort hundrevis av varianter: «Høyst antall varianter» under «Innstillinger» setter et tak, og appen velger da ut variantene så greinene kommer med like ofte; utskriften, stafettfordelingen og eksporten bruker bare dem. «Løpere» fordeler variantene på løperne eller stafettlagene, med navn og startnummer, og «Stafett» lager et oppsett med bare antall lag og etapper, som følger løypefila til Purple Pen. Postbeskrivelsen viser ikke variantkoden: i Utskrift setter «Variantkode på arket …» den ut som en egen tekst der du vil ha den ($(Variation) i en tekst gjør det samme).',
      },
      {
        tittel: 'Kutting',
        tekst:
          'Skal en kortere klasse gå den samme løypa, men hoppe over noen poster, tegnes hoppet med «Kutting» (J) under «Strekk og klipp»: fra posten kuttingen begynner ved, til posten den slutter ved. Linja blir blå på kartet og på utskriften, trykt som løypetrykket (under kartets streker, eller blandet, slik lilla er valgt), og hører bare til løypa den er tegnet i — den vises ikke i «Alle poster». Kuttingene i samme farge er én kortere løype: tegn en blå, en grønn og en rød, så viser panelet lengden med hver farge og med kombinasjonene av dem (og «Overlapper» der to kutt går over samme del av løypa). Plassholderen bak hver rad — $(CutLength) for blå, $(CutLength:Grønn), $(CutLength:Blå+Rød) — skriver lengden på arket; trykk på den for å kopiere.',
      },
      {
        tittel: 'Klype-O',
        tekst:
          'I klype-O henger det klesklyper på noen av postene. Er det en klype igjen når løperen kommer, tar hen den med seg og løper innom en ekstrapost før neste post; er det tomt, løper hen rett videre. Flest klyper i mål vinner, og ved likt antall den som kom først. Velg løypa, sett «Løypetype» under «Innstillinger» til «Klype-O», og velg verktøyet «Klype-O» (E), som da står under «Strekk og klipp»: trykk på posten klypene skal henge på, og så der ekstraposten skal stå — eller på en post som finnes utenfor løypa. Strekkene til og fra ekstraposten er stiplede på kartet og på arket, og ekstraposten har ikke nummer, så den ikke forveksles med postene alle skal ta. Den får sin egen rad med kode i postbeskrivelsen, rett under posten med klyper. Vanlig er korte strekk, en ekstrapost på hvert strekk som gir 20–50 sekunder omvei, felles start, og klyper til mellom en firedel og alle av løperne på hver post. Lengden og numrene i løypa er som uten klyper. I panelet for posten skriver du hvor mange klyper som skal henge der, ser hvor mye lenger ekstraposten gjør løypa, og kan bytte den eller ta den bort. Knekk og klipp virker på strekkene til ekstraposten som på andre strekk. I Poster settes ekstraposten ut som de andre, og panelet sier hvor mange klyper som skal henges ut. Purple Pen viser ekstraposten, men ikke strekkene til den, og appen teller ikke klypene i resultatene.',
      },
      {
        tittel: 'Tsjekkisk stafett',
        tekst:
          'To løpere på hvert lag følger en sti med vekslingspunkter. Den ene løper en sløyfe i terrenget mens den andre jogger stien til neste vekslingspunkt, og der bytter de. Ved det siste snur de, og tilbake tar hver av dem sløyfene den andre hadde fram, så begge løper alt. Legg først én vanlig løype gjennom det hele, «grunnløypa»: start, postene i den første sløyfa, en post på stien der de skal veksle, postene i neste sløyfe, og så videre til målet. Sett «Løypetype» under «Innstillinger» til «Tsjekkisk stafett», trykk «Tsjekkisk stafett …» i panelet for løypa og kryss av postene som er vekslingspunkter (poster på en sti er foreslått, og «Merk hver 4. post» gjør det etter antallet). Appen lager Lang 1, Lang 2, Kort 1 og Kort 2 — de korte uten postene du tar ut under «Med i kort» — med transporten mellom sløyfene merket langs stien i kartet. Tabellen viser lengden for hver løper og hver sløyfe. Endrer du grunnløypa, sier panelet fra, og «Oppdater løypene» bygger de samme løypene på nytt; knekk du har lagt på transporten, står. Skriv ut løypene løperne skal ha, ikke grunnløypa. De kan ikke brukes i «Løp med klokka», som bare har én start og ett mål.',
      },
      {
        tittel: 'Angre',
        tekst:
          'Alt du gjør, er et utkast som lagres for hvert grep, og kan angres (Ctrl/Cmd+Z). «Forkast utkastet» nederst i sidepanelet går tilbake til versjonen som gjelder. På telefon står «Forkast» ved siden av «Lagre som versjon …» i kortet over fanen.',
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
          'Til venstre tegner og justerer du i kartet, som åpner med hele arket. I midten ser du arket slik det blir skrevet ut. Har du zoomet inn i kartet, tar C (eller «Zoom til arket» nederst) deg tilbake til hele arket, og Løyper husker sitt eget utsnitt. Verktøyene for forhåndsvisningen — panorer, flytt kartet, flytt alt og zoom — står øverst inne i den. Linja mellom kartet og forhåndsvisningen kan dras (dobbeltklikk setter den tilbake), og pila øverst til høyre i den legger forhåndsvisningen sammen.',
        mål: MÅL.forhåndsvisning,
      },
      {
        tittel: 'Utskriftsvalgene',
        tekst:
          'Sidespalta går fra det som bestemmer mest til det som bestemmer minst: løyper og utgavene av dem, løyper per ark, ark og målestokk, plassering, innholdet på arket, og hva trykket står på. «Plassering» er lagt sammen til du åpner den med pila. «Lag PDF» står alltid nederst.',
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
          'Verktøyene langs kanten lager hvite felt, rammer, linjer, tekst, logo og postbeskrivelse på arket. En logo i SVG blir skarp på trykk. En arkmal gir et ferdig oppsett med rammer, tekst og kartvinduer; malene med «skråbånd» har en topp i klubbens farger.',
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
          '«Nordlinjer» under «Trykk og symboler» i verktøyraden velger fargen på nordlinjene (som i kartet, svart eller blå) og hvor tett de står. Forstørres kartet, blir det langt mellom linjene på arket: «2× så tett» legger en linje midt mellom hvert par i kartet, «3×» og «4×» flere. Kartets egne linjer står som karttegneren tegnet dem; linjene som legges til, er hele. Panelet viser hvor langt det blir mellom linjene i terrenget og på arket, og sier fra når det avviker fra normen: ISOM 2017-2 vil ha 300 m (20 mm ved 1:15 000, 30 mm forstørret til 1:10 000), ISSprOM 2019-2 120 m. Tettere enn normen er greit på trening, men ikke i løp som skal følge den; har kartet for få linjer, sier panelet hvilken tetthet som treffer. Klipp dem der de går over tekst eller detaljer med saksa over forhåndsvisningen: dra over linja, eller trykk for et kort klipp. Alt og et trykk tar bort et klipp, og «Fjern alle klipp» i bolken tar bort alle. Saksa virker også på et dreid eller speilvendt kart, og klipper da de nye nordlinjene misvisningen gir. Øverst i bolken står misvisningen for et georeferert kart: retningen kartet står i (av georefereringen, så en dreining kartet har fått før, er med) og magnetisk nord på løpsdagen, regnet med World Magnetic Model. Er avviket minst 2°, kan det rettes her. Er det over 4°, står en advarsel om det ved «Lag PDF» og i bolken til du har tatt stilling, og du kan krysse av for «Rett opp misvisningen»: kartet og løypa dreies på arket, kartets egne nordlinjer tegnes ikke, og nye tegnes mot magnetisk nord, parallelt med kanten av arket, bare der kartet hadde egne (ikke over tittelen og tegnforklaringen). Postnumrene, symbolene for drikke og førstehjelp og skraveringen står rett, og starttrekanten i «Alle poster» peker mot magnetisk nord, og tekst som sto vannrett i kartet, dreies tilbake så den står vannrett på arket (avkrysningen «Vannrett tekst i kartet står rett på arket» under rettingen; tekst på skrå følger kartet). Kartsymboler uten egen retning, som groper og myrskravur, står også mot nord. Modellen er nøyaktig til omtrent en halv grad, og lokale avvik i berggrunnen er ikke med. Valgene er en del av trykket, så de lagres og deles med de lagrede innstillingene, og kartfila endres ikke.',
        mål: '[data-omvisning="nordlinjer"]',
      },
      {
        tittel: 'Kart til teknikktrening',
        tekst:
          'Treningskart står ikke framme før du ber om dem. I et nytt løp legger du først til «Spesialkart» under «Moduler» i Oppsett. Velg så «Treningskart» i verktøyraden (på telefon: åpne bolken under «Trykk»), så kommer bolken «Treningskart» og verktøyene «Korridor», «Skrapepensel», «Område med eget kartinnhold» og «Innfelt kart». Der velger «Kartinnhold» hva av kartet som skrives ut: kurvekart, kurver med vann og myr, uten stier og veier, uten vegetasjon, uten nordlinjer eller gråtoner — eller ditt eget utvalg av symbolgrupper. Løypa står som før, og kartfila endres ikke. Lag en utgave av løypa og gi den «Sitt eget trykk», så har du både det vanlige kartet og treningskartet av samme løype.',
        mål: '[data-omvisning="treningskart"]',
      },
      {
        tittel: 'Korridor',
        tekst:
          'Med «Korridor» (K), som står blant verktøyene når treningskart er slått på, synes kartet bare i et belte, og resten av arket er hvitt. Trykk punktene langs midten av beltet, eller «Langs hele løypa» for en korridor gjennom postene. Skal bare en del av løypa være korridor, velger du posten den går «Fra» og «til» i linja nede i kartet, og trykker «Lag korridor»: postene underveis ligger inni med ring og nummer, det er bare hvitt langs korridoren, og kartet synes ellers. «Hvitt utenfor korridoren» i panelet bytter mellom hele arket og bare langs korridoren, og hvor bredt det hvite er. Korridoren svinger mykt gjennom punktene, som en Bézier-kurve; «Myke svinger» i panelet kan slås av for rette stykker. Hvert punkt har sin egen bredde: dra i ↔ på kanten, så snevres korridoren inn eller åpnes der, og bredden glir jevnt til neste punkt. Flere korridorer i samme løype blir én åpning. Korridoren følger kartet, ikke arket, og er ikke med i arkmaler.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Område med eget kartinnhold',
        tekst:
          'Ulike deler av kartet kan være ulike treningskart: med «Område med eget kartinnhold» (A), som står blant verktøyene når treningskart er slått på, trykker du rundt en del av kartet — trykk på første punkt, dobbeltklikk eller Enter for å lukke. Velg i linja over hva området skal være før du tegner (kurvekart er valgt), eller endre det i panelet etterpå: et ferdig kart, eller symbolgruppene ett og ett under «Med i området». Utenfor gjelder «Kartinnhold» for hele kartet, så et område med «Normalt kart» gir vanlig kart i én del av et kurvekart. Lag så mange områder du vil; der de overlapper, gjelder det som ligger øverst. I kartet står omrisset stiplet i blått, og forhåndsvisningen viser kartet slik det blir. Området følger kartet, ikke arket, og står i løypene du velger.',
        mål: MÅL.verktøy,
      },
      {
        tittel: 'Innfelt kart til mikroorientering',
        tekst:
          'Med «Innfelt kart» (N), som står blant verktøyene når treningskart er slått på, tegnes et lite område en gang til i større målestokk på det samme arket. Trykk i to motstående hjørner rundt området, så legges kartet i et hjørne av arket der det dekker færrest poster. Mikropostene — dem løypa både kommer til og går fra inne i området — står bare i det innfelte kartet, mens posten løperen kommer inn på, og den hen går ut fra, står begge steder. Numrene er de samme som i løypa ellers, og ringene er like store. Dra i «område» i kartet for å velge et annet sted, i «flytt» for å flytte ramma på arket, og i hjørnene for å vise mer eller mindre. Målestokken settes i panelet, og der velger du også «Kartinnhold»: det innfelte kartet kan være et kurvekart, uten stier, i gråtoner eller et eget utvalg, mens kartet rundt er som før. Fargen på ramma, tykkelsen og strektypen står samme sted, og «Formen på ramma» gjør den til en oval eller en egen form du drar i punktene på.',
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
          'Lista viser postene med status, og hvem som har dem. På telefon åpner listeknappen i kartet den, og «Kart» tar deg tilbake.',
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
          'En tagg sier noe som gjelder flere poster: «Hardt underlag», «Stripses til gjerde», «Meldepost» eller «Postvakt». Noen tagger er noe som må ordnes før løpet, som «Trenger bukk» og «Må bygges». De har en rute foran seg, og hukes av når det er ordnet, på posten eller i «Postoversikt». Sett taggene under «Mer om posten» i postpanelet, eller på mange poster samtidig i «Postoversikt» (huk av postene og velg «Tagger»). «+ Ny tagg» lager en egen; kryss av for «Må ordnes før løpet» når den er et gjøremål. Et sjekkpunkt som gjelder en tagg, står bare i sjekklista til postene med taggen. Det som gjelder én bestemt post, legger du til under «Sjekkpunkter for denne posten» samme sted.',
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
          '«Postoversikt» viser alle postene i løypene. Tallene øverst er filtre: trykk på «Planlagt», «Trenger bukk» eller en merknad for å se bare de postene. Søket tar ord, eller koder slik de står i en melding: «31-38, 45». Grupper etter løype for å se hvor langt hver løype er kommet. Huk av poster, så kan du nederst gi alle samme status, tagger, utstyr eller notat, eller fordele dem til folk i klubben. «Angre» tar tilbake det siste. Hver får se sine egne oppgaver først.',
        mål: MÅL.områdeliste,
      },
      {
        tittel: 'Kommentarer i kartet',
        tekst:
          'Med kommentarknappen i kartet setter du en lapp der du trykker: «Stien er gjengrodd», «Bytt til post 54». Pila ved siden av tegner en pil med kommentar, og linjalen måler avstand (på telefon velger du «Pil» i linja som kommer fram, og «Mål avstand» ligger i kortet over fanen Poster). Slå på «Gjelder kartet» ved navnet under teksten, så følger lappen med til karttegneren. Svaret skrives i feltet nederst, med pila for å sende og kamera og mikrofon ved siden av; «Svar og løs» sender svaret og løser kommentaren. Endre, flytt og slett ligger bak «⋯» øverst, og postnummeret øverst åpner posten.',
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
          'I Spor laster du opp GPX- eller FIT-filer fra løperne under «Spor fra løpet» i «Velg og last opp spor». De lagres på serveren med alle punktene, så hele klubben ser dem, og ryddes etter et halvt år. Slå på sporene du vil se, og trykk «Spill av». Linja nederst i kartet har spill og pause (mellomrom), tidslinja (← og → hopper ti sekunder), farten (knappen med «10×» gir en glider, eller − og + på tastaturet) og starten: «Egen», «Felles», som lar alle starte samtidig, eller «Live». Høyreklikk i kartet (eller hold fingeren stille, eller Alt og et trykk) gir «Fellesstart herfra», fra et punkt du velger selv. Et trykk på en løper i lista lar kartet følge hen, og blyanten bak gir hen nytt navn (klokka heter ofte bare «Løper»). Kartet kan dreies med knappene øverst til venstre. «Visning» har «Spor bak» og «Farge etter fart». Ved hvert spor sjekker lista-tegnet det mot postene, pila ned gir fila som den ble lastet opp (til Livelox), og søppelbøtta sletter det. Fra Spor («Velg og last opp spor») viser dialogen bare sporene fra løpet.',
      },
      {
        tittel: 'Sammenligne et strekk',
        tekst:
          'Sporene fra et klokkeløp vet når løperen var ved hver post. Velg «Strekk for strekk» i linja nederst: da vises ett strekk om gangen, kartet dreies så strekket peker opp, og hele strekket står tegnet for alle løperne, grønt for den raskeste og mot rødt for den tregeste. «Spill av» lar alle starte samtidig ved posten, med de samme fargene og hele strekket bak løperen. Tabellen viser hvem som var raskest, hvor langt hver løp, omveien i forhold til rett linje og tempoet. Pilene øverst i kartet (eller ← og →) blar mellom strekkene, og «Hele løpet» går tilbake. Et spor lastet opp i «Loggspor» har ingen tider ved postene, så appen stempler det selv mot løypa i løypefila det passer best i, og tidene merkes «regnet». Klokkas stemplinger er flyttet dit sporet var nærmest posten, som i resultatlista. «Farge» over tabellen velger «Tid» (standard), «Vegvalg» eller «Løper». Vegvalg viser hvem som tok samme vei: løperne grupperes etter veien, får samme farge og bokstav (A har den raskeste), og over tabellen står beste tid og snittet for hvert vegvalg.',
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
        tittel: 'Eksportene i panelet',
        tekst:
          'Alt som kan tas ut av appen, står i panelet til høyre, med kartet framme: «Postene» (GPX til GPS og kartprogrammer, CSV og postoversikt som PDF), «Løypene» (IOF XML til tidtakingen og Eventor, bilder av løypene til kartarkivet og filene til Livelox), «Kartet» (georeferert bilde og Garmin-klokka) og «Filene» (løypefila og kartfila arrangementet bygger på). En rad med nedlastingstegnet gir fila med ett trykk; en rad med pil åpner eksporten med valgene, og «Alle eksportene» går tilbake. Løypefila peker på kartet under navnet det lastes ned med, så Purple Pen og OCAD finner det i samme mappe.',
        mål: MÅL.områdeliste,
      },
      {
        tittel: 'Bilder til kartarkivet, med høyderelieff',
        tekst:
          '«Løypene som bilder» under «Løypene» gir kartet med løypetrykket oppå, ett bilde per løype på arket den har i Utskrift eller i et eget utsnitt, i en ZIP. Bildene har plasseringen inne i seg, og world-fil og .prj ved siden av, så kartarkivet, QGIS og OCAD legger dem på plass. Har løypa gafling, kan hver variant vise postene i de andre greinene tonet ned. Kryss av for å få med nordlinjene, postbeskrivelsen og kartet uten løype. «Kartet som georeferert bilde» under «Kartet» gir hele kartet uten løyper. Er kartet georeferert i UTM, kan bildene få høyderelieff: velg «Svakt», «Middels» eller «Sterkt» under «Høyderelieff», så henter nettleseren Kartverkets terrengmodell og legger terrenget skyggelagt i morgenlys (alpenglow) under kartet. Valget huskes for hver eksport for seg.',
      },
      {
        tittel: 'Garmin-klokke',
        tekst:
          'Klokkeappen heter O-løyper (O-Loyper på klokker som ikke er satt til norsk). Kobler du klokka til arrangementet, viser den vei til postene og kan krysse dem av. Den kan også få o-kartet på kartskjermene sine. Arrangementet må være delt og kartet kalibrert først. Ber klokka om serveradressen, står den under koden i «Garmin-klokke», og skrives under «Serveradresse» i innstillingene til O-løyper i Connect IQ-appen på telefonen. Eldre klokker med lite minne (fēnix 5 og 6 uten Pro, Forerunner 55, 245, 645 og 935, Venu Sq og vívoactive 3) har ikke plass til hele appen. De har to mindre apper, som ikke ligger i Connect IQ-butikken og legges over på klokka med kabel: «O-løyper arrangør» til postene (rundt 60 av dem på de minste klokkene; da vises kompasset, og ikke kartet rundt posten) og «O-løyper løper» til klokkeløp. Klokker som kan dreie kartet (fēnix 7 og nyere, epix og Forerunner 165, 255, 265, 955, 965, 970) får hele o-kartet rundt postene som kartskjerm: telefonen tegner det i små fliser, og klokka henter dem der du er, med kursen opp, så lenge den har kontakt med telefonen. I et klokkeløp er det det samme kartet, med løypa tegnet inn, under «Kart» i løpemenyen. Der har også fēnix 5X, 5 Plus og 6 Pro, Forerunner 745 og 945 og andre klokker som ikke kan dreie kartet, det, med kartets opp øverst. Kartet langs løypa lagres på klokka før start, så det virker uten telefonen.',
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

export type Skjerm = Hjelpeområde

/** Det som gjelder tjenesten: uten det som er merket `arrangør`, når koblingen til arrangørsystemet er av. */
export function forTjenesten<T extends { arrangør?: true }>(liste: T[], arrangørsystem: boolean): T[] {
  return arrangørsystem ? liste : liste.filter((d) => !d.arrangør)
}

/** Veiledningen med stegene som gjelder tjenesten, se `forTjenesten`. */
export function veiledningFor(v: Veiledning, arrangørsystem: boolean): Veiledning {
  return arrangørsystem ? v : { ...v, steg: forTjenesten(v.steg, false) }
}

export const SKJERMHJELP: Record<Skjerm, Skjermhjelp> = {
  arrangement: {
    navn: 'Oppsett',
    ingress:
      'Det som gjelder løpet selv, og ikke kartet, løypene eller postene: hva det heter, hva det bruker av appen, og hvem som slipper inn. På telefon står det samme under «Mer».',
    kan: [
      {
        hva: 'Endre navnet, datoen eller serien',
        hvordan:
          '«Navn og dato» under «Om løpet». Navnet står øverst i postbeskrivelsen og i filnavnene, og de andre i klubben får det nye.',
      },
      {
        hva: 'Legge til eller ta bort deler av appen',
        hvordan:
          '«Moduler» under «Om løpet»: Kartendringer, Postutsetting og løypekontroll, Løypelegging og Spesialkart (treningskartene i Utskrift). Det du tar bort, blir ikke slettet, og kommer tilbake når modulen legges til igjen.',
      },
      {
        hva: 'Si hva som står ute på postene',
        hvordan:
          '«Postmarkering» under «Om løpet»: Emit (EKT), emiTag, merkebånd eller ingenting i terrenget. Sjekklistene foreslår det som passer. Med merkebånd, eller uten noe i terrenget, er streng modus av (det er ingen kode å taste), og stemplingsenhetene telles ikke.',
      },
      {
        hva: 'Velge trinnene en post går gjennom, og hva som skal sjekkes',
        hvordan:
          '«Trinn og sjekklister» under «Om løpet». Du finner det samme fra postlista i Poster.',
      },
      {
        hva: 'Gå gjennom oppsettet steg for steg',
        hvordan:
          '«Oppsettveiviser» under «Om løpet» tar deg gjennom kartet, hva slags løp det er, hva som står ute på postene, georefereringen, kartopplysningene, løypene og delingen, og hopper over det som alt er gjort.',
      },
      {
        hva: 'Dele løpet med klubben',
        hvordan:
          '«Del med klubben» under «Deling og tilgang», eller «Del» i toppbaren. Raden viser om alt er sendt, eller hvor mange endringer som venter.',
      },
      {
        hva: 'Gi enkelte tilgang, eller sende løypene til en løypekontrollør',
        hvordan:
          '«Tilganger» velger hvem i klubben som er med og hva de får gjøre (når tjenesten har brukere). «Lenker til enkelte løyper» gir en løypekontrollør bare løypene du krysser av. Står det «del først» ved raden, må løpet deles med klubben eller lagres på serveren først; raden åpner delingen.',
      },
      {
        hva: 'La løperne løpe løypene med klokka',
        hvordan:
          '«Løp med klokka» under «Deling og tilgang» gir en kode på seks sifre som løperne taster på Garmin-klokka. Resultatene og sporene ser du i Spor, der «Løp med klokka» også står, i ruta med løperne.',
      },
      {
        hva: 'Finne innloggingen din og bytte løp',
        hvordan:
          'Knappen med navnet ditt øverst til høyre åpner «Innlogging» (eller «Hvem er du?» med felles passord). «‹» øverst til venstre går tilbake til lista over arrangementer. På telefon står begge nederst under «Mer».',
      },
    ],
    veiledninger: ['toppbaren', 'deling'],
  },
  avspilling: {
    navn: 'Avspilling av spor',
    ingress:
      'Sporene fra løpet spilles av over kartet, med løypa. Du ser hvor alle var underveis, og kan sammenligne strekk for strekk.',
    kan: [
      {
        hva: 'Spille av og stoppe',
        hvordan:
          'Trykk på den runde spill-knappen nederst, eller mellomrom. Dra i tidslinja for å hoppe; ← og → hopper ti sekunder (med Shift et minutt). Knappen med farten («10×») åpner en glider med merkede hakk fra 1× til 50×; − og + på tastaturet gjør det samme. Tastene står også under valgene. Bak «Visning» velger «Spor bak» hvor mye av sporet som står igjen bak løperen (ett minutt til å begynne med). Løperne går jevnt i kartet, uten rykkene fra GPS-en; tidene regnes av sporet slik det ble tatt opp.',
      },
      {
        hva: 'Laste opp spor, eller velge hvem som spilles av',
        hvordan:
          '«Velg og last opp spor» nederst i ruta med løperne (på telefon: trykk på fanen «Spor» en gang til), der også «Løp med klokka» og «Som publikum» står. Er det ingen spor å spille av, står de samme valgene i et kort i kartet. Tallet ved siden av er hvor mange av sporene som er valgt. Er ruta lagt sammen, trykker du på overskriften i den først.',
      },
      {
        hva: 'Se avspillingen slik publikum ser den',
        hvordan:
          '«Som publikum» i ruta med løperne (på telefon: trykk på fanen «Spor» en gang til) viser avspillingen slik den som ikke er logget inn, ser den fra «Se sporene» på resultatsida: bare sporene i klokkeløpet (det siste, har arrangementet flere), klassevelgeren øverst, felles start og ingen navnebytte. «Resultater» viser resultatsida slik publikum ser den, inne i appen, og «Kart og spor» eller et strekk der går tilbake til avspillingen. Publikum ser den bare når løpet er offentlig og tidspunktet i «Kartet og sporene kan ses fra» er passert. «Tilbake til Spor» eller krysset gir deg sporene og valgene du hadde.',
      },
      {
        hva: 'Gå til appen',
        hvordan:
          'Krysset øverst til høyre lukker avspillingen og åpner arrangementene dine i appen. Løpet lagres ikke på enheten: avspillingen henter det fra serveren hver gang. «Se sporene» åpner alltid denne visningen, også når du har løpet i appen selv; ditt eget løp åpner du fra arrangementene, i Spor.',
      },
      {
        hva: 'La alle starte samtidig',
        hvordan:
          '«Felles» i linja nederst lar alle løpe fra sin egen start på samme tid, så du ser hvem som tar inn på hvem. Tiden regnes fra løperen gikk ut fra start, så oppvarmingen i sporet teller ikke. Fra «Se sporene» står den på; trykk på «Egen» for å se løperne slik de faktisk startet, med klokkeslett. «Live» ved siden av følger løpet i sanntid.',
      },
      {
        hva: 'La alle starte samtidig fra hver post',
        hvordan:
          '«Poster» i linja nederst lar løperne vente på hverandre ved hver post, og ta fatt på neste strekk samtidig. Den som venter, er en prikk, og ventingen teller ikke i tiden i lista. I en gaflet løype samles de ved postene alle har. Løpere uten tider ved postene, eller i en helt annen løype, er ikke med.',
      },
      {
        hva: 'Justere starten til en løper',
        hvordan:
          'Ligger en løper for langt fram eller bak, trykk på hen i lista og så på stoppeklokka som kommer fram. Spill av til løperen går ut fra start, og trykk «Startet der hen er nå», eller flytt starten ett eller ti sekunder om gangen. Pluss flytter løperen fram i sporet. Det gjelder bare hos deg, og «Nullstill» tar det bort.',
      },
      {
        hva: 'Lese løypa på tidslinja',
        hvordan:
          'Under tidslinja står strekkene, like lange som tiden de tok: for løperen du følger, ellers for den raskeste. Et trykk på et strekk viser bare det. Når en løper stempler, sprer en ring seg fra posten, og for løperen du følger, står strekktiden og hvor langt bak den beste det var. Pausene der ingen løper, som mellom dragene i en intervalløype, går på noen sekunder.',
      },
      {
        hva: 'Sammenligne løperne',
        hvordan:
          '«Sammenlign» øverst i ruta med løperne viser hele sporet til løperne du velger (høyst åtte), med tid, lengde, tempo og anslått tidstap, en graf over tiden bak eller farten langs løypa, «Her ble det avgjort» og alle strekkene. Pek på grafen, så viser kartet hvor alle var der. Trykk på et strekk for å se vegvalgene og hva de kostet når løperne regnes like sterke. Pek på en løper for å se i gult hvor hen tapte mest på den raskeste.',
      },
      {
        hva: 'Sette to løpere mot hverandre',
        hvordan:
          '«To og to» øverst i ruta viser hvem av to løpere som tjente tid hvor, og hvor mye av det som var veien og farten. «Vegvalget med lik styrke» sier hva vegvalget var verdt, uavhengig av hvem som er raskest. Trykk på et strekk: der de løp hver sin vei, går det streker mellom sporene i fargen til den som er raskest akkurat der.',
      },
      {
        hva: 'Fellesstart fra et punkt i kartet',
        hvordan:
          'Høyreklikk i kartet, eller hold fingeren stille på telefon, og velg «Fellesstart herfra». Alt og et trykk gjør det samme med én gang. Alle som var innom punktet, starter derfra samtidig. Da står det «Punkt» i linja nederst; trykk på det for å ta punktet bort.',
      },
      {
        hva: 'Se strekk for strekk',
        hvordan:
          'Velg «Strekk for strekk» i linja nederst. Kartet viser ett strekk om gangen, dreid så strekket peker opp (et veldig langt strekk legges på skrå). Først står hele strekket tegnet for alle løperne, farget etter tiden; «Spill av» lar alle starte fra posten samtidig, med de samme fargene. Farten settes ned så strekket tar minst et halvt minutt, og farten fra før kommer tilbake med «Hele løpet». Pilene øverst i kartet, eller ← og → på tastaturet, blar til forrige og neste strekk, og tallene under går rett til et strekk. Løp løperne ulike løyper eller gaflinger, velger du hvilken i den samme linja. Tabellen viser tid, lengde, omvei og tempo for hver løper. «Hele løpet» går tilbake.',
      },
      {
        hva: 'Spille av ett drag om gangen i en intervalløype',
        hvordan:
          'Velg «Drag» i linja nederst (den står der når løpet har drag). Alle starter samtidig, og pausene er borte. Kartet zoomer til draget, og resten av løypa står svakt. Pilene øverst, eller ← og → på tastaturet, blar mellom dragene, og ruta viser tida, lengden og tempoet hver løper hadde. Den som mangler starten eller slutten på et drag, er ikke med på det. Fra resultatsida åpner et trykk på «Drag 2» øverst i tabellen kartet rett i det draget.',
      },
      {
        hva: 'Se vegvalgene på strekket',
        hvordan:
          'Strekket farges etter tiden: grønt for den raskeste, og mot rødt for den tregeste. «Farge» over strekktabellen bytter: «Vegvalg» gir løperne som tok omtrent samme vei, samme farge og bokstav (A har den raskeste), med beste tid og snittet for hvert vegvalg, og «Løper» gir hver løper sin egen farge.',
      },
      {
        hva: 'Se løpet bakfra, som løperen',
        hvordan:
          'Trykk på en løper i lista eller i kartet. Øverst i kartet står da hvem kartet følger, og der velger du «Bakfra»: kameraet følger bak løperen hele tiden, med veien videre oppover i bildet. Hjulet eller to fingre bestemmer hvor nært det er. Det rolige kameraet ser samme vei gjennom et strekk og dreier sjelden. Vil du ha mer bevegelse, velger du «Levende» ved «Kamera bakfra» bak «Visning»; det svinger med løperen, og kan gjøre noen kvalme. «Oversikt» går tilbake, og valget huskes på enheten.',
      },
      {
        hva: 'Se løpet i 3D, over terrenget',
        hvordan:
          '«3D» under dreieknappene til venstre i kartet legger kartet, løypa og sporene over terrenget. Dra for å flytte, og snu og vipp med høyre museknapp, eller med to fingre (opp og ned for å vippe). Følger du en løper, velger du «3D» i linja øverst: da følger kameraet bak hen, skrått ned på kartet. Drar du i kartet, slippes løperen, og kartet blir stående i 3D. Bak «Visning» kan «Høyder i 3D» overdrives, så et flatt terreng synes bedre, og «Kamera bakfra» gjelder også her. Høydene hentes fra Kartverket første gang, så det trenger nett. Valget finnes bare for kart i Norge som er georeferert eller kalibrert.',
      },
      {
        hva: 'Se farten og pulsen gjennom løpet',
        hvordan:
          'Grafknappen i linja nederst (på telefon bak «Visning»), eller G, viser farten og pulsen til én løper under tidslinja, med postene som loddrette streker. Pek på grafen for å se tempoet og pulsen der, og hvor i kartet løperen var. Et trykk eller et drag flytter avspillingen dit. Grafen følger løperen du følger; ellers velger du hvem øverst i den. Pulsen kommer fra GPX- eller FIT-fila, også for spor som ble lastet opp tidligere, eller fra klokkeappen når løperen har svart ja til å sende den. Klokka spør «Send pulsen?» første gang et løp skal deles, og husker svaret; det endres med «Puls i sporet» i løpemenyen (langt trykk på OPP). Et løp klokka sendte uten puls, kan få den etterpå fra FIT-fila: last den opp under «Last opp et spor» på resultatsida /lop/<koden>, og svar «Legg til pulsen». Bare de som har tilgang til arrangementet, ser pulsen til løperne; publikum fra «Se sporene» ser bare farten, og sin egen puls når de er logget inn med det navnet sporet har.',
      },
      {
        hva: 'Vise løpet på en TV',
        hvordan:
          'TV-knappen i linja nederst (på telefon bak «Visning»), eller T, gir kartet hele skjermen, over en stripe med løpet, løperne, strekket og en stor klokke. Skjermen holdes våken. Del den så med TV-en: «Skjermdeling» i Kontrollsenter til en Apple TV, eller «Cast» i menyen i Chrome til en Chromecast. Et trykk i kartet starter og stopper løpet. Knappene forsvinner når ingen rører skjermen, og kommer igjen når du rører musa eller skjermen. «Avslutt TV-visningen» eller Escape går tilbake. Safari på iPhone har ikke fullskjerm: legg appen på hjemskjermen og hold telefonen på tvers, så fyller kartet mest.',
      },
      {
        hva: 'Følge eller skjule en løper',
        hvordan:
          'Trykk på løperen i lista, eller på navnelappen i kartet. Løperen er en pil i løpsretningen. Kartet panorerer da ikke etter løperen: det står stille, zoomet så hele strekket løperen tar fatt på, synes (og de neste, når de står i samme område), og glir videre til de neste strekkene når løperen er gjennom dem. Zoomer du selv, holder kartet den zoomen videre. Mens sporene spilles av, ligger postringene og numrene i kartet under sporene, og når kartet dreies, står numrene der de står i løypa, med tallene rett vei. Med «Kursen opp» (kompasset i linja øverst) dreies kartet så strekkene som kommer, går oppover: appen ser over hele løpet og holder samme retning over flere strekk, og dreier mykt bare der løypa svinger mye. Trykk på «Kursen opp» for å låse nord opp. Krysset i linja øverst, et trykk til på løperen, eller å dra kartet, slipper hen. Øyet foran navnet skjuler løperen i kartet for deg, så lenge noen er skjult, står det øverst i ruta hvem det er, med «Vis igjen». Et trykk på raden eller øyet gjør det samme. Står løperne samlet, legges navnelappene under hverandre.',
      },
      {
        hva: 'Se alle gaflingene i løypa',
        hvordan:
          'Er løypa gaflet, viser kartet alle gaflingene i den: postene og strekkene i alle greinene, med en pil i løpsretningen, og numre som «3/4» der gaflingene har ulikt. Følger du en løper, står gaflingen hen løp fram, med sine egne numre, og de andre greinene svakt. Det samme gjelder gaflingen til strekket du ser på i «Strekk for strekk».',
      },
      {
        hva: 'Gi en løper nytt navn',
        hvordan:
          'Blyanten bak løperen i lista gir et felt med navnet: skriv det nye og trykk Enter eller «Lagre». Navnet gjelder for hele klubben, også i resultatlista til klokkeløpet, og står fast selv om klokka sender mer etterpå. Blyanten står for den som kan føre i arrangementet, og bare ved spor som ligger på serveren.',
      },
      {
        hva: 'Skjule eller slette et spor for alle',
        hvordan:
          'Blyanten bak løperen i lista har også «Skjul for alle» og «Slett sporet …». Et spor som er skjult for alle, står på serveren som før, men spilles ikke av for noen — heller ikke for publikum fra resultatsida. Løperen står da under «Skjult for alle» nederst i ruta, også strekk for strekk, og et trykk på navnet («Vis igjen») tar hen fram. Rett etterpå står «Angre» øverst. I «Velg og last opp spor» er sporet merket «Skjult for alle», med et øye som gjør det samme. «Slett» fjerner sporet for godt (du blir spurt først); resultatet i klokkeløpet står. Øyet foran navnet skjuler bare løperen i kartet ditt, så lenge du ser på. Blyanten står for den som kan føre i arrangementet, og bare ved spor som ligger på serveren.',
      },
      {
        hva: 'Flytte og dreie kartet',
        hvordan:
          'Dra for å flytte og bruk hjulet eller to fingre for å zoome. Kartet dreies med to fingre, med høyre museknapp (eller Ctrl og dra), eller med pilene øverst til venstre. Kompasset over dem setter nord opp igjen. «3D» under dem legger kartet over terrenget.',
      },
      {
        hva: 'Velge klasse',
        hvordan:
          'Har løpet flere klasser, velger du klassen du vil følge i nedtrekket øverst (i Spor på telefon: trykk på fanen «Spor» en gang til). Klassene er de som står på løypene i løypefila, og løperne valgte sin på klokka eller da sporet ble lastet opp. Kartet viser løypa, og bare løperne i klassen spilles av. Er du logget inn og har løpt selv, åpner den i klassen din. «Alle klasser» viser alle samtidig, og da står alle postene uten strekk til du følger en løper: kartet viser løypa hen løp. Spor i appen og avspillingen publikum ser, virker likt her. Slår du på et spor i «Velg og last opp spor» som ikke er i klassen, byttes det til «Alle klasser».',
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
          '«Visning» (tegnet med glidere i linja nederst) har «Spor bak» («Alt» for hele sporet, eller en lengde du skriver i feltet: 45 er sekunder, 1:30 er minutter og sekunder; − og + gjør den ett sekund kortere eller lengre, ti sekunder med Shift, og holdt inne fortsetter de), som velger hvor lang hale hver løper har, og «Farge etter fart», som farger sporet fra rødt der løperen gikk tregt til grønt der det gikk fort. Ytterkanten av sporet har da fargen til løperen, den samme som navnelappen, så du ser hvem som er hvem. De små prikkene langs sporet står med 15 sekunders mellomrom: tett der det gikk sakte, glissent der det gikk fort.',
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
          'Første gang (og bak «Nytt» når du har løp) står «Kartendringer», «Postutsetting og løypekontroll» og «Løypelegging» valgt. Trykk på dem du ikke trenger, så tas de bort, legg til «Spesialkart» om du skal lage treningskart, og så «Fortsett». Bare modulene du velger, står framme i løpet: uten Løypelegging ingen Løyper-fane, uten Postutsetting ingen Poster, uten Kartendringer ingen kartredigerer, og uten Spesialkart ingen treningskart i Utskrift. Utskrift og Eksport er alltid med. Modulene endres under «Moduler» i Oppsett, og deles med klubben: den som blir med, får de samme.',
      },
      {
        hva: 'Starte et nytt løp',
        hvordan:
          'Trykk «Nytt», velg modulene og «Fortsett», velg bakgrunnskartet (OCAD, OpenOrienteering Mapper eller et bilde), gi løpet navn og dato, og trykk «Åpne arrangementet». Har du alt lagt løypene i Purple Pen eller OCAD, kan du ta med løypefila.',
      },
      {
        hva: 'Sette opp en trening eller et nærløp',
        hvordan:
          'Oppsettveiviseren spør i steget «Løpet» om normen skal følges. Svarer du «Trening eller nærløp», får postene bare trinnene «Satt ut» og «Hentet inn», streng modus slås av, og kartet kan skrives ut med klubbens utskriftsinnstillinger. Trinnene og streng modus endres senere i «Trinn og sjekklister» under Oppsett.',
      },
      {
        hva: 'Velge om løpet går med Emit, emiTag eller merkebånd',
        hvordan:
          'Oppsettveiviseren spør i steget «Poster» hva som står ute på postene: Emit (EKT), emiTag, merkebånd eller ingenting i terrenget. Åpner du løpet uten veiviseren, får du det samme spørsmålet med en gang. Er det ikke bestemt ennå, går du bare videre, og velger det under «Postmarkering» i Oppsett.',
      },
      {
        hva: 'Rette, georeferere eller sammenligne et kart uten å lage et løp',
        hvordan:
          'Trykk «Nytt», velg bare «Kartendringer» (første gang står valget rett på startsida) og «Fortsett med kartet», velg kartfila og gi kartet et navn — ingen dato. Det åpnes rett i Kart, med bare Kart, Utskrift og Eksport, og står under «Kart uten løp» på startsida. I Utskrift skriver du ut kartet uten løyper: arket står midt på kartet og kan flyttes, og rammer, tekst og logo legges på som vanlig. Vil du legge løyper på det senere, gir du det en dato under «Navn, eller gjør om til løp» i Oppsett.',
      },
      {
        hva: 'Slette et arrangement',
        hvordan:
          'Trykk søppelbøtta ved arrangementet. Til vanlig slettes det bare fra denne enheten; ligger det på serveren, står det der videre for klubben. Er du eier av arrangementet på serveren, kan du krysse av «Slett også fra serveren, for alle»: da er det borte for alle som har tilgang. Et arrangement merket «På serveren» som du eier, har også en søppelbøtte, og slettes da fra serveren. Det legges i papirkurven, der en administrator kan hente det tilbake i 30 dager; etterpå slettes det for godt.',
      },
      {
        hva: 'Bruke et kart fra kartarkivet',
        hvordan:
          'Kartarkivet er for dem en administrator har gitt tilgang til det (og for administratorene), og for dem som har fått enkelte kart derfra: de ser bare de kartene, og i arkivet står det «Gitt til deg» ved dem. Har du tilgang, og det ligger kart i arkivet du kan se, står bolken «Kartarkivet» på startsida med de nyeste kartene, og knappen «Kartarkiv» øverst ved siden av «Nytt» og «Bli med». Trykk på et kart i bolken, så starter du et nytt løp med det: velg modulene, og kartet står valgt som bakgrunnskart i skjemaet. «Kartarkiv» øverst (eller «Alle … kart» i bolken) åpner hele arkivet. Det samme valget står bak «Nytt» som «Velg fra kartarkivet» under feltet for bakgrunnskartet. Øverst velger du «Tabell», med navn, karteier, år, ekvidistanse og fil for hvert kart, eller «Kart og tabell», der oversiktskartet med omrisset av kartene står ved siden av. Omrisset er oransje for skogkart, blått for sprintkart og lilla for andre kart, og «Norm» i tabellen sier hvilken kartnorm kartet følger. «Alle», «Skog», «Sprint» og «Annet» øverst i kartet viser bare de kartene. Trykk på et omriss, så merkes kartet i tabellen (ligger flere kart oppå hverandre, merkes det minste først, og et nytt trykk på samme sted merker kartet under); trykk på en rad, så merkes omrisset i kartet. «Søk» siler lista. Til vanlig står bare klubbens egne kart framme; kart som eies av en annen klubb (med eller uten bruksavtale), kommer fram når du trykker «Andre klubbers kart» øverst (knappen er fylt når de vises) (valget huskes på enheten, og gjelder også bolken på startsida). Trykk «Bruk …» (eller dobbeltklikk på raden): kartet hentes fra tjenesten og brukes som om du hadde valgt fila selv, og kartopplysningene følger med inn i løpet.',
      },
      {
        hva: 'Legge kart i kartarkivet (bare for en administrator)',
        hvordan:
          'Trykk «Kartarkiv» øverst på startsida eller «Legg til og endre …» i bolken «Kartarkivet» (også «Innlogging» nederst på sida, så «Kartarkivet …»). Kartarkivet fyller nesten hele skjermen: oversiktskartet til venstre, og lista over kartene til høyre (med «Søk» øverst). På telefon står de ikke ved siden av hverandre: «Liste» og «Kart» øverst bytter mellom dem, og et kart du trykker på i oversiktskartet, står med navnet under kartet — trykk der for opplysningene. Trykk «Legg til kart» øverst, eller slipp OCAD- eller OpenOrienteering Mapper-fila hvor som helst i kartarkivet. Ruta til høyre blir da skjemaet for det nye kartet, og til venstre står kartet selv tegnet, så du kan lese karteieren, årstallene og ekvidistansen av kolofonen: zoom med hjulet (eller to fingre) og dra. «Oversiktskart» over det viser omrisset i terrenget. Kartene brukes i mange løp, så skjemaet ber om alt på én gang. Øverst står hvor mye som er fylt inn, og hva som mangler. «Må med» (merket med *) er navn og filnavn i arkivet, kartnormen, karteieren, ekvidistansen og året kartet ble utgitt — kartet kan ikke legges inn uten dem. Normen leser appen av fila (av målestokken og symbolnumrene: 1:5 000 og større er sprint, 1:7 500–1:15 000 skog); stemmer den ikke, velger du en annen, og følger kartet ingen av dem, velger du «Annen norm, eller ingen» og skriver hvilken. «Bør med» er kartnavnet slik det står på kartet, når det sist ble revidert, og hvem som har laget det (én linje for konstruksjon, synfaring, rentegning og revisjon, med hvem og når). Under «Mer om kartet» står beskrivelsen og om kartet er godkjent av kretsen. Er kartet en del av et større kart i arkivet, velger du det under «Eierskap og merknader» → «Utsnitt av et større kart». Karteieren står fylt inn med klubbens eget navn. Eier en annen klubb kartet, skriver du den i stedet, og da krysses «En annen klubb eier kartet» av av seg selv (du kan også krysse den av og på selv). Har klubben en avtale med eieren om å bruke kartet, krysser du av «Vi har en bruksavtale for kartet» rett under, og skriver vilkårene i merknadene under «Eierskap og merknader», sammen med kontaktperson og hvor lenge avtalen gjelder. Et kart en annen klubb eier, står bare framme når «Andre klubbers kart» øverst er trykket inn, og lista merker det «Bruksavtale» eller «Annen klubb, uten avtale». I oversiktskartet, i tabellen og på kortene på startsida står karteieren da under navnet. Trykk så «Legg i kartarkivet» nederst. Om hvem som har laget kartet skal trykkes på arket, velges i hvert løp, ikke i arkivet. Omrisset i oversiktskartet følger høydekurvene og resten av kartet rundt dem (også en by eller et jorde uten kurver i kanten), så rammer, tittel og tegnforklaring rundt kartet ikke kommer med; har kartet for få kurver til det, blir omrisset et rektangel rundt hele fila. Appen finner kartet i terrenget av georefereringen i fila, og sier fra om det havner urimelig stort — da retter du det i OCAD først. Er kartet ikke georeferert, kan det legges inn likevel, men bare for administratorene, til du har georeferert det med «Georeferer kartet …» under «Fila». Et nytt kart er bare for administratorene; sett «Hvem ser kartet» til «Alle med tilgang til kartarkivet» når andre skal få bruke det, eller til «Bare meg» for et kart du vil ha for deg selv: da ser ingen andre det, heller ikke de andre administratorene. Skal bare noen få ha kartet, søker du dem opp under «Gi kartet til enkelte brukere» samme sted og trykker «Gi kartet». Under «Fargeoppsett til utskriften» krysser du av klubbens fargeoppsett som passer til kartet: de står først i «Kartets farger» i utskriften for løp laget av kartet.',
      },
      {
        hva: 'Endre et kart i kartarkivet (bare for en administrator)',
        hvordan:
          'Trykk på kartet i lista til høyre, eller på omrisset eller navnet i oversiktskartet. Ligger flere kart oppå hverandre, velger det første trykket det minste, og hvert nye trykk på samme sted velger kartet under. Ruta til høyre viser da alt om kartet, og «Alle kartene» øverst (eller Escape) går tilbake til lista. «Forhåndsvis kartet» ved siden av «Bruk kartet» (eller «Kartet …» over oversiktskartet) tegner selve kartfila til venstre, så du ser kartet og kan lese av kolofonen; «Vis oversiktskartet» går tilbake. Står «Mangler» ved et kart i lista, mangler noe av det som må med; skjemaet sier hva øverst. «Bruk kartet» øverst starter noe nytt med kartet: velg modulene, et løp eller bare kartendringer. «Hvem ser kartet» bytter mellom «Bare meg» (et privat kart, som bare du ser og kan endre — står med «Privat» i lista), «Bare administratorer» og «Alle med tilgang til kartarkivet», og lagres med en gang. Gjør du et kart privat, blir det ditt, også om en annen la det inn. Under «Gi kartet til enkelte brukere» søker du opp dem som skal ha akkurat dette kartet, og trykker «Gi kartet» (også medlemmer som ikke har logget inn ennå): de ser det og kan lage løp med det, uansett hva som er valgt over og uten tilgang til resten av kartarkivet, men kan ikke endre det. OCAD-fila kan de bare laste ned når de har «Kartarkiv: laste ned» under «Brukere og tilganger …». «Ta bort» tar kartet fra dem igjen. Lista merker kartet med hvor mange det er gitt til. En superadministrator ser de private kartene til alle i superadmin-modus, merket «Privat for …», og kan fjerne dem som er blitt liggende. Resten står i ett skjema, som når kartet ble lagt inn: «Må med», «Bør med», «Mer om kartet» og «Eierskap og merknader». «Les normen fra fila» leser normen av målestokken og symbolnumrene i fila. Normen avgjør fargen i oversiktskartet: oransje for skog, blå for sprint, lilla for annet, og «Alle», «Skog», «Sprint» og «Annet» øverst i oversiktskartet viser bare de kartene. Når noe er endret, står «Lagre endringene» og «Angre» nederst; går du fra kartet uten å lagre, spør appen først. Merknadene om avtalen og vilkårene kan skrives inn lenge etter at kartet ble lagt inn. Under «Fila» slipper du en ny utgave av fila for å bytte den, og «Finn omrisset på nytt» regner omrisset etter høydekurvene for et kart som ble lagt inn før det. Et kart uten omriss kan ikke gis til andre: er det ikke georeferert, trykk «Georeferer kartet …»; lagt inn før omrisset fantes, prøv «Finn omrisset». «Fjern fra arkivet» tar det ut, men løp som alt bruker det, beholder kartet.',
      },
      {
        hva: 'Georeferere et kart i kartarkivet (bare for en administrator)',
        hvordan:
          'Et kart uten georeferering er merket «Ikke georeferert» i lista. Velg det, og trykk «Georeferer kartet …» under «Fila» (for en OCAD-fil). Kartet åpnes ved siden av et bakgrunnskart (velg Kartverket eller flyfoto, og søk opp stedet). Flytt begge så siktekorsene står på det samme stedet — en stikryssing, et hushjørne eller en tydelig steinblokk — og trykk «Legg til punkt». Det trengs minst tre punkter, spredt over kartet; avviket for hvert punkt står under kartene, så du ser om ett av dem bommer. Målestokken står i fila, så punktene bare dreier og flytter kartet. Trykk «Bruk georefereringen»: georefereringen skrives inn i en kopi av fila, som byttes inn i arkivet, og omrisset kommer i oversiktskartet. Da kan kartet gis til andre under «Hvem ser kartet». Et kart som alt er georeferert, kan rettes med «Georeferer på nytt …». Er kartet fra OpenOrienteering Mapper, georefererer du det i Mapper og bytter fila.',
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
          'Alt står under «Dine arrangementer», delt i «Denne uka», «Kommende», «Tidligere» og «Kart uten løp». Er du logget inn, står også de du har tilgang til på serveren i lista, merket «På serveren»; trykk på kortet, så hentes kartet og løypene til enheten.',
      },
      {
        hva: 'Finne fram blant mange løp og treninger',
        hvordan:
          'Har du mange arrangementer, står valget «Alle · Løp · Treninger · Kart» og et søkefelt over lista. En trening er et løp som bruker treningens trinn (bare «Satt ut» og «Hentet inn»), slik du velger i steget «Løpet» i oppsettveiviseren. Søket finner hvert ord i navnet, datoen eller serien, så «sprint 2025» finner sprinten fra 2025. Valget huskes på enheten. Mange tidligere løp deles per år, med det nyeste året åpent. Arrangementer i samme serie står som ett kort; trykk på det for å se dem.',
      },
      {
        hva: 'Samle arrangementer som hører sammen i en serie',
        hvordan:
          'Åpne løpet, gå til Oppsett (på telefon: «Mer») → «Navn og dato», og skriv navnet på serien under «Serie (valgfritt)», for eksempel «Tirsdagstreninger høst 2026» eller «KM-helga». Seriene som finnes, foreslås mens du skriver. På startsida står arrangementene i samme serie som ett kort med antallet og datoene; trykk på det for å se dem. Serien deles med klubben, og tømmer du feltet, er arrangementet ikke i serien lenger.',
      },
      {
        hva: 'Skrive ut og løpe en trening fra treningsbiblioteket',
        hvordan:
          '«Treningsbiblioteket» på startsida viser treningene klubben har lagt ut, uten fast dato, for alle som er logget inn. Trykk på en trening for beskrivelsen, koden på klokka og løypene. «Skriv ut» ved løypa åpner arket i riktig størrelse: velg «Faktisk størrelse» (100 %) i utskriften, så målestokken stemmer. Tast koden i klokkeappen O-løyper og løp når det passer; «Resultater og spor» viser hvordan det gikk for deg og de andre.',
      },
      {
        hva: 'Se hvor langt utsettingen er kommet, og om noe står igjen i skogen',
        hvordan:
          'Kortet til hvert løp har en statuslinje, også for løpene som bare ligger på serveren. Før løpet står det hvor mange poster som er satt ut («18 av 32 satt ut»), med en linje som fylles; den blir gul når løpet er i dag eller i morgen og ikke alt er satt ut. Når innhentingen har begynt, og etter løpsdagen, står det hvor mange poster som står ute, i rødt til alt er hentet inn («Alt hentet inn»). Poster med problem står i et rødt merke ved siden av. Uten trinnet «Hentet inn» kan appen ikke vite hva som er hentet, og da står det ingenting om tidligere løp. Er løpet delt, hentes det klubben har sendt, fra serveren hver gang startsida vises, så tallene er ferske uten at du åpner løpet; det du ikke har fått sendt selv, blir stående. Uten dekning står tallene fra sist enheten hadde kontakt.',
      },
      {
        hva: 'Legge appen på telefonen',
        hvordan:
          'På en telefon eller et nettbrett står «Legg … på telefonen» øverst på startsida til appen er installert. Trykk «Installer» (Android), eller trykk på Del-knappen i Safari og velg «Legg til på Hjem-skjerm» (iPhone og iPad). Da åpnes appen fra hjemskjermen i fullskjerm og virker uten dekning, og nettleseren rydder ikke bort kartene og løpene den har lagret. «Ikke nå» skjuler forslaget i 30 dager. Uten forslaget: i Chrome på Android ligger «Installer app» eller «Legg til på startskjermen» i menyen bak de tre prikkene.',
      },
      {
        hva: 'Få en ny versjon av appen',
        hvordan:
          'Appen ser etter en ny versjon når du åpner den, og tar den i bruk før den viser noe («Henter ny versjon …»). Kommer det en mens du holder på, hentes den i bakgrunnen og venter til neste gang du åpner appen, så den ikke avbryter deg. Vil du ha den nå, trykker du «Se etter ny versjon» nederst på startsida.',
      },
      {
        hva: 'Endre navnet ditt',
        hvordan:
          'Trykk på navnet ditt øverst på sida. Navnet står på det du krysser av og skriver. Er du logget inn, kommer navnet fra innloggingen (Eventor eller brukeren din), og trykket åpner «Innlogging».',
      },
      {
        hva: 'Bruke en KI-assistent (som Claude) med arrangementene dine',
        hvordan:
          '«Innlogging» nederst på sida (eller knappen med navnet ditt øverst til høyre i et løp), så «Kopier adressen» under «KI-assistenter». Legg adressen til som en egen kobling (MCP, «custom connector») i assistenten. Den sender deg hit for å logge inn, og du velger om den bare skal lese, eller også skrive og svare på kommentarer i ditt navn. Assistenten ser bare arrangementene du er med i, og får aldri gjøre mer enn du får i hvert av dem: med Innsyn kan den lese, med Felt også kommentere. Spør for eksempel hvor langt utsettingen er kommet, hva som gjenstår på en post, hvor lange dragene eller gaflingene i en løype er, eller, i et arrangement du eier, hvordan det gikk i et løp med klokka (da får assistenten navnene og tidene til løperne). Den fører ikke status på postene. «Koble fra» ved assistenten i samme liste tar tilgangen bort med en gang. Raden står bare når tjenesten har slått det på.',
      },
      {
        hva: 'Gi noen tilgang til kartarkivet, eller gjøre noen til administrator (bare for en administrator)',
        hvordan:
          '«Innlogging» nederst på sida, så «Brukere og tilganger …» (med egne brukere på serveren: «Brukere og invitasjoner …»). Alle som har logget inn, står i lista. Velg i lista ved navnet hva hen skal kunne med kartarkivet: «Kartarkiv: bruke» gir kartene til å legge løyper på og skrive ut PDF-er, men ikke OCAD-fila — appen tilbyr den ikke, og lagrer den ikke på enheten, så kartet hentes fra tjenesten hver gang appen åpnes (og trenger nett da). «Kartarkiv: laste ned» gir også kartfila. «Uten kartarkiv» tar tilgangen bort. Velg «Administrator» i lista ved navnet for den som skal styre brukerne, kartarkivet og klubbens logoer og fargeoppsett. Med Eventor kan du søke opp et medlem som ikke har logget inn ennå, under «Legg til noen som ikke har logget inn ennå», og gi tilgangen på forhånd. En superadministrator og den som er administrator gjennom rollen i klubben i Eventor, kan ikke endres her.',
      },
      {
        hva: 'Sette klubbprofilen og klubbens utskriftsinnstillinger',
        hvordan:
          'For administratorer: «Innlogging» nederst på sida, så «Klubbprofilen …». Med felles passord står «Klubbprofil» rett nederst på sida. Der setter du kortnavnet, fargene, klubbmerket og nordpila arkmalene får (malene med «skråbånd» tegner nordpila selv, i fargene), godkjenningsmerket til kretsen (en SVG med «{år}» i teksten der året skal stå), og utskriftsinnstillingene oppsettveiviseren tilbyr for en trening eller et nærløp: om løypetrykket blandes med kartet, fargen, størrelsen på ringer, streker og numre, og hvor tykke høydekurver, stup og andre streker blir. «Nye utskriftsinnstillinger» starter med et forslag: ringer forstørret fra 1:15 000, blandet løypetrykk og høydekurver på høyst 125 % av tykkelsen i kartfila. «Dette gjør innstillingene» viser hva valgene gir. Kryss av «Forhåndsvalgt for trening og nærløp» på dem som skal gjelde når ingen velger noe annet, og trykk «Lagre for klubben». Arrangementer som finnes fra før, endres ikke.',
      },
      {
        hva: 'Se hvilke arrangementer som ligger på serveren, be om tilgang eller slette (bare for en administrator)',
        hvordan:
          '«Innlogging» nederst på sida, så «Arrangementer på serveren …». Du ser navnet, datoen og hvem som har tilgang til hvert arrangement, men ikke løypene og postene. «Be om tilgang» sender en forespørsel til eierne, med en melding om du vil; de får spørsmålet neste gang de åpner appen, og arrangementet står på startsida, merket «På serveren», når de har sagt ja. «Slett» tar arrangementet bort for alle og legger det i papirkurven nederst i samme dialog. Eieren kan også slette det selv fra startsida, og da havner det i den samme papirkurven. Derfra kan du eller en annen administrator trykke «Gjenopprett» i 30 dager, og løpet kommer tilbake slik det var; etterpå slettes det for godt. Er tjenesten koblet til arrangørsystemet, får det beskjed når løpet slettes, og koblingen der fjernes — etter en gjenoppretting kobles løpet på nytt der.',
      },
      {
        hva: 'Svare en administrator som ber om tilgang til løpet ditt',
        hvordan:
          'Er du eier av et arrangement og en administrator har bedt om tilgang, kommer «Forespørsel om tilgang» opp når du åpner appen. Velg nivået og trykk «Gi tilgang», eller «Avslå» — for eksempel når hen skal løpe løpet og ikke skal se løypene. «Senere» lar spørsmålet ligge til neste gang.',
      },
      {
        hva: 'Åpne alle arrangementene på serveren (bare for en superadministrator)',
        hvordan:
          '«Innlogging» nederst på sida, så «Slå på superadmin-modus». Da er du eier i alle arrangementene, også dem du ikke er med i, og de står på startsida, merket «På serveren». En rød ramme rundt skjermen viser at modusen er på; «Avslutt» øverst i ramma slår den av, og den slår seg av selv etter åtte timer.',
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
        hva: 'Forkaste endringene siden siste versjon',
        hvordan:
          'På telefon: trykk på fanen Kart en gang til, og «Forkast» ved siden av «Lag kartversjon». På bred skjerm: «Forkast» i verktøyraden. Appen spør først, og det kan ikke angres. Er utkastet felles, står det de andre har tegnet. Skal du tilbake til en eldre versjon, velger du «Kartfil og kartversjoner» i kartmenyen og «Ta i bruk» ved den.',
      },
      {
        hva: 'Se om andre endrer det samme',
        hvordan:
          'Tegnet med tallet ved navnet på løpet viser hvem andre som er inne, og om noen har endringer som ikke er kommet fram. Retter noen andre i kartet samtidig, står en beskjed over det: dere tegner da i det samme utkastet.',
      },
      {
        hva: 'Gjøre et kart uten løp om til et løp',
        hvordan:
          'Oppsett → «Navn, eller gjør om til løp», og fyll inn datoen. Da kommer Løyper og Poster fram, og kartet kan deles med klubben.',
      },
      {
        hva: 'Kalibrere, fylle inn kartopplysninger og avgrense arbeidsområdet',
        hvordan:
          'Trykk en gang til på Kart-fanen (også på telefon) for kartmenyen.',
      },
      {
        hva: 'Bytte karttegner når kartet ser feil ut',
        hvordan:
          'Kartet tegnes med «Rask karttegning», så det ikke hakker når du zoomer og flytter deg. Ser noe feil ut på enheten din: kartmenyen → «Rask karttegning» slår den av, og på igjen samme sted. Valget gjelder bare denne enheten, og ikke kart som er bilder.',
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
          'Velg et verktøy langs kanten, eller et symbol i sidepanelet, og tegn i kartet. På telefon: trykk «Tegn» i kartet og velg symbolet, og trykk på symbolet øverst for å bytte det. Hold pekeren over et verktøy for hva det gjør, og trykk «?» på tastaturet for alle hurtigtastene.',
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
        hva: 'Rette i kartet flere samtidig',
        hvordan:
          'I et delt løp er utkastet felles: det dere tegner, kommer fram hos hverandre etter noen sekunder. En hånd med navnet på viser hva hver av de andre har valgt, og et trykk på et navn i kartet tar deg dit. Det de har endret, er merket med fargen deres (U slår det av og på). Angre og «Forkast» gjelder bare dine egne endringer.',
      },
      {
        hva: 'Velge når to har endret det samme objektet',
        hvordan:
          'Det står under «Velg hva som gjelder» i sidepanelet (på telefon: nederst i Kart). Trykk på objektet for å se begge utgavene i kartet, og velg «Bruk» eller «Behold». Det samme gjelder når en ny kartversjon har endret noe du holdt på med.',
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
          'I «Rapport» i «Sammenlign kart»: velg en rapport (eller «Ny rapport») under «Lagre i rapporten» og trykk «Lagre». «Rapporter til karttegneren» i kartmenyen åpner rapportene klubben har lagret. Der retter du kommentarene, flytter eller tar ut endringer, legger til endringene fra kartredigereren, og lager PDF, GPX og GeoJSON på nytt. «Sammenlign kart» i rapporten åpner kartet i bruk mot originalen, så nye forskjeller kan legges i den samme rapporten. Er originalen en fil fra disken, ber rapporten om fila igjen når PDF-en lages. Arrangementet må være delt med klubben.',
      },
    ],
    veiledninger: ['kart-kom-i-gang', 'kartredigerer'],
  },
  løyper: {
    navn: 'Løyper',
    ingress: 'Løypeleggingen: poster, rekkefølge, strekk, terrengpåtrykk, klasser og kvalitetskontroll.',
    kan: [
      {
        hva: 'Forkaste endringene siden siste versjon',
        hvordan:
          'På telefon: trykk på fanen Løyper en gang til, og «Forkast» ved siden av «Lagre som versjon …». På bred skjerm: «Forkast utkastet» nederst i sidepanelet. Appen spør først, og det kan ikke angres. Skal du tilbake til en eldre versjon, velger du «Versjoner» og «Ta i bruk» ved den.',
      },
      {
        hva: 'Se om andre endrer det samme',
        hvordan:
          'Tegnet med tallet ved navnet på løpet viser hvem andre som er inne, og om noen har ulagrede endringer i løypene. En hånd med navnet på peker på posten hver av dem holder på med, og ringen er merket i den samme fargen. Endrer noen løypene samtidig, står en beskjed over kartet — snakk sammen før dere lager hver deres versjon, for den enes endringer kommer ikke med i den andres.',
      },
      {
        hva: 'Finne igjen løypeutkastet når en annen har laget en ny versjon',
        hvordan:
          'Utkastet ditt ligger på versjonen du laget det på, og en beskjed øverst sier fra om det. «Sammenlign» viser hva som skiller det fra versjonen i bruk. «Ta opp igjen» går tilbake til den gamle versjonen på denne enheten, med utkastet. Lagrer du det, blir det en ny versjon for alle, uten det den andre endret.',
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
          'Velg verktøyet langs kanten (eller høyreklikk i kartet) og trykk der posten skal stå. Statuslinja viser strekklengde og retning (i luftlinje) mens du peker eller drar.',
      },
      {
        hva: 'Velge hva slags løype det er',
        hvordan:
          '«Innstillinger» øverst i panelet for løypa, så «Løypetype»: vanlig, gaflet, intervaller, klype-O, tsjekkisk stafett eller poengløype. Panelet for posten viser bare det som hører til typen. Skal kartet byttes eller vendes underveis, krysser du av «Kartbytte eller kartvending underveis», og velger «Kartbytte» eller «Kartvending» på posten der det skjer.',
      },
      {
        hva: 'Endre navnet, klassene, stigningen, nummereringen eller målestokken til en løype',
        hvordan:
          '«Innstillinger» øverst i panelet for løypa. Et nytt trykk lukker dem, så postlista får plassen. En rød prikk på knappen sier at klassene ikke stemmer med klasseplanen, eller at lengden må måles på nytt. Lengden måles langs strekene, med knekkene du har lagt selv, men ikke med buene rundt ringene til poster et strekk går gjennom.',
      },
      {
        hva: 'Måle en sprintløype langs korteste lovlige vei',
        hvordan:
          '«Innstillinger» i panelet for løypa, og «Korteste lovlige vei» under «Lengden måles langs». Appen finner veien på hvert strekk utenom det kartet og påtrykket ditt viser at ikke kan eller får passeres, og måler på nytt når du flytter en post. Veiene lengden er målt langs, står som en grønn strek i kartet («Vis korteste vei i kartet»). Er kartet byttet, står «Mål på nytt». En undergang må være tegnet med tunnelsymbolet i kartet for å telle med, så se over strekk ved bruer og underganger, og rett veien der den går feil. Et kart som er et bilde, kan ikke brukes til dette.',
      },
      {
        hva: 'Se etter at sprintlengden er riktig',
        hvordan:
          'Åpne «Per strekk» under «Lengden måles langs» i «Innstillinger». Der står luftlinja, den korteste veien og omveien på hvert strekk, og summen er lengden på løypa. Trykk på et strekk, så viser kartet hele veien, og med pilene blar du til det neste. Begynn med strekkene som har størst omvei.',
      },
      {
        hva: 'Rette den korteste veien på et strekk',
        hvordan:
          'Trykk på den grønne streken i kartet, eller på strekket under «Per strekk», så blir veien valgt. Dra i den der den skal gå et annet sted, så får den et punkt der. Dra i punktene for å flytte dem, og trykk på et punkt for å ta det bort. Skal veien gå et helt annet sted, trykker du «Tegn på nytt» og trykker deg fram langs veien til posten. Er «Veivalg» åpent, velger du «Lovlig vei» i linja nederst i kartet. Lengden på løypa følger med, og «Bruk appens vei» gir den opprinnelige tilbake. Løyper med det samme strekket deler veien.',
      },
      {
        hva: 'Se veivalgene på strekkene i en sprintløype, med lengde og stigning',
        hvordan:
          '«Veivalg» øverst i panelet for løypa, eller R. Appen foreslår inntil fire veivalg på hvert strekk, bare de som er reelt ulike og omtrent like lange, med det korteste som A. Lista viser alle strekkene, med hvor mange meter hvert veivalg er lengre enn det korteste. Trykk på et strekk for å se det i kartet, eller bla med pilene (← og → på tastaturet). Lengden er den som løpes. «Behold alle forslagene» lagrer dem i løypa, så hele klubben ser de samme.',
      },
      {
        hva: 'Legge til et veivalg selv, eller rette et',
        hvordan:
          'Velg strekket i «Veivalg», og trykk i kartet et sted veien går, for eksempel i smuget. Appen finner resten. Dra i en vei for å legge den om, som i en kartapp, og trykk med Shift for å gi den som er valgt, et punkt til. Et trykk på et punkt tar det bort, og krysset på veivalget (eller Delete når det er valgt) tar bort hele. Viser ikke kartet at det går an å komme fram, velger du «Rett mellom punktene». «Best» merker det stigningen i løypa skal regnes langs; ellers er det det korteste. «Foreslå på nytt» henter appens forslag igjen, og lar dine egne stå.',
      },
      {
        hva: 'Avvise et veivalg appen foreslår',
        hvordan:
          'Trykk på krysset ved det, i lista under «Veivalg» eller i linja nederst i kartet. Appen husker hva du har avvist, så det kommer ikke tilbake når du flytter en post eller velger «Foreslå på nytt», og de andre forslagene står. Angre henter det tilbake, og «Hent tilbake … avviste» på strekket gir deg alle.',
      },
      {
        hva: 'Flytte en post så veivalgene blir jevne',
        hvordan:
          'Velg strekket i «Veivalg», og dra i en av de to postene. Lengdene på strekket inn til posten og ut fra den regnes om mens du drar, og veivalgene holder seg på hver sin side av det de går rundt. Når du slipper, ser appen også etter om det er kommet nye.',
      },
      {
        hva: 'Regne ut stigningen i en løype',
        hvordan:
          'Se over veivalgene med «Veivalg» først, og trykk «Regn ut» ved «Stigning» under «Innstillinger» i panelet for løypa. Høydene hentes fra Kartverket, så du må være på nett, og kartet må være georeferert i Norge. Tallet rundes av til nærmeste 5 m, og står på postbeskrivelsen og i eksporten. «Per strekk» viser hvor stigningen er. Stigningen regnes langs det beste av veivalgene du har lagret på strekket, ellers langs den korteste lovlige veien, og appen sier hvor mange strekk det gjelder. Har du skrevet et tall selv, må du trykke «Bruk …» for å bytte det.',
      },
      {
        hva: 'Ta bort et symbol i postbeskrivelsen',
        hvordan:
          'Trykk på krysset oppe i hjørnet av ruta i panelet for posten. Det tømmer bare den ruta, og virker også i Poster.',
      },
      {
        hva: 'Sette en post inn i løypa en gang til, eller bytte den ut',
        hvordan:
          'Trykk på posten i postlista og «Flere valg» nederst i panelet: «Ta med en gang til …» og «Bytt ut …». Med «Sett post» (P) tar du den med en gang til ved å trykke på den i kartet. Har du flyttet nummeret, står «Nummeret tilbake» der også.',
      },
      {
        hva: 'Lage en poengløype (poengorientering)',
        hvordan:
          'Velg «Poengløype (Score-O)» som «Løypetype» under «Innstillinger» i panelet for løypa, og legg postene i løypa. Hver post får poengene sine under «Poeng i …» når den er valgt, eller alle på én gang med «Poeng etter koden»: «31 → 3 p» gir tierssifferet (31–39 gir 3 poeng), «31 → 30 p» det samme i tiere. Makstid og trekk for å komme for sent settes når løpet lages i «Løp med klokka».',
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
          'Sett «Løypetype» under «Innstillinger» i panelet for løypa til «Gaflet» (eller «Intervaller», når dragene skal gafles). Gaflingstegnet på raden i postlista gafler da fra posten (eller starten) til neste post. Lista blir et tre: greinene står ved siden av hverandre under posten når lista er bred nok (ellers under hverandre), med de samme numrene som på kartet («6/7» når variantene har ulikt), og merket «Neste post kommer her» viser hvor neste post havner. Trykk på en plass i treet for å flytte merket, og sett ut postene i kartet. Med mus kan du også dra en post i treet fram og tilbake, inn i en grein eller ut av den; bare posten en gafling går fra, må stå. «+ Grein» og «Fjern» står i hodet på gaflingen. Sommerfugl og diamant: trykk i postlista på posten gaflingen går fra, og velg «+ Sommerfugl» eller «+ Diamant» i panelet for posten. I kartet må «Velg og flytt» (V) være valgt: med «Sett post» tar et trykk posten med i løypa en gang til. Står posten flere ganger på rad med sløyfer imellom, foreslår panelet «Lag sommerfugl av sløyfene». I «Alle poster» står ikke valget.',
      },
      {
        hva: 'Fordele gaflingene på løperne',
        hvordan:
          'Velg den gaflede løypa øverst, og trykk «Løpere» ved siden av varianten; knappen står der både i Løyper og i Utskrift. Skriv løperne ett for ett (Enter legger til), eller trykk «Lim inn liste …» og lim inn fra et regneark, en påmeldingsliste eller en melding, med startnummer, navn og klubb i den rekkefølgen du har dem. Over lista ser du hva hver kolonne er lest som, og kan rette det. Et stafettlag kan stå på én linje («Heimby 1: Kari, Ola, Per»), eller med en kolonne per etappe. «Hent fil …» leser en CSV-fil. Hver løper får en gafling med en gang. Gaflingene spres så mye som mulig: med 8 løpere og 64 varianter får de åtte der ingen to har mer enn omtrent halvparten av greinene felles, hver gafling brukes like mye, og de på samme lag får ulike greiner. Har du lagt til løpere én og én, sprer «Fordel alle på nytt» dem bedre. Bytt den for hånd i lista, trykk på en gafling over lista for ikke å dele den ut, og «Fordel alle på nytt» for å begynne forfra; «Angre» går tilbake. Er ikke påmeldingen klar, lager «Rader uten navn» nederst en rad per startnummer, og navnene fylles inn når du limer inn lista etterpå. Lista deles med klubben, og kan lastes ned som CSV.',
      },
      {
        hva: 'Holde antall varianter nede i en løype med mange gaflinger',
        hvordan:
          '«Høyst antall varianter» under «Innstillinger» i panelet for løypa. Appen velger ut så mange, slik at greinene kommer med like ofte, og utskriften, stafettfordelingen og eksporten bruker bare dem. Tomt felt gir alle. Skal du bare skrive ut noen av dem, velger du dem under «Løyper» i Utskrift.',
      },
      {
        hva: 'Legge en kortere løype på samme kart (kutting)',
        hvordan:
          '«Kutting» (J) under «Strekk og klipp»: trykk i posten kuttingen går fra, eventuelle knekk, og posten den går til, og Enter. Linja blir blå og stopper ved ringene. Panelet viser postene kuttingen hopper over, og der kan fargen byttes. Kuttingene i samme farge er én kortere løype: tabellen viser lengden med hver farge og med kombinasjonene, og plassholderen bak raden ($(CutLength), $(CutLength:Grønn), $(CutLength:Blå+Rød)) skriver lengden på arket.',
      },
      {
        hva: 'Lage en klype-O: ekstrapost for den som tar en klype',
        hvordan:
          'Velg løypa, og sett «Løypetype» under «Innstillinger» til «Klype-O». Da kommer verktøyet «Klype-O» (E) under «Strekk og klipp». Trykk med det på posten klypene skal henge på, og så der ekstraposten skal stå. Strekkene til den blir stiplede, og den får ikke nummer. «+ Ekstrapost for klyper …» i panelet for posten gjør det samme, og der skriver du antall klyper.',
      },
      {
        hva: 'Lage en intervalløype med flere drag på samme kart',
        hvordan:
          'Legg én sammenhengende løype, sett «Løypetype» under «Innstillinger» til «Intervaller», og trykk «Intervaller …» øverst i panelet for den (blyanten bak dragene når løypa alt har noen). Kryss av postene der et drag slutter og det neste begynner, eller bruk «Merk hver … post». De får både postring og starttrekant, tabellen viser lengden på hvert drag, og du velger om postbeskrivelsen skal vise det som et kartbytte, som «Drag 2 · 1,2 km» eller ikke i det hele tatt. For én post velger du «Nytt drag» i panelet for posten. Lengden på hvert drag står på rad over postlista mens du legger løypa, og draget du holder på med, står nederst i vinduet (på telefon ved navnet på løypa i kartet). Trykk på et drag for å se bare det i kartet.',
      },
      {
        hva: 'Gafle dragene i en intervalløype',
        hvordan:
          'En løype med «Løypetype» satt til «Intervaller» kan gafles som en gaflet løype: med gaflingstegnet på raden i postlista, eller «+ Gafling», «+ Sommerfugl» og «+ Diamant» i panelet for posten. Trykk så «Intervaller …» og «Merk der greinene går ut og møtes», så begynner og slutter alle på dragene på de samme postene, men løper ulike greiner imellom. Tabellen viser hvor ulikt lange greinene gjør hvert drag («1,12–1,30 km»). «Nytt drag» på en post gjelder i alle variantene som har den. I en sommerfugl begynner et nytt drag hver gang løperen er innom midten.',
      },
      {
        hva: 'Bytte eller vende kartet underveis i løypa',
        hvordan:
          'Velg løypa, og kryss av «Kartbytte eller kartvending underveis» under «Innstillinger» i panelet for den. Trykk så i postlista på posten der kartet byttes. Under beskrivelsesrutene i panelet for posten står «Ved posten»: velg «Kartbytte» eller «Kartvending ↻». «Rett videre» tar byttet bort. Går et strekk utenom en post som bare er på den andre siden, tegnes det rett på kartet som skrives ut. Det gjør det også i Løyper når du velger Del 1 eller Del 2 øverst; med «Alle deler», og mens du knekker eller klipper, ser du buen. Posten må ha en post eller målet etter seg. Er posten midten i en sommerfugl, velger du under hvor kartet vendes eller byttes: «Før sløyfene», «Mellom sløyfene» (med tre sløyfer eller flere «Etter 1. sløyfe», «Etter 2. sløyfe» …) eller «Etter sløyfene». «Mellom sløyfene» gjelder alle løperne, uansett hvilken sløyfe de tar først, så side 1 har den første sløyfa i varianten og side 2 den neste. I kartet må «Velg og flytt» (V) være valgt for at et trykk skal åpne panelet: med «Sett post» tar trykket posten med i løypa en gang til.',
      },
      {
        hva: 'Lage en tsjekkisk stafett',
        hvordan:
          'Legg én løype gjennom alle sløyfene, med en post på stien ved hvert vekslingspunkt. Velg løypa, sett «Løypetype» under «Innstillinger» til «Tsjekkisk stafett», trykk «Tsjekkisk stafett …» i panelet, kryss av vekslingspunktene, og «Lag fire løyper». Etter endringer i grunnløypa åpner du den igjen og trykker «Oppdater løypene».',
      },
      {
        hva: 'Få helt rette linjer og strekk',
        hvordan:
          'Hold Shift mens du tegner, eller drar i et punkt i påtrykket eller en knekk i et strekk: stykket blir vannrett, loddrett eller 45°. Det som flyttes med «flytt», går da bare i 45°-steg.',
      },
      {
        hva: 'Legge løypa på riktig nivå (N1, N2, C, B, A)',
        hvordan:
          '«Løypenivåer» i verktøyraden (på smalere skjerm bak «⋯», på telefon i kortet over fanen) viser hva som kjennetegner en god løype på hvert nivå, hva løperne skal kunne, og tips til løypeleggeren, med lenke til Norges Orienteringsforbund. Den åpner på nivået løypa du står i, er lagt for, når det kan leses av klasseplanen, navnet eller klassene (D/H 11-12 er C). Lenken står også i «Klasser».',
      },
      {
        hva: 'Se hva som er endret mellom to løypeversjoner',
        hvordan:
          '«Versjoner» i verktøyraden → «Sammenlign løypeversjoner». Velg «Fra» og «Til» (også utkastet som ikke er lagret) og eventuelt én løype. Kartet viser den gamle versjonen grå og stiplet og den nye lilla, med piler for flyttede poster, grønt for nytt og rødt for det som er borte. Trykk på en endring i lista for å zoome dit.',
      },
      {
        hva: 'Se hvor løperne eller postutsetterne faktisk gikk',
        hvordan:
          '«Spor» i verktøyraden (på smalere skjerm bak «⋯», på telefon i kortet over fanen) velger sporene som vises under løypa: loggsporene fra utsettingen og kontrollen, og sporene fra løpet (klokkeløp, GPX og FIT). Tallet på knappen er hvor mange som vises. Sporene vises bare i Løyper, ikke i Utskrift, og kartet må være georeferert.',
      },
      {
        hva: 'Legge løypa til et gammelt løp ut fra sporet ditt',
        hvordan:
          'Fra kartarkivet utenfor appen kan du åpne en løype på ditt eget kart (et kartbilde, en OCAD-fil eller MapAnt) med GPS-sporet ditt under. Sporet er farget etter farten, fra rødt der du gikk sakte eller sto, til grønt der det gikk raskest, så det ofte er rødt ved postene. En strek på tvers viser hvert minutt, med tallet når det er plass (zoom inn for å se alle); minuttene telles fra starten når den er kjent, ellers fra der sporet begynner. Har kartarkivet strekktidene dine (fra Eventor, en annen resultatliste eller skrevet inn for hånd), står et blått merke der du var da du stemplet: «S», «3 · 31» (post 3, kode 31) og «M», med tiden fra start. Stoppet du klokka på målstreken, står «M» på slutten av sporet. Går klokka i brikkesystemet og i GPS-en ulikt, flytter du alle merkene med «Klokkeavvik» nede til venstre (−10, −1, +1, +10 eller sekundene rett inn), til de står der du vet postene var. «Legg postene på merkene» i det samme kortet setter postene for deg: vanlige poster der du var roligst på sporet like rundt stemplingstiden (løpere bremser ved posten), start og mål på merket, og en post du var innom flere ganger, midt mellom besøkene. Har ingen løype poster ennå, kommer de i en ny løype i stemplingsrekkefølgen. Trykker du igjen etter å ha rettet klokkeavviket, flyttes postene i stedet for at det kommer nye. Postene får postbeskrivelsen fra løpet når kartarkivet har den (for eksempel lest fra et bilde av beskrivelsesarket); ellers, på et OCAD- eller OMAP-kart, det kartet foreslår der posten havner, som når du setter en post selv. En beskrivelse du har rettet, står ved neste trykk. Med beskrivelsen fra løpet og et OCAD- eller OMAP-kart flyttes posten også til detaljen beskrivelsen sier (stein, høydepunkt, stup …) når kartet har én slik innen 35 meter fra merket eller forslaget, og merket går foran. Posten settes midt på detaljen, og «søndre del» flytter den litt sørover; «vestre» (kolonne C) og «nordøstre fot» (kolonne G) hjelper til å velge mellom like detaljer. Står to like detaljer fortsatt omtrent like nær, blir posten der sporet sa. Kvitteringen sier hvor mange som ble flyttet, og verktøyet står på «Velg og flytt», så du kan flytte dem som bommer med en gang. Du kan også legge postene selv. «Send til kartarkivet» sender løypa og klokkeavviket tilbake. Har kartarkivet bedt om at løypa legges av seg selv (for eksempel fra en assistent), skjer begge deler uten at du trykker: postene legges på merkene, løypa sendes, og du er tilbake i kartarkivet etter noen sekunder. Bommer en post, legger du løypa på nytt fra kartarkivet og flytter den.',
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
          'Har klubben utskriftsinnstillinger i klubbprofilen (en administrator setter dem under «Innlogging» → «Klubbprofilen …»), tilbyr oppsettveiviseren dem i steget «Løpet» når du svarer «Trening eller nærløp»: «Som normen» forstørrer alt like mye fra kartets målestokk, mens klubbens kan blande løypetrykket med kartet, gi det en egen farge, sette størrelsen på ringene, forstørre høydekurver og stup mindre, og gi stup og skrenter tagger og strek etter Norges forslag til ISOM 2030. Valget gjelder alle løypene og står etterpå under «Lagrede innstillinger» i «Trykk», der det kan endres eller byttes. Steget kan åpnes igjen fra oppsettveiviseren i Kart-menyen.',
      },
      {
        hva: 'Velge farge på løypetrykket',
        hvordan:
          '«Farge på løypetrykket» under «Trykk» («Trykk og symboler» i verktøyraden, på telefon i panelet) bytter fargen på ringene, strekene og numrene: «Kartets lilla» er standard, og ellers velger du en ferdig farge (normens lilla, kraftig lilla, blålilla, magenta eller rød) eller «Egen farge (CMYK)». Fargen følger «Gjelder», så én løype kan ha sin egen, og den lagres med «Lagre som nye …». Den gjelder forhåndsvisningen og utskriften, ikke kartet ved siden av. Størrelsen på ringene settes i «Kartpåtrykk»: ta bort «Normens størrelser (IOF)», og skriv målene.',
      },
      {
        hva: 'Klippe strekk og ringer i en gaflet løype',
        hvordan:
          'Saksa, «Foreslå klipp», knekk og bue virker på strekkene som står i kartet: alle greinene når «alle varianter» er valgt, ellers varianten du har valgt. Et klipp i et strekk gjelder strekket i alle variantene som løper det. I Utskrift står oversikten med strekkene buet utenom andre poster, og klippet settes langs buen.',
      },
      {
        hva: 'Velge hvilke gaflinger som skrives ut',
        hvordan:
          'En gaflet løype er én rad under «Løyper», med antallet varianter som er med («12 av 243 varianter»). Trykk på raden for å åpne den. «Alle» og «Ingen» tar alle eller ingen, og «Jevnt utvalg på …» velger så mange du skriver, slik at greinene kommer med like ofte; tallet som står der først, er nok til at alle greinene er med. Knappene med bokstaver («Etter 31: A B C») slår greinene av og på: slår du av B, forsvinner variantene som løper den. I en sommerfugl velger de sløyfa som løpes først. I rutenettet krysser du av variantene én og én, og et trykk på koden viser varianten; «Vis bare de … som er valgt» skjuler resten. Har løypa kartbytte, drag for seg eller utgaver, velger «Kart av hver variant» hvilke av dem som skal med, for alle variantene samlet. Valget huskes på enheten.',
      },
      {
        hva: 'Skrive ut ett kart til hver løper',
        hvordan:
          'Velg den gaflede løypa, og trykk «Legg inn løpere …» nederst ved siden av «Lag PDF» (eller «Løpere» øverst, ved siden av varianten) for å skrive eller lime inn hvem som løper hvilken variant. Når noen er lagt inn, står «Lag PDF til løperne» der i stedet, og gir ett kart til hver, i den rekkefølgen de står i lista, også når flere løper den samme varianten. Skal navnet stå på kartet, trykker du «Løper på arket …» under «Innhold på arket» og så i kartet der startnummeret og navnet skal stå. $(Runner), $(BibNumber), $(TeamName) og $(RelayLeg) i en tekst gir navnet, startnummeret, laget og etappen hver for seg. I en vanlig PDF er de tomme, og derfor også i forhåndsvisningen. Kartet ved siden av viser navnet når én variant er valgt, så du ser hvor det kommer; med alle variantene står plassholderen svakt.',
      },
      {
        hva: 'Skrive ut ett kart med alle gaflingene',
        hvordan:
          'Åpne den gaflede løypa under «Løyper». Nederst står «… – alle gaflinger»: alle postene og strekkene i alle variantene på ett ark, til løypeleggeren og kontrolløren. Trykk på raden for å se arket, og kryss den av for å få den med i PDF-en («Alle løyper» tar den ikke med). Strekk som ville gått tvers gjennom ringen til en annen post, legges i en bue utenom, et strekk som løpes begge veier, bues til hver sin side, og krysninger kuttes. Strekk du selv har knekt i Løyper, står som du la dem. En pil midt på hvert strekk viser hvilken vei det løpes. Greinene i hver gafling har hver sin farge — rød, blå, oransje og grønn, de samme som i treet i postlista — på ringene og strekkene, og det alle løper, er lilla. Postene i en grein har ikke nummer på kartet, siden de har ulike nummer i variantene; postene alle løper, har nummeret sitt (som «5/8/11» for midtposten i en sommerfugl). Postbeskrivelsen på arket viser alle postene med nummer: greinene står etter hverandre under «Grein A», «Grein B» eller «Sløyfe C» i greinas farge, så «Alle variantene» der de møtes.',
      },
      {
        hva: 'Vise gaflingsvarianten på kartet',
        hvordan:
          'Postbeskrivelsen viser ikke variantkoden. «Variantkode på arket …» under «Innhold på arket» (når løypa er gaflet) setter ut en tekst med koden der du trykker i kartet; den flyttes og får skrift som annen tekst. $(Variation) i en tekst du skriver selv, gjør det samme.',
      },
      {
        hva: 'Skrive tekst langs en linje',
        hvordan:
          '«Tekst langs linje» (⇧T, ved «Tekst» i verktøyraden): trykk punktene i linja teksten skal følge — langs en bekk, en vei eller i en bue — og dobbeltklikk eller trykk Enter. Skriv teksten i panelet, og velg skrifthøyde, fet, om den står ved starten, midt på eller ved slutten av linja, og om linja går som en myk kurve eller med rette stykker. Dra i knottene for å forme linja. Teksten leses alltid fra venstre, så den står aldri på hodet. Purple Pen viser den rett, i boksen rundt.',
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
        hvordan: '«Løse postbeskrivelser …» i verktøyraden (på smalere skjerm bak «⋯»). På telefon: trykk på Utskrift-fanen en gang til, så «Løse beskrivelser».',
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
          'Velg «Flere, i ruter» under «Løyper per ark» i sidespalta, og så 2, 3, 4, 6 eller 8 ruter på A4 eller A3. De avkryssede løypene fyller rutene i rekkefølgen i lista, og appen velger retningen på rutene som gir plass til flest. Skal en lang løype ha et helt ark for seg mens de korte deler, krysser du den av under «Gi noen av løypene et eget ark». Den får arket du velger for den under «Ark og målestokk», og alt havner i samme PDF.',
      },
      {
        hva: 'Skrive ut en intervalløype: alle dragene på ett kart, eller hvert drag for seg',
        hvordan:
          'Til vanlig står hele løypa på ett kart. Velg «Hvert drag for seg» under løypelista for å få ett kart per drag — sammen med «Flere, i ruter» står dragene i hver sin rute på arket. Er løypa gaflet, gjelder valget hver variant, og «Kart av hver variant» under løypa velger hvilke av dragene som skal med.',
      },
      {
        hva: 'Ha noen av dragene på den ene siden av arket, og resten på den andre',
        hvordan:
          'Velg «Dragene fordelt på sider» under løypelista, og kryss av siden hvert drag skal stå på, eller «Ikke med». Hver side blir ett ark i PDF-en, i rekkefølge: skriv ut tosidig, så havner side 1 og 2 på hver sin side av papiret. Sidene står under løypa i lista, og hver av dem kan ha sin egen målestokk og plassering. I en gaflet løype er fordelingen lik for alle variantene til du tar bort krysset i «Likt for alle variantene».',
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
          'Velg «Trykk og symboler» i verktøyraden (på telefon: «Trykk» bak «Valg» i forhåndsvisningen). «Lagre som nye …» øverst der lagrer lilla, strektykkelse og kartpåtrykk under et navn. Velg dem i «Lagrede innstillinger», eller la en utgave tegnes med dem.',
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
        hva: 'Gi arket klubbens farger og merke',
        hvordan:
          '«Arkmal» → en av malene med «skråbånd», for A4 og A3, stående og liggende, for felt når flere løyper deler ark, og for kartbytte. En smal stripe i klubbfargen langs hele overkanten viser hva som er opp på kartet. Under den står klubbmerket, arrangementet og nordpila, og i feltet til høyre kartnavnet, utgitt år, målestokk og ekvidistanse, som hentes fra «Kartopplysninger». Rundt kartet går ei ramme i de to klubbfargene, og utgiveren står nederst. «Bredde på feltet øverst til høyre» under «Innhold på arket» gjør feltet smalere eller bredere, og skråbåndene, nordpila og teksten følger med. Fargene, merket og kortnavnet kommer fra klubbprofilen, og nordpila tegnes i fargene. Lange navn blir mindre, så de får plass.',
      },
      {
        hva: 'Velge skrift og plassering for en tekst',
        hvordan:
          'Velg teksten: «Noto Sans SemiCondensed» følger med appen og blir lik i kartet og på arket, uten at noe må installeres. «Krymp til boksen» gjør en lang tekst mindre til den får plass, og «I boksen» setter den til venstre, på midten eller til høyre.',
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
        hva: 'Rette opp misvisningen på et gammelt kart',
        hvordan:
          'Under «Nordlinjer» i «Trykk og symboler» i verktøyraden står hvor kartet står og hvor magnetisk nord er på løpsdagen (World Magnetic Model), for et georeferert kart. Peker et vanlig kompass minst 2° bort fra nordlinjene, står «Rett opp misvisningen»: kryss av, så dreies kartet og løypa på arket, og nordlinjene tegnes på nytt mot magnetisk nord, parallelt med kanten av arket. Linjene er hele: klipp dem der de går over tekst eller detaljer med saksa over forhåndsvisningen. Det gjelder bare utskriften; kartfila endres ikke.',
      },
      {
        hva: 'La nordlinjene gå gjennom et hvitt felt',
        hvordan:
          'Velg det hvite feltet og kryss av «Slipp nordlinjene gjennom». Appen tegner nordlinjer der de skulle stått, med retning, avstand og tykkelse fra kartet, og hver linje går 1 tomme videre der den kommer ut av kartet, både i kartet og på arket. Hvite felt uten valget, som margen og tittelfeltet i en arkmal, stopper dem. Felt du tegner selv, har det på fra start; feltene i en arkmal har det ikke.',
      },
      {
        hva: 'Bytte navnet på arket og i postbeskrivelsen',
        hvordan:
          'Oppsett (på telefon: «Mer») → «Navn og dato», og skriv det nye navnet. Er løpet lagret på serveren, får de andre enhetene dine og klubben det nye navnet og datoen når appen synker. Toppen av postbeskrivelsen og «Arrangement» ($(EventTitle)) i arkmalene følger med. En tekst du har skrevet navnet rett inn i, retter du selv: velg den og skriv på nytt.',
      },      {
        hva: 'Få løpsdatoen på arket',
        hvordan:
          'Arkmalene med tittelfelt har datoen rett under tittelen. I en egen tekst setter du inn «Dato» ($(EventDate)); datoen hentes fra «Navn og dato» i Oppsett.',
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
          'Merk kartet som godkjent under Kart → «Kartopplysninger» → «Godkjenning», med året. Så bildeverktøyet (I) → «Godkjenningsmerke», og trykk der merket skal stå. Året på merket følger kartopplysningene, og merket faller bort fra arket om avkrysningen tas av. Merkene kommer fra klubbprofilen: en administrator legger inn stempelet til kretsen der.',
      },
      {
        hva: 'Få en skarp logo på trykk',
        hvordan:
          'Last opp logoen som SVG i logobanken («Bilde», I, så «Last opp fra PC …»). Den blir vektorgrafikk i PDF-en og er skarp i alle størrelser; PNG og JPEG blir piksler. Tekst i SVG-en må gjøres om til stier i tegneprogrammet først.',
      },
      {
        hva: 'Få fram treningskartene',
        hvordan:
          'Et nytt løp har dem ikke framme. Legg til «Spesialkart» under «Moduler» i Oppsett (på telefon: «Mer»), så kommer «Treningskart» i verktøyraden, og «Korridor», «Skrapepensel», «Område med eget kartinnhold» og «Innfelt kart» blant verktøyene.',
      },
      {
        hva: 'Lage kurvekart og andre kart til teknikktrening',
        hvordan:
          'Velg «Treningskart» i verktøyraden. «Kartinnhold» der: kurvekart, kurver med vann og myr, uten stier og veier, uten vegetasjon, uten nordlinjer eller gråtoner. «Eget utvalg …» lar deg krysse av symbolgruppene selv. Med «Gjelder» under «Trykk» får én løype sitt eget kart. Kartfila endres ikke.',
      },
      {
        hva: 'Ha ulike treningskart i ulike deler av kartet',
        hvordan:
          'Velg «Treningskart» i verktøyraden, og så «Område med eget kartinnhold» (A) blant verktøyene. Velg hva området skal være i linja over kartet — kurvekart, kurver med vann og myr, uten stier og veier, uten vegetasjon, uten nordlinjer eller normalt kart — og trykk rundt delen av kartet; trykk på første punkt eller Enter for å lukke. Panelet for området lar deg bytte innhold eller krysse av symbolgruppene selv. Utenfor områdene gjelder «Kartinnhold» for hele kartet, og der områder overlapper, gjelder det øverste. Bare for OCAD- og OMAP-kart.',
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
        hva: 'Maskere kartet med myke kurver, så alt utenfor blir hvitt',
        hvordan:
          'Velg «Masker kartet» (M) blant verktøyene i Utskrift, og trykk rundt det som skal synes. Kurven går mykt gjennom punktene; hold og dra i stedet for å trykke når du vil bøye den selv, og velg «Hjørne» i linja nede i kartet for skarpe hjørner. Et trykk på første punkt, dobbeltklikk eller Enter lukker, og alt utenfor blir hvitt på arket. Etterpå drar du i punktene for å forme masken og i + for et nytt punkt. Et trykk på et punkt viser håndtakene («bøy») der, og i panelet gjør du punktet mykt, til et hjørne, eller tar det bort. «Dra i: Størrelsen» gir en boks å skalere hele masken i. I kartet er det hvite litt gjennomsiktig, så du ser hva som er skjult; forhåndsvisningen viser arket slik det blir. Purple Pen viser masken som et hvitt felt.',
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
          'Velg «Treningskart» i verktøyraden. Trykk «Tegn korridor …» under «Maskering», eller velg «Korridor» (K) blant verktøyene, og trykk punktene langs midten — Enter når den er ferdig — eller trykk «Langs hele løypa» for en korridor gjennom postene. Alt utenfor blir hvitt på arket, og korridoren svinger mykt gjennom punktene. Dra i punktene for å flytte korridoren, i + for et nytt punkt, og i ↔ på kanten for å gjøre den smalere eller bredere akkurat der. Bredden i meter settes i panelet.',
      },
      {
        hva: 'Ha korridor på bare en del av løypa, med poster inni',
        hvordan:
          'Velg «Treningskart» i verktøyraden, og så «Korridor» (K) blant verktøyene. Velg posten korridoren går «Fra» og «til» i linja nede i kartet, og trykk «Lag korridor». Postene underveis ligger inni korridoren med ring og nummer. Det er bare hvitt langs korridoren, så løperen har vanlig kart før og etter. Dra i + for å svinge den, og i ↔ på kanten for bredden. «Hvitt på hver side» i panelet setter hvor bredt det hvite er, og «Ingen strek mellom postene korridoren går mellom» kan slås av. En korridor du har tegnet selv, får det samme med «Hvitt utenfor korridoren»: «Bare langs korridoren».',
      },
      {
        hva: 'Lage mikroorientering: en del av løypa i større målestokk',
        hvordan:
          'Legg løypa som vanlig, med mikropostene i. Velg «Treningskart» i verktøyraden i Utskrift, og så «Innfelt kart» (N) blant verktøyene. Trykk i to motstående hjørner rundt mikropostene, og ta med posten løperen kommer inn på og den hen går ut fra. Området tegnes da i for eksempel 1:5 000 i en ramme på arket, og mikropostene er borte fra kartet rundt. Målestokken velges i panelet, og med «Kartinnhold» blir det innfelte kartet for eksempel et kurvekart mens kartet rundt er vanlig. Slå av «Mikropostene står bare i det innfelte kartet» for å ha dem begge steder. Flere områder i samme løype får hvert sitt innfelte kart.',
      },
      {
        hva: 'Forme ramma rundt et innfelt kart',
        hvordan:
          'Velg det innfelte kartet i Utskrift. I panelet velger du farge, tykkelse, strektype og hjørner på ramma, og «Formen på ramma»: «Firkant», «Oval» eller «Egen form». Med «Egen form» drar du i punktene for å forme den, i + for et nytt punkt, og trykker på et punkt for håndtakene («bøy») og for å gjøre det mykt eller til et hjørne. Slipp et punkt på naboen for å ta det bort. Kartet klippes til formen og står i ro mens du drar, og det stiplede i kartet viser hva som kommer med. «Dra i: Størrelsen» skalerer hele ramma.',
      },
      {
        hva: 'Sette strek langs kanten av korridoren',
        hvordan:
          'Velg korridoren i Utskrift og kryss av «Strek langs kanten» i panelet. Under avkrysningen velger du fargen og tykkelsen på streken. Den går rundt hele åpningen, også der flere korridorer går inn i hverandre. Er det bare hvitt langs korridoren, går streken langs sidene, fra postring til postring.',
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
        hva: 'Se hvor du er i kartet',
        hvordan:
          'Første gang du åpner Poster, spør nettleseren om appen kan bruke posisjonen din. Sier du ja, står du som en prikk i kartet, og lista viser avstanden til postene. Posisjonsknappen nederst til høyre i kartet sentrerer det på deg. Ellers i appen spørres det først når du kalibrerer, deler posisjonen eller trykker på knappen. Har du sagt nei, slår du det på i innstillingene til nettleseren.',
      },
      {
        hva: 'Se hvilken post de andre holder på med',
        hvordan:
          'Er andre inne i Poster eller Løyper samtidig, peker en hånd med navnet på på posten hver av dem har valgt, og ringen er merket i den samme fargen. Den følger med når de velger en annen post, etter noen sekunder.',
      },
      {
        hva: 'Se bare postene i én løype',
        hvordan:
          'Velg løypa øverst (på telefon: i kortet over fanen). Lista, kartet og framdriften viser da postene i den. Er løypa gaflet, er postene i alle greinene med, og numre som «3/4. post» betyr at gaflingene har ulikt. «Alle poster» viser hele postsettet.',
      },
      {
        hva: 'Bruke sjekklista ved posten',
        hvordan:
          'Sjekkpunktene står rett over knappen. Huk av ett og ett, eller «Alt sjekket». De skrives under «Trinn og sjekklister», med «Gjelder» for poster, start, mål eller en tagg.',
      },
      {
        hva: 'Tagge poster (hardt underlag, meldepost, postvakt …)',
        hvordan:
          '«Mer om posten» i postpanelet, under «Tagger»: trykk på taggen, eller «+ Ny tagg». For mange poster: huk dem av i «Postoversikt» og velg «Tagger» nederst. Et trykk på en tagg øverst i oversikten viser bare postene med den.',
      },
      {
        hva: 'Holde styr på det som må ordnes (bukker, noe som må bygges …)',
        hvordan:
          'Gi posten taggen «Trenger bukk» eller «Må bygges», eller lag en egen med «+ Ny tagg» og «Må ordnes før løpet». Trykk på taggen på posten når det er ordnet. «Må ordnes» øverst i «Postoversikt» viser hvor mange som er ordnet («4/10»), og et trykk der viser postene. Skriv mer om hva som trengs i et notat.',
      },
      {
        hva: 'Finne poster på et stort løp',
        hvordan:
          '«Postoversikt»: søk på ord eller koder («31-38, 45»), velg løype eller person, og trykk på tallene øverst for å filtrere på status og tagger. «Etter løype» viser hvor langt hver løype er kommet, og «Bare gruppene» legger postene sammen. På telefon står løype, person og gruppering bak «Filter». Regnearket og PDF-en får postene du ser.',
      },
      {
        hva: 'Endre mange poster samtidig',
        hvordan:
          'Huk dem av i «Postoversikt» (med Shift tar du alle imellom), eller «Velg alle» når filteret viser dem du vil ha. Nederst velger du «Status», «Tagger», «Gi til noen», «Utstyr» eller «Notat». Endringen gjelder med en gang, og «Angre» tar den tilbake. Postene står valgt til du nullstiller utvalget.',
      },
      {
        hva: 'Sjekkpunkt for én bestemt post',
        hvordan:
          '«Mer om posten» i postpanelet, «+ Sjekkpunkt for denne posten». Velg trinnet det hører til; det står så i sjekklista på den posten.',
      },
      {
        hva: 'Se hvor mange klyper som skal henges på posten (klype-O)',
        hvordan:
          'Trykk på posten: under beskrivelsen står «Heng ut 6 klyper» med løypa og ekstraposten. Antallet skrives i panelet for posten i Løyper. Ekstrapostene settes ut og krysses av som andre poster.',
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
          '«Postoversikt» i lista over verktøy for Poster: huk av postene og velg «Gi til noen». «Oppgaver» øverst viser hvem som har hvert trinn. Trinnene velges under «Trinn og sjekklister», og gjelder hele klubben.',
      },
      {
        hva: 'Spille av spor fra løpet',
        hvordan:
          'Gå til Spor (eller «Gå til Spor» i «Loggspor»), last opp GPX eller FIT under «Spor fra løpet» i «Velg og last opp spor», slå på sporene og trykk «Spill av». I Poster og Kart vises bare klubbens spor fra utsettingen og kontrollen. Mellomrom spiller og stopper, ← og → hopper, og «Felles» lar alle starte samtidig; høyreklikk i kartet gir felles start fra et punkt du velger. «Strekk for strekk» viser ett strekk om gangen med hele strekket tegnet for alle, farget fra grønt (raskest) til rødt, og kartet dreid etter strekket; «Spill av» lar alle starte fra posten samtidig. Piler (← og →) til neste strekk og en tabell med tid, lengde, omvei og tempo. Spor uten tider ved postene stemples mot løypa i løypefila de passer i, der sporet er nærmest hver post. Klokka stempler i det den kommer innenfor radiusen, men når sporet er sendt, flyttes tidene dit sporet var nærmest posten, både her og i resultatlista. Et trykk på en løper lar kartet følge hen, og kartet dreies med knappene øverst til venstre.',
      },
      {
        hva: 'Krysse av, angre og melde problem på klokka',
        hvordan:
          'Trykk START ved posten, og START igjen for å bekrefte (ved utsetting taster du så koden på enheten). Klokka viser i noen sekunder at posten er ført, og hvilken som er den neste. BACK angrer så lenge det står der; etterpå ligger «Angre» i menyen (langt trykk på OPP). OPP på bekreftelsen melder et problem på posten, etter at klokka har spurt. Hva hver knapp gjør, står ved knappen på skjermen. Øverst står modusen og hvor mange poster som er igjen, og nederst om aktiviteten går, er pauset eller ikke er startet.',
      },
      {
        hva: 'Se hva knappene på klokka gjør',
        hvordan:
          'Langt trykk på OPP åpner menyen, og «Knappene» der viser hva hver knapp gjør akkurat nå, med kort og langt trykk. Et langt trykk på START markerer stedet du står, og et langt trykk på NED går til neste post. I et klokkeløp ligger «Knappene» i løpemenyen.',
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
        hvordan: 'GPX, regneark (CSV) eller postoversikt som PDF under «Postene», og «Løypene som IOF XML» under «Løypene». Velg løype øverst for bare én i GPX-fila. Har du fordelt gaflingene på løperne, står «Ta med løperne fra løperlista» under IOF XML-raden: da har fila navn, startnummer og hvilken gafling hver løper.',
      },
      {
        hva: 'Finne en eksport',
        hvordan: 'Eksportene står i panelet til høyre, under «Postene», «Løypene», «Kartet» og «Filene». En rad med nedlastingstegnet gir fila med ett trykk. En rad med pil («Til Livelox», «Løypene som bilder» …) åpner eksporten med valgene og knappen, og «Alle eksportene» går tilbake til lista. Valgene huskes på enheten.',
      },
      {
        hva: 'Legge løypene i kartarkivet, som bilder med kartet under',
        hvordan:
          '«Løypene som bilder» under «Løypene», og så «Last ned bildene»: ett bilde per løype, med kartet og løypetrykket slik løypa står på arket i Utskrift, med fargene og trykket du har valgt der, i PNG eller JPEG og 150 eller 300 dpi. Med kartet georeferert i UTM har bildene plasseringen inne i seg, så det holder å laste opp selve bildet i kartarkivet, og world-fil og .prj ved siden av til QGIS og OCAD. Nordlinjene og postbeskrivelsen er ikke med til du krysser av for dem. «Også kartet uten løype» gir kartet uten løypetrykk i samme størrelse («… .blank»), så løypa kan slås av og på i kartarkivet. Velg «Svakt», «Middels» eller «Sterkt» under «Høyderelieff» for å få terrenget skyggelagt under kartet.',
      },
      {
        hva: 'Få gaflede løyper som bilder',
        hvordan:
          'Har løypa gafling, sommerfugl eller diamant, står «Gaflede løyper» i «Løypene som bilder». «Hver gafling, de andre tonet ned» gir ett bilde per variant: løypa som på utskriften, med streker og numre, og postene i greinene den ikke går, halvt gjennomsiktige i fargen til greina og med bokstaven dens. «Hver gafling for seg» er uten de andre postene, og «Alle gaflingene på ett kart» er ett bilde med alle greinene. I tillegg til variantene får du ett felles kart med alle greinene («… alle gaflinger»), det samme som raden «alle gaflinger» i Utskrift; ta bort krysset ved «Også alle gaflingene på ett kart» når du ikke vil ha det. Har du valgt noen av variantene i Utskrift, er det bare de som kommer med, til du tar bort krysset. Alle bildene av løypa har samme utsnitt, så de kan sammenlignes.',
      },
      {
        hva: 'Hele kartet som georeferert bilde, med eller uten høyderelieff',
        hvordan:
          '«Kartet som georeferert bilde» under «Kartet», og så «Last ned bildet»: hele kartet uten løyper, med world-fil og .prj. Velg format, oppløsning, om filene skal i en ZIP, og høyderelieff.',
      },
      {
        hva: 'Laste ned råfilene',
        hvordan: 'Løypefila (.ppen eller .ocd) og kartfila (.ocd/.omap) arrangementet bygger på, eller begge med «Løypefila og kartet sammen». Er kartet fra kartarkivet og du bare har fått bruke kartene der, kan raden ikke trykkes på: løypene, PDF-ene og bildene av kartet kan du lage, men ikke laste ned kartfila. Løypefila peker på kartet under navnet det lastes ned med, så Purple Pen og OCAD finner kartet med en gang når filene ligger i samme mappe. Logoer og bilder i SVG blir PNG i .ppen-fila du laster ned, siden Purple Pen ikke leser SVG. Layouten står i .ppen-fila slik appen viser den i hver løype: ramme, tekst og hvite felt som følger arket, blir lagt ut for hver løype, løypas egen postbeskrivelse går foran den felles, og kartopplysninger som $(MapBlock) er skrevet ut som tekst. Er løypefila fra OCAD, får du den også som Purple Pen-fil med «Løypene som Purple Pen-fil». Er den lagt i appen eller Purple Pen, får du en OCAD-løypefil med «Løypene som OCAD-løypefil»: velg OCAD 2018 (for OCAD 2018 og nyere) eller OCAD 9 (som også OCAD 9 åpner). Fila er georeferert som kartet, med postene, beskrivelsene, løypene, knekk og flyttede nummer, men uten påtrykk, layout, klasser og merket løype. En OCAD-fil appen har skrevet i, er merket «Skrevet av appen»: den er til feltarbeid og utskrift, ikke en ny originalfil. Behold originalene, og gjør endringene der, i OCAD eller OpenOrienteering Mapper.',
      },
      {
        hva: 'Laste løypene opp i Livelox',
        hvordan:
          '«Til Livelox» under «Løypene», og så «Last ned til Livelox», gir én ZIP med to mapper, etter de to sidene i Livelox filene lastes opp på. «Kart» har kartet uten poster og løyper, som du laster opp under kart der. «Løyper» har løypetrykket uten kart, én fil per løype, og løypene, som du laster opp under løyper — velg alle filene i mappa på én gang. Er kartet georeferert, legger kartet og postene seg på plass av seg selv. Løypetrykket er SVG eller PDF, i samme målestokk som kartet, og gir kuttede ringer og streker, forbudte områder og flyttede postnumre. Det er uten postbeskrivelse, ramme og tekst, siden Livelox ellers kan ha vansker med å legge det på plass. Ringene og strekene blandes med kartet som trykkfarge, så stier og kurver synes gjennom dem, og postnumrene er heldekkende med hvit kant. Til vanlig velger du bare utsnittet — hvilket ark fra Utskrift kartet skal følge («Alle poster», en løype eller en utgave), eller «Eget utsnitt», som du drar ut i kartet med håndtakene — og om kartet skal ha høyderelieff («Svakt», «Middels» eller «Sterkt», når det er georeferert i UTM). Resten ligger under «Avanserte innstillinger», med en forklaring til hvert valg: oppløsningen («Som Livelox anbefaler» gir et mindre bilde, som gjør avspillingen raskere enn 300 dpi), ramma, tittelen og nordlinjene på kartet, løypetrykket som SVG, PDF eller uten, hvordan ringene, strekene og postnumrene ligger på kartet, og postene som IOF XML med GPS-posisjon eller som Purple Pen-fil, som må dras på plass i Livelox. Overskriften sier hvor mange av dem som er endret, og «Tilbake til standard» setter dem tilbake. Målestokken du skal oppgi i Livelox, står i Eksport når filene er lastet ned. Valgene huskes på enheten.',
      },
      {
        hva: 'Bruke arrangementet i et kartarkiv hos klubben',
        hvordan:
          'Av seg selv: når et delt arrangement med kalibrert kart er åpent hos noen som kan føre for klubben, laster appen opp et bilde av kartet rundt postene, uten løyper. Har verten koblet til et kartarkiv, kan det bruke kartet og løypene som bakgrunn for dem som har tilgang til arrangementet her, og hente klokkeløpene med tidene og sporene.',
      },
      {
        hva: 'Koble Garmin-klokka',
        hvordan: '«Garmin-klokke» under «Kartet», med klokkeappen O-løyper. Arrangementet må være delt og kartet kalibrert først.',
      },
      {
        hva: 'O-kartet der du er, på klokka',
        hvordan:
          'Av seg selv når klokka er koblet: telefonen tegner o-kartet rundt postene i fliser og laster dem opp. Klokker som kan dreie kartet, viser det på kartskjermen (OPP/NED fra posten), og under «Kart» i løpemenyen i et klokkeløp, med løypa. START bytter mellom kursen opp og kartets opp. I postutsettingen hentes flisene over telefonen, der du er.',
      },
      {
        hva: 'Kartet på klokka i et klokkeløp, uten telefon',
        hvordan:
          'Lag løpet i «Løp med klokka» med «Løperne kan få hjelp på klokka» på (under «Flere valg»), og la appen stå åpen til det står «Kartet er klart til klokkene» under løpet. Når løperen har valgt løype, henter klokka kartet langs løypa over telefonen og lagrer det. Løpeskjermen viser «Kart 40 %» før start til alt er på klokka: når linja er borte, kan telefonen bli igjen. «Kart» i løpemenyen (langt trykk på OPP) viser det, og strekket merkes med †. Står det «Uten o-kart», har ikke appen lastet det opp ennå.',
      },
      {
        hva: 'Ta postene i en annen rekkefølge, midt i et klokkeløp',
        hvordan:
          '«Fri rekkefølge» i løpemenyen på klokka (langt trykk på OPP): da stempler klokka den posten du er ved, og viser hvor mange du har tatt. «Følg rekkefølgen» går tilbake til løypa. Tidene kommer med i resultatlista, men uten plass når rekkefølgen er en annen enn løypas eller poster mangler.',
      },
      {
        hva: 'Gi opp eller forlate et klokkeløp',
        hvordan:
          'Åpne løpemenyen på klokka (langt trykk på OPP). «Gi opp» stopper løpet: tidene du har, kommer med, og resten av postene mangler. «Forlat løpet» nederst glemmer løpet på klokka, og går tilbake til postutsettingen, eller dit koden tastes. Er resultatet ikke sendt, sier klokka fra først. «Lukk appen» lagrer eller forkaster aktiviteten.',
      },
      {
        hva: 'Skrive navnet ditt på klokka',
        hvordan:
          'Navnet står på resultatet når du løper en løype. «Navnet ditt» i menyen på klokka (langt trykk på OPP): OPP og NED blar i bokstavene, START velger den grønne, og BACK sletter den siste. Velg «OK» for å lagre. Enklere er det i innstillingene til O-løyper i Connect IQ-appen på telefonen: det er det samme navnet.',
      },
      {
        hva: 'Klokkeløp på en gaflet løype',
        hvordan:
          'Kryss av den gaflede løypa i «Løp med klokka», og velg hvor mange gaflinger som er med (eller hvilke, under kodene). Til å begynne med er det de du sist krysset av i Utskrift, og de løperne har fått i løperlista. Hver gafling står for seg på klokka, og løperen velger den som står på kartet hens. Resultatene samles i én liste: koden står bak navnet, og hvert strekk sammenlignes med dem som løp det samme strekket.',
      },
      {
        hva: 'Gi hver løper sin gafling på forhånd',
        hvordan:
          'Har du fordelt gaflingene på løperne i Løyper eller Utskrift («Løpere»), følger lista med når du lager løpet. Ellers trykker du «Innstillinger» under løpet, og skriver eller limer inn løperne under «Hvem løper hva»: hver får en gafling, så jevnt som mulig og med ulike greiner på samme lag, og du kan bytte for hver løper. Endrer du løperlista etterpå, tar «Hent løperlista fra arrangementet» den inn i løpet. Når løperen taster koden, står gaflingen øverst på klokka, merket «Din». Navnet i klokkeappen må være det samme, og må stå der før koden tastes. Velger noen feil gafling, finner serveren den riktige av sporet etterpå.',
      },
      {
        hva: 'Rette eller slette et resultat i et klokkeløp',
        hvordan:
          'Trykk «Resultater» under løpet i «Løp med klokka», og så blyanten ved navnet. Der retter du navnet, løypa (eller gaflingen), klassen og tiden ved hver post, og «Slett resultatet» fjerner det med sporet. Kryss av «Godkjent» ved en post som mangler, når løperen var der: da får hen plass, uten strekktid på den posten. Bytter du løype, beholder postene løypene har felles tidene, og resten leses av sporet. Rettelsene står også når klokka sender mer eller brikketidene hentes på nytt, og «Fjern rettelsene» tar dem bort. Alle som ser resultatene, ser hva som er rettet: ‡ er en tid du har satt, og ✓ en post du har godkjent. Står en løper med to rader, den ene fra brikka, skriver du navnet likt på den andre: da blir de én.',
      },
      {
        hva: 'Få resultatene fra et klokkeløp ut som fil',
        hvordan:
          'Trykk «Resultater» under løpet i «Løp med klokka». «Regneark (CSV)» gir én rad per løper med plassen, tiden, starten og hvor tidene kommer fra, og bak den strekktiden og tiden så langt ved hver post. Tidene står som timer, minutter og sekunder, så regnearket kan regne med dem. «IOF XML» gir resultatlista med strekktider til Livelox og andre programmer for orientering. Begge har det resultatlista viser: brikketidene går foran klokka, og en intervalløype er uten pausene. I en poengløype står postene i den rekkefølgen løperen tok dem. Filene har navnene på løperne, så del dem bare med dem som skal ha dem.',
      },
      {
        hva: 'Henge opp løpskoden på samlingsplassen',
        hvordan:
          'Trykk «Oppslag» under løpet i «Løp med klokka», og så «Lag oppslaget (PDF)». Det er et A4-ark med løpskoden i store sifre, hvordan løperne kommer i gang, serveradressen for den som bruker klokkeappen første gang, løypene og en QR-kode til resultatsida. Har du fordelt gaflingene på løperne, kan «Ta med gaflingene» legge lista over hvem som skal løpe hvilken på egne ark bak; den er av til du krysser av, siden alle som går forbi, kan lese navnene. Alle som ser arket, kan bli med i løpet. Er løpet bare for innloggede, står det på arket at resultatsida krever innlogging. Endrer du navnet eller når koden går ut, lager du arket på nytt.',
      },
      {
        hva: 'Endre et klokkeløp som er laget, eller åpne det igjen',
        hvordan:
          'Trykk «Innstillinger» under løpet i «Løp med klokka». Der endrer du navnet, når koden går ut, hvor nær posten klokka må være, og om løperne får hjelp på klokka, og trykker «Lagre endringene». Koden er den samme. Er den gått ut, åpner et senere tidspunkt under «Koden virker til» løpet igjen (høyst 60 dager fram), og «Steng nå» stenger det: da kan ingen flere bli med, men de som er ute, kan løpe ferdig. Har du ikke valgt når kartet og sporene kan ses, åpnes de når koden går ut. Klokkene får en ny radius når løperen velger løype, og valget om hjelp når koden tastes. Med en ny radius leter serveren i sporene på nytt etter poster klokka ikke stemplet, og regner om tidene fra opplastede filer; det klokka har stemplet, står. Løypene som er med, og reglene i en poengløype kan ikke endres: da lager du et nytt løp.',
      },
      {
        hva: 'Flytte en post etter at klokkeløpet er laget',
        hvordan:
          'Flytt ringen der den skal stå, og åpne «Løp med klokka»: der står det hvilke poster som er flyttet siden løpet ble laget. «Oppdater løpet» gir klokkene de nye plassene, med den samme koden. Den som alt har valgt løype på klokka, må velge den på nytt i løpemenyen (langt trykk på OPP) før start. Er noen alt i mål, leter serveren i sporene deres etter postene der de står nå. Har løypa fått flere eller færre poster, må du lage et nytt løp.',
      },
      {
        hva: 'Løpe intervaller med klokka, med pauser mellom dragene',
        hvordan:
          'Sett start- og stopp-postene under «Intervaller …» i løypa, og ta den med i «Løp med klokka». Ved en slik post stopper klokka draget, dirrer og viser tida på det, og pausen begynner å gå. Neste drag starter når løperen løper fra posten: klokka kjenner igjen at hen står og venter, også like utenfor ringen, så ventingen ikke havner i draget. Blir hen stående igjen like ved, går pausen videre. Skal alle starte på signal, trykker de LAP og så START. Den store tida på klokka er draget du er på, eller pausen, og sluttida er dragene lagt sammen.',
      },
      {
        hva: 'Se tiden på hvert drag i en intervalløype',
        hvordan:
          'Ta med intervalløypa i «Løp med klokka». «Drag» på resultatsida viser tiden på hvert drag uten pausene, og dem lagt sammen, også på tvers av gaflinger. Et drag slutter når løperen er framme ved start- og stopp-posten, eller blir stående like ved den, og det neste begynner når hen løper derfra. Tiden hen står og venter, er ikke med, heller ikke når det er litt utenfor ringen. Klokka måler det underveis, og når løperen er i mål og sporet er sendt, regnes dragene på nytt av hele sporet. Startet hen draget selv, med LAP og START, står den tiden. Har klokka stemplet posten en stund etter at løperen kom, rettes tiden etter sporet og merkes med ≈. Sluttiden, plassen og strekktidene er da også uten pausene.',
      },
      {
        hva: 'Få med en post klokka ikke stemplet',
        hvordan:
          'Av seg selv: når løperen er i mål og sporet er sendt, leter serveren i sporet etter postene som mangler. Var løperen innenfor radiusen, eller høyst 15 meter utenfor, får posten tiden derfra og merket ≈ i resultatene, og løperen får plass. Var hen ikke ved posten, mangler bare den ene. Det gjelder også spor som lastes opp på resultatsida, men ikke når løperen har brukt «Fri rekkefølge» og tatt postene i en annen rekkefølge.',
      },
      {
        hva: 'Poengorientering med klokka',
        hvordan:
          'Ta med en poengløype i «Løp med klokka», og sett makstida og trekket under den. Klokka stempler postene i den rekkefølgen løperen vil, teller ned tida og viser poengene; resultatene står etter poengene.',
      },
      {
        hva: 'Gi et løp med klokka pulsen etterpå, fra FIT-fila',
        hvordan:
          'Eksporter aktiviteten fra Garmin Connect på nettet, som originalfila (FIT, som kommer i en zip-fil du pakker ut) eller som GPX, og last den opp under «Last opp et spor» på resultatsida /lop/<koden>, med navnet ditt. Sida kjenner igjen løpet klokka sendte, og viser hvem og når det er. «Legg til pulsen» legger bare pulsen til det løpet: tidene og sporet er som før, og det blir ingen ny rad i resultatlista. Se at det er ditt løp, også når du løp sammen med noen. Pulsen står i grafen med fart og puls (G) i avspillingen, for dem som har tilgang til arrangementet, og for deg selv når du er logget inn.',
      },
      {
        hva: 'Løpe en løype med klokka, som stempler postene selv',
        hvordan:
          '«Løp med klokka» i Spor eller Oppsett (på telefon: «Mer»): kryss av løypene og trykk «Lag løpet», og gi løperne koden. De taster den i klokkeappen O-løyper (eller skriver den under «Løpskode» i innstillingene til appen i Connect IQ på telefonen), velger løype og løper — uten innlogging. Tida går fra starttrekanten til mål, og LAP og så START stempler for hånd når GPS-en ikke vil. Aktiviteten på klokka går videre etter mål, så nedjoggen kommer med, til løperen trykker BACK og velger «Lagre og lukk appen». Midt i løpet spør klokka en gang til før appen lukkes, siden stemplingen stopper da; løpet går videre når appen åpnes igjen. I Garmin Connect er oppvarmingen, løpet og nedjoggen hver sin runde, og i en intervalløype hvert drag og hver pause. Resultatene og strekktidene ser du i den samme dialogen, og løperne på /lop/<koden>, som får nye resultater av seg selv hvert halve minutt. En løper står som «ute» til hen er i mål, eller til det er gått fire timer siden klokka sist ga lyd fra seg. Alle løpene i klubben står i løpsarkivet på /lop for dem som er logget inn; andre ser bare de offentlige, og først når kartet og sporene er åpne. Det siste løpet står øverst der, med løypa og de tre beste i hver klasse, og de andre måned for måned under. Løypa tegnes først når kartet er åpent; før det står bare en starttrekant. Koden fra klokka tastes øverst til høyre (på telefon under tittelen). Under «Innstillinger» ved løpet velger du om resultatene og sporene er offentlige, og hvem som kan laste opp spor: innloggede i klubben, alle med Eventor-bruker eller alle med koden. Sporet klokka tar opp, kommer under «Spor fra løpet» i «Loggspor», klart til å spilles av. Tidspunktet under «Kartet og sporene kan ses fra» åpner «Se sporene» på resultatsida for alle med koden, og «Åpne nå» gjør det med en gang. «Hent brikketider» tar inn strekktidene fra brikka i Eventor, fra lenka du limer inn, så de som stemplet med brikke, kommer i resultatlista, og sporene spilles av med brikketidene.',
      },
      {
        hva: 'Legge en trening i treningsbiblioteket, så klubben kan løpe den når det passer',
        hvordan:
          'Lag løpet i «Løp med klokka», trykk «Innstillinger» under det, skriv en beskrivelse under «Treningsbiblioteket» (hvor starten er, hva treningen øver på) og trykk «Legg i treningsbiblioteket». Alle som er logget inn, ser den da på startsida, med koden og løypene å skrive ut. Koden går ikke ut så lenge treningen ligger der. Med en «Sluttdato» forsvinner den fra biblioteket og koden stenger etter den dagen; uten står den til du tar den ut. Sluttdatoen kan endres eller fjernes og lagres igjen, og resultatene og sporene er bare for innloggede. Løypene skrives ut fra bildet appen tegner av hver løype når arrangementet er delt og kartet kalibrert. «Ta ut av biblioteket» fjerner den; da gjelder datoen koden skulle gå ut, igjen.',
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
