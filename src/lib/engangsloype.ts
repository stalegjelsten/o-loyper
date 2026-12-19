/**
 * Engangsløyper: en løype lagt på et kart fra kartarkivet, bestilt av et
 * kartarkiv utenfor appen og sendt dit med en gang.
 *
 * Kartarkivet ber om en med tjenestenøkkelen for en Eventor-person i klubben
 * (`POST /api/tjeneste/eventor/:personId/engangsloyper`) og sender personen
 * til `/engangsloype/<id>` her. Appen lager et arrangement på enheten av
 * kartet, som aldri deles, og åpner Løyper. «Send til kartarkivet» regner
 * postene om til WGS84 (`engangsløyper`), tegner hver løype på kartet slik
 * utskriften gjør det, uten arket rundt (`lib/trykk/engangsbilder.ts`), laster
 * opp bildene (`PUT /api/engangsloyper/:id/bilder/:loype`) og så løypene
 * (`PUT /api/engangsloyper/:id/loyper`), sletter arrangementet og går tilbake
 * til adressen kartarkivet ga. Uten løyper sendes hele kartet, uten påtrykk
 * (`HELE_KARTET`). Kartarkivet henter løypene og bildene og sletter
 * bestillingen; det som ikke er hentet, slettes etter `ENGANGSLØYPE_LEVETID_MS`.
 * Se «Et kartarkiv utenfor appen» i docs/teknisk.md.
 *
 * Modulen er ren, og importeres av serveren.
 */
import { type Arkivhjørner, lesArkivhjørner } from './arkivkart.ts'
import { byggLøpsløype, erPoengløp, type Løpspost } from './klokkelop.ts'
import type { Control, Course } from './types.ts'

/** Så lenge en engangsløype står på serveren, sendt eller ikke. */
export const ENGANGSLØYPE_LEVETID_MS = 24 * 60 * 60 * 1000

export const MAKS_ENGANGSLØYPER = 50
export const MAKS_POSTER_PER_LØYPE = 200
export const MAKS_TITTEL = 200
export const MAKS_TILBAKE = 500

/** Tettheten bildene tegnes i: piksler per kartmillimeter (omtrent 254 dpi i kartets målestokk). */
export const ENGANGSBILDE_PX_PER_MM = 10
/** Lengste side på et bilde, i piksler. */
export const ENGANGSBILDE_MAKS_SIDE = 8192
/** Flest piksler i et bilde. Tettheten settes ned til bildet får plass. */
export const ENGANGSBILDE_MAKS_PIKSLER = 40_000_000
/** JPEG-kvaliteten. */
export const ENGANGSBILDE_KVALITET = 0.88
/** Største bilde serveren tar imot, i byte. */
export const MAKS_ENGANGSBILDE_BYTE = 25 * 1024 * 1024

/** Id-en til det ene bildet av hele kartet, når ingen løyper er lagt. */
export const HELE_KARTET = 'kart'

/** Id-en til en løype: det samme som i løypefila, og i adressen til bildet. */
export const erLøypeId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,64}$/.test(id)

/** Bildet av løypa: størrelsen i piksler og hjørnene i WGS84, `[lat, lon]`. */
export interface Engangsbilde {
  bredde: number
  hoyde: number
  hjorner: Arkivhjørner
}

/**
 * Én løype, i samme form som `loyper` i eksporten av et klokkeløp (uten
 * stemplingspostene), og med bildet appen har tegnet av den.
 */
export interface Engangsløype {
  id: string
  navn: string
  /** Meter, rette strekk. */
  lengde: number
  poengloep: boolean
  poster: Løpspost[]
  bilde: Engangsbilde
}

/** Løypa før bildet er tegnet. */
export type Engangsløypedata = Omit<Engangsløype, 'bilde'>

/** Oppføringen for hele kartet, når ingen løyper er lagt. */
export const heleKartet = (): Engangsløypedata => ({ id: HELE_KARTET, navn: '', lengde: 0, poengloep: false, poster: [] })

/**
 * Størrelsen på bildet av et område på `breddeMm` × `høydeMm`
 * kartmillimeter: `ENGANGSBILDE_PX_PER_MM`, men tynnere når den lengste
 * siden ville gått over `ENGANGSBILDE_MAKS_SIDE` eller bildet over
 * `maksPiksler`. `skala` er piksler per kartmillimeter; bildet dekker
 * `bredde / skala` × `høyde / skala` millimeter, litt mindre enn området når
 * det ikke går opp i hele piksler. Null for et område uten utstrekning.
 */
export function engangsbildestørrelse(
  breddeMm: number,
  høydeMm: number,
  maksPiksler = ENGANGSBILDE_MAKS_PIKSLER,
): { skala: number; bredde: number; høyde: number } | null {
  if (!(breddeMm > 0) || !(høydeMm > 0) || !Number.isFinite(breddeMm) || !Number.isFinite(høydeMm)) return null
  const tak = Math.min(maksPiksler, ENGANGSBILDE_MAKS_PIKSLER)
  const skala = Math.min(
    ENGANGSBILDE_PX_PER_MM,
    ENGANGSBILDE_MAKS_SIDE / Math.max(breddeMm, høydeMm),
    Math.sqrt(tak / (breddeMm * høydeMm)),
  )
  const bredde = Math.max(1, Math.floor(breddeMm * skala))
  const høyde = Math.max(1, Math.floor(høydeMm * skala))
  return { skala, bredde, høyde }
}

