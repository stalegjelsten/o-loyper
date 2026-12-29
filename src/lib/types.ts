/** Postens rolle i løypa. Følger Purple Pens `kind`-attributt. */
export type ControlKind =
  | 'start'
  | 'normal'
  | 'finish'
  | 'crossing-point'
  | 'map-exchange'
  | 'map-issue'

/**
 * Kolonne i postbeskrivelsen (IOF-standard: A–H). Purple Pen bruker i tillegg
 * "all" for symboler som spenner hele raden, som målangivelsen (14.x).
 */
export type DescriptionBox = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'all'

/** Én postbeskrivelseskolonne, f.eks. box "D" med IOF-kode "1.3" (kolle). */
export interface DescriptionEntry {
  box: DescriptionBox
  /** IOF-2004-referanse, f.eks. "1.3", "0.1S", "5.2". */
  ref: string
  /** Fritekst brukt i stedet for symbol (Purple Pens `text`-attributt). */
  text?: string
}

/** En post slik den er definert i løypefila. */
export interface Control {
  /**
   * Appens id for posten: kilden og postens id i fila, som `pp:11` eller
   * `ocad:31`. Purple Pen har en intern objekt-id, OCAD har bare postkoden —
   * og uten noe som skiller dem er de to samme streng. Se lib/postid.ts.
   */
  id: string
  kind: ControlKind
  /** Postkode, f.eks. "31". Mangler for start/mål. */
  code?: string
  /** Opprinnelig posisjon fra løypefila, i mm i kartets koordinatsystem. */
  x: number
  y: number
  /**
   * Hvilken vei symbolet står, i grader mot klokka fra kartets øst. Bare
   * kryssingspunkt og kartutdeling har en retning: den peker langs gjerdet
   * eller grensa som krysses, slik Purple Pen lagrer den.
   */
  orientation?: number
  descriptions: DescriptionEntry[]
  /**
   * Klipp i postringen, så den slipper fram det den ellers ville dekket — en
   * stein, et stikryss, en kurvedetalj. Hvert klipp er en bue, i grader mot
   * klokka fra kartets øst, slik Purple Pen lagrer dem (`<circle-gaps>`).
   */
  ringklipp?: Ringklipp[]
  /**
   * Hvor kartutdelingssymbolet tegnes for `kind === 'map-issue'` (`map-issue-location`):
   * ved startpunktet (`start`, standard), midt på strekket til start (`midt`),
   * eller ved starttrekanten (`slutt`).
   */
  kartutdelingPlass?: 'start' | 'midt' | 'slutt'
}

/** En bue av postringen som ikke tegnes. `til` kan være større enn 360. */
export interface Ringklipp {
  fra: number
  til: number
}

/** En bit av et strekk som ikke tegnes, målt i mm langs strekket fra posten. */
export interface Strekklipp {
  fra: number
  lengde: number
}

/**
 * Layout på kartet som ikke er løype: hvite felt som dekker kartet, tekst,
 * bilder, linjer, rammer og postbeskrivelsen. Purple Pens `special-object` av
 * de slagene som ikke er påtrykk i terrenget (de står i `Kartsymbol`).
 */
export type KartobjektArt =
  | 'whiteout'
  | 'tekst'
  | 'bilde'
  | 'linje'
  | 'ramme'
  | 'ellipse'
  | 'beskrivelse'
  | 'korridor'
  /**
   * Et område av kartet med sitt eget kartinnhold (`filter`): kurvekart i én
   * del, uten stier i en annen, og vanlig kart ellers, se
   * `lib/filteromrade.ts`.
   */
  | 'filterområde'
  /**
   * Tekst langs en linje man tegner selv (`punkter`), se
   * `lib/linjetekst.ts`. I .ppen en tekst med `layout-text-path`.
   */
  | 'linjetekst'
  /**
   * En fylt flate i `farge`, som de skrå båndene i toppen av en arkmal. Purple
   * Pen har ingenting slikt: i .ppen står den som en linje som skraverer
   * flaten tett, med hjørnene i `layout-fill`, se `lib/fyltflate.ts`.
   */
  | 'flate'

