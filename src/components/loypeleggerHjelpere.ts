import {
Circle,
CircleDashed,
Eraser,
Fence,
ImageIcon,
Lasso,
Layers,
PictureInPicture2,
MousePointer2,
Paintbrush,
RectangleHorizontal,
Signpost,
Ruler,
Scissors,
Shapes,
Spline,
Split,
Type,
type LucideIcon
} from 'lucide-react'
import {
hullMedStørrelse,
type Kartformvalg,
type Størrelsesgrep
} from '../lib/kartform'
import {
breddeFraHåndtak,
bredderMedNyttPunkt,
korridorbredde,meterTilKartMm,STANDARD_KORRIDORBREDDE_M
} from '../lib/korridor'
import {
beskrivelsesKolonnerFraBredde,
bildehjørne,
boks,
flyttHvittFelt,
mellompunkter,
naboer,
nøkkelhull,
settInnPunkt
} from '../lib/layoutverktoy'
import {
kurveIKartet,
medFlyttetPunkt,
medHåndtak,
medKartetIRo,
medKurve,
medNyttKurvepunkt
} from '../lib/kurvemaske'
import { projiser } from '../lib/legs'
import {
endreObjekt,
endreSymbol,
erOmråde,
flyttKnekk,
flyttObjekter,
flyttPost,
flyttRingklippEnde,
flyttStrekklippEnde,
settKartutdelingPåStrekk,
settNummerplass,
strekkbane,
type Løypeutkast,
type Områdeart
} from '../lib/loypelegging'
import { erInnfelt } from '../lib/innfelt'
import { målestokkTekst } from '../lib/kartnorm'
import { erPenselstrøk } from '../lib/pensel'
import { rettMotNaboer } from '../lib/rettLinje'
import type {
EventData,
Kartobjekt,
KartobjektArt,
Kartsymbol,
Merking,
Punkt,
Ringklipp,
Strekklipp
} from '../lib/types'
import type { Tastegruppe } from './Hurtigtaster'
import {
IkonDrikke,
IkonForbudtOmråde,
IkonForbudtRute,
IkonFørstehjelp,
IkonSperring,
IkonInformasjon,
IkonKartbytte,
IkonKartutdeling,
IkonKlype,
IkonKnekk,
IkonKorridor,
IkonLinjetekst,
IkonKryssing,
IkonKryssingsseksjon,
IkonMerketLøype,
IkonMål,
IkonMålAreal,
IkonParkering,
IkonPost,
IkonPostbeskrivelse,
IkonStart,
IkonStengtOmråde,
IkonToalett,
} from './ikoner'
import { type DragHandle } from './MapView'


/**
 * Det som kan legges på kartet: layoutobjektene, og forbudte, farlige og
 * stengte områder, grenser, kryssingsseksjoner og punktsymboler — de er påtrykk.
 */
export type PunktsymbolVerktøy =
  | 'frivillig-kryssing'
  | 'drikke'
  | 'førstehjelp'
  | 'parkering'
  | 'informasjon'
  | 'toalett'
export type Layoutverktøy =
  | KartobjektArt
  | 'pensel'
  | 'innfelt'
  | 'kartform'
  | 'maskering'
  | 'område'
  | 'stengt-område'
  | 'grense'
  | 'sperring'
  | 'forbudt-rute'
  | 'kryssingsseksjon'
  | 'kutt'
  | PunktsymbolVerktøy
/** Verktøyene som endrer selve strekket, og måler eller griper i det slik det er lagret. */
const ENDRER_STREKKET: ReadonlySet<string> = new Set(['knekk', 'bue', 'klipp', 'merk', 'kartutdeling'])

/**
 * Om kartet viser strekkene som på arket, uten buer rundt poster som ikke er
 * med (`strekkPåKartet`): i Utskrift, og i Løyper når én del er valgt. Ellers
 * viser Løyper alle postene, og da går strekkene utenom dem.
 */
export function strekkSomPåArket(utskrift: boolean, delValgt: boolean, verktøy: string): boolean {
  return (utskrift || delValgt) && !ENDRER_STREKKET.has(verktøy)
}

export type Verktøy =
  | 'velg'
  | 'post'
  | 'start'
  | 'mål'
  | 'kartutdeling'
  | 'kartbytte'
  | 'kryssing'
  | 'knekk'
  | 'bue'
  | 'merk'
  | 'klipp'
  | 'klype'
  | 'veivalg'
  | 'linjal'
  | 'areal'
  | Layoutverktøy

export const PUNKTSYMBOL_ART: Record<PunktsymbolVerktøy, Kartsymbol['art']> = {
  'frivillig-kryssing': 'kryssingspunkt',
  drikke: 'drikke',
  førstehjelp: 'førstehjelp',
  parkering: 'parkering',
  informasjon: 'informasjon',
  toalett: 'toalett',
}
export const erPunktsymbolVerktøy = (v: Verktøy): v is PunktsymbolVerktøy => v in PUNKTSYMBOL_ART

/** Valgene i verktøyet for merket løype. */
export const MERKEVALG: [Merking, string][] = [
  ['hele', 'Hele strekket'],
  ['første-del', 'Ut fra posten'],
  ['siste-del', 'Inn mot posten'],
  ['ingen', 'Fjern'],
]

/** Mac viser ⌘ der andre maskiner har Ctrl. */
export const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
export const MOD = MAC ? '⌘' : 'Ctrl+'

export interface Verktøyinfo {
  id: Verktøy
  ikon: LucideIcon
  navn: string
  /** Navnet under tegnet i verktøyarket på en telefon, der det er fem i bredden. */
  kort?: string
  /** Hurtigtasten, slik den vises. */
  tast: string
}

