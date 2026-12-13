import { ringklippSomTegnes } from '../lib/ringklipp'
import {
  type Avspillingsklokke,
  type Avspillingsspor,
  type Avspillingsvalg,
  dreieplan,
  dreiningVed,
  type Dreiesteg,
  følgeutsnitt,
  type Følgeutsnitt,
  fartsbiter,
  iSegmenter,
  kortnavnene,
  sporetVed,
  stablLapper,
  tidsmerker,
  type Tidsmerke,
  utsnitt as sporutsnitt,
  vinkelsteg,
} from '../lib/avspilling'
import { sporVed, type Tidspunkt } from '../lib/lopsspor'
import { bildetype, svgData } from '../lib/svgVektor'
import { finnMerke, merkeSvg } from '../lib/godkjenningsmerke'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { spredKnotter, type Knott } from '../lib/knottspredning'
import { useMellomrom } from '../lib/skjerm'
import { kobleMidtknappPan } from './editorHooks'
import { Navigation2, RotateCcw, RotateCw, RulerDimensionLine } from 'lucide-react'
import { dekketAvAvspillingen } from './Avspilling'
import {
  Map as MapLibreMap,
  Marker,
  MercatorCoordinate,
  type LayerSpecification,
  type MapMouseEvent,
  type GeoJSONSource,
  type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// Peker MapLibre på workeren sin, se lib/maplibreWorker.ts.
import '../lib/maplibreWorker'
import type { OcadMapResult } from '../lib/ocadMap'
import { bakgrunnFra, type Mørkekart } from '../lib/kartmorke'
import { anchorOf, linjeAv, type Annotation, type Point } from '../lib/annotations'
import {
  KOMMENTAR_FARGE,
  KOMMENTAR_KANT,
  KOMMENTAR_LØST,
  PILSKAFT_KANT_PX,
  PILSKAFT_PX,
  handtakHtml,
  kommentarSvg,
} from '../lib/kommentarsymbol'
import { mmToSynth, papirnord, synthToMm } from '../lib/geo'
import {
  arealMidtpunkt,
  arealMm,
  avstandSynth,
  formaterAreal,
  formaterMeter,
  harMålestokk,
  linjeTekst,
  måling,
  målestokkLinje,
} from '../lib/maling'
import { kartgrunnlag } from '../lib/ocadStil'
import { kobleKartdeler } from '../lib/kartdeler'
import {
  avrundetRektangel,
  ellipsePunkter,
  hvitfeltRinger,
  nordlinjefelt,
  objektfarge,
  parallellLinje,
  tegnelag,
  tekstIBoksen,
} from '../lib/layoutverktoy'
import { visningskode } from '../lib/control'
import { banelengde, kuttKryssinger, legNøkkel, strekkbiter, utsnitt } from '../lib/legs'
import {
  effektivtStrekk,
  kartutdelingerPåStrekk,
  løypeStrekkGeometri,
  retningUtFraPost,
} from '../lib/loypedeler'
import {
  MERKET_MELLOMROM_MM,
  MERKET_STREK_MM,
  kartMm,
  meterITerreng,
  mmTilPiksler,
  normMmSomLinjebredde,
  normMmTilPiksler,
  normmål,
  strekluft,
  nummeromriss,
  type Paatrykk,
} from '../lib/kartnorm'
import {
  NUMMERVINKLER,
  nummerLuft,
  KODEANDEL,
  nummerSkrift,
  plasserNumre,
  type PlassertNummer,
} from '../lib/postnummer'
import {
  STATE_COLORS,
  radiusKartMm,
  ringPiksler,
  strekkuttKartMm,
  kryssluftKartMm,
  ringbuer,
  ringSvg,
  ringVisningsskala,
  sannFraPost,
  vistFraPost,
} from '../lib/postsymbol'
import { målringklipp, SAMLET_GRENSE_MM, startVedMål } from '../lib/startmaal'
import { symbolgeometri } from '../lib/kartsymboler'
import { kuttfarge, kuttlinje } from '../lib/kutting'
import type { Beskrivelsesark } from '../lib/beskrivelsesark'
import { tekstbredde } from '../lib/trykk/tekstbredde'
import { NORDLINJER_UT_MM, nordlinjerIFelter, type Nordlinjegitter } from '../lib/nordlinjer'
import { hvittRundtKorridorer, meterTilKartMm, midtlinje, STANDARD_KORRIDORBREDDE_M } from '../lib/korridor'
import type { Kartutsnitt } from '../lib/sistevisning'
import type {
  Control,
  ControlStatus,
  Kartobjekt,
  Kartsymbol,
  Leg,
  Punkt,
  Ringklipp,
} from '../lib/types'

/**
 * Et punkt i kartet som kan flyttes med fingeren.
 *
 * Håndtaket tegnes som en knott et stykke nedenfor punktet, med en arm imellom.
 * Da ligger fingeren under det man holder på med framfor oppå det — det er
 * hele poenget: på en telefon dekker fingertuppen nettopp det terrenget man
 * skal treffe.
 */
/** En annen i laget, slik kartet tegner hen. */
export interface LagPosisjon {
  id: string
  x: number
  y: number
  navn: string
  /** «postutsetter · 2 min siden». */
  undertekst: string
  /** Eldre enn noen minutter: tegnes blek. */
  gammel: boolean
}

/**
 * Det kartet skal vise, se `fokus` i MapView: punktene som skal få plass, i
 * kartets millimeter.
 */
export interface Kartfokus {
  punkter: { x: number; y: number }[]
  /**
   * Et strekk, fra og til: kartet dreies så strekket peker opp, eller på
   * skrå mot et hjørne når det er så langt at kartet ellers ble for lite
   * (`STREKK_OPP_PX_PER_MM`). Uten: kartets nord opp.
   */
  retning?: [{ x: number; y: number }, { x: number; y: number }] | null
}

/**
 * Så mange skjermpiksler per millimeter kart må et strekk få for å stå rett
 * opp: halvannen gang størrelsen på papiret. Under det legges det på skrå.
 */
const STREKK_OPP_PX_PER_MM = 6
/** Lenger inn enn dette zoomes det ikke til et kort strekk. */
const STREKK_MAKS_PX_PER_MM = 12
/** Ett trykk på knappene som dreier kartet. */
const DREIESTEG = 15

/** Minste tid mellom to utgaver av linjene bak løperne i avspillingen; løperne selv tegnes for hvert bilde. */
/**
 * Luften (andel av bredden og høyden på hver side) rundt strekkene i
 * utsnittet kartet står stille på mens en løper følges, og hvor nær kanten
 * (andel av halve bredden eller høyden fra midten) løperen kan komme før et
 * nytt utsnitt lages.
 */
const FØLG_MARG = 0.1
const FØLG_KANT = 0.92
/** Kartet zoomes ikke så langt inn at det viser mindre enn så mange mm i høyden. */
const FØLG_MIN_HØYDE_MM = 40
/** Hvor lenge (ms, veggtid) kameraet bruker på å gli til et nytt utsnitt, mens tiden går og stoppet. */
const FØLG_OVERGANG_MS = 2000
const FØLG_OVERGANG_STOPPET_MS = 900
/** Myk inn og ut. */
const innOgUt = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

/** Dreieplanen for et spor, regnet én gang per utgave av punktene og passeringene. */
const dreieplaner = new WeakMap<readonly Tidspunkt[], { passeringer: unknown; plan: Dreiesteg[] }>()
function planFor(spor: Avspillingsspor): Dreiesteg[] {
  const husket = dreieplaner.get(spor.punkter)
  if (husket && husket.passeringer === spor.passeringer) return husket.plan
  const plan = dreieplan(spor)
  dreieplaner.set(spor.punkter, { passeringer: spor.passeringer, plan })
  return plan
}

const TEGNEPAUSE_MS = 100
/** Sporet bak løperen i avspillingen: bredden (px), og hvor dekkende fargen og den mørke kanten er. */
const SPOR_BREDDE = 6
const SPOR_OPASITET = 0.75
const SPORKANT = '#1a1a1a'
const SPORKANT_OPASITET = 0.55
/**
 * Tidsmerket langs sporet i avspillingen: en tynn strek på tvers av sporet,
 * litt bredere enn det, i fargen til kanten. Den viser hvor løperen var hvert
 * 15. sekund uten å stikke seg ut slik hvite prikker gjorde.
 */
const TIDSMERKE_BILDE = 'avspilling-tidsmerke'

/** Fargen på postringene og numrene som tegnes i kartet under avspillingen. */
const AVSPILLING_POSTFARGE = '#b0009e'
/** Skriftstørrelsen (CSS-piksler) postnumrene tegnes i som bilder; skaleres med zoomen. */
const NUMMERBILDE_PX = 32

/** Et postnummer som bilde til symbollaget, lilla med en tynn hvit kant. */
function nummerbilde(tekst: string): ImageData {
  const skala = 2
  const font = `400 ${NUMMERBILDE_PX * skala}px system-ui, sans-serif`
  const lerret = document.createElement('canvas')
  const ctx = lerret.getContext('2d')!
  ctx.font = font
  const kant = NUMMERBILDE_PX * skala * 0.12
  const b = Math.ceil(ctx.measureText(tekst).width + kant * 2 + 2)
  const h = Math.ceil(NUMMERBILDE_PX * skala * 1.2 + kant * 2)
  lerret.width = b
  lerret.height = h
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = kant * 2
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.strokeText(tekst, b / 2, h / 2)
  ctx.fillStyle = AVSPILLING_POSTFARGE
  ctx.fillText(tekst, b / 2, h / 2)
  return ctx.getImageData(0, 0, b, h)
}
const TIDSMERKE_BREDDE_PX = SPOR_BREDDE + 6
const TIDSMERKE_TYKKELSE_PX = 1.5
/** Bildet av streken, vannrett, i dobbel oppløsning; dreies med `icon-rotate`. */
function tidsmerkebilde(): { width: number; height: number; data: Uint8Array } {
  const width = TIDSMERKE_BREDDE_PX * 2
  const height = 4
  const data = new Uint8Array(width * height * 4)
  const dekning = (TIDSMERKE_TYKKELSE_PX * 2) / height
  for (let y = 0; y < height; y++) {
    // De to midterste radene er streken, de ytterste en myk kant.
    const a = y === 1 || y === 2 ? 1 : Math.max(0, dekning - 0.5)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      data[i] = 0x1a
      data[i + 1] = 0x1a
      data[i + 2] = 0x1a
      data[i + 3] = Math.round(255 * a)
    }
  }
  return { width, height, data }
}

/** Sporene som spilles av, med klokka de følger. Se lib/avspilling.ts. */
export interface Avspillingslag {
  spor: Avspillingsspor[]
  valg: Avspillingsvalg
  klokke: Avspillingsklokke
  /**
   * Løperen kartet skal følge (`valg.følg`) er byttet: et trykk på
   * navnelappen, eller `null` når brukeren drar kartet et annet sted.
   */
  onFølg?: (id: string | null) => void
  /**
   * Om kartet dreies etter løperens retning når en løper følges. Slås av når
   * brukeren selv dreier kartet med mus eller fingre.
   */
  onFølgRetning?: (på: boolean) => void
  /**
   * Felles start fra et punkt i kartet (`valg.startpunkt`): Alt og et trykk,
   * eller menyen fra høyreklikk og langt trykk. `null` tar den bort.
   */
  onStartpunkt?: (punkt: { x: number; y: number } | null) => void
}

/** Så lenge må fingeren ligge stille for menyen i kartet. */
const LANGT_TRYKK_MS = 550

/** Et loggspor i kartet, delt opp der det var hull i tid. Se lib/loggspor.ts. */
export interface Kartspor {
  id: string
  farge: string
  /** Hvert segment er en sammenhengende strek, i kartkoordinater (mm). */
  segmenter: Point[][]
}

export interface DragHandle {
  /** Stabil nøkkel, som også forteller kalleren hva som ble flyttet. */
  id: string
  point: Point
  /** Kort merkelapp i knotten: «fra», «til», «post». */
  etikett?: string
  /**
   * «mellom»: en liten knott midt på en kant, som lager et nytt punkt når den
   * dras. «kropp»: et hjørne eller en kant av kartutsnittet (arbeidsområdet),
   * tegnet som en tydelig firkant eller strek rett på kanten, med `kant` for
   * hvilken.
   */
  stil?: 'mellom' | 'kropp'
  /** Hjørnet eller kanten et «kropp»-håndtak drar i: n, s, ø, v, nv … */
  kant?: string
  /**
   * Posten håndtaket flytter. Med mus tas posten da hvor som helst inne i
   * ringen, og draget vises med et trådkors på midten — se `ringdrag`.
   * Håndtaket selv vises bare for berøring.
   */
  ringFor?: string
  /**
   * Punktet gripes rett i kartet med mus (postnummeret i tallet), så
   * håndtaket vises bare for berøring.
   */
  bareBerøring?: boolean
  /**
   * Posten punktet hører til, når det tegnes et stykke fra den — postnummeret.
   * Ringen og avstanden ut til nummeret forstørres på skjermen når kartet er
   * zoomet ut (se `ringVisningsskala`), og håndtaket må stå der nummeret
   * faktisk står, ikke der det står i kartets mål.
   */
  anker?: { punkt: Point; kind: Control['kind'] }
}

/** Et rektangel i kartmillimeter. */
export interface Kropp {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Utsnittet i syntetiske grader, som MapLibre vil ha det: [vest, sør, øst, nord]. */
export function kroppBounds(
  kropp: Kropp,
  crs: OcadMapResult['crs'],
): [number, number, number, number] {
  const hjørner = [
    mmToSynth(kropp.minX, kropp.minY, crs),
    mmToSynth(kropp.maxX, kropp.minY, crs),
    mmToSynth(kropp.maxX, kropp.maxY, crs),
    mmToSynth(kropp.minX, kropp.maxY, crs),
  ]
  const lon = hjørner.map((h) => h[0])
  const lat = hjørner.map((h) => h[1])
  return [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)]
}

/**
 * Hjørnene i utsnittet som et hull i en flate: lukket, og med klokka. Hjørnene
 * projiseres hver for seg, så et kart som er dreid mot nord, får hullet dreid
 * med seg.
 */
function hull(kropp: Kropp, crs: OcadMapResult['crs']): [number, number][] {
  const ring: [number, number][] = [
    mmToSynth(kropp.minX, kropp.minY, crs),
    mmToSynth(kropp.maxX, kropp.minY, crs),
    mmToSynth(kropp.maxX, kropp.maxY, crs),
    mmToSynth(kropp.minX, kropp.maxY, crs),
  ]
  let areal = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i]!
    const [x1, y1] = ring[(i + 1) % ring.length]!
    areal += x0 * y1 - x1 * y0
  }
  if (areal > 0) ring.reverse()
  return [...ring, ring[0]!]
}

export interface MapViewProps {
  /**
   * Postene som venter på deg, se lib/tildeling.ts.
   *
   * Merkes med en stiplet ring utenpå symbolet. Kommer ferdig utregnet framfor
   * som en funksjon kartet kaller per post: settet endrer seg sjelden, og en
   * ny funksjon ved hver tegning ville bygget om hver eneste ring.
   */
  minePoster?: ReadonlySet<string>
  /**
   * Postene som er huket av til en felles handling, se lib/tildeling.ts.
   *
   * Brukt av forhåndsvisningen i postoversikten, der utvalget bygges ved å
   * trykke på postene i kartet: «disse åtte til Jens» er lettere å peke ut i
   * terrenget enn å finne igjen som åtte koder i en liste. Markeres med en
   * ravgul skive bak symbolet, se `VALGT_FARGE` i lib/postsymbol.ts.
   */
  valgtePoster?: ReadonlySet<string>
  mapData: OcadMapResult
  /** Postene som skal tegnes, i den rekkefølgen de besøkes. */
  controls?: Control[]
  /**
   * Poster som finnes, men ikke hører til løypa som vises.
   *
   * Brukt av løypeleggeren: en løype bygges av postene arrangementet alt har,
   * og da må de stå i kartet for å kunne pekes på. De står nesten usynlige,
   * med koden sin, og er ikke med i strekkene. Tydeligere blir de når
   * kartflata har klassen `setter-poster`.
   */
  ekstraPoster?: Control[]
  /** Effektiv posisjon per post, med eventuell flytting tatt hensyn til. */
  positionOf?: (control: Control) => { x: number; y: number }
  statuses?: Map<string, ControlStatus>
  /**
   * Løpenummer i valgt løype — flere når løypa er innom posten flere ganger,
   * og da står de som «3/7». Tom når alle poster vises.
   */
  sequence?: ReadonlyMap<string, number | readonly number[]>
  /**
   * Ferdige etiketter ved postringene (når nummereringsstilen er kode,
   * sekvens+kode, poeng e.l.). Overstyrer `sequence` for vanlige poster.
   */
  etiketter?: ReadonlyMap<string, string>
  /** Om strekk mellom postene skal tegnes. */
  showLegs?: boolean
  /**
   * Eksplisitte strekkpar `(fromId -> toId)` som tegnes i stedet for den
   * lineære `controls`-rekkefølgen — brukes i «Alle varianter» for gaflinger.
   */
  strekkPar?: { fromId: string; toId: string }[]
  /** Post-id som tegnes som kartbytte-start (trekant inni postring) i denne delen. */
  kartbytteStartId?: string | null
  /** Ekstra målpost som vises i en tidligere del uten strekk inn til den. */
  ekstraMål?: Control | null
  /**
   * Strekk med knekk eller merking, slått opp på postparet. Strekk som ikke
   * står her, går rett fra ring til ring — det er det vanlige.
   */
  legs?: Map<string, Leg>
  /**
   * Annet løypepåtrykk: kryssingspunkter, forbudte områder og ruter,
   * førstehjelp og drikke. Tegnes, men kan ikke velges.
   */
  symboler?: Kartsymbol[]

