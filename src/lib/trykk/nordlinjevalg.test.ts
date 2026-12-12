import { describe, expect, it } from 'vitest'
import type { Nordlinjegitter } from '../nordlinjer'
import {
  NORDLINJEFARGE,
  kartfargeFor,
  nordlinjeavstand,
  nordlinjefarge,
  nordlinjestykker,
  tetthetEtterNormen,
  rensNordlinjevalg,
  tettereGitter,
  utenKlippVed,
} from './nordlinjevalg'
import type { Farge } from './tegneliste'

const G: Nordlinjegitter = { retning: { x: 0, y: 1 }, avstand: 20, fase: 5, bredde: 0.18, farge: 3, css: 'blue' }
const BOKS = { minX: 0, minY: 0, maxX: 100, maxY: 50 }

describe('rensNordlinjevalg', () => {
  it('tar bort det som ikke gjør noe', () => {
    expect(rensNordlinjevalg(undefined)).toBeUndefined()
    expect(rensNordlinjevalg({ farge: 'rød', tetthet: 1, klipp: [] })).toBeUndefined()
    expect(rensNordlinjevalg({ farge: 'svart', tetthet: 9 })).toEqual({ farge: 'svart', tetthet: 4 })
    expect(
      rensNordlinjevalg({ klipp: [{ punkter: [{ x: 1, y: 2 }, { x: 'a' }], bredde: 1 }, { punkter: [], bredde: 1 }] }),
    ).toEqual({ klipp: [{ punkter: [{ x: 1, y: 2 }], bredde: 1 }] })
  })
})

describe('tettereGitter', () => {
  it('beholder kartets linjer og legger nye mellom', () => {
    const t = tettereGitter(G, 2)
    expect(t.avstand).toBe(10)
    expect(t.fase).toBe(5)
    expect(tettereGitter(G, 1)).toBe(G)
  })
})

describe('nordlinjestykker', () => {
  it('gir bare linjene mellom kartets egne', () => {
    const x = nordlinjestykker(G, 2, BOKS, []).map(([p]) => Math.round(p.x))
    // Kartets linjer står ved 5, 25, 45 …; de nye midt mellom.
    expect(x).toEqual([15, 35, 55, 75, 95])
  })

  it('gir alle linjene med `alle`', () => {
    expect(nordlinjestykker(G, 1, BOKS, [], true).map(([p]) => Math.round(p.x))).toEqual([5, 25, 45, 65, 85])
    expect(nordlinjestykker(G, 1, BOKS, [])).toEqual([])
  })

  it('klipper linjene der et strøk går over dem', () => {
    const klipp = [{ punkter: [{ x: 15, y: 20 }, { x: 15, y: 30 }], bredde: 2 }]
    const ved15 = nordlinjestykker(G, 2, BOKS, klipp).filter(([p]) => Math.round(p.x) === 15)
    expect(ved15).toHaveLength(2)
    const [[a, b], [c, d]] = ved15.map(([p, q]) => [Math.min(p.y, q.y), Math.max(p.y, q.y)]) as [number, number][]
    expect(a).toBeCloseTo(0)
    expect(b).toBeCloseTo(19, 0)
    expect(c).toBeCloseTo(31, 0)
    expect(d).toBeCloseTo(50)
  })
})

describe('fargen', () => {
  const farger: Farge[] = [
    { nummer: 0, navn: 'Svart', cmyk: [0, 0, 0, 1], orden: 1 },
    { nummer: 3, navn: 'Blå', cmyk: [1, 0, 0, 0], orden: 5 },
    { nummer: 4, navn: 'Blå 50 %', cmyk: [0.5, 0, 0, 0], orden: 6 },
  ]
  it('finner fargen i kartet', () => {
    expect(kartfargeFor(farger, 'svart')?.nummer).toBe(0)
    expect(nordlinjefarge(farger, 'blå', 3)).toEqual({ nummer: 3 })
  })
  it('lager en ny der kartets nordlinjer ligger, når kartet ikke har fargen', () => {
    const { nummer, ny } = nordlinjefarge([farger[2]!], 'blå', 4)
    expect(nummer).toBe(NORDLINJEFARGE)
    expect(ny?.orden).toBe(6)
  })
})

describe('utenKlippVed', () => {
  it('tar bort klippet som er nærmest', () => {
    const k = [
      { punkter: [{ x: 0, y: 0 }], bredde: 1 },
      { punkter: [{ x: 10, y: 0 }, { x: 10, y: 10 }], bredde: 1 },
    ]
    expect(utenKlippVed(k, { x: 10.5, y: 5 }, 1)).toEqual([k[0]])
    expect(utenKlippVed(k, { x: 50, y: 50 }, 1)).toEqual(k)
  })
})

describe('normen', () => {
  const ved10000 = { kartmålestokk: 15000, utskriftsmålestokk: 10000, norm: 'isom' as const }
  it('regner avstanden i terrenget og på arket', () => {
    // 20 mm i et 1:15 000-kart er 300 m, og 30 mm på arket ved 1:10 000.
    expect(nordlinjeavstand(20, 1, ved10000)).toEqual({ meter: 300, påArket: 30, motNormen: 'lik' })
    expect(nordlinjeavstand(20, 2, ved10000).motNormen).toBe('tettere')
    expect(nordlinjeavstand(500 / 15, 1, ved10000).motNormen).toBe('glissere')
  })
  it('finner tettheten som treffer normen', () => {
    expect(tetthetEtterNormen(40, ved10000)).toBe(2)
    expect(tetthetEtterNormen(500 / 15, ved10000)).toBeNull()
    expect(tetthetEtterNormen(30, { kartmålestokk: 4000, utskriftsmålestokk: 4000, norm: 'issprom' })).toBe(1)
  })
})
