/**
 * Maskering til teknikktrening: kartet dekkes med hvitt ut fra løypa selv, så
 * løypeleggeren legger en vanlig løype og velger masken i Utskrift.
 *
 * - **Golf** (postvinduer): alt er hvitt, bortsett fra en sirkel rundt start,
 *   hver post og mål. Strekene mellom postene går over det hvite.
 * - **Smultring**: en hvit skive rundt hver post, og resten av kartet synes.
 *   Det som ligger inne i postringen, synes også — det er hullet i
 *   smultringen. Hver post kan ha sin egen størrelse.
 * - **Blinde strekk**: et hvitt belte over midten av hvert strekk. Beltet
 *   smalnes på korte strekk, så det aldri dekker postene.
 * - **Linje-O**: postringene og numrene trykkes ikke, og strekene går
 *   sammenhengende gjennom postene. Det er ikke noe hvitt; det er løypa selv
 *   som skjules. Slaget står her fordi det velges samme sted og utelukker de
 *   andre.
 * - **Form**: kartet synes bare inne i et omriss — juletre, hjerte, stjerne
 *   eller en egen SVG — som plasseres rundt løypa, se formmaske.ts.
 *
 * Geometrien regnes i kartets millimeter, med rutenettet i lib/korridor.ts,
 * så vinduer og belter som går inn i hverandre, blir én flate.
 */
import { boksRundtRinger, hvittRundtKorridorer, korridorRinger, meterTilKartMm, type Korridor } from '../korridor'
import { FORMER, omrissIKartet, plasserOmriss, rensOmriss, type Formnavn, type Omriss } from './formmaske'

interface Punkt {
  x: number
  y: number
}

export type Maskeslag = 'golf' | 'smultring' | 'blinde' | 'linje' | 'form'

export interface Teknikkmaske {
  slag: Maskeslag
  /** Golf og smultring: radien rundt posten, i meter i terrenget. */
  radius?: number
  /** Golf og form: en tynn strek rundt vinduene eller omrisset. */
  kant?: boolean
  /** Golf og form: nordlinjene tegnes ikke i det hvite. */
  utenNordlinjer?: boolean
  /** Smultring: skiva er hel, uten det åpne hullet inne i postringen. */
  utenHull?: boolean
  /**
   * Smultring: hvor langt det hvite går inn i postringen, i prosent av
   * radien. 0 viser alt inne i ringen; 50 bare den indre halvdelen.
   */
  innover?: number
  /** Golf og smultring: egen radius for enkelte poster, i meter, etter postens id. */
  perPost?: Record<string, number>
  /**
   * Golf: strekene mellom postene. Uten verdi går de hele veien over det
   * hvite; `utgang` gir bare en kort strek ut av hvert vindu, og `ingen`
   * ingen streker.
   */
  streker?: 'utgang' | 'ingen'
  /**
   * Golf: vinduene er forskjøvet mot forrige post, langs strekket inn, så
   * løperen ser mer av kartet i forkant av posten. Hvor langt midten flyttes
   * fra posten, i prosent av radien (opptil 80, så posten alltid er
   * innenfor). Starten, og poster uten rekkefølge, har vinduet midt på.
   */
  forskyv?: number
  /** Blinde strekk: hvor stor del av strekket som dekkes, 0,2–0,8. */
  andel?: number
  /** Blinde strekk: bredden på beltet, i meter. */
  bredde?: number
  /** Blinde strekk: bare annethvert strekk, fra det første. */
  annethvert?: boolean
  /**
   * Blinde strekk: bare disse strekkene, se `strekknøkkel`. Står aldri
   * sammen med `annethvert`.
   */
  strekk?: string[]
  /** Form: hvilket omriss. */
  form?: Formnavn
  /** Form: omrisset fra en SVG-fil, normert (se formmaske.ts). */
  omriss?: Omriss
  /** Form: navnet på SVG-fila. */
  filnavn?: string
  /** Form: minste avstand fra løypa til kanten av omrisset, i meter. */
  luft?: number
  /** Form: omrisset gjort større enn det minste som rommer løypa, i prosent. */
  større?: number
}

