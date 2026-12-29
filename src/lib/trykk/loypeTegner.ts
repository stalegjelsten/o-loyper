/**
 * Løypepåtrykket og layouten, lagt i samme tegneliste som kartet.
 *
 * Geometrien er den appen allerede viser på skjermen, hentet fra de samme
 * funksjonene: strekk kortet inn mot ringene, med knekk, klipp og merking fra
 * `legs.ts`; ringklipp fra `postsymbol.ts`; spesialsymbolene fra
 * `kartsymboler.ts`; postnumrenes plass fra `postnummer.ts`; postbeskrivelsen
 * fra `beskrivelsesark.ts`. Det som står på arket skal være det løypeleggeren
 * så da løypa ble lagt.
 *
 * Målene er kartnormens, regnet om til kartfilas millimeter av `kartMm`, slik
 * at en postring dekker like mye terreng uansett utskriftsmålestokk. Layout er
 * annerledes: Purple Pen måler skrift og streker der i millimeter på arket.
 */
import { løypecmyk } from '../loypefarge'
import { jpegMål } from './rasterTegner'
import { ringklippSomTegnes } from '../ringklipp'
import { beskrivelsesark } from '../beskrivelsesark'
import {
  MERKET_MELLOMROM_MM,
  MERKET_STREK_MM,
  forLøype,
  kartMm,
  målestokkTekst,
  normmål,
  strekluft,
  nummeromriss,
  type Normmål,
  type Paatrykk,
} from '../kartnorm'
import {
  avrundetRektangel,
  ellipsePunkter,
  erstattTekstmakroer,
  nordlinjefelt,
  objekterIVisningen,
  parallellLinje,
  type Kartløper,
} from '../layoutverktoy'
import { symbolgeometri } from '../kartsymboler'
import { tekstoppsett } from '../tekstoppsett'
import { erInnebygd, skriftbane } from './skrifter'
import { erPoengløype, postEtikettPåKart } from '../etikett'
import { alleVarianterVisning, GREINFARGER, greinfarger, greinPerPost, harGafling, variantLøype } from '../gafling'
import { oversiktsstrekk, PILARM_ANDEL, strekkpil } from '../gaflingsoversikt'
import { kuttKryssinger, legNøkkel, strekkbiter } from '../legs'
import { strekkPåKartet } from '../strekkpaakartet'
import {
  delErMed,
  delvisning,
  parIVisningen,
  effektivtStrekk,
  kartutdelingerPåStrekk,
  løypeStrekkGeometri,
  retningUtFraPost,
  starttrekanter,
  trekantretninger,
} from '../loypedeler'
import { KODEANDEL, SIFFERHØYDE, nummerLuft, nummerSkrift, plasserNumre } from '../postnummer'
import { bakgrunnFra, type Mørkekart } from '../kartmorke'
import { målringklipp, SAMLET_GRENSE_MM, startVedMål } from '../startmaal'
import { kryssluftKartMm, radiusKartMm, ringbuer, strekkuttKartMm } from '../postsymbol'
import { kuttfarge, kuttlinje, visesUtenLøype } from '../kutting'
import { erInnfelt, iOmriss, mikroposter, rammeomriss } from '../innfelt'
import { KLYPEMELLOMROM_MM, KLYPESTREK_MM, klypevisning } from '../klypeo'
import type {
  Control,
  Course,
  EventData,
  Kartobjekt,
  Kartsymbol,
  KartsymbolArt,
  Punkt,
  Delvalg,
} from '../types'
import type { Bane } from './bane'
import { FLYTT, KURVE, LINJE, LUKK, polylinje, sirkel, utdrag } from './bane'
import { tekstbredde } from './tekstbredde'
import { strekmønster } from './strekmonster'
import type { Kartinfo } from '../kartinfo'
import type { PngPiksler } from './png'
import { tegnSvg } from './svgTegner'
import { merkeMedÅr } from '../godkjenningsmerke'
import { vektorbilde, type Vektorbilde } from '../svgVektor'
import { hexTilFarge, lesCmyk } from '../layoutverktoy'
import type { Farge, Fyll, Strek, Tegneliste, Tekst } from './tegneliste'
import { glyferLangsLinje, linjetekststørrelse } from '../linjetekst'
import { bareBelter, korridorfelt, meterTilKartMm, STANDARD_KORRIDORBREDDE_M, strekkErstattet } from '../korridor'
import { kanForveksles, tilfeldigAv } from './dreining'
import {
  blindebelter,
  formhvitt,
  golfkant,
  golfvinduer,
  smultringer,
  strekknøkkel,
  utgangsstrek,
  UTGANGSSTREK_MM,
  type Teknikkmaske,
} from './teknikkmaske'
import { NORDLINJER_UT_MM, nordlinjerIFelter, type Nordlinjefelt } from '../nordlinjer'
import { ENDE_BUTT, ENDE_RUND, HJØRNE_GJÆRET, HJØRNE_RUNDT, HJØRNE_SKÅRET } from './tegneliste'

export interface Løypevalg {
  event: EventData
  /** Løypa som skal trykkes. Uten løype trykkes alle postene, med postkode. */
  løype: Course | null
  /** Variantkode for en løype med gafling (f.eks. «AB»), eller `null`/utelatt for alle varianter. */
  variant?: string | null
  /** Del av en flerdelt løype (0 = Del 1), eller `null`/utelatt for hele løypa. */
  del?: Delvalg | null
  paatrykk: Paatrykk
  /** Der posten faktisk står, når den er flyttet i felt. Ellers plassen i løypefila. */
  posisjon?: (post: Control) => Punkt
  /** Hvordan lilla legges på kartet, se `Lilla`. Uten valg følges løypefila. */
  lilla?: Lilla
  /** Fargen på løypetrykket (CMYK), i stedet for kartets eller normens lilla, se lib/loypefarge.ts. */
  løypefarge?: string
  /** Hvordan løypetrykket ligger på kartet det legges oppå, se `Trykkdekning`. */
  dekning?: Trykkdekning
  /**
   * Bildene i layouten som ikke er JPEG, lest på forhånd per objekt-id, se
   * `lesBilder` i `loypePdf.ts`. Lesingen er asynkron; tegningen er det ikke.
   */
  bilder?: Map<string, PngPiksler>
  /** Opplysningene om bakgrunnskartet, til plassholdere som `$(MapInfo)`. */
  kartinfo?: Kartinfo | null
  /** Løpsdatoen (`ÅÅÅÅ-MM-DD`), til plassholderen `$(EventDate)`. */
  løpsdato?: string | null
  /** Løperen kartet er til, til plassholderne i tekst. */
  løper?: Kartløper
  /**
   * Tegn bare layouten, ikke poster, strekk, numre eller påtrykk: til
   * layouten som står én gang på et ark med flere kart. Løypa og delen gjelder
   * fortsatt postbeskrivelsen og plassholderne.
   */
  bareLayout?: boolean
  /** Uten løype: plassholderne for løypa (`$(CourseName)` …) blir tomme. */
  utenLøype?: boolean
  /** Layouten som tegnes, i stedet for den som hører til løypa i arrangementet. */
  objekter?: Kartobjekt[]
  /** Hvor mørkt kartet er, så numrene holder seg unna det mørkeste, se `lib/kartmorke.ts`. */
  mørke?: Mørkekart | null
  /** Karthusk: bare postene fra plass `fra` til og med `til` tegnes, se `karthusk.ts`. */
  strekk?: { fra: number; til: number }
  /** Karthusk: ruta strekket står i, med merket i hjørnet og en tynn strek rundt. */
  rute?: { boks: { minX: number; minY: number; maxX: number; maxY: number }; merke?: string; kant?: boolean }
  /**
   * Én variant av en gaflet løype: tegn også postene i de andre greinene, uten
   * strekk, i greinas farge (`GREINFARGER`) og med bokstaven til greina. Tallet
   * er hvor mye de dekker kartet, fra 0 til 1.
   */
  andreGreiner?: number
  /**
   * Områdene som står i et innfelt kart på arket (omrissene, i kartets
   * millimeter): postene løypa både kommer til og går fra inne i ett av dem,
   * tegnes ikke her, og heller ikke strekkene deres, se `lib/innfelt.ts`.
   */
  innfelte?: readonly (readonly Punkt[])[]
  /** Et innfelt kart: bare postene og strekkene inne i omrisset tegnes. Numrene er løypas. */
  bareI?: readonly Punkt[]
  /** Golf, smultring eller blinde strekk: hvitt over kartet ut fra løypa, se `teknikkmaske.ts`. */
  maske?: Teknikkmaske
  /**
   * Rundt kart: alt utenfor sirkelen er hvitt. Midten og radien er i kartets
   * millimeter; `kant` tegner en tynn strek rundt.
   */
  sirkel?: { midt: Punkt; radius: number; kant?: boolean; stiplet?: boolean }
  /**
   * Rotert kart: hvert postnummer dreies for seg, i en tilfeldig vinkel
   * trukket av frøet og postens id, så tallene ikke røper nord eller
   * papirretningen. Tall som kan forveksles opp ned, får strek under.
   */
  nummerfrø?: string
  /**
   * Postnumrene dreies så mye (radianer mot klokka) når det ikke er noe frø:
   * motsatt av dreiningen kartet får for misvisningen, så de står rett på arket.
   */
  nummervinkel?: number
  /**
   * Hvor nord står på arket, i radianer mot klokka fra kartets nord: når
   * kartet dreies for misvisningen, er det magnetisk nord. Starttrekanten som
   * peker nord («Alle poster», poengløyper), piktogrammene, kryssene og
   * skraveringen i påtrykket rettes etter den, så de står rett på arket.
   */
  nordvinkel?: number
}

/**
 * Hvordan en del av løypetrykket legges på det som er under: `blandet` ganger
 * fargene med hverandre (multiply), som trykkfarge på papir, så svarte og brune
 * streker synes like mørke gjennom det. Et tall er hvor mye det dekker, fra 0
 * til 1, for programmer som ikke kan blande.
 */
export type Trykkmåte = 'blandet' | number

/**
 * Løypetrykket uten kart, til å legges oppå et kart i et annet program.
 * `strek` er ringene, strekene og resten av påtrykket, og `numre` er
 * postnumrene. Numrene får da sitt eget lag, og det hvite omrisset ligger
 * mellom dem og strekene, som i kartet på skjermen.
 */
export interface Trykkdekning {
  strek: Trykkmåte
  numre: Trykkmåte
}

/**
 * Hvordan løypepåtrykket legges på kartet.
 *
 * På et trykt kart dekker ikke lilla det som ligger under: fargen trykkes oppå,
 * og en sti eller en stein under ringen synes gjennom den. En PDF må etterligne
 * det, og det finnes tre måter:
 *
 * - `under` er kartnormens: lilla legges under svart, brunt og blått strek i
 *   fargerekkefølgen, så detaljene tegnes oppå ringen. Flatefargene dekkes. Det
 *   ser likt ut i alle lesere og på alle skrivere, og er standard. Normen deler
 *   lilla i to: nedre lilla (ringer, strekk, start, mål) ligger under kartets
 *   streker, mens øvre lilla (postnumre, merket rute, forbudte områder og
 *   ruter, kartutdeling) ligger over kartet, se `ØVRE_LILLA`.
 * - `blandet` lar lilla blandes med alt under, slik to trykkfarger blandes. Alt
 *   synes gjennom, men lilla skifter farge etter underlaget — over vann blir den
 *   blå, og et postnummer i en innsjø blir vanskelig å lese.
 * - `over` legger lilla øverst og dekker det som er under.
 */
export type Lilla = 'under' | 'blandet' | 'over'

