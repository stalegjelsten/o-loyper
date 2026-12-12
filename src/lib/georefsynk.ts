/**
 * Georefereringen, delt mellom enhetene i et arrangement.
 *
 * Georefereringen lages på én enhet — punkter pekt ut i et flyfoto på PC-en
 * kvelden før, eller poster dratt på plass — men brukes på alle: telefonen som
 * forsyner klokka med posisjoner, og den som laster ned KMZ-en. Lå den bare
 * lokalt, fikk telefonen kartfilas egen georeferering selv om den var rettet
 * på PC-en, og klokka viste postene titalls meter feil.
 *
 * Det finnes én gjeldende georeferering per arrangement, og den sist lagrede
 * vinner. To georefereringer kan ikke flettes: de er hver sin måling av hvor
 * kartet ligger, og en blanding av dem er ingen av dem.
 *
 * `georef: null` betyr at georefereringen er nullstilt, og at kartfilas egen
 * gjelder. Det må også deles, ellers ville en nullstilling på én enhet blitt
 * overkjørt av den gamle kalibreringen fra en annen ved neste synk.
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */
import type { CalibrationPoint, Georef } from './types'

export interface DeltGeoref {
  /** Georefereringen, eller `null` når kartfilas egen gjelder. */
  georef: Georef | null
  /** Når den ble lagret på enheten der den ble laget, som ISO-tid. */
  at: string
}

/** Lokal tilstand for synken: når georefereringen sist ble endret, og om det er sendt. */
export interface Georefsynk {
  endret: string
  usendt: boolean
}

/** Hva en synk skal gjøre med georefereringen. */
export type Georefvalg =
  | { t: 'send'; at: string }
  | { t: 'hent'; delt: DeltGeoref }
  | { t: 'ingenting' }

/**
 * Bestemmer hva synken skal gjøre, ut fra det enheten har og det serveren har.
 *
 * `lokal` er om enheten har en lagret georeferering. En enhet med en lagret
 * georeferering, men uten `synk`, har den fra før georefereringen ble delt.
 * Den sendes bare når serveren ikke har noen: har serveren en, er den lagret
 * med vilje etter at delingen kom, og er nyere enn den gamle.
 */
export function velgGeorefsynk(
  synk: Georefsynk | undefined,
  lokal: boolean,
  fjern: DeltGeoref | null,
  nå: string,
): Georefvalg {
  if (synk?.usendt) {
    if (!fjern || fjern.at <= synk.endret) return { t: 'send', at: synk.endret }
    return { t: 'hent', delt: fjern }
  }
  if (!synk && lokal && !fjern) return { t: 'send', at: nå }
  if (fjern && (!synk || fjern.at > synk.endret)) return { t: 'hent', delt: fjern }
  return { t: 'ingenting' }
}

const MAKS_PUNKTER = 100

/** Hvor mange justeringer inni hverandre som godtas. Appen lager aldri mer enn én. */
const MAKS_DYBDE = 3

/** En delt georeferering fra en kropp, eller `null` når den ikke ser riktig ut. */
export function lesDeltGeoref(rå: unknown): DeltGeoref | null {
  if (!rå || typeof rå !== 'object') return null
  const { georef, at } = rå as Record<string, unknown>
  if (typeof at !== 'string' || at.length > 40 || !Number.isFinite(Date.parse(at))) {
    return null
  }
  if (georef === null) return { georef: null, at }
  if (!erGeoref(georef, 0)) return null
  return { georef, at }
}

function erGeoref(verdi: unknown, dybde: number): verdi is Georef {
  if (!verdi || typeof verdi !== 'object' || dybde > MAKS_DYBDE) return false
  const g = verdi as Record<string, unknown>
  if (g.kind === 'kalibrering') {
    if (!erPunkter(g.points) || (g.points as unknown[]).length === 0) return false
    if (![g.a, g.b, g.tx, g.ty].every(erTall)) return false
    if (g.epsg !== undefined && !Number.isInteger(g.epsg)) return false
  } else if (g.kind === 'projeksjon') {
    if (!Number.isInteger(g.epsg)) return false
    if (![g.easting, g.northing, g.scale, g.grivation].every(erTall)) return false
  } else {
    return false
  }
  if (g.justering === undefined) return true
  if (!g.justering || typeof g.justering !== 'object') return false
  const { ankre, basis } = g.justering as Record<string, unknown>
  return erPunkter(ankre) && erGeoref(basis, dybde + 1)
}

function erPunkter(verdi: unknown): verdi is CalibrationPoint[] {
  if (!Array.isArray(verdi) || verdi.length > MAKS_PUNKTER) return false
  return verdi.every((p) => {
    if (!p || typeof p !== 'object') return false
    const { x, y, lat, lon } = p as Record<string, unknown>
    return [x, y, lat, lon].every(erTall)
  })
}

function erTall(verdi: unknown): verdi is number {
  return typeof verdi === 'number' && Number.isFinite(verdi)
}