export const MASKER: { slag: Maskeslag; navn: string; hjelp: string }[] = [
  {
    slag: 'golf',
    navn: 'Golf (postvinduer)',
    hjelp:
      'Kartet synes bare i en sirkel rundt start, hver post og mål. Strekene mellom postene går over det hvite, så retningen må holdes på kompasset.',
  },
  {
    slag: 'smultring',
    navn: 'Smultring',
    hjelp:
      'En hvit ring dekker kartet rundt hver post. Det som ligger inne i postringen, synes, så løperen vet hva posten står på, men må finne veien inn selv.',
  },
  {
    slag: 'blinde',
    navn: 'Blinde strekk',
    hjelp: 'Et hvitt belte dekker midten av strekkene. Løperen må holde retning og avstand gjennom det.',
  },
  {
    slag: 'linje',
    navn: 'Linje-O',
    hjelp:
      'Postringene og numrene trykkes ikke, og løypa er én sammenhengende linje fra start til mål. Løperen følger linja nøyaktig, og postene står langs den uten å være tegnet inn. Knekk og buer i strekkene følger med.',
  },
  {
    slag: 'form',
    navn: 'Form (juletre, SVG …)',
    hjelp:
      'Kartet synes bare inne i et omriss, som et juletre, og alt utenfor er hvitt. Omrisset plasseres og skaleres av seg selv så hele løypa ligger inni. En egen form kan lastes inn som SVG-fil.',
  },
]

export const STANDARD_GOLFRADIUS_M = 100
export const STANDARD_SMULTRINGRADIUS_M = 80
export const STANDARD_BLINDANDEL = 0.5
export const STANDARD_BLINDBREDDE_M = 150
export const STANDARD_FORMLUFT_M = 60

/** Så langt kan et golfvindu forskyves, i prosent av radien: posten skal alltid synes. */
export const STØRSTE_FORSKYVNING = 80

/** Hvor langt forbi kanten av vinduet streken ut av et golfvindu går, i millimeter på arket. */
export const UTGANGSSTREK_MM = 4

const mellom = (v: unknown, min: number, maks: number, standard: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(maks, Math.max(min, v)) : standard

/** Masken med gyldige verdier, eller `undefined` når det ikke er noen. */
export function rensMaske(v: unknown): Teknikkmaske | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const egne = (maks: number): Record<string, number> => {
    const perPost: Record<string, number> = {}
    if (o.perPost && typeof o.perPost === 'object') {
      for (const [id, v] of Object.entries(o.perPost as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) perPost[id] = Math.min(maks, Math.max(20, v))
      }
    }
    return perPost
  }
  if (o.slag === 'golf') {
    const perPost = egne(500)
    return {
      slag: 'golf',
      radius: mellom(o.radius, 20, 500, STANDARD_GOLFRADIUS_M),
      ...(o.kant === true ? { kant: true } : {}),
      ...(o.utenNordlinjer === true ? { utenNordlinjer: true } : {}),
      ...(Object.keys(perPost).length > 0 ? { perPost } : {}),
      ...(o.streker === 'utgang' || o.streker === 'ingen' ? { streker: o.streker } : {}),
      ...(typeof o.forskyv === 'number' && o.forskyv > 0
        ? { forskyv: mellom(o.forskyv, 0, STØRSTE_FORSKYVNING, 0) }
        : {}),
    }
  }
  if (o.slag === 'linje') return { slag: 'linje' }
  if (o.slag === 'smultring') {
    const radius = mellom(o.radius, 20, 400, STANDARD_SMULTRINGRADIUS_M)
    const perPost = egne(400)
    return {
      slag: 'smultring',
      radius,
      ...(o.utenHull === true ? { utenHull: true } : {}),
      ...(typeof o.innover === 'number' && o.innover > 0 ? { innover: mellom(o.innover, 0, 95, 0) } : {}),
      ...(Object.keys(perPost).length > 0 ? { perPost } : {}),
    }
  }
  if (o.slag === 'blinde') {
    return {
      slag: 'blinde',
      andel: mellom(o.andel, 0.2, 0.8, STANDARD_BLINDANDEL),
      bredde: mellom(o.bredde, 20, 1000, STANDARD_BLINDBREDDE_M),
      // Annethvert strekk og et eget utvalg utelukker hverandre; krysses
      // annethvert av, er det det som gjelder.
      ...(o.annethvert === true
        ? { annethvert: true }
        : Array.isArray(o.strekk)
          ? { strekk: [...new Set(o.strekk.filter((n): n is string => typeof n === 'string' && n !== ''))] }
          : {}),
    }
  }
  if (o.slag === 'form') {
    const omriss = o.form === 'svg' ? rensOmriss(o.omriss) : undefined
    const form: Formnavn = omriss ? 'svg' : FORMER.some((f) => f.form === o.form) ? (o.form as Formnavn) : 'juletre'
    return {
      slag: 'form',
      form,
      ...(omriss ? { omriss } : {}),
      ...(omriss && typeof o.filnavn === 'string' ? { filnavn: o.filnavn.slice(0, 120) } : {}),
      luft: mellom(o.luft, 0, 500, STANDARD_FORMLUFT_M),
      større: mellom(o.større, 0, 200, 0),
      ...(o.kant === true ? { kant: true } : {}),
      ...(o.utenNordlinjer === true ? { utenNordlinjer: true } : {}),
    }
  }
  return undefined
}