  /**
   * Layout på kartet: whiteout, tekst, bilder, linjer, rammer og
   * postbeskrivelsen. Bare løypeleggeren viser dem — de hører til det trykte
   * kartet, ikke til arbeidet i skogen.
   */
  objekter?: Kartobjekt[]
  /** Arket postbeskrivelsesobjektene viser, for løypa som er framme. */
  beskrivelse?: Beskrivelsesark | ((kolonner: number) => Beskrivelsesark)
  /** Erstatter Purple Pens plassholdere (f.eks. `$(CourseName)`) i tekstobjekter. */
  tekstmakro?: (tekst: string) => string
  valgtObjektId?: string | null
  /** Objektene som er valgt sammen, når flere er valgt. Markeres som valgt. */
  flervalg?: readonly string[]
  /**
   * Et trykk på tekst, bilde eller postbeskrivelse. `leggTil` er sann når
   * Shift, Cmd eller Ctrl ble holdt nede: da skal objektet med i et flervalg.
   */
  onVelgObjekt?: (id: string, leggTil: boolean) => void
  /**
   * Et trykk i kartet som ikke traff noe, med stedet. Flater og linjer tegnes
   * i kartlaget og har ingen egen trykkflate, så den som vil velge dem, må
   * finne dem selv ut fra hvor det ble trykket.
   */
  onTomtTrykk?: (x: number, y: number, leggTil: boolean) => void

  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /** Når på, tegnes den valgte posten som en post som flyttes. */
  moveMode?: boolean
  /** Egen posisjon i kartkoordinater (mm), hvis kartet er kalibrert. */
  ownPosition?: {
    x: number
    y: number
    accuracyM: number
    /** Posisjonen er for gammel til å stole på, og tegnes blek. */
    gammel?: boolean
  } | null
  /**
   * De andre i laget som deler posisjonen sin, i kartkoordinater (mm).
   * Se lib/posisjon.ts.
   */
  lagPosisjoner?: LagPosisjon[]
  /** Loggsporene som er slått på, se lib/loggspor.ts. */
  spor?: Kartspor[]
  /**
   * Sporene som spilles av. Mens den står, tegnes de i stedet for `spor`, og
   * kartet lytter selv på klokka, se lib/avspilling.ts.
   */
  avspilling?: Avspillingslag | null
  /**
   * Når på, holdes kartet sentrert på egen posisjon for hver GPS-avlesing.
   * Se `onFollowGpsAvbrutt` for hvordan det slås av igjen.
   */
  followGps?: boolean
  /**
   * Kalles når brukeren selv flytter kartet — panorerer eller zoomer — mens
   * følgingen er på. Kartet skal da bli liggende der fingeren la det, og
   * knappen som slo følgingen på blir veien tilbake.
   */
  onFollowGpsAvbrutt?: () => void
  /**
   * Kalles med kartkoordinater når brukeren trykker i kartet, i de modusene der
   * et trykk betyr et sted framfor et valg — kalibrering og tegning av
   * kommentarer. Er den satt, slipper markørene trykket gjennom til kartet.
   */
  onPickPoint?: (x: number, y: number) => void
  /** Hvor pekeren er over kartet, i kartets millimeter. `null` når den går ut. */
  onPeker?: (p: { x: number; y: number } | null) => void
  /**
   * Et drag som tegnes i kartet framfor å flytte det — saksa som klipper der
   * den dras, som i Purple Pen. `start` får stedet fingeren eller musa gikk ned,
   * og sier om draget er dens; ellers flyttes kartet som vanlig. Et trykk uten
   * drag kommer som `slutt` med `dratt` usann.
   */
  /**
   * Mellomrom holdt inne med pekeren over kartet (og midtknapp-drag) panorerer,
   * som i Photoshop og OCAD: et lag over kartet tar draget, så ingen verktøy får trykket.
   */
  panorerMedMellomrom?: boolean
  /** Høyreklikk i kartet, med kartkoordinater i mm og skjermkoordinater i px. */
  onHøyreklikk?: (p: { x: number; y: number }, skjerm: { x: number; y: number }) => void
  onStrøk?: {
    /** `piksel` er hvor mange kartmillimeter én skjermpiksel er der trykket er. */
    start: (p: { x: number; y: number }, piksel: number) => boolean
    flytt: (p: { x: number; y: number }) => void
    slutt: (p: { x: number; y: number }, dratt: boolean) => void
    /** Draget ble avbrutt — av en finger til, eller av nettleseren. */
    avbryt: () => void
    /** Om et drag kan starte der musa står; da viser pekeren en hånd. */
    over?: (p: { x: number; y: number }, piksel: number) => boolean
  }
  /**
   * Postnumre flyttet for hånd i løypa som vises: avstanden fra postens senter
   * til midten av nummeret, i kartets millimeter. Se `Course.nummerplass`.
   */
  nummerplass?: Record<string, Point>
  /**
   * Klipp i postringene som bare gjelder løypa som vises, se
   * `Course.ringklipp`. Tegnes sammen med postens egne klipp og de som kommer
   * av seg selv der ringene går inn i hverandre (`lib/ringklipp.ts`).
   */
  løypeklipp?: Record<string, Ringklipp[]>
  /** Ferdig utregnede nummerplasser fra kalleren, så kartet slipper å regne dem på nytt. */
  ferdigeNummerplasser?: ReadonlyMap<string, PlassertNummer> | null
  /** Hvor mørkt kartet er, så numrene holder seg unna det mørkeste, se `lib/kartmorke.ts`. */
  mørkekart?: Mørkekart | null
  /**
   * Forhåndsvisning som følger pekeren — det som tegnes, og posten som er i
   * ferd med å settes med strekkene inn til den. Tegnes som layoutlinjer, men
   * holdes utenfor `objekter` så det ikke kan velges.
   */
  skisse?: Kartobjekt[]
  /** Gir kartet når det er bygd, og `null` når det rives — for hurtigtaster. */
  onKart?: (map: MapLibreMap | null) => void
  /**
   * Utsnittet kartet skal åpne seg på i stedet for hele kartet, se
   * lib/sistevisning.ts. Leses bare når kartet bygges.
   */
  startUtsnitt?: Kartutsnitt | null
  /**
   * Et område (kartets millimeter) kartet skal zoome til når det settes eller
   * byttes, som strekket som er valgt i avspillingen. `bunn` er pikslene
   * nederst som noe ligger over (avspillingslinja), så området havner over det.
   */
  fokus?: Kartfokus | null
  /**
   * Kartet kan dreies: med to fingre, med høyre museknapp (eller Ctrl og
   * dra), og med knappene øverst til venstre, der kompasset setter nord opp
   * igjen. Til avspillingen; ellers står kartet alltid med nord opp.
   */
  dreibart?: boolean
  /** Kalles hver gang kartet har stoppet etter en flytting eller zooming. */
  onUtsnitt?: (utsnitt: Kartutsnitt) => void
  /** Kommentarer tegnet i kartet. */
  annotations?: Annotation[]
  selectedAnnotationId?: string | null
  onSelectAnnotation?: (id: string | null) => void
  /**
   * Kommentarene kan trykkes på også når `onPickPoint` tar trykkene i kartet —
   * i kartredigereren, der et trykk på en kommentar åpner den.
   */
  kommentarerTrykkbare?: boolean
  /** Startpunktet for en pil som er halvveis tegnet. */
  arrowStart?: Point | null
  /**
   * Punkter som kan flyttes: postens plassering, eller endene av en pil.
   *
   * Et håndtak dras ikke i punktet selv, men i en knott et stykke unna — se
   * `handtakHtml`.
   */
  handles?: DragHandle[]
  /** Underveis i draget, så kartet kan vise resultatet mens fingeren er nede. */
  onHandleMove?: (id: string, x: number, y: number) => void
  /** Når håndtaket slippes, og flyttingen skal lagres. */
  onHandleDrop?: (id: string, x: number, y: number) => void
  /**
   * Draget ble avbrutt med Esc: punktet skal tilbake dit det stod. Uten den
   * kan et drag i ringen eller tallet ikke avbrytes.
   */
  onHandleAvbryt?: (id: string) => void
  /**
   * Postnummer som kan dras rett fra kartet med musa, uten å velge posten og
   * gripe håndtaket først: id-en til håndtaket nummeret flyttes med (gjennom
   * `onHandleMove`/`onHandleDrop`, punktet er midten av nummeret), eller
   * `null` når nummeret til posten ikke kan flyttes nå.
   */
  nummerhåndtak?: (postId: string) => string | null
  /**
   * Hvordan løypepåtrykket måles opp. Postringen skal dekke like mye terreng
   * som på det trykte kartet, se lib/kartnorm.ts.
   */
  paatrykk: Paatrykk
  /**
   * Utsnittet av kartet som skal vises, i kartmillimeter. Alt utenfor dekkes
   * med hvitt, slik at kartet ser beskåret ut også der dataene går lenger — et
   * bildekart klippes aldri, og løypeleggeren har hele kartet lest inn så
   * utsnittet kan gjøres større igjen. Kartet åpner seg på utsnittet.
   */
  kropp?: Kropp | null
  /**
   * Mens utsnittet velges: kartet utenfor tones bare ned, så man ser hva man
   * kan ta med.
   */
  kroppDempet?: boolean
  /**
   * Zoomer ut til hele kartet når den slås på, og igjen når kartet byttes
   * mens den står på. Brukt mens kartet kalibreres, se `kalibrererHele` i
   * App.tsx.
   */
  visHele?: boolean
  /** Høyden på bunnpanelet, så valgt post kan sentreres i det som er synlig. */
  panelHøyde?: number
  /**
   * Zoomnivået kartet stiller seg på når en post velges.
   *
   * Satt av forhåndsvisningen i postoversikten, som er et lite kartvindu ved
   * siden av tabellen: der er spørsmålet «hvor står denne posten i terrenget»,
   * og da må kartet zoome inn på den. Hovedkartet lar zoomen stå som brukeren
   * har satt den — der er et postvalg like ofte et blikk på hvor posten ligger
   * i forhold til de andre.
   *
   * Er den satt, sentreres posten midt i kartvinduet også: forskyvningen er til
   * for postpanelet, og det panelet finnes ikke ved siden av en tabell.
   */
  fokusZoom?: number
  /**
   * Om målestokken nederst til venstre vises. Brukeren slår den av og på, og
   * valget huskes på enheten. Se lib/maling.ts for hvorfor den ikke er
   * MapLibres egen.
   */
  visMålestokk?: boolean
  /**
   * Slår målestokken av og på. Med den er linja selv bryteren: et trykk på
   * den legger den sammen til et lite tegn, og et trykk på tegnet tar den fram.
   */
  onVekslMålestokk?: () => void
  /**
   * Punktene i en avstandsmåling, i kartets millimeter, eller `null` når
   * måleverktøyet ikke er i bruk. Punktene legges til av den som eier
   * målingen, gjennom `onPickPoint`; kartet tegner linja og lengden på hver
   * etappe. Mens målingen pågår, zoomer ikke et dobbelttrykk: to raske trykk
   * er to punkter.
   */
  målepunkter?: readonly Point[] | null
  /** Om målingen gjelder lengde (`linje`) eller overflate (`flate`). */
  måleModus?: 'linje' | 'flate'
  /**
   * Tydelig oppsummeringsetikett på kartet (f.eks. samlet avstand ved
   * sluttpunktet, eller areal midt i flata).
   */
  måleTotalEtikett?: string | null
  /** Kalles ved dobbeltklikk i kartet (slår samtidig av zoom på dobbeltklikk). */
  onDobbeltklikk?: (x: number, y: number) => void
}

/**
 * Legger data i en kartkilde, og sørger for at de kommer på skjermen.
 *
 * Betingelsen er at kilden finnes, ikke at hele stilen er ferdig lastet.
 * `isStyleLoaded()` er falsk så lenge én eneste kilde jobber, og et drag i en
 * pil sender en oppdatering per fingerbevegelse — så kilden er nesten alltid
 * opptatt akkurat idet fingeren slippes. Ventet vi på stilen der, havnet vi i
 * `once('load')`, som aldri fyrer igjen etter at kartet først er lastet: den
 * siste plasseringen ble aldri satt, og pila ble stående på den gamle til noe
 * annet vekket kartet.
 *
 * Returnerer om kilden fantes, slik at kalleren kan vente på at kartet lastes
 * første gang.
 */
function settKildedata(
  map: MapLibreMap,
  kilde: string,
  data: GeoJSON.FeatureCollection,
): boolean {
  const src = map.getSource(kilde) as GeoJSONSource | undefined
  if (!src) return false
  src.setData(data)
  // `setData` tegner normalt kartet på nytt selv. Kallet her koster én ramme,
  // og gjør at resultatet står på skjermen uten at man må røre kartet først.
  map.triggerRepaint()
  return true
}

/**
 * Sjekker at nettleseren faktisk kan tegne kart før vi forsøker.
 *
 * MapLibre krever WebGL 2. Feiler oppstarten, kaster den midt i
 * konstruktøren, og resultatet blir en tom skjerm uten forklaring — det
 * verste stedet å stå med en telefon i skogen.
 */
function webglProblem(): string | null {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    if (!gl) {
      return 'Nettleseren støtter ikke WebGL 2, som kartet trenger for å tegnes. Prøv en nyere nettleser, eller slå av strømsparing.'
    }
    return null
  } catch (err) {
    return `Kartet kunne ikke starte grafikken: ${
      err instanceof Error ? err.message : String(err)
    }`
  }
}

