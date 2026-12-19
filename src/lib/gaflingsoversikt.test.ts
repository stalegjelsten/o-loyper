import { describe, expect, it } from 'vitest'
import { buepunkter, oversiktsstrekk, strekkpil } from './gaflingsoversikt'
import { legNøkkel, projiser } from './legs'
import type { Control, Leg, Punkt } from './types'

const post = (id: string, x: number, y: number, kind: Control['kind'] = 'normal'): Control =>
  ({ id, code: id, x, y, kind }) as Control
const mål = { fri: () => 3 }
const bane = (poster: Control[], legs: Map<string, Leg>, fra: string, til: string) => {
  const p = (id: string) => poster.find((c) => c.id === id)!
  return [p(fra), ...(legs.get(legNøkkel(fra, til))?.bends ?? []), p(til)]
}

describe('oversiktsstrekk', () => {
  it('lar strekk som går fritt, stå', () => {
    const poster = [post('a', 0, 0), post('b', 40, 0), post('c', 20, 20)]
    const inn = new Map<string, Leg>()
    const ut = oversiktsstrekk(poster, [{ fromId: 'a', toId: 'b' }, { fromId: 'a', toId: 'c' }], inn, mål)
    expect(ut.size).toBe(0)
  })

  it('legger strekket i en slak bue utenom en post det går gjennom', () => {
    const poster = [post('a', 0, 0), post('b', 40, 0), post('c', 20, 1)]
    const ut = oversiktsstrekk(poster, [{ fromId: 'a', toId: 'b' }], new Map(), mål)
    const b = bane(poster, ut, 'a', 'b')
    expect(b.length).toBeGreaterThan(4)
    expect(projiser(b, poster[2]!).avstand).toBeGreaterThanOrEqual(3 - 1e-6)
    // Den korte veien: under posten, som ligger over linja.
    expect(Math.min(...b.map((p) => p.y))).toBeLessThan(-1.5)
    expect(Math.max(...b.map((p) => p.y))).toBeLessThanOrEqual(1e-9)
  })

  it('kommer inn fra siden når ringen til en annen post står inntil målet', () => {
    const poster = [post('a', 0, 0), post('b', 40, 0), post('c', 35.5, 1)]
    const ut = oversiktsstrekk(poster, [{ fromId: 'a', toId: 'b' }], new Map(), mål)
    const b = bane(poster, ut, 'a', 'b')
    expect(b.length).toBeGreaterThan(2)
    // Det som tegnes, slutter ved ringen til b og går klar av c.
    const synlig = b.filter((p) => Math.hypot(p.x - 40, p.y) >= 3)
    expect(projiser(synlig, poster[2]!).avstand).toBeGreaterThanOrEqual(3 - 0.05)
  })

  it('buer et strekk som løpes begge veier, til hver sin side', () => {
    const poster = [post('a', 0, 0), post('b', 30, 0)]
    const ut = oversiktsstrekk(
      poster,
      [{ fromId: 'a', toId: 'b' }, { fromId: 'b', toId: 'a' }],
      new Map(),
      mål,
    )
    const fram = ut.get(legNøkkel('a', 'b'))!.bends
    const hjem = ut.get(legNøkkel('b', 'a'))!.bends
    expect(Math.min(...fram.map((p) => p.y))).toBeGreaterThan(0)
    expect(Math.max(...hjem.map((p) => p.y))).toBeLessThan(0)
  })

  it('har ingen knekkpunkter inne i ringene i endene', () => {
    // Et kort strekk: de første punktene på buen ligger inne i ringen.
    const poster = [post('a', 0, 0), post('b', 9, 0)]
    const ut = oversiktsstrekk(
      poster,
      [{ fromId: 'a', toId: 'b' }, { fromId: 'b', toId: 'a' }],
      new Map(),
      mål,
    )
    for (const leg of ut.values()) {
      expect(leg.bends.length).toBeGreaterThan(1)
      for (const p of leg.bends) {
        expect(Math.hypot(p.x, p.y)).toBeGreaterThan(2.9)
        expect(Math.hypot(p.x - 9, p.y)).toBeGreaterThan(2.9)
      }
    }
  })

  it('rører ikke et strekk løypeleggeren har knekt, og tar vare på klippene', () => {
    const poster = [post('a', 0, 0), post('b', 40, 0), post('c', 20, 1), post('d', 20, -20)]
    const knekt: Leg = { fromId: 'a', toId: 'b', bends: [{ x: 20, y: 0.5 }], merking: 'ingen' }
    const klipt: Leg = { fromId: 'd', toId: 'c', bends: [], merking: 'ingen', klipp: [{ fra: 5, lengde: 2 }] }
    const inn = new Map([
      [legNøkkel('a', 'b'), knekt],
      [legNøkkel('d', 'c'), klipt],
    ])
    const ut = oversiktsstrekk(
      poster,
      [{ fromId: 'a', toId: 'b' }, { fromId: 'd', toId: 'c' }, { fromId: 'c', toId: 'd' }],
      inn,
      mål,
    )
    expect(ut.get(legNøkkel('a', 'b'))).toBe(knekt)
    expect(ut.get(legNøkkel('d', 'c'))!.klipp).toEqual(klipt.klipp)
    expect(ut.get(legNøkkel('d', 'c'))!.bends.length).toBeGreaterThan(0)
  })

  it('går rett fram med en bue rundt ringen når en slak bue ikke går', () => {
    // Poster på begge sider stenger for den slake buen.
    const poster = [
      post('a', 0, 0),
      post('b', 40, 0),
      post('c', 20, 0),
      ...[-12, -9, -6, 6, 9, 12].map((y, i) => post(`h${i}`, 20, y)),
    ]
    const ut = oversiktsstrekk(poster, [{ fromId: 'a', toId: 'b' }], new Map(), mål)
    const bends = ut.get(legNøkkel('a', 'b'))!.bends
    // Først og sist der strekket forlater ringene i endene; resten ligger på
    // ringen til c, ikke langs hele strekket.
    expect(bends[0]!.x).toBeCloseTo(3)
    expect(bends[bends.length - 1]!.x).toBeCloseTo(37)
    expect(bends.length).toBeGreaterThan(3)
    for (const p of bends.slice(1, -1)) expect(Math.hypot(p.x - 20, p.y)).toBeLessThan(3.2)
  })
})

