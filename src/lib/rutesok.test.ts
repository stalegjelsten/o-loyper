import { describe, expect, it } from 'vitest'
import {
  finnVei,
  henger,
  midtAvRute,
  nyttRutenett,
  ruteVed,
  serRett,
  tegnFlate,
  tegnFlekk,
  tegnStrek,
  veilengde,
  type Rutenett,
} from './rutesok'
import type { Punkt } from './types'

const nett = (rute = 0.1): Rutenett => nyttRutenett({ minX: 0, minY: 0, maxX: 30, maxY: 30 }, rute)
const strek = (n: Rutenett, punkter: [number, number][], halv = 0.05, verdi: 0 | 1 = 1) =>
  tegnStrek(n, punkter.map((p) => p[0]), punkter.map((p) => p[1]), 0, punkter.length, halv, verdi)
const flate = (n: Rutenett, ringer: [number, number][][], medKant = true) => {
  const x: number[] = []
  const y: number[] = []
  const deler: [number, number][] = []
  for (const r of ringer) {
    deler.push([x.length, r.length])
    for (const p of r) {
      x.push(p[0])
      y.push(p[1])
    }
  }
  tegnFlate(n, x, y, deler, 1, medKant)
}
const vei = (n: Rutenett, a: Punkt, b: Punkt) => {
  const v = finnVei(n, ruteVed(n, a), ruteVed(n, b))
  return v && { mm: veilengde(n, v) * n.rute, punkter: v.map((i) => midtAvRute(n, i)) }
}

