import { describe, expect, it } from 'vitest'
import { haversineM, mmToWgs84, wgs84ToMm } from './geo'
import { georefFromMap } from './ocadGeoref'
import {
  georefererRaster,
  mmTilPiksel,
  pikselTilMm,
  pikselTilWgs84,
  plasserIRamme,
  punktavvikM,
  punktspredning,
  rasterDpi,
  rasterformat,
  ruteinndeling,
  utmEpsg,
} from './rasterkart'
import type { ProjectedGeoref, Rasterpunkt } from './types'

/**
 * Et tenkt kart over Jegersberg: 1:10 000, skannet i 300 dpi, tegnet mot
 * magnetisk nord fire grader øst for rutenettet. Fasiten er en vanlig
 * projisert georeferering, og bildet er papiret piksel for piksel.
 */
const STØRRELSE = { bredde: 2480, høyde: 3508 }
const MM_PER_PIKSEL = 25.4 / 300
const FASIT: ProjectedGeoref = {
  kind: 'projeksjon',
  epsg: 25832,
  easting: 441000,
  northing: 6447000,
  scale: 10000,
  grivation: 4,
}

/** Punktet i terrenget som ligger under en piksel i det tenkte kartet. */
function punkt(px: number, py: number): Rasterpunkt {
  const { lat, lon } = mmToWgs84(
    FASIT,
    px * MM_PER_PIKSEL,
    (STØRRELSE.høyde - py) * MM_PER_PIKSEL,
  )
  return { px, py, lat, lon }
}

const PUNKTER = [punkt(200, 300), punkt(2200, 500), punkt(1300, 3200)]

describe('rasterformat', () => {
  it('kjenner igjen PNG og JPEG på de første bytene', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
    expect(rasterformat(png.buffer)).toBe('image/png')
    expect(rasterformat(jpeg.buffer)).toBe('image/jpeg')
  })

  it('tar ikke en OCAD-fil eller en tom fil for et bilde', () => {
    expect(rasterformat(new Uint8Array([0xad, 0x0c, 0x07, 0x00]).buffer)).toBeNull()
    expect(rasterformat(new ArrayBuffer(0))).toBeNull()
  })
})

describe('utmEpsg', () => {
  it('velger ETRS89-sona stedet ligger i', () => {
    expect(utmEpsg(58.15, 8.0)).toBe(25832)
    expect(utmEpsg(69.65, 18.95)).toBe(25834)
  })

  it('faller tilbake på WGS84 utenfor Europa', () => {
    expect(utmEpsg(40.7, -74.0)).toBe(32618)
    expect(utmEpsg(-33.9, 151.2)).toBe(32756)
  })
})

