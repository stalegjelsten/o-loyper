import { describe, expect, it } from 'vitest'
import { demp, kamerasted, levendeMål, NEDE, roligPlan, rundtLøperen, tvSkala, vinkel, type Kameraflate } from './kamera'
import { SKRÅ } from './terreng'
import type { Tidspunkt } from './lopsspor'

const flate = { b: 1000, h: 700, min: 0.5, maks: 60 }
const grader = (r: number) => Math.round((vinkel(r) * 180) / Math.PI)

/** Et spor gjennom stedene (mm), 0,4 mm i sekundet (4 m/s på 1:10 000), og tidene ved dem. */
function løp(steder: [number, number][]): { punkter: Tidspunkt[]; poster: number[] } {
  const punkter: Tidspunkt[] = [{ x: steder[0][0], y: steder[0][1], t: 0 }]
  const poster: number[] = []
  let t = 0
  for (let i = 1; i < steder.length; i++) {
    const [a, b] = [steder[i - 1], steder[i]]
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4))
    for (let k = 1; k <= n; k++) {
      t += 1000
      punkter.push({ x: a[0] + ((b[0] - a[0]) * k) / n, y: a[1] + ((b[1] - a[1]) * k) / n, t })
    }
    poster.push(t)
  }
  return { punkter, poster }
}

describe('det rolige kameraet', () => {
  it('ser samme vei gjennom et strekk, og dreier litt før posten', () => {
    // Langt nordover, og så langt østover.
    const { punkter, poster } = løp([[0, 0], [0, 80], [80, 80]])
    const plan = roligPlan(punkter, poster, 10, flate)
    expect(grader(plan.opp(0))).toBe(90)
    expect(grader(plan.opp(poster[0] - 40_000))).toBe(90)
    expect(grader(plan.opp(poster[0] - 20_000))).toBe(0)
    expect(grader(plan.opp(poster[1]))).toBe(0)
  })

  it('dreier ikke for korte strekk fram og tilbake', () => {
    const { punkter, poster } = løp([[0, 0], [0, 80], [8, 80], [0, 82], [0, 160]])
    const plan = roligPlan(punkter, poster, 10, flate)
    const retninger = new Set(punkter.map((p) => grader(plan.opp(p.t))))
    expect([...retninger]).toEqual([90])
  })

  it('zoomer ut når avspillingen går fort, så terrenget ikke farer forbi', () => {
    const { punkter, poster } = løp([[0, 0], [0, 30], [30, 30], [30, 60], [60, 60]])
    const sakte = roligPlan(punkter, poster, 5, flate)
    const fort = roligPlan(punkter, poster, 100, flate)
    expect(fort.skala).toBeLessThan(sakte.skala)
    // Aldri nærmere enn at 45 mm får plass på den korteste siden.
    expect(sakte.skala).toBeLessThanOrEqual(700 / 45 + 1e-9)
    expect(fort.skala).toBeGreaterThanOrEqual(700 / 150)
  })

  it('klarer et spor uten poster', () => {
    const { punkter } = løp([[0, 0], [0, 200]])
    expect(grader(roligPlan(punkter, [], 20, flate).opp(200_000))).toBe(90)
  })
})

