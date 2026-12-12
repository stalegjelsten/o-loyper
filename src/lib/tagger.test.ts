import { describe, expect, it } from 'vitest'
import {
  FORSLAG_TAGGER,
  erViktigTagg,
  harTagg,
  kjenteTagger,
  medTagg,
  posterPerTagg,
  taggerPå,
} from './tagger'
import type { ControlStatus } from './types'

const NÅ = '2026-08-22T10:00:00.000Z'

function status(controlId: string, tagger?: string[]): ControlStatus {
  return {
    controlId,
    state: 'planlagt',
    tagger: tagger
      ? Object.fromEntries(tagger.map((t, i) => [t, { by: 'Kari N.', at: `2026-08-22T10:00:0${i}.000Z` }]))
      : undefined,
  }
}

describe('tagger', () => {
  it('setter en tagg og tar den av igjen', () => {
    const på = medTagg(undefined, '  Hardt   underlag ', true, 'Kari N.', NÅ)
    expect(på).toEqual({ 'Hardt underlag': { by: 'Kari N.', at: NÅ } })
    expect(medTagg({ controlId: 'c', state: 'planlagt', tagger: på }, 'hardt underlag', false, 'Per', NÅ)).toBeUndefined()
  })

  it('lager ingen tvilling med andre bokstaver', () => {
    const fra = status('c', ['Meldepost'])
    expect(Object.keys(medTagg(fra, 'meldepost', true, 'Per', NÅ)!)).toEqual(['Meldepost'])
  })

  it('kjenner taggene uten store og små bokstaver', () => {
    expect(harTagg(['Meldepost'], 'MELDEPOST')).toBe(true)
    expect(harTagg(undefined, 'Meldepost')).toBe(false)
    expect(erViktigTagg('postvakt')).toBe(true)
    expect(erViktigTagg('Trenger fot')).toBe(false)
  })

  it('har meldepost og postvakt blant forslagene', () => {
    expect(FORSLAG_TAGGER).toContain('Meldepost')
    expect(FORSLAG_TAGGER).toContain('Postvakt')
  })

  it('samler forslagene, de i bruk og de sjekkpunktene viser til', () => {
    const kjente = kjenteTagger([status('a', ['Bratt', 'meldepost'])], ['Hund i nærheten'])
    expect(kjente.slice(0, FORSLAG_TAGGER.length)).toContain('meldepost')
    expect(kjente).toContain('Bratt')
    expect(kjente).toContain('Hund i nærheten')
    expect(kjente.filter((t) => t.toLowerCase() === 'meldepost')).toHaveLength(1)
  })

  it('teller postene per tagg, med de viktige først', () => {
    const statuser = [
      status('a', ['Hardt underlag', 'Meldepost']),
      status('b', ['hardt underlag']),
      status('c', ['Trenger fot']),
    ]
    expect(posterPerTagg(statuser)).toEqual([
      { navn: 'Meldepost', poster: ['a'] },
      { navn: 'Hardt underlag', poster: ['a', 'b'] },
      { navn: 'Trenger fot', poster: ['c'] },
    ])
    expect(posterPerTagg(statuser, new Set(['c']))).toEqual([
      { navn: 'Trenger fot', poster: ['c'] },
    ])
  })

  it('gir taggene i den rekkefølgen de ble satt', () => {
    expect(taggerPå(status('a', ['B', 'A']))).toEqual(['B', 'A'])
  })
})
