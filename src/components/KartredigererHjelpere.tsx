import type { Kortkobling } from './Omradekort'
import type { Verktoy } from './VerktoyMeny'
import type { FeatureCollection } from 'geojson'
import type { LucideIcon } from 'lucide-react'
import {
LayoutGrid,
List,
Magnet,
MousePointer2,
Move,
PenTool,
Pipette,
RotateCw,
Scissors,
SquareDashedMousePointer
} from 'lucide-react'
import type { ReactNode,RefObject } from 'react'
import { memo,useMemo,useState } from 'react'
import type { Annotation } from '../lib/annotations'
import type { UnderlagId } from '../lib/bakgrunnskart'
import { underlag } from '../lib/bakgrunnskart'
import type { Paatrykk } from '../lib/kartnorm'
import type {
Kartendringer,
Kartutkast,
Utkastkonflikt
} from '../lib/kartobjekt'
import type { Kartutkastkobling, Koblingsbilde } from '../lib/kartutkastkobling'
import { lesStreng,skrivStreng } from '../lib/lagring'
import type { Kartsymbol } from '../lib/ocadMap'
import type { Georef } from '../lib/types'
import type { Tastegruppe } from './Hurtigtaster'
import './Kartredigerer.css'
import type { Kartspor,Kropp } from './MapView'
import type { BakgrunnJustering } from './bakgrunnslag'
import { STANDARD_BAKGRUNN_JUSTERING } from './bakgrunnslag'
import {
Ikon90Modus,
IkonBuer,
IkonByttSymbol,
IkonRedigerPunkter
} from './ikoner'


/**
 * Kartredigereren: bakgrunnskartet redigeres objekt for objekt.
 *
 * Kartet tegnes fra kartfila slik det står, og utkastet legges oppå: objektene
 * som er slettet eller endret skjules i grunnkartet, og de nye og endrede
 * tegnes i et eget lag med de samme symbolene. Slik ser man kartet som det
 * blir, uten at hele fila må leses på nytt for hvert grep.
 *
 * Ingenting skrives til kartfila før «Lag kartversjon». Da patches endringene
 * inn i en kopi av fila (lib/ocadKartSkriv.ts), og kopien blir en ny
 * kartversjon — med en liste over hva som ble endret, til karttegneren.
 */

export interface Props {
  /** Den felles toppbaren, og områdevelgeren nederst på en telefon. */
  hode: ReactNode
  fot?: ReactNode
  /**
   * Kortet over fanen på en telefon (components/Omradekort.tsx). Der har
   * redigereren ingen verktøyrad: det som sto i den, står i kortet.
   */
  kort?: Kortkobling
  /** Radene i kartmenyen, som på en telefon står i kortet. */
  menyrader?: Verktoy[]
  /**
   * En dialog ligger over redigereren, eller den står skjult bak et annet
   * område. Da skal ikke hurtigtastene her gjøre noe med kartet.
   */
  opptatt?: boolean
  /** Kartversjonen som redigeres. */
  kartRevId: string
  hentKart: () => Promise<ArrayBuffer>
  /** Utkastet på denne kartversjonen, med angringen og synken med laget. */
  kobling: Kartutkastkobling
  /** Nummeret på kartversjonen som redigeres, til tekstene om konflikter. */
  versjon?: number
  /** Lager kartversjonen. `skrevet` er utkastet som er skrevet inn i fila. */
  onLagre: (buffer: ArrayBuffer, endringer: Kartendringer, skrevet: Kartutkast) => Promise<void>
  nesteVersjon: number
  paatrykk: Paatrykk
  visMålestokk: boolean
  onVekslMålestokk?: () => void
  kropp: Kropp | null
  /**
   * Georefereringen som gjelder. Uten den vet ikke appen hvor kartet ligger,
   * og det kan ikke legges et bakgrunnskart under det.
   */
  georef: Georef | null
  /**
   * Loggsporene som er slått på: lagets spor fra utsettingen og opplastede
   * GPX-filer. Valget er det samme som i hovedkartet, se SporDialog.
   */
  spor: Kartspor[]
  /** Åpner valget av hvilke spor som vises. */
  onVelgSpor: () => void
  /**
   * Kommentarene og notatene i kartet som er merket «Gjelder kartet» — det
   * karttegneren skal rette. Vises over tegningen når de er slått på.
   */
  kartkommentarer: Annotation[]
  /** Løser en kartkommentar, eller åpner en løst igjen. */
  onByttStatus: (id: string) => void
}

