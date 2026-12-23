import { describe, expect, it } from 'vitest'
import type { LayerSpecification } from 'maplibre-gl'
import { fjernUsynligePrikker, rettRinger } from './usynligePrikker'
import { eksp } from './dobbeltlinjer'
import type { PrikkSymbol } from './usynligePrikker'

function prikk(id: string): LayerSpecification {
  return { id, type: 'circle', source: 'kart', paint: {} }
}

/** «Avlang punkthøyde» slik Voie 2013 har den. */
const AVLANG: PrikkSymbol = {
  symNum: 113000,
  elements: [
    { type: 4, diameter: 0 },
    { type: 4, diameter: 0 },
    { type: 2 },
  ],
}

const PUNKTHØYDE: PrikkSymbol = { symNum: 112000, elements: [{ type: 4, diameter: 60 }] }

describe('fjernUsynligePrikker', () => {
  it('tar bort prikker med diameter 0, men lar de andre stå', () => {
    const style: LayerSpecification[] = [
      prikk('symbol-113000-element-0'),
      prikk('symbol-113000-element-1'),
      { id: 'symbol-113000-element-2', type: 'fill', source: 'kart', paint: {} },
      prikk('symbol-112000-element-0'),
    ]
    fjernUsynligePrikker(style, [AVLANG, PUNKTHØYDE])
    expect(style.map((l) => l.id)).toEqual(['symbol-113000-element-2', 'symbol-112000-element-0'])
  })

  it('tar bort ringer uten strek og prikker i linjesymboler', () => {
    const linje: PrikkSymbol = {
      symNum: 509000,
      primSymElements: [{ type: 3, diameter: 50, lineWidth: 0 }],
      cornerSymElements: [{ type: 4, diameter: 40 }],
    }
    const style = [prikk('symbol-509000-prim-0'), prikk('symbol-509000-corner-0')]
    fjernUsynligePrikker(style, [linje])
    expect(style.map((l) => l.id)).toEqual(['symbol-509000-corner-0'])
  })

  it('lar lag den ikke kjenner igjen stå', () => {
    const style = [prikk('symbol-999000-element-0'), prikk('noe-annet')]
    fjernUsynligePrikker(style, [AVLANG])
    expect(style).toHaveLength(2)
  })
})

describe('rettRinger', () => {
  it('legger streken innenfor diameteren og skalerer den med målestokken', () => {
    // Et tre på et sprintkart i 1:4000: ring 0,6 mm med 0,15 mm strek.
    const tre: PrikkSymbol = { symNum: 418000, elements: [{ type: 3, diameter: 60, lineWidth: 15 }] }
    const style = [prikk('symbol-418000-element-0'), prikk('symbol-112000-element-0')]
    const skala = 4000 / 15000
    rettRinger(style, [tre, PUNKTHØYDE], skala)
    const paint = (style[0] as { paint: Record<string, unknown> }).paint
    expect(paint['circle-radius']).toEqual(eksp(1.5 * skala))
    expect(paint['circle-stroke-width']).toEqual(eksp(1.5 * skala))
    // Prikkene røres ikke.
    expect((style[1] as { paint: Record<string, unknown> }).paint).toEqual({})
  })
})