export const MapView = memo(function MapView({
  mapData,
  controls = INGEN_POSTER,
  ekstraPoster = INGEN_POSTER,
  positionOf = IDENTITET_POS,
  statuses = INGEN_STATUSER,
  sequence = INGEN_REKKEFØLGE,
  etiketter,
  showLegs = false,
  strekkPar,
  kartbytteStartId = null,
  ekstraMål = null,
  legs = INGEN_STREKK,
  symboler = INGEN_SYMBOLER,
  objekter = INGEN_OBJEKTER,
  beskrivelse,
  tekstmakro,
  valgtObjektId = null,
  flervalg = INGEN_VALGTE,
  onVelgObjekt,
  onTomtTrykk,
  selectedId = null,
  onSelect = INGEN_HANDLING,
  moveMode = false,
  ownPosition = null,
  lagPosisjoner,
  spor,
  avspilling,
  followGps = false,
  onFollowGpsAvbrutt,
  onPickPoint,
  onPeker,
  onStrøk,
  panorerMedMellomrom = false,
  onHøyreklikk,
  onKart,
  startUtsnitt = null,
  fokus = null,
  dreibart = false,
  onUtsnitt,
  nummerplass,
  løypeklipp,
  ferdigeNummerplasser,
  mørkekart,
  skisse = INGEN_OBJEKTER,
  annotations = INGEN_KOMMENTARER,
  selectedAnnotationId = null,
  onSelectAnnotation = INGEN_HANDLING,
  kommentarerTrykkbare = false,
  arrowStart,
  handles,
  onHandleMove,
  onHandleDrop,
  onHandleAvbryt,
  nummerhåndtak,
  paatrykk,
  minePoster,
  valgtePoster,
  panelHøyde = 0,
  fokusZoom,
  kropp = null,
  kroppDempet = false,
  visHele = false,
  visMålestokk = true,
  onVekslMålestokk,
  målepunkter = null,
  måleModus = 'linje',
  måleTotalEtikett = null,
  onDobbeltklikk,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  // Zoomen brukeren har lagt til mens en løper følges, så de neste utsnittene
  // får den med (se `følgKamera`). Nullstilles når en annen løper følges.
  const følgZoomRef = useRef<{ følg: string | null; tillegg: number }>({ følg: null, tillegg: 0 })
  const mapRef = useRef<MapLibreMap | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const markersRef = useRef(new Map<string, Marker>())
  const annMarkersRef = useRef(new Map<string, Marker>())
  const handleMarkersRef = useRef(new Map<string, Marker>())
  const arrowStartMarkerRef = useRef<Marker | null>(null)
  const ownMarkerRef = useRef<Marker | null>(null)
  const nøyaktighetRef = useRef<Marker | null>(null)
  const egenNøyaktighetRef = useRef<{
    lngLat: [number, number]
    kant: [number, number]
    gammel: boolean
  } | null>(null)
  const lagMarkersRef = useRef<Map<string, Marker>>(new Map())
  const plukkModus = Boolean(onPickPoint)
  /** Midten av hvert postnummer i kartet, i kartmillimeter, til draget i nummeret. */
  const nummermidtRef = useRef(new Map<string, Point>())
  const crsRef = useRef(mapData.crs)
  crsRef.current = mapData.crs
  const måleMarkersRef = useRef<Marker[]>([])
  // Målestokken skrives rett i DOM-en: den endres for hver ramme under en
  // zoom, og det skal ikke gjengi hele kartkomponenten hver gang.
  const målestokkTekstRef = useRef<HTMLSpanElement>(null)
  const målestokkLinjeRef = useRef<HTMLSpanElement>(null)
  const oppdaterMålestokkRef = useRef<(() => void) | null>(null)

  // Callbacks holdes i refs, slik at kartet ikke bygges opp på nytt for hver
  // gjengivelse av foreldrekomponenten.
  const objMarkersRef = useRef(new Map<string, Marker>())
  /**
   * Innholdet hvert layoutobjekt sist fikk, så et drag bare bygger HTML-en
   * til objektet som endres (en logo er en lang base64-streng, og
   * postbeskrivelsen et helt SVG-ark).
   */
  const objInnholdRef = useRef(
    new WeakMap<
      Kartobjekt,
      {
        ark: Beskrivelsesark | undefined
        tekstmakro: ((tekst: string) => string) | undefined
        tilKartMm: number
        b: number
        h: number
        html: string
      }
    >(),
  )
  /** HTML-en som står i hvert element nå. */
  const elInnholdRef = useRef(new WeakMap<HTMLElement, string>())
  const handlers = useRef({
    onVelgObjekt,
    onTomtTrykk,
    onSelect,
    onPickPoint,
    onDobbeltklikk,
    onSelectAnnotation,
    onHandleMove,
    onHandleDrop,
    onHandleAvbryt,
    nummerhåndtak,
    onFollowGpsAvbrutt,
    onPeker,
    onStrøk,
    onHøyreklikk,
    panorerMedMellomrom,
    onKart,
    onUtsnitt,
  })
  handlers.current = {
    onVelgObjekt,
    onTomtTrykk,
    onSelect,
    onPickPoint,
    onDobbeltklikk,
    onSelectAnnotation,
    onHandleMove,
    onHandleDrop,
    onHandleAvbryt,
    nummerhåndtak,
    onFollowGpsAvbrutt,
    onPeker,
    onStrøk,
    onHøyreklikk,
    panorerMedMellomrom,
    onKart,
    onUtsnitt,
  }

  /**
   * Postene som kan dras i ringen med mus: posten, og håndtaket den flyttes
   * med. Se `DragHandle.ringFor`.
   */
  const ringgrep = useMemo(() => {
    const ut = new Map<string, { id: string; point: Point }>()
    for (const h of handles ?? []) if (h.ringFor) ut.set(h.ringFor, { id: h.id, point: h.point })
    return ut
  }, [handles])
  const ringgrepRef = useRef(ringgrep)
  ringgrepRef.current = ringgrep
  /** Hvilke poster som kan dras i ringen, så ringen kan vise det med pekeren. */
  const ringgrepNøkkel = [...ringgrep.keys()].join('|')
  const ringposter = useMemo(
    () => new Set(ringgrepNøkkel ? ringgrepNøkkel.split('|') : []),
    [ringgrepNøkkel],
  )

  /**
   * Et drag med musa i en postring eller et postnummer, som går gjennom
   * håndtaket `id` (`onHandleMove`/`onHandleDrop`), så det lagres og angres
   * som om knotten var dratt.
   *
   * Punktet holder avstanden til der man tok tak, så det ikke hopper til
   * pekeren. Shift gir finjustering: punktet flytter seg en firedel så langt
   * som musa. Esc avbryter og legger punktet tilbake.
   */
  function ringdrag(
    kart: MapLibreMap,
    el: HTMLElement,
    ev: PointerEvent,
    id: string,
    start: Point,
    klasse: string,
    etterSlipp: () => void,
    /**
     * Hvor mye større det som dras, vises enn i kartets mål (se
     * `ringVisningsskala`). Pekeren flytter det som vises; i kartet flyttes
     * det tilsvarende mindre, så tallet følger pekeren.
     */
    skala = 1,
  ) {
    const tilMm = (e: PointerEvent): Point => {
      const r = kart.getContainer().getBoundingClientRect()
      const ll = kart.unproject([e.clientX - r.left, e.clientY - r.top])
      const [x, y] = synthToMm(ll.lng, ll.lat, crsRef.current)
      return { x, y }
    }
    let forrige = tilMm(ev)
    let sist = start
    let flyttet = false
    const ferdig = () => {
      el.removeEventListener('pointermove', flytt)
      el.removeEventListener('pointerup', slutt)
      el.removeEventListener('pointercancel', slutt)
      window.removeEventListener('keydown', tast, true)
      el.classList.remove(klasse)
      if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId)
    }
    const flytt = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return
      if (!flyttet && Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) < 3) return
      if (!flyttet) el.classList.add(klasse)
      flyttet = true
      const her = tilMm(e)
      const andel = (e.shiftKey ? 0.25 : 1) / (skala > 0 ? skala : 1)
      sist = { x: sist.x + (her.x - forrige.x) * andel, y: sist.y + (her.y - forrige.y) * andel }
      forrige = her
      handlers.current.onHandleMove?.(id, sist.x, sist.y)
    }
    const slutt = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return
      ferdig()
      if (!flyttet) return
      etterSlipp()
      handlers.current.onHandleDrop?.(id, sist.x, sist.y)
    }
    // I fangstfasen, så Esc ikke også velger bort posten i redigereren.
    const tast = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !handlers.current.onHandleAvbryt) return
      e.preventDefault()
      e.stopPropagation()
      ferdig()
      if (!flyttet) return
      etterSlipp()
      handlers.current.onHandleAvbryt(id)
    }
    el.setPointerCapture(ev.pointerId)
    el.addEventListener('pointermove', flytt)
    el.addEventListener('pointerup', slutt)
    el.addEventListener('pointercancel', slutt)
    window.addEventListener('keydown', tast, true)
  }

  // Stilen bygges bare når kartfila byttes, så påtrykket leses fra en ref der.
  // Endres det senere, settes strekbredden om under.
  const paatrykkRef = useRef(paatrykk)
  paatrykkRef.current = paatrykk
  // Utsnittet kartet åpner seg på, lest når kartet bygges.
  const kroppRef = useRef(kropp)
  kroppRef.current = kropp
  const startUtsnittRef = useRef(startUtsnitt)
  startUtsnittRef.current = startUtsnitt

  // --- Oppsett av kartet, én gang per kartfil ---
  useEffect(() => {
    if (!containerRef.current) return

    const unsupported = webglProblem()
    if (unsupported) {
      setProblem(unsupported)
      return
    }

    // Blob-URL-ene lever nøyaktig like lenge som kartet, og frigis under.
    const grunnlag = kartgrunnlag(mapData)

    let map: MapLibreMap
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: buildStyle(grunnlag, paatrykkRef.current),
        ...(startUtsnittRef.current
          ? {
              center: mmToSynth(
                startUtsnittRef.current.x,
                startUtsnittRef.current.y,
                mapData.crs,
              ),
              zoom: startUtsnittRef.current.zoom,
              bearing: papirnord(mapData.crs),
            }
          : {
              bounds: kroppRef.current
                ? kroppBounds(kroppRef.current, mapData.crs)
                : mapData.bounds,
              fitBoundsOptions: { padding: 24, bearing: papirnord(mapData.crs) },
            }),
        maxZoom: 22,
        // Orienteringskart leses alltid rettvinklet og slik de er tegnet, med
        // kartets nord opp (`papirnord`); rotasjon og skråstilling ville bare
        // gjort det vanskeligere å kjenne igjen terrenget. Uten `bearingSnap: 0`
        // dreier MapLibre kartet tilbake til nord etter hvert drag og zoom når
        // dreiningen er under 7° — som grivasjonen nesten alltid er.
        bearingSnap: 0,
        pitchWithRotate: false,
        dragRotate: false,
        touchZoomRotate: true,
        attributionControl: false,
      })
    } catch (err) {
      grunnlag.frigi()
      setProblem(
        `Kartet kunne ikke åpnes: ${
          err instanceof Error ? err.message : String(err)
        }`,
      )
      return
    }

    map.touchZoomRotate.disableRotation()
    const frigiMidtPan = kobleMidtknappPan(map)
    // Tverrstreken hvert 15. sekund langs sporet i avspillingen (`spor-merke`).
    map.on('styleimagemissing', (e: { id: string }) => {
      if (e.id === TIDSMERKE_BILDE && !map.hasImage(TIDSMERKE_BILDE)) {
        map.addImage(TIDSMERKE_BILDE, tidsmerkebilde(), { pixelRatio: 2 })
      }
    })

    // Målestokken regnes i kartets egne meter, ikke MapLibres kuleavstand —
    // se lib/maling.ts. Midt i kartet, over 100 piksler.
    const MÅLESTOKK_MAKS_PX = 100
    const oppdaterMålestokk = () => {
      const tekst = målestokkTekstRef.current
      const linje = målestokkLinjeRef.current
      if (!tekst || !linje) return
      let ny: ReturnType<typeof målestokkLinje> = null
      if (harMålestokk(mapData.crs)) {
        const { clientWidth: b, clientHeight: h } = map.getContainer()
        const a = map.unproject([b / 2 - 50, h / 2])
        const c = map.unproject([b / 2 + 50, h / 2])
        const meter = avstandSynth([a.lng, a.lat], [c.lng, c.lat], mapData.crs)
        ny = målestokkLinje(meter / 100, MÅLESTOKK_MAKS_PX)
      }
      tekst.textContent = ny ? linjeTekst(ny.meter) : 'Ukjent målestokk'
      linje.style.width = ny ? `${Math.round(ny.piksler)}px` : '0'
      linje.hidden = !ny
    }
    oppdaterMålestokkRef.current = oppdaterMålestokk
    map.on('move', oppdaterMålestokk)
    map.on('resize', oppdaterMålestokk)
    oppdaterMålestokk()

    // For store oppdelte kart og store bildekart lastes bare rutene som
    // overlapper synsfeltet inn i MapLibre/WebGL.
    const frigiDeler = kobleKartdeler(map, mapData)

    // Uten dette svelges feil i stil og kartdata i stillhet, og kartet blir
    // bare stående blankt.
    map.on('error', (ev) => {
      console.error('[kart]', ev.error?.message ?? ev)
    })

    // Mobilnettlesere tar fra en fane grafikkminnet når det blir knapt.
    // Da blir kartet svart, og uten denne beskjeden ser det ut som appen
    // bare har sluttet å virke.
    const canvas = map.getCanvas()
    const onContextLost = (e: Event) => {
      e.preventDefault()
      setProblem(
        'Enheten tok fra appen grafikkminnet, trolig fordi kartet er stort. Last appen på nytt, og lukk gjerne andre faner først.',
      )
    }
    canvas.addEventListener('webglcontextlost', onContextLost)

    map.on('click', (ev: MapMouseEvent) => {
      const pick = handlers.current.onPickPoint
      if (pick) {
        // Andre klikk i et dobbeltklikk skal avslutte, ikke legge til et ekstra punkt.
        if (handlers.current.onDobbeltklikk && ev.originalEvent.detail >= 2) return
        const [x, y] = synthToMm(ev.lngLat.lng, ev.lngLat.lat, mapData.crs)
        pick(x, y)
      } else {
        handlers.current.onSelect(null)
        handlers.current.onSelectAnnotation(null)
        if (handlers.current.onTomtTrykk) {
          const [x, y] = synthToMm(ev.lngLat.lng, ev.lngLat.lat, mapData.crs)
          const e = ev.originalEvent
          handlers.current.onTomtTrykk(x, y, e.shiftKey || e.metaKey || e.ctrlKey)
        }
      }
    })

    map.on('dblclick', (ev: MapMouseEvent) => {
      const dbl = handlers.current.onDobbeltklikk
      if (!dbl) return
      ev.preventDefault()
      const [x, y] = synthToMm(ev.lngLat.lng, ev.lngLat.lat, mapData.crs)
      dbl(x, y)
    })

    // Flytter brukeren kartet selv, slipper vi taket på GPS-prikken.
    //
    // Skillet mellom brukerens flytting og appens egen går på `originalEvent`:
    // den finnes bare når flyttingen kom fra en finger, en mus eller et hjul.
    // Kartets egne `easeTo` — sentreringen på GPS-prikken, hoppet til en valgt
    // post — har den ikke, og slår derfor ikke av følgingen de nettopp utførte.
    const brukerFlyttetKartet = (ev: { originalEvent?: unknown }) => {
      if (ev.originalEvent) handlers.current.onFollowGpsAvbrutt?.()
    }
    map.on('movestart', brukerFlyttetKartet)
    map.on('zoomstart', brukerFlyttetKartet)

    const kartetStoppet = () => {
      const midt = map.getCenter()
      const [x, y] = synthToMm(midt.lng, midt.lat, mapData.crs)
      handlers.current.onUtsnitt?.({ x, y, zoom: map.getZoom() })
    }
    map.on('moveend', kartetStoppet)

    const pekerFlyttet = (ev: MapMouseEvent) => {
      const peker = handlers.current.onPeker
      if (!peker) return
      const [x, y] = synthToMm(ev.lngLat.lng, ev.lngLat.lat, mapData.crs)
      peker({ x, y })
    }
    const pekerUte = () => handlers.current.onPeker?.(null)
    map.on('mousemove', pekerFlyttet)
    map.on('mouseout', pekerUte)

    mapRef.current = map
    handlers.current.onKart?.(map)
    return () => {
      frigiMidtPan()
      handlers.current.onKart?.(null)
      map.off('mousemove', pekerFlyttet)
      map.off('mouseout', pekerUte)
      map.off('move', oppdaterMålestokk)
      map.off('resize', oppdaterMålestokk)
      oppdaterMålestokkRef.current = null
      map.off('moveend', kartetStoppet)
      map.off('movestart', brukerFlyttetKartet)
      map.off('zoomstart', brukerFlyttetKartet)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      markersRef.current.clear()
      annMarkersRef.current.clear()
      handleMarkersRef.current.clear()
      objMarkersRef.current.clear()
      arrowStartMarkerRef.current = null
      ownMarkerRef.current = null
      nøyaktighetRef.current = null
      lagMarkersRef.current.clear()
      måleMarkersRef.current = []
      map.remove()
      mapRef.current = null
      frigiDeler()
      grunnlag.frigi()
    }
  }, [mapData])

  // --- Mellomrom: panorer med hånda over alle verktøy ---
  const overKartRef = useRef(false)
  const mellomrom = useMellomrom(overKartRef, panorerMedMellomrom)
  const mellomromDragRef = useRef<{ x: number; y: number } | null>(null)
  // Et drag som er i gang, fullføres selv om mellomrom slippes før knappen.
  const [panorererMedMellomrom, setPanorererMedMellomrom] = useState(false)

  // --- Strøk: drag som tegnes, ikke flytter kartet ---
  //
  // Lytterne sitter på beholderen i fangstfasen, så de får trykket før kartet.
  // Vil `onStrøk` ha draget, stoppes trykket der, og kartet ser det aldri.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const TERSKEL = 4
    let aktiv: {
      x0: number
      y0: number
      dratt: boolean
      siste: { x: number; y: number }
    } | null = null
    let svelgKlikk = false

    const tilKart = (cx: number, cy: number) => {
      const map = mapRef.current
      if (!map) return null
      const r = map.getCanvasContainer().getBoundingClientRect()
      const ll = map.unproject([cx - r.left, cy - r.top])
      const [x, y] = synthToMm(ll.lng, ll.lat, mapData.crs)
      return { x, y }
    }
    /** Kartpunkt og millimeter per skjermpiksel med ett enkelt layout-oppslag. */
    const tilKartOgPiksel = (cx: number, cy: number) => {
      const map = mapRef.current
      if (!map) return null
      const r = map.getCanvasContainer().getBoundingClientRect()
      const sx = cx - r.left
      const sy = cy - r.top
      const llA = map.unproject([sx, sy])
      const llB = map.unproject([sx + 1, sy])
      const [ax, ay] = synthToMm(llA.lng, llA.lat, mapData.crs)
      const [bx, by] = synthToMm(llB.lng, llB.lat, mapData.crs)
      return { p: { x: ax, y: ay }, px: Math.hypot(bx - ax, by - ay) }
    }
    const ned = (cx: number, cy: number, mål: EventTarget | null): boolean => {
      const strøk = handlers.current.onStrøk
      if (!strøk || !mapRef.current) return false
      // Knotter og knapper over kartet får trykket sitt i fred.
      if (mål instanceof Element && mål.closest('.handtak, .kommentar, button, input, a')) return false
      const treff = tilKartOgPiksel(cx, cy)
      if (!treff || !strøk.start(treff.p, treff.px)) return false
      aktiv = { x0: cx, y0: cy, dratt: false, siste: treff.p }
      return true
    }
    const beveg = (cx: number, cy: number) => {
      if (!aktiv) return
      if (!aktiv.dratt && Math.hypot(cx - aktiv.x0, cy - aktiv.y0) < TERSKEL) return
      aktiv.dratt = true
      const p = tilKart(cx, cy)
      if (!p) return
      aktiv.siste = p
      handlers.current.onStrøk?.flytt(p)
    }
    const opp = () => {
      if (!aktiv) return
      const { siste, dratt } = aktiv
      aktiv = null
      svelgKlikk = true
      handlers.current.onStrøk?.slutt(siste, dratt)
    }

    const avbryt = () => {
      if (!aktiv) return
      aktiv = null
      handlers.current.onStrøk?.avbryt()
    }

    const musNed = (ev: MouseEvent) => {
      svelgKlikk = false
      if (ev.button !== 0) return
      if (!ned(ev.clientX, ev.clientY, ev.target)) return
      ev.stopPropagation()
      ev.preventDefault()
      el.classList.add('strøk-drar')
      window.addEventListener('mousemove', musFlytt)
      window.addEventListener('mouseup', musOpp)
    }
    const høyreklikk = (ev: MouseEvent) => {
      const fn = handlers.current.onHøyreklikk
      if (!fn) return
      if (ev.target instanceof Element && ev.target.closest('button, input, a')) return
      const p = tilKart(ev.clientX, ev.clientY)
      if (!p) return
      ev.preventDefault()
      fn(p, { x: ev.clientX, y: ev.clientY })
    }
    const musFlytt = (ev: MouseEvent) => beveg(ev.clientX, ev.clientY)
    const musOpp = () => {
      window.removeEventListener('mousemove', musFlytt)
      window.removeEventListener('mouseup', musOpp)
      el.classList.remove('strøk-drar')
      opp()
    }
    // Pekeren viser en hånd der et drag kan gripe, og en knyttet hånd under draget.
    const sveve = (ev: MouseEvent) => {
      if (aktiv) return
      const over = handlers.current.onStrøk?.over
      if (!over) {
        if (el.classList.contains('strøk-over')) el.classList.remove('strøk-over')
        return
      }
      const treff = tilKartOgPiksel(ev.clientX, ev.clientY)
      el.classList.toggle('strøk-over', Boolean(treff && over(treff.p, treff.px)))
    }
    const klikk = (ev: MouseEvent) => {
      if (!svelgKlikk) return
      svelgKlikk = false
      ev.stopPropagation()
    }
    const touchNed = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) {
        // To fingre er zoom: et strøk som var i gang, avbrytes uten klipp.
        avbryt()
        return
      }
      const t = ev.touches[0]!
      if (!ned(t.clientX, t.clientY, ev.target)) return
      ev.stopPropagation()
    }
    const touchFlytt = (ev: TouchEvent) => {
      if (!aktiv) return
      const t = ev.touches[0]
      if (!t) return
      ev.stopPropagation()
      ev.preventDefault()
      beveg(t.clientX, t.clientY)
    }
    const touchOpp = (ev: TouchEvent) => {
      if (!aktiv) return
      ev.stopPropagation()
      // Ingen etterliknede musehendelser og klikk etter fingeren.
      ev.preventDefault()
      opp()
      svelgKlikk = false
    }

    el.addEventListener('mousedown', musNed, true)
    el.addEventListener('mousemove', sveve)
    el.addEventListener('click', klikk, true)
    el.addEventListener('contextmenu', høyreklikk)
    el.addEventListener('touchstart', touchNed, { capture: true, passive: true })
    el.addEventListener('touchmove', touchFlytt, { capture: true, passive: false })
    el.addEventListener('touchend', touchOpp, { capture: true, passive: false })
    el.addEventListener('touchcancel', avbryt, true)
    return () => {
      el.removeEventListener('mousedown', musNed, true)
      el.removeEventListener('mousemove', sveve)
      el.removeEventListener('click', klikk, true)
      el.removeEventListener('contextmenu', høyreklikk)
      el.removeEventListener('touchstart', touchNed, true)
      el.removeEventListener('touchmove', touchFlytt, true)
      el.removeEventListener('touchend', touchOpp, true)
      el.removeEventListener('touchcancel', avbryt, true)
      window.removeEventListener('mousemove', musFlytt)
      window.removeEventListener('mouseup', musOpp)
    }
  }, [mapData])

  // --- Strekbredder som følger påtrykket ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = (): boolean => {
      const strekBredde = normMmSomLinjebredde(normmål(paatrykk).strek, paatrykk)
      const symBredde = symbolLinjebredde(paatrykk)
      let satt = false
      for (const id of ['strekk', 'merket-strekk'] as const) {
        if (map.getLayer(id)) {
          map.setPaintProperty(id, 'line-width', strekBredde)
          satt = true
        }
      }
      for (const id of ['symbol-linjer', 'objekt-linjer', 'objekt-nordlinjer', 'skisse-linjer'] as const) {
        if (map.getLayer(id)) {
          map.setPaintProperty(id, 'line-width', symBredde)
          satt = true
        }
      }
      return satt
    }
    if (apply()) return
    map.once('load', apply)
    return () => {
      map.off('load', apply)
    }
  }, [mapData, paatrykk])

  // --- Strekk mellom postene ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    // Hvert strekk tegnes for seg og kuttes ved ringene i begge ender, slik
    // påtrykket gjøres på papir: linja skal ikke gå gjennom postringen og
    // skjule terrenget den står i. Knekk og merking kommer fra løypefila, og
    // deler strekket i biter som tegnes hver for seg.
    const hele: GeoJSON.Feature[] = []
    const merkede: GeoJSON.Feature[] = []
    if (showLegs) {
      const perId = new Map(controls.map((c) => [c.id, c]))
      const par = strekkPar
        ? strekkPar
            .map(({ fromId, toId }) => [perId.get(fromId), perId.get(toId)] as const)
            .filter((p): p is readonly [Control, Control] => Boolean(p[0] && p[1]))
        : controls.slice(1).map((til, i) => [controls[i]!, til] as const)
      const alleStrekk = par.map(([fra, til]) =>
        strekkbiter(
          positionOf(fra),
          positionOf(til),
          strekkuttKartMm(fra.kind, paatrykk),
          strekkuttKartMm(til.kind, paatrykk),
          effektivtStrekk(fra, til, legs.get(legNøkkel(fra.id, til.id))),
        ),
      )
      // Krysser løypa seg selv, kuttes det seneste strekket.
      for (const biter of kuttKryssinger(alleStrekk, kryssluftKartMm(paatrykk))) {
        for (const bit of biter) {
          const feature: GeoJSON.Feature = {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: bit.punkter.map((p) =>
                mmToSynth(p.x, p.y, mapData.crs),
              ),
            },
          }
          ;(bit.merket ? merkede : hele).push(feature)
        }
      }
    }

    const apply = (): boolean => {
      let satt = true
      for (const [kilde, features] of [
        ['strekk', hele],
        ['merket-strekk', merkede],
      ] as const) {
        if (!settKildedata(map, kilde, { type: 'FeatureCollection', features })) {
          satt = false
        }
      }
      return satt
    }
    if (apply()) return
    // Lytteren tas ned igjen når effekten kjører på nytt. Kildene finnes så
    // snart stilen er lest, men `load` fyrer først når hele kartet er tegnet —
    // og en lytter som ble hengende, skrev da de gamle strekkene over de nye.
    map.once('load', apply)
    return () => {
      map.off('load', apply)
    }
  }, [controls, strekkPar, positionOf, showLegs, legs, mapData, paatrykk])

  // --- Hele kartet på skjermen ---
  useEffect(() => {
    const map = mapRef.current
    if (!map || !visHele) return
    map.fitBounds(mapData.bounds, { padding: 24, duration: 450, bearing: map.getBearing() })
  }, [visHele, mapData])

  // --- Et område som skal fram, som strekket i avspillingen ---
  useEffect(() => {
    const map = mapRef.current
    if (!map || !fokus || fokus.punkter.length === 0) return
    const beholder = map.getContainer()
    const dekket = dekketAvAvspillingen()
    // Luft rundt, og ikke mer dekket enn at det er kart igjen å se.
    const kant = Math.min(48, Math.round(beholder.clientHeight / 10))
    const bredde = Math.max(80, beholder.clientWidth - 2 * kant - dekket.høyre)
    const høyde = Math.max(80, beholder.clientHeight - 2 * kant - dekket.bunn - dekket.topp)
    // Alt regnes i pikslene kartet har nå, og dreies derfra: uten
    // skråstilling er avbildningen en ren dreining og forstørring.
    const b0 = map.getBearing()
    const px = fokus.punkter.map((p) => map.project(mmToSynth(p.x, p.y, mapData.crs)))
    const dreid = (bearing: number) => {
      const d = ((bearing - b0) * Math.PI) / 180
      const c = Math.cos(d)
      const sn = Math.sin(d)
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const p of px) {
        const x = p.x * c + p.y * sn
        const y = -p.x * sn + p.y * c
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
      const forstørring = Math.min(bredde / Math.max(1, maxX - minX), høyde / Math.max(1, maxY - minY))
      // Midten, tilbake i pikslene kartet har nå.
      const mx = (minX + maxX) / 2
      const my = (minY + maxY) / 2
      return { bearing, forstørring, midt: [mx * c - my * sn, mx * sn + my * c] as [number, number] }
    }
    let valgt = dreid(papirnord(mapData.crs))
    if (fokus.retning) {
      const [fra, til] = fokus.retning
      const a = map.project(mmToSynth(fra.x, fra.y, mapData.crs))
      const b = map.project(mmToSynth(til.x, til.y, mapData.crs))
      const mm = Math.hypot(til.x - fra.x, til.y - fra.y)
      if (mm > 0) {
        // Vinkelen strekket har på skjermen nå, med klokka fra rett opp.
        const vinkel = (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI
        const pxPerMm = Math.hypot(b.x - a.x, b.y - a.y) / mm
        const opp = dreid(b0 + vinkel)
        valgt = opp
        if (opp.forstørring * pxPerMm < STREKK_OPP_PX_PER_MM) {
          // For langt til å stå rett opp: mot det hjørnet som gir mest kart.
          const skrå = (Math.atan2(bredde, høyde) * 180) / Math.PI
          const høyre = dreid(b0 + vinkel - skrå)
          const venstre = dreid(b0 + vinkel + skrå)
          const best = venstre.forstørring > høyre.forstørring * 1.02 ? venstre : høyre
          if (best.forstørring > opp.forstørring * 1.15) valgt = best
        }
        valgt = {
          ...valgt,
          forstørring: Math.min(valgt.forstørring, STREKK_MAKS_PX_PER_MM / pxPerMm),
        }
      }
    }
    map.easeTo({
      center: map.unproject(valgt.midt),
      zoom: Math.min(map.getMaxZoom(), map.getZoom() + Math.log2(valgt.forstørring)),
      bearing: valgt.bearing,
      offset: [-dekket.høyre / 2, (dekket.topp - dekket.bunn) / 2],
      duration: 600,
    })
  }, [fokus, mapData])

  // --- Felles start fra et punkt i kartet (avspillingen) ---
  //
  // Alt og et trykk setter punktet rett. Høyreklikk og langt trykk åpner en
  // liten meny der fingeren står.
  const [kartmeny, setKartmeny] = useState<{ left: number; top: number; x: number; y: number } | null>(null)
  const onStartpunkt = avspilling?.onStartpunkt
  const startpunktRef = useRef(onStartpunkt)
  startpunktRef.current = onStartpunkt
  const kanSetteStart = Boolean(onStartpunkt)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !kanSetteStart) return
    let åpnet = 0
    const åpne = (left: number, top: number) => {
      const l = map.unproject([left, top])
      const [x, y] = synthToMm(l.lng, l.lat, mapData.crs)
      åpnet = performance.now()
      setKartmeny({ left, top, x, y })
    }
    const lukk = () => setKartmeny(null)
    const vedKlikk = (e: MapMouseEvent) => {
      // Fingeren som slippes etter et langt trykk, gir også et klikk.
      if (performance.now() - åpnet < 700) return
      lukk()
      if (!e.originalEvent.altKey) return
      const [x, y] = synthToMm(e.lngLat.lng, e.lngLat.lat, mapData.crs)
      startpunktRef.current?.({ x, y })
    }
    const vedMeny = (e: MapMouseEvent) => {
      e.preventDefault()
      åpne(e.point.x, e.point.y)
    }
    const el = map.getCanvasContainer()
    let ur: ReturnType<typeof setTimeout> | null = null
    let ned: { x: number; y: number } | null = null
    const slipp = () => {
      if (ur !== null) clearTimeout(ur)
      ur = null
      ned = null
    }
    const touchNed = (e: TouchEvent) => {
      slipp()
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      const ramme = el.getBoundingClientRect()
      const her = { x: t.clientX, y: t.clientY }
      ned = her
      ur = setTimeout(() => {
        ur = null
        åpne(her.x - ramme.left, her.y - ramme.top)
      }, LANGT_TRYKK_MS)
    }
    const touchFlytt = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!ned || !t || e.touches.length !== 1 || Math.hypot(t.clientX - ned.x, t.clientY - ned.y) > 10) slipp()
    }
    map.on('click', vedKlikk)
    map.on('contextmenu', vedMeny)
    map.on('dragstart', lukk)
    map.on('zoomstart', lukk)
    el.addEventListener('touchstart', touchNed, { passive: true })
    el.addEventListener('touchmove', touchFlytt, { passive: true })
    el.addEventListener('touchend', slipp)
    el.addEventListener('touchcancel', slipp)
    return () => {
      slipp()
      lukk()
      map.off('click', vedKlikk)
      map.off('contextmenu', vedMeny)
      map.off('dragstart', lukk)
      map.off('zoomstart', lukk)
      el.removeEventListener('touchstart', touchNed)
      el.removeEventListener('touchmove', touchFlytt)
      el.removeEventListener('touchend', slipp)
      el.removeEventListener('touchcancel', slipp)
    }
  }, [kanSetteStart, mapData])

  // --- Dreining av kartet (avspillingen) ---
  const nålRef = useRef<HTMLSpanElement | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !dreibart) return
    const nord = papirnord(mapData.crs)
    map.dragRotate.enable()
    map.touchZoomRotate.enableRotation()
    // Nåla peker dit kartets nord er på skjermen.
    const vis = () => {
      if (nålRef.current) nålRef.current.style.transform = `rotate(${nord - map.getBearing()}deg)`
    }
    vis()
    map.on('rotate', vis)
    return () => {
      // Kartet kan være tatt ned (ny kartfil) før denne ryddingen kjører.
      try {
        map.off('rotate', vis)
        map.dragRotate.disable()
        map.touchZoomRotate.disableRotation()
        map.easeTo({ bearing: nord, duration: 300 })
      } catch {
        // Ingenting å rydde i et kart som er borte.
      }
    }
  }, [dreibart, mapData])
  const drei = (grader: number) => {
    const map = mapRef.current
    map?.easeTo({ bearing: map.getBearing() + grader, duration: 200 })
  }
  const nordOpp = () => {
    mapRef.current?.easeTo({ bearing: papirnord(mapData.crs), duration: 300 })
  }


  // --- Utsnittet: hvitt over alt kartet utenfor ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    let features: GeoJSON.Feature[] = []
    if (kropp) {
      const [v, s, ø, n] = kroppBounds(kropp, mapData.crs)
      const [kv, ks, kø, kn] = mapData.bounds
      // Den ytre ringen må dekke alle kartdataene; utenfor dem er kartet hvitt
      // fra før.
      const bredde = Math.max(kø - kv, ø - v)
      const høyde = Math.max(kn - ks, n - s)
      const yv = Math.min(kv, v) - bredde
      const yø = Math.max(kø, ø) + bredde
      const ys = Math.max(-85, Math.min(ks, s) - høyde)
      const yn = Math.min(85, Math.max(kn, n) + høyde)
      features = [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [[yv, ys], [yø, ys], [yø, yn], [yv, yn], [yv, ys]],
              hull(kropp, mapData.crs),
            ],
          },
        },
      ]
    }
    const apply = (): boolean =>
      settKildedata(map, 'kropp', { type: 'FeatureCollection', features })
    if (apply()) return
    map.once('load', apply)
    return () => {
      map.off('load', apply)
    }
  }, [kropp, mapData])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = (): boolean => {
      if (!map.getLayer('kropp')) return false
      map.setPaintProperty('kropp', 'fill-opacity', kroppDempet ? 0.6 : 1)
      return true
    }
    if (apply()) return
    map.once('load', apply)
    return () => {
      map.off('load', apply)
    }
  }, [kroppDempet, mapData])

  // --- Annet løypepåtrykk ---
  //
  // Bygges som geometri i kartets millimeter og tegnes som linjer og flater,
  // slik strekkene gjøres: da dreies og skaleres symbolene med kartet, og et
  // kryssingspunkt står like stort som på papir ved enhver zoom.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const linjer: GeoJSON.Feature[] = []
    const flater: GeoJSON.Feature[] = []
    const tilKart = (p: { x: number; y: number }) =>
      mmToSynth(p.x, p.y, mapData.crs)
    const alleSymboler: Kartsymbol[] = showLegs
      ? [
          ...symboler,
          ...kartutdelingerPåStrekk(controls, legs, positionOf).map(
            (ku): Kartsymbol => ({
              art: 'kartutdeling',
              punkter: [ku.punkt],
              vinkel: ku.vinkel,
            }),
          ),
        ]
      : symboler
    for (const råSymbol of alleSymboler) {
      // Et kutt stopper ved ringene, som strekkene, og har sin egen farge.
      const symbol =
        råSymbol.art === 'kutt'
          ? {
              ...råSymbol,
              punkter: kuttlinje(råSymbol.punkter, controls, positionOf, (c) => strekkuttKartMm(c.kind, paatrykk)),
            }
          : råSymbol
      const farge = symbol.art === 'kutt' ? objektfarge(kuttfarge(symbol)) : '#b0009e'
      const geo = symbolgeometri(symbol, (mm) => kartMm(mm, paatrykk), normmål(paatrykk))
      for (const linje of geo.linjer) {
        if (linje.punkter.length < 2) continue
        linjer.push({
          type: 'Feature',
          properties: { bredde: linje.bredde, farge },
          geometry: { type: 'LineString', coordinates: linje.punkter.map(tilKart) },
        })
      }
      for (const flate of geo.flater) {
        flater.push({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: flate.map((ring) => [...ring, ring[0]].map(tilKart)),
          },
        })
      }
    }

    const apply = (): boolean => {
      const a = settKildedata(map, 'symbol-linjer', {
        type: 'FeatureCollection',
        features: linjer,
      })
      const b = settKildedata(map, 'symbol-flater', {
        type: 'FeatureCollection',
        features: flater,
      })
      return a && b
    }
    if (apply()) return
    map.once('load', apply)
    return () => {
      map.off('load', apply)
    }
  }, [symboler, showLegs, controls, legs, positionOf, mapData, paatrykk])

  // --- Layout: whiteout, linjer og rammer ---
  //
  // Tegnes i kartlaget, som strekkene: da dekker det hvite feltet nøyaktig det
  // samme terrenget ved enhver zoom, og en ramme er like tykk som på papir.
  // Skissen under tegning har egne kilder, så pekerbevegelser ikke bygger om
  // alle statiske layoutobjekter i 60 fps.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const { flater, linjer } = byggObjektGeoJson(objekter, mapData.crs, paatrykk)
    const nordlinjer = byggNordlinjeGeoJson(objekter, mapData.nordlinjer, mapData.crs, paatrykk)
    const apply = (): boolean => {
      const a = settKildedata(map, 'objekt-flater', {
        type: 'FeatureCollection',
        features: flater,
      })
      const b = settKildedata(map, 'objekt-linjer', {
        type: 'FeatureCollection',
        features: linjer,
      })
      const c = settKildedata(map, 'objekt-nordlinjer', {
        type: 'FeatureCollection',
        features: nordlinjer,
      })
      return a && b && c
    }
    if (apply()) return
    map.once('load', apply)
    return () => {
      map.off('load', apply)
    }
  }, [objekter, mapData, paatrykk])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const { flater, linjer } = byggObjektGeoJson(skisse, mapData.crs, paatrykk)
    const apply = (): boolean => {
      const a = settKildedata(map, 'skisse-flater', {
        type: 'FeatureCollection',
        features: flater,
      })
      const b = settKildedata(map, 'skisse-linjer', {
        type: 'FeatureCollection',
        features: linjer,
      })
      return a && b
    }
    if (apply()) return
    map.once('load', apply)
    return () => {
      map.off('load', apply)
    }
  }, [skisse, mapData, paatrykk])

  // --- Layout: tekst, bilder og postbeskrivelse ---
  //
  // Egne elementer oppå kartet framfor kartlag: skrift og symboler skal være
  // skarpe ved enhver zoom, og et trykk på dem skal velge dem.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const markers = objMarkersRef.current
    const tilKartMm = paatrykk.utskriftsmålestokk / paatrykk.kartmålestokk
    const zoom = map.getZoom()
    const flater = objekter.filter(
      (o) => o.art === 'tekst' || o.art === 'bilde' || o.art === 'beskrivelse',
    )
    const ønsket = new Set(flater.map((o) => o.id))
    for (const [id, marker] of markers) {
      if (!ønsket.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }

    for (const o of flater) {
      const ark =
        o.art === 'beskrivelse'
          ? typeof beskrivelse === 'function'
            ? beskrivelse(o.kolonner ?? 1)
            : beskrivelse
          : undefined
      const boks = objektboks(o, ark)
      if (!boks) continue
      const lngLat = mmToSynth(boks.x, boks.y, mapData.crs)
      let marker = markers.get(o.id)
      if (!marker) {
        const el = document.createElement('div')
        el.className = 'kartobjekt'
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          handlers.current.onVelgObjekt?.(o.id, ev.shiftKey || ev.metaKey || ev.ctrlKey)
        })
        marker = new Marker({ element: el, anchor: 'top-left' })
          .setLngLat(lngLat)
          .addTo(map)
        markers.set(o.id, marker)
      } else {
        marker.setLngLat(lngLat)
      }
      const el = marker.getElement()
      el.dataset.b = String(boks.b)
      el.dataset.h = String(boks.h)
      el.style.width = `${mmTilPiksler(boks.b, paatrykk.kartmålestokk, zoom)}px`
      el.style.height = `${mmTilPiksler(boks.h, paatrykk.kartmålestokk, zoom)}px`

      const husket = objInnholdRef.current.get(o)
      let innhold: string
      if (
        husket &&
        husket.ark === ark &&
        husket.tekstmakro === tekstmakro &&
        husket.tilKartMm === tilKartMm &&
        husket.b === boks.b &&
        husket.h === boks.h
      ) {
        innhold = husket.html
      } else {
        innhold = objektHtml(o, boks, ark, tilKartMm, tekstmakro)
        objInnholdRef.current.set(o, { ark, tekstmakro, tilKartMm, b: boks.b, h: boks.h, html: innhold })
      }
      if (elInnholdRef.current.get(el) !== innhold) {
        elInnholdRef.current.set(el, innhold)
        el.innerHTML = innhold
      }
    }

    // Samme rekkefølge som på arket: laget først (fargen), så rekkefølgen i
    // lista. Elementene byttes om på plassene de har, så håndtak og annet som
    // ligger mellom dem i kartet, blir liggende over.
    const iRekke = [...flater]
      .map((o, i) => ({ o, i, rang: tegnelag(o).rang }))
      .sort((a, b) => a.rang - b.rang || a.i - b.i)
      .flatMap(({ o }) => markers.get(o.id)?.getElement() ?? [])
    const nå = iRekke
      .filter((el) => el.parentElement)
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    if (nå.length === iRekke.length && nå.some((el, i) => el !== iRekke[i])) {
      const plasser = nå.map((el) => {
        const p = document.createComment('')
        el.parentElement!.insertBefore(p, el)
        return p
      })
      iRekke.forEach((el, i) => plasser[i]!.replaceWith(el))
    }
  }, [objekter, beskrivelse, tekstmakro, mapData, paatrykk])

  useEffect(() => {
    const valgte = flervalg.length > 0 ? new Set(flervalg) : null
    for (const [id, marker] of objMarkersRef.current) {
      const el = marker.getElement()
      el.classList.toggle('gjennomtrykk', plukkModus)
      el.classList.toggle('valgt', id === valgtObjektId || Boolean(valgte?.has(id)))
    }
  }, [valgtObjektId, flervalg, plukkModus, objekter, mapData])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    // Oppdateres synkront på `zoom` (samme ramme som MapLibres eget
    // `Marker._update`), så størrelsen ikke henger én ramme etter kartet.
    const skaler = () => {
      if (objMarkersRef.current.size === 0) return
      const zoom = map.getZoom()
      for (const marker of objMarkersRef.current.values()) {
        const el = marker.getElement()
        el.style.width = `${mmTilPiksler(Number(el.dataset.b), paatrykk.kartmålestokk, zoom)}px`
        el.style.height = `${mmTilPiksler(Number(el.dataset.h), paatrykk.kartmålestokk, zoom)}px`
      }
    }
    map.on('zoom', skaler)
    map.on('zoomend', skaler)
    return () => {
      map.off('zoom', skaler)
      map.off('zoomend', skaler)
    }
  }, [mapData, paatrykk])

  // --- Hvor postnummeret skal stå ---
  //
  // Retningen velges for alle postene sammen framfor per ring: koden skal vike
  // for naboringene, og da må naboene være kjent. Regnes utenom valget, slik at
  // numrene ikke flytter seg mens man trykker seg gjennom postene.
  const nummerplasser = useMemo(() => {
    if (ferdigeNummerplasser) return ferdigeNummerplasser
    // Normen oppgir sifrenes høyde; skriften er større, se postnummer.ts.
    const skrift = nummerSkrift(kartMm(normmål(paatrykk).nummer, paatrykk))
    const luft = nummerLuft(skrift) + kartMm(normmål(paatrykk).strek, paatrykk) / 2
    const løypeGeo = showLegs
      ? løypeStrekkGeometri(
          controls,
          legs,
          (kind) => strekkuttKartMm(kind, paatrykk),
          positionOf,
          strekkPar,
        )
      : null
    const allePoster =
      ekstraMål && !controls.some((c) => c.id === ekstraMål.id)
        ? [...controls, ekstraMål]
        : controls
    const poster = allePoster.map((control) => ({
      id: control.id,
      ...positionOf(control),
      r: radiusKartMm(control.kind, paatrykk),
      label:
        kartbytteStartId && control.id === kartbytteStartId
          ? ''
          : labelFor(control, sequence, statuses.get(control.id), etiketter),
      naboer: løypeGeo?.naboer.get(control.id) ?? [],
      skala: viserKode(control, sequence, etiketter) ? KODEANDEL : 1,
    }))
    // Alle numrene plasseres samlet, så de holder seg unna hverandre, ringer og
    // forbindelsesstreker i løypa.
    return plasserNumre(
      poster,
      skrift,
      luft,
      nummerplass ?? {},
      løypeGeo?.strekk ?? [],
      bakgrunnFra(mørkekart),
    )
  }, [
    ferdigeNummerplasser,
    mørkekart,
    controls,
    ekstraMål,
    kartbytteStartId,
    legs,
    strekkPar,
    positionOf,
    statuses,
    sequence,
    etiketter,
    paatrykk,
    showLegs,
    nummerplass,
  ])

  // --- Postringer ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const markers = markersRef.current
    const løypeListe = ekstraMål && !controls.some((c) => c.id === ekstraMål.id)
      ? [...controls, ekstraMål]
      : controls
    const iLøypa = new Set(løypeListe.map((c) => c.id))
    const ekstra = ekstraPoster.filter((c) => !iLøypa.has(c.id))
    const alle = ekstra.length > 0 ? [...løypeListe, ...ekstra] : løypeListe
    const wanted = new Set(alle.map((c) => c.id))
    const indeksPerId = showLegs
      ? new Map(controls.map((c, i) => [c.id, i]))
      : null
    const zoom = map.getZoom()
    const norm = normmål(paatrykk)
    const perNormMm = kartMm(1, paatrykk)
    // Postene i løypa (eller alle, i Alle poster) klippes der ringene møtes;
    // de dempede postene utenfor løypa har bare sine egne klipp.
    const ringklipp = ringklippSomTegnes(
      løypeListe,
      løypeklipp ? { ringklipp: løypeklipp } : null,
      radiusKartMm('normal', paatrykk),
      positionOf,
    )
    // Start og mål som går inn i hverandre: ett symbol der målet står når de
    // står nesten på samme sted (starten beholder klikkflaten, så den kan
    // velges og flyttes), ellers klippes målringene rundt trekanten.
    const startTrekantR = kartMm(norm.start / Math.sqrt(3), paatrykk)
    const vedMål = startVedMål(løypeListe, positionOf, {
      samlet: kartMm(SAMLET_GRENSE_MM, paatrykk),
      overlapp:
        kartMm(norm.målYtre / 2 + norm.strek + strekluft(paatrykk), paatrykk) + startTrekantR,
    })
    const samletStart = new Set(vedMål.filter((v) => v.samlet).map((v) => v.startId))
    const startVed = new Map(vedMål.map((v) => [v.målId, v]))
    const perId = new Map(løypeListe.map((c) => [c.id, c]))

    for (const [id, marker] of markers) {
      if (!wanted.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }

    for (const control of alle) {
      const erEkstra = !iLøypa.has(control.id)
      const pos = positionOf(control)
      const lngLat = mmToSynth(pos.x, pos.y, mapData.crs)
      const state = statuses.get(control.id)?.state ?? 'planlagt'
      const selected = control.id === selectedId
      // Posten flyttes med håndtaket, ikke ved å dra i ringen — men ringen
      // viser at flyttingen pågår.
      const draggable = selected && moveMode

      let marker = markers.get(control.id)
      if (!marker) {
        const el = document.createElement('div')
        el.className = 'postring'
        // Klikket som kommer etter et drag i ringen eller tallet, er ikke et
        // trykk på posten.
        let sluppet = -Infinity
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          if (performance.now() - sluppet < 400) return
          handlers.current.onSelect(control.id)
        })
        // Nummeret til den valgte posten dras rett i tallet med musa (eller
        // pennen), og en valgt post dras i ringen. En finger panorerer kartet som før: tallet står
        // tett ved ringen, og ville ellers fanget draget hver gang man tok i
        // kartet ved en post — med finger flyttes posten med knotten.
        el.addEventListener('pointerdown', (ev) => {
          if (ev.pointerType === 'touch' || ev.button !== 0) return
          if (!(ev.target instanceof Element)) return
          const påTallet = Boolean(ev.target.closest('.postnummer-grep'))
          const kart = mapRef.current
          if (!kart) return
          let id: string | null | undefined
          let start: Point | undefined
          if (påTallet) {
            id = handlers.current.nummerhåndtak?.(control.id)
            start = nummermidtRef.current.get(control.id)
          } else {
            const grep = ringgrepRef.current.get(control.id)
            id = grep?.id
            start = grep?.point
          }
          if (!id || !start) return
          // Uten dette ville kartet panorert under draget: MapLibre ser bare
          // musehendelsene, som ikke sendes når pekeren er tatt.
          ev.preventDefault()
          ev.stopPropagation()
          const skala = påTallet
            ? ringVisningsskala(control.kind, paatrykkRef.current, kart.getZoom())
            : 1
          ringdrag(
            kart,
            el,
            ev,
            id,
            start,
            påTallet ? 'drar-nummer' : 'drar-post',
            () => {
              sluppet = performance.now()
            },
            skala,
          )
        })
        // Uten avrunding til hele piksler: ellers rister ringene mot kartet
        // når det glir sakte, som når avspillingen følger en løper.
        marker = new Marker({ element: el, draggable: false, subpixelPositioning: true })
          .setLngLat(lngLat)
          .addTo(map)
        markers.set(control.id, marker)
      } else {
        marker.setLngLat(lngLat)
      }

      // Under kalibrering og tegning skal hvert klikk treffe kartet. Ellers
      // ville en postring stjålet trykket — og det er nettopp ved en post man
      // gjerne står når kartet skal kalibreres, og nettopp på en post pila
      // oftest skal peke.
      const el = marker.getElement()
      el.classList.toggle('gjennomtrykk', plukkModus)
      el.classList.toggle('flyttbar', !plukkModus && ringposter.has(control.id))
      el.dataset.kind = control.kind
      const huketAv = valgtePoster?.has(control.id) ?? false

      const utenfor = erEkstra && !selected
      el.classList.toggle('utenfor', utenfor)
      el.classList.toggle('dempet', !utenfor && Boolean(selectedId) && !selected && !huketAv)

      const plass = nummerplasser.get(control.id)
      const skjultAvValg = Boolean(
        selectedId && plass?.dekker.includes(selectedId),
      )

      const flyttet = nummerplass?.[control.id]
      const midt = flyttet ?? plass?.midt
      if (midt) nummermidtRef.current.set(control.id, { x: pos.x + midt.x, y: pos.y + midt.y })
      else nummermidtRef.current.delete(control.id)
      const nummerGrep = Boolean(midt && !plukkModus && nummerhåndtak?.(control.id))
      const egenPlass = midt ? { x: midt.x / perNormMm, y: midt.y / perNormMm } : undefined
      const nummerskala = viserKode(control, sequence, etiketter) ? KODEANDEL : 1
      const erKartbytteStart = Boolean(kartbytteStartId && control.id === kartbytteStartId)
      const ved = erEkstra ? undefined : startVed.get(control.id)
      const startposten = ved ? perId.get(ved.startId) : undefined
      const startOppå = ved?.samlet ? startposten : undefined
      const indeksILøype = indeksPerId?.get(startposten?.id ?? control.id) ?? -1
      const utRetning =
        indeksILøype >= 0 ? retningUtFraPost(controls, indeksILøype, legs, positionOf) : null
      let råRetning: number | undefined
      if (control.orientation !== undefined) {
        råRetning = control.orientation
      } else if (control.kind === 'map-issue' && utRetning !== null) {
        råRetning = (utRetning + 90) % 360
      } else if (
        (control.kind === 'start' ||
          control.kind === 'map-exchange' ||
          erKartbytteStart ||
          startOppå) &&
        utRetning !== null
      ) {
        råRetning = utRetning
      }
      const skjulSymbol =
        (!erEkstra && samletStart.has(control.id)) ||
        (control.kind === 'map-issue' &&
          showLegs &&
          !erEkstra &&
          (control.kartutdelingPlass ?? 'start') !== 'start')
      const opts = {
        kind: control.kind,
        retning:
          råRetning !== undefined
            ? // Som med papirnord opp: ringen dreies med kartet i CSS (`--kartdreining`).
              skjermretning(map, pos, råRetning, mapData.crs) + papirnord(mapData.crs) - map.getBearing()
            : undefined,
        label:
          skjultAvValg || erKartbytteStart
            ? ''
            : labelFor(control, sequence, statuses.get(control.id), etiketter),
        labelVinkel: plass?.vinkel ?? NUMMERVINKLER[0],
        labelPlass: egenPlass,
        color: STATE_COLORS[state],
        selected,
        draggable,
        ferdig: state === 'prøveløpt' || state === 'innhentet',
        min: minePoster?.has(control.id) ?? false,
        valgt: huketAv,
        ringklipp: erEkstra ? control.ringklipp : ringklipp.get(control.id),
        kartbytteStart: erKartbytteStart,
        skjulSymbol,
        startInni: Boolean(startOppå),
        målklipp:
          startposten && !ved?.samlet
            ? målringklipp(
                pos,
                positionOf(startposten),
                startposten.orientation ?? utRetning ?? 90,
                {
                  ytre: kartMm(norm.målYtre / 2, paatrykk),
                  indre: kartMm(norm.målIndre / 2, paatrykk),
                  trekantR: startTrekantR,
                  avstand: kartMm(norm.strek + strekluft(paatrykk), paatrykk),
                },
              )
            : undefined,
        norm,
        nummerskala,
        nummerGrep,
        nummeromriss: nummeromriss(paatrykk),
        px: ringPiksler(control.kind, paatrykk, zoom),
      }
      const ringklippSig = opts.ringklipp
        ? opts.ringklipp.map((k) => `${k.fra},${k.til}`).join(';')
        : ''
      const signatur = [
        opts.kind,
        opts.label,
        opts.labelVinkel,
        egenPlass ? `${egenPlass.x.toFixed(3)},${egenPlass.y.toFixed(3)}` : '',
        opts.retning !== undefined ? Math.round(opts.retning) : '',
        opts.color,
        opts.selected,
        opts.draggable,
        opts.ferdig,
        opts.min,
        opts.valgt,
        ringklippSig,
        opts.kartbytteStart ? 1 : 0,
        opts.skjulSymbol ? 1 : 0,
        opts.startInni ? 1 : 0,
        opts.målklipp
          ? [...opts.målklipp.ytre, ...opts.målklipp.indre].map((k) => `${k.fra},${k.til}`).join(';')
          : '',
        opts.norm.norm,
        opts.norm.postring,
        opts.norm.strek,
        opts.norm.nummer,
        opts.norm.symbolskala,
        opts.nummerskala,
        opts.nummerGrep ? 1 : 0,
        opts.nummeromriss,
        opts.draggable ? Math.round(opts.px) : '',
      ].join('|')

      if (el.dataset.signatur !== signatur) {
        el.dataset.signatur = signatur
        el.innerHTML = ringSvg(opts)
      } else {
        const svg = el.firstElementChild as SVGElement | null
        if (svg) {
          svg.setAttribute('width', String(opts.px))
          svg.setAttribute('height', String(opts.px))
        }
      }
    }
  }, [
    controls,
    ekstraPoster,
    positionOf,
    statuses,
    sequence,
    etiketter,
    nummerplasser,
    selectedId,
    moveMode,
    mapData,
    plukkModus,
    paatrykk,
    minePoster,
    valgtePoster,
    nummerplass,
    løypeklipp,
    kartbytteStartId,
    ekstraMål,
    showLegs,
    legs,
    nummerhåndtak,
    ringposter,
  ])

  // --- Ringene dreies med kartet ---
  //
  // Postringene er elementer over kartet, tegnet med papirnord opp. Når kartet
  // dreies (under avspillingen), dreies de med (`--kartdreining` i CSS), så
  // nummeret står der det står i løypa, og tallet dreies tilbake så det står rett.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const beholder = map.getContainer()
    const sett = () => {
      const d = vinkelsteg(papirnord(mapData.crs), map.getBearing())
      beholder.style.setProperty('--kartdreining', `${(-d).toFixed(3)}deg`)
    }
    sett()
    map.on('rotate', sett)
    return () => {
      map.off('rotate', sett)
    }
  }, [mapData])

  // Under avspillingen tones ringene ned og blandes inn, så sporet synes.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const beholder = map.getContainer()
    beholder.classList.toggle('avspilles', Boolean(avspilling))
    return () => {
      beholder.classList.remove('avspilles')
    }
  }, [avspilling])

  // --- Postringene i kartet under avspillingen ---
  //
  // Under avspillingen tegnes ringene og numrene som lag i kartet, under
  // sporene, så sporet ligger over dem (elementene over kartet skjules,
  // `.avspilles .postring`). De tegnes én gang, og koster ingenting mens tiden går.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const features: GeoJSON.Feature[] = []
    if (avspilling) {
      const norm = normmål(paatrykk)
      const løypeListe =
        ekstraMål && !controls.some((c) => c.id === ekstraMål.id) ? [...controls, ekstraMål] : controls
      const ringklipp = ringklippSomTegnes(
        løypeListe,
        løypeklipp ? { ringklipp: løypeklipp } : null,
        radiusKartMm('normal', paatrykk),
        positionOf,
      )
      const linje = (punkter: { x: number; y: number }[]) => {
        features.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs)) },
        })
      }
      const bue = (m: { x: number; y: number }, r: number, fra: number, til: number) => {
        const n = Math.max(4, Math.ceil(((til - fra) / 360) * 64))
        const punkter = []
        for (let k = 0; k <= n; k++) {
          const v = ((fra + ((til - fra) * k) / n) * Math.PI) / 180
          punkter.push({ x: m.x + r * Math.cos(v), y: m.y + r * Math.sin(v) })
        }
        linje(punkter)
      }
      const ring = (m: { x: number; y: number }, r: number, klipp?: { fra: number; til: number }[]) => {
        const buer = ringbuer(klipp ?? [])
        if (!buer) bue(m, r, 0, 360)
        else for (const [a, b] of buer) bue(m, r, a, b)
      }
      const trekant = (m: { x: number; y: number }, r: number, retning: number) => {
        const punkter = [0, 120, 240, 0].map((a) => {
          const v = ((retning + a) * Math.PI) / 180
          return { x: m.x + r * Math.cos(v), y: m.y + r * Math.sin(v) }
        })
        linje(punkter)
      }
      const indeks = new Map(controls.map((c, i) => [c.id, i]))
      for (const control of løypeListe) {
        const pos = positionOf(control)
        const erKartbytteStart = Boolean(kartbytteStartId && control.id === kartbytteStartId)
        if (control.kind === 'start' || control.kind === 'map-exchange') {
          const i = indeks.get(control.id) ?? -1
          const ut = i >= 0 ? retningUtFraPost(controls, i, legs, positionOf) : null
          trekant(pos, kartMm(norm.start / Math.sqrt(3), paatrykk), control.orientation ?? ut ?? 90)
        } else if (control.kind === 'finish') {
          ring(pos, kartMm(norm.målYtre / 2, paatrykk))
          ring(pos, kartMm(norm.målIndre / 2, paatrykk))
        } else if (control.kind !== 'crossing-point' && control.kind !== 'map-issue') {
          ring(pos, radiusKartMm(control.kind, paatrykk), ringklipp.get(control.id) ?? control.ringklipp)
        }
        const label = erKartbytteStart ? '' : labelFor(control, sequence, statuses.get(control.id), etiketter)
        const midt = nummerplass?.[control.id] ?? nummerplasser.get(control.id)?.midt
        if (!label || !midt) continue
        const bilde = `postnummer-${label}`
        if (!map.hasImage(bilde)) map.addImage(bilde, nummerbilde(label), { pixelRatio: 2 })
        features.push({
          type: 'Feature',
          properties: { bilde, skala: viserKode(control, sequence, etiketter) ? KODEANDEL : 1 },
          geometry: { type: 'Point', coordinates: mmToSynth(pos.x + midt.x, pos.y + midt.y, mapData.crs) },
        })
      }
    }
    const sett = (): boolean => {
      if (!map.getLayer('poster-avspilling-numre')) return false
      const skrift = nummerSkrift(normmål(paatrykk).nummer)
      const størrelse = (z: number) => normMmTilPiksler(skrift, paatrykk, z) / NUMMERBILDE_PX
      map.setLayoutProperty('poster-avspilling-numre', 'icon-size', [
        'interpolate',
        ['exponential', 2],
        ['zoom'],
        10,
        ['*', ['get', 'skala'], størrelse(10)],
        22,
        ['*', ['get', 'skala'], størrelse(22)],
      ])
      map.setPaintProperty(
        'poster-avspilling-ringer',
        'line-width',
        normMmSomLinjebredde(normmål(paatrykk).strek, paatrykk),
      )
      return settKildedata(map, 'poster-avspilling', { type: 'FeatureCollection', features })
    }
    if (sett()) return
    map.once('load', sett)
    return () => {
      map.off('load', sett)
    }
  }, [
    avspilling,
    controls,
    ekstraMål,
    positionOf,
    paatrykk,
    løypeklipp,
    kartbytteStartId,
    legs,
    sequence,
    statuses,
    etiketter,
    nummerplass,
    nummerplasser,
    mapData,
  ])

  // --- Hold ringene i kartnormens størrelse mens man zoomer ---
  //
  // Ringen skal dekke det samme terrenget som på papir (75 m, 24 m i sprint), så den
  // skaleres synkront på hver zoomendring (i samme ramme som MapLibres egen
  // markørplassering) framfor å utsettes til neste animasjonsramme.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const skaler = () => {
      if (markersRef.current.size === 0) return
      const zoom = map.getZoom()
      for (const marker of markersRef.current.values()) {
        const el = marker.getElement()
        const svg = el.firstElementChild as SVGElement | null
        if (!svg) continue
        const px = ringPiksler(
          (el.dataset.kind ?? 'normal') as Control['kind'],
          paatrykk,
          zoom,
        )
        svg.setAttribute('width', String(px))
        svg.setAttribute('height', String(px))
      }
    }

    map.on('zoom', skaler)
    map.on('zoomend', skaler)
    return () => {
      map.off('zoom', skaler)
      map.off('zoomend', skaler)
    }
  }, [mapData, paatrykk])

  // --- Flytt kartet til posten som velges ---
  //
  // Panelet dekker en del av kartet, så posten flyttes inn i det som faktisk er
  // synlig framfor å sentreres i containeren. Hvilken vei den skal flyttes
  // leses av panelet selv: på en telefon ligger det langs bunnen, på en større
  // skjerm som et kort langs én side. Utløses bare av valget selv — å dra en
  // ring skal ikke få kartet til å bevege seg under fingeren.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedId) return
    const control = controls.find((c) => c.id === selectedId)
    if (!control) return

    const p = positionOf(control)
    map.easeTo({
      center: mmToSynth(p.x, p.y, mapData.crs),
      offset: fokusZoom ? [0, 0] : panelForskyvning(map.getContainer()),
      ...(fokusZoom ? { zoom: fokusZoom } : {}),
      duration: 450,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, panelHøyde, fokusZoom])

  // --- Flytt kartet til kommentaren som velges ---
  //
  // Samme grunn som for postene: panelet dekker en del av kartet, og en
  // kommentar valgt fra lista ligger gjerne utenfor skjermen i utgangspunktet.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedAnnotationId) return
    const annotation = annotations.find((a) => a.id === selectedAnnotationId)
    if (!annotation) return

    const p = anchorOf(annotation)
    map.easeTo({
      center: mmToSynth(p.x, p.y, mapData.crs),
      offset: panelForskyvning(map.getContainer()),
      duration: 450,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAnnotationId, panelHøyde])

  // --- Hold kartet sentrert på egen posisjon ---
  //
  // Kjører for hver GPS-avlesing, så prikken blir liggende i midten mens man
  // går. Forskyvningen er den samme som for en valgt post: står panelet oppe,
  // skal prikken midt i det som er synlig, ikke bak panelet.
  //
  // Animasjonen er kort med vilje. GPS-en kommer med en ny posisjon omtrent
  // hvert sekund, og en lengre glidning ville ikke rukket fram før den neste
  // avløste den — kartet ville hengt etter seg selv.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !followGps || !ownPosition) return
    map.easeTo({
      center: mmToSynth(ownPosition.x, ownPosition.y, mapData.crs),
      offset: panelForskyvning(map.getContainer()),
      duration: 300,
    })
  }, [followGps, ownPosition, mapData, panelHøyde])

  // --- Hold kartlerretet i takt med containeren ---
  //
  // På større skjermer dukker postlista opp som en spalte ved siden av kartet,
  // og da endrer kartet bredde uten at vindusstørrelsen gjør det. Uten dette
  // blir lerretet stående i gammel størrelse, strukket og forskjøvet.
  useEffect(() => {
    const map = mapRef.current
    const container = containerRef.current
    if (!map || !container) return

    // Et lerret som får ny størrelse, tømmes, og MapLibre tegner det først i
    // neste bilde. Når kartet dras bredere og smalere (som delingslinja i
    // Layout), blinket det da tomt mellom hvert bilde. Tegnet med en gang,
    // før nettleseren viser bildet, står kartet i ro.
    const observer = new ResizeObserver(() => {
      // Et gjemt kart (display: none) har ingen størrelse; vent til det vises.
      if (container.clientWidth === 0 || container.clientHeight === 0) return
      map.resize()
      try {
        map.redraw()
      } catch {
        // Før stilen er lastet er det ingenting å tegne; neste bilde tar det.
      }
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [mapData])

  // --- Kommentarer: pilskaft i kartlaget, lapper og pilspisser som markører ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: annotations.flatMap((a) => {
        const linje = linjeAv(a.geometry)
        if (!linje) return []
        return [
          {
            type: 'Feature' as const,
            properties: { løst: a.status === 'løst' ? 1 : 0 },
            geometry: {
              type: 'LineString' as const,
              coordinates: linje.map((p) => mmToSynth(p.x, p.y, mapData.crs)),
            },
          },
        ]
      }),
    }

    const vedLast = () => {
      settKildedata(map, 'piler', data)
    }
    if (settKildedata(map, 'piler', data)) return
    map.once('load', vedLast)
    return () => {
      map.off('load', vedLast)
    }
  }, [annotations, mapData])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const markers = annMarkersRef.current
    const ønsket = new Set(annotations.map((a) => a.id))
    for (const [id, marker] of markers) {
      if (!ønsket.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }

    for (const annotation of annotations) {
      const anker = anchorOf(annotation)
      const lngLat = mmToSynth(anker.x, anker.y, mapData.crs)

      let marker = markers.get(annotation.id)
      if (!marker) {
        const el = document.createElement('div')
        el.className = 'kommentar'
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          handlers.current.onSelectAnnotation(annotation.id)
        })
        marker = new Marker({ element: el }).setLngLat(lngLat).addTo(map)
        markers.set(annotation.id, marker)
      } else {
        marker.setLngLat(lngLat)
      }

      const el = marker.getElement()
      el.classList.toggle('gjennomtrykk', plukkModus && !kommentarerTrykkbare)
      const valgt = annotation.id === selectedAnnotationId
      const g = annotation.geometry
      const signatur = [
        annotation.type ?? '',
        annotation.status,
        valgt,
        g.kind,
        g.kind === 'pil'
          ? `${g.from.x.toFixed(2)},${g.from.y.toFixed(2)},${g.to.x.toFixed(2)},${g.to.y.toFixed(2)}`
          : g.kind === 'strekk'
            ? String(g.punkter.length)
            : '',
      ].join('|')
      if (el.dataset.signatur !== signatur) {
        el.dataset.signatur = signatur
        el.innerHTML = kommentarSvg(annotation, valgt)
      }
    }
  }, [annotations, selectedAnnotationId, mapData, plukkModus, kommentarerTrykkbare])

  // --- Startpunktet for en pil som ennå ikke har fått en spiss ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (!arrowStart) {
      arrowStartMarkerRef.current?.remove()
      arrowStartMarkerRef.current = null
      return
    }

    const lngLat = mmToSynth(arrowStart.x, arrowStart.y, mapData.crs)
    if (!arrowStartMarkerRef.current) {
      const el = document.createElement('div')
      el.className = 'pil-start'
      el.setAttribute('aria-label', 'Pila starter her')
      arrowStartMarkerRef.current = new Marker({ element: el })
        .setLngLat(lngLat)
        .addTo(map)
    } else {
      arrowStartMarkerRef.current.setLngLat(lngLat)
    }
  }, [arrowStart, mapData])

  /** Mens en knott dras, står de andre stille — ellers hoppet de under fingeren. */
  const knottDras = useRef(false)
  /** Håndtakene slik de er nå, per id — markørenes lyttere lages bare én gang. */
  const håndtaksdataRef = useRef(new Map<string, DragHandle>())
  /** Der håndtaket står på skjermen: ved et anker like langt ut som nummeret er tegnet. */
  const vistHåndtak = useCallback((map: MapLibreMap, handle: DragHandle): Point => {
    if (!handle.anker) return handle.point
    const skala = ringVisningsskala(handle.anker.kind, paatrykkRef.current, map.getZoom())
    return vistFraPost(handle.anker.punkt, handle.point, skala)
  }, [])
  /**
   * Knotter som ville stått oppå hverandre, skyves fra hverandre sidelengs,
   * og armen skrås ned til knotten (se lib/knottspredning). Med mus står
   * etiketten som en lapp ved punktet, og da trengs det ikke.
   */
  const spreKnotter = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const elementer: HTMLElement[] = []
    const knotter: Knott[] = []
    for (const marker of handleMarkersRef.current.values()) {
      const el = marker.getElement()
      if (el.classList.contains('handtak-mellom') || el.classList.contains('handtak-kropp')) continue
      const knott = el.querySelector<HTMLElement>('.handtak-knott')
      if (!knott) continue
      const p = map.project(marker.getLngLat())
      elementer.push(el)
      knotter.push({ x: p.x, y: p.y, bredde: knott.offsetWidth || 50 })
    }
    const mus = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const dx = mus ? knotter.map(() => 0) : spredKnotter(knotter)
    elementer.forEach((el, i) => {
      const d = Math.round(dx[i])
      el.style.setProperty('--knott-dx', `${d}px`)
      const arm = el.querySelector<HTMLElement>('.handtak-arm')
      if (!arm) return
      arm.style.height = d ? `${Math.hypot(d, 37)}px` : ''
      arm.style.transform = d ? `rotate(${-Math.atan2(d, 37)}rad)` : ''
    })
  }, [])

  // --- Håndtak: punkter som kan flyttes med fingeren ---
  //
  // Markøren sitter på selve punktet, men det eneste som tar imot trykk er
  // knotten under den. MapLibre husker hvor på markøren man tok tak, og holder
  // avstanden mens man drar — så punktet blir liggende fritt over fingeren,
  // og man ser terrenget det skal treffe.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const markers = handleMarkersRef.current
    const ønsket = new Set((handles ?? []).map((h) => h.id))
    for (const [id, marker] of markers) {
      if (!ønsket.has(id)) {
        marker.remove()
        markers.delete(id)
        håndtaksdataRef.current.delete(id)
      }
    }

    for (const handle of handles ?? []) {
      håndtaksdataRef.current.set(handle.id, handle)
      const vist = vistHåndtak(map, handle)
      const lngLat = mmToSynth(vist.x, vist.y, mapData.crs)
      let marker = markers.get(handle.id)
      if (!marker) {
        const el = document.createElement('div')
        el.className = handle.stil ? `handtak handtak-${handle.stil}` : 'handtak'
        if (handle.kant) el.dataset.kant = handle.kant
        el.innerHTML = handtakHtml(handle.etikett)
        // Et trykk på knotten uten å dra er fortsatt et trykk på knotten, ikke
        // på kartet under: uten dette valgte kartet bort posten, og panelet
        // og flyttingen forsvant under fingeren.
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          // Et trykk på en knott midt på en kant setter et punkt der den står,
          // som om den var dratt og sluppet på samme sted. Klikket som kommer
          // etter et drag, er ikke et trykk.
          if (handle.stil !== 'mellom') return
          if (performance.now() - sluppet < 400) return
          const [x, y] = punkt()
          handlers.current.onHandleDrop?.(handle.id, x, y)
        })
        let sluppet = -Infinity
        marker = new Marker({ element: el, draggable: true })
          .setLngLat(lngLat)
          .addTo(map)
        // Der knotten står på skjermen, regnet tilbake til kartets mål for
        // håndtaket slik det er nå (posten kan ha flyttet seg siden).
        const punkt = (): [number, number] => {
          const { lng, lat } = marker!.getLngLat()
          const [x, y] = synthToMm(lng, lat, mapData.crs)
          const nå = håndtaksdataRef.current.get(handle.id) ?? handle
          if (!nå.anker) return [x, y]
          const skala = ringVisningsskala(nå.anker.kind, paatrykkRef.current, map.getZoom())
          const sann = sannFraPost(nå.anker.punkt, { x, y }, skala)
          return [sann.x, sann.y]
        }
        marker.on('dragstart', () => {
          knottDras.current = true
        })
        marker.on('drag', () => {
          const [x, y] = punkt()
          handlers.current.onHandleMove?.(handle.id, x, y)
        })
        marker.on('dragend', () => {
          knottDras.current = false
          sluppet = performance.now()
          const [x, y] = punkt()
          handlers.current.onHandleDrop?.(handle.id, x, y)
        })
        markers.set(handle.id, marker)
      } else {
        // Under draget kommer punktet tilbake hit gjennom `onHandleMove`, og
        // er da det samme som markøren allerede står på. Skjer flyttingen et
        // annet sted fra — angring, en ny versjon — følger håndtaket etter.
        marker.setLngLat(lngLat)
      }
      marker
        .getElement()
        .classList.toggle('bare-beroring', Boolean(handle.ringFor || handle.bareBerøring))
      const knott = marker.getElement().querySelector('.handtak-knott')
      const etikett = handle.etikett ?? ''
      if (knott && knott.textContent !== etikett) knott.textContent = etikett
    }
    if (!knottDras.current) spreKnotter()
  }, [handles, mapData, spreKnotter, vistHåndtak, paatrykk])

  // Avstanden mellom punktene på skjermen endres når kartet zoomes.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const vedZoom = () => {
      if (knottDras.current) return
      // Et håndtak med anker følger forstørrelsen av ringen, som endres med zoomen.
      for (const [id, marker] of handleMarkersRef.current) {
        const handle = håndtaksdataRef.current.get(id)
        if (!handle?.anker) continue
        const vist = vistHåndtak(map, handle)
        marker.setLngLat(mmToSynth(vist.x, vist.y, mapData.crs))
      }
      spreKnotter()
    }
    map.on('zoom', vedZoom)
    return () => {
      map.off('zoom', vedZoom)
    }
  }, [mapData, spreKnotter, vistHåndtak])

  // --- Egen posisjon ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const tegn = () => {
      const info = egenNøyaktighetRef.current
      const markør = nøyaktighetRef.current
      if (!info || !markør) return
      const sirkel = markør.getElement()
      const a = map.project(info.lngLat)
      const b = map.project(info.kant)
      const radius = Math.hypot(b.x - a.x, b.y - a.y)
      const vis = !info.gammel && Number.isFinite(radius) && radius > 12
      sirkel.style.display = vis ? '' : 'none'
      if (vis) {
        sirkel.style.width = `${radius * 2}px`
        sirkel.style.height = `${radius * 2}px`
      }
    }
    map.on('zoom', tegn)
    return () => {
      map.off('zoom', tegn)
    }
  }, [mapData])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (!ownPosition) {
      egenNøyaktighetRef.current = null
      ownMarkerRef.current?.remove()
      ownMarkerRef.current = null
      nøyaktighetRef.current?.remove()
      nøyaktighetRef.current = null
      return
    }

    const lngLat = mmToSynth(ownPosition.x, ownPosition.y, mapData.crs)

    // Sirkelen legges til først, så punktet havner oppå den.
    if (!nøyaktighetRef.current) {
      const el = document.createElement('div')
      el.className = 'gps-noyaktighet'
      el.setAttribute('aria-hidden', 'true')
      nøyaktighetRef.current = new Marker({ element: el })
        .setLngLat(lngLat)
        .addTo(map)
    } else {
      nøyaktighetRef.current.setLngLat(lngLat)
    }

    if (!ownMarkerRef.current) {
      const el = document.createElement('div')
      el.className = 'gps-punkt'
      ownMarkerRef.current = new Marker({ element: el })
        .setLngLat(lngLat)
        .addTo(map)
    } else {
      ownMarkerRef.current.setLngLat(lngLat)
    }
    const punkt = ownMarkerRef.current.getElement()
    punkt.classList.toggle('gammel', Boolean(ownPosition.gammel))
    punkt.setAttribute(
      'aria-label',
      ownPosition.gammel ? 'Din siste kjente posisjon' : 'Din posisjon',
    )

    const radiusMm = (ownPosition.accuracyM * 1000) / mapData.crs.scale
    const kant = mmToSynth(ownPosition.x + radiusMm, ownPosition.y, mapData.crs)
    const gammel = Boolean(ownPosition.gammel)
    egenNøyaktighetRef.current = { lngLat, kant, gammel }
    const sirkel = nøyaktighetRef.current.getElement()
    const a = map.project(lngLat)
    const b = map.project(kant)
    const radius = Math.hypot(b.x - a.x, b.y - a.y)
    const vis = !gammel && Number.isFinite(radius) && radius > 12
    sirkel.style.display = vis ? '' : 'none'
    if (vis) {
      sirkel.style.width = `${radius * 2}px`
      sirkel.style.height = `${radius * 2}px`
    }
  }, [ownPosition, mapData])

  // --- Laget ---
  //
  // Én markør per enhet, med navnet under. Navnet står fast framfor å komme
  // fram ved trykk: spørsmålet er «hvem er det der borte», og det skal kunne
  // leses med et blikk, med hansker på.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const finnes = lagMarkersRef.current
    const nå = new Set<string>()
    for (const p of lagPosisjoner ?? []) {
      nå.add(p.id)
      const lngLat = mmToSynth(p.x, p.y, mapData.crs)
      let marker = finnes.get(p.id)
      if (!marker) {
        const el = document.createElement('div')
        el.className = 'lag-punkt'
        el.innerHTML =
          '<span class="lag-prikk"></span><span class="lag-etikett"><strong></strong><small></small></span>'
        marker = new Marker({ element: el, anchor: 'top' }).setLngLat(lngLat).addTo(map)
        finnes.set(p.id, marker)
      } else {
        marker.setLngLat(lngLat)
      }
      const el = marker.getElement()
      el.classList.toggle('gammel', p.gammel)
      el.setAttribute('aria-label', `${p.navn}, ${p.undertekst}`)
      const navn = el.querySelector('strong')
      const under = el.querySelector('small')
      if (navn && navn.textContent !== p.navn) navn.textContent = p.navn
      if (under && under.textContent !== p.undertekst) under.textContent = p.undertekst
    }
    for (const [id, marker] of finnes) {
      if (!nå.has(id)) {
        marker.remove()
        finnes.delete(id)
      }
    }
  }, [lagPosisjoner, mapData])

  // --- Loggsporene ---
  //
  // Et linjelag framfor markører: et spor kan ha tusenvis av punkter, og skal
  // ligge under prikkene og postene, ikke oppå dem.
  //
  // Rekkefølgen navnelappene står i (`stablLapper`), husket utenfor
  // effekten: den kjøres på nytt når valgene endres (som halen), og da
  // skulle ikke lappene bytte plass.
  const lappstabelRef = useRef<string[]>([])
  // Tiden linjene i `spor` står ved, med sporene og starten de er tegnet
  // med. Kjøres effekten på nytt med de samme sporene (som når halen
  // endres), står linjene der fortsatt til de nye er tegnet, og biten ved
  // løperen fortsetter fra dem: ellers lå hele halen i begge lagene et
  // øyeblikk, og de gjennomsiktige strekene blafret mørkere.
  const sporlagetRef = useRef<{ t: number; felles: boolean; spor: readonly Avspillingsspor[] } | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const tegnet = (liste: readonly Kartspor[], hode: boolean): GeoJSON.FeatureCollection => {
      const features: GeoJSON.Feature[] = []
      for (const s of liste) {
        // Én LineString per segment framfor en MultiLineString: filteret på
        // geometritypen under skal ikke avhenge av hva MapLibre kaller den.
        for (const seg of s.segmenter) {
          if (seg.length < 2) continue
          features.push({
            type: 'Feature',
            properties: { farge: s.farge, hode },
            geometry: {
              type: 'LineString',
              coordinates: seg.map((p) => mmToSynth(p.x, p.y, mapData.crs)),
            },
          })
        }
        // Der sporet slutter, står en prikk: det er der hen var sist. Under
        // avspillingen er det løperen, og prikken er større.
        const sisteSeg = s.segmenter.at(-1)
        const siste = sisteSeg?.at(-1)
        if (siste) {
          features.push({
            type: 'Feature',
            properties: { farge: s.farge, hode },
            geometry: {
              type: 'Point',
              coordinates: mmToSynth(siste.x, siste.y, mapData.crs),
            },
          })
        }
      }
      return { type: 'FeatureCollection', features }
    }

    if (avspilling) {
      const { klokke, valg } = avspilling
      // Navnet står ved hver løper, som i Livelox: en lapp i løperens farge,
      // med navnet forkortet (`kortnavn`), så lappene ikke dekker kartet.
      // Kartet har ingen skrifter (glyphs), så lappene er elementer over det.
      const lapper = new Map<string, Marker>()
      // Punktet det er felles start fra, når brukeren har pekt ut et.
      let startmerke: Marker | null = null
      if (valg.startpunkt && !valg.strekk) {
        const el = document.createElement('div')
        el.className = 'avspilling-startpunkt'
        el.title = 'Fellesstart herfra'
        startmerke = new Marker({ element: el })
          .setLngLat(mmToSynth(valg.startpunkt.x, valg.startpunkt.y, mapData.crs))
          .addTo(map)
      }
      const etterFart = valg.farge === 'fart'
      const korte = kortnavnene(avspilling.spor)
      const fulle = new Map(avspilling.spor.map((s) => [s.id, s.navn]))
      // Står løperne samlet (felles start fra en post), skyves lappene ned
      // under hverandre, så hvert navn kan leses (`stablLapper`). I
      // skjermpiksler, så det virker også på et dreid kart.
      // Størrelsen på lappene måles én gang: å lese den for hvert bilde
      // ville tvunget nettleseren til å legge ut sida på nytt hver gang.
      const størrelse = new Map<string, { bredde: number; høyde: number }>()
      const ordneLapper = () => {
        const bokser = [...lapper].map(([id, lapp]) => {
          const p = map.project(lapp.getLngLat())
          const str = størrelse.get(id) ?? { bredde: 30, høyde: 16 }
          return { id, x: p.x + 10, y: p.y, ...str }
        })
        const dy = stablLapper(bokser, lappstabelRef.current)
        lappstabelRef.current = [...dy.keys()]
        for (const [id, lapp] of lapper) lapp.setOffset([10, dy.get(id) ?? 0])
      }
      map.on('move', ordneLapper)
      // Avspillingen tegnes i to lag, så den går jevnt uten å sende alle
      // sporene til MapLibre for hvert bilde:
      //
      // - `spor`: linjene bak løperne fram til `linjeT`, byttet høyst hvert
      //   `TEGNEPAUSE_MS`, og først når forrige utgave står i kartet
      //   (`isSourceLoaded`), så en treg telefon ikke får en kø av dem.
      // - `spor-hode`: for hvert bilde biten fra der linjene står i kartet
      //   (`tegnetT`) fram til løperen, og prikken. Det er få punkter.
      //
      // Biten begynner der linjene som alt står i kartet, slutter, ikke der
      // de som er på vei slutter: da blir det aldri et hull ved løperen.
      const absolutt = (punkter: readonly Tidspunkt[], t: number) => (valg.felles ? punkter[0].t + t : t)
      // Streken står på tvers av sporet: vinkelen er retningen sporet går
      // (med klokka fra nord i MapLibres rom), og bildet er vannrett.
      const tidsmerke = (m: Tidsmerke, farge: string): GeoJSON.Feature => {
        const her = mmToSynth(m.x, m.y, mapData.crs)
        let vinkel = 0
        const lengde = Math.hypot(m.dx, m.dy)
        if (lengde > 0) {
          const a = MercatorCoordinate.fromLngLat(her)
          const b = MercatorCoordinate.fromLngLat(
            mmToSynth(m.x + m.dx / lengde, m.y + m.dy / lengde, mapData.crs),
          )
          vinkel = (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI
        }
        return {
          type: 'Feature',
          properties: { farge, merke: true, vinkel },
          geometry: { type: 'Point', coordinates: her },
        }
      }
      let tegnetT: number | null = null
      const arvet = sporlagetRef.current
      const arvetT = arvet && arvet.spor === avspilling.spor && arvet.felles === valg.felles ? arvet.t : null
      let ventendeT: number | null = null
      let sistLinjer = -Infinity
      const tegnLinjer = (t: number) => {
        const liste = avspilling.spor.flatMap((s) => {
          if (s.punkter.length === 0) return []
          const punkter = sporetVed(s.punkter, t, valg)
          return [{ s, punkter, segmenter: iSegmenter(punkter) }]
        })
        const data = tegnet(
          liste.map(({ s, segmenter }) => ({ id: s.id, farge: s.farge, segmenter })),
          true,
        )
        // Prikkene ved løperne står i `spor-hode`.
        data.features = data.features.filter((f) => f.geometry.type !== 'Point')
        // En liten prikk hvert 15. sekund (`TIDSMERKE_MS`): avstanden mellom
        // dem viser farten underveis.
        for (const { s, punkter } of liste) {
          if (punkter.length < 2) continue
          for (const m of tidsmerker(punkter, s.punkter[0].t, punkter[0].t, punkter[punkter.length - 1].t)) {
            data.features.push(tidsmerke(m, s.farge))
          }
        }
        if (etterFart) {
          // Linja i fargen for farten, over linja i løperens farge: den samme
          // linja ligger under, så et spor uten fart (uten meter) synes likevel.
          for (const { s, punkter } of liste) {
            if (!s.fartsskala) continue
            for (const bit of fartsbiter(punkter, s.fartsskala)) {
              data.features.push({
                type: 'Feature',
                properties: { farge: bit.farge, hode: true },
                geometry: {
                  type: 'LineString',
                  coordinates: bit.punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs)),
                },
              })
            }
          }
        }
        const ok = settKildedata(map, 'spor', data)
        if (ok) {
          ventendeT = t
          sistLinjer = performance.now()
        }
        return ok
      }
      // Kameraet når en løper følges. Det panorerer ikke etter løperen, men
      // står stille på et utsnitt med de neste strekkene (`følgeutsnitt`):
      // zoomet så hele strekket synes når løperen tar fatt på det, flere
      // strekk når de står i samme område, og dreid etter planen
      // (`dreieplan`). Når løperen er gjennom strekkene, nær kanten, eller
      // kartet skal dreies, glir kameraet til det neste utsnittet (midten,
      // zoomen og dreiningen samlet). Zoomer brukeren selv, huskes forskjellen
      // og legges på de neste utsnittene (`følgZoomRef`).
      let utsnittNå: (Følgeutsnitt & { steg: number | null }) | null = null
      let målZoom: number | null = null
      let brukerZoomer = false
      const følgZoom = følgZoomRef.current
      if (følgZoom.følg !== valg.følg) {
        følgZoom.følg = valg.følg ?? null
        følgZoom.tillegg = 0
      }
      const vedZoomStart = (e: { originalEvent?: unknown }) => {
        if (valg.følg && e.originalEvent) brukerZoomer = true
      }
      map.on('zoomstart', vedZoomStart)
      const følgKamera = (
        fulgt: { x: number; y: number },
        fulgtSpor: Avspillingsspor | null,
        t: number,
      ) => {
        if (brukerZoomer) {
          brukerZoomer = false
          if (målZoom !== null) følgZoom.tillegg += map.getZoom() - målZoom
          utsnittNå = null
        }
        const dekket = dekketAvAvspillingen()
        const beholder = map.getContainer()
        const b = Math.max(1, beholder.clientWidth - dekket.høyre)
        const h = Math.max(1, beholder.clientHeight - dekket.topp - dekket.bunn)
        const midt = { x: beholder.clientWidth / 2, y: beholder.clientHeight / 2 }
        const offset: [number, number] = [b / 2 - midt.x, dekket.topp + h / 2 - midt.y]
        const løper = mmToSynth(fulgt.x, fulgt.y, mapData.crs)
        // Hvordan kartets mm står på skjermen nå: piksler per mm, og hvilken
        // vei i kartet som er opp.
        const p0 = map.project(løper)
        const pX = map.project(mmToSynth(fulgt.x + 1, fulgt.y, mapData.crs))
        const pY = map.project(mmToSynth(fulgt.x, fulgt.y + 1, mapData.crs))
        const a1 = { x: pX.x - p0.x, y: pX.y - p0.y }
        const a2 = { x: pY.x - p0.x, y: pY.y - p0.y }
        const det = a1.x * a2.y - a1.y * a2.x
        const skala = Math.sqrt(Math.abs(det))
        if (!(skala > 0)) return
        // Skjermens opp (0, −1) i kartets mm.
        let opp = { x: a2.x / det, y: -a1.x / det }

        const b0 = map.getBearing()
        let mål = b0
        let steg: number | null = null
        let stopp = Infinity
        const tAbs = fulgtSpor ? absolutt(fulgtSpor.punkter, t) : t
        if (valg.følgRetning !== false && fulgtSpor) {
          const plan = planFor(fulgtSpor)
          const nå = dreiningVed(plan, tAbs)
          if (nå) {
            steg = nå.i
            stopp = plan[nå.i + 1]?.fra ?? Infinity
            const til = map.project(mmToSynth(fulgt.x + nå.steg.dx, fulgt.y + nå.steg.dy, mapData.crs))
            mål = b0 + (Math.atan2(til.x - p0.x, -(til.y - p0.y)) * 180) / Math.PI
            opp = { x: nå.steg.dx, y: nå.steg.dy }
          }
        }
        const lengde = Math.hypot(opp.x, opp.y)
        if (!(lengde > 0)) return
        opp = { x: opp.x / lengde, y: opp.y / lengde }

        // Er løperen nær kanten av utsnittet, gjennom strekkene i det, eller
        // skal kartet dreies, lages et nytt.
        const nærKanten = (u: Følgeutsnitt) => {
          const dx = fulgt.x - u.midt.x
          const dy = fulgt.y - u.midt.y
          const du = dx * opp.y - dy * opp.x
          const dv = dx * opp.x + dy * opp.y
          return Math.abs(du) * u.pxPerMm > (b / 2) * FØLG_KANT || Math.abs(dv) * u.pxPerMm > (h / 2) * FØLG_KANT
        }
        const nytt =
          !utsnittNå ||
          utsnittNå.steg !== steg ||
          tAbs < utsnittNå.fra ||
          tAbs > utsnittNå.til ||
          nærKanten(utsnittNå)
        if (!nytt) return
        // Zoomet brukeren inn, er det som om kartet var så mye mindre.
        const f = 2 ** følgZoom.tillegg
        const u = fulgtSpor
          ? følgeutsnitt(fulgtSpor, tAbs, stopp, opp, b / f, h / f, {
              marg: FØLG_MARG,
              minHøydeMm: FØLG_MIN_HØYDE_MM / f,
            })
          : { fra: tAbs, til: tAbs, midt: { x: fulgt.x, y: fulgt.y }, pxPerMm: skala / f }
        utsnittNå = { ...u, pxPerMm: u.pxPerMm * f, steg }
        målZoom = map.getZoom() + Math.log2(utsnittNå.pxPerMm / skala)
        map.easeTo({
          center: mmToSynth(utsnittNå.midt.x, utsnittNå.midt.y, mapData.crs),
          zoom: målZoom,
          bearing: b0 + vinkelsteg(b0, mål),
          offset,
          duration: klokke.spiller ? FØLG_OVERGANG_MS : FØLG_OVERGANG_STOPPET_MS,
          easing: innOgUt,
        })
      }
      const tegnHoder = (t: number) => {
        const features: GeoJSON.Feature[] = []
        const hoder: { id: string; farge: string; x: number; y: number }[] = []
        for (const s of avspilling.spor) {
          if (s.punkter.length === 0) continue
          const til = absolutt(s.punkter, t)
          if (til < s.punkter[0].t) continue
          const slutt = Math.min(til, s.punkter[s.punkter.length - 1].t)
          const linjerTil = tegnetT ?? arvetT
          let fra = linjerTil === null ? s.punkter[0].t : absolutt(s.punkter, linjerTil)
          if (valg.hale !== null) fra = Math.max(fra, slutt - valg.hale)
          fra = Math.max(fra, s.punkter[0].t)
          const bit = fra < slutt ? sporutsnitt(s.punkter, fra, slutt) : sporVed(s.punkter, slutt, 0).slice(-1)
          const hode = bit.at(-1)
          if (!hode) continue
          hoder.push({ id: s.id, farge: s.farge, x: hode.x, y: hode.y })
          for (const seg of iSegmenter(bit)) {
            if (seg.length < 2) continue
            features.push({
              type: 'Feature',
              properties: { farge: s.farge, hode: true },
              geometry: { type: 'LineString', coordinates: seg.map((p) => mmToSynth(p.x, p.y, mapData.crs)) },
            })
          }
          for (const m of tidsmerker(bit, s.punkter[0].t, fra, slutt)) features.push(tidsmerke(m, s.farge))
          if (etterFart && s.fartsskala) {
            for (const fb of fartsbiter(bit, s.fartsskala)) {
              features.push({
                type: 'Feature',
                properties: { farge: fb.farge, hode: true },
                geometry: { type: 'LineString', coordinates: fb.punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs)) },
              })
            }
          }
          features.push({
            type: 'Feature',
            properties: { farge: s.farge, hode: true },
            geometry: { type: 'Point', coordinates: mmToSynth(hode.x, hode.y, mapData.crs) },
          })
        }
        const ok = settKildedata(map, 'spor-hode', { type: 'FeatureCollection', features })
        // Kameraet for løperen som følges (`følgKamera`). Ikke mens kartet
        // dreies eller zoomes (av brukeren, eller på vei til et utsnitt): en
        // flytting herfra ville avbrutt det.
        const fulgt = valg.følg ? hoder.find((h) => h.id === valg.følg) : null
        const fulgtSpor = fulgt ? avspilling.spor.find((s) => s.id === fulgt.id) : null
        if (
          fulgt &&
          !map.dragRotate.isActive() &&
          !map.touchZoomRotate.isActive() &&
          !map.isRotating() &&
          !map.isZooming()
        ) {
          følgKamera(fulgt, fulgtSpor ?? null, t)
        } else if (!fulgt) {
          utsnittNå = null
        }
        const synlige = new Set(hoder.map((h) => h.id))
        for (const [id, lapp] of lapper) {
          if (!synlige.has(id)) {
            lapp.remove()
            lapper.delete(id)
          }
        }
        for (const h of hoder) {
          const [lng, lat] = mmToSynth(h.x, h.y, mapData.crs)
          let lapp = lapper.get(h.id)
          if (!lapp) {
            const el = document.createElement('div')
            el.className = 'avspilling-lapp'
            el.textContent = korte.get(h.id) ?? ''
            el.title = fulle.get(h.id) ?? ''
            el.style.setProperty('--farge', h.farge)
            if (avspilling.onFølg) {
              // Et trykk på navnet lar kartet følge løperen, og et til slipper hen.
              el.classList.add('trykkbar')
              if (valg.følg === h.id) el.classList.add('følges')
              el.title = `${fulle.get(h.id) ?? ''} – ${valg.følg === h.id ? 'slutt å følge' : 'la kartet følge løperen'}`
              el.addEventListener('click', (e) => {
                e.stopPropagation()
                avspilling.onFølg?.(valg.følg === h.id ? null : h.id)
              })
            }
            lapp = new Marker({ element: el, anchor: 'left', offset: [10, 0], subpixelPositioning: true }).setLngLat([lng, lat]).addTo(map)
            lapper.set(h.id, lapp)
            størrelse.set(h.id, { bredde: el.offsetWidth || 30, høyde: (el.offsetHeight || 15) + 1 })
          } else {
            lapp.setLngLat([lng, lat])
          }
        }
        ordneLapper()
        return ok
      }
      // Ett bilde: linjene byttes når det er tid og forrige utgave står,
      // og biten ved løperen tegnes alltid. Mens tiden går, eller linjene er
      // på vei, går det et nytt bilde neste gang skjermen tegnes.
      //
      // Det går aldri mer enn én løkke: et bilde som kalles direkte (når
      // kartet er lastet, `vedLast`) mens et annet står i kø, avlyser det.
      // Ellers ble den ene løkka foreldreløs, og fortsatte etter at effekten
      // var ryddet med de gamle sporene — også løpere som var skjult — så de
      // blinket inn og ut mot den nye løkka. `aktiv` stopper det som likevel
      // står i kø når effekten er ryddet.
      let ramme: number | null = null
      let aktiv = true
      const bilde = () => {
        if (ramme !== null) cancelAnimationFrame(ramme)
        ramme = null
        if (!aktiv) return
        if (ventendeT !== null && map.getSource('spor') && map.isSourceLoaded('spor')) {
          tegnetT = ventendeT
          sporlagetRef.current = { t: tegnetT, felles: valg.felles, spor: avspilling.spor }
          ventendeT = null
        }
        const t = klokke.t
        if (
          ventendeT === null &&
          tegnetT !== t &&
          (!klokke.spiller || tegnetT === null || t < tegnetT || performance.now() - sistLinjer >= TEGNEPAUSE_MS)
        ) {
          tegnLinjer(t)
        }
        tegnHoder(t)
        if (klokke.spiller || ventendeT !== null) ramme = requestAnimationFrame(bilde)
      }
      const tegn = () => {
        if (!map.getSource('spor') || !map.getSource('spor-hode')) return false
        bilde()
        return true
      }
      const venter = !tegn()
      const vedLast = () => {
        tegn()
      }
      if (venter) map.once('load', vedLast)
      const av = klokke.abonner(() => {
        if (ramme === null) ramme = requestAnimationFrame(bilde)
      })
      // Drar brukeren kartet et annet sted, slippes løperen som følges.
      const vedDrag = (e: { originalEvent?: unknown }) => {
        if (valg.følg && e.originalEvent) avspilling.onFølg?.(null)
      }
      // Dreier brukeren kartet selv mens en løper følges, slås automatisk dreining av.
      const vedRoter = (e: { originalEvent?: unknown }) => {
        if (valg.følg && valg.følgRetning !== false && e.originalEvent) {
          avspilling.onFølgRetning?.(false)
        }
      }
      map.on('dragstart', vedDrag)
      map.on('rotatestart', vedRoter)
      return () => {
        aktiv = false
        av()
        map.off('dragstart', vedDrag)
        map.off('rotatestart', vedRoter)
        map.off('zoomstart', vedZoomStart)
        map.off('move', ordneLapper)
        if (ramme !== null) cancelAnimationFrame(ramme)
        if (venter) map.off('load', vedLast)
        for (const lapp of lapper.values()) lapp.remove()
        startmerke?.remove()
        settKildedata(map, 'spor-hode', { type: 'FeatureCollection', features: [] })
      }
    }

    sporlagetRef.current = null
    const data = tegnet(spor ?? [], false)
    const vedLast = () => {
      settKildedata(map, 'spor', data)
    }
    const venter = !settKildedata(map, 'spor', data)
    if (venter) map.once('load', vedLast)
    return () => {
      if (venter) map.off('load', vedLast)
    }
  }, [spor, avspilling, mapData])

  // Slås målestokken på, er elementene nye og må fylles før kartet rører seg.
  useEffect(() => {
    if (visMålestokk) oppdaterMålestokkRef.current?.()
  }, [visMålestokk, problem])

  // --- Avstand- og arealmåling: linja/flata, punktene og etikettene ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    // Mens det måles eller dobbeltklikk brukes til å avslutte, skal ikke
    // dobbeltklikk zoome kartet.
    if (målepunkter || onDobbeltklikk) map.doubleClickZoom.disable()
    else map.doubleClickZoom.enable()

    const punkter = målepunkter ?? []
    const synth = punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs))
    const erFlate = måleModus === 'flate'
    const lukketLinje = erFlate && synth.length >= 3 ? [...synth, synth[0]!] : synth

    // Bygg en gyldig GeoJSON-ring for flata: fjern doble nabopunkter (f.eks.
    // pekeren oppå siste klikk), hopp over flater med null areal, og snu ringen
    // mot klokka (RFC 7946) så geojson-vt aldri vrenger flata til et stort
    // blått flis-rektangel over kartet.
    let flateRing: [number, number][] | null = null
    if (erFlate && synth.length >= 3) {
      const ren: [number, number][] = []
      for (const c of synth) {
        const forrige = ren[ren.length - 1]
        if (!forrige || Math.hypot(c[0] - forrige[0], c[1] - forrige[1]) > 1e-11) {
          ren.push(c)
        }
      }
      if (
        ren.length >= 3 &&
        Math.hypot(ren[0]![0] - ren[ren.length - 1]![0], ren[0]![1] - ren[ren.length - 1]![1]) <=
          1e-11
      ) {
        ren.pop()
      }
      if (ren.length >= 3) {
        let areal2 = 0
        for (let i = 0; i < ren.length; i++) {
          const a = ren[i]!
          const b = ren[(i + 1) % ren.length]!
          areal2 += a[0] * b[1] - b[0] * a[1]
        }
        if (Math.abs(areal2) > 1e-14) {
          if (areal2 < 0) ren.reverse()
          flateRing = [...ren, ren[0]!]
        }
      }
    }

    const flateData: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: flateRing
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'Polygon', coordinates: [flateRing] },
            },
          ]
        : [],
    }
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        ...(lukketLinje.length > 1
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: { type: 'LineString' as const, coordinates: lukketLinje },
              },
            ]
          : []),
        ...synth.map((c) => ({
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'Point' as const, coordinates: c },
        })),
      ],
    }
    const vedLast = () => {
      settKildedata(map, 'måling-flate', flateData)
      settKildedata(map, 'måling', data)
    }
    const aOk = settKildedata(map, 'måling-flate', flateData)
    const bOk = settKildedata(map, 'måling', data)
    const venter = !(aOk && bOk)
    if (venter) map.once('load', vedLast)

    // Etiketter på kartet: i flate-modus står arealet i tyngdepunktet; i
    // linje-modus står lengden på hver etappe og ev. samlet lengde til slutt.
    interface EtikettPunkt {
      pos: [number, number]
      tekst: string
      total: boolean
      offset?: [number, number]
    }
    const etiketter: EtikettPunkt[] = []
    if (erFlate) {
      if (punkter.length >= 3) {
        const midtMm = arealMidtpunkt(punkter)
        if (midtMm) {
          etiketter.push({
            pos: mmToSynth(midtMm.x, midtMm.y, mapData.crs),
            tekst: måleTotalEtikett ?? formaterAreal(arealMm(punkter, mapData.crs)),
            total: true,
          })
        }
      }
    } else {
      const { etapper } = måling(punkter, mapData.crs)
      if (etapper.length === 1 && måleTotalEtikett) {
        const a = synth[0]!
        const b = synth[1]!
        etiketter.push({
          pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
          tekst: måleTotalEtikett,
          total: true,
        })
      } else {
        etapper.forEach((m, i) => {
          const a = synth[i]!
          const b = synth[i + 1]!
          etiketter.push({
            pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
            tekst: formaterMeter(m),
            total: false,
          })
        })
        if (etapper.length >= 2 && måleTotalEtikett) {
          etiketter.push({
            pos: synth[synth.length - 1]!,
            tekst: måleTotalEtikett,
            total: true,
            offset: [0, -20],
          })
        }
      }
    }

    const markører = måleMarkersRef.current
    while (markører.length > etiketter.length) markører.pop()!.remove()
    etiketter.forEach((et, i) => {
      let marker = markører[i]
      if (!marker) {
        const el = document.createElement('div')
        el.className = et.total ? 'måle-etikett måle-total' : 'måle-etikett'
        marker = new Marker({ element: el, offset: et.offset }).setLngLat(et.pos).addTo(map)
        markører.push(marker)
      } else {
        marker.setLngLat(et.pos)
        marker.setOffset(et.offset ?? [0, 0])
      }
      const el = marker.getElement()
      el.className = et.total ? 'måle-etikett måle-total' : 'måle-etikett'
      if (el.textContent !== et.tekst) el.textContent = et.tekst
    })

    return () => {
      if (venter) map.off('load', vedLast)
    }
  }, [målepunkter, måleModus, måleTotalEtikett, onDobbeltklikk, mapData])

  return (
    <>
      <div
        className="kart"
        ref={containerRef}
        onPointerEnter={() => (overKartRef.current = true)}
        onPointerMove={() => (overKartRef.current = true)}
        onPointerLeave={() => (overKartRef.current = false)}
      />
      {(mellomrom || panorererMedMellomrom) && (
        <div
          className="mellomrom-panorering"
          aria-hidden="true"
          onPointerEnter={() => (overKartRef.current = true)}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.button !== 1) return
            e.preventDefault()
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId)
            } catch {
              // En peker som ikke lenger er nede, kan ikke fanges.
            }
            mellomromDragRef.current = { x: e.clientX, y: e.clientY }
            setPanorererMedMellomrom(true)
          }}
          onPointerMove={(e) => {
            const d = mellomromDragRef.current
            const map = mapRef.current
            if (!d || !map) return
            map.panBy([d.x - e.clientX, d.y - e.clientY], { animate: false })
            mellomromDragRef.current = { x: e.clientX, y: e.clientY }
          }}
          onPointerUp={() => {
            mellomromDragRef.current = null
            setPanorererMedMellomrom(false)
          }}
          onPointerCancel={() => {
            mellomromDragRef.current = null
            setPanorererMedMellomrom(false)
          }}
          onWheel={(e) => {
            // Hjulet zoomer kartet som ellers, også mens mellomrom holdes.
            const map = mapRef.current
            if (!map) return
            const r = map.getCanvasContainer().getBoundingClientRect()
            const rundt = map.unproject([e.clientX - r.left, e.clientY - r.top])
            map.easeTo({ zoom: map.getZoom() - e.deltaY * 0.002, around: rundt, duration: 0 })
          }}
          data-drar={panorererMedMellomrom ? '' : undefined}
        />
      )}
      {kartmeny && onStartpunkt && (
        <div
          className="kartmeny"
          role="menu"
          style={{
            // Holdes inne i kartet når det trykkes nær kanten.
            left: Math.max(4, Math.min(kartmeny.left, (containerRef.current?.clientWidth ?? Infinity) - 230)),
            top: Math.max(4, Math.min(kartmeny.top, (containerRef.current?.clientHeight ?? Infinity) - 110)),
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            role="menuitem"
            onClick={() => {
              onStartpunkt({ x: kartmeny.x, y: kartmeny.y })
              setKartmeny(null)
            }}
          >
            Fellesstart herfra
          </button>
          {avspilling?.valg.startpunkt && (
            <button
              role="menuitem"
              onClick={() => {
                onStartpunkt(null)
                setKartmeny(null)
              }}
            >
              Fjern felles start fra punktet
            </button>
          )}
        </div>
      )}
      {dreibart && !problem && (
        <div className="kartdreining" role="group" aria-label="Drei kartet">
          <button onClick={nordOpp} aria-label="Nord opp" title="Nord opp">
            <span className="kompassnål" ref={nålRef}>
              <Navigation2 aria-hidden="true" />
            </span>
          </button>
          <button onClick={() => drei(DREIESTEG)} aria-label="Drei kartet mot klokka" title="Drei kartet mot klokka">
            <RotateCcw aria-hidden="true" />
          </button>
          <button onClick={() => drei(-DREIESTEG)} aria-label="Drei kartet med klokka" title="Drei kartet med klokka">
            <RotateCw aria-hidden="true" />
          </button>
        </div>
      )}
      {visMålestokk && !problem && (
        <div
          className={onVekslMålestokk ? 'målestokk bryter' : 'målestokk'}
          aria-label={onVekslMålestokk ? 'Målestokk — trykk for å skjule' : 'Målestokk'}
          title={onVekslMålestokk ? 'Skjul målestokken' : undefined}
          role={onVekslMålestokk ? 'button' : undefined}
          tabIndex={onVekslMålestokk ? 0 : undefined}
          onClick={onVekslMålestokk}
          onKeyDown={
            onVekslMålestokk
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onVekslMålestokk()
                  }
                }
              : undefined
          }
        >
          <span className="målestokk-tekst" ref={målestokkTekstRef} />
          <span className="målestokk-linje" ref={målestokkLinjeRef} />
        </div>
      )}
      {!visMålestokk && !problem && onVekslMålestokk && (
        <div
          className="målestokk bryter sammenlagt"
          role="button"
          tabIndex={0}
          aria-label="Vis målestokken"
          title="Vis målestokken"
          onClick={onVekslMålestokk}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onVekslMålestokk()
            }
          }}
        >
          <RulerDimensionLine aria-hidden="true" />
        </div>
      )}
      {problem && (
        <div className="midtstilt" style={{ background: 'var(--bg)' }}>
          <div className="kort">
            <h2>Kartet kan ikke vises</h2>
            <p>{problem}</p>
            <button className="primar" onClick={() => location.reload()}>
              Last appen på nytt
            </button>
          </div>
        </div>
      )}
    </>
  )
})