/**
 * Verktøyene. «velg» tar hele objekter, «punkt» bare punktene i dem. «klipp»
 * deler linjer og flater, «bytt» gir objektene symbolet som er valgt i lista,
 * og «plukk» henter symbolet fra et objekt i kartet. «nyttpunkt», «slåsammen»
 * og «hull» gjelder det valgte objektet, og går tilbake til «velg» når de er brukt.
 */
export type Verktøy =
  | 'velg'
  | 'flytt'
  | 'roter'
  | 'punkt'
  | 'tegn'
  | 'klipp'
  | 'bytt'
  | 'plukk'
  | 'nyttpunkt'
  | 'slåsammen'
  | 'hull'

/** Hva et drag i kartet flytter: hele objektet, eller ett punkt i det. */
export type Drag = { punkt: number | null; fra: { x: number; y: number }; dx: number; dy: number }

/** Høyreklikk-menyen i kartet, plassert ved pekeren. */
export type Kontekstmeny = { x: number; y: number; kartX: number; kartY: number }

/**
 * Et drag med «Roter»: midten det dreies om, retningen fra midten der draget
 * begynte, og hvor mange grader mot klokka det er dreid så langt.
 */
export type Dreiing = { cx: number; cy: number; fra: number; grader: number; til: { x: number; y: number } }

/** Shift under dreiingen låser den til hele 15 grader. */
export const DREIESTEG = 15
export const INGEN_KOMMENTARER: Annotation[] = []
export const INGEN_KONFLIKTER: Utkastkonflikt[] = []

/** «Karis», «Hans’». */
export const eiendoms = (navn: string) => {
  const fornavn = navn.split(' ')[0]!
  return /[sxz]$/i.test(fornavn) ? `${fornavn}’` : `${fornavn}s`
}

/**
 * Hva konflikten går ut på. `denne` er kartversjonen, «v5». `eier` er den som har
 * utgaven som venter, når det er en annen enn brukeren (`null`).
 */
export function konflikttekst(k: Utkastkonflikt, denne: string, eier: string | null = null): string {
  // «Kari N.» har alt et punktum.
  return konfliktsetning(k, denne, eier).replace(/\.\.$/, '.')
}

function konfliktsetning(k: Utkastkonflikt, denne: string, eier: string | null): string {
  const hvem = eier ?? 'Du'
  if (k.grunn === 'symbol') return `Symbolet finnes ikke i ${denne}.`
  if (k.grunn === 'egen') return `${hvem} har endret det på to måter i to utkast.`
  if (k.art === 'slettet') {
    return `${hvem} slettet det. ${k.av ? `${k.av} har endret det` : `Det er endret i ${denne}`}.`
  }
  if (k.grunn === 'slettet') {
    return `${hvem} endret det. ${k.av ? `${k.av} har slettet det` : `Det finnes ikke i ${denne}`}.`
  }
  return `Endret både av ${eier ?? 'deg'} og ${k.av ? `av ${k.av}` : `i ${denne}`}.`
}

/** Hvordan det står til med det felles utkastet, i få ord, med en forklaring. */
export function delingsstatus(
  b: Koblingsbilde,
  andres: number,
): { tekst: string; hjelp: string } | null {
  const usendt = `${b.usendt} ${b.usendt === 1 ? 'endring' : 'endringer'} ikke sendt`
  switch (b.deling) {
    case 'av':
      return null
    case 'frakoblet':
      return {
        tekst: b.usendt > 0 ? `Uten kontakt · ${usendt}` : 'Uten kontakt',
        hjelp: 'Det du tegner, ligger på enheten, og sendes til de andre når det er kontakt med serveren.',
      }
    case 'lukket':
      return {
        tekst: `${b.lukketAv ?? 'Du'} lager en kartversjon …`,
        hjelp: 'Det du tegner nå, følger med over på den nye versjonen.',
      }
    case 'eldre':
      return {
        tekst: 'Ikke felles',
        hjelp: 'Laget bruker en annen kartversjon enn denne. Det du tegner her, ser bare du.',
      }
    default:
      return {
        tekst: andres > 0 ? `Felles utkast · ${andres} fra andre` : 'Felles utkast',
        hjelp: 'De andre som retter i kartet, ser det du tegner etter noen sekunder, og du ser det de tegner.',
      }
  }
}
export const INGEN_SYMBOLER: Kartsymbol[] = []
export const TOM: FeatureCollection = { type: 'FeatureCollection', features: [] }

