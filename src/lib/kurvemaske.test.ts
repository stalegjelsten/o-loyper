import { describe, expect, it } from 'vitest'
import { boks, flyttHvittFelt, nøkkelhull } from './layoutverktoy'
import {
  håndtakFor,
  kurvefelt,
  kurveFraAttributt,
  kurveIKartet,
  kurvelinje,
  kurveTilAttributt,
  medFlyttetPunkt,
  medHåndtak,
  medKurve,
  medNyttKurvepunkt,
  medPunktslag,
  midtPåStykket,
  utenKurvepunkt,
} from './kurvemaske'
import type { Kartobjekt, Kurvepunkt } from './types'

const YTRE = { minX: -500, minY: -500, maxX: 500, maxY: 500 }
const sirkel: Kurvepunkt[] = [
  { x: 50, y: 0, myk: true },
  { x: 0, y: 50, myk: true },
  { x: -50, y: 0, myk: true },
  { x: 0, y: -50, myk: true },
]
const maske = (p: Kurvepunkt[]): Kartobjekt => ({ id: '1', art: 'whiteout', ...kurvefelt(p, () => YTRE) })

function forventLik(a: Kurvepunkt[] | null, b: Kurvepunkt[]) {
  expect(a).toHaveLength(b.length)
  a!.forEach((p, i) => {
    expect(p.x).toBeCloseTo(b[i]!.x, 6)
    expect(p.y).toBeCloseTo(b[i]!.y, 6)
    expect(p.myk).toBe(b[i]!.myk)
    expect(p.hx ?? 0).toBeCloseTo(b[i]!.hx ?? 0, 6)
    expect(p.hy ?? 0).toBeCloseTo(b[i]!.hy ?? 0, 6)
  })
}

describe('kurven i en maske', () => {
  it('blir nesten en sirkel av fire myke punkter', () => {
    for (const p of kurvelinje(sirkel)) {
      expect(Math.hypot(p.x, p.y)).toBeGreaterThan(48.5)
      expect(Math.hypot(p.x, p.y)).toBeLessThan(51.5)
    }
  })

  it('er rette stykker mellom hjørner', () => {
    const hjørner = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]
    expect(kurvelinje(hjørner)).toEqual(hjørner)
  })

  it('går gjennom håndtaket glatt på begge sider', () => {
    const p = medHåndtak(sirkel, 0, 'inn', { x: 50, y: -30 })
    expect(håndtakFor(p, 0)).toEqual({ x: -0, y: 30 })
    expect(p[0]!.myk).toBeUndefined()
  })

  it('dekker alt utenfor, og finner punktene igjen', () => {
    const p: Kurvepunkt[] = [...sirkel.slice(0, 2), { x: -50, y: 0, hx: -5, hy: -20 }, { x: 0, y: -50 }]
    const o = maske(p)
    const delt = nøkkelhull(o.punkter)!
    expect(boks(delt.ytre)).toEqual(YTRE)
    forventLik(kurveIKartet(o), p)
  })

  it('følger med når feltet flyttes', () => {
    const o = maske(sirkel)
    const flyttet = { ...o, punkter: flyttHvittFelt(o.punkter, 20, -10) }
    forventLik(kurveIKartet(flyttet), sirkel.map((p) => ({ ...p, x: p.x + 20, y: p.y - 10 })))
  })

  it('formes i punktene', () => {
    const o = maske(sirkel)
    const kurve = kurveIKartet(o)!
    const større = medKurve(o, medFlyttetPunkt(kurve, 0, { x: 700, y: 0 }))
    expect(kurveIKartet(større)![0]!.x).toBeCloseTo(700)
    // Ytterkanten vokser med en kurve som dras utenfor den.
    expect(boks(nøkkelhull(større.punkter)!.ytre).maxX).toBeGreaterThanOrEqual(700)
    expect(medNyttKurvepunkt(kurve, 3, midtPåStykket(kurve, 3))).toHaveLength(5)
    expect(utenKurvepunkt(kurve, 1)).toHaveLength(3)
    expect(utenKurvepunkt(kurve.slice(0, 3), 1)).toBeNull()
    expect(medPunktslag(kurve, 1, 'hjørne')[1]!.myk).toBeUndefined()
  })

  it('skrives og leses i .ppen-attributtet', () => {
    const p: Kurvepunkt[] = [{ x: 0, y: 0.5 }, { x: 1, y: 0.25, myk: true }, { x: 0.3, y: 1, hx: 0.1, hy: -0.2 }]
    expect(kurveTilAttributt(p)).toBe('0,0.5;1,0.25,m;0.3,1,0.1,-0.2')
    expect(kurveFraAttributt(kurveTilAttributt(p))).toEqual(p)
    for (const feil of [null, '', '1,2;3,4', '1,2;3,x;5,6', '1,2;3,4,5;6,7']) expect(kurveFraAttributt(feil)).toBeUndefined()
  })
})
