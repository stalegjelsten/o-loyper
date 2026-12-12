import { describe, expect, it } from 'vitest'
import { MAKS_LOGOER, bilderIArrangementet, medLogo, type Logo } from './logobank'
import type { Kartobjekt } from './types'

const logo = (id: string, data = id): Logo => ({ id, navn: id, format: 'png', data, forhold: 1 })

describe('medLogo', () => {
  it('legger den nye først', () => {
    expect(medLogo([logo('a'), logo('b')], logo('c')).map((l) => l.id)).toEqual(['c', 'a', 'b'])
  })

  it('flytter et bilde som alt står i banken, fram i stedet for å legge det inn to ganger', () => {
    const ny = medLogo([logo('a'), logo('b')], logo('c', 'b'))
    expect(ny.map((l) => l.id)).toEqual(['c', 'a'])
  })

  it('holder banken liten', () => {
    const full = Array.from({ length: MAKS_LOGOER }, (_, i) => logo(`l${i}`))
    const ny = medLogo(full, logo('ny'))
    expect(ny).toHaveLength(MAKS_LOGOER)
    expect(ny[0]!.id).toBe('ny')
  })
})

describe('bilderIArrangementet', () => {
  const bilde = (id: string, data: string, punkter = [{ x: 0, y: 0 }, { x: 20, y: -10 }]): Kartobjekt => ({
    id,
    art: 'bilde',
    punkter,
    tekst: `${id}.png`,
    bilde: { format: 'png', data },
  })

  it('tar med hvert bilde én gang, med forholdet fra objektet', () => {
    const ut = bilderIArrangementet([
      bilde('1', 'x'),
      bilde('2', 'x'),
      bilde('3', 'y'),
      { id: '4', art: 'tekst', punkter: [], tekst: 'Tekst' },
    ])
    expect(ut.map((l) => l.data)).toEqual(['x', 'y'])
    expect(ut[0]!.forhold).toBe(0.5)
    expect(ut[0]!.navn).toBe('1.png')
  })

  it('tåler et arrangement uten layout', () => {
    expect(bilderIArrangementet(undefined)).toEqual([])
  })
})
