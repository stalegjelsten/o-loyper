import { describe, expect, it } from 'vitest'
import { STEG } from './status'
import { klarForRollen, lesRolle, rolletrinn } from './rolle'
import type { ControlStatus } from './types'

const status = (s: Partial<ControlStatus>): ControlStatus =>
  ({ controlId: 'p', state: 'planlagt', ...s }) as ControlStatus

describe('rollene', () => {
  it('godtar bare kjente roller', () => {
    expect(lesRolle('postutsetter')).toBe('postutsetter')
    expect(lesRolle('sjef')).toBeUndefined()
    expect(lesRolle(42)).toBeUndefined()
  })

  it('mister trinn arrangementet har slått av', () => {
    expect(rolletrinn('merker', STEG)).toEqual(['merket'])
    expect(rolletrinn('merker', ['planlagt', 'utsatt'])).toEqual([])
    expect(rolletrinn(undefined, STEG)).toEqual([])
  })

  it('gir posten til rollen når neste trinn er rollens', () => {
    const steg = [
      'planlagt',
      'utsatt',
      'kontrollert',
    ] as ControlStatus['state'][]
    expect(klarForRollen(undefined, 'postutsetter', steg, 'Kari N.')).toBe(true)
    expect(
      klarForRollen(
        status({ state: 'utsatt' }),
        'postutsetter',
        steg,
        'Kari N.',
      ),
    ).toBe(false)
    expect(
      klarForRollen(status({ state: 'utsatt' }), 'kontrollør', steg, 'Kari N.'),
    ).toBe(true)
  })

  it('viser ikke det som ligger lenger fram enn neste trinn', () => {
    expect(klarForRollen(undefined, 'prøveløper', STEG, 'Kari N.')).toBe(false)
  })

  it('lar tildelingen vinne over rollen', () => {
    const tilJens = status({ tildelt: { utsatt: 'Jens H.' } })
    expect(
      klarForRollen(tilJens, 'postutsetter', ['planlagt', 'utsatt'], 'Kari N.'),
    ).toBe(false)
    expect(
      klarForRollen(tilJens, 'postutsetter', ['planlagt', 'utsatt'], 'Jens H.'),
    ).toBe(true)
  })

  it('gir ingen post med problem til noen', () => {
    expect(
      klarForRollen(status({ state: 'problem' }), 'postutsetter', STEG, 'K'),
    ).toBe(false)
  })
})
