import { describe, expect, it } from 'vitest'
import {
  BILDE_PIKSLER,
  BLOKK_FLISER,
  FLIS_PIKSLER,
  MAKS_FLISER,
  METER_PER_PIKSEL,
  flisblokker,
  flisId,
  flisrutenett,
  lesFlisId,
  avbild,
  bildehjørne,
  lagAvbildning,
  lagKartflate,
  lesKlokkekart,
  STOR_PIKSLER,
  mmTilPiksel,
} from './klokkekart'

/**
 * En «georeferering» for et kart i 1:10 000 uten rotasjon: én millimeter er ti
 * meter, og en breddegrad er 111 km. Lengdegraden ganges med 2 for å late som
 * vi er på 60° nord.
 */
const M_PER_GRAD = 111_000
const tilWgs84 = (x: number, y: number) => ({
  lat: 60 + (y * 10) / M_PER_GRAD,
  lon: 10 + (x * 10 * 2) / M_PER_GRAD,
})
const tilMm = (lat: number, lon: number): [number, number] => [
  ((lon - 10) * M_PER_GRAD) / 20,
  ((lat - 60) * M_PER_GRAD) / 10,
]

describe('lagKartflate', () => {
  it('har plass til et helt bilde rundt hver post', () => {
    const poster = [{ x: 0, y: 0 }, { x: 100, y: 50 }]
    const flate = lagKartflate(poster, 10)!
    expect(flate.skala).toBeCloseTo(10 / METER_PER_PIKSEL)
    for (const p of poster) {
      const h = bildehjørne(mmTilPiksel(flate, p.x, p.y))
      expect(h.x).toBeGreaterThanOrEqual(0)
      expect(h.y).toBeGreaterThanOrEqual(0)
      expect(h.x + BILDE_PIKSLER).toBeLessThanOrEqual(flate.bredde)
      expect(h.y + BILDE_PIKSLER).toBeLessThanOrEqual(flate.høyde)
    }
  })

  it('har origo øverst til venstre og y nedover', () => {
    const flate = lagKartflate([{ x: 0, y: 0 }], 10)!
    expect(mmTilPiksel(flate, flate.område.minX, flate.område.maxY)).toEqual({ px: 0, py: 0 })
    const p = mmTilPiksel(flate, flate.område.maxX, flate.område.minY)
    expect(p.px).toBeCloseTo(flate.bredde)
    expect(p.py).toBeCloseTo(flate.høyde)
  })

  it('gir ingenting uten poster, uten målestokk, eller når postene ligger for spredt', () => {
    expect(lagKartflate([], 10)).toBeNull()
    expect(lagKartflate([{ x: 0, y: 0 }], 0)).toBeNull()
    expect(lagKartflate([{ x: 0, y: 0 }, { x: 1000, y: 0 }], 10)).toBeNull()
  })
})

describe('lagAvbildning', () => {
  it('treffer pikselen georefereringen gir, også et stykke unna midten', () => {
    const flate = lagKartflate([{ x: -50, y: -50 }, { x: 80, y: 60 }], 10)!
    const g = lagAvbildning(flate, tilWgs84, tilMm)
    for (const [x, y] of [[-50, -50], [80, 60], [0, 0]] as const) {
      const { lat, lon } = tilWgs84(x, y)
      const fasit = mmTilPiksel(flate, x, y)
      const p = avbild(g, lat, lon)
      expect(p.px).toBeCloseTo(fasit.px, 6)
      expect(p.py).toBeCloseTo(fasit.py, 6)
    }
  })
})

describe('lesKlokkekart', () => {
  const gyldig = { v: 'abc', r: BILDE_PIKSLER, mpp: 1.25, g: [60, 10, 1, 2, 3, 4, 5, 6] }

  it('leser et gyldig kart', () => {
    expect(lesKlokkekart(gyldig)).toEqual(gyldig)
  })

  it('avviser det som ikke er et kart', () => {
    expect(lesKlokkekart(null)).toBeNull()
    expect(lesKlokkekart({ ...gyldig, v: 'a/b' })).toBeNull()
    expect(lesKlokkekart({ ...gyldig, g: [1, 2, 3] })).toBeNull()
    expect(lesKlokkekart({ ...gyldig, r: 64 })).toBeNull()
    expect(lesKlokkekart({ ...gyldig, mpp: 0 })).toBeNull()
    expect(lesKlokkekart({ ...gyldig, stor: 400 })).toBeNull()
  })

  it('tar med det store bildesettet når det er der', () => {
    expect(lesKlokkekart({ ...gyldig, stor: STOR_PIKSLER })).toEqual({ ...gyldig, stor: 420 })
  })
})

describe('kartflisene', () => {
  it('dekker postene med margen rundt, også med negative fliser', () => {
    const nett = flisrutenett([
      { px: 10, py: 20 },
      { px: 500, py: 300 },
    ])!
    // 300 m er 240 piksler: fra -230 til 740 og fra -220 til 540.
    expect(nett).toEqual({ i0: -2, i1: 5, j0: -2, j1: 4 })
  })

  it('gir opp når kartet blir for stort', () => {
    const side = Math.sqrt(MAKS_FLISER) * FLIS_PIKSLER * 1.2
    expect(flisrutenett([{ px: 0, py: 0 }, { px: side, py: side }])).toBeNull()
    expect(flisrutenett([])).toBeNull()
  })

  it('deler rutenettet i blokker som dekker alt', () => {
    const nett = { i0: -2, i1: 5, j0: -2, j1: 4 }
    const blokker = flisblokker(nett)
    expect(blokker).toHaveLength(4)
    expect(blokker[0]).toEqual({ id: '-2_-2', x: -2 * FLIS_PIKSLER, y: -2 * FLIS_PIKSLER })
    for (let j = nett.j0; j <= nett.j1; j++) {
      for (let i = nett.i0; i <= nett.i1; i++) {
        const inne = blokker.some(
          (b) =>
            i * FLIS_PIKSLER >= b.x &&
            i * FLIS_PIKSLER < b.x + BLOKK_FLISER * FLIS_PIKSLER &&
            j * FLIS_PIKSLER >= b.y &&
            j * FLIS_PIKSLER < b.y + BLOKK_FLISER * FLIS_PIKSLER,
        )
        expect(inne).toBe(true)
      }
    }
  })

  it('leser og skriver navnet på en flis', () => {
    expect(flisId(-3, 7)).toBe('-3_7')
    expect(lesFlisId('-3_7')).toEqual({ i: -3, j: 7 })
    expect(lesFlisId('3')).toBeNull()
    expect(lesFlisId('../x')).toBeNull()
  })

  it('tar flisene med i kartet bare med begge feltene', () => {
    const kart = { v: 'v1', r: BILDE_PIKSLER, mpp: 1.25, g: [1, 2, 3, 4, 5, 6, 7, 8] }
    expect(lesKlokkekart({ ...kart, fv: 'f1', fl: FLIS_PIKSLER })).toEqual({ ...kart, fv: 'f1', fl: FLIS_PIKSLER })
    expect(lesKlokkekart({ ...kart, fv: 'f1' })).toBeNull()
    expect(lesKlokkekart({ ...kart, fv: 'f1', fl: 64 })).toBeNull()
  })
})