export interface Kartobjekt {
  /** Objektets id i fila. */
  id: string
  art: KartobjektArt
  /**
   * Hjørnene i en flate, punktene i en linje, eller to motstående hjørner for
   * tekst, bilde, ramme og ellipse. Postbeskrivelsen har øvre venstre hjørne
   * først; avstanden til det andre punktet er bredden på én rute. En korridor
   * har midtlinja.
   */
  punkter: Punkt[]
  /**
   * Korridor: bredden i hvert punkt på midtlinja, i kartets millimeter (hele
   * bredden, ikke den halve). Alt utenfor korridorene i løypa er hvitt, se
   * `lib/korridor.ts`. Korridoren ligger på kartet, ikke på arket. Purple
   * Pen har ingenting slikt: i .ppen står den som en linje (`kind="line"`)
   * med `layout-corridor-widths`, som Purple Pen lar ligge. `linje` og
   * `farge` er da kantlinja langs korridoren, om den har en, og
   * `nordlinjer` slipper nordlinjene gjennom det hvite.
   */
  bredder?: number[]
  /**
   * Korridor og tekst langs linje: rette stykker mellom punktene. Uten det
   * går linja som en myk kurve gjennom dem. I .ppen
   * `layout-corridor-straight="true"` og `layout-text-path-straight="true"`.
   */
  kantet?: boolean
  /**
   * Tekst langs linje: om teksten begynner ved starten av linja, står midt
   * på den eller slutter ved enden. Mangler den, er det starten. For vanlig
   * tekst er det plassen i boksen: til venstre, midt i eller til høyre. I .ppen
   * `layout-text-align`.
   */
  juster?: import('./linjetekst').Linjejuster
  /**
   * Korridor: strekene mellom postene tegnes ikke i løypene korridoren står
   * i — korridoren viser veien, og går gjerne en annen vei enn rett mellom
   * postene. I .ppen `layout-corridor-no-legs="true"`.
   */
  utenStrekk?: boolean
  /**
   * Korridor på deler av løypa: hvor langt ut fra kanten det er hvitt, i
   * kartets millimeter. Kartet synes da ellers, og `utenStrekk` gjelder bare
   * strekkene korridoren går langs. Uten det er alt utenfor hvitt. I .ppen
   * `layout-corridor-belt`.
   */
  belte?: number
  /**
   * Korridor: et strøk med skrapepenselen (forenklingskart, `lib/pensel.ts`).
   * Tegnes som en annen korridor, men lages med et drag, og kartet viser
   * ikke midtlinja eller knottene for hvert punkt. I .ppen
   * `layout-corridor-brush="true"`.
   */
  pensel?: boolean
  /** Løypene objektet står i. Mangler den, står det i alle. */
  løyper?: string[]
  /**
   * Hvilke deler av en flerdelt løype objektet vises i (0-indeksert: 0 = Del 1),
   * slått opp på løypas id (`<course course="1" part="0"/>`). Løyper som ikke
   * står her, viser objektet i alle deler.
   */
  deler?: Record<string, number[]>
  /** Teksten — eller bildets filnavn. */
  tekst?: string
  skrift?: { navn: string; fet: boolean; kursiv: boolean; høyde?: number }
  /**
   * Tekst: skriften krymper når teksten ellers ville gått ut av boksen, og
   * teksten står midt i den i høyden (`lib/tekstoppsett.ts`). Et langt
   * arrangementsnavn holder seg da i tittelfeltet. I .ppen
   * `layout-shrink-to-fit="true"`.
   */
  krymp?: boolean
  /**
   * Punktene (nummeret i `punkter`) som følger den venstre kanten av feltet
   * øverst til høyre i arkmalene med skråbånd, når bredden på det endres
   * (`lib/toppfelt.ts`). I .ppen `layout-heading-points="0;3"`.
   */
  toppfelt?: number[]
  /** «black», «purple», «lower-purple» eller CMYK som «c,m,y,k». */
  farge?: string
  linje?: {
    slag: 'single' | 'double' | 'dashed'
    /** Strekbredde i mm. */
    bredde: number
    mellomrom?: number
    strek?: number
    hjørne?: number
  }
  /** Antall kolonner postbeskrivelsen brytes i. */
  kolonner?: number
  /** Bildet, base64-kodet slik det står i fila. */
  bilde?: { format: string; data: string }
  /**
   * Tekst: et hvitt felt under teksten, akkurat så stort som teksten blir når
   * plassholderne er fylt inn. Et hvitt felt med faste hjørner ville stått
   * tomt når teksten er kort, eller blank, og stukket for kort når den er
   * lang. Purple Pen har ingenting slikt; i .ppen står det som et eget
   * attributt på `<appearance>`, som Purple Pen lar ligge.
   */
  hvitBunn?: boolean  /**
   * Utskriftsmålestokken objektet er lagt ut for. Layout står i millimeter på
   * arket: skrives løypa ut i en annen målestokk, skaleres plasseringen om
   * midten av arket, så objektet står på samme sted på papiret. Mangler den,
   * gjelder løypas egen målestokk for et objekt i én løype, og ellers
   * målestokken i Kartpåtrykk. I .ppen står den som `layout-scale` på
   * `<special-object>`, som Purple Pen lar ligge.
   */
  målestokk?: number
  /**
   * Arket objektet er lagt ut på, i millimeter. Skrives løypa ut på et ark av
   * en annen størrelse — som et felt når flere løyper deler ark — forankres
   * objektet i hjørnet eller kanten det står ved (se `lib/layoutPaArket.ts`).
   * Mangler den, regnes arket som det samme. I .ppen står den som
   * `layout-sheet-width` og `layout-sheet-height`.
   */
  ark?: { bredde: number; høyde: number }
  /**
   * Midten av arket objektet er lagt ut på, i kartets millimeter. Layouten
   * står fast på papiret: flyttes arket — et nytt kartsenter — glir kartet og
   * løypa under, og objektet flyttes like langt i kartet. Det gjelder også i
   * løyper med et annet ark. Mangler den, står objektet der det står i kartet,
   * i alle løyper. I .ppen står den som `layout-sheet-center-x` og `-y`.
   */
  arkmidt?: Punkt
  /**
   * Hvitt felt: nordlinjene i kartet slippes gjennom feltet, så de står
   * også der det er hvitt. Et felt man tegner selv, får det som standard;
   * feltene i en arkmal har det ikke — der skal ingenting stå utenfor
   * rammene. I .ppen står det som `layout-north-lines="true"` på
   * `<special-object>`, som Purple Pen lar ligge.
   */
  nordlinjer?: boolean
  /**
   * Hvitt felt utenfor et område (nøkkelhull) der området er en kartform:
   * kartet synes bare inni formen, og størrelsen dras i boksen rundt den
   * (`lib/kartform.ts`) framfor punkt for punkt. I .ppen står det som
   * `layout-map-shape="true"`; uten det er feltet et vanlig nøkkelhull.
   */
  kartform?: boolean
  /**
   * Hvitt felt tegnet med kurver («Masker kartet», `lib/kurvemaske.ts`):
   * ankerpunktene kurven formes i, i enhetsruta til området (0–1 i boksen
   * rundt det), så de følger med når feltet flyttes eller skaleres. `punkter`
   * er kurven delt i rette stykker. I .ppen står den som `layout-map-curve`.
   *
   * Ramma rundt et innfelt kart kan også ha en kurve: `punkter` er da
   * hjørnene i boksen rundt den, som i en vanlig ramme, og `kartform` sier at
   * det er boksen det dras i.
   */
  kurve?: Kurvepunkt[]
  /**
   * Bilde: kretsens godkjenningsmerke (`lib/godkjenningsmerke.ts`, navnet på
   * kretsen). `bilde` er merket som SVG med «{år}», som byttes med året i
   * Kartopplysninger når det tegnes, og det tegnes bare når kartet er merket
   * som godkjent. `farge` er trykkfargen (CMYK), ellers gjelder SVG-ens. I
   * .ppen `layout-approval-stamp` og `layout-approval-color`.
   */
  godkjenningsmerke?: string
  /**
   * Filterområde: symbolgruppene som ikke tegnes inne i området
   * (`punkter` er omrisset, i kartets millimeter). Utenfor gjelder
   * kartinnholdet for hele kartet. I .ppen står det som en linje med
   * `layout-map-filter`, som Purple Pen lar ligge.
   */
  filter?: { skjul: import('./trykk/kartfilter').Filtergruppe[] }
  /**
   * Ramme: et innfelt kart i større målestokk (`lib/innfelt.ts`), til
   * mikroorientering. `midt` er midten av området det viser, i kartets
   * millimeter, og størrelsen på området følger av ramma og målestokken.
   * Postene løypa både kommer til og går fra inne i området, står bare i det
   * innfelte kartet, med mindre `allePoster` er satt. Målestokken står over
   * ramma uten `utenMålestokk`. `filter` er kartinnholdet i det (kurvekart,
   * uten stier …); uten følger det kartet rundt. I .ppen
   * `layout-inset-scale`, `layout-inset-x` og `-y`,
   * `layout-inset-all-controls`, `layout-inset-no-label`,
   * `layout-inset-filter` og `layout-inset-grayscale`; Purple Pen ser en
   * vanlig ramme.
   */
  innfelt?: {
    midt: Punkt
    målestokk: number
    allePoster?: true
    utenMålestokk?: true
    filter?: import('./trykk/kartfilter').Kartfilter
  }
}

