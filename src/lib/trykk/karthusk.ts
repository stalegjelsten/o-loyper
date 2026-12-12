/**
 * Karthusk: løypa delt i ett lite kartutsnitt per strekk, lagt i et rutenett
 * på arket. Arket klippes i biter, og bit for bit henges ut — løperen ser på
 * biten, husker veien til neste post, og løper dit uten kart.
 *
 * Her regnes bare det ut: strekkene, målestokken som får alle til å passe,
 * og sidene utskriftsmotoren tegner (`Sidevalg`, én per rute) sammen med
 * arket (`Samleark`). Selve tegningen er den vanlige løypetegningen, med
 * `strekk` og `rute` i valgene.
 */
import { harGafling, variantLøype } from '../gafling'
import { meterTilKartMm } from '../korridor'
import { kartfaste, objekterIVisningen } from '../layoutverktoy'
import { legNøkkel, legOppslag } from '../legs'
import { delvisning } from '../loypedeler'
import { erPoengløype } from '../etikett'
import type { Control, EventData, Kartobjekt } from '../types'
import type { Sidevalg } from './loypePdf'
import type { Samleark } from './utskriftsvalg'

interface Punkt {
  x: number
  y: number
}

export interface Karthuskvalg {
  ark: 'a4' | 'a3'
  liggende: boolean
  kolonner: number
  rader: number
  /** Målestokken alle rutene skrives ut i, eller `null` for den som får det lengste strekket til å passe. */
  målestokk: number | null
  /** «3 – 4» i hjørnet av hver rute. */
  merke: boolean
  /** En tynn strek rundt hver rute, til å klippe etter. */
  kant: boolean
  /**
   * Kartet synes bare i en åpning rundt strekket, formet som en ellipse, og
   * resten av biten er hvit, så arket ikke bruker mer toner enn det må. Dette
   * er den minste bredden på midten, i meter i terrenget; et langt strekk
   * får en bredere åpning (`beltebredde`). `null` viser kartet i hele biten.
   */
  belte: number | null
  /** Egen bredde på åpningen for enkelte strekk, i meter, etter `Huskestrekk.nøkkel`. */
  perStrekk?: Record<string, number>
}

export const STANDARD_KARTHUSK: Karthuskvalg = {
  ark: 'a4',
  liggende: false,
  kolonner: 3,
  rader: 4,
  målestokk: null,
  merke: true,
  kant: true,
  belte: 300,
}

/** Hvor bred åpningen rundt et strekk er på midten, målt mot lengden på strekket. */
export const BELTEANDEL = 0.6
/** Hvor bred åpningen er ved postene, målt mot bredden på midten. */
export const BELTEENDE = 0.6
const MINSTE_BELTE_M = 100
const STØRSTE_BELTE_M = 1500

/** Lufta fra postene til kanten av ruta, i millimeter på arket: ringen og nummeret skal med. */
export const KARTHUSK_LUFT_MM = 10

