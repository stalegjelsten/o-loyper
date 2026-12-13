import { describe, expect, it } from 'vitest'
import { NIVÅER, nivå, nivåFra } from './loypeniva'

describe('nivåFra', () => {
  it('kjenner nivået slik klasseplanen og løypenavnene skriver det', () => {
    expect(nivåFra(['N1'])).toBe('N1')
    expect(nivåFra(['n2'])).toBe('N2')
    expect(nivåFra(['C'])).toBe('C')
    expect(nivåFra(['B-åpen'])).toBe('B')
    expect(nivåFra(['C-åpen 10-16'])).toBe('C')
    expect(nivåFra(['A-løype'])).toBe('A')
    expect(nivåFra(['N'])).toBe('N1')
  })

  it('leser nivået av aldersklassene', () => {
    expect(nivåFra(['D/H 9-10'])).toBe('N2')
    expect(nivåFra(['H11-12'])).toBe('C')
    expect(nivåFra(['D 13-14'])).toBe('B')
    expect(nivåFra(['H17-'])).toBe('A')
    expect(nivåFra(['D21E'])).toBe('A')
  })

  it('tar det første som kjennes igjen, og gir null for ukjent', () => {
    expect(nivåFra([null, 'Lang', 'H13-14', 'D11-12'])).toBe('B')
    expect(nivåFra(['Bane 3', 'Kort', 'Nybegynner'])).toBeNull()
    expect(nivåFra([])).toBeNull()
  })
})

describe('NIVÅER', () => {
  it('har alle nivåene, i rekkefølge fra lettest', () => {
    expect(NIVÅER.map((n) => n.id)).toEqual(['N1', 'N2', 'C', 'B', 'A'])
    expect(nivå('C').farge).toBe('blå')
  })
})
