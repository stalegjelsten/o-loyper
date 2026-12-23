import { helmert, wgs84TilProjeksjon } from './geo'
import { skrivGeoreferering, type NyGeoreferering } from './ocadKoordinatsystem'
import { utmEpsg } from './rasterkart'
import type { Rasterpunkt } from './types'

/**
 * Å georeferere et kart i kartarkivet for hånd, når fila ikke er det fra før.
 *
 * Kartfila tegnes som ett bilde (`overlegg` i utskriftsmotoren, med
 * utstrekningen i kartets millimeter), og brukeren peker ut de samme stedene i
 * bildet og i et bakgrunnskart i `GeorefDialog`. Punktene regnes tilbake til
 * kartets millimeter, og med målestokken fra fila gir de origo og grivasjon
 * (bare dreining og flytting, ikke strekk — målestokken står), som skrives
 * inn i skalaparameteret i en kopi av fila (`skrivGeoreferering`). Da er fila
 * georeferert som om det var gjort i OCAD, og alt annet i appen ser den slik.
 */

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/** Bildet av kartfila: utstrekningen i kartets millimeter, og størrelsen i piksler. */
export interface Kartfilbilde {
  område: Boks
  bredde: number
  høyde: number
}

/** Et punkt i bildet til kartets millimeter (y oppover, som i fila). */
export function pikselTilKartMm(bilde: Kartfilbilde, px: number, py: number): { x: number; y: number } {
  const { område: o } = bilde
  return {
    x: o.minX + (px / bilde.bredde) * (o.maxX - o.minX),
    y: o.maxY - (py / bilde.høyde) * (o.maxY - o.minY),
  }
}

/** Bildets oppløsning i punkter per tomme på kartet, til `GeorefDialog` (`dpi`). */
export function bildeDpi(bilde: Kartfilbilde): number {
  return 25.4 / ((bilde.område.maxX - bilde.område.minX) / bilde.bredde)
}

/**
 * Origo, grivasjon og UTM-sonen punktene gir, med målestokken fra fila, og
 * restavviket i meter.
 */
export function georefFraPunkter(
  bilde: Kartfilbilde,
  punkter: Rasterpunkt[],
  målestokk: number,
): NyGeoreferering & { avvikM: number } {
  if (punkter.length < 2) throw new Error('Trenger minst to punkter for å georeferere kartet.')
  if (!(målestokk > 0)) throw new Error('Kartet mangler målestokk.')
  const midtLat = punkter.reduce((s, p) => s + p.lat, 0) / punkter.length
  const midtLon = punkter.reduce((s, p) => s + p.lon, 0) / punkter.length
  const code = utmEpsg(midtLat, midtLon)
  const { a, b, tx, ty, rmse } = helmert(
    punkter.map((p) => pikselTilKartMm(bilde, p.px, p.py)),
    punkter.map((p) => wgs84TilProjeksjon(code, p.lat, p.lon)),
    målestokk / 1000,
  )
  return {
    easting: tx,
    northing: ty,
    // Helmert-transformen dreier med positiv vinkel, grivasjonen med negativ.
    // Se `papirDreining` i lib/geo.ts.
    grivation: (-Math.atan2(b, a) * 180) / Math.PI,
    code,
    avvikM: rmse,
  }
}

/** Kartfila med georefereringen punktene gir, skrevet inn i en kopi. */
export function georefererKartfil(
  fil: ArrayBuffer,
  bilde: Kartfilbilde,
  punkter: Rasterpunkt[],
  målestokk: number,
): ArrayBuffer {
  return skrivGeoreferering(fil, georefFraPunkter(bilde, punkter, målestokk))
}
