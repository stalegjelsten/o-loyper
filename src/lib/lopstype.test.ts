import { describe, expect, it } from 'vitest'
import { løpstypeFor, TRENINGSTRINN, trinnFor } from './lopstype'
import { STEG } from './status'

describe('løpstypen', () => {
  it('gir en trening bare utsetting og innhenting, uten streng modus', () => {
    expect(trinnFor('trening')).toEqual({
      steg: TRENINGSTRINN,
      kontrollAvAnnen: [],
      strengModus: false,
      strengForAlle: false,
    })
    expect(løpstypeFor(trinnFor('trening'))).toBe('trening')
  })

  it('gir et løp hele stigen og streng modus, og er standard', () => {
    expect(trinnFor('konkurranse')).toEqual({ steg: STEG, strengModus: true })
    expect(løpstypeFor({})).toBe('konkurranse')
    expect(løpstypeFor(trinnFor('konkurranse'))).toBe('konkurranse')
    // Treningstrinnene med streng modus er ikke en trening.
    expect(løpstypeFor({ steg: TRENINGSTRINN })).toBe('konkurranse')
  })
})
