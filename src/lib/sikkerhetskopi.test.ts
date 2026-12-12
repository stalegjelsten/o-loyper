import { describe, expect, it } from 'vitest'
import { filerÅLasteNed } from './sikkerhetskopi'

describe('filerÅLasteNed', () => {
  it('tar bare med en ny kartversjon', () => {
    expect(filerÅLasteNed({ id: 'k2', kind: 'kart' }, 'k1', null)).toEqual(['k2'])
  })

  it('tar med kartet sammen med løypa når kartet ikke er lastet ned her', () => {
    expect(filerÅLasteNed({ id: 'l3', kind: 'løype' }, 'k1', null)).toEqual(['l3', 'k1'])
    expect(filerÅLasteNed({ id: 'l3', kind: 'løype' }, 'k2', 'k1')).toEqual(['l3', 'k2'])
  })

  it('lar kartet ligge når samme versjon alt er lastet ned', () => {
    expect(filerÅLasteNed({ id: 'l3', kind: 'løype' }, 'k1', 'k1')).toEqual(['l3'])
  })

  it('klarer seg uten kart', () => {
    expect(filerÅLasteNed({ id: 'l3', kind: 'løype' }, null, null)).toEqual(['l3'])
  })
})
