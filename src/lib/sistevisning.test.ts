import { describe, expect, it } from 'vitest'
import { lesSisteVisning, områdeVedÅpning, utsnittFor } from './sistevisning'

describe('lesSisteVisning', () => {
  it('leser det som ble lagret', () => {
    const lagret = {
      eventId: 'a1',
      view: 'liste',
      listefane: 'kommentarer',
      courseId: 'H21',
      utsnitt: { mapRevId: 'k1', x: 120.5, y: -40, zoom: 17.2 },
    }
    expect(lesSisteVisning(lagret)).toEqual(lagret)
  })

  it('godtar bare en id, slik den ble lagret før', () => {
    expect(lesSisteVisning('a1')).toEqual({
      eventId: 'a1',
      view: 'kart',
      listefane: 'poster',
      courseId: 'alle',
      utsnitt: null,
    })
  })

  it('gir null for ingenting og for søppel', () => {
    expect(lesSisteVisning(null)).toBeNull()
    expect(lesSisteVisning(undefined)).toBeNull()
    expect(lesSisteVisning('')).toBeNull()
    expect(lesSisteVisning({ view: 'kart' })).toBeNull()
    expect(lesSisteVisning(42)).toBeNull()
  })

  it('faller tilbake til standardverdier for felter som ikke stemmer', () => {
    const sist = lesSisteVisning({
      eventId: 'a1',
      view: 'tabell',
      listefane: 7,
      courseId: '',
      utsnitt: { mapRevId: 'k1', x: Number.NaN, y: 0, zoom: 14 },
    })
    expect(sist).toEqual({
      eventId: 'a1',
      view: 'kart',
      listefane: 'poster',
      courseId: 'alle',
      utsnitt: null,
    })
  })
})

describe('området arrangementet åpnes i igjen', () => {
  it('leser området og løypa som var åpen i løypeleggeren', () => {
    expect(lesSisteVisning({ eventId: 'a1', område: 'layout', redigererløype: 'l2' })).toMatchObject({
      område: 'layout',
      redigererløype: 'l2',
    })
  })

  it('ser bort fra et område som ikke finnes', () => {
    expect(lesSisteVisning({ eventId: 'a1', område: 'ukjent', redigererløype: 3 })).toEqual(
      lesSisteVisning('a1'),
    )
  })

  it('er det samme på en bred skjerm', () => {
    expect(områdeVedÅpning({ område: 'layout' }, true)).toBe('layout')
    expect(områdeVedÅpning({ område: 'spor' }, true)).toBe('spor')
  })

  it('er Poster uten noe husket', () => {
    expect(områdeVedÅpning(null, true)).toBe('felt')
    expect(områdeVedÅpning({}, false)).toBe('felt')
  })

  it('er aldri en redigerer på en telefon', () => {
    for (const område of ['kart', 'løyper', 'layout'] as const) {
      expect(områdeVedÅpning({ område }, false)).toBe('felt')
    }
    expect(områdeVedÅpning({ område: 'spor' }, false)).toBe('spor')
  })

  it('husker Oppsett på bred skjerm, men en telefon har det bak «Mer»', () => {
    const sist = lesSisteVisning({ eventId: 'a1', område: 'oppsett' })
    expect(områdeVedÅpning(sist, true)).toBe('oppsett')
    expect(områdeVedÅpning(sist, false)).toBe('felt')
  })
})

describe('utsnittFor', () => {
  const sist = lesSisteVisning({
    eventId: 'a1',
    utsnitt: { mapRevId: 'k1', x: 1, y: 2, zoom: 15 },
  })

  it('gir utsnittet for samme kartversjon', () => {
    expect(utsnittFor(sist, 'k1')).toEqual({ x: 1, y: 2, zoom: 15 })
  })

  it('gir null når kartet er byttet', () => {
    expect(utsnittFor(sist, 'k2')).toBeNull()
    expect(utsnittFor(null, 'k1')).toBeNull()
  })
})