describe('rutesøk', () => {
  it('går rett fram når ingenting er i veien', () => {
    const v = vei(nett(), { x: 2, y: 3 }, { x: 25, y: 17 })!
    expect(v.punkter).toHaveLength(2)
    expect(v.mm).toBeCloseTo(Math.hypot(23, 14), 0)
  })

  it('går rundt enden av en mur, tett rundt hjørnet', () => {
    const n = nett()
    strek(n, [[15, 5], [15, 25]], 0.2)
    const v = vei(n, { x: 5, y: 12 }, { x: 25, y: 12 })!
    // Rundt den nærmeste enden (15, 5): √(10² + 7²) to ganger.
    expect(v.mm).toBeGreaterThan(2 * Math.hypot(10, 7) - 0.1)
    expect(v.mm).toBeLessThan(2 * Math.hypot(10, 7) + 0.5)
  })

  it('en hårtynn mur lekker ikke, uansett vinkel', () => {
    for (let grader = 0; grader < 180; grader += 3.7) {
      const n = nett()
      const v = (grader * Math.PI) / 180
      const [dx, dy] = [Math.cos(v) * 60, Math.sin(v) * 60]
      strek(n, [[15.03 - dx, 14.98 - dy], [15.03 + dx, 14.98 + dy]], 0.001)
      const a = { x: 15 - Math.sin(v) * 8, y: 15 + Math.cos(v) * 8 }
      const b = { x: 15 + Math.sin(v) * 8, y: 15 - Math.cos(v) * 8 }
      expect(henger(n, ruteVed(n, a), ruteVed(n, b)), `${grader}°`).toBe('kant')
      expect(serRett(n, ruteVed(n, a), ruteVed(n, b)), `${grader}°`).toBe(false)
    }
  })

  it('en flate smalere enn en rute lekker ikke', () => {
    for (const vinkel of [0, 12, 45, 77]) {
      const n = nett()
      const v = (vinkel * Math.PI) / 180
      const p = (l: number, t: number): [number, number] => [
        15 + l * Math.cos(v) - t * Math.sin(v),
        15 + l * Math.sin(v) + t * Math.cos(v),
      ]
      flate(n, [[p(-60, 0), p(60, 0), p(60, 0.02), p(-60, 0.02)]])
      const a = { x: p(0, 6)[0], y: p(0, 6)[1] }
      const b = { x: p(0, -6)[0], y: p(0, -6)[1] }
      expect(finnVei(n, ruteVed(n, a), ruteVed(n, b)), `${vinkel}°`).toBeNull()
    }
  })

  it('finner en åpning på 0,25 mm mellom to murer, i alle vinkler', () => {
    for (let grader = 0; grader < 180; grader += 7.3) {
      const n = nett()
      const v = (grader * Math.PI) / 180
      const p = (l: number): [number, number] => [15 + Math.cos(v) * l, 15 + Math.sin(v) * l]
      strek(n, [p(-60), p(-0.125)], 0.2)
      strek(n, [p(0.125), p(60)], 0.2)
      const a = { x: 15 - Math.sin(v) * 8, y: 15 + Math.cos(v) * 8 }
      const b = { x: 15 + Math.sin(v) * 8, y: 15 - Math.cos(v) * 8 }
      const funnet = vei(n, a, b)
      expect(funnet, `${grader}°`).not.toBeNull()
      expect(funnet!.mm).toBeLessThan(16.5)
    }
  })

  it('finner et smug på 0,25 mm mellom to bygninger', () => {
    for (let forskyvning = 0; forskyvning < 0.1; forskyvning += 0.013) {
      const n = nett()
      const x = 15 + forskyvning
      flate(n, [[[-1, 10], [x, 10], [x, 20], [-1, 20]]])
      flate(n, [[[x + 0.25, 10], [31, 10], [31, 20], [x + 0.25, 20]]])
      expect(vei(n, { x: 10, y: 5 }, { x: 20, y: 25 }), String(forskyvning)).not.toBeNull()
    }
  })

  it('et glipp på 0,08 mm i tegningen mellom en mur og et hus er tett', () => {
    const n = nett()
    flate(n, [[[15, -1], [31, -1], [31, 31], [15, 31]]])
    strek(n, [[-1, 15], [14.92, 15]], 0.2)
    expect(vei(n, { x: 5, y: 5 }, { x: 5, y: 25 })).toBeNull()
  })

  it('går gjennom hullet i en flate bare når det henger sammen med utsida', () => {
    const n = nett()
    flate(n, [
      [[5, 5], [25, 5], [25, 25], [5, 25]],
      [[10, 10], [20, 10], [20, 20], [10, 20]],
    ])
    expect(vei(n, { x: 12, y: 12 }, { x: 18, y: 18 })).not.toBeNull()
    expect(vei(n, { x: 12, y: 12 }, { x: 2, y: 2 })).toBeNull()
    strek(n, [[15, 4], [15, 11]], 0.2, 0)
    expect(vei(n, { x: 12, y: 12 }, { x: 2, y: 2 })).not.toBeNull()
  })

  it('en åpnet flekk slipper gjennom akkurat der', () => {
    const n = nett()
    strek(n, [[-1, 15], [31, 15]], 0.2)
    expect(vei(n, { x: 5, y: 10 }, { x: 5, y: 20 })).toBeNull()
    tegnFlekk(n, { x: 20, y: 15 }, 0.4, 0)
    const v = vei(n, { x: 5, y: 10 }, { x: 5, y: 20 })!
    expect(v.mm).toBeGreaterThan(2 * Math.hypot(15, 5) - 0.5)
    expect(v.mm).toBeLessThan(2 * Math.hypot(15, 5) + 0.5)
  })

  /**
   * Korteste vei mellom tilfeldige rektangler, regnet nøyaktig med
   * siktlinjer mellom hjørnene.
   */
  function fasit(hus: [number, number, number, number][], a: Punkt, b: Punkt): number {
    const noder: Punkt[] = [a, b]
    for (const [x0, y0, x1, y1] of hus) {
      noder.push({ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 })
    }
    const fri = (p: Punkt, q: Punkt) =>
      hus.every(([x0, y0, x1, y1]) => {
        // Klipper linja til det indre av rektangelet.
        let t0 = 0
        let t1 = 1
        for (const [s, d, lav, høy] of [
          [p.x, q.x - p.x, x0 + 1e-6, x1 - 1e-6],
          [p.y, q.y - p.y, y0 + 1e-6, y1 - 1e-6],
        ] as const) {
          if (Math.abs(d) < 1e-12) {
            if (s <= lav || s >= høy) return true
            continue
          }
          t0 = Math.max(t0, Math.min((lav - s) / d, (høy - s) / d))
          t1 = Math.min(t1, Math.max((lav - s) / d, (høy - s) / d))
        }
        return t1 - t0 < 1e-9
      })
    const d = noder.map(() => Infinity)
    const ferdig = noder.map(() => false)
    d[0] = 0
    while (true) {
      let i = -1
      for (let k = 0; k < d.length; k++) if (!ferdig[k] && d[k]! < Infinity && (i < 0 || d[k]! < d[i]!)) i = k
      if (i < 0) return Infinity
      if (i === 1) return d[1]!
      ferdig[i] = true
      for (let k = 0; k < d.length; k++) {
        if (ferdig[k] || !fri(noder[i]!, noder[k]!)) continue
        d[k] = Math.min(d[k]!, d[i]! + Math.hypot(noder[i]!.x - noder[k]!.x, noder[i]!.y - noder[k]!.y))
      }
    }
  }

  it('ligger innenfor 1,5 % av den nøyaktige veien mellom tilfeldige hus', () => {
    let frø = 7
    const slump = () => ((frø = (frø * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
    let sum = 0
    let verst = -1
    for (let forsøk = 0; forsøk < 60; forsøk++) {
      const hus: [number, number, number, number][] = []
      for (let i = 0; i < 14; i++) {
        const x = 3 + slump() * 22
        const y = 1.5 + slump() * 23
        // Innenfor vinduet, så fasiten ikke går en vei søket ikke har.
        hus.push([x, y, Math.min(29, x + 1 + slump() * 7), Math.min(29, y + 1 + slump() * 7)])
      }
      const a = { x: 1.05, y: 1.05 + slump() * 27 }
      const b = { x: 28.05, y: 1.05 + slump() * 27 }
      if (hus.some(([x0, y0, x1, y1]) => [a, b].some((p) => p.x > x0 - 0.3 && p.x < x1 + 0.3 && p.y > y0 - 0.3 && p.y < y1 + 0.3))) continue
      const n = nett()
      for (const [x0, y0, x1, y1] of hus) flate(n, [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]])
      const v = vei(n, a, b)
      if (!v) continue
      // Et smug på under to ruter kan være tettet, så fasiten har husene litt større.
      const større = hus.map(([x0, y0, x1, y1]) => [x0 - 0.09, y0 - 0.09, x1 + 0.09, y1 + 0.09] as [number, number, number, number])
      sum++
      verst = Math.max(verst, v.mm / fasit(større, a, b) - 1)
      expect(v.mm / fasit(hus, a, b), `forsøk ${forsøk}`).toBeGreaterThan(0.99)
    }
    expect(sum).toBeGreaterThan(30)
    expect(verst).toBeLessThan(0.015)
  })
})
