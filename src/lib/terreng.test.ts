import { describe, expect, it } from 'vitest'
import { mmToSynth, projeksjonTilWgs84, type MapCrs } from './geo'
import {
  flisdybde,
  friSikt,
  kanTerreng,
  kartboks,
  lagTerreng,
  SKRÅ,
  SKRÅ_MEST,
  terrengflis,
  terrenghøyde,
  terrengprojeksjon,
} from './terreng'
import type { Georef } from './types'

/** Et kart i 1:10 000 uten dreining, med origo midt i en rute på 1000 m. */
const crs: MapCrs = { easting: 500_000, northing: 6_500_000, scale: 10_000, code: 25832, grivation: 0 }
const georef: Georef = {
  kind: 'projeksjon',
  epsg: 25832,
  easting: 500_000,
  northing: 6_500_000,
  scale: 10_000,
  grivation: 0,
} as Georef
const affin = terrengprojeksjon(georef, { x: 0, y: 0 })!.affin
const utm = { minX: 499_500, minY: 6_499_500, maxX: 500_500, maxY: 6_500_500 }

/** 100 × 100 ruter på 10 m, med høyden `f(øst, nord)` i meter fra midten. */
function terreng(f: (e: number, n: number) => number) {
  const z = new Float32Array(100 * 100)
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) z[y * 100 + x] = f(-495 + x * 10, 495 - y * 10)
  return lagTerreng({ bredde: 100, høyde: 100, z }, utm, affin, 10)
}

describe('veien fra kartet til høydene', () => {
  it('er kartets egen når det er georeferert i en sone Kartverket har', () => {
    const p = terrengprojeksjon(georef, { x: 0, y: 0 })!
    expect(p.epsg).toBe(25832)
    // Én millimeter er ti meter.
    expect(p.affin.map((v) => Math.round(v))).toEqual([10, 0, 0, 10, 500_000, 6_500_000])
  })

  it('regnes ut for en kalibrering uten sone', () => {
    const midt = projeksjonTilWgs84(25832, 500_000, 6_500_000)
    const kalibrert: Georef = {
      kind: 'kalibrering',
      points: [{ x: 0, y: 0, lat: midt.lat, lon: midt.lon }],
      a: 10,
      b: 0,
      tx: 0,
      ty: 0,
      rmseM: 0,
    } as unknown as Georef
    const p = terrengprojeksjon(kalibrert, { x: 0, y: 0 })!
    expect(p.epsg).toBe(25832)
    const [a, b, c, d, e, f] = p.affin
    // Hundre millimeter er en kilometer, på noen få meter nær.
    expect(Math.abs(a * 100 + c * 0 + e - 501_000)).toBeLessThan(8)
    expect(Math.abs(b * 0 + d * 100 + f - 6_501_000)).toBeLessThan(8)
  })

  it('finnes ikke uten georeferering, eller utenfor Norge', () => {
    const bounds: [number, number, number, number] = [...mmToSynth(-50, -50, crs), ...mmToSynth(50, 50, crs)]
    expect(kanTerreng({ bounds, crs }, georef)).toBe(true)
    expect(kanTerreng({ bounds, crs }, null)).toBe(false)
    const alpene = { ...georef, northing: 5_200_000 } as Georef
    expect(kanTerreng({ bounds, crs: { ...crs, northing: 5_200_000 } }, alpene)).toBe(false)
    const boks = kartboks(bounds, crs)
    expect(boks.minX).toBeCloseTo(-50, 3)
    expect(boks.maxY).toBeCloseTo(50, 3)
  })
})

