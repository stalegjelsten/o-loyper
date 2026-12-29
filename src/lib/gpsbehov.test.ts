import { describe, expect, it } from 'vitest'
import { trengerGps, type Gpsbehov } from './gpsbehov'

const INGEN: Gpsbehov = {
  avspillingsside: false,
  iPoster: false,
  settesOpp: false,
  kalibrerer: false,
  delerPosisjon: false,
}

describe('når appen trenger posisjonen', () => {
  it('spør ikke før noe trenger den', () => {
    expect(trengerGps(INGEN)).toBe(false)
  })

  it('trenger den i Poster, i kalibreringen og når posisjonen deles', () => {
    expect(trengerGps({ ...INGEN, iPoster: true })).toBe(true)
    expect(trengerGps({ ...INGEN, kalibrerer: true })).toBe(true)
    expect(trengerGps({ ...INGEN, delerPosisjon: true })).toBe(true)
  })

  it('venter mens et nytt løp settes opp over Poster', () => {
    expect(trengerGps({ ...INGEN, iPoster: true, settesOpp: true })).toBe(false)
    // Kalibreringen kan åpnes fra veiviseren.
    expect(trengerGps({ ...INGEN, kalibrerer: true, settesOpp: true })).toBe(true)
  })

  it('spør aldri publikum', () => {
    expect(
      trengerGps({
        avspillingsside: true,
        iPoster: true,
        settesOpp: false,
        kalibrerer: true,
        delerPosisjon: true,
      }),
    ).toBe(false)
  })
})