describe('buepunkter', () => {
  it('ligger på en sirkel gjennom endene, med toppen i pila', () => {
    const punkter = buepunkter({ x: 0, y: 0 }, { x: 20, y: 0 }, 4)
    expect(Math.max(...punkter.map((p) => p.y))).toBeCloseTo(4, 1)
    expect(buepunkter({ x: 0, y: 0 }, { x: 20, y: 0 }, -4).every((p) => p.y < 0)).toBe(true)
    expect(buepunkter({ x: 0, y: 0 }, { x: 20, y: 0 }, 0)).toEqual([])
  })
})

describe('strekkpil', () => {
  it('står midt på den lengste biten og peker i løperetningen', () => {
    const pil = strekkpil([[{ x: 0, y: 0 }, { x: 4, y: 0 }], [{ x: 10, y: 0 }, { x: 30, y: 0 }]], 1)!
    expect(pil).toHaveLength(3)
    const [v, spiss, h] = pil as [Punkt, Punkt, Punkt]
    // Armene ligger bak spissen, én på hver side.
    expect(v.x).toBeLessThan(spiss.x)
    expect(h.x).toBeLessThan(spiss.x)
    expect(Math.sign(v.y)).toBe(-Math.sign(h.y))
    // Midten av pila står midt på biten.
    expect((spiss.x + v.x) / 2).toBeCloseTo(20, 6)
  })

  it('snur med strekket', () => {
    const [v, spiss] = strekkpil([[{ x: 30, y: 0 }, { x: 10, y: 0 }]], 1)! as [Punkt, Punkt, Punkt]
    expect(v.x).toBeGreaterThan(spiss.x)
  })

  it('gir ingen pil på et kort strekk', () => {
    expect(strekkpil([[{ x: 0, y: 0 }, { x: 3, y: 0 }]], 1)).toBeNull()
  })
})