export const VERKTØY: Verktøyinfo[] = [
  { id: 'velg', ikon: MousePointer2, navn: 'Velg og flytt', kort: 'Velg', tast: 'V' },
  { id: 'post', ikon: IkonPost, navn: 'Sett post', kort: 'Post', tast: 'P' },
  { id: 'start', ikon: IkonStart, navn: 'Sett start', kort: 'Start', tast: 'S' },
  { id: 'mål', ikon: IkonMål, navn: 'Sett mål', kort: 'Mål', tast: 'M' },
  { id: 'kartutdeling', ikon: IkonKartutdeling, navn: 'Sett kartutdeling', kort: 'Kart\u00adutdeling', tast: 'H' },
  { id: 'kartbytte', ikon: IkonKartbytte, navn: 'Sett kartbyttepunkt', kort: 'Kart\u00adbytte', tast: 'Y' },
  { id: 'kryssing', ikon: IkonKryssing, navn: 'Obligatorisk kryssingspunkt', kort: 'Oblig. kryssing', tast: 'X' },
  { id: 'knekk', ikon: IkonKnekk, navn: 'Knekk et strekk', kort: 'Knekk', tast: 'K' },
  { id: 'bue', ikon: CircleDashed, navn: 'Bue rundt post', kort: 'Bue rundt post', tast: 'A' },
  { id: 'merk', ikon: IkonMerketLøype, navn: 'Merket løype', tast: 'N' },
  { id: 'klipp', ikon: Scissors, navn: 'Klipp i ring eller strekk', kort: 'Klipp', tast: `${MOD}G` },
  { id: 'klype', ikon: IkonKlype, navn: 'Klype-O: ekstrapost for den som tar en klype', kort: 'Klype-O', tast: 'E' },
  { id: 'veivalg', ikon: Signpost, navn: 'Veivalg: lengden på veivalgene på hvert strekk', kort: 'Veivalg', tast: 'R' },
  { id: 'linjal', ikon: Ruler, navn: 'Mål avstand og retning', kort: 'Avstand', tast: 'D' },
  { id: 'areal', ikon: IkonMålAreal, navn: 'Mål overflate (areal)', kort: 'Areal', tast: 'Q' },
]

export const LAYOUT: (Verktøyinfo & { id: Layoutverktøy; hjelp: string })[] = [
  { id: 'whiteout', ikon: Eraser, navn: 'Hvitt felt', tast: 'W', hjelp: '' },
  { id: 'kartform', ikon: Shapes, navn: 'Kartform (kartet synes bare inni en form)', kort: 'Kartform', tast: 'F', hjelp: '' },
  { id: 'maskering', ikon: Lasso, navn: 'Masker kartet (tegn rundt det som skal synes)', kort: 'Masker kartet', tast: 'M', hjelp: '' },
  { id: 'område', ikon: IkonForbudtOmråde, navn: 'Forbudt / farlig område', kort: 'Forbudt område', tast: 'F', hjelp: '' },
  { id: 'stengt-område', ikon: IkonStengtOmråde, navn: 'Midlertidig stengt område', kort: 'Stengt område', tast: '', hjelp: 'Trykk rundt det stengte området (fortau, kafé, telt) — trykk på første punkt, dobbeltklikk eller Enter for å lukke' },
  { id: 'grense', ikon: Fence, navn: 'Grense som ikke skal krysses', kort: 'Grense', tast: 'U', hjelp: 'Trykk punktene langs grensa — Enter eller dobbeltklikk når den er ferdig' },
  { id: 'sperring', ikon: IkonSperring, navn: 'Sperring (sperret vegvalg)', kort: 'Sperring', tast: 'G', hjelp: 'Trykk punktene langs sperringa — skraveringa legges på høyre side i retningen du tegner. Enter eller dobbeltklikk når den er ferdig' },
  { id: 'forbudt-rute', ikon: IkonForbudtRute, navn: 'Forbudt rute', tast: 'O', hjelp: '' },
  { id: 'kutt', ikon: Split, navn: 'Kutting (kortere løype på samme kart)', kort: 'Kutting', tast: 'J', hjelp: 'Trykk i posten kuttingen går fra, eventuelle knekk, og posten den går til — Enter eller dobbeltklikk når den er ferdig. Linja blir blå' },
  { id: 'kryssingsseksjon', ikon: IkonKryssingsseksjon, navn: 'Kryssingsseksjon', kort: 'Kryssings\u00adseksjon', tast: '', hjelp: 'Trykk punktene langs kryssingsseksjonen — Enter eller dobbeltklikk når den er ferdig' },
  { id: 'frivillig-kryssing', ikon: IkonKryssing, navn: 'Frivillig kryssingspunkt', kort: 'Frivillig kryssing', tast: '', hjelp: 'Trykk der det frivillige kryssingspunktet skal stå' },
  { id: 'drikke', ikon: IkonDrikke, navn: 'Drikkepost', kort: 'Drikke', tast: '', hjelp: 'Trykk der drikkeposten skal stå' },
  { id: 'førstehjelp', ikon: IkonFørstehjelp, navn: 'Førstehjelp', kort: 'Første\u00adhjelp', tast: '', hjelp: 'Trykk der førstehjelpsposten skal stå' },
  { id: 'parkering', ikon: IkonParkering, navn: 'Parkering (P)', kort: 'Parkering', tast: '', hjelp: 'Trykk der parkeringssymbolet skal stå' },
  { id: 'informasjon', ikon: IkonInformasjon, navn: 'Informasjon (i)', kort: 'Info', tast: '', hjelp: 'Trykk der informasjonssymbolet skal stå' },
  { id: 'toalett', ikon: IkonToalett, navn: 'Toalett (WC)', kort: 'Toalett', tast: '', hjelp: 'Trykk der toalettsymbolet skal stå' },
  { id: 'korridor', ikon: IkonKorridor, navn: 'Korridor', tast: 'K', hjelp: 'Trykk punktene langs midten av korridoren — Enter eller dobbeltklikk når den er ferdig, eller velg et strekk under. Alt utenfor blir hvitt på arket, eller bare langs korridoren' },
  { id: 'pensel', ikon: Paintbrush, navn: 'Skrapepensel (forenklingskart)', kort: 'Skrape\u00adpensel', tast: 'S', hjelp: 'Dra over kartet der det skal synes — det hvite skrapes bort. Hold Alt (⌥), eller velg «Visk ut», for å legge det hvite tilbake' },
  { id: 'filterområde', ikon: Layers, navn: 'Område med eget kartinnhold', kort: 'Eget kart\u00adinnhold', tast: 'A', hjelp: 'Trykk rundt området — trykk på første punkt, dobbeltklikk eller Enter for å lukke. Inni tegnes kartet med kartinnholdet du har valgt' },
  { id: 'innfelt', ikon: PictureInPicture2, navn: 'Innfelt kart i større målestokk (mikroorientering)', kort: 'Innfelt kart', tast: 'N', hjelp: 'Trykk i to motstående hjørner rundt området som skal forstørres. Det innfelte kartet legges i et hjørne av arket, og kan flyttes' },
  { id: 'linje', ikon: Spline, navn: 'Linje', tast: 'L', hjelp: 'Trykk punktene i linja — Enter eller dobbeltklikk når den er ferdig' },
  { id: 'ramme', ikon: RectangleHorizontal, navn: 'Ramme', tast: 'R', hjelp: 'Trykk i to motstående hjørner' },
  { id: 'ellipse', ikon: Circle, navn: 'Ellipse', tast: 'E', hjelp: 'Trykk i to motstående hjørner' },
  { id: 'tekst', ikon: Type, navn: 'Tekst', tast: 'T', hjelp: 'Trykk der teksten skal stå' },
  { id: 'linjetekst', ikon: IkonLinjetekst, navn: 'Tekst langs linje', kort: 'Tekst på linje', tast: '⇧T', hjelp: 'Trykk punktene i linja teksten skal følge — Enter eller dobbeltklikk når den er ferdig. Skriv teksten i panelet' },
  { id: 'bilde', ikon: ImageIcon, navn: 'Bilde', tast: 'I', hjelp: 'Velg en logo fra logobanken eller last opp, og trykk der den skal stå. SVG blir skarp på trykk' },
  { id: 'beskrivelse', ikon: IkonPostbeskrivelse, navn: 'Postbeskrivelse', kort: 'Post\u00adbeskrivelse', tast: 'B', hjelp: 'Trykk der øvre venstre hjørne skal stå' },
]
/** Verktøyene som hører til treningskart, og bare står framme når de er slått på. */
export const TRENINGSVERKTØY = new Set<Verktøy>(['korridor', 'pensel', 'filterområde', 'innfelt'])
export const erLayout = (v: Verktøy): v is Layoutverktøy => LAYOUT.some((l) => l.id === v)

