import { describe, expect, it } from 'vitest'
import { strekkSomPåArket } from './loypeleggerHjelpere'

describe('strekkSomPåArket', () => {
  it('gjelder i Utskrift, og i Løyper når en del er valgt', () => {
    expect(strekkSomPåArket(true, false, 'velg')).toBe(true)
    expect(strekkSomPåArket(false, true, 'velg')).toBe(true)
    expect(strekkSomPåArket(false, true, 'post')).toBe(true)
    expect(strekkSomPåArket(false, false, 'velg')).toBe(false)
  })

  it('viser strekket slik det er lagret for verktøyene som endrer det', () => {
    for (const verktøy of ['knekk', 'bue', 'klipp', 'merk', 'kartutdeling']) {
      expect(strekkSomPåArket(true, true, verktøy)).toBe(false)
      expect(strekkSomPåArket(false, true, verktøy)).toBe(false)
    }
  })
})
