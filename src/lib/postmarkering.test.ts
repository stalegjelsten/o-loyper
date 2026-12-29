import { describe, expect, it } from 'vitest'
import { forslagFor } from './oppgaver'
import {
  brukerEnheter,
  harKodePåPosten,
  lesPostmarkering,
  POSTMARKERINGER,
  registerFor,
} from './postmarkering'
import type { Postregister } from './postregister'

describe('postmarkeringen', () => {
  it('leser de fire valgene og «ikke svart», og avviser resten', () => {
    for (const { id } of POSTMARKERINGER) expect(lesPostmarkering(id)).toBe(id)
    expect(POSTMARKERINGER.map((p) => p.id)).toEqual(['ekt', 'emitag', 'merkebånd', 'ingen'])
    expect(lesPostmarkering(null)).toBeNull()
    expect(() => lesPostmarkering('stiftklemme')).toThrow('Ukjent postmarkering')
    expect(() => lesPostmarkering(['ekt'])).toThrow()
  })

  it('går ut fra enheter på postene til noen har sagt noe annet', () => {
    expect([undefined, null, 'ekt', 'emitag', 'merkebånd', 'ingen'].map((m) => brukerEnheter(m as never))).toEqual(
      [true, true, true, true, false, false],
    )
    expect(harKodePåPosten('merkebånd')).toBe(false)
  })

  it('bruker klubbens postregister bare når det er for samme system', () => {
    const register: Postregister = { system: 'emitag', units: [{ code: '31' }] }
    expect(registerFor(register, null)).toBe(register)
    expect(registerFor(register, 'emitag')).toBe(register)
    expect(registerFor(register, 'ekt')).toBeNull()
    expect(registerFor(register, 'merkebånd')).toBeNull()
    expect(registerFor(undefined, 'emitag')).toBeNull()
  })
})

describe('forslagene til sjekkpunkter', () => {
  it('spør om batteriet på emiTag, om brikka på EKT, og om båndet på et merkebånd', () => {
    expect(forslagFor('kontrollert', 'emitag').join()).toMatch(/Batterinivået/)
    expect(forslagFor('kontrollert', 'ekt').join()).toMatch(/EKT-brikke/)
    expect(forslagFor('kontrollert', 'ekt').join()).not.toMatch(/Batteri|piper/)
    expect(forslagFor('kontrollert', 'merkebånd')).toEqual(['Merkebåndet henger på riktig detalj'])
    expect(forslagFor('utsatt', 'merkebånd').join()).not.toMatch(/bukk|flagg|Enheten/i)
  })

  it('foreslår ingenting å henge ut eller ta ned når det ikke står noe ute', () => {
    expect(forslagFor('utsatt', 'ingen')).toEqual([])
    expect(forslagFor('kontrollert', 'ingen')).toEqual([])
    expect(forslagFor('sjekket', 'ingen').join()).toMatch(/Detaljen finnes/)
  })

  it('er de samme som for emiTag når ingen har svart', () => {
    expect(forslagFor('utsatt', undefined)).toEqual(forslagFor('utsatt', 'emitag'))
  })
})