/**
 * Verktøylinja: de vanligste verktøyene står rett fram (Velg, Start, Post, Mål),
 * mens spesialpunkter, strekk, forbudt/grenser, terrengsymboler og måling er
 * samlet i tydelige grupper med skillelinjer imellom.
 */
export interface Verktøygruppe {
  id: string
  /** Kort overskrift øverst i menyen når gruppa åpnes. */
  tittel: string
  navn: string
  ikon: LucideIcon
  verktøy: Verktøy[]
}
export type VerktøylinjePost = Verktøy | Verktøygruppe | 'skille'
export const LØYPE_VERKTØYLINJE_BRED: VerktøylinjePost[] = [
  'velg',
  'skille',
  'start',
  'post',
  'mål',
  {
    id: 'spesialpost',
    tittel: 'Spesialpunkter i løypa',
    navn: 'Spesialpunkter: kartutdeling, kartbytte og obligatorisk kryssingspunkt',
    ikon: IkonKartutdeling,
    verktøy: ['kartutdeling', 'kartbytte', 'kryssing'],
  },
  'skille',
  {
    id: 'strekk',
    tittel: 'Strekk og klipp',
    navn: 'Strekk: knekk, bue rundt post, merket løype, klipp og kutting',
    ikon: IkonKnekk,
    verktøy: ['knekk', 'bue', 'merk', 'klipp', 'kutt', 'klype'],
  },
  'skille',
  {
    id: 'forbudt',
    tittel: 'Forbudt og grenser',
    navn: 'Forbudt område, midlertidig stengt område, grense, sperring, forbudt rute og kryssingsseksjon',
    ikon: IkonForbudtOmråde,
    verktøy: ['område', 'stengt-område', 'grense', 'sperring', 'forbudt-rute', 'kryssingsseksjon'],
  },
  {
    id: 'terrengsymbol',
    tittel: 'Terreng- og arenasymboler',
    navn: 'Drikkepost, førstehjelp, frivillig kryssingspunkt, parkering, info og toalett',
    ikon: IkonDrikke,
    verktøy: ['drikke', 'førstehjelp', 'frivillig-kryssing', 'parkering', 'informasjon', 'toalett'],
  },
  'skille',
  {
    id: 'måleverktøy',
    tittel: 'Mål i kartet',
    navn: 'Mål: veivalg på strekkene, avstand og overflate (areal)',
    ikon: Ruler,
    verktøy: ['veivalg', 'linjal', 'areal'],
  },
]
export const LØYPE_VERKTØYLINJE_SMAL: VerktøylinjePost[] = [
  'velg',
  'post',
  {
    id: 'løype',
    tittel: 'Start, mål og spesialpunkter',
    navn: 'Start, mål, kartutdeling, kartbytte og obligatorisk kryssingspunkt',
    ikon: IkonStart,
    verktøy: ['start', 'mål', 'kartutdeling', 'kartbytte', 'kryssing'],
  },
  {
    id: 'strekk',
    tittel: 'Strekk og klipp',
    navn: 'Strekk: knekk, bue rundt post, merket løype, klipp og kutting',
    ikon: IkonKnekk,
    verktøy: ['knekk', 'bue', 'merk', 'klipp', 'kutt', 'klype'],
  },
  {
    id: 'forbudt',
    tittel: 'Forbudt og grenser',
    navn: 'Forbudt område, midlertidig stengt område, grense, sperring, forbudt rute og kryssingsseksjon',
    ikon: IkonForbudtOmråde,
    verktøy: ['område', 'stengt-område', 'grense', 'sperring', 'forbudt-rute', 'kryssingsseksjon'],
  },
  {
    id: 'terrengsymbol',
    tittel: 'Terreng- og arenasymboler',
    navn: 'Drikkepost, førstehjelp, frivillig kryssingspunkt, parkering, info og toalett',
    ikon: IkonDrikke,
    verktøy: ['drikke', 'førstehjelp', 'frivillig-kryssing', 'parkering', 'informasjon', 'toalett'],
  },
  {
    id: 'måleverktøy',
    tittel: 'Mål i kartet',
    navn: 'Mål: veivalg på strekkene, avstand og overflate (areal)',
    ikon: Ruler,
    verktøy: ['veivalg', 'linjal', 'areal'],
  },
]
export const LAYOUT_VERKTØYLINJE_BRED: VerktøylinjePost[] = [
  'velg',
  'klipp',
  'whiteout',
  'maskering',
  'kartform',
  'korridor',
  'pensel',
  'filterområde',
  'innfelt',
  'ramme',
  'linje',
  'ellipse',
  'tekst',
  'linjetekst',
  'bilde',
  'beskrivelse',
]
export const LAYOUT_VERKTØYLINJE_SMAL: VerktøylinjePost[] = [
  'velg',
  'klipp',
  'whiteout',
  'maskering',
  'kartform',
  'korridor',
  'pensel',
  'filterområde',
  'innfelt',
  {
    id: 'figur',
    tittel: 'Figurer',
    navn: 'Ramme, linje og ellipse',
    ikon: RectangleHorizontal,
    verktøy: ['ramme', 'linje', 'ellipse'],
  },
  {
    id: 'tekster',
    tittel: 'Tekst',
    navn: 'Tekst og tekst langs linje',
    ikon: Type,
    verktøy: ['tekst', 'linjetekst'],
  },
  'bilde',
  'beskrivelse',
]
export const LØYPE_VERKTØY_ID = new Set<Verktøy>([
  'velg', 'post', 'start', 'mål', 'kartutdeling', 'kartbytte', 'kryssing',
  'knekk', 'bue', 'merk', 'klipp', 'kutt', 'klype',
  'område', 'stengt-område', 'grense', 'sperring', 'forbudt-rute', 'kryssingsseksjon',
  'frivillig-kryssing', 'drikke', 'førstehjelp', 'parkering', 'informasjon', 'toalett',
  'veivalg', 'linjal', 'areal',
])
export const LAYOUT_VERKTØY_ID = new Set<Verktøy>([
  'velg', 'klipp', 'whiteout', 'maskering', 'kartform', 'korridor', 'pensel', 'filterområde', 'innfelt', 'ramme', 'linje', 'ellipse', 'tekst', 'linjetekst', 'bilde', 'beskrivelse',
])
export const verktøyinfo = (id: Verktøy): Verktøyinfo => [...VERKTØY, ...LAYOUT].find((v) => v.id === id)!

