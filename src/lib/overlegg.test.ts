import { describe, expect, it } from 'vitest'
import {
  avviksstreker,
  hvittTilGjennomsiktig,
  kalibreringsavvik,
  overleggHjørner,
  overleggStørrelse,
} from './overlegg'
import { fitGeoref, haversineM, mmToWgs84 } from './geo'
import type { CalibrationPoint } from './types'

const piksel = (r: number, g: number, b: number, a = 255) => {
  const px = new Uint8ClampedArray([r, g, b, a])
  hvittTilGjennomsiktig(px)
  return Array.from(px)
}

/** Pikselen lagt oppå hvitt igjen, slik den ville sett ut på papir. */
const påHvitt = ([r, g, b, a]: number[]) =>
  [r!, g!, b!].map((c) => Math.round((c * a!) / 255 + 255 * (1 - a! / 255)))

describe('hvittTilGjennomsiktig', () => {
  it('gjør hvitt helt gjennomsiktig', () => {
    expect(piksel(255, 255, 255)[3]).toBe(0)
  })

  it('lar svart stå helt dekkende', () => {
    expect(piksel(0, 0, 0)).toEqual([0, 0, 0, 255])
  })

  it('gjør lyse farger delvis gjennomsiktige, med samme farge på papir', () => {
    // Lyst gult, som åpen mark.
    const gul = piksel(255, 221, 154)
    expect(gul[3]).toBeGreaterThan(80)
    expect(gul[3]).toBeLessThan(120)
    expect(påHvitt(gul)).toEqual([255, 221, 154])
    // Grønt.
    expect(påHvitt(piksel(139, 200, 100))).toEqual([139, 200, 100])
  })

  it('lar gjennomsiktige piksler forbli gjennomsiktige', () => {
    expect(piksel(0, 0, 0, 0)[3]).toBe(0)
  })
})

describe('overleggStørrelse', () => {
  it('lar den lengste siden få hele bredden', () => {
    expect(overleggStørrelse({ minX: 0, minY: 0, maxX: 400, maxY: 200 }, 4000)).toEqual({
      skala: 10,
      bredde: 4000,
      høyde: 2000,
    })
  })

  it('gir opp et tomt område', () => {
    expect(overleggStørrelse({ minX: 0, minY: 0, maxX: 0, maxY: 10 })).toBeNull()
  })
})

describe('overleggHjørner', () => {
  it('gir hjørnene med klokka fra øverst til venstre, som lengde og bredde', () => {
    // Kart-mm rett til grader, med y oppover: nord er størst y.
    const hj = overleggHjørner({ minX: 1, minY: 2, maxX: 3, maxY: 4 }, (x, y) => ({
      lon: x,
      lat: y,
    }))
    expect(hj).toEqual([
      [1, 4],
      [3, 4],
      [3, 2],
      [1, 2],
    ])
  })
})

describe('kalibreringsavvik', () => {
  // Tre punkter på 1:10 000, 10 mm = 100 m; det tredje er pekt ut 30 m for
  // langt øst.
  const mPerGradLon = 111_320 * Math.cos((58.18 * Math.PI) / 180)
  const punkter: CalibrationPoint[] = [
    { x: 0, y: 0, lat: 58.18, lon: 7.91, kilde: 'kart' },
    { x: 100, y: 0, lat: 58.18, lon: 7.91 + 1000 / mPerGradLon, kilde: 'kart' },
    { x: 0, y: 100, lat: 58.18 + 1000 / 111_320, lon: 7.91 + 30 / mPerGradLon, kilde: 'kart' },
  ]
  const georef = fitGeoref(punkter, 10_000)
  const avvik = kalibreringsavvik(punkter, (x, y) => mmToWgs84(georef, x, y), haversineM)

  it('nummererer punktene fra 1, og har terrengposisjonen som [lengde, bredde]', () => {
    expect(avvik.map((a) => a.nr)).toEqual([1, 2, 3])
    expect(avvik[0]!.terreng).toEqual([7.91, 58.18])
  })

  it('viser at punktene ikke er enige når ett av dem bommer', () => {
    expect(Math.max(...avvik.map((a) => a.meter))).toBeGreaterThan(5)
    // Kartets plassering er der avstanden er målt til.
    const [lon, lat] = avvik[2]!.kart
    expect(haversineM(punkter[2]!.lat, punkter[2]!.lon, lat, lon)).toBeCloseTo(avvik[2]!.meter, 6)
  })

  it('er null når to punkter bestemmer kalibreringen alene', () => {
    const to = punkter.slice(0, 2)
    const g = fitGeoref(to, 10_000)
    const a = kalibreringsavvik(to, (x, y) => mmToWgs84(g, x, y), haversineM)
    expect(Math.max(...a.map((p) => p.meter))).toBeLessThan(0.01)
  })

  it('gir én strek per punkt, fra kartet til terrenget', () => {
    const streker = avviksstreker(avvik)
    expect(streker.features).toHaveLength(3)
    expect(streker.features[2]!.geometry.coordinates).toEqual([avvik[2]!.kart, avvik[2]!.terreng])
  })
})
