import { describe, expect, it } from 'vitest'
import { byggHinderkart, henterNett, INGEN_LØYPEHINDRE, type Råhinder } from './hinderkart'
import { banelengde } from './legs'
import type { Underlag } from './passerbarhet'
import { finnVeiforslag, finnVeiGjennom } from './veiforslag'
import type { Punkt } from './types'

type P = [number, number]
const pkt = (r: P[]): Punkt[] => r.map(([x, y]) => ({ x, y }))
const boks = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const hus = (...b: [number, number, number, number]): Råhinder => ({ slag: 'bygning', geometri: 3, orden: 0, halv: 0, ringer: [pkt(boks(...b))] })
const mur = (r: P[]): Råhinder => ({ slag: 'mur', geometri: 2, orden: 0, halv: 0.2, ringer: [pkt(r)] })
const flate = (slag: Underlag, ...b: [number, number, number, number]): Råhinder<Underlag> => ({ slag, geometri: 3, orden: 9, halv: 0, ringer: [pkt(boks(...b))] })
const sti = (slag: Underlag, r: P[]): Råhinder<Underlag> => ({ slag, geometri: 2, orden: 1, halv: 0.3, ringer: [pkt(r)] })
const VERDEN = { minX: 0, minY: 0, maxX: 100, maxY: 100 }
/** Asfalt overalt, der ikke annet er sagt. */
const ASFALT = flate('hardt', 0, 0, 100, 100)
/** 1:4000: fire meter per millimeter. */
const M = 4
const punkt = ([x, y]: P) => ({ punkt: { x, y } })

const forslag = (rå: Råhinder[], a: P, b: P, grunn: Råhinder<Underlag>[] = [ASFALT]) =>
  finnVeiforslag(byggHinderkart(rå, { ...VERDEN }, grunn), punkt(a), punkt(b), INGEN_LØYPEHINDRE, M)
const gjennom = (rå: Råhinder[], a: P, via: P[], b: P, grunn: Råhinder<Underlag>[] = [ASFALT], slakk = 10 / M) =>
  finnVeiGjennom(byggHinderkart(rå, { ...VERDEN }, grunn), punkt(a), pkt(via), punkt(b), INGEN_LØYPEHINDRE, slakk)
/** Hvor høyt veien går der den er midt mellom postene. */
const høyde = (v: { punkter: Punkt[] }, a: P, b: P) => {
  const bane = [...pkt([a]), ...v.punkter, ...pkt([b])]
  const x = (a[0] + b[0]) / 2
  const i = bane.findIndex((p, k) => k > 0 && p.x >= x)
  const [p, q] = [bane[i - 1]!, bane[i]!]
  return p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x)
}

describe('forslagene til veivalg', () => {
  it('begge sider av et kvartal, det korteste først, og målt i ekte lengde', () => {
    const [a, b]: [P, P] = [[30, 50], [70, 50]]
    const f = forslag([hus(40, 44, 60, 58)], a, b)
    expect(f).toHaveLength(2)
    expect(f[0]!.mm).toBeLessThan(f[1]!.mm)
    expect(høyde(f[0]!, a, b)).toBeCloseTo(44, 0)
    expect(høyde(f[1]!, a, b)).toBeCloseTo(58, 0)
    const rundt = (y: number) => 2 * Math.hypot(10, y - 50) + 20
    expect(f[0]!.mm).toBeCloseTo(rundt(44), 0)
    expect(f[1]!.mm).toBeCloseTo(rundt(58), 0)
  })

  it('en stein i veien gir ikke to valg, og fri vei gir ett', () => {
    expect(forslag([hus(49.8, 49.8, 50.2, 50.2)], [30, 50], [70, 50])).toHaveLength(1)
    expect(forslag([], [30, 50], [70, 50])).toEqual([{ punkter: [], mm: 40, via: [] }])
  })

  it('et som er åpenbart lengre, er ikke med', () => {
    // Rett forbi hjørnet på den ene siden, langt rundt på den andre.
    expect(forslag([hus(40, 49, 60, 80)], [30, 50], [70, 50])).toHaveLength(1)
  })

  it('valget må tas ut fra posten: det samme kvartalet teller løpt den ene veien, og ikke den andre', () => {
    // En lang, smal gate, og et kvartal like ved den ene posten.
    const gate = [mur([[50, 48.5], [6, 48.5], [6, 51.5], [50, 51.5]]), hus(54, 44, 74, 57)]
    expect(forslag(gate, [80, 50], [10, 50])).toHaveLength(2)
    expect(forslag(gate, [10, 50], [80, 50])).toHaveLength(1)
  })

  it('ingen lovlig vei gir ingen forslag', () => {
    expect(forslag([mur([[20, 40], [40, 40], [40, 60], [20, 60], [20, 40]])], [30, 50], [70, 50])).toEqual([])
  })

  it('regnes likt når de regnes på nytt av punktene sine', () => {
    const rå = [hus(40, 44, 60, 58), hus(62, 40, 66, 52)]
    const kart = byggHinderkart(rå, { ...VERDEN }, [ASFALT])
    const [a, b] = [punkt([30, 50]), punkt([72, 50])]
    const hentNett = henterNett(3)
    const f = finnVeiforslag(kart, a, b, INGEN_LØYPEHINDRE, M)
    expect(f.length).toBeGreaterThan(1)
    for (const v of f) {
      expect(finnVeiGjennom(kart, a, v.via, b, INGEN_LØYPEHINDRE, 10 / M, hentNett)!.mm).toBeCloseTo(v.mm, 0)
    }
    // Flyttes posten, er hvert av dem fortsatt på sin side av kvartalet.
    const flyttet = punkt([30, 53])
    const etter = f.map((v) => finnVeiGjennom(kart, flyttet, v.via, b, INGEN_LØYPEHINDRE, 10 / M, hentNett)!)
    const før = f.map((v) => høyde(v, [30, 50], [72, 50]))
    etter.forEach((v, i) => expect(Math.sign(høyde(v, [30, 53], [72, 50]) - 51)).toBe(Math.sign(før[i]! - 51)))
  })
})