/**
 * Løypepåtrykk som ikke er poster: kryssingspunkter, forbudte områder og
 * ruter, grenser, førstehjelp og drikke. Løperen skal se dem, og den som setter
 * ut må ofte merke dem i terrenget, men de er ingen post å krysse av.
 */
export type KartsymbolArt =
  | 'kryssingspunkt'
  | 'kryssingsseksjon'
  | 'forbudt-rute'
  | 'forbudt-grense'
  | 'forbudt-område'
  | 'farlig-område'
  | 'stengt-område'
  | 'førstehjelp'
  | 'drikke'
  | 'parkering'
  | 'informasjon'
  | 'toalett'
  | 'kartutdeling'
  /**
   * Kutting: en forbindelseslinje i en annen farge som hopper over noen av
   * postene, for en kortere klasse på samme kart, se lib/kutting.ts.
   */
  | 'kutt'

export interface Kartsymbol {
  /** Objektets id i fila, når den er kjent. Deler nummerrekke med `Kartobjekt`. */
  id?: string
  art: KartsymbolArt
  /** Ett punkt for punktsymboler, linja for linjer, ytre ring for flater. */
  punkter: Punkt[]
  /** Hull i en flate. */
  hull?: Punkt[][]
  /** Grader mot klokka fra kartets øst, for punktsymboler som kan dreies. */
  vinkel?: number
  /** Løypene symbolet hører til. Mangler den, gjelder det alle. */
  løyper?: string[]
  /**
   * Hvilke deler av en flerdelt løype symbolet vises i (0-indeksert), slått opp
   * på løypas id. Løyper som ikke står her, viser symbolet i alle deler.
   */
  deler?: Record<string, number[]>
  /**
   * Fargen, som Purple Pen skriver den: et navn («purple», «black») eller
   * CMYK som «c,m,y,k». Bare for kutt; uten den er kuttet blått.
   */
  farge?: string
  /**
   * En grense som er en sperring (lib/sperring.ts): bredden på det skraverte
   * beltet på høyre side, i kartets millimeter. I .ppen `layout-barrier-width`.
   */
  sperrebelte?: number
  /**
   * Beltet bak en sperring: id-en til grensa det hører til. Regnes av grensa,
   * og følger den. I .ppen `layout-barrier-of`.
   */
  sperring?: string
}

/**
 * Hvor mye av et strekk som er merket i terrenget.
 *
 * Et merket strekk er ikke noe løperen kan velge veivalg på: der går alle
 * langs snitslinga. Derfor tegnes det stiplet i påtrykket, og derfor må den
 * som setter ut vite hvor merkinga går — det er ofte den som skal snitsle.
 */
export type Merking = 'ingen' | 'hele' | 'første-del' | 'siste-del'

/** Et punkt i kartkoordinater, millimeter. */
export interface Punkt {
  x: number
  y: number
}

/**
 * Et ankerpunkt i en bézierkurve. `hx` og `hy` er håndtaket ut av punktet; det
 * inn til punktet er det samme speilvendt. Et `myk`t punkt finner håndtaket
 * selv av naboene. Uten noen av delene er punktet et hjørne.
 */
export interface Kurvepunkt extends Punkt {
  myk?: boolean
  hx?: number
  hy?: number
}

