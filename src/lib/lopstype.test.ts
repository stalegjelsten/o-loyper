import { describe, expect, it } from 'vitest'
import { løpstypeFor, TRENINGSTRINN, trinnFor, trinnVedPostmarkering } from './lopstype'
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

describe('trinnene etter hva som står ute på postene', () => {
  const UTEN_MERKING = STEG.filter((s) => s !== 'merket' && s !== 'merke-kontrollert')

  it('har ingen egen merkerunde når posten selv er et merkebånd', () => {
    expect(trinnFor('konkurranse', 'merkebånd').steg).toEqual(UTEN_MERKING)
    expect(trinnFor('konkurranse', 'ingen').steg).not.toContain('innhentet')
    expect(trinnFor('konkurranse', 'ekt').steg).toEqual(STEG)
    // En trening kjennes igjen på trinnene, og har alltid de samme.
    expect(trinnFor('trening', 'ingen').steg).toEqual(TRENINGSTRINN)
  })

  it('følger med når valget byttes, og tilbake igjen', () => {
    expect(trinnVedPostmarkering({ steg: STEG, strengModus: true }, null, 'merkebånd')).toEqual({
      steg: UTEN_MERKING,
    })
    expect(
      trinnVedPostmarkering({ steg: UTEN_MERKING, strengModus: true }, 'merkebånd', 'emitag'),
    ).toEqual({ steg: STEG })
  })

  it('tar bort kravet om en annen på et trinn som går ut', () => {
    expect(
      trinnVedPostmarkering(
        { steg: STEG, kontrollAvAnnen: ['merke-kontrollert', 'kontrollert'] },
        undefined,
        'merkebånd',
      ),
    ).toEqual({ steg: UTEN_MERKING, kontrollAvAnnen: ['kontrollert'] })
  })

  it('lar trinn noen har valgt selv, og en trening, stå', () => {
    const egne = STEG.filter((s) => s !== 'prøveløpt')
    expect(trinnVedPostmarkering({ steg: egne }, null, 'merkebånd')).toBeNull()
    expect(trinnVedPostmarkering(trinnFor('trening'), null, 'merkebånd')).toBeNull()
    expect(trinnVedPostmarkering({ steg: STEG }, null, 'ekt')).toBeNull()
  })
})