export const UTKASTKILDE = 'kart-utkast'
export const MERKEKILDE = 'kart-merke'
/** Det de andre har endret i utkastet, og det de har valgt nå, i fargene deres. */
export const ANDREKILDE = 'kart-andre'
/** Hvor nær et trykk må være for å treffe, i skjermpiksler. */
export const TREFF_PX = 9
/**
 * Står flere punkter enn dette i synsfeltet, vises de ikke som håndtak; da er
 * det for tett uansett. Zoomer man inn, kommer de fram.
 */
export const MAKS_PUNKTHÅNDTAK = 400

export const BUEVALG = 'kartredigerer-buer'
export function lestBuevalg(): boolean {
  return lesStreng(BUEVALG) === '1'
}

export const RETTMODUSVALG = 'kartredigerer.rettmodus'
/** Om 90°-modus er på når redigereren åpnes. Huskes på enheten. */
export function lestRettModus(): boolean {
  return lesStreng(RETTMODUSVALG) === '1'
}

export const SNAPPVALG = 'kartredigerer.snapp'
/** Om magnetisk snapping til punkter og linjer er på. På til den slås av. */
export function lestSnapp(): boolean {
  return lesStreng(SNAPPVALG) !== '0'
}

export const PANELBREDDE = 'kartredigerer.panelbredde'
export const MIN_PANELBREDDE = 240
export const MAKS_PANELBREDDE = 520
export const SIDESPALTE_SAMMEN = 'kartredigerer.sidespalte.sammen'
export function lestPanelbredde(): number | null {
  const v = Number(lesStreng(PANELBREDDE))
  return v >= MIN_PANELBREDDE && v <= MAKS_PANELBREDDE ? v : null
}

/**
 * Tegner skarpe markører for ankerpunkter (firkant) og bézierhåndtak (sirkel),
 * så de to skilles på både form og farge — som i OCAD og vektorprogrammer.
 */
