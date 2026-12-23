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
 * Med `auto` i bestillingen legger løypeleggeren postene på merkene av seg selv
 * og appen sender løypa med en gang (kartarkivets MCP-verktøy `legg_loype`).
 * Se «Et kartarkiv utenfor appen» i docs/teknisk.md.
 *
 * Modulen er ren, og importeres av serveren.
 */
import { type Arkivhjørner, lesArkivhjørner } from './arkivkart.ts'
import { byggLøpsløype, erPoengløp, type Løpspost } from './klokkelop.ts'
import { symbolSvg } from './iofSymbols.ts'
import type { Control, Course, DescriptionBox, DescriptionEntry } from './types.ts'

/** Så lenge en engangsløype står på serveren, sendt eller ikke. */
export const ENGANGSLØYPE_LEVETID_MS = 24 * 60 * 60 * 1000

export const MAKS_ENGANGSLØYPER = 50
export const MAKS_POSTER_PER_LØYPE = 200
export const MAKS_TITTEL = 200
/** Lengste navn kartarkivet kan gi løypa (løypa eller klassen fra Eventor). */
export const MAKS_LØYPENAVN = 100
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

/** Oppløsningen et helt ark tegnes i (løypebildene, lib/loypebilder.ts), i punkter per tomme på arket. */
export const ARKBILDE_DPI = 300

/**
 * Størrelsen på bildet av et ark på `breddeMm` × `høydeMm` millimeter papir:
 * `ARKBILDE_DPI`, men tynnere når den lengste siden ville gått over
 * `ENGANGSBILDE_MAKS_SIDE` eller bildet over `maksPiksler`. `skala` er
 * piksler per millimeter på arket. Null for et ark uten utstrekning.
 */
