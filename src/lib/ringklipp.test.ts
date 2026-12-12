import { describe, expect, it } from 'vitest'
import { autoklipp, ringklippSomTegnes, slåSammenKlipp } from './ringklipp'
import type { Control } from './types'

const post = (id: string, x: number, y: number, kind: Control['kind'] = 'normal'): Control => ({
  id,
  kind,
  x,
  y,
  descriptions: [],
})

describe('slåSammenKlipp', () => {
  it('slår sammen buer som overlapper, også over 0°', () => {
    expect(
      slåSammenKlipp([
        { fra: 0, til: 50 },
        { fra: 20, til: 30 },
        { fra: 100, til: 120 },
      ]),
    ).toEqual([
      { fra: 0, til: 50 },
      { fra: 100, til: 120 },
    ])
    expect(
      slåSammenKlipp([
        { fra: 340, til: 370 },
        { fra: 5, til: 40 },
      ]),
    ).toEqual([{ fra: 340, til: 400 }])
    expect(slåSammenKlipp([{ fra: -20, til: 20 }])).toEqual([{ fra: 340, til: 380 }])
  })
})

describe('autoklipp', () => {
  it('klipper ringene der de går inn i hverandre', () => {
    // Radius 2,5, sentrene 2,5 fra hverandre: krysser 60° til hver side.
    const k = autoklipp([post('a', 0, 0), post('b', 2.5, 0)], 2.5)
    expect(k.get('a')![0]!.fra).toBeCloseTo(300)
    expect(k.get('a')![0]!.til).toBeCloseTo(420)
    expect(k.get('b')![0]!.fra).toBeCloseTo(120)
    expect(k.get('b')![0]!.til).toBeCloseTo(240)
  })

  it('lar ringer som ikke møtes, start og mål være', () => {
    expect(autoklipp([post('a', 0, 0), post('b', 5.1, 0)], 2.5).size).toBe(0)
    expect(autoklipp([post('a', 0, 0), post('s', 1, 0, 'start')], 2.5).size).toBe(0)
  })
})

describe('ringklippSomTegnes', () => {
  it('legger sammen postens, løypas og de automatiske klippene', () => {
    const a = { ...post('a', 0, 0), ringklipp: [{ fra: 80, til: 100 }] }
    const b = post('b', 2.5, 0)
    const klipp = ringklippSomTegnes([a, b], { ringklipp: { a: [{ fra: 90, til: 150 }] } }, 2.5)
    expect(klipp.get('a')!.map((k) => [Math.round(k.fra), Math.round(k.til)])).toEqual([
      [80, 150],
      [300, 420],
    ])
    // Uten løype: bare postens egne og de automatiske.
    const alle = ringklippSomTegnes([a, post('c', 50, 50)], null, 2.5)
    expect(alle.get('a')).toEqual([{ fra: 80, til: 100 }])
    expect(alle.has('c')).toBe(false)
  })
})
