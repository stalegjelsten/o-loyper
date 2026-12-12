import { describe, expect, it } from 'vitest'
import {
  FLATEOBJEKT,
  LINJEOBJEKT,
  PUNKTOBJEKT,
  X_KONTROLL_1,
  X_KONTROLL_2,
  Y_HULL,
  dreidOm,
  midtenAv,
  rettvinklet,
} from './kartobjekt'
import type { Kartobjekt, Kartpunkt } from './kartobjekt'

const p = (x: number, y: number, xf = 0, yf = 0): Kartpunkt => ({ x, y, xf, yf })
const obj = (type: number, punkter: Kartpunkt[], ang = 0): Kartobjekt => ({
  nøkkel: 1,
  sym: 101000,
  type,
  ang,
  punkter,
})

/** Vinkelen i hjørne i, i grader. */
function hjørne(ps: Kartpunkt[], i: number): number {
  const n = ps.length
  const a = ps[(i - 1 + n) % n]!
  const b = ps[i]!
  const c = ps[(i + 1) % n]!
  const v1 = Math.atan2(a.y - b.y, a.x - b.x)
  const v2 = Math.atan2(c.y - b.y, c.x - b.x)
  let d = Math.abs(((v1 - v2) * 180) / Math.PI) % 360
  if (d > 180) d = 360 - d
  return d
}

describe('dreidOm', () => {
  it('dreier punktene mot klokka om midten', () => {
    const o = obj(LINJEOBJEKT, [p(0, 0), p(1000, 0)])
    const d = dreidOm(o, 0, 0, 90)
    expect(d.punkter[1]).toMatchObject({ x: 0, y: 1000 })
    expect(d.ang).toBe(0)
  })

  it('legger dreiningen til vinkelen for punkter og flater', () => {
    const stein = obj(PUNKTOBJEKT, [p(500, 500)], 300)
    const d = dreidOm(stein, 500, 500, 45)
    expect(d.punkter[0]).toMatchObject({ x: 500, y: 500 })
    expect(d.ang).toBe(750)
    const flate = obj(FLATEOBJEKT, [p(0, 0), p(10, 0), p(10, 10)], 3500)
    expect(dreidOm(flate, 0, 0, 20).ang).toBe(100)
  })

  it('finner midten av flere objekter', () => {
    const a = obj(PUNKTOBJEKT, [p(0, 0)])
    const b = obj(LINJEOBJEKT, [p(100, 40), p(200, 80)])
    expect(midtenAv([a, b])).toEqual({ x: 100, y: 40 })
    expect(midtenAv([])).toBeNull()
  })
})

describe('rettvinklet', () => {
  it('gir et skjevt firkanta hus rette hjørner', () => {
    const hus = obj(FLATEOBJEKT, [p(0, 0), p(1020, 30), p(1000, 1010), p(-15, 990)])
    const r = rettvinklet(hus)
    if ('feil' in r) throw new Error(r.feil)
    for (let i = 0; i < 4; i++) expect(hjørne(r.punkter, i)).toBeCloseTo(90, 0)
  })

  it('beholder et dreid hus dreid', () => {
    const v = (30 * Math.PI) / 180
    const rot = (x: number, y: number) =>
      p(Math.round(x * Math.cos(v) - y * Math.sin(v)), Math.round(x * Math.sin(v) + y * Math.cos(v)))
    const hus = obj(FLATEOBJEKT, [rot(0, 0), rot(2000, 40), rot(2010, 1000), rot(10, 1030)])
    const r = rettvinklet(hus)
    if ('feil' in r) throw new Error(r.feil)
    const a = r.punkter[0]!
    const b = r.punkter[1]!
    expect((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI).toBeCloseTo(30, 0)
    for (let i = 0; i < 4; i++) expect(hjørne(r.punkter, i)).toBeCloseTo(90, 0)
  })

  it('retter en L-formet bygning og en ring som slutter der den begynte', () => {
    const l = obj(FLATEOBJEKT, [
      p(0, 0),
      p(2000, 20),
      p(2010, 1000),
      p(1000, 990),
      p(990, 2000),
      p(-10, 2010),
      p(0, 0),
    ])
    const r = rettvinklet(l)
    if ('feil' in r) throw new Error(r.feil)
    const ring = r.punkter.slice(0, 6)
    for (let i = 0; i < 6; i++) expect(hjørne(ring, i)).toBeCloseTo(90, 0)
    expect(r.punkter[6]).toMatchObject({ x: r.punkter[0]!.x, y: r.punkter[0]!.y })
  })

  it('tar bort buene og retter hullene', () => {
    const flate = obj(FLATEOBJEKT, [
      p(0, 0),
      p(300, -50, X_KONTROLL_1),
      p(700, -50, X_KONTROLL_2),
      p(1000, 10),
      p(1000, 1000),
      p(0, 1000),
      p(200, 200, 0, Y_HULL),
      p(410, 190),
      p(400, 400),
      p(190, 410),
    ])
    const r = rettvinklet(flate)
    if ('feil' in r) throw new Error(r.feil)
    expect(r.punkter).toHaveLength(8)
    expect(r.punkter[4]!.yf & Y_HULL).toBe(Y_HULL)
    for (let i = 0; i < 4; i++) expect(hjørne(r.punkter.slice(4), i)).toBeCloseTo(90, 0)
  })

  it('sier fra om en trekant, som faller sammen', () => {
    const t = obj(FLATEOBJEKT, [p(0, 0), p(1000, 0), p(500, 800)])
    expect(rettvinklet(t)).toHaveProperty('feil')
    expect(rettvinklet(obj(PUNKTOBJEKT, [p(0, 0)]))).toHaveProperty('feil')
  })
})
