/**
 * Postforslag i en engangsløype på eget kart (lib/engangsloype.ts): hvor
 * postene trolig sto, ut fra GPS-sporet og stemplingene fra Eventor, så
 * løypeleggeren slipper å sette hver post selv og bare retter dem som bommer.
 *
 * Stemplingsmerkene (lib/stemplingsmerker.ts) står der sporet var på
 * stemplingstiden. En post står sjelden akkurat der: GPS-en henger etter, og
 * klokkene går ikke helt likt. Løpere bremser ved posten, så forslaget for en
 * vanlig post er det roligste punktet på sporet like rundt stemplingstiden
 * (`VINDU_MS` hver vei), med et lite påslag for hvert sekund unna. Er sporet
 * for glissent der, blir forslaget merket. Start og mål står på merket, og
 * på sporets ende når de er like utenfor (`stemplingsposisjon`).
 *
 * En post løperen var innom flere ganger (samme kode), blir én post midt
 * mellom besøkene, og står flere ganger i løypa.
 *
 * Postbeskrivelsen kommer fra løpet når kartarkivet har sendt den med
 * stemplingene (lest fra beskrivelsesarket); ellers fra kartet der posten
 * havner, som når posten settes for hånd (`foreslaBeskrivelse`). Med
 * beskrivelsen fra løpet flyttes posten til detaljen den sier, når kartet
 * har én slik nær forslaget (lib/postdetalj.ts).
 *
 * Modulen er ren.
 */
import type { Engangssporpunkt, Stemplinger } from './engangsloype.ts'
import {
  leggTilPost,
  nyLøype,
  settBeskrivelse,
  settInnILøype,
  settKode,
  flyttPost,
  type Løypeutkast,
} from './loypelegging.ts'
import { normalKode } from './postregister.ts'
import { posisjonVed, stemplingsposisjon } from './stemplingsmerker.ts'
import type { ControlKind, DescriptionEntry, Punkt } from './types.ts'

/** Så langt fra stemplingstiden det roligste punktet letes etter. */
export const VINDU_MS = 15_000
/** Hvor mye ett sekund unna stemplingstiden teller, i meter per sekund. */
const PÅSLAG_PER_SEK = 0.02
/** Farten i et punkt måles over så lang tid hver vei. */
const FARTSSPENN_MS = 3_000
/** Færre punkter enn dette i vinduet: forslaget står på merket. */
const MIN_PUNKTER = 5

export interface Postforslag {
  art: 's' | 'p' | 'm'
  /** Koden fra Eventor; tom når den ikke er kjent. */
  kode: string
  lat: number
  lon: number
  /** Hvor mange stemplinger forslaget bygger på (flere for en post løperen var innom flere ganger). */
  besøk: number
  /** Postbeskrivelsen fra løpet, når den fulgte med stemplingene. */
  beskrivelse?: DescriptionEntry[]
  /** Der sporet var på stemplingstidene (merkene), for en vanlig post. */
  merker?: { lat: number; lon: number }[]
}

export interface Postforslagene {
  forslag: Postforslag[]
  /** Løypa: forslagene i stemplingsrekkefølgen, som indekser i `forslag`. */
  rekkefølge: number[]
  /** Stemplinger som havnet utenfor sporet og ikke ga noe forslag. */
  utenfor: number
}

const RAD = Math.PI / 180

/** Meter mellom to punkter, flatt: godt nok over noen titalls meter. */
function meter(a: Engangssporpunkt, b: Engangssporpunkt): number {
  const dy = (b[0] - a[0]) * 111_320
  const dx = (b[1] - a[1]) * 111_320 * Math.cos(((a[0] + b[0]) / 2) * RAD)
  return Math.hypot(dx, dy)
}

/** Første indeks med tid ≥ t. */
function førsteFra(spor: readonly Engangssporpunkt[], t: number): number {
  let lo = 0
  let hi = spor.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (spor[m]![2] < t) lo = m + 1
    else hi = m
  }
  return lo
}