/** Det en ny linje, ramme eller ellipse får: farge, strekbredde, type og ev. hjørneradius. */
export interface Strekstil {
  farge: string
  bredde: number
  slag: 'single' | 'dashed' | 'double'
  mellomrom?: number
  hjørne?: number
}

/** Hvordan et nytt hvitt felt tegnes, og om det dekker innsida eller utsida. */
export interface Hvittvalg {
  form: 'rektangel' | 'mangekant'
  utenfor: boolean
}

/** Det verktøyet «Kartform» setter ut: en ferdig form, en fra en SVG-fil, eller en som tegnes. */
export interface Kartformstate {
  form: Kartformvalg
  /** Ringen fra SVG-fila, i enhetsruta. */
  svg?: Punkt[]
  /** Egen form: runde kanter gjennom punktene, framfor rette stykker. */
  myk: boolean
}

export function strekFra(stil: Strekstil): NonNullable<Kartobjekt['linje']> {
  if (stil.slag === 'dashed') {
    return {
      slag: 'dashed',
      bredde: stil.bredde,
      strek: 2,
      mellomrom: stil.mellomrom ?? 0.5,
      ...(stil.hjørne ? { hjørne: stil.hjørne } : {}),
    }
  }
  if (stil.slag === 'double') {
    return {
      slag: 'double',
      bredde: stil.bredde,
      mellomrom: stil.mellomrom ?? 0.5,
      ...(stil.hjørne ? { hjørne: stil.hjørne } : {}),
    }
  }
  return {
    slag: 'single',
    bredde: stil.bredde,
    ...(stil.hjørne ? { hjørne: stil.hjørne } : {}),
  }
}

/** Om et tastetrykk er ment for et skrivefelt, og ikke for kartet. */
export function iSkrivefelt(mål: EventTarget | null): boolean {
  if (!(mål instanceof HTMLElement)) return false
  return (
    mål.isContentEditable ||
    mål.tagName === 'INPUT' ||
    mål.tagName === 'TEXTAREA' ||
    mål.tagName === 'SELECT'
  )
}

/** Spør før en post som står i løyper, slettes. */
export function bekreftSlettPost(antallLøyper: number): boolean {
  return (
    antallLøyper === 0 ||
    window.confirm(
      `Posten står i ${antallLøyper === 1 ? 'én løype' : `${antallLøyper} løyper`}. Slette den fra alle?`,
    )
  )
}

export const OMRÅDENAVN: Record<Områdeart, string> = {
  'forbudt-område': 'Forbudt område',
  'farlig-område': 'Farlig område',
  'stengt-område': 'Midlertidig stengt område',
}

/** Påtrykket som ikke tegnes her, men kan velges, flyttes og slettes. */
export const SYMBOLNAVN: Record<Kartsymbol['art'], string> = {
  ...OMRÅDENAVN,
  kryssingspunkt: 'Frivillig kryssingspunkt',
  kryssingsseksjon: 'Kryssingsseksjon',
  'forbudt-rute': 'Forbudt rute',
  'forbudt-grense': 'Forbudt grense',
  førstehjelp: 'Førstehjelp',
  drikke: 'Drikkepost',
  parkering: 'Parkering (P)',
  informasjon: 'Informasjon (i)',
  toalett: 'Toalett (WC)',
  kartutdeling: 'Kartutdeling',
  kutt: 'Kutting',
}

/**
 * Hvor nær hjørnet der begge stykkene inn til et dratt punkt blir rette, punktet
 * må være for å legges der når Shift holdes nede, i millimeter i kartet.
 */
const HJØRNERADIUS_MM = 1.5

const OBJEKTNAVN: Record<KartobjektArt, string> = {
  whiteout: 'Hvitt felt',
  tekst: 'Tekst',
  bilde: 'Bilde',
  linje: 'Linje',
  ramme: 'Ramme',
  ellipse: 'Ellipse',
  beskrivelse: 'Postbeskrivelse',
  korridor: 'Korridor',
  filterområde: 'Område med eget kartinnhold',
  linjetekst: 'Tekst langs linje',
  flate: 'Fylt flate',
}
/** Navnet på objektet i panelet og listene: et penselstrøk er en korridor, men heter ikke det. */
export const objektnavn = (o: Kartobjekt) =>
  erPenselstrøk(o) ? 'Skrapt fram' : erInnfelt(o) ? `Innfelt kart ${målestokkTekst(o.innfelt.målestokk)}` : OBJEKTNAVN[o.art]

/**
 * Utkastet slik det blir om håndtaket slippes der det er nå.
 *
 * Ett sted for både forhåndsvisningen under draget og selve endringen når det
 * slippes, så kartet aldri viser noe annet enn det som blir lagret.
 */
