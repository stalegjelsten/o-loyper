import { describe, expect, it } from 'vitest'
import type { Klokkeløp, Løpsløype, Løpsresultat } from '../../src/lib/klokkelop.ts'
import { klokkeløpsoversikt, klokkeløype } from './klokkelop.ts'
import { klasseseksjon } from './resultattabell.ts'

const løype: Løpsløype = {
  id: 'p',
  navn: 'Poeng',
  lengde: 0,
  poster: [
    ['S', 58, 8, 's'],
    ['31', 58.001, 8, 'p'],
    ['42', 58.002, 8, 'p'],
    ['M', 58, 8.001, 'm'],
  ],
  poeng: { verdier: [3, 4, 0], makstid: 1800, trekk: 2, grense: null },
}
const løp = { id: 'l', kode: '123456', tittel: 'Poengløp', radius: 20, løyper: [løype], hjelp: true } as Klokkeløp

describe('poengløype på klokka og resultatsida', () => {
  it('gir klokka poengene ved siden av postene, og reglene', () => {
    expect(klokkeløype(løp, 0)).toMatchObject({ pg: [3, 4, 0], pr: [1800, 2, -1] })
    expect(klokkeløpsoversikt(løp).l[0]).toEqual(['Poeng', 2, 0])
  })

  it('viser poengene og trekket på resultatsida', () => {
    const r: Løpsresultat = {
      id: 'a',
      navn: 'Kari Nordmann',
      løype: 'p',
      løypenavn: 'Poeng',
      start: 1_800_000_000,
      tider: [900, 300, 1861],
      manuelle: [],
      ferdig: true,
      oppdatert: 0,
    }
    const html = klasseseksjon({ løype, indeks: 0, klasse: null, navn: 'Poeng', resultater: [r], varianter: [løype] }, 0, false)
    expect(html).toContain('<strong>3 p</strong>')
    expect(html).toContain('7 − 4')
    expect(html).toContain('makstid 30 min')
  })
})
