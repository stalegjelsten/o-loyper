/**
 * Rettelsene verten gjør i et resultat i et klokkeløp: løypa, klassen, tidene
 * ved postene, og poster som godkjennes uten tid. De lagres ved siden av det
 * klokka eller Eventor ga (`Klokkeløplager.rett` på serveren) og legges til når
 * resultatet leses, så de står også når klokka sender mer eller brikketidene
 * hentes på nytt, og kan tas bort igjen.
 *
 * Modulen er ren, og importeres av serveren.
 */
import {
  besøksrekkefølge,
  klasseI,
  type Løpsløype,
  type Løpspost,
  type Løpsresultat,
  løypefelt,
  stemplingsposter,
} from './klokkelop.ts'

export interface Rettelse {
  /** Navnet, for en rad fra Eventor. Ellers står det i resultatet (`navnSatt`). */
  navn?: string
  /** Løypa (`Løpsløype.id`) resultatet hører til, når det er en annen enn den på klokka. */
  løype?: string
  /** Klassen. `null`: ingen. */
  klasse?: string | null
  /** Postene, i løypa `løype`: får resultatet en annen, gjelder de ikke. */
  poster?: {
    løype: string
    /** Tiden verten har satt, `[plassen i tider, sekunder fra start]`. `null`: tatt bort. */
    tider: [plass: number, sekunder: number | null][]
    godkjent: number[]
  }
}

/** Det dialogen sender. Et felt som ikke er med, er ikke endret. */
export interface Resultatendring {
  navn?: string
  løype?: string
  klasse?: string | null
  /** Alle tidene slik de skal stå, og postene som er godkjent uten tid. */
  tider?: (number | null)[]
  godkjent?: number[]
  /** Tar bort rettelsene av løypa, klassen og postene. */
  nullstill?: true
}

const sammePost = (a: Løpspost, b: Løpspost) =>
  a[3] === b[3] && (a[0] === b[0] || (a[1] === b[1] && a[2] === b[2]))

/**
 * Resultatet ført i løypa `til`, med tidene ved postene de to løypene har
 * felles, i rekkefølgen løypa har dem. Postene ellers mangler, til de er
 * funnet i sporet.
 */
export function iLøype(r: Løpsresultat, fra: Løpsløype | undefined, til: Løpsløype): Løpsresultat {
  const gamle = fra ? stemplingsposter(fra) : []
  const rekke = besøksrekkefølge(r).filter((i) => gamle[i])
  const plass = new Map<number, number>()
  let sist = -1
  const tider = stemplingsposter(til).map((post, n) => {
    const k = rekke.findIndex((i, j) => !plass.has(i) && (til.poeng ? true : j > sist) && sammePost(gamle[i], post))
    if (k < 0) return null
    sist = k
    plass.set(rekke[k], n)
    return r.tider[rekke[k]]
  })
  const flytt = (liste: readonly number[]) => liste.flatMap((i) => plass.get(i) ?? [])
  const { avgang: _a, gafling: _g, klasse: _k, valgtGafling: _v, fraSpor: _f, ...rest } = r
  const klasse = klasseI(til, r.klasse)
  return {
    ...rest,
    ...løypefelt(til),
    ...(klasse ? { klasse } : {}),
    tider,
    manuelle: flytt(r.manuelle),
    ...(r.hjelp ? { hjelp: flytt(r.hjelp) } : {}),
    valgtLøype: r.valgtLøype ?? r.løypenavn,
  }
}

/**
 * Resultatet med rettelsene av navnet, klassen og postene lagt til. Løypa er
 * alt byttet (`iLøype`), og sporet lest. Har verten satt en tid ved den siste
 * posten, er løperen i mål.
 */
