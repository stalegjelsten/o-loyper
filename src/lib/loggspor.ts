
/**
 * Loggsporene til laget, klare til å vises i kartet.
 *
 * Serveren gir punktene; her får hvert spor en farge og deles opp der det er
 * et hull i tid. Se `Posisjonslager.hentSpor` for hvor de kommer fra.
 */

/**
 * Fargene sporene får, i rekkefølge.
 *
 * Ingen lilla: det er løypepåtrykket, og et spor skal ikke kunne forveksles
 * med en strekk. Ingen oransje heller, det er prikkene til laget. Blått
 * kommer først som tredje: avstandsmålingen er blå.
 */
export const SPORFARGER = [
  '#c62828',
  '#2e7d32',
  '#1565c0',
  '#00838f',
  '#5d4037',
  '#212121',
  '#827717',
  '#283593',
] as const

/**
 * Et opphold lenger enn dette mellom to punkter deler sporet.
 *
 * Telefonen sender minst hvert minutt og klokka hvert halve. Et hull på ti
 * minutter er et dekningshull eller en pause i delingen, og en rett strek
 * tvers over terrenget ville sagt at noen gikk der.
 */
export const SPOR_HULL_MS = 10 * 60_000

/** Et spor slik dialogen og kartet ser det. */
export interface Sporvalg {
  enhet: string
  navn: string
  farge: string
  antall: number
  /** Når første punkt kom, ms. */
  start: number
  /** Når siste punkt kom, ms. */
  sist: number
}

/** Forstavelsen et opplastet spor får, så det kan stå i samme liste som lagets. */
export const FILSPOR = 'fil:'

/** Om sporet er en opplastet fil, se lib/sporfil.ts, og ikke et loggspor fra laget. */
export function erFilspor(enhet: string): boolean {
  return enhet.startsWith(FILSPOR)
}

/**
 * Et spor slik lista tar det: punktene, eller — for et løpsspor som ikke er
 * hentet ennå — det serveren sa om dem.
 */
export interface Sporkilde {
  enhet: string
  navn: string
  punkter: readonly [number, number, number][]
  /** Pulsen i sporet, `[ms, slag i minuttet]`, når fila hadde den og brukeren kan se den. */
  puls?: readonly [number, number][]
  info?: { antall: number; start: number; sist: number }
}

/** Sporene sortert på navn, med en farge hver som står fast så lenge lista gjør det. */
export function sporvalg(spor: readonly Sporkilde[]): Sporvalg[] {
  return [...spor]
    .filter((s) => s.punkter.length > 0 || s.info)
    .sort(
      (a, b) =>
        a.navn.localeCompare(b.navn, 'nb') || a.enhet.localeCompare(b.enhet),
    )
    .map((s, i) => ({
      enhet: s.enhet,
      navn: s.navn,
      farge: SPORFARGER[i % SPORFARGER.length],
      antall: s.info?.antall ?? s.punkter.length,
      start: s.info?.start ?? s.punkter[0][2],
      sist: s.info?.sist ?? s.punkter[s.punkter.length - 1][2],
    }))
}

/**
 * Om sporet er ditt, og du dermed kan slette det.
 *
 * Telefonens eget spor kjennes på enhets-id-en. Klokka har ingen id appen
 * vet om: serveren gir den `klokke-…` og navnet den ble koblet med, som er
 * signaturen din. Det er ingen sikkerhetsgrense — alle i laget har samme
 * nøkkel — bare et svar på «hvilke spor er mine».
 */
export function erMittSpor(
  spor: { enhet: string; navn: string },
  egenEnhet: string | undefined,
  signatur: string | undefined,
): boolean {
  if (egenEnhet && spor.enhet === egenEnhet) return true
  return Boolean(signatur) && spor.enhet.startsWith('klokke-') && spor.navn === signatur
}

/** Deler punktene der det går mer enn `SPOR_HULL_MS` mellom to av dem. */
export function delISegmenter<T>(
  punkter: readonly [number, number, number][],
  tilPunkt: (lat: number, lon: number) => T,
): T[][] {
  const segmenter: T[][] = []
  let nå: T[] = []
  let forrige: number | null = null
  for (const [lat, lon, tid] of punkter) {
    if (forrige !== null && tid - forrige > SPOR_HULL_MS) {
      segmenter.push(nå)
      nå = []
    }
    nå.push(tilPunkt(lat, lon))
    forrige = tid
  }
  segmenter.push(nå)
  return segmenter.filter((s) => s.length > 0)
}
