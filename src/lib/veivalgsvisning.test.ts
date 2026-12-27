import { describe, expect, it } from 'vitest'
import { lengdeForNyLøype, medPlassTilKnott } from './veivalgsvisning'

describe('lengden i en ny løype', () => {
  it('måles langs korteste lovlige vei på et sprintkart, og ellers langs strekene', () => {
    expect(lengdeForNyLøype(undefined, 4000, false)).toBe('lovlig')
    expect(lengdeForNyLøype(undefined, 10000, false)).toBeUndefined()
    expect(lengdeForNyLøype('issprom', 10000, false)).toBe('lovlig')
    expect(lengdeForNyLøype('isom', 4000, false)).toBeUndefined()
  })

  it('settes ikke i en OCAD-løypefil, som ikke har plass til valget', () => {
    expect(lengdeForNyLøype('issprom', 4000, true)).toBeUndefined()
  })
})

describe('knottene på en vei', () => {
  const bane = [0, 1, 2, 6, 7, 12, 19, 20].map((x) => ({ x, y: 0 }))

  it('står bare der det er plass, og alle er med når det er zoomet inn', () => {
    // Plassene i veien mellom postene, uten endene.
    expect(medPlassTilKnott(bane, 5)).toEqual([2, 4])
    expect(medPlassTilKnott(bane, 0.5)).toEqual([0, 1, 2, 3, 4, 5])
    expect(medPlassTilKnott(bane, 50)).toEqual([])
    expect(medPlassTilKnott([], 1)).toEqual([])
  })
})