describe('terrenget', () => {
  it('gir høyden i meter over det laveste stedet', () => {
    // Stiger ti meter for hver hundrede mot øst.
    const t = terreng((e) => 200 + e / 10)
    expect(terrenghøyde(t, 0, 0)).toBeCloseTo(49.5, 0)
    expect(terrenghøyde(t, 20, 0) - terrenghøyde(t, 0, 0)).toBeCloseTo(20, 1)
    expect(terrenghøyde(t, 0, 20)).toBeCloseTo(terrenghøyde(t, 0, 0), 3)
  })

  it('går over i en slette utenfor modellen, og ikke i en klippe', () => {
    const t = terreng((e) => 200 + e / 10)
    const kant = terrenghøyde(t, 50, 0)
    const rett = terrenghøyde(t, 52, 0)
    expect(Math.abs(rett - kant)).toBeLessThan(1)
    expect(terrenghøyde(t, 300, 0)).toBeCloseTo(t.slette, 5)
    expect(terrenghøyde(t, -300, 200)).toBeCloseTo(t.slette, 5)
  })

  it('fyller hullene modellen har i sjøen', () => {
    const t = terreng((e, n) => (e > 200 ? NaN : n > 400 ? NaN : 30))
    expect([...t.z].every((v) => Number.isFinite(v))).toBe(true)
    expect(terrenghøyde(t, 40, 0)).toBeCloseTo(0, 5)
    // Et helt tomt område er flatt.
    expect([...terreng(() => NaN).z].every((v) => v === 0)).toBe(true)
  })
})

describe('høydeflisene', () => {
  const lonLatTilFlis = ([lon, lat]: [number, number], z: number) => {
    const n = 2 ** z
    const r = (lat * Math.PI) / 180
    return { x: ((lon + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n }
  }

  it('har den samme høyden på det samme stedet som terrenget', () => {
    const t = terreng((e, n) => 100 + e / 10 + n / 20)
    const z = 16
    for (const [x, y] of [
      [0, 0],
      [-20, 15],
      [33, -28],
    ]) {
      const p = lonLatTilFlis(mmToSynth(x, y, crs), z)
      const flis = { z, x: Math.floor(p.x), y: Math.floor(p.y) }
      const rgba = terrengflis(t, crs, flis)
      const i = Math.floor((p.x - flis.x) * 256)
      const j = Math.floor((p.y - flis.y) * 256)
      const [r, g, b, a] = rgba.subarray((j * 256 + i) * 4, (j * 256 + i) * 4 + 4)
      expect(a).toBe(255)
      expect(r * 256 + g + b / 256 - 32_768).toBeCloseTo(terrenghøyde(t, x, y), 0)
    }
  })

  it('hentes ikke dypere enn modellen er fin', () => {
    expect(flisdybde({ celle: 2 })).toBe(16)
    expect(flisdybde({ celle: 5 })).toBe(15)
    expect(flisdybde({ celle: 20 })).toBe(13)
    expect(flisdybde({ celle: 1000 })).toBe(9)
  })
})

describe('fri sikt', () => {
  const steder = [0, 20, 40].map((y) => ({ x: 0, y }))
  // Løperen løper nordover, så kameraet er i sør.
  const bak = [0, -1] as const

  it('ser like skrått ned på flatt land som ellers', () => {
    expect(friSikt(() => 0, steder, bak, 400, 10)).toBeCloseTo(SKRÅ)
  })

  it('ser brattere der bakken faller bort foran løperen, eller en kolle står i veien', () => {
    const nedover = friSikt((_x, y) => -y * 10 * 0.9, steder, bak, 400, 10)
    expect(nedover).toBeGreaterThan(SKRÅ + 0.1)
    const kolle = friSikt((_x, y) => (y < -5 && y > -8 ? 90 : 0), steder, bak, 400, 10)
    expect(kolle).toBeGreaterThan(SKRÅ + 0.1)
    expect(kolle).toBeLessThanOrEqual(SKRÅ_MEST)
  })

  it('bryr seg ikke om en motbakke', () => {
    expect(friSikt((_x, y) => y * 10 * 0.5, steder, bak, 400, 10)).toBeCloseTo(SKRÅ)
  })
})