export function medDrag(
  utkast: Løypeutkast,
  håndtak: string,
  p: Punkt,
  valgtId: string | null,
  valgtObjektId: string | null,
  /**
   * Shift holdt nede: punkter i linjer, flater og strekk legges så stykket
   * inn til dem blir vannrett, loddrett eller 45°, det som flyttes, flyttes
   * bare i 45°-steg, og et bilde strekkes fritt, uten fast
   * størrelsesforhold.
   */
  shift = false,
  /** Bredden på postbeskrivelsesarket i ruter, så størrelsesdraget stemmer også i tekstmodus. */
  beskrivelsesKolonner?: (kolonner: number) => number,
  /** Objektene som er valgt sammen, når flere er valgt. */
  flervalg: readonly string[] = [],
  /** Banen et strekk tegnes med, når den ikke er den lagrede, se `vistBane`. */
  strekketsBane: (event: EventData, fraId: string, tilId: string) => Punkt[] = strekkbane,
): Løypeutkast {
  const [slag, a, b, c, d] = håndtak.split('|')
  /** Et punkt rettet inn mot naboene sine når Shift holdes nede. */
  const rett = (naboer: Punkt[], start: Punkt): Punkt =>
    shift
      ? rettMotNaboer(
          naboer.filter((q) => q.x !== start.x || q.y !== start.y),
          p,
          start,
          HJØRNERADIUS_MM,
        )
      : p
  if (slag === 'fl') {
    const m = gruppemidt(utkast.event, flervalg)
    if (!m) return utkast
    const q = rett([], m)
    return flyttObjekter(utkast, flervalg, q.x - m.x, q.y - m.y)
  }
  if (slag === 'rk') {
    const post = utkast.event.controls.find((k) => k.id === a)
    if (!post) return utkast
    const vinkel = (Math.atan2(p.y - post.y, p.x - post.x) * 180) / Math.PI
    return flyttRingklippEnde(utkast, a!, Number(b), c as 'fra' | 'til', vinkel, d || null)
  }
  if (slag === 'sk') {
    const bane = strekketsBane(utkast.event, a!, b!)
    if (bane.length < 2) return utkast
    return flyttStrekklippEnde(utkast, a!, b!, Number(c), d as 'fra' | 'til', projiser(bane, p).langs)
  }
  if (slag === 'post') return valgtId ? flyttPost(utkast, valgtId, p) : utkast
  if (slag === 'vp') return flyttPost(utkast, a!, p)
  if (slag === 'k') {
    const bane = strekkbane(utkast.event, a!, b!)
    const nr = Number(c)
    const her = bane[nr + 1]
    const q = her ? rett([bane[nr], bane[nr + 2]].filter((x) => x !== undefined), her) : p
    return flyttKnekk(utkast, a!, b!, nr, q)
  }
  if (slag === 'ku') {
    const bane = strekkbane(utkast.event, a!, b!)
    if (bane.length < 2) return utkast
    return settKartutdelingPåStrekk(utkast, a!, b!, projiser(bane, p).punkt)
  }
  if (slag === 'nr') {
    // Nummeret lagres som avstanden fra posten, så det følger med når posten flyttes.
    const post = utkast.event.controls.find((k) => k.id === b)
    return post ? settNummerplass(utkast, a!, post.id, { x: p.x - post.x, y: p.y - post.y }) : utkast
  }
  if (slag !== 'o' || !valgtObjektId) return utkast
  if ((utkast.event.symboler ?? []).some((s) => s.id === valgtObjektId)) {
    return endreSymbol(utkast, valgtObjektId, (s) => {
      if (a === 'flytt') {
        const m = midtpunkt(s.punkter)
        const q = rett([], m)
        const dx = q.x - m.x
        const dy = q.y - m.y
        const flytt = (ring: Punkt[]) => ring.map((q) => ({ x: q.x + dx, y: q.y + dy }))
        return { ...s, punkter: flytt(s.punkter), ...(s.hull ? { hull: s.hull.map(flytt) } : {}) }
      }
      const lukket = punktform(s)?.lukket ?? false
      if (a === 'ny') {
        const etter = Number(b)
        const før = s.punkter[etter]
        const neste = s.punkter[(etter + 1) % s.punkter.length]
        const q = før && neste ? rett([før, neste], p) : p
        return { ...s, punkter: settInnPunkt(s.punkter, etter, q) }
      }
      const i = Number(a)
      const her = s.punkter[i]
      const q = her ? rett(naboer(s.punkter, i, lukket), her) : p
      return { ...s, punkter: s.punkter.map((r, j) => (j === i ? q : r)) }
    })
  }
  return endreObjekt(utkast, valgtObjektId, (o) => {
    const flytt = (dx: number, dy: number) => ({
      ...o,
      punkter: o.punkter.map((q) => ({ x: q.x + dx, y: q.y + dy })),
    })
    if (a === 'flytt') {
      const m = objektmidt(o)
      const q = rett([], m)
      if (o.art === 'whiteout') {
        return { ...o, punkter: flyttHvittFelt(o.punkter, q.x - m.x, q.y - m.y) }
      }
      return flytt(q.x - m.x, q.y - m.y)
    }
    if (a === 'k' || a === 'kn' || a === 'kh') {
      // Kurven rundt en maske: et ankerpunkt, et nytt punkt på kurven, eller håndtaket i et punkt.
      const kurve = kurveIKartet(o)
      const i = Number(b)
      if (!kurve?.[i]) return o
      const naboer = [kurve[(i - 1 + kurve.length) % kurve.length]!, kurve[(i + 1) % kurve.length]!]
      return medKurve(
        o,
        a === 'k'
          ? medFlyttetPunkt(kurve, i, rett(naboer, kurve[i]))
          : a === 'kn'
            ? medNyttKurvepunkt(kurve, i, p)
            : medHåndtak(kurve, i, c === 'inn' ? 'inn' : 'ut', rett([kurve[i]], kurve[i])),
      )
    }
    const form = punktform(o)
    if (a === 'ny') {
      const etter = Number(b)
      const før = o.punkter[etter]
      const neste = o.punkter[(etter + 1) % o.punkter.length]
      const q = form && før && neste ? rett([før, neste], p) : p
      return {
        ...o,
        punkter: settInnPunkt(o.punkter, etter, q),
        // Det nye punktet i en korridor får bredden midt mellom naboene.
        ...(o.art === 'korridor' ? { bredder: bredderMedNyttPunkt(o, etter, STANDARD_KORRIDOR_MM) } : {}),
      }
    }
    if (a === 'utsnitt') {
      // Området et innfelt kart viser, flyttes i kartet; ramma på arket står.
      return erInnfelt(o) ? { ...o, innfelt: { ...o.innfelt, midt: rett([], o.innfelt.midt) } } : o
    }
    if (a === 'str') {
      // Boksen rundt en kartform dras i et hjørne eller en kant; Shift lar hjørnet gå fritt.
      return o.art === 'whiteout' ? { ...o, punkter: hullMedStørrelse(o.punkter, b as Størrelsesgrep, p, shift) } : o
    }
    if (a === 'bredde') {
      // Kanten av korridoren dras ut eller inn ved punktet: bredden der er to
      // ganger avstanden fra midtlinja.
      const i = Number(b)
      const bredder = o.punkter.map((_, j) => korridorbredde(o, j, STANDARD_KORRIDOR_MM))
      bredder[i] = breddeFraHåndtak(o, i, p)
      return { ...o, bredder }
    }
    if (a === 'rute') {
      // Arket er 8 (symboler), 12 (tekst) eller 17 (begge) ruter per spalte pluss mellomrom.
      const hjørne = o.punkter[0]!
      const spalter = Math.max(1, o.kolonner ?? 1)
      const kolonner = beskrivelsesKolonner?.(spalter) ?? spalter * 8 + (spalter - 1) * 0.5
      const rute = Math.max(1, (p.x - hjørne.x) / kolonner)
      return { ...o, punkter: [hjørne, { x: hjørne.x + rute, y: hjørne.y }] }
    }
    if (a === 'spalter') {
      // Dra høyre kant bredere eller smalere for å dele postbeskrivelsen i 1–3 kolonner.
      const [hjørne, annet] = o.punkter as [Punkt, Punkt]
      const rute = Math.hypot(annet.x - hjørne.x, annet.y - hjørne.y)
      const enKolonneRuter = beskrivelsesKolonner?.(1) ?? 8
      const antall = beskrivelsesKolonnerFraBredde(p.x - hjørne.x, rute, enKolonneRuter)
      const ny = { ...o }
      if (antall > 1) ny.kolonner = antall
      else delete ny.kolonner
      return ny
    }
    const i = Number(a)
    // Postbeskrivelsen flyttes i hjørnet sitt; det andre punktet er bare
    // rutestørrelsen, og følger med.
    if (o.art === 'beskrivelse' && i === 0) {
      return flytt(p.x - o.punkter[0]!.x, p.y - o.punkter[0]!.y)
    }
    // Et bilde beholder forholdet mellom bredde og høyde, med mindre Shift
    // holdes nede — ellers blir en logo fort skjev.
    if (o.art === 'bilde' && !shift && o.punkter.length === 2) {
      const fast = o.punkter[1 - i]!
      const ny = bildehjørne(fast, o.punkter[i]!, p)
      return { ...o, punkter: i === 0 ? [ny, fast] : [fast, ny] }
    }
    // Et hvitt felt utenfor et område har broen sin i punkter som står to
    // ganger; de flyttes sammen, så broen ikke åpner seg.
    const gammel = o.punkter[i]!
    const ny = form ? rett(naboer(o.punkter, i, form.lukket), gammel) : p
    // I et innfelt kart viser ramma mer der hjørnet dras; resten av kartet står.
    return medKartetIRo(o, {
      ...o,
      punkter: o.punkter.map((q, j) =>
        j === i || (q.x === gammel.x && q.y === gammel.y) ? ny : q,
      ),
    })
  })
}