export function medRettelse(r: Løpsresultat, rettelse: Rettelse): Løpsresultat {
  const { klasse: _k, ...uten } = r
  const klasse = rettelse.klasse === undefined ? r.klasse : (rettelse.klasse ?? undefined)
  const ut: Løpsresultat = {
    ...uten,
    ...(klasse ? { klasse } : {}),
    ...(rettelse.navn ? { navn: rettelse.navn, navnSatt: true } : {}),
    rettelse: true,
  }
  const poster = rettelse.poster
  if (!poster || poster.løype !== r.løype) return ut
  const satt = new Map(poster.tider.filter(([i]) => i >= 0 && i < r.tider.length))
  const tider = r.tider.map((t, i) => (satt.has(i) ? satt.get(i)! : t))
  const godkjent = poster.godkjent.filter((i) => tider[i] === null)
  const uendret = (i: number) => !satt.has(i)
  return {
    ...ut,
    tider,
    manuelle: r.manuelle.filter(uendret),
    ...(r.fraSpor ? { fraSpor: r.fraSpor.filter(uendret) } : {}),
    ...(satt.size > 0 ? { rettet: [...satt.keys()].sort((a, b) => a - b) } : {}),
    ...(godkjent.length > 0 ? { godkjent } : {}),
    ferdig: r.ferdig || (satt.get(r.tider.length - 1) ?? null) !== null,
  }
}

/**
 * Rettelsen av postene som gir `tider` og `godkjent`, ut fra resultatet uten
 * den. `undefined` når ingenting er annerledes.
 */
export function posterettelse(
  uten: Løpsresultat,
  tider: readonly (number | null)[],
  godkjent: readonly number[],
): Rettelse['poster'] | undefined {
  const endret = tider.flatMap((t, i): [number, number | null][] => (t === uten.tider[i] ? [] : [[i, t]]))
  const siste = tider.length - 1
  // Målet må ha en tid: uten den har løperen ingen sluttid.
  const ok = [...new Set(godkjent)].filter((i) => i >= 0 && i < siste && tider[i] === null).sort((a, b) => a - b)
  if (endret.length === 0 && ok.length === 0) return undefined
  return { løype: uten.løype, tider: endret, godkjent: ok }
}

/** Høyeste tid (sekunder) som tas imot ved en post: et døgn. */
const MAKS_TID_S = 24 * 3600

/** Endringen fra en kropp, eller `null` når den ikke er gyldig. */
export function lesResultatendring(rå: unknown): Resultatendring | null {
  if (!rå || typeof rå !== 'object') return null
  const { navn, løype, klasse, tider, godkjent, nullstill } = rå as Record<string, unknown>
  const ut: Resultatendring = {}
  if (navn !== undefined) {
    if (typeof navn !== 'string' || !navn.trim()) return null
    ut.navn = navn.trim().replace(/\s+/g, ' ').slice(0, 60)
  }
  if (løype !== undefined) {
    if (typeof løype !== 'string' || !løype) return null
    ut.løype = løype
  }
  if (klasse !== undefined) {
    if (klasse !== null && typeof klasse !== 'string') return null
    ut.klasse = klasse === null ? null : klasse.trim() || null
  }
  if (tider !== undefined) {
    if (!Array.isArray(tider)) return null
    const lest = (tider as unknown[]).map((t) =>
      t === null ? null : typeof t === 'number' && Number.isFinite(t) && t >= 0 && t <= MAKS_TID_S ? Math.round(t) : NaN,
    )
    if (lest.some((t) => Number.isNaN(t))) return null
    ut.tider = lest
  }
  if (godkjent !== undefined) {
    if (!Array.isArray(godkjent) || !(godkjent as unknown[]).every((i) => Number.isInteger(i))) return null
    ut.godkjent = godkjent as number[]
  }
  if (nullstill === true) ut.nullstill = true
  return Object.keys(ut).length > 0 ? ut : null
}

/**
 * Tiden i et felt: «45:12», «1:02:03» eller «45.12», i sekunder. `null` når
 * feltet er tomt, og `undefined` når det ikke er en tid.
 */
export function lesTid(tekst: string): number | null | undefined {
  const t = tekst.trim()
  if (!t) return null
  const m = /^(?:(\d{1,2})[:.])?(\d{1,3})[:.](\d{2})$/.exec(t)
  if (!m) return undefined
  const [timer, min, s] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])]
  if (s > 59 || (m[1] !== undefined && min > 59)) return undefined
  const sum = timer * 3600 + min * 60 + s
  return sum <= MAKS_TID_S ? sum : undefined
}
