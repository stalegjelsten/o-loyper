import { describe, expect, it } from 'vitest'
import type { OcadKoordinat } from '../kartsymboler'
import type { OcadElement, OcadSymbol } from './ocadTegner'
import { kartsymboler, medSymboljustering, rensSymboljustering } from './symboljustering'
import { HULL, KONTROLL1, KONTROLL2, fraOcad, rensTegning, svgBane, tilOcad, treffer, type Symbolelement } from './symboltegning'

const pkt = (x: number, y: number, xFlags = 0, yFlags = 0): OcadKoordinat => Object.assign([x, y], { xFlags, yFlags })

const stein: OcadSymbol = {
  type: 1,
  symNum: 206000,
  number: '206.0',
  description: 'Stein',
  status: 0,
  elements: [{ type: 4, flags: 0, color: 1, lineWidth: 0, diameter: 40, coords: [pkt(0, 0)] }],
}

describe('symboltegning', () => {
  it('gjør elementene fra fila om til millimeter og tilbake, med kurver og hull', () => {
    const elementer: OcadElement[] = [
      { type: 1, flags: 1, color: 2, lineWidth: 18, diameter: 0, coords: [pkt(0, 0), pkt(10, 20, 1), pkt(30, 20, 2), pkt(40, 0)] },
      { type: 2, flags: 0, color: 3, lineWidth: 0, diameter: 0, coords: [pkt(0, 0), pkt(50, 0), pkt(50, 50), pkt(10, 10, 0, 2), pkt(20, 10), pkt(20, 20)] },
      { type: 3, flags: 0, color: 1, lineWidth: 10, diameter: 60, coords: [pkt(5, -5)] },
    ]
    const mm = fraOcad(elementer)
    expect(mm[0]).toEqual({
      slag: 'strek',
      farge: 2,
      strek: 0.18,
      ender: 'runde',
      punkter: [[0, 0], [0.1, 0.2, KONTROLL1], [0.3, 0.2, KONTROLL2], [0.4, 0]],
    })
    expect(mm[1]!.punkter[3]).toEqual([0.1, 0.1, HULL])
    expect(mm[2]).toEqual({ slag: 'ring', farge: 1, strek: 0.1, diameter: 0.6, punkter: [[0.05, -0.05]] })
    const tilbake = tilOcad(mm)
    expect(tilbake.map((e) => [e.type, e.flags, e.color, e.lineWidth, e.diameter])).toEqual(
      elementer.map((e) => [e.type, e.flags, e.color, e.lineWidth, e.diameter]),
    )
    expect(tilbake[0]!.coords.map((c) => [c[0], c[1], c.xFlags, c.yFlags])).toEqual(
      elementer[0]!.coords.map((c) => [c[0], c[1], c.xFlags, c.yFlags]),
    )
    expect(tilbake[1]!.coords[3]!.yFlags).toBe(2)
    expect(svgBane(mm[0]!.punkter, false)).toBe('M0 0 C0.1 0.2 0.3 0.2 0.4 0')
    expect(svgBane(mm[1]!.punkter, true)).toBe('M0 0 L0.5 0 L0.5 0.5 Z M0.1 0.1 L0.2 0.1 L0.2 0.2 Z')
  })

  it('renser bort elementer som ikke kan tegnes', () => {
    expect(
      rensTegning({
        symbol: [
          { slag: 'prikk', farge: 1, diameter: 0.4, punkter: [[0, 0]] },
          { slag: 'strek', farge: 1, strek: 0.1, punkter: [[0, 0]] },
          { slag: 'flate', farge: 1, punkter: [[0, 0], [1, 0], ['x', 1]] },
          { slag: 'spiral', farge: 1, punkter: [[0, 0]] },
        ],
        hoved: [],
        tull: [{ slag: 'prikk', farge: 1, punkter: [[0, 0]] }],
      }),
    ).toEqual({ symbol: [{ slag: 'prikk', farge: 1, diameter: 0.4, punkter: [[0, 0]] }], hoved: [] })
    expect(rensTegning('x')).toBeUndefined()
    expect(rensSymboljustering({ '206.0': { tegning: { symbol: [] } } })).toEqual({ '206.0': { tegning: { symbol: [] } } })
  })

  it('treffer elementene i redigereren', () => {
    const strek: Symbolelement = { slag: 'strek', farge: 1, strek: 0.2, punkter: [[0, 0], [1, 0]] }
    const ring: Symbolelement = { slag: 'ring', farge: 1, strek: 0.1, diameter: 1, punkter: [[0, 0]] }
    const flate: Symbolelement = { slag: 'flate', farge: 1, punkter: [[0, 0], [1, 0], [1, 1], [0, 1]] }
    expect(treffer(strek, 0.5, 0.09, 0.01)).toBe(true)
    expect(treffer(strek, 0.5, 0.3, 0.01)).toBe(false)
    expect(treffer(ring, 0.45, 0, 0.01)).toBe(true)
    expect(treffer(ring, 0, 0, 0.01)).toBe(false)
    expect(treffer(flate, 0.5, 0.5, 0)).toBe(true)
    expect(treffer(flate, 1.5, 0.5, 0.01)).toBe(false)
  })

  it('gir redigereren delene symbolet har, og tegner med den nye tegningen', () => {
    const gjerde: OcadSymbol = {
      type: 2, symNum: 524000, number: '524.0', description: 'Gjerde', status: 0, lineWidth: 18, mainLength: 200, nPrimSym: 0,
    }
    const [s, g] = kartsymboler([gjerde, stein])
    expect(g!.deler).toEqual({ hoved: [] })
    expect(s!.deler).toEqual({ symbol: [{ slag: 'prikk', farge: 1, diameter: 0.4, punkter: [[0, 0]] }] })

    const tagg: Symbolelement = { slag: 'strek', farge: 1, strek: 0.1, ender: 'butte', punkter: [[0, 0], [0, -0.5]] }
    const kryss: Symbolelement[] = [
      { slag: 'strek', farge: 1, strek: 0.1, ender: 'butte', punkter: [[-0.2, -0.2], [0.2, 0.2]] },
      { slag: 'strek', farge: 1, strek: 0.1, ender: 'butte', punkter: [[-0.2, 0.2], [0.2, -0.2]] },
    ]
    const { symboler } = medSymboljustering([gjerde, stein], {
      '524.0': { tegning: { hoved: [tagg] } },
      '206.0': { tegning: { symbol: kryss }, størrelse: 200 },
    })
    expect(symboler[0]!.nPrimSym).toBe(1)
    expect(symboler[0]!.primSymElements![0]!.coords.map((c) => [c[0], c[1]])).toEqual([[0, 0], [0, -50]])
    // Størrelsen forstørrer den nye tegningen.
    expect(symboler[1]!.elements!.map((e) => e.coords[0]![0])).toEqual([-40, -40])
    expect(stein.elements![0]!.type).toBe(4)
  })
})
