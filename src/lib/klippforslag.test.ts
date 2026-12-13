import { describe, expect, it } from 'vitest'
import { byggKartindeks, type IndeksObjekt, type IndeksSymbol } from './kartgjenkjenning'
import {
  baneutsnitt,
  foreslåRingklipp,
  foreslåStrekklipp,
  forslagVed,
  MEST_KLIPT_GRADER,
  MINSTE_KLIPP_GRADER,
  sideforskjøvet,
  strekkforslagVed,
} from './klippforslag'
import type { Ringklipp } from './types'

const STEIN = 204000
const STI = 505000
const STUP = 201000
const BYGNING = 521000
const SKOG = 408000
const KURVE = 102000

const SYMBOLER: IndeksSymbol[] = [
  { symNum: STEIN, type: 1, description: 'Stein' },
  { symNum: STI, type: 2, description: 'Sti' },
  { symNum: STUP, type: 2, description: 'Stup' },
  { symNum: BYGNING, type: 3, description: 'Bygning' },
  { symNum: SKOG, type: 3, description: 'Tett skog' },
  { symNum: KURVE, type: 2, description: 'Høydekurve' },
]

const punkt = (sym: number, x: number, y: number): IndeksObjekt => ({ sym, ringer: [[{ x, y }]] })
const linje = (sym: number, ...p: [number, number][]): IndeksObjekt => ({
  sym,
  ringer: [p.map(([x, y]) => ({ x, y }))],
})

const indeks = (...objekter: IndeksObjekt[]) => byggKartindeks(objekter, SYMBOLER)!
const MIDT = { x: 100, y: 100 }
const R = 3

const lengde = (k: Ringklipp) => k.til - k.fra
const midtI = (k: Ringklipp) => ((k.fra + k.til) / 2) % 360

describe('foreslåRingklipp', () => {
  it('klipper ringen over en stein på streken', () => {
    // Rett nord for posten: 90° mot klokka fra øst.
    const k = foreslåRingklipp(indeks(punkt(STEIN, 100, 103)), MIDT, R)
    expect(k).toHaveLength(1)
    expect(midtI(k[0]!)).toBeCloseTo(90, 0)
    expect(lengde(k[0]!)).toBeGreaterThan(15)
    expect(lengde(k[0]!)).toBeLessThan(35)
  })

  it('lar ringen stå når detaljen ligger inni eller utenfor', () => {
    const i = indeks(punkt(STEIN, 100, 100.5), punkt(STEIN, 105, 100))
    expect(foreslåRingklipp(i, MIDT, R)).toEqual([])
  })

  it('klipper der en sti krysser ringen, på begge sider', () => {
    const k = foreslåRingklipp(indeks(linje(STI, [90, 100], [110, 100])), MIDT, R, { linjer: true })
    expect(k).toHaveLength(2)
    expect(lengde(k[0]!)).toBeGreaterThanOrEqual(MINSTE_KLIPP_GRADER)
    // Øst (rundt 0°) og vest (180°).
    expect(forslagVed(k, 0)).toBeGreaterThanOrEqual(0)
    expect(forslagVed(k, 180)).toBeGreaterThanOrEqual(0)
    expect(forslagVed(k, 90)).toBe(-1)
  })

  it('lar stier være til det er bedt om dem, men tar alltid stup', () => {
    const i = indeks(linje(STI, [90, 100], [110, 100]), linje(STUP, [100, 90], [100, 110]))
    const k = foreslåRingklipp(i, MIDT, R)
    expect(k).toHaveLength(2)
    expect(forslagVed(k, 90)).toBeGreaterThanOrEqual(0)
    expect(forslagVed(k, 270)).toBeGreaterThanOrEqual(0)
    expect(forslagVed(k, 0)).toBe(-1)
  })

  it('klipper ikke for en sti som følger ringen', () => {
    const bue: [number, number][] = []
    for (let v = 0; v <= 120; v += 5) {
      bue.push([100 + R * Math.cos((v * Math.PI) / 180), 100 + R * Math.sin((v * Math.PI) / 180)])
    }
    expect(foreslåRingklipp(indeks(linje(STI, ...bue)), MIDT, R, { linjer: true })).toEqual([])
  })

  it('klipper for en liten bygning, men ikke for skog og høydekurver', () => {
    const hus: IndeksObjekt = {
      sym: BYGNING,
      ringer: [[{ x: 102.6, y: 99.6 }, { x: 103.4, y: 99.6 }, { x: 103.4, y: 100.4 }, { x: 102.6, y: 100.4 }]],
    }
    const skog: IndeksObjekt = {
      sym: SKOG,
      ringer: [[{ x: 90, y: 90 }, { x: 101, y: 90 }, { x: 101, y: 110 }, { x: 90, y: 110 }]],
    }
    const k = foreslåRingklipp(indeks(hus, skog, linje(KURVE, [100, 90], [100, 110])), MIDT, R)
    expect(k).toHaveLength(1)
    expect(forslagVed(k, 0)).toBe(0)
  })

  it('holder seg under taket, og tar det viktigste først', () => {
    const objekter: IndeksObjekt[] = []
    // Stier i stjerne gjennom posten: tolv kryssinger.
    for (let v = 0; v < 180; v += 30) {
      const c = Math.cos((v * Math.PI) / 180)
      const s = Math.sin((v * Math.PI) / 180)
      objekter.push(linje(STI, [100 - 10 * c, 100 - 10 * s], [100 + 10 * c, 100 + 10 * s]))
    }
    // Og en stein mellom to av dem.
    const sv = (45 * Math.PI) / 180
    objekter.push(punkt(STEIN, 100 + R * Math.cos(sv), 100 + R * Math.sin(sv)))
    const k = foreslåRingklipp(indeks(...objekter), MIDT, R, { linjer: true })
    const sum = k.reduce((s, b) => s + lengde(b), 0)
    expect(sum).toBeGreaterThan(0)
    expect(sum).toBeLessThanOrEqual(MEST_KLIPT_GRADER + 12)
    expect(forslagVed(k, 45)).toBeGreaterThanOrEqual(0)
  })

  it('foreslår ikke det som alt er klipt', () => {
    const i = indeks(punkt(STEIN, 100, 103), punkt(STEIN, 103, 100))
    const k = foreslåRingklipp(i, MIDT, R, { finnes: [{ fra: 60, til: 120 }] })
    expect(k).toHaveLength(1)
    expect(forslagVed(k, 0)).toBe(0)
    expect(forslagVed(k, 90)).toBe(-1)
  })

  it('gir et klipp over 0° med til over 360', () => {
    const k = foreslåRingklipp(indeks(punkt(STEIN, 103, 100)), MIDT, R)
    expect(k).toHaveLength(1)
    expect(k[0]!.fra).toBeGreaterThan(340)
    expect(k[0]!.til).toBeGreaterThan(360)
  })

  it('en bredere strek klipper mer', () => {
    const i = indeks(linje(STUP, [100, 90], [100, 110]))
    const smal = foreslåRingklipp(i, MIDT, R, { strek: 0.35 })
    const bred = foreslåRingklipp(i, MIDT, R, { strek: 1 })
    expect(lengde(bred[0]!)).toBeGreaterThan(lengde(smal[0]!))
  })
})

