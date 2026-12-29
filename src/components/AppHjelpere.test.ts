import { describe, expect, it } from 'vitest'
import type { Georef } from '../lib/types'
import { kartMelding } from './AppHjelpere'

describe('beskjeden om posisjonen i kartet', () => {
  const georef = { kind: 'kalibrering' } as Georef

  it('venter ikke på en GPS som ikke er startet', () => {
    expect(kartMelding(georef, null, null, false, false)).toBeNull()
    expect(kartMelding(georef, null, null, false, true)).toBe('Venter på GPS-posisjon …')
  })

  it('sier hvorfor posisjonen mangler', () => {
    expect(kartMelding(georef, null, 'Ikke lov.', false, true)).toBe('Ingen GPS: Ikke lov.')
  })
})