/**
 * Om ringen viser postkoden framfor et løypenummer: når alle postene vises,
 * og for poster utenfor løypa. Kodene står da mindre, se `KODEANDEL`.
 */
function viserKode(
  control: Control,
  sequence: ReadonlyMap<string, number | readonly number[]>,
  etiketter?: ReadonlyMap<string, string>,
): boolean {
  if (control.kind === 'start' || control.kind === 'finish') return false
  return etiketter?.get(control.id) === undefined && sequence.get(control.id) === undefined
}

function labelFor(
  control: Control,
  sequence: ReadonlyMap<string, number | readonly number[]>,
  status?: ControlStatus,
  etiketter?: ReadonlyMap<string, string>,
): string {
  if (control.kind === 'start') return ''
  if (control.kind === 'finish') return ''
  const overstyrt = etiketter?.get(control.id)
  if (overstyrt !== undefined) return overstyrt
  const n = sequence.get(control.id)
  // Vises alle poster på én gang, står postkoden ved ringen. Er den rettet i
  // felt, er det den rettede koden som skal stå — det er den som henger ute.
  if (n === undefined) return visningskode(control, status) ?? ''
  return typeof n === 'number' ? String(n) : n.join('/')
}

/**
 * Hvor mye kartet må forskyves for at valgt post skal havne midt i det
 * panelet ikke dekker.
 *
 * Panelet er et bunnpanel på en telefon og et sidekort på en større skjerm.
 * Framfor å få det fortalt, måler vi hvor det ligger: dekker det nesten hele
 * bredden, er det et bunnpanel, ellers ligger det langs en side.
 */
