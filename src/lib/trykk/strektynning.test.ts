import { describe, expect, it } from 'vitest'
import { rensPergruppe, strekandel, strekgruppe, type Strektynning } from './strektynning'

const SOM_1_10000: Strektynning = { strekforstørrelse: 1.5, grupper: ['terreng', 'vegetasjon'] }

describe('strekgruppe', () => {
  it('finner gruppa fra hundretallet i symbolnummeret', () => {
    expect(strekgruppe('101.0')).toBe('terreng')
    expect(strekgruppe('201')).toBe('stein')
    expect(strekgruppe('305.1')).toBe('vann')
    expect(strekgruppe('416.0')).toBe('vegetasjon')
    expect(strekgruppe('505.0')).toBe('menneskeskapt')
  })

  it('lar tekniske symboler og løypesymboler være', () => {
    expect(strekgruppe('601.0')).toBeNull()
    expect(strekgruppe('704.0')).toBeNull()
    expect(strekgruppe('')).toBeNull()
  })
})

describe('strekandel', () => {
  it('gir strekene i 1:7 500 samme tykkelse som i 1:10 000', () => {
    expect(strekandel('101.0', 2, SOM_1_10000)).toBe(0.75)
  })

  it('lar grupper som ikke er valgt, stå i full forstørrelse', () => {
    expect(strekandel('505.0', 2, SOM_1_10000)).toBe(1)
    expect(strekandel('601.0', 2, SOM_1_10000)).toBe(1)
  })

  it('gjør aldri strekene tykkere enn forstørrelsen gir', () => {
    expect(strekandel('101.0', 1.5, SOM_1_10000)).toBe(1)
    expect(strekandel('101.0', 1.25, SOM_1_10000)).toBe(1)
  })

  it('gjør ingenting uten forstørrelse eller uten tynning', () => {
    expect(strekandel('101.0', 1, SOM_1_10000)).toBe(1)
    expect(strekandel('101.0', 2, undefined)).toBe(1)
  })

  it('kan trykke strekene tynnere enn de er tegnet', () => {
    const åtti: Strektynning = { strekforstørrelse: 0.8, grupper: ['menneskeskapt'] }
    // 1:10 000 i 1:7 500: 80 % av den tegnede bredden.
    expect(strekandel('506.0', 4 / 3, åtti)).toBeCloseTo(0.6)
    // Også uten forstørrelse.
    expect(strekandel('506.0', 1, åtti)).toBeCloseTo(0.8)
  })

  it('går ikke under den minste strekforstørrelsen', () => {
    expect(strekandel('101.0', 1, { strekforstørrelse: 0.1, grupper: ['terreng'] })).toBe(0.5)
  })

  it('gir hver gruppe sin egen tykkelse, og resten den felles', () => {
    const t: Strektynning = {
      strekforstørrelse: 1.5,
      grupper: ['terreng', 'vegetasjon', 'vann'],
      perGruppe: { terreng: 1.25, vann: 1.75 },
    }
    expect(strekandel('101.0', 2, t)).toBeCloseTo(0.625)
    expect(strekandel('305.0', 2, t)).toBeCloseTo(0.875)
    expect(strekandel('416.0', 2, t)).toBe(0.75)
    // En egen tykkelse virker ikke i en gruppe som ikke tynnes.
    expect(strekandel('505.0', 2, { ...t, perGruppe: { menneskeskapt: 1 } })).toBe(1)
  })
})

describe('rensPergruppe', () => {
  it('tar bare kjente grupper med gyldig tykkelse', () => {
    expect(rensPergruppe({ terreng: 1.2, stein: 0.1, ukjent: 1, vann: 'x' })).toEqual({ terreng: 1.2 })
    expect(rensPergruppe({})).toBeUndefined()
    expect(rensPergruppe(null)).toBeUndefined()
  })
})
