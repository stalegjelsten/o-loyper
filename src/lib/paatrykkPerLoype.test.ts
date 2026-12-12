import { describe, expect, it } from 'vitest'
import { forLøype, harEgetPaatrykk, mmPåUtskrift, normmål, type Paatrykk } from './kartnorm'

const felles: Paatrykk = {
  kartmålestokk: 10000,
  utskriftsmålestokk: 10000,
  modus: 'forstørret',
  strekluft: 0.2,
  perLøype: {
    lang: { størrelser: { ring: 1, strek: 0.8, nummer: 1 } },
    kort: { modus: 'utskrift', strekluft: 0 },
    tom: {},
  },
}

describe('påtrykk per løype', () => {
  it('legger løypas egne innstillinger over det felles', () => {
    const lang = forLøype(felles, 'lang')
    expect(lang.størrelser).toEqual({ ring: 1, strek: 0.8, nummer: 1 })
    // Det løypa ikke har satt selv, følger de andre.
    expect(lang.modus).toBe('forstørret')
    expect(lang.strekluft).toBe(0.2)
    expect(mmPåUtskrift(normmål(lang).strek, lang)).toBeCloseTo(
      mmPåUtskrift(normmål(felles).strek, felles) * 0.8,
    )
  })

  it('tar med en luft på null', () => {
    const kort = forLøype(felles, 'kort')
    expect(kort.strekluft).toBe(0)
    expect(kort.modus).toBe('utskrift')
  })

  it('gir det felles tilbake for alle løyper og for løyper uten egne', () => {
    expect(forLøype(felles, null)).toBe(felles)
    expect(forLøype(felles, 'ukjent')).toBe(felles)
    expect(harEgetPaatrykk(felles, 'tom')).toBe(false)
    expect(harEgetPaatrykk(felles, 'lang')).toBe(true)
    expect(harEgetPaatrykk(felles, null)).toBe(false)
  })
})