function panelForskyvning(container: HTMLElement): [number, number] {
  const panel = document.querySelector('.panel')
  if (!panel) return [0, 0]

  const kart = container.getBoundingClientRect()
  const p = panel.getBoundingClientRect()
  if (kart.width === 0 || kart.height === 0) return [0, 0]
  // Panelet i sidespalta ligger ved siden av kartet og dekker ingenting av det.
  if (p.left >= kart.right || p.right <= kart.left) return [0, 0]

  if (p.width > kart.width * 0.8) {
    // Bunnpanel: løft posten opp over det, men aldri mer enn at det er kart
    // igjen å se den i.
    const skjult = Math.min(p.height, kart.height * 0.7)
    return [0, -skjult / 2]
  }

  // Sidekort: skyv posten mot den siden panelet ikke er på.
  const skjult = Math.min(p.width, kart.width * 0.7)
  const påHøyre = p.left - kart.left > kart.width / 2
  return [påHøyre ? -skjult / 2 : skjult / 2, 0]
}

const INGEN_SYMBOLER: Kartsymbol[] = []
const INGEN_POSTER: Control[] = []
const INGEN_OBJEKTER: Kartobjekt[] = []
const INGEN_VALGTE: readonly string[] = []
const INGEN_STATUSER: Map<string, ControlStatus> = new Map()
const INGEN_REKKEFØLGE: ReadonlyMap<string, number> = new Map()
const INGEN_STREKK: Map<string, Leg> = new Map()
const INGEN_KOMMENTARER: Annotation[] = []
const INGEN_HANDLING = () => {}
const IDENTITET_POS = (c: Control) => c