/** Et område i kartmillimeter. */
export interface Kartboks {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/**
 * Området bildet av en engangsløype dekker. Er kartet beskåret
 * (arbeidsområdet, `StoredEvent.kartkropp`), er det hele bildet, for alle
 * løypene og for kartet uten løyper: det er det brukeren har valgt å ta med.
 * Ellers det som er `ønsket`: kartfeltet løypa får på arket, eller hele kartet.
 */
export function engangsområde(ønsket: Kartboks, kropp: Kartboks | null | undefined): Kartboks {
  return kropp ? { minX: kropp.minX, minY: kropp.minY, maxX: kropp.maxX, maxY: kropp.maxY } : ønsket
}

/** Id-en: 128 tilfeldige bit i base64url, 22 tegn. */
export const erEngangsId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{22}$/.test(id)

/** Stien appen åpner en engangsløype på. */
export const engangssti = (id: string) => `/engangsloype/${id}`

/** Id-en fra stien appen ble åpnet på, eller `null`. */
export function engangsIdFraSti(sti: string): string | null {
  const id = /^\/engangsloype\/([\w-]{22})\/?$/.exec(sti)?.[1]
  return id ?? null
}

/** Om engangsløypa på enheten er så gammel at serveren har slettet bestillingen. */
export function engangsløypeUtløpt(e: { laget: string } | undefined, nå = Date.now()): boolean {
  return e !== undefined && !(Date.parse(e.laget) > nå - ENGANGSLØYPE_LEVETID_MS)
}

/** Adressen kartarkivet vil ha brukeren tilbake til, eller `null` når den ikke kan brukes. */
export function lesTilbake(rå: unknown): string | null {
  if (typeof rå !== 'string' || rå.length > MAKS_TILBAKE) return null
  try {
    const url = new URL(rå)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.href.length <= MAKS_TILBAKE ? url.href : null
  } catch {
    return null
  }
}

const tekst = (v: unknown, maks: number): v is string => typeof v === 'string' && v.length <= maks

function lesPost(rå: unknown): Løpspost | null {
  if (!Array.isArray(rå) || rå.length !== 4) return null
  const [kode, lat, lon, art] = rå as unknown[]
  if (!tekst(kode, 20)) return null
  if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90) return null
  if (typeof lon !== 'number' || !Number.isFinite(lon) || Math.abs(lon) > 180) return null
  if (art !== 's' && art !== 'p' && art !== 'm') return null
  return [kode, lat, lon, art]
}

const side = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= ENGANGSBILDE_MAKS_SIDE

function lesBilde(rå: unknown): Engangsbilde | null {
  if (!rå || typeof rå !== 'object') return null
  const { bredde, hoyde, hjorner } = rå as Record<string, unknown>
  if (!side(bredde) || !side(hoyde)) return null
  const h = lesArkivhjørner(hjorner)
  return h ? { bredde, hoyde, hjorner: h } : null
}

/**
 * Løypene fra en kropp, eller `null` når noe ikke stemmer: hver med et bilde
 * (`bilde: { bredde, hoyde, hjorner }`), og ingen id to ganger. At bildet er
 * lastet opp og har den størrelsen, sjekker serveren.
 */
export function lesEngangsløyper(rå: unknown): Engangsløype[] | null {
  if (!Array.isArray(rå) || rå.length > MAKS_ENGANGSLØYPER) return null
  const ut: Engangsløype[] = []
  const ider = new Set<string>()
  for (const l of rå as unknown[]) {
    if (!l || typeof l !== 'object') return null
    const { id, navn, lengde, poengloep, poster, bilde } = l as Record<string, unknown>
    if (!erLøypeId(id) || ider.has(id) || !tekst(navn, MAKS_TITTEL)) return null
    ider.add(id)
    if (typeof lengde !== 'number' || !Number.isFinite(lengde) || lengde < 0 || lengde > 1e6) return null
    if (typeof poengloep !== 'boolean') return null
    if (!Array.isArray(poster) || poster.length > MAKS_POSTER_PER_LØYPE) return null
    const lest = poster.map(lesPost)
    if (lest.some((p) => !p)) return null
    const b = lesBilde(bilde)
    if (!b) return null
    ut.push({ id, navn, lengde: Math.round(lengde), poengloep, poster: lest as Løpspost[], bilde: b })
  }
  return ut
}

/**
 * Løypene i arrangementet med postene i WGS84, slik de sendes til
 * kartarkivet (uten bildet). En løype uten noe å stemple er ikke med.
 */
export function engangsløyper(
  courses: Course[],
  controls: Control[],
  tilWgs84: (x: number, y: number) => { lat: number; lon: number },
): Engangsløypedata[] {
  return courses.flatMap((c) => {
    const l = byggLøpsløype(c, controls, new Map(), tilWgs84)
    return l ? [{ id: l.id, navn: l.navn, lengde: l.lengde, poengloep: erPoengløp(l), poster: l.poster }] : []
  })
}
