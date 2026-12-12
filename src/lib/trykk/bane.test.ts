import { describe, expect, it } from 'vitest'
import type { OcadKoordinat } from '../kartsymboler'
import {
  FLYTT,
  HJØRNE,
  KURVE,
  LINJE,
  LUKK,
  SEKSJON,
  forskyv,
  innenfor,
  ocadBane,
  ocadPolylinjer,
  omriss,
  polylinje,
  punktVed,
  sirkel,
  utdrag,
} from './bane'

/** Et OCAD-punkt i hundredels millimeter, med flaggene slik fila har dem. */
const pkt = (x: number, y: number, xFlags = 0, yFlags = 0): OcadKoordinat =>
  Object.assign([x, y], { xFlags, yFlags })

describe('ocadBane', () => {
  it('regner om til millimeter og beholder kurvene', () => {
    const bane = ocadBane([pkt(0, 0), pkt(100, 0, 1), pkt(200, 100, 2), pkt(200, 200), pkt(300, 200)])
    expect(bane).toEqual([FLYTT, 0, 0, KURVE, 1, 0, 2, 1, 2, 2, LINJE, 3, 2])
  })

  it('begynner en ny, lukket delbane ved et hull', () => {
    const bane = ocadBane(
      [pkt(0, 0), pkt(1000, 0), pkt(1000, 1000), pkt(200, 200, 0, 2), pkt(400, 200), pkt(400, 400)],
      true,
    )
    expect(bane).toEqual([
      FLYTT, 0, 0, LINJE, 10, 0, LINJE, 10, 10, LUKK,
      FLYTT, 2, 2, LINJE, 4, 2, LINJE, 4, 4, LUKK,
    ])
  })
})

describe('ocadPolylinjer', () => {
  it('deler en kurve så fint at de rette stykkene følger den', () => {
    // En kvartsirkel med radius 10 mm.
    const k = 552.2847498
    const [p] = ocadPolylinjer([pkt(1000, 0), pkt(1000, k, 1), pkt(k, 1000, 2), pkt(0, 1000)])
    expect(p!.x.length).toBeGreaterThan(10)
    for (let i = 0; i < p!.x.length; i++) {
      expect(Math.hypot(p!.x[i]!, p!.y[i]!)).toBeCloseTo(10, 2)
    }
    expect(p!.s.at(-1)!).toBeCloseTo((Math.PI * 10) / 2, 2)
  })

  it('merker hjørnepunkt og strekpunkt', () => {
    const [p] = ocadPolylinjer([pkt(0, 0), pkt(100, 0, 0, 1), pkt(200, 0, 0, 8), pkt(300, 0)])
    expect(p!.flagg).toEqual([0, SEKSJON | HJØRNE, SEKSJON, 0])
  })

  it('fører en ring tilbake til start når den skal lukkes', () => {
    const [p] = ocadPolylinjer([pkt(0, 0), pkt(100, 0), pkt(100, 100)], true)
    expect([p!.x.at(-1), p!.y.at(-1)]).toEqual([0, 0])
    expect(p!.s.at(-1)!).toBeCloseTo(2 + Math.SQRT2)
  })

  it('slår sammen like punkter etter hverandre', () => {
    const [p] = ocadPolylinjer([pkt(0, 0), pkt(100, 0), pkt(100, 0), pkt(200, 0)])
    expect(p!.x).toEqual([0, 1, 2])
  })
})

describe('punktVed og utdrag', () => {
  const p = polylinje([0, 4, 4], [0, 0, 3])

  it('finner punkt og retning langs linja', () => {
    expect(punktVed(p, 2)).toEqual({ x: 2, y: 0, vinkel: 0 })
    const oppe = punktVed(p, 5)
    expect(oppe.x).toBe(4)
    expect(oppe.y).toBe(1)
    expect(oppe.vinkel).toBeCloseTo(Math.PI / 2)
  })

  it('holder seg på linja utenfor endene', () => {
    expect(punktVed(p, -1)).toMatchObject({ x: 0, y: 0 })
    expect(punktVed(p, 99)).toMatchObject({ x: 4, y: 3 })
  })

  it('tar med hjørnet når biten går rundt det', () => {
    const ut: number[] = []
    utdrag(p, 3, 5, ut)
    expect(ut).toEqual([FLYTT, 3, 0, LINJE, 4, 0, LINJE, 4, 1])
  })

  it('gir ingenting for en bit uten lengde', () => {
    const ut: number[] = []
    utdrag(p, 3, 3, ut)
    expect(ut).toEqual([])
  })
})

describe('forskyv', () => {
  it('fører et rett hjørne ut i en spiss', () => {
    const o = forskyv(polylinje([0, 4, 4], [0, 0, 3]), 1)
    expect(o.x).toEqual([0, 3, 3])
    expect(o.y).toEqual([1, 1, 3])
    expect(o.fra).toEqual([0, 1, 2])
  })

  it('skjærer av et hjørne som er for spisst', () => {
    // Linja snur nesten helt: en spiss ville stukket langt ut.
    const o = forskyv(polylinje([0, 10, 0], [0, 0, 0.5]), 1)
    expect(o.fra).toEqual([0, 1, 1, 2])
  })

  it('går rundt hele en lukket ring', () => {
    const o = forskyv(polylinje([0, 4, 4, 0, 0], [0, 0, 4, 4, 0]), -1)
    expect(o.x).toEqual([-1, 5, 5, -1, -1])
    expect(o.y).toEqual([-1, -1, 5, 5, -1])
  })
})

describe('sirkel, omriss og innenfor', () => {
  it('tegner en sirkel som holder radien', () => {
    const bane: number[] = []
    sirkel(2, 3, 1, bane)
    expect(bane[0]).toBe(FLYTT)
    expect(bane.at(-1)).toBe(LUKK)
    expect(omriss(bane)).toEqual({ minX: 1, minY: 2, maxX: 3, maxY: 4 })
  })

  it('regner et hull som utenfor', () => {
    const ringer = ocadPolylinjer(
      [
        pkt(0, 0), pkt(1000, 0), pkt(1000, 1000), pkt(0, 1000),
        pkt(400, 400, 0, 2), pkt(600, 400), pkt(600, 600), pkt(400, 600),
      ],
      true,
    )
    expect(ringer).toHaveLength(2)
    expect(innenfor(ringer, 2, 2)).toBe(true)
    expect(innenfor(ringer, 5, 5)).toBe(false)
    expect(innenfor(ringer, 12, 5)).toBe(false)
  })
})