describe('underlaget i veivalgene', () => {
  const [a, b]: [P, P] = [[20, 50], [80, 50]]
  /** To like lange veier rundt et kvartal, med hvert sitt underlag. */
  const mellom = (over: Underlag, under: Underlag) => {
    const v = gjennom([hus(30, 45, 70, 55)], a, [], b, [flate(over, 0, 50, 100, 100), flate(under, 0, 0, 100, 50)])!
    return høyde(v, a, b) > 50 ? over : under
  }

  it('hardt foran sti foran gult foran hvitt foran grønt', () => {
    const rekke: Underlag[] = ['hardt', 'sti', 'gult', 'ujevntGult', 'hvitt', 'lysegrønt', 'mellomgrønt', 'mørkegrønt']
    for (let i = 1; i < rekke.length; i++) {
      expect(mellom(rekke[i - 1]!, rekke[i]!)).toBe(rekke[i - 1])
      expect(mellom(rekke[i]!, rekke[i - 1]!)).toBe(rekke[i - 1])
    }
  })

  it('følger stien rundt i stedet for å gå rett gjennom skogen, men ikke hvor langt som helst', () => {
    const bue = (h: number): P[] => [[20, 50], [30, 50 + h], [70, 50 + h], [80, 50]]
    const nær = gjennom([], a, [], b, [sti('sti', bue(5))])!
    expect(høyde(nær, a, b)).toBeCloseTo(55, 0)
    // Lengden er den som løpes, ikke det underlaget gjør den til.
    expect(nær.mm).toBeCloseTo(banelengde(pkt(bue(5))), 0)
    expect(høyde(gjennom([], a, [], b, [sti('sti', bue(25))])!, a, b)).toBeCloseTo(50, 0)
  })
})

describe('veien gjennom et punkt', () => {
  const kvartal = [hus(40, 44, 60, 58)]
  const [a, b]: [P, P] = [[30, 50], [70, 50]]

  it('et trykk i gata holder, og veien strammes rundt hjørnene', () => {
    const v = gjennom(kvartal, a, [[50, 59.5]], b)!
    expect(v.mm).toBeCloseTo(2 * Math.hypot(10, 8) + 20, 0)
    expect(gjennom(kvartal, a, [[50, 43]], b)!.mm).toBeCloseTo(2 * Math.hypot(10, 6) + 20, 0)
  })

  it('går innom et punkt langt fra den korteste veien', () => {
    const v = gjennom([], a, [[50, 70]], b)!
    // Punktet gir etter ti meter, 2,5 mm, når veien strammes.
    expect(høyde(v, a, b)).toBeGreaterThan(67)
    expect(høyde(v, a, b)).toBeLessThan(70.2)
  })

  it('tar flere punkter i rekkefølge', () => {
    const v = gjennom([hus(40, 44, 48, 58), hus(52, 42, 60, 56)], a, [[44, 59], [56, 41]], b)!
    const bane = [...pkt([a]), ...v.punkter, ...pkt([b])]
    expect(Math.max(...bane.map((p) => p.y))).toBeGreaterThan(57.5)
    expect(Math.min(...bane.map((p) => p.y))).toBeLessThan(42.5)
  })

  it('et punkt satt litt inn i huset, blir i gata ved siden av; midt i det går det ikke', () => {
    expect(gjennom(kvartal, a, [[50, 56.5]], b)!.mm).toBeCloseTo(2 * Math.hypot(10, 8) + 20, 0)
    expect(gjennom([hus(40, 40, 60, 60)], a, [[50, 50]], b)).toBeNull()
  })

  it('hopper ikke over en mur når den strammes', () => {
    const v = gjennom([mur([[50, 30], [50, 52]])], a, [[50, 53]], b)!
    expect(høyde(v, a, b)).toBeGreaterThan(51.9)
    expect(gjennom([mur([[50, 48], [50, 70]])], a, [[50, 47]], b)!.mm).toBeCloseTo(2 * Math.hypot(20, 2.2), 0)
  })
})