const heltall = (v: unknown, min: number, maks: number, standard: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(maks, Math.max(min, Math.round(v))) : standard

/** Valgene med gyldige verdier. */
export function rensKarthusk(v: unknown): Karthuskvalg {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const perStrekk: Record<string, number> = {}
  if (o.belte !== null && o.perStrekk && typeof o.perStrekk === 'object') {
    for (const [nøkkel, b] of Object.entries(o.perStrekk as Record<string, unknown>)) {
      if (typeof b === 'number' && Number.isFinite(b)) {
        perStrekk[nøkkel] = Math.min(STØRSTE_BELTE_M, Math.max(MINSTE_BELTE_M, Math.round(b)))
      }
    }
  }
  return {
    ark: o.ark === 'a3' ? 'a3' : 'a4',
    liggende: o.liggende === true,
    kolonner: heltall(o.kolonner, 1, 6, STANDARD_KARTHUSK.kolonner),
    rader: heltall(o.rader, 1, 8, STANDARD_KARTHUSK.rader),
    målestokk: typeof o.målestokk === 'number' && o.målestokk >= 500 && o.målestokk <= 50000 ? Math.round(o.målestokk) : null,
    merke: o.merke !== false,
    kant: o.kant !== false,
    belte: o.belte === null ? null : heltall(o.belte, MINSTE_BELTE_M, 800, STANDARD_KARTHUSK.belte!),
    ...(Object.keys(perStrekk).length > 0 ? { perStrekk } : {}),
  }
}

/** Arket og rutenettet valgene gir. */
export function karthuskark(valg: Karthuskvalg): Samleark {
  const [kort, lang] = valg.ark === 'a3' ? [297, 420] : [210, 297]
  return {
    bredde: valg.liggende ? lang : kort,
    høyde: valg.liggende ? kort : lang,
    kolonner: valg.kolonner,
    rader: valg.rader,
  }
}

/** Størrelsen på én rute, i millimeter. */
export function karthuskrute(valg: Karthuskvalg): { bredde: number; høyde: number } {
  const ark = karthuskark(valg)
  return { bredde: ark.bredde / ark.kolonner, høyde: ark.høyde / ark.rader }
}

/** Ett strekk i karthusken: fra en post til den neste, med det strekket går innom. */
export interface Huskestrekk {
  /** Plassen til første og siste post blant postene løypetegneren tegner. */
  fra: number
  til: number
  /** «3 – 4», «Start – 1», «7 – Mål». */
  navn: string
  /** Postene i hver ende, til valg som gjelder ett strekk. */
  nøkkel: string
  /** Postene og knekkene strekket går gjennom, i kartets millimeter. */
  punkter: Punkt[]
}

/** Poster et strekk går fra og til. Kryssingspunkter og kartutdeling ligger på strekket. */
const erPost = (c: Control) => c.kind !== 'crossing-point' && c.kind !== 'map-issue'

/**
 * Strekkene i løypa, i rekkefølge. Tom for en poengløype, og for en gaflet
 * løype uten valgt variant: de har ingen bestemt rekkefølge.
 */
export function huskestrekk(event: EventData, løypeId: string | null, variant?: string | null): Huskestrekk[] {
  const løype = løypeId === null ? undefined : event.courses.find((c) => c.id === løypeId)
  if (!løype || erPoengløype(løype)) return []
  const gaflet = harGafling(løype)
  if (gaflet && !variant) return []
  // Postene slik løypetegneren tegner dem (`tegnLøype`), så plassene stemmer.
  const effektiv = gaflet && variant ? variantLøype(event, løype, variant, { påKart: true }) : løype
  const poster = delvisning(event, effektiv, undefined).poster
  const legs = legOppslag(event.legs ?? [], løype.id)
  let nr = 0
  const navn = poster.map((c) => {
    if (c.kind === 'start') return 'Start'
    if (c.kind === 'finish') return 'Mål'
    if (c.kind === 'map-exchange') return 'Kartbytte'
    if (c.kind === 'normal') return String(++nr)
    return ''
  })
  const ut: Huskestrekk[] = []
  let fra = poster.findIndex(erPost)
  if (fra < 0) return []
  for (let i = fra + 1; i < poster.length; i++) {
    if (!erPost(poster[i]!)) continue
    const punkter: Punkt[] = []
    for (let k = fra; k <= i; k++) {
      const c = poster[k]!
      if (k > fra) punkter.push(...(legs.get(legNøkkel(poster[k - 1]!.id, c.id))?.bends ?? []))
      punkter.push({ x: c.x, y: c.y })
    }
    ut.push({ fra, til: i, navn: `${navn[fra]} – ${navn[i]}`, nøkkel: `${poster[fra]!.id}>${poster[i]!.id}`, punkter })
    fra = i
  }
  return ut
}

function boks(punkter: readonly Punkt[]) {
  return {
    minX: Math.min(...punkter.map((p) => p.x)),
    minY: Math.min(...punkter.map((p) => p.y)),
    maxX: Math.max(...punkter.map((p) => p.x)),
    maxY: Math.max(...punkter.map((p) => p.y)),
  }
}

/** Avstanden fra punktet til banen. */
function avstandTilBane(p: Punkt, bane: readonly Punkt[]): number {
  let minst = Infinity
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const b = bane[i]!
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2)) : 0
    minst = Math.min(minst, Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))))
  }
  return minst
}