/**
 * Om punktene i objektet kan legges til og tas bort, og om de lukker en
 * flate: hvite felt og påtrykte områder er flater, linjene er åpne. Rammer,
 * tekst og bilder har bare to hjørner, og er ikke med.
 */
export function punktform(o: Kartobjekt | Kartsymbol): { lukket: boolean } | null {
  if (isKartobjekt(o)) {
    // En maske tegnet med kurver har ankerpunktene sine (`kurveIKartet`); de
    // rette stykkene kurven er delt i, er ikke noe å dra i.
    if (o.art === 'whiteout' && o.kurve) return null
    if (o.art === 'whiteout' || o.art === 'filterområde' || o.art === 'flate') return { lukket: true }
    // Et penselstrøk har ingen punkter å dra i, dele eller fortsette fra.
    if (erPenselstrøk(o)) return null
    if (o.art === 'linje' || o.art === 'korridor' || o.art === 'linjetekst') return { lukket: false }
    return null
  }
  if (erOmråde(o)) return { lukket: true }
  return o.punkter.length >= 2 ? { lukket: false } : null
}

const KARTOBJEKTARTER: readonly string[] = [
  'whiteout', 'tekst', 'bilde', 'linje', 'ramme', 'ellipse', 'beskrivelse', 'korridor', 'filterområde', 'linjetekst',
] satisfies KartobjektArt[]
export function isKartobjekt(o: Kartobjekt | Kartsymbol): o is Kartobjekt {
  return KARTOBJEKTARTER.includes(o.art)
}

export const PUNKTHJELP =
  'Dra i knottene for å flytte det eller punktene i det. Dra i + for et nytt punkt, og slipp et punkt på naboen for å ta det bort'

export const KURVEHJELP =
  'Dra i punktene for å forme masken, og i + for et nytt punkt. Trykk på et punkt for håndtakene, som bøyer kurven der. Slipp et punkt på naboen for å ta det bort'

/** Knotter midt på kantene i en flate eller linje: dras de, blir det et nytt punkt. */
export function mellomknotter(o: Kartobjekt | Kartsymbol): DragHandle[] {
  const form = punktform(o)
  if (!form) return []
  return mellompunkter(o.punkter, form.lukket).map(({ etter, punkt }) => ({
    id: `o|ny|${etter}`,
    point: punkt,
    etikett: '+',
    stil: 'mellom' as const,
  }))
}

/**
 * Der flytteknotten for flere valgte objekter står: midt i boksen rundt dem.
 * Postbeskrivelsen teller med hjørnet sitt; det andre punktet er rutestørrelsen.
 */
export function gruppemidt(event: EventData, ider: readonly string[]): Punkt | null {
  const valgt = new Set(ider)
  const punkter = [
    ...(event.objekter ?? [])
      .filter((o) => valgt.has(o.id))
      .flatMap((o) => (o.art === 'beskrivelse' ? o.punkter.slice(0, 1) : o.punkter)),
    ...(event.symboler ?? []).filter((s) => s.id && valgt.has(s.id)).flatMap((s) => s.punkter),
  ]
  if (punkter.length === 0) return null
  const b = boks(punkter)
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
}

/** Layout som snapper til arket og de andre objektene når den dras. */
export const SNAPPER = new Set<KartobjektArt>(['tekst', 'bilde', 'ramme', 'ellipse', 'whiteout'])

/** Der flytteknotten står: midt i objektet, eller midt i hullet i et hvitt felt utenfor. */
export function objektmidt(o: Kartobjekt): Punkt {
  const hull = o.art === 'whiteout' ? nøkkelhull(o.punkter) : null
  return midtpunkt(hull ? hull.indre : o.punkter)
}