export function lagMarkørbilde(
  form: 'firkant' | 'sirkel',
  fyll: string,
  kant: string,
  størrelse: number,
  skala = 2,
): { width: number; height: number; data: Uint8Array } | null {
  if (typeof document === 'undefined') return null
  const b = Math.round(størrelse * skala)
  const canvas = document.createElement('canvas')
  canvas.width = b
  canvas.height = b
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.scale(skala, skala)
  if (form === 'firkant') {
    const s = størrelse - 5
    const o = (størrelse - s) / 2
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillRect(o - 1.5, o - 1.5, s + 3, s + 3)
    ctx.fillStyle = fyll
    ctx.strokeStyle = kant
    ctx.lineWidth = 2
    ctx.fillRect(o, o, s, s)
    ctx.strokeRect(o, o, s, s)
  } else {
    const m = størrelse / 2
    const r = (størrelse - 6) / 2
    ctx.beginPath()
    ctx.arc(m, m, r + 1.8, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(m, m, r, 0, Math.PI * 2)
    ctx.fillStyle = fyll
    ctx.fill()
    ctx.strokeStyle = kant
    ctx.lineWidth = 2
    ctx.stroke()
  }
  const img = ctx.getImageData(0, 0, b, b)
  return { width: b, height: b, data: new Uint8Array(img.data.buffer) }
}

/** Hindrer at klikk på verktøyknapper stjeler tastaturfokus fra kartet. */
export const utenFokus = (e: { preventDefault: () => void }) => e.preventDefault()

/** Om symbolvelgeren viser ikoner eller en liste med navn. Huskes på enheten. */
export const SYMBOLVISNING = 'kartredigerer.symbolvisning'

export function lestSymbolvisning(): 'ikoner' | 'liste' {
  return lesStreng(SYMBOLVISNING) === 'liste' ? 'liste' : 'ikoner'
}

/**
 * Bakgrunnskartet under det som tegnes, og hvor mye orienteringskartet dekker
 * det. Huskes på enheten, som de andre valgene i redigereren.
 */
export const BAKGRUNNSVALG = 'kartredigerer.bakgrunn'
export const BAKGRUNN_JUSTERING = 'kartredigerer.bakgrunn.justering'
export const KARTDEKKEVNE = 'kartredigerer.kartdekkevne'
export const VIS_KOMMENTARER = 'kartredigerer.kommentarer'
export const VIS_ANDRES = 'kartredigerer.andres'
export const RETTINGSMODUS = 'kartredigerer.kartretting'

/** «Kartretting» er av til den slås på, og valget huskes på enheten. */
export function lestRettingsmodus(): boolean {
  return lesStreng(RETTINGSMODUS) === 'på'
}

/** Justeringene på bakgrunnskartet (dekkevne, metning, kontrast, lysstyrke). */
export function lestBakgrunnJustering(): BakgrunnJustering {
  const rå = lesStreng(BAKGRUNN_JUSTERING)
  if (!rå) return STANDARD_BAKGRUNN_JUSTERING
  try {
    const p = JSON.parse(rå) as Partial<BakgrunnJustering>
    const tall = (v: unknown, std: number, min: number, maks: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(maks, v)) : std
    return {
      dekkevne: tall(p.dekkevne, STANDARD_BAKGRUNN_JUSTERING.dekkevne, 0, 1),
      metning: tall(p.metning, STANDARD_BAKGRUNN_JUSTERING.metning, -1, 1),
      kontrast: tall(p.kontrast, STANDARD_BAKGRUNN_JUSTERING.kontrast, -1, 1),
      lysstyrke: tall(p.lysstyrke, STANDARD_BAKGRUNN_JUSTERING.lysstyrke, -0.5, 0.5),
    }
  } catch {
    return STANDARD_BAKGRUNN_JUSTERING
  }
}

/**
 * Kartkommentarene er av til de slås på, og valget huskes på enheten: de
 * dekker kartet man retter, og trengs bare når man går gjennom dem.
 */
/** Om det de andre har tegnet, er merket med fargene deres. På til det slås av. */
export function lestVisAndres(): boolean {
  return lesStreng(VIS_ANDRES) !== 'av'
}

export function lestVisKommentarer(): boolean {
  return lesStreng(VIS_KOMMENTARER) === 'på'
}

export function lestBakgrunn(): UnderlagId | null {
  const v = lesStreng(BAKGRUNNSVALG)
  return v && v !== 'av' ? underlag(v).id : null
}

export function lestKartdekkevne(): number {
  const v = Number(lesStreng(KARTDEKKEVNE))
  return v > 0 && v <= 1 ? v : 0.6
}

export function husk(nøkkel: string, verdi: string) {
  skrivStreng(nøkkel, verdi)
}

/** Ikonet til et symbol, eller fargen dets mens ikonet tegnes. */
export function Symbolikon({ s, url }: { s: Kartsymbol; url: string | undefined }) {
  return url ? (
    <img className="kartred-ikon" src={url} alt="" draggable={false} />
  ) : (
    <span className="kartred-ikon kartred-ikon-tom">
      <span className="kartred-farge" style={{ background: s.farge }} />
    </span>
  )
}

export const TYPENAVN: Record<number, string> = { 1: 'Punkt', 2: 'Linje', 3: 'Flate' }
export const TYPE_BESTEMT: Record<number, string> = { 1: 'punktet', 2: 'linja', 3: 'flata' }
export const MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)
export const MOD = MAC ? '⌘' : 'Ctrl+'

/**
 * Verktøyene i paletten: ikonet, navnet, hurtigtasten og setningen som står i
 * verktøytipset. Tastene følger det som er vanlig i tegneprogrammer — V for
 * pila, A for punktene, P for pennen — så de sitter i fingrene fra før.
 */
export interface Verktøyinfo {
  id:
    | 'velg'
    | 'flere'
    | 'flytt'
    | 'roter'
    | 'punkt'
    | 'tegn'
    | 'rett'
    | 'buer'
    | 'snapp'
    | 'klipp'
    | 'bytt'
    | 'plukk'
  ikon: LucideIcon
  navn: string
  tast: string
  hjelp: string
}

