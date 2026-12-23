import { readFileSync } from 'node:fs'
import { readOcad } from 'ocad2geojson'
import { describe, expect, it } from 'vitest'
import { mmToWorld, projeksjonTilWgs84, type MapCrs } from './geo'
import { bildeDpi, georefererKartfil, georefFraPunkter, pikselTilKartMm, type Kartfilbilde } from './kartarkivGeoref'
import { mapCrsFraOcad } from './ocadGeoref'
import type { Rasterpunkt } from './types'

const bilde: Kartfilbilde = {
  område: { minX: -200, minY: -150, maxX: 200, maxY: 150 },
  bredde: 4000,
  høyde: 3000,
}

const fasit: MapCrs = {
  easting: 598000,
  northing: 6460000,
  scale: 10000,
  code: 25832,
  grivation: 3.5,
}

/** Et punkt i bildet og der det ligger i terrenget, etter fasiten. */
function punkt(px: number, py: number): Rasterpunkt {
  const { x, y } = pikselTilKartMm(bilde, px, py)
  const [øst, nord] = mmToWorld(x, y, fasit)
  const { lat, lon } = projeksjonTilWgs84(25832, øst, nord)
  return { px, py, lat, lon }
}

describe('kartarkivGeoref', () => {
  it('regner pikslene om til kartets millimeter, med y oppover', () => {
    expect(pikselTilKartMm(bilde, 0, 0)).toEqual({ x: -200, y: 150 })
    expect(pikselTilKartMm(bilde, 4000, 3000)).toEqual({ x: 200, y: -150 })
    expect(bildeDpi(bilde)).toBeCloseTo(254)
  })

  it('finner origo og grivasjonen igjen av punktene', () => {
    const svar = georefFraPunkter(bilde, [punkt(300, 400), punkt(3500, 600), punkt(2000, 2700)], 10000)
    expect(svar.code).toBe(25832)
    expect(svar.easting).toBeCloseTo(598000, 0)
    expect(svar.northing).toBeCloseTo(6460000, 0)
    expect(svar.grivation).toBeCloseTo(3.5, 3)
    expect(svar.avvikM).toBeLessThan(0.5)
  })

  it('gir en fil som kartleseren ser som georeferert', async () => {
    const b = readFileSync('src/assets/ocad2018-loypemal.ocd')
    const fil = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
    const før = mapCrsFraOcad((await readOcad(Buffer.from(fil))).getCrs())
    const ut = georefererKartfil(
      fil,
      bilde,
      [punkt(300, 400), punkt(3500, 600), punkt(2000, 2700)],
      fasit.scale,
    )
    const etter = mapCrsFraOcad((await readOcad(Buffer.from(ut))).getCrs())
    expect(etter.code).toBe(25832)
    // Målestokken står som i fila.
    expect(etter.scale).toBe(før.scale)
    expect(etter.grivation).toBeCloseTo(3.5, 3)
    expect(etter.easting).toBeCloseTo(598000, 0)
  })

  it('vil ha minst to punkter', () => {
    expect(() => georefFraPunkter(bilde, [punkt(0, 0)], 10000)).toThrow()
  })
})