export function midtpunkt(punkter: Punkt[]): Punkt {
  const n = Math.max(1, punkter.length)
  return {
    x: punkter.reduce((s, q) => s + q.x, 0) / n,
    y: punkter.reduce((s, q) => s + q.y, 0) / n,
  }
}

export const LØYPE_HURTIGTASTER: Tastegruppe[] = [
  {
    gruppe: 'Verktøy',
    taster: [
      ['V  ·  Esc', 'Velg og flytt'],
      ['P', 'Sett post'],
      ['S', 'Sett start'],
      ['M', 'Sett mål'],
      ['H', 'Sett kartutdeling'],
      ['Y', 'Sett kartbyttepunkt'],
      ['X', 'Sett obligatorisk kryssingspunkt'],
      ['K', 'Knekk et strekk'],
      ['A', 'Bue rundt post'],
      ['N', 'Merket løype på et strekk'],
      [`${MOD}G`, 'Klipp i ring eller strekk'],
      ['J', 'Kutting: blå linje som hopper over poster, for en kortere løype'],
      ['E', 'Klype-O: ekstrapost for den som tar en klype (når løypetypen er Klype-O)'],
      ['R', 'Veivalg: lengden på veivalgene på hvert strekk'],
      ['← → eller , .', 'Forrige og neste strekk i «Veivalg»'],
    ],
  },
  {
    gruppe: 'Påtrykk',
    taster: [
      ['F', 'Forbudt / farlig / stengt område'],
      ['U', 'Grense som ikke skal krysses'],
      ['G', 'Sperring: grense med skravert belte på høyre side'],
      ['O', 'Forbudt rute'],
    ],
  },
  {
    gruppe: 'Mens du tegner',
    taster: [
      ['⇧ (hold)', 'Lås retning til 45°/90°, også når et punkt eller knekk dras'],
      ['Dobbeltklikk  ·  Enter  ·  Høyreklikk', 'Fullfør linje, område eller måling'],
      ['⌫', 'Ta bort siste punkt'],
      ['Esc  ·  Høyreklikk', 'Avbryt / tilbake til Velg'],
    ],
  },
  {
    gruppe: 'Kartet',
    taster: [
      ['Mellomrom + dra', 'Panorer kartet uansett verktøy'],
      ['Midtknapp + dra', 'Panorer kartet uansett verktøy'],
      ['← ↑ → ↓', 'Panorer (⇧ for lengre)'],
      ['+  ·  −', 'Zoom inn og ut'],
      [`0  ·  ${MOD}0`, 'Hele kartet, eller utsnittet'],
      ['C', 'Zoom til valgt, eller til løypa'],
      ['D', 'Mål avstand og retning'],
      ['Q', 'Mål overflate (areal)'],
      ['[  ·  ]', 'Forrige og neste løype'],
    ],
  },
  {
    gruppe: 'Det som er valgt',
    taster: [
      [MAC ? '⌥ + piler' : 'Alt + piler', 'Dytt (⇧ for lengre)'],
      ['Høyreklikk', 'Hurtigmeny for post, påtrykk eller kart'],
      [`${MOD}D`, 'Dupliser valgt påtrykk'],
      [`${MOD}C  ·  ${MOD}V`, 'Kopier og lim inn påtrykk ved pekeren'],
      ['⌫  ·  Delete', 'Slett (en post i løypa tas bare ut av den)'],
      ['1  ·  2  ·  3', 'Bruk et forslag til postbeskrivelse'],
      ['⇧C … ⇧H', 'Velg symbol i kolonne C–H i postbeskrivelsen'],
      ['Esc', 'Avbryt draget, eller fjern valget'],
    ],
  },
  {
    gruppe: 'Arbeidet',
    taster: [
      [`${MOD}Z`, 'Angre'],
      [`${MOD}⇧Z`, 'Gjør om'],
      [`${MOD}S`, 'Lagre som versjon'],
      [`${MOD}B`, 'Vis eller skjul sidepanelet'],
      ['?', 'Vis hurtigtastene'],
    ],
  },
]

export const LAYOUT_HURTIGTASTER: Tastegruppe[] = [
  {
    gruppe: 'Layoutverktøy',
    taster: [
      ['V  ·  Esc', 'Velg og flytt (også postnummer og arkkant)'],
      [`${MOD}G  ·  G`, 'Klipp i ring eller strekk'],
      ['W', 'Hvitt felt'],
      ['⇧W', 'Hvitt felt utenfor et område (nøkkelhull)'],
      ['M', 'Masker kartet: tegn rundt det som skal synes, med myke kurver — alt utenfor blir hvitt'],
      ['F', 'Kartform: kartet synes bare inni et hjerte, juletre, en egen form …'],
      ['R', 'Ramme'],
      ['K', 'Korridor (alt utenfor blir hvitt, eller bare langs den)'],
      ['S', 'Skrapepensel: skrap fram kartet i det hvite (⌥ visker ut)'],
      ['A', 'Område med eget kartinnhold (kurvekart, uten stier …)'],
      ['N', 'Innfelt kart i større målestokk (mikroorientering)'],
      ['L', 'Linje'],
      ['E', 'Ellipse'],
      ['T', 'Tekst'],
      ['⇧T', 'Tekst langs linje: teksten følger en linje du tegner'],
      ['I', 'Bilde / logo'],
      ['B', 'Postbeskrivelse på kartet'],
    ],
  },
  {
    gruppe: 'Mens du tegner',
    taster: [
      ['⇧ (hold)', 'Lås retning til 45°/90°, også når et punkt dras, eller 1:1 for ramme/ellipse'],
      ['Enter  ·  Høyreklikk', 'Fullfør linje eller flate'],
      ['⌫', 'Ta bort siste punkt'],
      ['Esc  ·  Høyreklikk', 'Avbryt / tilbake til Velg'],
    ],
  },
  {
    gruppe: 'Kartet',
    taster: [
      ['Mellomrom + dra', 'Panorer kartet uansett verktøy'],
      ['Midtknapp + dra', 'Panorer kartet uansett verktøy'],
      ['← ↑ → ↓', 'Panorer (⇧ for lengre)'],
      ['+  ·  −', 'Zoom inn og ut'],
      [`0  ·  ${MOD}0`, 'Hele kartet, eller utsnittet'],
      ['C', 'Zoom til valgt, eller til arket'],
      ['[  ·  ]', 'Forrige og neste løype'],
    ],
  },
  {
    gruppe: 'Det som er valgt',
    taster: [
      [MAC ? '⌥ + piler' : 'Alt + piler', 'Dytt (⇧ for lengre)'],
      ['Høyreklikk', 'Hurtigmeny for objekt, post eller ark'],
      [`${MOD}D`, 'Dupliser valgt(e) layoutobjekt(er)'],
      [`${MOD}C  ·  ${MOD}V`, 'Kopier og lim inn ved pekeren (også mellom løyper)'],
      [MAC ? '⇧ / ⌘ + klikk' : '⇧ / Ctrl + klikk', 'Velg flere objekter og flytt dem sammen'],
      ['⇧ + dra', 'Strekk et bilde uten å beholde forholdet'],
      ['⌫  ·  Delete', 'Slett layoutobjekt'],
      ['Esc', 'Avbryt draget, eller fjern valget'],
    ],
  },
  {
    gruppe: 'Arbeidet',
    taster: [
      [`${MOD}Z`, 'Angre'],
      [`${MOD}⇧Z`, 'Gjør om'],
      [`${MOD}S`, 'Lagre som versjon'],
      [`${MOD}P`, 'Vis forhåndsvisningen av utskriften'],
      [`${MOD}B`, 'Vis eller skjul sidepanelet'],
      ['?', 'Vis hurtigtastene'],
    ],
  },
]