/** Omrisset en formmaske bruker, normert. */
export function maskeomriss(maske: Teknikkmaske): Omriss {
  if (maske.form === 'svg' && maske.omriss) return maske.omriss
  return (FORMER.find((f) => f.form === maske.form) ?? FORMER[0]!).omriss
}

/**
 * Det hvite i en formmaske: en ramme langt utenfor arket, med omrisset som
 * hull (`hvitt`, fylles med partall-ulik), og omrisset alene (`kanter`).
 * `punkter` er løypa — postene og punkter langs strekkene — i kartets
 * millimeter, og `luft` i millimeter kommer i tillegg til maskens luft.
 */
export function formhvitt(
  maske: Teknikkmaske,
  punkter: readonly Punkt[],
  kartmålestokk: number,
  luft = 0,
): { hvitt: Punkt[][]; kanter: Punkt[][] } | null {
  if (maske.slag !== 'form') return null
  const omriss = maskeomriss(maske)
  const plass = plasserOmriss(
    omriss,
    punkter,
    meterTilKartMm(maske.luft ?? STANDARD_FORMLUFT_M, kartmålestokk) + luft,
  )
  if (!plass) return null
  const kanter = omrissIKartet(omriss, plass, 1 + (maske.større ?? 0) / 100)
  const ytre = boksRundtRinger(kanter, 2000)
  if (!ytre) return null
  return {
    hvitt: [
      [
        { x: ytre.minX, y: ytre.minY },
        { x: ytre.maxX, y: ytre.minY },
        { x: ytre.maxX, y: ytre.maxY },
        { x: ytre.minX, y: ytre.maxY },
      ],
      ...kanter,
    ],
    kanter,
  }
}

/** Vinduene i et golfkart, som korridorer i ett punkt: åpninger i det hvite. */
export function golfvinduer(
  maske: Teknikkmaske,
  poster: readonly Golfpost[],
  kartmålestokk: number,
): Korridor[] {
  if (maske.slag !== 'golf') return []
  return poster.map((p) => ({
    punkter: [golfmidt(maske, p, kartmålestokk)],
    bredder: [2 * meterTilKartMm(golfradius(maske, p.id), kartmålestokk)],
  }))
}

