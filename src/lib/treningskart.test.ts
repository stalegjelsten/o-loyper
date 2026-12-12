import { beforeEach, describe, expect, it, vi } from 'vitest'
import { harKorridor, lesTreningskart, settTreningskart, trykketErTreningskart } from './treningskart'

describe('treningskart', () => {
  // Node har sin egen localStorage, som ikke virker uten fil.
  beforeEach(() => {
    const lager = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => lager.get(k) ?? null,
      setItem: (k: string, v: string) => void lager.set(k, v),
      removeItem: (k: string) => void lager.delete(k),
    })
  })

  it('er av til det slås på, og gjelder arrangementet', () => {
    expect(lesTreningskart('a')).toBe(false)
    settTreningskart('a', true)
    expect(lesTreningskart('a')).toBe(true)
    expect(lesTreningskart('b')).toBe(false)
    settTreningskart('a', false)
    expect(lesTreningskart('a')).toBe(false)
  })

  it('uten arrangement er det av', () => {
    settTreningskart(null, true)
    expect(lesTreningskart(null)).toBe(false)
  })

  it('kjenner et trykk som er treningskart', () => {
    const vanlig = { lilla: 'overtrykk' as never, strek: null, grupper: [] }
    expect(trykketErTreningskart(undefined)).toBe(false)
    expect(trykketErTreningskart(vanlig)).toBe(false)
    expect(trykketErTreningskart({ ...vanlig, maske: { slag: 'golf' } })).toBe(true)
    expect(trykketErTreningskart({ ...vanlig, form: { grader: 30 } })).toBe(true)
    expect(trykketErTreningskart({ ...vanlig, filter: { skjul: [] } })).toBe(true)
  })

  it('finner en korridor i løypefila', () => {
    expect(harKorridor({})).toBe(false)
    expect(harKorridor({ objekter: [{ art: 'ramme' }] })).toBe(false)
    expect(harKorridor({ objekter: [{ art: 'ramme' }, { art: 'korridor' }] })).toBe(true)
  })
})