function lengde(bane: readonly Punkt[]): number {
  return bane.slice(1).reduce((sum, q, i) => sum + Math.hypot(q.x - bane[i]!.x, q.y - bane[i]!.y), 0)
}

/**
 * Bredden på åpningen rundt strekket på midten, i meter: strekkets egen, eller
 * den felles minstebredden — og mer for et langt strekk, så åpningen holder
 * formen. 0 når kartet synes i hele biten.
 */
export function beltebredde(valg: Karthuskvalg, s: Huskestrekk, kartmålestokk: number): number {
  if (valg.belte === null) return 0
  const egen = valg.perStrekk?.[s.nøkkel]
  if (egen !== undefined) return egen
  const meter = (lengde(s.punkter) * kartmålestokk) / 1000
  return Math.round(Math.min(STØRSTE_BELTE_M, Math.max(valg.belte, BELTEANDEL * meter)) / 10) * 10
}

/**
 * Åpningen rundt strekket som en korridor: punkter jevnt langs strekket, med
 * bredden størst på midten og smalere ved postene, så den blir som en
 * ellipse. `bredde` er bredden på midten, i kartets millimeter.
 */
export function ellipsebelte(bane: readonly Punkt[], bredde: number): { punkter: Punkt[]; bredder: number[] } {
  const hele = lengde(bane)
  if (hele <= 0) return { punkter: [bane[0]!], bredder: [bredde] }
  const n = 16
  const punkter: Punkt[] = []
  const bredder: number[] = []
  let i = 1
  let før = 0
  for (let k = 0; k <= n; k++) {
    const t = k / n
    const mål = t * hele
    while (i < bane.length - 1 && før + Math.hypot(bane[i]!.x - bane[i - 1]!.x, bane[i]!.y - bane[i - 1]!.y) < mål) {
      før += Math.hypot(bane[i]!.x - bane[i - 1]!.x, bane[i]!.y - bane[i - 1]!.y)
      i++
    }
    const a = bane[i - 1]!
    const b = bane[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    const u = l > 0 ? Math.min(1, (mål - før) / l) : 0
    punkter.push({ x: a.x + u * (b.x - a.x), y: a.y + u * (b.y - a.y) })
    bredder.push(bredde * (BELTEENDE + (1 - BELTEENDE) * Math.sin(Math.PI * t)))
  }
  return { punkter, bredder }
}

/** Om strekket får plass i ruta i denne målestokken, med luft rundt postene. */
export function passerIRuta(
  s: Huskestrekk,
  rute: { bredde: number; høyde: number },
  kartmålestokk: number,
  målestokk: number,
): boolean {
  const b = boks(s.punkter)
  const f = kartmålestokk / målestokk
  return (
    (b.maxX - b.minX) * f + 2 * KARTHUSK_LUFT_MM <= rute.bredde + 1e-6 &&
    (b.maxY - b.minY) * f + 2 * KARTHUSK_LUFT_MM <= rute.høyde + 1e-6
  )
}

/**
 * Den største målestokken der alle strekkene får plass i hver sin rute, rundet
 * til nærmeste 500 — men aldri større enn `størst`, målestokken løypa ellers
 * skrives ut i: korte strekk skal ikke blåses opp.
 */
export function karthuskmålestokk(
  strekk: readonly Huskestrekk[],
  rute: { bredde: number; høyde: number },
  kartmålestokk: number,
  størst: number,
): number {
  const plassB = Math.max(1, rute.bredde - 2 * KARTHUSK_LUFT_MM)
  const plassH = Math.max(1, rute.høyde - 2 * KARTHUSK_LUFT_MM)
  let trengs = 0
  for (const s of strekk) {
    const b = boks(s.punkter)
    trengs = Math.max(trengs, ((b.maxX - b.minX) / plassB) * kartmålestokk, ((b.maxY - b.minY) / plassH) * kartmålestokk)
  }
  return Math.max(størst, Math.ceil(trengs / 500 - 1e-9) * 500)
}

export interface Karthusk {
  ark: Samleark
  /** Én side per strekk, i rekkefølge: de fyller rutene fra venstre mot høyre, ovenfra og ned. */
  sider: Sidevalg[]
  strekk: Huskestrekk[]
  målestokk: number
  /** Strekkene som er for lange for ruta i den valgte målestokken. */
  forLange: string[]
}

/**
 * Karthusken for løypa i `side`: arket, og én side per strekk. `side` er
 * løypa slik den ellers skrives ut (trykk, kartinnhold, farger); arket,
 * utsnittet og layouten på arket gjelder ikke her.
 */
export function karthusk(side: Sidevalg, valg: Karthuskvalg): Karthusk {
  const ark = karthuskark(valg)
  const rute = karthuskrute(valg)
  const strekk = huskestrekk(side.event, side.løypeId, side.variant)
  const kartmålestokk = side.paatrykk.kartmålestokk
  const målestokk =
    valg.målestokk ?? karthuskmålestokk(strekk, rute, kartmålestokk, side.paatrykk.utskriftsmålestokk)
  const f = kartmålestokk / målestokk
  // Bare det som ligger på kartet, er med: korridorer og hvite felt over
  // terreng. Tittel, rammer og postbeskrivelse hører til det vanlige arket.
  const alle = objekterIVisningen(side.event.objekter, side.løypeId, undefined)
  const fast = kartfaste(alle, side.løypeId)
  const påKartet = alle.filter((o) => fast.has(o.id))
  const { rotasjon: _r, sirkel: _s, speilet: _sp, del: _d, ...felles } = side
  const sider = strekk.map((s): Sidevalg => {
    const b = boks(s.punkter)
    const midt = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
    // Kartet synes bare i en åpning rundt strekket: en korridor, som alt gjør
    // resten av arket hvitt.
    const belte = valg.belte !== null ? meterTilKartMm(beltebredde(valg, s, kartmålestokk), kartmålestokk) : null
    const korridor: Kartobjekt[] =
      belte !== null ? [{ id: 'karthusk-belte', art: 'korridor', ...ellipsebelte(s.punkter, belte), kantet: true }] : []
    // Påtrykk som ligger utenfor beltet (forbudte områder, drikke …), ville
    // stått alene på det hvite.
    const symboler =
      belte !== null
        ? (side.event.symboler ?? []).filter((y) => y.punkter.some((q) => avstandTilBane(q, s.punkter) <= belte / 2))
        : side.event.symboler
    return {
      ...felles,
      event: { ...side.event, objekter: [...påKartet, ...korridor], ...(symboler ? { symboler } : {}) },
      paatrykk: { ...side.paatrykk, utskriftsmålestokk: målestokk },
      utsnitt: {
        minX: midt.x - rute.bredde / f / 2,
        minY: midt.y - rute.høyde / f / 2,
        maxX: midt.x + rute.bredde / f / 2,
        maxY: midt.y + rute.høyde / f / 2,
      },
      papir: rute,
      strekk: { fra: s.fra, til: s.til },
      rute: { ...(valg.merke ? { merke: s.navn } : {}), ...(valg.kant ? { kant: true } : {}) },
    }
  })
  return {
    ark,
    sider,
    strekk,
    målestokk,
    forLange: strekk.filter((s) => !passerIRuta(s, rute, kartmålestokk, målestokk)).map((s) => s.navn),
  }
}
