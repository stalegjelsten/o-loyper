import { describe, expect, it } from 'vitest'
import { filtype } from './filslipp'

describe('filtype', () => {
  it('kjenner filene etter endelsen, uansett store og små bokstaver', () => {
    expect(filtype({ name: 'Løp.PPEN' })).toBe('ppen')
    expect(filtype({ name: 'kart.ocd' })).toBe('ocad')
    expect(filtype({ name: 'kart.omap' })).toBe('omap')
    expect(filtype({ name: 'KART.XMAP' })).toBe('omap')
    expect(filtype({ name: 'spor.GPX' })).toBe('spor')
    expect(filtype({ name: 'spor.fit' })).toBe('spor')
    expect(filtype({ name: 'kart.jpeg' })).toBe('bilde')
    expect(filtype({ name: 'notat.txt' })).toBe('ukjent')
  })
})
