import { describe, expect, it } from 'vitest'
import { avstandTekst, innom, nærhet } from './postnaerhet'

describe('nærhet', () => {
  const poster = [
    { id: 'a', navn: '31', lat: 60, lon: 10 },
    { id: 'b', navn: '32', lat: 60.01, lon: 10 },
  ]

  it('finner nærmeste punkt og når sporet var der', () => {
    const svar = nærhet(
      [
        [60.0001, 10, 1000],
        [60.005, 10, 2000],
      ],
      poster,
    )
    expect(svar[0].meter).toBeCloseTo(11.1, 0)
    expect(svar[0].tid).toBe(1000)
    // 0,005 grader nord for 32: drøyt 550 m.
    expect(svar[1].meter).toBeCloseTo(556, -1)
    expect(svar[1].tid).toBe(2000)
    expect(innom(svar, 25)).toBe(1)
  })

  it('gir uendelig avstand for et tomt spor', () => {
    expect(nærhet([], poster)[0].meter).toBe(Infinity)
  })
})

describe('avstandTekst', () => {
  it('skriver meter og kilometer', () => {
    expect(avstandTekst(12.4)).toBe('12 m')
    expect(avstandTekst(1340)).toBe('1,3 km')
    expect(avstandTekst(Infinity)).toBe('–')
  })
})
