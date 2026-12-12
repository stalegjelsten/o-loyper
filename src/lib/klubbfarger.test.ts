import { describe, expect, it } from 'vitest'
import { medJustertOppsett, valgtFargeoppsett, type Fargeoppsett, type Kartfarge } from './fargejustering'
import {
  avvikMotKartet,
  delEtterKart,
  fargenavnFor,
  lesKlubbfargefelt,
  lesKlubbfargeliste,
  medKart,
  type Klubbfargeoppsett,
} from './klubbfarger'

const farger: Kartfarge[] = [
  { nummer: 1, navn: 'Svart', cmyk: [0, 0, 0, 100], orden: 0 },
  { nummer: 3, navn: 'Gul', cmyk: [0, 27, 79, 0], orden: 1 },
]

const oppsett = (id: string, kart: string[] = []): Klubbfargeoppsett => ({
  id,
  navn: id,
  beskrivelse: '',
  justering: { '3': { styrke: 0.6 } },
  fargenavn: { '3': 'Gul' },
  kart,
  endret: 0,
})

describe('klubbens fargeoppsett', () => {
  it('setter de anbefalte for kartet først', () => {
    const liste = [oppsett('a'), oppsett('b', ['kart1']), oppsett('c', ['kart2'])]
    const { anbefalt, andre } = delEtterKart(liste, 'kart1')
    expect(anbefalt.map((o) => o.id)).toEqual(['b'])
    expect(andre.map((o) => o.id)).toEqual(['a', 'c'])
    expect(delEtterKart(liste, null).anbefalt).toEqual([])
  })

  it('sier fra om farger som ikke stemmer med kartet', () => {
    expect(avvikMotKartet(oppsett('a'), farger)).toEqual([])
    expect(avvikMotKartet({ justering: { '3': { styrke: 0.5 } }, fargenavn: { '3': 'Gult 50 %' } }, farger)).toEqual([
      'Gult 50 %',
    ])
    expect(avvikMotKartet({ justering: { '9': { styrke: 0.5 } }, fargenavn: {} }, farger)).toEqual(['farge 9'])
  })

  it('tar navnene på fargene som er justert', () => {
    expect(fargenavnFor({ '3': { styrke: 0.5 } }, farger)).toEqual({ '3': 'Gul' })
  })

  it('legger til og tar bort et kart', () => {
    expect(medKart(['a'], 'b', true)).toEqual(['a', 'b'])
    expect(medKart(['a', 'b'], 'a', false)).toEqual(['b'])
    expect(medKart(['a'], 'a', true)).toEqual(['a'])
  })

  it('avviser et oppsett uten navn eller uten endringer', () => {
    expect(() => lesKlubbfargefelt({ navn: ' ' })).toThrow()
    expect(() => lesKlubbfargefelt({ justering: {} })).toThrow()
    expect(lesKlubbfargefelt({ navn: ' Hus ', kart: ['a', 'a', 3] })).toEqual({ navn: 'Hus', kart: ['a'] })
  })

  it('hopper over oppsett på enheten som ikke kan leses', () => {
    expect(lesKlubbfargeliste([oppsett('a'), { id: 'b', navn: 'B' }, null])?.map((o) => o.id)).toEqual(['a'])
    expect(lesKlubbfargeliste('tull')).toBeNull()
  })

  it('velges som et oppsett i utskriften, og justeres videre som et eget', () => {
    const klubbens: Fargeoppsett = { id: 'klubb:a', navn: 'A', kilde: 'klubb', justering: { '3': { styrke: 0.6 } } }
    expect(valgtFargeoppsett({ '3': { styrke: 0.6 } }, [klubbens])).toBe('klubb:a')
    const neste = medJustertOppsett([klubbens], klubbens.justering, { '3': { styrke: 0.5 } }, () => 'ny')
    expect(neste).toHaveLength(2)
    expect(neste[0]).toBe(klubbens)
    expect(neste[1]).toMatchObject({ id: 'ny', kilde: 'egen' })
  })
})