export const VERKTØY: Verktøyinfo[] = [
  {
    id: 'velg',
    ikon: MousePointer2,
    navn: 'Velg',
    tast: 'V',
    hjelp: 'Trykk på et objekt for å velge det. Dra for å flytte det eller punktene i det. Shift gir rette linjer: vannrett, loddrett eller 45°.',
  },
  {
    id: 'flere',
    ikon: SquareDashedMousePointer,
    navn: 'Velg flere',
    tast: 'M',
    hjelp: 'Trykk på objekter for å legge dem til, eller dra en ramme rundt dem. Shift gjør det samme.',
  },
  {
    id: 'flytt',
    ikon: Move,
    navn: 'Flytt',
    tast: 'T',
    hjelp: 'Dra i et objekt hvor som helst, også inne i en flate, for å flytte det. Shift låser til 45°/90°.',
  },
  {
    id: 'roter',
    ikon: RotateCw,
    navn: 'Roter',
    tast: 'R',
    hjelp: 'Dra rundt midten for å dreie det som er valgt — punkter, linjer og flater. Shift låser til 15°.',
  },
  {
    id: 'punkt',
    ikon: IkonRedigerPunkter,
    navn: 'Rediger punkter',
    tast: 'A',
    hjelp: 'Flytt enkeltpunkter i en linje eller flate, uten å flytte hele objektet. Shift legger punktet så stykket blir vannrett, loddrett eller 45°.',
  },
  {
    id: 'tegn',
    ikon: PenTool,
    navn: 'Tegn',
    tast: 'P',
    hjelp: 'Tegn et nytt objekt med symbolet som er valgt i lista. Høyreklikk eller Enter avslutter.',
  },
  {
    id: 'rett',
    ikon: Ikon90Modus,
    navn: '90°-modus',
    tast: 'O',
    hjelp: 'Første side setter retningen; hvert neste stykke låses i 90°. Perfekt til hus, murer og gjerder.',
  },
  {
    id: 'buer',
    ikon: IkonBuer,
    navn: 'Buer',
    tast: 'B',
    hjelp: 'Hold og dra for å sette et punkt med en kurve gjennom. Et trykk uten å dra gir et hjørne.',
  },
  {
    id: 'klipp',
    ikon: Scissors,
    navn: 'Klipp',
    tast: 'K',
    hjelp: 'Del en linje i to, eller en flate med et snitt tvers over.',
  },
  {
    id: 'bytt',
    ikon: IkonByttSymbol,
    navn: 'Bytt symbol',
    tast: 'S',
    hjelp: 'Gi objektene du trykker på, symbolet som er valgt i lista.',
  },
  {
    id: 'plukk',
    ikon: Pipette,
    navn: 'Plukk symbol',
    tast: 'E',
    hjelp: 'Trykk på et objekt i kartet for å hente symbolet dets og tegne videre med det.',
  },
  {
    id: 'snapp',
    ikon: Magnet,
    navn: 'Snapp',
    tast: 'G',
    hjelp: `Lås nye og flyttede punkter til eksisterende punkter og linjer. Hold ${MAC ? '⌥' : 'Alt'} for å slå midlertidig av/på.`,
  },
]

