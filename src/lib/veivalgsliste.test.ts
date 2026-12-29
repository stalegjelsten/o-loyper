import { describe, expect, it } from 'vitest'
import { iSammeRekkefølge, lappeplasser, lengreEnnKortest, sammeVei, utenAvviste, veivalgfarge, viaplass, type VistStrekk } from './veivalgsliste'
import type { Punkt, Veialternativ } from './types'

const p = (x: number, y: number): Punkt => ({ x, y })
const [A, B] = [p(0, 0), p(40, 0)]
const vei = (...punkter: Punkt[]): Veialternativ => ({ via: punkter, punkter, grunnlag: 'k.g' })
const bane = (...punkter: Punkt[]) => [A, ...punkter, B]

describe('veivalgene slik de vises', () => {
  it('beholder bokstaven når en post er flyttet litt, og nye kommer etter', () => {
    const gamle = [bane(p(20, 10)), bane(p(20, -10))]
    const nye = [vei(p(20, -10.4)), vei(p(20, 0)), vei(p(20, 9.8))]
    expect(iSammeRekkefølge(gamle, nye, [A, B], 4).map((v) => v.punkter[0]!.y)).toEqual([9.8, -10.4, 0])
    expect(iSammeRekkefølge([], nye, [A, B], 4)).toEqual(nye)
  })

  it('et avvist forslag tar bort det som ligner mest, og bare det', () => {
    const [over, litt, under] = [vei(p(20, 10)), vei(p(20, 8.6)), vei(p(20, -9))]
    const uten = (...avvist: Veialternativ[]) => utenAvviste([over, litt, under], avvist, [A, B], 4)
    expect(uten()).toEqual([over, litt, under])
    expect(uten(litt)).toEqual([over, under])
    expect(uten(over, under)).toEqual([litt])
    // Et avvist som ikke er blant dem lenger, tar ikke med seg noe annet.
    expect(uten(vei(p(20, 30)))).toHaveLength(3)
    // Målt med en post som er flyttet litt siden.
    expect(utenAvviste([over, under], [vei(p(20, 9.5))], [A, p(41, 0)], 4)).toEqual([under])
  })

  it('kjenner igjen den samme veien, men ikke en som går et annet sted et stykke', () => {
    expect(sammeVei(bane(p(20, 5)), bane(p(20, 5.2)), 0.5)).toBe(true)
    expect(sammeVei(bane(), bane(p(18, 0), p(20, 3), p(22, 0)), 0.5)).toBe(false)
  })

  it('forskjellen er regnet av de avrundede tallene, så den stemmer med det som står', () => {
    const strekk = { valg: [{ lengdeM: 100.4 }, { lengdeM: 107.6 }] } as unknown as VistStrekk
    expect(lengreEnnKortest(strekk, 1)).toBe(8)
    expect(lengreEnnKortest(strekk, 0)).toBe(0)
  })

  it('et nytt punkt kommer på riktig plass mellom de andre', () => {
    const via = [p(10, 5), p(30, 5)]
    expect(viaplass(bane(...via), via, p(4, 2))).toBe(0)
    expect(viaplass(bane(...via), via, p(20, 5))).toBe(1)
    expect(viaplass(bane(...via), via, p(37, 1))).toBe(2)
  })

  it('lappene står på hver sin vei, fra hverandre og fra postene', () => {
    const baner = [bane(p(20, 2)), bane(p(20, -2)), bane(p(20, 15))]
    const plasser = lappeplasser(baner, 6)
    expect(plasser).toHaveLength(3)
    plasser.forEach((q, i) => {
      expect(q.x).toBeGreaterThan(4)
      expect(q.x).toBeLessThan(36)
      plasser.slice(0, i).forEach((r) => expect(Math.hypot(q.x - r.x, q.y - r.y)).toBeGreaterThan(5))
    })
    expect(lappeplasser([], 6)).toEqual([])
  })

  it('hver bokstav har sin farge', () => {
    expect(new Set([0, 1, 2, 3, 4, 5].map(veivalgfarge)).size).toBe(6)
  })
})
