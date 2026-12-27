import { describe, expect, it } from 'vitest'
import { iSegmenter, tidsmerker, utsnitt } from './avspilling'
import { jevntSpor } from './jevnspor'
import type { Tidspunkt } from './lopsspor'

/** Millimeter i kartet per meter: 1:10 000. */
const MM = 0.1

/** 100 s østover i 3 m/s, 20 s stille i en post, 30 s samme vei tilbake og så nordover. I meter. */
function sant(t: number): [number, number] {
  if (t < 100) return [3 * t, 0]
  if (t < 120) return [300, 0]
  if (t < 150) return [300 - 3 * (t - 120), 0]
  return [210, 3 * (t - 150)]
}

/** Løpet over med støy fra GPS-en (±1,2 m), ett punkt hvert `hver`. sekund. */
function løp(hver = 1): Tidspunkt[] {
  let frø = 7
  const støy = () => {
    frø = (frø * 16807) % 2147483647
    return (frø / 2147483647 - 0.5) * 2.4
  }
  let m = 0
  let før: [number, number] | null = null
  return Array.from({ length: 250 / hver + 1 }, (_, i) => {
    const [x, y] = sant(i * hver)
    const her: [number, number] = [x + støy(), y + støy()]
    if (før) m += Math.hypot(her[0] - før[0], her[1] - før[1])
    før = her
    return { x: her[0] * MM, y: her[1] * MM, t: i * hver * 1000, m, v: i }
  })
}

/** Hvor mye farten (m/s) endrer seg fra ett bilde til det neste, 60 bilder i sekundet. */
function rykk(p: readonly Tidspunkt[], fart: number): number {
  const dt = fart / 60
  let sum = 0
  let n = 0
  let sist: number | null = null
  for (let t = 5; t + dt < 245; t += dt) {
    const a = utsnitt(p, 0, t * 1000).at(-1)!
    const b = utsnitt(p, 0, (t + dt) * 1000).at(-1)!
    const v = Math.hypot(b.x - a.x, b.y - a.y) / MM / dt
    if (sist !== null) {
      sum += (v - sist) ** 2
      n++
    }
    sist = v
  }
  return Math.sqrt(sum / n)
}

describe('jevntSpor', () => {
  it('tar det meste av rykkene, ved alle farter', () => {
    const rått = løp()
    const jevnt = jevntSpor(rått)
    for (const fart of [1, 5, 10, 30, 60, 120]) {
      expect(rykk(jevnt, fart), `${fart}×`).toBeLessThan(rykk(rått, fart) / 4)
    }
  })

  it('lar endene og tidene stå, og tiden går alltid framover', () => {
    const rått = løp()
    const jevnt = jevntSpor(rått)
    expect(jevnt[0].t).toBe(rått[0].t)
    expect(jevnt.at(-1)!.t).toBe(rått.at(-1)!.t)
    for (const [a, b] of [[jevnt[0], rått[0]], [jevnt.at(-1)!, rått.at(-1)!]]) {
      expect(a.x).toBeCloseTo(b.x, 6)
      expect(a.y).toBeCloseTo(b.y, 6)
    }
    for (let i = 1; i < jevnt.length; i++) expect(jevnt[i].t).toBeGreaterThan(jevnt[i - 1].t)
  })

  it('holder løperen nær der hen var, og helt inn i posten', () => {
    const jevnt = jevntSpor(løp())
    for (let t = 1; t <= 250; t++) {
      const p = utsnitt(jevnt, 0, t * 1000).at(-1)!
      const [x, y] = sant(t)
      expect(Math.hypot(p.x / MM - x, p.y / MM - y), `${t} s`).toBeLessThan(5)
    }
    expect(Math.max(...jevnt.map((p) => p.x)) / MM).toBeGreaterThan(297)
  })

  it('gir punkter hvert sekund, også når sporet er glissent', () => {
    const jevnt = jevntSpor(løp(5))
    expect(jevnt).toHaveLength(251)
    // Farten følger tiden: to femdeler på vei til neste punkt gir to femdeler av forskjellen.
    expect(jevnt[5].v).toBeCloseTo(1, 6)
    expect(jevnt[7].v).toBeCloseTo(1.4, 6)
  })

  it('fyller ikke et hull i sporet', () => {
    const rått = løp()
    // Borte i 70 sekunder, og så i et kvarter.
    const medHull = [
      ...rått.slice(0, 60),
      ...rått.slice(60, 120).map((p) => ({ ...p, t: p.t + 70_000 })),
      ...rått.slice(120).map((p) => ({ ...p, t: p.t + 70_000 + 15 * 60_000 })),
    ]
    const jevnt = jevntSpor(medHull)
    const hull = (p: readonly Tidspunkt[]) =>
      p.flatMap((q, i) => (i > 0 && q.t - p[i - 1].t > 60_000 ? [[p[i - 1].t, q.t]] : []))
    expect(hull(jevnt)).toEqual(hull(medHull))
    expect(iSegmenter(jevnt)).toHaveLength(2)
    const merker = (p: readonly Tidspunkt[]) => tidsmerker(p, 0, 0, p.at(-1)!.t).map((m) => m.t)
    expect(merker(jevnt)).toEqual(merker(medHull))
  })

  it('tåler korte spor, like tider og en løper som står stille', () => {
    expect(jevntSpor([])).toEqual([])
    const ett = [{ x: 1, y: 2, t: 0, m: 0 }]
    expect(jevntSpor(ett)).toBe(ett)
    const stille = Array.from({ length: 30 }, (_, i) => ({ x: 1, y: 2, t: i * 1000, m: 0 }))
    expect(jevntSpor(stille)).toBe(stille)
    const like = [0, 1, 1, 5, 9].map((s, i) => ({ x: Math.min(i, 2), y: 0, t: s * 1000, m: Math.min(i, 2) * 10 }))
    for (const p of jevntSpor(like)) expect(Number.isFinite(p.x + p.y + p.t)).toBe(true)
  })

  it('lar et spor uten meter være som det var', () => {
    const uten = løp().map(({ x, y, t }) => ({ x, y, t }))
    expect(jevntSpor(uten)).toBe(uten)
  })
})
