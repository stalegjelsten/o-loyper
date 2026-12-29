import { describe, expect, it } from 'vitest'
import type { Avspillingsspor } from './avspilling'
import { fartpuls, stegVed, tempotekst } from './fartpuls'

/** Ett punkt i sekundet i fire m/s, med pulsen som stiger fra 120 til 170. */
function spor(n = 601, t0 = 1_000_000): Avspillingsspor {
  return {
    id: 'a',
    navn: 'Kari',
    farge: '#e6194b',
    punkter: Array.from({ length: n }, (_, i) => ({
      x: i,
      y: 0,
      t: t0 + i * 1000,
      m: i * 4,
      v: 4,
      p: 120 + Math.round((50 * i) / (n - 1)),
    })),
  }
}

describe('fartpuls', () => {
  it('gir farten og pulsen i steg, med aksene rundt dem', () => {
    const g = fartpuls(spor(), true, 60)!
    expect([g.fra, g.til]).toEqual([0, 600_000])
    expect(g.fart).toHaveLength(60)
    expect(g.fart[30]).toBeCloseTo(14.4)
    expect(g.fartsmaks).toBe(16)
    expect(g.puls![0]).toBeCloseTo(120, -0.5)
    expect([g.pulsmin, g.pulsmaks]).toEqual([120, 170])
    expect(g.snitt.fart).toBeCloseTo(14.4)
    expect(g.snitt.puls).toBeCloseTo(145, 0)
    expect(g.snitt.høyest).toBe(170)
  })

  it('følger klokketiden uten felles start', () => {
    const g = fartpuls(spor(), false, 60)!
    expect([g.fra, g.til]).toEqual([1_000_000, 1_600_000])
    expect(stegVed(g, 1_300_000)).toBe(30)
    expect(stegVed(g, 999_999)).toBeNull()
  })

  it('har ingen puls når sporet ikke har den, og ingen graf uten fart', () => {
    const uten = spor()
    uten.punkter = uten.punkter.map(({ p: _p, ...q }) => q)
    const g = fartpuls(uten, true)!
    expect(g.puls).toBeNull()
    expect(g.snitt.puls).toBeNull()
    uten.punkter = uten.punkter.map(({ v: _v, ...q }) => q)
    expect(fartpuls(uten, true)).toBeNull()
    expect(fartpuls({ ...uten, punkter: uten.punkter.slice(0, 1) }, true)).toBeNull()
  })

  it('fyller stegene mellom to punkter, men ikke et hull', () => {
    const s = spor()
    // Fem sekunder mellom punktene, og to minutter uten noe midt i.
    s.punkter = s.punkter.filter((p, i) => i % 5 === 0 && !(p.t > 1_200_000 && p.t < 1_320_000))
    const g = fartpuls(s, true, 600)!
    expect(g.fart[52]).toBeCloseTo(14.4)
    expect(g.fart[260]).toBeNull()
    expect(g.puls![260]).toBeNull()
    expect(g.fart[400]).toBeCloseTo(14.4)
  })

  it('teller ikke ventingen ved postene med i snittet', () => {
    const s = spor(101)
    const etter = s.punkter.slice(50).map((p) => ({ ...p, t: p.t + 20_000 }))
    s.punkter = [...s.punkter.slice(0, 51), ...etter]
    s.pauser = [[1_050_000, 1_070_000]]
    const g = fartpuls(s, true, 120)!
    expect(g.snitt.fart).toBeCloseTo(14.4)
    expect(g.fart[60]).toBeNull()
  })

  it('lar et hopp i GPS-en gå over toppen av aksen', () => {
    const s = spor()
    s.punkter[300] = { ...s.punkter[300], v: 60 }
    expect(fartpuls(s, true, 600)!.fartsmaks).toBe(16)
  })
})

describe('tempotekst', () => {
  it('skriver minutter per kilometer, og ingenting når løperen står', () => {
    expect(tempotekst(12)).toBe('5:00')
    expect(tempotekst(14.4)).toBe('4:10')
    expect(tempotekst(1)).toBeNull()
    expect(tempotekst(null)).toBeNull()
  })
})