/** Farten (m/s) i punkt `i`, målt over `FARTSSPENN_MS` hver vei. */
function fart(spor: readonly Engangssporpunkt[], i: number): number {
  const t = spor[i]![2]
  let a = i
  while (a > 0 && t - spor[a]![2] < FARTSSPENN_MS) a--
  let b = i
  while (b < spor.length - 1 && spor[b]![2] - t < FARTSSPENN_MS) b++
  const dt = (spor[b]![2] - spor[a]![2]) / 1000
  return dt > 0 ? meter(spor[a]!, spor[b]!) / dt : Infinity
}

/**
 * Der posten trolig sto for en stempling på tiden `t` (ms, med klokkeavviket
 * lagt til): det roligste punktet i vinduet rundt, ellers punktet på tiden.
 * `null` når tiden er utenfor sporet.
 */
export function postposisjon(
  spor: readonly Engangssporpunkt[],
  t: number,
  roligst = true,
): { lat: number; lon: number } | null {
  const her = posisjonVed(spor, t)
  if (!her || !roligst) return her
  const fra = førsteFra(spor, t - VINDU_MS)
  const til = førsteFra(spor, t + VINDU_MS + 1)
  if (til - fra < MIN_PUNKTER) return her
  let best = -1
  let bestPoeng = Infinity
  for (let i = fra; i < til; i++) {
    const poeng = fart(spor, i) + (PÅSLAG_PER_SEK * Math.abs(spor[i]![2] - t)) / 1000
    if (poeng < bestPoeng) {
      best = i
      bestPoeng = poeng
    }
  }
  if (best < 0) return her
  return { lat: spor[best]![0], lon: spor[best]![1] }
}

/** Forslagene for stemplingene med klokkeavviket `avvik` (sekunder). */
export function postforslag(
  spor: readonly Engangssporpunkt[],
  stemplinger: Stemplinger,
  avvik: number,
): Postforslagene {
  const forslag: Postforslag[] = []
  const rekkefølge: number[] = []
  const perKode = new Map<string, number>()
  let utenfor = 0
  for (const p of stemplinger.poster) {
    const t = p.t + avvik * 1000
    const pos = p.art === 'p' ? postposisjon(spor, t) : stemplingsposisjon(spor, t, p.art)
    const merke = p.art === 'p' ? posisjonVed(spor, t) : null
    if (!pos) {
      utenfor++
      continue
    }
    const kode = p.art === 'p' ? (normalKode(p.kode) ?? '') : ''
    const før = kode ? perKode.get(kode) : undefined
    if (før !== undefined) {
      // Snittet av besøkene.
      const f = forslag[før]!
      const n = f.besøk + 1
      forslag[før] = {
        ...f,
        lat: f.lat + (pos.lat - f.lat) / n,
        lon: f.lon + (pos.lon - f.lon) / n,
        besøk: n,
        ...(!f.beskrivelse && p.beskrivelse ? { beskrivelse: p.beskrivelse } : {}),
        ...(merke ? { merker: [...(f.merker ?? []), merke] } : {}),
      }
      rekkefølge.push(før)
      continue
    }
    if (kode) perKode.set(kode, forslag.length)
    rekkefølge.push(forslag.length)
    forslag.push({
      art: p.art,
      kode,
      ...pos,
      besøk: 1,
      ...(p.beskrivelse ? { beskrivelse: p.beskrivelse } : {}),
      ...(merke ? { merker: [merke] } : {}),
    })
  }
  return { forslag, rekkefølge, utenfor }
}

/** Et forslag i kartkoordinater. */
export type Kartforslag = Omit<Postforslag, 'lat' | 'lon' | 'merker'> &
  Punkt & {
    /** Merkene i kartkoordinater. */
    merker?: Punkt[]
  }

export interface LagtePoster {
  utkast: Løypeutkast
  /** Løypa postene ble satt inn i, eller `null` når løypene sto som de var. */
  løypeId: string | null
  nye: number
  flyttet: number
  /** Poster som fikk beskrivelsen fra løpet. */
  fraLøpet: number
  /** Poster som ble flyttet til detaljen beskrivelsen fra løpet sier (lib/postdetalj.ts). */
  påDetaljen: number
}