export function arkbildeskala(
  breddeMm: number,
  høydeMm: number,
  maksPiksler = ENGANGSBILDE_MAKS_PIKSLER,
): number | null {
  if (!(breddeMm > 0) || !(høydeMm > 0) || !Number.isFinite(breddeMm) || !Number.isFinite(høydeMm)) return null
  const tak = Math.min(maksPiksler, ENGANGSBILDE_MAKS_PIKSLER)
  return Math.min(
    ARKBILDE_DPI / 25.4,
    ENGANGSBILDE_MAKS_SIDE / Math.max(breddeMm, høydeMm),
    Math.sqrt(tak / (breddeMm * høydeMm)),
  )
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

// --- Eget kart: bakgrunnskartet og sporet fra kartarkivet ------------------
//
// Kartarkivet kan også bestille en engangsløype på et kart det har selv, ikke
// fra kartarkivet i appen: et kartbilde (PNG eller JPEG) med hjørnene i WGS84
// og målestokken, en OCAD-fil, eller MapAnt: da lager appen bakgrunnen av
// MapAnt-flisene rundt sporet, som «Bakgrunnskart» på startsida
// (lib/bakgrunnsbilde.ts), og ingen fil følger med. Det er for et gammelt løp der løypa ikke
// finnes noe sted: løperen har kartet uten løype og GPS-sporet, og legger
// løypa selv ut fra hvor hen løp. Med strekktidene fra Eventor følger
// stemplingene med, og appen viser hvor på sporet løperen var ved hver
// stempling (`stemplingsmerker` i lib/stemplingsmerker.ts). Klokka i
// brikkesystemet og i GPS-en går ikke alltid likt, så alle stemplingene kan
// flyttes like mye (`klokkeavvik`), og avviket løperen ender på, sendes med
// løypene tilbake.

/** Største kartfil kartarkivet kan sende med en engangsløype, i byte. */
export const MAKS_EGET_KART_BYTE = 60 * 1024 * 1024
/** Flest punkter i sporet. Et døgn med ett punkt i sekundet er 86 400. */
export const MAKS_SPORPUNKTER = 200_000
/** Flest stemplinger: start, postene og mål. */
export const MAKS_STEMPLINGER = MAKS_POSTER_PER_LØYPE + 2
/** Største klokkeavvik, i sekunder hver vei. Som i kartarkivet. */
export const MAKS_KLOKKEAVVIK = 6 * 3600
/** Største bestilling med sporet, i byte. */
export const MAKS_BESTILLING_BYTE = 16 * 1024 * 1024
/** Minste og største målestokk et kartbilde kan ha (1:n). */
export const MIN_MÅLESTOKK = 500
export const MAKS_MÅLESTOKK = 200_000

/**
 * Kartet en engangsløype på eget kart legges på. Et bilde har hjørnene
 * (øverst til venstre og med klokka) og målestokken; en OCAD-fil har begge
 * deler i seg selv; MapAnt har målestokken, og dekker sporet med en marg.
 */
export type EgetKart =
  | { format: 'bilde'; hjorner: Arkivhjørner; malestokk: number }
  | { format: 'ocad' }
  | { format: 'mapant'; malestokk: number }

/** Margen rundt sporet MapAnt-bakgrunnen dekker, i meter. */
export const MAPANT_MARG_M = 300

/** Om kartet har en fil kartarkivet laster opp. */
export const harKartfil = (k: EgetKart): boolean => k.format !== 'mapant'

/** Utsnittet MapAnt-bakgrunnen dekker: sporet med `MAPANT_MARG_M` rundt. */
export function mapantUtsnitt(spor: readonly Engangssporpunkt[]): { vest: number; sør: number; øst: number; nord: number } | null {
  if (spor.length === 0) return null
  let sør = Infinity
  let nord = -Infinity
  let vest = Infinity
  let øst = -Infinity
  for (const [lat, lon] of spor) {
    sør = Math.min(sør, lat)
    nord = Math.max(nord, lat)
    vest = Math.min(vest, lon)
    øst = Math.max(øst, lon)
  }
  const dLat = MAPANT_MARG_M / 111_320
  const dLon = dLat / Math.cos((((sør + nord) / 2) * Math.PI) / 180)
  return { vest: vest - dLon, sør: sør - dLat, øst: øst + dLon, nord: nord + dLat }
}

/** Et punkt i sporet: `[lat, lon, ms siden 1970]`. */
export type Engangssporpunkt = [lat: number, lon: number, t: number]

/** Én stempling: postkoden (tom når den ikke er kjent), hva slags post, og tiden i brikkesystemet (ms). */
export interface Stempling {
  kode: string
  art: 's' | 'p' | 'm'
  t: number
  /**
   * Postbeskrivelsen fra løpet (kolonne C–H), når kartarkivet har den, for
   * eksempel lest fra et bilde av beskrivelsesarket. Den går foran det kartet
   * foreslår (lib/postforslag.ts).
   */
  beskrivelse?: DescriptionEntry[]
}

/**
 * Stemplingene fra resultatlista, og klokkeavviket kartarkivet foreslår:
 * sekunder som legges til stemplingene før de settes på sporet.
 */
export interface Stemplinger {
  poster: Stempling[]
  klokkeavvik: number
}

const endelig = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Kartet i bestillingen, eller `null` når det ikke kan brukes. */
export function lesEgetKart(rå: unknown): EgetKart | null {
  if (!rå || typeof rå !== 'object') return null
  const r = rå as Record<string, unknown>
  if (r.format === 'ocad') return { format: 'ocad' }
  const m = r.malestokk
  if (!endelig(m) || m < MIN_MÅLESTOKK || m > MAKS_MÅLESTOKK) return null
  if (r.format === 'mapant') return { format: 'mapant', malestokk: Math.round(m) }
  if (r.format !== 'bilde') return null
  const hjorner = lesArkivhjørner(r.hjorner)
  if (!hjorner) return null
  return { format: 'bilde', hjorner, malestokk: Math.round(m) }
}

/**
 * Sporet, i tidsrekkefølge, eller `null` når noe ikke stemmer. Tiden må være
 * etter 1990 og ikke gå bakover.
 */
export function lesEngangsspor(rå: unknown): Engangssporpunkt[] | null {
  if (!Array.isArray(rå) || rå.length < 2 || rå.length > MAKS_SPORPUNKTER) return null
  const ut: Engangssporpunkt[] = []
  let forrige = 631152000000
  for (const p of rå as unknown[]) {
    if (!Array.isArray(p) || p.length !== 3) return null
    const [lat, lon, t] = p as unknown[]
    if (!endelig(lat) || !endelig(lon) || !endelig(t)) return null
    if (Math.abs(lat) > 85 || Math.abs(lon) > 180 || t < forrige) return null
    forrige = t
    ut.push([lat, lon, Math.round(t)])
  }
  return ut
}

/** Klokkeavviket i sekunder, eller `null`. */
export function lesKlokkeavvik(rå: unknown): number | null {
  return endelig(rå) && Math.abs(rå) <= MAKS_KLOKKEAVVIK ? Math.round(rå) : null
}

/** Stemplingene, eller `null` når noe ikke stemmer. */
export function lesStemplinger(rå: unknown): Stemplinger | null {
  if (!rå || typeof rå !== 'object') return null
  const { poster, klokkeavvik } = rå as Record<string, unknown>
  const avvik = lesKlokkeavvik(klokkeavvik ?? 0)
  if (avvik === null || !Array.isArray(poster) || poster.length === 0 || poster.length > MAKS_STEMPLINGER) {
    return null
  }
  const ut: Stempling[] = []
  for (const p of poster as unknown[]) {
    if (!p || typeof p !== 'object') return null
    const { kode, art, t } = p as Record<string, unknown>
    if (!tekst(kode, 20) || (art !== 's' && art !== 'p' && art !== 'm') || !endelig(t) || t < 631152000000) {
      return null
    }
    const beskrivelse = art === 'p' ? lesBeskrivelse((p as Record<string, unknown>).beskrivelse) : null
    ut.push({ kode: kode.trim(), art, t: Math.round(t), ...(beskrivelse ? { beskrivelse } : {}) })
  }
  return { poster: ut, klokkeavvik: avvik }
}

const BESKRIVELSESKOLONNER: readonly DescriptionBox[] = ['C', 'D', 'E', 'F', 'G', 'H']

/**
 * En postbeskrivelse i en stempling: kolonnene C–H med kjente IOF-symboler,
 * hver høyst én gang. Ukjente ruter tas bort; uten kolonne D er den ikke noe
 * å bygge på, og gir `null`.
 */
export function lesBeskrivelse(rå: unknown): DescriptionEntry[] | null {
  if (!Array.isArray(rå) || rå.length > BESKRIVELSESKOLONNER.length) return null
  const ut: DescriptionEntry[] = []
  for (const r of rå as unknown[]) {
    if (!r || typeof r !== 'object') continue
    const { box, ref } = r as Record<string, unknown>
    if (!BESKRIVELSESKOLONNER.includes(box as DescriptionBox) || !tekst(ref, 12)) continue
    if (ut.some((e) => e.box === box) || symbolSvg(box as DescriptionBox, ref) === null) continue
    ut.push({ box: box as DescriptionBox, ref: ref.trim() })
  }
  return ut.some((e) => e.box === 'D') ? ut : null
}
