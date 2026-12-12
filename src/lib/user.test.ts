import { describe, expect, it } from 'vitest'
import { displayName, isComplete, personFraInnlogging, sammePerson } from './user'

describe('visningsnavn', () => {
  it('gir fornavn og forbokstaven i etternavnet', () => {
    expect(displayName({ firstName: 'Ståle', lastName: 'Gjelsten' })).toBe(
      'Ståle G.',
    )
  })

  it('bruker siste ledd av et flerdelt etternavn', () => {
    // «van der Berg» skal bli «B.», ikke «v.».
    expect(displayName({ firstName: 'Kari', lastName: 'van der Berg' })).toBe(
      'Kari B.',
    )
  })

  it('setter stor forbokstav', () => {
    expect(displayName({ firstName: 'Ola', lastName: 'nordmann' })).toBe(
      'Ola N.',
    )
  })

  it('tåler at etternavnet mangler', () => {
    expect(displayName({ firstName: 'Ola', lastName: '' })).toBe('Ola')
  })

  it('ser bort fra mellomrom rundt navnet', () => {
    expect(displayName({ firstName: ' Ola ', lastName: ' Nordmann ' })).toBe(
      'Ola N.',
    )
  })
})

describe('utfylt navn', () => {
  it('krever begge deler', () => {
    expect(isComplete({ firstName: 'Ola', lastName: 'Nordmann' })).toBe(true)
    expect(isComplete({ firstName: 'Ola', lastName: '' })).toBe(false)
    expect(isComplete({ firstName: '', lastName: 'Nordmann' })).toBe(false)
    expect(isComplete({ firstName: '  ', lastName: 'Nordmann' })).toBe(false)
    expect(isComplete(null)).toBe(false)
  })
})

describe('navnet fra innloggingen', () => {
  it('gjør det siste ordet til etternavnet', () => {
    expect(personFraInnlogging('Ola Martin Nordmann', null)).toEqual({
      firstName: 'Ola Martin',
      lastName: 'Nordmann',
    })
  })

  it('tar et navn i ett ord som fornavn', () => {
    expect(personFraInnlogging(' Kari ', null)).toEqual({ firstName: 'Kari', lastName: '' })
  })

  it('beholder rollen som alt er valgt', () => {
    const før = { firstName: 'Gammelt', lastName: 'Navn', rolle: 'merker' as const }
    expect(personFraInnlogging('Kari Nordmann', før)).toEqual({
      firstName: 'Kari',
      lastName: 'Nordmann',
      rolle: 'merker',
    })
  })

  it('gir ingenting for et tomt navn', () => {
    expect(personFraInnlogging('  ', null)).toBeNull()
  })

  it('kjenner igjen samme person', () => {
    const p = personFraInnlogging('Kari Nordmann', null)
    expect(sammePerson(p, { firstName: 'Kari', lastName: 'Nordmann' })).toBe(true)
    expect(sammePerson(p, null)).toBe(false)
  })
})