describe('kameraet i 3D', () => {
  const i3d = { brenn: 1.5 * flate.h, skrå: SKRÅ }
  /** Hvor høyt i bildet et sted `fram` mm foran løperen havner, i piksler over hen. */
  const over = (fram: number, skala: number, f: Kameraflate = flate) => {
    const avstand = (1.5 * f.h) / skala
    return (i3d.brenn * fram * Math.sin(SKRÅ)) / (avstand + fram * Math.cos(SKRÅ))
  }

  it('går nærmere enn det flate, og har likevel plass til veien fram', () => {
    const { punkter, poster } = løp([[0, 0], [0, 80], [0, 160], [0, 240]])
    const flat = roligPlan(punkter, poster, 5, flate)
    const skrått = roligPlan(punkter, poster, 5, flate, i3d)
    expect(skrått.skala).toBeGreaterThan(flat.skala)
    expect(over(80, skrått.skala)).toBeLessThanOrEqual(flate.h * NEDE)
    // Retningene er de samme.
    expect(skrått.opp(100_000)).toBeCloseTo(flat.opp(100_000))
  })

  it('har plass til resten av strekket når det er levende', () => {
    const { punkter, poster } = løp([[0, 0], [0, 100], [100, 100]])
    const mål = levendeMål(punkter, poster, 60_000, 5, flate, null, null, i3d)
    expect(over(76, mål.skala)).toBeLessThanOrEqual(flate.h * NEDE)
    expect(mål.skala).toBeGreaterThan(levendeMål(punkter, poster, 60_000, 5, flate).skala)
  })

  it('følger snittet av bakken, ikke hver haug', () => {
    const { punkter } = løp([[0, 0], [0, 80]])
    const haug = (p: Tidspunkt) => (Math.abs(p.y - 40) < 1 ? 10 : 0)
    const høyde = rundtLøperen(punkter, 100_000, 10, 3, haug)
    expect(høyde).toBeGreaterThan(0)
    expect(høyde).toBeLessThan(3)
  })
})

describe('det levende kameraet', () => {
  it('ser dit løperen skal, og har plass til veien fram til posten', () => {
    const { punkter, poster } = løp([[0, 0], [0, 100], [100, 100]])
    const mål = levendeMål(punkter, poster, 60_000, 5, flate)
    expect(grader(mål.opp)).toBe(90)
    // Resten av strekket (76 mm) får plass over løperen.
    expect(mål.skala * 76).toBeLessThanOrEqual(flate.h * NEDE)
    // I god tid før posten har det begynt å dreie mot neste strekk.
    const nær = levendeMål(punkter, poster, poster[0] - 15_000, 5, flate, mål)
    expect(grader(nær.opp)).toBeLessThan(80)
    expect(grader(nær.opp)).toBeGreaterThan(0)
  })

  it('beholder retningen når løperen står stille, og zoomer ikke for litt mer plass', () => {
    const punkter = [0, 1, 2, 3].map((i) => ({ x: 5, y: 5, t: i * 60_000 }))
    const sist = { x: 5, y: 5, opp: 1, skala: 14 }
    expect(levendeMål(punkter, [], 60_000, 1, flate, sist)).toMatchObject({ opp: 1, skala: 14 })
  })
})

describe('bevegelsen', () => {
  it('jevner stedet, men er på løperen i endene', () => {
    const { punkter } = løp([[0, 0], [0, 40], [40, 40]])
    expect(kamerasted(punkter, 0, 10)).toEqual({ x: 0, y: 0 })
    const hjørnet = kamerasted(punkter, 100_000, 10)
    expect(hjørnet.x).toBeGreaterThan(0)
    expect(hjørnet.y).toBeLessThan(40)
  })

  it('glir mot målet uten å gå forbi, uansett hvor ofte det tegnes', () => {
    const slutt = [0.016, 0.05].map((dt) => {
      const g = { v: 0, fart: 0 }
      let mest = 0
      for (let t = 0; t < 1; t += dt) {
        demp(g, 10, 0.6, dt)
        mest = Math.max(mest, g.v)
      }
      expect(mest).toBeLessThanOrEqual(10)
      return g.v
    })
    expect(slutt[0]).toBeCloseTo(slutt[1], 0)
    expect(slutt[0]).toBeGreaterThan(8)
  })

  it('tegner løperne større på en stor skjerm, men ikke på en telefon', () => {
    expect(tvSkala(390, 700)).toBe(1)
    expect(tvSkala(1920, 1000)).toBeCloseTo(1.67, 1)
    expect(tvSkala(3840, 2100)).toBe(2.2)
  })
})
