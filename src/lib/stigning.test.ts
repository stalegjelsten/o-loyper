import { describe, expect, it } from 'vitest'
import { fordelStigning, høydeI, høydeprofil, samletStigning, stigningsfeil, type Høydemodell } from './stigning'

const rampe = (fra: number, til: number, n = 50) => Array.from({ length: n + 1 }, (_, i) => fra + ((til - fra) * i) / n)

describe('stigning', () => {
  it('en jevn bakke, opp og ned', () => {
    const s = fordelStigning([rampe(10, 40), rampe(40, 25)])
    expect(s[0]).toEqual({ opp: expect.closeTo(30, 5), ned: 0 })
    expect(s[1]).toEqual({ opp: 0, ned: expect.closeTo(15, 5) })
    expect(samletStigning(s)).toBeCloseTo(30, 5)
  })

  it('støy under terskelen teller ikke', () => {
    // Ujevnheter på 0,3 m over 1000 punkter ville gitt rundt 150 m uten terskel.
    const flatt = Array.from({ length: 1000 }, (_, i) => 100 + (i % 2) * 0.3)
    expect(samletStigning(fordelStigning([flatt]))).toBe(0)
    const bakke = rampe(100, 130, 1000).map((z, i) => z + (i % 2) * 0.3)
    expect(samletStigning(fordelStigning([bakke]))).toBeCloseTo(30, 0)
  })

  it('en bakke delt over mange strekk blir ikke borte', () => {
    // Hvert strekk stiger 0,4 m; til sammen er det en bakke på 8 m.
    const strekk = Array.from({ length: 20 }, (_, i) => rampe(i * 0.4, (i + 1) * 0.4, 5))
    const s = fordelStigning(strekk)
    expect(samletStigning(s)).toBeCloseTo(8, 5)
    for (const d of s) expect(d.opp).toBeCloseTo(0.4, 5)
  })

  it('strekkene summerer til løypa, også når vendepunktet er midt i ett', () => {
    const s = fordelStigning([rampe(0, 12), [...rampe(12, 20), ...rampe(20, 5)], rampe(5, 9)])
    expect(s[0]!.opp).toBeCloseTo(12, 5)
    expect(s[1]).toEqual({ opp: expect.closeTo(8, 5), ned: expect.closeTo(15, 5) })
    expect(s[2]!.opp).toBeCloseTo(4, 5)
    expect(samletStigning(s)).toBeCloseTo(24, 5)
  })

  it('begynner nedover, og hopper over punkter uten høyde', () => {
    const s = fordelStigning([[50, 48, NaN, 45, 45.4, 45], [45, NaN, 51]])
    expect(s[0]).toEqual({ opp: 0, ned: 5 })
    expect(s[1]).toEqual({ opp: 6, ned: 0 })
    expect(fordelStigning([[], []])).toEqual([{ opp: 0, ned: 0 }, { opp: 0, ned: 0 }])
  })

  /** Et skråplan som stiger 1 m per 10 m østover, i 100 × 100 m. */
  const modell: Høydemodell = {
    utm: { minX: 1000, minY: 2000, maxX: 1100, maxY: 2100 },
    ruter: {
      bredde: 100,
      høyde: 100,
      z: Float32Array.from({ length: 10_000 }, (_, i) => ((i % 100) + 0.5) / 10),
    },
    // 1:5 000: én millimeter er fem meter.
    affin: [5, 0, 0, 5, 1000, 2000],
  }

  it('leser høydene der punktene i kartet ligger', () => {
    expect(høydeI(modell, { x: 10, y: 10 })).toBeCloseTo(5, 4)
    expect(høydeI(modell, { x: 25, y: 10 })).toBeNaN()
    const p = høydeprofil(modell, [{ x: 2, y: 10 }, { x: 10, y: 10 }, { x: 10, y: 18 }])
    expect(p.length).toBe(81)
    expect(samletStigning(fordelStigning([p]))).toBeCloseTo(4, 2)
  })

  it('sier hvorfor det ikke går', () => {
    expect(stigningsfeil([[1, 2, 3]])).toBeNull()
    expect(stigningsfeil([[NaN, NaN]])).toMatch(/bare Norge/)
    expect(stigningsfeil([[1, 1, NaN, 1]])).toMatch(/25 %/)
    expect(stigningsfeil([])).toMatch(/ingen strekk/)
  })
})