describe('georefererRaster', () => {
  it('finner tilbake til ramma kartet ble tegnet i', () => {
    const pl = georefererRaster(PUNKTER, STØRRELSE, 10000)

    expect(pl.ramme.code).toBe(25832)
    expect(pl.ramme.scale).toBe(10000)
    expect(pl.ramme.grivation).toBeCloseTo(4, 3)
    expect(pl.ramme.easting).toBeCloseTo(441000, 1)
    expect(pl.ramme.northing).toBeCloseTo(6447000, 1)
    expect(pl.avvikM).toBeLessThan(0.01)
    expect(rasterDpi(pl)).toBeCloseTo(300, 1)
  })

  it('legger bildet med nedre venstre hjørne i origo', () => {
    const pl = georefererRaster(PUNKTER, STØRRELSE, 10000)
    const [vt, ht, hb, vb] = pl.hjørner

    expect(vb).toEqual({ x: 0, y: 0 })
    expect(hb.y).toBe(0)
    expect(vt.x).toBe(0)
    expect(ht.x).toBeCloseTo(STØRRELSE.bredde * MM_PER_PIKSEL, 2)
    expect(ht.y).toBeCloseTo(STØRRELSE.høyde * MM_PER_PIKSEL, 2)
  })

  it('gir en georeferering der et sted i bildet havner riktig i terrenget', () => {
    const pl = georefererRaster(PUNKTER, STØRRELSE, 10000)
    // Et sted som ikke var blant punktene.
    const fasit = punkt(1800, 2900)
    const funnet = pikselTilWgs84(pl, 1800, 2900)!

    expect(haversineM(funnet.lat, funnet.lon, fasit.lat, fasit.lon)).toBeLessThan(0.05)

    // Og samme vei som resten av appen går: fra GPS til kartmillimeter.
    const georef = georefFromMap(pl.ramme)!
    const [x, y] = wgs84ToMm(georef, fasit.lat, fasit.lon)
    const { px, py } = mmTilPiksel(pl, x, y)
    expect(px).toBeCloseTo(1800, 0)
    expect(py).toBeCloseTo(2900, 0)
  })

  it('lar målestokken bestemme hvor stor en millimeter er, ikke hvor kartet ligger', () => {
    const tiTusen = georefererRaster(PUNKTER, STØRRELSE, 10000)
    const femTusen = georefererRaster(PUNKTER, STØRRELSE, 5000)

    expect(rasterDpi(femTusen)).toBeCloseTo(150, 1)
    const a = pikselTilWgs84(tiTusen, 1000, 1000)!
    const b = pikselTilWgs84(femTusen, 1000, 1000)!
    expect(haversineM(a.lat, a.lon, b.lat, b.lon)).toBeLessThan(0.01)
  })

  it('holder oppløsningen fra løypefila, også når punktene er litt unøyaktige', () => {
    // Punktene pekt ut et par meter feil, mest i den ene retningen: en fri
    // tilpasning ville strukket kartet, men millimeterne til postene i en
    // Purple Pen-fil står fast.
    const unøyaktige = PUNKTER.map((p, i) => ({ ...p, lat: p.lat + (i - 1) * 0.00002 }))
    const pl = georefererRaster(unøyaktige, STØRRELSE, 10000, 300)

    expect(rasterDpi(pl)).toBeCloseTo(300, 6)
    expect(pl.ramme.scale).toBe(10000)
    expect(pl.ramme.grivation).toBeCloseTo(4, 0)
    expect(pl.hjørner[1].x).toBeCloseTo(STØRRELSE.bredde * MM_PER_PIKSEL, 6)
    const a = pikselTilWgs84(pl, 1000, 1000)!
    const fasit = punkt(1000, 1000)
    expect(haversineM(a.lat, a.lon, fasit.lat, fasit.lon)).toBeLessThan(5)
  })

  it('viser feil oppløsning som avvik framfor å rette den', () => {
    const pl = georefererRaster(PUNKTER, STØRRELSE, 10000, 200)
    expect(rasterDpi(pl)).toBeCloseTo(200, 6)
    expect(pl.avvikM).toBeGreaterThan(10)
  })

  it('viser et punkt pekt ut på feil sted som avvik', () => {
    const feil = { ...PUNKTER[2], lat: PUNKTER[2].lat + 0.0005 } // vel 50 meter nord
    const pl = georefererRaster(
      [PUNKTER[0], PUNKTER[1], feil, punkt(400, 3000)],
      STØRRELSE,
      10000,
    )

    expect(pl.avvikM).toBeGreaterThan(10)
    const avvik = punktavvikM(pl)
    expect(avvik).toHaveLength(4)
    expect(Math.max(...avvik)).toBe(avvik[2])
  })

  it('nekter å regne på punkter som ligger på samme sted i bildet', () => {
    expect(() =>
      georefererRaster([PUNKTER[0], { ...PUNKTER[1], px: 200, py: 300 }], STØRRELSE, 10000),
    ).toThrow(/samme sted/)
    expect(() => georefererRaster([PUNKTER[0]], STØRRELSE, 10000)).toThrow(/minst to/)
  })
})

describe('piksler og millimeter', () => {
  it('går fram og tilbake uten å miste stedet', () => {
    const pl = georefererRaster(PUNKTER, STØRRELSE, 10000)
    const mm = pikselTilMm(pl, 620, 1754)
    const tilbake = mmTilPiksel(pl, mm.x, mm.y)

    expect(tilbake.px).toBeCloseTo(620, 6)
    expect(tilbake.py).toBeCloseTo(1754, 6)
    // Bildets y går nedover, kartets oppover.
    expect(mm.y).toBeCloseTo((STØRRELSE.høyde - 1754) * MM_PER_PIKSEL, 3)
  })
})

describe('punktspredning', () => {
  it('måler største avstand mellom punktene mot bildets diagonal', () => {
    expect(punktspredning(PUNKTER, STØRRELSE)).toBeGreaterThan(0.6)
    expect(
      punktspredning([punkt(1000, 1000), punkt(1100, 1000), punkt(1000, 1100)], STØRRELSE),
    ).toBeLessThan(0.05)
  })
})