describe('foreslåStrekklipp', () => {
  // Et strekk rett østover fra (100, 100) til (140, 100), med ringer på 3 mm.
  const BANE = [{ x: 100, y: 100 }, { x: 140, y: 100 }]
  const KUTT = { fraKutt: 3.3, tilKutt: 3.3 }

  it('klipper over en stein under streken', () => {
    const k = foreslåStrekklipp(indeks(punkt(STEIN, 120, 100.1)), BANE, KUTT)
    expect(k).toHaveLength(1)
    expect(k[0]!.fra + k[0]!.lengde / 2).toBeCloseTo(20, 0)
    expect(k[0]!.lengde).toBeGreaterThan(0.8)
    expect(k[0]!.lengde).toBeLessThan(2)
    expect(strekkforslagVed(k, 20)).toBe(0)
    expect(strekkforslagVed(k, 25)).toBe(-1)
  })

  it('lar steinen ved siden av streken og den inni ringen være', () => {
    const i = indeks(punkt(STEIN, 120, 101.5), punkt(STEIN, 101, 100))
    expect(foreslåStrekklipp(i, BANE, KUTT)).toEqual([])
  })

  it('klipper der en sti går langs streken, ikke der den krysser', () => {
    const krysser = linje(STI, [115, 90], [115, 110])
    const langs = linje(STI, [124, 100.1], [130, 100.2], [134, 106])
    const k = foreslåStrekklipp(indeks(krysser, langs), BANE, KUTT)
    expect(k).toHaveLength(1)
    expect(k[0]!.fra).toBeGreaterThan(23)
    expect(k[0]!.fra).toBeLessThan(24.5)
    expect(k[0]!.fra + k[0]!.lengde).toBeGreaterThan(29.5)
    expect(k[0]!.fra + k[0]!.lengde).toBeLessThan(31.5)
  })

  it('følger banen gjennom en knekk', () => {
    const bane = [{ x: 100, y: 100 }, { x: 120, y: 100 }, { x: 120, y: 120 }]
    const k = foreslåStrekklipp(indeks(punkt(STEIN, 120, 110)), bane, KUTT)
    expect(k).toHaveLength(1)
    expect(k[0]!.fra + k[0]!.lengde / 2).toBeCloseTo(30, 0)
  })

  it('klipper høyst halve strekket, og tar punktene først', () => {
    const sti = linje(STI, [100, 100.1], [140, 100.1])
    const k = foreslåStrekklipp(indeks(sti, punkt(STEIN, 110, 100)), BANE, KUTT)
    expect(k).toHaveLength(1)
    expect(strekkforslagVed(k, 10)).toBe(0)
  })

  it('foreslår ikke det som alt er klipt', () => {
    const i = indeks(punkt(STEIN, 110, 100), punkt(STEIN, 125, 100))
    const k = foreslåStrekklipp(i, BANE, { ...KUTT, finnes: [{ fra: 9, lengde: 2 }] })
    expect(k).toHaveLength(1)
    expect(strekkforslagVed(k, 25)).toBe(0)
  })
})

describe('baneutsnitt og sideforskjøvet', () => {
  it('tar med knekken mellom endene', () => {
    const bane = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]
    expect(baneutsnitt(bane, 8, 13)).toEqual([{ x: 8, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 3 }])
    expect(baneutsnitt(bane, 2, 4)).toEqual([{ x: 2, y: 0 }, { x: 4, y: 0 }])
  })

  it('flytter linja til venstre for retningen', () => {
    const ut = sideforskjøvet([{ x: 0, y: 0 }, { x: 10, y: 0 }], 1)
    expect(ut[0]!.y).toBeCloseTo(1)
    expect(ut[1]!.y).toBeCloseTo(1)
  })
})