// Påtrykkets farger får nummer kartets fargetabell ikke bruker, og plass over
// alt i den: først det hvite som dekker kartet, så lilla, så layout i andre
// farger, og øverst postbeskrivelsen med sin hvite bunn.
export const FARGE_DEKKHVIT = -101
export const FARGE_LILLA = -102
export const FARGE_SVART = -103
export const FARGE_ARKHVIT = -104
export const FARGE_ARKSVART = -105
/** Lilla oppå hvite felt, når resten av lilla ligger under kartets streker. */
export const FARGE_LILLA_OVER = -106
/** Øvre lilla, over kartet, når nedre lilla ligger under kartets streker. */
export const FARGE_LILLA_OVRE = -107
/** Det hvite omrisset rundt postnumrene: over kartet og løypa, rett under tallene. */
export const FARGE_NUMMEROMRISS = -108
/** Linjene foran greinene i postbeskrivelsen med alle gaflingene: ett nummer per farge, herfra og nedover. */
const FARGE_ARKGREIN = -110
/** Postene i greinene en variant ikke går, ett nummer per farge, herfra og nedover. */
export const FARGE_ANDRE_GREINER = -130
/** Nordlinjene oppå hvite felt som slipper dem gjennom. */
const FARGE_NORDLINJER = -150
/** Kuttingen får nummer herfra og nedover, ett per farge (og ett til over hvite felt). */
const FARGE_KUTT = -160

/**
 * Symbolene normen legger i øvre lilla, over kartets streker: kartutdeling
 * (702), merket rute (707), forbudt område (709), forbudt rute (711) og, i
 * sprint, kryssingsseksjon (710.2) og midlertidig byggverk (714). Alt annet
 * påtrykk er nedre lilla, som ligger under svart, brunt og blått.
 */
const ØVRE_LILLA: ReadonlySet<KartsymbolArt> = new Set<KartsymbolArt>([
  'kartutdeling',
  'forbudt-område',
  'stengt-område',
  'farlig-område',
  'forbudt-rute',
  'kryssingsseksjon',
])
/** Rammene rundt innfelte kart får nummer herfra og nedover, ett per farge; det første er det hvite rundt målestokken. */
const FARGE_INNFELTRAMME = -190
/** Layout i en egen CMYK-farge får nummer herfra og nedover. */
const FARGE_EGEN = -200
/** Postnumrene i et eget lag (`Trykkdekning`) får nummer herfra og nedover, ett per farge. */
export const FARGE_NUMMER = -80000
/** Fylte flater i layouten får nummer herfra og nedover, ett per flate. */
const FARGE_FLATE = -90000
/** Flatene og strekene i SVG-bilder får nummer herfra og nedover, ett per lag. */
const FARGE_VEKTOR = -100000

/** Skriften på målestokken over et innfelt kart, i millimeter på arket. */
const INNFELT_SKRIFT_MM = 5

/** Det en farge får av måten den legges på kartet. Heldekkende er en vanlig farge. */
const trykkmåte = (måte: Trykkmåte | undefined): Pick<Farge, 'dekning' | 'blandes'> =>
  måte === 'blandet' ? { blandes: true } : måte !== undefined && måte < 1 ? { dekning: Math.max(0, måte) } : {}

/** Lilla slik kartnormen oppgir den for løypepåtrykk, når kartet ikke har sin egen. */
const LILLA_CMYK: Farge['cmyk'] = [0.35, 0.85, 0, 0]


/**
 * Tegner løypa i lista, og legger fargene den bruker til i fargetabellen.
 * Returnerer det som ikke kunne tegnes slik løypefila ber om.
 */
