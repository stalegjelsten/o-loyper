import { describe, expect, it } from 'vitest'
import type { Nordlinjegitter } from '../nordlinjer'
import {
  NORDLINJEFARGE,
  dreidGitter,
  iKartflata,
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
    expect(rensNordlinjevalg({ misvisning: true, tekstMedKartet: true })).toEqual({ misvisning: true, tekstMedKartet: true })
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

describe('dreidGitter', () => {
  // Kartets egne linjer ved x = 5, 25, 45, kuttet ved tittelen (y 30–50) på
  // den midterste.
  const MED: Nordlinjegitter = {
    ...G,
    kartlinjer: {
      avstand: 20,
      linjer: [
        { c: 5, stykker: [[0, 50]] },
        { c: 25, stykker: [[0, 30]] },
        { c: 45, stykker: [[0, 50]] },
      ],
    },
  }

  it('gjør kartlinjene om til en flate og dreier retningen', () => {
    const d = dreidGitter(MED, 0.2, 2)
    expect(d.kartlinjer).toBeUndefined()
    expect(d.kartflate).toHaveLength(3)
    expect(d.retning.x).toBeCloseTo(-Math.sin(0.2))
    expect(d.retning.y).toBeCloseTo(Math.cos(0.2))
  })

  it('tegner ikke linjene der kartet ikke har egne, utover forlengelsen', () => {
    const d = dreidGitter(MED, 0, 2)
    const stykker = nordlinjestykker(d, 1, { minX: -50, minY: -50, maxX: 150, maxY: 150 }, [], true)
    const ved = (x: number) =>
      stykker.filter(([p]) => Math.abs(p.x - x) < 1e-6).map(([p, q]) => [Math.min(p.y, q.y), Math.max(p.y, q.y)])
    // Linja ved 25 stopper 2 mm over kuttet; de ytre går ut til siden og
    // står hele, og linjer lenger ut enn én avstand er borte.
    expect(ved(25)).toEqual([[-2, 32]])
    expect(ved(5)).toEqual([[-2, 52]])
    expect(ved(65)).toEqual([[-2, 52]])
    expect(ved(85)).toEqual([])
    expect(ved(-15)).toEqual([[-2, 52]])
    expect(ved(-35)).toEqual([])
  })

  it('lar et rutenett uten kartlinjer gå over hele boksen', () => {
    expect(dreidGitter(G, 0.3, 2).kartflate).toBeUndefined()
  })
})

describe('iKartflata', () => {
  it('klipper en skrå linje til flere rektangler som møtes', () => {
    const flate = [
      [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
      [{ x: 10, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 10 }, { x: 20, y: 0 }],
    ]
    const ut = iKartflata([[{ x: -5, y: -5 }, { x: 25, y: 25 }]], flate)
    expect(ut).toHaveLength(1)
    expect(ut[0]![0].x).toBeCloseTo(0)
    expect(ut[0]![1].x).toBeCloseTo(10)
    expect(iKartflata([[{ x: 30, y: 0 }, { x: 30, y: 10 }]], flate)).toEqual([])
  })
})