/** En post i et golfkart: `fra` er punktet strekket inn til posten kommer fra. */
export type Golfpost = Punkt & { id?: string; fra?: Punkt }

/**
 * Midten av golfvinduet rundt en post, i kartets millimeter: posten selv,
 * eller forskjøvet mot `fra` — forrige post, eller den siste knekken på
 * strekket inn — når masken har `forskyv`.
 */
export function golfmidt(maske: Teknikkmaske, p: Golfpost, kartmålestokk: number): Punkt {
  const andel = Math.min(STØRSTE_FORSKYVNING, Math.max(0, maske.forskyv ?? 0)) / 100
  const l = p.fra ? Math.hypot(p.fra.x - p.x, p.fra.y - p.y) : 0
  if (andel <= 0 || !p.fra || l <= 0) return { x: p.x, y: p.y }
  const r = andel * meterTilKartMm(golfradius(maske, p.id), kartmålestokk)
  return { x: p.x + (r * (p.fra.x - p.x)) / l, y: p.y + (r * (p.fra.y - p.y)) / l }
}

/**
 * Hvor langt det er fra posten til kanten av golfvinduet i retningen mot
 * `mot`, i kartets millimeter. Lik radien når vinduet står midt på posten.
 */
export function golfkant(maske: Teknikkmaske, p: Golfpost, mot: Punkt, kartmålestokk: number): number {
  const r = meterTilKartMm(golfradius(maske, p.id), kartmålestokk)
  const midt = golfmidt(maske, p, kartmålestokk)
  const l = Math.hypot(mot.x - p.x, mot.y - p.y)
  if (l <= 0) return r
  const ox = midt.x - p.x
  const oy = midt.y - p.y
  const langs = ((mot.x - p.x) * ox + (mot.y - p.y) * oy) / l
  return langs + Math.sqrt(Math.max(0, r * r - (ox * ox + oy * oy) + langs * langs))
}

/** Radien på golfvinduet rundt en post, i meter: postens egen, ellers den felles. */
export function golfradius(maske: Teknikkmaske, id: string | undefined): number {
  return (id !== undefined ? maske.perPost?.[id] : undefined) ?? maske.radius ?? STANDARD_GOLFRADIUS_M
}

/**
 * Streken ut av et golfvindu når bare utgangsretningen skal vises: stykket
 * av strekket fra `fra` til `til` kart-millimeter fra posten, men aldri
 * lenger enn til midten av strekket.
 */
export function utgangsstrek(bane: readonly Punkt[], fra: number, til: number): Punkt[] {
  const lengde = bane.slice(1).reduce((sum, q, j) => sum + Math.hypot(q.x - bane[j]!.x, q.y - bane[j]!.y), 0)
  const slutt = Math.min(til, lengde / 2)
  if (lengde <= 0 || slutt <= fra) return []
  return delAvBane(bane, fra / lengde, slutt / lengde)
}

/** Det hvite i et golfkart: en ramme langt utenfor arket, med vinduene som hull. */
export function golfhvitt(
  maske: Teknikkmaske,
  poster: readonly (Punkt & { id?: string })[],
  kartmålestokk: number,
): Punkt[][] {
  const vinduer = golfvinduer(maske, poster, kartmålestokk)
  return vinduer.length > 0 ? hvittRundtKorridorer(vinduer, 1) : []
}

function sirkel(p: Punkt, r: number): Punkt[] {
  const n = Math.max(24, Math.ceil(r * 6))
  return Array.from({ length: n }, (_, i) => {
    const v = (i * 2 * Math.PI) / n
    return { x: p.x + r * Math.cos(v), y: p.y + r * Math.sin(v) }
  })
}

/** Radien på smultringen rundt en post, i meter: postens egen, ellers den felles. */
export function smultringradius(maske: Teknikkmaske, id: string | undefined): number {
  return (id !== undefined ? maske.perPost?.[id] : undefined) ?? maske.radius ?? STANDARD_SMULTRINGRADIUS_M
}

