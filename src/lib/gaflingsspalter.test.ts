import { describe, expect, it } from 'vitest'
import type { Strukturledd } from './gafling'
import { antallSpalter, greinoppsett, MINSTE_SPALTE, radplass } from './gaflingsspalter'

type Gafling = Extract<Strukturledd, { slag: 'gafling' }>
const post = (id: string): Strukturledd => ({ slag: 'post', leddId: id, postId: id })
const gafling = (...greiner: Strukturledd[][]): Gafling => ({
  slag: 'gafling',
  type: 'gafling',
  fraLedd: 'fra',
  sluttLedd: 'til',
  greiner: greiner.map((innhold, i) => ({ hode: `h${i}`, bokstav: String.fromCharCode(65 + i), innhold })),
})

describe('greinoppsett', () => {
  it('deler bredden likt på greinene når de får plass ved siden av hverandre', () => {
    expect(greinoppsett(gafling([post('1')], []), 340)).toEqual({ spalter: true, bredder: [170, 170] })
  })

  it('gir en grein med en gafling i seg like mange spalter som gaflingen trenger', () => {
    const inni = gafling([post('2')], [post('3')])
    // To gaflinger etter hverandre i samme grein deler spaltene.
    expect(antallSpalter([post('1'), inni, post('4'), inni])).toBe(2)
    expect(greinoppsett(gafling([post('1'), inni], [post('5')]), 330)).toEqual({ spalter: true, bredder: [220, 110] })
  })

  it('legger greinene under hverandre når det er for trangt, og før bredden er målt', () => {
    const fire = gafling([], [], [], [])
    expect(greinoppsett(fire, 4 * MINSTE_SPALTE).spalter).toBe(true)
    expect(greinoppsett(fire, 4 * MINSTE_SPALTE - 1).spalter).toBe(false)
    expect(greinoppsett(fire, 0)).toEqual({ spalter: false, bredder: [0, 0, 0, 0] })
  })

  it('kan ha spalter i en gafling inne i en grein som ligger under de andre', () => {
    const inni = gafling([], [], [])
    const { spalter, bredder } = greinoppsett(gafling([inni], [inni]), 340)
    expect(spalter).toBe(false)
    expect(greinoppsett(inni, bredder[0]!).spalter).toBe(true)
  })
})

describe('radplass', () => {
  it('viser mindre på raden jo smalere den er', () => {
    expect([0, 340, 170, 85].map(radplass)).toEqual(['hel', 'hel', 'spalte', 'smal'])
  })
})
