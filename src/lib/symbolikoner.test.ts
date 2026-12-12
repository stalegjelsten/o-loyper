import { describe, expect, it } from 'vitest'
import { symbolikon } from './symbolikoner'
import type { OcadKart, OcadSymbol } from './trykk/ocadTegner'

const SVART = 2
const GUL = 32

function kart(symbols: Partial<OcadSymbol>[]): Pick<OcadKart, 'symbols' | 'colors'> {
  const colors: OcadKart['colors'] = []
  colors[SVART] = { number: SVART, name: 'svart', cmyk: [0, 0, 0, 100], renderOrder: 0 }
  colors[GUL] = { number: GUL, name: 'gul', cmyk: [0, 27, 79, 0], renderOrder: 1 }
  return {
    colors,
    symbols: symbols.map((s) => ({ number: '', description: '', status: 0, ...s })) as OcadSymbol[],
  }
}

describe('symbolikon', () => {
  it('tegner en linje på tvers av ruta, ut over kantene', () => {
    const k = kart([{ type: 2, symNum: 506000, lineColor: SVART, lineWidth: 25, lineStyle: 0 }])
    const ikon = symbolikon(k, 506000, 2, 13)!
    const strek = ikon.tegning.liste.lag.get(SVART)?.[0]
    expect(strek?.t).toBe('strek')
    expect(ikon.tegning.utstrekning.minX).toBeLessThan(ikon.område.minX)
    expect(ikon.tegning.utstrekning.maxX).toBeGreaterThan(ikon.område.maxX)
    expect(ikon.område.maxX).toBeGreaterThanOrEqual(1)
  })

  it('fyller en flate inne i ruta', () => {
    const k = kart([{ type: 3, symNum: 401000, fillColor: GUL, fillOn: true }])
    const ikon = symbolikon(k, 401000, 3, 0)!
    expect(ikon.tegning.liste.lag.get(GUL)?.[0]?.t).toBe('fyll')
    expect(ikon.tegning.utstrekning.maxX).toBeLessThan(ikon.område.maxX)
  })

  it('gir et lite punktsymbol en minste rute, så det ikke blåses opp', () => {
    const k = kart([{ type: 1, symNum: 418000, elements: [] }])
    const ikon = symbolikon(k, 418000, 1, 10)!
    expect(ikon.område.maxX).toBe(0.6)
  })

  it('hopper over tekstsymboler', () => {
    expect(symbolikon(kart([]), 1, 4, 0)).toBeNull()
  })
})