/**
 * Skivene i et smultringkart, som ringer til å fylle med partall-ulik: kanten
 * rundt skivene (som én flate der de går inn i hverandre), og hullene i
 * midten. `hull` er radien på postringen i kartets millimeter; hullet er
 * så mye mindre som `innover` sier.
 */
export function smultringer(
  maske: Teknikkmaske,
  poster: readonly (Punkt & { id?: string })[],
  kartmålestokk: number,
  hull = 0,
): Punkt[][] {
  if (maske.slag !== 'smultring' || poster.length === 0) return []
  const ringer = korridorRinger(
    poster.map((p) => ({
      punkter: [{ x: p.x, y: p.y }],
      bredder: [2 * meterTilKartMm(smultringradius(maske, p.id), kartmålestokk)],
    })),
    1,
  )
  const r = hull * (1 - (maske.innover ?? 0) / 100)
  return r > 0 && !maske.utenHull ? [...ringer, ...poster.map((p) => sirkel(p, r))] : ringer
}

/** Stykket av banen mellom `fra` og `til` av lengden (0–1). */
export function delAvBane(bane: readonly Punkt[], fra: number, til: number): Punkt[] {
  const lengder = bane.slice(1).map((p, i) => Math.hypot(p.x - bane[i]!.x, p.y - bane[i]!.y))
  const hele = lengder.reduce((a, b) => a + b, 0)
  if (hele <= 0) return []
  const ved = (s: number): { punkt: Punkt; etter: number } => {
    let igjen = s
    for (let i = 0; i < lengder.length; i++) {
      const l = lengder[i]!
      if (igjen <= l || i === lengder.length - 1) {
        const t = l > 0 ? Math.min(1, igjen / l) : 0
        const a = bane[i]!
        const b = bane[i + 1]!
        return { punkt: { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }, etter: i + 1 }
      }
      igjen -= l
    }
    return { punkt: bane[bane.length - 1]!, etter: bane.length }
  }
  const a = ved(fra * hele)
  const b = ved(til * hele)
  return [a.punkt, ...bane.slice(a.etter, b.etter), b.punkt]
}

/** Navnet et strekk har i `Teknikkmaske.strekk`: fra post og til post. */
export function strekknøkkel(fraId: string, tilId: string): string {
  return `${fraId}>${tilId}`
}

/**
 * Beltene over blinde strekk, som ringer til å fylle med partall-ulik.
 * `baner` er strekkene i rekkefølge, med knekkene, og `nøkler` navnet på
 * hvert av dem (`strekknøkkel`), for masker der strekkene er valgt ut.
 */
export function blindebelter(
  maske: Teknikkmaske,
  baner: readonly (readonly Punkt[])[],
  kartmålestokk: number,
  nøkler?: readonly string[],
): Punkt[][] {
  if (maske.slag !== 'blinde') return []
  const andel = maske.andel ?? STANDARD_BLINDANDEL
  const bredde = meterTilKartMm(maske.bredde ?? STANDARD_BLINDBREDDE_M, kartmålestokk)
  const belter: Korridor[] = []
  baner.forEach((bane, i) => {
    if (maske.strekk ? !maske.strekk.includes(nøkler?.[i] ?? '') : maske.annethvert && i % 2 === 1) return
    const punkter = delAvBane(bane, (1 - andel) / 2, (1 + andel) / 2)
    if (punkter.length < 2) return
    // Beltet er rundt i endene. På et kort strekk smalnes det, så det ikke
    // når fram til postene: de skal synes i kartet.
    const lengde = bane.slice(1).reduce((sum, q, j) => sum + Math.hypot(q.x - bane[j]!.x, q.y - bane[j]!.y), 0)
    const b = Math.min(bredde, 2 * 0.7 * ((1 - andel) / 2) * lengde)
    if (b > 0.2) belter.push({ punkter, bredder: punkter.map(() => b), kantet: true })
  })
  return belter.length > 0 ? korridorRinger(belter, bredde) : []
}