/** En akseparallell ramme i kartkoordinater. */
export interface Boks {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/**
 * Et strekk mellom to poster, når det er noe mer å si om det enn den rette
 * linja: at det har knekk, eller at deler av det er merket.
 *
 * Strekk uten knekk og uten merking har ingen `Leg` — de trenger den ikke.
 * Purple Pen gjør det samme, og det gjør at fravær av et strekk her betyr
 * «rett linje», ikke «mangler data».
 */
export interface Leg {
  fromId: string
  toId: string
  /**
   * Løypa strekket hører til, når fila skiller på det. OCAD lagrer én
   * forbindelseslinje per løype, så det samme postparet kan ha ulik knekk i
   * ulike løyper. Purple Pen deler strekket mellom alle løyper som bruker det,
   * og lar dette stå tomt.
   */
  courseId?: string
  /** Knekkpunkter mellom postene, i rekkefølge. */
  bends: Punkt[]
  /** Klipp i strekket, så linja slipper fram det den krysser. */
  klipp?: Strekklipp[]
  merking: Merking
  /**
   * Der merkinga begynner eller slutter, når bare en del av strekket er merket.
   * Purple Pen krever at punktet også er et av knekkpunktene.
   */
  merkeSkille?: Punkt
  /**
   * Kartutdeling midt på strekket (`<flagging kind="map-issue-middle" x="..." y="..."/>`),
   * i kartets millimeter. Symbolet tegnes vinkelrett på strekket i dette punktet.
   */
  kartutdelingPunkt?: Punkt
}

/**
 * Hvordan lengden på løypa måles: langs strekene slik de er tegnet
 * (`luftlinje`), eller utenom det som ikke kan eller får passeres (`lovlig`).
 */
export type Lengdemåling = 'luftlinje' | 'lovlig'

/** Korteste lovlige vei på et strekk, regnet av kartet (lib/hinderkart.ts). */
export interface LovligVei {
  /** Knekkpunktene mellom postene. Tom når det går rett fram. */
  punkter: Punkt[]
  /**
   * Det veien er regnet av — kartet, postene, påtrykket og merkingen — som et
   * kort merke, så appen ser når noe av det er endret (`strekkgrunnlag`).
   */
  grunnlag: string
  /** Det finnes ingen lovlig vei: strekket måles rett fram. */
  ingen?: true
  /** Tegnet for hånd, fordi kartet ikke ga den riktige. Regnes ikke på nytt. */
  egen?: true
}

/**
 * Ett av veivalgene på et strekk. Det er punktene i `via` som er veivalget;
 * resten av veien finner appen i kartet, og på nytt når en post flyttes
 * (lib/veiforslag.ts).
 */
export interface Veialternativ {
  /** Punktene veien går innom, i kartets millimeter. Tom: den beste veien. */
  via: Punkt[]
  /** Knekkpunktene mellom postene. */
  punkter: Punkt[]
  /** Det veien er regnet av (`strekkgrunnlag`). Tomt når den ikke er regnet ennå. */
  grunnlag: string
  /** Rett fra punkt til punkt: tegnet for hånd, uten å spørre kartet. */
  rett?: true
  /** Foreslått av appen, og ikke rørt siden. */
  auto?: true
  /** Løypeleggeren har merket dette som det beste. Ellers er det det korteste. */
  best?: true
}

/** Et forslag løypeleggeren har avvist, så appen ikke kommer med det igjen. */
export type Avvistvei = Pick<Veialternativ, 'via' | 'punkter'>

/**
 * Veiene man løper mellom to poster (lib/veivalg.ts): veivalgene løypeleggeren
 * vurderer strekket etter, og den korteste lovlige veien, som lengden i sprint
 * måles langs. De hører til postparet og ikke til én løype, og gjelder begge
 * veier når det andre paret ikke har sine egne.
 */
export interface Veivalg {
  fromId: string
  toId: string
  /**
   * Løypa veiene gjelder, når løypa har egne forbudte områder. Mangler den,
   * gjelder de alle.
   */
  courseId?: string
  /**
   * Veivalgene, i rekkefølgen bokstavene A, B, C … følger. En tom liste er at
   * løypeleggeren har tatt bort alle; mangler den, foreslår appen noen.
   */
  valg?: Veialternativ[]
  /** Forslagene som er avvist. De gjelder også når appen foreslår på nytt. */
  avvist?: Avvistvei[]
  /** Det ene veivalget strekket kunne ha før. Leses med `valgene` i strekkmal.ts, og skrives aldri. */
  beste?: Punkt[]
  lovlig?: LovligVei
}

/** Hvordan postbeskrivelsen skal vises: IOF-symboler, tekst, eller begge deler. */
export type Beskrivelsesmodus = 'symboler' | 'tekst' | 'begge'

/**
 * En egen tekstlinje i postbeskrivelsen (Purple Pens «Add Text Line»):
 * kan stå øverst i løypa, nederst i løypa, eller rett over/under en bestemt post.
 */
export interface Tekstlinje {
  plass: 'topp' | 'bunn' | 'før-post' | 'etter-post'
  /** Post-id når linja henger på en bestemt post (`før-post` eller `etter-post`). */
  postId?: string
  tekst: string
}

/**
 * Hva postbeskrivelsen viser under en post der et nytt drag begynner:
 * raden for kartbytte (som IOF har den), «Drag 2 · 1,2 km», eller ingenting.
 */
export type Dragrad = 'kartbytte' | 'tekst' | 'ingen'

/**
 * Delen av løypa som vises eller skrives ut: én del (0 = Del 1), eller flere
 * drag av en intervalløype på samme kart, som drag 1 og 2 på den ene siden.
 */
export type Delvalg = number | readonly number[]

/** Kartbytte lagt på en vanlig post i løypa (`<course-control map-exchange="true">`). */
export interface KartbyttePåPost {
  /** Indeks i `course.controlIds` der kartbyttet skjer. */
  plass: number
  /** Kartvending (`map-flip="true"`): løperen snur kartet til baksiden (tosidig ark). */
  vending?: boolean
  /**
   * Ikke et kartbytte, men en start- og stopp-post i en intervalløype: draget
   * inn slutter her, og det neste begynner, på det samme kartet. Posten får
   * trekant i ringen, og løypa deles bare når dragene skrives ut hver for
   * seg, se `løypedeler`. I .ppen `layout-interval` på `<course-control>`,
   * uten `map-exchange`, så Purple Pen har én hel løype.
   */
  drag?: Dragrad
}

/**
 * Ett kjedeledd i en løype med gafling eller sommerfugl (`<course-control>`).
 * Vanlige løyper uten gafling bruker bare `Course.controlIds`.
 */
export interface Løypeledd {
  /** Leddets id (tilsvarer `<course-control id="...">`). */
  id: string
  /** Post-id-en leddet peker på (med appens prefiks, f.eks. `pp:12`). */
  postId: string
  /** Neste ledd i kjeden (`<next course-control="..."/>`). */
  neste?: string
  /** Gafling (`fork`) eller sløyfe/sommerfugl (`loop`). */
  gafling?: {
    type: 'gafling' | 'sløyfe'
    /** Ledd-id der greinene samles igjen (`variation-end`). */
    sluttLedd: string
    /** Alle greinleddene som hører til samme punkt (`<variation course-control="..."/>`). */
    greiner: string[]
  }
  /** Kartbytte på dette leddet (`map-exchange="true"`). */
  kartbytte?: boolean
  /** Kartvending på dette leddet (`map-flip="true"`). */
  vending?: boolean
  /** Byttet er et nytt drag på samme kart, se `KartbyttePåPost.drag`. */
  drag?: Dragrad
  /**
   * Kartbyttet på midten i en sommerfugl skjer når løperen er tilbake på posten
   * etter så mange sløyfer, uansett hvilke hen tok først (0 = før den første).
   * Står på leddet ut av sommerfuglen (`gafling.greiner[0]`). Uten er alle
   * sløyfene løpt. I .ppen `layout-loop-exchange`, uten `map-exchange`: Purple
   * Pen fester byttet til ett ledd, og kan ikke si «etter den første sløyfa».
   */
  etterSløyfe?: number
  /** Poengverdi på dette leddet i en poengløype (`points="..."`). */
  poeng?: number
}

/** Løypeart: vanlig rekkefølgeløype (`normal`) eller poengløype / Score-O (`poeng`). */
export type Løypeart = 'normal' | 'poeng'

/** Hva slags løype det er, når den ikke er en vanlig løype eller en poengløype (lib/loypetype.ts). */
export type Løypetype = 'gaflet' | 'intervaller' | 'klype' | 'tsjekkisk'

/**
 * Hva som skrives ved hver postring på kartet (Purple Pens `<labels label-kind="...">`).
 * - `sekvens`: 1, 2, 3 (`sequence`)
 * - `kode`: 31, 32 (`code`)
 * - `sekvens-kode`: 1-31 (`sequence-and-code`)
 * - `sekvens-poeng`: 1(20) (`sequence-and-score`)
 * - `kode-poeng`: 31(20) (`code-and-score`)
 * - `poeng`: 20 (`score`)
 */
export type Nummereringsstil =
  | 'sekvens'
  | 'kode'
  | 'sekvens-kode'
  | 'sekvens-poeng'
  | 'kode-poeng'
  | 'poeng'

/** Kolonnen som viser poeng i postbeskrivelsen for en poengløype (`score-column`). */
export type Poengkolonne = 'A' | 'B' | 'H'

/** Stafettinnstillinger for en løype med gafling (`<relay>` og `<relay-branch>`). */
export interface StafettOppsett {
  /** Første startnummer for lagene (`first-team`, standard 1). */
  førsteLag: number
  /** Antall lag (`teams`). */
  lag: number
  /** Antall etapper per lag (`legs`). */
  etapper: number
  /** Greinbokstav (f.eks. `'A'`) låst til bestemt etappe (1-indeksert). */
  etappeGreiner?: Record<string, number>
}

/** En løype, som en ordnet sekvens av post-id-er. */
export interface Course {
  id: string
  name: string
  /**
   * Plassen løypa har i løypelista, når løypefila sier det: Purple Pens
   * `order`. Lavest først. Se lib/loypeorden.ts.
   */
  orden?: number
  /** Post-id-er i rekkefølge, inkludert start og mål. */
  controlIds: string[]
  /**
   * Løypelengde i meter, målt slik `lengdemåling` sier. Alltid regnet ut, så
   * den som bare skal vise den, ikke trenger strekkene.
   */
  lengthM: number
  climbM?: number
  /**
   * Hvordan lengden måles (lib/veivalg.ts). Mangler det, er det langs
   * strekene, som i løyper fra før valget fantes. I .ppen `layout-length`.
   */
  lengdemåling?: Lengdemåling
  /**
   * Satt når `climbM` er regnet av høydemodellen: stigningen i hele meter, og
   * et merke for det den er regnet av. Skriver noen et annet tall i `climbM`,
   * gjelder det, og dette faller bort. I .ppen `layout-climb`.
   */
  regnetStigning?: { m: number; grunnlag: string }
  /**
   * Klassene som går løypa, når løypeleggeren har fylt dem ut. OCAD har dem
   * som egne objekter (klasser som peker på løypa); Purple Pen har ikke et
   * eget felt, og der står de ofte i undertittelen i stedet, se `undertittel`.
   * Leses av arrangørsystemet til klassesjekken og deltakerestimatet.
   */
  klasser?: string[]
  /** Purple Pens undertittel (`secondary-title`), der klassene ofte står. */
  undertittel?: string
  /** Visningsmodus for postbeskrivelsen (`description-kind`). Standard er symboler. */
  beskrivelsesmodus?: Beskrivelsesmodus
  /** Egne tekstlinjer i postbeskrivelsen (f.eks. sikkerhetsbeskjeder). */
  tekstlinjer?: Tekstlinje[]
  /** Utsnitt, ark og målestokk løypeleggeren har satt for utskrift av løypa. */
  utskrift?: Utskrift
  /**
   * Kartbytter lagt på vanlige poster i løypa (deler løypa i Del 1, Del 2, …).
   * Separate `<control kind="map-exchange">`-poster deler også løypa uten å stå her.
   */
  kartbytter?: KartbyttePåPost[]
  /** Utskriftsoppsett per del (0-indeksert: 0 = Del 1), fra `<print-area part="0">`. */
  delUtskrift?: Record<number, Utskrift>
  /** Innstillinger per del (0-indeksert), fra `<part-options part="0" show-finish="...">`. */
  delValg?: Record<number, { visMål?: boolean }>
  /** Første ledd-id når løypa har gafling eller sommerfugl (`<first course-control>`). */
  førsteLedd?: string
  /** Kjedeleddene (`<course-control>`) når løypa har gafling eller sommerfugl. */
  ledd?: Løypeledd[]
  /** Skjul variantkoden på kartet (`<name hide-variations-on-map="true">`). */
  skjulVarianterPåKart?: boolean
  /**
   * Høyst så mange varianter av en gaflet løype (`<name layout-max-variations>`):
   * mange gaflinger gir fort hundrevis, og ingen trenger så mange ulike kart.
   * Uten tak brukes alle (`alleVarianter` i lib/gafling.ts velger ut).
   */
  maksVarianter?: number
  /** Stafettinnstillinger (`<relay>` og `<relay-branch>`). */
  stafett?: StafettOppsett
  /** Løypeart: utelatt / `'normal'` for vanlig løype, `'poeng'` for poengløype (Score-O). */
  art?: Løypeart
  /**
   * Typen som er valgt i løypeskjemaet. Styrer bare hvilke valg som står
   * framme (lib/loypetype.ts). I .ppen `layout-course-type` på `<course>`.
   */
  løypetype?: Løypetype
  /** Løypa skal ha kartbytte, så valget står ved postene. I .ppen `layout-map-exchanges`. */
  medKartbytte?: boolean
  /** Nummereringsstil ved postringene på kartet (`<labels label-kind="...">`). */
  nummereringsstil?: Nummereringsstil
  /** Første postnummer i løypa (`<labels first-control-ordinal="...">`, standard 1). */
  førstePostnummer?: number
  /** Poeng per post-id i en poengløype (`<course-control points="...">`). */
  poeng?: Record<string, number>
  /** Kolonne for poeng i postbeskrivelsen (`<options score-column="A|B|H">`). */
  poengkolonne?: Poengkolonne
  /**
   * Postnumre løypeleggeren har flyttet for hånd, slått opp på postens id:
   * avstanden fra postens senter til midten av nummeret, i kartets millimeter.
   * Poster som ikke står her, får nummeret der det er ledig.
   */
  nummerplass?: Record<string, Punkt>
  /**
   * Klipp i postringene som bare gjelder denne løypa, slått opp på postens id —
   * når poster ligger tett i akkurat denne løypa, eller den trenger mer
   * klipt enn de andre. Kommer i tillegg til postens egne klipp
   * (`Control.ringklipp`), som gjelder alle løyper. Lagres som
   * `<circle-gaps>` i leddet (`<course-control>`), som Purple Pen lar være.
   */
  ringklipp?: Record<string, Ringklipp[]>
  /**
   * Klype-O (lib/klypeo.ts): poster med klesklyper, og ekstraposten den som
   * tar en klype, løper innom før neste post. Ekstrapostene står ikke i
   * `controlIds`. I .ppen `layout-clothespins` på `<course>`.
   */
  klyper?: Klypepost[]
  /**
   * Løypa er grunnløypa i en tsjekkisk stafett (lib/tsjekkisk.ts). I .ppen
   * `layout-czech-relay` på `<course>`.
   */
  tsjekkisk?: TsjekkiskOppsett
}

/** Løypene en tsjekkisk stafett består av: løper 1 og 2, lang og kort. */
export type TsjekkiskSlag = 'lang1' | 'lang2' | 'kort1' | 'kort2'

/** Hvordan løypene i en tsjekkisk stafett er laget av grunnløypa. */
export interface TsjekkiskOppsett {
  /** Postene i grunnløypa som er vekslingspunkter. Starten og målet er det alltid. */
  veksling: string[]
  /** Postene som ikke er med i de korte løypene. */
  utenKort: string[]
  /** Fram og tilbake, så begge løper alle sløyfene. */
  tilbake: boolean
  /** Om det er laget korte løyper. */
  kort: boolean
  /** Starten og målet ved hvert vekslingspunkt, i rekkefølge. */
  punkter: { post: string; start: string; mål: string }[]
  /** Løypene som er laget. */
  løyper: Partial<Record<TsjekkiskSlag, string>>
}

/** En post i en klype-O-løype der det henger klesklyper. */
export interface Klypepost {
  /** Posten i løypa klypene henger på. */
  post: string
  /** Ekstraposten den som tar en klype, må innom. */
  ekstra: string
  /** Hvor mange klyper som skal henges ut, når det er bestemt. */
  antall?: number
}

/**
 * Hvordan en løype er satt opp for utskrift i løypefila.
 *
 * Purple Pen lagrer det per løype, og for «alle poster» på arrangementet.
 * Appen leser det for å kunne skrive ut det samme utsnittet; den endrer det
 * ikke.
 */
export interface Utskrift {
  /** Den delen av kartet som skal med, i kartets millimeter. */
  område?: { minX: number; minY: number; maxX: number; maxY: number }
  /** Arket i millimeter, slik det ligger — bredden er den lange siden når det er liggende. */
  ark?: { bredde: number; høyde: number }
  /** Målestokken løypa skrives ut i. */
  målestokk?: number
  /**
   * Hvor langt layouten står flyttet på arket, i millimeter på papiret (x mot
   * høyre, y nedover): kartet, løypa og layouten er flyttet sammen på
   * papiret i utskriften («Alt»). I .ppen står det som `layout-offset-x` og
   * `-y` på `<print-area>`, som Purple Pen lar være.
   */
  layoutFlytt?: { x: number; y: number }
}

/** Hele arrangementet, parset fra .ppen. */
export interface EventData {
  title: string
  /** Filnavnet på kartet, slik det står i løypefila. */
  mapFile: string
  /**
   * Alle bakgrunnskartene løypefila viser til, i den rekkefølgen de står i
   * fila. OCAD lar løypeleggeren legge inn flere — sprintkartet og
   * skogskartet, eller kartet og et påtrykksark — og da er ikke det første
   * nødvendigvis det man skal laste opp. `mapFile` er fortsatt det første,
   * som forslag; lista er der for at brukeren skal kunne velge et annet.
   *
   * Valgfritt fordi arrangementer lagret før dette valget fantes, mangler den.
   */
  mapFiles?: string[]
  /** Kartets målestokk, f.eks. 10000. */
  mapScale: number
  /**
   * Oppløsningen til bakgrunnskartet, når løypefila bruker et bilde (PNG,
   * JPEG) som kart: Purple Pens `<map kind="bitmap" dpi>`. Postene står da i
   * millimeter fra bildets nedre venstre hjørne, 25,4/dpi per piksel, og
   * bildet kan legges under dem uten å strekkes. Mangler for OCAD-kart.
   */
  bildekartDpi?: number
  /**
   * Målestokken løypeleggeren har tenkt å skrive ut i, når fila oppgir den.
   * Purple Pen har den per løype, OCAD i utskriftsparametrene. Den styrer hvor
   * store postringene skal være, se lib/kartnorm.ts.
   */
  printScale?: number
  /**
   * OCAD-versjonen løypefila er lagret i, når den er eldre enn 12. Appen kan
   * bare skrive tilbake i OCAD 12 og nyere; utkast fra eldre filer gjøres om
   * til Purple Pen når de lagres (`kanLagresIOcad`).
   */
  ocadVersjon?: number
  controls: Control[]
  courses: Course[]
  /**
   * Strekk med knekk eller merking. Strekk uten noe av delene står ikke her.
   *
   * Valgfritt fordi arrangementer som ble lagret før appen leste strekk, ligger
   * i basen uten feltet. Da er svaret «vi vet ikke om strekkene», ikke «ingen
   * av dem har knekk», og en rett linje er da det eneste vi kan tegne.
   */
  legs?: Leg[]
  /**
   * Veivalgene og korteste lovlige vei på strekkene. I .ppen
   * `layout-route-choices`, `layout-rejected-routes` og `layout-legal-route` på
   * `<leg>`.
   */
  veivalg?: Veivalg[]
  /**
   * Annet løypepåtrykk enn postene, se `Kartsymbol`. Valgfritt fordi
   * arrangementer lagret før appen leste dem, mangler feltet.
   */
  symboler?: Kartsymbol[]
  /** Layout på kartet: whiteout, tekst, bilder, linjer, rammer, postbeskrivelse. */
  objekter?: Kartobjekt[]
  /** Utskriftsoppsettet for «alle poster», se `Utskrift`. */
  utskrift?: Utskrift
  /** Visningsmodus for postbeskrivelsen i «Alle poster» (`<all-controls description-kind>`). */
  beskrivelsesmodus?: Beskrivelsesmodus
  /**
   * Hvordan løypefila vil ha symbolene målt opp, se `PaatrykkModus`. Purple
   * Pens `scale-sizes`.
   */
  symbolstørrelse?: 'forstørret' | 'utskrift' | 'kart'
  /**
   * Kartnormen løypefila er satt opp etter, når den sier det: ISOM for
   * skogkart, ISSprOM for sprint. Purple Pens `<standards map>`.
   */
  kartnorm?: 'isom' | 'issprom'
  /**
   * Egne størrelser på påtrykket, som forhold til normens: postringens ytre
   * diameter, strekbredden og nummerhøyden. Purple Pens
   * `control-circle-size-ratio`, `line-width-ratio` og `number-size-ratio`.
   */
  symbolforhold?: { ring: number; strek: number; nummer: number }
  /**
   * Om lilla skal blandes med kartet under framfor å dekke det, når løypefila
   * tar stilling til det. Purple Pens `blend-purple`.
   */
  blandLilla?: boolean
}

/**
 * En rettelse på vei tilbake i løypefila.
 *
 * Bare feltene som er satt, skrives. En post som har fått ny kode men står der
 * den sto, har `kode` og ingenting mer — da er det ingen fare for at en
 * avrundet koordinat fra appen erstatter den løypeleggeren tegnet.
 */
export interface Postendring {
  /**
   * Postens id i fila: `<control id>` i Purple Pen, postkoden i OCAD. Altså
   * uten appens prefiks — se `filId` i lib/postid.ts.
   */
  controlId: string
  /** Ny plassering, i mm i kartets koordinatsystem. */
  posisjon?: Punkt
  /** Ny postkode. */
  kode?: string
  /** Hele beskrivelsesraden slik den gjelder nå, i 2024-nummerering. */
  beskrivelse?: DescriptionEntry[]
}

/**
 * Hvor langt en post har kommet.
 *
 * Trinnene er arbeidet et arrangement består av, gjort av ulike folk: én
 * sjekker postplassen, én merker fram til den, én setter ut, en annen går
 * kontrollrunden, og en prøveløper finner posten fra løypa til slutt. Hvilke av
 * trinnene som gjelder, bestemmes per arrangement. `problem` står utenfor
 * rekken — se lib/status.ts, som eier både rekkefølgen og valget av trinn.
 */
export type ControlState =
  | 'planlagt'
  | 'sjekket'
  | 'merket'
  | 'merke-kontrollert'
  | 'utsatt'
  | 'kontrollert'
  | 'prøveløpt'
  | 'innhentet'
  | 'problem'

/** Hvem som tok posten til et trinn, og når. Se `ControlStatus.utført`. */
export interface Utført {
  /** Signaturen til den som gjorde det: «Ståle G.». */
  by: string
  /** ISO-tidspunkt. */
  at: string
}

/**
 * En tagg på en post: hvem som satte den, og om det den ber om, er ordnet.
 *
 * Utgaver av appen fra før dette leser bare `by` og `at`, og sender resten
 * videre urørt.
 */
export interface Taggføring extends Utført {
  /**
   * Satt når taggen er noe som må ordnes før løpet («Må lånes strøm»), og ikke
   * bare en opplysning om posten. De vanlige kjennes igjen på navnet, se
   * `gjøremålstagger` i lib/tagger.ts.
   */
  ordnes?: boolean
  /** Hvem som ordnet det, og når. Mangler så lenge det gjenstår. */
  ordnet?: Utført
}

/** Feltstatus for én post. Dette er dataene som endres underveis og synkes. */
export interface ControlStatus {
  controlId: string
  state: ControlState
  /** Justert posisjon i mm, satt hvis ringen er flyttet. Ellers brukes Control.x/y. */
  adjusted?: { x: number; y: number }
  /** Overstyrte postbeskrivelser, satt hvis de er endret i felt. */
  descriptions?: DescriptionEntry[]
  /**
   * Overstyrt postkode, satt hvis koden er endret i felt. Det skjer oftere enn
   * man tror: enheten som faktisk henges opp har ikke alltid den koden løypefila
   * sier, og da er det koden i skogen som er den riktige.
   */
  code?: string
  /**
   * Hvem som gjorde den siste endringen på posten, og når.
   *
   * Merk at dette er *siste endring* — ikke hvem som satte ut posten. Feltet
   * skrives på hver eneste oppdatering, også når det bare er enhetstallet som
   * er rettet eller ringen som er dratt på plass. Skal man vite hvem som tok
   * posten til et bestemt trinn, er det `utført` som svarer på det.
   */
  by?: string
  /** ISO-tidspunkt for siste endring. Se `by`. */
  at?: string
  /**
   * Hvem som tok posten til hvert trinn, og når.
   *
   * `by` alene kan ikke svare på det: den skrives over av hver endring, så en
   * post Kari satte ut og Ståle senere rettet enhetstallet på, ser ut som om
   * Ståle satte den ut. Det er nettopp det spørsmålet en kontrollrunde hviler
   * på — «hvem satte ut denne?» — så trinnene får sin egen oppføring.
   *
   * Skrives bare når statusen faktisk flyttes, se `setState` i App.tsx, og
   * bare framover: et trinn som angres, mister oppføringen sin igjen, for da
   * er det ikke gjort lenger.
   *
   * Ligger på statusen framfor i løypefila av samme grunn som postkoden og
   * utstyret: den lagres som JSON i `payload`, så et nytt felt her når fram til
   * resten av laget uten at serveren trenger å vite om det.
   */
  utført?: Partial<Record<ControlState, Utført>>
  /**
   * Oppgavene som er huket av på denne posten, nøklet på oppgavens id.
   *
   * Selve oppgavene hører til arrangementet og deles med laget, se
   * lib/oppgaver.ts; det er hakkene som hører til posten. En sjekkliste er per
   * post nettopp fordi svaret er det: at batteriet på post 31 er lest av, sier
   * ingenting om post 32.
   *
   * Hvem og når står i hvert hakk, av samme grunn som i `utført` — «hvem så på
   * dette» er hele spørsmålet en kontrollrunde hviler på.
   *
   * Ligger på statusen framfor i løypefila fordi den lagres som JSON i
   * `payload`, så et nytt felt her når fram til resten av laget uten at
   * serveren trenger å vite om det.
   */
  avkrysset?: Record<string, Utført>
  /**
   * Taggene på posten («Hardt underlag», «Meldepost»), nøklet på navnet, med
   * hvem som satte dem og når, og om det de ber om er ordnet. Se
   * lib/tagger.ts. Flettes oppføring for oppføring som `avkrysset`.
   */
  tagger?: Record<string, Taggføring>
  /**
   * Hvem som har ansvar for hvert trinn, når noen har fått det.
   *
   * Speilbildet av `utført`: den sier hvem som *gjorde* noe, denne hvem som
   * *skal*. Begge er nøklet på trinn, fordi arbeidsfordelingen faktisk går på
   * trinn — prøveløperen tildeles prøveløping på åtte poster, ikke åtte poster
   * i sin helhet, og den som henter inn er sjelden den som satte ut.
   *
   * Aldri påkrevd. De fleste løp fordeler ingenting, og en post uten tildeling
   * er en post hvem som helst kan ta — som er den vanlige tilstanden og skal
   * være det. Tildelingen er et tilbud til dem som trenger den, ikke et hinder
   * for dem som ikke gjør det.
   *
   * Navnet er signaturen, samme form som `by`: «Ståle G.». Det er den appen
   * kjenner folk på overalt ellers, og en tildeling til et navn som ikke finnes
   * er ikke en feil — det kan være noen som ennå ikke har åpnet appen.
   *
   * Ligger på statusen, altså JSON i `payload`, så tildelingen når fram til
   * laget uten at serveren trenger å vite om den.
   */
  tildelt?: Partial<Record<ControlState, string>>
  /**
   * Trinnet posten sto på da den fikk et problem.
   *
   * Problem ligger utenfor stigen, så uten dette vet ingen hvor posten skal
   * tilbake når problemet er ordnet. Se `trinnFørProblem` i lib/status.ts.
   */
  førProblem?: ControlState
  /** GPS-posisjonen enheten hadde da posten ble bekreftet. */
  gps?: { lat: number; lon: number; accuracy: number }
  /**
   * Når hvert felt sist ble endret, der det ikke er `at`.
   *
   * Statusen flettes felt for felt når to enheter har endret samme post, se
   * lib/statusflett.ts — der står også nøklene og hvorfor oppslaget er spart.
   * Skrives av `putStatus` og av flettingen, aldri for hånd.
   */
  endret?: Record<string, string>
  /**
   * `at` slik den var da `endret` sist ble skrevet. Er de to ulike, er
   * `endret` foreldet — statusen har vært innom en telefon som ikke kjenner
   * feltet — og ses bort fra.
   */
  stemplet?: string
  /**
   * Antall stemplingsenheter posten skal ha.
   *
   * Utelatt betyr én, som er det aller vanligste — se `enheterPå` i
   * lib/postoversikt.ts, som er stedet standarden står. Noen poster trenger
   * flere: en fellesstart med mange løpere gjennom samme post samtidig, eller
   * en post to løyper deler i hver sin retning.
   *
   * Står på statusen framfor i løypefila fordi hverken Purple Pen eller OCAD
   * har et sted å skrive det, og fordi svaret ofte kommer av befaringen.
   */
  enheter?: number
  /**
   * Om posten trenger stativ eller fot.
   *
   * Et eget spørsmål fra antallet: det finnes postplasser uten noe å feste i —
   * en flate, en åpen myr — der enheten må stå på egne bein. Den som pakker
   * bilen trenger begge tallene, se lib/postoversikt.ts.
   */
  stativ?: boolean
}

/**
 * Georeferering av kartet: koblingen mellom kartkoordinater (mm) og WGS84.
 *
 * Den finnes i to former, og forskjellen er vesentlig. Er kartfila selv
 * georeferert, regner vi gjennom den ekte kartprojeksjonen. Er den ikke det,
 * må brukeren kalibrere, og da har vi bare en affin tilnærming å gå på.
 */
export type Georef = CalibratedGeoref | ProjectedGeoref

/**
 * Utledet av kalibreringspunkter i felt: en Helmert-transform (ensartet
 * skala, rotasjon og flytting) fra kartmillimeter til meter øst/nord.
 */
export interface CalibratedGeoref {
  kind: 'kalibrering'
  /**
   * UTM-sonen transformen går til, som EPSG-kode: a, b, tx og ty fører
   * kartmillimeter til projeksjonens meter.
   *
   * Mangler den, er kalibreringen fra før den ble regnet i UTM, og går til
   * lokale meter rundt det første punktet. Den omregningen er ikke målriktig
   * (se lib/geo.ts), så en slik kalibrering regnes på nytt fra punktene sine
   * når den leses — se `gjeldendeGeoref`.
   */
  epsg?: number
  /** Kalibreringspunkter brukt til å utlede transformen. */
  points: CalibrationPoint[]
  /** Helmert-parametre. */
  a: number
  b: number
  tx: number
  ty: number
  /** Kvadratisk middelavvik i meter, som mål på kalibreringens kvalitet. */
  rmseM: number
  /** Poster som er dratt på plass etterpå, se `Justering`. */
  justering?: Justering
}

/**
 * Hentet rett fra kartfilas eget koordinatsystem.
 *
 * Her regnes hver posisjon gjennom kartprojeksjonen. En affin tilnærming
 * ville vært enklere, men den bommer med flere titalls meter i kartkantene,
 * fordi en projeksjon som UTM ikke er affin.
 */
export interface ProjectedGeoref {
  kind: 'projeksjon'
  /** EPSG-koden kartet er tegnet i. */
  epsg: number
  /** Navn på koordinatsystemet, til visning. */
  crsName?: string
  /** Kartets referansepunkt i projeksjonens koordinater. */
  easting: number
  northing: number
  /** Kartets målestokk, som gir mm -> meter. */
  scale: number
  /** Kartets dreining i forhold til rutenettet, i grader. */
  grivation: number
  /** Poster som er dratt på plass etterpå, se `Justering`. */
  justering?: Justering
}

/**
 * Manuell overstyring av en georeferering som bommer.
 *
 * Både kartfilas eget koordinatsystem og en kalibrering målt med håndholdt GPS
 * kan være noen titalls meter feil, og det ser man først når postene tegnes
 * oppå et flyfoto: ringen ligger i myra ved siden av veikrysset den skulle
 * ligge i. Da drar brukeren posten dit den hører hjemme, og hvert slikt drag
 * blir et anker her.
 *
 * Ett anker flytter kartet uten å røre retning eller målestokk — brukeren har
 * sagt hvor én post ligger, ikke hvordan kartet er dreid. To ankre gir også
 * dreining og skala, og flere enn to utjevnes med minste kvadraters metode.
 *
 * `basis` er georefereringen justeringen er regnet ut fra, tatt vare på i sin
 * helhet. Uten den kunne ikke et anker fjernes igjen: en justert transform
 * bærer ingen spor av hva den var før.
 */
export interface Justering {
  /** Postene som er dratt på plass, med posisjonen de ble sluppet på. */
  ankre: CalibrationPoint[]
  /** Georefereringen ankrene justerer. Har aldri selv en justering. */
  basis: Georef
  /** Kvadratisk middelavvik i meter mellom ankrene og der de havner. */
  avvikM?: number
}

export interface CalibrationPoint {
  /** Punkt i kartkoordinater, mm. */
  x: number
  y: number
  lat: number
  lon: number
  label?: string
  /**
   * Hvor posisjonen kom fra: GPS-en der brukeren sto, eller et punkt pekt ut i
   * et bakgrunnskart. Punkter målt inn før dette valget fantes, mangler feltet
   * og er alltid GPS.
   */
  kilde?: 'gps' | 'kart'
}

/** Et punkt pekt ut både i et kartbilde og i terrenget. */
export interface Rasterpunkt {
  /** Piksler fra bildets venstre kant og fra toppen. */
  px: number
  py: number
  lat: number
  lon: number
}

/**
 * Hvor et kartbilde (PNG eller JPEG) ligger i kartrommet.
 *
 * Et bilde har bare piksler. Georefereringen gir det en ramme av samme slag
 * som en georeferert OCAD-fil har: et referansepunkt i en UTM-sone, en
 * målestokk og en dreining. Postene lagres i millimeter i den ramma, og er
 * dermed bundet til terrenget og ikke til bildet — et nytt bilde av det samme
 * terrenget kan legges inn i samme ramme uten at postene flytter seg.
 */
export interface Rasterplassering {
  /** Bildets størrelse i piksler. */
  bredde: number
  høyde: number
  /** Kartramma, i samme form som `MapCrs` i lib/geo.ts. */
  ramme: {
    easting: number
    northing: number
    scale: number
    code: number
    name: string
    grivation: number
  }
  /**
   * Bildets hjørner i kartmillimeter: øverst til venstre, øverst til høyre,
   * nederst til høyre, nederst til venstre.
   */
  hjørner: [Punkt, Punkt, Punkt, Punkt]
  /** Punktene georefereringen er regnet ut av. */
  punkter: Rasterpunkt[]
  /** Kvadratisk middelavvik i meter mellom punktene og der de havner. */
  avvikM: number
  /**
   * Tjenesten bildet ble hentet fra («Kartverket», «MapAnt» …), når det ble
   * laget av bakgrunnsflisene på startsida (`BakgrunnsutsnittDialog`). Utelatt
   * for et bilde brukeren valgte selv, som et innskannet o-kart.
   */
  kilde?: string
}