export function tegnLøype(liste: Tegneliste, farger: Farge[], valg: Løypevalg): string[] {
  const { event, løype } = valg
  // En løype kan ha sin egen strekbredde og sine egne ringer.
  const paatrykk = forLøype(valg.paatrykk, løype?.id)
  const advarsler = new Set<string>()
  const posisjon = valg.posisjon ?? ((c: Control) => ({ x: c.x, y: c.y }))
  const mm = (normMm: number) => kartMm(normMm, paatrykk)
  const norm = normmål(paatrykk)
  const strek = mm(norm.strek)

  // Kartet kan ha sin egen lilla for løypepåtrykk. Da er det den som gjelder:
  // karttegneren har valgt den for trykkeriet kartet er laget for.
  const kartlilla = farger.find((f) => /lilla|purple|violet/i.test(f.navn) && f.cmyk[1] > 0.5)
  const øverst = Math.min(0, ...farger.map((f) => f.orden))
  const ny = (nummer: number, navn: string, cmyk: Farge['cmyk'], trinn: number, blandes = false, skjermfarge = false) =>
    farger.push({
      nummer,
      navn,
      cmyk,
      orden: øverst - trinn,
      ...(blandes ? { blandes } : {}),
      ...(skjermfarge ? { skjermfarge } : {}),
    })
  const lilla: Lilla = valg.lilla ?? (event.blandLilla === false ? 'over' : 'under')
  const lillaCmyk = løypecmyk(valg.løypefarge) ?? kartlilla?.cmyk ?? LILLA_CMYK
  ny(FARGE_DEKKHVIT, 'Hvit som dekker kartet', [0, 0, 0, 0], 1)
  if (lilla === 'under') {
    farger.push({
      nummer: FARGE_LILLA,
      navn: 'Løypepåtrykk',
      cmyk: lillaCmyk,
      orden: plassUnderStrekene(liste, farger, norm.norm === 'issprom'),
    })
    ny(FARGE_LILLA_OVER, 'Løypepåtrykk over hvite felt', lillaCmyk, 2)
    ny(FARGE_LILLA_OVRE, 'Løypepåtrykk over kartet', lillaCmyk, 2)
  } else {
    ny(FARGE_LILLA, 'Løypepåtrykk', lillaCmyk, 2, lilla === 'blandet')
  }
  /** Måten alt løypetrykket utenom numrene legges på kartet. */
  const strekmåte = trykkmåte(valg.dekning?.strek)
  for (const f of farger) {
    if (f.nummer === FARGE_LILLA || f.nummer === FARGE_LILLA_OVER || f.nummer === FARGE_LILLA_OVRE) Object.assign(f, strekmåte)
  }
  // Uten lilla under kartets streker er det ingen forskjell på øvre og nedre.
  const øvre = lilla === 'under' ? FARGE_LILLA_OVRE : FARGE_LILLA
  // Omrisset ligger over alt annet påtrykk og kartet, men under tallene, som
  // står i lilla over det (trinn 2). Nedre lilla kan ligge på trinn 1,5 uten kart under.
  // Har tallene sitt eget lag, ligger omrisset over all lilla og bryter strekene.
  const omriss = mm(nummeromriss(paatrykk)) * 2
  if (omriss > 0) ny(FARGE_NUMMEROMRISS, 'Hvitt omriss rundt postnumrene', [0, 0, 0, 0], valg.dekning ? 2.02 : 1.9)
  const nummerlag = new Map<number, number>()
  /** Fargen et postnummer tegnes i: den samme som ellers, men i sitt eget lag med `Trykkdekning`. */
  const nummerfarge = (grunn: number): number => {
    if (!valg.dekning) return grunn
    let nummer = nummerlag.get(grunn)
    if (nummer === undefined) {
      nummer = FARGE_NUMMER - nummerlag.size
      const { cmyk } = farger.find((f) => f.nummer === grunn)!
      ny(nummer, 'Postnumre', cmyk, 2.04 + nummerlag.size * 1e-6)
      Object.assign(farger.at(-1)!, trykkmåte(valg.dekning.numre))
      nummerlag.set(grunn, nummer)
    }
    return nummer
  }
  const symbolfarge = (art: KartsymbolArt) => (ØVRE_LILLA.has(art) ? øvre : FARGE_LILLA)
  ny(FARGE_SVART, 'Svart i layout', [0, 0, 0, 1], 4)
  ny(FARGE_ARKHVIT, 'Bunnen i postbeskrivelsen', [0, 0, 0, 0], 5)
  ny(FARGE_ARKSVART, 'Postbeskrivelsen', [0, 0, 0, 1], 6)

  const egne = new Map<string, number>()
  /**
   * Purple Pens fargenavn, eller CMYK som «c,m,y,k», til et fargenummer.
   * Purple Pens «purple» er øvre lilla; «lower-purple» er nedre.
   */
  const objektfarge = (farge?: string): number => {
    if (farge === 'lower-purple') return FARGE_LILLA
    if (!farge || farge === 'purple') return øvre
    if (farge === 'black') return FARGE_SVART
    const kjent = egne.get(farge)
    if (kjent !== undefined) return kjent
    const cmyk = farge.split(',').map(Number)
    if (cmyk.length !== 4 || cmyk.some((v) => !Number.isFinite(v))) return FARGE_LILLA
    const nummer = FARGE_EGEN - egne.size
    egne.set(farge, nummer)
    ny(nummer, `Layout ${farge}`, cmyk.map((v) => Math.min(1, Math.max(0, v))) as Farge['cmyk'], 3, false, true)
    return nummer
  }

  /**
   * Fargen på ramma rundt et innfelt kart. Kartet i den ligger over
   * løypetrykket (trinn 2,1–2,4, se `innfeltTegner.ts`), så ramma må ligge over
   * det igjen, også når den er lilla.
   */
  const innfeltrammer = new Map<string, number>()
  const innfeltfarge = (farge = 'purple'): number => {
    const kjent = innfeltrammer.get(farge)
    if (kjent !== undefined) return kjent
    if (innfeltrammer.size === 0) ny(FARGE_INNFELTRAMME, 'Hvitt rundt målestokken til et innfelt kart', [0, 0, 0, 0], 2.48)
    const tall = farge.split(',').map(Number)
    const egen = tall.length === 4 && tall.every(Number.isFinite)
    const cmyk: Farge['cmyk'] =
      farge === 'black' ? [0, 0, 0, 1] : egen ? (tall.map((v) => Math.min(1, Math.max(0, v))) as Farge['cmyk']) : lillaCmyk
    const nummer = FARGE_INNFELTRAMME - 1 - innfeltrammer.size
    ny(nummer, `Ramme rundt innfelt kart ${farge}`, cmyk, 2.49, false, egen)
    innfeltrammer.set(farge, nummer)
    return nummer
  }

  // De fylte flatene ligger over løypetrykket og under teksten i egne farger,
  // hver i sitt lag, så rekkefølgen er den de står i.
  let flater = 0
  const flatefarge = (farge?: string): number => {
    const tall = farge?.split(',').map(Number) ?? []
    const cmyk: Farge['cmyk'] =
      farge === 'black'
        ? [0, 0, 0, 1]
        : tall.length === 4 && tall.every(Number.isFinite)
          ? (tall.map((v) => Math.min(1, Math.max(0, v))) as Farge['cmyk'])
          : lillaCmyk
    const nummer = FARGE_FLATE - flater
    ny(nummer, `Flate ${farge ?? 'purple'}`, cmyk, 2.5 + flater * 1e-6, false, farge !== 'purple')
    flater++
    return nummer
  }

  /**
   * Fargen en kutting tegnes i. Kuttingen er løypepåtrykk, ikke layout: den
   * trykkes som lilla — under kartets streker, blandet eller over, etter
   * `lilla` — så en sti eller stein under linja synes gjennom den. Den ligger
   * rett over den lilla. Med lilla under strekene tegnes den også oppå hvite
   * felt, klippet til dem (`over`), som den lilla.
   */
  const kuttfarger = new Map<string, { nummer: number; over?: number }>()
  const lillaOrden = farger.find((f) => f.nummer === FARGE_LILLA)!.orden
  const kuttnummer = (farge: string, øverstLag = false): number => {
    if (farge === 'purple' || farge === 'lower-purple') return øverstLag ? øvre : FARGE_LILLA
    const cmyk = farge === 'black' ? [0, 0, 0, 1] : farge.split(',').map(Number)
    if (cmyk.length !== 4 || cmyk.some((v) => !Number.isFinite(v))) return øverstLag ? øvre : FARGE_LILLA
    const kjent = kuttfarger.get(farge)
    if (kjent) return øverstLag && kjent.over !== undefined ? kjent.over : kjent.nummer
    const n = kuttfarger.size
    const c = cmyk.map((v) => Math.min(1, Math.max(0, v))) as Farge['cmyk']
    const nummer = FARGE_KUTT - 2 * n
    farger.push({
      nummer,
      navn: `Kutting ${farge}`,
      cmyk: c,
      orden: lillaOrden - 1e-4 - n * 1e-6,
      ...(lilla === 'blandet' ? { blandes: true } : {}),
      ...strekmåte,
    })
    let over: number | undefined
    if (lilla === 'under') {
      over = nummer - 1
      farger.push({ nummer: over, navn: `Kutting ${farge} over hvite felt`, cmyk: c, orden: øverst - 2 - 1e-4 - n * 1e-6, ...strekmåte })
    }
    kuttfarger.set(farge, { nummer, ...(over !== undefined ? { over } : {}) })
    return øverstLag && over !== undefined ? over : nummer
  }

  // Tegnelista ordner etter farge, men en SVG tegnes i rekkefølgen den står i
  // fila: et hvitt felt oppå et rødt skal ligge over det. Hver flate og strek
  // får derfor sitt eget lag, i fila sin rekkefølge, mellom layout i egne
  // farger og svart layout, der bildene ligger. Det som følger etter hverandre
  // i samme farge, deler lag.
  let vektorlag = 0
  let forrigeVektor: { hex: string; nummer: number } | null = null
  /** `hex` er fargen i SVG-en; et godkjenningsmerke kan i stedet ha CMYK («c,m,y,k»). */
  const vektorfarge = (hex: string): number => {
    if (forrigeVektor?.hex === hex) return forrigeVektor.nummer
    const f = hex.startsWith('#') ? hexTilFarge(hex) : hex
    const cmyk = (f === 'black' ? [0, 0, 0, 1] : f.split(',').map(Number)) as Farge['cmyk']
    const nummer = FARGE_VEKTOR - vektorlag
    farger.push({ nummer, navn: `Layoutbilde ${hex}`, cmyk, orden: øverst - 3.001 - vektorlag * 1e-6, ...(hex.startsWith('#') ? { skjermfarge: true } : {}) })
    vektorlag++
    forrigeVektor = { hex, nummer }
    return nummer
  }
  /** `merke` er et godkjenningsmerke: teksten tegnes med, og alt i `farge` når den er gitt. */
  const tegnVektor = (
    v: Vektorbilde,
    plass: { x: number; y: number; bredde: number; høyde: number },
    merke?: { farge?: string },
  ) => {
    const fargen = (hex: string) => vektorfarge(merke?.farge ?? hex)
    // Som i SVG: hele tegningen innenfor rammen, midt i den, uten å strekkes.
    if (!(v.bredde > 0 && v.høyde > 0 && plass.bredde > 0 && plass.høyde > 0)) return
    const skala = Math.min(plass.bredde / v.bredde, plass.høyde / v.høyde)
    const x0 = plass.x + (plass.bredde - v.bredde * skala) / 2
    const topp = plass.y + plass.høyde - (plass.høyde - v.høyde * skala) / 2
    for (const form of v.former) {
      const bane = tilKart(form.bane, (x) => x0 + (x - v.x) * skala, (y) => topp - (y - v.y) * skala)
      if (form.fyll) liste.fyll(fargen(form.fyll), bane, form.jevnOdde)
      if (form.strek) {
        const { farge, bredde, ende, hjørne } = form.strek
        liste.strek(
          fargen(farge),
          bane,
          bredde * skala,
          ende === 'rund' ? ENDE_RUND : ENDE_BUTT,
          hjørne === 'rundt' ? HJØRNE_RUNDT : hjørne === 'skåret' ? HJØRNE_SKÅRET : HJØRNE_GJÆRET,
        )
      }
    }
    for (const t of merke ? v.tekster : []) {
      liste.tekst(fargen(t.farge), {
        x: x0 + (t.x - v.x) * skala,
        y: topp - (t.y - v.y) * skala,
        vinkel: -t.vinkel,
        størrelse: t.størrelse * skala,
        linjeavstand: t.størrelse * skala * 1.2,
        linjer: [t.tekst],
        fet: t.fet,
        kursiv: t.kursiv,
        juster: t.juster,
      })
    }
    forrigeVektor = null
  }

  // --- Postene -------------------------------------------------------------

  const gafletAlle = Boolean(løype && harGafling(løype) && !valg.variant)
  const effektivLøype =
    løype && valg.variant && harGafling(løype)
      ? variantLøype(event, løype, valg.variant, { påKart: true })
      : løype
  const alleVar = gafletAlle && løype ? alleVarianterVisning(event, løype) : null
  const visning = effektivLøype && !gafletAlle ? delvisning(event, effektivLøype, valg.del) : null
  const postene: Control[] = alleVar
    ? alleVar.poster
    : visning
      ? visning.poster
      : event.controls
  // Karthusk: ett strekk av løypa. Numrene er de samme som i hele løypa.
  const poster = valg.strekk ? postene.slice(valg.strekk.fra, valg.strekk.til + 1) : postene
  const ekstraMål = valg.strekk ? undefined : visning?.ekstraMål
  // Drag som ikke er med på arket, er hoppet over: der går ingen strek.
  const hopp = visning?.hopp
  const kartbytteStartId = visning?.kartbytteStartId ?? null
  /**
   * Start- og stopp-postene i en intervalløype: retningen trekanten i ringen
   * har, én for hvert drag som begynner der. På et karthusk-ark er det bare
   * strekket som begynner på posten, som gir en.
   */
  const dragretninger = (postId: string): number[] => {
    const mot = (alleVar ?? visning)?.dragstarter.get(postId) ?? []
    return trekantretninger(
      poster,
      postId,
      valg.strekk ? mot.filter((id) => poster[0]?.id === postId && poster[1]?.id === id) : mot,
      legs,
      posisjon,
    )
  }
  // I oversikten har hver grein sin farge, trykt som den lilla (`kuttnummer`);
  // det alle løper, er lilla.
  const greiner = alleVar && løype ? greinfarger(løype) : null
  const greinnummer = (plass: number | undefined, ellers: number, øverstLag = false) =>
    plass === undefined ? ellers : kuttnummer(GREINFARGER[plass]!.cmyk, øverstLag)
  const alleStrekkpar: { fromId: string; toId: string }[] =
    alleVar?.strekkPar ??
    parIVisningen(poster, hopp).map(([fra, til]) => ({ fromId: fra.id, toId: til.id }))
  // Innfelte kart: her står ikke postene som bare er i dem — og i det innfelte
  // kartet bare det som er inne i området.
  const plassert = [...poster, ...(ekstraMål ? [ekstraMål] : [])].map((c) => ({ id: c.id, kind: c.kind, ...posisjon(c) }))
  const skjulte = valg.bareI
    ? new Set(event.controls.filter((c) => !iOmriss(valg.bareI!, posisjon(c))).map((c) => c.id))
    : mikroposter(plassert, løype && !erPoengløype(løype) ? alleStrekkpar : [], valg.innfelte ?? [])
  const synlig = (c: { id: string }) => !skjulte.has(c.id)
  const hovedstrekk = alleStrekkpar.filter((s) => !skjulte.has(s.fromId) && !skjulte.has(s.toId))
  // Klype-O: ekstrapostene og de stiplede strekkene til dem. På et
  // karthusk-ark står bare strekket det gjelder.
  const klyper = valg.strekk
    ? null
    : klypevisning(
        løype,
        event.controls,
        hovedstrekk,
      )
  // Strekkene går bare i bue rundt poster som er på dette kartet. Postene i de
  // andre greinene er det når de står nedtonet.
  const lagredeStrekk = strekkPåKartet(
    event,
    løype?.id,
    new Set([
      ...plassert.filter(synlig).map((c) => c.id),
      ...(klyper?.poster ?? []).map((c) => c.id),
      ...(valg.andreGreiner && !valg.strekk ? (løype?.ledd ?? []).map((l) => l.postId) : []),
    ]),
    [...hovedstrekk, ...(klyper?.par ?? [])],
  )
  // Oversikten over alle gaflingene: strekk som går gjennom andre poster
  // eller oppå hverandre, bues, se gaflingsoversikt.ts.
  const legs = alleVar
    ? oversiktsstrekk(alleVar.poster, alleVar.strekkPar, lagredeStrekk, {
        fri: (c) => strekkuttKartMm(c.kind, paatrykk) + strek / 2,
        posisjon,
      })
    : lagredeStrekk
  const postfarge = (id: string, ellers = FARGE_LILLA, øverstLag = false) =>
    greinnummer(greiner?.poster.get(id), ellers, øverstLag)

  const tegnTrekant = (p: Punkt, r: number, retningRad: number) => {
    const bane: Bane = []
    for (let k = 0; k < 3; k++) {
      const v = retningRad + (k * 2 * Math.PI) / 3
      bane.push(k === 0 ? FLYTT : LINJE, p.x + r * Math.cos(v), p.y + r * Math.sin(v))
    }
    bane.push(LUKK)
    liste.strek(FARGE_LILLA, bane, strek, ENDE_BUTT, HJØRNE_GJÆRET)
  }

  const erPoeng = erPoengløype(løype)
  // Punktet strekket inn til hver post kommer fra: forrige post, eller den
  // siste knekken. Et forskjøvet golfvindu flyttes den veien. Bare i en
  // løype med rekkefølge; en post løypa er innom to ganger, får det første.
  const innPerPost = new Map<string, Punkt>()
  if (løype && !erPoeng && !alleVar) {
    const rekke = ekstraMål ? [...postene, ekstraMål] : postene
    parIVisningen(rekke, hopp).forEach(([fra, til]) => {
      if (innPerPost.has(til.id)) return
      const knekk = legs.get(legNøkkel(fra.id, til.id))?.bends ?? []
      innPerPost.set(til.id, knekk[knekk.length - 1] ?? posisjon(fra))
    })
  }
  for (const ekstra of klyper?.poster ?? []) {
    const fraId = klyper!.par.find((s) => s.toId === ekstra.id)?.fromId
    const fra = event.controls.find((c) => c.id === fraId)
    if (!fra) continue
    const knekk = legs.get(legNøkkel(fra.id, ekstra.id))?.bends ?? []
    innPerPost.set(ekstra.id, knekk[knekk.length - 1] ?? posisjon(fra))
  }
  const innkommende = (id: string) => innPerPost.get(id)
  // Linje-O: postringene og numrene trykkes ikke, og strekene går gjennom
  // postene. Start, mål og det andre påtrykket står som ellers.
  const linjeO = !valg.bareLayout && valg.maske?.slag === 'linje' && Boolean(løype) && !erPoeng
  const strekkutt = (kind: Control['kind']) => (linjeO && kind === 'normal' ? 0 : strekkuttKartMm(kind, paatrykk))
  // Klipp for alle løyper, for denne løypa og der ringene går inn i hverandre.
  const ringklipp = ringklippSomTegnes((klyper ? [...poster, ...klyper.poster] : poster).filter(synlig), løype, mm(norm.postring) / 2, posisjon)
  // Start og mål som går inn i hverandre: ett symbol når de står nesten på
  // samme sted, ellers klippes målringene rundt trekanten (startmaal.ts).
  const startTrekantR = mm(norm.start) / Math.sqrt(3)
  const vedMål = startVedMål(
    ekstraMål ? [...poster, ekstraMål] : poster,
    posisjon,
    {
      samlet: mm(SAMLET_GRENSE_MM),
      overlapp: mm(norm.målYtre) / 2 + startTrekantR + strek + mm(strekluft(paatrykk)),
    },
  )
  const samletStart = new Set(vedMål.filter((v) => v.samlet).map((v) => v.startId))
  const startVed = new Map(vedMål.map((v) => [v.målId, v]))
  // Nord på arket: rett opp, eller magnetisk nord når kartet er dreid for
  // misvisningen.
  const nord = valg.nordvinkel ?? 0
  const nordGrader = (nord * 180) / Math.PI
  const startretning = (post: Control): number => {
    const i = poster.indexOf(post)
    const v = løype && !erPoeng && i >= 0 ? retningUtFraPost(poster, i, legs, posisjon) : null
    return v !== null ? (v * Math.PI) / 180 : Math.PI / 2 + nord
  }
  // En post løypa passerer to ganger, skal ha én ring.
  const tegnet = new Set<string>()
  const tegnPost = (post: Control, i: number) => {
    if (tegnet.has(post.id) || !synlig(post)) return
    tegnet.add(post.id)
    const p = posisjon(post)

    if (samletStart.has(post.id)) return
    if (post.kind === 'start' || post.kind === 'map-exchange') {
      // Trekanten peker mot neste post — eller rett nord i poengløype / Alle poster.
      const ut = løype && !erPoeng ? starttrekanter(poster, post.id, legs, posisjon) : []
      const retninger = ut.length > 0 ? ut.map((v) => (v * Math.PI) / 180) : [Math.PI / 2 + nord]
      for (const retning of retninger) tegnTrekant(p, mm(norm.start) / Math.sqrt(3), retning)
    } else if (post.kind === 'finish') {
      const ved = startVed.get(post.id)
      const start = ved && poster.find((c) => c.id === ved.startId)
      const ytre = mm(norm.målYtre) / 2
      const indre = mm(norm.målIndre) / 2
      const bane: Bane = []
      if (start && ved.samlet) {
        // Trekanten innskrevet i den ytre ringen, uten den indre. Gjærede
        // hjørner stikker en strekbredde forbi punktet; trukket inn en halv,
        // ender spissen i ytterkanten av ringen.
        sirkel(p.x, p.y, ytre, bane)
        liste.strek(FARGE_LILLA, bane, strek, ENDE_BUTT, HJØRNE_RUNDT)
        tegnTrekant(p, ytre - strek / 2, startretning(start))
      } else if (start) {
        // Ringene klippes rundt trekanten. Den gjærede spissen regnes med.
        const klipp = målringklipp(p, posisjon(start), (startretning(start) * 180) / Math.PI, {
          ytre,
          indre,
          trekantR: startTrekantR + strek / 2,
          avstand: strek + mm(strekluft(paatrykk)),
        })
        for (const [r, k] of [[ytre, klipp.ytre], [indre, klipp.indre]] as const) {
          const buer = ringbuer(k)
          if (buer) for (const [fra, til] of buer) sirkelbue(p.x, p.y, r, fra, til, bane)
          else sirkel(p.x, p.y, r, bane)
        }
        liste.strek(FARGE_LILLA, bane, strek, ENDE_BUTT, HJØRNE_RUNDT)
      } else {
        sirkel(p.x, p.y, ytre, bane)
        sirkel(p.x, p.y, indre, bane)
        liste.strek(FARGE_LILLA, bane, strek, ENDE_BUTT, HJØRNE_RUNDT)
      }
    } else if (post.kind === 'crossing-point' || post.kind === 'map-issue') {
      if (
        post.kind === 'map-issue' &&
        løype &&
        (post.kartutdelingPlass ?? 'start') !== 'start'
      ) {
        return
      }
      const art = post.kind === 'crossing-point' ? 'kryssingspunkt' : 'kartutdeling'
      const ut =
        post.kind === 'map-issue' && post.orientation === undefined && løype
          ? retningUtFraPost(poster, i, legs, posisjon)
          : null
      const vinkel =
        post.orientation !== undefined
          ? post.orientation
          : ut !== null
            ? (ut + 90) % 360
            : nordGrader
      tegnSymbol(
        liste,
        mm,
        norm,
        symbolfarge(art),
        { art, punkter: [p], vinkel },
        norm.symbolskala,
      )
    } else if (!linjeO) {
      const r = mm(norm.postring) / 2
      const buer = ringbuer(ringklipp.get(post.id) ?? [])
      const bane: Bane = []
      if (buer) for (const [fra, til] of buer) sirkelbue(p.x, p.y, r, fra, til, bane)
      else sirkel(p.x, p.y, r, bane)
      liste.strek(postfarge(post.id), bane, strek, ENDE_BUTT, HJØRNE_RUNDT)
      if (post.id === kartbytteStartId) {
        const v = løype ? retningUtFraPost(poster, i, legs, posisjon) : null
        const retning = v !== null ? (v * Math.PI) / 180 : Math.PI / 2 + nord
        tegnTrekant(p, Math.max(strek, r - strek * 0.6), retning)
      } else {
        for (const v of dragretninger(post.id)) {
          tegnTrekant(p, Math.max(strek, r - strek * 0.6), (v * Math.PI) / 180)
        }
      }
    }
  }
  if (!valg.bareLayout) poster.forEach(tegnPost)
  if (!valg.bareLayout && ekstraMål) tegnPost(ekstraMål, -1)
  if (!valg.bareLayout) klyper?.poster.forEach((c) => tegnPost(c, -1))

  // --- Strekkene -----------------------------------------------------------

  // En korridor kan stå for veien alene: da tegnes ikke strekene mellom
  // postene, som ellers ville gått rett over det hvite.
  // Er den bare på deler av løypa (`belte`), gjelder det strekkene den går langs.
  const objekter = valg.objekter ?? objekterIVisningen(event.objekter, løype?.id ?? null, valg.del)
  const korridorer = objekter.filter((o) => o.art === 'korridor' && o.punkter.length > 0)
  const korridorstandard = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, paatrykk.kartmålestokk)
  const somRing = (c: Control) => ({ ...posisjon(c), r: radiusKartMm(c.kind, paatrykk) })
  const utenStrekk = !bareBelter(korridorer) && korridorer.some((o) => o.utenStrekk)
  const tegnesStrekket = ([fra, til]: readonly [Control, Control]) =>
    !strekkErstattet(korridorer, korridorstandard, somRing(fra), somRing(til))
  if (løype && !erPoeng && !valg.bareLayout && !utenStrekk) {
    const heleLilla: Bane = []
    // Strekkene i en grein, i greinas farge.
    const iFarge = new Map<number, Bane>()
    const merkede: Bane = []
    const perPostId = new Map([...poster, ...(klyper?.poster ?? [])].map((c) => [c.id, c]))
    const hovedpar = (alleVar
      ? alleVar.strekkPar
          .map(({ fromId, toId }) => [perPostId.get(fromId), perPostId.get(toId)] as const)
          .filter((p): p is readonly [Control, Control] => Boolean(p[0] && p[1]))
      : parIVisningen(poster, hopp)
    )
      .filter(([fra, til]) => synlig(fra) && synlig(til))
      .filter(tegnesStrekket)
    // Strekkene til ekstrapostene kommer sist, så det er de som kuttes der de
    // krysser løypa.
    const strekkPar = [
      ...hovedpar,
      ...(klyper?.par ?? []).flatMap(({ fromId, toId }) => {
        const fra = perPostId.get(fromId)
        const til = perPostId.get(toId)
        return fra && til && synlig(fra) && synlig(til) ? [[fra, til] as const] : []
      }),
    ]
    // Golf kan ha bare en kort strek ut av hvert vindu, eller ingen streker.
    const golfstreker = valg.maske?.slag === 'golf' ? valg.maske.streker : undefined
    if (valg.maske && golfstreker === 'utgang') {
      const forbi = (UTGANGSSTREK_MM * paatrykk.utskriftsmålestokk) / paatrykk.kartmålestokk
      for (const [fra, til] of strekkPar) {
        const bane = [posisjon(fra), ...(legs.get(legNøkkel(fra.id, til.id))?.bends ?? []), posisjon(til)]
        const vindu = golfkant(
          valg.maske,
          { ...bane[0]!, id: fra.id, fra: innkommende(fra.id) },
          bane[1]!,
          paatrykk.kartmålestokk,
        )
        utgangsstrek(bane, strekkutt(fra.kind), vindu + forbi).forEach((q, j) =>
          heleLilla.push(j === 0 ? FLYTT : LINJE, q.x, q.y),
        )
      }
    }
    const alleStrekk = golfstreker
      ? []
      : strekkPar.map(([fra, til]) =>
          strekkbiter(
            posisjon(fra),
            posisjon(til),
            strekkutt(fra.kind),
            strekkutt(til.kind),
            effektivtStrekk(fra, til, legs.get(legNøkkel(fra.id, til.id))),
          ),
        )
    // Krysser løypa seg selv, kuttes det seneste strekket, som på skjermen.
    kuttKryssinger(alleStrekk, kryssluftKartMm(paatrykk)).forEach((biter, nr) => {
      const par = strekkPar[nr]
      const grein = par && greiner?.strekk.get(legNøkkel(par[0].id, par[1].id))
      let hele = heleLilla
      const klype = nr >= hovedpar.length
      if (grein !== undefined) {
        const farge = greinnummer(grein, FARGE_LILLA)
        hele = iFarge.get(farge) ?? []
        iFarge.set(farge, hele)
      }
      for (const bit of biter) {
        if (bit.punkter.length < 2) continue
        if (!bit.merket && !klype) {
          // Et strekk som begynner der det forrige sluttet (linje-O), er
          // samme strek videre, så hjørnet blir helt.
          const n = hele.length
          const første = bit.punkter[0]!
          const videre =
            n >= 2 && Math.abs(hele[n - 2]! - første.x) < 1e-6 && Math.abs(hele[n - 1]! - første.y) < 1e-6
          bit.punkter.forEach((q, j) => {
            if (j === 0 && videre) return
            hele.push(j === 0 ? FLYTT : LINJE, q.x, q.y)
          })
          continue
        }
        // Merket strekk er stiplet, med hele streker i begge ender. Det er også
        // strekket til en ekstrapost i klype-O, med kortere streker.
        const strekMm = bit.merket ? MERKET_STREK_MM : KLYPESTREK_MM
        const mellomromMm = bit.merket ? MERKET_MELLOMROM_MM : KLYPEMELLOMROM_MM
        const mål = bit.merket ? merkede : hele
        const p = polylinje(
          bit.punkter.map((q) => q.x),
          bit.punkter.map((q) => q.y),
        )
        const lengde = p.s[p.s.length - 1]!
        const m = strekmønster(lengde, {
          hoved: mm(strekMm),
          ende: mm(strekMm),
          mellomrom: mm(mellomromMm),
          sekundært: 0,
          endemellomrom: 0,
          minst: 0,
        })
        if (m.hel) utdrag(p, 0, lengde, mål)
        else for (const [a, b] of m.streker) utdrag(p, a, b, mål)
      }
      // I oversikten over alle gaflingene viser en pil hvilken vei strekket
      // løpes, i samme farge som strekket.
      const pil = alleVar ? strekkpil(biter.map((b) => b.punkter), mm(norm.postring) * PILARM_ANDEL) : null
      if (pil) pil.forEach((q, j) => hele.push(j === 0 ? FLYTT : LINJE, q.x, q.y))
    })
    liste.strek(FARGE_LILLA, heleLilla, strek, ENDE_BUTT, HJØRNE_RUNDT)
    for (const [farge, bane] of iFarge) liste.strek(farge, bane, strek, ENDE_BUTT, HJØRNE_RUNDT)
    // Merket rute er øvre lilla: stiene og gjerdene den følger, skal ikke
    // dekke den.
    liste.strek(øvre, merkede, strek, ENDE_BUTT, HJØRNE_RUNDT)

    // Kartutdeling midt på strekk (`map-issue-middle`): øvre lilla, vinkelrett på strekket.
    for (const ku of kartutdelingerPåStrekk(poster, legs, posisjon)) {
      tegnSymbol(
        liste,
        mm,
        norm,
        symbolfarge('kartutdeling'),
        { art: 'kartutdeling', punkter: [ku.punkt], vinkel: ku.vinkel },
        norm.symbolskala,
      )
    }
  }

  // --- Postnumrene ---------------------------------------------------------

  const sett = new Set<string>()
  const unike: Control[] = []
  for (const c of klyper ? [...poster, ...klyper.poster] : poster) {
    if (!sett.has(c.id) && synlig(c)) {
      sett.add(c.id)
      unike.push(c)
    }
  }
  // Normen oppgir hvor høye sifrene skal være, ikke skriftstørrelsen, og
  // sifrene er snaut tre firedeler av den.
  const skrift = nummerSkrift(mm(norm.nummer))
  const luft = nummerLuft(skrift) + mm(norm.strek) / 2
  const rekkefølge = alleVar?.sekvens ?? visning?.sekvens ?? new Map<string, number[]>()
  // I en løype avgjør nummereringsstilen om ringen får sekvensnummer, kode,
  // poeng eller en kombinasjon. Trykkes alle postene, er det postkoden.
  // I oversikten over alle gaflingene står ingen nummer på postene i en
  // grein: de har ulike nummer i variantene, og fargen sier hvor de hører til.
  const tekstFor = (post: Control) =>
    klyper?.etiketter.has(post.id)
      ? klyper.etiketter.get(post.id)!
      : greiner?.poster.has(post.id)
      ? ''
      : postEtikettPåKart(post, løype, løype ? (rekkefølge.get(post.id) ?? []) : undefined)
  // Alle numrene plasseres samlet, så de holder seg unna hverandre, andre
  // ringer, forbindelsesstreker og numre løypeleggeren har flyttet for hånd.
  const løypeGeo =
    løype && !erPoeng
      ? løypeStrekkGeometri(
          klyper ? [...poster, ...klyper.poster] : poster,
          legs,
          (kind) => strekkuttKartMm(kind, paatrykk),
          posisjon,
          klyper || hopp?.size || skjulte.size > 0 ? [...hovedstrekk, ...(klyper?.par ?? [])] : alleVar?.strekkPar,
        )
      : null
  const allePoster = [
    ...poster,
    ...(ekstraMål && !poster.some((c) => c.id === ekstraMål.id) ? [ekstraMål] : []),
    ...(klyper?.poster ?? []),
  ].filter(synlig)
  // Trykkes alle postene, står kodene mindre enn løypenumrene (se KODEANDEL).
  const kodeskala = løype ? 1 : KODEANDEL
  // I et innfelt kart skal numrene stå inne i ramma: utenfor den er det som om
  // kartet var mye mørkere enn svart.
  const mørket = bakgrunnFra(valg.mørke)
  const nummerbakgrunn: typeof mørket = valg.bareI
    ? (minX, minY, maxX, maxY) =>
        [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]].every(([x, y]) => iOmriss(valg.bareI!, { x: x!, y: y! }))
          ? (mørket?.(minX, minY, maxX, maxY) ?? 0)
          : 4
    : mørket
  const plasser = plasserNumre(
    allePoster.map((c) => ({
      id: c.id,
      ...posisjon(c),
      r: radiusKartMm(c.kind, paatrykk),
      label: tekstFor(c),
      naboer: løypeGeo?.naboer.get(c.id) ?? [],
      skala: kodeskala,
    })),
    skrift,
    luft,
    løype?.nummerplass ?? {},
    løypeGeo?.strekk ?? [],
    nummerbakgrunn,
  )
  for (const post of valg.bareLayout || linjeO ? [] : unike) {
    const plass = plasser.get(post.id)
    const tekst = tekstFor(post)
    if (!plass || !tekst) continue
    const eier = posisjon(post)
    // Begge normene legger nummeret (704) i øvre lilla, over kartets streker.
    // Purple Pen bruker nedre lilla for ISOM, men normteksten sier øvre.
    // Nummeret dreies om sitt eget midtpunkt, så plassen ved ringen står.
    const dreid =
      valg.nummerfrø !== undefined ? tilfeldigAv(`${valg.nummerfrø}|${post.id}`) * 2 * Math.PI : (valg.nummervinkel ?? 0)
    const halv = (skrift * kodeskala * SIFFERHØYDE) / 2
    const mx = eier.x + plass.midt.x
    const my = eier.y + plass.midt.y
    if (valg.nummerfrø !== undefined && kanForveksles(tekst)) {
      const b = (tekstbredde(tekst) * skrift * kodeskala) / 2
      const ned = halv + skrift * kodeskala * 0.14
      const [a, c] = [-b, b].map((x) => ({
        x: mx + x * Math.cos(dreid) + ned * Math.sin(dreid),
        y: my + x * Math.sin(dreid) - ned * Math.cos(dreid),
      }))
      const strek = [FLYTT, a!.x, a!.y, LINJE, c!.x, c!.y]
      const bredde = skrift * kodeskala * 0.07
      liste.strek(nummerfarge(norm.nummerØverst ? øvre : FARGE_LILLA), strek, bredde, ENDE_BUTT, HJØRNE_RUNDT)
      if (omriss > 0) liste.strek(FARGE_NUMMEROMRISS, strek, bredde + omriss, ENDE_RUND, HJØRNE_RUNDT)
    }
    const nummertekst: Omit<Tekst, 't'> = {
      x: mx + halv * Math.sin(dreid),
      // Plassen er midten av tallet; teksten settes på grunnlinja.
      y: my - halv * Math.cos(dreid),
      vinkel: dreid,
      størrelse: skrift * kodeskala,
      linjeavstand: skrift * kodeskala,
      linjer: [tekst],
      fet: false,
      kursiv: false,
      juster: 'midt',
    }
    liste.tekst(
      nummerfarge(postfarge(post.id, norm.nummerØverst ? øvre : FARGE_LILLA, norm.nummerØverst || omriss > 0)),
      nummertekst,
    )
    // Omrisset er den samme teksten som kant, i hvitt under tallet: halve
    // streken ligger inne i sifrene og dekkes av lilla (`medOmrissUtenforTallene`
    // i nimbus.ts tar den bort når kartet synes gjennom tallene).
    if (omriss > 0) liste.tekst(FARGE_NUMMEROMRISS, { ...nummertekst, omriss })
  }

  // --- Postene i greinene denne varianten ikke går ---------------------------

  if (valg.andreGreiner && løype && valg.variant && harGafling(løype) && !valg.bareLayout && !valg.strekk) {
    const bokstaver = greinPerPost(løype)
    const farge = greinfarger(løype).poster
    const med = new Set([...allePoster.map((c) => c.id), ...skjulte])
    const andre = event.controls.filter((c) => c.kind === 'normal' && bokstaver.has(c.id) && !med.has(c.id))
    // Plassene til løypas egne numre er bestemt; bokstavene holder seg unna dem.
    const bokstavskrift = skrift * KODEANDEL
    const merker = plasserNumre(
      [
        ...allePoster.map((c) => ({ id: c.id, ...posisjon(c), r: radiusKartMm(c.kind, paatrykk), label: tekstFor(c) })),
        ...andre.map((c) => ({
          id: c.id,
          ...posisjon(c),
          r: radiusKartMm(c.kind, paatrykk),
          label: bokstaver.get(c.id)!,
          skala: KODEANDEL,
        })),
      ],
      skrift,
      luft,
      Object.fromEntries([...plasser].map(([id, p]) => [id, p.midt])),
      løypeGeo?.strekk ?? [],
    )
    const brukt = new Map<number, number>()
    for (const post of andre) {
      // En post i flere greiner har ikke én farge, og får løypas egen.
      const plass = farge.get(post.id) ?? -1
      let nummer = brukt.get(plass)
      if (nummer === undefined) {
        nummer = FARGE_ANDRE_GREINER - brukt.size
        brukt.set(plass, nummer)
        farger.push({
          nummer,
          navn: `Andre greiner ${GREINFARGER[plass]?.navn ?? 'lilla'}`,
          cmyk: plass < 0 ? lillaCmyk : (GREINFARGER[plass]!.cmyk.split(',').map(Number) as Farge['cmyk']),
          // Rett under løypa, så den står klart fram der de møtes.
          orden: lillaOrden + 1e-4 + brukt.size * 1e-6,
          dekning: valg.andreGreiner,
        })
      }
      const p = posisjon(post)
      const ring: Bane = []
      sirkel(p.x, p.y, mm(norm.postring) / 2, ring)
      liste.strek(nummer, ring, strek, ENDE_BUTT, HJØRNE_RUNDT)
      const sted = merker.get(post.id)
      if (!sted) continue
      liste.tekst(nummer, {
        x: p.x + sted.midt.x,
        y: p.y + sted.midt.y - (bokstavskrift * SIFFERHØYDE) / 2,
        vinkel: 0,
        størrelse: bokstavskrift,
        linjeavstand: bokstavskrift,
        linjer: [bokstaver.get(post.id)!],
        fet: true,
        kursiv: false,
        juster: 'midt',
      })
    }
  }

  // --- Annet påtrykk: forbudte områder, kryssingspunkter, drikke ------------

  for (const symbol of valg.bareLayout ? [] : (event.symboler ?? [])) {
    if (!løype && !visesUtenLøype(symbol)) continue
    if (løype && symbol.løyper && !symbol.løyper.includes(løype.id)) continue
    if (løype && !delErMed(symbol.deler?.[løype.id], valg.del)) continue
    if (symbol.art === 'kutt') {
      // Kuttet stopper ved ringene, som strekkene, og har sin egen farge.
      const punkter = kuttlinje(symbol.punkter, poster, posisjon, (c) => strekkuttKartMm(c.kind, paatrykk))
      if (punkter.length < 2) continue
      tegnSymbol(liste, mm, norm, kuttnummer(kuttfarge(symbol)), { ...symbol, punkter })
      continue
    }
    tegnSymbol(liste, mm, norm, symbolfarge(symbol.art), symbol, 1, nordGrader)
  }

  // --- Layout --------------------------------------------------------------

  // Purple Pen måler layout i millimeter på arket.
  const arkMm = paatrykk.utskriftsmålestokk / paatrykk.kartmålestokk
  const hviteFelt: Bane[] = []
  const feltMedNordlinjer: Punkt[][] = []
  const feltUtenNordlinjer: Punkt[][] = []
  const nordfelt: Nordlinjefelt[] = []
  for (const o of objekter) tegnObjekt(o)

  // Korridorene i løypa er én åpning i det hvite: alt utenfor dem dekkes, eller
  // bare et belte langs dem når de er på deler av løypa, se lib/korridor.ts. De
  // følger kartet, så de regnes i kartets millimeter.
  // Vinduene i et golfkart er åpninger på samme måte, så et golfkart med en
  // korridor i får begge deler som én åpning.
  const maske = valg.bareLayout ? undefined : valg.maske
  const medMål = [...poster, ...(ekstraMål ? [ekstraMål] : []), ...(klyper?.poster ?? [])].filter(synlig)
  const vinduer =
    maske?.slag === 'golf'
      ? golfvinduer(
          maske,
          medMål
            .filter((c) => c.kind !== 'crossing-point' && c.kind !== 'map-issue')
            .map((c) => ({ ...posisjon(c), id: c.id, fra: innkommende(c.id) })),
          paatrykk.kartmålestokk,
        )
      : []
  const fyllHvitt = (ringer: Punkt[][]) => {
    if (ringer.length === 0) return
    const bane: Bane = []
    for (const ring of ringer) {
      ring.forEach((q, i) => bane.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
      bane.push(LUKK)
    }
    liste.fyll(FARGE_DEKKHVIT, bane, true)
    hviteFelt.push(bane)
  }
  // Rundt kart: alt utenfor sirkelen er hvitt, så papirkanten ikke viser nord.
  if (valg.sirkel && !valg.bareLayout) {
    const { midt, radius } = valg.sirkel
    const n = 180
    const ring = Array.from({ length: n }, (_, i) => ({
      x: midt.x + radius * Math.cos((i * 2 * Math.PI) / n),
      y: midt.y + radius * Math.sin((i * 2 * Math.PI) / n),
    }))
    const ytre = 2000
    fyllHvitt([
      [
        { x: midt.x - ytre, y: midt.y - ytre },
        { x: midt.x + ytre, y: midt.y - ytre },
        { x: midt.x + ytre, y: midt.y + ytre },
        { x: midt.x - ytre, y: midt.y + ytre },
      ],
      ring,
    ])
    if (valg.sirkel.kant) {
      const bane: Bane = []
      if (valg.sirkel.stiplet) {
        // Klippekant: jevne streker hele veien rundt, uten en kort rest til slutt.
        const rundt = polylinje(
          [...ring.map((q) => q.x), ring[0]!.x],
          [...ring.map((q) => q.y), ring[0]!.y],
        )
        const omkrets = rundt.s[rundt.s.length - 1]!
        const antall = Math.max(8, Math.round(omkrets / (3 * arkMm)))
        const periode = omkrets / antall
        for (let i = 0; i < antall; i++) utdrag(rundt, i * periode, (i + 2 / 3) * periode, bane)
      } else {
        sirkel(midt.x, midt.y, radius, bane)
      }
      liste.strek(objektfarge('black'), bane, 0.18 * arkMm, ENDE_BUTT, HJØRNE_RUNDT)
    }
  }
  if (maske?.slag === 'smultring') {
    fyllHvitt(
      smultringer(
        maske,
        medMål.filter((c) => c.kind === 'normal').map((c) => ({ ...posisjon(c), id: c.id })),
        paatrykk.kartmålestokk,
        // Hullet er det som ligger inne i postringen.
        radiusKartMm('normal', paatrykk),
      ),
    )
  }
  if (maske?.slag === 'blinde' && løype && !erPoeng) {
    const baner = parIVisningen(poster, hopp).map(([fra, til]) => {
      const leg = legs.get(legNøkkel(fra.id, til.id))
      return [posisjon(fra), ...(leg?.bends ?? []), posisjon(til)]
    })
    const nøkler = parIVisningen(poster, hopp).map(([fra, til]) => strekknøkkel(fra.id, til.id))
    fyllHvitt(blindebelter(maske, baner, paatrykk.kartmålestokk, nøkler))
  }
  if (maske?.slag === 'form') {
    // Løypa er postene og punkter langs strekkene, så et strekk som går
    // utenfor en form med innhakk, gjør formen større.
    const punkter = medMål.filter((c) => c.kind !== 'crossing-point' && c.kind !== 'map-issue').map(posisjon)
    if (løype && !erPoeng) {
      parIVisningen(poster, hopp).forEach(([fra, til]) => {
        const leg = legs.get(legNøkkel(fra.id, til.id))
        const bane = [posisjon(fra), ...(leg?.bends ?? []), posisjon(til)]
        bane.slice(1).forEach((b, k) => {
          const a = bane[k]!
          const n = Math.min(200, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 1.5))
          for (let t = 1; t < n; t++) punkter.push({ x: a.x + ((b.x - a.x) * t) / n, y: a.y + ((b.y - a.y) * t) / n })
        })
      })
    }
    const form = formhvitt(maske, punkter, paatrykk.kartmålestokk, radiusKartMm('normal', paatrykk))
    if (form) {
      fyllHvitt(form.hvitt)
      if (!maske.utenNordlinjer) nordfelt.push({ ringer: form.hvitt, kanter: form.kanter })
      if (maske.kant) {
        const bane: Bane = []
        for (const r of form.kanter) {
          r.forEach((q, i) => bane.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
          bane.push(LUKK)
        }
        liste.strek(objektfarge('black'), bane, 0.18 * arkMm, ENDE_BUTT, HJØRNE_RUNDT)
      }
    }
  }
  if (korridorer.length + vinduer.length > 0) {
    const { hvitt, kanter } = korridorfelt(
      [...korridorer, ...vinduer],
      korridorstandard,
      linjeO ? [] : medMål.map(somRing),
    )
    if (hvitt.length > 0) {
      fyllHvitt(hvitt)
      if (korridorer.some((k) => k.nordlinjer) || (vinduer.length > 0 && !maske?.utenNordlinjer)) {
        nordfelt.push({ ringer: hvitt, kanter: bareBelter([...korridorer, ...vinduer]) ? hvitt : hvitt.slice(1) })
      }
      const medKant = korridorer.find((k) => k.linje)
      const kantlinje = medKant?.linje ?? (vinduer.length > 0 && maske?.kant ? { bredde: 0.18 } : undefined)
      if (kantlinje) {
        const bane: Bane = []
        for (const kant of kanter) {
          const [første, siste] = [kant[0]!, kant[kant.length - 1]!]
          const lukket = kant.length > 3 && første.x === siste.x && første.y === siste.y
          const punkter = lukket ? kant.slice(0, -1) : kant
          punkter.forEach((q, i) => bane.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
          if (lukket) bane.push(LUKK)
        }
        liste.strek(
          objektfarge(medKant?.farge ?? 'black'),
          bane,
          Math.max(0.1, kantlinje.bredde) * arkMm,
          ENDE_BUTT,
          HJØRNE_RUNDT,
        )
      }
    }
  }

  // Et hvitt felt dekker kartet, men ikke løypa. Ligger lilla nede blant
  // kartets farger, ville feltet dekket den også — så påtrykket tegnes en gang
  // til oppå feltet, klippet til det.
  if (lilla === 'under') {
    const påtrykk = (liste.lag.get(FARGE_LILLA) ?? []).filter(
      (p): p is Strek | Fyll | Tekst => p.t !== 'klipp' && p.t !== 'bilde',
    )
    for (const felt of hviteFelt) liste.klipp(FARGE_LILLA_OVER, felt, påtrykk)
    for (const { nummer, over } of kuttfarger.values()) {
      if (over === undefined) continue
      const kutt = (liste.lag.get(nummer) ?? []).filter(
        (p): p is Strek | Fyll | Tekst => p.t !== 'klipp' && p.t !== 'bilde',
      )
      for (const felt of hviteFelt) liste.klipp(over, felt, kutt)
    }
  }

  // Et hvitt felt kan slippe nordlinjene gjennom. Linjene i kartfila er
  // kuttet ved detaljer, så det tegnes hele linjer der de skulle stått, i
  // kartets farge og tykkelse (se lib/nordlinjer.ts). De legges mellom det
  // hvite og lilla, så løypa fortsatt står over dem.
  const gitter = liste.nordlinjegitter
  if (feltMedNordlinjer.length + nordfelt.length > 0 && gitter) {
    const kilde = farger.find((f) => f.nummer === gitter.farge)
    farger.push({
      nummer: FARGE_NORDLINJER,
      navn: 'Nordlinjer over hvite felt',
      cmyk: kilde?.cmyk ?? [0, 0, 0, 1],
      orden: øverst - 1.5,
    })
    const bane: Bane = []
    // Et hvitt felt som ikke slipper dem gjennom (margen og tittelfeltet i en
    // arkmal), stopper dem, selv der et annet felt slipper dem gjennom.
    // Linjene står bare 1 tomme ut fra kartutsnittet, målt på arket.
    const stykker = nordlinjerIFelter(
      [...feltMedNordlinjer.map(nordlinjefelt), ...nordfelt],
      feltUtenNordlinjer.map(nordlinjefelt),
      gitter,
      NORDLINJER_UT_MM * arkMm,
    )
    for (const [p, q] of stykker) bane.push(FLYTT, p.x, p.y, LINJE, q.x, q.y)
    liste.strek(FARGE_NORDLINJER, bane, gitter.bredde, 0, 0)
  }

  /**
   * Purple Pens plassholdere i tekst: `$(PrintScale)` blir målestokken, og så
   * videre. Ukjente plassholdere blir stående, så det synes at noe mangler.
   */
  function makroer(tekst: string): string {
    return erstattTekstmakroer(tekst, {
      event,
      løype: effektivLøype,
      utskriftsmålestokk: paatrykk.utskriftsmålestokk,
      del: valg.del,
      antallDeler: visning?.antallDeler,
      variant: valg.variant,
      kartinfo: valg.kartinfo,
      løpsdato: valg.løpsdato,
      løper: valg.løper,
      ...(valg.utenLøype ? { utenLøype: true } : {}),
    })
  }

  function tegnObjekt(o: Kartobjekt): void {
    const [a, b] = o.punkter
    switch (o.art) {
      case 'whiteout': {
        if (o.punkter.length < 3) return
        const bane: Bane = []
        o.punkter.forEach((q, i) => bane.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
        bane.push(LUKK)
        // Partall-ulik: et felt som dekker alt utenfor et område, er ett
        // nøkkelhull (se lib/layoutverktoy.ts), og hullet skal stå åpent.
        liste.fyll(FARGE_DEKKHVIT, bane, true)
        hviteFelt.push(bane)
        if (o.nordlinjer) feltMedNordlinjer.push(o.punkter)
        else feltUtenNordlinjer.push(o.punkter)
        return
      }
      case 'flate': {
        if (o.punkter.length < 3) return
        const bane: Bane = []
        o.punkter.forEach((q, i) => bane.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
        bane.push(LUKK)
        liste.fyll(flatefarge(o.farge), bane)
        return
      }
      // Korridorene tegnes samlet, over.
      case 'korridor':
        return
      // Et filterområde er tegnet i kartet alt, se lib/filteromrade.ts.
      case 'filterområde':
        return
      case 'linje':
      case 'ramme':
      case 'ellipse': {
        const linje = o.linje ?? { slag: 'single' as const, bredde: 0.35 }
        const strekBredde = Math.max(0.1, linje.bredde) * arkMm
        // Målestokken til et innfelt kart, midt over ramma og i fargen den har.
        if (erInnfelt(o) && !o.innfelt.utenMålestokk) {
          const målestokk: Omit<Tekst, 't'> = {
            x: (o.punkter[0]!.x + o.punkter[1]!.x) / 2,
            y: Math.max(o.punkter[0]!.y, o.punkter[1]!.y) + strekBredde / 2 + 1.2 * arkMm,
            vinkel: 0,
            størrelse: INNFELT_SKRIFT_MM * arkMm,
            linjeavstand: INNFELT_SKRIFT_MM * arkMm,
            linjer: [målestokkTekst(o.innfelt.målestokk)],
            fet: true,
            kursiv: false,
            juster: 'midt',
          }
          liste.tekst(innfeltfarge(o.farge), målestokk)
          liste.tekst(FARGE_INNFELTRAMME, { ...målestokk, omriss: 1.2 * arkMm })
        }
        const hjørne = (linje.hjørne ?? 0) * arkMm
        const dobbelForskyvning =
          linje.slag === 'double'
            ? (Math.max(0.1, linje.bredde) + Math.max(0.1, linje.mellomrom ?? 0.5)) * arkMm * 0.5
            : 0

        const baner: Bane[] = []
        const leggTilPunkter = (punkter: Punkt[], lukk = false) => {
          if (punkter.length < 2) return
          const bane: Bane = []
          punkter.forEach((q, i) => bane.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
          if (lukk) bane.push(LUKK)
          baner.push(bane)
        }

        if (o.art === 'linje') {
          if (o.punkter.length < 2) return
          if (linje.slag === 'double') {
            leggTilPunkter(parallellLinje(o.punkter, dobbelForskyvning, false))
            leggTilPunkter(parallellLinje(o.punkter, -dobbelForskyvning, false))
          } else {
            leggTilPunkter(o.punkter)
          }
        } else {
          if (!a || !b) return
          const x0 = Math.min(a.x, b.x)
          const x1 = Math.max(a.x, b.x)
          const y0 = Math.min(a.y, b.y)
          const y1 = Math.max(a.y, b.y)
          if (erInnfelt(o) && o.kurve) {
            // Ramma er formet med punkter: streken følger kurven.
            const rundt = rammeomriss(o, arkMm)
            if (linje.slag === 'double') {
              leggTilPunkter(parallellLinje([...rundt, rundt[0]!], dobbelForskyvning, true), true)
              leggTilPunkter(parallellLinje([...rundt, rundt[0]!], -dobbelForskyvning, true), true)
            } else leggTilPunkter(linje.slag === 'dashed' ? [...rundt, rundt[0]!] : rundt, linje.slag !== 'dashed')
          } else if (o.art === 'ramme') {
            const byggRamme = (rx0: number, ry0: number, rx1: number, ry1: number, r: number) => {
              if (rx1 <= rx0 || ry1 <= ry0) return
              if (linje.slag === 'dashed') {
                leggTilPunkter(avrundetRektangel(rx0, ry0, rx1, ry1, r))
              } else {
                const bane: Bane = []
                avrundetRektangelBane(rx0, ry0, rx1, ry1, r, bane)
                baner.push(bane)
              }
            }
            if (linje.slag === 'double') {
              byggRamme(
                x0 - dobbelForskyvning,
                y0 - dobbelForskyvning,
                x1 + dobbelForskyvning,
                y1 + dobbelForskyvning,
                hjørne > 0 ? hjørne + dobbelForskyvning : 0,
              )
              byggRamme(
                x0 + dobbelForskyvning,
                y0 + dobbelForskyvning,
                x1 - dobbelForskyvning,
                y1 - dobbelForskyvning,
                Math.max(0, hjørne - dobbelForskyvning),
              )
            } else {
              byggRamme(x0, y0, x1, y1, hjørne)
            }
          } else {
            const cx = (x0 + x1) / 2
            const cy = (y0 + y1) / 2
            const rx = (x1 - x0) / 2
            const ry = (y1 - y0) / 2
            if (linje.slag === 'dashed') {
              leggTilPunkter(ellipsePunkter(cx, cy, rx, ry))
            } else if (linje.slag === 'double') {
              const ytre: Bane = []
              ellipse(cx, cy, rx + dobbelForskyvning, ry + dobbelForskyvning, ytre)
              baner.push(ytre)
              if (rx > dobbelForskyvning && ry > dobbelForskyvning) {
                const indre: Bane = []
                ellipse(cx, cy, rx - dobbelForskyvning, ry - dobbelForskyvning, indre)
                baner.push(indre)
              }
            } else {
              const bane: Bane = []
              ellipse(cx, cy, rx, ry, bane)
              baner.push(bane)
            }
          }
        }

        for (let bane of baner) {
          if (linje.slag === 'dashed') {
            bane = stiplet(bane, (linje.strek ?? 2) * arkMm, (linje.mellomrom ?? 0.5) * arkMm)
          }
          liste.strek(
            erInnfelt(o) ? innfeltfarge(o.farge) : objektfarge(o.farge),
            bane,
            strekBredde,
            ENDE_BUTT,
            hjørne > 0 ? HJØRNE_RUNDT : HJØRNE_GJÆRET,
          )
        }
        return
      }
      case 'tekst': {
        if (!a || !b || !o.tekst) return
        const linjer = makroer(o.tekst).split(/\r?\n/)
        const høyde = Math.abs(b.y - a.y)
        const oppsett = tekstoppsett(o, { bredde: Math.abs(b.x - a.x), høyde }, arkMm, linjer)
        const { størrelse } = oppsett
        const x0 = Math.min(a.x, b.x)
        const y0 = Math.max(a.y, b.y) - oppsett.grunnlinje
        const farge = objektfarge(o.farge)
        if (o.hvitBunn) {
          // Så stort som teksten faktisk blir, med litt luft rundt. Står det
          // ingenting når plassholderne er fylt inn, blir det ikke noe felt.
          const synlige = oppsett.linjer.filter((l) => l.bredde > 0)
          if (synlige.length > 0) {
            const luft = 0.8 * arkMm
            const venstre = x0 + Math.min(...synlige.map((l) => l.x)) - luft
            const høyre = x0 + Math.max(...synlige.map((l) => l.x + l.bredde)) + luft
            const topp = y0 + størrelse * 0.8 + luft
            const bunn = y0 - (linjer.length - 1) * oppsett.linjeavstand - størrelse * 0.25 - luft
            const felt: Bane = [
              FLYTT, venstre, topp,
              LINJE, høyre, topp,
              LINJE, høyre, bunn,
              LINJE, venstre, bunn,
              LUKK,
            ]
            liste.fyll(FARGE_DEKKHVIT, felt)
            hviteFelt.push(felt)
          }
        }
        if (erInnebygd(o.skrift?.navn)) {
          oppsett.linjer.forEach((l, i) => {
            liste.fyll(farge, skriftbane(l.tekst, o.skrift, { x: x0 + l.x, y: y0 - i * oppsett.linjeavstand, størrelse })!)
          })
          return
        }
        const stil = {
          vinkel: 0,
          størrelse,
          linjeavstand: oppsett.linjeavstand,
          fet: Boolean(o.skrift?.fet),
          kursiv: Boolean(o.skrift?.kursiv),
          juster: 'venstre' as const,
        }
        if (!o.juster || o.juster === 'start') liste.tekst(farge, { x: x0, y: y0, linjer, ...stil })
        else {
          oppsett.linjer.forEach((l, i) => {
            if (l.tekst) liste.tekst(farge, { x: x0 + l.x, y: y0 - i * oppsett.linjeavstand, linjer: [l.tekst], ...stil })
          })
        }
        if (o.skrift?.navn && !/^(arial|helvetica)/i.test(o.skrift.navn)) {
          advarsler.add(`Tekst i skrifta ${o.skrift.navn} er satt i Helvetica`)
        }
        return
      }
      case 'linjetekst': {
        if (!o.tekst || o.punkter.length < 2) return
        const tekst = makroer(o.tekst).replace(/\s*\r?\n\s*/g, ' ')
        const størrelse = linjetekststørrelse(o, arkMm)
        const fet = Boolean(o.skrift?.fet)
        const farge = objektfarge(o.farge)
        for (const g of glyferLangsLinje(o.punkter, tekst, størrelse, {
          fet,
          navn: o.skrift?.navn,
          ...(o.juster ? { juster: o.juster } : {}),
          ...(o.kantet ? { kantet: true } : {}),
        })) {
          const bane = skriftbane(g.tegn, o.skrift, { x: g.x, y: g.y, størrelse, vinkel: g.vinkel })
          if (bane) {
            liste.fyll(farge, bane)
            continue
          }
          liste.tekst(farge, {
            x: g.x,
            y: g.y,
            vinkel: g.vinkel,
            størrelse,
            linjeavstand: størrelse * 1.2,
            linjer: [g.tegn],
            fet,
            kursiv: Boolean(o.skrift?.kursiv),
            juster: 'venstre',
          })
        }
        return
      }
      case 'bilde': {
        if (!a || !b || !o.bilde) return
        const plass = {
          x: Math.min(a.x, b.x),
          y: Math.min(a.y, b.y),
          bredde: Math.abs(b.x - a.x),
          høyde: Math.abs(b.y - a.y),
        }
        if (o.godkjenningsmerke) {
          if (!makroer('$(MapApproved)')) {
            advarsler.add(
              'Godkjenningsmerket er ikke med: kartet er ikke merket som godkjent i Kartopplysninger',
            )
            return
          }
          const v = vektorbilde(merkeMedÅr(o.bilde.data, makroer('$(MapApprovedYear)')))
          if (!v) {
            advarsler.add(`Godkjenningsmerket «${o.godkjenningsmerke}» kunne ikke leses, og er ikke med`)
            return
          }
          tegnVektor(v, plass, o.farge && lesCmyk(o.farge) ? { farge: o.farge } : {})
          return
        }
        if (o.bilde.format === 'svg') {
          const v = vektorbilde(o.bilde.data)
          if (!v) {
            advarsler.add(`Bildet «${o.tekst ?? 'uten navn'}» er en SVG som ikke kunne leses, og er ikke med i PDF-en`)
            return
          }
          tegnVektor(v, plass)
          if (v.utelatt.length > 0) {
            advarsler.add(
              `Bildet «${o.tekst ?? 'uten navn'}» har ${v.utelatt.join(', ')}, som ikke kommer med — gjør tekst om til stier i tegneprogrammet`,
            )
          }
          return
        }
        const png = valg.bilder?.get(o.id)
        if (png) {
          const { bredde, høyde, kanaler, farger, alfa, fil } = png
          liste.bilde(FARGE_SVART, {
            ...plass,
            png: { fil: fil ?? tilBytes(o.bilde.data) ?? new Uint8Array(), farger, ...(alfa ? { alfa } : {}) },
            piksler: { bredde, høyde, kanaler },
          })
          return
        }
        const jpeg = lesJpeg(o.bilde.data)
        if (jpeg) {
          liste.bilde(FARGE_SVART, { ...plass, ...jpeg })
          return
        }
        advarsler.add(
          `Bildet «${o.tekst ?? 'uten navn'}» er verken JPEG eller PNG, og er ikke med i PDF-en`,
        )
        return
      }
      case 'beskrivelse': {
        if (!a || !b) return
        const rute = Math.hypot(b.x - a.x, b.y - a.y)
        if (rute <= 0) return
        // Arket tegnes med hundre enheter per rute, fra øvre venstre hjørne.
        tegnSvg(
          beskrivelsesark(event, effektivLøype, o.kolonner ?? 1, {
            ...(valg.del !== undefined ? { del: valg.del } : {}),
            ...(valg.variant !== undefined ? { variant: valg.variant } : {}),
          }).svg,
          {
          liste,
          svart: FARGE_ARKSVART,
          hvit: FARGE_ARKHVIT,
          // Linjene foran greinene står i greinas farge, som på kartet.
          farge: (hex) => {
            const i = GREINFARGER.findIndex((f) => f.hex === hex)
            if (i < 0) return null
            // Over den hvite bunnen i postbeskrivelsen, som det svarte.
            const nummer = FARGE_ARKGREIN - i
            if (!farger.some((f) => f.nummer === nummer)) {
              const cmyk = GREINFARGER[i]!.cmyk.split(',').map(Number) as Farge['cmyk']
              ny(nummer, `Postbeskrivelsen, grein ${GREINFARGER[i]!.navn}`, cmyk, 6)
            }
            return nummer
          },
          x: a.x,
          y: a.y,
          skala: rute / 100,
          advarsler,
        })
        return
      }
    }
  }

  // Karthusk: en tynn strek rundt ruta til å klippe etter, og hvilket strekk
  // den viser, i hjørnet. Øverst på arket, som postbeskrivelsen.
  if (valg.rute && !valg.bareLayout) {
    const { boks, merke, kant } = valg.rute
    if (kant) {
      liste.strek(
        FARGE_ARKSVART,
        [FLYTT, boks.minX, boks.minY, LINJE, boks.maxX, boks.minY, LINJE, boks.maxX, boks.maxY, LINJE, boks.minX, boks.maxY, LUKK],
        0.2 * arkMm,
        ENDE_BUTT,
        HJØRNE_GJÆRET,
      )
    }
    if (merke) {
      const størrelse = 3.2 * arkMm
      const luft = 1.2 * arkMm
      const bredde = tekstbredde(merke) * størrelse + 2 * luft
      const høyde = størrelse + luft
      const x = boks.minX + 1.5 * arkMm
      const y = boks.maxY - 1.5 * arkMm
      liste.fyll(FARGE_ARKHVIT, [FLYTT, x, y, LINJE, x + bredde, y, LINJE, x + bredde, y - høyde, LINJE, x, y - høyde, LUKK])
      liste.tekst(FARGE_ARKSVART, {
        x: x + luft,
        y: y - størrelse * 0.86,
        vinkel: 0,
        størrelse,
        linjeavstand: størrelse,
        linjer: [merke],
        fet: true,
        kursiv: false,
        juster: 'venstre',
      })
    }
  }

  return [...advarsler]
}

/**
 * Plassen i fargerekkefølgen for lilla som skal ligge under kartets streker.
 *
 * Har kartet en egen farge for underliggende lilla, har karttegneren alt
 * bestemt plassen. Ellers legges lilla rett under de fargene normen sier
 * påtrykket ikke skal dekke, der de ligger samlet øverst i fargetabellen.
 * Lilla legges over den første flatefargen eller rasteret som kommer etter
 * dem, og over alt som ligger lenger ned.
 *
 * Det er ikke nok å legge lilla under den nederste av de fargene: et kart kan
 * ha samme svart eller blått også langt nede i tabellen, for vannflater,
 * veikanter som fyllet skal dekke, eller dyrket mark. Under dem ville lilla
 * forsvinne under vann, asfalt og grønt, noe Purple Pen heller ikke gjør.
 *
 * Fargetabellen i «Printing and Colour Definitions» (tidligere ISOM 2017
 * Appendix 1, kapittel 7) skiller normene: i ISOM ligger svart, brunt og blått
 * i full styrke over nedre lilla. I sprintnormen ligger blått og brunt under
 * den, og bare svart over. Grønne punktsymboler ligger over i begge.
 */
function plassUnderStrekene(liste: Tegneliste, farger: Farge[], sprint = false): number {
  const egen = farger.find(
    (f) => /lilla|purple|violet/i.test(f.navn) && /under|lower|nedre/i.test(f.navn),
  )
  if (egen) return egen.orden - 0.5

  const over = (f: Farge) => (sprint ? fullSvart(f.cmyk) : fullFarge(f.cmyk)) || fullGrønn(f.cmyk)
  const iBruk = farger
    .filter((f) => liste.lag.get(f.nummer)?.length)
    .sort((a, b) => a.orden - b.orden)
  const første = iBruk.findIndex(over)
  // Uten slike farger i kartet — et bildekart — er det ingenting å legge lilla
  // under. Den legges da over kartet og det hvite som dekker det, men under
  // øvre lilla.
  if (første < 0) return Math.min(0, ...farger.map((f) => f.orden)) - 0.5
  const stopp = iBruk.findIndex((f, i) => i > første && !over(f))
  if (stopp < 0) return iBruk[iBruk.length - 1]!.orden + 0.5
  // Midt mellom stoppfargen og fargen over den, så lilla havner mellom dem
  // uansett hvor tett ordenene ligger.
  return (iBruk[stopp - 1]!.orden + iBruk[stopp]!.orden) / 2
}

/** Svart i full styrke, det eneste sprintnormen legger over nedre lilla. */
function fullSvart([c, m, y, k]: Farge['cmyk']): boolean {
  return k >= 0.95 && c + m + y <= 0.3
}

/** Grønt i full styrke, som grønne punktsymboler har. */
function fullGrønn([c, m, y, k]: Farge['cmyk']): boolean {
  return c >= 0.7 && y >= 0.85 && m <= 0.1 && k <= 0.1
}

/**
 * Svart, brunt eller blått i full styrke, slik kartnormen definerer dem: svart
 * 0/0/0/100, brunt rundt 0/56/100/18 og blått 100/0/0/0. Brunt varierer mellom
 * fargetabellene, men har alltid fullt gult og mye magenta; brune raster (50 %)
 * og gult har langt mindre.
 */
export function fullFarge([c, m, y, k]: Farge['cmyk']): boolean {
  const svart = k >= 0.95 && c + m + y <= 0.3
  const blått = c >= 0.9 && m <= 0.1 && y <= 0.1 && k <= 0.1
  const brunt = y >= 0.9 && m >= 0.4 && m < 0.95 && c <= 0.4
  return svart || blått || brunt
}

/**
 * Et base64-kodet bilde som JPEG, med størrelsen lest fra bildet selv.
 *
 * PDF kan ta inn en JPEG uendret, men må få vite bredde, høyde og antall
 * fargekanaler. De står i bildets rammehode — segmentet merket SOF. Gir `null`
 * når dataene ikke er en JPEG.
 */
export function lesJpeg(
  base64: string,
): { jpeg: Uint8Array; piksler: { bredde: number; høyde: number; kanaler: number } } | null {
  const jpeg = tilBytes(base64)
  if (!jpeg) return null
  const piksler = jpegMål(jpeg)
  return piksler ? { jpeg, piksler } : null
}

/** Base64 til bytes, eller `null` når teksten ikke er base64. */
/** En bane med hver x og y regnet om, for flytt, linje, kurve og lukk. */
function tilKart(bane: Bane, fx: (x: number) => number, fy: (y: number) => number): Bane {
  const ut: Bane = []
  for (let i = 0; i < bane.length; ) {
    const op = bane[i++]!
    ut.push(op)
    const n = op === KURVE ? 3 : op === LUKK ? 0 : 1
    for (let k = 0; k < n; k++) {
      ut.push(fx(bane[i]!), fy(bane[i + 1]!))
      i += 2
    }
  }
  return ut
}

export function tilBytes(base64: string): Uint8Array | null {
  let binær: string
  try {
    binær = atob(base64)
  } catch {
    return null
  }
  const ut = new Uint8Array(binær.length)
  for (let i = 0; i < binær.length; i++) ut[i] = binær.charCodeAt(i)
  return ut
}

/** Et spesialsymbol, med formen fra `kartsymboler.ts`. */
function tegnSymbol(
  liste: Tegneliste,
  mm: (normMm: number) => number,
  norm: Normmål,
  farge: number,
  symbol: Kartsymbol,
  /** Postsymbolene følger egne størrelser; strekbreddene gjør det alt. */
  skala = 1,
  /** Nord på arket, i grader, se `symbolgeometri`. */
  nord = 0,
): void {
  const geo = symbolgeometri(symbol, (v) => mm(v * skala), norm, nord)
  // Streker i samme bredde samles, så et skravert område blir én primitiv.
  const perBredde = new Map<number, Bane>()
  for (const l of geo.linjer) {
    if (l.punkter.length < 2) continue
    let bane = perBredde.get(l.bredde)
    if (!bane) {
      bane = []
      perBredde.set(l.bredde, bane)
    }
    l.punkter.forEach((q, i) => bane!.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
  }
  for (const [bredde, bane] of perBredde) {
    liste.strek(farge, bane, mm(bredde), ENDE_RUND, HJØRNE_RUNDT)
  }
  for (const flate of geo.flater) {
    const bane: Bane = []
    for (const ring of flate) {
      ring.forEach((q, i) => bane.push(i === 0 ? FLYTT : LINJE, q.x, q.y))
      bane.push(LUKK)
    }
    liste.fyll(farge, bane, true)
  }
}

/** En sirkelbue mellom to vinkler i grader, mot klokka, som Bézier-kurver. */
export function sirkelbue(
  cx: number,
  cy: number,
  r: number,
  fra: number,
  til: number,
  ut: Bane,
): void {
  const start = (fra * Math.PI) / 180
  const spenn = ((til - fra) * Math.PI) / 180
  const deler = Math.max(1, Math.ceil(Math.abs(spenn) / (Math.PI / 2)))
  const steg = spenn / deler
  const h = (4 / 3) * Math.tan(steg / 4)
  ut.push(FLYTT, cx + r * Math.cos(start), cy + r * Math.sin(start))
  for (let i = 0; i < deler; i++) {
    const a = start + i * steg
    const b = a + steg
    ut.push(
      KURVE,
      cx + r * (Math.cos(a) - h * Math.sin(a)),
      cy + r * (Math.sin(a) + h * Math.cos(a)),
      cx + r * (Math.cos(b) + h * Math.sin(b)),
      cy + r * (Math.sin(b) - h * Math.cos(b)),
      cx + r * Math.cos(b),
      cy + r * Math.sin(b),
    )
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, ut: Bane): void {
  const k = 0.5522847498
  ut.push(
    FLYTT, cx + rx, cy,
    KURVE, cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry,
    KURVE, cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy,
    KURVE, cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry,
    KURVE, cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy,
    LUKK,
  )
}

/** Et rektangel som vektorbane, med kubiske Bézier-buer i hjørnene når `radius > 0`. */
function avrundetRektangelBane(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  ut: Bane,
): void {
  const r = Math.max(0, Math.min(radius, (x1 - x0) / 2, (y1 - y0) / 2))
  if (r <= 1e-6) {
    ut.push(FLYTT, x0, y0, LINJE, x1, y0, LINJE, x1, y1, LINJE, x0, y1, LUKK)
    return
  }
  const k = 0.5522847498 * r
  ut.push(
    FLYTT, x0 + r, y0,
    LINJE, x1 - r, y0,
    KURVE, x1 - r + k, y0, x1, y0 + r - k, x1, y0 + r,
    LINJE, x1, y1 - r,
    KURVE, x1, y1 - r + k, x1 - r + k, y1, x1 - r, y1,
    LINJE, x0 + r, y1,
    KURVE, x0 + r - k, y1, x0, y1 - r + k, x0, y1 - r,
    LINJE, x0, y0 + r,
    KURVE, x0, y0 + r - k, x0 + r - k, y0, x0 + r, y0,
    LUKK,
  )
}

/**
 * Stipler en bane av rette stykker, slik layoutlinjer i Purple Pen er stiplet:
 * fast strek og fast mellomrom fra starten, uten tilpasning til lengden.
 */
function stiplet(bane: Bane, strek: number, mellomrom: number): Bane {
  if (strek <= 0 || mellomrom <= 0) return bane
  const x: number[] = []
  const y: number[] = []
  let i = 0
  while (i < bane.length) {
    const op = bane[i++]!
    if (op === LUKK) {
      x.push(x[0]!)
      y.push(y[0]!)
      continue
    }
    x.push(bane[i++]!)
    y.push(bane[i++]!)
  }
  if (x.length < 2) return bane
  const p = polylinje(x, y)
  const lengde = p.s[p.s.length - 1]!
  if (lengde / (strek + mellomrom) > 5000) return bane
  const ut: Bane = []
  for (let s = 0; s < lengde; s += strek + mellomrom) utdrag(p, s, Math.min(lengde, s + strek), ut)
  return ut
}