export const HURTIGTASTER: Tastegruppe[] = [
  {
    gruppe: 'Verktøy',
    taster: [
      ...VERKTØY.map((v): [string, string] => [v.tast, v.navn]),
      [`F  ·  /  ·  ${MOD}F`, 'Finn symbol (Enter velger første treff)'],
      ['X', 'Bytt til forrige brukte symbol'],
    ],
  },
  {
    gruppe: 'Mens du tegner',
    taster: [
      ['O', 'Slå 90°-modus av og på'],
      ['B', 'Slå buer (Bézier) av og på'],
      ['G', 'Slå magnetisk snapping av og på'],
      ['⇧ (hold)', 'Lås retning til 45°/90° (også når et punkt eller objekt dras)'],
      [MAC ? '⌥ (hold)' : 'Alt (hold)', 'Slå snapping midlertidig av eller på'],
      ['Enter  ·  Høyreklikk', 'Fullfør linje eller flate'],
      ['⌫', 'Ta bort siste punkt'],
      ['Esc', 'Avbryt'],
    ],
  },
  {
    gruppe: 'Kartet',
    taster: [
      ['Mellomrom + dra', 'Panorer kartet uansett verktøy'],
      ['Midtknapp + dra', 'Panorer kartet uansett verktøy'],
      ['← ↑ → ↓', 'Panorer kartet (⇧ for lengre)'],
      ['+  ·  −', 'Zoom inn og ut'],
      [`0  ·  ${MOD}0`, 'Tilpass hele kartet'],
      ['1', 'Zoom til valgt objekt'],
      ['U', 'Vis / skjul hvem som har tegnet hva i det felles utkastet'],
      ['L', 'Vis / skjul bakgrunnskart'],
      ['W  ·  ⇧L', 'Skjul / vis O-kartet over bakgrunnskartet'],
      [',  ·  .', 'Mindre / mer opasitet på O-kartet'],
    ],
  },
  {
    gruppe: 'Det som er valgt',
    taster: [
      [MAC ? '⌥ + piler' : 'Alt + piler', 'Dytt valgt objekt eller punkt (⇧ for lengre)'],
      ['⇧ + klikk / dra', 'Velg flere eller trekk ramme'],
      ['Høyreklikk', 'Hurtigmeny for valgt objekt'],
      [`${MOD}C  ·  ${MOD}V`, 'Kopier og lim inn ved pekeren'],
      [`D  ·  ${MOD}D`, 'Dupliser'],
      ['Q', 'Rette vinkler i linja eller flata'],
      ['N', 'Nytt punkt i linja eller flata'],
      ['H', 'Lag hull i flata'],
      ['J', 'Slå sammen med en annen linje'],
      ['I', 'Snu retningen på linja'],
      ['⌫  ·  Delete', 'Slett objektet, eller punktet som er valgt'],
      ['Esc', 'Avbryt draget, eller fjern valget'],
    ],
  },
  {
    gruppe: 'Arbeidet',
    taster: [
      [`${MOD}Z`, 'Angre'],
      [`${MOD}⇧Z  ·  ${MOD}Y`, 'Gjør om'],
      [`${MOD}S`, 'Lag kartversjon'],
      ['C', 'Kartretting av og på (samle endringer under én kommentar)'],
      [`${MOD}Enter`, 'Lagre kartrettingen (i kommentarfeltet)'],
      [`${MOD}B`, 'Vis eller skjul sidepanelet'],
      ['?', 'Vis hurtigtastene'],
    ],
  },
]

/** Hjelpetekstene for den som er ny: på til de skjules, og husket på enheten. */
export const VIS_HJELP = 'kartredigerer.hjelp'
export function lestVisHjelp(): boolean {
  return lesStreng(VIS_HJELP) !== 'av'
}

/**
 * Verktøytipset: navnet, hurtigtasten og en setning om hva verktøyet gjør.
 * Kommer straks pekeren står over knappen, så ikonene forklarer seg selv.
 */
export function Tips({ navn, tast, children }: { navn: string; tast?: string; children?: ReactNode }) {
  return (
    <span className="verktøytips" aria-hidden="true">
      <span className="verktøytips-hode">
        <b>{navn}</b>
        {tast && <span className="verktøytips-tast">{tast}</span>}
      </span>
      {children && <span className="verktøytips-tekst">{children}</span>}
    </span>
  )
}

