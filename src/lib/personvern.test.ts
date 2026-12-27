import { describe, expect, it } from 'vitest'
import { lesUtvalg, MAKS_UTVALG, treffer } from './personvern'

describe('søket etter en løper', () => {
  it('finner ordene i hvilken som helst rekkefølge, uten store og små bokstaver', () => {
    expect(treffer('ola nordmann', 'Nordmann, Ola')).toBe(true)
    expect(treffer('Ola Nordmann', 'Ola K. Nordmann')).toBe(true)
    expect(treffer('ØYVIND', 'Øyvind Ås')).toBe(true)
    expect(treffer('ola nordmann', 'Ola Hansen')).toBe(false)
    expect(treffer('   ', 'Ola')).toBe(false)
  })

  it('tar bare sifre som en Eventor-ID', () => {
    expect(treffer('12345', 'Ola', '12345')).toBe(true)
    expect(treffer('1234', 'Ola', '12345')).toBe(false)
    expect(treffer('12345', 'Løper 12345')).toBe(false)
  })
})

describe('utvalget til innsyn og sletting', () => {
  it('godtar par med tekst, og avviser resten', () => {
    expect(lesUtvalg({ resultater: [{ løpId: 'a', id: 'b', mer: 1 }] })).toEqual({
      resultater: [{ løpId: 'a', id: 'b' }],
      spor: [],
      tildelinger: [],
      løpere: [],
    })
    expect(lesUtvalg({ spor: [{ eventId: 'e', id: 1 }] })).toBeNull()
    expect(lesUtvalg({ resultater: 'alle' })).toBeNull()
    expect(lesUtvalg(null)).toBeNull()
    const for_mange = Array.from({ length: MAKS_UTVALG + 1 }, () => ({ løpId: 'a', id: 'b' }))
    expect(lesUtvalg({ resultater: for_mange })).toBeNull()
  })
})
