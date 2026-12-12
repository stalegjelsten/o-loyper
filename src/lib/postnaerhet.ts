/**
 * Var sporet innom postene? Nærmeste avstand fra et spor til hver post.
 *
 * Spørsmålet er det samme for et opplastet spor og et loggspor fra laget:
 * «har jeg vært ved alle postene», og «hvilke har ingen vært ved». Svaret er
 * hvor nær sporet kom, og når — ikke et ja eller nei: GPS-en bommer gjerne med
 * ti meter i tett skog, og den som leser svaret vet best hvor grensa går.
 */

/** En post slik sjekken trenger den: hvor den er, og hva den heter. */
export interface Postpunkt {
  id: string
  /** «31», «S», «M» — det som står på kartet. */
  navn: string
  lat: number
  lon: number
}

export interface Nærhet {
  post: Postpunkt
  /** Nærmeste avstand fra sporet, i meter. */
  meter: number
  /** Når sporet var nærmest, ms. */
  tid: number
}

/** Radiene man kan velge mellom, i meter. */
export const RADIER = [15, 25, 50] as const
export const STANDARD_RADIUS = 25

const METER_PER_GRAD = 111_195

/**
 * Nærmeste avstand fra sporet til hver post, i postenes rekkefølge.
 *
 * Avstanden måles til punktene, ikke til linjene mellom dem. Med et punkt
 * hvert sekund eller hver tiende meter er forskjellen noen få meter, og en
 * linje mellom to punkter med et hull imellom ville sagt at noen var der.
 * Flat jord rundt hver post holder: avstandene som betyr noe, er korte.
 */
export function nærhet(
  punkter: readonly [number, number, number][],
  poster: readonly Postpunkt[],
): Nærhet[] {
  return poster.map((post) => {
    const cos = Math.cos((post.lat * Math.PI) / 180)
    let best = Infinity
    let tid = NaN
    for (const [lat, lon, t] of punkter) {
      const n = (lat - post.lat) * METER_PER_GRAD
      const ø = (lon - post.lon) * METER_PER_GRAD * cos
      const d2 = n * n + ø * ø
      if (d2 < best) {
        best = d2
        tid = t
      }
    }
    return { post, meter: Math.sqrt(best), tid }
  })
}

/** Hvor mange av postene sporet kom innenfor `radius` meter av. */
export function innom(liste: readonly Nærhet[], radius: number): number {
  return liste.filter((n) => n.meter <= radius).length
}

/** «12 m», «1,3 km». */
export function avstandTekst(meter: number): string {
  if (!Number.isFinite(meter)) return '–'
  if (meter < 1000) return `${Math.round(meter)} m`
  return `${(meter / 1000).toFixed(1).replace('.', ',')} km`
}