export const Symbolvelger = memo(function Symbolvelger({
  symboler,
  ikoner,
  verktøy,
  valgtSymbol,
  sistBrukte,
  bredSkjerm,
  søkefelt,
  onVelg,
}: {
  symboler: Kartsymbol[]
  ikoner: Map<number, string>
  verktøy: Verktøy
  valgtSymbol: Kartsymbol | null
  sistBrukte: Kartsymbol[]
  bredSkjerm: boolean
  søkefelt: RefObject<HTMLInputElement | null>
  onVelg: (s: Kartsymbol) => void
}) {
  const [søk, setSøk] = useState('')
  // På en telefon er det ingen peker å holde over ikonet for å se navnet, så
  // der står navnene til noe annet er valgt.
  const [visning, setVisning] = useState<'ikoner' | 'liste'>(() =>
    !bredSkjerm && lesStreng(SYMBOLVISNING) === null ? 'liste' : lestSymbolvisning(),
  )
  const [pekSymbol, setPekSymbol] = useState<Kartsymbol | null>(null)
  const byttVisning = (v: 'ikoner' | 'liste') => {
    setVisning(v)
    husk(SYMBOLVISNING, v)
  }
  const visteSymboler = useMemo(() => {
    const treff = søk.trim().toLowerCase()
    if (!treff) return symboler
    return symboler.filter(
      (s) => s.nummer.startsWith(treff) || s.navn.toLowerCase().includes(treff),
    )
  }, [symboler, søk])
  const erValgAktivt = verktøy === 'tegn' || verktøy === 'bytt'
  const vist = pekSymbol ?? (erValgAktivt ? valgtSymbol : null)

  return (
    <section className="kartred-symboler" aria-label="Symboler">
      <div className="kartred-søkerad">
        <input
          ref={søkefelt}
          type="search"
          value={søk}
          onChange={(e) => setSøk(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && visteSymboler.length > 0) {
              e.preventDefault()
              onVelg(visteSymboler[0]!)
              setSøk('')
              søkefelt.current?.blur()
            }
          }}
          placeholder={bredSkjerm ? 'Finn symbol (F)' : 'Finn symbol: nummer eller navn'}
          aria-label="Finn symbol"
        />
        <div className="kartred-visning" role="group" aria-label="Visning">
          <button
            onMouseDown={utenFokus}
            aria-pressed={visning === 'ikoner'}
            onClick={() => byttVisning('ikoner')}
            aria-label="Vis symbolene som ikoner"
            title="Ikoner"
          >
            <LayoutGrid aria-hidden="true" />
          </button>
          <button
            onMouseDown={utenFokus}
            aria-pressed={visning === 'liste'}
            onClick={() => byttVisning('liste')}
            aria-label="Vis symbolene som liste med navn"
            title="Liste"
          >
            <List aria-hidden="true" />
          </button>
        </div>
      </div>
      {sistBrukte.length > 0 && !søk.trim() && (
        <div className="kartred-nylige" aria-label="Sist brukte symboler">
          <span className="kartred-nylige-tittel">
            Sist brukt{sistBrukte.length >= 2 && bredSkjerm ? ' (X)' : ''}
          </span>
          <div className="kartred-nylige-rad" onPointerLeave={() => setPekSymbol(null)}>
            {sistBrukte.map((s) => (
              <button
                key={s.sym}
                onMouseDown={utenFokus}
                aria-pressed={erValgAktivt && valgtSymbol?.sym === s.sym}
                aria-label={`${s.nummer} ${s.navn}`}
                onClick={() => onVelg(s)}
                onPointerEnter={() => setPekSymbol(s)}
                title={`${s.nummer} ${s.navn} (${TYPENAVN[s.type]?.toLowerCase()})`}
              >
                <Symbolikon s={s} url={ikoner.get(s.sym)} />
              </button>
            ))}
          </div>
        </div>
      )}
      {visning === 'ikoner' ? (
        <>
          <ul className="kartred-rutenett" onPointerLeave={() => setPekSymbol(null)}>
            {visteSymboler.map((s) => (
              <li key={s.sym}>
                <button
                  onMouseDown={utenFokus}
                  aria-pressed={erValgAktivt && valgtSymbol?.sym === s.sym}
                  aria-label={`${s.nummer} ${s.navn}`}
                  onClick={() => onVelg(s)}
                  onPointerEnter={() => setPekSymbol(s)}
                  onFocus={() => setPekSymbol(s)}
                  title={`${s.nummer} ${s.navn} (${TYPENAVN[s.type]?.toLowerCase()})`}
                >
                  <Symbolikon s={s} url={ikoner.get(s.sym)} />
                </button>
              </li>
            ))}
          </ul>
          <p className="kartred-symbolnavn" aria-live="polite">
            {vist ? (
              <>
                <span className="kartred-nummer">{vist.nummer}</span> {vist.navn}{' '}
                <span className="kartred-type">{TYPENAVN[vist.type]}</span>
              </>
            ) : (
              `${visteSymboler.length} symboler`
            )}
          </p>
        </>
      ) : (
        <ul className="kartred-liste">
          {visteSymboler.map((s) => (
            <li key={s.sym}>
              <button
                onMouseDown={utenFokus}
                aria-pressed={erValgAktivt && valgtSymbol?.sym === s.sym}
                onClick={() => onVelg(s)}
                title={`${verktøy === 'bytt' ? 'Bytt til' : 'Tegn'} ${s.navn.toLowerCase()}`}
              >
                <Symbolikon s={s} url={ikoner.get(s.sym)} />
                <span className="kartred-nummer">{s.nummer}</span>
                <span className="kartred-navn">{s.navn}</span>
                <span className="kartred-type">{TYPENAVN[s.type]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
})

