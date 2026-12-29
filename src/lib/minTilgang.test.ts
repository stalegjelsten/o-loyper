import { describe, expect, it } from 'vitest'
import { kanMed } from './minTilgang'
import type { MinTilgang } from './tilgang'

describe('kanMed', () => {
  it('gir alle retter for lokale (udelte) arrangementer når tilgang er null', () => {
    expect(kanMed(null, 'se', false)).toBe(true)
    expect(kanMed(null, 'felt', false)).toBe(true)
    expect(kanMed(null, 'løyper', false)).toBe(true)
    expect(kanMed(null, 'kart', false)).toBe(true)
    expect(kanMed(null, 'styre', false)).toBe(true)
  })

  it('feiler lukket på skriveretter for delte arrangementer før tilgangssvar er mottatt', () => {
    expect(kanMed(null, 'se', true)).toBe(true)
    expect(kanMed(null, 'felt', true)).toBe(false)
    expect(kanMed(null, 'løyper', true)).toBe(false)
    expect(kanMed(null, 'kart', true)).toBe(false)
    expect(kanMed(null, 'styre', true)).toBe(false)
  })

  it('gir alle retter når serveren ikke er brukerstyrt (felles passord)', () => {
    const felles: MinTilgang = { nivå: 'innsyn', styrt: false, bruker: null }
    expect(kanMed(felles, 'styre', true)).toBe(true)
  })

  it('håndhever nivået når tilgangen er brukerstyrt', () => {
    const innsyn: MinTilgang = {
      nivå: 'innsyn',
      styrt: true,
      bruker: { id: 'u1', navn: 'Kari', rolle: 'medlem', kartarkiv: false, kartfiler: false },
    }
    expect(kanMed(innsyn, 'se', true)).toBe(true)
    expect(kanMed(innsyn, 'felt', true)).toBe(false)
    expect(kanMed(innsyn, 'løyper', true)).toBe(false)

    const felt: MinTilgang = { ...innsyn, nivå: 'felt' }
    expect(kanMed(felt, 'felt', true)).toBe(true)
    expect(kanMed(felt, 'løyper', true)).toBe(false)

    const løypelegger: MinTilgang = { ...innsyn, nivå: 'løypelegger' }
    expect(kanMed(løypelegger, 'løyper', true)).toBe(true)
    expect(kanMed(løypelegger, 'styre', true)).toBe(false)
  })
})