const ART: Record<Postforslag['art'], ControlKind> = { s: 'start', p: 'normal', m: 'finish' }

/**
 * Setter forslagene i kartet. En post som finnes fra før (samme kode, eller
 * den eneste starten eller det eneste målet), flyttes dit forslaget er, så et
 * nytt trykk etter at klokkeavviket er rettet flytter postene i stedet for å
 * lage nye. Har ingen løype vanlige poster ennå, settes postene inn i løypa
 * `løypeId` (eller en ny) i stemplingsrekkefølgen; ellers står løypene urørt.
 */
export function leggPosterFraForslag(
  utkast: Løypeutkast,
  forslag: readonly Kartforslag[],
  rekkefølge: readonly number[],
  løypeId: string | null,
  /** Beskrivelsen kartet foreslår i et punkt, for OCAD- og OMAP-kart. */
  fraKartet?: (p: Punkt) => DescriptionEntry[] | undefined,
  /**
   * Detaljen i kartet beskrivelsen fra løpet sier posten står på, nær forslaget
   * eller merkene (`finnDetaljen`); det første punktet er forslaget.
   */
  tilDetaljen?: (ankere: Punkt[], beskrivelse: DescriptionEntry[]) => Punkt | null,
): LagtePoster {
  let u = utkast
  let nye = 0
  let flyttet = 0
  let fraLøpet = 0
  let påDetaljen = 0
  const ider: string[] = []
  /**
   * Beskrivelsen fra løpet går alltid inn. Fra kartet bare på en post uten
   * beskrivelse, så det løypeleggeren har skrevet, står.
   */
  const beskriv = (id: string, f: Kartforslag) => {
    if (f.art !== 'p') return
    if (f.beskrivelse) {
      u = settBeskrivelse(u, id, f.beskrivelse)
      fraLøpet++
      return
    }
    const c = u.event.controls.find((k) => k.id === id)
    if (c && c.descriptions.length > 0) return
    const fra = fraKartet?.({ x: f.x, y: f.y })
    if (fra && fra.length > 0) u = settBeskrivelse(u, id, fra)
  }
  for (const f0 of forslag) {
    let f = f0
    if (f.art === 'p' && f.beskrivelse && tilDetaljen) {
      const på = tilDetaljen([{ x: f.x, y: f.y }, ...(f.merker ?? [])], f.beskrivelse)
      if (på) {
        f = { ...f, x: på.x, y: på.y }
        påDetaljen++
      }
    }
    const kind = ART[f.art]
    const like = u.event.controls.filter((c) =>
      kind === 'normal' ? f.kode !== '' && c.kind === 'normal' && normalKode(c.code) === f.kode : c.kind === kind,
    )
    const finnes = kind === 'normal' ? like[0] : like.length === 1 ? like[0] : undefined
    if (finnes) {
      if (finnes.x !== f.x || finnes.y !== f.y) {
        u = flyttPost(u, finnes.id, { x: f.x, y: f.y })
        flyttet++
      }
      beskriv(finnes.id, f)
      ider.push(finnes.id)
      continue
    }
    const ny = leggTilPost(u, kind, { x: f.x, y: f.y })
    u = f.kode && kind === 'normal' ? settKode(ny.utkast, ny.id, f.kode) : ny.utkast
    beskriv(ny.id, f)
    ider.push(ny.id)
    nye++
  }

  const harPoster = u.event.courses.some((l) =>
    l.controlIds.some((id) => u.event.controls.find((c) => c.id === id)?.kind === 'normal'),
  )
  if (harPoster || rekkefølge.length === 0) return { utkast: u, løypeId: null, nye, flyttet, fraLøpet, påDetaljen }
  let id = løypeId && u.event.courses.some((l) => l.id === løypeId) ? løypeId : null
  if (!id) {
    const ny = nyLøype(u, 'Fra stemplingene')
    u = ny.utkast
    id = ny.id
  }
  for (const i of rekkefølge) u = settInnILøype(u, id, ider[i]!)
  return { utkast: u, løypeId: id, nye, flyttet, fraLøpet, påDetaljen }
}
