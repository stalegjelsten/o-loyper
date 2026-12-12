import { describe, expect, it } from 'vitest'
import { type Løpsresultat, sammenlign } from './klokkelop.ts'
import { strekkanalyse } from './strekkanalyse.ts'

const resultat = (id: string, tider: (number | null)[], ferdig = true): Løpsresultat => ({
  id,
  navn: id,
  løype: 'a',
  løypenavn: 'A',
  start: 0,
  tider,
  manuelle: [],
  ferdig,
  oppdatert: 0,
})

/** Sammenlagttidene av strekktidene. */
const sum = (strekk: number[]) => strekk.map((_, i) => strekk.slice(0, i + 1).reduce((a, b) => a + b, 0))

describe('strekkanalyse', () => {
  const kari = resultat('Kari', sum([100, 100, 100, 100]))
  // Ola holder 10 % bak Kari, men bommer to minutter på strekk 3.
  const ola = resultat('Ola', sum([110, 110, 230, 110]))
  const analyse = strekkanalyse(sammenlign([ola, kari]), 2000)

  it('legger sammen beste strekk til idealløperen', () => {
    expect(analyse.beste).toEqual([100, 100, 100, 100])
    expect(analyse.ideal).toEqual([100, 200, 300, 400])
  })

  it('anslår bomtiden mot det løperen ellers holdt', () => {
    const [førsteRad, andreRad] = analyse.rader
    expect(førsteRad.s.resultat.navn).toBe('Kari')
    expect(førsteRad.bomSum).toBe(0)
    expect(andreRad.normal).toBeCloseTo(1.1)
    expect(andreRad.bom).toEqual([null, null, 120, null])
    expect(andreRad.bomSum).toBe(120)
  })

  it('gir plassen underveis og tiden bak idealløperen', () => {
    expect(analyse.rader[1].plassUnderveis).toEqual([2, 2, 2, 2])
    expect(analyse.rader[1].bakIdeal).toEqual([10, 20, 150, 160])
  })

  it('regner farten per kilometer for de fullførte', () => {
    expect(analyse.rader[0].perKm).toBe(200)
    const ute = strekkanalyse(sammenlign([resultat('Per', [100, null, null, null], false)]), 2000)
    expect(ute.rader[0].perKm).toBeNull()
  })

  it('tar ikke en post som mangler, med i tiden bak idealløperen', () => {
    const a = strekkanalyse(sammenlign([kari, resultat('Per', [100, null, 320, 420])]))
    expect(a.rader[1].bakIdeal).toEqual([0, null, 20, 20])
    expect(a.rader[1].plassUnderveis[1]).toBeNull()
  })
})