/** Saksa underveis: over en postring, eller langs et strekk. */
export type Strøk =
  | {
      slag: 'ring'
      postId: string
      /** Retningen draget begynte i, i grader. */
      fra: number
      siste: number
      /** Hvor langt rundt draget har gått, med fortegn: positivt mot klokka. */
      sveip: number
    }
  | { slag: 'strekk'; fraId: string; tilId: string; a: number; b: number }

export const INGEN_VALGT: ReadonlySet<string> = new Set()

/** Forslagene til klipp langs ett strekk. */
export interface Strekkforslag {
  fraId: string
  tilId: string
  klipp: Strekklipp[]
}

/** Det kartet foreslår å klippe: buer i ringene per post, og biter av strekkene. */
export interface Klippforslag {
  ringer: Map<string, Ringklipp[]>
  strekk: Strekkforslag[]
}

/** Nøkkelen til forslag nummer `i` i strekk nummer `j`, ved siden av `forslagsnøkkel`. */
export function strekknøkkelFor(j: number, i: number): string {
  return `\u0000strekk|${j}|${i}`
}

/** Nøkkelen til forslag nummer `i` for en post, til å huske hvilke som er valgt. */
export function forslagsnøkkel(postId: string, i: number): string {
  return `${postId}|${i}`
}

/** Fargen forslagene til klipp tegnes i (CMYK): rødt, som ikke finnes i et o-kart. */
export const FORSLAGSFARGE = '0,1,1,0'

/** En bue av ringen rundt posten, fra `fra` og `sveip` grader videre. */
export function bue(post: Punkt, radius: number, fra: number, sveip: number): Punkt[] {
  const n = Math.max(2, Math.ceil(Math.abs(sveip) / 5) + 1)
  return Array.from({ length: n }, (_, i) => {
    const v = ((fra + (sveip * i) / (n - 1)) * Math.PI) / 180
    return { x: post.x + radius * Math.cos(v), y: post.y + radius * Math.sin(v) }
  })
}

/** Retningen fra posten til punktet, i grader slik ringklippene regnes. */
export function vinkelTil(post: Punkt, p: Punkt): number {
  return (Math.atan2(p.y - post.y, p.x - post.x) * 180) / Math.PI
}

/** Linja saksa er dratt over: en bue av ringen, eller en bit av strekket. */
export function strøkbane(
  s: Strøk,
  event: EventData,
  ringradius: number,
  strekketsBane: (event: EventData, fraId: string, tilId: string) => Punkt[] = strekkbane,
): Punkt[] {
  if (s.slag === 'ring') {
    const post = event.controls.find((c) => c.id === s.postId)
    if (!post) return []
    const n = Math.max(2, Math.ceil(Math.abs(s.sveip) / 5) + 1)
    return Array.from({ length: n }, (_, i) => {
      const v = ((s.fra + (s.sveip * i) / (n - 1)) * Math.PI) / 180
      return { x: post.x + ringradius * Math.cos(v), y: post.y + ringradius * Math.sin(v) }
    })
  }
  const bane = strekketsBane(event, s.fraId, s.tilId)
  const fra = Math.min(s.a, s.b)
  const til = Math.max(s.a, s.b)
  const ut: Punkt[] = []
  let d = 0
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const b = bane[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    const på = (t: number) => ({ x: a.x + ((b.x - a.x) * t) / (l || 1), y: a.y + ((b.y - a.y) * t) / (l || 1) })
    if (d + l >= fra && d <= til) {
      if (ut.length === 0) ut.push(på(Math.max(0, fra - d)))
      ut.push(på(Math.min(l, til - d)))
    }
    d += l
  }
  return ut
}


export const STANDARD_KORRIDOR_MM = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, 10000)
export const BREDDER = [0.18, 0.25, 0.35, 0.5, 0.7, 1, 1.5, 2, 3]

/** Luft mellom raden som rulles fram, og kanten av lista, i piksler. */
const RULLELUFT = 6

/**
 * Ruller postlista så raden til den valgte posten synes, med merket «Neste post
 * kommer her» når det står rett under. Uten en valgt post gjelder det merket
 * alene. Synes de alt, står lista i ro: den skal ikke flytte seg under musa
 * bare fordi noe ble valgt.
 */
export function rullTilValgt(liste: HTMLElement): void {
  const merke = liste.querySelector<HTMLElement>('.treplass.her')
  const rader = [...liste.querySelectorAll<HTMLElement>('[aria-current="true"]')]
  // En post kan stå flere steder i en gaflet løype: raden foran merket er den som gjelder.
  const rad = rader.find((r) => r.dataset.ledd && r.dataset.ledd === merke?.dataset.ledd) ?? rader[0] ?? merke
  if (!rad) return
  const flate = liste.getBoundingClientRect()
  const r = rad.getBoundingClientRect()
  const under = merke && rad.nextElementSibling === merke ? merke.getBoundingClientRect().bottom : r.bottom
  // Hodet for løypa står fast øverst og dekker radene som ruller under det.
  const hode = liste.querySelector<HTMLElement>('.løypehode')?.offsetHeight ?? 0
  const topp = flate.top + hode + RULLELUFT
  const bunn = flate.bottom - RULLELUFT
  if (r.top < topp) liste.scrollTop -= topp - r.top
  else if (under > bunn) liste.scrollTop += Math.min(under - bunn, r.top - topp)
}