describe('ruteinndeling', () => {
  it('dekker hele bildet uten hull eller overlapp', () => {
    const ruter = ruteinndeling(7016, 9933)
    const areal = ruter.reduce((s, r) => s + r.sb * r.sh, 0)

    expect(areal).toBe(7016 * 9933)
    expect(Math.max(...ruter.map((r) => r.sx + r.sb))).toBe(7016)
    expect(Math.max(...ruter.map((r) => r.sy + r.sh))).toBe(9933)
  })

  it('skalerer et svært bilde ned så rutene får plass i en tekstur', () => {
    const ruter = ruteinndeling(7016, 9933)

    expect(Math.max(...ruter.map((r) => Math.max(r.b, r.h)))).toBeLessThanOrEqual(2048)
    expect(ruter.reduce((s, r) => s + r.b * r.h, 0)).toBeLessThanOrEqual(28.5e6)
  })

  it('lar et bilde som er smått nok i piksler stå uskalert', () => {
    const ruter = ruteinndeling(5000, 3000)

    expect(ruter.every((r) => r.b === r.sb && r.h === r.sh)).toBe(true)
  })
})

describe('plasserIRamme', () => {
  // Arrangementet har alt et kart, og postene står i ramma til det. Et nytt
  // bilde av det samme terrenget — her i dobbel oppløsning og et annet utsnitt
  // — skal legges inn uten at postene flytter seg.
  const NY = { bredde: 3000, høyde: 2000 }
  const NY_MM_PER_PIKSEL = 25.4 / 600
  /** Det nye bildets nedre venstre hjørne, i den gamle rammas millimeter. */
  const FORSKJØVET = { x: 40, y: 55 }

  function nyttPunkt(px: number, py: number): Rasterpunkt {
    const { lat, lon } = mmToWgs84(
      FASIT,
      FORSKJØVET.x + px * NY_MM_PER_PIKSEL,
      FORSKJØVET.y + (NY.høyde - py) * NY_MM_PER_PIKSEL,
    )
    return { px, py, lat, lon }
  }

  const ramme = { ...georefererRaster(PUNKTER, STØRRELSE, 10000).ramme }
  const punkter = [nyttPunkt(100, 150), nyttPunkt(2800, 300), nyttPunkt(1500, 1900)]

  it('beholder ramma og legger bildet der det hører hjemme i den', () => {
    const pl = plasserIRamme(punkter, NY, FASIT, ramme)

    expect(pl.ramme).toEqual(ramme)
    const [vt, ht, hb, vb] = pl.hjørner
    expect(vb.x).toBeCloseTo(FORSKJØVET.x, 2)
    expect(vb.y).toBeCloseTo(FORSKJØVET.y, 2)
    expect(hb.x).toBeCloseTo(FORSKJØVET.x + NY.bredde * NY_MM_PER_PIKSEL, 2)
    expect(vt.y).toBeCloseTo(FORSKJØVET.y + NY.høyde * NY_MM_PER_PIKSEL, 2)
    expect(ht.x).toBeCloseTo(hb.x, 2)
    expect(pl.avvikM).toBeLessThan(0.05)
    expect(rasterDpi(pl)).toBeCloseTo(600, 0)
  })

  it('lar en post stå på samme sted i terrenget under det nye bildet', () => {
    const pl = plasserIRamme(punkter, NY, FASIT, ramme)
    // En post i den gamle ramma, og stedet i det nye bildet som viser den.
    const post = { x: 70, y: 80 }
    const { px, py } = mmTilPiksel(pl, post.x, post.y)
    const iBildet = pikselTilWgs84(pl, px, py, FASIT)!
    const iTerrenget = mmToWgs84(FASIT, post.x, post.y)

    expect(haversineM(iBildet.lat, iBildet.lon, iTerrenget.lat, iTerrenget.lon)).toBeLessThan(0.01)
    expect(px).toBeCloseTo((post.x - FORSKJØVET.x) / NY_MM_PER_PIKSEL, 0)
    expect(py).toBeCloseTo(NY.høyde - (post.y - FORSKJØVET.y) / NY_MM_PER_PIKSEL, 0)
  })

  it('måler avviket i meter, mot georefereringen som gjelder', () => {
    const feil = { ...punkter[2], lat: punkter[2].lat + 0.0005 }
    const pl = plasserIRamme([punkter[0], punkter[1], feil, nyttPunkt(300, 1800)], NY, FASIT, ramme)

    expect(pl.avvikM).toBeGreaterThan(10)
    const avvik = punktavvikM(pl, FASIT)
    expect(Math.max(...avvik)).toBe(avvik[2])
  })
})
