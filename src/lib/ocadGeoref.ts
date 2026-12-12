import { projDefinition, type MapCrs } from './geo'
import type { ProjectedGeoref } from './types'

/**
 * Georeferering hentet rett fra kartfila.
 *
 * Mange orienteringskart oppgir hvilket koordinatsystem de er tegnet i — både
 * nyere OCAD-løypefiler og vanlige bakgrunnskart. Når de gjør det, slipper
 * brukeren å kalibrere manuelt ute i skogen, og nøyaktigheten blir vesentlig
 * bedre enn to punkter avlest med håndholdt GPS.
 *
 * Kilden til løypene spiller ingen rolle: både Purple Pen-filer og
 * OCAD-løyper bruker kartets eget koordinatsystem, så georefereringen følger
 * av bakgrunnskartet alene.
 */

/** Georefereringen slik ocad2geojson leverer den. */
export interface OcadCrs {
  easting: number
  northing: number
  scale: number
  code?: number | null
  name?: string | null
  /** Grivasjonen, i **radianer**. NaN når kartfila ikke oppgir noen. */
  grivation?: number | null
}

/**
 * Kartfilas georeferering, oversatt til appens enheter.
 *
 * ocad2geojson regner grivasjonen om til radianer med én gang den leser fila
 * (`ocad-reader/crs.js`: `grivation / 180 * PI`), mens resten av appen holder
 * seg til grader. Uten denne oversettelsen blir 4° til 0,07 — praktisk talt
 * ingen dreining — og løypene står skjevt i forhold til kartbildet uten at noe
 * ser galt ut i koden. Det er én linje, og den hører hjemme på ett sted.
 */
export function mapCrsFraOcad(crs: OcadCrs): MapCrs {
  const rad = Number(crs.grivation)
  return {
    easting: crs.easting,
    northing: crs.northing,
    scale: crs.scale,
    // Er kartet georeferert, slipper brukeren å kalibrere manuelt.
    code: crs.code ?? null,
    name: crs.name ?? null,
    grivation: Number.isFinite(rad) ? (rad * 180) / Math.PI : 0,
  }
}

/** Navnet på koordinatsystemet, til visning. */
export function crsLabel(source: MapCrs | ProjectedGeoref): string {
  const isGeoref = 'kind' in source
  const name = isGeoref ? source.crsName : source.name
  if (name) return name
  const code = isGeoref ? source.epsg : source.code
  return code ? `EPSG:${code}` : 'ukjent koordinatsystem'
}

/**
 * Lager georeferering ut fra kartets eget koordinatsystem.
 * Returnerer null hvis kartet ikke er georeferert, eller bruker et
 * koordinatsystem vi ikke kan regne om trygt.
 */
export function georefFromMap(crs: MapCrs): ProjectedGeoref | null {
  if (!crs.code || !projDefinition(crs.code)) return null

  return {
    kind: 'projeksjon',
    epsg: crs.code,
    crsName: crs.name ?? undefined,
    easting: crs.easting,
    northing: crs.northing,
    scale: crs.scale,
    grivation: crs.grivation ?? 0,
  }
}