/**
 * Linjebredden til spesialsymbolene. Hver linje har sin bredde i
 * normmillimeter som egenskap, og den ganges med det samme zoomuttrykket som
 * strekkene bruker — ett lag for alle bredder.
 */
function symbolLinjebredde(paatrykk: Paatrykk) {
  const [, , , z0, , z1] = normMmSomLinjebredde(1, paatrykk)
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    z0,
    ['*', ['get', 'bredde'], normMmTilPiksler(1, paatrykk, z0)],
    z1,
    ['*', ['get', 'bredde'], normMmTilPiksler(1, paatrykk, z1)],
  ] as unknown as number
}

/**
 * Hvilken vei en retning i kartets millimeter peker på skjermen, i grader mot
 * klokka fra høyre. Måles ved å projisere et lite steg i den retningen, så
 * eventuell dreining mellom kartfila og kartrommet blir med.
 */
function skjermretning(
  map: MapLibreMap,
  p: { x: number; y: number },
  grader: number,
  crs: OcadMapResult['crs'],
): number {
  const v = (grader * Math.PI) / 180
  const a = map.project(mmToSynth(p.x, p.y, crs))
  const b = map.project(mmToSynth(p.x + Math.cos(v), p.y + Math.sin(v), crs))
  return (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI
}

/**
 * Bygger MapLibre-stilen fra OCAD-lagene.
 *
 * Tekstlagene utelates: de krever en glyph-tjeneste over nett, og appen skal
 * virke uten dekning i skogen. Stedsnavn er ikke nødvendige for å sette ut
 * poster, og postnumrene tegnes uansett som egne markører.
 */
/** Fargen på avstandsmålingen: blå, som ikke er i bruk i kartet eller påtrykket. */
const MÅLEFARGE = '#0057d9'

function buildStyle(
  grunnlag: ReturnType<typeof kartgrunnlag>,
  paatrykk: Paatrykk,
): StyleSpecification {
  const layers: LayerSpecification[] = [
    ...grunnlag.layers,
    // Kartet utenfor utsnittet, se `kropp`. Under alt påtrykk: en post som står
    // utenfor, skal fortsatt synes.
    {
      id: 'kropp',
      type: 'fill',
      source: 'kropp',
      paint: { 'fill-color': '#ffffff', 'fill-antialias': false },
    },
    // Hvite felt dekker kartet, men ikke løypa: de ligger rett over kartlagene.
    {
      id: 'objekt-flater',
      type: 'fill',
      source: 'objekt-flater',
      // Det hvite rundt en korridor er svakere her enn på arket, så kartet
      // under synes mens korridoren legges.
      paint: { 'fill-color': '#ffffff', 'fill-opacity': ['case', ['boolean', ['get', 'svak'], false], 0.82, 1] },
    },
    {
      id: 'skisse-flater',
      type: 'fill',
      source: 'skisse-flater',
      // En korridor som tegnes, får enda svakere hvitt, så man ser kartet der
      // neste punkt skal settes.
      paint: { 'fill-color': '#ffffff', 'fill-opacity': ['case', ['boolean', ['get', 'svak'], false], 0.55, 1] },
    },
    // Nordlinjer gjennom hvite felt som slipper dem gjennom: over det hvite,
    // under løypa, som på arket.
    {
      id: 'objekt-nordlinjer',
      type: 'line',
      source: 'objekt-nordlinjer',
      paint: {
        'line-color': ['get', 'farge'],
        'line-width': symbolLinjebredde(paatrykk),
      },
      layout: { 'line-cap': 'butt' },
    },
    // Under strekkene, som på papir: linja til neste post skal ligge oppå et
    // forbudt område den går forbi, ikke forsvinne i skravuren.
    {
      id: 'symbol-flater',
      type: 'fill',
      source: 'symbol-flater',
      paint: { 'fill-color': '#b0009e', 'fill-opacity': 0.9 },
    },
    {
      id: 'symbol-linjer',
      type: 'line',
      source: 'symbol-linjer',
      paint: {
        'line-color': ['coalesce', ['get', 'farge'], '#b0009e'] as unknown as string,
        'line-width': symbolLinjebredde(paatrykk),
        'line-opacity': 0.9,
      },
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
    },
    {
      id: 'strekk',
      type: 'line',
      source: 'strekk',
      paint: {
        'line-color': '#b0009e',
        'line-width': normMmSomLinjebredde(normmål(paatrykk).strek, paatrykk),
        'line-opacity': 0.9,
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    },
    {
      id: 'merket-strekk',
      type: 'line',
      source: 'merket-strekk',
      paint: {
        'line-color': '#b0009e',
        'line-width': normMmSomLinjebredde(normmål(paatrykk).strek, paatrykk),
        'line-opacity': 0.9,
        // MapLibre måler stiplingen i linjebredder, ikke i piksler. Siden
        // bredden allerede følger kartet, holder mønsteret seg da i normens
        // mål ved enhver zoom — noe et pikselmål ikke ville gjort.
        'line-dasharray': [
          MERKET_STREK_MM / normmål(paatrykk).strek,
          MERKET_MELLOMROM_MM / normmål(paatrykk).strek,
        ],
      },
      // Butte ender: med runde ender ville hver strek i stiplinga blitt en halv
      // linjebredde lengre i hver ende, og mønsteret tettet seg igjen.
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
    },
    {
      id: 'objekt-linjer',
      type: 'line',
      source: 'objekt-linjer',
      paint: {
        'line-color': ['get', 'farge'],
        'line-width': symbolLinjebredde(paatrykk),
      },
      layout: { 'line-cap': 'butt', 'line-join': 'miter' },
    },
    {
      id: 'skisse-linjer',
      type: 'line',
      source: 'skisse-linjer',
      paint: {
        'line-color': ['get', 'farge'],
        'line-width': symbolLinjebredde(paatrykk),
      },
      layout: { 'line-cap': 'butt', 'line-join': 'miter' },
    },
    // Kanten ligger under skaftet og stikker like langt ut på hver side, med
    // samme mørke farge som pilhodet. Uten den forsvinner ravgult i lyst åpent
    // lende og i gule flater — og en kommentar ingen ser, er ingen kommentar.
    {
      id: 'piler-kant',
      type: 'line',
      source: 'piler',
      paint: {
        'line-color': KOMMENTAR_KANT,
        'line-width': PILSKAFT_KANT_PX,
        'line-opacity': ['case', ['==', ['get', 'løst'], 1], 0.35, 0.85],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    },
    {
      id: 'piler',
      type: 'line',
      source: 'piler',
      paint: {
        // Fast pikselbredde, i motsetning til strekkene: en kommentar er ikke
        // løypepåtrykk, og skal være synlig også langt ute i zoomen.
        'line-color': [
          'case',
          ['==', ['get', 'løst'], 1],
          KOMMENTAR_LØST,
          KOMMENTAR_FARGE,
        ],
        'line-width': PILSKAFT_PX,
        'line-opacity': 0.95,
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    },
    // Postringene og numrene under avspillingen, tegnet i kartet under
    // sporene (`poster-avspilling`). Ellers er de elementer over kartet.
    {
      id: 'poster-avspilling-ringer',
      type: 'line',
      source: 'poster-avspilling',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: {
        'line-color': AVSPILLING_POSTFARGE,
        'line-width': normMmSomLinjebredde(normmål(paatrykk).strek, paatrykk),
        'line-opacity': 0.7,
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    },
    {
      id: 'poster-avspilling-numre',
      type: 'symbol',
      source: 'poster-avspilling',
      filter: ['==', ['geometry-type'], 'Point'],
      layout: {
        'icon-image': ['get', 'bilde'],
        'icon-rotation-alignment': 'viewport',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: { 'icon-opacity': 0.5 },
    },
    // Loggsporene til laget: under målingen, over kartet og påtrykket. Hvit
    // kant så de synes i mørk skog, og litt gjennomsiktige så kartet under
    // fortsatt kan leses.
    {
      id: 'spor-kant',
      type: 'line',
      source: 'spor',
      filter: ['==', ['geometry-type'], 'LineString'],
      // Under avspillingen (`hode`) er sporet bak løperen bredt, i en klar
      // farge og litt gjennomsiktig, med en mørk kant på utsiden: det skal
      // skille seg tydelig fra kartet, men kartet under skal kunne leses.
      paint: {
        'line-color': ['case', ['==', ['get', 'hode'], true], SPORKANT, '#ffffff'],
        'line-width': ['case', ['==', ['get', 'hode'], true], SPOR_BREDDE + 3, 5],
        'line-opacity': ['case', ['==', ['get', 'hode'], true], SPORKANT_OPASITET, 0.7],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    },
    {
      id: 'spor-linje',
      type: 'line',
      source: 'spor',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: {
        'line-color': ['get', 'farge'],
        'line-width': ['case', ['==', ['get', 'hode'], true], SPOR_BREDDE, 3],
        'line-opacity': ['case', ['==', ['get', 'hode'], true], SPOR_OPASITET, 0.85],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    },
    // Biten ved løperen under avspillingen, tegnet for hvert bilde, med
    // samme utseende som linjene bak (se `spor-hode` i avspillingen).
    {
      id: 'spor-hode-kant',
      type: 'line',
      source: 'spor-hode',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: { 'line-color': SPORKANT, 'line-width': SPOR_BREDDE + 3, 'line-opacity': SPORKANT_OPASITET },
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
    },
    {
      id: 'spor-hode-linje',
      type: 'line',
      source: 'spor-hode',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: { 'line-color': ['get', 'farge'], 'line-width': SPOR_BREDDE, 'line-opacity': SPOR_OPASITET },
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
    },
    // Tverrstrekene hvert 15. sekund langs sporet (`tidsmerker`), i begge
    // lagene. Dreid med kartet, på tvers av sporet.
    ...(['spor', 'spor-hode'] as const).map(
      (kilde): LayerSpecification => ({
        id: `${kilde}-merke`,
        type: 'symbol',
        source: kilde,
        filter: ['==', ['get', 'merke'], true],
        layout: {
          'icon-image': TIDSMERKE_BILDE,
          'icon-rotate': ['get', 'vinkel'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: { 'icon-opacity': 0.75 },
      }),
    ),
    {
      id: 'spor-hode-ende',
      type: 'circle',
      source: 'spor-hode',
      // Tidsmerkene er også punkter: uten `merke` ble hvert merke i biten en
      // stor prikk, og når biten er hele halen (første bilde etter at valgene
      // er endret), hoppet prikken gjennom halen.
      filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'merke'], true]],
      paint: {
        'circle-radius': 8,
        'circle-color': ['get', 'farge'],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2.5,
      },
    },
    {
      id: 'spor-ende',
      type: 'circle',
      source: 'spor',
      filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'merke'], true]],
      paint: {
        'circle-radius': ['case', ['==', ['get', 'hode'], true], 8, 4],
        'circle-color': ['get', 'farge'],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': ['case', ['==', ['get', 'hode'], true], 2.5, 1.5],
      },
    },
    // Avstand- og arealmålingen ligger øverst, i en farge som ikke finnes i
    // kartet eller påtrykket, med hvit kant så den synes i både mørk skog og
    // åpent lende.
    {
      id: 'måling-flate',
      type: 'fill',
      source: 'måling-flate',
      paint: { 'fill-color': MÅLEFARGE, 'fill-opacity': 0.16 },
    },
    {
      id: 'måling-kant',
      type: 'line',
      source: 'måling',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: { 'line-color': '#ffffff', 'line-width': 6 },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    },
    {
      id: 'måling-linje',
      type: 'line',
      source: 'måling',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: {
        'line-color': MÅLEFARGE,
        'line-width': 3,
        'line-dasharray': [2, 1.5],
      },
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
    },
    {
      id: 'måling-punkt',
      type: 'circle',
      source: 'måling',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': 5,
        'circle-color': MÅLEFARGE,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    },
  ]

  return {
    version: 8,
    sources: {
      ...grunnlag.sources,
      kropp: {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      strekk: {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'symbol-linjer': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'symbol-flater': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'merket-strekk': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      piler: {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'objekt-flater': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'objekt-linjer': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'objekt-nordlinjer': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'skisse-flater': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'skisse-linjer': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'poster-avspilling': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      spor: {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'spor-hode': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'måling-flate': {
        type: 'geojson',
        tolerance: 0,
        data: { type: 'FeatureCollection', features: [] },
      },
      måling: {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
    },
    layers,
  }
}


/**
 * Nordlinjene i hvite felt som slipper dem gjennom: hele linjer der de skulle
 * stått, i kartets farge og tykkelse, se lib/nordlinjer.ts.
 */
function byggNordlinjeGeoJson(
  liste: readonly Kartobjekt[],
  gitter: Nordlinjegitter | undefined,
  crs: OcadMapResult['crs'],
  paatrykk: Paatrykk,
): GeoJSON.Feature[] {
  if (!gitter) return []
  // Kartets millimeter som normmillimeter, enheten `symbolLinjebredde` venter.
  const bredde = (gitter.bredde * paatrykk.kartmålestokk) / 1000 / meterITerreng(1, paatrykk)
  const hvite = liste.filter((o) => o.art === 'whiteout' && o.punkter.length >= 3)
  const med = hvite.filter((o) => o.nordlinjer).map((o) => nordlinjefelt(o.punkter))
  const korridorer = liste.filter((o) => o.art === 'korridor' && o.punkter.length > 0)
  if (korridorer.some((k) => k.nordlinjer)) {
    const ringer = hvittRundtKorridorer(korridorer, meterTilKartMm(STANDARD_KORRIDORBREDDE_M, paatrykk.kartmålestokk))
    if (ringer.length > 0) med.push({ ringer, kanter: ringer.slice(1) })
  }
  if (med.length === 0) return []
  // Felt som ikke slipper dem gjennom (margen og tittelfeltet i en arkmal),
  // stopper dem, så de aldri går ut over ramma.
  const uten = hvite.filter((o) => !o.nordlinjer).map((o) => nordlinjefelt(o.punkter))
  const ut: GeoJSON.Feature[] = []
  // Bare 1 tomme ut fra kartutsnittet, målt på arket.
  const utMm = (NORDLINJER_UT_MM * paatrykk.utskriftsmålestokk) / paatrykk.kartmålestokk
  for (const [p, q] of nordlinjerIFelter(med, uten, gitter, utMm)) {
    ut.push({
      type: 'Feature',
      properties: { bredde, farge: gitter.css },
      geometry: { type: 'LineString', coordinates: [mmToSynth(p.x, p.y, crs), mmToSynth(q.x, q.y, crs)] },
    })
  }
  return ut
}

function byggObjektGeoJson(
  liste: readonly Kartobjekt[],
  crs: OcadMapResult['crs'],
  paatrykk: Paatrykk,
): { flater: GeoJSON.Feature[]; linjer: GeoJSON.Feature[] } {
  const flater: GeoJSON.Feature[] = []
  const linjer: GeoJSON.Feature[] = []
  if (liste.length === 0) return { flater, linjer }
  const tilKart = (p: Punkt) => mmToSynth(p.x, p.y, crs)
  const tilKartMm = paatrykk.utskriftsmålestokk / paatrykk.kartmålestokk
  const normPerMm = paatrykk.utskriftsmålestokk / 1000 / meterITerreng(1, paatrykk)
  // Strekene står i ett kartlag; som på arket ligger fargen over fargen den
  // ligger over der (se `tegnelag`), og rekkefølgen i lista avgjør resten.
  const iRekke = liste
    .map((o, i) => ({ o, i, rang: tegnelag(o).rang }))
    .sort((a, b) => a.rang - b.rang || a.i - b.i)
    .map(({ o }) => o)
  // Korridorene er én åpning i det hvite, se lib/korridor.ts.
  const korridorer = liste.filter((o) => o.art === 'korridor' && o.punkter.length > 0)
  if (korridorer.length > 0) {
    const [ytre, ...kanter] = hvittRundtKorridorer(
      korridorer,
      meterTilKartMm(STANDARD_KORRIDORBREDDE_M, paatrykk.kartmålestokk),
    )
    const lukket = (r: Punkt[]) => [...r, r[0]!].map(tilKart)
    const fortegn = (r: Punkt[]) => r.reduce((s, a, i) => s + a.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * a.y, 0)
    if (ytre) {
      // Kanten rundt et belte går mot klokka og er et hull i det hvite. En øy
      // av hvitt midt i en sløyfe går med klokka, og er sin egen flate.
      flater.push({
        type: 'Feature',
        properties: { svak: true },
        geometry: { type: 'Polygon', coordinates: [lukket(ytre), ...kanter.filter((r) => fortegn(r) > 0).map(lukket)] },
      })
      for (const øy of kanter.filter((r) => fortegn(r) <= 0)) {
        flater.push({ type: 'Feature', properties: { svak: true }, geometry: { type: 'Polygon', coordinates: [lukket(øy)] } })
      }
    }
    // Midtlinja er bare til å gripe i her: den kommer ikke med på arket. Et
    // strøk med skrapepenselen viser den ikke; der er det åpningen som teller.
    for (const k of korridorer) {
      if (k.pensel) continue
      for (const bit of stiplet(midtlinje(k), 1.2 * tilKartMm, 1.2 * tilKartMm)) {
        if (bit.length < 2) continue
        linjer.push({
          type: 'Feature',
          properties: { bredde: 0.25 * normPerMm, farge: objektfarge('purple') },
          geometry: { type: 'LineString', coordinates: bit.map(tilKart) },
        })
      }
    }
    for (const k of korridorer) {
      const kant = k.linje
      if (kant) {
        for (const r of kanter) {
          linjer.push({
            type: 'Feature',
            properties: { bredde: Math.max(0.1, kant.bredde) * normPerMm, farge: objektfarge(k.farge ?? 'black') },
            geometry: { type: 'LineString', coordinates: lukket(r) },
          })
        }
        break
      }
    }
  }
  for (const o of iRekke) {
    if (o.art === 'korridor') continue
    if (o.art === 'whiteout' && o.punkter.length >= 3) {
      flater.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: hvitfeltRinger(o.punkter).map((r) => [...r, r[0]!].map(tilKart)),
        },
      })
      continue
    }
    const linje = o.linje ?? { slag: 'single' as const, bredde: 0.35 }
    const omrissListe = objektOmriss(o, tilKartMm)
    if (omrissListe.length === 0) continue
    const biter =
      linje.slag === 'dashed'
        ? omrissListe.flatMap((omriss) =>
            stiplet(
              omriss,
              (linje.strek ?? 2) * tilKartMm,
              (linje.mellomrom ?? 0.5) * tilKartMm,
            ),
          )
        : omrissListe
    for (const bit of biter) {
      if (bit.length < 2) continue
      linjer.push({
        type: 'Feature',
        properties: {
          bredde: Math.max(0.1, linje.bredde) * normPerMm,
          farge: objektfarge(o.farge),
        },
        geometry: { type: 'LineString', coordinates: bit.map(tilKart) },
      })
    }
  }
  return { flater, linjer }
}

/**
 * Omrissene som skal tegnes for en linje, ramme eller ellipse: ett omriss for
 * enkle/stiplede linjer, to parallelle for dobbeltlinjer.
 */
function objektOmriss(o: Kartobjekt, tilKartMm: number): Punkt[][] {
  const linje = o.linje ?? { slag: 'single' as const, bredde: 0.35 }
  const d =
    linje.slag === 'double'
      ? (Math.max(0.1, linje.bredde) + Math.max(0.1, linje.mellomrom ?? 0.5)) * tilKartMm * 0.5
      : 0

  if (o.art === 'linje' || o.art === 'whiteout') {
    if (o.punkter.length < 2) return []
    if (o.art === 'linje' && d > 0) {
      return [parallellLinje(o.punkter, d, false), parallellLinje(o.punkter, -d, false)]
    }
    return [o.punkter]
  }
  if (o.art !== 'ramme' && o.art !== 'ellipse') return []
  const [a, b] = o.punkter
  if (!a || !b) return []
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  const y0 = Math.min(a.y, b.y)
  const y1 = Math.max(a.y, b.y)

  if (o.art === 'ellipse') {
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    const rx = (x1 - x0) / 2
    const ry = (y1 - y0) / 2
    if (d > 0) {
      const ut = [ellipsePunkter(cx, cy, rx + d, ry + d)]
      if (rx > d && ry > d) ut.push(ellipsePunkter(cx, cy, rx - d, ry - d))
      return ut
    }
    return [ellipsePunkter(cx, cy, rx, ry)]
  }

  const r = (linje.hjørne ?? 0) * tilKartMm
  if (d > 0) {
    const ut = [avrundetRektangel(x0 - d, y0 - d, x1 + d, y1 + d, r > 0 ? r + d : 0)]
    if (x1 - x0 > 2 * d && y1 - y0 > 2 * d) {
      ut.push(avrundetRektangel(x0 + d, y0 + d, x1 - d, y1 - d, Math.max(0, r - d)))
    }
    return ut
  }
  return [avrundetRektangel(x0, y0, x1, y1, r)]
}

/** En linje delt i streker med mellomrom, målt i kartets millimeter. */
function stiplet(punkter: Punkt[], strek: number, mellomrom: number): Punkt[][] {
  const lengde = banelengde(punkter)
  if (strek <= 0 || mellomrom <= 0 || lengde / (strek + mellomrom) > 2000) {
    return [punkter]
  }
  const ut: Punkt[][] = []
  for (let d = 0; d < lengde; d += strek + mellomrom) {
    ut.push(utsnitt(punkter, d, Math.min(lengde, d + strek)))
  }
  return ut
}

/** Øvre venstre hjørne, bredde og høyde i kartets millimeter. */
function objektboks(
  o: Kartobjekt,
  ark?: Beskrivelsesark,
): { x: number; y: number; b: number; h: number } | null {
  const [a, b] = o.punkter
  if (!a || !b) return null
  if (o.art === 'beskrivelse') {
    if (!ark) return null
    const rute = Math.hypot(b.x - a.x, b.y - a.y)
    return { x: a.x, y: a.y, b: rute * ark.kolonner, h: rute * ark.rader }
  }
  return {
    x: Math.min(a.x, b.x),
    y: Math.max(a.y, b.y),
    b: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  }
}

function objektHtml(
  o: Kartobjekt,
  boks: { b: number; h: number },
  ark: Beskrivelsesark | undefined,
  tilKartMm: number,
  tekstmakro?: (tekst: string) => string,
): string {
  const fyll = 'width="100%" height="100%" style="display:block"'
  if (o.art === 'beskrivelse') {
    return ark ? ark.svg.replace('<svg ', `<svg ${fyll} `) : ''
  }
  if (o.art === 'bilde' && o.godkjenningsmerke) {
    const merke = finnMerke(o.godkjenningsmerke)
    if (merke) {
      // Som på arket: året fra Kartopplysninger. Er kartet ikke merket som
      // godkjent, kommer merket ikke på arket; her står det svakt, så det
      // fortsatt kan velges og flyttes.
      const godkjent = tekstmakro ? tekstmakro('$(MapApproved)') !== '' : true
      const år = tekstmakro ? tekstmakro('$(MapApprovedYear)') : ''
      const tittel = godkjent ? '' : ' title="Kommer ikke på arket: kartet er ikke merket som godkjent i Kartopplysninger"'
      return `<img alt=""${tittel} draggable="false" src="data:image/svg+xml;base64,${svgData(merkeSvg(merke, år))}" style="width:100%;height:100%;display:block${godkjent ? '' : ';opacity:0.3'}"/>`
    }
  }
  if (o.art === 'bilde') {
    if (!o.bilde) return ''
    return `<img alt="" draggable="false" src="data:${bildetype(o.bilde.format)};base64,${o.bilde.data}" style="width:100%;height:100%;display:block"/>`
  }
  // Tekst: ti enheter per millimeter, så skriftstørrelsen kan settes i de
  // samme målene som boksen.
  const vistTekst = tekstmakro ? tekstmakro(o.tekst ?? '') : (o.tekst ?? '')
  const linjer = vistTekst.split(/\r?\n/)
  const b = boks.b * 10
  const h = boks.h * 10
  const lengst = Math.max(1, ...linjer.map((l) => l.length))
  // Sifferhøyden er omtrent 0,72 av skriftstørrelsen. Uten oppgitt høyde
  // fylles boksen, slik eldre Purple Pen-filer er ment.
  const størrelse = o.skrift?.høyde
    ? tekstIBoksen((o.skrift.høyde * tilKartMm * 10) / 0.72, h, linjer.length, o.tekst ?? '')
    : Math.min(h / linjer.length / 1.2, b / (lengst * 0.58))
  const rader = linjer
    .map(
      (l, i) =>
        `<tspan x="0" y="${(størrelse * (0.85 + i * 1.2)).toFixed(1)}">${escapeHtml(l)}</tspan>`,
    )
    .join('')
  // Hvit bunn, regnet ut på samme måte som i PDF-en (lib/trykk/loypeTegner.ts).
  const vidde = o.hvitBunn
    ? Math.max(0, ...linjer.map((l) => tekstbredde(l, Boolean(o.skrift?.fet)))) * størrelse
    : 0
  const luft = 0.8 * tilKartMm * 10
  const bunn =
    vidde > 0
      ? `<rect x="${(-luft).toFixed(1)}" y="${(størrelse * 0.05 - luft).toFixed(1)}" ` +
        `width="${(vidde + 2 * luft).toFixed(1)}" ` +
        `height="${(størrelse * ((linjer.length - 1) * 1.2 + 1.05) + 2 * luft).toFixed(1)}" fill="#fff"/>`
      : ''
  return (
    `<svg ${fyll} viewBox="0 0 ${b.toFixed(1)} ${h.toFixed(1)}" preserveAspectRatio="xMinYMin meet" overflow="visible">` +
    bunn +
    `<text font-size="${størrelse.toFixed(1)}" font-family="${escapeHtml(o.skrift?.navn ?? 'Arial')}, Arial, sans-serif" ` +
    `font-weight="${o.skrift?.fet ? 700 : 400}" font-style="${o.skrift?.kursiv ? 'italic' : 'normal'}" ` +
    `fill="${objektfarge(o.farge)}">${rader}</text></svg>`
  )
}

function escapeHtml(tekst: string): string {
  return tekst
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
